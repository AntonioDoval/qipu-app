// GET /sitemap.xml: the public pages, for search engines (see src/lib/seo.ts).
import { sitemapXml } from '@/lib/seo';

export function GET(request: Request) {
  return new Response(sitemapXml(request.headers.get('host')), {
    headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=3600' },
  });
}
