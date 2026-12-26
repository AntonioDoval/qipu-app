'use client';

// The tour for new people and their Getting started list (decided 2026-12-23): what they have seen,
// read from their account when Qipu opens, and what is on screen now. The welcome card opens by
// itself once per person; Settings → Help and suggestions opens the tour and the list again.

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { getData } from '@/data';
import { useLibrary } from '@/components/library/LibraryProvider';
import { useLibraryUI } from '@/components/library/LibraryUIProvider';
import { useNavigation } from '@/components/shell/NavigationProvider';
import { useShell } from '@/components/shell/ShellProvider';
import { firstName } from '@/components/shell/SettingsButton';
import { joinSteps, STEPS, stepsInLibrary, TOUR_STOPS, type Onboarding, type Step, type Tip } from '@/lib/onboarding';
import { Tour } from './Tour';
import { itemHref } from '@/lib/itemHref';

/** What is on screen: the welcome card, one of the tour's cards (its number), or where to add the first text. */
export type OnScreen = 'welcome' | 'firstText' | number | null;

interface OnboardingState {
  onScreen: OnScreen;
  /** For the welcome card; empty when unknown. */
  name: string;
  /** Show the Getting started list in the sidebar. */
  listShown: boolean;
  done: Step[];
  /** The list was asked for in Settings: it stays, with its steps, even with all of them done. */
  reviewing: boolean;
  tipShown: (tip: Tip) => boolean;
  startTour: () => void;
  goToStop: (stop: number) => void;
  /** Close the tour or the welcome card; the list comes next. */
  endTour: () => void;
  closeFirstText: () => void;
  showList: () => void;
  hideList: () => void;
  /** Take the person to where a step is done. */
  goToStep: (step: Step) => void;
  /** They did a step that the library alone does not show. */
  markDone: (step: Step) => void;
  closeTip: (tip: Tip) => void;
}

/** The step each tip explains: once done, the tip has no more to say. */
const DONE_WITH: Record<Tip, Step> = { reader: 'highlight', note: 'cite' };

const OnboardingContext = createContext<OnboardingState | null>(null);

