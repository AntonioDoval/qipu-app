import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { SAMPLE_MODE } from '@/lib/sampleMode';

// Runs before two pages only: the front page (someone signed in goes on to their library) and /admin
// (only for someone signed in). The library and the items don't pass through here: they are made in
// advance and check the session in the browser (components/shell/SignInGate.tsx).
export async function proxy(request: NextRequest) {
  // Local sample mode (development only): no sign-in needed.
  if (SAMPLE_MODE) return NextResponse.next({ request });

  let supabaseResponse = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          );
          supabaseResponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  // Refresh session — must not contain any logic between createClient and getClaims.
  // getClaims checks the sign-in token with the project's public key (ECC signing keys), on this
  // server, so moving between pages doesn't wait on a call to Supabase. It still calls Supabase
  // when the token needs renewing (about once an hour).
  const { data } = await supabase.auth.getClaims();
  const user = data?.claims ?? null;

  const { pathname } = request.nextUrl;

  // If the session was just renewed, the new one goes along: the old one no longer works.
  const goTo = (path: string) => {
    const url = request.nextUrl.clone();
    url.pathname = path;
    const response = NextResponse.redirect(url);
    supabaseResponse.cookies.getAll().forEach((cookie) => response.cookies.set(cookie));
    return response;
  };
  if (!user && pathname !== '/') return goTo('/');
  if (user && pathname === '/') return goTo('/library');

  return supabaseResponse;
}

export const config = {
  matcher: ['/', '/admin'],
};
