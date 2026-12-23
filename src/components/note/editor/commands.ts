// Formatting for the note editor: the bar's buttons and their keyboard shortcuts both use these.
// Everything writes plain Markdown.

import { insertNewlineContinueMarkupCommand } from '@codemirror/lang-markdown';
import { EditorSelection, type ChangeSpec, type EditorState, type StateCommand, type Transaction } from '@codemirror/state';
import type { EditorView, KeyBinding } from '@codemirror/view';

/** The lines touched by the main selection. */
function selectedLines(state: EditorState) {
  const { from, to } = state.selection.main;
  const first = state.doc.lineAt(from).number;
  const last = state.doc.lineAt(to).number;
  return Array.from({ length: last - first + 1 }, (_, i) => state.doc.line(first + i));
}

/** **bold** or *italic*: wrap the selection, or unwrap it if it already is; with nothing selected, put the cursor between the marks. */
export function toggleWrap(view: EditorView, mark: string): boolean {
  const { state } = view;
  const { from, to } = state.selection.main;
  const n = mark.length;
  const before = state.sliceDoc(from - n, from);
  const after = state.sliceDoc(to, to + n);
  if (before === mark && after === mark) {
    view.dispatch({ changes: [{ from: from - n, to: from }, { from: to, to: to + n }], selection: { anchor: from - n, head: to - n } });
  } else {
    view.dispatch({
      changes: [{ from, insert: mark }, { from: to, insert: mark }],
      selection: from === to ? { anchor: from + n } : { anchor: from + n, head: to + n },
    });
  }
  view.focus();
  return true;
}

const HEADING = /^(#{1,6})\s+/;
const LIST = /^(\s*)([-*+]|\d+[.)])\s+/;
const QUOTE = /^>\s?/;

/** Heading 1–3 on the selected lines (again: back to plain text). */
export function setHeading(view: EditorView, level: number): boolean {
  const lines = selectedLines(view.state);
  const all = lines.every((l) => HEADING.exec(l.text)?.[1].length === level);
  const changes: ChangeSpec[] = lines.map((l) => {
    const current = HEADING.exec(l.text);
    return { from: l.from, to: l.from + (current?.[0].length ?? 0), insert: all ? '' : `${'#'.repeat(level)} ` };
  });
  view.dispatch({ changes });
  view.focus();
  return true;
}

/** The phone's one heading button: title, subtitle, smaller subtitle, and back to plain text. */
export function cycleHeading(view: EditorView): boolean {
  const level = HEADING.exec(selectedLines(view.state)[0].text)?.[1].length ?? 0;
  return setHeading(view, Math.min(3, level + 1) === level || level > 3 ? level : level + 1);
}

/** Bullet list, numbered list or quote on the selected lines (again: removed). */
export function toggleLines(view: EditorView, kind: 'bullet' | 'ordered' | 'quote'): boolean {
  const lines = selectedLines(view.state).filter((l, i, all) => l.text.trim() || all.length === 1);
  const has = (text: string) =>
    kind === 'quote' ? QUOTE.test(text) : kind === 'bullet' ? /^\s*[-*+]\s+/.test(text) : /^\s*\d+[.)]\s+/.test(text);
  const remove = lines.every((l) => has(l.text));
  const changes: ChangeSpec[] = lines.map((l, i) => {
    if (kind === 'quote') {
      const current = QUOTE.exec(l.text);
      return remove ? { from: l.from, to: l.from + (current?.[0].length ?? 0) } : { from: l.from, insert: '> ' };
    }
    const current = LIST.exec(l.text);
    const indent = current?.[1] ?? '';
    const prefix = kind === 'bullet' ? '- ' : `${i + 1}. `;
    return { from: l.from, to: l.from + (current?.[0].length ?? 0), insert: remove ? indent : indent + prefix };
  });
  view.dispatch({ changes });
  view.focus();
  return true;
}

/** Start a [[link]] at the cursor (around the selected words, if any): the link picker opens. */
export function startLink(view: EditorView): boolean {
  const { from, to } = view.state.selection.main;
  const words = view.state.sliceDoc(from, to).replace(/[[\]|\n]/g, ' ').trim();
  view.dispatch({ changes: { from, to, insert: `[[${words}]]` }, selection: { anchor: from + 2 + words.length } });
  view.focus();
  return true;
}

