import { describe, expect, it } from 'vitest';
import { canvasFile, canvasOf, canvasText, isCanvas, newCanvasId, parseCanvas, TEXT_CARD } from '@/lib/canvas';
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
