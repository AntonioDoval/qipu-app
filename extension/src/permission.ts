// The browser's permission to fetch files from the journals' sites. Asked for the first time a PDF is
// needed, in a small window that says why (allow.html): the browser only takes it from a click there.

const ANY = { origins: ['https://*/*', 'http://*/*'] };
/** chrome.storage.local: 'no' when the person chose to save only references. */
const CHOICE = 'fetchChoice';

export const hasPermission = () => chrome.permissions.contains(ANY);
export const askBrowser = () => chrome.permissions.request(ANY);
export const chooseNo = () => chrome.storage.local.set({ [CHOICE]: 'no' });

let asking: Promise<void> | null = null;
/** `insist`: the person has just asked for it, so an earlier "no" doesn't count. */
export async function mayFetch(insist: boolean): Promise<boolean> {
  if (await hasPermission()) return true;
  if (!insist && (await chrome.storage.local.get(CHOICE))[CHOICE] === 'no') return false;
  await (asking ??= ask().finally(() => (asking = null)));
  return hasPermission();
}

async function ask(): Promise<void> {
  const win = await chrome.windows.create({ url: 'allow.html', type: 'popup', width: 480, height: 460, focused: true });
  await new Promise<void>((resolve) => {
    const closed = (id: number) => {
      if (id !== win?.id) return;
      chrome.windows.onRemoved.removeListener(closed);
      resolve();
    };
    chrome.windows.onRemoved.addListener(closed);
  });
}
