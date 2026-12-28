import { describe, expect, it } from 'vitest';
import { aliasOf, learn, markOf, NOTHING, pdfDone, withTrash, type Kept, type PdfJob, type Waiting } from './marks';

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
    expect(markOf(from, learn(had, w, { state: 'already', itemId: 'i', inTrash: false, hasPdf: false }, [])).mark).toBe('nopdf');
  });
  it('another result with the same title and year, but another link, is not taken for it', () => {
    const kept = learn(NOTHING, capture, { state: 'saved', itemId: 'i' }, ['t:other']);
    expect(markOf(['t:a', 'l:review'], kept).mark).toBe('add');
  });
  it('follows its PDF, and remembers where one was refused', () => {
    const job: PdfJob = { id: 'c', urls: ['https://x.org/a.pdf'], got: false, tries: 1 };
    const kept = learn({ ...NOTHING, waiting: [capture], pdfs: [job] }, capture, { state: 'saved', itemId: 'i' }, []);
    expect(markOf(from, kept)).toMatchObject({ mark: 'nopdf', coming: true });
    const mine = kept.pdfs[0]!;
    expect(mine.itemId).toBe('i');
    expect(markOf(from, { ...kept, ...pdfDone(kept, mine, { state: 'attached', other: false }, ['l:pdf']) })).toMatchObject({ mark: 'saved', coming: false });
    // Another DOI in it: to be checked.
    expect(markOf(from, { ...kept, ...pdfDone(kept, mine, { state: 'attached', other: true }, []) }).mark).toBe('check');
    const refused: Kept = { ...kept, ...pdfDone(kept, mine, { state: 'failed', why: 'site' }, ['l:pdf']) };
    expect(markOf(from, refused)).toMatchObject({ mark: 'nopdf', coming: false });
    expect(aliasOf(['t:?', 'l:pdf'], refused.aliases)).toBe('i');
    expect(aliasOf(['t:a'], refused.aliases)).toBeUndefined();
  });
  it('fetches no second PDF for what was already there with one', () => {
    const pdfs: PdfJob[] = [{ id: 'c', urls: [], got: true, tries: 1 }];
    const after = (over: object) => learn({ ...NOTHING, pdfs }, capture, { state: 'already', itemId: 'i', inTrash: false, hasPdf: false, ...over }, []).pdfs;
    expect(after({})).toEqual([{ ...pdfs[0], itemId: 'i' }]);
    expect(after({ hasPdf: true })).toEqual([]);
    expect(after({ inTrash: true })).toEqual([]);
  });
});
