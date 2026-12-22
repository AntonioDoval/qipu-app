// The authors of the library (spec §4, Authors): who they are, what is theirs, and which names may
// be the same person. Worked out from the items' details each time; only the person's answers
// ("Mauss, M." and "Mauss, Marcel" are the same) are stored. Items are never changed.
//
// - Names that differ only in accents, capitals or punctuation are joined on their own.
// - Names that may be the same (an initial, a missing given name) stay apart and are suggested.
// - The person's answers win over both.

import type { AuthorMatch, CslData, CslName, Item } from '@/data/types';
import { foldText } from './format';

export interface Author {
  /** The fullest way the name is written ("Mauss, Marcel"). */
  name: string;
  /** For reading: "Marcel Mauss". */
  label: string;
  /** Every way it is written in the library, the fullest first. */
  forms: string[];
  itemIds: Set<string>;
}

/** A name that may be one of these other authors. */
export interface AuthorSuggestion {
  name: string;
  options: string[];
}

export interface AuthorIndex {
  /** By name. */
  authors: Author[];
  /** The author of a name as written. */
  byForm: Map<string, Author>;
  suggestions: AuthorSuggestion[];
  /** Pairs joined on their own: the fullest form, and the other one. */
  automatic: { name: string; other: string }[];
}

const tidy = (text: string | undefined) => (text ?? '').normalize('NFC').replace(/\s+/g, ' ').trim();

/** A name as written, surname first: "Mauss, Marcel"; an organization or alias as it is. Its identity in filters and answers. */
export function authorForm(n: CslName): string {
  const family = tidy(n.family);
  const given = tidy(n.given);
  return family ? (given ? `${family}, ${given}` : family) : tidy(n.literal) || given;
}

/** "Marcel Mauss". */
const authorLabel = (n: CslName) => (tidy(n.family) ? [tidy(n.given), tidy(n.family)].filter(Boolean).join(' ') : authorForm(n));

/** The people the list names: authors, else editors, else interviewers. */
export const listedPeople = (csl: CslData): CslName[] => ([csl.author, csl.editor, csl.interviewer].find((l) => l && l.length > 0) ?? []).filter((n) => authorForm(n));

/** The forms of everyone an item is by: authors, editors and interviewers. */
export const itemForms = (item: Pick<Item, 'kind' | 'csl'>): string[] =>
  item.kind === 'note' ? [] : [...(item.csl.author ?? []), ...(item.csl.editor ?? []), ...(item.csl.interviewer ?? [])].map(authorForm).filter(Boolean);

/** Letters and digits only, without accents or capitals: "J.-P." → "j p". */
const fold = (text: string) => foldText(text).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

interface Form {
  form: string;
  label: string;
  family: string;
  given: string[];
  /** Same key: only accents, capitals or punctuation differ. */
  key: string;
  /** An organization or an alias: never suggested by surname. */
  whole: boolean;
  itemIds: Set<string>;
}

/** Could one be a shorter way of writing the other? "M." / "Marcel", "" / "Marcel", "Marcel" / "Marcel I." */
function fits(a: string[], b: string[]): boolean {
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i++) {
    const [x, y] = [a[i], b[i]];
    if (x !== y && !(x.length === 1 && y.startsWith(x)) && !(y.length === 1 && x.startsWith(y))) return false;
  }
  return true;
}

const given = (f: Form) => f.given.join('').length;
const accents = (f: Form) => f.form.length - f.form.replace(/[^\p{ASCII}]/gu, '').length;
/** "MAUSS", as some catalogues write surnames. */
const shouted = (f: Form) => f.form.length > 3 && /^\p{Lu}{2}/u.test(f.form);
/** The fullest form first: the longest given name, not in capitals, with its accents, the most used. */
const fullest = (a: Form, b: Form) =>
  Number(a.whole) - Number(b.whole) || given(b) - given(a) || Number(shouted(a)) - Number(shouted(b)) || accents(b) - accents(a) || b.itemIds.size - a.itemIds.size || (a.form < b.form ? -1 : 1);

/** A pair in the order it is stored in. */
export const matchPair = (x: string, y: string): [string, string] => (x < y ? [x, y] : [y, x]);
const pairKey = (x: string, y: string) => matchPair(x, y).join('\u0000');

