// The words of a search (library search bar, matrix columns). One syntax, two engines that agree:
// this file matches text in the browser (annotations, notes, pasted texts), and `toTsQuery` turns the
// same search into a Postgres text query for PDF pages (migration 011). Whole words; accents and
// capitals are ignored.
//   deuda fiar          both words
//   deuda fiar; deber   (deuda and fiar) or deber: a semicolon separates alternatives
//   "todos deben"       the exact phrase
//   deud*               words that start with "deud" (deuda, deudas, deudor)
//   deuda -banco        deuda, but not where "banco" also appears

import { foldText } from './format';

/** One term: a word, or several words in a row (a phrase). `prefix`: the last word may continue. */
export interface SearchTerm {
  words: string[];
  prefix: boolean;
  negate: boolean;
}

/** Alternatives (any of them), each a list of terms that must all hold. Alternatives without a positive term are dropped. */
export type ParsedSearch = SearchTerm[][];

const WORD = /[\p{L}\p{N}\p{M}]+/gu;

/** Accent- and case-free words of a piece of text, the way Postgres' `qipu` configuration reads them. */
function foldedWords(text: string): string[] {
  return (text.match(WORD) ?? []).flatMap((w) => foldText(w).match(WORD) ?? []);
}

/** "deuda fiar; -banco \"todos deben\" deud*" → alternatives of terms. */
export function parseSearch(text: string): ParsedSearch {
  const alternatives: ParsedSearch = [];
  let terms: SearchTerm[] = [];
  let raw = '';
  let quoted = false;
  let negate = false;
  const endTerm = (phrase = false) => {
    let body = raw;
    let prefix = false;
    if (!phrase && body.startsWith('-')) {
      negate = true;
      body = body.slice(1);
    }
    if (/\*\s*$/.test(body)) prefix = true;
    const words = foldedWords(body);
    if (words.length) terms.push({ words, prefix, negate });
    raw = '';
    negate = false;
  };
  const endAlternative = () => {
    endTerm();
    if (terms.some((t) => !t.negate)) alternatives.push(terms);
    terms = [];
  };
  for (const ch of text) {
    if (ch === '"' || ch === '“' || ch === '”') {
      if (quoted) {
        endTerm(true);
      } else {
        // `-"a phrase"` excludes the phrase.
        const neg = raw === '-';
        if (!neg) endTerm();
        raw = '';
        negate = neg;
      }
      quoted = !quoted;
    } else if (quoted) raw += ch;
    else if (ch === ';') endAlternative();
    else if (/\s/.test(ch)) endTerm();
    else raw += ch;
  }
  endAlternative();
  return alternatives;
}

/** True when the search has nothing to look for. */
export const isEmptySearch = (s: ParsedSearch) => s.length === 0;

interface Word {
  start: number;
  end: number;
  folded: string;
}

/** The words of a text with their place in it (so matches can be marked in the original text). */
function wordsOf(text: string): Word[] {
  const out: Word[] = [];
  for (const m of text.matchAll(WORD)) {
    const parts = foldText(m[0]).match(WORD) ?? [];
    for (const folded of parts) out.push({ start: m.index, end: m.index + m[0].length, folded });
  }
  return out;
}

/** Where a term occurs: the index of each first word. */
function termAt(words: Word[], term: SearchTerm, i: number): boolean {
  const n = term.words.length;
  if (i + n > words.length) return false;
  for (let k = 0; k < n; k++) {
    const w = words[i + k].folded;
    const want = term.words[k];
    const last = k === n - 1;
    if (last && term.prefix ? !w.startsWith(want) : w !== want) return false;
  }
  return true;
}

function occurs(words: Word[], term: SearchTerm): boolean {
  for (let i = 0; i < words.length; i++) if (termAt(words, term, i)) return true;
  return false;
}

function alternativeHolds(words: Word[], terms: SearchTerm[]): boolean {
  return terms.every((t) => occurs(words, t) !== t.negate);
}

/** Does the text match the search? An empty search matches everything. */
export function matchesSearch(text: string, search: ParsedSearch): boolean {
  if (!search.length) return true;
  const words = wordsOf(text);
  return search.some((terms) => alternativeHolds(words, terms));
}

