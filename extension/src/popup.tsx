// The window of Qipu's button in the browser: the details of the work on this page, to check and
// save. It hands them to the background, which hands them to Qipu (background.ts).

import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { applyKeepingTyped, draftForIdentifier, draftToInput, type DetailsDraft, type PersonDraft } from '@/components/details/detailsDraft';
import { deriveFromCsl } from '@/data/derive';
import type { LibraryContext, Outcome, Same } from '@/lib/extension/protocol';
import { lookupDetails, lookupIdentifier } from '@/lib/lookup';
import { authorsShort, foldText } from '@/lib/format';
import { ChooseItem } from './ChooseItem';
import { Details, Place } from './Details';
import { getFile } from './files';
import { grab, type RawPage } from './grab';
import { fileAddress } from './homePage';
import { paintAsBrowser } from './look';
import { CLOSED, COUNT, LISTS, OUTCOMES, PDF_OUTCOMES, readOutcomes, readPdfOutcomes, request, type Lists, type Outcomes, type PdfOutcomes, type PdfPlan } from './messages';
import { complete, readPage } from './pageDetails';
import { sayPdf, type PdfState } from './pdfState';
import { hasPermission } from './permission';
import { SITE } from './site';
import { isScholarList } from './sites/scholar';
import { fill, loadWords, type Words } from './words';

/** After this long without an answer, Qipu is probably asking the person to sign in. */
const SAY_SIGN_IN_MS = 12_000;

type View =
  | { at: 'reading' }
  | { at: 'readingPdf' }
  /** The page lists several works, and each has its button now. */
  | { at: 'list'; count: number }
  | { at: 'cannot'; why: 'cannotRead' | 'pdf' | 'onResults' }
  | { at: 'form' }
  /** `opening`: Qipu was closed. */
  | { at: 'sending'; opening: boolean }
  | { at: 'outcome'; outcome: Outcome }
  /** To which item does the PDF go? */
  | { at: 'choose' }
  /** Only the PDF was missing. */
  | { at: 'pdf'; same: Pick<Same, 'itemId' | 'title'> }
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

/**
 * What the person's page says. Only the tab where they pressed the button can be read, and only then.
 * `pdf`: 'yes', or 'maybe': not every viewer says it is showing one, so what looks like it is tried.
 */
async function readTab(): Promise<{ tabId: number; url: string; raw: RawPage | null; pdf: 'yes' | 'maybe' | 'no' } | null> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab?.id === undefined) return null;
  const named = (url: string) => /^https?:\/\/[^?#]*\.pdf($|[?#])/i.test(url);
  const url = fileAddress(tab.url ?? '');
  try {
    const [run] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: grab, args: [] });
    const raw = run?.result ?? null;
    if (!raw) return { tabId: tab.id, url, raw, pdf: named(url) ? 'yes' : 'no' };
    const pdf = raw.contentType === 'application/pdf' ? 'yes' : raw.empty || named(raw.url) || /\.pdf$/i.test(raw.title.trim()) ? 'maybe' : 'no';
    return { tabId: tab.id, url: raw.url, raw, pdf };
  } catch {
    // The browser's own pages, its store, and some PDF viewers.
    return { tabId: tab.id, url, raw: null, pdf: named(url) || (url !== tab.url && /^https?:/.test(url)) ? 'yes' : 'no' };
  }
}

/** On a list of works, puts a + Qipu button beside each one. How many: 0 when it isn't a list. */
async function showButtons(tabId: number, url: string): Promise<number> {
  try {
    const lists = ((await chrome.storage.session.get(LISTS))[LISTS] ?? {}) as Lists;
    await chrome.scripting.executeScript({ target: { tabId }, files: ['list.js'] });
    const count: number = (await chrome.tabs.sendMessage(tabId, COUNT)) ?? 0;
    if (count) await chrome.storage.session.set({ [LISTS]: { ...lists, [tabId]: new URL(url).origin } });
    return count;
  } catch {
    return 0;
  }
}

