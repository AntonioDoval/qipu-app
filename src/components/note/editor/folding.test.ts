import { describe, expect, it } from 'vitest';
import { EditorState } from '@codemirror/state';
import { foldRange } from './folding';

const text = [
  '# Uno', //            1
  'Texto.', //           2
  '', //                 3
  '## Uno.a', //         4
  '- item', //           5
  '  - sub 1', //        6
  '', //                 7
  '  - sub 2', //        8
  '- otro', //           9
  '', //                 10
  '```', //              11
  '# no es título', //   12
  '```', //              13
  '# Dos', //            14
  'Fin.', //             15
].join('\n');
const state = EditorState.create({ doc: text });
const hidden = (line: number) => {
  const r = foldRange(state, state.doc.line(line).from);
  return r ? [state.doc.lineAt(r.from).number, state.doc.lineAt(r.to).number] : null;
};

describe('collapsing headings and lists', () => {
  it('a heading hides its section, up to the next heading of the same or a higher level', () => {
    expect(hidden(1)).toEqual([1, 13]); // the fenced "# no es título" is not a heading
    expect(hidden(4)).toEqual([4, 13]);
    expect(hidden(14)).toEqual([14, 15]);
  });

  it('a list item hides its sub-items (blank lines in between count), others do not fold', () => {
    expect(hidden(5)).toEqual([5, 8]);
    expect(hidden(6)).toBeNull();
    expect(hidden(9)).toBeNull();
    expect(hidden(2)).toBeNull();
    expect(hidden(12)).toBeNull();
  });
});
