// Puts a + Qipu button in each result of a list, always in the same place, and says what each one is
// in the library. Runs by itself on the sites of sites/known.ts, and on any other page when the person
// asks for it with Qipu's toolbar button (popup.tsx).

import { fingerprints } from '@/lib/extension/known';
import { makeCard } from './card';
import { h } from './dom';
import { hitKeys, type Hit } from './hit';
import { addFonts, BUTTON_CSS } from './listStyle';
import { paint } from './look';
import { markOf, NOTHING, type Kept, type Mark } from './marks';
import { COUNT, KEPT_KEYS, OUTCOMES, PDF_OUTCOMES, readKept, readOutcomes, readPdfOutcomes, request, type Outcomes, type PdfOutcomes } from './messages';
import type { PdfState } from './pdfState';
import { readHere } from './readHere';
import { isKnownSite } from './sites/known';
import { hitOf, isScholarList, placeIn, rawOf, resultsOn } from './sites/scholar';
import { placeUnder, resultsIn } from './sites/works';
import { loadWords } from './words';

/** After this long without an answer, Qipu is probably asking the person to sign in. */
const SAY_SIGN_IN_MS = 12_000;

const SIGNS: Record<Mark, string> = { add: '+', saving: '', saved: '✓', nopdf: '✓', check: '!', trash: '↺', wait: '…' };

/** One result: the block it is in, and how to put its button there. */
interface Place {
  key: string;
  el: Element;
  hit: Hit;
  put: (host: HTMLElement) => void;
}

const onScholar = isScholarList(location.href);
const places = (): Place[] =>
  onScholar
    ? resultsOn(document).flatMap((el, n) => {
        const hit = hitOf(rawOf(el));
        return hit ? [{ key: String(n), el, hit, put: (host) => placeIn(el).append(host) }] : [];
      })
    : resultsIn(document, location.href, isKnownSite(location.href) ? 1 : 2).map((r) => ({ ...r, put: (host) => placeUnder(r, host) }));

