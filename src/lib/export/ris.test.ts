import { describe, expect, it } from 'vitest';
import type { Item } from '@/data/types';
import { toRis } from './ris';

const item = (over: Partial<Item>) => ({ id: '00000000-aaaa', kind: 'bibliography', type: 'book', title: 'T', citekey: null, csl: {}, metadata: {}, ...over }) as Item;

describe('toRis', () => {
  const article = item({
    type: 'article-journal',
    title: 'Reciprocidad e intercambio en los Andes',
    csl: {
      author: [{ family: 'Alberti', given: 'Giorgio' }, { family: 'de la Cadena', given: 'Marisol' }, { literal: 'Instituto de Estudios Peruanos' }],
      issued: { 'date-parts': [[1974, 6]] },
      'container-title': 'Current Anthropology',
      volume: '15',
      issue: '2',
      page: '30–186',
      DOI: '10.1086/318444',
      URL: 'https://example.org/a',
      abstract: 'First line.\nSecond line.',
      keyword: 'reciprocidad, Andes; ayni',
      annote: 'Buenísima',
    },
  });

  it('writes every field with its tag, CRLF line endings and ER at the end', () => {
    const text = toRis([article]);
    expect(text).toBe(
      [
        'TY  - JOUR',
        'TI  - Reciprocidad e intercambio en los Andes',
        'AU  - Alberti, Giorgio',
        'AU  - de la Cadena, Marisol',
        'AU  - Instituto de Estudios Peruanos',
        'T2  - Current Anthropology',
        'PY  - 1974',
        'DA  - 1974/06//',
        'VL  - 15',
        'IS  - 2',
        'SP  - 30',
        'EP  - 186',
        'DO  - 10.1086/318444',
        'UR  - https://example.org/a',
        'AB  - First line. Second line.',
        'KW  - reciprocidad',
        'KW  - Andes',
        'KW  - ayni',
        'N1  - Buenísima',
        'ER  - ',
        '',
      ].join('\r\n'),
    );
    expect(text.replace(/\r\n/g, '')).not.toMatch(/[\r\n]/);
  });

  it('maps types, keeps books and chapters apart, and leaves notes out', () => {
    const text = toRis([
      item({ type: 'book', title: 'Libro', csl: { publisher: 'IEP', 'publisher-place': 'Lima', ISBN: '978-9972', edition: '2', editor: [{ family: 'Mayer', given: 'Enrique' }] } }),
      item({ type: 'chapter', title: 'Capítulo', csl: { 'container-title': 'Economía andina', page: '12' } }),
      item({ type: 'thesis', title: 'Tesis' }),
      item({ type: 'report', title: 'Informe' }),
      item({ type: 'paper-conference', title: 'Ponencia' }),
      item({ type: 'webpage', title: 'Página' }),
      item({ kind: 'source', type: 'interview', title: 'Entrevista', csl: { issued: { literal: 'marzo de 2026' } } }),
      item({ kind: 'note', title: 'a note' }),
    ]);
    const records = text.split('ER  - \r\n').map((r) => r.trimStart()).filter(Boolean);
    expect(records).toHaveLength(7);
    expect(records.map((r) => r.match(/^TY {2}- (\w+)/)?.[1])).toEqual(['BOOK', 'CHAP', 'THES', 'RPRT', 'CONF', 'ELEC', 'GEN']);
    expect(records[0]).toContain('A2  - Mayer, Enrique\r\n');
    expect(records[0]).toContain('PB  - IEP\r\nCY  - Lima\r\n');
    expect(records[0]).toContain('SN  - 978-9972\r\n');
    expect(records[0]).toContain('ET  - 2\r\n');
    expect(records[1]).toContain('T2  - Economía andina\r\nSP  - 12\r\n');
    expect(records[1]).not.toContain('EP  -');
    expect(records[6]).toContain('PY  - 2026\r\n');
    expect(text).not.toContain('a note');
  });

  it('gives nothing for nothing', () => {
    expect(toRis([])).toBe('');
  });
});
