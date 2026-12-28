// A text shown read-only from its Markdown, as on a printed page (the text reader).

import { Fragment, useMemo } from 'react';
import { markdownBlocks, type Block, type Inline } from '@/lib/markdownBlocks';

const SAFE_LINK = /^(https?:|mailto:)/i;

function Inlines({ list }: { list: Inline[] }) {
  return (
    <>
      {list.map((x, i) => {
        switch (x.t) {
          case 'text':
            return <Fragment key={i}>{x.v}</Fragment>;
          case 'br':
            return <br key={i} />;
          case 'em':
            return <em key={i}><Inlines list={x.c} /></em>;
          case 'strong':
            return <strong key={i} className="font-semibold"><Inlines list={x.c} /></strong>;
          case 'del':
            return <del key={i}><Inlines list={x.c} /></del>;
          case 'code':
            return <code key={i} className="rounded bg-paper px-1 font-mono text-[0.85em]">{x.v}</code>;
          case 'img':
            // A read-only page (a pasted text, a canvas card) shows an image's description.
            return <Fragment key={i}>{x.alt}</Fragment>;
          case 'link':
            return SAFE_LINK.test(x.href) ? (
              <a key={i} href={x.href} target="_blank" rel="noopener noreferrer" className="text-accent underline decoration-dust underline-offset-2 hover:decoration-accent">
                <Inlines list={x.c} />
              </a>
            ) : (
              <Inlines key={i} list={x.c} />
            );
        }
      })}
    </>
  );
}

const HEADING = ['', 'text-[1.45em]', 'text-[1.25em]', 'text-[1.1em]', 'text-[1em]', 'text-[1em]', 'text-[1em]'];

function Blocks({ list }: { list: Block[] }) {
  return (
    <>
      {list.map((b, i) => {
        switch (b.t) {
          case 'p':
            return <p key={i} className="mb-[0.9em]"><Inlines list={b.c} /></p>;
          case 'h': {
            const Tag = `h${Math.min(b.level + 1, 6)}` as 'h2';
            return (
              <Tag key={i} className={`mb-[0.5em] mt-[1.3em] [font-family:inherit] font-semibold leading-snug ${HEADING[b.level]} ${b.level >= 4 ? 'italic' : ''}`}>
                <Inlines list={b.c} />
              </Tag>
            );
          }
          case 'quote':
            return (
              <blockquote key={i} className="mb-[0.9em] border-l-2 border-dust pl-[1em] text-sage">
                <Blocks list={b.c} />
              </blockquote>
            );
          case 'list': {
            const items = b.items.map((item, j) => (
              <li key={j} className="pl-[0.2em] [&>p]:mb-[0.3em]">
                <Blocks list={item} />
              </li>
            ));
            return b.ordered ? (
              <ol key={i} start={b.start} className="mb-[0.9em] list-decimal pl-[1.6em]">{items}</ol>
            ) : (
              <ul key={i} className="mb-[0.9em] list-disc pl-[1.6em]">{items}</ul>
            );
          }
          case 'code':
            return <pre key={i} className="mb-[0.9em] overflow-x-auto rounded bg-paper p-[0.8em] font-mono text-[0.8em] leading-normal">{b.v}</pre>;
          case 'hr':
            return <hr key={i} className="my-[1.5em] border-dust" />;
          case 'table':
            return (
              <div key={i} className="mb-[0.9em] overflow-x-auto">
                <table className="w-full border-collapse text-[0.9em]">
                  {b.head.length > 0 && (
                    <thead>
                      <tr>
                        {b.head.map((c, j) => (
                          <th key={j} className="border-b border-dust px-[0.6em] py-[0.3em] text-left font-semibold"><Inlines list={c} /></th>
                        ))}
                      </tr>
                    </thead>
                  )}
                  <tbody>
                    {b.rows.map((row, r) => (
                      <tr key={r}>
                        {row.map((c, j) => (
                          <td key={j} className="border-b border-sand px-[0.6em] py-[0.3em] align-top"><Inlines list={c} /></td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
        }
      })}
    </>
  );
}

export function MarkdownPage({ text }: { text: string }) {
  const blocks = useMemo(() => markdownBlocks(text), [text]);
  return <Blocks list={blocks} />;
}
