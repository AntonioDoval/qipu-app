import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { locales } from '@/i18n/locales';
import { guideSlug, parseGuide, parseInline } from './guideMarkdown';

describe('the user guide', () => {
  it('reads headings, paragraphs, lists and notes', () => {
    const blocks = parseGuide(
      ['# Guide', '', 'One line', 'and the next.', '', '> A note', '> on two lines', '', '## Dónde están', '- one', '  more', '- two', '1. first', '', '## Dónde están'].join(
        '\n',
      ),
    );
    expect(blocks).toEqual([
      { type: 'h1', text: 'Guide', id: 'guide' },
      { type: 'p', text: 'One line and the next.' },
      { type: 'note', text: 'A note on two lines' },
      { type: 'h2', text: 'Dónde están', id: 'donde-estan' },
      { type: 'ul', items: ['one more', 'two'] },
      { type: 'ol', items: ['first'] },
      { type: 'h2', text: 'Dónde están', id: 'donde-estan-2' },
    ]);
  });

  it('reads bold, italic, code and links, leaving stars inside code alone', () => {
    expect(parseInline('Use **+ Add → Library**, *Edit colors* or `deud*`, see [privacy](/privacy).')).toEqual([
      { type: 'text', text: 'Use ' },
      { type: 'bold', children: [{ type: 'text', text: '+ Add → Library' }] },
      { type: 'text', text: ', ' },
      { type: 'italic', children: [{ type: 'text', text: 'Edit colors' }] },
      { type: 'text', text: ' or ' },
      { type: 'code', text: 'deud*' },
      { type: 'text', text: ', see ' },
      { type: 'link', text: 'privacy', href: '/privacy' },
      { type: 'text', text: '.' },
    ]);
    expect(guideSlug('Citar mientras escribís')).toBe('citar-mientras-escribis');
  });

  it('has the same sections in every language', () => {
    const shape = (locale: string) =>
      parseGuide(readFileSync(path.join(process.cwd(), 'src/content/guide', `${locale}.md`), 'utf8')).map((b) => b.type);
    const sections = locales.map((l) => shape(l).filter((t) => t === 'h2' || t === 'h1').length);
    expect(sections[0]).toBeGreaterThan(5);
    expect(new Set(sections).size).toBe(1);
    // same blocks in the same order, so a section added in one language is added in all
    expect(new Set(locales.map((l) => shape(l).join(','))).size).toBe(1);
  });
});
