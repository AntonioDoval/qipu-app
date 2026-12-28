// The small card that says what the last + Qipu button did. At the bottom left, where it never covers
// the buttons of the other results.

import type { LibraryContext, Outcome } from '@/lib/extension/protocol';
import { tagLabel } from '@/lib/tags';
import { CARD_CSS } from './listStyle';
import { paintAsBrowser } from './look';
import { CLOSED, request, type Request } from './messages';
import { fill, type Words } from './words';

const GOES_AFTER_MS = 10_000;

type Child = Node | string | false | null | undefined;
/** Text goes in as text, never as HTML: titles come from other people's pages. */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const el = Object.assign(document.createElement(tag), props);
  el.append(...children.filter((c): c is Node | string => !!c));
  return el;
}

export function makeCard(words: Words) {
  const t = words.extension;
  const host = h('div');
  const box = h('section');
  box.setAttribute('role', 'status');
  const root = host.attachShadow({ mode: 'closed' });
  root.append(h('style', { textContent: CARD_CSS }), box);
  paintAsBrowser(host);
  document.body.append(host);

  let timer: ReturnType<typeof setTimeout> | undefined;
  /** It goes away by itself, but not while the person is on it. */
  let stays = true;
  const close = () => {
    clearTimeout(timer);
    box.replaceChildren();
  };
  const countdown = () => {
    clearTimeout(timer);
    if (!stays && !box.matches(':hover') && !box.contains(root.activeElement)) timer = setTimeout(close, GOES_AFTER_MS);
  };
  box.addEventListener('mouseenter', () => clearTimeout(timer));
  box.addEventListener('mouseleave', countdown);
  box.addEventListener('focusin', () => clearTimeout(timer));
  box.addEventListener('focusout', () => setTimeout(countdown));
  box.addEventListener('keydown', (e) => {
    e.stopPropagation(); // the site has shortcuts of its own
    if (e.key === 'Escape') close();
  });

  const put = (stay: boolean, ...children: Child[]) => {
    stays = stay;
    box.replaceChildren(...children.filter((c): c is Node | string => !!c));
    countdown();
  };
  const button = (text: string, onclick: () => void, go = false) => h('button', { type: 'button', className: go ? 'go' : '', textContent: text, onclick });
  const closeButton = () => button(words.common.close, close);

  /** What the person asked for, or why it could not be done. */
  const attempt = (r: Request, then?: () => void) => void request(r).then(then, problem);
  function problem(e: unknown): void {
    const message = e instanceof Error ? e.message : String(e);
    if (!chrome.runtime?.id) return put(true, h('p', { className: 'doubt' }, t.reloadPage), h('div', { className: 'acts' }, button(words.common.close, close)));
    if (message === CLOSED) return put(true, h('p', { className: 'doubt' }, t.needsQipu), h('div', { className: 'acts' }, button(t.goToQipu, () => attempt({ do: 'show' }), true), closeButton()));
    put(true, h('p', { className: 'doubt' }, fill(t.failed, { error: message })), h('div', { className: 'acts' }, closeButton()));
  }
  const open = (itemId: string, restore = false) => attempt({ do: 'open', itemId, restore }, close);

  /** Project and tags of what was just saved: each change is kept at once. */
  function arrange(itemId: string, library: LibraryContext): HTMLElement {
    const project = h('select', {}, h('option', { value: '', textContent: t.noProject }), ...library.projects.map((p) => h('option', { value: p.id, textContent: p.name })));
    const tags = h('input', { placeholder: t.tagsHint });
    tags.setAttribute('list', 'known-tags');
    const send = () =>
      attempt({ do: 'arrange', itemId, projectIds: project.value ? [project.value] : [], tags: tags.value.split(',').map((x) => x.trim()).filter(Boolean) });
    project.onchange = send;
    tags.onchange = send;
    return h('div', { className: 'half' }, h('label', {}, t.project, project), h('label', {}, t.tags, tags), h('datalist', { id: 'known-tags' }, ...library.tags.map((p) => h('option', { value: tagLabel(p) }))));
  }

  return {
    problem,
    close,
    /** Qipu is closed, or slow to answer. */
    waiting(title: string, signIn: boolean) {
      put(
        true,
        h('p', { className: 'kind' }, signIn ? t.mark.wait : t.opening),
        h('h2', {}, title),
        h('p', { className: signIn ? 'doubt' : 'quiet' }, signIn ? t.signIn : t.keptHere),
        h('div', { className: 'acts' }, signIn && button(t.goToQipu, () => attempt({ do: 'show' }), true), closeButton()),
      );
    },
    restored(title: string) {
      put(false, h('p', { className: 'kind' }, `✓ ${t.restored}`), h('h2', {}, title), h('div', { className: 'acts' }, closeButton()));
    },
    outcome(o: Outcome, check: boolean, onRetry: () => void) {
      if (o.state === 'failed')
        return put(true, h('p', { className: 'doubt' }, fill(t.failed, { error: o.error })), h('div', { className: 'acts' }, button(words.common.retry, onRetry, true), closeButton()));
      if (o.state === 'already')
        return put(
          false,
          h('p', {}, fill(o.inTrash ? words.newReference.sameInTrash : words.newReference.sameInLibrary, { title: o.title })),
          h('div', { className: 'acts' }, button(o.inTrash ? words.newReference.restore : words.newReference.openIt, () => open(o.itemId, o.inTrash), true), closeButton()),
        );
      const place = h('div');
      put(
        false,
        h('p', { className: 'kind' }, `✓ ${t.saved}`),
        h('h2', {}, o.title),
        h('p', { className: check ? 'doubt' : 'quiet' }, check ? t.checkDetails : t.noPdf),
        place,
        h(
          'div',
          { className: 'acts' },
          button(t.openInQipu, () => open(o.itemId), true),
          button(words.common.undo, () => attempt({ do: 'undo', itemId: o.itemId }, () => put(false, h('p', {}, t.undone), h('div', { className: 'acts' }, closeButton())))),
          closeButton(),
        ),
      );
      void request({ do: 'context', keys: { type: 'article-journal', title: '', csl: {} } }).then(
        ({ library }) => library && place.append(arrange(o.itemId, library)),
        () => undefined,
      );
    },
  };
}
