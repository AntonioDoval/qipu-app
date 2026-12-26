'use client';

// Add → Google Docs: the picked Docs, each brought in one of three ways.
//   Source: a read-only copy of its text, still linked to the Doc (edit in Docs, then "Update").
//   Note:   an editable copy in Qipu; from then on it has nothing to do with the Doc.
//   PDF:    Drive turns it into a PDF, which goes through the usual upload (kind, details).
// Qipu never changes the Doc.

import { useState } from 'react';
import { useNavigation } from '@/components/shell/NavigationProvider';
import { useTranslations } from 'next-intl';
import { Check, Loader2, PdfIcon, X } from '@/components/ui/icons';
import { getData } from '@/data';
import type { Item } from '@/data/types';
import { Modal } from '@/components/ui/Modal';
import { useToast } from '@/components/ui/Toaster';
import { useLibrary } from '@/components/library/LibraryProvider';
import { useUploads } from '@/components/upload/UploadProvider';
import { cleanDocMarkdown, googleDocLink } from '@/lib/googleDocs';
import { freeTitle, noteTitles } from '@/lib/noteFrom';
import type { PickerDoc } from '@/lib/google/picker';
import { itemHref } from '@/lib/itemHref';

type Way = 'source' | 'note' | 'pdf';
const WAYS: Way[] = ['source', 'note', 'pdf'];

interface Row {
  doc: PickerDoc;
  way: Way;
  /** Already in the library from this Doc: skipped unless the user says to add it again. */
  existing: Item | null;
  again: boolean;
  state: 'waiting' | 'working' | 'done' | 'error';
  error?: string;
}

