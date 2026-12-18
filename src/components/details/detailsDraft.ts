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
  // Standard CSL fields shown for some types (decided 2026-12-18), most under "More fields".
  'genre',
  'collection-title',
  'collection-number',
  'number-of-pages',
  'ISSN',
  'language',
  'abstract',
  // An image's medium ("Photograph", "Screenshot"), CSL graphic.
  'medium',
  // Not shown in the form; kept so document keywords survive editing and suggestions.
  'keyword',
] as const;
export type CslField = (typeof CSL_FIELDS)[number];

/** Source fields kept in item.metadata (interview data: alias only, never real names). */
// `handle`: a social media post's author handle (@…). `accessed`: only read, from web pages saved
// before 2026-12-18 (it is CSL's `accessed` now, so citations show it).
// `postTime`: when a post went up ("14:05"; MLA and Chicago give it). `postText`: the post's own
// words, copied exactly (searchable; the title is filled in from its first 20 words, as APA asks).
export const SOURCE_FIELDS = ['interviewee', 'interviewer', 'place', 'language', 'length', 'handle', 'postTime', 'postText', 'accessed'] as const;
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
  /** Bibliography: editors (of the book a chapter is in, of an edited book, of proceedings). */
  editors?: PersonDraft[];
  /** Bibliography: when a link was consulted (CSL `accessed`), e.g. "2026-12-18". */
  accessed?: string;
  fields: Partial<Record<CslField, string>>;
  meta: Partial<Record<SourceField, string>>;
}

/**
 * Which form fields each type shows (besides title, authors, date), following what citation styles
 * (CSL: APA, Chicago…) use for that type. `editor` and `accessed` are the editors and the date a
 * link was consulted. Fields in MORE_FIELDS go under "More fields".
 */
export type FormField = CslField | 'editor' | 'accessed';
export const TYPE_FIELDS: Record<string, FormField[]> = {
  'article-journal': ['container-title', 'volume', 'issue', 'page', 'DOI', 'URL'],
  book: ['editor', 'edition', 'publisher', 'publisher-place', 'ISBN', 'DOI'],
  chapter: ['container-title', 'editor', 'edition', 'publisher', 'publisher-place', 'page', 'ISBN', 'DOI'],
  thesis: ['genre', 'publisher', 'publisher-place', 'URL', 'DOI'],
  report: ['publisher', 'publisher-place', 'collection-title', 'collection-number', 'URL', 'DOI'],
  'paper-conference': ['container-title', 'editor', 'publisher', 'publisher-place', 'page', 'DOI', 'URL'],
  interview: [],
  document: ['archive', 'archive_location'],
  archival: ['archive', 'archive_location'],
  // Web page: site name, link, date accessed (CSL webpage). Post: platform, what it is (post,
  // comment, story…, CSL genre), link, date accessed (CSL post); its handle is in SOURCE_TYPE_META.
  webpage: ['container-title', 'URL', 'accessed'],
  post: ['container-title', 'genre', 'URL', 'accessed'],
  // Image (CSL graphic): where it was taken, its medium, and the archive that holds it, if any.
  image: ['publisher-place', 'medium', 'archive', 'archive_location'],
};
export const SOURCE_TYPE_META: Record<string, SourceField[]> = {
  interview: ['interviewee', 'interviewer', 'place', 'language', 'length'],
  post: ['postTime', 'handle', 'postText'],
};
/** Bibliography: the less used standard fields, under "More fields" (only those the type lacks above). */
export const MORE_FIELDS: Record<string, FormField[]> = {
  'article-journal': ['ISSN', 'language', 'abstract', 'accessed'],
  book: ['collection-title', 'collection-number', 'number-of-pages', 'URL', 'language', 'abstract', 'accessed'],
  chapter: ['collection-title', 'collection-number', 'URL', 'language', 'abstract', 'accessed'],
  thesis: ['number-of-pages', 'language', 'abstract', 'accessed'],
  report: ['editor', 'page', 'language', 'abstract', 'accessed'],
  'paper-conference': ['collection-title', 'language', 'abstract', 'accessed'],
};
const FALLBACK_BIB_FIELDS: FormField[] = ['container-title', 'editor', 'publisher', 'page', 'DOI', 'URL'];
const FALLBACK_BIB_MORE: FormField[] = ['language', 'abstract', 'accessed'];
const FALLBACK_SOURCE_FIELDS: FormField[] = ['archive', 'archive_location'];

export function fieldsFor(draft: Pick<DetailsDraft, 'kind' | 'type'>): FormField[] {
  return TYPE_FIELDS[draft.type] ?? (draft.kind === 'bibliography' ? FALLBACK_BIB_FIELDS : FALLBACK_SOURCE_FIELDS);
}
export function moreFieldsFor(draft: Pick<DetailsDraft, 'kind' | 'type'>): FormField[] {
  if (draft.kind !== 'bibliography') return [];
  return MORE_FIELDS[draft.type] ?? FALLBACK_BIB_MORE;
}

