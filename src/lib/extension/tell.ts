// A message from Qipu's page to the browser extension's script on it (extension/src/bridge.ts), if
// the person has the extension. Only this same page can hear it.
import type { FromQipu } from './protocol';

export function tellExtension(message: FromQipu): void {
  window.postMessage(message, window.location.origin);
}
