// The extension's background: keeps what was saved until Qipu confirms it, finds Qipu's tab (or opens
// one behind the page being read) and hands it over. The browser stops this script whenever it is
// idle, so everything that matters is in chrome.storage, never only in a variable.

import { C } from '@/lib/tokens';
import { itemHref } from '@/lib/itemHref';
import { findKnown, fingerprints } from '@/lib/extension/known';
import type { Answers, Ask, Outcome, PdfOutcome } from '@/lib/extension/protocol';
import { queue } from '@/lib/queue';
import { watchForPdfs } from './arrow';
import { fetchPdf, readArticle, readHome } from './fetchPdf';
import { dropAllFiles, dropFile, getFile, putFile, tidyFiles } from './files';
import { detailsOf } from './hit';
import { aliasOf, learn, pdfDone, withTrash, type Kept, type PdfJob, type Waiting } from './marks';
import { CLOSED, LISTS, LOCALE, OUTCOMES, PDF_OUTCOMES, readKept, readOutcomes, readPdfOutcomes, type Lists, type News, type PdfPlan, type Replies, type Request, type ToBridge } from './messages';
import { hasPermission, mayFetch } from './permission';
import { LIBRARY, SITE } from './site';
import { isKnownList } from './sites/known';

const OPENED = 'openedTab';
const HELLO_MS = 1_500;
const OUTCOMES_KEPT = 20;

/** Changes to what is kept: two at once would lose one. Apart from delivering, which can take a while. */
const storing = queue();
const delivering = queue();

/** Changes what is kept (marks.ts); `also` is written at the same time. */
const change = (work: (kept: Kept) => Partial<Kept>, also: () => Promise<Record<string, unknown>> = async () => ({})) =>
  storing(async () => {
    const kept = await readKept();
    const changed = work(kept);
    await chrome.storage.local.set({ ...changed, ...(await also()) });
    if (changed.waiting) await showCount(changed.waiting.length);
  });
const keep = (w: Waiting) => change(({ waiting }) => ({ waiting: [...waiting.filter((x) => x.id !== w.id), w] }));

async function showCount(n: number): Promise<void> {
  await chrome.action.setBadgeBackgroundColor({ color: C.accent });
  await chrome.action.setBadgeTextColor({ color: C.paper });
  await chrome.action.setBadgeText({ text: n ? String(n) : '' });
}

// ── Talking to Qipu's tab ────────────────────────────────────────────────────

/** Asks one tab. The script on it may be missing: the extension was installed after the page opened. */
async function ask<A extends Ask>(tabId: number, a: A, within?: number, file?: string): Promise<Answers[A['do']]> {
  const send = () => chrome.tabs.sendMessage(tabId, { ask: a, within, file } satisfies ToBridge);
  let reply: { answer: Answers[A['do']] } | { error: string };
  try {
    reply = await send();
  } catch {
    await chrome.scripting.executeScript({ target: { tabId }, files: ['bridge.js'] });
    reply = await send();
  }
  if ('error' in reply) throw new Error(reply.error);
  return reply.answer;
}

const isApp = (url: string | undefined) => !!url && /^\/(library|item)\b/.test(new URL(url).pathname);

/** Qipu's tabs, the one looked at last first. */
async function qipuTabs(): Promise<chrome.tabs.Tab[]> {
  const tabs = await chrome.tabs.query({ url: `${SITE}/*` });
  return tabs.sort((a, b) => (b.lastAccessed ?? 0) - (a.lastAccessed ?? 0));
}

/** The tab where Qipu is signed in and its library loaded, if any. */
async function readyTab(): Promise<number | null> {
  for (const tab of await qipuTabs()) {
    if (tab.id === undefined || tab.discarded || !isApp(tab.url)) continue;
    try {
      const { locale } = await ask(tab.id, { do: 'hello' }, HELLO_MS);
      await chrome.storage.local.set({ [LOCALE]: locale });
      return tab.id;
    } catch {
      // Still loading, or an error page: the next one.
    }
  }
  return null;
}

