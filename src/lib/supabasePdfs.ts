import { ensureSupabaseClient } from './supabase.ts';
import { SUPABASE_LEGACY_ANON_KEY, SUPABASE_PROJECT_URL } from './supabaseConfig.ts';
import {
  MAX_PDF_UPLOAD_BYTES,
  MAX_PDF_UPLOAD_ERROR,
  getChunkUploadTarget,
  uploadFileChunkedToServer,
  uploadPdfToSupabaseTus,
} from './supabaseDirectUpload.ts';
import type { CmsPdfItem, SubjectId } from '../types.ts';

export const PDFS_BUCKET_NAME = 'pdfs';
export const PDFS_TABLE_NAME = 'pdfs';
export const SUPABASE_PDF_ID_OFFSET = 900_000_000;

const META_PREFIX = 'META_JSON::';

const SUBJECT_IDS: ReadonlySet<string> = new Set([
  'hindi',
  'english',
  'maths',
  'science',
  'social_science',
  'drawing',
]);

export interface SupabasePdfRecord {
  id: number | string;
  file_url: string;
  storage_path: string;
  title: string;
  section: string;
  subject: string;
  class_level: string;
  file_name: string;
  chapter_id: number | null;
  chapter_number: number | null;
  chapter: string;
  button_label: string;
  description: string;
  is_premium: number;
  created_at: string;
}

export interface SaveSupabasePdfInput {
  file_url: string;
  storage_path: string;
  title: string;
  section: string;
  subject: string;
  class_level?: '10' | '12';
  file_name: string;
  chapter_id?: number | null;
  chapter_number?: number | null;
  button_label?: string;
  description?: string;
  is_premium?: number;
}

export interface SupabaseQuickCardItem {
  id: number;
  supabase_pdf_id: number | string;
  storage_path: string;
  source: 'supabase_pdfs';
  title: string;
  description: string;
  section_label: string;
  button_label: string;
  target_url: string;
  image_url: string;
  pdf_url: string;
  pdf_name: string;
  media_type: 'pdf';
  is_premium: number;
  locked: boolean;
  subject?: string;
  created_at: string;
}

const SAFE_RELATIVE_PDF_URL_RE = /^\/api\/pdfs\/[a-zA-Z0-9._\-]+\.pdf(?:\?mode=view)?$/i;

export function isValidPublicPdfUrl(raw: unknown): boolean {
  const val = String(raw || '').trim();
  if (!val) return false;
  if (/^(blob:|data:|javascript:)/i.test(val)) return false;
  if (SAFE_RELATIVE_PDF_URL_RE.test(val)) return true;
  try {
    const parsed = new URL(val);
    return parsed.protocol === 'https:' && parsed.hostname.length > 0;
  } catch {
    return false;
  }
}

export function isServerRelativePdfUrl(raw: unknown): boolean {
  return SAFE_RELATIVE_PDF_URL_RE.test(String(raw || '').trim());
}

