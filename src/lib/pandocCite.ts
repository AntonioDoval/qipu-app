// Citations written in a note's Markdown, in Pandoc's form, so the same file works with
// Pandoc, Obsidian plugins, Zettlr and Quarto:
//   [@mauss1925, p. 81]            in parentheses: (Mauss, 1925, p. 81)
//   [see @mauss1925; @malinowski1922, ch. 3]   several works in one citation
//   [-@mauss1925, p. 81]           without the author: (1925, p. 81)
//   @mauss1925 [p. 81]             in the sentence: Mauss (1925, p. 81)
//   [@mauss1925]{.full}            the full reference, as in a reference list or a syllabus
//                                  (Qipu's mark; Pandoc reads it as an ordinary citation)
// The key is an item's citekey. Links between notes use [[Title]] instead (see notes.ts).

export interface CiteItem {
  key: string;
  /** Text before the key inside the brackets ("see"). */
  prefix: string;
  /** Text after the key, usually the place: "p. 81", "ch. 3", "¶4". No leading comma. */
  suffix: string;
  /** [-@key]: leave out the author's name. */
  suppressAuthor: boolean;
  /** Where the key (without "@") starts in the Markdown. */
  keyFrom: number;
}

export interface CiteCluster {
  /** The whole citation in the Markdown: from "[" (or "@") to the closing "]" (or the key's end). */
  from: number;
  to: number;
  /** paren: [@key]; narrative: @key in the running text; full: [@key]{.full}, the whole reference. */
  mode: 'paren' | 'narrative' | 'full';
  items: CiteItem[];
}

// Pandoc's key: starts with a letter, digit or "_"; inner punctuation only between word characters.
const KEY = String.raw`[\p{L}\p{N}_](?:[\p{L}\p{N}_]|[:.#$%&\-+?<>~/](?=[\p{L}\p{N}_]))*`;
const KEY_ALONE = new RegExp(`^${KEY}$`, 'u');
// One item inside brackets: prefix, optional "-", "@key", the rest.
const BRACKET_ITEM = new RegExp(`^([\\s\\S]*?)(-?)@(${KEY})([\\s\\S]*)$`, 'u');
// "@key" in running text, not part of an e-mail address or a word, then an optional " [p. 81]".
const NARRATIVE = new RegExp(`(?<![\\p{L}\\p{N}_@.\\-])@(${KEY})(?: \\[([^\\[\\]\\n@]*)\\])?`, 'gu');
// A bracketed group with no brackets inside, on one line.
const BRACKETS = /\[([^[\]\n]*)\]/g;
/** Written right after a citation's "]" to show it as the full reference. */
export const FULL_MARK = '{.full}';

/** True for a string that can be a citekey. */
export function isCitekey(key: string): boolean {
  return KEY_ALONE.test(key);
}

/**
 * Blanks out (same length) everything that can't hold a citation: code, [[links between notes]],
 * link targets "](…)", <autolinks> and bare web addresses.
 */
export function maskNonText(markdown: string): string {
  const blank = (m: string) => m.replace(/[^\n]/g, ' ');
  return markdown
    .replace(/```[\s\S]*?```/g, blank)
    .replace(/`[^`\n]*`/g, blank)
    .replace(/\[\[[^[\]\n]*\]\]/g, blank)
    .replace(/\]\(([^)\n]*)\)/g, (_m, target: string) => `](${blank(target)})`)
    .replace(/<[a-z][a-z0-9+.-]*:[^>\s]*>/gi, blank)
    .replace(/\bhttps?:\/\/\S+/gi, blank);
}

function cleanSuffix(rest: string): string {
  return rest.replace(/^\s*,?\s*/, '').trim();
}

/** Every citation in the Markdown, in order. */
export function parseCitations(markdown: string): CiteCluster[] {
  const text = maskNonText(markdown);
  const clusters: CiteCluster[] = [];
  const taken: [number, number][] = [];

  for (const m of text.matchAll(BRACKETS)) {
    const from = m.index;
    const to = from + m[0].length;
    // "[text](url)" and "[text][ref]" are links, not citations (nor is anything inside them).
    if (text[to] === '(' || text[to] === '[') {
      taken.push([from, to]);
      continue;
    }
    const inner = m[1];
    if (!inner.includes('@')) continue;
    const items: CiteItem[] = [];
    let offset = from + 1;
    let ok = true;
    for (const piece of inner.split(';')) {
      const p = BRACKET_ITEM.exec(piece);
      // The "@" must start a word ("a@b.com" is an address), and every piece must have a key.
      if (!p || /[\p{L}\p{N}_]$/u.test(p[1])) {
        ok = false;
        break;
      }
      items.push({
        key: p[3],
        prefix: p[1].trim(),
        suffix: cleanSuffix(p[4]),
        suppressAuthor: p[2] === '-',
        keyFrom: offset + p[1].length + p[2].length + 1,
      });
      offset += piece.length + 1;
    }
    if (!ok) continue;
    const full = markdown.startsWith(FULL_MARK, to);
    const end = full ? to + FULL_MARK.length : to;
    clusters.push({ from, to: end, mode: full ? 'full' : 'paren', items });
    taken.push([from, end]);
  }

  for (const m of text.matchAll(NARRATIVE)) {
    const from = m.index;
    if (taken.some(([a, b]) => from >= a && from < b)) continue;
    clusters.push({
      from,
      to: from + m[0].length,
      mode: 'narrative',
      items: [{ key: m[1], prefix: '', suffix: (m[2] ?? '').trim(), suppressAuthor: false, keyFrom: from + 1 }],
    });
  }

  return clusters.sort((a, b) => a.from - b.from);
}

/** The keys cited in the note, in order of first appearance, no duplicates. */
export function citedKeys(markdown: string): string[] {
  const seen = new Set<string>();
  for (const c of parseCitations(markdown)) for (const i of c.items) seen.add(i.key);
  return [...seen];
}

/** A citation written back as Markdown. */
export function formatCitation(cluster: Pick<CiteCluster, 'mode' | 'items'>): string {
  if (cluster.mode === 'narrative' && cluster.items.length === 1) {
    const { key, suffix } = cluster.items[0];
    return `@${key}${suffix ? ` [${suffix}]` : ''}`;
  }
  const parts = cluster.items.map(
    (i) => `${i.prefix ? `${i.prefix} ` : ''}${i.suppressAuthor ? '-' : ''}@${i.key}${i.suffix ? `, ${i.suffix}` : ''}`,
  );
  return `[${parts.join('; ')}]${cluster.mode === 'full' ? FULL_MARK : ''}`;
}

/** After a citekey change: every "@old" citation becomes "@new"; the rest of the text is untouched. */
export function renameCitekey(markdown: string, oldKey: string, newKey: string): string {
  return renameCitekeys(markdown, new Map([[oldKey, newKey]]));
}

/** Several key changes at once (old → new), in one pass, so "a→b, b→c" doesn't chain. */
export function renameCitekeys(markdown: string, renames: ReadonlyMap<string, string>): string {
  const changes = parseCitations(markdown)
    .flatMap((c) => c.items)
    .filter((i) => renames.has(i.key) && renames.get(i.key) !== i.key)
    .sort((a, b) => b.keyFrom - a.keyFrom);
  let out = markdown;
  for (const i of changes) out = out.slice(0, i.keyFrom) + renames.get(i.key)! + out.slice(i.keyFrom + i.key.length);
  return out;
}
