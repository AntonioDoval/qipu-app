// Automatic details (spec §5). Runs in the browser. Only bibliographic clues (DOI, ISBN, a title)
// are sent, to CrossRef, OpenLibrary and Google Books, and only for Bibliography: never for Sources,
// and never the text of a document.
//   1. DOI → CrossRef   2. ISBN → OpenLibrary, then Google Books   3. title → CrossRef search
//   4. fall back on the PDF's own title/author and the file name.

import type { CslData, CslName } from '@/data/types';
import { foldText } from '@/lib/format';

export type Confidence = 'high' | 'medium' | 'low';
export type LookupSource = 'crossref' | 'openlibrary' | 'googlebooks' | 'pdf';

export interface Candidate {
  title: string;
  /** CSL type (book, article-journal…), one of Qipu's bibliography types when possible. */
  type: string;
  csl: CslData;
  source: LookupSource;
  confidence: Confidence;
}

export interface Clues {
  dois: string[];
  isbns: string[];
  titleGuess: string | null;
  pdfTitle: string | null;
  pdfAuthor: string | null;
  /** Text of the first pages, to check that a DOI really belongs to this document. */
  frontText?: string;
  fileName?: string;
}

type Fetch = typeof fetch;

const TIMEOUT = 12000;

async function getJson<T>(f: Fetch, url: string): Promise<T | null> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), TIMEOUT);
  try {
    const res = await f(url, { signal: ctl.signal, headers: { Accept: 'application/json' } });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null; // offline, blocked or slow: just no suggestion
  } finally {
    clearTimeout(timer);
  }
}

// ── Helpers ──────────────────────────────────────────────────────────────────

const CROSSREF_TYPES: Record<string, string> = {
  'journal-article': 'article-journal',
  book: 'book',
  monograph: 'book',
  'edited-book': 'book',
  'reference-book': 'book',
  'book-chapter': 'chapter',
  'book-section': 'chapter',
  'book-part': 'chapter',
  'proceedings-article': 'paper-conference',
  dissertation: 'thesis',
  report: 'report',
  'posted-content': 'article',
};

/** "Enrique Mayer" → {given: Enrique, family: Mayer}; "Mayer, Enrique" → same. */
export function splitName(name: string): CslName {
  const n = name.replace(/\s+/g, ' ').trim();
  if (n.includes(',')) {
    const [family, given] = n.split(',', 2).map((s) => s.trim());
    return given ? { family, given } : { family };
  }
  const parts = n.split(' ');
  if (parts.length === 1) return { family: n };
  // Particles stay with the surname: "Marisol de la Cadena" → de la Cadena.
  let i = parts.length - 1;
  while (i > 1 && /^(de|del|la|las|los|van|von|der|den|da|das|di|do|dos|du|le|ten|ter)$/i.test(parts[i - 1])) i--;
  return { given: parts.slice(0, i).join(' '), family: parts.slice(i).join(' ') };
}

function stripTags(text: string): string {
  return text.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
}

function words(text: string): string[] {
  return foldText(text)
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 2);
}

/** How much of title `a` is in text `b`, 0–1, ignoring accents, case and short words. */
export function overlap(a: string, b: string): number {
  const wa = words(a);
  if (wa.length === 0) return 0;
  const wb = new Set(words(b));
  return wa.filter((w) => wb.has(w)).length / wa.length;
}

function yearDate(text: string | undefined): CslData['issued'] | undefined {
  const m = text?.match(/\b(1[5-9]\d\d|20\d\d)\b/);
  return m ? { 'date-parts': [[Number(m[1])]] } : undefined;
}

function compact(csl: CslData): CslData {
  return Object.fromEntries(
    Object.entries(csl).filter(([, v]) => v !== undefined && v !== '' && !(Array.isArray(v) && v.length === 0)),
  ) as CslData;
}

// ── CrossRef ─────────────────────────────────────────────────────────────────

interface CrossrefWork {
  DOI?: string;
  type?: string;
  title?: string[];
  subtitle?: string[];
  author?: { given?: string; family?: string; name?: string }[];
  editor?: { given?: string; family?: string; name?: string }[];
  'container-title'?: string[];
  issued?: { 'date-parts'?: (number | null)[][] };
  volume?: string;
  issue?: string;
  page?: string;
  publisher?: string;
  'publisher-location'?: string;
  ISBN?: string[];
  URL?: string;
  language?: string;
  abstract?: string;
  subject?: string[];
  score?: number;
}

