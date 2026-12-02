'use client';

// The ⋯ menu of a project in the sidebar: rename, move (inside another project, or to the top
// level), delete (asks twice; only the project goes: its items stay, subprojects move up a level).

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { FolderInput, Loader2, MoreHorizontal, Pencil, Trash2 } from 'lucide-react';
import { getData, type Project } from '@/data';
import { useLibrary } from '@/components/library/LibraryProvider';
import { useLibraryUI } from '@/components/library/LibraryUIProvider';
import { Modal } from '@/components/ui/Modal';
import { Popover } from '@/components/ui/Popover';
import { useToast } from '@/components/ui/Toaster';
import { projectAndDescendants } from '@/lib/libraryQuery';

type Dialog = 'rename' | 'move' | 'delete' | 'deleteSure' | null;

/** "Tesis / Cap. 1": the project's place in the tree, for the move list. */
function pathOf(p: Project, all: Project[]): string {
  const names = [p.name];
  let parent = all.find((x) => x.id === p.parentId);
  while (parent) {
    names.unshift(parent.name);
    const next = parent.parentId;
    parent = all.find((x) => x.id === next);
  }
  return names.join(' / ');
}

export function ProjectMenu({ project, itemCount }: { project: Project; itemCount: number }) {
  const t = useTranslations('projectMenu');
  const tCommon = useTranslations('common');
  const lib = useLibrary();
  const ui = useLibraryUI();
  const { toast } = useToast();
  const [dialog, setDialog] = useState<Dialog>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState(project.name);
  const [parentId, setParentId] = useState(project.parentId ?? '');
  const subprojects = lib.projects.filter((p) => p.parentId === project.id).length;

  const close = () => {
    setDialog(null);
    setError(null);
    setBusy(false);
  };

  const act = async (work: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await work();
      await lib.reload();
      close();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  };

  const rename = () =>
    act(async () => {
      await getData().updateProject(project.id, { name: name.trim() });
      toast(t('renamed', { name: name.trim() }));
    });

  const move = () =>
    act(async () => {
      await getData().updateProject(project.id, { parentId: parentId || null });
      toast(t('moved', { name: project.name }));
    });

  const remove = () =>
    act(async () => {
      await getData().deleteProject(project.id);
      if (ui.query.projectId === project.id) ui.setProject(null);
      toast(t('deleted', { name: project.name }));
    });

  // It cannot go inside itself or inside one of its own subprojects.
  const inside = projectAndDescendants(lib.projects, project.id);
  const destinations = lib.projects
    .filter((p) => !inside.has(p.id))
    .map((p) => ({ id: p.id, label: pathOf(p, lib.projects) }))
    .sort((a, b) => a.label.localeCompare(b.label));

  const entry = 'flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-[13px] hover:bg-softer';
  const primary = 'flex items-center gap-1.5 rounded-md bg-accent px-3 py-1.5 text-[13.5px] text-paper hover:opacity-90 disabled:opacity-50';
  const danger = 'flex items-center gap-1.5 rounded-md bg-danger px-3 py-1.5 text-[13.5px] text-paper hover:opacity-90 disabled:opacity-50';
  const secondary = 'rounded-md px-3 py-1.5 text-[13.5px] text-sage hover:bg-sand';
  const input = 'w-full rounded-md border border-dust bg-surface px-2.5 py-1.5 text-[14px] outline-none focus:border-accent2';

  return (
    <>
      <Popover
        align="right"
        buttonLabel={t('menu', { name: project.name })}
        button={() => <MoreHorizontal size={14} strokeWidth={1.8} />}
        buttonClassName="grid h-6 w-6 shrink-0 place-items-center rounded text-stone opacity-0 hover:bg-sand hover:text-ink focus:opacity-100 aria-expanded:opacity-100 group-hover/row:opacity-100"
        panelClassName="w-[180px] p-1"
      >
        {(closeMenu) => (
          <div role="menu" className="flex flex-col">
            <button type="button" role="menuitem" className={entry} onClick={() => (closeMenu(), setName(project.name), setDialog('rename'))}>
              <Pencil size={14} strokeWidth={1.7} /> {t('rename')}
            </button>
            <button type="button" role="menuitem" className={entry} onClick={() => (closeMenu(), setParentId(project.parentId ?? ''), setDialog('move'))}>
              <FolderInput size={14} strokeWidth={1.7} /> {t('move')}
            </button>
            <div className="my-1 border-t border-sand" />
            <button type="button" role="menuitem" className={`${entry} text-danger`} onClick={() => (closeMenu(), setDialog('delete'))}>
              <Trash2 size={14} strokeWidth={1.7} /> {t('delete')}
            </button>
          </div>
        )}
      </Popover>

      {dialog === 'rename' && (
        <Modal
          title={t('renameTitle', { name: project.name })}
          onClose={close}
          busy={busy}
          footer={
            <>
              <button type="button" onClick={close} className={secondary}>{tCommon('cancel')}</button>
              <button type="button" disabled={busy || !name.trim() || name.trim() === project.name} onClick={() => void rename()} className={primary}>
                {busy && <Loader2 size={14} className="animate-spin" />} {t('rename')}
              </button>
            </>
          }
        >
          <label className="flex flex-col gap-1">
            <span className="font-mono text-[10.5px] uppercase tracking-wider text-sage">{t('newName')}</span>
            <input
              autoFocus
              value={name}
              maxLength={200}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && name.trim() && void rename()}
              className={input}
            />
          </label>
          {error && <p role="alert" className="text-[13px] text-danger">{error}</p>}
        </Modal>
      )}

      {dialog === 'move' && (
        <Modal
          title={t('moveTitle', { name: project.name })}
          onClose={close}
          busy={busy}
          footer={
            <>
              <button type="button" onClick={close} className={secondary}>{tCommon('cancel')}</button>
              <button type="button" disabled={busy || parentId === (project.parentId ?? '')} onClick={() => void move()} className={primary}>
                {busy && <Loader2 size={14} className="animate-spin" />} {t('move')}
              </button>
            </>
          }
        >
          <label className="flex flex-col gap-1">
            <span className="font-mono text-[10.5px] uppercase tracking-wider text-sage">{t('inside')}</span>
            <select value={parentId} onChange={(e) => setParentId(e.target.value)} className={input}>
              <option value="">{t('topLevel')}</option>
              {destinations.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.label}
                  {d.id === project.parentId ? ` (${t('current')})` : ''}
                </option>
              ))}
            </select>
          </label>
          <p className="text-[12.5px] text-sage">{t('moveNote')}</p>
          {error && <p role="alert" className="text-[13px] text-danger">{error}</p>}
        </Modal>
      )}

      {(dialog === 'delete' || dialog === 'deleteSure') && (
        <Modal
          title={t('deleteTitle', { name: project.name })}
          onClose={close}
          busy={busy}
          footer={
            <>
              <button type="button" onClick={close} className={secondary}>{tCommon('cancel')}</button>
              {dialog === 'delete' ? (
                <button type="button" onClick={() => setDialog('deleteSure')} className={danger}>{t('delete')}</button>
              ) : (
                <button type="button" disabled={busy} onClick={() => void remove()} className={danger}>
                  {busy && <Loader2 size={14} className="animate-spin" />} {t('deleteSure')}
                </button>
              )}
            </>
          }
        >
          <p className="text-[13.5px]">{t('deleteWhat', { count: itemCount, sub: subprojects })}</p>
          {dialog === 'deleteSure' && <p className="rounded-md bg-cream px-3 py-2 text-[13.5px] font-medium text-danger">{t('deleteAgain', { name: project.name })}</p>}
          {error && <p role="alert" className="text-[13px] text-danger">{error}</p>}
        </Modal>
      )}
    </>
  );
}
