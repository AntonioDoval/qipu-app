// The tour for new people and the "Getting started" list: what is remembered about them, and which
// steps the library itself already shows as done. The screens are in components/onboarding.

import type { Annotation, Item } from '@/data/types';
import { citedKeys, parseCitations } from './pandocCite';

/** The tour's five cards, in order; each points at the part of the screen with that name (data-tour). */
export const TOUR_STOPS = ['add', 'search', 'sidebar', 'details', 'settings'] as const;
export type TourStop = (typeof TOUR_STOPS)[number];

/** The Getting started list. */
export const STEPS = ['text', 'highlight', 'note', 'cite'] as const;
export type Step = (typeof STEPS)[number];

/** Small cards shown the first time a PDF or a note is open. */
export const TIPS = ['reader', 'note'] as const;
export type Tip = (typeof TIPS)[number];

/** Kept in the person's account, so it is the same on every computer. It says nothing of the research. */
export interface Onboarding {
  /** The welcome card was answered: it does not open by itself again. */
  tour: boolean;
  /** The Getting started list is in the sidebar. */
  list: boolean;
  done: Step[];
  /** Tips already read. */
  tips: Tip[];
}

/** Someone who has seen nothing yet. */
export const FIRST_VISIT: Onboarding = { tour: false, list: true, done: [], tips: [] };

const known = <T extends string>(all: readonly T[], value: unknown): T[] => (Array.isArray(value) ? all.filter((x) => value.includes(x)) : []);

/** Reads what the account keeps; anything missing or unknown counts as not seen. */
export function readOnboarding(value: unknown): Onboarding {
  if (!value || typeof value !== 'object') return FIRST_VISIT;
  const v = value as Record<string, unknown>;
  return { tour: v.tour === true, list: v.list !== false, done: known(STEPS, v.done), tips: known(TIPS, v.tips) };
}

/** The steps of both lists, in the list's order. */
export const joinSteps = (a: readonly Step[], b: readonly Step[]): Step[] => STEPS.filter((s) => a.includes(s) || b.includes(s));

/**
 * The steps the library shows as done, leaving out the ones already known. A note made from a
 * highlight starts with its work's citation, so citing by oneself only counts here from the second
 * work on (the editor also reports it when a citation is picked with @).
 */
export function stepsInLibrary(
  items: Pick<Item, 'kind' | 'type' | 'body'>[],
  annotations: Pick<Annotation, 'kind'>[],
  already: readonly Step[] = [],
): Step[] {
  const missing = (s: Step) => !already.includes(s);
  const found = new Set<Step>();
  if (missing('text') && items.some((i) => i.kind !== 'note')) found.add('text');
  if (missing('highlight') && annotations.some((a) => a.kind === 'highlight')) found.add('highlight');
  if (missing('note') || missing('cite')) {
    for (const { kind, type, body } of items) {
      if (kind !== 'note' || type !== 'note' || !body?.includes('@')) continue;
      if (missing('note') && quotesAPassage(body)) found.add('note');
      if (missing('cite') && citedKeys(body).length > 1) found.add('cite');
    }
  }
  return STEPS.filter((s) => found.has(s));
}

/** "[@mauss1925, p. 17]": a citation with its place, as a note made from a highlight has. */
const quotesAPassage = (body: string) => parseCitations(body).some((c) => c.mode === 'paren' && c.items.some((i) => i.suffix));
