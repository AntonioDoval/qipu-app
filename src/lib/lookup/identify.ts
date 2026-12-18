// Recognising what was typed or pasted in "+ Add → Bibliography" (a DOI, an ISBN, an ISSN or a
// link), so the box can say which one it is and look the details up. Runs in the browser; nothing
// here goes online.

import { validIsbn10, validIsbn13 } from '@/lib/pdf/identifiers';

export type Identified =
  | { kind: 'empty' }
  | { kind: 'doi'; doi: string }
  /** `isbn`: digits only (and X). `valid: false` when the check digit is wrong. */
  | { kind: 'isbn'; isbn: string; valid: boolean }
  /** An ISSN names a journal, not an article. `issn` as NNNN-NNNX. */
  | { kind: 'issn'; issn: string; valid: boolean }
  /** A link; `doi` or `isbn` when the link contains one (doi.org, publishers, OpenLibrary…). */
  | { kind: 'url'; url: string; doi?: string; isbn?: string }
  | { kind: 'unknown' };

const DOI = /^10\.\d{4,9}\/\S+$/;

/** The DOI in a DOI text ("doi:10…", "https://doi.org/10…"), or null. */
export function cleanDoi(text: string): string | null {
  const t = text
    .trim()
    .replace(/^doi:\s*/i, '')
    .replace(/^(?:https?:\/\/)?(?:dx\.)?doi\.org\//i, '')
    .replace(/[.,;)\]]+$/, '');
  return DOI.test(t) ? t : null;
}

export function validIssn(issn: string): boolean {
  const d = issn.replace(/-/g, '').toUpperCase();
  if (!/^\d{7}[\dX]$/.test(d)) return false;
  const sum = [...d.slice(0, 7)].reduce((s, c, i) => s + Number(c) * (8 - i), 0);
  const check = (11 - (sum % 11)) % 11;
  return d[7] === (check === 10 ? 'X' : String(check));
}

/** Trailing parts of publisher links that come after the DOI ("…/10.1086/318444/full"). */
const AFTER_DOI = /\/(?:full|abstract|pdf|epdf|pdfdirect|html|epub|summary|figures|references|meta|fulltext|full-text)$/i;

function doiInUrl(url: URL): string | undefined {
  let path: string;
  try {
    path = decodeURIComponent(url.pathname);
  } catch {
    path = url.pathname;
  }
  if (/(^|\.)doi\.org$/i.test(url.hostname)) return cleanDoi(path.replace(/^\//, '')) ?? undefined;
  const fromParam = [...url.searchParams.entries()].find(([k, v]) => /^doi$/i.test(k) && cleanDoi(v));
  if (fromParam) return cleanDoi(fromParam[1]) ?? undefined;
  const m = path.match(/10\.\d{4,9}\/[^\s?#]+/);
  if (!m) return undefined;
  let doi = m[0];
  while (AFTER_DOI.test(doi)) doi = doi.replace(AFTER_DOI, '');
  return cleanDoi(doi.replace(/\/+$/, '')) ?? undefined;
}

function isbnInUrl(url: URL): string | undefined {
  const m = decodeURIComponent(url.pathname + url.search).match(/isbn[/:=]\s*((?:97[89])?[\d-]{9,16}[\dX])/i);
  if (!m) return undefined;
  const d = m[1].replace(/-/g, '').toUpperCase();
  return (d.length === 13 && validIsbn13(d)) || (d.length === 10 && validIsbn10(d)) ? d : undefined;
}

function asUrl(text: string): URL | null {
  const t = /^www\./i.test(text) ? `https://${text}` : text;
  if (!/^https?:\/\/\S+$/i.test(t)) return null;
  try {
    const url = new URL(t);
    return url.hostname.includes('.') ? url : null;
  } catch {
    return null;
  }
}

/** What a typed or pasted text is: a DOI, an ISBN, an ISSN, a link, or none of these. */
export function identify(input: string): Identified {
  const text = input.trim();
  if (!text) return { kind: 'empty' };

  const url = asUrl(text);
  if (url && !/(^|\.)doi\.org$/i.test(url.hostname)) {
    const doi = doiInUrl(url);
    const isbn = doi ? undefined : isbnInUrl(url);
    return { kind: 'url', url: url.href, ...(doi ? { doi } : {}), ...(isbn ? { isbn } : {}) };
  }

  const doi = cleanDoi(text);
  if (doi) return { kind: 'doi', doi };

  const issn = text.match(/^(?:e?-?issn:?\s*)?(\d{4})[-\s]?(\d{3}[\dXx])$/i);
  if (issn) {
    const value = `${issn[1]}-${issn[2].toUpperCase()}`;
    return { kind: 'issn', issn: value, valid: validIssn(value) };
  }

  const isbnText = text.replace(/^isbn(?:-1[03])?:?\s*/i, '');
  if (/^[\d][\d\s-]{8,20}[\dXx]$/.test(isbnText)) {
    const d = isbnText.replace(/[\s-]/g, '').toUpperCase();
    if (d.length === 13 && /^97[89]/.test(d)) return { kind: 'isbn', isbn: d, valid: validIsbn13(d) };
    if (d.length === 10) return { kind: 'isbn', isbn: d, valid: validIsbn10(d) };
  }

  return { kind: 'unknown' };
}

/** "0306406152" → "9780306406157", so an ISBN-10 and its ISBN-13 are recognised as the same book. */
export function isbn13(isbn: string): string {
  const d = isbn.replace(/[\s-]/g, '').toUpperCase();
  if (d.length !== 10) return d;
  const body = `978${d.slice(0, 9)}`;
  const sum = [...body].reduce((s, c, i) => s + Number(c) * (i % 2 ? 3 : 1), 0);
  return body + String((10 - (sum % 10)) % 10);
}

/** The DOI and ISBN worth looking up (and checking for duplicates) in what was typed. */
export function keysOf(id: Identified): { doi?: string; isbn?: string; url?: string } {
  if (id.kind === 'doi') return { doi: id.doi };
  if (id.kind === 'isbn' && id.valid) return { isbn: id.isbn };
  if (id.kind === 'url') return { doi: id.doi, isbn: id.isbn, url: id.url };
  return {};
}

const normUrl = (u: string) => u.trim().replace(/^https?:\/\/(www\.)?/i, '').replace(/[/#?]+$/, '').toLowerCase();

/** A reference already in the library with this DOI, ISBN (10 or 13) or, for a plain link, this URL. */
export function findSameReference<T extends { kind: string; csl: { DOI?: string; ISBN?: string; URL?: string } }>(
  items: T[],
  id: Identified,
): T | undefined {
  const { doi, isbn, url } = keysOf(id);
  return items.find((it) => {
    if (it.kind !== 'bibliography') return false;
    if (doi && it.csl.DOI && (cleanDoi(it.csl.DOI) ?? it.csl.DOI).toLowerCase() === doi.toLowerCase()) return true;
    if (isbn && it.csl.ISBN && it.csl.ISBN.split(/[,;]|\s{2,}/).some((x) => x.trim() && isbn13(x) === isbn13(isbn))) return true;
    if (url && !doi && !isbn && it.csl.URL && normUrl(it.csl.URL) === normUrl(url)) return true;
    return false;
  });
}
