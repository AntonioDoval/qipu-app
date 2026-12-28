// The window of Qipu's button in the browser: the details of the work on this page, to check and
// save. It hands them to the background, which hands them to Qipu (background.ts).

import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { draftToInput, fieldLabel, fieldsFor, type CslField, type DetailsDraft, type PersonDraft } from '@/components/details/detailsDraft';
import { BIBLIOGRAPHY_TYPES } from '@/data/types';
import type { LibraryContext, Outcome, Same } from '@/lib/extension/protocol';
import { lookupIdentifier } from '@/lib/lookup';
import { tagLabel } from '@/lib/tags';
import { C, C_DARK, cssVar, type ColorToken } from '@/lib/tokens';
import { grab } from './grab';
import { OUTCOMES, request, type Outcomes } from './messages';
import { complete, readPage } from './pageDetails';
import { SITE } from './site';
import { fill, loadWords, type Words } from './words';

/** After this long without an answer, Qipu is probably asking the person to sign in. */
const SAY_SIGN_IN_MS = 12_000;

type View =
  | { at: 'reading' }
  | { at: 'cannot'; why: 'cannotRead' | 'pdf' }
  | { at: 'form' }
  /** `opening`: Qipu was closed. */
  | { at: 'sending'; opening: boolean }
  | { at: 'outcome'; outcome: Outcome }
  | { at: 'undone' };

const authorLine = (p: PersonDraft) => [p.family, p.given].filter(Boolean).join(', ');
function authorOf(line: string): PersonDraft {
  const [family, ...given] = line.split(',');
  return { family: family.trim(), given: given.join(',').trim() };
}
const authorsOf = (text: string) => text.split('\n').filter((l) => l.trim()).map(authorOf);
const toKeys = (draft: DetailsDraft, authors: string) => {
  const { type, title, csl } = draftToInput({ ...draft, authors: authorsOf(authors) }, { csl: {} });
  return { type, title, csl };
};

