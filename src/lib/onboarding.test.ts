import { describe, expect, it } from 'vitest';
import { FIRST_VISIT, joinSteps, readOnboarding, stepsInLibrary } from './onboarding';

const pdf = { kind: 'bibliography', type: 'book', body: null } as const;
const note = (body: string, type = 'note') => ({ kind: 'note', type, body }) as const;

describe('readOnboarding', () => {
  it('is a first visit when the account keeps nothing', () => {
    expect(readOnboarding(undefined)).toEqual(FIRST_VISIT);
    expect(readOnboarding('x')).toEqual(FIRST_VISIT);
  });

  it('reads back what was saved, and drops what it does not know', () => {
    const state = { tour: true, list: false, done: ['text', 'cite'], tips: ['reader'] };
    expect(readOnboarding(JSON.parse(JSON.stringify(state)))).toEqual(state);
    expect(readOnboarding({ tour: true, done: ['cite', 'gone', 'text'], tips: 3 })).toEqual({ tour: true, list: true, done: ['text', 'cite'], tips: [] });
  });
});

describe('stepsInLibrary', () => {
  it('finds nothing in an empty library, nor in one with only an empty note', () => {
    expect(stepsInLibrary([], [])).toEqual([]);
    expect(stepsInLibrary([note('')], [])).toEqual([]);
  });

  it('ticks a text and a highlight, but not a drawing', () => {
    expect(stepsInLibrary([pdf], [{ kind: 'comment' }])).toEqual(['text']);
    expect(stepsInLibrary([pdf], [{ kind: 'highlight' }])).toEqual(['text', 'highlight']);
  });

  it('a note made from a highlight is not yet citing by oneself', () => {
    const made = note('@mauss1925\n\n> The gift obliges [@mauss1925, p. 17]\n\n');
    expect(stepsInLibrary([made], [])).toEqual(['note']);
    expect(stepsInLibrary([note(made.body + 'As in @geertz1973.')], [])).toEqual(['note', 'cite']);
  });

  it('leaves out canvases, and the steps already known', () => {
    expect(stepsInLibrary([note('@a1 @b2 [@c3, p. 4]', 'canvas')], [])).toEqual([]);
    expect(stepsInLibrary([pdf], [{ kind: 'highlight' }], ['text'])).toEqual(['highlight']);
  });

  it('joins steps in the order of the list', () => {
    expect(joinSteps(['cite'], ['text', 'cite'])).toEqual(['text', 'cite']);
  });
});
