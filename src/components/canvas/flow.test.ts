import { describe, expect, it } from 'vitest';
import { parseCanvas } from '@/lib/canvas';
import { fromFlow, toFlow } from './flow';

describe('canvas board ⇄ JSON Canvas', () => {
  const data = parseCanvas({
    nodes: [
      { id: 'a', type: 'text', x: 0, y: 0, width: 200, height: 100, text: 'Deuda', color: '2' },
      { id: 'g', type: 'group', x: -50, y: -50, width: 600, height: 400, label: 'Feria' },
      { id: 'l', type: 'link', x: 700, y: 0, width: 280, height: 72, url: 'https://example.org/' },
      { id: 'f', type: 'file', x: 700, y: 200, width: 280, height: 96, file: 'Otro/archivo.pdf' },
    ],
    edges: [{ id: 'e', fromNode: 'a', fromSide: 'right', toNode: 'g', toSide: 'left', label: 'fiar', toEnd: 'none' }],
  });

  it('comes back unchanged when nothing moved', () => {
    const { nodes, edges } = toFlow(data);
    expect(nodes.map((n) => n.type)).toEqual(['text', 'group', 'link', 'other']);
    expect(fromFlow(nodes, edges)).toEqual(data);
  });

  it('keeps new places, sizes and sides, and drops arrows to cards that are gone', () => {
    const { nodes, edges } = toFlow(data);
    const moved = [{ ...nodes[0], position: { x: 10.6, y: 20.2 }, width: 250.4 }, ...nodes.slice(1)];
    const rejoined = [{ ...edges[0], sourceHandle: 'bottom', targetHandle: 'top' }];
    const out = fromFlow(moved, rejoined);
    expect(out.nodes[0]).toMatchObject({ x: 11, y: 20, width: 250, height: 100, color: '2' });
    expect(out.edges[0]).toEqual({ id: 'e', fromNode: 'a', fromSide: 'bottom', toNode: 'g', toSide: 'top', label: 'fiar', toEnd: 'none' });
    expect(fromFlow([nodes[0]], edges).edges).toEqual([]);
  });
});