export function buildAuthorIndex(items: Item[], matches: AuthorMatch[] = []): AuthorIndex {
  const forms = new Map<string, Form>();
  for (const item of items) {
    if (item.deletedAt || item.kind === 'note') continue;
    for (const n of [...(item.csl.author ?? []), ...(item.csl.editor ?? []), ...(item.csl.interviewer ?? [])]) {
      const form = authorForm(n);
      if (!form) continue;
      let f = forms.get(form);
      if (!f) {
        const whole = !tidy(n.family);
        const family = fold(whole ? form : n.family!) || form;
        const givens = whole ? [] : fold(n.given ?? '').split(' ').filter(Boolean);
        f = { form, label: authorLabel(n), family, given: givens, key: `${whole ? '' : 'p'}|${family}|${givens.join(' ')}`, whole, itemIds: new Set() };
        forms.set(form, f);
      }
      f.itemIds.add(item.id);
    }
  }

  const apart = new Set<string>();
  const joined = matches.filter((m) => {
    if (!m.same) apart.add(pairKey(m.a, m.b));
    return m.same && forms.has(m.a) && forms.has(m.b);
  });

  // Each form's group; groups are merged by moving the members of one to the other.
  const groupOf = new Map<string, Form[]>([...forms.values()].map((f) => [f.form, [f]]));
  const separate = (x: Form[], y: Form[]) => apart.size > 0 && x.some((a) => y.some((b) => apart.has(pairKey(a.form, b.form))));
  const join = (a: string, b: string) => {
    const x = groupOf.get(a)!;
    const y = groupOf.get(b)!;
    if (x === y) return;
    x.push(...y);
    for (const f of y) groupOf.set(f.form, x);
  };
  for (const m of joined) join(m.a, m.b);

  const by = (key: (f: Form) => string) => {
    const map = new Map<string, Form[]>();
    for (const f of forms.values()) {
      const list = map.get(key(f));
      if (list) list.push(f);
      else map.set(key(f), [f]);
    }
    return map;
  };
  const automatic: AuthorIndex['automatic'] = [];
  const answered = new Set(matches.map((m) => pairKey(m.a, m.b)));
  for (const same of by((f) => f.key).values()) {
    if (same.length < 2) continue;
    const [first, ...others] = same.sort(fullest);
    for (const f of others) {
      if (groupOf.get(f.form) !== groupOf.get(first.form) && separate(groupOf.get(f.form)!, groupOf.get(first.form)!)) continue;
      join(first.form, f.form);
      if (!answered.has(pairKey(first.form, f.form))) automatic.push({ name: first.form, other: f.form });
    }
  }

  const authors: Author[] = [];
  const byForm = new Map<string, Author>();
  const authorOf = new Map<Form[], Author>();
  for (const group of new Set(groupOf.values())) {
    group.sort(fullest);
    const author: Author = { name: group[0].form, label: group[0].label, forms: group.map((f) => f.form), itemIds: new Set(group.flatMap((f) => [...f.itemIds])) };
    authors.push(author);
    authorOf.set(group, author);
    for (const f of group) byForm.set(f.form, author);
  }
  authors.sort((a, b) => foldText(a.name).localeCompare(foldText(b.name)) || (a.name < b.name ? -1 : 1));

  // Which authors could be the same: same surname and given names that fit, with nothing against it.
  const options = new Map<Form[], Set<Form[]>>();
  const suggest = (x: Form[], y: Form[]) => {
    if (x === y || separate(x, y)) return;
    const [short, long] = fullest(x[0], y[0]) > 0 ? [x, y] : [y, x];
    options.set(short, (options.get(short) ?? new Set()).add(long));
  };
  for (const [, same] of by((f) => (f.whole ? `w|${f.form}` : f.family))) {
    const groups = [...new Set(same.map((f) => groupOf.get(f.form)!))];
    for (let i = 0; i < groups.length; i++)
      for (let j = i + 1; j < groups.length; j++) {
        const [x, y] = [groups[i], groups[j]].map((g) => g.filter((f) => same.includes(f)));
        if (x.every((a) => y.every((b) => fits(a.given, b.given)))) suggest(groups[i], groups[j]);
      }
  }
  // "Marcel Mauss" written in one piece, as some catalogues do.
  const straight = by((f) => (f.whole || !f.given.length ? '' : `${f.given.join(' ')} ${f.family}`));
  for (const f of forms.values()) if (f.whole && f.family.includes(' ')) for (const p of straight.get(f.family) ?? []) suggest(groupOf.get(f.form)!, groupOf.get(p.form)!);

  const suggestions = [...options]
    .map(([short, longs]) => ({
      name: authorOf.get(short)!.name,
      // "Mauss" may be "Mauss, M.", which may be "Mauss, Marcel": only the last one is asked about.
      options: [...longs]
        .filter((l) => ![...(options.get(l) ?? [])].some((further) => longs.has(further)))
        .map((l) => authorOf.get(l)!.name)
        .sort((a, b) => a.localeCompare(b)),
    }))
    .sort((a, b) => foldText(a.name).localeCompare(foldText(b.name)));

  return { authors, byForm, suggestions, automatic };
}

/** Is this item by that author (under any of the ways the name is written)? */
export function isBy(item: Item, author: string, index?: AuthorIndex): boolean {
  const who = index?.byForm.get(author);
  return who ? who.itemIds.has(item.id) : itemForms(item).includes(author);
}

/** What is still to check about this author: the names it may be, or that may be it. */
export function possibleNames(index: AuthorIndex, author: string): string[] {
  const name = index.byForm.get(author)?.name ?? author;
  return index.suggestions.flatMap((s) => (s.name === name ? s.options : s.options.includes(name) ? [s.name] : []));
}
