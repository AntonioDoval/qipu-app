'use client';

// A note, canvas or matrix changed on two devices: its two versions side by side (one under the other
// on a phone), what differs marked, to keep one, the other, both, or (a text) the passages ticked.
// Opened from the notice on top of either one, or from the message when they arrive.

import { useEffect, useMemo, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { useLibrary } from '@/components/library/LibraryProvider';
import { useNavigation } from '@/components/shell/NavigationProvider';
import { KindIcon } from '@/components/shell/KindIcon';
import { Loader2 } from '@/components/ui/icons';
import { Modal } from '@/components/ui/Modal';
import { useToast } from '@/components/ui/Toaster';
import { ConflictError, getData, type Item } from '@/data';
import { settleVersions, versionFrom, type Choice, type Versions } from '@/data/otherVersion';
import { combineTexts, compareTexts, type Part, type Ticked } from '@/lib/compareTexts';
import { fullDate, timeAgo } from '@/lib/format';
import { announceLibraryChanged, saveOpenViews } from '@/lib/libraryChanged';
import { textChange } from '@/lib/mergeText';
import { itemHref } from '@/lib/itemHref';
import { useOpenItemId } from '@/components/shell/useScreen';

export function CompareVersions({ noteId, copyId, onClose }: { noteId: string; copyId: string; onClose: () => void }) {
  const t = useTranslations('versions');
  const tCommon = useTranslations('common');
  const locale = useLocale();
  const lib = useLibrary();
  const nav = useNavigation();
  const openId = useOpenItemId();
  const { toast } = useToast();
  const [versions, setVersions] = useState<Versions | null>(null);
  const [ticked, setTicked] = useState<Ticked>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    // What is being typed counts too.
    void saveOpenViews()
      .then(() => Promise.all([getData().getItem(noteId), getData().getItem(copyId)]))
      .then(([note, copy]) => {
        if (!alive) return;
        if (note && copy && !note.deletedAt && !copy.deletedAt && copy.metadata.otherVersionOf === noteId) setVersions({ note, copy });
        else onClose(); // decided meanwhile, here or on another device
      })
      .catch((e: unknown) => alive && setError(e instanceof Error ? e.message : String(e)));
    return () => {
      alive = false;
    };
  }, [noteId, copyId]); // eslint-disable-line react-hooks/exhaustive-deps -- once

  const parts = useMemo(() => (versions ? compareTexts(versions.note.body ?? '', versions.copy.body ?? '') : []), [versions]);
  const isText = versions?.note.type !== 'canvas' && versions?.note.type !== 'matrix';
  const sameWords = parts.every((p) => 'same' in p);

  const choose = async (choice: Choice) => {
    if (!versions) return;
    setBusy(true);
    setError(null);
    try {
      const undo = await settleVersions(getData(), versions, choice, lib.items);
      announceLibraryChanged();
      onClose();
      if (choice === 'both') return toast(t('keptBoth'));
      // Its page would say that it is in the trash.
      if (openId === copyId) nav.go(itemHref(noteId));
      toast(t(typeof choice === 'object' ? 'combined' : 'kept'), {
        label: t('undo'),
        onClick: () =>
          void saveOpenViews()
            .then(undo)
            .catch(() => toast(t('cannotUndo')))
            .finally(announceLibraryChanged),
      });
    } catch (e) {
      setError(e instanceof ConflictError ? t('changedMeanwhile') : e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  };

  const names = versions && { mine: t('inNote'), theirs: versionFrom(versions.copy) ?? t('otherVersion') };
  const keep = 'shrink-0 rounded-md border border-dust bg-surface px-3 py-1.5 text-[13px] hover:border-stone disabled:opacity-50';
  const head = (side: 'mine' | 'theirs', item: Item, choice: Choice, label: string) => (
    <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1.5">
      <p className="min-w-0 flex-1 text-[13.5px]">
        <span className="block truncate font-semibold">{names![side]}</span>
        <span className="text-[12px] text-sage" title={fullDate(new Date(item.updatedAt), locale)}>
          {timeAgo(item.updatedAt, locale)}
        </span>
      </p>
      <button type="button" disabled={busy} onClick={() => void choose(choice)} className={keep}>
        {label}
      </button>
    </div>
  );

  return (
    <Modal
      title={t('title', { title: versions?.note.title ?? '…' })}
      onClose={onClose}
      busy={busy}
      width="max-w-[980px]"
      layer="z-[95]"
      bare
      footer={
        versions && (
          <div className="flex w-full flex-wrap items-center justify-end gap-2">
            {busy && <Loader2 size={15} className="mr-auto animate-spin text-sage" />}
            <button type="button" disabled={busy} onClick={() => void choose('both')} className="rounded-md px-3 py-1.5 text-[13.5px] text-accent hover:bg-soft disabled:opacity-50">
              {t('keepBoth')}
            </button>
            {isText && !sameWords && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void choose({ body: combineTexts(parts, ticked) })}
                className="rounded-md bg-accent px-3 py-1.5 text-[13.5px] text-paper hover:opacity-90 disabled:opacity-50"
              >
                {t('combine')}
              </button>
            )}
          </div>
        )
      }
    >
      {error && (
        <p role="alert" className="px-5 pt-3 text-[13px] text-danger">
          {error}
        </p>
      )}
      {!versions && !error && (
        <p className="flex items-center gap-2 p-5 text-[13px] text-sage">
          <Loader2 size={15} className="animate-spin" /> {tCommon('loading')}
        </p>
      )}
      {versions && (
        <>
          <div className="flex flex-col gap-3 border-b border-dust px-5 py-3 md:flex-row md:gap-6">
            {head('mine', versions.note, 'this', t('keepThis'))}
            {head('theirs', versions.copy, 'other', t('keepOther'))}
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
            <p className="mb-4 text-[13px] leading-snug text-sage">{isText ? t('hint') : sameWords ? t('sameWords') : t('boardHint')}</p>
            <div className="flex flex-col gap-3 font-text text-[14px] leading-relaxed">
              {parts.map((p, i) => ('same' in p ? <Same key={i} lines={p.same} /> : <Difference key={i} part={p} names={names!} ticks={isText ? (ticked[i] ?? { mine: true, theirs: true }) : null} onTick={(next) => setTicked((all) => ({ ...all, [i]: next }))} />))}
            </div>
            {!isText && (
              <p className="mt-4 flex flex-wrap gap-x-5 gap-y-1 text-[13px]">
                {[versions.note, versions.copy].map((x) => (
                  <button key={x.id} type="button" onClick={() => (onClose(), nav.go(itemHref(x.id)))} className="flex items-center gap-1.5 text-accent hover:underline">
                    <KindIcon kind="note" type={x.type} size={14} /> {t('open', { title: x.title })}
                  </button>
                ))}
              </p>
            )}
          </div>
        </>
      )}
    </Modal>
  );
}

