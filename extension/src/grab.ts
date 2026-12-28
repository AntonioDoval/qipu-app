// What is taken from the page the person is looking at, only when they press Qipu's button there.
// `grab` runs inside that page: it can use nothing from outside itself, not even an import.

export interface RawPage {
  url: string;
  title: string;
  lang: string;
  /** "text/html", "application/pdf"… */
  contentType: string;
  canonical: string;
  /** The page's <meta> tags, in order: [name, content]. */
  metas: [string, string][];
}

/** `doc`, `url`: a page that was fetched instead of opened (offscreen.ts). */
export function grab(doc: Document = document, url: string = location.href): RawPage {
  const metas: [string, string][] = [];
  for (const m of doc.querySelectorAll('meta[content]')) {
    const name = m.getAttribute('name') ?? m.getAttribute('property');
    if (name && metas.length < 2000) metas.push([name, (m.getAttribute('content') ?? '').slice(0, 20_000)]);
  }
  // As it is written: in a page that was fetched, ".href" would count from the extension's own address.
  const canonical = doc.querySelector('link[rel="canonical"]')?.getAttribute('href');
  return {
    url,
    title: doc.title,
    lang: doc.documentElement.lang,
    contentType: doc.contentType,
    canonical: canonical && URL.canParse(canonical, url) ? new URL(canonical, url).href : '',
    metas,
  };
}
