import { describe, expect, it } from 'vitest';
import {
  canvasColor,
  canvasFile,
  canvasOf,
  canvasText,
  cardFilePath,
  GROUP,
  groupAround,
  highlightCard,
  highlightText,
  insideGroup,
  isCanvas,
  itemCard,
  linkCardText,
  newCanvasId,
  parseCanvas,
  refreshCards,
  TEXT_CARD,
  webAddress,
} from '@/lib/canvas';
import { noteDraft, noteFileName } from '@/lib/markdownCopies';

const card = (id: string, x: number, y: number, text: string) => ({ id, type: 'text', x, y, width: 200, height: 100, text });

describe('canvas', () => {
  it('knows a canvas note', () => {
    expect(isCanvas({ kind: 'note', type: 'canvas' })).toBe(true);
    expect(isCanvas({ kind: 'note', type: 'note' })).toBe(false);
    expect(isCanvas({ kind: 'source', type: 'canvas' })).toBe(false);
  });

  it('reads a board, cleaning what does not fit JSON Canvas', () => {
    const data = parseCanvas({
      nodes: [
        { id: 'a', type: 'text', x: 10.4, y: -3, width: 200, height: 100, text: 'Deuda' },
        { id: 'b', x: 'nope', text: 'no type, no size' },
        { id: 'a', type: 'text', x: 0, y: 0, width: 1, height: 1, text: 'repeated id' },
        { type: 'text', text: 'no id' },
        { id: 'g', type: 'group', x: 0, y: 0, width: 600, height: 400, label: 'Feria', color: '4' },
      ],
      edges: [
        { id: 'e1', fromNode: 'a', fromSide: 'right', toNode: 'b', toSide: 'sideways', label: 'fiar' },
        { id: 'e2', fromNode: 'a', toNode: 'missing' },
      ],
    });
    expect(data.nodes).toEqual([
      { id: 'a', type: 'text', x: 10, y: -3, width: 200, height: 100, text: 'Deuda' },
      { id: 'b', type: 'text', x: 0, y: 0, width: TEXT_CARD.width, height: TEXT_CARD.height, text: 'no type, no size' },
      // kinds Qipu does not show yet are kept as they are
      { id: 'g', type: 'group', x: 0, y: 0, width: 600, height: 400, label: 'Feria', color: '4' },
    ]);
    expect(data.edges).toEqual([{ id: 'e1', fromNode: 'a', fromSide: 'right', toNode: 'b', label: 'fiar' }]);
  });

  it('gives an empty board for missing or broken metadata', () => {
    expect(canvasOf({ metadata: {} })).toEqual({ nodes: [], edges: [] });
    expect(canvasOf({ metadata: { canvas: 'x' } })).toEqual({ nodes: [], edges: [] });
  });

  it('keeps an empty text card’s text', () => {
    expect(parseCanvas({ nodes: [card('a', 0, 0, '')] }).nodes[0].text).toBe('');
  });

  it('reads the cards top to bottom, left to right on one row', () => {
    const data = parseCanvas({
      nodes: [card('c', 0, 400, 'Third'), card('b', 300, 10, 'Second'), card('a', 0, 0, 'First'), card('e', 0, 600, '  ')],
    });
    expect(canvasText(data)).toBe('First\n\nSecond\n\nThird');
  });

  it('writes a .canvas file Obsidian reads', () => {
    const data = parseCanvas({ nodes: [card('a', 0, 0, 'Hola')], edges: [] });
    const file = canvasFile(data);
    expect(JSON.parse(file)).toEqual({ nodes: [card('a', 0, 0, 'Hola')], edges: [] });
    expect(file).toContain('\n\t"nodes"');
  });

  it('copies a canvas to Drive as <title>.canvas', () => {
    const note = {
      id: 'n1',
      kind: 'note' as const,
      type: 'canvas',
      title: 'Mapa: deudas',
      body: 'Hola',
      metadata: { canvas: { nodes: [card('a', 0, 0, 'Hola')], edges: [] } },
      createdAt: '2026-12-17T10:00:00Z',
      updatedAt: '2026-12-17T10:00:00Z',
      deletedAt: null,
    };
    const d = noteDraft(note, [], 'Untitled');
    expect(d.name).toBe('Mapa- deudas.canvas');
    expect(JSON.parse(d.content).nodes[0].text).toBe('Hola');
    expect(noteFileName('Mapa', 'Untitled')).toBe('Mapa.md');
  });

  it('makes ids that are not taken', () => {
    const id = newCanvasId();
    expect(id).toMatch(/^[0-9a-f]{16}$/);
    expect(newCanvasId([id])).not.toBe(id);
  });
});

