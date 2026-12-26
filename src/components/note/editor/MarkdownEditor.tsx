'use client';

// The note's text: CodeMirror 6 with Markdown, live preview, the formatting shortcuts and the
// [[link]] / @citation / #tag picker. The text itself is always plain Markdown.

import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import { markdown, markdownLanguage } from '@codemirror/lang-markdown';
import { HighlightStyle, syntaxHighlighting } from '@codemirror/language';
import { EditorState, Prec, StateEffect, StateField, Transaction } from '@codemirror/state';
import { textChange } from '@/lib/mergeText';
import { Decoration, EditorView, keymap, placeholder as placeholderExt, type DecorationSet } from '@codemirror/view';
import { tags } from '@lezer/highlight';
import { findTrigger, formatKeymap, type Trigger } from './commands';
import { folding, noSyntaxFolding, restoreFolds } from './folding';
import { livePreview, refreshPreview, type PreviewOptions } from './livePreview';

const highlight = HighlightStyle.define([
  { tag: tags.strong, class: 'cm-strong' },
  { tag: tags.emphasis, class: 'cm-em' },
  { tag: tags.strikethrough, class: 'cm-strike' },
  { tag: tags.monospace, class: 'cm-code' },
  { tag: tags.processingInstruction, class: 'cm-mark' },
  { tag: tags.url, class: 'cm-url' },
]);

/** The matches of the panel's search, marked in the text (the current one stronger). */
const setMatches = StateEffect.define<{ ranges: { from: number; to: number }[]; current: number }>();
const matchMark = Decoration.mark({ class: 'cm-match' });
const currentMark = Decoration.mark({ class: 'cm-match cm-match-current' });
const matches = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(set, tr) {
    let next = set.map(tr.changes);
    for (const e of tr.effects) {
      if (e.is(setMatches)) {
        const len = tr.state.doc.length;
        next = Decoration.set(
          e.value.ranges
            .filter((r) => r.to <= len && r.from < r.to)
            .map((r, i) => (i === e.value.current ? currentMark : matchMark).range(r.from, r.to)),
        );
      }
    }
    return next;
  },
  provide: (f) => EditorView.decorations.from(f),
});

/** What a click on something in the text opens. */
export type OpenTarget =
  | { kind: 'link'; title: string }
  | { kind: 'passage'; annotationId: string }
  | { kind: 'external'; href: string }
  | { kind: 'tag'; path: string }
  /** A citation shown in the style: where it starts in the text, and where it is on screen. */
  | { kind: 'cite'; pos: number; at: { left: number; top: number; bottom: number } };

export interface EditorHandle {
  /** Run a formatting command (the bar's buttons). */
  run: (command: (view: EditorView) => boolean) => void;
  /** Replace a range (the picker's choice) and put the cursor after it, or at `cursor`. */
  replace: (from: number, to: number, text: string, cursor?: number) => void;
  /** Change a range without moving the cursor or the focus (edits made from a citation's card). */
  change: (from: number, to: number, text: string) => void;
  /** Several changes at once (positions in the current text), undone together with one ⌘Z. */
  changeMany: (changes: { from: number; to: number; insert: string }[]) => void;
  /** The text changed outside the editor: the cursor stays where it is, and ⌘Z doesn't undo it. */
  update: (text: string) => void;
  focus: () => void;
  /** Put the cursor at the end of the text, ready to write. */
  focusEnd: () => void;
  /** Mark the search matches (current: the one to bring into view, or -1). */
  showMatches: (ranges: { from: number; to: number }[], current: number) => void;
}

/** Keys the picker wants while it is open (arrows, Enter, Shift+Enter, Tab, Escape). Return true if handled. */
export type PickerKeys = (key: 'up' | 'down' | 'enter' | 'shiftEnter' | 'escape') => boolean;

const PICKER_KEYS = { ArrowUp: 'up', ArrowDown: 'down', Enter: 'enter', 'Shift-Enter': 'shiftEnter', Tab: 'enter', Escape: 'escape' } as const;

export const MarkdownEditor = forwardRef<
  EditorHandle,
  {
    initial: string;
    onChange: (text: string) => void;
    preview: PreviewOptions;
    onOpen: (target: OpenTarget) => void;
    /** The [[link]], @citation or #tag being typed (null: none), with where to show the picker. */
    onTrigger: (trigger: Trigger | null, at: { left: number; top: number; bottom: number } | null) => void;
    pickerKeys: PickerKeys;
    placeholder: string;
    label: string;
    /** Remembers which headings and lists are collapsed in this note. */
    noteId?: string;
    foldLabels: { fold: string; unfold: string; folded: string };
    /**
     * Files dropped into the text. They never go into the note as they are (every item lives in
     * the library): the note sends them to the library, and `insert` later puts text (its
     * citation) where they were dropped, following any writing done meanwhile.
     */
    onFiles?: (files: File[], insert: (text: string) => void) => void;
  }
