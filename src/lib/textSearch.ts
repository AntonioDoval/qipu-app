// Search inside one text (a note): every match of the query, ignoring case and accents, with the
// words around it (on its line) and the heading it falls under. Positions are in the original text, so the
// editor can mark and select them.

import { foldText } from './format';

export interface TextMatch {
  from: number;
  to: number;
  before: string;
  match: string;
  after: string;
  /** The nearest heading above the match ("" before the first heading). */
  heading: string;
}

const CONTEXT = 40;
const oneLine = (s: string) => s.replace(/\s+/g, ' ');
const lineEnd = (text: string, at: number) => {
  const end = text.indexOf('\n', at);
  return end < 0 ? text.length : end;
};

export function findMatches(text: string, query: string): TextMatch[] {
  const q = foldText(query);
  if (!q) return [];

  // The folded text, and for each of its characters the position it came from.
  let folded = '';
  const origin: number[] = [];
  let i = 0;
  for (const ch of text) {
    const f = ch.trim() ? foldText(ch) : ch.toLowerCase();
    for (let k = 0; k < f.length; k++) origin.push(i);
    folded += f;
    i += ch.length;
  }
  origin.push(text.length);

  // Headings, to say where each match is.
  const headings: { at: number; text: string }[] = [];
  for (const m of text.matchAll(/^#{1,6}[ \t]+(.+)$/gm)) headings.push({ at: m.index ?? 0, text: m[1].trim() });

  const found: TextMatch[] = [];
  for (let at = folded.indexOf(q); at >= 0; at = folded.indexOf(q, at + q.length)) {
    const from = origin[at];
    const last = origin[at + q.length - 1];
    // End after the whole last character (it may be longer than one code unit).
    let to = last + (text.codePointAt(last)! > 0xffff ? 2 : 1);
    // …and its accents, when written as separate marks.
    while (to < text.length && /\p{M}/u.test(text[to])) to++;
    const heading = headings.filter((h) => h.at <= from).at(-1)?.text ?? '';
    found.push({
      from,
      to,
      // The words around it, from its own line only.
      before: oneLine(text.slice(Math.max(0, from - CONTEXT, text.lastIndexOf('\n', from - 1) + 1), from)).trimStart(),
      match: text.slice(from, to),
      after: oneLine(text.slice(to, Math.min(to + CONTEXT, lineEnd(text, to)))).trimEnd(),
      heading,
    });
  }
  return found;
}
