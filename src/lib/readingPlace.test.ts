import { afterEach, describe, expect, it, vi } from 'vitest';
import { lastRead, linkPointsSomewhere, saveReadingPlace, trimPlaces } from './readingPlace';

describe('trimPlaces', () => {
  it('keeps everything under the limit', () => {
    const places = { a: { at: 3, when: 1 }, b: { at: 0.5, when: 2 } };
    expect(trimPlaces(places, 5)).toBe(places);
  });
  it('forgets the texts opened longest ago', () => {
    const places = { a: { at: 3, when: 1 }, b: { at: 0.5, when: 3 }, c: { at: 7, when: 2 } };
    expect(Object.keys(trimPlaces(places, 2)).sort()).toEqual(['b', 'c']);
  });
});

describe('linkPointsSomewhere', () => {
  it('sees a highlight, a searched word or a page', () => {
    expect(linkPointsSomewhere('?a=123')).toBe(true);
    expect(linkPointsSomewhere('?q=reciprocity&p=4')).toBe(true);
    expect(linkPointsSomewhere('?p=81')).toBe(true);
  });
  it('is false for a plain address', () => {
    expect(linkPointsSomewhere('')).toBe(false);
    expect(linkPointsSomewhere('?a=')).toBe(false);
  });
});

describe('lastRead', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });
  it('gives the texts read on this device, the latest first', () => {
    const kept = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) });
    vi.useFakeTimers();
    expect(lastRead()).toEqual([]);
    vi.setSystemTime(1000);
    saveReadingPlace('a', 3);
    vi.setSystemTime(2000);
    saveReadingPlace('b', 81);
    expect(lastRead()).toEqual([
      { id: 'b', at: 81 },
      { id: 'a', at: 3 },
    ]);
  });
});
