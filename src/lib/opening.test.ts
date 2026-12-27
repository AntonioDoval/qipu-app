import { describe, expect, it, vi } from 'vitest';
import { OPENING, openingScript, SENT_OUT_KEY, sessionCookie } from './opening';

const NAME = sessionCookie('https://pretend.supabase.co');

/** Runs the script as a browser would, at the front page. */
function open({ cookie = '', languages = ['es-AR'], sentOut = null as number | null, name = NAME as string | null } = {}) {
  const attributes = new Set<string>();
  const replace = vi.fn();
  const later: (() => void)[] = [];
  const document = { querySelector: () => ({}), cookie, documentElement: { setAttribute: (a: string) => attributes.add(a), removeAttribute: (a: string) => attributes.delete(a) } };
  const storage = { getItem: (k: string) => (k === SENT_OUT_KEY && sentOut !== null ? String(sentOut) : null) };
  new Function('document', 'navigator', 'location', 'sessionStorage', 'setTimeout', 'requestAnimationFrame', openingScript(name))(
    document, { languages, language: languages[0] }, { replace }, storage, (f: () => void) => later.push(f), (f: () => void) => later.push(f),
  );
  const beforePainting = replace.mock.calls.length;
  const covered = attributes.has(OPENING);
  for (const f of later) f(); // the list grows while it runs: a frame asks for the next step
  return { covered, coveredLater: attributes.has(OPENING), beforePainting, times: replace.mock.calls.length, goesTo: replace.mock.calls[0]?.[0] ?? null };
}

describe('opening Qipu at its plain address', () => {
  it('goes on to the library with a session kept here, whole or in parts, once Qipu’s name is painted', () => {
    for (const cookie of [`${NAME}=base64-x`, `a=b; ${NAME}.0=base64-x; ${NAME}.1=y`])
      expect(open({ cookie })).toMatchObject({ covered: true, coveredLater: true, goesTo: '/library', beforePainting: 0, times: 1 });
  });
  it('stays without one: nothing, an emptied one, a sign-in half done, another project’s', () => {
    for (const cookie of ['', `${NAME}=`, `${NAME}-code-verifier=x`, 'sb-other-auth-token=x'])
      expect(open({ cookie })).toMatchObject({ covered: false, goesTo: null });
    expect(open({ cookie: `${NAME}=x`, name: null }).goesTo).toBeNull();
  });
  it('never goes round in circles: just sent out of the library, it stays', () => {
    expect(open({ cookie: `${NAME}=x`, sentOut: Date.now() - 500 }).goesTo).toBeNull();
    expect(open({ cookie: `${NAME}=x`, sentOut: Date.now() - 60_000 }).goesTo).toBe('/library');
  });
  it('covers the page only when it has to change language, and not for ever', () => {
    expect(open({ languages: ['fr', 'es'] }).covered).toBe(false);
    expect(open({ languages: ['en-GB'], cookie: 'qipu-locale=es' }).covered).toBe(false);
    expect(open({ cookie: 'qipu-locale=pt' }).covered).toBe(true);
    const english = open({ languages: ['en-GB', 'es'] });
    expect(english.covered).toBe(true);
    expect(english.coveredLater).toBe(false);
  });
});