export function OnboardingProvider({ children }: { children: React.ReactNode }) {
  const { items, annotations, status } = useLibrary();
  const { trash, resetAll } = useLibraryUI();
  const nav = useNavigation();
  const { narrow, panelOpen, setSidebar, setPanel } = useShell();

  // null: not known (still loading, or the account could not be reached). Then nothing shows.
  const [seen, setSeen] = useState<Onboarding | null>(null);
  const [name, setName] = useState('');
  const [at, setAt] = useState<OnScreen>(null);
  const [reviewing, setReviewing] = useState(false);
  // A tip asked for with its step in the list: `again` when the step was already done.
  const [askedTip, setAskedTip] = useState<{ tip: Tip; again: boolean } | null>(null);

  const latest = useRef<Onboarding | null>(null);
  const saving = useRef<Promise<void>>(Promise.resolve());

  useEffect(() => {
    let live = true;
    Promise.all([getData().getOnboarding(), getData().getProfile().catch(() => null)])
      .then(([state, profile]) => {
        if (!live) return;
        latest.current = state;
        setName(profile ? firstName(profile) : '');
        setSeen(state);
      })
      .catch((e: unknown) => console.warn('Qipu could not read what you have seen of the tour:', e));
    return () => {
      live = false;
    };
  }, []);

  /** Change what they have seen, here at once and then in their account, one save at a time. */
  const update = useCallback((change: (state: Onboarding) => Onboarding) => {
    if (!latest.current) return;
    const next = change(latest.current);
    if (JSON.stringify(next) === JSON.stringify(latest.current)) return;
    latest.current = next;
    setSeen(next);
    saving.current = saving.current
      .then(() => getData().saveOnboarding(next))
      .catch((e: unknown) => console.warn('Qipu could not save what you have seen of the tour:', e));
  }, []);

  // Steps tick themselves: what the library shows as done counts, and stays done.
  const doneBefore = seen?.done;
  const done = useMemo(
    () => (doneBefore ? joinSteps(doneBefore, status === 'ready' ? stepsInLibrary(items, annotations, doneBefore) : []) : []),
    [doneBefore, status, items, annotations],
  );
  useEffect(() => {
    if (!doneBefore || done.length === doneBefore.length) return;
    const timer = setTimeout(() => update((s) => ({ ...s, done: joinSteps(s.done, done) })), 400);
    return () => clearTimeout(timer);
  }, [done, doneBefore, update]);

  const allDone = done.length === STEPS.length;
  const onScreen: OnScreen = at ?? (seen && !seen.tour && status === 'ready' ? 'welcome' : null);

  // The right panel as they had it, to leave it that way after the tour.
  const panelBefore = useRef<boolean | null>(null);

  const goToStop = useCallback(
    (stop: number) => {
      const target = TOUR_STOPS[stop];
      if (!target) return;
      if (narrow) {
        // Everything it points at is on the library's own screen.
        setSidebar(false);
        setAt(stop);
        return;
      }
      const inSidebar = target === 'sidebar' || target === 'settings';
      if (inSidebar) setSidebar(true);
      if (target === 'details') setPanel(true);
      setAt(stop);
    },
    [narrow, setSidebar, setPanel],
  );

  const toLibrary = useCallback(() => {
    if (trash) resetAll();
    nav.go('/library');
  }, [trash, resetAll, nav]);

  const startTour = useCallback(() => {
    if (!narrow) panelBefore.current ??= panelOpen;
    update((s) => ({ ...s, tour: true }));
    toLibrary();
    goToStop(0);
  }, [narrow, panelOpen, update, toLibrary, goToStop]);

  const endTour = useCallback(() => {
    if (panelBefore.current !== null) setPanel(panelBefore.current);
    panelBefore.current = null;
    setAt(null);
    // Someone who already does it all doesn't need the list.
    update((s) => ({ ...s, tour: true, list: s.list && !allDone }));
  }, [setPanel, update, allDone]);

  const closeFirstText = useCallback(() => setAt(null), []);

  const showList = useCallback(() => {
    setReviewing(true);
    setSidebar(true);
    update((s) => ({ ...s, tour: true, list: true }));
  }, [setSidebar, update]);

  const hideList = useCallback(() => {
    setReviewing(false);
    update((s) => ({ ...s, list: false }));
  }, [update]);

  const goToStep = useCallback(
    (step: Step) => {
      if (narrow) setSidebar(false);
      const pdf = items.find((i) => i.contentSource === 'drive_pdf' && i.hasTextLayer !== false);
      const highlight = annotations.findLast((a) => a.kind === 'highlight' && items.some((i) => i.id === a.itemId && i.contentSource === 'drive_pdf'));
      const note = items.find((i) => i.kind === 'note' && i.type === 'note');
      // Each step needs the one before: without a note to write in, go to the highlight, and so on.
      if (step === 'cite' && note) {
        setAskedTip({ tip: 'note', again: done.includes('cite') });
        nav.go(itemHref(note.id));
      } else if ((step === 'cite' || step === 'note') && highlight) {
        nav.go(itemHref(highlight.itemId, { annotation: highlight.id }));
      } else if (step !== 'text' && pdf) {
        setAskedTip({ tip: 'reader', again: done.includes('highlight') });
        nav.go(itemHref(pdf.id));
      } else {
        toLibrary();
        setAt('firstText');
      }
    },
    [items, annotations, done, nav, narrow, setSidebar, toLibrary],
  );

  const markDone = useCallback((step: Step) => update((s) => ({ ...s, done: joinSteps(s.done, [step]) })), [update]);

  const closeTip = useCallback(
    (tip: Tip) => {
      setAskedTip(null);
      update((s) => (s.tips.includes(tip) ? s : { ...s, tips: [...s.tips, tip] }));
    },
    [update],
  );

  const value = useMemo<OnboardingState>(() => {
    // A tip is for who has not done that yet, or who asked for it again in the list.
    const tipShown = (tip: Tip) => {
      if (!seen?.tour || onScreen !== null) return false;
      const asked = askedTip?.tip === tip ? askedTip : null;
      if (asked?.again) return true;
      return !done.includes(DONE_WITH[tip]) && (!!asked || !seen.tips.includes(tip));
    };
    return {
      onScreen,
      name,
      // Not during the tour: one thing at a time.
      listShown: !!seen?.tour && seen.list && (onScreen === null || onScreen === 'firstText'),
      done,
      reviewing,
      tipShown,
      startTour,
      goToStop,
      endTour,
      closeFirstText,
      showList,
      hideList,
      goToStep,
      markDone,
      closeTip,
    };
  }, [onScreen, name, seen, done, reviewing, askedTip, startTour, goToStop, endTour, closeFirstText, showList, hideList, goToStep, markDone, closeTip]);

  return (
    <OnboardingContext.Provider value={value}>
      {children}
      <Tour />
    </OnboardingContext.Provider>
  );
}

export function useOnboarding(): OnboardingState {
  const ctx = useContext(OnboardingContext);
  if (!ctx) throw new Error('useOnboarding must be used inside <OnboardingProvider>');
  return ctx;
}
