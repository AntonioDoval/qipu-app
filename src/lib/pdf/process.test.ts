import { describe, expect, it } from 'vitest';
import { plainTextCopy } from './process';

describe('plainTextCopy', () => {
  it('keeps one block per page with a page marker', () => {
    expect(plainTextCopy('Ayni', ['first page ', '\nsecond'])).toBe('Ayni\n\n— p. 1 —\n\nfirst page\n\n— p. 2 —\n\nsecond\n');
  });
});
