import { describe, expect, it, vi } from 'vitest';
import type { Item } from '@/data';
import { citationPreview } from './citationPreview';

const item = (id: string, citekey: string) => ({ id, citekey, deletedAt: null }) as Item;

describe('citationPreview', () => {
  it('renders known citations with every cited work, keeps results, and leaves unknown keys out', () => {
    const clusters = vi.fn((items: Item[], list: { parts: { id: string; locator: string | null }[] }[]) =>
      list.map((c) => ({ html: `${items.length}:${c.parts.map((p) => `${p.id}@${p.locator}`).join('+')}`, text: '', markdown: '' })),
    );
    const show = citationPreview([item('m', 'mauss1925'), item('k', 'malinowski1922')], clusters);
    const doc = 'A [@mauss1925, p. 81] y @malinowski1922. [@nadie2000]';
    expect(show('[@mauss1925, p. 81]', () => doc)?.html).toBe('2:m@p. 81');
    expect(show('@malinowski1922', () => doc)?.html).toBe('2:k@null');
    expect(show('[@nadie2000]', () => doc)).toBeNull();
    show('[@mauss1925, p. 81]', () => doc);
    expect(clusters).toHaveBeenCalledTimes(2);
    // A new work cited: everything is rendered again (it may change "1925" into "1925a").
    show('[@mauss1925, p. 81]', () => `${doc} [@mauss1925]`);
    expect(clusters).toHaveBeenCalledTimes(2);
    show('[@mauss1925, p. 81]', () => 'A [@mauss1925, p. 81]');
    expect(clusters).toHaveBeenCalledTimes(3);
  });
});
