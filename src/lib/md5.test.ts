import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { md5Bytes, md5File } from './md5';

const text = (s: string) => new TextEncoder().encode(s);
const node = (b: Uint8Array) => createHash('md5').update(b).digest('hex');

describe('md5', () => {
  it('matches the standard examples', () => {
    expect(md5Bytes(text(''))).toBe('d41d8cd98f00b204e9800998ecf8427e');
    expect(md5Bytes(text('abc'))).toBe('900150983cd24fb0d6963f7d28e17f72');
    expect(md5Bytes(text('The quick brown fox jumps over the lazy dog'))).toBe('9e107d9d372bb6826bd81d3542a419d6');
  });

  it('matches Node for every length around the block edges', () => {
    for (let n = 0; n < 200; n++) {
      const b = Uint8Array.from({ length: n }, (_, i) => (i * 31 + n) & 0xff);
      expect(md5Bytes(b)).toBe(node(b));
    }
  });

  it('reads a large file in slices with the same result', async () => {
    const b = Uint8Array.from({ length: 9 * 1024 * 1024 + 13 }, (_, i) => (i * 7) & 0xff);
    expect(await md5File(new Blob([b]))).toBe(node(b));
  });
});
