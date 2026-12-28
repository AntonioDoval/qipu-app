// From the address of a PDF to its article's own page, which says what it is: a PDF seldom does. Only
// where the site's addresses say it; the page is read to be sure (readHome, fetchPdf.ts).

import type { RawPage } from './grab';

const ID = '[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}';
/** [in the address without its search, what to put in its place]. */
const WAYS: [RegExp, string][] = [
  // Open Journal Systems: most journals of Latin America.
  [/^(.*\/article\/)(?:download|viewFile|view)\/([^/]+)\/.+$/, '$1view/$2'],
  // DSpace 7: its page is made by scripts, so its own catalogue is asked.
  [new RegExp(`^(https?://[^/]+)/(?:server/api/core/)?bitstreams/(${ID})/(?:content|download)$`, 'i'), '$1/server/api/core/bitstreams/$2?embed=bundle/item'],
  // Older DSpace: university repositories, CLACSO's.
  [/^(.*)\/bitstream\/(?:handle\/)?([^/]+\/\d+)\/.+$/, '$1/handle/$2'],
  [/^(https?:\/\/(?:www\.)?redalyc\.org)\/pdf\/\d+\/(\d+)\.pdf$/, '$1/articulo.oa?id=$2'],
  [/^(https?:\/\/(?:www\.)?redalyc\.org\/journal\/\d+\/\d+\/).+\.pdf$/, '$1'],
  [/^(https?:\/\/dialnet\.unirioja\.es)\/descarga\/articulo\/(\d+)\.pdf$/, '$1/servlet/articulo?codigo=$2'],
  [/^(https?:\/\/journals\.openedition\.org\/[^/]+)\/pdf\/(\d+)$/, '$1/$2'],
  [/^(https?:\/\/(?:www\.)?arxiv\.org)\/pdf\/(.+?)(?:\.pdf)?$/, '$1/abs/$2'],
  // Wiley, Taylor & Francis, SAGE, the University of Chicago Press…
  [/^(.*\/doi)\/(?:pdf|epdf|pdfdirect|pdfplus)\/(10\..+)$/, '$1/$2'],
];

export function homeOf(address: string): string | null {
  if (!URL.canParse(address)) return null;
  const url = new URL(address);
  // SciELO: the same page, asked as a PDF.
  if (/\/j\/[^/]+\/a\//.test(url.pathname) && url.searchParams.get('format') === 'pdf') {
    url.searchParams.delete('format');
    return url.href;
  }
  const plain = url.origin + url.pathname;
  const way = WAYS.find(([from]) => from.test(plain));
  return way ? plain.replace(way[0], way[1]) : null;
}

/**
 * SciELO's older addresses ("/pdf/na/v29n85/0185-0636-na-29-85-00053.pdf") don't say which article it
 * is, but the journal's list of issues leads to the issue, and the issue to it. `read`: a page's HTML.
 */
export async function scieloHome(address: string, read: (url: string) => Promise<string>): Promise<string | null> {
  const parts = /^(https?:\/\/[^/]*scielo[^/]*)\/pdf\/([a-z]+)\/([a-z0-9]+)\/(\d{4}-\d{3}[\dX])-[^/]*-(\d{1,5})(?:-[a-z]{2})?\.pdf$/i.exec(address.split(/[?#]/)[0]!);
  if (!parts) return null;
  const [, site, journal, issue, issn, page] = parts as unknown as string[];
  const issues = await read(`${site}/j/${journal}/grid`);
  const year = new RegExp(`/j/${journal}/i/(\\d{4})\\.${issue}/`, 'i').exec(issues)?.[1];
  if (!year) return null;
  const list = await read(`${site}/j/${journal}/i/${year}.${issue}/`);
  const pid = new RegExp(`S${issn}${year}\\d{4}${page!.padStart(5, '0')}(?!\\d)`).exec(list)?.[0];
  return pid ? `${site}/scielo.php?script=sci_arttext&pid=${pid}` : null;
}

/** The address inside a PDF viewer's own ("chrome-extension://…/https://site.org/a.pdf"), or the same one. */
export function fileAddress(tab: string): string {
  if (/^https?:/.test(tab)) return tab;
  const inside = /(https?(?::|%3A).+)$/i.exec(tab)?.[1] ?? '';
  const plain = /^https?%3A/i.test(inside) ? decodeURIComponent(inside.split('&')[0]!) : inside;
  return URL.canParse(plain) ? plain : tab;
}

/** Where DSpace 7's catalogue has the item of a page ("/items/4e61…"), with its files. */
export const dspaceItem = (path: string): string | null => {
  const id = new RegExp(`^/(?:items|entities/publication)/(${ID})(?:/|$)`, 'i').exec(path)?.[1];
  return id ? `/server/api/core/items/${id}?embed=bundles/bitstreams` : null;
};

/** What DSpace's catalogue answers, about a file or an item, as if it were the tags of a page. */
export function fromDspace(answer: unknown, origin: string): RawPage | null {
  type File = { uuid?: string; name?: string };
  type Bundle = { name?: string; _embedded?: { bitstreams?: { _embedded?: { bitstreams?: File[] } } } };
  type Item = { handle?: string; metadata?: Record<string, { value?: unknown }[]>; _embedded?: { bundles?: { _embedded?: { bundles?: Bundle[] } } } };
  const said = answer as (Item & { _embedded?: { bundle?: { _embedded?: { item?: Item } } } }) | null;
  const item = said?._embedded?.bundle?._embedded?.item ?? said;
  if (!item?.metadata) return null;
  const files = item._embedded?.bundles?._embedded?.bundles?.find((b) => b.name === 'ORIGINAL')?._embedded?.bitstreams?._embedded?.bitstreams;
  const file = files?.find((f) => f.uuid && /\.pdf$/i.test(f.name ?? ''));
  const same: Record<string, string> = {
    'dc.journal.title': 'citation_journal_title',
    'dc.relation.journal': 'citation_journal_title',
    'dc.identifier.issn': 'citation_issn',
    'dc.journal.volume': 'citation_volume',
    'dc.journal.number': 'citation_issue',
    'dc.journal.pagination': 'dc.identifier.pagenumber',
    'dc.language.iso': 'dc.language',
    'dc.subject': 'citation_keywords',
  };
  const metas = Object.entries(item.metadata).flatMap(([name, values]) =>
    values.flatMap(({ value }): [string, string][] => {
      if (typeof value !== 'string') return [];
      const doi = /altIdentifier\/doi\/(.+)$/.exec(value)?.[1];
      return doi ? [['citation_doi', decodeURIComponent(doi)]] : [[same[name] ?? name, value]];
    }),
  );
  if (file) metas.push(['citation_pdf_url', `${origin}/server/api/core/bitstreams/${file.uuid}/content`]);
  const url = item.handle ? `${origin}/handle/${item.handle}` : origin;
  return { url, title: '', lang: '', contentType: 'text/html', canonical: url, metas, links: [], coins: '', empty: false };
}
