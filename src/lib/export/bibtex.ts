// Writing Qipu items as BibTeX (for LaTeX, Zotero, Paperpile…). UTF-8 is kept as is
// (biblatex and modern BibTeX read it); only BibTeX's special characters are escaped.

import { itemComment, type CslDate, type CslName, type Item } from '@/data/types';

const TYPES: Record<string, string> = {
  'article-journal': 'article',
  article: 'article',
  'article-magazine': 'article',
  'article-newspaper': 'article',
  book: 'book',
  chapter: 'incollection',
  'paper-conference': 'inproceedings',
  thesis: 'phdthesis',
  report: 'techreport',
  manuscript: 'unpublished',
  webpage: 'online',
  post: 'online',
};

/** A CSL date as ISO "2026-12-18" (as much as is known), or null. */
function isoDate(d: CslDate | undefined): string | null {
  const parts = d?.['date-parts']?.[0];
  if (!parts?.length || parts[0] === '' || parts[0] === undefined) return null;
  return parts.map((x, i) => (i === 0 ? String(x) : String(x).padStart(2, '0'))).join('-');
}

/** Escape BibTeX's special characters; keep letters with accents. */
function esc(value: string): string {
  return value.replace(/\\/g, '\\textbackslash{}').replace(/([&%$#_{}])/g, '\\$1').replace(/~/g, '\\textasciitilde{}');
}

function names(list: CslName[] | undefined): string | null {
  if (!list?.length) return null;
  return list
    .map((p) => (p.literal ? `{${esc(p.literal)}}` : p.given ? `${esc(p.family ?? '')}, ${esc(p.given)}` : esc(p.family ?? '')))
    .join(' and ');
}

export function toBibtex(items: Item[]): string {
  const used = new Set<string>();
  return items
    .filter((i) => i.kind !== 'note')
    .map((item) => {
      const csl = item.csl;
      const type = TYPES[item.type] ?? 'misc';
      let key = item.citekey ?? `qipu${item.id.slice(0, 8)}`;
      while (used.has(key)) key += 'x';
      used.add(key);
      const date = csl.issued?.['date-parts']?.[0];
      const container = csl['container-title'];
      const fields: [string, string | null | undefined][] = [
        ['title', `{${esc(item.title)}}`], // braces keep capitals as written
        ['author', names(csl.author)],
        ['editor', names(csl.editor)],
        // A web page's site or a post's platform is biblatex's `organization` for @online.
        [type === 'article' ? 'journal' : type === 'online' ? 'organization' : 'booktitle', container && type !== 'book' ? esc(container) : null],
        ['year', date?.[0] !== undefined ? String(date[0]) : csl.issued?.literal ? esc(csl.issued.literal) : null],
        ['month', date?.[1] !== undefined ? String(date[1]) : null],
        ['volume', csl.volume && esc(csl.volume)],
        ['number', csl.issue && esc(csl.issue)],
        ['pages', csl.page?.replace(/\s*[-–—]\s*/g, '--')],
        ['edition', csl.edition && esc(csl.edition)],
        [type === 'phdthesis' ? 'school' : type === 'techreport' ? 'institution' : 'publisher', csl.publisher && esc(csl.publisher)],
        ['address', csl['publisher-place'] && esc(csl['publisher-place'])],
        ['series', typeof csl['collection-title'] === 'string' ? esc(csl['collection-title']) : null],
        ['doi', csl.DOI],
        ['isbn', csl.ISBN],
        ['url', csl.URL],
        ['urldate', isoDate(csl.accessed)],
        ['keywords', typeof csl.keyword === 'string' ? esc(csl.keyword) : null],
        ['language', csl.language],
        ['abstract', csl.abstract && esc(csl.abstract)],
        ['annote', itemComment(item) && esc(itemComment(item))],
      ];
      const body = fields
        .filter((f): f is [string, string] => !!f[1])
        .map(([k, v]) => `  ${k.padEnd(9)} = {${v}}`)
        .join(',\n');
      return `@${type}{${key},\n${body}\n}`;
    })
    .join('\n\n')
    .concat('\n');
}