const people = (list: CrossrefWork['author']): CslName[] | undefined =>
  list
    ?.map((p): CslName => (p.family ? { family: p.family, ...(p.given ? { given: p.given } : {}) } : { literal: p.name ?? '' }))
    .filter((p) => p.family || p.literal);

export function fromCrossref(w: CrossrefWork): { title: string; type: string; csl: CslData } {
  const main = stripTags(w.title?.[0] ?? '');
  const sub = stripTags(w.subtitle?.[0] ?? '');
  const parts = w.issued?.['date-parts']?.[0]?.filter((x): x is number => typeof x === 'number');
  return {
    title: sub && !main.toLowerCase().includes(sub.toLowerCase()) ? `${main}: ${sub}` : main,
    type: CROSSREF_TYPES[w.type ?? ''] ?? 'article-journal',
    csl: compact({
      author: people(w.author),
      editor: people(w.editor),
      issued: parts?.length ? { 'date-parts': [parts] } : undefined,
      'container-title': stripTags(w['container-title']?.[0] ?? ''),
      volume: w.volume,
      issue: w.issue,
      page: w.page,
      publisher: w.publisher,
      'publisher-place': w['publisher-location'],
      DOI: w.DOI,
      ISBN: w.ISBN?.[0],
      language: w.language,
      abstract: w.abstract ? stripTags(w.abstract) : undefined,
      keyword: w.subject?.length ? w.subject.join(', ') : undefined,
    }),
  };
}

async function byDoi(f: Fetch, doi: string): Promise<ReturnType<typeof fromCrossref> | null> {
  const data = await getJson<{ message: CrossrefWork }>(f, `https://api.crossref.org/works/${encodeURIComponent(doi)}`);
  return data?.message ? fromCrossref(data.message) : null;
}

async function byTitle(f: Fetch, title: string): Promise<(ReturnType<typeof fromCrossref> & { score: number })[]> {
  const q = new URLSearchParams({ 'query.bibliographic': title.slice(0, 250), rows: '5' });
  const data = await getJson<{ message: { items: CrossrefWork[] } }>(f, `https://api.crossref.org/works?${q}`);
  return (data?.message?.items ?? []).map((w) => ({ ...fromCrossref(w), score: w.score ?? 0 }));
}

// ── Books by ISBN ────────────────────────────────────────────────────────────

interface OpenLibraryBook {
  title?: string;
  subtitle?: string;
  authors?: { name: string }[];
  publishers?: { name: string }[];
  publish_places?: { name: string }[];
  publish_date?: string;
  number_of_pages?: number;
}

async function byIsbnOpenLibrary(f: Fetch, isbn: string): Promise<{ title: string; type: string; csl: CslData } | null> {
  const key = `ISBN:${isbn.replace(/[-\s]/g, '')}`;
  const data = await getJson<Record<string, OpenLibraryBook>>(
    f,
    `https://openlibrary.org/api/books?${new URLSearchParams({ bibkeys: key, format: 'json', jscmd: 'data' })}`,
  );
  const b = data?.[key];
  if (!b?.title) return null;
  return {
    title: b.subtitle ? `${b.title}: ${b.subtitle}` : b.title,
    type: 'book',
    csl: compact({
      author: b.authors?.map((a) => splitName(a.name)),
      issued: yearDate(b.publish_date),
      publisher: b.publishers?.[0]?.name,
      'publisher-place': b.publish_places?.[0]?.name,
      ISBN: isbn,
      'number-of-pages': b.number_of_pages ? String(b.number_of_pages) : undefined,
    }),
  };
}

interface GoogleVolume {
  volumeInfo?: { industryIdentifiers?: { type?: string; identifier?: string }[]; title?: string; subtitle?: string; authors?: string[]; publisher?: string; publishedDate?: string; language?: string };
}

function fromGoogle(v: GoogleVolume['volumeInfo'], isbn?: string): { title: string; type: string; csl: CslData } | null {
  if (!v?.title) return null;
  const own = (type: string) => v.industryIdentifiers?.find((x) => x.type === type)?.identifier;
  return {
    title: v.subtitle ? `${v.title}: ${v.subtitle}` : v.title,
    type: 'book',
    csl: compact({
      author: v.authors?.map(splitName),
      issued: yearDate(v.publishedDate),
      publisher: v.publisher,
      ISBN: isbn ?? own('ISBN_13') ?? own('ISBN_10'),
      language: v.language,
    }),
  };
}

