import { describe, expect, it } from 'vitest';
import { linkKey, sameLink } from './links';

describe('linkKey', () => {
  it('leaves out the scheme, www., a final slash, the default port and the place on the page', () => {
    expect(linkKey('https://www.Example.org/a/?b=2#top')).toBe('example.org/a?b=2');
    expect(linkKey('http://example.org:80/')).toBe('example.org');
    expect(linkKey('example.org/a')).toBe('example.org/a');
    expect(linkKey('//example.org/a')).toBe('example.org/a');
  });

  it('leaves out tracking parameters and sorts the others', () => {
    expect(linkKey('https://example.org/p?utm_source=x&UTM_Medium=y&fbclid=1&gclid=2&z=1&a=2')).toBe('example.org/p?a=2&z=1');
    expect(linkKey('https://example.org/p?fbclid=1')).toBe('example.org/p');
  });

  it('keeps the path’s capitals, other ports and route-like hashes', () => {
    expect(linkKey('https://example.org/Page')).toBe('example.org/Page');
    expect(linkKey('https://example.org:8080/a')).toBe('example.org:8080/a');
    expect(linkKey('https://example.org/#/about/')).toBe('example.org#/about');
  });

  it('is null for anything that is not a web address', () => {
    expect(linkKey('')).toBeNull();
    expect(linkKey('hello')).toBeNull();
    expect(linkKey('mailto:a@b.org')).toBeNull();
    expect(linkKey('javascript:alert(1)')).toBeNull();
    expect(linkKey('ftp://example.org/x')).toBeNull();
  });
});

describe('sameLink', () => {
  it('matches the same page written differently', () => {
    expect(sameLink('http://www.example.org/news/', 'https://example.org/news?utm_campaign=z')).toBe(true);
    expect(sameLink('https://example.org/a?x=1&y=2', 'https://example.org/a?y=2&x=1')).toBe(true);
  });

  it('tells different pages apart', () => {
    expect(sameLink('https://example.org/a', 'https://example.org/b')).toBe(false);
    expect(sameLink('https://example.org/a?id=1', 'https://example.org/a?id=2')).toBe(false);
    expect(sameLink('https://example.org/a', null)).toBe(false);
    expect(sameLink('not a link', 'not a link')).toBe(false);
  });
});