function Popup({ words }: { words: Words }) {
  const t = words.extension;
  const [view, setView] = useState<View>({ at: 'reading' });
  const [draft, setDraft] = useState<DetailsDraft | null>(null);
  const [authors, setAuthors] = useState('');
  const [notice, setNotice] = useState<'noDetails' | 'pdfNoDetails' | 'lookingUp' | null>(null);
  /** undefined: not known yet; null: Qipu is closed. */
  const [library, setLibrary] = useState<LibraryContext | null | undefined>(undefined);
  const [same, setSame] = useState<Same | null>(null);
  const [project, setProject] = useState('');
  const [tags, setTags] = useState('');
  const [anyway, setAnyway] = useState(false);
  const [slow, setSlow] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** Once the person writes, what is looked up no longer overwrites it. */
  const wrote = useRef(false);
  const [captureId] = useState(() => crypto.randomUUID());
  /** The page's PDF: at an address, or already here (the tab is a PDF). */
  const [plan, setPlan] = useState<PdfPlan | null>(null);
  const [withPdf, setWithPdf] = useState(false);
  const [details, setDetails] = useState(false);
  const [mayFetch, setMayFetch] = useState(true);
  /** On a list: to save the page itself after all. */
  const [asPage, setAsPage] = useState<(() => void) | null>(null);

  useEffect(() => {
    let alive = true;
    const put = (d: DetailsDraft) => {
      setDraft(d);
      setAuthors(d.authors.map(authorLine).join('\n'));
    };
    /** `pdf`: the address of the PDF in the tab, which a reference may be waiting for. */
    const ask = async (d: DetailsDraft, pdf?: string) => {
      const context = (keys: ReturnType<typeof toKeys>) => request({ do: 'context', keys }).catch(() => null);
      let known = await context(toKeys(d, d.authors.map(authorLine).join('\n')));
      if (pdf && !known?.same) known = (await context({ type: d.type, title: '', csl: { URL: pdf } })) ?? known;
      if (!alive) return;
      setLibrary(known?.library ?? null);
      setSame(known?.same ?? null);
    };

    /** The page says what it is, in its tags or with a number to look up. */
    const readArticle = async (raw: RawPage, pdf?: string) => {
      const page = readPage(raw);
      put(page.draft);
      setView({ at: 'form' });
      void ask(page.draft, pdf);
      if (page.found === 'none') return setNotice('noDetails');
      setNotice('lookingUp');
      const [found] = await lookupIdentifier({ doi: page.doi, isbn: page.isbn });
      if (!alive) return;
      setNotice(!found && page.found === 'identifier' ? 'noDetails' : null);
      if (!found || wrote.current) return;
      const full = complete(page, found);
      put(full);
      // With its title and year it may turn out to be in the library.
      if (page.found === 'identifier') void ask(full, pdf);
    };

    /** The tab is a PDF: it is brought here. What it is, its article's page says; if not, its first pages. */
    const readPdf = async (tabId: number, url: string, sure: boolean): Promise<boolean> => {
      setView({ at: 'readingPdf' });
      const home = request({ do: 'readHome', tabId, url }).catch(() => null);
      const file = (await request({ do: 'openPdf', id: captureId, tabId, url, sure }).catch(() => false)) && (await getFile(captureId));
      if (!alive) return true;
      if (!file) return false;
      setPlan({ file: true, urls: [url] });
      const article = await home;
      if (!alive) return true;
      if (article && readPage(article).found === 'tags') {
        await readArticle(article, url);
        return true;
      }
      const { cluesOf } = await import('./readPdf');
      const clues = await cluesOf(file, url).catch(() => null);
      const found = clues ? await lookupDetails(clues) : [];
      if (!alive) return true;
      const good = found.find((c) => c.source !== 'pdf' && c.confidence !== 'low');
      const best = good ?? found.find((c) => c.source === 'pdf');
      const empty = draftForIdentifier({ kind: 'empty' });
      empty.fields.URL = url;
      const full = best ? applyKeepingTyped(empty, best) : empty;
      put(full);
      setNotice(good ? null : 'pdfNoDetails');
      setView({ at: 'form' });
      void ask(full, url);
      return true;
    };

    void (async () => {
      const tab = await readTab();
      const allowed = await hasPermission();
      if (!alive) return;
      setMayFetch(allowed);
      if (!tab) return setView({ at: 'cannot', why: 'cannotRead' });
      const { raw, tabId, url, pdf } = tab;
      if (raw && isScholarList(raw.url)) return setView({ at: 'cannot', why: 'onResults' });
      const page = raw && readPage(raw);
      if (pdf !== 'no' && page?.found !== 'tags' && (await readPdf(tabId, url, pdf === 'yes'))) return;
      if (!alive) return;
      if (!raw || !page || pdf === 'yes') return setView({ at: 'cannot', why: pdf === 'yes' ? 'pdf' : 'cannotRead' });
      const save = () => {
        if (page.pdfs.length) setPlan({ urls: page.pdfs, tabId });
        void readArticle(raw);
      };
      const count = page.found === 'tags' ? 0 : await showButtons(tabId, url);
      if (!alive) return;
      if (!count) return save();
      setAsPage(() => save);
      setView({ at: 'list', count });
    })();
    return () => {
      alive = false;
    };
  }, [captureId]);

  // How it went: from storage, because the background may have stopped and started again meanwhile.
  useEffect(() => {
    if (view.at !== 'sending') return;
    const look = (list: unknown) => {
      const mine = (list as Outcomes | undefined)?.find(([id]) => id === captureId);
      if (!mine) return;
      const [, outcome] = mine;
      if (outcome.state !== 'already') return setView({ at: 'outcome', outcome });
      // Its PDF is already on its way there (marks.ts, `learn`).
      if (withPdf && !outcome.hasPdf && !outcome.inTrash) return setView({ at: 'pdf', same: outcome });
      setSame(outcome);
      setView({ at: 'form' });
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
  }, [view.at, captureId, withPdf]);

  const attempt = (work: Promise<unknown>) => {
    setError(null);
    return work.catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)));
  };

  const save = async (pdf = withPdf, always = anyway) => {
    if (!draft?.title.trim()) return;
    setAnyway(always);
    setWithPdf(pdf);
    setSlow(false);
    // Forget how an earlier try went, before listening for this one.
    const before = await readOutcomes();
    await chrome.storage.local.set({ [OUTCOMES]: before.filter(([id]) => id !== captureId) });
    setView({ at: 'sending', opening: !library });
    await attempt(
      request({
        do: 'save',
        capture: { id: captureId, ...toKeys(draft, authors), projectIds: project ? [project] : [], tags: tagsOf(tags), anyway: always },
        ...(plan && pdf ? { pdf: plan } : {}),
      }),
    );
  };
  const goTo = (itemId: string, restore = false) => attempt(request({ do: 'open', itemId, restore }).then(() => window.close()));

  const addPdf = (to: Pick<Same, 'itemId' | 'title'>) => {
    if (!plan) return;
    setView({ at: 'pdf', same: to });
    void attempt(request({ do: 'addPdf', id: captureId, itemId: to.itemId, pdf: plan }));
  };
  const what = draft && toKeys(draft, authors);
  const by = what && [authorsShort(what.csl), deriveFromCsl(what.csl).year, what.csl['container-title']].filter(Boolean).join(' · ');
  const needsTitle = !draft?.title.trim();
  const lacksPdf = !!plan && !!same && !same.hasPdf && !same.inTrash;

  return (
    <main>
      {view.at === 'reading' && <p role="status">{t.reading}</p>}
      {view.at === 'readingPdf' && <p role="status">{t.readingPdf}</p>}
      {view.at === 'list' && (
        <div role="status">
          <p>{fill(t.listed, { count: String(view.count) })}</p>
          <div className="acts">
            <button onClick={() => asPage?.()}>{t.pageItself}</button>
          </div>
        </div>
      )}
      {view.at === 'cannot' && <p role="status">{t[view.why]}</p>}
      {view.at === 'cannot' && view.why === 'onResults' && !mayFetch && (
        <div className="acts">
          <button onClick={() => void attempt(request({ do: 'allow' }).then(setMayFetch))}>{t.fetchPdfs}</button>
        </div>
      )}

      {view.at === 'form' && draft && (
        <>
          {/* Already in the library: that goes first. */}
          {same && (
            <div className="line doubt" role="status">
              <span>{fill(same.inTrash ? words.newReference.sameInTrash : words.newReference.sameInLibrary, { title: same.title || draft.title })}</span>
              <div className="acts">
                {lacksPdf && (
                  <button className="go" onClick={() => addPdf(same)}>
                    {t.addPdf}
                  </button>
                )}
                <button className={lacksPdf ? '' : 'go'} onClick={() => void goTo(same.itemId, same.inTrash)}>
                  {same.inTrash ? words.newReference.restore : words.newReference.openIt}
                </button>
              </div>
            </div>
          )}
          {foldText(same?.title ?? '') !== foldText(draft.title) && <h1>{draft.title}</h1>}
          {by && <p className="by">{by}</p>}
          {notice && (
            <p className={notice === 'lookingUp' ? 'quiet' : 'line'} role="status">
              {t[notice]}
            </p>
          )}
          <button className="more" aria-expanded={details || needsTitle} onClick={() => setDetails(!details)}>
            <span aria-hidden="true">{details || needsTitle ? '▾' : '▸'}</span> {details || needsTitle ? t.hideDetails : t.details}
          </button>
          {(details || needsTitle) && (
            <Details
              words={words}
              draft={draft}
              authors={authors}
              onDraft={(d) => {
                wrote.current = true;
                // Typing the title in keeps the details open.
                setDetails(true);
                setDraft(d);
              }}
              onAuthors={(text) => {
                wrote.current = true;
                setAuthors(text);
              }}
            />
          )}
          {(details || needsTitle) && library && <Place words={words} library={library} project={project} tags={tags} onProject={setProject} onTags={setTags} />}
          {library === null && <p className="quiet">{t.closed}</p>}
          {same && <p className="quiet">{t.asNew}</p>}
          <div className="acts">
            <button className={same ? '' : 'go'} disabled={needsTitle} onClick={() => void save(!!plan, !!same)}>
              {plan ? t.addWithPdf : t.addIt}
            </button>
            {plan && (
              <button disabled={needsTitle} onClick={() => void save(false, !!same)}>
                {t.addWithoutPdf}
              </button>
            )}
            {plan && <button onClick={() => setView({ at: 'choose' })}>{t.addToItem}</button>}
          </div>
        </>
      )}
      {view.at === 'choose' && what && <ChooseItem words={words} what={what} open={!!library} onBack={() => setView({ at: 'form' })} onChoose={addPdf} />}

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
      {view.at === 'outcome' && view.outcome.state === 'saved' && <Saved words={words} outcome={view.outcome} pdf={plan && withPdf ? captureId : null} first={{ project, tags }} onOpen={goTo} onUndo={(id) => attempt(request({ do: 'undo', itemId: id }).then(() => setView({ at: 'undone' })))} />}
      {view.at === 'pdf' && (
        <div role="status">
          <h1>{view.same.title}</h1>
          <PdfLine words={words} id={captureId} />
          <div className="acts">
            <button className="go" onClick={() => void goTo(view.same.itemId)}>
              {t.openInQipu}
            </button>
          </div>
        </div>
      )}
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

/** How the PDF is going, until it ends. */
function PdfLine({ words, id }: { words: Words; id: string | null }) {
  const [pdf, setPdf] = useState<PdfState>(id ? { state: 'coming' } : { state: 'none', urls: [] });
  useEffect(() => {
    if (!id) return;
    const look = (list: PdfOutcomes) => {
      const mine = list.find(([x]) => x === id);
      if (mine) setPdf(mine[1]);
    };
    const onChange = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
      if (area === 'local' && changes[PDF_OUTCOMES]) look((changes[PDF_OUTCOMES].newValue ?? []) as PdfOutcomes);
    };
    chrome.storage.onChanged.addListener(onChange);
    void readPdfOutcomes().then(look);
    return () => chrome.storage.onChanged.removeListener(onChange);
  }, [id]);
  const { text, doubt, url } = sayPdf(words.extension, pdf);
  return (
    <p className={doubt ? 'line doubt' : 'quiet'}>
      {text}{' '}
      {url && (
        <a href={url} target="_blank" rel="noopener">
          {words.extension.openPdf}
        </a>
      )}
    </p>
  );
}

