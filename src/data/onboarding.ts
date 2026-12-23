// Whether someone has seen the tour, and how far they are in Getting started: kept in their account
// (Supabase's own user record, so no table), also when the library lives in the browser.

import { readOnboarding, type Onboarding } from '@/lib/onboarding';
import { DataError } from './types';

const KEY = 'qipu_onboarding';

/** The part of Supabase's sign-in client this uses. */
export interface AccountAuth {
  getUser(): Promise<{ data: { user: { user_metadata?: Record<string, unknown> } | null }; error: unknown }>;
  updateUser(changes: { data: Record<string, unknown> }): Promise<{ error: unknown }>;
}

export function accountOnboarding(auth: () => AccountAuth) {
  return {
    async getOnboarding(): Promise<Onboarding> {
      const { data, error } = await auth().getUser();
      if (error || !data.user) throw new DataError('Could not load what you have seen of the tour.', error);
      return readOnboarding(data.user.user_metadata?.[KEY]);
    },
    async saveOnboarding(state: Onboarding): Promise<void> {
      const { error } = await auth().updateUser({ data: { [KEY]: state } });
      if (error) throw new DataError('Could not save what you have seen of the tour.', error);
    },
  };
}
