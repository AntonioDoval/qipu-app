// GET /robots.txt: what search engines may visit (see src/lib/seo.ts).
import { robotsTxt } from '@/lib/seo';

export function GET(request: Request) {
  return new Response(robotsTxt(request.headers.get('host')), {
    headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=3600' },
  });
}
