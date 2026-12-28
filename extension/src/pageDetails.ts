// From a page to a reference: the citation tags that journals, repositories and publishers put in
// their pages for search engines (Highwire "citation_…", Dublin Core, PRISM, bepress, EPrints).
// Written from the public descriptions of those tags. No code from Zotero's translators (AGPL).

import { applyKeepingTyped, dateText, draftForIdentifier, type CslField, type DetailsDraft, type PersonDraft } from '@/components/details/detailsDraft';
import type { CslName } from '@/data/types';
import { cleanDoi, identify, keysOf } from '@/lib/lookup/identify';
import { overlap, splitName, type Candidate } from '@/lib/lookup';
import type { RawPage } from './grab';
import { pdfLinks } from './pdfLinks';

export interface PageDetails {
  draft: DetailsDraft;
  /** `tags`: the page says what it is. `identifier`: only a DOI or ISBN. `none`: only its title and link. */
  found: 'tags' | 'identifier' | 'none';
  /** To look up what the page doesn't say. */
  doi?: string;
  isbn?: string;
  /** Where its PDF may be, best first. */
  pdfs: string[];
}

/** Tags in HTML and entities written twice ("&amp;aacute;") out; spaces in order. */
function plain(text: string): string {
  const named: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
  return text
    .replace(/<\/?[a-z][^>]*>/gi, '')
    .replace(/&(?:#(\d+)|#x([0-9a-f]+)|(amp|lt|gt|quot|apos|nbsp));/gi, (whole, dec?: string, hex?: string, name?: string) => {
      if (name) return named[name.toLowerCase()];
      const code = dec ? Number(dec) : parseInt(hex!, 16);
      return code > 31 && code <= 0x10ffff ? String.fromCodePoint(code) : whole;
    })
    .replace(/\s+/g, ' ')
    .trim();
}

const MONTHS = ['jan|ene', 'feb|fev', 'mar', 'apr|abr', 'may|mai', 'jun', 'jul', 'aug|ago', 'sep|set', 'oct|out', 'nov', 'dec|dic|dez'].map((m) => new RegExp(`^(?:${m})`, 'i'));

/**
 * "2015/03/01", "2015-03", "03/2015", "March 2015", "2015" → "2015-03", "2015"… The first of
 * January is what sites write when they only know the year, and the first of a month when they only
 * know the month.
 */
