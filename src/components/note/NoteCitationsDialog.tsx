'use client';

// "Check citations" (spec §8): the note's text on the left with the citations that are not Qipu
// citations yet, highlighted; their cards on the right. Green ones are written as [@key] on
// "Apply"; yellow (in doubt) and red (not in the library) stay as they are. The person can open a
// card to adjust it, remove it (×), or mark text of the note as one more citation. Nothing in the
// note changes until "Apply".

import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { X } from '@/components/ui/icons';
import { Modal } from '@/components/ui/Modal';
import { useLibrary } from '@/components/library/LibraryProvider';
import { NewReferenceDialog } from '@/components/details/NewReferenceDialog';
import { draftForIdentifier, type DetailsDraft } from '@/components/details/detailsDraft';
import type { Item } from '@/data';
import { authorsShort, foldText } from '@/lib/format';
import type { Identified } from '@/lib/lookup/identify';
import {
  citationMarkdown,
  findNoteCitations,
  locatorText,
  matchAuthorYear,
  selectionCitation,
  type CitedWork,
  type NoteCitation,
  type NoteCitationPart,
} from '@/lib/noteCitations';

function identifiedOf(work: CitedWork): Identified {
  if (work.doi) return { kind: 'doi', doi: work.doi };
  if (work.isbn) return { kind: 'isbn', isbn: work.isbn, valid: true };
  return { kind: 'empty' };
}

/** The new reference's form, filled with what the note says of the work. */
function draftOf(work: CitedWork): DetailsDraft {
  const draft = draftForIdentifier(identifiedOf(work));
  const date = /^\d{4}/.exec(work.year)?.[0] ?? '';
  return { ...draft, title: work.title ?? '', authors: work.surname ? [{ family: work.surname, given: '' }] : [], date };
}

type State = 'ready' | 'doubt' | 'missing';

/** What the person changed in one card. */
interface Edit {
  picks?: Record<number, string>;
  locators?: Record<number, string>;
  confirmed?: boolean;
  names?: string;
  year?: string;
}

interface Card {
  key: string;
  citation: NoteCitation;
  manual: boolean;
  parts: NoteCitationPart[];
  chosen: (Item | null)[];
  state: State;
}

const TONE: Record<State, string> = {
  ready: 'bg-review-ready',
  doubt: 'bg-review-doubt',
  missing: 'bg-review-missing',
};
const UNDERLINE: Record<State, string> = {
  ready: 'border-review-ready-line',
  doubt: 'border-review-doubt-line',
  missing: 'border-review-missing-line',
};

const keyOf = (c: NoteCitation) => `${c.from}-${c.to}`;
const INPUT = 'w-full min-w-0 rounded-md border border-dust bg-surface px-2 py-1 text-[13px]';

