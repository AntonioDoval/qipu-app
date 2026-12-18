// The editable form state behind "details" (upload dialog and Edit details), and the conversions
// item → form, suggestion → form, form → what saveItemDetails stores. No React here, so it is tested.

import type { CslData, CslName, Item, ItemDetailsInput } from '@/data';
import type { Candidate, Clues } from '@/lib/lookup';
import type { Identified } from '@/lib/lookup/identify';

/** CSL text fields the form edits directly. */
export const CSL_FIELDS = [
  'container-title',
  'volume',
  'issue',
  'page',
  'publisher',
  'publisher-place',
  'edition',
  'DOI',
  'ISBN',
  'URL',
  'archive',
  'archive_location',
  // Not shown in the form; kept so document keywords survive editing and suggestions.
  'keyword',
] as const;
export type CslField = (typeof CSL_FIELDS)[number];

/** Source fields kept in item.metadata (interview data: alias only, never real names). */
export const SOURCE_FIELDS = ['interviewee', 'interviewer', 'place', 'language', 'length', 'accessed'] as const;
export type SourceField = (typeof SOURCE_FIELDS)[number];

export interface PersonDraft {
  family: string;
  given: string;
}

export interface DetailsDraft {
  kind: 'bibliography' | 'source';
  type: string;
  title: string;
  authors: PersonDraft[];
  /** "2002", "2019-03", "2026-03-14" */
  date: string;
  fields: Partial<Record<CslField, string>>;
  meta: Partial<Record<SourceField, string>>;
}

/** Which form fields each type shows (besides title, authors, date). */
export const TYPE_FIELDS: Record<string, CslField[]> = {
  'article-journal': ['container-title', 'volume', 'issue', 'page', 'DOI', 'URL'],
  book: ['publisher', 'publisher-place', 'edition', 'ISBN', 'DOI'],
  chapter: ['container-title', 'publisher', 'publisher-place', 'page', 'ISBN', 'DOI'],
  thesis: ['publisher', 'publisher-place', 'URL'],
  report: ['publisher', 'publisher-place', 'URL', 'DOI'],
  'paper-conference': ['container-title', 'publisher-place', 'page', 'DOI', 'URL'],
  interview: [],
  document: ['archive', 'archive_location'],
  archival: ['archive', 'archive_location'],
  webpage: ['URL'],
  image: ['archive', 'archive_location'],
};
export const SOURCE_TYPE_META: Record<string, SourceField[]> = {
  interview: ['interviewee', 'interviewer', 'place', 'language', 'length'],
  webpage: ['accessed'],
};
const FALLBACK_BIB_FIELDS: CslField[] = ['container-title', 'publisher', 'page', 'DOI', 'URL'];
const FALLBACK_SOURCE_FIELDS: CslField[] = ['archive', 'archive_location'];

export function fieldsFor(draft: Pick<DetailsDraft, 'kind' | 'type'>): CslField[] {
  return TYPE_FIELDS[draft.type] ?? (draft.kind === 'bibliography' ? FALLBACK_BIB_FIELDS : FALLBACK_SOURCE_FIELDS);
}
export function metaFor(draft: Pick<DetailsDraft, 'kind' | 'type'>): SourceField[] {
  return draft.kind === 'source' ? SOURCE_TYPE_META[draft.type] ?? [] : [];
}

const toPerson = (p: CslName): PersonDraft => ({ family: p.family ?? p.literal ?? '', given: p.given ?? '' });

export function dateText(csl: CslData): string {
  const parts = csl.issued?.['date-parts']?.[0];
  if (!parts?.length) return csl.issued?.literal ?? '';
  return parts
    .filter((x) => x !== null && x !== undefined && x !== '')
    .map((x, i) => (i === 0 ? String(x) : String(x).padStart(2, '0')))
    .join('-');
}

/** "2019-03" → [[2019, 3]]; anything else is kept as a literal date. */
export function parseDate(text: string): CslData['issued'] | undefined {
  const t = text.trim();
  if (!t) return undefined;
  const m = t.match(/^(-?\d{1,4})(?:[-/.](\d{1,2})(?:[-/.](\d{1,2}))?)?$/);
  if (!m) return { literal: t };
  const parts = [Number(m[1])];
  if (m[2]) parts.push(Number(m[2]));
  if (m[2] && m[3]) parts.push(Number(m[3]));
  return { 'date-parts': [parts] };
}

