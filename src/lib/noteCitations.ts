// "Check citations" in a note (docs/ui-spec.md §8): finds citations written by hand or by another
// app ("(Mauss 1925: 12)", "Mauss (1925)", a full reference in a footnote or a list, a DOI), says
// which item of the library each one is, and writes it as a Qipu citation. Pure logic in the
// browser; nothing is changed until the person accepts it.

import type { Item } from '@/data/types';
import { findDois, findIsbns } from '@/lib/pdf/identifiers';
import { formatCitation, maskNonText, parseCitations, type CiteItem } from './pandocCite';
import { isbnsOf, tidy } from './references';

/** A work a citation speaks of that may not be in the library: what is known of it, to add it. */
export interface CitedWork {
  surname: string;
  year: string;
  title: string | null;
  doi: string | null;
  isbn: string | null;
}

export interface NoteCitationPart {
  work: CitedWork;
  /** The library items it may be (one: matched; several: the person picks; none: missing). */
  matches: Item[];
  prefix: string;
  locator: string;
}

export interface NoteCitation {
  from: number;
  to: number;
  /** The text as written. */
  text: string;
  /** paren: (Mauss 1925); narrative: Mauss (1925); full: a whole reference. */
  mode: 'paren' | 'narrative' | 'full';
  parts: NoteCitationPart[];
}

const fold = (s: string) => tidy(s).text.trim();

const NAME = String.raw`(?:(?:van|von|de|del|da|das|dos|di|du|la|le)\s+)*\p{Lu}[\p{L}'’\-]+(?:\s+(?:de\s+|da\s+)?\p{Lu}[\p{L}'’\-]+){0,2}`;
const NAMES = String.raw`${NAME}(?:(?:\s*,\s*${NAME})*\s*(?:&|and|y|e|et)\s+${NAME})?(?:\s+et\s+al\.?)?`;
const YEAR = String.raw`(?:1[5-9]\d\d|20\d\d)[a-z]?`;
const LOCATOR = String.raw`(?:\s*(?:,|:)\s*((?:(?:pp?|págs?|pág|ch|cap|§|¶)\.?\s*)?\d+(?:\s*[-–]\s*\d+)?(?:\s*f{1,2}\.?)?))?`;
const PREFIX = String.raw`(?:(see also|see|cf\.?|e\.g\.,?|ver también|ver|véase|vease|apud|in)\s+)?`;

/** One work inside parentheses: "see Mauss 1925: 12", "Alberti & Mayer, 1974, p. 3". */
const PAREN_PART = new RegExp(`^\\s*${PREFIX}(${NAMES}),?\\s+(${YEAR})${LOCATOR}\\s*$`, 'u');
/** "Mauss (1925: 12)". */
const NARRATIVE = new RegExp(`(?<![\\p{L}@])(${NAMES})\\s+\\((${YEAR})${LOCATOR}\\)`, 'gu');
const PARENS = /\(([^()\n]*(?:1[5-9]\d\d|20\d\d)[^()\n]*)\)/g;

