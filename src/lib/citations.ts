// Citations in the person's citation style, made with citeproc-js (CPAL-1.0, by Frank Bennett) from
// CSL styles. A citation comes without its outer parentheses, so it reads the same inside a note's
// "(…)" link as in a copied quote: "Mauss, 1925, p. 81" (APA), "Mauss 1925:81" (AAA). Note styles
// (Chicago notes) give their short note: "Mauss, «Essai sur le don», 81".
//
// This module loads the engine (large), so screens import it lazily; the list of styles is in
// citationStyles.ts.

import CSL from 'citeproc';
import type { Item } from '@/data/types';
import { cslItem } from './export/csl';

/** One citation, as plain text, Markdown (italics as *…*) and HTML (for pasting into Word or Docs). */
export interface Citation {
  text: string;
  markdown: string;
  html: string;
}

/** A reference list: one entry per reference, sorted the way the style sorts it. */
export interface Bibliography extends Citation {
  count: number;
  /** Each entry as HTML (italics and bold as <i> and <b>; a second line after <br>). */
  entries: string[];
  /** The style asks for a hanging indent. */
  hangingIndent: boolean;
}

/** A citation as it goes in a document: what stays in the text, and the footnote (note styles). */
export interface DocumentCitation {
  /** In-text styles: the whole citation. Note styles: only the author of a narrative citation. */
  text: Citation | null;
  /** Note styles: the footnote, in full the first time a work is cited and short after. */
  note: Citation | null;
}

type CiteItem = Pick<Item, 'id' | 'kind' | 'type' | 'title' | 'csl'> & { metadata?: Item['metadata'] };

export interface Citer {
  /** True for note styles (footnote citations), false for in-text styles. */
  noteStyle: boolean;
  /** The reference list of these items, or null when the style has none (or fails). */
  bibliography(items: CiteItem[]): Bibliography | null;
  /** The citation for an item and a locator ("p. 81", "pp. 8–9", "¶4"), or null when the style fails. */
  cite(item: CiteItem, locator: string | null): Citation | null;
  /**
   * A note's citations, as they read in the text: "(Mauss, 1925, p. 81)", "Mauss (1925, p. 81)",
   * "(see Mauss, 1925; Malinowski, 1922)". `items` are all the works the note cites, so works by the
   * same author and year are told apart ("1925a"). Null for a citation the style can't make.
   */
  clusters(items: CiteItem[], clusters: CitationCluster[]): (Citation | null)[];
  /** The citations of a whole document, in order, for exporting it (each a footnote in note styles). */
  document(items: CiteItem[], clusters: CitationCluster[]): DocumentCitation[];
}

/**
 * One citation in a note: one or more works, in parentheses, with the author in the sentence, or
 * in full (each work's reference-list entry, as in a bibliography or a syllabus).
 */
export interface CitationCluster {
  mode: 'paren' | 'narrative' | 'full';
  parts: { id: string; locator: string | null; prefix?: string; suppressAuthor?: boolean }[];
}

const LABELS: [RegExp, string][] = [
  [/^pp?\.?\s*(\S.*)$/i, 'page'],
  [/^(?:¶|párr\.?|parr\.?|para\.?)\s*(\S.*)$/i, 'paragraph'],
  [/^(?:cap\.?|chap\.?|ch\.)\s*(\S.*)$/i, 'chapter'],
  [/^(?:fol\.?|f\.)\s*(\S.*)$/i, 'folio'],
  [/^(?:l\.|ll\.|línea|line)\s*(\S.*)$/i, 'line'],
];

