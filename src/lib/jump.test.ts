import { describe, expect, it } from 'vitest';
import type { Item } from '@/data/types';
import { isJumpKey, jumpItems, labelMatches, nextRecent, recentItems, RECENT_KEPT } from './jump';

const item = (id: string, title: string, creatorsText = '', updatedAt = '2026-01-01T00:00:00Z'): Item =>
  ({ id, kind: 'bibliography', type: 'book', title, creatorsText, citekey: null, csl: {}, metadata: {}, updatedAt }) as unknown as Item;

const key = (code: string, mods: Partial<Record<'metaKey' | 'ctrlKey' | 'altKey' | 'shiftKey', boolean>>) => ({
  code,
  metaKey: false,
  ctrlKey: false,
  altKey: false,
  shiftKey: false,
  ...mods,
});

describe('isJumpKey', () => {
  it('⌘O on a Mac, Ctrl+O elsewhere', () => {
    expect(isJumpKey(key('KeyO', { metaKey: true }))).toBe(true);
    expect(isJumpKey(key('KeyO', { ctrlKey: true }))).toBe(true);
  });
  it('leaves other keys alone (⌘K link, ⌘⌥O, ⌘⇧O)', () => {
    expect(isJumpKey(key('KeyK', { metaKey: true }))).toBe(false);
    expect(isJumpKey(key('KeyO', { metaKey: true, altKey: true }))).toBe(false);
    expect(isJumpKey(key('KeyO', { metaKey: true, shiftKey: true }))).toBe(false);
    expect(isJumpKey(key('KeyO', {}))).toBe(false);
  });
});

describe('nextRecent', () => {
  it('moves the opened item to the front, once', () => {
    expect(nextRecent(['a', 'b', 'c'], 'b')).toEqual(['b', 'a', 'c']);
    expect(nextRecent([], 'a')).toEqual(['a']);
  });
  it('keeps at most RECENT_KEPT', () => {
    const many = Array.from({ length: RECENT_KEPT }, (_, i) => `i${i}`);
    expect(nextRecent(many, 'new')).toHaveLength(RECENT_KEPT);
    expect(nextRecent(many, 'new')[0]).toBe('new');
  });
});

describe('recentItems', () => {
  it('skips items that are gone and stops at the limit', () => {
    const byId = new Map([item('a', 'A'), item('c', 'C'), item('d', 'D')].map((i) => [i.id, i]));
    expect(recentItems(['a', 'b', 'c', 'd'], (id) => byId.get(id), 2).map((i) => i.id)).toEqual(['a', 'c']);
  });
});

describe('jumpItems', () => {
  const items = [
    item('1', 'Ensayo sobre el don', 'Mauss', '2026-01-01T00:00:00Z'),
    item('2', 'The Gift of Death', 'Derrida', '2026-03-01T00:00:00Z'),
    item('3', 'Argonauts of the Western Pacific', 'Malinowski', '2026-02-01T00:00:00Z'),
    item('4', 'Notas: el don en Huancayo', '', '2026-04-01T00:00:00Z'),
  ];
  it('matches title and author, ignoring accents and capitals', () => {
    expect(jumpItems(items, 'MALINÓWSKI', []).map((i) => i.id)).toEqual(['3']);
    expect(jumpItems(items, 'don', []).map((i) => i.id).sort()).toEqual(['1', '4']);
  });
  it('puts titles that start with the words first, then recently opened', () => {
    expect(jumpItems(items, 'the', []).map((i) => i.id)).toEqual(['2', '3']);
    expect(jumpItems(items, 'don', ['1']).map((i) => i.id)).toEqual(['1', '4']);
    expect(jumpItems(items, 'don', []).map((i) => i.id)).toEqual(['4', '1']);
  });
});

describe('labelMatches', () => {
  it('needs every word, and at least one', () => {
    expect(labelMatches('Nueva matriz', 'matr')).toBe(true);
    expect(labelMatches('Nueva matriz', 'nueva lienzo')).toBe(false);
    expect(labelMatches('Nueva matriz', '  ')).toBe(false);
  });
});
