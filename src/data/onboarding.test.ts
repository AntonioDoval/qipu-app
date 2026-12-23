import { describe, expect, it } from 'vitest';
import { FIRST_VISIT } from '@/lib/onboarding';
import { createBrowserData } from './browser/data';
import type { Remote } from './browser/client';
import { createMemoryData } from './memory';
import { accountOnboarding, type AccountAuth } from './onboarding';

/** An account like Supabase's: what is saved joins what Google already put there. */
function account(offline = false) {
  let metadata: Record<string, unknown> = { full_name: 'Ana' };
  const auth: AccountAuth = {
    getUser: async () => (offline ? { data: { user: null }, error: new Error('offline') } : { data: { user: { user_metadata: metadata } }, error: null }),
    updateUser: async ({ data }) => {
      metadata = { ...metadata, ...data };
      return { error: offline ? new Error('offline') : null };
    },
  };
  return { auth, metadata: () => metadata };
}

const seen = { tour: true, list: true, done: ['text' as const], tips: ['reader' as const] };

describe('what a person has seen of the tour', () => {
  it('is kept in their account, next to what is already there', async () => {
    const { auth, metadata } = account();
    const data = accountOnboarding(() => auth);
    expect(await data.getOnboarding()).toEqual(FIRST_VISIT);
    await data.saveOnboarding(seen);
    expect(await data.getOnboarding()).toEqual(seen);
    expect(metadata().full_name).toBe('Ana');
  });

  it('fails, rather than look like a first visit, when the account cannot be reached', async () => {
    const data = accountOnboarding(() => account(true).auth);
    await expect(data.getOnboarding()).rejects.toThrow();
    await expect(data.saveOnboarding(seen)).rejects.toThrow();
  });

  it('goes to the account also when the library is in the browser, and never to that library', async () => {
    const { auth } = account();
    const data = createBrowserData(
      async () => {
        throw new Error('The library was asked.');
      },
      { userId: 'ana', remote: () => ({ auth }) as Remote },
    );
    await data.saveOnboarding(seen);
    expect(await data.getOnboarding()).toEqual(seen);
  });

  it('does not open the tour by itself in the sample library', async () => {
    expect((await createMemoryData().getOnboarding()).tour).toBe(true);
    expect((await createMemoryData({ sample: false }).getOnboarding()).tour).toBe(false);
  });
});
