// Markdown → a small tree of blocks and inline runs, for showing a text read-only (the text reader
// of pasted texts and Google Docs). Built on the Markdown parser the note editor already uses
// (Lezer, with GitHub tables and strikethrough). Line breaks inside a paragraph are kept: pasted
// field notes often rely on them.

import { GFM, parser as baseParser } from '@lezer/markdown';
import type { SyntaxNode } from '@lezer/common';

const parser = baseParser.configure(GFM);

export type Inline =
  | { t: 'text'; v: string }
  | { t: 'br' }
  | { t: 'em' | 'strong' | 'del'; c: Inline[] }
  | { t: 'code'; v: string }
  | { t: 'link'; href: string; c: Inline[] }
  /** `![alt](src)`: an image (a note's picture; spec §11). */
  | { t: 'img'; src: string; alt: string };

export type Block =
  | { t: 'p'; c: Inline[] }
  | { t: 'h'; level: number; c: Inline[] }
  | { t: 'quote'; c: Block[] }
  | { t: 'list'; ordered: boolean; start: number; items: Block[][] }
  | { t: 'code'; v: string }
  | { t: 'hr' }
  | { t: 'table'; head: Inline[][]; rows: Inline[][][] };

const SKIP = new Set(['HeaderMark', 'EmphasisMark', 'CodeMark', 'LinkMark', 'QuoteMark', 'ListMark', 'StrikethroughMark', 'URL', 'LinkTitle', 'LinkLabel', 'TaskMarker']);

function children(node: SyntaxNode): SyntaxNode[] {
  const out: SyntaxNode[] = [];
  for (let c = node.firstChild; c; c = c.nextSibling) out.push(c);
  return out;
}

/** Plain text, with line breaks inside a paragraph kept (indentation and quote marks dropped). */
function pushText(out: Inline[], text: string) {
  const lines = text.split('\n');
  lines.forEach((line, i) => {
    if (i > 0) out.push({ t: 'br' });
    const v = i > 0 ? line.replace(/^[ \t]*(>[ \t]?)*[ \t]*/, '') : line;
    if (v) out.push({ t: 'text', v });
  });
}

function inline(src: string, node: SyntaxNode, from = node.from, to = node.to): Inline[] {
  const out: Inline[] = [];
  let at = from;
  for (const c of children(node)) {
    if (c.from > at) pushText(out, src.slice(at, c.from));
    at = Math.max(at, c.to);
    if (c.name === 'QuoteMark') while (src[at] === ' ' || src[at] === '\t') at++;
    if (SKIP.has(c.name)) continue;
    switch (c.name) {
      case 'Emphasis':
        out.push({ t: 'em', c: inline(src, c) });
        break;
      case 'StrongEmphasis':
        out.push({ t: 'strong', c: inline(src, c) });
        break;
      case 'Strikethrough':
        out.push({ t: 'del', c: inline(src, c) });
        break;
      case 'InlineCode':
        out.push({ t: 'code', v: src.slice(c.from, c.to).replace(/^`+|`+$/g, '') });
        break;
      case 'Link': {
        const url = c.getChild('URL');
        out.push({ t: 'link', href: url ? src.slice(url.from, url.to) : '', c: inline(src, c) });
        break;
      }
      case 'Autolink': {
        const url = c.getChild('URL');
        const href = url ? src.slice(url.from, url.to) : '';
        out.push({ t: 'link', href, c: [{ t: 'text', v: href }] });
        break;
      }
      case 'Escape':
        out.push({ t: 'text', v: src.slice(c.from + 1, c.to) });
        break;
      case 'HardBreak':
        out.push({ t: 'br' });
        break;
      case 'Image': {
        const url = c.getChild('URL');
        const alt = inline(src, c)
          .filter((x): x is { t: 'text'; v: string } => x.t === 'text')
          .map((x) => x.v)
          .join('');
        out.push({ t: 'img', src: url ? src.slice(url.from, url.to) : '', alt });
        break;
      }
      default:
        out.push(...inline(src, c));
    }
  }
  if (to > at) pushText(out, src.slice(at, to));
  // Join neighbouring text runs.
  return out.reduce<Inline[]>((acc, x) => {
    const last = acc[acc.length - 1];
    if (x.t === 'text' && last?.t === 'text') last.v += x.v;
    else acc.push(x);
    return acc;
  }, []);
}

function blocks(src: string, node: SyntaxNode): Block[] {
  const out: Block[] = [];
  for (const c of children(node)) {
    const heading = /^(?:ATX|Setext)Heading(\d)$/.exec(c.name);
    if (heading) {
      out.push({ t: 'h', level: Number(heading[1]), c: trimInline(inline(src, c)) });
      continue;
    }
    switch (c.name) {
      case 'Paragraph':
        out.push({ t: 'p', c: trimInline(inline(src, c)) });
        break;
      case 'Blockquote':
        out.push({ t: 'quote', c: blocks(src, c) });
        break;
      case 'BulletList':
      case 'OrderedList': {
        const items = children(c).filter((i) => i.name === 'ListItem');
        const first = items[0]?.getChild('ListMark');
        const start = c.name === 'OrderedList' && first ? parseInt(src.slice(first.from, first.to), 10) || 1 : 1;
        out.push({ t: 'list', ordered: c.name === 'OrderedList', start, items: items.map((i) => blocks(src, i)) });
        break;
      }
      case 'FencedCode':
      case 'CodeBlock': {
        const text = c.getChild('CodeText');
        out.push({ t: 'code', v: text ? src.slice(text.from, text.to) : src.slice(c.from, c.to).replace(/^ {4}/gm, '') });
        break;
      }
      case 'HorizontalRule':
        out.push({ t: 'hr' });
        break;
      case 'Table': {
        const cells = (row: SyntaxNode) => children(row).filter((x) => x.name === 'TableCell').map((x) => trimInline(inline(src, x)));
        const header = c.getChild('TableHeader');
        out.push({ t: 'table', head: header ? cells(header) : [], rows: children(c).filter((r) => r.name === 'TableRow').map(cells) });
        break;
      }
      case 'HTMLBlock':
      case 'CommentBlock':
      case 'ProcessingInstructionBlock':
        out.push({ t: 'p', c: [{ t: 'text', v: src.slice(c.from, c.to) }] });
        break;
      default:
        break; // link reference definitions and the like: nothing to show
    }
  }
  return out;
}

function trimInline(list: Inline[]): Inline[] {
  while (list.length && list[list.length - 1].t === 'br') list.pop();
  const first = list[0];
  if (first?.t === 'text') first.v = first.v.replace(/^\s+/, '');
  const last = list[list.length - 1];
  if (last?.t === 'text') last.v = last.v.replace(/\s+$/, '');
  return list.filter((x) => x.t !== 'text' || x.v);
}

export function markdownBlocks(src: string): Block[] {
  const text = src.replace(/\r\n?/g, '\n');
  return blocks(text, parser.parse(text).topNode);
}

/** The text of some inline runs, without formatting. */
export function inlineText(list: Inline[]): string {
  return list.map((x) => (x.t === 'text' || x.t === 'code' ? x.v : x.t === 'br' ? '\n' : 'c' in x ? inlineText(x.c) : '')).join('');
}
