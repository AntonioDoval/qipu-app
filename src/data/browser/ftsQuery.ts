import type { ParsedSearch } from '@/lib/searchWords';

/**
 * A search as an FTS5 query, the twin of `toTsQuery` for the database in the browser. Every word is
 * quoted and holds only letters and digits, so typed text can't break the query. Null when empty.
 */
export function toFtsQuery(search: ParsedSearch): string | null {
  const groups = search.flatMap((terms) => {
    const write = (t: (typeof terms)[number]) => `"${t.words.join(' ')}"${t.prefix ? ' *' : ''}`;
    const wanted = terms.filter((t) => !t.negate).map(write);
    if (!wanted.length) return []; // parseSearch leaves these out already
    // FTS5's NOT takes two sides: (a AND b) NOT (c OR d).
    const unwanted = terms.filter((t) => t.negate).map(write);
    const all = `(${wanted.join(' AND ')})`;
    return [unwanted.length ? `(${all} NOT (${unwanted.join(' OR ')}))` : all];
  });
  return groups.length ? groups.join(' OR ') : null;
}