/** Hands over everything that is waiting. Safe to call at any time: Qipu saves each capture once. */
const deliver = () =>
  delivering(async () => {
    const { waiting, pdfs } = await readKept();
    for (const job of pdfs) if (!job.got) void fetchJob(job); // left half done when the browser stopped this script
    if (!waiting.length && !pdfs.some((p) => p.got && p.itemId)) return;
    const tab = await readyTab();
    if (tab === null) return openBehind();
    for (const w of (await readKept()).waiting) {
      const capture: Waiting = { ...w };
      // The extension's own business.
      delete capture.from;
      delete capture.check;
      let outcome: Outcome;
      try {
        outcome = await ask(tab, { do: 'save', capture });
      } catch {
        return; // the tab was closed or reloaded: it is still waiting, for the next time
      }
      await change(
        (kept) => {
          if (outcome.state !== 'failed') return { ...learn(kept, w, outcome, fingerprints(capture)) };
          return outcome.retry ? {} : { waiting: kept.waiting.filter((x) => x.id !== w.id), pdfs: kept.pdfs.filter((x) => x.id !== w.id) };
        },
        async () => ({ [OUTCOMES]: [...(await readOutcomes()).filter(([id]) => id !== w.id), [w.id, outcome]].slice(-OUTCOMES_KEPT) }),
      );
    }
    for (const job of (await readKept()).pdfs) if (job.got && job.itemId) await handOver(tab, job, job.itemId);
  });

// ── PDFs ─────────────────────────────────────────────────────────────────────

const PART_BYTES = 6 * 1024 * 1024;
const ATTACH_MS = 10 * 60_000; // a scanned book, on a slow connection
const MOST_TRIES = 4;

/** The browser stops this script after half a minute without news; a large file takes longer. */
async function awake<T>(work: Promise<T>): Promise<T> {
  const timer = setInterval(() => void chrome.runtime.getPlatformInfo(), 20_000);
  try {
    return await work;
  } finally {
    clearInterval(timer);
  }
}

const base64 = (part: Blob) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve((r.result as string).split(',')[1] ?? '');
    r.onerror = () => reject(r.error);
    r.readAsDataURL(part);
  });

async function endPdf(job: PdfJob, outcome: PdfOutcome): Promise<void> {
  await change(
    (kept) => {
      const now = kept.pdfs.find((p) => p.id === job.id) ?? job;
      return pdfDone(kept, now, outcome, now.urls.map((url) => fingerprints({ type: '', title: '', csl: { URL: url } })).flat());
    },
    async () => ({ [PDF_OUTCOMES]: [...(await readPdfOutcomes()).filter(([id]) => id !== job.id), [job.id, outcome]].slice(-OUTCOMES_KEPT) }),
  );
  await dropFile(job.id);
}

/** Being fetched by this very script: another call for the same one does nothing. */
const fetching = new Set<string>();

/** `insist`: the person asked for this PDF, so the browser's permission may be asked for again. */
async function fetchJob(job: PdfJob, { tabId, insist = false }: { tabId?: number; insist?: boolean } = {}): Promise<void> {
  if (fetching.has(job.id)) return;
  fetching.add(job.id);
  try {
    if (job.tries >= MOST_TRIES) return await endPdf(job, { state: 'failed', why: 'site', error: '', url: job.urls[0] });
    await change(({ pdfs }) => ({ pdfs: pdfs.map((p) => (p.id === job.id ? { ...p, tries: p.tries + 1 } : p)) }));
    await awake(
      (async () => {
        const got = await fetchPdf(job.urls, () => mayFetch(insist), tabId);
        if (!('file' in got)) return endPdf(job, { state: 'failed', ...got });
        await putFile(job.id, got.file);
        await change(({ pdfs }) => ({ pdfs: pdfs.map((p) => (p.id === job.id ? { ...p, got: true } : p)) }));
      })(),
    );
  } catch (e) {
    await endPdf(job, { state: 'failed', why: 'error', error: e instanceof Error ? e.message : String(e) });
  } finally {
    fetching.delete(job.id);
  }
  void deliver();
}

/** Gives Qipu a PDF for its reference. If Qipu's tab closes meanwhile, it is still kept. */
async function handOver(tab: number, job: PdfJob, itemId: string): Promise<void> {
  const file = await getFile(job.id);
  if (!file) return endPdf(job, { state: 'failed', why: 'error', error: 'the browser did not keep the file' });
  try {
    const outcome = await awake(
      (async () => {
        for (let at = 0; at < file.size; at += PART_BYTES) {
          const part: ToBridge = { file: job.id, first: at === 0, part: await base64(file.slice(at, at + PART_BYTES)) };
          if (!(await chrome.tabs.sendMessage(tab, part))) throw new Error(CLOSED);
        }
        return ask(tab, { do: 'attach', itemId }, ATTACH_MS, job.id);
      })(),
    );
    // Without Drive it stays here, for the next time Qipu opens; the person is told now.
    if (outcome.state === 'failed' && outcome.why === 'drive')
      return await change(
        () => ({}),
        async () => ({ [PDF_OUTCOMES]: [...(await readPdfOutcomes()).filter(([id]) => id !== job.id), [job.id, outcome]].slice(-OUTCOMES_KEPT) }),
      );
    await endPdf(job, outcome);
  } catch {
    // Still kept.
  }
}