export function extractPdfStoragePath(
  fileUrl?: string | null,
  storagePath?: string | null
): string {
  const direct = String(storagePath || '').trim().replace(/^\/+/, '');
  if (direct && !direct.includes('..') && !/^https?:\/\//i.test(direct)) {
    return direct.replace(/^pdfs\//i, '');
  }
  const url = String(fileUrl || '').trim();
  if (!url) return '';
  const match = url.match(/\/storage\/v1\/object\/(?:public|sign|authenticated)\/pdfs\/([^?#]+)/i);
  if (!match || !match[1]) return '';
  try {
    const decoded = decodeURIComponent(match[1]).replace(/^\/+/, '');
    return decoded.includes('..') ? '' : decoded;
  } catch {
    return '';
  }
}

function sanitizeStorageSegment(raw: string, fallback: string): string {
  const cleaned = String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '');
  return cleaned || fallback;
}

function sanitizePdfFileName(raw: string): string {
  const trimmed = String(raw || 'document.pdf').trim();
  const safe = trimmed.replace(/[^a-zA-Z0-9._\-\u0900-\u097F ]/g, '_').slice(0, 120);
  if (!safe) return 'document.pdf';
  return safe.toLowerCase().endsWith('.pdf') ? safe : `${safe}.pdf`;
}

function encodeStoragePath(objectPath: string): string {
  return objectPath
    .split('/')
    .map((seg) => encodeURIComponent(seg))
    .join('/');
}

function inferSubjectFromText(haystack: string): string {
  const hay = haystack.toLowerCase();
  if (/(^|[\s\-_/])(hindi|हिन्दी|हिंदी)([\s\-_/]|$)/i.test(hay)) return 'hindi';
  if (/(^|[\s\-_/])(english|अंग्रेजी|अंग्रेज़ी)([\s\-_/]|$)/i.test(hay)) return 'english';
  if (/(^|[\s\-_/])(maths?|mathematics|गणित)([\s\-_/]|$)/i.test(hay)) return 'maths';
  if (/(^|[\s\-_/])(science|विज्ञान)([\s\-_/]|$)/i.test(hay)) return 'science';
  if (/(social[\s_-]*science|sst|सामाजिक[\s_-]*विज्ञान)/i.test(hay)) return 'social_science';
  if (/(^|[\s\-_/])(drawing|kala|art|कला|चित्रकला)([\s\-_/]|$)/i.test(hay)) return 'drawing';
  return 'general';
}

function normalizeSubjectId(raw?: string | null, fallbackTitle = ''): SubjectId {
  const s = String(raw || '').trim().toLowerCase();
  if (SUBJECT_IDS.has(s)) return s as SubjectId;
  const inferred = inferSubjectFromText(s || fallbackTitle);
  if (SUBJECT_IDS.has(inferred)) return inferred as SubjectId;
  return 'hindi';
}

function encodeChapterMeta(input: SaveSupabasePdfInput): string {
  const payload = {
    title: input.title.trim(),
    section: input.section.trim() || 'नया अपडेट',
    chapter_id: input.chapter_id ?? null,
    chapter_number: input.chapter_number ?? null,
    button_label: (input.button_label || 'PDF Kholo').trim(),
    description: (input.description || '').trim(),
    is_premium: input.is_premium ?? 1,
    storage_path: input.storage_path || '',
    created_at: new Date().toISOString(),
  };
  return `${META_PREFIX}${JSON.stringify(payload)}`;
}

function decodeChapterMeta(rawChapter: unknown): {
  title?: string;
  section?: string;
  chapter_id?: number | null;
  chapter_number?: number | null;
  button_label?: string;
  description?: string;
  is_premium?: number;
  storage_path?: string;
  created_at?: string;
  plainChapter: string;
} {
  const s = String(rawChapter || '').trim();
  if (!s.startsWith(META_PREFIX)) {
    return { plainChapter: s };
  }
  try {
    const parsed = JSON.parse(s.slice(META_PREFIX.length));
    if (parsed && typeof parsed === 'object') {
      return {
        title: typeof parsed.title === 'string' ? parsed.title : undefined,
        section: typeof parsed.section === 'string' ? parsed.section : undefined,
        chapter_id: parsed.chapter_id != null ? Number(parsed.chapter_id) : null,
        chapter_number: parsed.chapter_number != null ? Number(parsed.chapter_number) : null,
        button_label: typeof parsed.button_label === 'string' ? parsed.button_label : undefined,
        description: typeof parsed.description === 'string' ? parsed.description : undefined,
        is_premium: parsed.is_premium != null ? Number(parsed.is_premium) : undefined,
        storage_path: typeof parsed.storage_path === 'string' ? parsed.storage_path : undefined,
        created_at: typeof parsed.created_at === 'string' ? parsed.created_at : undefined,
        plainChapter:
          parsed.chapter_number != null
            ? `Ch ${parsed.chapter_number}`
            : String(parsed.title || ''),
      };
    }
  } catch {
    // ignore malformed metadata
  }
  return { plainChapter: s };
}

function isMissingColumnError(err: { code?: string; message?: string } | null | undefined): boolean {
  if (!err) return false;
  const code = String(err.code || '').toUpperCase();
  const msg = String(err.message || '').toLowerCase();
  return (
    code === 'PGRST204' ||
    code === '42703' ||
    msg.includes('could not find the') ||
    msg.includes('column') && msg.includes('does not exist')
  );
}

function uploadViaPublicXhr(params: {
  objectPath: string;
  file: File;
  onProgress?: (percent: number, loaded: number, total: number) => void;
  signal?: AbortSignal;
}): Promise<void> {
  const { objectPath, file, onProgress, signal } = params;
  const encodedPath = encodeStoragePath(objectPath);
  const endpoint = `${SUPABASE_PROJECT_URL.replace(/\/+$/, '')}/storage/v1/object/${PDFS_BUCKET_NAME}/${encodedPath}`;

  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new Error('Upload cancel kiya gaya.'));
      return;
    }
    const xhr = new XMLHttpRequest();
    xhr.open('POST', endpoint, true);
    xhr.setRequestHeader('apikey', SUPABASE_LEGACY_ANON_KEY);
    xhr.setRequestHeader('Authorization', `Bearer ${SUPABASE_LEGACY_ANON_KEY}`);
    xhr.setRequestHeader('Content-Type', 'application/pdf');
    xhr.setRequestHeader('x-upsert', 'false');
    xhr.timeout = 180_000;

    const onAbort = () => {
      try {
        xhr.abort();
      } catch {
        // ignore
      }
      reject(new Error('Upload cancel kiya gaya.'));
    };
    if (signal) signal.addEventListener('abort', onAbort, { once: true });

    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable && ev.total > 0 && onProgress) {
        onProgress(Math.min(98, Math.round((ev.loaded / ev.total) * 98)), ev.loaded, ev.total);
      }
    };
    xhr.onload = () => {
      if (signal) signal.removeEventListener('abort', onAbort);
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress?.(100, file.size, file.size);
        resolve();
      } else {
        reject(new Error(`HTTP ${xhr.status}: ${(xhr.responseText || '').slice(0, 180)}`));
      }
    };
    xhr.onerror = () => {
      if (signal) signal.removeEventListener('abort', onAbort);
      reject(new Error('Network error'));
    };
    xhr.ontimeout = () => {
      if (signal) signal.removeEventListener('abort', onAbort);
      reject(new Error('Upload timeout'));
    };
    xhr.send(file);
  });
}

