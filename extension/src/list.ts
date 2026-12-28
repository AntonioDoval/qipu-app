// Runs on the lists of results Qipu knows (for now, Google Scholar): puts a + Qipu button in each
// result, always in the same place, and says what each one is in the library.

import { fingerprints } from '@/lib/extension/known';
import { makeCard } from './card';
import { h } from './dom';
import { hitKeys, type Hit } from './hit';
import { addFonts, BUTTON_CSS } from './listStyle';
import { paint } from './look';
import { markOf, NOTHING, type Kept, type Mark } from './marks';
import { KEPT_KEYS, OUTCOMES, PDF_OUTCOMES, readKept, readOutcomes, readPdfOutcomes, request, type Outcomes, type PdfOutcomes } from './messages';
import type { PdfState } from './pdfState';
import { hitOf, isScholarList, placeIn, rawOf, resultsOn } from './sites/scholar';
import { loadWords } from './words';

/** After this long without an answer, Qipu is probably asking the person to sign in. */
const SAY_SIGN_IN_MS = 12_000;

const SIGNS: Record<Mark, string> = { add: '+', saving: '', saved: '✓', nopdf: '✓', check: '!', trash: '↺', wait: '…' };

async function start() {
  const { words } = await loadWords();
  const t = words.extension;
  addFonts();
  const card = makeCard(words);
  let kept: Kept = NOTHING;
  const buttons: (() => void)[] = [];
  const refresh = async () => {
    kept = await readKept();
    for (const draw of buttons) draw();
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

  function addButton(result: HTMLElement, hit: Hit) {
    const keys = fingerprints(hitKeys(hit));
    let saving = false;
    const host = h('div');
    // The sites are always light, so the button is too.
    paint(host, false);
    const sign = h('span');
    const pdf = h('span', { className: 'pdf' }, 'PDF');
    const button = h('button', { type: 'button' }, h('span', { className: 'mark' }, sign), h('span', { className: 'name' }, 'Qipu'), pdf);
    host.attachShadow({ mode: 'closed' }).append(h('style', { textContent: BUTTON_CSS }), button);
    placeIn(result).append(host);

    const draw = () => {
      const { mark, coming } = saving ? { mark: 'saving' as const, coming: false } : markOf(keys, kept);
      button.dataset.mark = mark;
      sign.textContent = SIGNS[mark];
      button.title = t.mark[mark];
      button.setAttribute('aria-label', `${t.mark[mark]}: ${hit.title}`);
      pdf.hidden = mark !== 'saved' && !coming;
      pdf.classList.toggle('coming', !!coming);
    };
    buttons.push(draw);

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
        const { title, open, urls } = await request({ do: 'capture', id, hit, keys });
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

  for (const result of resultsOn(document)) {
    const hit = hitOf(rawOf(result));
    if (hit) addButton(result, hit);
  }
  await refresh();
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

if (isScholarList(location.href)) void start();