/** What the person's page says. Only the tab where they pressed the button can be read, and only then. */
async function readTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab?.id === undefined) return null;
  try {
    const [run] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: grab });
    return run?.result ?? null;
  } catch {
    // The browser's own pages, its store, and some PDFs.
    return /\.pdf($|[?#])/i.test(tab.url ?? '') ? 'pdf' : null;
  }
}

function Popup({ words }: { words: Words }) {
  const t = words.extension;
  const [view, setView] = useState<View>({ at: 'reading' });
  const [draft, setDraft] = useState<DetailsDraft | null>(null);
  const [authors, setAuthors] = useState('');
  const [notice, setNotice] = useState<'noDetails' | 'lookingUp' | null>(null);
  /** undefined: not known yet; null: Qipu is closed. */
  const [library, setLibrary] = useState<LibraryContext | null | undefined>(undefined);
  const [project, setProject] = useState('');
  const [tags, setTags] = useState('');
  const [anyway, setAnyway] = useState(false);
  const [slow, setSlow] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** Once the person writes, what is looked up no longer overwrites it. */
  const wrote = useRef(false);
  const [captureId] = useState(() => crypto.randomUUID());

  useEffect(() => {
    let alive = true;
    const put = (d: DetailsDraft) => {
      setDraft(d);
      setAuthors(d.authors.map(authorLine).join('\n'));
    };
    const ask = async (d: DetailsDraft) => {
      const known = await request({ do: 'context', keys: toKeys(d, d.authors.map(authorLine).join('\n')) }).catch(() => null);
      if (alive) setLibrary(known);
    };
    void (async () => {
      const raw = await readTab();
      if (!alive) return;
      if (raw === null) return setView({ at: 'cannot', why: 'cannotRead' });
      if (raw === 'pdf' || raw.contentType === 'application/pdf') return setView({ at: 'cannot', why: 'pdf' });
      const page = readPage(raw);
      put(page.draft);
      setView({ at: 'form' });
      void ask(page.draft);
      if (page.found === 'none') return setNotice('noDetails');
      setNotice('lookingUp');
      const [found] = await lookupIdentifier({ doi: page.doi, isbn: page.isbn });
      if (!alive) return;
      setNotice(!found && page.found === 'identifier' ? 'noDetails' : null);
      if (!found || wrote.current) return;
      const full = complete(page, found);
      put(full);
      // With its title and year it may turn out to be in the library.
      if (page.found === 'identifier') void ask(full);
    })();
    return () => {
      alive = false;
    };
  }, []);

  // How it went: from storage, because the background may have stopped and started again meanwhile.
  useEffect(() => {
    if (view.at !== 'sending') return;
    const look = (list: unknown) => {
      const mine = (list as Outcomes | undefined)?.find(([id]) => id === captureId);
      if (mine) setView({ at: 'outcome', outcome: mine[1] });
    };
    const onChange = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
      if (area === 'local' && changes[OUTCOMES]) look(changes[OUTCOMES].newValue);
    };
    chrome.storage.onChanged.addListener(onChange);
    const timer = setTimeout(() => setSlow(true), SAY_SIGN_IN_MS);
    return () => {
      chrome.storage.onChanged.removeListener(onChange);
      clearTimeout(timer);
    };
  }, [view.at, captureId]);

  const attempt = (work: Promise<unknown>) => {
    setError(null);
    return work.catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)));
  };

  const save = async (always = anyway) => {
    if (!draft?.title.trim()) return;
    setAnyway(always);
    setSlow(false);
    // Forget how an earlier try went, before listening for this one.
    const before = ((await chrome.storage.local.get(OUTCOMES))[OUTCOMES] ?? []) as Outcomes;
    await chrome.storage.local.set({ [OUTCOMES]: before.filter(([id]) => id !== captureId) });
    setView({ at: 'sending', opening: !library });
    await attempt(
      request({
        do: 'save',
        capture: { id: captureId, ...toKeys(draft, authors), projectIds: project ? [project] : [], tags: tags.split(',').map((x) => x.trim()).filter(Boolean), anyway: always },
      }),
    );
  };
  const open = (itemId: string, restore = false) => attempt(request({ do: 'open', itemId, restore }).then(() => window.close()));

  const already = (same: Same, addAnyway: () => void) => (
    <div className="line doubt" role="status">
      <span>{fill(same.inTrash ? words.newReference.sameInTrash : words.newReference.sameInLibrary, { title: same.title })}</span>
      <div className="acts">
        <button className="go" onClick={() => void open(same.itemId, same.inTrash)}>
          {same.inTrash ? words.newReference.restore : words.newReference.openIt}
        </button>
        <button onClick={addAnyway}>{words.newReference.addAnyway}</button>
      </div>
    </div>
  );

  const change = (d: DetailsDraft) => {
    wrote.current = true;
    setDraft(d);
  };

  return (
    <main>
      {view.at === 'reading' && <p role="status">{t.reading}</p>}
      {view.at === 'cannot' && <p role="status">{t[view.why]}</p>}

      {/* Already in the library: says so instead of the form, unless the person wants it anyway. */}
      {view.at === 'form' && library?.same && !anyway && already(library.same, () => setAnyway(true))}
      {view.at === 'form' && draft && (anyway || !library?.same) && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          {notice && (
            <p className={notice === 'noDetails' ? 'line' : 'quiet'} role="status">
              {t[notice]}
            </p>
          )}
          <label>
            {words.form.title}
            <textarea className="title" rows={2} required value={draft.title} onChange={(e) => change({ ...draft, title: e.target.value.replace(/\n/g, ' ') })} />
          </label>
          <label>
            {words.form.authors}
            <textarea
              rows={Math.min(4, Math.max(1, authors.split('\n').length))}
              placeholder={t.onePerLine}
              title={t.onePerLine}
              value={authors}
              onChange={(e) => {
                wrote.current = true;
                setAuthors(e.target.value);
              }}
            />
          </label>
          <div className="fields">
            <label className="half">
              {words.form.type}
              <select value={draft.type} onChange={(e) => change({ ...draft, type: e.target.value })}>
                {BIBLIOGRAPHY_TYPES.map((k) => (
                  <option key={k} value={k}>
                    {words.types[k]}
                  </option>
                ))}
              </select>
            </label>
            <label className="half">
              {words.form.date}
              <input value={draft.date} onChange={(e) => change({ ...draft, date: e.target.value })} />
            </label>
            {fieldsFor(draft)
              .filter((f): f is CslField => f !== 'editor' && f !== 'accessed')
              .map((f) => (
                <label key={f} className={['volume', 'issue', 'page'].includes(f) && draft.type === 'article-journal' ? 'third' : ['publisher', 'publisher-place', 'edition'].includes(f) ? 'half' : ''}>
                  {words.form.fields[fieldLabel(draft.type, f) as keyof Words['form']['fields']]}
                  <input value={draft.fields[f] ?? ''} onChange={(e) => change({ ...draft, fields: { ...draft.fields, [f]: e.target.value } })} />
                </label>
              ))}
            {library && (
              <>
                <label className="half">
                  {t.project}
                  <select value={project} onChange={(e) => setProject(e.target.value)}>
                    <option value="">{t.noProject}</option>
                    {library.projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="half">
                  {t.tags}
                  <input value={tags} list="known-tags" placeholder={t.tagsHint} onChange={(e) => setTags(e.target.value)} />
                  <datalist id="known-tags">
                    {library.tags.map((p) => (
                      <option key={p} value={tagLabel(p)} />
                    ))}
                  </datalist>
                </label>
              </>
            )}
          </div>
          {library === null && <p className="quiet">{t.closed}</p>}
          <div className="acts">
            <button className="go" type="submit" disabled={!draft.title.trim()}>
              {t.button}
            </button>
            <button type="button" onClick={() => window.close()}>
              {words.common.cancel}
            </button>
          </div>
        </form>
      )}

      {view.at === 'sending' && (
        <div role="status">
          <h1>{draft?.title}</h1>
          <p>{view.opening ? t.opening : t.sending}</p>
          {view.opening && <p className="quiet">{t.kept}</p>}
          {slow && (
            <div className="line doubt">
              <span>{t.signIn}</span>
              <div className="acts">
                <button className="go" onClick={() => void attempt(request({ do: 'show' }))}>
                  {t.goToQipu}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {view.at === 'outcome' && view.outcome.state === 'already' && already(view.outcome, () => void save(true))}
      {view.at === 'outcome' && view.outcome.state === 'failed' && (
        <div className="line doubt" role="alert">
          <span>{fill(t.failed, { error: view.outcome.error })}</span>
          <div className="acts">
            <button className="go" onClick={() => void save()}>
              {words.common.retry}
            </button>
          </div>
        </div>
      )}
      {view.at === 'outcome' && view.outcome.state === 'saved' && <Saved words={words} outcome={view.outcome} onOpen={open} onUndo={(id) => attempt(request({ do: 'undo', itemId: id }).then(() => setView({ at: 'undone' })))} />}
      {view.at === 'undone' && <p role="status">{t.undone}</p>}

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {SITE !== 'https://qipu.com.ar' && <footer>{fill(t.staging, { site: new URL(SITE).host })}</footer>}
    </main>
  );
}

function Saved({ words, outcome, onOpen, onUndo }: { words: Words; outcome: { itemId: string; title: string }; onOpen: (id: string) => void; onUndo: (id: string) => void }) {
  const t = words.extension;
  return (
    <div role="status">
      <p className="done">✓ {t.saved}</p>
      <h1>{outcome.title}</h1>
      <p className="quiet">{t.noPdf}</p>
      <div className="acts">
        <button className="go" onClick={() => onOpen(outcome.itemId)}>
          {t.openInQipu}
        </button>
        <button onClick={() => onUndo(outcome.itemId)}>{words.common.undo}</button>
      </div>
    </div>
  );
}

/** Qipu's colours, light or dark as the browser is. */
function paint() {
  const dark = matchMedia('(prefers-color-scheme: dark)');
  const apply = () => {
    const colors: Record<ColorToken, string> = dark.matches ? C_DARK : C;
    for (const token of Object.keys(colors) as ColorToken[]) document.documentElement.style.setProperty(cssVar(token), colors[token]);
    document.documentElement.style.colorScheme = dark.matches ? 'dark' : 'light';
  };
  apply();
  dark.addEventListener('change', apply);
}

paint();
void loadWords().then(({ locale, words }) => {
  document.documentElement.lang = locale;
  createRoot(document.getElementById('root')!).render(<Popup words={words} />);
});
