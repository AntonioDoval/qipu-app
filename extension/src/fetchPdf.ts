// Getting an article's PDF, with the person's own access (their university's, for example). First from
// inside the page they are on, which needs no further permission; otherwise from the background, with
// the permission of permission.ts. No way around paywalls: when a site says no, it is no.

import { isPdf } from '@/lib/extension/isPdf';
import type { RawPage } from './grab';
import { fromDspace, homeOf, scieloHome } from './homePage';
import { readPage } from './pageDetails';

const PAGE_MS = 12_000;
const FILE_MS = 180_000;
const MOST_BYTES = 200 * 1024 * 1024;
const MOST_PAGE_BYTES = 5 * 1024 * 1024;

/** What an address gave. `status` 0: nothing at all. */
interface Got {
  url: string;
  status: number;
  type: string;
  body: Blob;
  error?: string;
}
const nothing = (url: string, e: unknown): Got => ({ url, status: 0, type: '', body: new Blob(), error: e instanceof Error ? e.message : String(e) });
const isFine = (got: Got) => got.status >= 200 && got.status < 300;

async function get(url: string, ms: number): Promise<Got> {
  try {
    const res = await fetch(url, { credentials: 'include', signal: AbortSignal.timeout(ms) });
    if (Number(res.headers.get('content-length')) > MOST_BYTES) return nothing(url, 'too large');
    return { url: res.url || url, status: res.status, type: res.headers.get('content-type') ?? '', body: await res.blob() };
  } catch (e) {
    return nothing(url, e); // offline, refused, too slow
  }
}

/** The page's text in its own alphabet: many older journals don't use UTF-8. */
async function textOf({ type, body }: Got): Promise<string> {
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

async function pageFrom(got: Got): Promise<RawPage | null> {
  if (!/html|xml/i.test(got.type) || got.body.size > MOST_PAGE_BYTES) return null;
  return parse(await textOf(got), got.url).catch(() => null);
}

/** An article's own page. */
export async function readArticle(url: string): Promise<RawPage | null> {
  const got = await get(url, PAGE_MS);
  return isFine(got) ? pageFrom(got) : null;
}

/** Runs inside the person's page: it can use nothing from outside itself. */
async function fetchHere(url: string, most: number): Promise<{ url: string; status: number; type: string; data: string } | null> {
  // Many sites write their own addresses with "http:" or without "www.": from their page, it is the same site.
  const there = new URL(url);
  const plain = (host: string) => host.replace(/^www\./, '');
  if (plain(there.host) !== plain(location.host)) return null;
  try {
    const res = await fetch(location.origin + there.pathname + there.search, { signal: AbortSignal.timeout(180_000) });
    if (Number(res.headers.get('content-length')) > most) return null;
    const body = await res.blob();
    if (body.size > most) return null;
    const data = await new Promise<string>((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(r.result as string);
      r.onerror = () => reject(r.error);
      r.readAsDataURL(body);
    });
    return { url: res.url, status: res.status, type: res.headers.get('content-type') ?? '', data };
  } catch {
    return null;
  }
}

/**
 * From the tab where the person pressed the button: as if the page itself asked, so sites that answer
 * only their own visitors (CLACSO's repository, for example) may give it. Larger files don't fit in what a page can say.
 */
async function getFromTab(tabId: number, url: string): Promise<Got | null> {
  try {
    const [run] = await chrome.scripting.executeScript({ target: { tabId }, func: fetchHere, args: [url, 40 * 1024 * 1024] });
    const r = run?.result;
    return r ? { url: r.url || url, status: r.status, type: r.type, body: await (await fetch(r.data)).blob() } : null;
  } catch {
    return null; // the tab was closed, or is one that can't be read
  }
}

/** "journal.org: 403", for the person to know, and to tell us. */
const answerOf = (got: Got) => `${new URL(got.url).host}: ${got.error ?? (isFine(got) ? got.type.split(';')[0] || '?' : got.status)}`;

/**
 * The first of these addresses that gives a PDF. One that gives a page instead (many journals show
 * their PDFs inside one) says where its PDF is. `may`: asks for the browser's permission, only when
 * the tab is not enough.
 */
export async function fetchPdf(urls: string[], may: () => Promise<boolean>, tabId?: number): Promise<{ file: Blob } | { why: 'site' | 'permission'; error: string; url?: string }> {
  const tried = new Set<string>();
  const next = [...urls];
  let allowed: boolean | null = null;
  let error = '';
  while (next.length && tried.size < 8) {
    const url = next.shift()!;
    if (tried.has(url) || !/^https?:/.test(url)) continue;
    tried.add(url);
    let got = tabId === undefined ? null : await getFromTab(tabId, url);
    if (!got || !isFine(got)) {
      allowed ??= await may();
      if (allowed) got = await get(url, FILE_MS);
    }
    if (!got) continue;
    if (isFine(got)) {
      if (await isPdf(got.body)) return { file: got.body };
      const page = await pageFrom(got);
      if (page) next.unshift(...readPage(page).pdfs.filter((u) => !tried.has(u)));
    }
    error ||= answerOf(got);
  }
  return { why: allowed === false ? 'permission' : 'site', error, url: urls[0] };
}

/** The article's own page, from the address of its PDF, open in this tab. `may`: without asking. */
export async function readHome(pdf: string, tabId: number, may: () => Promise<boolean>): Promise<RawPage | null> {
  const read = async (url: string) => {
    const got = await getFromTab(tabId, url);
    return (!got || !isFine(got)) && (await may()) ? get(url, PAGE_MS) : got;
  };
  const home = homeOf(pdf) ?? (await scieloHome(pdf, async (url) => (await (await read(url))?.body.text()) ?? ''));
  if (!home) return null;
  const got = await read(home);
  if (!got || !isFine(got)) return null;
  if (!/json/i.test(got.type)) return pageFrom(got);
  try {
    return fromDspace(JSON.parse(await got.body.text()), new URL(home).origin);
  } catch {
    return null;
  }
}
