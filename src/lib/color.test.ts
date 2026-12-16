import { describe, expect, it } from 'vitest';
import { contrastRatio, readableOn } from './color';
import { C, TAG_COLORS } from './tokens';

describe('readableOn', () => {
  it('dark text on light colors, white on dark ones', () => {
    expect(readableOn('#e3cfa4')).toBe(C.ink);
    expect(readableOn('#4a5b78')).toBe(C.surface);
    expect(readableOn('#ffffff')).toBe(C.ink);
  });
  it('every tag color has readable text (contrast ≥ 4.5)', () => {
    for (const { hex } of TAG_COLORS) expect(contrastRatio(hex, readableOn(hex)), hex).toBeGreaterThanOrEqual(4.5);
  });
});
