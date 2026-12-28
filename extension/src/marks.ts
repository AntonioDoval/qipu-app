// What each + Qipu button says (docs/ui-spec.md §11, *The + Qipu button*), from what the extension
// keeps. It works the same with Qipu closed.

import { findByKeys, findKnown, type Known } from '@/lib/extension/known';
import type { Capture } from '@/lib/extension/protocol';

export type Mark = 'add' | 'saving' | 'saved' | 'nopdf' | 'check' | 'trash' | 'wait';

/** A capture Qipu has not confirmed. From a list: the result's own fingerprints, and whether its details need a look. */
export type Waiting = Capture & { from?: string[]; check?: boolean };

/** A list's result and the item it is: the list may write its title in another way. */
export type Alias = [itemId: string, from: string[]];

export interface Kept {
  waiting: Waiting[];
  /** What the library has, as Qipu last said. */
  known: Known[];
  aliases: Alias[];
  /** Items whose details nobody has looked at. */
  check: string[];
}
export const NOTHING: Kept = { waiting: [], known: [], aliases: [], check: [] };

/** The result by its link or, without one, by its title and year. */
export const aliasKeys = (keys: string[]) => {
  const link = keys.filter((k) => k.startsWith('l:'));
  return link.length ? link : keys;
};

export function markOf(keys: string[], kept: Kept): { mark: Mark; item?: Known; waiting?: Waiting } {
  const waiting = kept.waiting.find((w) => w.from && findByKeys([w.from], (x) => x, aliasKeys(keys)));
  if (waiting) return { mark: 'wait', waiting };
  const [alias] = findByKeys(kept.aliases, ([, from]) => from, aliasKeys(keys)) ?? [];
  const item = kept.known.find((k) => k.id === alias) ?? findKnown(kept.known, keys);
  if (!item) return { mark: 'add' };
  if (item.trash) return { mark: 'trash', item };
  if (kept.check.includes(item.id)) return { mark: 'check', item };
  return { mark: item.pdf ? 'saved' : 'nopdf', item };
}

const MOST_ALIASES = 3_000;
const MOST_CHECKS = 1_000;

/** Qipu saved this capture, or already had it. */
export function learn(kept: Kept, w: Waiting, outcome: { state: 'saved' | 'already'; itemId: string }, keys: string[]): Kept {
  const id = outcome.itemId;
  const isNew = outcome.state === 'saved' && !kept.known.some((k) => k.id === id);
  return {
    waiting: kept.waiting.filter((x) => x.id !== w.id),
    known: isNew ? [...kept.known, { id, pdf: false, trash: false, keys }] : kept.known,
    aliases: w.from ? [...kept.aliases.filter(([, from]) => from.join() !== aliasKeys(w.from!).join()), [id, aliasKeys(w.from)] as Alias].slice(-MOST_ALIASES) : kept.aliases,
    check: w.check && outcome.state === 'saved' ? [...kept.check.filter((x) => x !== id), id].slice(-MOST_CHECKS) : kept.check,
  };
}

/** Sent to the trash, or taken out of it. (Qipu's next list says the same.) */
export const withTrash = (known: Known[], itemId: string, trash: boolean): Known[] => known.map((k) => (k.id === itemId ? { ...k, trash } : k));