async function byIsbnGoogle(f: Fetch, isbn: string): Promise<{ title: string; type: string; csl: CslData } | null> {
  const data = await getJson<{ items?: GoogleVolume[] }>(
    f,
    `https://www.googleapis.com/books/v1/volumes?${new URLSearchParams({ q: `isbn:${isbn.replace(/[-\s]/g, '')}` })}`,
  );
  return fromGoogle(data?.items?.[0]?.volumeInfo, isbn);
}

// ── All together ─────────────────────────────────────────────────────────────

/** What the PDF itself says, plus the file name: always available, never sent anywhere. */
export function fromPdf(clues: Clues): Candidate {
  const fileTitle = clues.fileName?.replace(/\.pdf$/i, '').replace(/[_]+/g, ' ').trim();
  const title = clues.pdfTitle || clues.titleGuess || fileTitle || '';
  const authors = clues.pdfAuthor
    ?.split(/;|\band\b|\by\b|&/)
    .map((s) => s.trim())
    .filter(Boolean)
    .map(splitName);
  return { title, type: 'article-journal', csl: compact({ author: authors }), source: 'pdf', confidence: 'low' };
}

/**
 * Suggestions, best first (at most a few). Never throws: no network means only the PDF's own clues.
 */
export async function lookupDetails(clues: Clues, f: Fetch = fetch): Promise<Candidate[]> {
  const front = [clues.frontText, clues.titleGuess, clues.pdfTitle].filter(Boolean).join(' ');

  for (const doi of clues.dois.slice(0, 3)) {
    const found = await byDoi(f, doi);
    if (!found) continue;
    // A DOI in the references (not this document's) shows up as a title that is not on the first pages.
    const fits = !front || overlap(found.title, front) >= 0.6;
    if (fits || clues.dois.length === 1) {
      return [{ ...found, source: 'crossref', confidence: fits ? 'high' : 'medium' }, fromPdf(clues)];
    }
  }

  for (const isbn of clues.isbns.slice(0, 2)) {
    let source: LookupSource = 'openlibrary';
    let found = await byIsbnOpenLibrary(f, isbn);
    if (!found) {
      source = 'googlebooks';
      found = await byIsbnGoogle(f, isbn);
    }
    if (found) {
      return [{ ...found, source, confidence: !front || overlap(found.title, front) >= 0.5 ? 'high' : 'medium' }, fromPdf(clues)];
    }
  }

  const guess = clues.titleGuess || clues.pdfTitle;
  if (guess && words(guess).length >= 2) {
    const hits = await byTitle(f, guess);
    const ranked = hits
      .map((h) => ({ h, fit: Math.min(overlap(h.title, guess), overlap(guess, h.title)) }))
      .filter(({ fit }) => fit >= 0.5)
      .sort((a, b) => b.fit - a.fit || b.h.score - a.h.score)
      .slice(0, 3)
      .map(({ h, fit }): Candidate => ({
        title: h.title,
        type: h.type,
        csl: h.csl,
        source: 'crossref',
        confidence: fit >= 0.9 ? 'medium' : 'low',
      }));
    if (ranked.length) return [...ranked, fromPdf(clues)];
  }

  return [fromPdf(clues)];
}

/**
 * "+ Add → Bibliography" with a DOI or ISBN typed in: what CrossRef, OpenLibrary or Google Books
 * know about it (nothing else is sent). Empty when nothing is found, or offline.
 */
export async function lookupIdentifier(keys: { doi?: string; isbn?: string }, f: Fetch = fetch): Promise<Candidate[]> {
  if (!keys.doi && !keys.isbn) return [];
  const found = await lookupDetails(
    { dois: keys.doi ? [keys.doi] : [], isbns: keys.isbn ? [keys.isbn] : [], titleGuess: null, pdfTitle: null, pdfAuthor: null },
    f,
  );
  return found.filter((c) => c.source !== 'pdf').map((c) => ({ ...c, confidence: 'high' }));
}

/** A book by its number in Google Books: the "id" of a books.google.com address. */
export async function lookupGoogleBook(id: string, f: Fetch = fetch): Promise<Candidate | null> {
  const data = await getJson<GoogleVolume>(f, `https://www.googleapis.com/books/v1/volumes/${encodeURIComponent(id)}`);
  const found = fromGoogle(data?.volumeInfo);
  return found && { ...found, source: 'googlebooks', confidence: 'high' };
}
