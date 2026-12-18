'use client';

// The selection bar's pencil (spec §4, Selection bar): make a note, a matrix or a canvas from the
// ticked items, or, with none ticked, from every item the list shows, with the passages the search
// shows under each (lib/fromList.ts). Above WARN_AT items (or cards, or rows) it asks first; a
// note or canvas above LIMIT is not made.

import { useMemo, useRef, useState } from 'react';
import { useNavigation } from '@/components/shell/NavigationProvider';
import { useTranslations } from 'next-intl';
import { ArrowLeft, CanvasIcon, MatrixIcon, NoteIcon, Plus } from '@/components/ui/icons';
import { Popover } from '@/components/ui/Popover';
import { useToast } from '@/components/ui/Toaster';
import { getData, type Item } from '@/data';
import { CANVAS_TYPE, canvasText } from '@/lib/canvas';
import { canvasCardCount, canvasFromList, LIMIT, noteFromList, WARN_AT, type ListEntry } from '@/lib/fromList';
import { isMatrix, matrixFromQuery, matrixRows, newFromQuery, searchFromQuery, searchIsEmpty } from '@/lib/matrix';
import { freeTitle, noteTitles } from '@/lib/noteFrom';
import { tagLabel } from '@/lib/tags';
import { useAddSearchColumn, useNewMatrix } from '@/components/matrix/useNewMatrix';
import { useCanvasFiles } from '@/components/canvas/useCanvasFiles';
import { useLibrary } from './LibraryProvider';
import { useLibraryUI } from './LibraryUIProvider';
import { printedPageOf } from './Passages';

type What = 'note' | 'matrix' | 'canvas';
type Step = { at: 'menu' } | { at: 'matrix' } | { at: 'ask'; what: What; count: number };

