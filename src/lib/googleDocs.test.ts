import { describe, expect, it } from 'vitest';
import { changedSince, cleanDocMarkdown, docsUrl, googleDocLink } from './googleDocs';

describe('googleDocs', () => {
  it('leaves embedded images out and tidies blank lines', () => {
    const md = '# T\r\n\r\nUno.  \n\n![][image1]\n\n\n\nDos ![x](data:image/png;base64,AAA) fin.\n\n[image1]: <data:image/png;base64,iVBOR==>\n';
    expect(cleanDocMarkdown(md)).toBe('# T\n\nUno.\n\nDos  fin.\n');
  });

  it('keeps normal links and reference links', () => {
    const md = 'Ver [esto](https://x.org) y [aquello][a].\n\n[a]: https://y.org\n';
    expect(cleanDocMarkdown(md)).toBe(md);
  });

  it('reads the link an item keeps, and tells when the Doc changed', () => {
    expect(googleDocLink({ metadata: {} })).toBeNull();
    const link = googleDocLink({ metadata: { googleDoc: { fileId: 'd1', modifiedTime: '2026-03-01T10:00:00Z' } } });
    expect(link).toEqual({ fileId: 'd1', importedAt: '2026-03-01T10:00:00Z', modifiedTime: '2026-03-01T10:00:00Z' });
    expect(changedSince(link!, { modifiedTime: '2026-03-01T10:00:00Z' })).toBe(false);
    expect(changedSince(link!, { modifiedTime: '2026-03-02T09:00:00.000Z' })).toBe(true);
    expect(docsUrl('a/b')).toBe('https://docs.google.com/document/d/a%2Fb/edit');
  });
});
