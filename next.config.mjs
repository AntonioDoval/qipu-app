import createNextIntlPlugin from 'next-intl/plugin';

const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts');

/** @type {import('next').NextConfig} */
const nextConfig = {
  // The user guide's Markdown files are read on the server (src/app/guide/page.tsx).
  outputFileTracingIncludes: {
    '/guide': ['./src/content/guide/*.md'],
  },
  // Items were at /item/<id> until 2026-12-26: links kept from then still open (with what follows the
  // "?", such as a highlight). Not "permanent", which browsers remember for good.
  async redirects() {
    return [{ source: '/item/:id', destination: '/item?id=:id', permanent: false }];
  },
  // Keep visited pages in the browser for 30 minutes, so going back to the library (or to an item)
  // doesn't wait on the server. Safe here: the pages hold no data of their own (the library lives in
  // the browser, see LibraryProvider), and signing out clears them (router.refresh).
  experimental: {
    staleTimes: { dynamic: 1800, static: 1800 },
  },
  images: {
    remotePatterns: [
      { protocol: 'https', hostname: '*.googleusercontent.com' },
      { protocol: 'https', hostname: 'drive.google.com' },
      { protocol: 'https', hostname: '*.supabase.co' },
    ],
  },
};

export default withNextIntl(nextConfig);
