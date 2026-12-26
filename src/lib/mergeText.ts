// A note that changed in the database while it was being written here (another device's changes
// arrived, or another tab saved it): both are put together, so nothing typed is lost.

export interface TextChange {
  from: number;
  to: number;
  insert: string;
}

/** The one stretch where two texts differ. */
export function textChange(before: string, after: string): TextChange | null {
  if (before === after) return null;
  const shortest = Math.min(before.length, after.length);
  let from = 0;
  while (from < shortest && before[from] === after[from]) from++;
  let end = 0;
  while (end < shortest - from && before[before.length - 1 - end] === after[after.length - 1 - end]) end++;
  return { from, to: before.length - end, insert: after.slice(from, after.length - end) };
}

/**
 * What was typed here since `base`, on top of the text there is now. Where both changed the same
 * place, the other's stays and what was typed here follows it.
 */
export function mergeTyped(base: string, mine: string, theirs: string): string {
  if (mine === theirs || mine === base) return theirs;
  if (theirs === base) return mine;
  const [a, b] = [textChange(base, mine)!, textChange(base, theirs)!];
  const apply = (text: string, c: TextChange) => text.slice(0, c.from) + c.insert + text.slice(c.to);
  // Apart (not even touching): the later place first, so the earlier one doesn't move.
  if (a.to < b.from) return apply(apply(base, b), a);
  if (b.to < a.from) return apply(apply(base, a), b);
  const [from, to] = [Math.min(a.from, b.from), Math.max(a.to, b.to)];
  const kept = base.slice(from, b.from) + b.insert + base.slice(b.to, to);
  if (!a.insert || kept.includes(a.insert)) return base.slice(0, from) + kept + base.slice(to);
  const gap = kept && !/\s$/.test(kept) && !/^\s/.test(a.insert) ? '\n' : '';
  return base.slice(0, from) + kept + gap + a.insert + base.slice(to);
}
