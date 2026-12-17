import { describe, expect, it } from 'vitest';
import { linkPointsSomewhere, trimPlaces } from './readingPlace';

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
