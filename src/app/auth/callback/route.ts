import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { dropGoogleTokens } from '@/lib/server/sessionCookie';
import { createClient } from '@/lib/supabase/server';
import { encryptToken, serverTokenKey } from '@/lib/server/tokenCrypto';

// Only allow redirects to a path on this site. Anything else ("//evil.com",
// "@evil.com", "https://…", "/\evil.com") would let a crafted login link send
// the user to another website after signing in.
function safeNext(value: string | null): string {
  if (!value || !value.startsWith('/') || value.startsWith('//') || value.startsWith('/\\')) {
    return '/library';
  }
  return value;
}

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get('code');
  // Where to go afterwards: set by the browser in a short-lived cookie (see lib/google/driveAuth.ts).
  const cookieStore = await cookies();
  const returnTo = cookieStore.get('qipu-return-to')?.value;
  const next = safeNext(searchParams.get('next') ?? (returnTo ? decodeURIComponent(returnTo) : null));
  cookieStore.delete('qipu-return-to');

  if (code) {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      // Google sends a long-lived refresh token only here, and only when the user granted
      // offline access. Keep it (encrypted) so Drive keeps working after the first hour.
      const refreshToken = data.session?.provider_refresh_token;
      const key = serverTokenKey();
      if (refreshToken && key) {
        const { error: saveError } = await supabase.rpc('save_google_credentials', {
          p_refresh_token_encrypted: encryptToken(refreshToken, key),
          p_scopes: 'drive.file',
        });
        if (saveError) console.error('Could not save Google credentials:', saveError.message);
      } else if (refreshToken && !key) {
        console.error('QIPU_TOKEN_KEY is not set: the Google Drive key was not saved.');
      }
      // The Drive key is saved (or can't be): take Google's keys out of the browser's cookie.
      if (await dropGoogleTokens(supabase, data.session)) return NextResponse.redirect(`${origin}${next}`);
      // It failed: no session at all, rather than one that carries the key. Signing in again fixes it.
      for (const { name } of cookieStore.getAll()) if (name.startsWith('sb-')) cookieStore.delete(name);
    }
  }

  // Sign-in failed: back to the login page with a message.
  return NextResponse.redirect(`${origin}/?error=auth`);
}
