import type { Metadata } from 'next';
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
import { SignInGate } from '@/components/shell/SignInGate';
import { SplashUntilLoaded } from '@/components/shell/SplashUntilLoaded';
import { ToastProvider } from '@/components/ui/Toaster';
import { Document, VIEWPORT } from '../Document';

// Everything inside (app)/ shares this frame: top bar, sidebar, and the loaded library.
// The layout stays mounted while moving between the library and an item, so nothing reloads.
// These screens are made once, when Qipu is published, and are the same for everybody: nothing here
// may read the visitor's cookies or address (scripts/check-ready-made.mjs watches it). Who is signed
// in, and the language, are found out in the browser (SignInGate).
export const viewport = VIEWPORT;
export const metadata: Metadata = { title: 'Qipu' };

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <Document>
      <SignInGate>
        <ToastProvider>
          <ShellProvider>
            <LibraryProvider>
              <SplashUntilLoaded />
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
        </ToastProvider>
      </SignInGate>
    </Document>
  );
}
