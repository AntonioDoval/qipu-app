// The "@" picker's rules (spec §8, Citations in notes): what it finds for what is typed, and the
// Markdown it writes. Citations are Pandoc's: [@mauss1925, p. 81]; quotes carry their citation.

import type { Annotation, Item } from '@/data';
import { foldText } from '@/lib/format';

const REFS = 6;
const HIGHLIGHTS = 6;

export interface CiteMatches {
  refs: Item[];
  highlights: { annotation: Annotation; item: Item }[];
}

const words = (query: string) => foldText(query).split(/\s+/).filter(Boolean);

/** References and sources (by citekey, author, year or title), and highlights (by their words or the author). */
export function citeMatches(query: string, items: Item[], annotations: Annotation[], selfId: string): CiteMatches {
  const ws = words(query);
  const citable = items.filter((i) => i.id !== selfId && !i.deletedAt && i.kind !== 'note' && !!i.citekey);

  const refs = citable
    .map((item) => {
      const key = item.citekey!.toLowerCase();
      const who = foldText(`${item.creatorsText ?? ''} ${item.year ?? ''}`);
      const title = foldText(item.title);
      const hay = `${key} ${who} ${title}`;
      if (!ws.every((w) => hay.includes(w))) return null;
      const first = ws[0] ?? '';
      const score = !first ? 0 : key.startsWith(first) ? 3 : who.split(/\s+/).some((p) => p.startsWith(first)) ? 2 : title.startsWith(first) ? 1 : 0;
      return { item, score };
    })
    .filter((x): x is { item: Item; score: number } => !!x)
    .sort((a, b) => b.score - a.score || (b.item.updatedAt ?? '').localeCompare(a.item.updatedAt ?? ''))
    .slice(0, REFS)
    .map((x) => x.item);

  // Highlights once there is something to look for (three letters or more).
  const highlights: CiteMatches['highlights'] = [];
  if (ws.join('').length >= 3) {
    const byId = new Map(citable.map((i) => [i.id, i]));
    const scored: { annotation: Annotation; item: Item; score: number }[] = [];
    for (const annotation of annotations) {
      if (annotation.deletedAt || annotation.kind !== 'highlight' || !annotation.text?.trim()) continue;
      const item = byId.get(annotation.itemId);
      if (!item) continue;
      const text = foldText(annotation.text);
      const who = foldText(`${item.creatorsText ?? ''} ${item.year ?? ''} ${item.citekey}`);
      if (!ws.every((w) => text.includes(w) || who.includes(w))) continue;
      // More of the typed words in the highlight itself ranks higher.
      scored.push({ annotation, item, score: ws.filter((w) => text.includes(w)).length });
    }
    scored.sort(
      (a, b) =>
        b.score - a.score ||
        a.item.title.localeCompare(b.item.title) ||
        (a.annotation.page ?? 0) - (b.annotation.page ?? 0),
    );
    for (const { annotation, item } of scored.slice(0, HIGHLIGHTS)) highlights.push({ annotation, item });
  }
  return { refs, highlights };
}

/** A highlight's text around the first typed word, for the picker (about `max` characters). */
export function snippet(text: string, query: string, max = 120): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  const folded = foldText(clean);
  const at = words(query)
    .map((w) => folded.indexOf(w))
    .filter((i) => i >= 0)
    .sort((a, b) => a - b)[0];
  const start = at === undefined || at < max / 3 ? 0 : Math.min(at - Math.floor(max / 3), clean.length - max);
  return `${start > 0 ? '…' : ''}${clean.slice(start, start + max).trim()}${start + max < clean.length ? '…' : ''}`;
}

/** A change to the note's text: replace from–to with insert, then put the cursor at `cursor`. */
export interface Edit {
  from: number;
  to: number;
  insert: string;
  cursor: number;
}

/** The citation's inside: "@mauss1925, p. 81". */
const citeItem = (key: string, locator: string | null) => `@${key}${locator?.trim() ? `, ${locator.trim()}` : ''}`;

/**
 * Insert a citation where "@query" was typed (from–to). `line` is the text of the line up to `from`
 * and `lineStart` its position. Inside brackets being written ("[see @"), only "@key" goes in;
 * right after another citation ("[@a] @"), it joins it ("[@a; @b]"); otherwise "[@key]".
 */
export function citationEdit(at: { from: number; to: number; line: string; lineStart: number }, key: string, locator: string | null): Edit {
  const inner = citeItem(key, locator);
  // An open "[" on this line: the citation's brackets are being typed ("[see @", "[@a; @").
  if (at.line.lastIndexOf('[') > at.line.lastIndexOf(']')) {
    return { from: at.from, to: at.to, insert: inner, cursor: at.from + inner.length };
  }
  const joined = /\[[^[\]]*@[^[\]]*\]\s*$/.exec(at.line);
  if (joined) {
    const close = at.lineStart + joined.index + joined[0].lastIndexOf(']');
    const insert = `; ${inner}]`;
    return { from: close, to: at.to, insert, cursor: close + insert.length };
  }
  const insert = `[${inner}]`;
  return { from: at.from, to: at.to, insert, cursor: at.from + insert.length };
}

/**
 * Insert a work's full reference where "@query" was typed: "[@key]{.full}", on its own (it never
 * joins a citation before it). Inside brackets being written, only "@key" goes in, as for any citation.
 */
export function fullCitationEdit(at: { from: number; to: number; line: string; lineStart: number }, key: string): Edit {
  if (at.line.lastIndexOf('[') > at.line.lastIndexOf(']')) return citationEdit(at, key, null);
  const insert = `[${citeItem(key, null)}]{.full}`;
  return { from: at.from, to: at.to, insert, cursor: at.from + insert.length };
}

/**
 * Insert a highlight as a quote with its citation. At the start of an empty line: a block quote
 * ("> text [@key, p. 81]") and a new paragraph after it; inside a sentence: “text” [@key, p. 81].
 */
export function quoteEdit(at: { from: number; to: number; line: string }, text: string, key: string, locator: string | null): Edit {
  const quote = text.replace(/\s+/g, ' ').trim();
  const cite = `[${citeItem(key, locator)}]`;
  if (!at.line.trim()) {
    const insert = `> ${quote} ${cite}\n\n`;
    const from = at.from - at.line.length;
    return { from, to: at.to, insert, cursor: from + insert.length };
  }
  const insert = `“${quote}” ${cite}`;
  return { from: at.from, to: at.to, insert, cursor: at.from + insert.length };
}

/**
 * Whether the picker should stay open for this "@…": it closes once the words typed after a
 * finished citation ("@mauss1925 dice que") or a search with spaces match nothing.
 */
export function citeOpen(query: string, found: CiteMatches, citekeys: Set<string>): boolean {
  if (!query.includes(' ')) return true;
  if (citekeys.has(query.split(' ')[0])) return false;
  return found.refs.length + found.highlights.length > 0;
}
