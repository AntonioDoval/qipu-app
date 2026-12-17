import { readFile } from 'node:fs/promises';
import path from 'node:path';
import type { Metadata } from 'next';
import { getLocale, getTranslations } from 'next-intl/server';
import { GuidePage } from '@/components/public/GuidePage';
import { defaultLocale, locales, type Locale } from '@/i18n/locales';
import { parseGuide } from '@/lib/guideMarkdown';

// The guide's text lives in src/content/guide/<locale>.md (included in the server bundle by
// next.config.mjs → outputFileTracingIncludes).
const GUIDE_DIR = path.join(process.cwd(), 'src', 'content', 'guide');

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('guide');
  return { title: `${t('title')} · Qipu`, description: t('description') };
}

export default async function Guide() {
  const locale = await getLocale();
  const file = locales.includes(locale as Locale) ? locale : defaultLocale;
  const markdown = await readFile(path.join(GUIDE_DIR, `${file}.md`), 'utf8');
  return <GuidePage blocks={parseGuide(markdown)} />;
}
