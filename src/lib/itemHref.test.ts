import { describe, expect, it } from 'vitest';
import { itemHref, itemIdOf, screenOf } from './itemHref';

describe('the address of an item', () => {
  it('is read back as the same item, wherever it points inside it', () => {
    for (const at of [{}, { annotation: 'x1' }, { word: 'don & kula', page: 81 }]) expect(itemIdOf(itemHref('abc', at))).toBe('abc');
  });

  it('carries the highlight, the word and the page', () => {
    const params = (href: string) => new URL(href, 'https://qipu.test').searchParams;
    expect(params(itemHref('abc', { annotation: 'x1' })).get('a')).toBe('x1');
    const p = params(itemHref('abc', { word: 'don & kula', page: 81 }));
    expect([p.get('q'), p.get('p')]).toEqual(['don & kula', '81']);
  });

  it('is no item in the library and other pages', () => {
    for (const href of ['/library', '/library?id=abc', '/', '/guide#item', '/item', '/item?id=', '/items?id=abc']) expect(itemIdOf(href)).toBeNull();
  });

  it('is the same screen at another highlight, and another screen for another item', () => {
    expect(screenOf(itemHref('abc', { annotation: 'x1' }))).toBe(itemHref('abc'));
    expect(screenOf(itemHref('abc'))).not.toBe(screenOf(itemHref('def')));
    expect(screenOf('/library#x')).toBe('/library');
  });
});