export async function uploadPdfToSupabaseBucket(params: {
  file: File;
  folder?: string;
  onProgress?: (percent: number, loaded: number, total: number) => void;
  onStage?: (stage: 'uploading' | 'saving', percent: number, loaded: number, total: number) => void;
  signal?: AbortSignal;
}): Promise<{
  file_url: string;
  storage_path: string;
  file_name: string;
  size_bytes: number;
  provider?: 'supabase' | 'server';
}> {
  const { file, folder = 'uploads', onProgress, onStage, signal } = params;
  if (!file || file.size <= 0) {
    throw new Error('Upload Fail - Dobara Try Karo');
  }
  if (file.size > MAX_PDF_UPLOAD_BYTES) {
    throw new Error(MAX_PDF_UPLOAD_ERROR);
  }
  const lowerName = (file.name || '').toLowerCase();
  if (!lowerName.endsWith('.pdf') && file.type !== 'application/pdf') {
    throw new Error('Upload Fail - Dobara Try Karo');
  }

  const safeFolder = sanitizeStorageSegment(folder, 'uploads');
  const displayFileName = sanitizePdfFileName(file.name);
  const safeStorageLeaf = sanitizeStorageSegment(
    displayFileName.replace(/\.pdf$/i, ''),
    'document'
  ).slice(0, 60);
  const uniquePrefix = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  const objectPath = `${safeFolder}/${uniquePrefix}-${safeStorageLeaf}.pdf`;

  const emitProgress = (percent: number, loaded: number, total: number) => {
    const safePct = Math.max(0, Math.min(99, percent));
    onProgress?.(safePct, loaded, total);
    onStage?.(safePct >= 98 ? 'saving' : 'uploading', safePct, loaded, total);
  };

  // 1) Try Supabase Storage first:
  //    - Files > 5 MB use 6 MB resumable TUS (Free Tier 50 MB cap fails fast with 413 in <0.5s, NOT at 98%)
  //    - Files <= 5 MB use fast direct XHR POST
  const client = await ensureSupabaseClient();
  let supabaseUploaded = false;

  try {
    if (file.size > 5 * 1024 * 1024) {
      await uploadPdfToSupabaseTus({
        file,
        bucket: 'pdfs',
        objectPath,
        supabaseUrl: SUPABASE_PROJECT_URL,
        authKey: SUPABASE_LEGACY_ANON_KEY,
        contentType: 'application/pdf',
        signal,
        onProgress: (loaded, total) => {
          const safeTotal = Math.max(total, file.size, 1);
          const pct = Math.min(98, Math.round((loaded / safeTotal) * 98));
          emitProgress(pct, Math.min(loaded, file.size), safeTotal);
        },
        onSaving: () => {
          onProgress?.(99, file.size, file.size);
          onStage?.('saving', 99, file.size, file.size);
        },
      });
      supabaseUploaded = true;
    } else {
      await uploadViaPublicXhr({
        objectPath,
        file,
        signal,
        onProgress: (percent, loaded, total) => {
          const pct = Math.min(98, percent);
          emitProgress(pct, loaded, total);
        },
      });
      supabaseUploaded = true;
    }
  } catch (supaErr: any) {
    if (signal?.aborted || String(supaErr?.message || '').toLowerCase().includes('cancel')) {
      throw new Error('Upload Fail - Dobara Try Karo');
    }
    supabaseUploaded = false;
  }

  if (supabaseUploaded && client) {
    const { data: pub } = client.storage.from(PDFS_BUCKET_NAME).getPublicUrl(objectPath);
    const publicUrl = String(pub?.publicUrl || '').trim();
    if (isValidPublicPdfUrl(publicUrl) && publicUrl.includes(`/storage/v1/object/public/${PDFS_BUCKET_NAME}/`)) {
      onStage?.('saving', 99, file.size, file.size);
      return {
        file_url: publicUrl,
        storage_path: objectPath,
        file_name: displayFileName,
        size_bytes: file.size,
        provider: 'supabase',
      };
    }
  }

  // 2) Seamless fallback to 5 MB Resumable Server Chunked Upload (handles 50 MB – 200 MB reliably!)
  try {
    const inferred = getChunkUploadTarget('pdf', folder);
    const chunkRes = await uploadFileChunkedToServer({
      file,
      kind: 'pdf',
      originalName: displayFileName,
      contentType: 'application/pdf',
      classLevel: inferred.classLevel,
      target: inferred.target,
      signal,
      onProgress: (bytesUploaded, bytesTotal) => {
        const safeTotal = Math.max(bytesTotal, file.size, 1);
        const pct = Math.min(98, Math.round((bytesUploaded / safeTotal) * 98));
        emitProgress(pct, Math.min(bytesUploaded, file.size), safeTotal);
      },
      onSaving: () => {
        onProgress?.(99, file.size, file.size);
        onStage?.('saving', 99, file.size, file.size);
      },
    });
    if (!isValidPublicPdfUrl(chunkRes.publicUrl)) {
      throw new Error('Upload Fail - Dobara Try Karo');
    }
    return {
      file_url: chunkRes.publicUrl,
      storage_path: chunkRes.filename || chunkRes.objectPath,
      file_name: chunkRes.originalName || displayFileName,
      size_bytes: chunkRes.sizeBytes || file.size,
      provider: 'server',
    };
  } catch (err: any) {
    if (err instanceof Error && err.message === MAX_PDF_UPLOAD_ERROR) {
      throw err;
    }
    throw new Error('Upload Fail - Dobara Try Karo');
  }
}

