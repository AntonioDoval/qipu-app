import { markdown, markdownLanguage } from '@codemirror/lang-markdown';
import { EditorState, type Transaction } from '@codemirror/state';
import { describe, expect, it } from 'vitest';
import { findTrigger, insertNewlineInMarkdown } from './commands';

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

/** Press Enter with the cursor at "|"; the text after, with the cursor at "|". */
const enter = (text: string) => {
  const pos = text.indexOf('|');
  let state = EditorState.create({
    doc: text.replace('|', ''),
    selection: { anchor: pos },
    extensions: [markdown({ base: markdownLanguage })],
  });
  const handled = insertNewlineInMarkdown({ state, dispatch: (tr: Transaction) => (state = tr.state) });
  if (!handled) return null;
  const head = state.selection.main.head;
  return state.sliceDoc(0, head) + '|' + state.sliceDoc(head);
};

describe('Enter in lists', () => {
  it('continues a list', () => {
    expect(enter('- uno|')).toBe('- uno\n- |');
    expect(enter('1. uno|')).toBe('1. uno\n2. |');
  });

  it('on an empty item, leaves the list with a blank line, so the next text is a new paragraph', () => {
    expect(enter('- uno\n- dos\n- |')).toBe('- uno\n- dos\n\n|');
    expect(enter('1. uno\n2. dos\n3. |')).toBe('1. uno\n2. dos\n\n|');
    expect(enter('- [ ] uno\n- [ ] |')).toBe('- [ ] uno\n\n|');
    // Also on the second item (CodeMirror alone would space the list out instead).
    expect(enter('- uno\n- |')).toBe('- uno\n\n|');
    // An empty item between others: the rest becomes a new list after the paragraph.
    expect(enter('- uno\n- |\n- tres')).toBe('- uno\n\n|\n- tres');
  });

  it('adds no second blank line when there is one already', () => {
    expect(enter('- uno\n\n- dos\n\n- |')).toBe('- uno\n\n- dos\n\n|');
  });

  it('inside a quote, the blank line keeps the ">"', () => {
    expect(enter('> - uno\n> - |')).toBe('> - uno\n>\n> |');
  });

  it('on an empty sub-item, goes back to the outer list', () => {
    expect(enter('- uno\n  - dos\n  - |')).toBe('- uno\n  - dos\n- |');
    expect(enter('1. uno\n   - dos\n   - |')).toBe('1. uno\n   - dos\n2. |');
  });

  it('outside lists and quotes, leaves Enter to the editor', () => {
    expect(enter('Un párrafo.|')).toBeNull();
  });
});
