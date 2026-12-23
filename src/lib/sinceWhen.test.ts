import { describe, expect, it } from 'vitest';
import { fullDate, sinceWhen } from './format';

describe('since when something waits to reach Drive', () => {
  const now = new Date(2026, 11, 23, 18, 0);
  it('today, this week, and longer ago', () => {
    expect(sinceWhen(new Date(2026, 11, 23, 14, 20), 'es', now)).toBe('hoy, 14:20');
    expect(sinceWhen(new Date(2026, 11, 22, 14, 20), 'es', now)).toBe('martes, 14:20');
    expect(sinceWhen(new Date(2026, 11, 22, 14, 20), 'en', now)).toMatch(/^Tuesday, 2:20\sPM$/);
    const old = new Date(2026, 11, 10, 9, 5);
    expect(sinceWhen(old, 'pt', now)).toBe(fullDate(old, 'pt'));
  });
});
