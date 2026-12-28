// One result of a list (Google Scholar…): from what the list shows to a reference. The list's own
// data come last, because they shorten names and carry reading mistakes (docs/ui-spec.md §11, *Where
// the details come from*).

import { draftToInput } from '@/components/details/detailsDraft';
import type { CslData, CslName } from '@/data/types';
import type { CaptureKeys } from '@/lib/extension/protocol';
import { foldText } from '@/lib/format';
import { lookupDetails, lookupGoogleBook, lookupIdentifier, overlap, type Candidate } from '@/lib/lookup';
import type { RawPage } from './grab';
import { complete, readPage } from './pageDetails';

/** What a list shows of one result. */
export interface Hit {
  type: 'article-journal' | 'book';
  title: string;
  /** The list cut the title short. */
  cut: boolean;
  authors: CslName[];
  year: number | null;
  /** The journal, when the list shows its whole name. */
  container: string;
  url: string;
  doi?: string;
  isbn?: string;
  googleBook?: string;
  /** Its address is surely this work's, so its page is too, even when it has the title in another language. */
  own?: boolean;
  /** The file the list offers. */
  pdf?: string;
}

/** As the list shows it. */
export function hitKeys(hit: Hit): CaptureKeys {
  const csl: CslData = {};
  if (hit.authors.length) csl.author = hit.authors;
  if (hit.year) csl.issued = { 'date-parts': [[hit.year]] };
  if (hit.container && hit.type === 'article-journal') csl['container-title'] = hit.container;
  if (hit.url) csl.URL = hit.url;
  if (hit.doi) csl.DOI = hit.doi;
  if (hit.isbn && hit.type === 'book') csl.ISBN = hit.isbn;
  return { type: hit.type, title: hit.title, csl };
}

/** Is this what the list shows? Lists often leave the subtitle out. */
const sameTitle = (hit: Hit, title: string, least: number) => hit.own || Math.max(overlap(hit.title, title), hit.cut ? 0 : overlap(title, hit.title)) >= least;

/** A work found by its title has to agree in everything the list shows: many reviews are called as the book they review. */
export function agrees(hit: Hit, c: Candidate): boolean {
  const enough = hit.cut ? overlap(hit.title, c.title) >= 0.9 : Math.min(overlap(hit.title, c.title), overlap(c.title, hit.title)) >= 0.85;
  if (!enough) return false;
  if ((hit.type === 'book') !== (c.type === 'book') && !(hit.type === 'book' && c.type === 'chapter')) return false;
  const year = c.csl.issued?.['date-parts']?.[0]?.[0];
  // Online one year, printed the next.
  if (hit.year && (!year || Math.abs(Number(year) - hit.year) > 1)) return false;
  const surname = (n: CslName) => foldText(n.family ?? n.literal ?? '');
  const first = hit.authors[0];
  const theirs = (c.csl.author ?? c.csl.editor ?? []).map(surname);
  // "NG Canclini" in the list is "García Canclini" in the catalogue.
  if (first && !theirs.some((t) => t === surname(first) || t.endsWith(` ${surname(first)}`) || surname(first).endsWith(` ${t}`))) return false;
  return !!(hit.year || first);
}

export interface Found extends CaptureKeys {
  /** Only what the list shows: it may have mistakes. */
  check: boolean;
  /** Where its PDF may be, by the article's page. */
  pdfs?: string[];
}

/**
 * The result's details: from the article's own page (`read`, when the browser lets the extension fetch
 * it), or else from the catalogues. Asks nothing of the list's own site.
 */
export async function detailsOf(hit: Hit, read?: (url: string) => Promise<RawPage | null>, f: typeof fetch = fetch): Promise<Found> {
  const raw = read && hit.url && !hit.googleBook && hit.url !== hit.pdf ? await read(hit.url) : null;
  const page = raw && readPage(raw);
  if (page?.found === 'tags' && sameTitle(hit, page.draft.title, 0.5)) {
    const [known] = await lookupIdentifier({ doi: page.doi, isbn: page.isbn }, f);
    const { type, title, csl } = draftToInput(known ? complete(page, known) : page.draft, { csl: {} });
    return { type, title, csl, check: !csl.author && !csl.editor, pdfs: page.pdfs };
  }
  return fromCatalogues(page?.found === 'identifier' && !hit.doi ? { ...hit, doi: page.doi } : hit, f);
}

async function fromCatalogues(hit: Hit, f: typeof fetch): Promise<Found> {
  const own = hitKeys(hit);
  const from = (c: Candidate): Found => ({ type: c.type, title: c.title, csl: { ...c.csl, ...(hit.url ? { URL: hit.url } : {}) }, check: false });

  const [byNumber] = await lookupIdentifier({ doi: hit.doi, isbn: hit.isbn }, f);
  if (byNumber && sameTitle(hit, byNumber.title, 0.5)) return from(byNumber);
  if (hit.googleBook) {
    const book = await lookupGoogleBook(hit.googleBook, f);
    // It is that very book: only a name or a year may be missing.
    if (book && sameTitle(hit, book.title, 0.5)) {
      const full = from(book);
      return { ...full, csl: { ...full.csl, author: full.csl.author ?? own.csl.author, issued: full.csl.issued ?? own.csl.issued }, check: !book.csl.author || !book.csl.issued };
    }
  }
  const byTitle = await lookupDetails({ dois: [], isbns: [], titleGuess: hit.title, pdfTitle: null, pdfAuthor: null }, f);
  const match = byTitle.find((c) => c.source !== 'pdf' && agrees(hit, c) && !(hit.doi && c.csl.DOI));
  return match ? from(match) : { ...own, check: true };
}