/** Starts a PDF. Written down first, so it is not lost if the browser closes. */
async function startPdf(id: string, plan: PdfPlan, itemId?: string): Promise<void> {
  const job: PdfJob = { id, itemId, urls: plan.urls, got: !!plan.file, tries: 0 };
  if (!job.got) fetching.add(id); // nobody else starts it between writing it down and fetching it
  await change(({ pdfs }) => ({ pdfs: [...pdfs.filter((p) => p.id !== id), job] }));
  fetching.delete(id);
  if (!job.got) void fetchJob(job, { tabId: plan.tabId, insist: !!itemId });
}

/** Opens Qipu in a tab behind the page being read, unless it is already on its way. */
async function openBehind(): Promise<void> {
  const tabs = await qipuTabs();
  // The browser put it to sleep to save memory: waking it up is enough.
  const asleep = tabs.find((t) => t.discarded && isApp(t.url));
  if (asleep?.id !== undefined) return void (await chrome.tabs.reload(asleep.id));
  if (tabs.some((t) => isApp(t.url) || isApp(t.pendingUrl))) return;
  // Opened before and now on the front page: it is waiting for the person to sign in.
  const opened = (await chrome.storage.session.get(OPENED))[OPENED] as number | undefined;
  if (tabs.some((t) => t.id === opened)) return;
  const tab = await chrome.tabs.create({ url: LIBRARY, active: false });
  await chrome.storage.session.set({ [OPENED]: tab.id });
}

async function show(tab: chrome.tabs.Tab): Promise<void> {
  await chrome.tabs.update(tab.id!, { active: true });
  await chrome.windows.update(tab.windowId, { focused: true });
}

/** How long Qipu may take to open. After that, it is probably asking the person to sign in. */
const OPENING_MS = 25_000;

// ── What the window and the buttons ask ──────────────────────────────────────

async function openTab(): Promise<number> {
  const tab = await readyTab();
  if (tab === null) throw new Error(CLOSED);
  return tab;
}

async function answer(r: Request, tab?: chrome.tabs.Tab): Promise<Replies[Request['do']]> {
  switch (r.do) {
    case 'context': {
      const qipu = await readyTab();
      const kept = await readKept();
      const keys = fingerprints(r.keys);
      const itemId = aliasOf(keys, kept.aliases);
      if (qipu !== null) {
        const library = await ask(qipu, { do: 'context', keys: r.keys, itemId });
        return { same: library.same, library };
      }
      const known = kept.known.find((k) => k.id === itemId) ?? findKnown(kept.known, keys);
      return { same: known ? { itemId: known.id, title: r.keys.title, inTrash: known.trash, hasPdf: known.pdf } : null, library: null };
    }
    case 'save':
      if (r.pdf) await startPdf(r.capture.id, r.pdf);
      await keep(r.capture);
      void deliver();
      return null;
    case 'capture': {
      // Where the person asked for the buttons, the site's own files can be fetched. Elsewhere, the
      // first time, asked before anything else: the article's page also gives better details.
      const here = !!tab && (await askedFor(tab));
      const may = here || (!!r.hit.url && (await awake(mayFetch(false))));
      const read = r.page ? async () => r.page! : may ? readArticle : undefined;
      const { check, pdfs = [], ...found } = await awake(detailsOf(r.hit, read));
      const urls = [...new Set([r.hit.pdf, ...pdfs].filter((u): u is string => !!u))];
      if (may && urls.length) await startPdf(r.id, { urls, tabId: tab?.id });
      await keep({ id: r.id, ...found, projectIds: [], tags: [], anyway: false, from: r.keys, check });
      const open = (await readyTab()) !== null;
      void deliver();
      return { title: found.title, open, urls: may ? [] : urls };
    }
    case 'addPdf':
      await startPdf(r.id, r.pdf, r.itemId);
      if (r.pdf.file) void deliver();
      return null;
    case 'openPdf': {
      const got = await awake(fetchPdf([r.url], r.sure ? () => mayFetch(true) : hasPermission, r.tabId));
      if ('file' in got) await putFile(r.id, got.file);
      return 'file' in got;
    }
    case 'readHome':
      return awake(readHome(r.url, r.tabId, hasPermission));
    case 'find': {
      let qipu = await readyTab();
      if (qipu === null) await openBehind();
      for (let waited = 0; qipu === null && waited < OPENING_MS; waited += 700) {
        await new Promise((resolve) => setTimeout(resolve, 700));
        qipu = await readyTab();
      }
      if (qipu === null) throw new Error(CLOSED);
      return ask(qipu, r);
    }
    case 'allow':
      return awake(mayFetch(true));
    case 'retry':
      void deliver();
      return null;
    case 'undo':
      await ask(await openTab(), r);
      await change(({ known, pdfs }) => ({ known: withTrash(known, r.itemId, true), pdfs: pdfs.filter((p) => p.itemId !== r.itemId) }));
      return null;
    case 'restore':
      await ask(await openTab(), r);
      await change(({ known }) => ({ known: withTrash(known, r.itemId, false) }));
      return null;
    case 'arrange':
      return ask(await openTab(), r);
    case 'open': {
      const qipu = await readyTab();
      if (qipu === null) await chrome.tabs.create({ url: SITE + itemHref(r.itemId) });
      else {
        await ask(qipu, r);
        await show(await chrome.tabs.get(qipu));
      }
      // Now they see its details.
      await change(({ check }) => (check.includes(r.itemId) ? { check: check.filter((x) => x !== r.itemId) } : {}));
      return null;
    }
    case 'show': {
      const [qipu] = await qipuTabs();
      if (qipu) await show(qipu);
      else await chrome.tabs.create({ url: LIBRARY });
      return null;
    }
  }
}

