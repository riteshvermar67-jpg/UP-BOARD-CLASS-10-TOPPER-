import crypto from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import type Database from 'better-sqlite3';
import type { Response } from 'express';

// Matches the exact live Supabase public.pdfs table schema:
// id, class_level, subject, chapter, year, file_name, file_url, storage_provider
export interface SupabasePdfRow {
  id: number | string;
  class_level: string;
  subject: string;
  chapter: string;
  year: number | string | null;
  file_name: string;
  file_url: string;
  storage_provider: string;
}

export interface SupabasePdfInsertInput {
  class_level: '10' | '12';
  subject: string;
  chapter: string;
  year: number | null;
  file_name: string;
  file_url: string;
  storage_provider: 'supabase' | 'firebase' | 'server';
}

const SYNC_CACHE_TTL_MS = 3000;

let supabaseAdminGetter: (() => SupabaseClient | null) | null = null;
let lastSyncAt = 0;
let syncInFlight: Promise<{ syncedC10: number; syncedC12: number; removedC10: number; removedC12: number }> | null = null;

export function configureChapterPdfSync(getter: () => SupabaseClient | null): void {
  supabaseAdminGetter = getter;
}

export function getConfiguredSupabaseAdmin(): SupabaseClient | null {
  return supabaseAdminGetter ? supabaseAdminGetter() : null;
}

export function invalidateChapterPdfSyncCache(): void {
  lastSyncAt = 0;
}

function sanitizeSegment(raw: string): string {
  return (
    String(raw || 'general')
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, '_')
      .replace(/_+/g, '_')
      .slice(0, 40) || 'general'
  );
}

/**
 * Extracts the exact object path inside Supabase Storage 'pdfs' bucket
 * from any Supabase Storage URL (public/sign/authenticated) or raw bucket-relative path.
 */
export function extractPdfsBucketPath(rawUrlOrPath: string | null | undefined): string | null {
  const clean = String(rawUrlOrPath || '').trim();
  if (!clean) return null;

  // Already a relative bucket path (not a full URL or /api/ proxy)
  if (!/^https?:\/\//i.test(clean) && !clean.startsWith('/')) {
    if (clean.includes('..') || clean.includes('\0')) return null;
    return clean;
  }

  try {
    const parsed = new URL(clean);
    const isSupa =
      parsed.hostname.endsWith('.supabase.co') || parsed.hostname.endsWith('.supabase.in');
    if (!isSupa) return null;
    const match = parsed.pathname.match(
      /^\/storage\/v1\/object\/(?:(?:public|sign|authenticated)\/)?pdfs\/(.+)$/i
    );
    if (!match || !match[1]) return null;
    const decoded = decodeURIComponent(match[1]);
    if (!decoded || decoded.includes('..') || decoded.includes('\0')) return null;
    return decoded;
  } catch {
    return null;
  }
}

export function inferMimeFromName(nameOrPath: string, fallback = 'application/pdf'): string {
  const lower = String(nameOrPath || '').split('?')[0].toLowerCase();
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.pdf')) return 'application/pdf';
  return fallback;
}

export async function uploadChapterFileToSupabasePdfsBucket(params: {
  classLevel: '10' | '12';
  subject: string;
  chapterNumber: number;
  buffer: Buffer;
  ext: string;
  mimeType: string;
}): Promise<{ storagePath: string; publicUrl: string }> {
  const sb = getConfiguredSupabaseAdmin();
  if (!sb) {
    throw new Error(
      'Supabase Storage configured nahi hai (SUPABASE_SERVICE_ROLE_KEY missing). Admin upload fail hua.'
    );
  }
  const safeSubject = sanitizeSegment(params.subject);
  const safeChNum =
    Number.isInteger(params.chapterNumber) && params.chapterNumber > 0 ? params.chapterNumber : 0;
  const safeExt = /^\.(?:pdf|jpg|jpeg|png|webp)$/i.test(params.ext)
    ? params.ext.toLowerCase()
    : '.pdf';
  const storagePath = `chapter-books/c${params.classLevel}/${safeSubject}/ch-${safeChNum}/${Date.now()}-${crypto.randomBytes(6).toString('hex')}${safeExt}`;

  const { error } = await sb.storage.from('pdfs').upload(storagePath, params.buffer, {
    contentType: params.mimeType || 'application/pdf',
    upsert: false,
  });
  if (error) {
    throw new Error(`Supabase 'pdfs' Bucket upload fail hua: ${error.message}`);
  }
  const { data: pubData } = sb.storage.from('pdfs').getPublicUrl(storagePath);
  const publicUrl = String(pubData?.publicUrl || '').trim();
  return { storagePath, publicUrl };
}

