// The window of Qipu's button in the browser: the details of the work on this page, to check and
// save. It hands them to the background, which hands them to Qipu (background.ts).

import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { applyKeepingTyped, draftForIdentifier, draftToInput, fieldLabel, fieldsFor, type CslField, type DetailsDraft, type PersonDraft } from '@/components/details/detailsDraft';
import { BIBLIOGRAPHY_TYPES } from '@/data/types';
import type { LibraryContext, Outcome, Same } from '@/lib/extension/protocol';
import { lookupDetails, lookupIdentifier } from '@/lib/lookup';
import { tagLabel } from '@/lib/tags';
import { getFile } from './files';
import { grab, type RawPage } from './grab';
import { paintAsBrowser } from './look';
import { OUTCOMES, PDF_OUTCOMES, readOutcomes, readPdfOutcomes, request, type Outcomes, type PdfOutcomes, type PdfPlan } from './messages';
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
  | { at: 'cannot'; why: 'cannotRead' | 'pdf' | 'onResults' }
  | { at: 'form' }
  /** `opening`: Qipu was closed. */
  | { at: 'sending'; opening: boolean }
  | { at: 'outcome'; outcome: Outcome }
  /** Only the PDF was missing. */
  | { at: 'pdf'; same: Same }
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
async function readTab(): Promise<{ tabId: number; url: string; raw: RawPage | null; isPdf: boolean } | null> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab?.id === undefined) return null;
  const url = tab.url ?? '';
  try {
    const [run] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: grab, args: [] });
    const raw = run?.result ?? null;
    return { tabId: tab.id, url: raw?.url ?? url, raw, isPdf: raw?.contentType === 'application/pdf' };
  } catch {
    // The browser's own pages, its store, and some PDFs.
    return { tabId: tab.id, url, raw: null, isPdf: /^https?:.*\.pdf($|[?#])/i.test(url) };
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
  const [withPdf, setWithPdf] = useState(true);
  const [mayFetch, setMayFetch] = useState(true);

  useEffect(() => {
    let alive = true;
    const put = (d: DetailsDraft) => {
      setDraft(d);
      setAuthors(d.authors.map(authorLine).join('\n'));
    };
    const ask = async (d: DetailsDraft) => {
      const known = await request({ do: 'context', keys: toKeys(d, d.authors.map(authorLine).join('\n')) }).catch(() => null);
      if (!alive) return;
      setLibrary(known?.library ?? null);
      setSame(known?.same ?? null);
    };
    /** The tab is a PDF: it is brought here, and its first pages say what it is. */
    const readPdf = async (tabId: number, url: string) => {
      setView({ at: 'readingPdf' });
      const file = (await request({ do: 'openPdf', id: captureId, tabId, url }).catch(() => false)) && (await getFile(captureId));
      if (!alive) return;
      if (!file) return setView({ at: 'cannot', why: 'pdf' });
      setPlan({ file: true, urls: [url] });
      const { cluesOf } = await import('./readPdf');
      const clues = await cluesOf(file, url).catch(() => null);
      const found = clues ? await lookupDetails(clues) : [];
      if (!alive) return;
      const sure = found.find((c) => c.source !== 'pdf' && c.confidence !== 'low');
      const best = sure ?? found.find((c) => c.source === 'pdf');
      const empty = draftForIdentifier({ kind: 'empty' });
      empty.fields.URL = url;
      const full = best ? applyKeepingTyped(empty, best) : empty;
      put(full);
      setNotice(sure ? null : 'pdfNoDetails');
      setView({ at: 'form' });
      void ask(full);
    };
    void (async () => {
      const tab = await readTab();
      const allowed = await hasPermission();
      if (!alive) return;
      setMayFetch(allowed);
      if (tab?.isPdf) return readPdf(tab.tabId, tab.url);
      if (!tab?.raw) return setView({ at: 'cannot', why: 'cannotRead' });
      const { raw } = tab;
      if (isScholarList(raw.url)) return setView({ at: 'cannot', why: 'onResults' });
      const page = readPage(raw);
      if (page.pdfs.length) setPlan({ urls: page.pdfs, tabId: tab.tabId });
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
  }, [captureId]);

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
    const before = await readOutcomes();
    await chrome.storage.local.set({ [OUTCOMES]: before.filter(([id]) => id !== captureId) });
    setView({ at: 'sending', opening: !library });
    await attempt(
      request({
        do: 'save',
        capture: { id: captureId, ...toKeys(draft, authors), projectIds: project ? [project] : [], tags: tags.split(',').map((x) => x.trim()).filter(Boolean), anyway: always },
        ...(plan && withPdf ? { pdf: plan } : {}),
      }),
    );
  };
  const goTo = (itemId: string, restore = false) => attempt(request({ do: 'open', itemId, restore }).then(() => window.close()));

  const already = (it: Same, addAnyway: () => void) => (
    <div className="line doubt" role="status">
      <span>{fill(it.inTrash ? words.newReference.sameInTrash : words.newReference.sameInLibrary, { title: it.title })}</span>
      <div className="acts">
        <button className="go" onClick={() => void goTo(it.itemId, it.inTrash)}>
          {it.inTrash ? words.newReference.restore : words.newReference.openIt}
        </button>
        {plan && !it.hasPdf && !it.inTrash && (
          <button
            onClick={() => {
              setView({ at: 'pdf', same: it });
              void attempt(request({ do: 'addPdf', id: captureId, itemId: it.itemId, pdf: plan }));
            }}
          >
            {t.addPdf}
          </button>
        )}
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
      {view.at === 'readingPdf' && <p role="status">{t.readingPdf}</p>}
      {view.at === 'cannot' && <p role="status">{t[view.why]}</p>}
      {view.at === 'cannot' && view.why === 'onResults' && !mayFetch && (
        <div className="acts">
          <button onClick={() => void attempt(request({ do: 'allow' }).then(setMayFetch))}>{t.fetchPdfs}</button>
        </div>
      )}

      {/* Already in the library: says so instead of the form, unless the person wants it anyway. */}
      {view.at === 'form' && same && !anyway && already(same, () => setAnyway(true))}
      {view.at === 'form' && draft && (anyway || !same) && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          {notice && (
            <p className={notice === 'lookingUp' ? 'quiet' : 'line'} role="status">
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
          {plan?.file && <p className="quiet">{t.withThisPdf}</p>}
          {plan && !plan.file && (
            <label className="tick">
              <input type="checkbox" checked={withPdf} onChange={(e) => setWithPdf(e.target.checked)} />
              {t.pdfToo}
            </label>
          )}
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
      {view.at === 'outcome' && view.outcome.state === 'saved' && <Saved words={words} outcome={view.outcome} pdf={plan && withPdf ? captureId : null} onOpen={goTo} onUndo={(id) => attempt(request({ do: 'undo', itemId: id }).then(() => setView({ at: 'undone' })))} />}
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

/** `pdf`: the number of its PDF, if it has one on its way. */
function Saved({ words, outcome, pdf, onOpen, onUndo }: { words: Words; pdf: string | null; outcome: { itemId: string; title: string }; onOpen: (id: string) => void; onUndo: (id: string) => void }) {
  const t = words.extension;
  return (
    <div role="status">
      <p className="done">✓ {t.saved}</p>
      <h1>{outcome.title}</h1>
      <PdfLine words={words} id={pdf} />
      <div className="acts">
        <button className="go" onClick={() => onOpen(outcome.itemId)}>
          {t.openInQipu}
        </button>
        <button onClick={() => onUndo(outcome.itemId)}>{words.common.undo}</button>
      </div>
    </div>
  );
}

paintAsBrowser(document.documentElement);
void loadWords().then(({ locale, words }) => {
  document.documentElement.lang = locale;
  createRoot(document.getElementById('root')!).render(<Popup words={words} />);
});
