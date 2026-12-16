// "Live preview", like Obsidian: Markdown looks formatted while you write. The marks themselves
// (#, **, >, [[ ]], link addresses) are hidden except on the lines where the cursor is, so the
// text stays plain Markdown and can always be edited by hand. Citations ([@mauss1925, p. 81])
// read in the chosen style, "(Mauss, 1925, p. 81)", except while the cursor is on them.

import { syntaxTree } from '@codemirror/language';
import { type Range, StateEffect } from '@codemirror/state';
import { Decoration, type DecorationSet, type EditorView, ViewPlugin, type ViewUpdate, WidgetType } from '@codemirror/view';
import { annotationIdOf } from '@/lib/noteFrom';
import { parseCitations } from '@/lib/pandocCite';

export interface PreviewOptions {
  /** A tag's colors (background, text), or null for the plain look. */
  tagStyle: (path: string) => { background: string; color: string } | null;
  /** Does an item or note with this title exist? (Missing ones look different and create a note.) */
  linkExists: (title: string) => boolean;
  /** A citation as written ("[@mauss1925, p. 81]") in the chosen style (HTML), or null if a key is unknown. */
  citation?: (raw: string, doc: () => string) => { html: string; text: string } | null;
}

/** Ask the preview to redraw (e.g. tag colors or titles changed outside the editor). */
export const refreshPreview = StateEffect.define<null>();

