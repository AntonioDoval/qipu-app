// Finding which items of the library a text cites (docs/ui-spec.md §11, "Citations between
// items"). Pure logic, runs in the browser: it reads the page texts Qipu already stores and says,
// for each other item of the library, whether the text cites it, on which page and how sure that is.
//
// There is no "references section" step: a citation is looked for anywhere in the text (footnotes,
// body, bibliography). A work is recognised by (best first):
//   sure      its DOI or ISBN, or its title with its first author's surname close by;
//   probable  only the start of a long title, a long title with no author nearby, a short title
//             with author and year, or the title and author with a different year (another edition);
//   nothing   an author and a year alone ("Geertz 1973"): too many wrong matches.

import type { CslData, CslName, Item } from '@/data/types';
import { findDois, findIsbns, validIsbn10, validIsbn13 } from '@/lib/pdf/identifiers';

export type Confidence = 'sure' | 'probable';
export type CitationVia = 'doi' | 'isbn' | 'title' | 'title-start' | 'title-only' | 'short-title' | 'edition';

/** What is needed to look for one item in other texts. */
export interface CitationTarget {
  id: string;
  title: string;
  /** Family name of the first author (else editor), as written. */
  surname: string | null;
  year: number | null;
  doi: string | null;
  /** ISBN-13s, digits only. */
  isbns: string[];
}

export interface Citation {
  targetId: string;
  /** Page of the citing text where it was found (1 = first page). */
  page: number;
  confidence: Confidence;
  via: CitationVia;
  /** A bit of the page around the match, for the Info panel. */
  snippet: string;
}

/** How far (in characters of tidied text) the author or year may be from the title. */
const WINDOW = 300;
/** A title shorter than this many words is "short". */
const LONG_TITLE_WORDS = 4;
/** Words of a title that must match when only its start is found. */
const START_WORDS = 5;

// ─── Making a target from an item ───────────────────────────────────────────

function firstFamily(csl: CslData): string | null {
  const people: CslName[] = [csl.author, csl.editor, csl.interviewer].find((l) => l && l.length > 0) ?? [];
  const n = people[0];
  const name = (n?.family ?? n?.literal ?? '').trim();
  return name || null;
}

/** ISBN-10 → ISBN-13 (so an edition printed with either number is found). */
function toIsbn13(digits: string): string | null {
  if (digits.length === 13) return validIsbn13(digits) ? digits : null;
  if (digits.length === 10 && validIsbn10(digits)) {
    const body = '978' + digits.slice(0, 9);
    const sum = [...body].reduce((s, c, i) => s + Number(c) * (i % 2 ? 3 : 1), 0);
    return body + String((10 - (sum % 10)) % 10);
  }
  return null;
}

export function isbnsOf(text: string | undefined): string[] {
  if (!text) return [];
  const out = new Set<string>();
  for (const part of text.split(/[,;/\s]+(?=\d|ISBN)/i)) {
    const digits = part.replace(/[^0-9X]/gi, '').toUpperCase();
    const isbn = toIsbn13(digits);
    if (isbn) out.add(isbn);
  }
  return [...out];
}

/** The target for a bibliography item or a source, or null for notes and untitled items. */
export function targetOf(item: Pick<Item, 'id' | 'kind' | 'title' | 'csl' | 'year'>): CitationTarget | null {
  if (item.kind === 'note' || !item.title.trim()) return null;
  return {
    id: item.id,
    title: item.title,
    surname: firstFamily(item.csl),
    year: item.year,
    doi: item.csl.DOI ? item.csl.DOI.trim().toLowerCase().replace(/^(?:doi:\s*|https?:\/\/(?:dx\.)?doi\.org\/)/i, '') : null,
    isbns: isbnsOf(item.csl.ISBN),
  };
}

// ─── Tidying text ───────────────────────────────────────────────────────────

const SPECIAL: Record<string, string> = { ł: 'l', ø: 'o', đ: 'd', ð: 'd', ħ: 'h', ı: 'i', æ: 'ae', œ: 'oe', ß: 'ss', þ: 'th' };
const HYPHENS = new Set(['-', '\u00ad', '\u2010', '\u2011']);

const isWordChar = (ch: string) => /[\p{L}\p{N}]/u.test(ch);

export interface Tidy {
  /** Lower case, no accents, every run of punctuation or spaces is one space, with spaces at both ends. */
  text: string;
  /** For each character of `text`, where it came from in the original. */
  from: number[];
}

/**
 * The text as it is compared: a word broken by a hyphen at the end of a line is joined again
 * ("anthro-\npology"), accents and case are dropped, and everything that is not a letter or a digit
 * becomes one space.
 */