/**
 * Inserts the exact 7 required fields into Supabase public.pdfs table.
 * Rolls back the uploaded file in 'pdfs' bucket if DB insert fails.
 */
export async function insertPdfIntoSupabaseTable(
  input: SupabasePdfInsertInput,
  rollbackStoragePath?: string | null
): Promise<SupabasePdfRow> {
  const sb = getConfiguredSupabaseAdmin();
  if (!sb) {
    throw new Error(
      'Supabase configured nahi hai (SUPABASE_SERVICE_ROLE_KEY missing). Database me save nahi hua.'
    );
  }

  const payload = {
    class_level: String(input.class_level),
    subject: String(input.subject || '').trim().toLowerCase(),
    chapter: String(input.chapter || '').trim(),
    year:
      input.year !== null && input.year !== undefined && Number.isFinite(Number(input.year)) && Number(input.year) > 0
        ? Number(input.year)
        : null,
    file_name: String(input.file_name || 'document.pdf').trim().slice(0, 250),
    file_url: String(input.file_url || '').trim(),
    storage_provider: input.storage_provider || 'supabase',
  };

  const { data, error } = await sb
    .from('pdfs')
    .insert(payload)
    .select('id, class_level, subject, chapter, year, file_name, file_url, storage_provider')
    .single();

  if (error || !data) {
    if (rollbackStoragePath) {
      await sb.storage.from('pdfs').remove([rollbackStoragePath]).catch(() => {});
    }
    throw new Error(
      `Supabase 'pdfs' table save fail hua: ${error?.message || 'Unknown error'}`
    );
  }

  invalidateChapterPdfSyncCache();
  return data as SupabasePdfRow;
}

/**
 * Deletes a single entry from Supabase public.pdfs table AND its file from Supabase 'pdfs' bucket.
 */
export async function deletePdfFromSupabaseTableAndBucket(params: {
  fileUrl?: string | null;
  storagePath?: string | null;
  supabaseRowId?: number | string | null;
}): Promise<{ ok: boolean; tableDeleted: boolean; bucketDeleted: boolean; error?: string }> {
  const sb = getConfiguredSupabaseAdmin();
  if (!sb) {
    return { ok: false, tableDeleted: false, bucketDeleted: false, error: 'Supabase not configured' };
  }

  const fileUrl = String(params.fileUrl || '').trim();
  const storagePath =
    String(params.storagePath || '').trim() || extractPdfsBucketPath(fileUrl) || '';

  let tableDeleted = false;
  let tableError: string | undefined;

  // 1. Delete exact matching row from public.pdfs table
  if (params.supabaseRowId !== undefined && params.supabaseRowId !== null && String(params.supabaseRowId) !== '') {
    const { error } = await sb.from('pdfs').delete().eq('id', params.supabaseRowId);
    if (!error) tableDeleted = true;
    else tableError = error.message;
  }
  if (!tableDeleted && fileUrl) {
    const { error } = await sb.from('pdfs').delete().eq('file_url', fileUrl);
    if (!error) tableDeleted = true;
    else tableError = error.message;
  }
  if (!tableDeleted && storagePath) {
    const { error } = await sb.from('pdfs').delete().ilike('file_url', `%${storagePath}`);
    if (!error) tableDeleted = true;
    else tableError = error.message;
  }

  // 2. Delete exact file from Supabase 'pdfs' Storage bucket
  let bucketDeleted = false;
  let bucketError: string | undefined;
  if (storagePath && !storagePath.includes('..') && !storagePath.includes('\0')) {
    const { error } = await sb.storage.from('pdfs').remove([storagePath]);
    if (!error) bucketDeleted = true;
    else bucketError = error.message;
  }

  invalidateChapterPdfSyncCache();
  const ok = !tableError && !bucketError;
  return {
    ok,
    tableDeleted,
    bucketDeleted,
    ...(tableError || bucketError ? { error: tableError || bucketError } : {}),
  };
}

