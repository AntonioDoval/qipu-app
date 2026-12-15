'use client';

// Actions on several selected items (checkboxes in the library list): add a tag, add to a
// project, process PDFs, copy their references in the citation style, download their files, export BibTeX, move to trash (or restore, in the trash).

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Download, Highlighter, TextQuote, PdfIcon, ProjectIcon, RotateCcw, TagIcon, TrashIcon, X } from '@/components/ui/icons';
import { getData, type Item } from '@/data';
import { Popover } from '@/components/ui/Popover';
import { SearchPick } from '@/components/ui/SearchPick';
import { useToast } from '@/components/ui/Toaster';
import { useUploads } from '@/components/upload/UploadProvider';
import { toBibtex } from '@/lib/export/bibtex';
import { copyRich } from '@/lib/clipboard';
import { builtInStyle } from '@/lib/citationStyles';
import { useCitations } from '@/components/citation/CitationProvider';
import { isProcessed } from '@/lib/pdf/process';
import { tagLabel, toTagPath } from '@/lib/tags';
import { useLibrary } from './LibraryProvider';
import { useLibraryUI } from './LibraryUIProvider';
import { DownloadButton } from './DownloadButton';
import { ConfirmTrash } from './ConfirmTrash';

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
  const [askTrash, setAskTrash] = useState(false);
  const citations = useCitations();
  const tStyle = useTranslations('citationStyles');

  const ids = items.map((i) => i.id);
  const pdfs = items.filter((i) => i.contentSource === 'drive_pdf' && !!i.drive);
  const tHighlights = useTranslations('pdfHighlights');
  const toProcess = items.filter((i) => i.contentSource === 'drive_pdf' && i.drive && !isProcessed(i));
  const exportable = items.filter((i) => i.kind !== 'note');
  const tagOptions = [...new Set([...[...lib.facts.tagPathsByItem.values()].flat(), ...lib.tags.map((tg) => tg.path)])]
    .sort()
    .map((path) => ({ id: path, label: tagLabel(path) }));
  const byId = new Map(lib.projects.map((p) => [p.id, p]));
  const projectPath = (id: string): string => {
    const p = byId.get(id);
    return p ? (p.parentId && byId.has(p.parentId) ? `${projectPath(p.parentId)} / ${p.name}` : p.name) : '';
  };
  const projectOptions = lib.projects.filter((p) => !p.archived).map((p) => ({ id: p.id, label: projectPath(p.id) }));

  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    try {
      await lib.track(work());
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  /** An existing tag, or a new one made from what was typed (created on the way). */
  const addTag = (typed: string, close: () => void) =>
    run(async () => {
      const path = toTagPath(typed);
      if (!path) return;
      await getData().addTagToItems(ids, path);
      await lib.reloadTags();
      close();
      toast(t('tagged', { tag: tagLabel(path), count: ids.length }));
    });

  /** An existing project (id), or a new one with this name (null id). */
  const addToProject = (existing: string | null, name: string, close: () => void) =>
    run(async () => {
      const projectId = existing ?? (await getData().createProject({ name })).id;
      await getData().addItemsToProject(ids, projectId);
      await lib.reloadProjects();
      close();
      toast(t('addedToProject', { project: name, count: ids.length }));
    });

  const trash = () =>
    run(async () => {
      await getData().trashItems(ids);
      onClear();
      // Gone from the list at once; the full reload (counts, links) follows in the background.
      lib.dropItems(ids);
      void lib.reload();
      toast(t('trashed', { count: ids.length }), {
        label: tCommon('undo'),
        onClick: () => void lib.track(getData().restoreItems(ids)).then(lib.reload),
      });
    });

  const restore = () =>
    run(async () => {
      await getData().restoreItems(ids);
      onClear();
      for (const item of items) lib.upsertItem({ ...item, deletedAt: null });
      toast(t('restored', { count: ids.length }));
      void lib.reload();
      await ui.showTrash();
    });

  // Read in the background, a few at a time (shown in the panel at the bottom right).
  const processAll = () => uploads.readInBackground(toProcess.filter((i) => !uploads.processing.has(i.id)).map((item) => ({ item })));

  const exportBib = () => {
    download('qipu.bib', toBibtex(exportable), 'application/x-bibtex;charset=utf-8');
    toast(t('exported', { count: exportable.length }));
  };

  /** The references' entries in the citation style, ready to paste into a paper's reference list. */
  const copyReferences = () =>
    run(async () => {
      const list = await citations.bibliography(exportable);
      if (!list) {
        toast(t('referencesFailed'));
        return;
      }
      await copyRich(list.text, list.html);
      const style = builtInStyle(citations.style) ? tStyle(citations.style) : t('yourStyle');
      const left = exportable.length - list.count;
      toast(left > 0 ? t('referencesCopiedSome', { count: list.count, style, left }) : t('referencesCopied', { count: list.count, style }));
    });

  const button =
    'flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[13px] text-ink hover:bg-sand disabled:opacity-40 aria-expanded:bg-sand';

  return (
    <div role="toolbar" aria-label={t('toolbar')} className="flex flex-wrap items-center gap-1 border-b border-sand bg-soft px-5 py-1.5 md:px-6">
      <span className="mr-2 text-[13px] font-medium text-accent">{t('selected', { count: items.length })}</span>
      {ui.trash ? (
        <button type="button" disabled={busy} onClick={() => void restore()} className={button}>
          <RotateCcw size={14} /> {t('restore')}
        </button>
      ) : (
        <>
          <Popover button={() => <><TagIcon size={14} /> {t('tag')}</>} buttonClassName={button} panelClassName="w-72">
            {(close) => (
              <SearchPick
                options={tagOptions}
                placeholder={t('tagSearch')}
                createLabel={(x) => t('createTag', { tag: tagLabel(toTagPath(x) ?? x) })}
                emptyLabel={t('noTags')}
                icon={<TagIcon size={13} />}
                busy={busy}
                onPick={(o) => void addTag(o.id, close)}
                onCreate={(x) => void addTag(x, close)}
              />
            )}
          </Popover>

          <Popover button={() => <><ProjectIcon size={14} /> {t('project')}</>} buttonClassName={button} panelClassName="w-72">
            {(close) => (
              <SearchPick
                options={projectOptions}
                placeholder={t('projectSearch')}
                createLabel={(x) => t('createProject', { project: x })}
                emptyLabel={t('noProjects')}
                icon={<ProjectIcon size={13} />}
                busy={busy}
                onPick={(o) => void addToProject(o.id, o.label, close)}
                onCreate={(x) => void addToProject(null, x, close)}
              />
            )}
          </Popover>

          {pdfs.length > 0 && (
            <button type="button" disabled={busy} onClick={() => uploads.importHighlights(pdfs)} title={tHighlights('intro')} className={button}>
              <Highlighter size={14} /> {tHighlights('importBatch', { count: pdfs.length })}
            </button>
          )}

          {toProcess.length > 0 && (
            <button type="button" disabled={busy} onClick={processAll} className={button}>
              <PdfIcon size={14} /> {t('process', { count: toProcess.length })}
            </button>
          )}

          <button type="button" disabled={busy || exportable.length === 0} onClick={() => void copyReferences()} className={button}>
            <TextQuote size={14} /> {t('copyReferences')}
          </button>

          <DownloadButton items={items} className={button} />

          <button type="button" disabled={exportable.length === 0} onClick={exportBib} className={button}>
            <Download size={14} /> {t('exportBibtex')}
          </button>

          <button type="button" disabled={busy} onClick={() => setAskTrash(true)} className={`${button} text-danger`}>
            <TrashIcon size={14} /> {t('trash')}
          </button>
        </>
      )}
      <button type="button" onClick={onClear} aria-label={t('clear')} title={t('clear')} className="ml-auto rounded-md p-1 text-sage hover:bg-sand hover:text-ink">
        <X size={15} />
      </button>
      {askTrash && <ConfirmTrash items={items} onConfirm={trash} onClose={() => setAskTrash(false)} />}
    </div>
  );
}