export function pageDate(text: string): string {
  const t = text.trim();
  const year = t.match(/(?:^|\D)(1[4-9]\d\d|20\d\d)(?!\d)/)?.[1];
  if (!year) return '';
  let month = 0;
  let day = 0;
  const iso = t.match(/^\d{4}[-/.](\d{1,2})(?:[-/.](\d{1,2}))?/);
  const monthYear = t.match(/^(\d{1,2})[-/.]\d{4}$/);
  if (iso) [month, day] = [Number(iso[1]), Number(iso[2] ?? 0)];
  else if (monthYear) month = Number(monthYear[1]);
  else {
    const word = t.match(/\p{L}{3,}/gu)?.map((w) => MONTHS.findIndex((m) => m.test(w)) + 1).find((n) => n > 0);
    if (word) month = word;
  }
  if (month < 1 || month > 12) return year;
  if (day < 2 || day > 31) return month === 1 && iso?.[2] ? year : `${year}-${String(month).padStart(2, '0')}`;
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

const person = (p: CslName): PersonDraft => ({ family: p.family ?? p.literal ?? '', given: p.given ?? '' });

/** "Palermo, Hernán M.; Radetich, Natalia" is two people; "Palermo, Hernán M." one. */
function peopleOf(values: string[]): PersonDraft[] {
  const names = values.flatMap((v) => v.split(/\s*;\s*/)).map((n) => n.replace(/[,\s]+$/, '')).filter(Boolean);
  return [...new Set(names)].map((n) => person(splitName(n)));
}

/** The page's own address: its canonical one, when it really is of this page, without what only tracks visits. */
function addressOf(raw: RawPage): string {
  const clean = (href: string) => {
    try {
      const url = new URL(href);
      if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
      for (const k of [...url.searchParams.keys()]) if (/^(utm_|fbclid$|gclid$|ilang$)/i.test(k)) url.searchParams.delete(k);
      if (!/^#[/!]/.test(url.hash)) url.hash = '';
      return url;
    } catch {
      return null;
    }
  };
  const here = clean(raw.url);
  const canonical = clean(raw.canonical);
  // Some sites give every page the address of their front page.
  if (canonical && here && canonical.hostname === here.hostname && (canonical.pathname !== '/' || here.pathname === '/')) return canonical.href;
  return here?.href ?? '';
}

function typeOf(one: (...names: string[]) => string): string {
  const said = one('citation_article_type', 'dc.type', 'dcterms.type', 'eprints.type', 'og:type').toLowerCase();
  if (one('citation_dissertation_institution', 'citation_dissertation_name') || /thes[ie]s|\btes[ei]s?\b|dissert/.test(said)) return 'thesis';
  if (one('citation_technical_report_institution', 'citation_technical_report_number')) return 'report';
  if (one('citation_inbook_title', 'citation_book_title') || /chapter|bookpart|cap[ií]tulo/.test(said)) return 'chapter';
  if (one('citation_conference_title', 'citation_conference')) return 'paper-conference';
  if (one('citation_journal_title', 'citation_issn', 'prism.publicationname')) return 'article-journal';
  if (/\bbook\b|\blibro\b|\blivro\b/.test(said) || one('citation_isbn')) return 'book';
  if (/report|informe|relat[oó]rio/.test(said)) return 'report';
  return 'article-journal';
}

/**
 * The hidden mark for reference managers (COinS, a public convention), as if it were tags. The page
 * that shows a journal's PDF often has nothing else.
 */
function fromCoins(coins: string): { metas: [string, string][]; url: string } {
  const p = new URLSearchParams(coins);
  const get = (k: string) => p.get(`rft.${k}`)?.trim() ?? '';
  const ids = p.getAll('rft_id');
  const genre = get('genre');
  const isBook = genre === 'book' || (!get('atitle') && !!get('btitle'));
  const first = get('aulast') ? [`${get('aulast')}, ${get('aufirst')}`] : [];
  const pages = get('pages').split(/[-–]/);
  const metas: [string, string][] = [
    ['citation_title', isBook ? get('btitle') || get('title') : get('atitle')],
    ...[...first, ...p.getAll('rft.au')].map((a): [string, string] => ['citation_author', a]),
    ['citation_date', get('date')],
    ['citation_volume', get('volume')],
    ['citation_issue', get('issue')],
    ['citation_firstpage', get('spage') || (pages[0] ?? '')],
    ['citation_lastpage', get('epage') || (pages[1] ?? '')],
    ['citation_issn', get('issn') || get('eissn')],
    ['citation_isbn', get('isbn')],
    [genre === 'bookitem' ? 'citation_inbook_title' : genre === 'proceeding' ? 'citation_conference_title' : 'citation_journal_title', isBook ? '' : genre === 'bookitem' ? get('btitle') : get('jtitle')],
    ['citation_doi', ids.find((i) => i.startsWith('info:doi/'))?.slice(9) ?? ''],
  ];
  return { metas: metas.filter(([, v]) => v), url: ids.find((i) => /^https?:/.test(i)) ?? '' };
}

export function readPage(page: RawPage): PageDetails {
  const names = new Set(page.metas.map(([n]) => n.trim().toLowerCase()));
  const said = page.coins && !names.has('citation_title') && !names.has('dc.title') ? fromCoins(page.coins) : null;
  const raw: RawPage = said ? { ...page, metas: [...page.metas, ...said.metas], canonical: said.url || page.canonical } : page;

  const byName = new Map<string, string[]>();
  for (const [name, content] of raw.metas) {
    // "DC.Title", "dc:title" and "dcterms.title" are written in every way.
    const key = name.trim().toLowerCase().replace(/^(dc|dcterms|prism|eprints):/, '$1.');
    const value = plain(content);
    if (value) byName.set(key, [...(byName.get(key) ?? []), value]);
  }
  const all = (...names: string[]) => names.map((n) => byName.get(n)).find((v) => v?.length) ?? [];
  const one = (...names: string[]) => all(...names)[0] ?? '';

  const url = addressOf(raw);
  const inUrl = keysOf(identify(url));
  // dc.identifier may be a DOI, a web address, an ISSN…
  const doi = [...all('citation_doi', 'bepress_citation_doi', 'prism.doi', 'dc.identifier.doi'), ...all('dc.identifier'), ...all('doi')].map(cleanDoi).find((d) => d) ?? inUrl.doi;
  const isbn = one('citation_isbn', 'dc.identifier.isbn', 'book:isbn') || inUrl.isbn;
  const title = one('citation_title', 'bepress_citation_title', 'dc.title', 'dcterms.title', 'eprints.title', 'prism.title');
  const authors = peopleOf(all('citation_author', 'citation_authors', 'bepress_citation_author', 'dc.creator.personalname', 'dc.creator', 'dc.contributor.author', 'dcterms.creator', 'eprints.creators_name'));
  // A lone Dublin Core title is on many ordinary pages: a work also has an author, a journal or a number.
  const isWork = !!title && (byName.has('citation_title') || byName.has('bepress_citation_title') || authors.length > 0 || !!doi);

  const pdfs = pdfLinks(raw, all('citation_pdf_url', 'bepress_citation_pdf_url', 'eprints.document_url'));

  const draft = draftForIdentifier({ kind: 'empty' });
  const set = (field: CslField, value: string | undefined) => {
    if (value) draft.fields[field] = value;
  };
  set('URL', url);
  set('DOI', doi);
  set('ISBN', isbn);

  if (!isWork) {
    draft.title = plain(one('og:title') || raw.title);
    if (isbn && !doi) draft.type = 'book';
    return { draft, found: doi || isbn ? 'identifier' : 'none', doi, isbn: isbn || undefined, pdfs };
  }

  const type = typeOf(one);
  const first = one('citation_firstpage', 'bepress_citation_firstpage', 'prism.startingpage');
  const last = one('citation_lastpage', 'bepress_citation_lastpage', 'prism.endingpage');
  const journal = one('citation_journal_title', 'bepress_citation_journal_title', 'prism.publicationname', 'eprints.publication');
  Object.assign(draft, {
    type,
    title,
    authors,
    editors: peopleOf(all('citation_editor')),
    date: pageDate(one('citation_publication_date', 'citation_date', 'citation_year', 'citation_cover_date', 'bepress_citation_date', 'dc.date.issued', 'dcterms.issued', 'prism.publicationdate', 'dc.date', 'eprints.date', 'citation_online_date')),
  });
  if (type === 'thesis') {
    set('publisher', one('citation_dissertation_institution', 'dc.publisher'));
    set('genre', one('citation_dissertation_name'));
  } else {
    set('container-title', type === 'chapter' ? one('citation_inbook_title', 'citation_book_title') : type === 'paper-conference' ? one('citation_conference_title', 'citation_conference') : type === 'article-journal' ? journal : '');
    // A journal's publisher is not part of an article's reference.
    if (type !== 'article-journal') set('publisher', one('citation_technical_report_institution', 'citation_publisher', 'dc.publisher'));
  }
  if (type === 'report') set('collection-number', one('citation_technical_report_number'));
  if (type === 'article-journal') {
    set('volume', one('citation_volume', 'bepress_citation_volume', 'prism.volume', 'dc.source.volume', 'eprints.volume'));
    set('issue', one('citation_issue', 'bepress_citation_issue', 'prism.number', 'dc.source.issue', 'eprints.number'));
    set('ISSN', one('citation_issn', 'prism.issn', 'dc.source.issn'));
  }
  set('page', first ? (last && last !== first ? `${first}-${last}` : first) : one('dc.identifier.pagenumber', 'eprints.pagerange'));
  set('language', one('citation_language', 'dc.language', 'dcterms.language') || raw.lang);
  set('abstract', one('citation_abstract', 'dc.description.abstract', 'dcterms.abstract', 'dc.description', 'eprints.abstract'));
  set('keyword', [...new Set(all('citation_keywords', 'citation_keyword').flatMap((k) => k.split(/\s*[;,]\s*/)).filter(Boolean))].join(', '));
  return { draft, found: 'tags', doi, isbn: isbn || undefined, pdfs };
}

/**
 * What a catalogue (CrossRef, OpenLibrary…) knows about the page's DOI or ISBN. The page goes first
 * and the catalogue fills the gaps; without citation tags, the catalogue says it all. A chapter's
 * ISBN is its book's, so a title that is another one is left out.
 */
export function complete(page: PageDetails, c: Candidate): DetailsDraft {
  const { draft } = page;
  if (page.found !== 'tags') return applyKeepingTyped(draft, c);
  if (Math.max(overlap(c.title, draft.title), overlap(draft.title, c.title)) < 0.5) return draft;
  const known = applyKeepingTyped({ ...draft, authors: [], editors: [], date: '', fields: {} }, c);
  // "Néstor García Canclini" doesn't say where the surname starts; the catalogue does.
  const unsure = draft.authors.some((a) => /\s/.test(a.given));
  const authors = !draft.authors.length || (unsure && known.authors.length === draft.authors.length) ? known.authors : draft.authors;
  return {
    ...draft,
    authors,
    editors: draft.editors?.length ? draft.editors : known.editors,
    date: draft.date || dateText(c.csl),
    fields: { ...known.fields, ...draft.fields },
  };
}
