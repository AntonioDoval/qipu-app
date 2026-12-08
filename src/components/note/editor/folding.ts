// Collapsing headings and lists, like Obsidian: an arrow to the left of a heading hides its
// section (up to the next heading of the same or a higher level); an arrow by a list item hides
// its sub-items. Nothing else folds. Which parts are collapsed is remembered per note, in this
// browser only (it is a viewing convenience, not part of the note).

import { codeFolding, foldEffect, foldGutter, foldKeymap, foldService, foldable, foldedRanges, foldNodeProp, unfoldEffect } from '@codemirror/language';
import { Prec, RangeSet, type EditorState, type Extension } from '@codemirror/state';
import { EditorView, GutterMarker, gutterLineClass, keymap } from '@codemirror/view';

const HEADING = /^(#{1,6})[ \t]/;
const LIST_ITEM = /^([ \t]*)(?:[-*+]|\d+[.)])[ \t]/;
const FENCE = /^[ \t]*(```|~~~)/;

const indentOf = (text: string) => {
  let width = 0;
  for (const ch of text) {
    if (ch === ' ') width++;
    else if (ch === '\t') width += 4;
    else break;
  }
  return width;
};

/** Lines inside fenced code blocks look like headings or lists but are not. */
function inFence(state: EditorState, lineNumber: number): boolean {
  let open = false;
  for (let n = 1; n < lineNumber; n++) if (FENCE.test(state.doc.line(n).text)) open = !open;
  return open;
}

/** What collapsing this line hides (from the end of the line), or null if nothing. */
export function foldRange(state: EditorState, lineStart: number): { from: number; to: number } | null {
  const doc = state.doc;
  const line = doc.lineAt(lineStart);
  const heading = HEADING.exec(line.text);
  const item = heading ? null : LIST_ITEM.exec(line.text);
  if (!heading && !item) return null;
  if (inFence(state, line.number)) return null;

  let lastContent = line.number;
  if (heading) {
    // The section: until the next heading of the same or a higher level.
    const level = heading[1].length;
    let fenced = false;
    for (let n = line.number + 1; n <= doc.lines; n++) {
      const text = doc.line(n).text;
      if (FENCE.test(text)) fenced = !fenced;
      const next = !fenced && HEADING.exec(text);
      if (next && next[1].length <= level) break;
      if (text.trim()) lastContent = n;
    }
  } else {
    // The sub-items: the lines below that are indented further (blank lines in between count).
    const base = indentOf(line.text);
    for (let n = line.number + 1; n <= doc.lines; n++) {
      const text = doc.line(n).text;
      if (!text.trim()) continue;
      if (indentOf(text) <= base) break;
      lastContent = n;
    }
  }
  return lastContent > line.number ? { from: line.to, to: doc.line(lastContent).to } : null;
}

/** Markdown's own folding (paragraphs, quotes, code…) is turned off: only headings and lists fold. */
export const noSyntaxFolding = foldNodeProp.add((type) => (type.isTop ? undefined : () => null));

function chevron(open: boolean): HTMLElement {
  const el = document.createElement('span');
  el.className = open ? 'cm-fold-arrow' : 'cm-fold-arrow cm-fold-closed';
  el.innerHTML =
    '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
  return el;
}

/** Heading lines are taller: their arrow row gets the level, so the arrow sits level with the text. */
class HeadingRow extends GutterMarker {
  constructor(readonly level: number) {
    super();
    this.elementClass = `cm-gutter-h${level}`;
  }
  eq(other: GutterMarker) {
    return other instanceof HeadingRow && other.level === this.level;
  }
}
const headingRows = [1, 2, 3, 4, 5, 6].map((n) => new HeadingRow(n));
const headingRowClasses = gutterLineClass.compute(['doc'], (state) => {
  const marks = [];
  let fenced = false;
  for (let n = 1; n <= state.doc.lines; n++) {
    const line = state.doc.line(n);
    if (FENCE.test(line.text)) fenced = !fenced;
    const h = !fenced && HEADING.exec(line.text);
    if (h) marks.push(headingRows[Math.min(h[1].length, 3) - 1].range(line.from));
  }
  return RangeSet.of(marks);
});

const storageKey = (noteId: string) => `qipu.folds.${noteId}`;

/** The lines that start a collapsed part, to remember. */
function foldedLines(state: EditorState): number[] {
  const lines: number[] = [];
  foldedRanges(state).between(0, state.doc.length, (from) => {
    lines.push(state.doc.lineAt(from).number);
  });
  return lines;
}

/** Collapse again what was collapsed the last time this note was open here. */
export function restoreFolds(view: EditorView, noteId: string | undefined) {
  if (!noteId) return;
  let lines: number[] = [];
  try {
    lines = JSON.parse(localStorage.getItem(storageKey(noteId)) ?? '[]');
  } catch {
    return;
  }
  const effects = lines
    .filter((n) => Number.isInteger(n) && n >= 1 && n <= view.state.doc.lines)
    .map((n) => {
      const line = view.state.doc.line(n);
      return foldable(view.state, line.from, line.to);
    })
    .filter((r): r is { from: number; to: number } => !!r)
    .map((r) => foldEffect.of(r));
  if (effects.length) view.dispatch({ effects });
}

export function folding(noteId: () => string | undefined, labels: { fold: string; unfold: string; folded: string }): Extension {
  return [
    Prec.high(foldService.of((state, lineStart) => foldRange(state, lineStart))),
    codeFolding({
      placeholderDOM: (_view, onclick) => {
        const el = document.createElement('button');
        el.type = 'button';
        el.className = 'cm-foldPlaceholder';
        el.textContent = '…';
        el.title = labels.folded;
        el.setAttribute('aria-label', labels.folded);
        el.onclick = onclick;
        return el;
      },
    }),
    foldGutter({
      markerDOM: (open) => {
        const el = chevron(open);
        el.title = open ? labels.fold : labels.unfold;
        return el;
      },
    }),
    headingRowClasses,
    keymap.of(foldKeymap),
    // Remember what is collapsed, per note.
    EditorView.updateListener.of((u) => {
      const id = noteId();
      if (!id) return;
      const foldsChanged = u.transactions.some((tr) => tr.effects.some((e) => e.is(foldEffect) || e.is(unfoldEffect)));
      if (!foldsChanged && !u.docChanged) return;
      try {
        const lines = foldedLines(u.state);
        if (lines.length) localStorage.setItem(storageKey(id), JSON.stringify(lines));
        else localStorage.removeItem(storageKey(id));
      } catch {
        // Storage blocked (private window): collapsing still works, it is just not remembered.
      }
    }),
  ];
}
