'use client';

// "Open citation review" of an item (spec §11): the passages of its stored text that cite other
// works, highlighted, with one card per cited work. Green is sure or confirmed, yellow waits for
// the person, red is not in the library. The PDF is never changed: "Save" only records which works
// of the library this item cites (and which it does not).

import { useEffect, useMemo, useState } from 'react';
import { useTranslations } from 'next-intl';
import { draftOf, identifiedOf, ItemSearch, TONE, UNDERLINE, WorkDetails, type ReviewState } from '@/components/citation/reviewParts';
import { NewReferenceDialog } from '@/components/details/NewReferenceDialog';
import { useNavigation } from '@/components/shell/NavigationProvider';
import { Check, Loader2, X } from '@/components/ui/icons';
import { Modal } from '@/components/ui/Modal';
import { useToast } from '@/components/ui/Toaster';
import { getData, type Item, type ReferenceDraft } from '@/data';
import { findNoteCitations, matchAuthorYear, selectionCitation, type CitedWork, type NoteCitationPart } from '@/lib/noteCitations';
import { asItems, flattenPage, locateTitles, targetOf, type CitationTarget, type CitationVia } from '@/lib/references';
import { useLibrary } from './LibraryProvider';
import { itemHref } from '@/lib/itemHref';

/** One place of a page that cites something. */
interface Mention {
  page: number;
  from: number;
  to: number;
  /** Which card it belongs to. */
  key: string;
}

/** What was found for one cited work, before the person's decisions. */
interface Found {
  key: string;
  label: string;
  part: NoteCitationPart | null;
  /** The one item it is, when there is no doubt about which. */
  itemId: string | null;
  sure: boolean;
  via: CitationVia;
  place: boolean;
}

interface Read {
  /** Pages on one line each, as they are shown. */
  pages: string[];
  mentions: Mention[];
  found: Found[];
}

const EMPTY_WORK: CitedWork = { surname: '', year: '', title: null, doi: null, isbn: null };
/** Characters shown on each side of a citation. */
const AROUND = 170;

const workKey = (p: NoteCitationPart) => (p.matches.length === 1 ? `item:${p.matches[0].id}` : `text:${p.names.toLowerCase()} ${p.work.year}`);

function read(raw: string[], citing: Item, items: Item[]): Read {
  const targets = items
    .filter((i) => !i.deletedAt && i.id !== citing.id)
    .map(targetOf)
    .filter((t): t is CitationTarget => t != null);
  const asked = asItems(targets);
  const pages = raw.map(flattenPage);
  const mentions: Mention[] = [];
  const found = new Map<string, Found>();
  const add = (page: number, from: number, to: number, work: Found) => {
    const kept = found.get(work.key);
    if (!kept) found.set(work.key, work);
    else if (work.sure && !kept.sure) found.set(work.key, { ...kept, sure: true, via: work.via });
    if (!mentions.some((m) => m.page === page && from < m.to && to > m.from)) mentions.push({ page, from, to, key: work.key });
  };
  pages.forEach((flat, i) => {
    if (!flat) return;
    const page = i + 1;
    for (const o of locateTitles(flat, targets)) {
      add(page, o.from, o.to, { key: `item:${o.targetId}`, label: flat.slice(o.from, o.to), part: null, itemId: o.targetId, sure: o.confidence === 'sure', via: o.via, place: false });
    }
    for (const c of findNoteCitations(flat, asked, { fullReferences: false })) {
      // "Ibid." only repeats a work already listed.
      if (c.doubt === 'back') continue;
      for (const part of c.parts) {
        // A text naming its own authors and year ("Mauss 1925" inside that very work) is not a citation.
        if (!part.matches.length && matchAuthorYear([citing], part.names, part.work.year).length) continue;
        add(page, c.from, c.to, {
          key: workKey(part),
          label: c.text,
          part,
          itemId: part.matches.length === 1 ? part.matches[0].id : null,
          sure: false,
          via: 'author-year',
          place: c.doubt === 'place' && !part.matches.length,
        });
      }
    }
  });
  mentions.sort((a, b) => a.page - b.page || a.from - b.from);
  return { pages, mentions, found: [...found.values()] };
}

