'use client';

// Qipu's end of the browser extension (docs/ui-spec.md §11, *Browser extension*): answers what the
// extension's script on this page asks, once the library has loaded. Shows nothing. What arrives was
// read on somebody else's page, so it is cleaned first (lib/extension/protocol.ts).

import { useEffect, useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { getData, type Item } from '@/data';
import { useLibrary } from '@/components/library/LibraryProvider';
import { useNavigation } from '@/components/shell/NavigationProvider';
import { itemHref } from '@/lib/itemHref';
import { cleanCapture, cleanKeys, isToQipu, words, type Answers, type Ask } from '@/lib/extension/protocol';
import { attachCaptured } from '@/lib/extension/attachPdf';
import { findItems } from '@/lib/extension/find';
import { knownList } from '@/lib/extension/known';
import { arrange, findSame, projectNames, receive, sameAs, type Saved } from '@/lib/extension/receive';
import { tellExtension } from '@/lib/extension/tell';
import { queue } from '@/lib/queue';

/** [capture, item] of the last ones saved: only their numbers. */
const SAVED_KEY = 'qipu.captures';
const KEPT = 200;

function readSaved(): [string, string][] {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(SAVED_KEY) ?? '[]');
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

const saved: Saved = {
  get: (captureId) => readSaved().find(([c]) => c === captureId)?.[1],
  has: (itemId) => readSaved().some(([, i]) => i === itemId),
  set: (captureId, itemId) => {
    try {
      localStorage.setItem(SAVED_KEY, JSON.stringify([...readSaved(), [captureId, itemId]].slice(-KEPT)));
    } catch {
      // Storage off: a capture sent twice is still caught as "already in your library".
    }
  },
};

export function ExtensionBridge() {
  const lib = useLibrary();
  const nav = useNavigation();
  const locale = useLocale();
  const textFolderName = useTranslations('storage')('textFolder');
  const ready = lib.status === 'ready';
  /** An extension is installed, and wants to know what the library has. */
  const [followed, setFollowed] = useState(0);
  const sent = useRef('');
  /** The trash, and the library's items when it was read. */
  const trash = useRef<{ of: string; items: Item[] }>({ of: '-', items: [] });
  const now = useRef({ lib, nav, locale, textFolderName });
  useEffect(() => {
    now.current = { lib, nav, locale, textFolderName };
  });

  useEffect(() => {
    if (!ready) return;

    // One at a time: two captures of the same work, one after the other, see each other.
    const inTurn = queue();
    const attaching = queue();

    const answer = async (ask: Ask): Promise<Answers[Ask['do']]> => {
      const { lib, nav, locale, textFolderName } = now.current;
      const data = getData();
      switch (ask.do) {
        case 'hello':
          return { locale };
        case 'context': {
          const keys = cleanKeys(ask.keys);
          const trash = keys ? await data.listItems({ trash: true }) : [];
          const believed = ask.itemId ? lib.itemById(ask.itemId) : undefined;
          return { same: believed ? sameAs(believed, false) : keys && findSame(lib.items, trash, keys), projects: projectNames(lib.projects), tags: lib.tags.map((t) => t.path).sort() };
        }
        case 'find':
          return findItems(lib.items, String(ask.text).slice(0, 200), ask.keys && cleanKeys(ask.keys));
        case 'save': {
          const capture = cleanCapture(ask.capture);
          if (!capture) return { state: 'failed', error: 'Qipu did not understand what the extension sent.', retry: false };
          try {
            const { outcome, item } = await lib.track(inTurn(() => receive(data, saved, capture)));
            if (item) {
              lib.upsertItem(item);
              if (capture.projectIds.length) void lib.reloadProjects();
              if (capture.tags.length) void lib.reloadTags();
            }
            return outcome;
          } catch (e) {
            return { state: 'failed', error: e instanceof Error ? e.message : String(e), retry: true };
          }
        }
        case 'attach':
          if (!(ask.pdf instanceof ArrayBuffer)) return { state: 'failed', why: 'error', error: 'the file did not arrive' };
          // One at a time too: large books, and the same one handed over twice.
          return lib.track(attaching(() => attachCaptured(data, ask.itemId, ask.pdf!, textFolderName, lib.upsertItem)));
        case 'undo':
          // Only what the extension itself saved: nothing else can be sent to the trash from outside.
          if (!saved.has(ask.itemId)) throw new Error('This item was not saved by the extension.');
          await lib.track(data.trashItems([ask.itemId]));
          lib.dropItems([ask.itemId]);
          return null;
        case 'arrange':
          if (!saved.has(ask.itemId)) throw new Error('This item was not saved by the extension.');
          await lib.track(arrange(data, ask.itemId, { projectIds: words(ask.projectIds), tags: words(ask.tags) }));
          void lib.reloadProjects();
          void lib.reloadTags();
          return null;
        case 'follow':
          // Asked again: it may have forgotten what it had.
          sent.current = '';
          trash.current.of = '-';
          setFollowed((n) => n + 1);
          return null;
        case 'restore':
          trash.current.of = '-';
          await data.restoreItems([ask.itemId]);
          await lib.reload();
          return null;
        case 'open':
          if (ask.restore) {
            await data.restoreItems([ask.itemId]);
            await lib.reload();
          }
          nav.go(itemHref(ask.itemId));
          return null;
      }
    };

    const onMessage = (e: MessageEvent<unknown>) => {
      if (e.source !== window || e.origin !== window.location.origin || !isToQipu(e.data)) return;
      const { n, ask } = e.data;
      answer(ask).then(
        (a) => tellExtension({ from: 'qipu', n, answer: a }),
        (err: unknown) => tellExtension({ from: 'qipu', n, error: err instanceof Error ? err.message : String(err) }),
      );
    };
    window.addEventListener('message', onMessage);
    tellExtension({ from: 'qipu', ready: true, locale: now.current.locale });
    return () => window.removeEventListener('message', onMessage);
  }, [ready]);

  // The list for the ✓: sent a moment after the library changes, and only when it says something new.
  const { items } = lib;
  useEffect(() => {
    if (!ready || !followed) return;
    let alive = true;
    const timer = setTimeout(async () => {
      try {
        // Something can only have gone in or out of the trash if the library's items are others.
        const ids = items.map((i) => i.id).sort().join();
        if (trash.current.of !== ids) trash.current = { of: ids, items: await getData().listItems({ trash: true }) };
        if (!alive) return;
        const known = knownList(items, trash.current.items);
        const text = JSON.stringify(known);
        if (text === sent.current) return;
        sent.current = text;
        tellExtension({ from: 'qipu', known });
      } catch (e) {
        console.error('Qipu: the browser extension could not be told what the library has.', e);
      }
    }, 600);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [ready, followed, items]);

  return null;
}
