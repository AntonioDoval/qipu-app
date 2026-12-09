// Notes made from what you read: from a whole item, or from one or more annotations.
// A note starts with a [[link]] to the item, then each annotation's text from that page:
// a highlight's quote (or the text inside a shape) as a block quote, a comment's own words as a
// paragraph, a drawing as just its citation. Every citation links back to its passage
// (qipu:annotation/<id>), so the quote can always be found again (for the quote library later).

import { authorDate } from '@/components/reader/geometry';
import type { Item } from '@/data/types';
import { authorsShort, foldText } from '@/lib/format';

/** "Mauss 1925, p. 81" — the citation that goes with a quote. */
export function citationFor(item: Pick<Item, 'csl' | 'year' | 'title'>, locator: string | null): string {
  const who = authorDate(authorsShort(item.csl), item.year, item.title);
  return locator ? `${who}, ${locator}` : who;
}

/** A note's title from its citation, without punctuation: "Mauss 1925, p. 17" → "Mauss 1925 p 17". */
export function plainTitle(citation: string): string {
  return citation.replace(/[.,;:]/g, '').replace(/\s+/g, ' ').trim();
}

/** Titles compare the way [[links]] find them: ignoring case and accents. */
const sameTitle = (taken: Iterable<string>) => {
  const used = new Set([...taken].map(foldText));
  return (title: string) => used.has(foldText(title));
};

/** Two notes never share a title: the title itself, else "title (1)", "title (2)"… */
export function freeTitle(base: string, taken: Iterable<string>): string {
  const isTaken = sameTitle(taken);
  const clean = base.trim();
  if (!isTaken(clean)) return clean;
  for (let n = 1; ; n++) {
    const next = `${clean} (${n})`;
    if (!isTaken(next)) return next;
  }
}

/** The titles of the user's notes (not in the trash), leaving one note out (the one being renamed). */
export function noteTitles(items: Pick<Item, 'id' | 'kind' | 'title' | 'deletedAt'>[], except?: string): string[] {
  return items.filter((i) => i.kind === 'note' && !i.deletedAt && i.id !== except).map((i) => i.title);
}

/** What one annotation brings into a note. */
export interface NotePart {
  /** quote: a highlight, or text inside a shape · words: a comment · cite: only the citation (a drawing). */
  kind: 'quote' | 'words' | 'cite';
  text: string;
  citation: string;
  annotationId: string;
}

/** A link back to the passage: "[Mauss 1925, p. 17](qipu:annotation/…)". */
export function passageLink(citation: string, annotationId: string): string {
  return `[${citation.replace(/[[\]]/g, '')}](qipu:annotation/${annotationId})`;
}

/** The annotation id in a passage link, or null. */
export function annotationIdOf(href: string): string | null {
  return /^qipu:annotation\/([0-9a-z-]+)$/i.exec(href.trim())?.[1] ?? null;
}

/** The title written so that [[…]] can hold it (brackets and "|" would end the link). */
export function linkableTitle(title: string): string {
  return title.replace(/[[\]|]/g, ' ').replace(/\s+/g, ' ').trim();
}

function partText(p: NotePart): string {
  const link = `(${passageLink(p.citation, p.annotationId)})`;
  if (p.kind === 'quote') return `> ${p.text.replace(/\s+/g, ' ').trim()} ${link}`;
  if (p.kind === 'words' && p.text.trim()) return `${p.text.trim()} ${link}`;
  return link;
}

/** The start of a new note: the [[link]] to the item, then each part, then room to write. */
export function noteBody(itemTitle: string, parts: NotePart[]): string {
  return [`[[${linkableTitle(itemTitle)}]]`, ...parts.map(partText)].join('\n\n') + '\n\n';
}

/**
 * A note from annotations in one or more sources (Annotations mode): for each source, its [[link]]
 * and then its annotations, as `noteBody` does for one.
 */
export function noteBodyFromSources(groups: { itemTitle: string; parts: NotePart[] }[]): string {
  return groups.map((g) => noteBody(g.itemTitle, g.parts).trimEnd()).join('\n\n') + '\n\n';
}

/** What an annotation brings into a note when its PDF is not open (a shape gives only its citation). */
export function notePartOf(a: { id: string; kind: string; text: string | null; locator: string | null }, item: Pick<Item, 'csl' | 'year' | 'title'>): NotePart {
  const base = { citation: citationFor(item, a.locator), annotationId: a.id };
  if (a.kind === 'highlight') return { ...base, kind: 'quote', text: a.text ?? '' };
  if (a.kind === 'comment') return { ...base, kind: 'words', text: a.text ?? '' };
  return { ...base, kind: 'cite', text: '' };
}
