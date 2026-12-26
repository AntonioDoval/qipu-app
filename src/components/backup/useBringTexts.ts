'use client';

// Browser library, on a computer: the text of every PDF read on another device comes by itself, so
// searching inside PDFs covers them all. A phone has only that of the PDFs opened on it
// (docs/browser-data-plan.md, One library on every device, step 5).

import { useEffect, useRef, useState } from 'react';
import { useLibrary } from '@/components/library/LibraryProvider';
import { BROWSER_LIBRARY } from '@/lib/libraryMode';
import { bringsEveryText, bringTexts, textElsewhere } from '@/lib/pdf/bringText';

/** `ready`: the first look for what the other devices did has ended. */
export function useBringTexts(ready: boolean): void {
  const lib = useLibrary();
  const latest = useRef(lib);
  useEffect(() => {
    latest.current = lib;
  });
  const tried = useRef(new Set<string>());
  const running = useRef(false);
  const [round, setRound] = useState(0);
  const missing = ready && BROWSER_LIBRARY ? lib.items.filter(textElsewhere).length : 0;

  useEffect(() => {
    if (!missing || running.current || !bringsEveryText(navigator.userAgent, navigator.maxTouchPoints)) return;
    const wanted = () => latest.current.items.filter((i) => textElsewhere(i) && !tried.current.has(i.id));
    if (!wanted().length) return;
    running.current = true;
    let stopped = false;
    const work = () => bringTexts(wanted(), tried.current, (items) => items.forEach((i) => latest.current.upsertItem(i)), () => !navigator.onLine);
    // One tab at a time; the next one finds them here.
    void (navigator.locks ? navigator.locks.request('qipu-texts', work) : work())
      .catch(() => {
        // Drive is disconnected (the line about Drive says so): again when it is back, or on opening.
        stopped = true;
        tried.current.clear();
      })
      .finally(() => {
        running.current = false;
        if (!stopped) setRound((r) => r + 1); // some may have arrived meanwhile
      });
  }, [missing, round]);

  useEffect(() => {
    const back = () => {
      tried.current.clear();
      setRound((r) => r + 1);
    };
    window.addEventListener('online', back);
    return () => window.removeEventListener('online', back);
  }, []);
}
