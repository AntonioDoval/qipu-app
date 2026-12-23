import { describe, expect, it } from 'vitest';
import { around, placeCallout, placeOnPhone, within } from './callout';

const view = { width: 1280, height: 800 };
const card = { width: 330, height: 190 };

describe('placeCallout', () => {
  it('goes under a button at the right edge, inside the window, with the arrow at the button', () => {
    const place = placeCallout({ left: 1190, top: 50, width: 65, height: 30 }, card, view, ['bottom', 'left']);
    expect(place).toMatchObject({ left: 1280 - 330 - 12, top: 94, arrow: { edge: 'top' } });
    expect(place.left + place.arrow!.at).toBeCloseTo(1190 + 32.5);
  });

  it('stays inside the window next to the bottom of the sidebar', () => {
    const place = placeCallout({ left: 0, top: 720, width: 268, height: 80 }, card, view, ['right', 'top']);
    expect(place).toMatchObject({ left: 282, top: 800 - 190 - 12, arrow: { edge: 'left' } });
    expect(place.top + place.arrow!.at).toBeCloseTo(760);
  });

  it('takes the next side when the first has no room', () => {
    expect(placeCallout({ left: 400, top: 700, width: 60, height: 40 }, card, view, ['bottom', 'top']).arrow?.edge).toBe('bottom');
  });

  it('has no arrow when nothing fits or there is no target', () => {
    const everything = { left: 0, top: 0, width: 1280, height: 800 };
    for (const target of [null, everything]) {
      const place = placeCallout(target, card, view, ['bottom', 'right']);
      expect(place.arrow).toBeNull();
      expect(place.top + card.height).toBeLessThan(800);
    }
  });
});

describe('placeOnPhone', () => {
  const phone = { width: 390, height: 800 };
  const wide = { width: 366, height: 200 };
  it('sits at the bottom, or right above what it points at when that is down there', () => {
    expect(placeOnPhone({ left: 300, top: 60, width: 60, height: 30 }, wide, phone).top).toBe(588);
    expect(placeOnPhone({ left: 0, top: 720, width: 280, height: 80 }, wide, phone).top).toBe(720 - 200 - 24);
    // No room above it: at the top.
    expect(placeOnPhone({ left: 0, top: 420, width: 390, height: 380 }, { width: 366, height: 400 }, phone).top).toBe(12);
  });
});

describe('boxes', () => {
  it('joins several and cuts to what is seen', () => {
    const a = { left: 0, top: 0, width: 10, height: 10 };
    const b = { left: 20, top: 5, width: 10, height: 20 };
    expect(around([a, b])).toEqual({ left: 0, top: 0, width: 30, height: 25 });
    expect(around([])).toBeNull();
    expect(within(b, { left: 0, top: 0, width: 25, height: 10 })).toEqual({ left: 20, top: 5, width: 5, height: 5 });
    expect(within(a, b)).toBeNull();
  });
});