export function MakeMenu({ entries, ticked, buttonClassName }: { entries: ListEntry[]; ticked: boolean; buttonClassName: string }) {
  const t = useTranslations('batch');
  const tLib = useTranslations('library');
  const tCanvas = useTranslations('canvas');
  const tM = useTranslations('matrix');
  const lib = useLibrary();
  const { query } = useLibraryUI();
  const nav = useNavigation();
  const { toast } = useToast();
  const newMatrix = useNewMatrix();
  const addSearchColumn = useAddSearchColumn();
  const canvasFiles = useCanvasFiles();
  const [step, setStep] = useState<Step>({ at: 'menu' });
  const busy = useRef(false);

  const pageLabel = (item: Item, page: number) => tLib('page', { page: printedPageOf(item, page) });
  const rowIds = entries.filter((e) => e.item.kind !== 'note').map((e) => e.item.id);
  // What each would hold: a note, its items; a canvas, its cards; a matrix, its rows.
  const counts: Record<What, number> = {
    note: entries.length,
    canvas: canvasCardCount(entries),
    matrix: ticked ? rowIds.length : 0,
  };
  const liveRows = useMemo(
    () => (ticked ? 0 : matrixRows(newFromQuery(query), lib.items, lib.facts).length),
    [ticked, query, lib.items, lib.facts],
  );
  if (!ticked) counts.matrix = liveRows;
  const search = searchFromQuery(query);
  const matrices = lib.items.filter((i) => isMatrix(i) && !i.deletedAt).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

  /** The new note's or canvas's name: the words searched, else the tags, else the usual name. */
  const titleFor = (fallback: string) => {
    const words = (query.fullText ?? query.text).trim();
    const tags = query.tags.map(tagLabel).join(', ');
    return freeTitle(words || tags || fallback, noteTitles(lib.items));
  };

  const create = async (doing: 'creatingNote' | 'creatingCanvas', title: string, work: () => Promise<Item>) => {
    if (busy.current) return;
    busy.current = true;
    nav.start(doing, title);
    try {
      const made = await lib.track(work());
      lib.upsertItem(made);
      void lib.reloadLinks().catch(() => undefined);
      nav.go(`/item/${made.id}`);
    } catch (e) {
      nav.stop();
      toast(e instanceof Error ? e.message : String(e));
    } finally {
      busy.current = false;
    }
  };

  const makeNote = () => {
    const title = titleFor(tLib('untitledNote'));
    return create('creatingNote', title, async () => {
      const { body, annotationIds } = noteFromList(entries, pageLabel);
      const made = await getData().createItem({ kind: 'note', type: 'note', title, body });
      if (annotationIds.length) await getData().attachNoteToAnnotations(made.id, annotationIds);
      return made;
    });
  };

  const makeCanvas = () => {
    const title = titleFor(tCanvas('untitled'));
    return create('creatingCanvas', title, () => {
      const canvas = canvasFromList(entries, { ...canvasFiles, pageLabel });
      // Its text (the cards' text) at once, so the items on it count as cited right away.
      const body = canvasText(canvas, lib.itemById);
      return getData().createItem({ kind: 'note', type: CANVAS_TYPE, title, body, metadata: { canvas } });
    });
  };

  const makeMatrix = () => void newMatrix(matrixFromQuery(query, lib, ticked ? rowIds : undefined));

  const run = (what: What, close: () => void) => {
    close();
    setStep({ at: 'menu' });
    if (what === 'note') void makeNote();
    else if (what === 'canvas') void makeCanvas();
    else makeMatrix();
  };
  /** Straight away, or after asking when it is big. */
  const choose = (what: What, close: () => void) => {
    if (counts[what] > WARN_AT) setStep({ at: 'ask', what, count: counts[what] });
    else run(what, close);
  };
  // A note or canvas copies every item in; a matrix keeps only its filters (or its ticked rows).
  const tooMany = (what: What) => what !== 'matrix' && counts[what] > LIMIT;
  const hint = (what: What, usual: string) => (tooMany(what) ? t('makeTooMany', { count: counts[what], limit: LIMIT }) : usual);

  return (
    <Popover
      button={() => <NoteIcon size={15} />}
      buttonLabel={t('make')}
      title={t('make')}
      disabled={entries.length === 0}
      buttonClassName={buttonClassName}
      panelClassName="w-80 whitespace-normal p-1.5"
    >
      {(close) => (
        <div role="menu" className="flex flex-col">
          <p className="px-2.5 pb-1 pt-1 text-[11.5px] text-stone">
            {ticked ? t('makeFromTicked', { count: entries.length }) : t('makeFromShown', { count: entries.length })}
          </p>

          {step.at === 'menu' && (
            <>
              <Choice
                icon={<NoteIcon size={15} className="text-kind-note" />}
                label={t('makeNote')}
                hint={hint('note', t('makeNoteHint'))}
                disabled={tooMany('note')}
                onClick={() => choose('note', close)}
              />
              <Choice
                icon={<MatrixIcon size={15} className="text-kind-note" />}
                label={t('makeMatrix')}
                hint={t('makeMatrixHint')}
                onClick={() => setStep({ at: 'matrix' })}
              />
              <Choice
                icon={<CanvasIcon size={15} className="text-kind-note" />}
                label={t('makeCanvas')}
                hint={hint('canvas', t('makeCanvasHint'))}
                disabled={tooMany('canvas')}
                onClick={() => choose('canvas', close)}
              />
            </>
          )}

          {step.at === 'matrix' && (
            <div className="flex flex-col rounded-md bg-cream pb-1">
              <Back onClick={() => setStep({ at: 'menu' })} label={t('makeBack')} />
              <Choice
                icon={<Plus size={15} className="text-accent" />}
                label={t('makeNewMatrix')}
                hint={ticked ? (rowIds.length ? t('makeNewMatrixTicked') : t('makeNoRows')) : t('makeNewMatrixShown')}
                disabled={ticked && rowIds.length === 0}
                onClick={() => choose('matrix', close)}
              />
              {!searchIsEmpty(search) && matrices.length > 0 && (
                <>
                  <p className="px-2.5 pb-0.5 pt-2 text-[11.5px] text-stone">{tM('asColumnHint')}</p>
                  <div className="flex max-h-60 flex-col overflow-y-auto">
                    {matrices.map((m) => (
                      <Choice
                        key={m.id}
                        icon={<MatrixIcon size={15} className="text-kind-note" />}
                        label={m.title}
                        onClick={() => {
                          close();
                          setStep({ at: 'menu' });
                          void addSearchColumn(m.id, search, newFromQuery(query));
                        }}
                      />
                    ))}
                  </div>
                </>
              )}
            </div>
          )}

          {step.at === 'ask' && (
            <div className="flex flex-col gap-2 rounded-md bg-cream px-2.5 py-2">
              <p className="text-[13px]">{t('makeAsk', { what: step.what, count: step.count })}</p>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setStep({ at: 'menu' })}
                  className="rounded-md px-2.5 py-1 text-[12.5px] text-sage hover:bg-sand hover:text-ink"
                >
                  {t('makeBack')}
                </button>
                <button
                  type="button"
                  autoFocus
                  onClick={() => run(step.what, close)}
                  className="rounded-md bg-accent px-2.5 py-1 text-[12.5px] text-paper hover:opacity-90"
                >
                  {t('makeGo')}
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </Popover>
  );
}

function Choice(props: { icon: React.ReactNode; label: string; hint?: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="menuitem"
      disabled={props.disabled}
      onClick={props.onClick}
      className="flex items-start gap-2.5 rounded-md px-2.5 py-2 text-left text-[13.5px] hover:bg-softer disabled:text-stone disabled:hover:bg-transparent"
    >
      <span className="mt-0.5">{props.icon}</span>
      <span className="flex min-w-0 flex-col">
        <span className="truncate">{props.label}</span>
        {props.hint && <span className="text-[11.5px] text-stone">{props.hint}</span>}
      </span>
    </button>
  );
}

function Back({ onClick, label }: { onClick: () => void; label: string }) {
  return (
    <button type="button" onClick={onClick} className="flex items-center gap-1 px-2.5 pb-1 pt-2 text-[11.5px] text-sage hover:text-ink">
      <ArrowLeft size={12} /> {label}
    </button>
  );
}
