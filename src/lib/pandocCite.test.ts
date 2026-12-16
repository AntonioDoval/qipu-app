import { describe, expect, it } from 'vitest';
import { citedKeys, formatCitation, isCitekey, parseCitations, renameCitekey, renameCitekeys } from './pandocCite';

const keys = (md: string) => parseCitations(md).map((c) => `${c.mode}:${c.items.map((i) => i.key).join('+')}`);

describe('parseCitations', () => {
  it('reads a citation in brackets with a page', () => {
    const md = 'El don obliga [@mauss1925, p. 81].';
    const [c] = parseCitations(md);
    expect(c.mode).toBe('paren');
    expect(md.slice(c.from, c.to)).toBe('[@mauss1925, p. 81]');
    expect(c.items).toEqual([{ key: 'mauss1925', prefix: '', suffix: 'p. 81', suppressAuthor: false, keyFrom: 16 }]);
    expect(md.slice(16, 25)).toBe('mauss1925');
  });

  it('reads several works, prefixes and "-@" (no author)', () => {
    const [c] = parseCitations('[see @mauss1925, ch. 2; also -@malinowski1922b, pp. 81–83]');
    expect(c.items.map((i) => [i.prefix, i.key, i.suffix, i.suppressAuthor])).toEqual([
      ['see', 'mauss1925', 'ch. 2', false],
      ['also', 'malinowski1922b', 'pp. 81–83', true],
    ]);
  });

  it('reads a citation in the sentence, with or without a place', () => {
    const md = 'Como dice @mauss1925 [p. 81], y luego @donar2026.';
    const cs = parseCitations(md);
    expect(cs.map((c) => [c.mode, c.items[0].key, c.items[0].suffix, md.slice(c.from, c.to)])).toEqual([
      ['narrative', 'mauss1925', 'p. 81', '@mauss1925 [p. 81]'],
      ['narrative', 'donar2026', '', '@donar2026'],
    ]);
  });

  it('keeps trailing punctuation out of the key', () => {
    expect(citedKeys('Ver @mauss1925. Y @a:b.c, o [@x-y_z?].')).toEqual(['mauss1925', 'a:b.c', 'x-y_z']);
  });

  it('ignores e-mail addresses, code, links between notes and web links', () => {
    const md = [
      'Escribir a ana@ejemplo.com',
      '`[@incode2020]` y ```\n@block2020\n```',
      '[[Nota sobre @mauss1925]]',
      '[un enlace](https://x.org/@perfil) y [@mauss1925](https://x.org)',
      'https://mastodon.social/@alguien <https://x.org/@otro>',
      '[texto con @mauss1925 dentro](https://x.org)',
    ].join('\n');
    expect(parseCitations(md)).toEqual([]);
  });

  it('brackets that are not all citations still allow citations in the sentence', () => {
    expect(keys('[como dice @mauss1925; y otros]')).toEqual(['narrative:mauss1925']);
    expect(keys('[nota al margen]')).toEqual([]);
  });

  it('reads a citation shown in full: [@key]{.full}', () => {
    const md = '- [@mauss1925]{.full}\n- [@malinowski1922, cap. 3]{.full} y [@boas1911]';
    const list = parseCitations(md);
    expect(keys(md)).toEqual(['full:mauss1925', 'full:malinowski1922', 'paren:boas1911']);
    expect(md.slice(list[0].from, list[0].to)).toBe('[@mauss1925]{.full}');
    expect(list[1].items[0].suffix).toBe('cap. 3');
    expect(formatCitation(list[0])).toBe('[@mauss1925]{.full}');
    expect(formatCitation(list[1])).toBe('[@malinowski1922, cap. 3]{.full}');
    // A key change keeps the mark.
    expect(renameCitekey(md, 'mauss1925', 'mauss1925a')).toContain('[@mauss1925a]{.full}');
  });

  it('accepts keys with accents, as Pandoc does', () => {
    expect(citedKeys('[@doña2026]')).toEqual(['doña2026']);
  });
});

describe('citedKeys', () => {
  it('lists each key once, in order', () => {
    expect(citedKeys('[@b2000] @a1999 [@b2000; @c2001]')).toEqual(['b2000', 'a1999', 'c2001']);
  });
});

describe('formatCitation', () => {
  it('writes citations back as Pandoc Markdown', () => {
    const item = { key: 'mauss1925', prefix: '', suffix: 'p. 81', suppressAuthor: false, keyFrom: 0 };
    expect(formatCitation({ mode: 'paren', items: [item] })).toBe('[@mauss1925, p. 81]');
    expect(formatCitation({ mode: 'narrative', items: [item] })).toBe('@mauss1925 [p. 81]');
    expect(
      formatCitation({
        mode: 'paren',
        items: [
          { ...item, prefix: 'see', suppressAuthor: true },
          { ...item, key: 'donar2026', suffix: '' },
        ],
      }),
    ).toBe('[see -@mauss1925, p. 81; @donar2026]');
  });

  it('round-trips what it parses', () => {
    for (const md of ['[@mauss1925, p. 81]', '[see -@a2000, ch. 2; @b2001]', '@mauss1925 [p. 81]', '@donar2026']) {
      expect(formatCitation(parseCitations(md)[0])).toBe(md);
    }
  });
});

describe('renameCitekey', () => {
  it('changes only the citations of that key', () => {
    const md = 'Ver [@mauss1925; @mauss1925b, p. 3] y @mauss1925 [p. 81]. `@mauss1925` ana@mauss1925.org';
    expect(renameCitekey(md, 'mauss1925', 'mauss1923')).toBe(
      'Ver [@mauss1923; @mauss1925b, p. 3] y @mauss1923 [p. 81]. `@mauss1925` ana@mauss1925.org',
    );
  });
});

describe('renameCitekeys', () => {
  it('swaps keys in one pass', () => {
    const renames = new Map([
      ['a2000', 'b2000'],
      ['b2000', 'c2000'],
    ]);
    expect(renameCitekeys('[@a2000; @b2000] y @a2000', renames)).toBe('[@b2000; @c2000] y @b2000');
  });
});

describe('isCitekey', () => {
  it('accepts Pandoc keys', () => {
    expect(isCitekey('mauss1925')).toBe(true);
    expect(isCitekey('a:b')).toBe(true);
    expect(isCitekey('a:')).toBe(false);
    expect(isCitekey('')).toBe(false);
  });
});