export function NoteCitationsDialog({
  body,
  onApply,
  onClose,
}: {
  /** The note's text when the check was asked for (it can't change while the dialog is open). */
  body: string;
  onApply: (changes: { from: number; to: number; insert: string }[]) => void;
  onClose: () => void;
}) {
  const t = useTranslations('note');
  const tCommon = useTranslations('common');
  const { items } = useLibrary();
  // Read again when the library changes: an added work is then matched.
  const found = useMemo(() => findNoteCitations(body, items), [body, items]);
  const [marked, setMarked] = useState<NoteCitation[]>([]);
  const [removed, setRemoved] = useState<ReadonlySet<string>>(new Set());
  const [edits, setEdits] = useState<Record<string, Edit>>({});
  const [open, setOpen] = useState<string | null>(null);
  const [searching, setSearching] = useState<{ part: number; query: string } | null>(null);
  const [adding, setAdding] = useState<{ key: string; part: number; work: CitedWork } | null>(null);
  /** Text selected in the note, with where to show "Mark as citation". */
  const [selection, setSelection] = useState<{ citation: NoteCitation; left: number; top: number } | null>(null);
  const textBox = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);

  const cards = useMemo<Card[]>(() => {
    const overlaps = (a: NoteCitation, b: NoteCitation) => a.from < b.to && a.to > b.from;
    const all = [
      ...found.filter((c) => !marked.some((m) => overlaps(c, m))).map((citation) => ({ citation, manual: false })),
      ...marked.map((citation) => ({ citation, manual: true })),
    ];
    return all
      .filter((c) => !removed.has(keyOf(c.citation)))
      .sort((a, b) => a.citation.from - b.citation.from)
      .map(({ citation, manual }) => {
        const key = keyOf(citation);
        const edit = edits[key] ?? {};
        const parts = citation.parts.map((p, i) => {
          const locator = edit.locators?.[i] !== undefined ? locatorText(edit.locators[i]) : p.locator;
          if (!manual) return { ...p, locator };
          // A marked citation is matched from its fields, which the person can correct.
          const names = edit.names ?? p.names;
          const year = edit.year ?? p.work.year;
          return { ...p, names, locator, work: { ...p.work, surname: names.split(/,|&| and | y | e | et /)[0].trim(), year }, matches: matchAuthorYear(items, names, year) };
        });
        const picked = parts.map((_, i) => items.find((x) => x.id === edit.picks?.[i] && !x.deletedAt) ?? null);
        const chosen = parts.map((p, i) => picked[i] ?? (p.matches.length === 1 ? p.matches[0] : null));
        const asked = !!citation.doubt && !edit.confirmed && !picked.some(Boolean);
        const state: State =
          asked && citation.doubt === 'place'
            ? 'doubt'
            : parts.some((p, i) => !chosen[i] && !p.matches.length)
              ? 'missing'
              : asked || chosen.some((c) => !c)
                ? 'doubt'
                : 'ready';
        return { key, citation, manual, parts, chosen, state };
      });
  }, [found, marked, removed, edits, items]);

  const ready = cards.filter((c) => c.state === 'ready');
  const markdownOf = (c: Card) => citationMarkdown({ ...c.citation, parts: c.parts }, c.chosen as Item[]);
  const edit = (key: string, change: Edit) => setEdits((all) => ({ ...all, [key]: { ...all[key], ...change } }));
  const pick = (card: Card, part: number, id: string) => {
    edit(card.key, { picks: { ...edits[card.key]?.picks, [part]: id }, confirmed: true });
    setSearching(null);
  };

  const show = (key: string) => {
    setOpen(key);
    setSearching(null);
  };
  // The open card and its highlight come into view, whichever side was clicked.
  useEffect(() => {
    if (!open) return;
    for (const root of [textBox.current, list.current]) root?.querySelector(`[data-card="${open}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [open]);

  /** Where in the note's text a point of the selection is. */
  const offsetOf = (node: Node, offset: number) => {
    const piece = (node instanceof Element ? node : node.parentElement)?.closest<HTMLElement>('[data-at]');
    if (!piece || !textBox.current?.contains(piece)) return null;
    const range = document.createRange();
    range.setStart(piece, 0);
    range.setEnd(node, offset);
    return Number(piece.dataset.at) + range.toString().length;
  };
  const readSelected = () => {
    const sel = window.getSelection();
    const box = textBox.current;
    if (!sel || sel.isCollapsed || !sel.rangeCount || !box) return setSelection(null);
    const range = sel.getRangeAt(0);
    const from = offsetOf(range.startContainer, range.startOffset);
    const to = offsetOf(range.endContainer, range.endOffset);
    const citation = from === null || to === null ? null : selectionCitation(body, from, to);
    if (!citation) return setSelection(null);
    const at = range.getBoundingClientRect();
    const frame = box.getBoundingClientRect();
    setSelection({
      citation,
      left: Math.max(8, Math.min(at.left - frame.left + box.scrollLeft, box.clientWidth - 180)),
      top: at.bottom - frame.top + box.scrollTop + 6,
    });
  };
  const mark = (citation: NoteCitation) => {
    const key = keyOf(citation);
    // It takes the place of what it covers (to stretch or narrow a highlight).
    setMarked((all) => [...all.filter((m) => !(m.from < citation.to && m.to > citation.from)), citation]);
    setRemoved((all) => new Set([...all].filter((k) => k !== key)));
    setEdits((all) => ({ ...all, [key]: {} }));
    setSelection(null);
    window.getSelection()?.removeAllRanges();
    show(key);
  };
  const remove = (card: Card) => {
    if (card.manual) setMarked((all) => all.filter((m) => keyOf(m) !== card.key));
    // Also hides what was found there before it was marked by hand.
    setRemoved((all) => new Set([...all, card.key, ...found.filter((c) => c.from < card.citation.to && c.to > card.citation.from).map(keyOf)]));
    if (open === card.key) setOpen(null);
  };

  // The new reference's form takes the dialog's place; the choices made are kept.
  if (adding) {
    return (
      <NewReferenceDialog
        identified={identifiedOf(adding.work)}
        initial={draftOf(adding.work)}
        onSaved={(item) => edit(adding.key, { picks: { ...edits[adding.key]?.picks, [adding.part]: item.id }, confirmed: true })}
        onClose={() => setAdding(null)}
      />
    );
  }

  const pieces: React.ReactNode[] = [];
  let at = 0;
  for (const c of cards) {
    const { from, to } = c.citation;
    if (from < at) continue;
    if (from > at) pieces.push(<span key={`t${at}`} data-at={at}>{body.slice(at, from)}</span>);
    pieces.push(
      <mark
        key={c.key}
        data-at={from}
        data-card={c.key}
        onClick={() => window.getSelection()?.isCollapsed && show(c.key)}
        className={`cursor-pointer rounded-sm border-b-2 px-0.5 text-ink ${TONE[c.state]} ${UNDERLINE[c.state]} ${open === c.key ? 'outline outline-2 outline-accent' : ''}`}
      >
        {body.slice(from, to)}
      </mark>,
    );
    at = to;
  }
  pieces.push(<span key={`t${at}`} data-at={at}>{body.slice(at)}</span>);

  const describe = (item: Item) => `${authorsShort(item.csl)} ${item.year ?? ''}: ${item.title}`;
  const library = searching
    ? items
        .filter((i) => !i.deletedAt && i.kind !== 'note' && i.citekey)
        .filter((i) => {
          const hay = foldText(`${i.title} ${i.citekey} ${(i.csl.author ?? []).map((a) => a.family ?? a.literal ?? '').join(' ')} ${i.year ?? ''}`);
          return foldText(searching.query).split(/\s+/).every((w) => hay.includes(w));
        })
        .slice(0, 6)
    : [];

  const summary = (card: Card) => {
    if (card.state === 'ready') return card.chosen.map((i) => <p key={i!.id} className="truncate text-[12.5px] text-sage">→ {describe(i!)}</p>);
    if (card.citation.doubt && !edits[card.key]?.confirmed && !card.chosen.every((c, i) => c && edits[card.key]?.picks?.[i])) {
      return <p className="text-[12.5px] text-sage">{t(card.citation.doubt === 'place' ? 'citationsPlace' : 'citationsBack')}</p>;
    }
    if (card.state === 'doubt') return <p className="text-[12.5px] text-sage">{t('citationsSeveral')}</p>;
    return <p className="text-[12.5px] text-danger">{t('citationsMissing')}</p>;
  };

  const details = (card: Card) => (
    <div className="mt-2 flex flex-col gap-2.5">
      {card.manual && (
        <div className="flex gap-2 text-[12px] text-sage">
          <label className="flex min-w-0 flex-[2] flex-col">
            {t('citationsAuthors')}
            <input className={`${INPUT} text-ink`} value={card.parts[0].names} onChange={(e) => edit(card.key, { names: e.target.value })} />
          </label>
          <label className="flex min-w-0 flex-1 flex-col">
            {t('citationsYear')}
            <input className={`${INPUT} text-ink`} value={card.parts[0].work.year} onChange={(e) => edit(card.key, { year: e.target.value })} />
          </label>
        </div>
      )}
      {card.parts.map((p, i) => {
        const chosen = card.chosen[i];
        const options = chosen && !p.matches.some((m) => m.id === chosen.id) ? [chosen, ...p.matches] : p.matches;
        return (
          <div key={i} className="flex flex-col gap-1.5">
            {card.parts.length > 1 && <p className="font-mono text-[11px] text-sage">{[p.names, p.work.year].join(' ')}</p>}
            {options.map((m) => (
              <label key={m.id} className="flex cursor-pointer items-start gap-2 rounded-md border border-dust bg-surface px-2.5 py-1.5 text-[12.5px] has-[:checked]:border-accent">
                <input type="radio" name={`${card.key}-${i}`} checked={chosen?.id === m.id} onChange={() => pick(card, i, m.id)} className="mt-1 accent-accent" />
                <span className="min-w-0">{describe(m)}</span>
              </label>
            ))}
            {searching?.part === i ? (
              <div className="flex flex-col gap-1">
                <input autoFocus className={INPUT} placeholder={t('citationsSearch')} aria-label={t('citationsSearch')} value={searching.query} onChange={(e) => setSearching({ part: i, query: e.target.value })} />
                {library.map((m) => (
                  <button key={m.id} type="button" onClick={() => pick(card, i, m.id)} className="truncate rounded-md bg-surface px-2.5 py-1 text-left text-[12.5px] hover:bg-soft">
                    {describe(m)}
                  </button>
                ))}
              </div>
            ) : (
              <p className="flex flex-wrap gap-x-3 text-[12.5px]">
                <button type="button" onClick={() => setSearching({ part: i, query: '' })} className="text-accent hover:underline">
                  {t('citationsChoose')}
                </button>
                {!chosen && (
                  <button type="button" onClick={() => setAdding({ key: card.key, part: i, work: p.work })} className="text-accent hover:underline">
                    {t('citationsAdd')}
                  </button>
                )}
              </p>
            )}
            <label className="flex items-center gap-2 text-[12px] text-sage">
              {t('citationsPage')}
              <input
                className={`${INPUT} !w-32 text-ink`}
                value={edits[card.key]?.locators?.[i] ?? p.locator.replace(/^pp?\.\s*/, '')}
                onChange={(e) => edit(card.key, { locators: { ...edits[card.key]?.locators, [i]: e.target.value } })}
              />
            </label>
          </div>
        );
      })}
      {card.citation.doubt && card.state === 'doubt' && card.chosen.every((c, i) => c || !card.parts[i].matches.length) && !edits[card.key]?.confirmed && (
        <button type="button" onClick={() => edit(card.key, { confirmed: true })} className="self-start rounded-md border border-dust bg-surface px-2.5 py-1 text-[12.5px] hover:border-stone">
          {t('citationsConfirm')}
        </button>
      )}
      {card.chosen.every(Boolean) && <p className="break-all font-mono text-[11.5px] text-sage">{markdownOf(card)}</p>}
    </div>
  );

  return (
    <Modal
      title={t('checkCitations')}
      onClose={onClose}
      width="max-w-[1040px]"
      bare
      footer={
        <>
          <p className="mr-auto self-center text-[13px] text-sage">{t('citationsHint')}</p>
          <button type="button" onClick={onClose} className="rounded-md px-3 py-1.5 text-[13.5px] text-sage hover:bg-sand">
            {tCommon('cancel')}
          </button>
          <button
            type="button"
            disabled={!ready.length}
            onClick={() => {
              onApply(ready.map((c) => ({ from: c.citation.from, to: c.citation.to, insert: markdownOf(c) })));
              onClose();
            }}
            className="shrink-0 rounded-md bg-accent px-3 py-1.5 text-[13.5px] text-paper hover:opacity-90 disabled:opacity-50"
          >
            {t('citationsApply', { count: ready.length })}
          </button>
        </>
      }
    >
      <div className="flex h-[64vh] min-h-0 flex-col md:flex-row">
        <div
          ref={textBox}
          onMouseUp={readSelected}
          onKeyUp={readSelected}
          className="relative min-h-0 flex-1 overflow-y-auto whitespace-pre-wrap break-words bg-surface px-6 py-5 text-[14.5px] leading-loose"
        >
          {pieces}
          {selection && (
            <button
              type="button"
              // Keep the text selected while pressing the button.
              onMouseDown={(e) => e.preventDefault()}
              onMouseUp={(e) => e.stopPropagation()}
              onClick={() => mark(selection.citation)}
              style={{ left: selection.left, top: selection.top }}
              className="absolute select-none whitespace-nowrap rounded-md bg-ink px-2.5 py-1 text-[12.5px] leading-normal text-paper shadow-lg"
            >
              {t('citationsMark')}
            </button>
          )}
        </div>
        <ul ref={list} className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto border-t border-dust p-3 md:w-[380px] md:flex-none md:border-l md:border-t-0">
          <li className="px-1 text-[12.5px] text-sage">
            {cards.length ? t('citationsCount', { count: cards.length, ready: ready.length }) : t('citationsNone')}
          </li>
          {cards.map((card) => (
            <li key={card.key} data-card={card.key} className={`rounded-lg border px-3 py-2 ${TONE[card.state]} ${open === card.key ? 'border-accent' : 'border-transparent'}`}>
              <div className="flex items-start gap-2">
                <button type="button" onClick={() => show(card.key)} aria-expanded={open === card.key} className="min-w-0 flex-1 text-left">
                  <p className="break-words text-[13.5px]">{card.citation.text}</p>
                  {open !== card.key && summary(card)}
                </button>
                <button type="button" onClick={() => remove(card)} aria-label={t('citationsRemove')} title={t('citationsRemove')} className="shrink-0 rounded p-0.5 text-sage hover:bg-surface hover:text-ink">
                  <X size={14} />
                </button>
              </div>
              {open !== card.key && card.state === 'missing' && (
                <button
                  type="button"
                  onClick={() => {
                    const i = card.parts.findIndex((p, n) => !card.chosen[n] && !p.matches.length);
                    setAdding({ key: card.key, part: i, work: card.parts[i].work });
                  }}
                  className="text-[12.5px] text-accent hover:underline"
                >
                  {t('citationsAdd')}
                </button>
              )}
              {open === card.key && details(card)}
            </li>
          ))}
        </ul>
      </div>
    </Modal>
  );
}
