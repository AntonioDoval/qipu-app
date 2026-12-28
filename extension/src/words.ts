// The window's texts, in the language of Qipu (once it has said which) or of the browser. They are
// Qipu's own messages (src/messages); only these groups go into the extension.

import { common as enC, extension as enX, form as enF, newReference as enN, types as enT } from '@/messages/en.json';
import { common as esC, extension as esX, form as esF, newReference as esN, types as esT } from '@/messages/es.json';
import { common as ptC, extension as ptX, form as ptF, newReference as ptN, types as ptT } from '@/messages/pt.json';
import { isLocale, preferredLocale, type Locale } from '@/i18n/locales';
import { LOCALE } from './messages';

const all = {
  en: { common: enC, extension: enX, form: enF, newReference: enN, types: enT },
  es: { common: esC, extension: esX, form: esF, newReference: esN, types: esT },
  pt: { common: ptC, extension: ptX, form: ptF, newReference: ptN, types: ptT },
} satisfies Record<Locale, unknown>;
export type Words = (typeof all)['en'];

export async function loadWords(): Promise<{ locale: Locale; words: Words }> {
  const kept: unknown = (await chrome.storage.local.get(LOCALE))[LOCALE];
  const locale = isLocale(kept) ? kept : preferredLocale(navigator.languages);
  return { locale, words: all[locale] };
}

/** "It couldn’t be saved: {error}" with its {error}. */
export const fill = (message: string, values: Record<string, string>) => message.replace(/\{(\w+)\}/g, (whole, key: string) => values[key] ?? whole);
