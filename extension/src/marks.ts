// What each + Qipu button says (docs/ui-spec.md §11, *The + Qipu button*), from what the extension
// keeps. It works the same with Qipu closed.

import { findByKeys, findKnown, type Known } from '@/lib/extension/known';
import type { Capture, PdfOutcome } from '@/lib/extension/protocol';

export type Mark = 'add' | 'saving' | 'saved' | 'nopdf' | 'check' | 'trash' | 'wait';

/** A capture Qipu has not confirmed. From a list: the result's own fingerprints, and whether its details need a look. */
export type Waiting = Capture & { from?: string[]; check?: boolean };

/** A list's result and the item it is: the list may write its title in another way. */
export type Alias = [itemId: string, from: string[]];

/** A PDF on its way: fetched, kept (files.ts, by its `id`), and handed over once the reference is in Qipu. */
export interface PdfJob {
  /** The capture's number, or its own when the reference was already there. */
  id: string;
  /** Known once Qipu has the reference. */
  itemId?: string;
  urls: string[];
  got: boolean;
  tries: number;
}

export interface Kept {
  waiting: Waiting[];
  /** What the library has, as Qipu last said. */
  known: Known[];
  aliases: Alias[];
  /** Items whose details nobody has looked at. */
  check: string[];
  pdfs: PdfJob[];
}
export const NOTHING: Kept = { waiting: [], known: [], aliases: [], check: [], pdfs: [] };

/** The result by its link or, without one, by its title and year. */
export const aliasKeys = (keys: string[]) => {
  const link = keys.filter((k) => k.startsWith('l:'));
  return link.length ? link : keys;
};

/** `coming`: its PDF is on its way. */
export function markOf(keys: string[], kept: Kept): { mark: Mark; item?: Known; waiting?: Waiting; coming?: boolean } {
  const waiting = kept.waiting.find((w) => w.from && findByKeys([w.from], (x) => x, aliasKeys(keys)));
  if (waiting) return { mark: 'wait', waiting };
  const [alias] = findByKeys(kept.aliases, ([, from]) => from, aliasKeys(keys)) ?? [];
  const item = kept.known.find((k) => k.id === alias) ?? findKnown(kept.known, keys);
  if (!item) return { mark: 'add' };
  if (item.trash) return { mark: 'trash', item };
  const coming = !item.pdf && kept.pdfs.some((p) => p.itemId === item.id);
  if (kept.check.includes(item.id)) return { mark: 'check', item, coming };
  return { mark: item.pdf ? 'saved' : 'nopdf', item, coming };
}

const MOST_ALIASES = 3_000;
const MOST_CHECKS = 1_000;

/** Qipu saved this capture, or already had it. */
export function learn(kept: Kept, w: Waiting, outcome: { state: 'saved'; itemId: string } | { state: 'already'; itemId: string; inTrash: boolean; hasPdf: boolean }, keys: string[]): Kept {
  const id = outcome.itemId;
  const isNew = outcome.state === 'saved' && !kept.known.some((k) => k.id === id);
  return {
    waiting: kept.waiting.filter((x) => x.id !== w.id),
    known: isNew ? [...kept.known, { id, pdf: false, trash: false, keys }] : kept.known,
    aliases: w.from ? [...kept.aliases.filter(([, from]) => from.join() !== aliasKeys(w.from!).join()), [id, aliasKeys(w.from)] as Alias].slice(-MOST_ALIASES) : kept.aliases,
    check: w.check && outcome.state === 'saved' ? [...kept.check.filter((x) => x !== id), id].slice(-MOST_CHECKS) : kept.check,
    // One that was already there and has its PDF, or is in the trash, doesn't take another.
    pdfs: outcome.state === 'already' && (outcome.inTrash || outcome.hasPdf) ? kept.pdfs.filter((p) => p.id !== w.id) : kept.pdfs.map((p) => (p.id === w.id ? { ...p, itemId: id } : p)),
  };
}

/** What became of a PDF. The addresses that gave none are remembered, for when the person opens one of them. */
export function pdfDone(kept: Kept, job: PdfJob, outcome: PdfOutcome, addressKeys: string[]): Partial<Kept> {
  const pdfs = kept.pdfs.filter((p) => p.id !== job.id);
  const { itemId } = job;
  if (!itemId) return { pdfs };
  if (outcome.state === 'attached')
    return { pdfs, known: kept.known.map((k) => (k.id === itemId ? { ...k, pdf: true } : k)), check: outcome.other ? [...kept.check.filter((x) => x !== itemId), itemId] : kept.check };
  return { pdfs, aliases: [...kept.aliases, ...addressKeys.map((k): Alias => [itemId, [k]])].slice(-MOST_ALIASES) };
}

/** The item these keys were last known to be, by its address. */
export const aliasOf = (keys: string[], aliases: Alias[]): string | undefined => {
  const links = keys.filter((k) => k.startsWith('l:'));
  return aliases.findLast(([, from]) => from.some((k) => links.includes(k)))?.[0];
};

/** Sent to the trash, or taken out of it. (Qipu's next list says the same.) */
export const withTrash = (known: Known[], itemId: string, trash: boolean): Known[] => known.map((k) => (k.id === itemId ? { ...k, trash } : k));
