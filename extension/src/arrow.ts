// The green arrow on Qipu's icon: this page has a PDF, or is one. The browser itself compares each
// page with these signs and changes the icon (chrome.declarativeContent), so the extension doesn't
// read the page, nor learn which one it was. Signs can only be the page's address and its visible
// links: its citation tags are out of reach. So it is a hint; the window, once opened, looks properly.

import { PDF_ARROW } from '@/lib/tokens';

/** Addresses of a PDF, or of an article on sites that always have one but keep its link in a menu. */
export const ADDRESSES = [
  '^https?://[^?#]*\\.[pP][dD][fF]([?#]|$)',
  '^https?://[^?#]*/bitstreams/[^/?#]+/(content|download)', // DSpace 7
  '^https?://[^?#]*/article/(download|viewFile)/[^/?#]+/', // Open Journal Systems
  '^https?://[^?#]*/article/view/[^/?#]+(/[^/?#]+)?/?([?#]|$)',
  '^https?://[^/]*scielo[^/]*/j/[^/]+/a/',
  '^https?://[^/]*scielo[^/]*/scielo\\.php\\?.*script=sci_(arttext|pdf)',
  '^https?://[^?#]*/doi/(pdf|epdf|pdfdirect|pdfplus)/',
  '^https?://journals\\.openedition\\.org/[^/]+/pdf/',
  '^https?://([^/]*\\.)?arxiv\\.org/(pdf|abs)/',
];

// Not on lists, which have a PDF for each of many works. Lists can't be left out with a rule of their
// own: once a rule of a higher priority has set the icon, Chrome doesn't put it back on later pages.

/** An article's address with a link to its PDF: the same link is on lists and searches. */
export const PAIRS: [address: string, link: string][] = [
  ['^https?://[^?#]*/(items|handle)/', 'a[href*="/bitstreams/"][href*="/download"]'], // DSpace 7
  ['^https?://[^?#]*/doi/', 'a[href*="/doi/pdf"]'],
  ['^https?://[^?#]*/doi/', 'a[href*="/doi/epdf"]'],
  ['^https?://link\\.springer\\.com/(article|chapter|book)/', 'a[href*="/content/pdf/"]'],
  ['^https?://academic\\.oup\\.com/[^?#]*/article', 'a[href*="/article-pdf/"]'],
  ['^https?://www\\.sciencedirect\\.com/science/article/', 'a[href*="/pdfft"]'],
  ['^https?://www\\.jstor\\.org/stable/', 'a[href*="/stable/pdf/"]'],
  ['^https?://dialnet\\.unirioja\\.es/servlet/articulo', 'a[href*="/descarga/articulo/"]'],
];

/** Links that count anywhere, but not those of Google's, Google Scholar's and Bing's results. */
export const LINKS = ['a[href$=".pdf" i]', 'a[href*=".pdf?" i]'].map((link) => `${link}:not([data-clk]):not([data-ved]):not([ping]):not([h])`);

const SIZES = [16, 32, 48];

/** Qipu's icon with the arrow in its lower right corner. */
async function icon(): Promise<Record<string, ImageData>> {
  const sizes = SIZES.map(async (n) => {
    const image = await createImageBitmap(await (await fetch(chrome.runtime.getURL(`icons/${n}.png`))).blob());
    const g = new OffscreenCanvas(n, n).getContext('2d')!;
    g.drawImage(image, 0, 0, n, n);
    // Drawn on 16 × 16.
    g.scale(n / 16, n / 16);
    const shape = new Path2D('M11.3 8.7h2.4v3h2.1l-3.3 3.8-3.3-3.8h2.1z');
    g.lineJoin = 'round';
    g.lineWidth = 1.6;
    g.strokeStyle = PDF_ARROW.edge;
    g.stroke(shape);
    g.fillStyle = PDF_ARROW.fill;
    g.fill(shape);
    return [n, g.getImageData(0, 0, n, n)] as const;
  });
  return Object.fromEntries(await Promise.all(sizes));
}

/** Tells the browser the signs. It remembers them; said again at each start in case it didn't. */
export async function watchForPdfs(): Promise<void> {
  const { onPageChanged, PageStateMatcher, SetIcon } = chrome.declarativeContent;
  const at = (urlMatches: string) => ({ pageUrl: { urlMatches } });
  const conditions = [...ADDRESSES.map(at), ...PAIRS.map(([address, link]) => ({ ...at(address), css: [link] })), ...LINKS.map((link) => ({ css: [link] }))].map((c) => new PageStateMatcher(c));
  const rules = [{ conditions, actions: [new SetIcon({ imageData: await icon() })] }];
  await new Promise<void>((done) => onPageChanged.removeRules(undefined, () => done()));
  await new Promise<void>((done, fail) => onPageChanged.addRules(rules, () => (chrome.runtime.lastError ? fail(new Error(chrome.runtime.lastError.message)) : done())));
}
