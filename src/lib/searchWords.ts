// The words of an annotation search (Library in Annotations mode, matrix search columns and cell
// filters). Accents and capitals are ignored.
//   fiar deuda          both words
//   fiar deuda, deber   (fiar and deuda) or deber: a comma separates alternatives
//   "todos deben"       the exact phrase (a comma inside quotes is part of it)

import { foldText } from './format';

/** "fiar deuda, deber" → [["fiar", "deuda"], ["deber"]]: alternatives, each a list of terms that must all appear. */
export function parseSearch(text: string): string[][] {
  const alternatives: string[][] = [];
  let terms: string[] = [];
  let word = '';
  let quoted = false;
  const endWord = () => {
    const w = foldText(word).replace(/\s+/g, ' ').trim();
    if (w) terms.push(w);
    word = '';
  };
  const endAlternative = () => {
    endWord();
    if (terms.length) alternatives.push(terms);
    terms = [];
  };
  for (const ch of text) {
    if (ch === '"' || ch === '“' || ch === '”') {
      endWord();
      quoted = !quoted;
    } else if (quoted) word += ch;
    else if (ch === ',') endAlternative();
    else if (/\s/.test(ch)) endWord();
    else word += ch;
  }
  endAlternative();
  return alternatives;
}

/** Does the text match the search? An empty search matches everything. */
export function matchesSearch(text: string, search: string[][]): boolean {
  if (!search.length) return true;
  const folded = foldText(text).replace(/\s+/g, ' ');
  return search.some((terms) => terms.every((t) => folded.includes(t)));
}
