import { describe, expect, it } from 'vitest';
import { citekeySuffix, plainWord, storedFileName, type NamingInput } from './fileName';

const bib = (over: Partial<NamingInput>): NamingInput => ({ kind: 'bibliography', title: 'T', csl: {}, year: 2002, citekey: null, ...over });

describe('storedFileName', () => {
  it('one, two and three authors', () => {
    expect(storedFileName(bib({ csl: { author: [{ family: 'Mayer', given: 'Enrique' }] } }), 'pdf').name).toBe('Mayer_2002.pdf');
    expect(storedFileName(bib({ year: 1974, csl: { author: [{ family: 'Alberti' }, { family: 'Mayer' }] } }), 'pdf').name).toBe(
      'Alberti-Mayer_1974.pdf',
    );
    expect(
      storedFileName(bib({ year: 1974, csl: { author: [{ family: 'Alberti' }, { family: 'Mayer' }, { family: 'Harris' }] } }), 'pdf').name,
    ).toBe('Alberti-etal_1974.pdf');
  });

  it('adds the citekey letter for the same author and year', () => {
    expect(storedFileName(bib({ citekey: 'mayer2002b', csl: { author: [{ family: 'Mayer' }] } }), 'txt').name).toBe('Mayer_2002b.txt');
    expect(citekeySuffix('mayer2002', 2002)).toBe('');
    expect(citekeySuffix('mayerndc', null)).toBe('c');
  });

  it('keeps accents in the name and makes a plain version', () => {
    const n = storedFileName(bib({ year: 2015, csl: { author: [{ family: 'de la Cadena' }, { family: 'Peña' }] } }), 'pdf');
    expect(n.name).toBe('de la Cadena-Peña_2015.pdf');
    expect(n.plain).toBe('delaCadena-Pena_2015.pdf');
    expect(plainWord('Łukasz Ørsted')).toBe('LukaszOrsted');
  });

  it('no author, no year', () => {
    expect(storedFileName(bib({ title: 'Informe anual', year: null }), 'pdf').name).toBe('Informe anual_nd.pdf');
  });

  it('sources use title and year', () => {
    const s: NamingInput = { kind: 'source', title: 'Diario de campo: feria/dominical', csl: {}, year: 2026, citekey: null };
    expect(storedFileName(s, 'pdf')).toEqual({ name: 'Diario de campo feria dominical_2026.pdf', plain: 'Diario-de-campo-feria-dominical_2026.pdf' });
    expect(storedFileName({ ...s, year: null }, 'pdf').name).toBe('Diario de campo feria dominical.pdf');
  });
});
