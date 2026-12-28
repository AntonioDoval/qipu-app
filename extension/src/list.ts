// Runs on the lists of results Qipu knows (for now, Google Scholar): puts a + Qipu button in each
// result, always in the same place, and says what each one is in the library.

import { fingerprints } from '@/lib/extension/known';
import { makeCard, h } from './card';
import { hitKeys, type Hit } from './hit';
import { addFonts, BUTTON_CSS } from './listStyle';
import { paint } from './look';
import { markOf, NOTHING, type Kept, type Mark } from './marks';
import { KEPT_KEYS, OUTCOMES, readKept, readOutcomes, request, type Outcomes } from './messages';
import { hitOf, isScholarList, placeIn, rawOf, resultsOn } from './sites/scholar';
import { loadWords } from './words';

/** After this long without an answer, Qipu is probably asking the person to sign in. */
const SAY_SIGN_IN_MS = 12_000;

const SIGNS: Record<Mark, string> = { add: '+', saving: '◌', saved: '✓', nopdf: '✓', check: '!', trash: '↺', wait: '…' };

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

  async function hear(list: Outcomes) {
    if (!list.some(([id]) => pending.has(id))) return;
    await refresh(); // written at the same time: whether its details need a look
    for (const [id, outcome] of list) {
      const done = pending.get(id);
      if (!done) continue;
      const again = outcome.state === 'failed' && outcome.retry;
      if (!again) pending.delete(id);
      done();
      card.outcome(outcome, outcome.state === 'saved' && kept.check.includes(outcome.itemId), () => void request({ do: 'retry' }).catch(card.problem));
    }
  }

  function addButton(result: HTMLElement, hit: Hit) {
    const keys = fingerprints(hitKeys(hit));
    let saving = false;
    const host = h('div');
    // The sites are always light, so the button is too.
    paint(host, false);
    const sign = h('span');
    const button = h('button', { type: 'button' }, h('span', { className: 'mark' }, sign), h('span', { className: 'name' }, 'Qipu'), h('span', { className: 'pdf' }, 'PDF'));
    host.attachShadow({ mode: 'closed' }).append(h('style', { textContent: BUTTON_CSS }), button);
    placeIn(result).append(host);

    const draw = () => {
      const mark = saving ? 'saving' : markOf(keys, kept).mark;
      button.dataset.mark = mark;
      sign.textContent = SIGNS[mark];
      button.title = t.mark[mark];
      button.setAttribute('aria-label', `${t.mark[mark]}: ${hit.title}`);
      (button.lastChild as HTMLElement).hidden = mark !== 'saved';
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
        const { title, open } = await request({ do: 'capture', id, hit, keys });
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
  });
  // Back to this page with the browser's button: what changed meanwhile was not heard.
  window.addEventListener('pageshow', (e) => {
    if (e.persisted) void Promise.all([refresh(), readOutcomes().then(hear)]);
  });
}

if (isScholarList(location.href)) void start();
