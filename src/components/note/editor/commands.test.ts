import { EditorState } from '@codemirror/state';
import { describe, expect, it } from 'vitest';
import { findTrigger } from './commands';

/** The trigger with the cursor at "|". */
const at = (text: string) => {
  const pos = text.indexOf('|');
  return findTrigger(EditorState.create({ doc: text.replace('|', ''), selection: { anchor: pos } }));
};

describe('findTrigger', () => {
  it('opens the citation picker for "@" after a space, "[" or "-"', () => {
    expect(at('El don @mau|')).toEqual({ kind: 'cite', from: 7, to: 11, query: 'mau' });
    expect(at('[see @|')).toMatchObject({ kind: 'cite', query: '' });
    expect(at('[-@ma|')).toMatchObject({ kind: 'cite', query: 'ma' });
    expect(at('@mauss hau|')).toMatchObject({ kind: 'cite', query: 'mauss hau' });
    // The rest of a key after the cursor is replaced too.
    expect(at('[@mau|ss1925]')).toMatchObject({ kind: 'cite', from: 1, to: 11 });
  });

  it('not in e-mail addresses or after punctuation that ends a citation', () => {
    expect(at('ana@ejemplo|')).toBeNull();
    expect(at('[@mauss1925, p. 8|')).toBeNull();
  });

  it('still finds [[links]] and #tags', () => {
    expect(at('[[Ess|')).toMatchObject({ kind: 'link', query: 'Ess' });
    expect(at('ver #and|')).toMatchObject({ kind: 'tag', query: 'and' });
  });
});
