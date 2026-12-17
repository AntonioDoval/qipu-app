import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { AdminPage } from '@/components/admin/AdminPage';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin');
  return { title: `${t('title')} · Qipu`, robots: { index: false, follow: false } };
}

export default function Admin() {
  return <AdminPage />;
}
