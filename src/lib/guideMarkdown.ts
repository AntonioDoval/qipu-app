// The user guide (/guide) is written as plain Markdown files, one per language, in
// src/content/guide/. This reads the small part of Markdown the guide uses: headings (#, ##, ###),
// paragraphs, lists (- or 1.), a note (> …), and inside text **bold**, *italic*, `code` and
// [links](…). Kept small on purpose: no HTML, no nesting beyond bold around the rest.

export type GuideBlock =
  | { type: 'h1' | 'h2' | 'h3'; text: string; id: string }
  | { type: 'p' | 'note'; text: string }
  | { type: 'ul' | 'ol'; items: string[] };

export type GuideInline =
  | { type: 'text'; text: string }
  | { type: 'bold' | 'italic'; children: GuideInline[] }
  | { type: 'code'; text: string }
  | { type: 'link'; text: string; href: string };

/** A heading's anchor: lowercase, no accents or symbols ("Dónde están tus archivos" → "donde-estan-tus-archivos"). */
export function guideSlug(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function parseGuide(markdown: string): GuideBlock[] {
  const blocks: GuideBlock[] = [];
  let para: string[] = [];
  let note: string[] = [];
  let list: { type: 'ul' | 'ol'; items: string[] } | null = null;
  const used = new Map<string, number>();

  const flushPara = () => {
    if (para.length) blocks.push({ type: 'p', text: para.join(' ') });
    para = [];
  };
  const flushNote = () => {
    if (note.length) blocks.push({ type: 'note', text: note.join(' ').trim() });
    note = [];
  };
  const flushList = () => {
    if (list) blocks.push(list);
    list = null;
  };
  const flush = () => {
    flushPara();
    flushNote();
    flushList();
  };

  for (const line of markdown.replace(/\r\n?/g, '\n').split('\n')) {
    if (!line.trim()) {
      flush();
      continue;
    }
    const heading = /^(#{1,3})\s+(.+?)\s*#*$/.exec(line);
    if (heading) {
      flush();
      const text = heading[2];
      const base = guideSlug(text) || 'section';
      const n = used.get(base) ?? 0;
      used.set(base, n + 1);
      blocks.push({ type: `h${heading[1].length}` as 'h1' | 'h2' | 'h3', text, id: n ? `${base}-${n + 1}` : base });
      continue;
    }
    const item = /^\s*(?:[-*]|(\d+)\.)\s+(.*)$/.exec(line);
    if (item) {
      flushPara();
      flushNote();
      const type = item[1] ? 'ol' : 'ul';
      if (!list || list.type !== type) {
        flushList();
        list = { type, items: [] };
      }
      list.items.push(item[2].trim());
      continue;
    }
    const quote = /^>\s?(.*)$/.exec(line);
    if (quote) {
      flushPara();
      flushList();
      note.push(quote[1]);
      continue;
    }
    if (list && /^\s+\S/.test(line)) {
      // an indented line continues the last list item
      const items: string[] = (list as { items: string[] }).items;
      items[items.length - 1] += ` ${line.trim()}`;
      continue;
    }
    flushList();
    flushNote();
    para.push(line.trim());
  }
  flush();
  return blocks;
}

const INLINE = /\*\*(.+?)\*\*|`([^`]+)`|\[([^\]]+)\]\(([^)\s]+)\)|\*([^*\s](?:[^*]*?[^*\s])?)\*/g;

export function parseInline(text: string): GuideInline[] {
  const out: GuideInline[] = [];
  let last = 0;
  for (const m of text.matchAll(INLINE)) {
    const at = m.index ?? 0;
    if (at > last) out.push({ type: 'text', text: text.slice(last, at) });
    if (m[1] !== undefined) out.push({ type: 'bold', children: parseInline(m[1]) });
    else if (m[2] !== undefined) out.push({ type: 'code', text: m[2] });
    else if (m[3] !== undefined) out.push({ type: 'link', text: m[3], href: m[4] });
    else out.push({ type: 'italic', children: parseInline(m[5]) });
    last = at + m[0].length;
  }
  if (last < text.length) out.push({ type: 'text', text: text.slice(last) });
  return out;
}
