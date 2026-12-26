import { describe, expect, it } from 'vitest';
import { itemHref } from '@/lib/itemHref';
import { cardFor } from './NavigationProvider';

describe('the opening card', () => {
  const titles: Record<string, string> = { abc: 'Mauss 1925' };
  const titleOf = (id: string) => titles[id];

  it('names the item being opened', () => {
    expect(cardFor(itemHref('abc', { page: 3 }), titleOf)).toEqual({ doing: 'opening', title: 'Mauss 1925' });
  });

  it('opens an item it does not know yet without a title', () => {
    expect(cardFor(itemHref('new'), titleOf)).toEqual({ doing: 'opening', title: undefined });
  });

  it('says when the library is opening', () => {
    expect(cardFor('/library', titleOf)).toEqual({ doing: 'openingLibrary' });
  });

  it('shows nothing for other pages', () => {
    expect(cardFor('/guide', titleOf)).toBeNull();
  });
});
