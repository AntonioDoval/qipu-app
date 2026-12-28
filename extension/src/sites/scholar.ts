// Google Scholar's list of results (scholar.google.com/scholar…). Written from the look of its pages;
// nothing is asked of the site. If its pages change, only this file has to.

import type { CslName } from '@/data/types';
import { identify, keysOf } from '@/lib/lookup/identify';
import type { Hit } from '../hit';

/** What one result shows, as it is written. */
export interface RawHit {
  /** "[PDF]", "[BOOK]", "[LIBRO]", "[CITATION]"… */
  kinds: string;
  title: string;
  href: string;
  /** "HM Palermo, N Radetich - Desacatos, 2015 - scielo.org.mx" */
  byline: string;
  /** The link in the right column: "[PDF] scielo.org.mx". */
  side?: { kind: string; href: string };
}

export const isScholarList = (address: string) => {
  const url = URL.canParse(address) ? new URL(address) : null;
  return !!url && /^scholar\.google\.(?:com|[a-z]{2}|com?\.[a-z]{2})$/.test(url.hostname) && url.pathname === '/scholar';
};

/** Each result on the page. The ones for a person's profile or a group of versions have no title of a work. */
export const resultsOn = (doc: Document) => [...doc.querySelectorAll<HTMLElement>('.gs_r')].filter((r) => r.querySelector('.gs_rt') && r.querySelector('.gs_a') && !r.querySelector('.gs_r'));

export function rawOf(result: HTMLElement): RawHit {
  const heading = result.querySelector('.gs_rt')!;
  const link = heading.querySelector<HTMLAnchorElement>('a[href]');
  let title = link?.textContent ?? '';
  const kinds = [...heading.querySelectorAll('.gs_ctc, .gs_ctu')].map((e) => e.textContent).join(' ');
  if (!title) {
    const copy = heading.cloneNode(true) as HTMLElement;
    copy.querySelectorAll('.gs_ctc, .gs_ctu').forEach((e) => e.remove());
    title = copy.textContent ?? '';
  }
  const file = result.querySelector<HTMLAnchorElement>('.gs_ggs a[href]');
  return { kinds, title, href: link?.href ?? '', byline: result.querySelector('.gs_a')!.textContent ?? '', ...(file ? { side: { kind: file.textContent ?? '', href: file.href } } : {}) };
}

/** The right column, under the [PDF] link; made when the result has no link there. */
export function placeIn(result: HTMLElement): HTMLElement {
  const there = result.querySelector<HTMLElement>('.gs_ggs');
  if (there) return there;
  const column = document.createElement('div');
  column.className = 'gs_ggs gs_fl';
  result.prepend(column);
  return column;
}

const CUT = /(?:…|\.\.\.)\s*$/;
const tidy = (t: string) => t.replace(/[\u200e\u200f]/g, '').replace(/\s+/g, ' ').trim();

/** "HM Palermo" → Palermo, H. M.; "M de la Cadena" → de la Cadena, M. */
function author(name: string): CslName {
  const m = /^(\p{Lu}{1,4})\s+(.+)$/u.exec(name);
  return m ? { family: m[2], given: [...m[1]].map((c) => `${c}.`).join(' ') } : { family: name };
}

/** The address without what only this visit or this search needs. */
function address(href: string): { url: string; googleBook?: string } {
  if (!URL.canParse(href)) return { url: '' };
  const url = new URL(href);
  if (!/^https?:$/.test(url.protocol) || /^scholar\.google\./.test(url.hostname)) return { url: '' };
  const book = /^books\.google\./.test(url.hostname) && url.searchParams.get('id');
  if (book) return { url: `${url.origin}/books?id=${encodeURIComponent(book)}`, googleBook: book };
  return { url: url.href };
}

export function hitOf(raw: RawHit): Hit | null {
  const shown = tidy(raw.title).replace(/^(?:\[[^\]]{1,12}\]\s*)+/, '');
  const title = shown.replace(CUT, '').trim();
  if (!title) return null;
  const { url, googleBook } = address(raw.href);
  const { doi, isbn } = keysOf(identify(url));

  // "authors - journal, year - site": any of them can be missing, and a journal can have a dash of its own.
  const parts = tidy(raw.byline).split(/\s[-–]\s/);
  const names = parts.shift() ?? '';
  const site = parts.length > 1 || (parts.length === 1 && !/\b(1[4-9]|20)\d\d$/.test(parts[0])) ? parts.pop() : undefined;
  const middle = parts.join(' - ');
  const dated = /^(?:(.*?),?\s+)?((?:1[4-9]|20)\d\d)$/.exec(middle);
  const container = dated ? (dated[1] ?? '') : middle;
  const whole = container && !/…|\.\.\./.test(container) && container !== site ? container.replace(/,$/, '') : '';
  const file = raw.side && /\[\s*PDF\s*\]/i.test(raw.side.kind) ? address(raw.side.href).url : /\[\s*PDF\s*\]/i.test(raw.kinds) ? url : '';
  const isBook = /\[\s*(?:BOOK|LIBRO|LIVRO|B)\s*\]/i.test(raw.kinds);
  return {
    type: isBook ? 'book' : 'article-journal',
    title,
    cut: CUT.test(shown),
    authors: names.replace(CUT, '').split(/\s*,\s*/).map((n) => n.replace(CUT, '').trim()).filter(Boolean).map(author),
    year: dated ? Number(dated[2]) : null,
    container: whole,
    url,
    doi,
    isbn: isbn || undefined,
    googleBook,
    pdf: file || undefined,
  };
}
