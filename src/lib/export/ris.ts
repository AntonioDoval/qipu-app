// Writing Qipu items as RIS (for EndNote, Mendeley, Zotero, RefWorks and most reference managers).
// Our own code, from the items' CSL-JSON, following the published RIS tag list: one "XX  - value"
// line per field, CRLF line endings, and "ER  - " closing every record. UTF-8 is kept as is.

import { itemComment, type CslDate, type CslName, type Item } from '@/data/types';

/** CSL types (and Qipu's source types) to RIS reference types; anything else is GEN. */
const TYPES: Record<string, string> = {
  'article-journal': 'JOUR',
  article: 'JOUR',
  'article-magazine': 'MGZN',
  'article-newspaper': 'NEWS',
  book: 'BOOK',
  chapter: 'CHAP',
  'entry-encyclopedia': 'ENCYC',
  'entry-dictionary': 'DICT',
  thesis: 'THES',
  report: 'RPRT',
  'paper-conference': 'CONF',
  manuscript: 'UNPB',
  webpage: 'ELEC',
  post: 'ELEC',
  'post-weblog': 'BLOG',
  dataset: 'DATA',
  map: 'MAP',
  motion_picture: 'VIDEO',
  song: 'SOUND',
  legislation: 'STAT',
  bill: 'BILL',
  legal_case: 'CASE',
  patent: 'PAT',
};

const CRLF = '\r\n';

/** A value on one line: RIS has no line breaks inside a field. */
function flat(value: string): string {
  return value.replace(/\s*[\r\n]+\s*/g, ' ').trim();
}

function person(p: CslName): string {
  if (p.literal) return p.literal;
  return p.given ? `${p.family ?? ''}, ${p.given}` : (p.family ?? '');
}

/** PY is the year; DA the full date as YYYY/MM/DD/ (missing parts left empty), when there is more than a year. */
function dates(issued: CslDate | undefined): { year: string | null; date: string | null } {
  const parts = issued?.['date-parts']?.[0];
  if (parts?.[0] !== undefined && parts[0] !== '') {
    const pad = (n: number | string | undefined) => (n === undefined || n === '' ? '' : String(n).padStart(2, '0'));
    const year = String(parts[0]);
    return { year, date: parts.length > 1 ? `${year}/${pad(parts[1])}/${pad(parts[2])}/` : null };
  }
  const literalYear = issued?.literal?.match(/\d{4}/)?.[0];
  return { year: literalYear ?? null, date: null };
}

/** "30–186" → SP 30, EP 186; a single page is SP only. */
function pages(page: string | undefined): [string | null, string | null] {
  if (!page?.trim()) return [null, null];
  const [start, end] = page.split(/\s*[-–—]+\s*/);
  return [start?.trim() || null, end?.trim() || null];
}

export function toRis(items: Item[]): string {
  return items
    .filter((i) => i.kind !== 'note')
    .map((item) => {
      const csl = item.csl;
      const type = TYPES[item.type] ?? 'GEN';
      const { year, date } = dates(csl.issued);
      const [start, end] = pages(csl.page);
      const keywords = typeof csl.keyword === 'string' ? csl.keyword.split(/[,;]/).map((k) => k.trim()).filter(Boolean) : [];
      const series = typeof csl['collection-title'] === 'string' ? csl['collection-title'] : null;
      const lines: [string, string | null | undefined][] = [
        ['TY', type],
        ['TI', item.title],
        ...(csl.author ?? []).map((p): [string, string] => ['AU', person(p)]),
        ...(csl.editor ?? []).map((p): [string, string] => ['A2', person(p)]),
        ['T2', csl['container-title']],
        ['T3', series],
        ['PY', year],
        ['DA', date],
        ['VL', csl.volume],
        ['IS', csl.issue],
        ['SP', start],
        ['EP', end],
        ['ET', csl.edition],
        ['PB', csl.publisher],
        ['CY', csl['publisher-place']],
        ['DO', csl.DOI],
        ['SN', csl.ISBN],
        ['UR', csl.URL],
        // Date accessed (a web page or post): RIS's Y2, as YYYY/MM/DD/.
        ['Y2', dates(csl.accessed).date ?? dates(csl.accessed).year],
        ['LA', csl.language],
        ['AB', csl.abstract],
        ...keywords.map((k): [string, string] => ['KW', k]),
        ['N1', itemComment(item)],
      ];
      return lines
        .map(([tag, value]) => [tag, value ? flat(String(value)) : ''] as const)
        .filter(([, value]) => value)
        .map(([tag, value]) => `${tag}  - ${value}`)
        .concat('ER  - ')
        .join(CRLF);
    })
    .map((record) => record + CRLF)
    .join(CRLF);
}