/**
 * Checks whether a given file_url / storage_path currently exists inside Supabase public.pdfs.
 */
export async function verifyPdfExistsInSupabaseTable(params: {
  fileUrl?: string | null;
  storagePath?: string | null;
}): Promise<boolean> {
  const sb = getConfiguredSupabaseAdmin();
  if (!sb) return false;
  const fileUrl = String(params.fileUrl || '').trim();
  const storagePath = String(params.storagePath || '').trim() || extractPdfsBucketPath(fileUrl) || '';

  if (fileUrl) {
    const { data, error } = await sb
      .from('pdfs')
      .select('id')
      .eq('file_url', fileUrl)
      .limit(1);
    if (!error && Array.isArray(data) && data.length > 0) return true;
  }
  if (storagePath) {
    const { data, error } = await sb
      .from('pdfs')
      .select('id')
      .ilike('file_url', `%${storagePath}`)
      .limit(1);
    if (!error && Array.isArray(data) && data.length > 0) return true;
  }
  return false;
}

function parseChapterNumberFromLabel(raw: string): number | null {
  const s = String(raw || '').trim();
  if (!s) return null;
  // "1", "01"
  if (/^\d{1,3}$/.test(s)) return Number(s);
  // "Ch 1", "Chapter 2", "अध्याय 3", "ch-4", "1 - मित्रता", "2: ममता", "3. कुछ"
  const mPrefix = s.match(/^(?:ch(?:apter)?\.?\s*[-:]?\s*|अध्याय\s*[-:]?\s*|पाठ\s*[-:]?\s*)?(\d{1,3})(?:\s*[-:.)]|$)/i);
  if (mPrefix) return Number(mPrefix[1]);
  return null;
}

function resolveChapterRow(
  db: Database.Database,
  tableName: 'chapters' | 'c12_chapters',
  subject: string,
  rawChapter: string
): { id: number; chapter_number: number; title_hi: string; title_en: string } | null {
  const cleanSub = String(subject || '').trim().toLowerCase();
  const cleanCh = String(rawChapter || '').trim();
  if (!cleanSub || !cleanCh || cleanCh.toLowerCase() === 'all') return null;

  const chNum = parseChapterNumberFromLabel(cleanCh);
  if (chNum && Number.isInteger(chNum) && chNum > 0) {
    const byNum = db
      .prepare(
        `SELECT id, chapter_number, title_hi, title_en FROM ${tableName} WHERE subject_id = ? AND chapter_number = ? LIMIT 1`
      )
      .get(cleanSub, chNum) as any;
    if (byNum) return byNum;
  }

  const lower = cleanCh.toLowerCase();
  const allRows = db
    .prepare(
      `SELECT id, chapter_number, title_hi, title_en FROM ${tableName} WHERE subject_id = ? ORDER BY chapter_number ASC`
    )
    .all(cleanSub) as Array<{ id: number; chapter_number: number; title_hi: string; title_en: string }>;

  const exact = allRows.find(
    (r) =>
      String(r.title_hi || '').trim().toLowerCase() === lower ||
      String(r.title_en || '').trim().toLowerCase() === lower
  );
  if (exact) return exact;

  const stripped = lower.replace(/^\d+\s*[-:.]\s*/, '').trim();
  if (stripped) {
    const byStripped = allRows.find(
      (r) =>
        String(r.title_hi || '').trim().toLowerCase() === stripped ||
        String(r.title_en || '').trim().toLowerCase() === stripped
    );
    if (byStripped) return byStripped;
  }

  const partial = allRows.find((r) => {
    const hi = String(r.title_hi || '').trim().toLowerCase();
    const en = String(r.title_en || '').trim().toLowerCase();
    return (hi.length >= 3 && lower.includes(hi)) || (en.length >= 3 && lower.includes(en));
  });
  return partial || null;
}

/**
 * Fetches ALL rows from Supabase public.pdfs (the single source of truth)
 * and strictly reconciles local SQLite supabase-backed rows in cms_pdfs (Class 10)
 * and c12_pdfs (Class 12):
 *  - Inserts missing rows from public.pdfs
 *  - Removes stale supabase rows that were deleted from public.pdfs
 */
