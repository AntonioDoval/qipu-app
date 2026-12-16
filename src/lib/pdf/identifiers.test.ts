import { describe, expect, it } from 'vitest';
import { findDois, findIsbns } from './identifiers';

describe('findDois', () => {
  it('finds DOIs in text, links and with trailing punctuation', () => {
    const text = 'Published as doi:10.1086/318444. See also https://doi.org/10.1215/00141801-2009-001), and 10.1086/318444 again.';
    expect(findDois(text)).toEqual(['10.1086/318444', '10.1215/00141801-2009-001']);
  });
  it('joins a DOI broken across two lines by a hyphen', () => {
    expect(findDois('DOI 10.1111/j.1548-\n1425.2009.01148.x')).toEqual(['10.1111/j.1548-1425.2009.01148.x']);
  });
  it('ignores numbers that are not DOIs', () => {
    expect(findDois('Volume 10.2 (1999), pages 10-20')).toEqual([]);
  });
});

describe('findIsbns', () => {
  it('accepts valid ISBN-13 and ISBN-10, with hyphens or spaces', () => {
    expect(findIsbns('ISBN 978-0-520-07603-7 (paper)')).toEqual(['9780520076037']);
    expect(findIsbns('ISBN-10: 0-306-40615-2')).toEqual(['0306406152']);
    expect(findIsbns('ISBN 978 84 9759 456 1')).toEqual(['9788497594561']);
  });
  it('rejects look-alikes whose check digit is wrong (page numbers, phone numbers)', () => {
    expect(findIsbns('ISBN 978-0-520-07603-8')).toEqual([]);
    expect(findIsbns('Tel. 0-226-50235-5, pp. 1234567890')).toEqual([]);
  });
});
