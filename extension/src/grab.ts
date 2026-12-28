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

export function grab(): RawPage {
  const metas: [string, string][] = [];
  for (const m of document.querySelectorAll('meta[content]')) {
    const name = m.getAttribute('name') ?? m.getAttribute('property');
    if (name && metas.length < 2000) metas.push([name, (m.getAttribute('content') ?? '').slice(0, 20_000)]);
  }
  return {
    url: location.href,
    title: document.title,
    lang: document.documentElement.lang,
    contentType: document.contentType,
    canonical: document.querySelector<HTMLLinkElement>('link[rel="canonical"]')?.href ?? '',
    metas,
  };
}
