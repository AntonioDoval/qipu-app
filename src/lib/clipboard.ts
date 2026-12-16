// Copying text that keeps its italics where it is pasted (Word, Google Docs, mail) and stays plain
// text everywhere else.

/** Copy plain text and its HTML version; only the plain text where the browser can't copy HTML. */
export async function copyRich(text: string, html: string): Promise<void> {
  if (typeof ClipboardItem !== 'undefined' && navigator.clipboard.write) {
    await navigator.clipboard.write([
      new ClipboardItem({ 'text/plain': new Blob([text], { type: 'text/plain' }), 'text/html': new Blob([html], { type: 'text/html' }) }),
    ]);
  } else {
    await navigator.clipboard.writeText(text);
  }
}
