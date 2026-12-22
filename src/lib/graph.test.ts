import { describe, expect, it } from 'vitest';
import type { Item, ItemLink } from '@/data';
import { buildGraph, dotLabel, neighbours, nodeRadius } from './graph';

function item(id: string, kind: Item['kind'], extra: Partial<Item> = {}): Item {
  return { id, kind, type: kind === 'note' ? 'note' : 'book', title: id, citekey: null, body: null, metadata: {}, deletedAt: null, ...extra } as Item;
}
const link = (from: string, to: string): ItemLink => ({ fromItemId: from, toItemId: to, origin: 'text' });

describe('buildGraph', () => {
  const mauss = item('mauss', 'bibliography', { citekey: 'mauss1925' });
  const kula = item('kula', 'bibliography', { citekey: 'malinowski1922' });
  const note = item('note', 'note', { body: 'See [@mauss1925] and [[Other]].' });
  const other = item('other', 'note');

  it('tells citations from [[links]]', () => {
    const { edges } = buildGraph([mauss, kula, note, other], [link('note', 'mauss'), link('note', 'other')]);
    expect(edges).toEqual([
      { source: 'note', target: 'mauss', type: 'cite' },
      { source: 'note', target: 'other', type: 'link' },
    ]);
  });

  it('leaves canvas lines out unless asked, and does not repeat a line', () => {
    const canvas = item('canvas', 'note', { type: 'canvas' });
    const links = [link('canvas', 'mauss'), link('note', 'other'), link('note', 'other')];
    expect(buildGraph([mauss, note, other, canvas], links).edges).toHaveLength(1);
    expect(buildGraph([mauss, note, other, canvas], links, { lines: { canvas: true } }).edges).toHaveLength(2);
  });

  it('skips trashed items and keeps orphans as dots', () => {
    const gone = item('gone', 'note', { deletedAt: '2026-01-01' });
    const { nodes, edges } = buildGraph([mauss, kula, other, gone], [link('gone', 'mauss'), link('other', 'gone')]);
    expect(edges).toEqual([]);
    expect(nodes.map((n) => n.id).sort()).toEqual(['kula', 'mauss', 'other']);
  });

  it('weights dots by lines and annotations', () => {
    const { nodes } = buildGraph([mauss, note, other], [link('note', 'mauss')], { annotationCount: new Map([['mauss', 3]]) });
    expect(nodes.find((n) => n.id === 'mauss')?.weight).toBe(4);
    expect(nodes.find((n) => n.id === 'other')?.weight).toBe(0);
  });
});

describe('options', () => {
  const a = item('a', 'bibliography');
  const b = item('b', 'note');
  const c = item('c', 'note');
  const tags = { tags: [{ id: 't1', path: 'andes/ayni', color: null }, { id: 't2', path: 'unused', color: null }], itemTags: [{ itemId: 'a', tagId: 't1' }, { itemId: 'b', tagId: 't1' }] };
  const projects = {
    projects: [{ id: 'p1', parentId: null, name: 'Thesis', description: null, color: '#000', archived: false, createdAt: '', updatedAt: '' }],
    itemProjects: [{ itemId: 'c', projectId: 'p1' }, { itemId: 'gone', projectId: 'p1' }],
  };

  it('adds tag and project dots only when asked, only for items shown', () => {
    expect(buildGraph([a, b, c], []).nodes).toHaveLength(3);
    const g = buildGraph([a, b, c], [], { tags, projects });
    expect(g.nodes.map((n) => n.id).sort()).toEqual(['a', 'b', 'c', 'project:p1', 'tag:t1']);
    expect(g.edges).toHaveLength(3);
    expect(g.nodes.find((n) => n.id === 'tag:t1')?.title).toBe('andes/ayni');
  });

  it('hides orphans, but a tag line makes an item not an orphan', () => {
    expect(buildGraph([a, b, c], [], { hideOrphans: true }).nodes).toEqual([]);
    const g = buildGraph([a, b, c], [], { hideOrphans: true, tags });
    expect(g.nodes.map((n) => n.id).sort()).toEqual(['a', 'b', 'tag:t1']);
  });
});

describe('dotLabel', () => {
  it('shows surname and year for references, the title otherwise', () => {
    const csl = { author: [{ family: 'Mauss', given: 'Marcel' }] };
    expect(dotLabel({ kind: 'bibliography', title: 'Essai sur le don', csl, year: 1925 })).toBe('Mauss, 1925');
    expect(dotLabel({ kind: 'bibliography', title: 'Essai sur le don', csl, year: null })).toBe('Mauss');
    expect(dotLabel({ kind: 'bibliography', title: 'Untitled', csl: {}, year: 1925 })).toBe('Untitled');
    expect(dotLabel({ kind: 'note', title: 'My note', csl, year: 1925 })).toBe('My note');
  });
});

describe('helpers', () => {
  it('finds neighbours and sizes dots', () => {
    const edges = [
      { source: 'a', target: 'b', type: 'link' as const },
      { source: 'c', target: 'a', type: 'cite' as const },
    ];
    expect([...neighbours(edges, 'a')].sort()).toEqual(['a', 'b', 'c']);
    expect(nodeRadius(0)).toBeLessThan(nodeRadius(10));
    expect(nodeRadius(1e6)).toBeLessThanOrEqual(12.5);
  });
});

describe('citations between items', () => {
  const a = item('a', 'bibliography');
  const b = item('b', 'bibliography');
  const c = item('c', 'bibliography');
  const ref = (id: string, from: string, to: string | null, confidence: 'sure' | 'probable', status: 'auto' | 'confirmed' | 'rejected') =>
    ({ id, citingItemId: from, citedItemId: to, page: 1, confidence, via: 'title', status, doi: null, isbn: null, snippet: '' }) as const;

  it('draws sure and confirmed citations from the citing item to the cited one; not probable or rejected', () => {
    const references = [ref('1', 'a', 'b', 'sure', 'auto'), ref('2', 'a', 'c', 'probable', 'auto'), ref('3', 'b', 'c', 'probable', 'confirmed'), ref('4', 'c', 'a', 'sure', 'rejected'), ref('5', 'c', null, 'sure', 'auto')];
    const { edges } = buildGraph([a, b, c], [], { references });
    expect(edges.map((e) => `${e.type}:${e.source}>${e.target}`).sort()).toEqual(['ref:a>b', 'ref:b>c']);
  });
  it('can be turned off, and only joins items that are shown', () => {
    const references = [ref('1', 'a', 'b', 'sure', 'auto')];
    expect(buildGraph([a, b], [], { references, lines: { ref: false } }).edges).toEqual([]);
    expect(buildGraph([a], [], { references }).edges).toEqual([]);
  });
});