export async function syncChapterPdfsFromSupabase(
  db: Database.Database,
  opts?: { force?: boolean }
): Promise<{ syncedC10: number; syncedC12: number; removedC10: number; removedC12: number }> {
  const sb = getConfiguredSupabaseAdmin();
  if (!sb) return { syncedC10: 0, syncedC12: 0, removedC10: 0, removedC12: 0 };

  const now = Date.now();
  if (!opts?.force && lastSyncAt > 0 && now - lastSyncAt < SYNC_CACHE_TTL_MS) {
    return { syncedC10: 0, syncedC12: 0, removedC10: 0, removedC12: 0 };
  }
  if (syncInFlight) return syncInFlight;

  syncInFlight = (async () => {
    let syncedC10 = 0;
    let syncedC12 = 0;
    let removedC10 = 0;
    let removedC12 = 0;
    try {
      const { data: tableRows, error } = await sb
        .from('pdfs')
        .select('id, class_level, subject, chapter, year, file_name, file_url, storage_provider')
        .order('id', { ascending: true })
        .limit(5000);

      if (error || !Array.isArray(tableRows)) {
        console.warn('[Supabase pdfs sync] Query failed:', error?.message || 'no data');
        return { syncedC10: 0, syncedC12: 0, removedC10: 0, removedC12: 0 };
      }

      const activeC10Urls = new Set<string>();
      const activeC12Urls = new Set<string>();

      for (const row of tableRows as SupabasePdfRow[]) {
        const fileUrl = String(row.file_url || '').trim();
        if (!fileUrl) continue;

        const cls = String(row.class_level || '10').trim();
        const subject = String(row.subject || '').trim().toLowerCase();
        const chapterLabel = String(row.chapter || '').trim();
        const yearNum =
          row.year !== null && row.year !== undefined && Number.isFinite(Number(row.year)) && Number(row.year) > 0
            ? Math.round(Number(row.year))
            : null;
        const fileName = String(row.file_name || 'document.pdf').trim().slice(0, 250);
        const provider = String(row.storage_provider || 'supabase').trim().toLowerCase();
        const storagePath = extractPdfsBucketPath(fileUrl) || '';
        const mime = inferMimeFromName(storagePath || fileName, 'application/pdf');
        const displayTitle = chapterLabel
          ? `${chapterLabel}${yearNum ? ` (${yearNum})` : ''}`
          : fileName.replace(/\.(?:pdf|jpe?g|png|webp)$/i, '');

        if (cls === '12') {
          activeC12Urls.add(fileUrl);
          try {
            const exists = db
              .prepare("SELECT id FROM c12_pdfs WHERE storage_provider = 'supabase' AND storage_url = ? LIMIT 1")
              .get(fileUrl) as { id: number } | undefined;
            if (exists) continue;

            const chRow = resolveChapterRow(db, 'c12_chapters', subject, chapterLabel);
            const isPremium = chRow && chRow.chapter_number === 1 ? 0 : 1;

            db.prepare(
              `INSERT INTO c12_pdfs (
                subject_id, chapter_id, category, title_hi, title_en, filename, original_name,
                mime_type, size_bytes, is_premium, storage_url, storage_path, storage_provider, file_hash
              ) VALUES (?, ?, 'book', ?, ?, '', ?, ?, 0, ?, ?, ?, ?, '')`
            ).run(
              subject,
              chRow ? chRow.id : null,
              displayTitle,
              displayTitle,
              fileName,
              mime,
              isPremium,
              fileUrl,
              storagePath,
              provider === 'firebase' ? 'firebase' : provider === 'server' ? 'server' : 'supabase'
            );
            syncedC12 += 1;
          } catch {
            // c12_pdfs may not be initialized yet
          }
        } else {
          activeC10Urls.add(fileUrl);
          const chRow = resolveChapterRow(db, 'chapters', subject, chapterLabel);
          const contentType = yearNum ? 'pyq' : 'book';
          const isPremium = contentType === 'book' && chRow && chRow.chapter_number === 1 ? 0 : 1;

          const exists = db
            .prepare("SELECT id, is_premium FROM cms_pdfs WHERE storage_provider = 'supabase' AND storage_url = ? LIMIT 1")
            .get(fileUrl) as { id: number; is_premium: number } | undefined;
          if (exists) {
            if (Number(exists.is_premium) !== isPremium) {
              db.prepare("UPDATE cms_pdfs SET is_premium = ?, updated_at = datetime('now') WHERE id = ?").run(isPremium, exists.id);
            }
            continue;
          }

          db.prepare(
            `INSERT INTO cms_pdfs (
              title, title_en, description, subject, chapter_id, chapter, exam_year, content_type,
              storage_provider, pdf_filename, pdf_original_name, storage_path, storage_url,
              file_size_bytes, file_hash, is_premium, published, source, verified, uploaded_by,
              is_admin_uploaded, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'supabase', NULL, ?, ?, ?, 0, '', ?, 1, 'Supabase pdfs table', 1, 'MR, RITESH BABU', 1, datetime('now'))`
          ).run(
            displayTitle,
            displayTitle,
            `${chapterLabel || subject} — Supabase PDF`,
            subject,
            chRow ? chRow.id : null,
            chRow ? chRow.title_hi || chRow.title_en : chapterLabel,
            yearNum,
            contentType,
            fileName,
            storagePath || null,
            fileUrl,
            isPremium
          );
          syncedC10 += 1;
        }
      }

      // Remove any SQLite supabase row that no longer exists in public.pdfs
      const localC10Supa = db
        .prepare("SELECT id, storage_url FROM cms_pdfs WHERE storage_provider = 'supabase'")
        .all() as Array<{ id: number; storage_url: string | null }>;
      for (const r of localC10Supa) {
        if (!r.storage_url || !activeC10Urls.has(r.storage_url.trim())) {
          db.prepare('DELETE FROM cms_pdfs WHERE id = ?').run(r.id);
          removedC10 += 1;
        }
      }

      try {
        const localC12Supa = db
          .prepare("SELECT id, storage_url FROM c12_pdfs WHERE storage_provider = 'supabase'")
          .all() as Array<{ id: number; storage_url: string | null }>;
        for (const r of localC12Supa) {
          if (!r.storage_url || !activeC12Urls.has(r.storage_url.trim())) {
            db.prepare('DELETE FROM c12_pdfs WHERE id = ?').run(r.id);
            removedC12 += 1;
          }
        }
      } catch {
        // c12_pdfs may not be initialized yet
      }

      lastSyncAt = Date.now();
    } catch (err: any) {
      console.warn('[Supabase pdfs sync] Unexpected error:', err?.message || err);
    } finally {
      syncInFlight = null;
    }
    return { syncedC10, syncedC12, removedC10, removedC12 };
  })();

  return syncInFlight;
}

