// The extension's background: keeps what was saved until Qipu confirms it, finds Qipu's tab (or opens
// one behind the page being read) and hands it over. The browser stops this script whenever it is
// idle, so everything that matters is in chrome.storage, never only in a variable.

import { C } from '@/lib/tokens';
import { itemHref } from '@/lib/itemHref';
import { findKnown, fingerprints } from '@/lib/extension/known';
import type { Answers, Ask, Outcome } from '@/lib/extension/protocol';
import { detailsOf } from './hit';
import { learn, withTrash, type Kept, type Waiting } from './marks';
import { CLOSED, LOCALE, OUTCOMES, readKept, readOutcomes, type News, type Replies, type Request } from './messages';
import { LIBRARY, SITE } from './site';
import { isScholarList } from './sites/scholar';

const OPENED = 'openedTab';
const HELLO_MS = 1_500;
const OUTCOMES_KEPT = 20;

/** Runs what it is given one after another. */
function queue() {
  let last: Promise<unknown> = Promise.resolve();
  return <T>(work: () => Promise<T>): Promise<T> => {
    const next = last.then(work, work);
    last = next.catch(() => undefined);
    return next;
  };
}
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
async function ask<A extends Ask>(tabId: number, a: A, within?: number): Promise<Answers[A['do']]> {
  const send = () => chrome.tabs.sendMessage(tabId, { ask: a, within });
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
    if (!(await readKept()).waiting.length) return;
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
          return outcome.retry ? {} : { waiting: kept.waiting.filter((x) => x.id !== w.id) };
        },
        async () => ({ [OUTCOMES]: [...(await readOutcomes()).filter(([id]) => id !== w.id), [w.id, outcome]].slice(-OUTCOMES_KEPT) }),
      );
    }
  });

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

// ── What the window and the buttons ask ──────────────────────────────────────

async function openTab(): Promise<number> {
  const tab = await readyTab();
  if (tab === null) throw new Error(CLOSED);
  return tab;
}

async function answer(r: Request): Promise<Replies[Request['do']]> {
  switch (r.do) {
    case 'context': {
      const tab = await readyTab();
      if (tab !== null) {
        const library = await ask(tab, { do: 'context', keys: r.keys });
        return { same: library.same, library };
      }
      const known = findKnown((await readKept()).known, fingerprints(r.keys));
      return { same: known ? { itemId: known.id, title: r.keys.title, inTrash: known.trash } : null, library: null };
    }
    case 'save':
      await keep(r.capture);
      void deliver();
      return null;
    case 'capture': {
      const { check, ...found } = await detailsOf(r.hit);
      await keep({ id: r.id, ...found, projectIds: [], tags: [], anyway: false, from: r.keys, check });
      const open = (await readyTab()) !== null;
      void deliver();
      return { title: found.title, open };
    }
    case 'retry':
      void deliver();
      return null;
    case 'undo':
      await ask(await openTab(), r);
      await change(({ known }) => ({ known: withTrash(known, r.itemId, true) }));
      return null;
    case 'restore':
      await ask(await openTab(), r);
      await change(({ known }) => ({ known: withTrash(known, r.itemId, false) }));
      return null;
    case 'arrange':
      return ask(await openTab(), r);
    case 'open': {
      const tab = await readyTab();
      if (tab === null) await chrome.tabs.create({ url: SITE + itemHref(r.itemId) });
      else {
        await ask(tab, r);
        await show(await chrome.tabs.get(tab));
      }
      // Now they see its details.
      await change(({ check }) => (check.includes(r.itemId) ? { check: check.filter((x) => x !== r.itemId) } : {}));
      return null;
    }
    case 'show': {
      const [tab] = await qipuTabs();
      if (tab) await show(tab);
      else await chrome.tabs.create({ url: LIBRARY });
      return null;
    }
  }
}

/** Who may ask: the extension's own window, and its buttons on the lists it knows (which only hand over a result). */
function mayAsk(sender: chrome.runtime.MessageSender, r: Request): boolean {
  if (!sender.tab || sender.url?.startsWith(chrome.runtime.getURL(''))) return true;
  return r.do !== 'save' && !!sender.url && isScholarList(sender.url);
}

function hear({ news }: News): void {
  if ('erased' in news)
    void storing(async () => {
      await chrome.storage.local.clear();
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
  if (!mayAsk(sender, message)) return;
  answer(message).then(
    (value) => reply({ ok: true, value }),
    (e: unknown) => reply({ ok: false, error: e instanceof Error ? e.message : String(e) }),
  );
  return true; // the reply comes later
});

chrome.runtime.onStartup.addListener(() => void readKept().then(({ waiting }) => showCount(waiting.length)));
// Just installed or updated: Qipu's open tabs get the script, and say what the library has.
chrome.runtime.onInstalled.addListener(() => void readyTab());
