'use client';

// The selection bar above the library list: always shown, greyed out while nothing is checked.
// Icon buttons (named on hover): make a note, matrix or canvas (`make`, the pencil), add a tag, add
// to a project, export (copy references in the citation style, download the files with or without
// annotations, BibTeX, RIS), delete (to the trash, asks twice); process PDFs when some are unread;
// restore, in the trash. On the right, `filters`: the search's filters as badges (one line).

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Download, Loader2, PdfIcon, ProjectIcon, RotateCcw, TagIcon, TrashIcon, X } from '@/components/ui/icons';
import { getData, type Item } from '@/data';
import { Popover } from '@/components/ui/Popover';
import { SearchPick } from '@/components/ui/SearchPick';
import { useToast } from '@/components/ui/Toaster';
import { useUploads } from '@/components/upload/UploadProvider';
import { toBibtex } from '@/lib/export/bibtex';
import { toRis } from '@/lib/export/ris';
import { copyRich } from '@/lib/clipboard';
import { builtInStyle } from '@/lib/citationStyles';
import { useCitations } from '@/components/citation/CitationProvider';
import { isProcessed } from '@/lib/pdf/process';
import { tagLabel, toTagPath } from '@/lib/tags';
import { useLibrary } from './LibraryProvider';
import { useLibraryUI } from './LibraryUIProvider';
import { canDownload, useDownload } from './useDownload';
import { ConfirmTrash } from './ConfirmTrash';

function download(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function BatchBar({
  items,
  onClear,
  make,
  filters,
}: {
  items: Item[];
  onClear: () => void;
  /** The pencil, given the icon's class. */
  make?: (className: string) => React.ReactNode;
  filters?: React.ReactNode;
}) {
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
  const tDownload = useTranslations('download');
  const files = useDownload();
  const downloadable = items.filter(canDownload).length;
  const annotatable = files.annotatable(items).length > 0;
  const none = items.length === 0;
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

  const exportRis = () => {
    download('qipu.ris', toRis(exportable), 'application/x-research-info-systems;charset=utf-8');
    toast(t('exportedRis', { count: exportable.length }));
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

  // Icon only; its name shows on hover (and is read out by screen readers).
  const iconBase = 'flex items-center rounded-md p-1.5 hover:bg-sand disabled:opacity-40 disabled:hover:bg-transparent aria-expanded:bg-sand';
  const icon = `${iconBase} text-ink`;
  const labelled = 'flex items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1 text-[13px] text-ink hover:bg-sand disabled:opacity-40';
  const option = 'flex w-full flex-col items-start rounded-md px-2.5 py-1.5 text-left hover:bg-sand disabled:opacity-40 disabled:hover:bg-transparent';
  const choose = (close: () => void, work: () => void) => () => {
    close();
    work();
  };

  return (
    <div
      role="toolbar"
      aria-label={t('toolbar')}
      className={`flex min-h-[38px] items-center gap-1 whitespace-nowrap border-b border-sand px-5 py-1 md:px-6 ${none ? 'bg-paper' : 'bg-soft'}`}
    >
      <span className={`text-[13px] ${none ? 'mr-2 text-stone' : 'font-medium text-accent'}`}>
        {none ? t('nothingSelected') : t('selected', { count: items.length })}
      </span>
      {!none && (
        <button type="button" onClick={onClear} aria-label={t('clear')} title={t('clear')} className="mr-1 rounded-md p-1 text-sage hover:bg-sand hover:text-ink">
          <X size={14} />
        </button>
      )}
      {ui.trash ? (
        <button type="button" disabled={busy || none} onClick={() => void restore()} className={labelled}>
          <RotateCcw size={14} /> {t('restore')}
        </button>
      ) : (
        <>
          {/* Makes creations: a button in their color; grey like the others while nothing is ticked. */}
          {make?.('flex items-center rounded-md bg-kind-note p-1.5 text-paper enabled:hover:opacity-90 disabled:bg-transparent disabled:text-ink disabled:opacity-40')}
          <Popover button={() => <TagIcon size={15} />} buttonLabel={t('tag')} title={t('tag')} disabled={none} buttonClassName={icon} panelClassName="w-72 whitespace-normal">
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

          <Popover
            button={() => <ProjectIcon size={15} />}
            buttonLabel={t('project')}
            title={t('project')}
            disabled={none}
            buttonClassName={icon}
            panelClassName="w-72"
          >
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

          <Popover
            button={() => (files.busy ? <Loader2 size={15} className="animate-spin" /> : <Download size={15} />)}
            buttonLabel={t('export')}
            title={t('export')}
            disabled={none}
            buttonClassName={icon}
            panelClassName="w-80 whitespace-normal p-1"
          >
            {(close) => (
              <div className="flex flex-col">
                <button type="button" disabled={busy || exportable.length === 0} className={option} onClick={choose(close, () => void copyReferences())}>
                  <span className="text-[13px]">{t('copyReferences')}</span>
                  <span className="font-body text-[12px] text-sage">{t('copyReferencesHint')}</span>
                </button>
                <button
                  type="button"
                  disabled={files.busy || downloadable === 0}
                  title={downloadable ? undefined : tDownload('nothing')}
                  className={option}
                  onClick={choose(close, () => void files.run(items, false))}
                >
                  <span className="text-[13px]">{annotatable ? `${t('downloadFiles')}: ${tDownload('original').toLowerCase()}` : t('downloadFiles')}</span>
                  <span className="font-body text-[12px] text-sage">{tDownload('originalHint')}</span>
                </button>
                {annotatable && (
                  <button type="button" disabled={files.busy} className={option} onClick={choose(close, () => void files.run(items, true))}>
                    <span className="text-[13px]">{`${t('downloadFiles')}: ${tDownload('annotated').toLowerCase()}`}</span>
                    <span className="font-body text-[12px] text-sage">{tDownload('annotatedHint')}</span>
                  </button>
                )}
                <button type="button" disabled={exportable.length === 0} className={option} onClick={choose(close, exportBib)}>
                  <span className="text-[13px]">{t('exportBibtex')}</span>
                  <span className="font-body text-[12px] text-sage">{t('bibtexHint')}</span>
                </button>
                <button type="button" disabled={exportable.length === 0} className={option} onClick={choose(close, exportRis)}>
                  <span className="text-[13px]">{t('exportRis')}</span>
                  <span className="font-body text-[12px] text-sage">{t('risHint')}</span>
                </button>
              </div>
            )}
          </Popover>

          <button
            type="button"
            disabled={busy || none}
            onClick={() => setAskTrash(true)}
            aria-label={t('trash')}
            title={t('trash')}
            className={`${iconBase} text-danger`}
          >
            <TrashIcon size={15} />
          </button>

          {toProcess.length > 0 && (
            <button type="button" disabled={busy} onClick={processAll} className={`${labelled} ml-1`}>
              <PdfIcon size={14} /> {t('process', { count: toProcess.length })}
            </button>
          )}
        </>
      )}
      {filters && <div className="ml-3 flex min-w-0 flex-1">{filters}</div>}
      {askTrash && <ConfirmTrash items={items} onConfirm={trash} onClose={() => setAskTrash(false)} />}
    </div>
  );
}
