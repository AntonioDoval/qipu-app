import { describe, expect, it } from 'vitest';
import type { AuthorMatch, CslName, Item } from '@/data/types';
import { authorForm, buildAuthorIndex, isBy, matchPair, possibleNames } from './authors';

let n = 0;
const item = (author: CslName[], extra: Partial<Item> = {}) => ({ id: `i${++n}`, kind: 'bibliography', type: 'book', title: 'T', csl: { author }, deletedAt: null, ...extra }) as Item;
const p = (family: string, given?: string): CslName => ({ family, given });
const match = (x: string, y: string, same: boolean): AuthorMatch => ({ a: matchPair(x, y)[0], b: matchPair(x, y)[1], same });
const names = (i: ReturnType<typeof buildAuthorIndex>) => i.authors.map((a) => a.name);

describe('the author index', () => {
  it('writes names surname first, organizations and aliases as they are', () => {
    expect(authorForm(p('Mauss', ' Marcel '))).toBe('Mauss, Marcel');
    expect(authorForm({ literal: 'Doña R.' })).toBe('Doña R.');
    expect(authorForm({})).toBe('');
  });

  it('counts editors, and leaves out notes and the trash', () => {
    const edited = item([p('Fonseca', 'César')], { csl: { author: [p('Fonseca', 'César')], editor: [p('Mayer', 'Enrique')] } });
    const index = buildAuthorIndex([edited, item([p('Gone', 'A')], { deletedAt: '2026-01-01' }), item([p('Note', 'A')], { kind: 'note' })]);
    expect(names(index)).toEqual(['Fonseca, César', 'Mayer, Enrique']);
    expect(isBy(edited, 'Mayer, Enrique', index)).toBe(true);
  });

  it('joins names that differ only in accents, capitals or punctuation', () => {
    const index = buildAuthorIndex([item([p('Golte', 'Jurgen')]), item([p('Golte', 'Jürgen')]), item([p('GOLTE', 'Jürgen')])]);
    expect(index.authors).toHaveLength(1);
    expect(index.authors[0].name).toBe('Golte, Jürgen');
    expect(index.authors[0].itemIds.size).toBe(3);
    expect(index.automatic).toHaveLength(2);
    expect(index.suggestions).toEqual([]);
  });

  it('keeps apart an automatic match the person undid', () => {
    const items = [item([p('Pena', 'Ana')]), item([p('Peña', 'Ana')])];
    const index = buildAuthorIndex(items, [match('Pena, Ana', 'Peña, Ana', false)]);
    expect(index.authors).toHaveLength(2);
    expect(index.automatic).toEqual([]);
    expect(index.suggestions).toEqual([]);
  });

  it('suggests initials and missing given names, without joining them', () => {
    const index = buildAuthorIndex([item([p('Mauss', 'M.')]), item([p('Mauss', 'Marcel')]), item([p('Mayer')]), item([p('Mayer', 'E.')]), item([p('Mayer', 'Enrique')]), item([p('Mayer', 'Karl')])]);
    expect(index.authors).toHaveLength(6);
    expect(index.suggestions).toEqual([
      { name: 'Mauss, M.', options: ['Mauss, Marcel'] },
      { name: 'Mayer', options: ['Mayer, Enrique', 'Mayer, Karl'] },
      { name: 'Mayer, E.', options: ['Mayer, Enrique'] },
    ]);
    expect(possibleNames(index, 'Mayer, Enrique')).toEqual(['Mayer', 'Mayer, E.']);
    expect(possibleNames(index, 'Mauss, M.')).toEqual(['Mauss, Marcel']);
  });

  it('joins what the person confirmed, and no longer asks', () => {
    const items = [item([p('Mauss', 'M.')]), item([p('Mauss', 'Marcel')]), item([p('Mauss', 'Michel')])];
    const index = buildAuthorIndex(items, [match('Mauss, M.', 'Mauss, Marcel', true)]);
    expect(index.byForm.get('Mauss, M.')!.name).toBe('Mauss, Marcel');
    expect(isBy(items[0], 'Mauss, Marcel', index)).toBe(true);
    expect(isBy(items[1], 'Mauss, M.', index)).toBe(true);
    expect(index.suggestions).toEqual([]);
  });

  it('forgets a suggestion the person refused, and joins names that look nothing alike when asked', () => {
    const items = [item([p('Mauss', 'M.')]), item([p('Mauss', 'Marcel')]), item([p('Clemens', 'Samuel')]), item([p('Twain', 'Mark')])];
    const index = buildAuthorIndex(items, [match('Mauss, M.', 'Mauss, Marcel', false), match('Twain, Mark', 'Clemens, Samuel', true)]);
    expect(index.suggestions).toEqual([]);
    expect(index.byForm.get('Clemens, Samuel')).toBe(index.byForm.get('Twain, Mark'));
  });

  it('ignores answers about names no longer in the library', () => {
    expect(buildAuthorIndex([item([p('Mauss', 'Marcel')])], [match('Mauss, M.', 'Mauss, Marcel', true)]).authors).toHaveLength(1);
  });

  it('never suggests that an alias is a person with that surname, but reads a name written in one piece', () => {
    const index = buildAuthorIndex([item([{ literal: 'Rosa' }], { kind: 'source' }), item([p('Rosa', 'María')]), item([{ literal: 'Marcel Mauss' }]), item([p('Mauss', 'Marcel')])]);
    expect(index.suggestions).toEqual([{ name: 'Marcel Mauss', options: ['Mauss, Marcel'] }]);
  });
});