export function tidy(raw: string): Tidy {
  const out: string[] = [' '];
  const from: number[] = [0];
  const chars = [...raw];
  // Index of each code point in the original string (for snippets).
  const pos: number[] = [];
  let p = 0;
  for (const c of chars) {
    pos.push(p);
    p += c.length;
  }
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    if (HYPHENS.has(ch) && out.length > 1 && isWordChar(out[out.length - 1])) {
      // "word-" at the end of a line, the rest of the word on the next one: join them.
      let j = i + 1;
      while (j < chars.length && /[ \t\r]/.test(chars[j])) j++;
      if (j < chars.length && chars[j] === '\n') {
        j++;
        while (j < chars.length && /[ \t\r]/.test(chars[j])) j++;
        if (j < chars.length && /\p{Ll}/u.test(chars[j])) {
          i = j - 1;
          continue;
        }
      }
    }
    // Plain letters and digits, most of any text, skip the slower accent folding.
    if (/^[a-zA-Z0-9]$/.test(ch)) {
      out.push(ch.toLowerCase());
      from.push(pos[i]);
    } else if (isWordChar(ch)) {
      const lower = ch.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
      const folded = [...lower].map((c) => SPECIAL[c] ?? c).join('');
      for (const f of folded) {
        out.push(f);
        from.push(pos[i]);
      }
    } else if (out[out.length - 1] !== ' ') {
      out.push(' ');
      from.push(pos[i]);
    }
  }
  if (out[out.length - 1] !== ' ') {
    out.push(' ');
    from.push(raw.length);
  }
  return { text: out.join(''), from };
}

/** A title or name as it is compared, with a space at each end. */
function tidyPhrase(s: string): string {
  const t = tidy(s).text.trim();
  return t ? ` ${t} ` : '';
}

const wordCount = (phrase: string) => phrase.trim().split(' ').filter(Boolean).length;

/** The part of a title before ":" or "?" ("Debt: the first 5,000 years" → "Debt"), or the whole title. */
function mainTitle(title: string): string {
  const cut = title.search(/[:?]\s/);
  return cut > 0 ? title.slice(0, cut + (title[cut] === '?' ? 1 : 0)) : title;
}

// ─── Looking for one target in one page ─────────────────────────────────────

function allIndexes(text: string, phrase: string): number[] {
  const found: number[] = [];
  let at = text.indexOf(phrase);
  while (at !== -1) {
    found.push(at);
    at = text.indexOf(phrase, at + phrase.length - 1);
  }
  return found;
}

const hasNear = (text: string, phrase: string, from: number, to: number) =>
  text.slice(Math.max(0, from - WINDOW), Math.min(text.length, to + WINDOW)).includes(phrase);

/** Four-digit years (1500–2100) written within the window around a match. */
function yearsNear(text: string, from: number, to: number): number[] {
  const around = text.slice(Math.max(0, from - WINDOW), Math.min(text.length, to + WINDOW));
  return [...around.matchAll(/ (1[5-9]\d\d|20\d\d) /g)].map((m) => Number(m[1]));
}

interface Found {
  confidence: Confidence;
  via: CitationVia;
  /** Where in the tidied text (title matches). */
  at: number;
  length: number;
  /** Where in the original text, when known (DOI and ISBN matches). */
  rawAt?: number;
}

const RANK: Record<CitationVia, number> = {
  doi: 0, isbn: 1, title: 2, edition: 3, 'title-start': 4, 'short-title': 5, 'title-only': 6,
};

function better(a: Found | null, b: Found | null): Found | null {
  if (!a) return b;
  if (!b) return a;
  const ca = a.confidence === 'sure' ? 0 : 1;
  const cb = b.confidence === 'sure' ? 0 : 1;
  if (ca !== cb) return ca < cb ? a : b;
  return RANK[a.via] <= RANK[b.via] ? a : b;
}

/** Looks for the title (and author, year) of `target` in the tidied text of one page. */
function findByTitle(text: string, target: CitationTarget): Found | null {
  const surname = target.surname ? tidyPhrase(target.surname) : '';
  const fullTitle = tidyPhrase(target.title);
  const main = tidyPhrase(mainTitle(target.title));
  const mainWords = wordCount(main);
  let best: Found | null = null;

  // The whole title, and its main part (before ":"), each with the author close by.
  for (const phrase of new Set([fullTitle, main])) {
    const words = wordCount(phrase);
    if (words < 2) continue;
    const long = words >= LONG_TITLE_WORDS;
    for (const at of allIndexes(text, phrase)) {
      const end = at + phrase.length;
      const authorNear = surname ? hasNear(text, surname, at, end) : false;
      if (long && authorNear) {
        // A different year next to it points to another edition or translation.
        const years = yearsNear(text, at, end);
        const sameYear = target.year == null || years.length === 0 || years.includes(target.year);
        best = better(best, { confidence: sameYear ? 'sure' : 'probable', via: sameYear ? 'title' : 'edition', at, length: phrase.length });
      } else if (!long && authorNear && target.year != null && yearsNear(text, at, end).includes(target.year)) {
        best = better(best, { confidence: 'probable', via: 'short-title', at, length: phrase.length });
      } else if (words >= 6 && !authorNear) {
        best = better(best, { confidence: 'probable', via: 'title-only', at, length: phrase.length });
      }
    }
  }

  // Only the start of a long title (cut by a line or page break) with the author close by.
  if (!best && mainWords >= 6 && surname) {
    const start = ` ${main.trim().split(' ').slice(0, START_WORDS).join(' ')} `;
    for (const at of allIndexes(text, start)) {
      if (hasNear(text, surname, at, at + start.length)) {
        best = better(best, { confidence: 'probable', via: 'title-start', at, length: start.length });
      }
    }
  }
  return best;
}

