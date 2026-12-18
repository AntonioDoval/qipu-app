// Shared by the server (request.ts) and the browser (language switch).
export const locales = ['es', 'en', 'pt'] as const;
export type Locale = (typeof locales)[number];
export const defaultLocale: Locale = 'es';
export const LOCALE_COOKIE = 'qipu-locale';
/** Each language's name, written in that language (for language menus). */
export const LOCALE_NAMES: Record<Locale, string> = { es: 'Español', en: 'English', pt: 'Português' };

/** Is this one of Qipu's languages? */
export function isLocale(value: unknown): value is Locale {
  return locales.includes(value as Locale);
}

/**
 * The regional variant used for dates, numbers and Google's own windows: English is British
 * (day before month), Portuguese is Brazilian. Spanish stays generic.
 */
export const LOCALE_TAGS: Record<Locale, string> = { es: 'es', en: 'en-GB', pt: 'pt-BR' };

/** The regional tag for any locale string (an unknown one is returned as it is). */
export function localeTag(locale: string): string {
  return isLocale(locale) ? LOCALE_TAGS[locale] : locale;
}
