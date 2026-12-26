import { getRequestConfig } from 'next-intl/server';
import { cookies, headers } from 'next/headers';

import { isLocale, LOCALE_COOKIE, preferredLocale } from './locales';

// For the public pages. The app's screens find the language in the browser (src/lib/locale.ts).
export default getRequestConfig(async () => {
  // Read locale from cookie, fallback to default
  const cookieStore = await cookies();
  const localeCookie = cookieStore.get(LOCALE_COOKIE)?.value;
  // No choice made yet (e.g. a first visit to the homepage): the browser's preferred language.
  const locale = isLocale(localeCookie)
    ? localeCookie
    : preferredLocale(((await headers()).get('accept-language') ?? '').split(','));

  return {
    locale,
    messages: (await import(`../messages/${locale}.json`)).default,
  };
});
