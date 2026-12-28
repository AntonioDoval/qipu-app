import { describe, expect, it } from 'vitest';
import { learn, markOf, NOTHING, withTrash, type Kept, type Waiting } from './marks';

const from = ['t:a', 'l:b'];
const capture: Waiting = { id: 'c', type: 'book', title: 'T', csl: {}, projectIds: [], tags: [], anyway: false, from };

describe('what the + Qipu button says', () => {
  it('goes from adding to saved, to the trash and back', () => {
    expect(markOf(from, NOTHING).mark).toBe('add');
    let kept: Kept = { ...NOTHING, waiting: [capture] };
    expect(markOf(from, kept).mark).toBe('wait');
    // Saved with another title and no link: only the alias says it is this result.
    kept = learn(kept, capture, { state: 'saved', itemId: 'i' }, ['t:other']);
    expect(markOf(from, kept)).toMatchObject({ mark: 'nopdf', item: { id: 'i' } });
    expect(markOf(['t:other'], kept).mark).toBe('nopdf');
    kept = { ...kept, known: withTrash(kept.known, 'i', true) };
    expect(markOf(from, kept).mark).toBe('trash');
    kept = { ...kept, known: [{ id: 'i', pdf: true, trash: false, keys: ['t:other'] }] };
    expect(markOf(from, kept).mark).toBe('saved');
    // Deleted for good in Qipu.
    expect(markOf(from, { ...kept, known: [] }).mark).toBe('add');
  });
  it('asks to check only what was saved from the list alone', () => {
    const w = { ...capture, check: true };
    expect(markOf(from, learn(NOTHING, w, { state: 'saved', itemId: 'i' }, [])).mark).toBe('check');
    const had: Kept = { ...NOTHING, known: [{ id: 'i', pdf: false, trash: false, keys: ['d:x'] }] };
    expect(markOf(from, learn(had, w, { state: 'already', itemId: 'i' }, [])).mark).toBe('nopdf');
  });
  it('another result with the same title and year, but another link, is not taken for it', () => {
    const kept = learn(NOTHING, capture, { state: 'saved', itemId: 'i' }, ['t:other']);
    expect(markOf(['t:a', 'l:review'], kept).mark).toBe('add');
  });
});
