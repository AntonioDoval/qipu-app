import { createClient } from '@supabase/supabase-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { checkSignedIn } from './signInCheck';

// The real Supabase library, with a pretend server and a pretend place to keep the session.
const KEY = 'session';
const kept = new Map<string, string>();
let answer: () => Promise<Response>;
let calls: string[];

const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
function session(secondsLeft: number, refresh = 'r1') {
  const exp = Math.floor(Date.now() / 1000) + secondsLeft;
  const user = { id: 'u1', aud: 'authenticated', email: 'a@example.org', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01' };
  return { access_token: `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: 'u1', exp })}.${b64({})}`, refresh_token: refresh, token_type: 'bearer', expires_in: secondsLeft, expires_at: exp, user };
}
const json = (body: object, status = 200) => async () => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

const check = async () => {
  const client = createClient('https://pretend.supabase.co', 'anon', {
    auth: {
      storageKey: KEY,
      autoRefreshToken: false,
      storage: { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => void kept.set(k, v), removeItem: (k) => void kept.delete(k) },
    },
    global: {
      fetch: (url) => {
        calls.push(String(url));
        return answer();
      },
    },
  });
  const result = checkSignedIn(client.auth);
  await vi.runAllTimersAsync(); // it tries again for up to 30 seconds without a connection
  return result;
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  kept.clear();
  calls = [];
  answer = json({}, 500);
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('is someone signed in', () => {
  it('says yes without calling Supabase while the session is good', async () => {
    kept.set(KEY, JSON.stringify(session(3600)));
    expect(await check()).toBe('yes');
    expect(calls).toEqual([]);
  });

  it('renews a session that ran out', async () => {
    kept.set(KEY, JSON.stringify(session(-60)));
    answer = json(session(3600, 'r2'));
    expect(await check()).toBe('yes');
    expect(kept.get(KEY)).toContain('r2');
  });

  it('says no when nobody signed in', async () => {
    expect(await check()).toBe('no');
    expect(calls).toEqual([]);
  });

  it('says no, and clears it, when Supabase refuses the session', async () => {
    kept.set(KEY, JSON.stringify(session(-60)));
    answer = json({ code: 'refresh_token_not_found', message: 'Invalid Refresh Token' }, 400);
    await check();
    expect(await check()).toBe('no');
    expect(kept.has(KEY)).toBe(false);
  });

  it.each([
    ['there is no connection', async () => Promise.reject(new TypeError('Failed to fetch'))],
    ['Supabase is down', json({ message: 'down' }, 503)],
  ])('does not know, and keeps the session, when %s', async (_, failing) => {
    kept.set(KEY, JSON.stringify(session(-60)));
    answer = failing;
    expect(await check()).toBe('unknown');
    expect(kept.get(KEY)).toContain('r1');
    answer = json(session(3600, 'r2')); // it comes back
    vi.setSystemTime(Date.now() + 120_000);
    expect(await check()).toBe('yes');
  });
});