export async function removePdfFileFromSupabaseBucket(
  fileUrl?: string | null,
  storagePath?: string | null
): Promise<void> {
  const path = extractPdfStoragePath(fileUrl, storagePath);
  if (!path) return;
  const client = await ensureSupabaseClient();
  if (!client) return;
  await client.storage.from(PDFS_BUCKET_NAME).remove([path]).catch(() => {});
}

export function mapRawRowToSupabasePdfRecord(row: any): SupabasePdfRecord | null {
  if (!row || row.id == null) return null;
  const fileUrl = String(row.file_url || row.storage_url || '').trim();
  if (!isValidPublicPdfUrl(fileUrl)) return null;

  const meta = decodeChapterMeta(row.chapter);
  const fileName = String(row.file_name || row.pdf_original_name || 'document.pdf').trim();
  const title =
    String(row.title || '').trim() ||
    meta.title ||
    fileName.replace(/\.pdf$/i, '') ||
    'PDF Document';
  const section =
    String(row.section || row.section_label || '').trim() ||
    meta.section ||
    'नया अपडेट';
  const rawSubject = String(row.subject || '').trim();
  const subject = rawSubject || inferSubjectFromText(`${title} ${fileName} ${section}`);
  const chapterId =
    row.chapter_id != null && Number.isFinite(Number(row.chapter_id))
      ? Number(row.chapter_id)
      : meta.chapter_id ?? null;
  const chapterNumber =
    row.chapter_number != null && Number.isFinite(Number(row.chapter_number))
      ? Number(row.chapter_number)
      : meta.chapter_number ?? null;

  return {
    id: row.id,
    file_url: fileUrl,
    storage_path:
      String(row.storage_path || '').trim() ||
      meta.storage_path ||
      extractPdfStoragePath(fileUrl),
    title,
    section,
    subject,
    class_level: String(row.class_level || '10'),
    file_name: fileName,
    chapter_id: chapterId,
    chapter_number: chapterNumber,
    chapter: meta.plainChapter,
    button_label: String(row.button_label || meta.button_label || 'PDF Kholo').trim() || 'PDF Kholo',
    description: String(row.description || meta.description || '').trim(),
    is_premium:
      row.is_premium != null ? (Number(row.is_premium) === 0 ? 0 : 1) : (meta.is_premium ?? 1),
    created_at: String(row.created_at || meta.created_at || new Date().toISOString()),
  };
}

