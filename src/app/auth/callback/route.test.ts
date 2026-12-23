import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { decryptToken } from '@/lib/server/tokenCrypto';

// The real sign-in route and the real Supabase library, with a pretend Supabase server and cookies.
const jar = new Map<string, string>();
vi.mock('next/headers', () => ({
  cookies: async () => ({
    getAll: () => [...jar].map(([name, value]) => ({ name, value })),
    get: (name: string) => (jar.has(name) ? { name, value: jar.get(name)! } : undefined),
    set: (name: string, value: string, options?: { maxAge?: number }) => (options?.maxAge === 0 ? jar.delete(name) : jar.set(name, value)),
    delete: (name: string) => jar.delete(name),
  }),
}));

const REFRESH = 'google-long-lived-key';
const ACCESS = 'google-one-hour-pass';
const KEY = Buffer.alloc(32, 7);
const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
const exp = Math.floor(Date.now() / 1000) + 3600;
const jwt = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: 'u1', exp })}.${b64({})}`;
const user = { id: 'u1', aud: 'authenticated', email: 'a@example.org', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01' };

let saved: { p_refresh_token_encrypted: string } | null;
let userWorks: boolean;

/** What the browser could read in its Supabase cookies, decoded (long ones come in pieces: name.0, name.1…). */
function sessionInBrowser(): string {
  const text = [...jar].filter(([n]) => /^sb-.*-auth-token(\.\d+)?$/.test(n)).sort(([a], [b]) => a.localeCompare(b, 'en', { numeric: true })).map(([, v]) => v).join('');
  return Buffer.from(text.replace(/^base64-/, ''), 'base64url').toString('utf8');
}

beforeEach(() => {
  jar.clear();
  jar.set('sb-pretend-auth-token-code-verifier', `base64-${Buffer.from(JSON.stringify('verifier')).toString('base64url')}`);
  saved = null;
  userWorks = true;
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://pretend.supabase.co');
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'anon');
  vi.stubEnv('QIPU_TOKEN_KEY', KEY.toString('base64'));
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input instanceof Request ? input.url : input);
    if (url.includes('/auth/v1/token')) {
      // Long enough for the cookie to be cut into pieces, as with real keys.
      return Response.json({ access_token: jwt, refresh_token: 'supabase-refresh', token_type: 'bearer', expires_in: 3600, expires_at: exp, user, provider_token: ACCESS.padEnd(3000, 'x'), provider_refresh_token: REFRESH });
    }
    if (url.includes('/auth/v1/user')) return userWorks ? Response.json(user) : Response.json({ message: 'no' }, { status: 400 });
    if (url.includes('/rpc/save_google_credentials')) {
      saved = JSON.parse(String(init?.body));
      return new Response(null, { status: 204 });
    }
    throw new Error(`Unexpected request: ${url}`);
  });
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function signIn(): Promise<string | null> {
  const { GET } = await import('./route');
  return (await GET(new Request('https://qipu.test/auth/callback?code=abc'))).headers.get('location');
}

describe('signing in with Google', () => {
  it('keeps the Drive key encrypted, and out of the browser', async () => {
    expect(await signIn()).toBe('https://qipu.test/library');
    expect(decryptToken(saved!.p_refresh_token_encrypted, KEY)).toBe(REFRESH);
    const session = JSON.parse(sessionInBrowser());
    expect(session).toMatchObject({ access_token: jwt, refresh_token: 'supabase-refresh' });
    expect(JSON.stringify(session)).not.toContain('google-');
    expect(session).not.toHaveProperty('provider_refresh_token');
  });

  it('leaves no session if the cookie cannot be cleaned', async () => {
    userWorks = false;
    expect(await signIn()).toBe('https://qipu.test/?error=auth');
    expect([...jar.keys()].filter((n) => n.startsWith('sb-'))).toEqual([]);
  });
});