// Same rules as the data layer (src/lib/notes.ts): "#tag" after a space or bracket, [[Title|shown]].
const TAG = /(^|[\s(\[])#([^\s#()[\]{},;:!?"'«»“”]+)/g;
const TRAILING = /[./]+$/;
const WIKI = /\[\[([^\[\]\n|]+?)(\|([^\[\]\n]*))?\]\]/g;

class BulletWidget extends WidgetType {
  eq() {
    return true;
  }
  toDOM() {
    const el = document.createElement('span');
    el.className = 'cm-bullet';
    el.textContent = '•';
    return el;
  }
}
const bullet = Decoration.replace({ widget: new BulletWidget() });

/** citeproc's HTML as DOM, keeping only text and italics, bold, small caps, super- and subscript. */
function richText(html: string, into: HTMLElement) {
  const keep: Record<string, string> = { I: 'i', EM: 'i', B: 'b', STRONG: 'b', SUP: 'sup', SUB: 'sub' };
  const copy = (from: Node, to: HTMLElement) => {
    for (const n of Array.from(from.childNodes)) {
      if (n.nodeType === Node.TEXT_NODE) to.append(n.textContent ?? '');
      else if (n instanceof HTMLElement) {
        const tag = keep[n.tagName];
        const smallCaps = n.style.fontVariant === 'small-caps';
        if (tag || smallCaps) {
          const el = document.createElement(tag ?? 'span');
          if (smallCaps) el.style.fontVariant = 'small-caps';
          copy(n, el);
          to.append(el);
        } else copy(n, to);
      }
    }
  };
  copy(new DOMParser().parseFromString(html, 'text/html').body, into);
}

class CiteWidget extends WidgetType {
  constructor(
    readonly html: string,
    readonly raw: string,
  ) {
    super();
  }
  eq(other: CiteWidget) {
    return other.html === this.html && other.raw === this.raw;
  }
  toDOM() {
    const el = document.createElement('span');
    el.className = 'cm-cite';
    el.title = this.raw;
    el.dataset.cite = this.raw;
    richText(this.html, el);
    return el;
  }
  ignoreEvent() {
    return false;
  }
}
const hidden = Decoration.replace({});

/** Lines that show their raw Markdown: where the cursor or selection is (only while editing). */
function activeLines(view: EditorView): Set<number> {
  const lines = new Set<number>();
  if (!view.hasFocus) return lines;
  const doc = view.state.doc;
  for (const r of view.state.selection.ranges) {
    for (let n = doc.lineAt(r.from).number; n <= doc.lineAt(r.to).number; n++) lines.add(n);
  }
  return lines;
}

function build(view: EditorView, options: () => PreviewOptions): DecorationSet {
  const { doc } = view.state;
  const opts = options();
  const active = activeLines(view);
  const isActive = (pos: number) => active.has(doc.lineAt(pos).number);
  const out: Range<Decoration>[] = [];
  const hide = (from: number, to: number) => {
    if (to > from) out.push(hidden.range(from, to));
  };
  const lineClass = (pos: number, cls: string) => out.push(Decoration.line({ class: cls }).range(doc.lineAt(pos).from));
  const code: [number, number][] = [];
  const inCode = (pos: number) => code.some(([a, b]) => pos >= a && pos < b);
  const spaceAfter = (pos: number) => (doc.sliceString(pos, pos + 1) === ' ' ? pos + 1 : pos);

  for (const { from, to } of view.visibleRanges) {
    syntaxTree(view.state).iterate({
      from,
      to,
      enter: (node) => {
        const name = node.name;
        const heading = /^ATXHeading(\d)$/.exec(name);
        if (heading) {
          lineClass(node.from, `cm-h cm-h${Math.min(Number(heading[1]), 3)}`);
        } else if (name === 'HeaderMark' && node.node.parent?.name.startsWith('ATXHeading')) {
          if (!isActive(node.from)) hide(node.from, spaceAfter(node.to));
        } else if (name === 'EmphasisMark' || name === 'StrikethroughMark') {
          if (!isActive(node.from)) hide(node.from, node.to);
        } else if (name === 'InlineCode') {
          code.push([node.from, node.to]);
        } else if (name === 'CodeMark' && node.node.parent?.name === 'InlineCode') {
          if (!isActive(node.from)) hide(node.from, node.to);
        } else if (name === 'FencedCode' || name === 'CodeBlock') {
          code.push([node.from, node.to]);
          for (let pos = node.from; pos <= node.to; ) {
            const line = doc.lineAt(pos);
            lineClass(line.from, 'cm-codeblock');
            pos = line.to + 1;
          }
          return false;
        } else if (name === 'Blockquote') {
          for (let pos = node.from; pos <= node.to; ) {
            const line = doc.lineAt(pos);
            lineClass(line.from, 'cm-quote');
            pos = line.to + 1;
          }
        } else if (name === 'QuoteMark') {
          if (!isActive(node.from)) hide(node.from, spaceAfter(node.to));
        } else if (name === 'ListMark') {
          if (node.node.parent?.parent?.name === 'BulletList' && !isActive(node.from)) out.push(bullet.range(node.from, node.to));
        } else if (name === 'HorizontalRule') {
          lineClass(node.from, 'cm-hr');
          if (!isActive(node.from)) hide(node.from, node.to);
        } else if (name === 'Link') {
          // [shown text](address): a link back to a passage, or a web link.
          const marks = node.node.getChildren('LinkMark');
          const url = node.node.getChild('URL');
          if (marks.length < 2 || !url) return false;
          const href = doc.sliceString(url.from, url.to);
          const passage = annotationIdOf(href);
          const textFrom = marks[0].to;
          const textTo = marks[1].from;
          if (textTo > textFrom) {
            out.push(
              Decoration.mark({
                class: passage ? 'cm-passage' : 'cm-extlink',
                attributes: passage ? { 'data-annotation': passage, title: href } : { 'data-href': href, title: href },
              }).range(textFrom, textTo),
            );
          }
          if (!isActive(node.from)) {
            hide(node.from, textFrom);
            hide(textTo, node.to);
          }
          return false;
        }
      },
    });

    // [[links]] and #tags are Qipu's own (not standard Markdown): found by pattern.
    const text = doc.sliceString(from, to);
    for (const m of text.matchAll(WIKI)) {
      const start = from + m.index;
      const end = start + m[0].length;
      if (inCode(start)) continue;
      const title = m[1].trim();
      out.push(
        Decoration.mark({
          class: opts.linkExists(title) ? 'cm-wikilink' : 'cm-wikilink cm-wikilink-missing',
          attributes: { 'data-title': title },
        }).range(start, end),
      );
      if (!isActive(start)) {
        hide(start, m[2] ? start + 2 + m[1].length + 1 : start + 2);
        hide(end - 2, end);
      }
    }
    citations(view, opts, from, text, inCode, out);
    for (const m of text.matchAll(TAG)) {
      const start = from + m.index + m[1].length;
      if (inCode(start)) continue;
      const path = m[2].replace(TRAILING, '');
      if (!path) continue;
      const style = opts.tagStyle(path);
      out.push(
        Decoration.mark({
          class: 'cm-tag',
          attributes: { 'data-tag': path, ...(style ? { style: `background:${style.background};color:${style.color}` } : {}) },
        }).range(start, start + 1 + path.length),
      );
    }
  }
  return Decoration.set(out, true);
}

/** Citations in a visible stretch of text: in the style, or as written while being edited. */
function citations(view: EditorView, opts: PreviewOptions, from: number, text: string, inCode: (pos: number) => boolean, out: Range<Decoration>[]) {
  if (!opts.citation) return;
  let whole: string | undefined;
  const docText = () => (whole ??= view.state.doc.toString());
  for (const c of parseCitations(text)) {
    const start = from + c.from;
    const end = from + c.to;
    if (inCode(start)) continue;
    const raw = text.slice(c.from, c.to);
    const shown = opts.citation(raw, docText);
    const editing = view.hasFocus && view.state.selection.ranges.some((r) => r.from <= end && r.to >= start);
    if (shown && !editing) out.push(Decoration.replace({ widget: new CiteWidget(shown.html, raw) }).range(start, end));
    else out.push(Decoration.mark({ class: shown ? 'cm-cite-raw' : 'cm-cite-raw cm-cite-missing' }).range(start, end));
  }
}

export function livePreview(options: () => PreviewOptions) {
  return ViewPlugin.fromClass(
    class {
      decorations: DecorationSet;
      constructor(view: EditorView) {
        this.decorations = build(view, options);
      }
      update(u: ViewUpdate) {
        if (
          u.docChanged ||
          u.viewportChanged ||
          u.selectionSet ||
          u.focusChanged ||
          syntaxTree(u.startState) !== syntaxTree(u.state) ||
          u.transactions.some((t) => t.effects.some((e) => e.is(refreshPreview)))
        ) {
          this.decorations = build(u.view, options);
        }
      }
    },
    { decorations: (v) => v.decorations },
  );
}
