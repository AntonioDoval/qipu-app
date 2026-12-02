'use client';

// Actions on several selected items (checkboxes in the library list): add a tag, add to a
// project, process PDFs, export BibTeX, move to trash (or restore, in the trash).

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Download, FileText, Folder, RotateCcw, Tag as TagIcon, Trash2, X } from 'lucide-react';
import { getData, type Item } from '@/data';
import { Popover } from '@/components/ui/Popover';
import { useToast } from '@/components/ui/Toaster';
import { useUploads } from '@/components/upload/UploadProvider';
import { toBibtex } from '@/lib/export/bibtex';
import { isProcessed } from '@/lib/pdf/process';
import { normalizeTagPath } from '@/lib/tags';
import { labelToTag } from '@/lib/import/run';
import { useLibrary } from './LibraryProvider';
import { useLibraryUI } from './LibraryUIProvider';

function download(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function BatchBar({ items, onClear }: { items: Item[]; onClear: () => void }) {
  const t = useTranslations('batch');
  const tCommon = useTranslations('common');
  const lib = useLibrary();
  const ui = useLibraryUI();
  const uploads = useUploads();
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);
  const [tag, setTag] = useState('');

  const ids = items.map((i) => i.id);
  const toProcess = items.filter((i) => i.contentSource === 'drive_pdf' && i.drive && !isProcessed(i));
  const exportable = items.filter((i) => i.kind !== 'note');
  const tagOptions = [...new Set([...lib.facts.tagPathsByItem.values()].flat())].sort();

  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    try {
      await work();
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const addTag = (close: () => void) =>
    run(async () => {
      const path = normalizeTagPath(tag) ?? labelToTag(tag);
      if (!path) return;
      await getData().addTagToItems(ids, path);
      await lib.reload();
      setTag('');
      close();
      toast(t('tagged', { tag: path, count: ids.length }));
    });

  const addToProject = (projectId: string, name: string, close: () => void) =>
    run(async () => {
      for (const id of ids) {
        const current = [...(lib.facts.projectIdsByItem.get(id) ?? [])];
        if (!current.includes(projectId)) await getData().setItemProjects(id, [...current, projectId]);
      }
      await lib.reload();
      close();
      toast(t('addedToProject', { project: name, count: ids.length }));
    });

  const trash = () =>
    run(async () => {
      await getData().trashItems(ids);
      onClear();
      await lib.reload();
      toast(t('trashed', { count: ids.length }), {
        label: tCommon('undo'),
        onClick: () => void getData().restoreItems(ids).then(lib.reload),
      });
    });

  const restore = () =>
    run(async () => {
      await getData().restoreItems(ids);
      onClear();
      await Promise.all([lib.reload(), ui.showTrash()]);
      toast(t('restored', { count: ids.length }));
    });

  const processAll = () =>
    run(async () => {
      // One at a time: reading PDFs is heavy work for the browser.
      for (const item of toProcess) await uploads.process(item);
    });

  const exportBib = () => {
    download('qipu.bib', toBibtex(exportable), 'application/x-bibtex;charset=utf-8');
    toast(t('exported', { count: exportable.length }));
  };

  const button =
    'flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[13px] text-ink hover:bg-sand disabled:opacity-40 aria-expanded:bg-sand';

  return (
    <div role="toolbar" aria-label={t('toolbar')} className="flex flex-wrap items-center gap-1 border-b border-sand bg-soft px-5 py-1.5 md:px-6">
      <span className="mr-2 text-[13px] font-medium text-accent">{t('selected', { count: items.length })}</span>
      {ui.trash ? (
        <button type="button" disabled={busy} onClick={() => void restore()} className={button}>
          <RotateCcw size={14} strokeWidth={1.7} /> {t('restore')}
        </button>
      ) : (
        <>
          <Popover button={() => <><TagIcon size={14} strokeWidth={1.7} /> {t('tag')}</>} buttonClassName={button} panelClassName="w-64">
            {(close) => (
              <form
                className="flex flex-col gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  void addTag(close);
                }}
              >
                <label className="flex flex-col gap-1 text-[13px]">
                  <span className="font-mono text-[10.5px] uppercase tracking-wider text-sage">{t('tagLabel')}</span>
                  <input
                    autoFocus
                    value={tag}
                    onChange={(e) => setTag(e.target.value)}
                    list="qipu-batch-tags"
                    placeholder={t('tagPlaceholder')}
                    className="rounded-md border border-dust bg-surface px-2 py-1 placeholder:text-stone"
                  />
                  <datalist id="qipu-batch-tags">
                    {tagOptions.map((p) => (
                      <option key={p} value={p} />
                    ))}
                  </datalist>
                </label>
                <button type="submit" disabled={busy || !tag.trim()} className="self-end rounded-md bg-accent px-3 py-1 text-[13px] text-paper disabled:opacity-50">
                  {t('add')}
                </button>
              </form>
            )}
          </Popover>

          <Popover button={() => <><Folder size={14} strokeWidth={1.7} /> {t('project')}</>} buttonClassName={button} panelClassName="w-64 p-1">
            {(close) =>
              lib.projects.length ? (
                <div role="menu" className="flex max-h-72 flex-col overflow-y-auto">
                  {lib.projects.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      role="menuitem"
                      disabled={busy}
                      onClick={() => void addToProject(p.id, p.name, close)}
                      className="flex items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-[13px] hover:bg-softer"
                    >
                      <Folder size={13} strokeWidth={1.7} className="shrink-0 text-sage" />
                      <span className="truncate">{p.name}</span>
                    </button>
                  ))}
                </div>
              ) : (
                <p className="p-2 text-[13px] italic text-sage">{t('noProjects')}</p>
              )
            }
          </Popover>

          {toProcess.length > 0 && (
            <button type="button" disabled={busy} onClick={() => void processAll()} className={button}>
              <FileText size={14} strokeWidth={1.7} /> {t('process', { count: toProcess.length })}
            </button>
          )}

          <button type="button" disabled={exportable.length === 0} onClick={exportBib} className={button}>
            <Download size={14} strokeWidth={1.7} /> {t('exportBibtex')}
          </button>

          <button type="button" disabled={busy} onClick={() => void trash()} className={`${button} text-danger`}>
            <Trash2 size={14} strokeWidth={1.7} /> {t('trash')}
          </button>
        </>
      )}
      <button type="button" onClick={onClear} aria-label={t('clear')} title={t('clear')} className="ml-auto rounded-md p-1 text-sage hover:bg-sand hover:text-ink">
        <X size={15} />
      </button>
    </div>
  );
}
