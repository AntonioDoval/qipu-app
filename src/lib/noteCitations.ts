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
  /** The authors as written ("Alberti y Mayer"). */
  names: string;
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
  /** Why it needs the person's yes: the name may be a place, or it points back to the one before. */
  doubt?: 'place' | 'back';
}

const fold = (s: string) => tidy(s).text.trim();

const PARTICLE = String.raw`(?:(?:van|von|de|del|da|das|dos|di|du|la|le|der|den|Van|Von|De|Del|Da|Di|Du|La|Le)\s+)`;
const NAME = String.raw`${PARTICLE}*\p{Lu}[\p{L}'’\-]+(?:\s+(?:de\s+|da\s+)?\p{Lu}[\p{L}'’\-]+){0,2}`;
const NAMES = String.raw`${NAME}(?:(?:\s*,\s*${NAME})*\s*(?:&|and|y|e|et)\s+${NAME})?(?:\s+et\s+al\.?)?`;
/** An institution's long name after its initials: "CEPAL [Comisión Económica…]". */
const ACRONYM = String.raw`(?:\s*\[[^\]\n]{1,80}\])?`;
const YEAR = String.raw`(?:(?:1[5-9]\d\d|20\d\d)[a-z]?(?![\p{L}\d])|s\.\s?[fd]\.|s\/f|n\.\s?d\.|en prensa|in press|no prelo|forthcoming)`;
/** The year of the first edition, before or after: "[1925] 2009". */
const ORIGINAL = String.raw`(?:\[(?:1[5-9]|20)\d\d\]\s*)?`;
const DATE = String.raw`${ORIGINAL}(${YEAR})(?:\s*\[(?:1[5-9]|20)\d\d\])?`;
const PAGES = String.raw`\d+(?:\s*[-–]\s*\d+)?(?:\s*f{1,2}\.?)?|[IVXL]{1,7}(?![\p{L}])|[ivxl]{1,7}(?![\p{L}])`;
/** After ":" or a page mark any number; after a bare comma at most three digits (four is a year). */
const LOCATOR = String.raw`(?:\s*:\s*((?:(?:pp?|págs?|ch|cap)\.\s*)?(?:${PAGES}))|\s*,\s*((?:pp?|págs?|ch|cap|§|¶)\.?\s*(?:${PAGES})|\d{1,3}(?!\d)(?:\s*[-–]\s*\d+)?|[IVXL]{1,7}(?![\p{L}])))?`;
const PREFIX = String.raw`(?:((?:see also|see for example|see|cf\.?|e\.g\.,?|véase también|véase|vease|ver también|ver|por ejemplo,?|apud|in|citado en|cited in)\s+))?`;

const UNIT = new RegExp(`\\s*${PREFIX}(${NAMES})${ACRONYM},?\\s*${DATE}${LOCATOR}`, 'yu');
/** Another year of the same authors: "(Marins 2020, 2020b)". */
const MORE_YEARS = new RegExp(`\\s*,\\s*${DATE}${LOCATOR}`, 'yu');
/** A date with its page, with no capture groups of its own. */
const ANY_DATE = `${DATE}${LOCATOR}`.replace(/(?<!\\)\((?!\?)/g, '(?:');
/** "Mauss (1925: 12)", "Marins (2020, 2025)". */
const NARRATIVE = new RegExp(`(?<![\\p{L}@])(${NAMES})${ACRONYM}\\s+\\((${ANY_DATE}(?:\\s*,\\s*${ANY_DATE})*)\\)`, 'gu');
const YEARS = new RegExp(`\\s*,?\\s*${DATE}${LOCATOR}`, 'yu');
const PARENS = /\(([^()\n]*)\)/g;
/** "Ibid., p. 4": the work cited just before. */
const BACK = /(\()?(?<![\p{L}])(?:ib[ií]d(?:em)?\.?|[ií]dem)(?![\p{L}])(?:\s*[,:]?\s*((?:(?:pp?|págs?)\.\s*)?\d+(?:\s*[-–]\s*\d+)?))?(\))?/giu;

/** Places often followed by a year in running text ("Argentina (2006)"): asked, not assumed. */
const PLACES = new Set(['argentina', 'brasil', 'brazil', 'chile', 'uruguay', 'paraguay', 'bolivia', 'peru', 'ecuador', 'colombia', 'venezuela', 'mexico', 'cuba', 'panama', 'guatemala', 'nicaragua', 'espana', 'spain', 'portugal', 'francia', 'france', 'italia', 'italy', 'alemania', 'germany', 'inglaterra', 'england', 'china', 'japon', 'japan', 'india', 'rusia', 'russia', 'canada', 'australia', 'europa', 'europe', 'africa', 'asia', 'america', 'latinoamerica', 'rosario', 'cordoba', 'mendoza', 'tucuman', 'salta', 'recife', 'salvador', 'bogota', 'quito', 'lima', 'montevideo', 'barcelona', 'madrid', 'lisboa', 'paris', 'londres', 'london', 'roma', 'berlin']);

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

/** A surname without its particles, so "Van der Linden" and "Linden" are the same. */
const folded = new Map<string, string>();
const core = (name: string) => {
  let out = folded.get(name);
  if (out === undefined) folded.set(name, (out = fold(name).replace(/^(?:(?:van|von|de|del|da|das|dos|di|du|la|le|der|den) )+/, '')));
  return out;
};

/** Items by these authors (the first one first) and of this year (none for "s.f.", "in press"). */
export function matchAuthorYear(items: Item[], names: string, year: string): Item[] {
  const surnames = surnamesOf(names.trim()).map(core);
  if (!surnames.length || !year.trim()) return [];
  const y = /^\d{4}/.test(year.trim()) ? Number(year.trim().slice(0, 4)) : null;
  return items.filter((i) => {
    if (!i.citekey || i.deletedAt || i.kind === 'note' || (i.year ?? null) !== y) return false;
    const people = peopleOf(i).map((p) => core(p.family ?? p.literal ?? ''));
    if (!people.length || people[0] !== surnames[0]) return false;
    return surnames.every((s) => people.includes(s));
  });
}

/** A page as typed, as a Pandoc locator: "12" → "p. 12". */
export const locatorText = (raw: string | undefined) => {
  const t = (raw ?? '').trim();
  if (!t) return '';
  return /^(\d|[IVXLivxl]+$)/.test(t) ? `${/[-–]/.test(t) ? 'pp.' : 'p.'} ${t}` : t;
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
    parts: [{ names: surname, work: work(surname, year?.[1] ?? '', { title: year ? titleIn(body, year) : null, doi, isbn }), matches, prefix: '', locator: locatorText(locator) }],
  };
}