/** Words that start a sentence, not a name ("In (1925)", "Según Mauss (1925)"). */
const NOT_NAMES = new Set(['in', 'the', 'and', 'see', 'as', 'for', 'but', 'since', 'en', 'el', 'la', 'los', 'las', 'según', 'segun', 'para', 'como', 'desde', 'ya', 'em', 'o', 'a', 'os', 'as', 'segundo', 'conforme', 'ver', 'véase', 'also', 'from', 'after', 'until', 'hasta', 'january', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december', 'enero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']);

/** Drops leading words that are not part of a name; returns how many characters were dropped. */
function trimNames(names: string): { names: string; cut: number } {
  let cut = 0;
  let rest = names;
  for (;;) {
    const m = /^(\p{L}+)\s+/u.exec(rest);
    if (!m || !NOT_NAMES.has(m[1].toLowerCase())) break;
    cut += m[0].length;
    rest = rest.slice(m[0].length);
  }
  return { names: rest, cut };
}

const surnamesOf = (names: string) =>
  names
    .replace(/\s+et\s+al\.?$/u, '')
    .split(/\s*(?:,|&|\s(?:and|y|e|et)\s)\s*/u)
    .filter(Boolean);

const peopleOf = (item: Item) =>
  [item.csl.author, item.csl.editor, item.csl.interviewer].find((l) => l && l.length > 0) ?? [];

/** Items by these authors (the first one first) and of this year. */
function byAuthorYear(items: Item[], names: string, year: string): Item[] {
  const surnames = surnamesOf(names).map(fold);
  const y = Number(year.slice(0, 4));
  return items.filter((i) => {
    if (i.year !== y) return false;
    const people = peopleOf(i).map((p) => fold(p.family ?? p.literal ?? ''));
    if (!people.length || people[0] !== surnames[0]) return false;
    return surnames.every((s) => people.includes(s));
  });
}

const locatorText = (raw: string | undefined) => {
  const t = (raw ?? '').trim();
  if (!t) return '';
  return /^\d/.test(t) ? `${/[-–]/.test(t) ? 'pp.' : 'p.'} ${t}` : t;
};

const work = (surname: string, year: string, extra: Partial<CitedWork> = {}): CitedWork => ({ surname, year, title: null, doi: null, isbn: null, ...extra });

/** The title in a reference: in quotes, in italics, or the sentence after the year. */
function titleIn(line: string, year: RegExpMatchArray): string | null {
  const marked = /[“"«]([^”"»]{8,})[”"»]/u.exec(line)?.[1] ?? /(?<![\p{L}*_])[*_]{1,2}([^*_\n]{8,})[*_]{1,2}/u.exec(line)?.[1];
  if (marked) return marked.replace(/[.,;]+$/, '').trim();
  const after = line.slice((year.index ?? 0) + year[0].length).replace(/^[\s).,:]+/, '');
  const sentence = /^([^.?!\n]{8,}[?!]?)/u.exec(after)?.[1];
  return sentence ? sentence.trim() : null;
}

const FOOTNOTE = /^\s*\[\^[^\]\n]+\]:\s*/;
const LIST_MARK = /^\s*(?:[-*+]|\d+[.)])\s+/;
const STARTS_AS_REFERENCE = new RegExp(`^(?:${NAME}),\\s+\\p{Lu}`, 'u');

