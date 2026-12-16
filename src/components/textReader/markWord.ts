// Mark every place a word appears in a page of text (whole words; accents and capitals ignored)
// and scroll to the first one. Used when a pasted text is opened from a library search passage.
// Uses the browser's CSS highlights (nothing in the page is changed); where they aren't supported,
// it only scrolls. Returns a function that removes the marks.

import { foldText } from '@/lib/format';

const NAME = 'qipu-search';
const WORD = /[\p{L}\p{N}\p{M}]+/gu;

export function markWord(root: HTMLElement, word: string): () => void {
  const want = foldText(word);
  if (!want) return () => undefined;
  const ranges: Range[] = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = node.textContent ?? '';
    for (const m of text.matchAll(WORD)) {
      if (foldText(m[0]) !== want) continue;
      const r = document.createRange();
      r.setStart(node, m.index);
      r.setEnd(node, m.index + m[0].length);
      ranges.push(r);
    }
  }
  if (!ranges.length) return () => undefined;
  const target = ranges[0].startContainer.parentElement;
  target?.scrollIntoView({ block: 'center' });
  const registry = typeof CSS !== 'undefined' && 'highlights' in CSS ? CSS.highlights : null;
  if (!registry || typeof Highlight === 'undefined') return () => undefined;
  registry.set(NAME, new Highlight(...ranges));
  return () => registry.delete(NAME);
}
