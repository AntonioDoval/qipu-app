'use client';

// Moving between the library and an item waits on the server for a moment, and making a new note,
// canvas or matrix waits on saving first. Meanwhile a small card says what is opening or being made
// ("Opening… Mauss 1925"), so the screen never looks stuck. It shows only after a short wait, so
// quick moves don't flicker; once shown it stays a moment, so it doesn't blink; and it goes when the
// new page is on screen.
//
// Screens move with `go(href)` (in place of router.push). Making something: `start('creatingNote',
// title)`, then `go(…)` when it is made, or `stop()` if it failed. Clicks on links (<Link>) to the
// library or an item show the card too, without any code at the link.

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useLibrary } from '@/components/library/LibraryProvider';
import { Loader2 } from '@/components/ui/icons';

/** Wait this long before showing the card. */
const SHOW_AFTER = 300;
/** Once shown, keep it at least this long. */
const MIN_SHOWN = 400;
/** Close it after this long whatever happens (a move that never arrived). */
const GIVE_UP = 15_000;

export type Doing = 'opening' | 'openingLibrary' | 'creatingNote' | 'creatingCanvas' | 'creatingMatrix' | 'restoring';

interface Wait {
  doing: Doing;
  title?: string;
  /** The page it started on: the card goes once the page is another one. */
  from: string;
}

interface Navigation {
  /** Go to a page of the app, with the card while it loads. `title`: for an item just made, which the
   * library may not list yet. */
  go: (href: string, title?: string) => void;
  /** Show the card while something is made; follow with go() or stop(). */
  start: (doing: Doing, title?: string) => void;
  stop: () => void;
}

const NavigationContext = createContext<Navigation | null>(null);

/** The path alone: "/item/abc?a=1" → "/item/abc". */
export const pathOf = (href: string) => href.split(/[?#]/)[0];

/** What the card says for a page: the library, or an item with its title; null for other pages. */
export function cardFor(path: string, titleOf: (id: string) => string | undefined): Pick<Wait, 'doing' | 'title'> | null {
  if (path === '/library') return { doing: 'openingLibrary' };
  const id = /^\/item\/([^/]+)$/.exec(path)?.[1];
  if (!id) return null;
  return { doing: 'opening', title: titleOf(decodeURIComponent(id)) };
}

/** An item's title for the card ("Untitled note" for a note without one). */
export function useCardTitle() {
  const { itemById } = useLibrary();
  const tLib = useTranslations('library');
  return useCallback(
    (id: string) => {
      const item = itemById(id);
      return item ? item.title || (item.kind === 'note' ? tLib('untitledNote') : undefined) : undefined;
    },
    [itemById, tLib],
  );
}

export function NavigationProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const titleOf = useCardTitle();
  const [wait, setWait] = useState<Wait | null>(null);
  const [visible, setVisible] = useState(false);
  const shownAt = useRef(0);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  // Read by timers and listeners, which outlive a render.
  const here = useRef(pathname);
  useEffect(() => {
    here.current = pathname;
  }, [pathname]);

  const clear = useCallback(() => {
    clearTimeout(hideTimer.current);
    shownAt.current = 0;
    setVisible(false);
    setWait(null);
  }, []);

  /** Close the card, but not sooner than MIN_SHOWN after it appeared. */
  const stop = useCallback(() => {
    clearTimeout(hideTimer.current);
    const left = shownAt.current ? MIN_SHOWN - (Date.now() - shownAt.current) : 0;
    if (left > 0) hideTimer.current = setTimeout(clear, left);
    else clear();
  }, [clear]);

  const start = useCallback((doing: Doing, title?: string) => {
    clearTimeout(hideTimer.current);
    setWait({ doing, title, from: here.current });
  }, []);

  const waitFor = useCallback(
    (path: string): Wait | null => {
      const card = cardFor(path, titleOf);
      return card && { ...card, from: here.current };
    },
    [titleOf],
  );

  const go = useCallback(
    (href: string, title?: string) => {
      const path = pathOf(href);
      if (path === here.current) stop();
      else {
        clearTimeout(hideTimer.current);
        // Something being made keeps its own words ("Creating note…") until its page is on screen.
        setWait((w) => {
          if (w) return w;
          const next = waitFor(path);
          return next && title ? { ...next, title } : next;
        });
      }
      router.push(href);
    },
    [router, stop, waitFor],
  );

  // Links (<Link>) move by themselves: a click that one of them took over shows the card too.
  // On window, so it runs after React's own click handling (which marks the click as taken).
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (!e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const link = e.target instanceof Element ? e.target.closest('a[href]') : null;
      if (!(link instanceof HTMLAnchorElement) || (link.target && link.target !== '_self')) return;
      const url = new URL(link.href);
      if (url.origin !== window.location.origin || url.pathname === here.current) return;
      const next = waitFor(url.pathname);
      if (next) {
        clearTimeout(hideTimer.current);
        setWait(next);
      }
    };
    window.addEventListener('click', onClick);
    return () => window.removeEventListener('click', onClick);
  }, [waitFor]);

  // The card appears after SHOW_AFTER, unless the page has already changed.
  useEffect(() => {
    if (!wait) return;
    const show = setTimeout(() => {
      if (here.current !== wait.from) return;
      shownAt.current = Date.now();
      setVisible(true);
    }, SHOW_AFTER);
    const giveUp = setTimeout(clear, GIVE_UP);
    return () => {
      clearTimeout(show);
      clearTimeout(giveUp);
    };
  }, [wait, clear]);

  // The new page is on screen: close the card.
  useEffect(() => {
    if (!wait || pathname === wait.from) return;
    const done = setTimeout(stop, 0);
    return () => clearTimeout(done);
  }, [pathname, wait, stop]);

  const value = useMemo(() => ({ go, start, stop }), [go, start, stop]);
  return (
    <NavigationContext.Provider value={value}>
      {children}
      {visible && wait && (
        <div className="fixed inset-0 z-[98] flex items-start justify-center bg-scrim/20 px-4 pt-[30vh]">
          <WaitCard doing={wait.doing} title={wait.title} />
        </div>
      )}
    </NavigationContext.Provider>
  );
}

export function useNavigation(): Navigation {
  const nav = useContext(NavigationContext);
  if (!nav) throw new Error('useNavigation must be used inside NavigationProvider');
  return nav;
}

/** The card: "Opening… / the item's title", with a turning circle. Over the dimmed page while
 * something is made or the next page is asked for; in the page itself while it loads (PageLoading). */
export function WaitCard({ doing, title, className = '' }: { doing: Doing; title?: string; className?: string }) {
  const t = useTranslations('pending');
  return (
    <div
      role="status"
      aria-live="polite"
      className={`flex w-full max-w-[340px] items-center gap-3 rounded-xl border border-dust bg-paper px-5 py-4 shadow-2xl ${className}`}
    >
      <Loader2 size={20} className="shrink-0 animate-spin text-sage" />
      <div className="min-w-0">
        <p className="text-[13px] text-sage">{t(doing)}</p>
        {title && <p className="truncate font-display text-[16px]">{title}</p>}
      </div>
    </div>
  );
}