/** A whole line (or footnote) that is a reference, or null. */
function fullReference(line: string, start: number, items: Item[]): NoteCitation | null {
  const head = FOOTNOTE.exec(line)?.[0] ?? LIST_MARK.exec(line)?.[0] ?? /^\s*/.exec(line)![0];
  const body = line.slice(head.length).trimEnd();
  if (body.length < 20 || /^#|^>|@[\p{L}\p{N}_]/u.test(body)) return null;
  const year = [...body.matchAll(/(?<!\d)(1[5-9]\d\d|20\d\d)(?!\d)/g)].at(0);
  const t = tidy(body).text;
  const leads = (item: Item) => {
    const family = peopleOf(item)[0]?.family ?? peopleOf(item)[0]?.literal;
    // The author opens the reference (after "See"/"Ver"): a sentence that only names a title is left alone.
    return !!family && new RegExp(`^ (?:(?:see|cf|ver|vease) )?(?:\\p{L}+ ){0,2}${fold(family).replace(/[^\p{L}\p{N} ]/gu, '')} `, 'u').test(t);
  };
  const matches = items.filter((i) => {
    const main = fold(i.title.split(/[:?]\s/)[0]);
    return main.split(' ').length >= 2 && t.includes(` ${main} `) && leads(i);
  });
  const doi = findDois(body)[0] ?? null;
  const isbn = findIsbns(body)[0] ?? null;
  if (!matches.length) {
    for (const i of items) {
      const mine = i.csl.DOI?.toLowerCase();
      if ((doi && mine && mine.endsWith(doi.toLowerCase())) || (isbn && isbnsOf(i.csl.ISBN).some((x) => isbnsOf(isbn).includes(x)))) matches.push(i);
    }
  }
  // Not in the library: only what is clearly a reference ("Surname, Name … year …").
  if (!matches.length && !(year && STARTS_AS_REFERENCE.test(body))) return null;
  const locator = /(?:,\s*|:\s*|\s)((?:pp?|págs?)\.?\s*\d+(?:\s*[-–]\s*\d+)?)\.?$/u.exec(body)?.[1] ?? /\),?\s*(\d+(?:\s*[-–]\s*\d+)?)\.?$/u.exec(body)?.[1];
  const surname = /^(?:(?:See|Cf\.|Ver|Véase)\s+)?([\p{L}'’\-]+)/u.exec(body)?.[1] ?? '';
  const from = start + head.length;
  return {
    from,
    to: from + body.length,
    text: body,
    mode: 'full',
    parts: [{ work: work(surname, year?.[1] ?? '', { title: year ? titleIn(body, year) : null, doi, isbn }), matches, prefix: '', locator: locatorText(locator) }],
  };
}

/** Every citation in the note that is not yet a Qipu citation, in order. */
export function findNoteCitations(markdown: string, items: Item[]): NoteCitation[] {
  const library = items.filter((i) => !i.deletedAt && i.kind !== 'note' && i.citekey);
  const found: NoteCitation[] = [];
  const cited = parseCitations(markdown);
  const taken = (from: number, to: number) => found.some((f) => from < f.to && to > f.from) || cited.some((c) => from < c.to && to > c.from);
  const masked = maskNonText(markdown);

  // Whole references first (footnotes, bibliography lines), so their years are not read twice.
  let at = 0;
  for (const line of markdown.split('\n')) {
    // Lines inside code are blank in the masked text.
    if (masked.slice(at, at + line.length).trim()) {
      const ref = fullReference(line, at, library);
      if (ref && !taken(ref.from, ref.to)) found.push(ref);
    }
    at += line.length + 1;
  }

  for (const m of masked.matchAll(PARENS)) {
    const from = m.index;
    const to = from + m[0].length;
    if (taken(from, to)) continue;
    const parts: NoteCitationPart[] = [];
    for (const piece of m[1].split(';')) {
      const p = PAREN_PART.exec(piece);
      if (!p) break;
      const [, prefix, names, year, locator] = p;
      parts.push({ work: work(surnamesOf(names)[0], year), matches: byAuthorYear(library, names, year), prefix: prefix ?? '', locator: locatorText(locator) });
    }
    if (parts.length && parts.length === m[1].split(';').length) found.push({ from, to, text: markdown.slice(from, to), mode: 'paren', parts });
  }

  for (const m of masked.matchAll(NARRATIVE)) {
    const { names, cut } = trimNames(m[1]);
    const from = m.index + cut;
    const to = m.index + m[0].length;
    if (!names || NOT_NAMES.has(names.toLowerCase()) || taken(from, to)) continue;
    found.push({
      from,
      to,
      text: markdown.slice(from, to),
      mode: 'narrative',
      parts: [{ work: work(surnamesOf(names)[0], m[2]), matches: byAuthorYear(library, names, m[2]), prefix: '', locator: locatorText(m[3]) }],
    });
  }

  return found.sort((a, b) => a.from - b.from);
}

/** The Qipu citation for one found, with the item chosen for each of its parts (all of them). */
export function citationMarkdown(citation: NoteCitation, chosen: Item[]): string {
  const items: CiteItem[] = citation.parts.map((p, i) => ({
    key: chosen[i].citekey!,
    prefix: p.prefix,
    suffix: p.locator,
    suppressAuthor: false,
    keyFrom: 0,
  }));
  return formatCitation({ mode: citation.mode, items });
}