export async function savePdfRecordToSupabaseTable(
  input: SaveSupabasePdfInput
): Promise<SupabasePdfRecord> {
  if (!isValidPublicPdfUrl(input.file_url)) {
    throw new Error('Upload Fail - Dobara Try Karo');
  }
  const client = await ensureSupabaseClient();
  if (!client) {
    await removePdfFileFromSupabaseBucket(input.file_url, input.storage_path);
    throw new Error('Upload Fail - Dobara Try Karo');
  }

  const encodedChapter = encodeChapterMeta(input);
  const classLevel = input.class_level === '12' ? '12' : '10';
  const subject = String(input.subject || 'general').trim() || 'general';
  const title = String(input.title || '').trim() || input.file_name.replace(/\.pdf$/i, '') || 'PDF Document';
  const section = String(input.section || 'नया अपडेट').trim() || 'नया अपडेट';
  const isServerPdf = isServerRelativePdfUrl(input.file_url);
  const storageProvider = isServerPdf ? 'server' : 'supabase';

  const cleanupOnFailure = async () => {
    if (!isServerPdf) {
      await removePdfFileFromSupabaseBucket(input.file_url, input.storage_path);
    }
  };

  // Try richest schema first, then fall back cleanly ONLY on missing-column schema mismatch (PGRST204 / 42703)
  const candidatePayloads: Array<Record<string, unknown>> = [
    {
      file_url: input.file_url,
      title,
      section,
      subject,
      class_level: classLevel,
      chapter: encodedChapter,
      file_name: input.file_name,
      storage_provider: storageProvider,
      storage_path: input.storage_path,
      chapter_id: input.chapter_id ?? null,
      chapter_number: input.chapter_number ?? null,
      button_label: (input.button_label || 'PDF Kholo').trim(),
      description: (input.description || '').trim(),
      is_premium: input.is_premium ?? 1,
    },
    {
      file_url: input.file_url,
      title,
      section,
      subject,
      file_name: input.file_name,
      storage_provider: storageProvider,
    },
    {
      file_url: input.file_url,
      title,
      section,
      subject,
    },
    {
      class_level: classLevel,
      subject,
      chapter: encodedChapter,
      file_name: input.file_name,
      file_url: input.file_url,
      storage_provider: storageProvider,
    },
  ];

  for (const payload of candidatePayloads) {
    const { data, error } = await client
      .from(PDFS_TABLE_NAME)
      .insert(payload)
      .select('*')
      .single();

    if (!error && data) {
      const mapped = mapRawRowToSupabasePdfRecord(data);
      if (mapped) {
        return {
          ...mapped,
          title: mapped.title || title,
          section: mapped.section || section,
          subject: mapped.subject || subject,
          storage_path: mapped.storage_path || input.storage_path,
          chapter_id: mapped.chapter_id ?? input.chapter_id ?? null,
          chapter_number: mapped.chapter_number ?? input.chapter_number ?? null,
          button_label: mapped.button_label || input.button_label || 'PDF Kholo',
          description: mapped.description || input.description || '',
          is_premium: input.is_premium ?? mapped.is_premium,
        };
      }
    }

    if (error && !isMissingColumnError(error)) {
      await cleanupOnFailure();
      throw new Error('Upload Fail - Dobara Try Karo');
    }
  }

  await cleanupOnFailure();
  throw new Error('Upload Fail - Dobara Try Karo');
}

