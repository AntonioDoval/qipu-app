import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { PrivacyPage } from '@/components/public/PrivacyPage';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('privacy');
  return { title: `${t('title')} · Qipu` };
}

export default function Privacy() {
  return <PrivacyPage />;
}