export async function streamSupabasePdfInline(
  res: Response,
  storagePathOrUrl: string,
  fallbackMime = 'application/pdf',
  originalName = 'document.pdf',
  opts?: { sendErrorOnMissing?: boolean }
): Promise<boolean> {
  const sendErrorOnMissing = opts?.sendErrorOnMissing !== false;
  const sb = getConfiguredSupabaseAdmin();
  if (!sb) {
    if (sendErrorOnMissing) {
      res.status(503).json({ error: 'Supabase Storage अभी कॉन्फ़िगर नहीं है।' });
    }
    return false;
  }
  const cleanPath = extractPdfsBucketPath(storagePathOrUrl);
  if (!cleanPath) {
    if (sendErrorOnMissing) {
      res.status(400).json({ error: 'अमान्य फ़ाइल पथ।' });
    }
    return false;
  }
  const { data, error } = await sb.storage.from('pdfs').download(cleanPath);
  if (error || !data) {
    if (sendErrorOnMissing) {
      res.status(404).json({ error: 'फ़ाइल Supabase Storage में नहीं मिली।' });
    }
    return false;
  }
  const arr = await data.arrayBuffer();
  const buf = Buffer.from(arr);
  const mime = inferMimeFromName(cleanPath, data.type || fallbackMime);
  const safeDispName = String(originalName || 'document.pdf')
    .replace(/[^a-zA-Z0-9._\- ]/g, '_')
    .slice(0, 120);
  res.setHeader('Content-Type', mime);
  res.setHeader('Content-Length', String(buf.length));
  res.setHeader('Content-Disposition', `inline; filename="${safeDispName || 'document.pdf'}"`);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'private, no-store');
  res.send(buf);
  return true;
}
