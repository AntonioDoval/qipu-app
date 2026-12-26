import { redirect } from 'next/navigation';
import { LibraryProvider } from '@/components/library/LibraryProvider';
import { LibraryUIProvider } from '@/components/library/LibraryUIProvider';
import { UploadProvider } from '@/components/upload/UploadProvider';
import { AppShell } from '@/components/shell/AppShell';
import { CitationProvider } from '@/components/citation/CitationProvider';
import { DeviceSyncProvider } from '@/components/backup/DeviceSyncProvider';
import { DriveSyncProvider } from '@/components/backup/DriveSyncProvider';
import { LibraryBackupProvider } from '@/components/backup/LibraryBackupProvider';
import { ShellProvider } from '@/components/shell/ShellProvider';
import { NavigationProvider } from '@/components/shell/NavigationProvider';
import { OnboardingProvider } from '@/components/onboarding/OnboardingProvider';
import { SAMPLE_MODE } from '@/lib/sampleMode';
import { createClient } from '@/lib/supabase/server';

// Everything inside (app)/ shares this frame: top bar, sidebar, and the loaded library.
// The layout stays mounted while moving between the library and an item, so nothing reloads.
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  if (!SAMPLE_MODE) {
    const supabase = await createClient();
    // getClaims checks the sign-in key on the server itself (no call to Supabase, see src/proxy.ts).
    const { data } = await supabase.auth.getClaims();
    if (!data?.claims) redirect('/');
  }

  return (
    <ShellProvider>
      <LibraryProvider>
        <NavigationProvider>
          <LibraryUIProvider>
            <UploadProvider>
              <CitationProvider>
                <DeviceSyncProvider>
                  <DriveSyncProvider>
                    <LibraryBackupProvider>
                      <OnboardingProvider>
                        <AppShell>{children}</AppShell>
                      </OnboardingProvider>
                    </LibraryBackupProvider>
                  </DriveSyncProvider>
                </DeviceSyncProvider>
              </CitationProvider>
            </UploadProvider>
          </LibraryUIProvider>
        </NavigationProvider>
      </LibraryProvider>
    </ShellProvider>
  );
}
