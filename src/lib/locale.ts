// Browser side of the language: the choice is kept in a cookie, which the server reads for the public
// pages and the browser for the app's screens.
import { isLocale, LOCALE_COOKIE, preferredLocale, type Locale } from '@/i18n/locales';

/** The language chosen in this browser; without a choice, the first of its languages that Qipu has. */
export function browserLocale(): Locale {
  const chosen = new RegExp(`(?:^|; )${LOCALE_COOKIE}=([^;]*)`).exec(document.cookie)?.[1];
  return isLocale(chosen) ? chosen : preferredLocale(navigator.languages ?? [navigator.language]);
}

export function setLocaleCookie(locale: Locale): void {
  document.cookie = `${LOCALE_COOKIE}=${locale}; path=/; max-age=31536000; samesite=lax`;
}
