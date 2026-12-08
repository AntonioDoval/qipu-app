import { getRequestConfig } from 'next-intl/server';
import { cookies, headers } from 'next/headers';

import { defaultLocale, LOCALE_COOKIE, locales, type Locale } from './locales';

export default getRequestConfig(async () => {
  // Read locale from cookie, fallback to default
  const cookieStore = await cookies();
  const localeCookie = cookieStore.get(LOCALE_COOKIE)?.value;
  // No choice made yet (e.g. a first visit to the homepage): the browser's preferred language.
  const locale = locales.includes(localeCookie as Locale)
    ? (localeCookie as Locale)
    : fromBrowser((await headers()).get('accept-language'));

  return {
    locale,
    messages: (await import(`../messages/${locale}.json`)).default,
  };
});

/** The first of the browser's languages that Qipu has ("en-GB,en;q=0.9,es;q=0.8" → en). */
function fromBrowser(acceptLanguage: string | null): Locale {
  for (const part of (acceptLanguage ?? '').split(',')) {
    const code = part.split(';')[0].trim().slice(0, 2).toLowerCase();
    if (locales.includes(code as Locale)) return code as Locale;
  }
  return defaultLocale;
}
