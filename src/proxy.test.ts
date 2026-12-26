import { NextRequest } from 'next/server';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { proxy } from './proxy';

// The front page, with the real Supabase library and a pretend Supabase server.
const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
const user = { id: 'u1', aud: 'authenticated', email: 'a@example.org', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01' };
function session(secondsLeft: number, refresh: string) {
  const exp = Math.floor(Date.now() / 1000) + secondsLeft;
  return { access_token: `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: 'u1', exp })}.${b64({})}`, refresh_token: refresh, token_type: 'bearer', expires_in: secondsLeft, expires_at: exp, user };
}
const visit = (path: string, kept?: object) =>
  proxy(new NextRequest(`https://qipu.test${path}`, { headers: kept ? { cookie: `sb-pretend-auth-token=base64-${b64(kept)}` } : {} }));

beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://pretend.supabase.co');
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'anon');
  vi.stubGlobal('fetch', async (url: string | URL | Request) => Response.json(String(url).includes('/token') ? session(3600, 'renewed') : user));
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

it('shows the front page to someone signed out, and keeps them out of /admin', async () => {
  expect((await visit('/')).headers.get('location')).toBeNull();
  expect((await visit('/admin')).headers.get('location')).toBe('https://qipu.test/');
});

it('sends someone signed in to their library', async () => {
  expect((await visit('/', session(3600, 'r1'))).headers.get('location')).toBe('https://qipu.test/library');
});

it('sends a session it had to renew along with them', async () => {
  const response = await visit('/', session(-60, 'r1'));
  expect(response.headers.get('location')).toBe('https://qipu.test/library');
  const cookie = response.cookies.getAll().map((c) => c.value).join('');
  expect(Buffer.from(cookie.replace(/^base64-/, ''), 'base64url').toString()).toContain('renewed');
});
