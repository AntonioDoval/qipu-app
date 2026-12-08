import { redirect } from 'next/navigation';
import { HomePage } from '@/components/public/HomePage';
import { createClient } from '@/lib/supabase/server';
import { SAMPLE_MODE } from '@/lib/sampleMode';

export default async function Home({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  // Already signed in → library. (Local sample mode has no accounts: it shows the homepage.)
  if (!SAMPLE_MODE) {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (user) redirect('/library');
  }

  const { error } = await searchParams;
  return <HomePage failed={error === 'auth'} />;
}