/** Every citation in the note that is not yet a Qipu citation, in order. */
export function findNoteCitations(markdown: string, items: Item[], options: { fullReferences?: boolean } = {}): NoteCitation[] {
  const library = items.filter((i) => !i.deletedAt && i.kind !== 'note' && i.citekey);
  const found: NoteCitation[] = [];
  const cited = parseCitations(markdown);
  const taken = (from: number, to: number) => found.some((f) => from < f.to && to > f.from) || cited.some((c) => from < c.to && to > c.from);
  const masked = maskNonText(markdown);

  // Whole references first (footnotes, bibliography lines), so their years are not read twice.
  let at = 0;
  for (const line of options.fullReferences === false ? [] : markdown.split('\n')) {
    // Lines inside code are blank in the masked text.
    if (masked.slice(at, at + line.length).trim()) {
      const ref = fullReference(line, at, library);
      if (ref && !taken(ref.from, ref.to)) found.push(ref);
    }
    at += line.length + 1;
  }

  const part = (names: string, year: string, locator: string, prefix = '', original?: string): NoteCitationPart => {
    let matches = matchAuthorYear(library, names, year);
    if (!matches.length && original) matches = matchAuthorYear(library, names, original);
    return { names, work: work(surnamesOf(names)[0], year), matches, prefix, locator };
  };
  const doubtOf = (parts: NoteCitationPart[]) =>
    parts.some((p) => !p.matches.length && PLACES.has(fold(p.names))) ? ('place' as const) : undefined;

  for (const m of masked.matchAll(PARENS)) {
    const from = m.index;
    const to = from + m[0].length;
    if (taken(from, to)) continue;
    const parts = readParentheses(m[1], part);
    if (parts) found.push({ from, to, text: markdown.slice(from, to), mode: 'paren', parts, doubt: doubtOf(parts) });
  }

  for (const m of masked.matchAll(NARRATIVE)) {
    const { names, cut } = trimNames(m[1]);
    const from = m.index + cut;
    const to = m.index + m[0].length;
    if (!names || NOT_NAMES.has(names.toLowerCase()) || taken(from, to)) continue;
    const parts: NoteCitationPart[] = [];
    let at = 0;
    for (;;) {
      YEARS.lastIndex = at;
      const y = YEARS.exec(m[2]);
      if (!y) break;
      parts.push(part(names, y[1], locatorText(y[2] ?? y[3])));
      at = YEARS.lastIndex;
    }
    if (!parts.length) continue;
    // Several years: the name stays as written and only the parentheses become the citation.
    const several = parts.length > 1;
    const start = several ? m.index + m[0].lastIndexOf('(') : from;
    found.push({ from: start, to, text: markdown.slice(several ? start : from, to), mode: several ? 'paren' : 'narrative', parts, doubt: doubtOf(parts) });
  }

  // "Ibid.": the work of the citation before it, hand-written or already a Qipu one.
  for (const m of masked.matchAll(BACK)) {
    const open = !!(m[1] && m[3]);
    const from = m.index + (open || !m[1] ? 0 : 1);
    const to = m.index + m[0].length - (open || !m[3] ? 0 : 1);
    if (taken(from, to)) continue;
    const before = [...found, ...cited].filter((c) => c.to <= from).sort((x, y) => y.to - x.to)[0];
    if (!before) continue;
    const previous: NoteCitationPart =
      'parts' in before
        ? before.parts[before.parts.length - 1]
        : (() => {
            const last = before.items[before.items.length - 1];
            const matches = library.filter((i) => i.citekey === last.key);
            return { names: '', work: work('', ''), matches, prefix: '', locator: last.suffix };
          })();
    const locator = locatorText(m[2]) || previous.locator;
    found.push({ from, to, text: markdown.slice(from, to), mode: 'paren', parts: [{ ...previous, prefix: '', locator }], doubt: 'back' });
  }

  return found.sort((a, b) => a.from - b.from);
}

