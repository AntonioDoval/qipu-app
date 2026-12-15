// citeproc's HTML as React nodes, keeping only text, italics and bold (never raw HTML).

export function richText(html: string): React.ReactNode[] {
  const walk = (node: Node, key: string): React.ReactNode => {
    if (node.nodeType === Node.TEXT_NODE) return node.textContent;
    const kids = [...node.childNodes].map((c, i) => walk(c, `${key}.${i}`));
    const tag = node.nodeName.toLowerCase();
    if (tag === 'i' || tag === 'em') return <i key={key}>{kids}</i>;
    if (tag === 'b' || tag === 'strong') return <b key={key}>{kids}</b>;
    if (tag === 'br') return <br key={key} />;
    return <span key={key}>{kids}</span>;
  };
  const doc = new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html');
  return [...doc.body.childNodes].map((n, i) => walk(n, String(i)));
}
