// The "Jump to" box (⌘O / Ctrl+O): find an item by title, author or citekey and open it, or run
// one of a few actions, or show a project or tag in the library. The plain logic lives here; the
// box is components/shell/JumpBox.tsx.

import type { Item } from '@/data';
import { foldText } from './format';
import { quickMatch } from './libraryQuery';

/**
 * What the box offers besides items. Set `actions` or `places` to false to keep it to items only.
 *   actions: New note / matrix / canvas, Add a source / bibliography, Import, Settings, Trash
 *   places:  projects and tags (shown in the library)
 */
export const JUMP_SHOWS = { actions: true, places: true } as const;

/** ⌘O on a Mac, Ctrl+O elsewhere (by physical key, so it works on any keyboard layout). */
export function isJumpKey(e: Pick<KeyboardEvent, 'code' | 'metaKey' | 'ctrlKey' | 'altKey' | 'shiftKey'>): boolean {
  return e.code === 'KeyO' && (e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey;
}

/** How many recently opened items are remembered, and how many the empty box shows. */
export const RECENT_KEPT = 30;
export const RECENT_SHOWN = 8;

/** The recently opened list after opening `id`: it moves to the front, the oldest fall off. */
export function nextRecent(recent: string[], id: string): string[] {
  return [id, ...recent.filter((x) => x !== id)].slice(0, RECENT_KEPT);
}

/**
 * The items that match the words (the library's quick filter: title, authors, citekey, keywords,
 * no accents or capitals, every word must appear). A title that starts with the words comes
 * first, then one that contains them, then the rest; within each, recently opened first, then
 * the most recently changed.
 */
export function jumpItems(items: Item[], text: string, recent: string[], max = 40): Item[] {
  const words = foldText(text).trim();
  const rank = new Map(recent.map((id, i) => [id, i]));
  const score = (item: Item) => {
    const title = foldText(item.title);
    return title.startsWith(words) ? 0 : title.includes(words) ? 1 : 2;
  };
  return items
    .filter((item) => quickMatch(item, text))
    .map((item) => ({ item, score: score(item), recent: rank.get(item.id) ?? Infinity }))
    .sort((a, b) => a.score - b.score || a.recent - b.recent || b.item.updatedAt.localeCompare(a.item.updatedAt))
    .slice(0, max)
    .map((x) => x.item);
}

/** The recently opened items that still exist, newest first. */
export function recentItems(recent: string[], itemById: (id: string) => Item | undefined, max = RECENT_SHOWN): Item[] {
  const out: Item[] = [];
  for (const id of recent) {
    const item = itemById(id);
    if (item) out.push(item);
    if (out.length >= max) break;
  }
  return out;
}

/** Whether every typed word appears in a label (accents and capitals ignored). */
export function labelMatches(label: string, text: string): boolean {
  const words = foldText(text).split(/\s+/).filter(Boolean);
  if (words.length === 0) return false;
  const haystack = foldText(label);
  return words.every((w) => haystack.includes(w));
}
