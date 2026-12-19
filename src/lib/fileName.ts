// File names Qipu gives to PDFs (and their plain-text copies) and to pasted texts in the user's Drive.
//   Bibliography: Mayer_2002 · Alberti-Mayer_1974 · Alberti-etal_1974 · Mayer_2002b (letter from the citekey)
//   Source:       <title>_<year> (title and year as set by the user; the title starts as the file name)
// Two versions: `name` keeps accents (used in Drive); `plain` is ASCII only, no spaces
// (for exports, downloads and anywhere a plainer name is safer).

import type { CslData, CslName, ItemKind } from '@/data/types';
import { foldText } from './format';

export interface NamingInput {
  kind: ItemKind;
  title: string;
  csl: CslData;
  year: number | null;
  citekey: string | null;
}

export interface StoredName {
  name: string;
  plain: string;
}

const MAX = 80;

/** Characters that break file names on some computers. */
function clean(text: string): string {
  return text
    .replace(/[/\\:*?"<>|\u0000-\u001f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** ASCII letters and digits only, keeping capitals: "De la Cadena" → "DelaCadena", "Peña" → "Pena". */
export function plainWord(text: string): string {
  const folded = text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .split('')
    .map((c) => {
      // foldText lower-cases (and turns ł into l, æ into ae…); keep capitals as they were.
      const f = foldText(c);
      return c !== c.toLowerCase() ? f.toUpperCase() : f;
    })
    .join('');
  return folded.replace(/[^A-Za-z0-9]/g, '');
}

function surname(p: CslName): string {
  return clean(p.family ?? p.literal ?? '');
}

/** "Mayer", "Alberti-Mayer", "Alberti-etal". */
function creatorPart(names: CslName[]): { name: string; plain: string } | null {
  const people = names.map(surname).filter(Boolean);
  if (people.length === 0) return null;
  const parts = people.length > 2 ? [people[0], 'etal'] : people;
  return {
    name: parts.map((p) => p.replace(/-/g, ' ')).join('-'),
    plain: parts.map(plainWord).filter(Boolean).join('-'),
  };
}

/** The letter Qipu added to the citekey to tell apart same author + year ("mayer2002b" → "b"). */
export function citekeySuffix(citekey: string | null, year: number | null): string {
  if (!citekey) return '';
  const m = citekey.match(year !== null ? new RegExp(`${year}([a-z]{1,2})$`) : /nd([a-z]{1,2})$/);
  return m ? m[1] : '';
}

function cut(text: string, max = MAX): string {
  return text.length <= max ? text : text.slice(0, max).replace(/[\s_-]+\S*$/, '').trim() || text.slice(0, max);
}

/** Base name without extension. */
export function storedBaseName(item: NamingInput): StoredName {
  const yearText = item.year !== null ? String(item.year) : 'nd';
  if (item.kind === 'bibliography') {
    const people = creatorPart([...(item.csl.author ?? []), ...(item.csl.editor ?? [])]);
    const suffix = citekeySuffix(item.citekey, item.year);
    if (people) {
      return {
        name: `${cut(people.name, 60)}_${yearText}${suffix}`,
        plain: `${cut(people.plain, 60)}_${yearText}${suffix}`,
      };
    }
    // No author: fall back on the title.
    const title = cut(clean(item.title) || 'Untitled', 60);
    return { name: `${title}_${yearText}${suffix}`, plain: `${plainTitle(title)}_${yearText}${suffix}` };
  }
  const title = cut(clean(item.title) || 'Untitled', 70);
  const year = item.year !== null ? `_${item.year}` : '';
  return { name: `${title}${year}`, plain: `${plainTitle(title)}${year}` };
}

/** "Diario de campo, feria" → "Diario-de-campo-feria". */
function plainTitle(title: string): string {
  return (
    title
      .split(/\s+/)
      .map(plainWord)
      .filter(Boolean)
      .join('-') || 'Untitled'
  );
}

export function storedFileName(item: NamingInput, extension: 'pdf' | 'txt' | 'md' | 'jpg' | 'png' | 'webp'): StoredName {
  const base = storedBaseName(item);
  return { name: `${base.name}.${extension}`, plain: `${base.plain}.${extension}` };
}