/** A bit of the original page around a match, on one line. */
function snippetOf(raw: string, t: Tidy, found: Found, max = 220): string {
  const a = found.rawAt ?? t.from[Math.min(found.at, t.from.length - 1)] ?? 0;
  const b = found.rawAt != null ? a + found.length : t.from[Math.min(found.at + found.length, t.from.length - 1)] ?? raw.length;
  const mid = (a + b) / 2;
  const start = Math.max(0, Math.round(mid - max / 2));
  const piece = raw.slice(start, start + max).replace(/\s+/g, ' ').trim();
  return (start > 0 ? '…' : '') + piece + (start + max < raw.length ? '…' : '');
}

/** Two results for the same text (its pages read in parts): one citation per target, the surest. */
export function mergeCitations(a: Citation[], b: Citation[]): Citation[] {
  const rank = (c: Citation) => [c.confidence === 'sure' ? 0 : 1, RANK[c.via], c.page];
  const byTarget = new Map(a.map((c) => [c.targetId, c]));
  for (const c of b) {
    const kept = byTarget.get(c.targetId);
    if (!kept) byTarget.set(c.targetId, c);
    else {
      const [k, n] = [rank(kept), rank(c)];
      const i = k.findIndex((v, j) => v !== n[j]);
      if (i >= 0 && n[i] < k[i]) byTarget.set(c.targetId, c);
    }
  }
  return [...byTarget.values()];
}

// ─── The whole text of one item ─────────────────────────────────────────────

/**
 * The items of `targets` that the text cites. `pages[0]` is page 1. One citation per target: the
 * surest one, on the first page where it is found. An item never cites itself (`selfId`: its own
 * title and DOI are repeated on its first page and in its running headers).
 */
export function findCitations(pages: string[], targets: CitationTarget[], selfId?: string): Citation[] {
  const others = targets.filter((t) => t.id !== selfId);
  if (others.length === 0) return [];
  const byDoi = new Map<string, CitationTarget>();
  const byIsbn = new Map<string, CitationTarget>();
  for (const t of others) {
    if (t.doi) byDoi.set(t.doi, t);
    for (const isbn of t.isbns) byIsbn.set(isbn, t);
  }

  const result = new Map<string, { page: number; found: Found; raw: string; tidy: Tidy }>();
  const consider = (target: CitationTarget, page: number, found: Found, raw: string, t: Tidy) => {
    const kept = result.get(target.id);
    const winner = better(kept?.found ?? null, found);
    if (!kept || (winner === found && winner !== kept.found)) result.set(target.id, { page, found, raw, tidy: t });
  };

  pages.forEach((raw, i) => {
    if (!raw.trim()) return;
    const page = i + 1;
    const t = tidy(raw);
    // A DOI broken after its "/" at the end of a line is joined again (findDois handles hyphens).
    const dois = byDoi.size ? findDois(raw.replace(/(10\.\d{4,9}\/)[ \t]*\n[ \t]*(?=\S)/g, '$1')) : [];
    for (const doi of dois) {
      const target = byDoi.get(doi.toLowerCase());
      if (target) {
        const rawAt = Math.max(0, raw.toLowerCase().indexOf(doi.toLowerCase().slice(0, 12)));
        consider(target, page, { confidence: 'sure', via: 'doi', at: 0, length: doi.length, rawAt }, raw, t);
      }
    }
    if (byIsbn.size) {
      for (const isbn of findIsbns(raw)) {
        const target = byIsbn.get(toIsbn13(isbn) ?? '');
        if (target) {
          const rawAt = Math.max(0, raw.toLowerCase().indexOf('isbn'));
          consider(target, page, { confidence: 'sure', via: 'isbn', at: 0, length: 20, rawAt }, raw, t);
        }
      }
    }
    for (const target of others) {
      const kept = result.get(target.id);
      if (kept && kept.found.confidence === 'sure') continue;
      const found = findByTitle(t.text, target);
      if (found) consider(target, page, found, raw, t);
    }
  });

  return [...result.entries()].map(([targetId, r]) => ({
    targetId,
    page: r.page,
    confidence: r.found.confidence,
    via: r.found.via,
    snippet: snippetOf(r.raw, r.tidy, r.found),
  }));
}
