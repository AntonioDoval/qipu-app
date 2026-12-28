// What is taken from the page the person is looking at, only when they press Qipu's button there.
// `grab` runs inside that page: it can use nothing from outside itself, not even an import.

/** A link or a frame that may be, or show, a PDF: pdfLinks.ts decides. */
export interface RawLink {
  /** As it is written: it may count from the page's address. */
  href: string;
  text: string;
  frame: boolean;
}

export interface RawPage {
  url: string;
  title: string;
  lang: string;
  /** "text/html", "application/pdf"… */
  contentType: string;
  canonical: string;
  /** The page's <meta> tags, in order: [name, content]. */
  metas: [string, string][];
  links: RawLink[];
  /** What reference managers are told by a hidden mark ("COinS"), when it is about one work. */
  coins: string;
  /** Hardly any text: it may be showing a file. */
  empty: boolean;
}

/** `doc`, `url`: a page that was fetched instead of opened (offscreen.ts). */
export function grab(doc: Document = document, url: string = location.href): RawPage {
  const metas: [string, string][] = [];
  for (const m of doc.querySelectorAll('meta[content]')) {
    const name = m.getAttribute('name') ?? m.getAttribute('property');
    if (name && metas.length < 2000) metas.push([name, (m.getAttribute('content') ?? '').slice(0, 20_000)]);
  }
  const links: RawLink[] = [];
  for (const el of doc.querySelectorAll('a[href], iframe[src], embed[src], object[data]')) {
    const frame = el.tagName !== 'A';
    const href = el.getAttribute(frame ? (el.tagName === 'OBJECT' ? 'data' : 'src') : 'href') ?? '';
    const text = (el.textContent || el.getAttribute('title') || el.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim().slice(0, 80);
    if (links.length < 300 && href.length < 4000 && /pdf|bitstream|download|descarg/i.test(`${href} ${text} ${el.className} ${el.getAttribute('type')}`)) links.push({ href, text: `${text}${/pdf/i.test(`${el.className} ${el.getAttribute('type')}`) ? ' PDF' : ''}`, frame });
  }
  const coins = doc.querySelectorAll('span.Z3988[title]');
  // As it is written: in a page that was fetched, ".href" would count from the extension's own address.
  const canonical = doc.querySelector('link[rel="canonical"]')?.getAttribute('href');
  return {
    url,
    title: doc.title,
    lang: doc.documentElement.lang,
    contentType: doc.contentType,
    canonical: canonical && URL.canParse(canonical, url) ? new URL(canonical, url).href : '',
    metas,
    links,
    coins: coins.length === 1 ? (coins[0]!.getAttribute('title') ?? '').slice(0, 20_000) : '',
    empty: (doc.body?.textContent ?? '').replace(/\s+/g, '').length < 100,
  };
}