/** Labels that change with the type: the container is a journal, a book or proceedings… (a key in form.fields). */
export function fieldLabel(type: string, field: FormField): string {
  const byType: Record<string, Partial<Record<FormField, string>>> = {
    'article-journal': { 'container-title': 'journal' },
    chapter: { 'container-title': 'bookTitle', editor: 'bookEditors' },
    'paper-conference': { 'container-title': 'proceedings' },
    thesis: { publisher: 'university' },
    report: { 'collection-number': 'reportNumber', publisher: 'institution' },
    webpage: { 'container-title': 'siteName' },
    post: { 'container-title': 'platform', genre: 'postKind' },
    image: { 'publisher-place': 'imagePlace' },
  };
  return byType[type]?.[field] ?? field;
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
  // A web page saved before 2026-12-18 kept its date accessed in metadata: it moves to CSL's, and
  // leaves metadata when saved.
  const oldAccessed = meta.accessed;
  delete meta.accessed;
  return {
    kind: item.kind === 'source' ? 'source' : 'bibliography',
    type: item.type,
    title: item.title,
    authors: (csl.author ?? []).map(toPerson),
    date: dateText(csl),
    editors: (csl.editor ?? []).map(toPerson),
    accessed: csl.accessed ? dateText({ issued: csl.accessed }) : (oldAccessed ?? ''),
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
    editors: c.csl.editor?.length ? c.csl.editor.map(toPerson) : draft.editors,
    date: dateText(c.csl) || draft.date,
    fields: c.source === 'pdf' ? { ...draft.fields, ...fields } : { ...fields, keyword: fields.keyword || draft.fields.keyword },
  };
}

const names = (list: PersonDraft[]): CslName[] =>
  list
    .map((p) => ({ family: p.family.trim(), given: p.given.trim() }))
    .filter((p) => p.family || p.given)
    // Only one box filled in: keep it as the surname.
    .map((p): CslName => (p.family && p.given ? { family: p.family, given: p.given } : { family: p.family || p.given }));

/** What to save. Fields the form does not show are kept from the item's CSL (e.g. editors, abstract). */
export function draftToInput(draft: DetailsDraft, item: Pick<Item, 'csl'>): ItemDetailsInput {
  const csl: CslData = { ...item.csl };
  const authors = names(draft.authors);
  if (authors.length) csl.author = authors;
  else delete csl.author;
  if (draft.editors) {
    const editors = names(draft.editors);
    if (editors.length) csl.editor = editors;
    else delete csl.editor;
  }
  if (draft.accessed !== undefined) {
    const accessed = parseDate(draft.accessed);
    if (accessed) csl.accessed = accessed;
    else delete csl.accessed;
  }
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
  return { kind: 'bibliography', type, title: '', authors: [], date: '', editors: [], accessed: '', fields, meta: {} };
}

/** Today as a form date ("2026-12-18"), in the person's own time zone. */
export function today(now = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** Is this a source kept from the web (a web page or a social media post)? */
export const isWebSource = (draft: Pick<DetailsDraft, 'kind' | 'type'>) => draft.kind === 'source' && (draft.type === 'webpage' || draft.type === 'post');

/**
 * The form for a web page or post saved from its link ("+ Add → Source → A web page or post"),
 * with no PDF yet: the date accessed is today.
 */
export function draftForLink(url = ''): DetailsDraft {
  return { kind: 'source', type: 'webpage', title: '', authors: [], date: '', editors: [], accessed: today(), fields: url ? { URL: url } : {}, meta: {} };
}

/** A new type chosen in the form: a web page or post gets today as its date accessed when it has none. */
export function withType(draft: DetailsDraft, type: string): DetailsDraft {
  const next = { ...draft, type };
  return isWebSource(next) && !draft.accessed?.trim() ? { ...next, accessed: today() } : next;
}

/**
 * The first words of a post, as its title: APA uses the first 20 words, exactly as written
 * (hashtags, links and emojis count as words); "…" when it was cut.
 */
export function firstWords(text: string, count = 20): string {
  const words = text.trim().split(/\s+/).filter(Boolean);
  return words.length > count ? `${words.slice(0, count).join(' ')}…` : words.join(' ');
}

/**
 * A post's text typed or pasted: the title follows its first 20 words while the title is empty or
 * still the one made from the text before (a title written by hand is kept).
 */
export function withPostText(draft: DetailsDraft, text: string): DetailsDraft {
  const before = firstWords(draft.meta.postText ?? '');
  const title = !draft.title.trim() || draft.title === before ? firstWords(text) : draft.title;
  return { ...draft, title, meta: { ...draft.meta, postText: text } };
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