/** The works inside one pair of parentheses, or null when it is not a citation. */
function readParentheses(
  inner: string,
  part: (names: string, year: string, locator: string, prefix?: string, original?: string) => NoteCitationPart,
): NoteCitationPart[] | null {
  const parts: NoteCitationPart[] = [];
  for (const segment of inner.split(';')) {
    let at = 0;
    let names = '';
    for (;;) {
      UNIT.lastIndex = at;
      const unit = UNIT.exec(segment);
      if (unit) {
        const trimmed = trimNames(unit[2]).names;
        if (!trimmed || NOT_NAMES.has(trimmed.toLowerCase())) return null;
        names = trimmed;
        const original = /\[((?:1[5-9]|20)\d\d)\]/.exec(unit[0])?.[1];
        parts.push(part(names, unit[3], locatorText(unit[4] ?? unit[5]), (unit[1] ?? '').trim(), original));
        at = UNIT.lastIndex;
      } else {
        MORE_YEARS.lastIndex = at;
        const more = names ? MORE_YEARS.exec(segment) : null;
        if (!more) break;
        parts.push(part(names, more[1], locatorText(more[2] ?? more[3])));
        at = MORE_YEARS.lastIndex;
      }
      // Another work after a comma, with no ";": "(Marins, 2020, Zelizer, 2011)".
      const comma = /^\s*,\s*(?=\p{L})/u.exec(segment.slice(at));
      if (comma) {
        UNIT.lastIndex = at + comma[0].length;
        if (UNIT.test(segment)) at += comma[0].length;
      }
    }
    if (!names) return null;
    // Words after the citation ("… para una discusión") stay as its suffix.
    const rest = segment.slice(at).trim().replace(/^,\s*/, '');
    if (rest) {
      if (!/^\p{Ll}/u.test(rest) || /\d{4}/.test(rest) || rest.length > 80) return null;
      const last = parts[parts.length - 1];
      last.locator = [last.locator, rest].filter(Boolean).join(' ');
    }
  }
  return parts.length ? parts : null;
}

/** Authors, year and page guessed from a stretch of text the person marked. */
export function readSelection(text: string): { names: string; year: string; locator: string } {
  const bare = text.trim().replace(/^[(\[]+|[)\].,;]+$/g, '');
  const year = new RegExp(DATE, 'u').exec(bare);
  const before = year ? bare.slice(0, year.index) : bare;
  const names = trimNames(new RegExp(NAMES, 'u').exec(before)?.[0] ?? '').names;
  const after = year ? bare.slice(year.index + year[0].length) : '';
  const locator = /^\s*\)?\s*[,:]?\s*\(?((?:(?:pp?|págs?)\.?\s*)?(?:\d+(?:\s*[-–]\s*\d+)?|[IVXLivxl]+))/u.exec(after)?.[1];
  return { names, year: year?.[1] ?? '', locator: locatorText(locator) };
}

/**
 * A citation the person marks by hand (or stretches, or narrows). Parentheses right around the
 * selection go with it. Null when it can't be one: empty, several lines, or over a Qipu citation.
 */
export function selectionCitation(markdown: string, from: number, to: number): NoteCitation | null {
  while (from < to && /\s/.test(markdown[from])) from++;
  while (to > from && /\s/.test(markdown[to - 1])) to--;
  if (markdown[from - 1] === '(' && markdown[to] === ')') {
    from--;
    to++;
  }
  const text = markdown.slice(from, to);
  if (!text || text.length > 300 || text.includes('\n')) return null;
  if (parseCitations(markdown).some((c) => from < c.to && to > c.from)) return null;
  const read = readSelection(text);
  const narrative = /^[^()]+\([^()]*\)$/.test(text);
  return {
    from,
    to,
    text,
    mode: narrative ? 'narrative' : 'paren',
    parts: [{ names: read.names, work: work(surnamesOf(read.names)[0] ?? '', read.year), matches: [], prefix: '', locator: read.locator }],
  };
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
