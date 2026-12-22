// Reading a Paperpile JSON export (Paperpile → Export → JSON). It is the richest export:
// folders (→ projects, with their hierarchy), labels (→ tags) and the document's own keywords
// come separately; authors have full names; each PDF comes with its Google Drive id;
// the date each reference was added is kept; the person's note on a reference becomes its comment,
// and starred references get the ⭐ tag.

import type { CslData, CslName } from '@/data/types';
import type { BibEntry, BibParseResult } from './bibtex';
import { splitKeywords } from '@/lib/keywords';

interface PpPerson {
  first?: string;
  last?: string;
  formatted?: string;
  collective?: string;
}
interface PpDate {
  year?: string | number;
  month?: string | number;
  day?: string | number;
}
interface PpAttachment {
  filename?: string;
  gdrive_id?: string;
  mimeType?: string;
  article_pdf?: number;
}
interface PpEntry {
  _id?: string;
  citekey?: string;
  pubtype?: string;
  title?: string;
  author?: PpPerson[];
  editor?: PpPerson[];
  journal?: string;
  journalfull?: string;
  booktitle?: string;
  publisher?: string;
  address?: string;
  place?: string;
  published?: PpDate;
  accessed?: PpDate;
  volume?: string;
  issue?: string;
  pages?: string;
  edition?: string;
  series?: string;
  doi?: string;
  isbn?: string;
  issn?: string;
  url?: string[] | string;
  abstract?: string;
  keywords?: string;
  language?: string;
  num_pages?: string | number;
  school?: string;
  institution?: string;
  foldersNamed?: string[];
  labelsNamed?: string[];
  attachments?: PpAttachment[];
  created?: number;
  trashed?: number;
  /** The person's own note on the reference (HTML). */
  note?: string;
  starred?: number | boolean;
}

/** Starred references in Paperpile get this tag in Qipu (on dark blue, so the star stands out). */
export const STARRED_TAG = '⭐';
/** What the tag was called until 2026-12-22: an item that has it is not given the new one too. */
export const OLD_STARRED_TAG = 'starred';

/**
 * A Paperpile note (a little HTML: <br>, <p>, <div>, lists, bold…) as plain text with its line breaks.
 */
export function paperpileNote(html: string | undefined): string | undefined {
  if (!html?.trim()) return undefined;
  const text = html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<li[^>]*>/gi, '\n- ')
    .replace(/<\/(p|div|h[1-6]|ul|ol)>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, d: string) => String.fromCodePoint(Number(d)))
    .replace(/&amp;/g, '&')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return text || undefined;
}

/** Paperpile's publication types (PP_ARTICLE, PP_BOOK…) → CSL. Chapters before books. */
export function paperpileType(pubtype: string | undefined): string {
  const t = (pubtype ?? '').toUpperCase();
  if (/CHAPTER|INCOLLECTION|SECTION|INBOOK/.test(t)) return 'chapter';
  if (/ARTICLE|JOURNAL/.test(t)) return /NEWS/.test(t) ? 'article-newspaper' : /MAGAZINE/.test(t) ? 'article-magazine' : 'article-journal';
  if (/BOOK/.test(t)) return 'book';
  if (/THESIS|DISSERTATION/.test(t)) return 'thesis';
  if (/REPORT/.test(t)) return 'report';
  if (/CONFERENCE|PROCEEDINGS|INPROCEEDINGS/.test(t)) return 'paper-conference';
  if (/WEB|ONLINE/.test(t)) return 'webpage';
  if (/MANUSCRIPT|PREPRINT|UNPUBLISHED/.test(t)) return 'manuscript';
  return 'document';
}

function person(p: PpPerson): CslName | null {
  if (p.collective) return { literal: p.collective };
  if (p.last) return p.first ? { family: p.last, given: p.first } : { family: p.last };
  if (p.formatted) return { literal: p.formatted };
  return null;
}

function date(d: PpDate | undefined): CslData['issued'] | undefined {
  const y = Number(d?.year);
  if (!d || !Number.isFinite(y) || !d.year) return undefined;
  const parts = [y];
  const m = Number(d.month);
  if (d.month && m >= 1 && m <= 12) {
    parts.push(m);
    const day = Number(d.day);
    if (d.day && day >= 1 && day <= 31) parts.push(day);
  }
  return { 'date-parts': [parts] };
}