export function ReferenceReviewDialog({ item, onClose }: { item: Item; onClose: () => void }) {
  const t = useTranslations('details');
  const tNote = useTranslations('note');
  const tCommon = useTranslations('common');
  const nav = useNavigation();
  const { toast } = useToast();
  const lib = useLibrary();
  const [data, setData] = useState<Read | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [whole, setWhole] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [searching, setSearching] = useState(false);
  const [saving, setSaving] = useState(false);
  const [adding, setAdding] = useState<{ key: string; work: CitedWork } | null>(null);
  /** The person's choices, saved with "Save". */
  const [picks, setPicks] = useState<Record<string, string>>({});
  const [rejected, setRejected] = useState<ReadonlySet<string>>(new Set());
  const [marked, setMarked] = useState<{ found: Found; mention: Mention }[]>([]);
  const [selection, setSelection] = useState<{ mention: Mention; found: Found; left: number; top: number } | null>(null);
  const [box, setBox] = useState<HTMLDivElement | null>(null);

  // The text is read once; the library may grow while the window is open (an added work).
  const [library] = useState(() => lib.items);
  useEffect(() => {
    let alive = true;
    getData()
      .loadPageTexts(item.id)
      .then((raw) => alive && setData(read(raw, item, library)))
      .catch((e) => alive && setError(e instanceof Error ? e.message : String(e)));
    return () => {
      alive = false;
    };
  }, [item, library]);

  const saved = useMemo(() => lib.references.filter((r) => r.citingItemId === item.id && r.citedItemId), [lib.references, item.id]);
  const live = (id: string | null | undefined) => (id ? lib.items.find((i) => i.id === id && !i.deletedAt) : undefined);

  const mentions = useMemo(
    () => (data ? [...data.mentions.filter((m) => !marked.some((x) => x.mention.page === m.page && x.mention.from < m.to && x.mention.to > m.from)), ...marked.map((x) => x.mention)] : []),
    [data, marked],
  );

  const cards = useMemo(() => {
    if (!data) return [];
    const found: Found[] = [...data.found, ...marked.map((m) => m.found).filter((f) => !data.found.some((d) => d.key === f.key))];
    // Citations saved before that are not located in the text now (only their snippet is left).
    for (const r of saved) {
      if (!found.some((f) => f.itemId === r.citedItemId)) {
        found.push({ key: `item:${r.citedItemId}`, label: '', part: null, itemId: r.citedItemId, sure: r.confidence === 'sure', via: r.via, place: false });
      }
    }
    return found
      .map((f) => {
        // A work that was missing when the text was read may be in the library now.
        const matches = f.part ? matchAuthorYear(lib.items, f.part.names, f.part.work.year).filter((i) => i.id !== item.id) : [];
        const picked = live(picks[f.key]);
        const chosen = picked ?? live(f.itemId) ?? (matches.length === 1 ? matches[0] : undefined);
        const reference = chosen ? saved.find((r) => r.citedItemId === chosen.id) : undefined;
        const at = mentions.filter((m) => m.key === f.key);
        const state: ReviewState =
          picked || reference?.status === 'confirmed' || (chosen && (f.sure || reference?.confidence === 'sure' || marked.some((m) => m.found.key === f.key)))
            ? 'ready'
            : chosen || matches.length > 1 || f.place
              ? 'doubt'
              : 'missing';
        const hidden = rejected.has(f.key) || (!picked && reference?.status === 'rejected');
        const pages = [...new Set([...at.map((m) => m.page), ...(reference && !at.length ? [reference.page] : [])])];
        return { ...f, matches, chosen, reference, state, hidden, pages, snippet: reference?.snippet ?? '' };
      })
      // Two ways of naming the same item make one card.
      .filter((c, i, all) => !c.hidden && (!c.chosen || all.findIndex((o) => !o.hidden && o.chosen?.id === c.chosen!.id) === i))
      .sort((a, b) => (a.pages[0] ?? 0) - (b.pages[0] ?? 0));
    // `live` reads lib.items, listed below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, marked, saved, picks, rejected, mentions, lib.items, item.id]);

  const cardOf = (key: string) => cards.find((c) => c.key === key) ?? cards.find((c) => c.chosen && `item:${c.chosen.id}` === key);

  // What "Save" would record: green works not yet saved as such, and the removed ones.
  const decisions = () => {
    const out: { draft: ReferenceDraft; status: 'confirmed' | 'rejected' }[] = [];
    const draft = (id: string, via: CitationVia, page: number, label: string): ReferenceDraft => ({
      citedItemId: id,
      page,
      confidence: via === 'manual' ? 'sure' : 'probable',
      via,
      doi: null,
      isbn: null,
      snippet: label,
    });
    const contextOf = (key: string) => {
      const m = mentions.find((x) => x.key === key);
      return m && data ? data.pages[m.page - 1].slice(Math.max(0, m.from - 90), m.to + 90) : '';
    };
    for (const c of cards) {
      if (c.state !== 'ready' || !c.chosen) continue;
      if (c.reference?.status === 'confirmed' || (c.reference?.status === 'auto' && c.reference.confidence === 'sure')) continue;
      out.push({ draft: draft(c.chosen.id, c.via, c.pages[0] ?? 1, contextOf(c.key)), status: 'confirmed' });
    }
    for (const key of rejected) {
      const f = [...(data?.found ?? []), ...marked.map((m) => m.found)].find((x) => x.key === key);
      const id = picks[key] ?? f?.itemId ?? key.replace(/^item:/, '');
      if (live(id)) out.push({ draft: draft(id, f?.via ?? 'author-year', mentions.find((m) => m.key === key)?.page ?? 1, contextOf(key)), status: 'rejected' });
    }
    return out;
  };
  const pending = data ? decisions() : [];

  const save = async () => {
    setSaving(true);
    try {
      await lib.decideReferences(item.id, pending);
      onClose();
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      toast(message === 'MIGRATION_020' ? t('reviewNeedsUpdate') : message);
      setSaving(false);
    }
  };

  const show = (key: string) => {
    setOpen(cardOf(key)?.key ?? key);
    setSearching(false);
  };
  useEffect(() => {
    if (!open) return;
    box?.querySelector(`[data-card="${open}"]`)?.scrollIntoView({ block: 'nearest' });
    document.querySelector(`li[data-card="${open}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [open, box]);

  const offsetOf = (node: Node, offset: number) => {
    const piece = (node instanceof Element ? node : node.parentElement)?.closest<HTMLElement>('[data-at]');
    if (!piece || !box?.contains(piece)) return null;
    const range = document.createRange();
    range.setStart(piece, 0);
    range.setEnd(node, offset);
    return { page: Number(piece.dataset.page), at: Number(piece.dataset.at) + range.toString().length };
  };
  const readSelected = () => {
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || !sel.rangeCount || !box || !data) return setSelection(null);
    const range = sel.getRangeAt(0);
    const from = offsetOf(range.startContainer, range.startOffset);
    const to = offsetOf(range.endContainer, range.endOffset);
    if (!from || !to || from.page !== to.page) return setSelection(null);
    const flat = data.pages[from.page - 1];
    const c = selectionCitation(flat, from.at, to.at);
    if (!c) return setSelection(null);
    const part = { ...c.parts[0], matches: matchAuthorYear(lib.items, c.parts[0].names, c.parts[0].work.year).filter((i) => i.id !== item.id) };
    const key = part.names ? workKey(part) : `text:${c.text.toLowerCase()}`;
    const rect = range.getBoundingClientRect();
    const frame = box.getBoundingClientRect();
    setSelection({
      mention: { page: from.page, from: c.from, to: c.to, key },
      found: { key, label: c.text, part, itemId: part.matches.length === 1 ? part.matches[0].id : null, sure: false, via: 'manual', place: false },
      left: Math.max(8, Math.min(rect.left - frame.left + box.scrollLeft, box.clientWidth - 180)),
      top: rect.bottom - frame.top + box.scrollTop + 6,
    });
  };
  const mark = () => {
    if (!selection) return;
    const { mention, found } = selection;
    setMarked((all) => [...all.filter((x) => !(x.mention.page === mention.page && x.mention.from < mention.to && x.mention.to > mention.from)), { mention, found }]);
    setRejected((all) => new Set([...all].filter((k) => k !== mention.key)));
    setSelection(null);
    window.getSelection()?.removeAllRanges();
    setOpen(mention.key);
    setSearching(false);
  };

  if (adding) {
    return (
      <NewReferenceDialog
        identified={identifiedOf(adding.work)}
        initial={draftOf(adding.work)}
        onSaved={(added) => setPicks((p) => ({ ...p, [adding.key]: added.id }))}
        onClose={() => setAdding(null)}
      />
    );
  }

  /** The text of one page: whole, or only what surrounds its citations. */
  const pageText = (flat: string, page: number) => {
    const here = mentions.filter((m) => m.page === page && cardOf(m.key)).sort((a, b) => a.from - b.from);
    const spans: [number, number][] = [];
    if (whole) spans.push([0, flat.length]);
    else
      for (const m of here) {
        const start = m.from <= AROUND ? 0 : flat.lastIndexOf(' ', m.from - AROUND) + 1;
        const space = flat.indexOf(' ', m.to + AROUND);
        const end = space < 0 ? flat.length : space;
        const last = spans[spans.length - 1];
        if (last && start <= last[1]) last[1] = Math.max(last[1], end);
        else spans.push([start, end]);
      }
    return spans.map(([start, end]) => {
      const out: React.ReactNode[] = [];
      let at = start;
      const plain = (to: number) => {
        if (to > at) out.push(<span key={at} data-page={page} data-at={at}>{flat.slice(at, to)}</span>);
        at = to;
      };
      for (const m of here) {
        if (m.from < at || m.to > end) continue;
        plain(m.from);
        const card = cardOf(m.key)!;
        out.push(
          <mark
            key={`m${m.from}`}
            data-page={page}
            data-at={m.from}
            data-card={card.key}
            onClick={() => window.getSelection()?.isCollapsed && show(card.key)}
            className={`cursor-pointer rounded-sm border-b-2 px-0.5 text-ink ${TONE[card.state]} ${UNDERLINE[card.state]} ${open === card.key ? 'outline outline-2 outline-accent' : ''}`}
          >
            {flat.slice(m.from, m.to)}
          </mark>,
        );
        at = m.to;
      }
      plain(end);
      return (
        <p key={start} className="mb-2">
          {start > 0 && '…'}
          {out}
          {end < flat.length && '…'}
        </p>
      );
    });
  };

  const shownPages = data ? data.pages.map((flat, i) => ({ flat, page: i + 1 })).filter((p) => p.flat && (whole || mentions.some((m) => m.page === p.page && cardOf(m.key)))) : [];
  const confirmed = cards.filter((c) => c.state === 'ready').length;

  return (
    <Modal
      title={t('reviewTitle')}
      onClose={onClose}
      busy={saving}
      width="max-w-[1040px]"
      bare
      footer={
        <>
          <p className="mr-auto self-center text-[13px] text-sage">{t('reviewHint')}</p>
          <button type="button" onClick={onClose} disabled={saving} className="rounded-md px-3 py-1.5 text-[13.5px] text-sage hover:bg-sand">
            {tCommon('cancel')}
          </button>
          <button
            type="button"
            disabled={!pending.length || saving}
            onClick={() => void save()}
            className="flex shrink-0 items-center gap-1.5 rounded-md bg-accent px-3 py-1.5 text-[13.5px] text-paper hover:opacity-90 disabled:opacity-50"
          >
            {saving && <Loader2 size={14} className="animate-spin" />} {tCommon('save')}
          </button>
        </>
      }
    >
      {!data ? (
        <p className="flex h-[40vh] items-center justify-center gap-2 px-6 text-[13.5px] text-sage">
          {error ?? (
            <>
              <Loader2 size={15} className="animate-spin" /> {tCommon('loading')}
            </>
          )}
        </p>
      ) : (
        <div className="flex h-[64vh] min-h-0 flex-col md:flex-row">
          <div ref={setBox} onMouseUp={readSelected} onKeyUp={readSelected} className="relative min-h-0 flex-1 overflow-y-auto break-words bg-surface px-6 py-4 text-[13.5px] leading-loose">
            <p className="flex flex-wrap items-center justify-between gap-2 text-[12.5px] text-sage">
              <span className="min-w-0 truncate">{item.title}</span>
              <button type="button" onClick={() => setWhole(!whole)} className="text-accent hover:underline">
                {t(whole ? 'reviewPassages' : 'reviewAll')}
              </button>
            </p>
            {shownPages.map(({ flat, page }) => (
              <section key={page}>
                <h3 className="mb-1.5 mt-3 flex items-center justify-between border-b border-sand pb-0.5 font-mono text-[10.5px] font-normal uppercase tracking-wider text-sage">
                  {t('reviewPage', { page })}
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      nav.go(itemHref(item.id, { page: page }));
                    }}
                    className="font-ui text-[12px] normal-case tracking-normal text-accent hover:underline"
                  >
                    {t('reviewOpenReader')}
                  </button>
                </h3>
                {pageText(flat, page)}
              </section>
            ))}
            {selection && (
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onMouseUp={(e) => e.stopPropagation()}
                onClick={mark}
                style={{ left: selection.left, top: selection.top }}
                className="absolute select-none whitespace-nowrap rounded-md bg-ink px-2.5 py-1 text-[12.5px] leading-normal text-paper shadow-lg"
              >
                {tNote('citationsMark')}
              </button>
            )}
          </div>
          <ul className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto border-t border-dust p-3 md:w-[380px] md:flex-none md:border-l md:border-t-0">
            <li className="px-1 text-[12.5px] text-sage">{cards.length ? t('reviewCount', { count: cards.length, ready: confirmed }) : t('reviewNone')}</li>
            {cards.map((c) => {
              const isOpen = open === c.key;
              const options = c.chosen ? [c.chosen] : c.matches;
              const title = c.label || c.chosen?.title || '';
              return (
                <li key={c.key} data-card={c.key} className={`rounded-lg border px-3 py-2 ${TONE[c.state]} ${isOpen ? 'border-accent' : 'border-transparent'}`}>
                  <div className="flex items-start gap-2">
                    <button type="button" onClick={() => show(c.key)} aria-expanded={isOpen} className="font-body min-w-0 flex-1 text-left">
                      <p className="line-clamp-2 break-words text-[13.5px]">{title}</p>
                      <p className="text-[12px] text-sage">{t('reviewPages', { count: c.pages.length, pages: c.pages.join(', ') })}</p>
                      {!isOpen && c.state !== 'ready' && (
                        <p className={`truncate text-[12.5px] ${c.state === 'missing' ? 'text-danger' : 'text-sage'}`}>
                          {c.state === 'missing' ? tNote('citationsMissing') : c.chosen ? `→ ${c.chosen.title}` : c.matches.length ? tNote('citationsSeveral') : tNote('citationsPlace')}
                        </p>
                      )}
                      {!isOpen && c.state === 'ready' && c.chosen && title !== c.chosen.title && <p className="truncate text-[12.5px] text-sage">→ {c.chosen.title}</p>}
                    </button>
                    <button type="button" onClick={() => setRejected((all) => new Set([...all, c.key]))} aria-label={tNote('citationsRemove')} title={tNote('citationsRemove')} className="shrink-0 rounded p-0.5 text-sage hover:bg-surface hover:text-ink">
                      <X size={14} />
                    </button>
                  </div>
                  {!isOpen && c.state === 'missing' && c.part && (
                    <button type="button" onClick={() => setAdding({ key: c.key, work: c.part?.work ?? EMPTY_WORK })} className="text-[12.5px] text-accent hover:underline">
                      {tNote('citationsAdd')}
                    </button>
                  )}
                  {isOpen && (
                    <div className="mt-2 flex flex-col gap-2">
                      {options.map((m) =>
                        c.chosen ? (
                          <div key={m.id} className="rounded-md border border-accent bg-surface px-2.5 py-1.5">
                            <WorkDetails item={m} />
                          </div>
                        ) : (
                          <button key={m.id} type="button" onClick={() => setPicks({ ...picks, [c.key]: m.id })} className="rounded-md border border-dust bg-surface px-2.5 py-1.5 text-left hover:border-accent">
                            <WorkDetails item={m} />
                          </button>
                        ),
                      )}
                      {c.snippet && !c.pages.some((p) => mentions.some((x) => x.key === c.key && x.page === p)) && <p className="text-[12px] italic text-sage">{c.snippet}</p>}
                      {searching ? (
                        <ItemSearch
                          items={lib.items.filter((i) => i.id !== item.id)}
                          onPick={(m) => {
                            setPicks({ ...picks, [c.key]: m.id });
                            setSearching(false);
                          }}
                        />
                      ) : (
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[12.5px]">
                          {c.state === 'doubt' && c.chosen && (
                            <button type="button" onClick={() => setPicks({ ...picks, [c.key]: c.chosen!.id })} className="flex items-center gap-1 rounded-md border border-dust bg-surface px-2.5 py-1 hover:border-stone">
                              <Check size={12} /> {t('reviewYes')}
                            </button>
                          )}
                          <button type="button" onClick={() => setSearching(true)} className="text-accent hover:underline">
                            {tNote('citationsChoose')}
                          </button>
                          {!c.chosen && c.part && (
                            <button type="button" onClick={() => setAdding({ key: c.key, work: c.part?.work ?? EMPTY_WORK })} className="text-accent hover:underline">
                              {tNote('citationsAdd')}
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </Modal>
  );
}
