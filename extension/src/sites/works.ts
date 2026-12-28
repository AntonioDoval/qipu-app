// Lists of works on any site: a journal's issue, a repository's or a library's search. A work is known
// by the address of its page, not by how each site draws its lists: what links to only one work is
// one result. So a new kind of site is one more line in KINDS (docs/ui-spec.md §11, *More lists*).

import type { CslName } from '@/data/types';
import { splitName } from '@/lib/lookup';
import { identify, keysOf } from '@/lib/lookup/identify';
import type { Hit } from '../hit';

/** A work, by an address of its page, its PDF or its summary. */
export interface Work {
  /** The same for all the addresses of one work. */
  key: string;
  /** Its page, without what only this visit needs. */
  url: string;
  /** This address is its PDF. */
  pdf: boolean;
  doi?: string;
}

const UUID = /^\/(?:items|entities\/publication)\/([0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12})(?:\/|$)/i;

/** `far`: its lists may be on another site than its works. */
const KINDS: { far?: boolean; read: (url: URL) => Work | null }[] = [
  {
    // SciELO: "/j/na/a/Srr9…/?lang=es", and "&format=pdf".
    far: true,
    read(url) {
      const m = /^(\/j\/[^/]+\/a\/([^/]+)\/)/.exec(url.pathname);
      if (!m || !/scielo/.test(url.hostname)) return null;
      const lang = url.searchParams.get('lang');
      return { key: m[2]!, url: `${url.origin}${m[1]}${lang ? `?lang=${encodeURIComponent(lang)}` : ''}`, pdf: url.searchParams.get('format') === 'pdf' };
    },
  },
  {
    // SciELO's older sites: "/scielo.php?script=sci_arttext&pid=S0185-06362016000200053".
    far: true,
    read(url) {
      const pid = /^\/scielo\.php$/.test(url.pathname) && /^S[\dX-]{22}$/i.exec(url.searchParams.get('pid') ?? '')?.[0];
      const script = url.searchParams.get('script') ?? '';
      if (!pid || !/^sci_(arttext|abstract|pdf)/.test(script)) return null;
      return { key: pid, url: `${url.origin}/scielo.php?script=sci_arttext&pid=${pid}`, pdf: script === 'sci_pdf' };
    },
  },
  {
    // Open Journal Systems: "/article/view/254", and its files "/article/view/254/223".
    read(url) {
      const m = /^(.*\/article)\/(?:view|download|viewFile)\/([^/]+)(\/[^/]+)?/.exec(url.pathname);
      // Of its files, only the link's text says which is the PDF.
      return m && { key: `${m[1]}/${m[2]}`, url: `${url.origin}${m[1]}/view/${m[2]}`, pdf: false };
    },
  },
  {
    // DSpace 7: university repositories.
    read(url) {
      const id = UUID.exec(url.pathname)?.[1];
      return id ? { key: id, url: `${url.origin}/items/${id}`, pdf: false } : null;
    },
  },
  {
    // Redalyc: "/articulo.oa?id=13958534001", "/journal/139/13958534001/", "/pdf/139/13958534001.pdf".
    read(url) {
      if (!/(^|\.)redalyc\.org$/.test(url.hostname)) return null;
      const id = /\/articulo\.oa$/.test(url.pathname) ? url.searchParams.get('id') : /^\/(?:journal|pdf|html)\/\d+\/(\d{8,})(?:[/.]|$)/.exec(url.pathname)?.[1];
      return id && /^\d+$/.test(id) ? { key: id, url: `${url.origin}/articulo.oa?id=${id}`, pdf: /\.pdf$/i.test(url.pathname) } : null;
    },
  },
  {
    // Dialnet: "/servlet/articulo?codigo=7613348", "/descarga/articulo/7613348.pdf".
    read(url) {
      if (url.hostname !== 'dialnet.unirioja.es') return null;
      const file = /^\/descarga\/(articulo|libro|tesis)\/(\d+)/.exec(url.pathname);
      const kind = file?.[1] ?? /^\/servlet\/(articulo|libro|tesis)$/.exec(url.pathname)?.[1];
      const id = file?.[2] ?? url.searchParams.get('codigo');
      return kind && id && /^\d+$/.test(id) ? { key: `${kind}/${id}`, url: `${url.origin}/servlet/${kind}?codigo=${id}`, pdf: !!file } : null;
    },
  },
  {
    // JSTOR: "/stable/2803222", "/stable/pdf/2803222.pdf", "/stable/10.1086/318444". Its own number is
    // also a DOI. A journal's issue is "/stable/i327…", and a book's, "/stable/j.ctt…".
    read(url) {
      const id = url.hostname === 'www.jstor.org' && /^\/stable\/(?:pdf\/)?(\d+|10\.\d{4,}\/[^/]+?|j\.ct[^/]+?)(?:\.pdf)?$/.exec(url.pathname)?.[1];
      return id ? { key: id, url: `${url.origin}/stable/${id}`, pdf: /^\/stable\/pdf\//.test(url.pathname), doi: id.startsWith('10.') ? id : `10.2307/${id}` } : null;
    },
  },
  {
    // Publishers with the DOI in the address: Wiley, Taylor & Francis, SAGE, Chicago…
    read(url) {
      const m = /^(.*\/doi)\/(?:(abs|full|epub|book|pdf|epdf|pdfdirect|pdfplus|ref|citedby|figure|suppl)\/)?(10\.\d{4,}\/.+?)\/?$/.exec(url.pathname);
      return m && { key: decodeURIComponent(m[3]!).toLowerCase(), url: `${url.origin}${m[1]}/${m[3]}`, pdf: /pdf/.test(m[2] ?? ''), doi: decodeURIComponent(m[3]!) };
    },
  },
];

const parse = (href: string, base?: string) => (URL.canParse(href, base) ? new URL(href, base) : null);
const site = (url: URL) => url.host.replace(/^www\./, '');

/** The work an address is about, if it is one of those known; on a list at `at`, only its own works. */
export function workOf(href: string, at?: string): Work | null {
  const url = parse(href, at);
  if (!url || !/^https?:$/.test(url.protocol)) return null;
  const list = at ? parse(at) : null;
  for (const { far, read } of KINDS) {
    if (list && !far && site(list) !== site(url)) continue;
    const work = read(url);
    if (work) return work;
  }
  return null;
}

/** One result: the block that is about one work only. */
export interface Result {
  key: string;
  el: Element;
  /** What shows its title: the button goes under it. */
  title: Element;
  hit: Hit;
}

const LEAST_TITLE = 8;
/** "Resumen en Español", "Full text", "Ver artículo": what a link does, not what a work is called. */
const LABEL = /^\W*(?:resumen|resumo|abstract|summary|texto|text|full[- ]?text|ver|view|leer|read|download|descargar|baixar|pdf|html?|epub|xml)\b.{0,22}$/i;
const clean = (t: string | null | undefined) => (t ?? '').replace(/\s+/g, ' ').trim();
/** Menus and side columns also link to works. */
const aside = (a: Element) => !!a.closest('nav, footer, aside, [role=navigation], .pkp_block') || (!!a.closest('header') && !a.closest('article, li, main'));

/** `least`: a page with fewer works is no list. */
export function resultsIn(doc: Document, at: string, least = 2): Result[] {
  // An article's page also links to others.
  if (doc.querySelector('meta[name="citation_title" i]') || workOf(at)) return [];
  // Some sites have elements of their own for their links (JSTOR's "pharos-link").
  const links = [...doc.querySelectorAll<HTMLElement>('[href]:not(link, base, use, image)')].flatMap((a) => {
    const work = workOf(a.getAttribute('href')!, at);
    return work && !aside(a) ? [{ a, work }] : [];
  });
  /** What each block is about: one work, or several (null). */
  const about = new Map<Element, string | null>();
  for (const { a, work } of links) for (let el: Element | null = a; el && el !== doc.body; el = el.parentElement) about.set(el, about.has(el) && about.get(el) !== work.key ? null : work.key);

  const results = new Map<string, Result>();
  for (const { a, work } of links) {
    if (results.has(work.key)) continue;
    let el: Element = a;
    while (el.parentElement && about.get(el.parentElement) === work.key) el = el.parentElement;
    const result = readResult(el, work, links.filter((l) => l.work.key === work.key && el.contains(l.a)));
    if (result) results.set(work.key, result);
  }
  return results.size >= least ? [...results.values()] : [];
}

function readResult(el: Element, work: Work, links: { a: HTMLElement; work: Work }[]): Result | null {
  const isFile = (l: (typeof links)[number]) => l.work.pdf || /^\W*(pdf|html?|epub|xml)\b/i.test(clean(l.a.textContent)) || /\bpdf\b/i.test(l.a.className);
  const texts = links.filter((l) => !isFile(l) && !LABEL.test(clean(l.a.textContent))).map((l) => l.a);
  let title: Element | undefined = texts.sort((a, b) => clean(b.textContent).length - clean(a.textContent).length)[0];
  // SciELO's issues: the title is not a link, and the links say "es", "en".
  if (!title || clean(title.textContent).length < LEAST_TITLE) title = [...el.querySelectorAll('h1, h2, h3, h4, h5, h6, strong, b')].find((x) => clean(x.textContent).length >= LEAST_TITLE && !/:$/.test(clean(x.textContent)) && !LABEL.test(clean(x.textContent)));
  const shown = clean(title?.textContent);
  if (!title || shown.length < LEAST_TITLE) return null;

  const page = links.find((l) => !isFile(l))?.work ?? work;
  const rest = clean([...textsOf(el)].filter((t) => !title.contains(t)).map((t) => t.data).join(' '));
  const years = new Set(rest.match(/\b(?:19|20)\d\d\b/g));
  const doi = page.doi ?? keysOf(identify([...el.querySelectorAll('a[href*="doi.org/10."]')].map((a) => a.getAttribute('href')!)[0] ?? '')).doi;
  const pdf = links.find((l) => l.work.pdf || (isFile(l) && /\bpdf\b/i.test(`${l.a.textContent} ${l.a.className}`)))?.a.getAttribute('href');
  const cut = /(?:…|\.\.\.)$/.test(shown);
  return {
    key: work.key,
    el,
    title,
    hit: {
      type: 'article-journal',
      title: shown.replace(/\s*(?:…|\.\.\.)$/, ''),
      cut,
      authors: authorsIn(el),
      year: years.size === 1 ? Number([...years][0]) : null,
      container: '',
      url: page.url,
      own: true,
      doi,
      pdf: pdf ? new URL(pdf, page.url).href : undefined,
    },
  };
}

function* textsOf(el: Element): Generator<Text> {
  const walk = el.ownerDocument.createTreeWalker(el, 4 /* text */);
  while (walk.nextNode()) if (!walk.currentNode.parentElement?.closest('script, style')) yield walk.currentNode as Text;
}

/** Only a help to find the work in the catalogues, when its page can't be read. */
function authorsIn(el: Element): CslName[] {
  const linked = [...el.querySelectorAll('a[href*="q=au:"]')].map((a) => clean(a.textContent));
  if (linked.length) return linked.map(splitName);
  const said = clean(el.querySelector('[class*="author" i]')?.textContent);
  if (!said || said.length > 300) return [];
  return said.split(/\s*;\s*|\s+(?:y|e|and|&)\s+/).flatMap((n) => (/;/.test(said) || said.split(',').length === 2 ? [n] : n.split(/\s*,\s*/))).filter(Boolean).slice(0, 20).map(splitName);
}

/** Under the title. */
export function placeUnder({ title, el }: Result, host: HTMLElement): void {
  let at = title;
  // Out of what only holds the title: a heading, a link.
  while (at !== el && at.parentElement && at.parentElement !== el && clean(at.parentElement.textContent) === clean(title.textContent)) at = at.parentElement;
  if (at === el) el.append(host);
  else at.after(host);
}
