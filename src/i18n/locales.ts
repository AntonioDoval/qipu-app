// Shared by the server (request.ts) and the browser (language switch).
export const locales = ['es', 'en'] as const;
export type Locale = (typeof locales)[number];
export const defaultLocale: Locale = 'es';
export const LOCALE_COOKIE = 'qipu-locale';
/** Each language's name, written in that language (for language menus). */
export const LOCALE_NAMES: Record<Locale, string> = { es: 'Español', en: 'English' };
