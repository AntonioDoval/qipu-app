// "Add the PDF to an item you have": the references to choose from, in the extension's window.
// Bibliography only: nothing about interviews, fieldnotes or other sources leaves Qipu.

import type { Item } from '@/data/types';
import { authorsShort, foldText } from '@/lib/format';
import { overlap } from '@/lib/lookup';
import type { CaptureKeys, FoundItem } from './protocol';

const MOST = 8;

const plain = (i: Item): FoundItem => ({ itemId: i.id, title: i.title, by: [authorsShort(i.csl), i.year].filter(Boolean).join(', '), hasFile: !!i.drive });
const newest = (a: Item, b: Item) => b.createdAt.localeCompare(a.createdAt);

/** Everything the person typed, in any order. With nothing typed: what it may be, then the last ones added without a PDF. */
export function findItems(items: Item[], text: string, what: CaptureKeys | null): FoundItem[] {
  const mine = items.filter((i) => i.kind === 'bibliography' && !i.deletedAt);
  const typed = foldText(text).split(/\s+/).filter(Boolean);
  if (typed.length) {
    const names = (i: Item) => [...(i.csl.author ?? []), ...(i.csl.editor ?? [])].map((n) => n.family ?? n.literal ?? '').join(' ');
    return mine
      .filter((i) => {
        const all = foldText(`${i.title} ${names(i)} ${i.year ?? ''} ${i.citekey ?? ''}`);
        return typed.every((w) => all.includes(w));
      })
      .sort((a, b) => Number(!!a.drive) - Number(!!b.drive) || newest(a, b))
      .slice(0, MOST)
      .map(plain);
  }
  const like = (i: Item) => (what?.title ? Math.max(overlap(i.title, what.title), overlap(what.title, i.title)) : 0);
  const free = mine.filter((i) => !i.drive).map((i) => ({ i, like: like(i) }));
  const likely = free.filter((x) => x.like >= 0.6).sort((a, b) => b.like - a.like);
  const rest = free.filter((x) => x.like < 0.6).sort((a, b) => newest(a.i, b.i));
  return [...likely, ...rest].slice(0, 5).map(({ i }) => plain(i));
}
