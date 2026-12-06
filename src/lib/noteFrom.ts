// Notes made from what you read: from a whole item, or from one or more annotations.
// A note starts with a [[link]] to the item, then each annotation's text from that page:
// a highlight's quote (or the text inside a shape) as a block quote, a comment's own words as a
// paragraph, a drawing as just its citation. Every citation links back to its passage
// (qipu:annotation/<id>), so the quote can always be found again (for the quote library later).

import { authorDate } from '@/components/reader/geometry';
import type { Item } from '@/data/types';
import { authorsShort } from '@/lib/format';

/** "Mauss 1925, p. 81" — the citation that goes with a quote. */
export function citationFor(item: Pick<Item, 'csl' | 'year' | 'title'>, locator: string | null): string {
  const who = authorDate(authorsShort(item.csl), item.year, item.title);
  return locator ? `${who}, ${locator}` : who;
}

/** A note's title from its citation, without punctuation: "Mauss 1925, p. 17" → "Mauss 1925 p 17". */
export function plainTitle(citation: string): string {
  return citation.replace(/[.,;:]/g, '').replace(/\s+/g, ' ').trim();
}

/** The title itself if no note has it yet, else "title - 2", "title - 3"… (case-insensitive). */
export function uniqueTitle(base: string, taken: Iterable<string>): string {
  const used = new Set([...taken].map((t) => t.trim().toLowerCase()));
  if (!used.has(base.toLowerCase())) return base;
  for (let n = 2; ; n++) {
    const next = `${base} - ${n}`;
    if (!used.has(next.toLowerCase())) return next;
  }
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
