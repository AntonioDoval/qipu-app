'use client';

// The ⋯ menu of a tag in the sidebar: rename, move (inside another tag, or to the top level),
// color, delete (asks twice).

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { FolderInput, Loader2, MoreHorizontal, Pencil, TrashIcon } from '@/components/ui/icons';
import { getData } from '@/data';
import { useLibrary } from '@/components/library/LibraryProvider';
import { useLibraryUI } from '@/components/library/LibraryUIProvider';
import { Modal } from '@/components/ui/Modal';
import { Popover } from '@/components/ui/Popover';
import { useToast } from '@/components/ui/Toaster';
import { isTagUnder, tagLabel, toTagPath } from '@/lib/tags';
import { TAG_COLORS } from '@/lib/tokens';

type Dialog = 'rename' | 'move' | 'delete' | 'deleteSure' | null;

export function TagMenu(props: { path: string; color: string | null; allPaths: string[]; itemCount: number }) {
  const t = useTranslations('tagMenu');
  const tCommon = useTranslations('common');
  const lib = useLibrary();
  const ui = useLibraryUI();
  const { toast } = useToast();
  const [dialog, setDialog] = useState<Dialog>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const parts = props.path.split('/');
  const name = parts.at(-1) ?? props.path;
  const parent = parts.slice(0, -1).join('/');
  const [newName, setNewName] = useState(tagLabel(name));
  const [newParent, setNewParent] = useState(parent);
  const subTags = props.allPaths.filter((p) => p !== props.path && isTagUnder(p, props.path)).length;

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

  /** Rename or move: both change the tag's path (and its sub-tags', and the #tags in notes). */
  const moveTo = (target: string) =>
    act(async () => {
      const path = toTagPath(target);
      if (!path) throw new Error(t('invalid'));
      if (path.toLowerCase() === props.path.toLowerCase()) return;
      await getData().renameTag(props.path, path);
      const moved = (list: string[]) => list.map((tag) => (isTagUnder(tag, props.path) ? path + tag.slice(props.path.length) : tag));
      if ([...ui.query.tags, ...ui.query.excludedTags].some((tag) => isTagUnder(tag, props.path))) ui.patch({ tags: moved(ui.query.tags), excludedTags: moved(ui.query.excludedTags) });
      toast(t('moved', { tag: tagLabel(path) }));
    });

  const remove = () =>
    act(async () => {
      await getData().deleteTag(props.path);
      const kept = (list: string[]) => list.filter((tag) => !isTagUnder(tag, props.path));
      if ([...ui.query.tags, ...ui.query.excludedTags].some((tag) => isTagUnder(tag, props.path))) ui.patch({ tags: kept(ui.query.tags), excludedTags: kept(ui.query.excludedTags) });
      toast(t('deleted', { tag: tagLabel(props.path) }));
    });

  const setColor = (color: string | null) =>
    void lib
      .track(getData().setTagColorByPath(props.path, color))
      .then(lib.reloadTags)
      .catch((e: unknown) => toast(e instanceof Error ? e.message : String(e)));

  // Where it can go: the top level or any tag that is not itself or inside it.
  const destinations = props.allPaths.filter((p) => !isTagUnder(p, props.path) && p !== parent);
  const entry = 'flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-[13px] hover:bg-softer';
  const primary = 'flex items-center gap-1.5 rounded-md bg-accent px-3 py-1.5 text-[13.5px] text-paper hover:opacity-90 disabled:opacity-50';
  const danger = 'flex items-center gap-1.5 rounded-md bg-danger px-3 py-1.5 text-[13.5px] text-paper hover:opacity-90 disabled:opacity-50';
  const secondary = 'rounded-md px-3 py-1.5 text-[13.5px] text-sage hover:bg-sand';
  const input = 'w-full rounded-md border border-dust bg-surface px-2.5 py-1.5 text-[14px] outline-none focus:border-accent2';

  return (
    <>
      <Popover
        align="right"
        buttonLabel={t('menu', { tag: tagLabel(props.path) })}
        button={() => <MoreHorizontal size={14} />}
        buttonClassName="grid h-5 w-5 place-items-center rounded text-stone opacity-0 touch:opacity-100 hover:bg-sand hover:text-ink focus:opacity-100 aria-expanded:opacity-100 group-hover/tag:opacity-100 max-md:h-11 max-md:w-9"
        panelClassName="w-[200px] p-1"
      >
        {(closeMenu) => (
          <div role="menu" className="flex flex-col">
            <button type="button" role="menuitem" className={entry} onClick={() => (closeMenu(), setNewName(tagLabel(name)), setDialog('rename'))}>
              <Pencil size={14} /> {t('rename')}
            </button>
            <button type="button" role="menuitem" className={entry} onClick={() => (closeMenu(), setNewParent(parent), setDialog('move'))}>
              <FolderInput size={14} /> {t('move')}
            </button>
            <div className="my-1 border-t border-sand" />
            <p className="px-2.5 pb-1 font-mono text-[10.5px] uppercase tracking-wider text-sage">{t('color')}</p>
            <div className="grid grid-cols-6 gap-1.5 px-2.5 pb-1.5">
              {TAG_COLORS.map((c) => (
                <button
                  key={c.key}
                  type="button"
                  onClick={() => (closeMenu(), setColor(c.hex))}
                  aria-label={c.key}
                  aria-pressed={props.color?.toLowerCase() === c.hex}
                  title={c.key}
                  className="h-5 w-5 rounded-full border border-ink/20 aria-pressed:ring-2 aria-pressed:ring-accent2 aria-pressed:ring-offset-1 aria-pressed:ring-offset-surface"
                  style={{ background: c.hex }}
                />
              ))}
            </div>
            <button type="button" onClick={() => (closeMenu(), setColor(null))} className="px-2.5 pb-1.5 text-left text-[12px] text-accent hover:underline">
              {t('noColor')}
            </button>
            <div className="my-1 border-t border-sand" />
            <button type="button" role="menuitem" className={`${entry} text-danger`} onClick={() => (closeMenu(), setDialog('delete'))}>
              <TrashIcon size={14} /> {t('delete')}
            </button>
          </div>
        )}
      </Popover>

      {dialog === 'rename' && (
        <Modal
          title={t('renameTitle', { tag: tagLabel(props.path) })}
          onClose={close}
          busy={busy}
          footer={
            <>
              <button type="button" onClick={close} className={secondary}>{tCommon('cancel')}</button>
              <button type="button" disabled={busy || !newName.trim()} onClick={() => void moveTo(parent ? `${parent}/${newName.trim()}` : newName.trim())} className={primary}>
                {busy && <Loader2 size={14} className="animate-spin" />} {t('rename')}
              </button>
            </>
          }
        >
          <label className="flex flex-col gap-1">
            <span className="font-mono text-[10.5px] uppercase tracking-wider text-sage">{t('newName')}</span>
            <input autoFocus value={newName} onChange={(e) => setNewName(e.target.value.replace(/[#/]+/g, ''))} className={input} />
          </label>
          <p className="text-[12.5px] text-sage">{t('renameNote')}</p>
          {error && <p role="alert" className="text-[13px] text-danger">{error}</p>}
        </Modal>
      )}

      {dialog === 'move' && (
        <Modal
          title={t('moveTitle', { tag: tagLabel(props.path) })}
          onClose={close}
          busy={busy}
          footer={
            <>
              <button type="button" onClick={close} className={secondary}>{tCommon('cancel')}</button>
              <button type="button" disabled={busy || newParent === parent} onClick={() => void moveTo(newParent ? `${newParent}/${name}` : name)} className={primary}>
                {busy && <Loader2 size={14} className="animate-spin" />} {t('move')}
              </button>
            </>
          }
        >
          <label className="flex flex-col gap-1">
            <span className="font-mono text-[10.5px] uppercase tracking-wider text-sage">{t('inside')}</span>
            <select value={newParent} onChange={(e) => setNewParent(e.target.value)} className={input}>
              {parent && <option value={parent}>{tagLabel(parent)} ({t('current')})</option>}
              <option value="">{t('topLevel')}</option>
              {destinations.filter((p) => p !== '').map((p) => (
                <option key={p} value={p}>{tagLabel(p)}</option>
              ))}
            </select>
          </label>
          <p className="text-[12.5px] text-sage">{t('moveResult', { path: tagLabel(newParent ? `${newParent}/${name}` : name) })}</p>
          {error && <p role="alert" className="text-[13px] text-danger">{error}</p>}
        </Modal>
      )}

      {(dialog === 'delete' || dialog === 'deleteSure') && (
        <Modal
          title={t('deleteTitle', { tag: tagLabel(props.path) })}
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
          <p className="text-[13.5px]">{t('deleteWhat', { count: props.itemCount, sub: subTags })}</p>
          <p className="text-[12.5px] text-sage">{t('deleteKeeps')}</p>
          {dialog === 'deleteSure' && <p className="rounded-md bg-cream px-3 py-2 text-[13.5px] font-medium text-danger">{t('deleteAgain', { tag: tagLabel(props.path) })}</p>}
          {error && <p role="alert" className="text-[13px] text-danger">{error}</p>}
        </Modal>
      )}
    </>
  );
}