/** Start a citation at the cursor: the "@" picker opens. */
export function startCite(view: EditorView): boolean {
  const { from, to } = view.state.selection.main;
  const prev = view.state.sliceDoc(from - 1, from);
  const insert = prev && !/[\s([;-]/.test(prev) ? ' @' : '@';
  view.dispatch({ changes: { from, to, insert }, selection: { anchor: from + insert.length } });
  view.focus();
  return true;
}

/** Start a #tag at the cursor: the tag picker opens. */
export function startTag(view: EditorView): boolean {
  const { from, to } = view.state.selection.main;
  const prev = view.state.sliceDoc(from - 1, from);
  const insert = prev && !/\s|\(|\[/.test(prev) ? ' #' : '#';
  view.dispatch({ changes: { from, to, insert }, selection: { anchor: from + insert.length } });
  view.focus();
  return true;
}

// Enter on an empty list item always leaves the list (or goes back to the outer list), also on the
// second item, where CodeMirror would otherwise turn the list into a spaced-out one.
const continueMarkup = insertNewlineContinueMarkupCommand({ nonTightLists: false });
/** A list item with nothing in it yet ("- ", "2. ", "- [ ] "), maybe inside a quote. */
const EMPTY_ITEM = /^[\s>]*([-*+]|\d+[.)])( \[[ xX]\])?\s*$/;

/**
 * Enter in Markdown: continues lists and quotes, like CodeMirror's own command. When Enter on an
 * empty item leaves the list, it also leaves a blank line after the list, so what is typed next
 * is a new paragraph. Without it, Markdown (Pandoc, Obsidian, the Word export) reads the next line
 * as part of the last item ("- dos\nUn párrafo." is one item, "dos Un párrafo.").
 */
export const insertNewlineInMarkdown: StateCommand = ({ state, dispatch }) => {
  let tr = null as Transaction | null;
  if (!continueMarkup({ state, dispatch: (t) => (tr = t) }) || !tr) return false;
  const after = tr.state;
  const line = after.doc.lineAt(after.selection.main.head);
  const leftList =
    state.selection.ranges.length === 1 &&
    EMPTY_ITEM.test(state.doc.lineAt(state.selection.main.head).text) &&
    /^[\s>]*$/.test(line.text) && // no marker left: out of every list
    line.number > 1 &&
    /[^\s>]/.test(after.doc.line(line.number - 1).text); // and no blank line above yet
  if (!leftList) {
    dispatch(tr);
    return true;
  }
  // The blank line keeps the quote's ">" when the list was inside a quote.
  const insert = line.text.trimEnd() + after.lineBreak;
  const blank = after.changes({ from: line.from, insert });
  dispatch(
    state.update({
      changes: tr.changes.compose(blank),
      selection: EditorSelection.cursor(after.selection.main.head + insert.length),
      scrollIntoView: true,
      userEvent: 'input',
    }),
  );
  return true;
};

/** Shortcuts, as in Google Docs where it has one (Mod = ⌘ on Mac, Ctrl elsewhere). */
export const formatKeymap: KeyBinding[] = [
  { key: 'Mod-b', run: (v) => toggleWrap(v, '**') },
  { key: 'Mod-i', run: (v) => toggleWrap(v, '*') },
  { key: 'Mod-Alt-1', run: (v) => setHeading(v, 1) },
  { key: 'Mod-Alt-2', run: (v) => setHeading(v, 2) },
  { key: 'Mod-Alt-3', run: (v) => setHeading(v, 3) },
  { key: 'Mod-Shift-8', run: (v) => toggleLines(v, 'bullet') },
  { key: 'Mod-Shift-7', run: (v) => toggleLines(v, 'ordered') },
  { key: 'Mod-Shift-.', run: (v) => toggleLines(v, 'quote') },
  { key: 'Mod-k', run: startLink },
  { key: 'Mod-Shift-e', run: startTag },
  { key: 'Enter', run: insertNewlineInMarkdown },
];

/** What the cursor is typing right now: a [[link]], an @citation or a #tag (the picker follows it). */
export interface Trigger {
  kind: 'link' | 'cite' | 'tag';
  /** Where the "[[", "@" or "#" starts, and where the replacement ends. */
  from: number;
  to: number;
  query: string;
}

export function findTrigger(state: EditorState): Trigger | null {
  const sel = state.selection.main;
  if (!sel.empty) return null;
  const line = state.doc.lineAt(sel.head);
  const before = line.text.slice(0, sel.head - line.from);
  const after = line.text.slice(sel.head - line.from);
  const link = /\[\[([^[\]\n|]*)$/.exec(before);
  if (link) {
    const close = /^[^[\]\n]*\]\]/.exec(after);
    return { kind: 'link', from: sel.head - link[0].length, to: sel.head + (close ? close[0].length : 0), query: link[1] };
  }
  // "@" after a space, "(", "[", ";" or "-" (not inside an e-mail address); the search may have
  // spaces ("@mauss hau") but no punctuation that ends a citation.
  const cite = /(^|[\s([;-])@([^\n,;[\]()@]{0,80})$/u.exec(before);
  if (cite) {
    const rest = cite[2].includes(' ') ? '' : (/^[\p{L}\p{N}_:.#$%&+?<>~/-]*/u.exec(after)?.[0] ?? '');
    return { kind: 'cite', from: sel.head - cite[2].length - 1, to: sel.head + rest.length, query: cite[2] };
  }
  const tag = /(^|[\s(\[])#([^\s#()[\]{},;:!?"'«»“”]*)$/.exec(before);
  if (tag) {
    const rest = /^[^\s#()[\]{},;:!?"'«»“”]*/.exec(after)?.[0] ?? '';
    return { kind: 'tag', from: sel.head - tag[2].length - 1, to: sel.head + rest.length, query: tag[2] };
  }
  return null;
}
