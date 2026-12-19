import { describe, expect, it } from 'vitest';
import { cardFor, pathOf } from './NavigationProvider';

describe('the opening card', () => {
  const titles: Record<string, string> = { abc: 'Mauss 1925' };
  const titleOf = (id: string) => titles[id];

  it('names the item being opened', () => {
    expect(cardFor('/item/abc', titleOf)).toEqual({ doing: 'opening', title: 'Mauss 1925' });
  });

  it('opens an item it does not know yet without a title', () => {
    expect(cardFor('/item/new', titleOf)).toEqual({ doing: 'opening', title: undefined });
  });

  it('says when the library is opening', () => {
    expect(cardFor('/library', titleOf)).toEqual({ doing: 'openingLibrary' });
  });

  it('shows nothing for other pages', () => {
    expect(cardFor('/guide', titleOf)).toBeNull();
    expect(cardFor('/item/abc/extra', titleOf)).toBeNull();
  });

  it('compares pages without their search part', () => {
    expect(pathOf('/item/abc?a=1')).toBe('/item/abc');
    expect(pathOf('/library#x')).toBe('/library');
  });
});
