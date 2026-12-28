// The extension's background: keeps what was saved until Qipu confirms it, finds Qipu's tab (or opens
// one behind the page being read) and hands it over. The browser stops this script whenever it is
// idle, so everything that matters is in chrome.storage, never only in a variable.

import { C } from '@/lib/tokens';
import { itemHref } from '@/lib/itemHref';
import type { Answers, Ask, Capture, Outcome } from '@/lib/extension/protocol';
import { LOCALE, OUTCOMES, WAITING, type News, type Outcomes, type Replies, type Request } from './messages';
import { LIBRARY, SITE } from './site';

const OPENED = 'openedTab';
const HELLO_MS = 1_500;
const OUTCOMES_KEPT = 20;

const read = async <T>(key: string, fallback: T): Promise<T> => ((await chrome.storage.local.get(key))[key] as T | undefined) ?? fallback;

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

const waitingNow = () => read<Capture[]>(WAITING, []);

const changeWaiting = (change: (list: Capture[]) => Capture[]) =>
  storing(async () => {
    const list = change(await waitingNow());
    await chrome.storage.local.set({ [WAITING]: list });
    await showCount(list.length);
  });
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
    if (!(await waitingNow()).length) return;
    const tab = await readyTab();
    if (tab === null) return openBehind();
    for (const capture of await waitingNow()) {
      let outcome: Outcome;
      try {
        outcome = await ask(tab, { do: 'save', capture });
      } catch {
        return; // the tab was closed or reloaded: it is still waiting, for the next time
      }
      const outcomes = await read<Outcomes>(OUTCOMES, []);
      await chrome.storage.local.set({ [OUTCOMES]: [...outcomes.filter(([id]) => id !== capture.id), [capture.id, outcome]].slice(-OUTCOMES_KEPT) });
      if (outcome.state === 'failed' && outcome.retry) continue;
      await changeWaiting((list) => list.filter((c) => c.id !== capture.id));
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

// ── What the window asks ─────────────────────────────────────────────────────

async function answer(r: Request): Promise<Replies[Request['do']]> {
  switch (r.do) {
    case 'context': {
      const tab = await readyTab();
      return tab === null ? null : ask(tab, { do: 'context', keys: r.keys });
    }
    case 'save':
      await changeWaiting((list) => [...list.filter((c) => c.id !== r.capture.id), r.capture]);
      void deliver();
      return null;
    case 'undo': {
      const tab = await readyTab();
      if (tab === null) throw new Error('closed');
      return ask(tab, r);
    }
    case 'open': {
      const tab = await readyTab();
      if (tab === null) await chrome.tabs.create({ url: SITE + itemHref(r.itemId) });
      else {
        await ask(tab, r);
        await show(await chrome.tabs.get(tab));
      }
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

chrome.runtime.onMessage.addListener((message: Request | News, sender, reply) => {
  if (sender.id !== chrome.runtime.id) return;
  if ('news' in message) {
    // Only from Qipu's own page.
    if (sender.origin !== SITE) return;
    if ('erased' in message.news) void storing(async () => {
      await chrome.storage.local.clear();
      await showCount(0);
    });
    else void chrome.storage.local.set({ [LOCALE]: message.news.locale }).then(deliver);
    return;
  }
  // The rest is asked by the extension's own window, never by a page.
  if (sender.tab && !sender.url?.startsWith(chrome.runtime.getURL(''))) return;
  answer(message).then(
    (value) => reply({ ok: true, value }),
    (e: unknown) => reply({ ok: false, error: e instanceof Error ? e.message : String(e) }),
  );
  return true; // the reply comes later
});

chrome.runtime.onStartup.addListener(() => void waitingNow().then((list) => showCount(list.length)));
