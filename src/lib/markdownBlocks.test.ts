import { describe, expect, it } from 'vitest';
import { markdownBlocks } from './markdownBlocks';

describe('markdownBlocks', () => {
  it('reads headings, paragraphs with their line breaks, emphasis, links and escapes', () => {
    expect(markdownBlocks('# Título\n\nUno *dos* **tres**\ncuatro [aquí](http://x.com) 1\\. fin')).toEqual([
      { t: 'h', level: 1, c: [{ t: 'text', v: 'Título' }] },
      {
        t: 'p',
        c: [
          { t: 'text', v: 'Uno ' },
          { t: 'em', c: [{ t: 'text', v: 'dos' }] },
          { t: 'text', v: ' ' },
          { t: 'strong', c: [{ t: 'text', v: 'tres' }] },
          { t: 'br' },
          { t: 'text', v: 'cuatro ' },
          { t: 'link', href: 'http://x.com', c: [{ t: 'text', v: 'aquí' }] },
          { t: 'text', v: ' 1. fin' },
        ],
      },
    ]);
  });

  it('reads quotes (one paragraph over several lines), nested lists, tables, rules and code', () => {
    const b = markdownBlocks('> cita\n> sigue\n\n- a\n- b\n  - c\n\n3. x\n4. y\n\n| a | b |\n|---|---|\n| 1 | 2 |\n\n---\n\n```\nlet x\n```');
    expect(b[0]).toEqual({ t: 'quote', c: [{ t: 'p', c: [{ t: 'text', v: 'cita' }, { t: 'br' }, { t: 'text', v: 'sigue' }] }] });
    expect(b[1]).toEqual({
      t: 'list',
      ordered: false,
      start: 1,
      items: [
        [{ t: 'p', c: [{ t: 'text', v: 'a' }] }],
        [{ t: 'p', c: [{ t: 'text', v: 'b' }] }, { t: 'list', ordered: false, start: 1, items: [[{ t: 'p', c: [{ t: 'text', v: 'c' }] }]] }],
      ],
    });
    expect(b[2]).toMatchObject({ t: 'list', ordered: true, start: 3 });
    expect(b[3]).toEqual({ t: 'table', head: [[{ t: 'text', v: 'a' }], [{ t: 'text', v: 'b' }]], rows: [[[{ t: 'text', v: '1' }], [{ t: 'text', v: '2' }]]] });
    expect(b[4]).toEqual({ t: 'hr' });
    expect(b[5]).toEqual({ t: 'code', v: 'let x' });
  });

  it('keeps plain pasted text as it was typed', () => {
    expect(markdownBlocks('Llegamos temprano.\r\nLa feria ya estaba armada.\n\nDespués llovió.')).toEqual([
      { t: 'p', c: [{ t: 'text', v: 'Llegamos temprano.' }, { t: 'br' }, { t: 'text', v: 'La feria ya estaba armada.' }] },
      { t: 'p', c: [{ t: 'text', v: 'Después llovió.' }] },
    ]);
  });
});
