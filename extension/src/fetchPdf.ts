// Getting an article's PDF, with the person's own access (their university's, for example). First from
// inside the page they are on, which needs no further permission; otherwise from the background, with
// the permission of permission.ts. No way around paywalls: when a site says no, it is no.

import { isPdf } from '@/lib/extension/isPdf';
import type { RawPage } from './grab';
import { readPage } from './pageDetails';

const PAGE_MS = 12_000;
const FILE_MS = 180_000;
const MOST_BYTES = 200 * 1024 * 1024;
const MOST_PAGE_BYTES = 5 * 1024 * 1024;

async function get(url: string, ms: number): Promise<{ url: string; type: string; body: Blob } | null> {
  try {
    const res = await fetch(url, { credentials: 'include', signal: AbortSignal.timeout(ms) });
    if (!res.ok || Number(res.headers.get('content-length')) > MOST_BYTES) return null;
    return { url: res.url || url, type: res.headers.get('content-type') ?? '', body: await res.blob() };
  } catch {
    return null; // offline, refused, too slow
  }
}

/** The page's text in its own alphabet: many older journals don't use UTF-8. */
async function textOf({ type, body }: { type: string; body: Blob }): Promise<string> {
  const bytes = await body.arrayBuffer();
  const start = new TextDecoder('latin1').decode(bytes.slice(0, 2048));
  const charset = /charset=["']?([\w-]+)/i.exec(type)?.[1] ?? /<meta[^>]+charset=["']?([\w-]+)/i.exec(start)?.[1] ?? 'utf-8';
  try {
    return new TextDecoder(charset).decode(bytes);
  } catch {
    return new TextDecoder().decode(bytes);
  }
}

/** Only a document can read a page, and the background is not one: offscreen.ts does it. */
let opening: Promise<void> | null = null;
async function parse(html: string, url: string): Promise<RawPage> {
  if (!(await chrome.offscreen.hasDocument()))
    await (opening ??= chrome.offscreen
      .createDocument({ url: 'offscreen.html', reasons: [chrome.offscreen.Reason.DOM_PARSER], justification: 'Reads the citation details in an article’s page.' })
      .finally(() => (opening = null)));
  return chrome.runtime.sendMessage({ parse: html, url });
}

async function pageFrom(got: { url: string; type: string; body: Blob }): Promise<RawPage | null> {
  if (!/html|xml/i.test(got.type) || got.body.size > MOST_PAGE_BYTES) return null;
  return parse(await textOf(got), got.url).catch(() => null);
}

/** An article's own page. */
export async function readArticle(url: string): Promise<RawPage | null> {
  const got = await get(url, PAGE_MS);
  return got && pageFrom(got);
}

/** The first of these addresses that gives a PDF. One that gives a page instead may say where its PDF is. */
export async function fetchPdf(urls: string[]): Promise<Blob | null> {
  const tried = new Set<string>();
  const next = [...urls];
  while (next.length && tried.size < 6) {
    const url = next.shift()!;
    if (tried.has(url)) continue;
    tried.add(url);
    const got = await get(url, FILE_MS);
    if (!got) continue;
    if (await isPdf(got.body)) return got.body;
    const page = await pageFrom(got);
    const there = page && readPage(page).pdf;
    if (there) next.unshift(there);
  }
  return null;
}

/** Runs inside the person's page: it can use nothing from outside itself. Only that same site's files. */
async function fetchHere(urls: string[], most: number): Promise<string | null> {
  for (const url of urls) {
    try {
      if (new URL(url).origin !== location.origin) continue;
      const res = await fetch(url, { signal: AbortSignal.timeout(180_000) });
      if (!res.ok || Number(res.headers.get('content-length')) > most) continue;
      const file = await res.blob();
      if (file.size > most || !(await file.slice(0, 1024).text()).includes('%PDF-')) continue;
      return await new Promise((resolve, reject) => {
        const r = new FileReader();
        r.onload = () => resolve(r.result as string);
        r.onerror = () => reject(r.error);
        r.readAsDataURL(file);
      });
    } catch {
      // The next one.
    }
  }
  return null;
}

/** From the tab where the person pressed the button. Larger files don't fit in what a page can answer. */
export async function pdfFromTab(tabId: number, urls: string[]): Promise<Blob | null> {
  try {
    const [run] = await chrome.scripting.executeScript({ target: { tabId }, func: fetchHere, args: [urls, 40 * 1024 * 1024] });
    return run?.result ? await (await fetch(run.result)).blob() : null;
  } catch {
    return null; // the tab was closed, or is one that can't be read
  }
}
