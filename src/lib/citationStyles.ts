// The citation styles Qipu ships with (CSL files in public/csl/, from the Citation Style Language
// project, CC BY-SA 3.0); their names are in the messages (citation.style.<id>). Kept apart from the citation engine so menus can list them without loading it.

export const CITATION_STYLES = [
  { id: 'apa', file: 'apa.csl' },
  { id: 'apa-6th-edition', file: 'apa-6th-edition.csl' },
  { id: 'chicago-author-date', file: 'chicago-author-date.csl' },
  { id: 'chicago-notes-bibliography', file: 'chicago-notes-bibliography.csl' },
  { id: 'modern-language-association', file: 'modern-language-association.csl' },
  { id: 'harvard-cite-them-right', file: 'harvard-cite-them-right.csl' },
  { id: 'american-anthropological-association', file: 'american-anthropological-association.csl' },
] as const;

export type BuiltInStyleId = (typeof CITATION_STYLES)[number]['id'];
/** A built-in style, or 'custom': the .csl file the person uploaded. */
export type CitationStyleId = BuiltInStyleId | 'custom';

export const DEFAULT_CITATION_STYLE: BuiltInStyleId = 'apa';
/** Longest .csl file accepted (the biggest common styles are around 250 KB). */
export const CUSTOM_STYLE_MAX_LENGTH = 500_000;

export function isCitationStyleId(id: unknown): id is CitationStyleId {
  return id === 'custom' || CITATION_STYLES.some((s) => s.id === id);
}

export function builtInStyle(id: string) {
  return CITATION_STYLES.find((s) => s.id === id) ?? null;
}

/** The CSL locale files Qipu ships (in public/csl/), one per app language. */
export const CSL_LOCALES = { es: 'es-ES', en: 'en-US', pt: 'pt-BR' } as const;
export type CslLocale = (typeof CSL_LOCALES)[keyof typeof CSL_LOCALES];

/** The CSL locale file for the app language (citations follow the app language). */
export function cslLocaleFor(appLocale: string): CslLocale {
  const lang = appLocale.slice(0, 2).toLowerCase();
  return lang in CSL_LOCALES ? CSL_LOCALES[lang as keyof typeof CSL_LOCALES] : 'en-US';
}

export type CustomStyleProblem = 'notXml' | 'notStyle' | 'dependent' | 'tooLong';

/**
 * Check an uploaded .csl file: it must be an independent CSL style (a dependent style only points to
 * another one, which Qipu cannot fetch). Returns its title, or what is wrong with it.
 */
export function readCustomStyle(xml: string): { title: string; noteStyle: boolean } | { problem: CustomStyleProblem } {
  if (xml.length > CUSTOM_STYLE_MAX_LENGTH) return { problem: 'tooLong' };
  const text = xml.replace(/^﻿/, '').trim();
  if (!text.startsWith('<')) return { problem: 'notXml' };
  const root = /<style\b([^>]*)>/.exec(text);
  if (!root || !/xmlns\s*=\s*["']http:\/\/purl\.org\/net\/xbiblio\/csl["']/.test(root[1])) return { problem: 'notStyle' };
  if (/<link\b[^>]*rel\s*=\s*["']independent-parent["']/.test(text) || !/<citation\b/.test(text)) return { problem: 'dependent' };
  const title = /<info>[\s\S]*?<title>([\s\S]*?)<\/title>/.exec(text)?.[1]?.trim() ?? '';
  const noteStyle = /class\s*=\s*["']note["']/.test(root[1]);
  return { title: decodeXml(title) || 'CSL', noteStyle };
}

function decodeXml(s: string): string {
  return s
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&amp;/g, '&');
}