async function start() {
  const { words } = await loadWords();
  const t = words.extension;
  addFonts();
  const card = makeCard(words);
  let kept: Kept = NOTHING;
  let buttons: { place: Place; host: HTMLElement; draw: () => void }[] = [];
  const refresh = async () => {
    kept = await readKept();
    for (const { draw } of buttons) draw();
  };
  /** The captures made on this page: what to do when Qipu answers. */
  const pending = new Map<string, () => void>();
  /** Where the PDF of each may be, when it isn't being fetched. */
  const urlsOf = new Map<string, string[]>();

  async function hear(list: Outcomes) {
    if (!list.some(([id]) => pending.has(id))) return;
    await refresh(); // written at the same time: whether its details need a look
    for (const [id, outcome] of list) {
      const done = pending.get(id);
      if (!done) continue;
      const again = outcome.state === 'failed' && outcome.retry;
      if (!again) pending.delete(id);
      done();
      const ended = (await readPdfOutcomes()).find(([x]) => x === id)?.[1];
      const pdf: PdfState = kept.pdfs.some((p) => p.id === id) ? { state: 'coming' } : (ended ?? { state: 'none', urls: urlsOf.get(id) ?? [] });
      card.outcome(id, outcome, outcome.state === 'saved' && kept.check.includes(outcome.itemId), pdf, {
        onRetry: () => void request({ do: 'retry' }).catch(card.problem),
        onFetch: () => {
          if (outcome.state === 'failed') return;
          card.pdf(id, { state: 'coming' });
          request({ do: 'addPdf', id, itemId: outcome.itemId, pdf: { urls: urlsOf.get(id) ?? [] } }).catch(card.problem);
        },
      });
    }
  }
  const hearPdfs = (list: PdfOutcomes) => {
    for (const [id, pdf] of list) card.pdf(id, pdf);
  };

  function addButton(place: Place) {
    const { hit } = place;
    const keys = fingerprints(hitKeys(hit));
    let saving = false;
    const host = h('div');
    // The sites are always light, so the button is too.
    paint(host, false);
    const sign = h('span');
    const pdf = h('span', { className: 'pdf' }, 'PDF');
    const button = h('button', { type: 'button' }, h('span', { className: 'mark' }, sign), h('span', { className: 'name' }, 'Qipu'), pdf);
    host.attachShadow({ mode: 'closed' }).append(h('style', { textContent: BUTTON_CSS }), button);
    place.put(host);

    const draw = () => {
      const { mark, coming } = saving ? { mark: 'saving' as const, coming: false } : markOf(keys, kept);
      button.dataset.mark = mark;
      sign.textContent = SIGNS[mark];
      button.title = t.mark[mark];
      button.setAttribute('aria-label', `${t.mark[mark]}: ${hit.title}`);
      pdf.hidden = mark !== 'saved' && !coming;
      pdf.classList.toggle('coming', !!coming);
    };
    buttons.push({ place, host, draw });

    async function save() {
      saving = true;
      draw();
      const id = crypto.randomUUID();
      let slow: ReturnType<typeof setTimeout> | undefined;
      const done = () => {
        clearTimeout(slow);
        saving = false;
        draw();
      };
      pending.set(id, done);
      try {
        const { title, open, urls } = await request({ do: 'capture', id, hit, keys, page: (!onScholar && (await readHere(hit.url))) || undefined });
        urlsOf.set(id, urls);
        if (!pending.has(id)) return;
        if (!open) {
          saving = false;
          draw();
          card.waiting(title, false);
        }
        slow = setTimeout(() => {
          saving = false;
          draw();
          card.waiting(title, true);
        }, SAY_SIGN_IN_MS);
      } catch (e) {
        pending.delete(id);
        done();
        card.problem(e);
      }
    }

    button.onclick = () => {
      if (saving) return;
      const { mark, item, waiting } = markOf(keys, kept);
      if (mark === 'add') return void save();
      if (mark === 'wait') {
        card.waiting(waiting!.title, true);
        return void request({ do: 'retry' }).catch(card.problem);
      }
      if (mark === 'trash') return void request({ do: 'restore', itemId: item!.id }).then(() => card.restored(hit.title), card.problem);
      request({ do: 'open', itemId: item!.id, restore: false }).catch(card.problem);
    };
    draw();
  }

  /** Many lists are drawn by scripts: results arrive late, and others take their place without a new page. */
  const look = () => {
    const now = places();
    buttons = buttons.filter(({ place, host }) => {
      const still = host.isConnected && now.some((p) => p.key === place.key && p.el.contains(host));
      if (!still) host.remove();
      return still;
    });
    for (const p of now) if (!buttons.some(({ place }) => place.key === p.key)) addButton(p);
    return now.length;
  };
  look();
  await refresh();
  if (!onScholar) {
    let timer: ReturnType<typeof setTimeout> | undefined;
    new MutationObserver(() => {
      clearTimeout(timer);
      timer = setTimeout(look, 500);
    }).observe(document.body, { childList: true, subtree: true });
  }
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local') return;
    if (KEPT_KEYS.some((k) => changes[k])) void refresh();
    if (changes[OUTCOMES]) void hear((changes[OUTCOMES].newValue ?? []) as Outcomes);
    if (changes[PDF_OUTCOMES]) hearPdfs((changes[PDF_OUTCOMES].newValue ?? []) as PdfOutcomes);
  });
  // Back to this page with the browser's button: what changed meanwhile was not heard.
  window.addEventListener('pageshow', (e) => {
    if (e.persisted) void Promise.all([refresh(), readOutcomes().then(hear)]);
  });
}

// Put in the page twice (it runs here by itself, and the person asks for it): only the first one counts.
const once = globalThis as { qipuList?: boolean };
if (!once.qipuList) {
  once.qipuList = true;
  let started = false;
  const begin = () => {
    if (!started) void start();
    started = true;
  };
  if (onScholar || isKnownSite(location.href)) begin();
  chrome.runtime.onMessage.addListener((message: unknown, sender, reply) => {
    if (sender.id !== chrome.runtime.id || message !== COUNT) return;
    const { length } = places();
    if (length) begin();
    reply(length);
  });
}
