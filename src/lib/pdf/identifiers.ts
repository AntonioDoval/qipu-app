// Finding identifiers on a PDF's first pages, so the details can be looked up (step 4, part 4).

// DOI: "10." + registrant + "/" + suffix (Crossref's recommended pattern), possibly split by
// a line break or written as a doi.org link.
const DOI = /\b(10\.\d{4,9}\/[-._;()/:A-Z0-9]+)/gi;

/** DOIs in the text, without trailing punctuation, no duplicates (case-insensitive). */
export function findDois(text: string): string[] {
  // A DOI broken across lines after a hyphen: in DOIs that hyphen is part of the DOI, so keep it.
  const joined = text.replace(/(10\.\d{4,9}\/\S+-)\s*\n\s*(\S)/g, '$1$2');
  const seen = new Map<string, string>();
  for (const m of joined.matchAll(DOI)) {
    const doi = m[1].replace(/[.,;:)\]]+$/, '');
    if (!seen.has(doi.toLowerCase())) seen.set(doi.toLowerCase(), doi);
  }
  return [...seen.values()];
}

export function validIsbn10(d: string): boolean {
  if (!/^\d{9}[\dX]$/.test(d)) return false;
  const sum = [...d].reduce((s, c, i) => s + (c === 'X' ? 10 : Number(c)) * (10 - i), 0);
  return sum % 11 === 0;
}

export function validIsbn13(d: string): boolean {
  if (!/^97[89]\d{10}$/.test(d)) return false;
  const sum = [...d].reduce((s, c, i) => s + Number(c) * (i % 2 ? 3 : 1), 0);
  return sum % 10 === 0;
}

/** ISBNs in the text (10 or 13 digits, hyphens or spaces allowed), only those whose check digit is right. */
export function findIsbns(text: string): string[] {
  const out = new Set<string>();
  for (const m of text.matchAll(/(?:ISBN(?:-1[03])?:?\s*)?\b((?:97[89][-\s]?)?\d{1,5}[-\s]?\d{1,7}[-\s]?\d{1,7}[-\s]?[\dX])\b/gi)) {
    const digits = m[1].replace(/[-\s]/g, '').toUpperCase();
    if ((digits.length === 13 && validIsbn13(digits)) || (digits.length === 10 && validIsbn10(digits))) out.add(digits);
  }
  return [...out];
}