const tagsOf = (text: string) => text.split(',').map((x) => x.trim()).filter(Boolean);

/** `pdf`: the number of its PDF, if it has one on its way. `first`: the project and tags it was saved with. */
function Saved({ words, outcome, pdf, first, onOpen, onUndo }: { words: Words; pdf: string | null; outcome: { itemId: string; title: string }; first: { project: string; tags: string }; onOpen: (id: string) => void; onUndo: (id: string) => void }) {
  const t = words.extension;
  const { itemId, title } = outcome;
  const [library, setLibrary] = useState<LibraryContext | null>(null);
  const [project, setProject] = useState(first.project);
  const [tags, setTags] = useState(first.tags);
  const [error, setError] = useState('');
  useEffect(() => {
    // Qipu may have been closed before.
    request({ do: 'context', keys: { type: 'article-journal', title: '', csl: {} } }).then((c) => setLibrary(c.library), () => undefined);
  }, []);
  const sent = useRef(JSON.stringify([first.project, tagsOf(first.tags)]));
  const arrange = (toProject: string, withTags: string) => {
    const now = JSON.stringify([toProject, tagsOf(withTags)]);
    if (now === sent.current) return;
    sent.current = now;
    request({ do: 'arrange', itemId, projectIds: toProject ? [toProject] : [], tags: tagsOf(withTags) }).then(
      () => setError(''),
      (e: unknown) => setError(e instanceof Error && e.message !== CLOSED ? e.message : t.needsQipu),
    );
  };
  // Closing the window right after typing a tag keeps it.
  useEffect(() => {
    const last = () => arrange(project, tags);
    window.addEventListener('pagehide', last);
    return () => window.removeEventListener('pagehide', last);
  });
  return (
    <div role="status">
      <p className="done">✓ {t.saved}</p>
      <h1>{title}</h1>
      <PdfLine words={words} id={pdf} />
      {library && (
        <Place
          words={words}
          library={library}
          project={project}
          tags={tags}
          onProject={(p) => {
            setProject(p);
            arrange(p, tags);
          }}
          onTags={setTags}
          onDone={() => arrange(project, tags)}
        />
      )}
      {error && <p className="error">{error}</p>}
      <div className="acts">
        <button className="go" onClick={() => onOpen(itemId)}>
          {t.openInQipu}
        </button>
        <button onClick={() => onUndo(itemId)}>{words.common.undo}</button>
      </div>
    </div>
  );
}

paintAsBrowser(document.documentElement);
void loadWords().then(({ locale, words }) => {
  document.documentElement.lang = locale;
  createRoot(document.getElementById('root')!).render(<Popup words={words} />);
});