/** The words to mark: every word of a positive term, in the alternatives that hold. Sorted. */
function markedWords(words: Word[], search: ParsedSearch): number[] | null {
  const holding = search.filter((terms) => alternativeHolds(words, terms));
  if (search.length && !holding.length) return null;
  const marked = new Set<number>();
  for (const terms of holding)
    for (const t of terms) {
      if (t.negate) continue;
      for (let i = 0; i < words.length; i++) if (termAt(words, t, i)) for (let k = 0; k < t.words.length; k++) marked.add(i + k);
    }
  return [...marked].sort((a, b) => a - b);
}

/** A piece of the text around `at` (about `size` characters, a third before), on word boundaries. */
function windowAround(text: string, at: number, size: number): [number, number] {
  if (text.length <= size) return [0, text.length];
  let from = Math.max(0, at - Math.floor(size / 3));
  if (from > 0) from = text.indexOf(' ', from) + 1 || from;
  if (from > at) from = at;
  let to = Math.min(text.length, from + size);
  if (to < text.length) {
    const space = text.lastIndexOf(' ', to);
    if (space > at) to = space;
  }
  return [from, to];
}

/** text[from, to) with the marked words in ⟦ ⟧, spaces tidied, "…" where it was cut. */
function render(text: string, words: Word[], marked: number[], from: number, to: number): string {
  let out = '';
  let at = from;
  for (const i of marked) {
    const w = words[i];
    if (w.start < from || w.end > to || w.start < at) continue;
    out += `${text.slice(at, w.start)}⟦${text.slice(w.start, w.end)}⟧`;
    at = w.end;
  }
  out += text.slice(at, to);
  out = out.replace(/\s+/g, ' ').trim();
  return `${from > 0 ? '…' : ''}${out}${to < text.length ? '…' : ''}`;
}

/**
 * The text with its matched words wrapped in ⟦ ⟧ (the marks `splitSnippet` reads), or null when it
 * doesn't match. Only the alternatives that hold are marked. With `max`, a long text is cut to about
 * that many characters around the first match ("…" where it was cut).
 */
export function markMatches(text: string, search: ParsedSearch, max?: number): string | null {
  const words = wordsOf(text);
  const marked = markedWords(words, search);
  if (!marked) return null;
  const [from, to] = max ? windowAround(text, marked.length ? words[marked[0]].start : 0, max) : [0, text.length];
  return render(text, words, marked, from, to);
}

/**
 * Every place a long text (a note, a pasted text, a PDF page) matches: one marked passage of about
 * `size` characters per match, nearby matches sharing a passage. Empty when the text doesn't match.
 */
export function passagesOf(text: string, search: ParsedSearch, size = 220): string[] {
  if (!search.length) return [];
  const words = wordsOf(text);
  const marked = markedWords(words, search);
  if (!marked) return [];
  const out: string[] = [];
  let coveredTo = -1;
  for (const i of marked) {
    if (words[i].start < coveredTo) continue;
    const [from, to] = windowAround(text, words[i].start, size);
    out.push(render(text, words, marked, from, to));
    coveredTo = to;
  }
  return out;
}

/** The first matched word, as written in the text (to find it again in the reader). */
export function firstMatch(snippet: string): string | null {
  return /⟦([^⟧]*)⟧/.exec(snippet)?.[1] ?? null;
}

/**
 * The same search as a Postgres text query (`to_tsquery('public.qipu', …)`). Every word is quoted
 * and only letters and digits reach it, so typed text can't break the query. Null for an empty search.
 */
export function toTsQuery(search: ParsedSearch): string | null {
  const term = (t: SearchTerm) => {
    const parts = t.words.map((w, k) => `'${w}'${t.prefix && k === t.words.length - 1 ? ':*' : ''}`);
    const body = parts.length > 1 ? `(${parts.join(' <-> ')})` : parts[0];
    return t.negate ? `!${body}` : body;
  };
  const groups = search.map((terms) => `(${terms.map(term).join(' & ')})`);
  return groups.length ? groups.join(' | ') : null;
}