export async function listPdfRecordsFromSupabaseTable(filter?: {
  section?: string;
  excludeSection?: string;
  subject?: string;
}): Promise<SupabasePdfRecord[]> {
  const client = await ensureSupabaseClient();
  if (!client) return [];

  const { data, error } = await client.from(PDFS_TABLE_NAME).select('*');
  if (error || !Array.isArray(data)) {
    return [];
  }

  const out: SupabasePdfRecord[] = [];
  for (const raw of data) {
    const rec = mapRawRowToSupabasePdfRecord(raw);
    if (!rec) continue;
    if (filter?.section && rec.section.toLowerCase() !== filter.section.toLowerCase()) continue;
    if (filter?.excludeSection && rec.section.toLowerCase() === filter.excludeSection.toLowerCase()) continue;
    if (filter?.subject && rec.subject.toLowerCase() !== filter.subject.toLowerCase()) continue;
    out.push(rec);
  }

  return out.sort((a, b) => {
    const ta = new Date(a.created_at || 0).getTime() || 0;
    const tb = new Date(b.created_at || 0).getTime() || 0;
    if (tb !== ta) return tb - ta;
    return Number(b.id) - Number(a.id);
  });
}

export async function deletePdfRecordFromSupabase(record: {
  id: number | string;
  file_url?: string | null;
  storage_path?: string | null;
}): Promise<void> {
  const client = await ensureSupabaseClient();
  if (!client) {
    throw new Error('Delete fail — Supabase connect nahi hua.');
  }

  const realId =
    typeof record.id === 'number' && record.id < -SUPABASE_PDF_ID_OFFSET
      ? Math.abs(record.id) - SUPABASE_PDF_ID_OFFSET
      : record.id;

  const { error } = await client
    .from(PDFS_TABLE_NAME)
    .delete()
    .eq('id', realId);

  if (error) {
    throw new Error(error.message || 'Supabase se PDF delete nahi ho paya.');
  }

  await removePdfFileFromSupabaseBucket(record.file_url, record.storage_path);
}