/** "p. 81" → page 81, "¶4" → paragraph 4; null for a locator citation styles do not know. */
export function parseLocator(raw: string | null): { label: string; locator: string } | null {
  const text = raw?.trim();
  if (!text) return null;
  if (/^\d+(?:\s*[-–]\s*\d+)?$/.test(text)) return { label: 'page', locator: text };
  for (const [re, label] of LABELS) {
    const m = re.exec(text);
    if (m) return { label, locator: m[1].trim() };
  }
  return null;
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

function decode(html: string): string {
  return html.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, code: string) => {
    if (code[0] !== '#') return ENTITIES[code.toLowerCase()] ?? whole;
    const n = code[1] === 'x' || code[1] === 'X' ? parseInt(code.slice(2), 16) : Number(code.slice(1));
    return Number.isFinite(n) ? String.fromCodePoint(n) : whole;
  });
}

/** citeproc's HTML as Markdown: italics as *…*, bold as **…**, other tags dropped. */
export function htmlToMarkdown(html: string): string {
  return decode(
    html
      .replace(/<(i|em)>\s*([\s\S]*?)\s*<\/\1>/g, (_, _t, inner: string) => (inner ? `*${inner}*` : ''))
      .replace(/<(b|strong)>\s*([\s\S]*?)\s*<\/\1>/g, (_, _t, inner: string) => (inner ? `**${inner}**` : ''))
      .replace(/<[^>]+>/g, ''),
  ).replace(/\s+/g, ' ').trim();
}

