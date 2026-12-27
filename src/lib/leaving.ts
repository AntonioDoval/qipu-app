// The page is being left on purpose (to Google's screen, or on signing out): nothing asks "leave
// this page?" on the way.

import { SENT_OUT_KEY } from './opening';

let leaving = false;
export const leavingOnPurpose = () => leaving;
export function setLeaving(on: boolean): void {
  leaving = on;
}

/** To the front page, starting afresh: nothing of the library stays in this tab. */
export function goToFrontPage(): void {
  leaving = true;
  try {
    sessionStorage.setItem(SENT_OUT_KEY, String(Date.now()));
  } catch {
    // Storage off: only the safeguard against going round in circles is missing.
  }
  window.location.replace('/');
}
