import { describe, expect, it } from 'vitest';
import type { Item } from '@/data';
import { applyCandidate, draftFromItem, draftToInput, missing, parseDate } from './detailsDraft';

const item = {
  kind: 'bibliography',
  type: 'book',
  title: 'The Articulated Peasant',
  csl: { author: [{ family: 'Mayer', given: 'Enrique' }], editor: [{ family: 'X' }], issued: { 'date-parts': [[2002, 3]] }, publisher: 'Westview' },
  metadata: { plainText: { fileId: 'f' } },
} as unknown as Item;

describe('details draft', () => {
  it('round-trips an item and keeps fields the form does not show', () => {
    const draft = draftFromItem(item);
    expect(draft.date).toBe('2002-03');
    expect(draft.authors).toEqual([{ family: 'Mayer', given: 'Enrique' }]);
    const input = draftToInput({ ...draft, fields: { ...draft.fields, publisher: ' ' } }, item);
    expect(input.csl).toEqual({ author: [{ family: 'Mayer', given: 'Enrique' }], editor: [{ family: 'X' }], issued: { 'date-parts': [[2002, 3]] } });
  });

  it('parses partial dates', () => {
    expect(parseDate('1987')).toEqual({ 'date-parts': [[1987]] });
    expect(parseDate('2026-03-14')).toEqual({ 'date-parts': [[2026, 3, 14]] });
    expect(parseDate('circa 1900')).toEqual({ literal: 'circa 1900' });
    expect(parseDate('')).toBeUndefined();
  });

  it('a single name box becomes the surname; empty rows are dropped', () => {
    const draft = { ...draftFromItem(item), authors: [{ family: '', given: 'Doña R.' }, { family: '', given: '' }] };
    expect(draftToInput(draft, item).csl.author).toEqual([{ family: 'Doña R.' }]);
  });

  it('applies a suggestion and lists what is missing', () => {
    const empty = { kind: 'bibliography' as const, type: 'book', title: 'scan', authors: [], date: '', fields: {}, meta: {} };
    expect(missing(empty)).toEqual(['authors', 'date']);
    const filled = applyCandidate(empty, {
      title: 'Reciprocity',
      type: 'article-journal',
      csl: { author: [{ family: 'Alberti' }], issued: { 'date-parts': [[1974]] }, 'container-title': 'Current Anthropology' },
      source: 'crossref',
      confidence: 'high',
    });
    expect(filled).toMatchObject({ title: 'Reciprocity', type: 'article-journal', date: '1974', fields: { 'container-title': 'Current Anthropology' } });
    expect(missing(filled)).toEqual([]);
  });

  it('source fields go to metadata; cleared ones are removed', () => {
    const draft = { kind: 'source' as const, type: 'interview', title: 'E', authors: [], date: '2026', fields: {}, meta: { interviewee: 'Doña R.', place: '' } };
    expect(draftToInput(draft, { csl: {} }).metadata).toMatchObject({ interviewee: 'Doña R.', place: undefined });
  });
});
