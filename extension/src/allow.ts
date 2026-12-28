import { h } from './dom';
import { paintAsBrowser } from './look';
import { askBrowser, chooseNo } from './permission';
import { loadWords } from './words';

paintAsBrowser(document.documentElement);
void loadWords().then(({ locale, words }) => {
  const t = words.extension.allow;
  document.documentElement.lang = locale;
  document.title = 'Qipu';
  const yes = h('button', { type: 'button', className: 'go', textContent: t.yes, onclick: () => void askBrowser().then((given) => given && window.close()) });
  const no = h('button', { type: 'button', textContent: t.no, onclick: () => void chooseNo().then(() => window.close()) });
  document.body.append(h('main', {}, h('h1', {}, t.title), h('p', {}, t.why), h('p', { className: 'line' }, t.browserSays), h('p', { className: 'quiet' }, t.later), h('div', { className: 'acts' }, yes, no)));
  yes.focus();
});
