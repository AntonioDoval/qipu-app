import { describe, expect, it } from 'vitest';
import type { Item } from '@/data';
import {
  applyCandidate,
  applyKeepingTyped,
  cluesFromDraft,
  draftForIdentifier,
  draftForLink,
  firstWords,
  draftFromItem,
  draftToInput,
  fieldLabel,
  fieldsFor,
  missing,
  moreFieldsFor,
  parseDate,
  today,
  withPostText,
  withType,
} from './detailsDraft';
import { identify } from '@/lib/lookup/identify';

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

describe('new reference without a PDF', () => {
  it('puts what was typed in its place, and starts empty by hand', () => {
    expect(draftForIdentifier(identify('10.1086/318444'))).toMatchObject({ type: 'article-journal', fields: { DOI: '10.1086/318444' } });
    expect(draftForIdentifier(identify('978-0-520-07603-7'))).toMatchObject({ type: 'book', fields: { ISBN: '9780520076037' } });
    expect(draftForIdentifier(identify('https://example.org/a'))).toMatchObject({ fields: { URL: 'https://example.org/a' } });
    expect(draftForIdentifier({ kind: 'empty' })).toEqual({ kind: 'bibliography', type: 'article-journal', title: '', authors: [], date: '', editors: [], accessed: '', fields: {}, meta: {} });
  });
  it('keeps the typed link when a suggestion is applied, and sends only DOI, ISBN and title', () => {
    const draft = draftForIdentifier(identify('https://www.journals.uchicago.edu/doi/full/10.1086/318444'));
    const applied = applyKeepingTyped(draft, { title: 'Reciprocity', type: 'article-journal', csl: { DOI: '10.1086/318444', volume: '15' }, source: 'crossref', confidence: 'high' });
    expect(applied.fields).toEqual({ DOI: '10.1086/318444', volume: '15', URL: 'https://www.journals.uchicago.edu/doi/full/10.1086/318444' });
    expect(cluesFromDraft(applied)).toEqual({ dois: ['10.1086/318444'], isbns: [], titleGuess: 'Reciprocity', pdfTitle: null, pdfAuthor: null });
  });
});

describe('standard fields', () => {
  it('round-trips editors, the date accessed, thesis type, series and abstract', () => {
    const chapter = {
      kind: 'bibliography',
      type: 'chapter',
      title: 'Ayni',
      csl: {
        author: [{ family: 'Allen', given: 'Catherine' }],
        editor: [{ family: 'Mayer', given: 'Enrique' }],
        accessed: { 'date-parts': [[2026, 12, 18]] },
        'collection-title': 'Andean Studies',
        abstract: 'About reciprocity.',
        genre: 'PhD thesis',
      },
      metadata: {},
    } as unknown as Item;
    const draft = draftFromItem(chapter);
    expect(draft.editors).toEqual([{ family: 'Mayer', given: 'Enrique' }]);
    expect(draft.accessed).toBe('2026-12-18');
    expect(draft.fields).toMatchObject({ 'collection-title': 'Andean Studies', abstract: 'About reciprocity.', genre: 'PhD thesis' });
    expect(draftToInput(draft, chapter).csl).toEqual(chapter.csl);
    const cleared = draftToInput({ ...draft, editors: [{ family: ' ', given: '' }], accessed: '' }, chapter).csl;
    expect(cleared.editor).toBeUndefined();
    expect(cleared.accessed).toBeUndefined();
  });
  it('fields follow the type, with the less used ones under More fields', () => {
    expect(fieldsFor({ kind: 'bibliography', type: 'chapter' })).toContain('editor');
    expect(fieldsFor({ kind: 'bibliography', type: 'thesis' })).toContain('genre');
    expect(moreFieldsFor({ kind: 'bibliography', type: 'article-journal' })).toEqual(['ISSN', 'language', 'abstract', 'accessed']);
    expect(moreFieldsFor({ kind: 'source', type: 'interview' })).toEqual([]);
    expect(fieldLabel('chapter', 'container-title')).toBe('bookTitle');
    expect(fieldLabel('book', 'publisher')).toBe('publisher');
  });
});

describe('web pages and posts', () => {
  it('shows a site or platform, a link and the date accessed, and a post its handle and what it is', () => {
    expect(fieldsFor({ kind: 'source', type: 'webpage' })).toEqual(['container-title', 'URL', 'accessed']);
    expect(fieldsFor({ kind: 'source', type: 'post' })).toEqual(['container-title', 'genre', 'URL', 'accessed']);
    expect(fieldLabel('webpage', 'container-title')).toBe('siteName');
    expect(fieldLabel('post', 'container-title')).toBe('platform');
    expect(fieldLabel('post', 'genre')).toBe('postKind');
  });

  it('fills in today as the date accessed when a web type is chosen, never over one already there', () => {
    const doc = { ...draftForLink(), type: 'document', accessed: '' };
    expect(withType(doc, 'post').accessed).toBe(today());
    expect(withType({ ...doc, accessed: '2020-01-02' }, 'webpage').accessed).toBe('2020-01-02');
    expect(withType(doc, 'interview').accessed).toBe('');
    expect(today(new Date(2026, 11, 8))).toBe('2026-12-08');
  });

  it('saves a post from its link: CSL fields, the handle in metadata', () => {
    const draft = { ...draftForLink('https://x.com/a/status/1'), type: 'post', title: 'We need vaccines', meta: { handle: '@BillGates' } };
    draft.fields = { ...draft.fields, 'container-title': 'X', genre: 'Post' };
    const input = draftToInput(draft, { csl: {} });
    expect(input).toMatchObject({ kind: 'source', type: 'post', title: 'We need vaccines' });
    expect(input.csl).toMatchObject({ URL: 'https://x.com/a/status/1', 'container-title': 'X', genre: 'Post' });
    expect(input.csl.accessed).toEqual(parseDate(today()));
    expect(input.metadata.handle).toBe('@BillGates');
  });

  it('moves an old web page’s date accessed from metadata to CSL', () => {
    const old = { kind: 'source', type: 'webpage', title: 'About', csl: { URL: 'https://a.org' }, metadata: { accessed: '2026-11-02' } } as unknown as Item;
    const draft = draftFromItem(old);
    expect(draft.accessed).toBe('2026-11-02');
    const input = draftToInput(draft, old);
    expect(input.csl.accessed).toEqual({ 'date-parts': [[2026, 11, 2]] });
    expect(input.metadata.accessed).toBeUndefined();
  });

  it('makes a post’s title from the first 20 words of its text, until the title is written by hand', () => {
    const text = 'uno dos tres cuatro cinco seis siete ocho nueve diez once doce trece catorce quince dieciséis diecisiete dieciocho diecinueve veinte #feria 🙂';
    expect(firstWords(text)).toBe('uno dos tres cuatro cinco seis siete ocho nueve diez once doce trece catorce quince dieciséis diecisiete dieciocho diecinueve veinte…');
    expect(firstWords('  Hola   #feria 🙂 ')).toBe('Hola #feria 🙂');
    const post = { ...draftForLink(), type: 'post' };
    const typed = withPostText(post, 'Hola #feria');
    expect(typed.title).toBe('Hola #feria');
    expect(withPostText(typed, 'Hola #feria hoy').title).toBe('Hola #feria hoy'); // still following the text
    const own = { ...typed, title: 'Mi título' };
    expect(withPostText(own, 'Otro texto').title).toBe('Mi título'); // written by hand: kept
    expect(draftToInput(withPostText(post, ' Hola\n#feria '), { csl: {} }).metadata.postText).toBe('Hola\n#feria');
  });
});