export function draftFromItem(item: Item): DetailsDraft {
  const csl = item.csl;
  const fields: DetailsDraft['fields'] = {};
  for (const f of CSL_FIELDS) if (typeof csl[f] === 'string' && csl[f]) fields[f] = csl[f] as string;
  const meta: DetailsDraft['meta'] = {};
  for (const f of SOURCE_FIELDS) if (typeof item.metadata[f] === 'string' && item.metadata[f]) meta[f] = item.metadata[f] as string;
  return {
    kind: item.kind === 'source' ? 'source' : 'bibliography',
    type: item.type,
    title: item.title,
    authors: (csl.author ?? []).map(toPerson),
    date: dateText(csl),
    fields,
    meta,
  };
}

/** Apply a suggestion on top of the form (keeps kind; fills what the suggestion knows). */
export function applyCandidate(draft: DetailsDraft, c: Candidate): DetailsDraft {
  const fields: DetailsDraft['fields'] = {};
  for (const f of CSL_FIELDS) if (typeof c.csl[f] === 'string' && c.csl[f]) fields[f] = c.csl[f] as string;
  return {
    ...draft,
    type: c.type,
    title: c.title || draft.title,
    authors: c.csl.author?.length ? c.csl.author.map(toPerson) : draft.authors,
    date: dateText(c.csl) || draft.date,
    fields: c.source === 'pdf' ? { ...draft.fields, ...fields } : { ...fields, keyword: fields.keyword || draft.fields.keyword },
  };
}

/** What to save. Fields the form does not show are kept from the item's CSL (e.g. editors, abstract). */
export function draftToInput(draft: DetailsDraft, item: Pick<Item, 'csl'>): ItemDetailsInput {
  const csl: CslData = { ...item.csl };
  const authors = draft.authors
    .map((p) => ({ family: p.family.trim(), given: p.given.trim() }))
    .filter((p) => p.family || p.given)
    // Only one box filled in: keep it as the surname.
    .map((p): CslName => (p.family && p.given ? { family: p.family, given: p.given } : { family: p.family || p.given }));
  if (authors.length) csl.author = authors;
  else delete csl.author;
  const issued = parseDate(draft.date);
  if (issued) csl.issued = issued;
  else delete csl.issued;
  for (const f of CSL_FIELDS) {
    const v = draft.fields[f]?.trim();
    if (v) csl[f] = v;
    else delete csl[f];
  }
  const metadata: Record<string, unknown> = {};
  for (const f of SOURCE_FIELDS) metadata[f] = draft.meta[f]?.trim() || undefined;
  return { kind: draft.kind, type: draft.type, title: draft.title.trim(), csl, metadata };
}

/** Missing essentials, for the "complete / missing" marks in the upload list. */
export function missing(draft: DetailsDraft): ('title' | 'authors' | 'date')[] {
  const out: ('title' | 'authors' | 'date')[] = [];
  if (!draft.title.trim()) out.push('title');
  if (draft.kind === 'bibliography' && !draft.authors.some((a) => a.family.trim() || a.given.trim())) out.push('authors');
  if (!draft.date.trim()) out.push('date');
  return out;
}

/**
 * The form for a new reference without a PDF ("+ Add → Bibliography"): empty ("Add by hand"), or
 * with what was typed in the box already in place (a DOI, an ISBN, a link).
 */
export function draftForIdentifier(id: Identified): DetailsDraft {
  const fields: DetailsDraft['fields'] = {};
  let type = 'article-journal';
  if (id.kind === 'doi') fields.DOI = id.doi;
  if (id.kind === 'isbn') {
    fields.ISBN = id.isbn;
    type = 'book';
  }
  if (id.kind === 'url') {
    fields.URL = id.url;
    if (id.doi) fields.DOI = id.doi;
    if (id.isbn) {
      fields.ISBN = id.isbn;
      type = 'book';
    }
  }
  return { kind: 'bibliography', type, title: '', authors: [], date: '', fields, meta: {} };
}

/** A suggestion applied to a new reference: what was typed (DOI, ISBN, link) stays when the suggestion lacks it. */
export function applyKeepingTyped(draft: DetailsDraft, c: Candidate): DetailsDraft {
  const next = applyCandidate(draft, c);
  const fields = { ...next.fields };
  for (const f of ['DOI', 'ISBN', 'URL'] as const) if (!fields[f] && draft.fields[f]) fields[f] = draft.fields[f];
  return { ...next, fields };
}

/** What a new reference's form can send to look up details: its DOI, ISBN and title. */
export function cluesFromDraft(draft: DetailsDraft): Clues {
  const doi = draft.fields.DOI?.trim();
  const isbn = draft.fields.ISBN?.trim();
  return { dois: doi ? [doi] : [], isbns: isbn ? [isbn] : [], titleGuess: draft.title.trim() || null, pdfTitle: null, pdfAuthor: null };
}