export function GoogleDocsDialog(props: { docs: PickerDoc[]; onClose: () => void }) {
  const t = useTranslations('googleDocs');
  const tCommon = useTranslations('common');
  const lib = useLibrary();
  const uploads = useUploads();
  const nav = useNavigation();
  const { toast } = useToast();
  const [rows, setRows] = useState<Row[]>(() =>
    props.docs.map((doc) => ({
      doc,
      way: 'source',
      existing: lib.items.find((i) => googleDocLink(i)?.fileId === doc.id) ?? null,
      again: false,
      state: 'waiting',
    })),
  );
  const [busy, setBusy] = useState(false);
  const change = (i: number, patch: Partial<Row>) => setRows((list) => list.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const chosen = rows.filter((r) => r.state !== 'done' && (!r.existing || r.again));

  const run = async () => {
    setBusy(true);
    const created: Item[] = [];
    const pdfs: File[] = [];
    let failed = false;
    const titles = noteTitles(lib.items);
    for (const [i, r] of rows.entries()) {
      if (r.state === 'done' || (r.existing && !r.again)) continue;
      change(i, { state: 'working', error: undefined });
      try {
        if (r.way === 'pdf') {
          const blob = await getData().googleDocPdf(r.doc.id);
          pdfs.push(new File([blob], `${r.doc.name.replace(/[\\/:*?"<>|]/g, '-')}.pdf`, { type: 'application/pdf' }));
        } else {
          const doc = await getData().readGoogleDoc(r.doc.id);
          const body = cleanDocMarkdown(doc.markdown);
          let item: Item;
          if (r.way === 'source') {
            item = await getData().createItem({
              kind: 'source',
              type: 'document',
              title: doc.name,
              contentSource: 'pasted',
              body,
              metadata: { googleDoc: { fileId: doc.fileId, importedAt: new Date().toISOString(), modifiedTime: doc.modifiedTime } },
            });
          } else {
            const title = freeTitle(doc.name, titles);
            titles.push(title);
            item = await getData().createItem({ kind: 'note', type: 'note', title, body });
          }
          lib.upsertItem(item);
          created.push(item);
        }
        change(i, { state: 'done' });
      } catch (e) {
        failed = true;
        change(i, { state: 'error', error: e instanceof Error ? e.message : String(e) });
      }
    }
    setBusy(false);
    if (failed) return; // stay open: the rows say what went wrong; "Try again" retries those
    // Notes made from Docs may mention other items: reload so links and tags show everywhere.
    if (created.some((c) => c.kind === 'note')) void lib.reload();
    props.onClose();
    if (pdfs.length) void uploads.upload(pdfs);
    else if (created.length === 1) nav.go(itemHref(created[0].id), created[0].title);
    else if (created.length) toast(t('added', { count: created.length }));
  };

  const footer = (
    <>
      <button type="button" onClick={props.onClose} disabled={busy} className="rounded-md px-3 py-1.5 text-[13px] text-sage hover:bg-sand disabled:opacity-50">
        {tCommon('cancel')}
      </button>
      <button
        type="button"
        onClick={() => void run()}
        disabled={busy || chosen.length === 0}
        className="flex items-center gap-1.5 rounded-md bg-accent px-3 py-1.5 text-[13px] text-paper hover:opacity-90 disabled:opacity-50"
      >
        {busy && <Loader2 size={14} className="animate-spin" />}
        {rows.some((r) => r.state === 'error') ? tCommon('retry') : t('add', { count: chosen.length })}
      </button>
    </>
  );

  return (
    <Modal title={t('title', { count: rows.length })} onClose={props.onClose} busy={busy} width="max-w-[640px]" footer={footer}>
      <ul className="flex flex-col gap-3">
        {rows.map((r, i) => {
          const skipped = !!r.existing && !r.again;
          return (
            <li key={r.doc.id} className="flex flex-col gap-2 rounded-lg border border-dust bg-surface p-3">
              <div className="flex items-start gap-2">
                <PdfIcon size={16} className="mt-0.5 shrink-0 text-accent" />
                <span className={`min-w-0 flex-1 text-[14px] ${skipped ? 'text-stone' : ''}`}>{r.doc.name}</span>
                {r.state === 'working' && <Loader2 size={15} className="animate-spin text-sage" />}
                {r.state === 'done' && <Check size={15} className="text-accent" aria-label={t('done')} />}
                {r.state === 'waiting' && !busy && (
                  <button
                    type="button"
                    onClick={() => setRows((list) => list.filter((_, j) => j !== i))}
                    aria-label={t('remove', { name: r.doc.name })}
                    className="text-stone hover:text-ink"
                  >
                    <X size={14} />
                  </button>
                )}
              </div>

              {r.existing && (
                <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[12.5px] text-sage">
                  {t('already')}
                  <button type="button" onClick={() => (props.onClose(), nav.go(itemHref(r.existing!.id)))} className="text-accent hover:underline">
                    {t('openExisting')}
                  </button>
                  <label className="flex items-center gap-1">
                    <input type="checkbox" checked={r.again} disabled={busy} onChange={(e) => change(i, { again: e.target.checked })} className="accent-accent" />
                    {t('addAgain')}
                  </label>
                </p>
              )}

              {!skipped && r.state !== 'done' && (
                <>
                  <div role="radiogroup" aria-label={t('wayLabel', { name: r.doc.name })} className="flex gap-0.5 self-start rounded-md bg-sand p-0.5">
                    {WAYS.map((w) => (
                      <button
                        key={w}
                        type="button"
                        role="radio"
                        aria-checked={r.way === w}
                        disabled={busy}
                        onClick={() => change(i, { way: w })}
                        className="rounded px-2.5 py-1 text-[12.5px] text-sage aria-checked:bg-surface aria-checked:text-ink aria-checked:shadow-sm"
                      >
                        {t(`way_${w}`)}
                      </button>
                    ))}
                  </div>
                  <p className="text-[12px] text-stone">{t(`wayHint_${r.way}`)}</p>
                </>
              )}
              {r.state === 'error' && (
                <p role="alert" className="text-[12.5px] text-danger">
                  {r.error}
                </p>
              )}
            </li>
          );
        })}
      </ul>
      {rows.length === 0 && <p className="text-[13px] italic text-sage">{t('none')}</p>}
    </Modal>
  );
}