export function htmlToText(html: string): string {
  return decode(html.replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();
}

/** Without the parentheses around the whole citation: "(Mauss, 1925)" → "Mauss, 1925". */
export function withoutOuterParens(s: string): string {
  if (!s.startsWith('(') || !s.endsWith(')')) return s;
  let depth = 0;
  for (let i = 0; i < s.length; i++) {
    if (s[i] === '(') depth++;
    else if (s[i] === ')' && --depth === 0 && i < s.length - 1) return s; // "(a) (b)": not one pair
  }
  return s.slice(1, -1).trim();
}

/**
 * One reference-list entry of citeproc's HTML on one line (or two, for styles such as AAA that put
 * the authors on a line of their own): its layout divs become a line break or a space.
 */
export function flattenEntry(html: string): string {
  return html
    .trim()
    .replace(/^<div class="csl-entry">([\s\S]*)<\/div>$/, '$1')
    .replace(/<div class="csl-block">([\s\S]*?)<\/div>/g, '$1<br>')
    .replace(/<div class="csl-left-margin">([\s\S]*?)<\/div>/g, '$1 ')
    .replace(/<\/?div[^>]*>/g, '')
    .replace(/\s*<br>\s*/g, '<br>')
    .replace(/[ \t\n]+/g, ' ')
    .replace(HANDLE_COMMA, ' [@')
    .trim();
}

/**
 * A post's handle is its author's name suffix (export/csl.ts), which citeproc writes after a comma
 * ("Gates, B., [@BillGates]"); APA writes it after a space ("Gates, B. [@BillGates]").
 */
const HANDLE_COMMA = /,\s*\[@/g;

/**
 * A reference-list entry to read inside the text: on one line, without the number numeric styles
 * put in front ("[1]").
 */
export function inlineEntry(html: string): string {
  return flattenEntry(html.replace(/<div class="csl-left-margin">[\s\S]*?<\/div>/g, '')).replace(/<br>/g, ' ');
}

const escapeHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** HTML as a Citation, as it is (no trimming of a final period). */
function asCitation(html: string): Citation | null {
  const clean = html.trim();
  return htmlToText(clean) ? { text: htmlToText(clean), markdown: htmlToMarkdown(clean), html: clean } : null;
}

/**
 * An engine for one style and language. `locales` holds the CSL locale files by language
 * ("es-ES", "en-US"); citeproc always needs en-US as its fallback.
 */
export function makeCiter(styleXml: string, locales: Record<string, string>, lang: string): Citer {
  const items = new Map<string, Record<string, unknown>>();
  const sys = {
    retrieveLocale: (wanted: string) => locales[wanted] ?? Object.entries(locales).find(([k]) => k.slice(0, 2) === wanted.slice(0, 2))?.[1],
    retrieveItem: (id: string) => items.get(id),
  };
  const engine = new CSL.Engine(sys, styleXml, lang, true);
  engine.setOutputFormat('html');
  const noteStyle = engine.opt.xclass === 'note';

  /** citeproc's item for a part: a locator it knows ("p. 81"), else the locator as a suffix. */
  const citationItem = (part: CitationCluster['parts'][number], extra: Record<string, unknown> = {}) => {
    const where = parseLocator(part.locator);
    const suffix = part.locator?.trim() && !where ? `, ${part.locator.trim()}` : undefined;
    return {
      id: part.id,
      ...(where ?? {}),
      ...(suffix ? { suffix } : {}),
      ...(part.prefix ? { prefix: `${part.prefix} ` } : {}),
      ...(part.suppressAuthor ? { 'suppress-author': true } : {}),
      position: noteStyle ? 1 : 0,
      ...extra,
    };
  };
  /** The reference-list entry of each work registered now, by id (empty when the style has no list). */
  const entriesById = (): Map<string, string> => {
    const out = engine.makeBibliography();
    const map = new Map<string, string>();
    if (!out) return map;
    const ids = (out[0].entry_ids as string[][] | undefined) ?? [];
    out[1].forEach((html, n) => {
      const id = ids[n]?.[0];
      if (id) map.set(id, inlineEntry(html));
    });
    return map;
  };
  /** A citation shown in full: each work's entry, with what was written before and after the key. */
  const fullCitation = (c: CitationCluster, entries: Map<string, string>): Citation | null => {
    const parts = c.parts.map((p) => {
      const entry = entries.get(p.id);
      if (!entry) return null;
      const before = p.prefix?.trim() ? `${escapeHtml(p.prefix.trim())} ` : '';
      const after = p.locator?.trim() ? ` ${escapeHtml(p.locator.trim())}` : '';
      return before + entry + after;
    });
    return parts.every((x) => x) ? asCitation(parts.join('; ')) : null;
  };
  const result = (html: string): Citation | null => {
    // A note style's short note without its final period, as in `cite`.
    const clean = (noteStyle ? html.trim().replace(/\.$/, '') : html.trim()).replace(HANDLE_COMMA, ' [@');
    if (!htmlToText(clean)) return null;
    return { text: htmlToText(clean), markdown: htmlToMarkdown(clean), html: clean };
  };

  return {
    noteStyle,
    clusters(list, clusters) {
      try {
        for (const i of list) items.set(i.id, cslItem(i, i.id));
        engine.updateItems(list.map((i) => i.id));
      } catch {
        return clusters.map(() => null);
      }
      let entries: Map<string, string> | null = null;
      return clusters.map((c) => {
        try {
          if (!c.parts.length || c.parts.some((p) => !items.has(p.id))) return null;
          if (c.mode === 'full') return fullCitation(c, (entries ??= entriesById()));
          if (c.mode === 'narrative' && c.parts.length === 1) {
            // The author in the sentence, the rest in parentheses: "Mauss (1925, p. 81)".
            const part = c.parts[0];
            const author = engine.makeCitationCluster([{ ...citationItem({ ...part, locator: null }), 'author-only': true }]).trim();
            const rest = engine.makeCitationCluster([citationItem({ ...part, suppressAuthor: true })]).trim();
            return result(author && rest ? `${author} ${rest}` : rest || author);
          }
          return result(engine.makeCitationCluster(c.parts.map((p) => citationItem(p))));
        } catch {
          return null;
        }
      });
    },
    document(list, clusters) {
      if (!noteStyle) return this.clusters(list, clusters).map((text) => ({ text, note: null }));
      const known = clusters.map((c) => c.parts.length > 0 && c.parts.every((p) => list.some((i) => i.id === p.id)));
      let notes: (Citation | null)[] = clusters.map(() => null);
      // Citations in full stay in the text, with no footnote.
      let fulls: (Citation | null)[] = clusters.map(() => null);
      try {
        for (const i of list) items.set(i.id, cslItem(i, i.id));
        if (clusters.some((c) => c.mode === 'full')) {
          engine.updateItems(list.map((i) => i.id));
          const entries = entriesById();
          fulls = clusters.map((c, n) => (c.mode === 'full' && known[n] ? fullCitation(c, entries) : null));
        }
      } catch {
        // Shown as written rather than fail the whole export.
      }
      try {
        // One footnote per citation, in order: citeproc decides first, subsequent and ibid.
        const citations = clusters
          .map((c, n) => ({ c, n }))
          .filter(({ c, n }) => known[n] && c.mode !== 'full')
          .map(({ c, n }, at) => ({
            citationID: `c${n}`,
            citationItems: c.parts.map((p) => {
              const item = citationItem(p);
              delete (item as { position?: number }).position;
              return item;
            }),
            properties: { noteIndex: at + 1 },
          }));
        const out = new Map(engine.rebuildProcessorState(citations, 'html').map(([id, , html]) => [id, html]));
        notes = clusters.map((_, n) => asCitation(out.get(`c${n}`) ?? ''));
      } catch {
        // Leave them out rather than fail the whole export.
      }
      // The author named in the sentence: in full the first time the work is cited, the surname after.
      const seen = new Set<string>();
      return clusters.map((c, n) => {
        if (c.mode === 'full') return { text: fulls[n], note: null };
        let text: Citation | null = null;
        const first = known[n] && !seen.has(c.parts[0].id);
        if (known[n]) for (const p of c.parts) seen.add(p.id);
        if (c.mode === 'narrative' && known[n]) {
          try {
            text = result(engine.makeCitationCluster([{ id: c.parts[0].id, 'author-only': true, position: first ? 0 : 1 }]));
          } catch {
            text = null;
          }
        }
        return { text, note: notes[n] };
      });
    },
    bibliography(list) {
      try {
        for (const i of list) items.set(i.id, cslItem(i, i.id));
        engine.updateItems(list.map((i) => i.id));
        const out = engine.makeBibliography();
        if (!out) return null;
        const [meta, raw] = out;
        const entries = raw.map(flattenEntry).filter((e) => htmlToText(e));
        if (!entries.length) return null;
        // Hanging indent where the style asks for it, so it pastes ready into Word or Docs.
        const indent = meta.hangingindent ? 'margin:0 0 0 0.5in;text-indent:-0.5in' : 'margin:0';
        const lines = (e: string, toLine: (part: string) => string) => e.split('<br>').map(toLine).join('\n');
        return {
          count: entries.length,
          entries,
          hangingIndent: !!meta.hangingindent,
          text: entries.map((e) => lines(e, htmlToText)).join('\n'),
          markdown: entries.map((e) => lines(e, htmlToMarkdown)).join('\n\n'),
          html: entries.map((e) => `<p style="${indent}">${e}</p>`).join(''),
        };
      } catch {
        return null;
      }
    },
    cite(item, locator) {
      try {
        items.set(item.id, cslItem(item, item.id));
        engine.updateItems([item.id]);
        const where = parseLocator(locator);
        // Note styles: the short form a note uses once the work has been cited (position 1).
        const html = engine.makeCitationCluster([{ id: item.id, ...(where ?? {}), position: noteStyle ? 1 : 0 }]);
        let inner = withoutOuterParens(html.trim());
        if (noteStyle) inner = inner.replace(/\.$/, '');
        const extra = locator?.trim() && !where ? `, ${locator.trim()}` : '';
        if (!htmlToText(inner)) return null;
        const escaped = extra.replace(/&/g, '&amp;').replace(/</g, '&lt;');
        return { text: htmlToText(inner) + extra, markdown: htmlToMarkdown(inner) + extra, html: inner + escaped };
      } catch {
        return null;
      }
    },
  };
}
