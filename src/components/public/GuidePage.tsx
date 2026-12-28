// The user guide (/guide, 2026-12-17): the Markdown file of the current language
// (src/content/guide/<locale>.md), with a list of its sections beside it on wide screens.
// Public, like the homepage, and written so it also holds for the desktop version.

import { Fragment } from 'react';
import { getTranslations } from 'next-intl/server';
import { parseInline, type GuideBlock, type GuideInline } from '@/lib/guideMarkdown';
import { PublicFrame } from './PublicFrame';

function Inline({ text }: { text: string }) {
  return <>{parseInline(text).map((part, i) => renderInline(part, i))}</>;
}

function renderInline(part: GuideInline, key: number): React.ReactNode {
  switch (part.type) {
    case 'text':
      return <Fragment key={key}>{part.text}</Fragment>;
    case 'bold':
      return (
        <strong key={key} className="font-semibold">
          {part.children.map(renderInline)}
        </strong>
      );
    case 'italic':
      return <em key={key}>{part.children.map(renderInline)}</em>;
    case 'code':
      return (
        <code key={key} className="whitespace-nowrap rounded bg-sand px-1 py-px font-mono text-[0.86em]">
          {part.text}
        </code>
      );
    case 'link': {
      const outside = /^https?:/.test(part.href);
      return (
        <a
          key={key}
          href={part.href}
          {...(outside ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
          className="text-accent underline decoration-dust underline-offset-2 hover:decoration-accent"
        >
          {part.text}
        </a>
      );
    }
  }
}

function Block({ block }: { block: GuideBlock }) {
  switch (block.type) {
    case 'h1':
      return (
        <h1 id={block.id} className="font-display text-[38px] font-medium leading-tight md:text-[46px]">
          <Inline text={block.text} />
        </h1>
      );
    case 'h2':
      return (
        <h2 id={block.id} className="mt-8 scroll-mt-24 font-display text-[25px] font-medium leading-snug md:text-[28px]">
          <Inline text={block.text} />
        </h2>
      );
    case 'h3':
      return (
        <h3 id={block.id} className="mt-4 scroll-mt-24 text-[17px] font-semibold">
          <Inline text={block.text} />
        </h3>
      );
    case 'p':
      return (
        <p className="text-[16px] leading-relaxed">
          <Inline text={block.text} />
        </p>
      );
    case 'note':
      return (
        <p className="rounded-lg border border-dust bg-cream px-4 py-3 text-[15px] leading-relaxed">
          <Inline text={block.text} />
        </p>
      );
    case 'ul':
    case 'ol': {
      const List = block.type;
      return (
        <List className={`flex flex-col gap-1.5 pl-5 text-[16px] leading-relaxed marker:text-stone ${block.type === 'ul' ? 'list-disc' : 'list-decimal'}`}>
          {block.items.map((item, i) => (
            <li key={i} className="pl-1">
              <Inline text={item} />
            </li>
          ))}
        </List>
      );
    }
  }
}

export async function GuidePage({ blocks }: { blocks: GuideBlock[] }) {
  const t = await getTranslations('guide');
  const sections = blocks.flatMap((b) => (b.type === 'h2' ? [b] : []));

  return (
    <PublicFrame>
      <div className="flex gap-12 pb-20 pt-10 md:pt-14">
        <article className="font-text flex min-w-0 max-w-[680px] flex-1 flex-col gap-4">
          {blocks.map((block, i) => (
            <Block key={i} block={block} />
          ))}
        </article>
        <nav aria-label={t('contents')} className="hidden w-56 shrink-0 lg:block">
          <div className="sticky top-24 flex flex-col gap-1">
            <p className="mb-1 font-mono text-[10.5px] uppercase tracking-wider text-sage">{t('contents')}</p>
            {sections.map((s) => (
              <a key={s.id} href={`#${s.id}`} className="rounded px-1.5 py-0.5 text-[13.5px] leading-snug text-sage hover:bg-sand hover:text-ink">
                {s.text}
              </a>
            ))}
          </div>
        </nav>
      </div>
    </PublicFrame>
  );
}
