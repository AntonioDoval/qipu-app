export type Child = Node | string | false | null | undefined;

/** Text goes in as text, never as HTML: titles come from other people's pages. */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const el = Object.assign(document.createElement(tag), props);
  el.append(...children.filter((c): c is Node | string => !!c));
  return el;
}
