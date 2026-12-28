// Where a page's PDF may be, when it doesn't say it in its tags, or what it says fails: the frame that
// shows it, the journal's own button, a link called "PDF". A wrong PDF is worse than none, so what
// could be another work's is left out: several links called "PDF" are a list of articles.

import type { RawPage } from './grab';

/** A web address, from what the page writes. */
function address(href: string, base: string): URL | null {
  if (!href || !URL.canParse(href, base)) return null;
  const url = new URL(href, base);
  url.hash = '';
  return /^https?:$/.test(url.protocol) ? url : null;
}
const isFile = (url: URL) => /\.pdf$/i.test(url.pathname);

export function pdfLinks(raw: RawPage, said: string[]): string[] {
  const at = (href: string) => address(href, raw.url);
  const links = raw.links.flatMap((l) => {
    const url = at(l.href);
    return url && url.href !== raw.url ? [{ ...l, url }] : [];
  });

  // Viewers get the file's address after "?file=" (pdf.js) or something like it.
  const shown = links.flatMap(({ frame, url, text }) => {
    if (!frame) return [];
    const inside = ['file', 'src', 'url', 'pdf'].map((k) => url.searchParams.get(k)).find((v) => v && /[/.]/.test(v));
    if (inside) return address(inside, url.href) ?? [];
    return isFile(url) || /pdf/i.test(text) ? url : [];
  });

  // Open Journal Systems: /article/view/254 is the article, and /article/download/254/223 its PDF.
  const own = /\/article\/view(?:File)?\/([^/?#]+)/.exec(raw.url)?.[1];
  const galleys = own ? links.filter(({ url, text }) => /\bpdf\b/i.test(text) && new RegExp(`/article/(?:view|viewFile|download)/${own.replace(/\W/g, '\\$&')}/`).test(url.pathname)) : [];

  const only = (some: URL[]) => (new Set(some.map((u) => u.href)).size === 1 ? some.slice(0, 1) : []);
  const called = only(links.filter(({ frame, text }) => !frame && text.length <= 45 && /\bpdf\b/i.test(text)).map((l) => l.url));
  const best = [...said.map(at), ...shown, ...galleys.slice(0, 1).map((l) => l.url), ...called].filter((u): u is URL => !!u);
  // The only file on the page (repositories write its name, not "PDF").
  const any = best.length ? best : only(links.filter(({ frame, url }) => !frame && isFile(url)).map((l) => l.url));
  return [...new Set(any.map((u) => u.href))].slice(0, 4);
}