const text = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : typeof v === 'number' ? String(v) : undefined);

export function fromPaperpile(e: PpEntry): BibEntry {
  const type = paperpileType(e.pubtype);
  const urls = Array.isArray(e.url) ? e.url : e.url ? [e.url] : [];
  const keywords = splitKeywords(e.keywords ?? '');
  const people = (list: PpPerson[] | undefined) => (list ?? []).map(person).filter((p): p is CslName => p !== null);
  const csl: CslData = {
    author: people(e.author),
    editor: people(e.editor),
    issued: date(e.published),
    accessed: date(e.accessed),
    'container-title': text(type === 'chapter' || type === 'paper-conference' ? e.booktitle ?? e.journalfull ?? e.journal : e.journalfull ?? e.journal ?? e.booktitle),
    'container-title-short': e.journalfull && e.journal && e.journal !== e.journalfull ? e.journal : undefined,
    'collection-title': text(e.series),
    publisher: text(e.publisher ?? (type === 'thesis' ? e.school : undefined) ?? e.institution ?? e.school),
    'publisher-place': text(e.address ?? e.place),
    volume: text(e.volume),
    issue: text(e.issue),
    page: text(e.pages)?.replace(/\s*[–—]+\s*/g, '-'),
    edition: text(e.edition),
    DOI: text(e.doi),
    ISBN: text(e.isbn),
    ISSN: text(e.issn),
    URL: urls[0],
    abstract: text(e.abstract),
    language: text(e.language),
    'number-of-pages': text(e.num_pages),
    keyword: keywords.length ? keywords.join(', ') : undefined,
    annote: paperpileNote(e.note),
  };
  for (const k of Object.keys(csl)) {
    const v = csl[k];
    if (v === undefined || v === '' || (Array.isArray(v) && v.length === 0)) delete csl[k];
  }
  // The PDF first (Paperpile marks it), then any other PDF attachment.
  const pdfs = (e.attachments ?? [])
    .filter((a) => a.mimeType === 'application/pdf' || /\.pdf$/i.test(a.filename ?? ''))
    .sort((a, b) => (b.article_pdf ?? 0) - (a.article_pdf ?? 0));
  return {
    key: e.citekey || e._id || '',
    type,
    title: text(e.title) ?? '',
    csl,
    tags: [...(e.labelsNamed ?? []).map((l) => l.trim()).filter(Boolean), ...(e.starred ? [STARRED_TAG] : [])],
    files: pdfs.map((a) => a.filename).filter((f): f is string => !!f),
    folders: (e.foldersNamed ?? []).map((f) => f.trim()).filter(Boolean),
    driveIds: pdfs.map((a) => a.gdrive_id).filter((id): id is string => !!id),
    addedAt: typeof e.created === 'number' && e.created > 0 ? new Date(e.created * 1000).toISOString() : undefined,
  };
}

/** Is this text a Paperpile JSON export? */
export function looksLikePaperpileJson(text: string): boolean {
  const t = text.trimStart();
  return t.startsWith('[') && /"pubtype"\s*:|"foldersNamed"\s*:|"citekey"\s*:/.test(t.slice(0, 20000));
}

export function parsePaperpileJson(text: string): BibParseResult {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch (e) {
    return { entries: [], problems: [{ key: null, message: e instanceof Error ? e.message : String(e) }] };
  }
  if (!Array.isArray(data)) return { entries: [], problems: [{ key: null, message: 'Not a Paperpile JSON export (expected a list).' }] };
  const entries: BibEntry[] = [];
  const problems: BibParseResult['problems'] = [];
  for (const raw of data as PpEntry[]) {
    if (!raw || typeof raw !== 'object') continue;
    if (raw.trashed) continue; // in Paperpile's trash
    try {
      entries.push(fromPaperpile(raw));
    } catch (e) {
      problems.push({ key: raw.citekey ?? raw._id ?? null, message: e instanceof Error ? e.message : String(e) });
    }
  }
  return { entries, problems };
}
