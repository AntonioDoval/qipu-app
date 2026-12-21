// robots.txt and sitemap.xml for search engines. Only the production site is listed; staging and
// previews ask search engines to stay away. The app's private pages (library, items, admin, sign-in)
// redirect signed-out visitors to the homepage, so search engines are told not to visit them at all.

/** The production address. Any other host (staging, previews, localhost) is kept out of search engines. */
export const PRODUCTION_HOST = 'qipu.com.ar';

/** The public pages, in the sitemap. */
export const PUBLIC_PATHS = ['/', '/guide', '/privacy'] as const;

const PRIVATE_PATHS = ['/library', '/item/', '/admin', '/auth/', '/api/'];

export function isProductionHost(host: string | null): boolean {
  const name = (host ?? '').toLowerCase().split(':')[0];
  return name === PRODUCTION_HOST || name === `www.${PRODUCTION_HOST}`;
}

export function robotsTxt(host: string | null): string {
  if (!isProductionHost(host)) return 'User-agent: *\nDisallow: /\n';
  return [
    'User-agent: *',
    ...PRIVATE_PATHS.map((p) => `Disallow: ${p}`),
    '',
    `Sitemap: https://${PRODUCTION_HOST}/sitemap.xml`,
    '',
  ].join('\n');
}

export function sitemapXml(host: string | null): string {
  const urls = isProductionHost(host)
    ? PUBLIC_PATHS.map((p) => `  <url><loc>https://${PRODUCTION_HOST}${p === '/' ? '/' : p}</loc></url>`)
    : [];
  return ['<?xml version="1.0" encoding="UTF-8"?>', '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">', ...urls, '</urlset>', ''].join('\n');
}