>(function MarkdownEditor(props, ref) {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  /** Where files were dropped, kept in step with the text until their item is saved. */
  const drops = useRef(new Set<{ pos: number }>());
  // Latest props for CodeMirror's callbacks (registered once).
  const latest = useRef(props);
  useEffect(() => {
    latest.current = props;
  });

  useEffect(() => {
    if (!host.current) return;
    const v = new EditorView({
      parent: host.current,
      state: EditorState.create({
        doc: latest.current.initial,
        extensions: [
          history(),
          Prec.highest(
            keymap.of(
              (Object.keys(PICKER_KEYS) as (keyof typeof PICKER_KEYS)[]).map((key) => ({
                key,
                run: () => latest.current.pickerKeys(PICKER_KEYS[key]),
              })),
            ),
          ),
          Prec.high(keymap.of(formatKeymap)),
          keymap.of([...defaultKeymap, ...historyKeymap, indentWithTab]),
          markdown({ base: markdownLanguage, extensions: [{ props: [noSyntaxFolding] }] }),
          folding(() => latest.current.noteId, latest.current.foldLabels),
          syntaxHighlighting(highlight),
          EditorView.lineWrapping,
          livePreview(() => latest.current.preview),
          matches,
          placeholderExt(latest.current.placeholder),
          EditorView.contentAttributes.of({ 'aria-label': latest.current.label, spellcheck: 'true' }),
          EditorView.updateListener.of((u) => {
            if (u.docChanged) latest.current.onChange(u.state.doc.toString());
            if (u.docChanged) for (const d of drops.current) d.pos = u.changes.mapPos(d.pos);
            if (u.docChanged || u.selectionSet || u.focusChanged) {
              const trigger = u.view.hasFocus ? findTrigger(u.state) : null;
              const at = trigger ? u.view.coordsAtPos(trigger.from) : null;
              latest.current.onTrigger(trigger, at ? { left: at.left, top: at.top, bottom: at.bottom } : null);
            }
          }),
          EditorView.domEventHandlers({
            // CodeMirror would paste a dropped file's text into the note (and drop a PDF silently).
            // Instead it goes to the library, like a file dropped anywhere else in Qipu.
            drop: (e, v) => {
              const files = [...(e.dataTransfer?.files ?? [])];
              if (!files.length) return false;
              e.preventDefault();
              const onFiles = latest.current.onFiles;
              if (!onFiles) return true;
              const drop = { pos: v.posAtCoords({ x: e.clientX, y: e.clientY }, false) };
              drops.current.add(drop);
              onFiles(files, (text) => {
                const ed = view.current;
                if (!ed) return;
                const pos = Math.min(drop.pos, ed.state.doc.length);
                const before = pos > 0 ? ed.state.sliceDoc(pos - 1, pos) : '';
                const after = ed.state.sliceDoc(pos, pos + 1);
                const insert = `${before && !/\s/.test(before) ? ' ' : ''}${text}${after && !/[\s.,;:)\]]/.test(after) ? ' ' : ''}`;
                ed.dispatch({ changes: { from: pos, insert } });
                drop.pos = pos + insert.length; // a second file dropped together follows the first
              });
              return true;
            },
            mousedown: (e, v) => {
              const cite = (e.target as HTMLElement | null)?.closest?.('.cm-cite') as HTMLElement | null;
              if (cite && e.button === 0) {
                e.preventDefault();
                const r = cite.getBoundingClientRect();
                latest.current.onOpen({ kind: 'cite', pos: v.posAtDOM(cite), at: { left: r.left, top: r.top, bottom: r.bottom } });
                return true;
              }
              const el = (e.target as HTMLElement | null)?.closest?.('.cm-wikilink, .cm-passage, .cm-extlink, .cm-tag') as HTMLElement | null;
              if (!el || e.button !== 0) return false;
              // On the line being edited a click places the cursor; ⌘/Ctrl+click always opens.
              const pos = v.posAtDOM(el);
              const line = v.state.doc.lineAt(pos).number;
              const editing =
                v.hasFocus &&
                v.state.selection.ranges.some((r) => v.state.doc.lineAt(r.from).number <= line && v.state.doc.lineAt(r.to).number >= line);
              if (editing && !(e.metaKey || e.ctrlKey)) return false;
              e.preventDefault();
              const d = el.dataset;
              if (d.annotation) latest.current.onOpen({ kind: 'passage', annotationId: d.annotation });
              else if (d.href) latest.current.onOpen({ kind: 'external', href: d.href });
              else if (d.title) latest.current.onOpen({ kind: 'link', title: d.title });
              else if (d.tag) latest.current.onOpen({ kind: 'tag', path: d.tag });
              return true;
            },
          }),
        ],
      }),
    });
    view.current = v;
    restoreFolds(v, latest.current.noteId);
    return () => {
      v.destroy();
      view.current = null;
    };
  }, []);

  // Redraw when tag colors or titles change (they come from the library, outside the editor).
  useEffect(() => {
    view.current?.dispatch({ effects: refreshPreview.of(null) });
  }, [props.preview]);

  useImperativeHandle(ref, () => ({
    run: (command) => {
      if (view.current) command(view.current);
    },
    replace: (from, to, text, cursor) => {
      const v = view.current;
      if (!v) return;
      v.dispatch({ changes: { from, to, insert: text }, selection: { anchor: cursor ?? from + text.length }, scrollIntoView: true });
      v.focus();
    },
    change: (from, to, text) => view.current?.dispatch({ changes: { from, to, insert: text } }),
    changeMany: (changes) => view.current?.dispatch({ changes }),
    update: (text) => {
      const changes = view.current && textChange(view.current.state.doc.toString(), text);
      if (changes) view.current!.dispatch({ changes, annotations: Transaction.addToHistory.of(false) });
    },
    focus: () => view.current?.focus(),
    focusEnd: () => {
      const v = view.current;
      if (!v) return;
      v.dispatch({ selection: { anchor: v.state.doc.length }, scrollIntoView: true });
      v.focus();
    },
    showMatches: (ranges, current) => {
      const v = view.current;
      if (!v) return;
      const at = ranges[current];
      v.dispatch({
        effects: [
          setMatches.of({ ranges, current }),
          ...(at ? [EditorView.scrollIntoView(at.from, { y: 'center' })] : []),
        ],
        // The current match is also selected, so typing or ⌘C acts on it.
        ...(at ? { selection: { anchor: at.from, head: at.to } } : {}),
      });
    },
  }));

  return <div ref={host} className="qipu-md" />;
});
