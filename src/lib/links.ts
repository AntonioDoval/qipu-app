// One link check, the same everywhere (spec §11, *New kinds of sources*): before Qipu asks
// "already in your library?" for a web address, both addresses are tidied, so the same page never
// becomes two items. + Add (a plain web page) and canvases (a pasted address) use it; the browser
// extension will too.

/** Query parameters that only say where a visit came from (ads, newsletters, shares), never which page it is. */
const TRACKING = new Set([
  'fbclid',
  'gclid',
  'gclsrc',
  'gbraid',
  'wbraid',
  'dclid',
  'msclkid',
  'yclid',
  'twclid',
  'ttclid',
  'li_fat_id',
  'igshid',
  'mc_cid',
  'mc_eid',
  'mkt_tok',
  '_ga',
  '_gl',
  '_hsenc',
  '_hsmi',
  'ref_src',
  'ref_url',
]);
const isTracking = (name: string) => {
  const n = name.toLowerCase();
  return n.startsWith('utm_') || TRACKING.has(n);
};

/**
 * A web address tidied for comparing, or null if it is not one: the scheme (http / https), `www.`,
 * the default port, a final `/`, tracking parameters (`utm_…`, `fbclid`, `gclid`…) and the part
 * after `#` (a place on the page; kept when it is a route, `#/…` or `#!…`) are left out; the site
 * is lower case; the other parameters are sorted. The path keeps its capitals, which can matter.
 * "https://www.Example.org/a/?utm_source=x&b=2#top" → "example.org/a?b=2".
 */
export function linkKey(address: string): string | null {
  let t = address.trim();
  if (!t) return null;
  if (!/^[a-z][a-z0-9+.-]*:/i.test(t)) t = `https://${t.replace(/^\/\//, '')}`;
  let url: URL;
  try {
    url = new URL(t);
  } catch {
    return null;
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
  const host = url.hostname.toLowerCase().replace(/^www\./, '').replace(/\.$/, '');
  if (!host.includes('.') && host !== 'localhost') return null;
  const port = url.port && url.port !== '80' && url.port !== '443' ? `:${url.port}` : '';
  const path = url.pathname.replace(/\/+$/, '');
  const params = [...url.searchParams.entries()].filter(([k]) => !isTracking(k)).sort(([a, x], [b, y]) => (a < b ? -1 : a > b ? 1 : x < y ? -1 : x > y ? 1 : 0));
  const query = params.length ? `?${new URLSearchParams(params).toString()}` : '';
  const hash = /^#[/!]/.test(url.hash) ? url.hash.replace(/\/+$/, '') : '';
  return `${host}${port}${path}${query}${hash}`;
}

/** Do these two addresses point to the same page? (False when either is not a web address.) */
export function sameLink(a: string | null | undefined, b: string | null | undefined): boolean {
  if (!a || !b) return false;
  const ka = linkKey(a);
  return ka !== null && ka === linkKey(b);
}