const ONLY_WINDOW: Request['do'][] = ['save', 'openPdf', 'readHome', 'find'];

/** The person asked for the buttons on this tab, and it is still on the same site. */
async function askedFor(tab: chrome.tabs.Tab): Promise<boolean> {
  const lists = ((await chrome.storage.session.get(LISTS))[LISTS] ?? {}) as Lists;
  return !!tab.url && lists[tab.id!] === new URL(tab.url).origin;
}

/** Who may ask: the extension's own window, and its buttons on a list (which only hand over a result). */
async function mayAsk(sender: chrome.runtime.MessageSender, r: Request): Promise<boolean> {
  if (!sender.tab || sender.url?.startsWith(chrome.runtime.getURL(''))) return true;
  if (ONLY_WINDOW.includes(r.do) || !sender.url) return false;
  return isKnownList(sender.url) || askedFor({ ...sender.tab, url: sender.url });
}

function hear({ news }: News): void {
  if ('erased' in news)
    void storing(async () => {
      await chrome.storage.local.clear();
      await dropAllFiles();
      await showCount(0);
    });
  else if ('known' in news) void change(({ check }) => ({ known: news.known, check: check.filter((id) => news.known.some((k) => k.id === id)) }));
  else void chrome.storage.local.set({ [LOCALE]: news.locale }).then(deliver);
}

chrome.runtime.onMessage.addListener((message: Request | News, sender, reply) => {
  if (sender.id !== chrome.runtime.id) return;
  if ('news' in message) {
    // Only from Qipu's own page.
    if (sender.origin === SITE) hear(message);
    return;
  }
  const work = mayAsk(sender, message).then((may) => {
    if (!may) throw new Error('not from here');
    // A page that belongs to the extension (the permission's window) has a tab, but isn't a list.
    return answer(message, sender.url?.startsWith('http') ? { ...sender.tab!, url: sender.url } : undefined);
  });
  work.then(
    (value) => reply({ ok: true, value }),
    (e: unknown) => reply({ ok: false, error: e instanceof Error ? e.message : String(e) }),
  );
  return true; // the reply comes later
});

chrome.runtime.onStartup.addListener(() => {
  void watchForPdfs();
  void readKept().then(async ({ waiting, pdfs }) => {
    await showCount(waiting.length);
    await tidyFiles(new Set(pdfs.map((p) => p.id)));
  });
});
// Just installed or updated: Qipu's open tabs get the script, and say what the library has.
chrome.runtime.onInstalled.addListener(() => {
  void readyTab();
  void watchForPdfs();
});