/** What both say; a long stretch shows its beginning and its end. */
function Same({ lines }: { lines: string[] }) {
  const t = useTranslations('versions');
  const [open, setOpen] = useState(false);
  if (!lines.some((l) => l.trim())) return null;
  const long = !open && lines.length > 7;
  const text = 'whitespace-pre-wrap break-words text-sage';
  if (!long) return <p className={text}>{lines.join('\n').trim()}</p>;
  return (
    <div>
      <p className={text}>{lines.slice(0, 2).join('\n').trim()}</p>
      <button type="button" onClick={() => setOpen(true)} className="my-1 text-[12.5px] text-accent hover:underline">
        {t('same', { count: lines.length - 4 })}
      </button>
      <p className={text}>{lines.slice(-2).join('\n').trim()}</p>
    </div>
  );
}

function Difference({ part, names, ticks, onTick }: { part: Extract<Part, { mine: string[] }>; names: Record<'mine' | 'theirs', string>; ticks: Ticked[number] | null; onTick: (next: Ticked[number]) => void }) {
  const t = useTranslations('versions');
  const [mine, theirs] = [part.mine, part.theirs].map((lines) => lines.join('\n').replace(/^(?:[ \t]*\n)+|\s+$/g, ''));
  const change = mine.trim() && theirs.trim() ? textChange(mine, theirs) : null;
  // The words that change, when only some do.
  const marked = (text: string, from: number, to: number) => {
    while (from > 0 && /\S/.test(text[from - 1])) from--;
    while (to < text.length && /\S/.test(text[to])) to++;
    return [text.slice(0, from), text.slice(from, to), text.slice(to)];
  };
  const sides = {
    mine: change ? marked(mine, change.from, change.to) : ['', mine, ''],
    theirs: change ? marked(theirs, change.from, change.from + change.insert.length) : ['', theirs, ''],
  };
  return (
    <div className="grid gap-2 md:grid-cols-2 md:gap-6">
      {(['mine', 'theirs'] as const).map((side) => {
        const [before, words, after] = sides[side];
        const nothing = !(side === 'mine' ? mine : theirs);
        const Box = ticks && !nothing ? 'label' : 'div';
        return (
          <Box key={side} className={`flex gap-2.5 rounded-lg border border-dust bg-surface px-3 py-2 ${ticks && !nothing ? 'cursor-pointer' : ''} ${ticks && !ticks[side] ? 'opacity-55' : ''}`}>
            {ticks && !nothing && (
              <input type="checkbox" checked={ticks[side]} onChange={() => onTick({ ...ticks, [side]: !ticks[side] })} aria-label={t('include', { from: names[side] })} className="mt-1.5 size-4 shrink-0 accent-accent" />
            )}
            <div className="min-w-0 flex-1">
              <p className="font-mono text-[10.5px] uppercase tracking-wide text-stone md:hidden">{names[side]}</p>
              {nothing ? (
                <p className="italic text-stone">{t('nothing')}</p>
              ) : (
                <p className="whitespace-pre-wrap break-words">
                  {before}
                  <mark className="rounded-sm bg-soft text-ink">{words}</mark>
                  {after}
                </p>
              )}
            </div>
          </Box>
        );
      })}
    </div>
  );
}