describe('item and highlight cards', () => {
  const folders = { notes: 'Notas', references: 'Referencias' };
  const mayer = { id: 'i1', kind: 'source' as const, type: 'interview', title: 'Entrevista a Rosa', citekey: 'rosa2024', drive: null, deletedAt: null };
  const note = { id: 'n2', kind: 'note' as const, type: 'note', title: 'Ideas: deuda', citekey: null, drive: null, deletedAt: null };
  const highlight = { id: 'a1', itemId: 'i1', kind: 'highlight' as const, text: 'Los  vecinos\nfiaban', locator: 'p. 12', deletedAt: null };

  it('points item cards to the item’s file and keeps its id', () => {
    expect(itemCard('c1', mayer, { x: 1.4, y: 2 }, folders, 'Untitled')).toEqual({
      id: 'c1', type: 'file', x: 1, y: 2, width: 260, height: 76, file: 'Referencias/@rosa2024.md', 'qipu-id': 'i1',
    });
    expect(cardFilePath(note, folders, 'Untitled')).toBe('Notas/Ideas- deuda.md');
    expect(cardFilePath({ ...note, type: 'canvas', title: 'Mapa' }, folders, 'Untitled')).toBe('Notas/Mapa.canvas');
  });

  it('writes a highlight as its quote and citation, colored', () => {
    const card = highlightCard('c2', highlight, mayer, { x: 0, y: 0 }, '#F0E442');
    expect(card.text).toBe('> Los vecinos fiaban\n\n[@rosa2024, p. 12]');
    expect(card).toMatchObject({ type: 'text', color: '#F0E442', 'qipu-annotation': 'a1' });
    expect(highlightText({ ...highlight, kind: 'comment', text: 'Ver también' }, mayer)).toBe('Ver también\n\n[@rosa2024, p. 12]');
  });

  it('lists the items on the board in its text, so their Info shows the canvas', () => {
    const data = parseCanvas({
      nodes: [itemCard('c1', mayer, { x: 0, y: 0 }, folders, 'U'), itemCard('c3', note, { x: 0, y: 200 }, folders, 'U'), card('t', 0, 400, 'Mío')],
    });
    const items = new Map([mayer, note].map((i) => [i.id, i]));
    expect(canvasText(data, (id) => items.get(id))).toBe('@rosa2024\n\n[[Ideas: deuda]]\n\nMío');
  });

  it('brings cards up to date, and keeps what a deleted highlight had', () => {
    const board = parseCanvas({
      nodes: [
        { ...itemCard('c1', mayer, { x: 0, y: 0 }, folders, 'U'), file: 'old.md' },
        highlightCard('c2', highlight, mayer, { x: 0, y: 0 }, '#F0E442'),
        highlightCard('c3', { ...highlight, id: 'gone' }, mayer, { x: 0, y: 0 }, null),
      ],
    });
    const ctx = {
      item: (id: string) => (id === 'i1' ? mayer : undefined),
      annotation: (id: string) => (id === 'a1' ? { ...highlight, text: 'Los vecinos fiaban siempre' } : undefined),
      color: () => '#56B4E9',
      folders,
      untitled: 'U',
    };
    const out = refreshCards(board, ctx);
    expect(out.nodes[0].file).toBe('Referencias/@rosa2024.md');
    expect(out.nodes[1]).toMatchObject({ text: '> Los vecinos fiaban siempre\n\n[@rosa2024, p. 12]', color: '#56B4E9' });
    expect(out.nodes[2]).toBe(board.nodes[2]);
    expect(refreshCards(out, ctx)).toBe(out);
  });

  it('shows preset and hex colors, and nothing else', () => {
    expect(canvasColor('1')).toMatch(/^#[0-9a-f]{6}$/i);
    expect(canvasColor('#123abc')).toBe('#123abc');
    expect(canvasColor('7')).toBeNull();
    expect(canvasColor('red; background: url(x)')).toBeNull();
    expect(canvasColor(undefined)).toBeNull();
  });

  it('takes only http and https web addresses', () => {
    expect(webAddress(' https://example.org/a?b=1 ')).toBe('https://example.org/a?b=1');
    expect(webAddress('http://example.org')).toBe('http://example.org/');
    expect(webAddress('javascript:alert(1)')).toBeNull();
    expect(webAddress('example.org')).toBeNull();
    expect(webAddress('https://example.org and more words')).toBeNull();
  });

  it('draws a group around cards, and knows which cards are inside it', () => {
    const a = { x: 0, y: 0, width: 100, height: 50 };
    const b = { x: 200, y: 100, width: 100, height: 50 };
    const g = groupAround([a, b])!;
    const { padding, labelRoom } = GROUP;
    expect(g).toEqual({ x: -padding, y: -padding - labelRoom, width: 300 + 2 * padding, height: 150 + 2 * padding + labelRoom });
    expect(groupAround([])).toBeNull();
    expect(insideGroup(a, g) && insideGroup(b, g)).toBe(true);
    expect(insideGroup({ ...b, x: 250 }, g)).toBe(false);
  });

  it('puts group labels and link addresses in the text', () => {
    const data = parseCanvas({
      nodes: [
        { id: 'g', type: 'group', x: 0, y: 0, width: 400, height: 300, label: 'Feria' },
        { id: 'l', type: 'link', x: 20, y: 40, width: 200, height: 60, url: 'https://example.org/' },
        card('t', 20, 120, 'Deuda'),
      ],
    });
    expect(canvasText(data)).toBe('Feria\n\nhttps://example.org/\n\nDeuda');
  });

  it('shows a link card (from Obsidian) as a text card holding its link', () => {
    expect(linkCardText('https://example.org/news?id=1')).toBe('<https://example.org/news?id=1>');
    expect(linkCardText('javascript:alert(1)')).toBe('javascript:alert(1)'); // shown as words, never a link
    expect(linkCardText(undefined)).toBe('');
  });
});
