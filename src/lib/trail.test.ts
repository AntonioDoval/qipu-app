import { describe, expect, it } from 'vitest';
import { nextTrail } from './trail';

describe('nextTrail', () => {
  it('adds each item opened and clears on other pages', () => {
    let t = nextTrail([], 'note', false);
    t = nextTrail(t, 'paper', false);
    t = nextTrail(t, 'note2', false);
    expect(t).toEqual(['note', 'paper', 'note2']);
    expect(nextTrail(t, null, false)).toEqual([]);
  });

  it('does not repeat the item already open', () => {
    expect(nextTrail(['a', 'b'], 'b', false)).toEqual(['a', 'b']);
  });

  it('a step back removes the last step', () => {
    expect(nextTrail(['a', 'b', 'c'], 'b', true)).toEqual(['a', 'b']);
  });

  it('opening an earlier item again by a link is a new step', () => {
    expect(nextTrail(['a', 'b'], 'a', false)).toEqual(['a', 'b', 'a']);
  });

  it('a jump back further cuts the record to there; one not in it is added', () => {
    expect(nextTrail(['a', 'b', 'c', 'd'], 'b', true)).toEqual(['a', 'b']);
    expect(nextTrail(['a', 'b'], 'x', true)).toEqual(['a', 'b', 'x']);
  });
});