export function getSyntheticSupabasePdfId(realId: number | string): number {
  const num = Number(realId);
  if (Number.isFinite(num) && num > 0) {
    return -(SUPABASE_PDF_ID_OFFSET + Math.floor(num));
  }
  const s = String(realId || '');
  let hash = 0;
  for (let i = 0; i < s.length; i++) {
    hash = ((hash << 5) - hash + s.charCodeAt(i)) | 0;
  }
  return -(SUPABASE_PDF_ID_OFFSET + (Math.abs(hash) % 90_000_000) + 1);
}

export function mapSupabasePdfToQuickCard(
  rec: SupabasePdfRecord,
  canAccessPremium: boolean
): SupabaseQuickCardItem {
  const isPrem = rec.is_premium === 0 ? 0 : 1;
  const locked = isPrem === 1 && !canAccessPremium;
  return {
    id: getSyntheticSupabasePdfId(rec.id),
    supabase_pdf_id: rec.id,
    storage_path: rec.storage_path,
    source: 'supabase_pdfs',
    title: rec.title,
    description: locked ? rec.description.slice(0, 110) : rec.description,
    section_label: rec.section || 'नया अपडेट',
    button_label: rec.button_label || 'PDF Kholo',
    target_url: '',
    image_url: '',
    pdf_url: locked ? '' : rec.file_url,
    pdf_name: rec.file_name,
    media_type: 'pdf',
    is_premium: isPrem,
    locked,
    subject: rec.subject,
    created_at: rec.created_at,
  };
}

export function mapSupabasePdfToCmsPdf(
  rec: SupabasePdfRecord,
  canAccessPremium: boolean
): CmsPdfItem & { supabase_pdf_id: number | string; storage_source?: 'supabase_pdfs' } {
  const isPrem = rec.is_premium === 0 ? 0 : 1;
  const locked = isPrem === 1 && !canAccessPremium;
  const isServerPdf = isServerRelativePdfUrl(rec.file_url);
  const serverFileMatch = isServerPdf ? rec.file_url.match(/^\/api\/pdfs\/([a-zA-Z0-9._\-]+\.pdf)/i) : null;
  return {
    id: getSyntheticSupabasePdfId(rec.id),
    supabase_pdf_id: rec.id,
    storage_source: 'supabase_pdfs',
    title: rec.title,
    description: rec.description,
    subject: normalizeSubjectId(rec.subject, rec.title),
    chapter_id: rec.chapter_id,
    chapter_number: rec.chapter_number,
    chapter: rec.chapter || (rec.chapter_number ? `Ch ${rec.chapter_number}` : ''),
    exam_year: null,
    content_type: 'book',
    storage_provider: isServerPdf ? 'server' : 'supabase',
    pdf_filename: serverFileMatch ? serverFileMatch[1] : null,
    pdf_original_name: rec.file_name,
    storage_path: rec.storage_path || (isServerPdf ? (serverFileMatch?.[1] || '') : extractPdfStoragePath(rec.file_url)),
    storage_url: locked ? null : rec.file_url,
    bookPdfUrl: locked ? null : rec.file_url,
    file_size_bytes: 0,
    file_hash: '',
    is_premium: isPrem,
    published: true,
    is_admin_uploaded: true,
    source: 'supabase_pdfs',
    verified: true,
    uploaded_by: 'admin',
    created_at: rec.created_at,
    locked,
  };
}
