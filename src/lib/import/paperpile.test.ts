import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { looksLikePaperpileJson, paperpileType, parsePaperpileJson } from './paperpile';

const sample = readFileSync(join(__dirname, 'fixtures/paperpile-sample.json'), 'utf8');

describe('parsePaperpileJson (a real export of 7 references)', () => {
  const { entries, problems } = parsePaperpileJson(sample);

  it('reads them all', () => {
    expect(looksLikePaperpileJson(sample)).toBe(true);
    expect(problems).toEqual([]);
    expect(entries.map((e) => e.key)).toEqual([
      'Varoufakis2025-ml', 'Morozov2022-sn', 'Pasquale2017-bi', 'Sennett2009-go', 'Rosenblat2018-jw', 'Rabinow2007-mi', 'Pongratz2018-rx',
    ]);
  });

  it('keeps folders, labels and document keywords apart', () => {
    const morozov = entries[1];
    expect(morozov.folders).toEqual(['Debates teóricos', '🍎 sem grado/Unidad tecnologias']);
    expect(morozov.tags).toEqual([]);
    expect(entries[3].tags).toEqual(['teoría']); // Sennett: label
    const pongratz = entries[6];
    expect(pongratz.tags).toEqual([]);
    expect(pongratz.csl.keyword).toBe('online labour, crowdsourcing, freelancer, online workers, digitalisation, platform economy, labour market');
  });

  it('full names, journal, dates, identifiers, PDF with its Drive id, date added', () => {
    const p = entries[6];
    expect(p).toMatchObject({ type: 'article-journal', title: 'Of crowds and talents: discursive constructions of global online labour' });
    expect(p.csl).toMatchObject({
      author: [{ family: 'Pongratz', given: 'Hans J' }],
      'container-title': 'New Technology, Work and Employment',
      'container-title-short': 'New Technol. Work Employ.',
      issued: { 'date-parts': [[2018, 3, 1]] },
      volume: '33',
      issue: '1',
      page: '58-73',
      DOI: '10.1111/ntwe.12104',
      publisher: 'Wiley',
    });
    expect(p.driveIds).toEqual(['drive-file-13']);
    expect(p.files[0]).toMatch(/^Debates teóricos\/Pongratz 2018/);
    expect(p.addedAt).toBe(new Date(1778260740331).toISOString());
    expect(entries[0]).toMatchObject({ type: 'book', csl: { publisher: 'Titivillus', issued: { 'date-parts': [[2025]] } } });
    expect(entries[4].csl).toMatchObject({ ISBN: '9780520970632', 'number-of-pages': '296' });
  });

  it('types and bad input', () => {
    expect(paperpileType('PP_BOOK_CHAPTER')).toBe('chapter');
    expect(paperpileType('PP_THESIS')).toBe('thesis');
    expect(paperpileType('PP_WHATEVER')).toBe('document');
    expect(parsePaperpileJson('{').entries).toEqual([]);
    expect(looksLikePaperpileJson('@article{x, title={y}}')).toBe(false);
  });
});
