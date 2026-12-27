import { useCallback, useEffect, useState } from 'react';
import { ExternalLink, FileText, Image as ImageIcon, Link2, Megaphone, Sparkles } from 'lucide-react';
import type { Language } from '../types.ts';
import { apiRequest, t } from '../lib/api.ts';

export interface AppControlItem {
  id: number;
  item_type: 'card' | 'button' | 'notice' | 'notes' | 'mcq' | 'pyq_paper' | 'link' | 'photo';
  target_page: 'home' | 'notes' | 'pyq' | 'mcq' | 'all';
  title: string;
  body: string;
  link_url: string;
  image_url: string;
  button_color: 'yellow' | 'green' | 'blue' | 'red';
  created_at: string;
}

function getSafeHref(raw: string): string | null {
  const val = String(raw || '').trim();
  if (!val) return null;
  if (val.startsWith('/') && !val.startsWith('//')) return val;
  try {
    const parsed = new URL(val);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    return null;
  }
  return null;
}

function getSafeImgSrc(raw: string): string | null {
  const val = String(raw || '').trim();
  if (!val) return null;
  if (val.startsWith('/assets/app-control/') && !val.includes('..')) return val;
  return null;
}

const COLOR_BUTTON_CLASSES: Record<AppControlItem['button_color'], string> = {
  yellow: 'bg-[#D9A93E] text-[#071124] hover:bg-[#E8BE59]',
  green: 'bg-emerald-500 text-[#051410] hover:bg-emerald-400',
  blue: 'bg-sky-500 text-[#041322] hover:bg-sky-400',
  red: 'bg-rose-500 text-white hover:bg-rose-400',
};

const COLOR_BORDER_CLASSES: Record<AppControlItem['button_color'], string> = {
  yellow: 'border-[#D9A93E]/60',
  green: 'border-emerald-500/50',
  blue: 'border-sky-500/50',
  red: 'border-rose-500/50',
};

const TYPE_LABEL_MAP: Record<AppControlItem['item_type'], string> = {
  card: 'Card',
  button: 'Button',
  notice: 'Notice',
  notes: 'Notes',
  mcq: 'MCQ',
  pyq_paper: 'PYQ Paper',
  link: 'Link',
  photo: 'Photo',
};

function renderTypeIcon(type: AppControlItem['item_type']) {
  if (type === 'notice') return <Megaphone className="h-4 w-4 text-[#E8BE59]" />;
  if (type === 'photo') return <ImageIcon className="h-4 w-4 text-[#E8BE59]" />;
  if (type === 'link') return <Link2 className="h-4 w-4 text-[#E8BE59]" />;
  if (type === 'notes' || type === 'pyq_paper' || type === 'mcq') {
    return <FileText className="h-4 w-4 text-[#E8BE59]" />;
  }
  return <Sparkles className="h-4 w-4 text-[#E8BE59]" />;
}

export function AppControlItemsStrip({
  page,
  lang = 'hi',
}: {
  page: 'home' | 'notes' | 'pyq' | 'mcq' | 'other';
  lang?: Language;
}) {
  const [items, setItems] = useState<AppControlItem[]>([]);

  const loadItems = useCallback(async () => {
    try {
      const res = await apiRequest<{ items: AppControlItem[] }>(
        `/api/app-control-items?page=${encodeURIComponent(page)}`
      );
      setItems(Array.isArray(res?.items) ? res.items : []);
    } catch {
      // keep existing items silently if offline/transient error
    }
  }, [page]);

  useEffect(() => {
    loadItems();
  }, [loadItems]);

  useEffect(() => {
    const handler = () => {
      loadItems();
    };
    window.addEventListener('app-control-updated', handler);
    return () => window.removeEventListener('app-control-updated', handler);
  }, [loadItems]);

  if (items.length === 0) return null;

  return (
    <section className="mb-6 space-y-3" aria-label="App Updates">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {items.map((item) => {
          const safeHref = getSafeHref(item.link_url);
          const safeImg = getSafeImgSrc(item.image_url);
          const btnClass = COLOR_BUTTON_CLASSES[item.button_color] || COLOR_BUTTON_CLASSES.yellow;
          const borderClass = COLOR_BORDER_CLASSES[item.button_color] || COLOR_BORDER_CLASSES.yellow;
          const isExternal = safeHref ? /^https?:\/\//i.test(safeHref) : false;

          if (item.item_type === 'button') {
            return (
              <div
                key={item.id}
                className={`flex flex-col justify-between gap-3 rounded-2xl border ${borderClass} bg-[#0B1830] p-4`}
              >
                <div className="flex items-start gap-2.5">
                  {renderTypeIcon(item.item_type)}
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-[#F4F1E8] break-words">{item.title}</p>
                    {item.body && (
                      <p className="mt-1 text-xs leading-relaxed text-[#C7C4B8] whitespace-pre-wrap break-words">
                        {item.body}
                      </p>
                    )}
                  </div>
                </div>
                {safeImg && (
                  <img
                    src={safeImg}
                    alt={item.title}
                    className="max-h-56 w-full rounded-xl border border-[#1E3766] object-cover"
                    loading="lazy"
                  />
                )}
                {safeHref ? (
                  <a
                    href={safeHref}
                    target={isExternal ? '_blank' : undefined}
                    rel={isExternal ? 'noopener noreferrer' : undefined}
                    className={`inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition-colors ${btnClass}`}
                  >
                    <span>{item.title}</span>
                    {isExternal && <ExternalLink className="h-3.5 w-3.5" />}
                  </a>
                ) : (
                  <div
                    className={`inline-flex min-h-[42px] w-full items-center justify-center rounded-xl px-4 py-2 text-xs font-bold ${btnClass}`}
                  >
                    {item.title}
                  </div>
                )}
              </div>
            );
          }

          return (
            <div
              key={item.id}
              className={`rounded-2xl border ${borderClass} bg-[#0B1830] p-4 ${
                item.item_type === 'notice' || item.item_type === 'photo' ? 'sm:col-span-2' : ''
              }`}
            >
              <div className="flex items-center gap-2">
                {renderTypeIcon(item.item_type)}
                <span className="text-[11px] font-bold uppercase tracking-wide text-[#E8BE59]">
                  {TYPE_LABEL_MAP[item.item_type] || 'Update'}
                </span>
              </div>
              <h3 className="mt-2 text-base font-bold text-[#F4F1E8] break-words">{item.title}</h3>
              {item.body && (
                <p className="mt-1.5 text-sm leading-relaxed text-[#C7C4B8] whitespace-pre-wrap break-words">
                  {item.body}
                </p>
              )}
              {safeImg && (
                <div className="mt-3 overflow-hidden rounded-xl border border-[#1E3766] bg-[#071124]">
                  <img
                    src={safeImg}
                    alt={item.title}
                    className="max-h-[420px] w-full object-contain"
                    loading="lazy"
                  />
                </div>
              )}
              {safeHref && (
                <div className="mt-3">
                  <a
                    href={safeHref}
                    target={isExternal ? '_blank' : undefined}
                    rel={isExternal ? 'noopener noreferrer' : undefined}
                    className={`inline-flex min-h-[40px] items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition-colors ${btnClass}`}
                  >
                    <span>
                      {item.item_type === 'link'
                        ? t(lang, 'Link Kholo', 'Open Link')
                        : t(lang, 'Dekho', 'View')}
                    </span>
                    {isExternal && <ExternalLink className="h-3.5 w-3.5" />}
                  </a>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
