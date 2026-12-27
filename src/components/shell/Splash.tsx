// Qipu's name in the middle of an empty page while Qipu opens. It is written into the pages made in
// advance, so it shows as soon as they arrive, before any of Qipu's code: in the app until the
// library is on screen behind it (SplashUntilLoaded), and at the front page for someone signed in,
// on the way to their library (lib/opening.ts).

export function Splash({ className = 'flex' }: { className?: string }) {
  return (
    <div data-splash className={`fixed inset-0 z-[100] items-center justify-center bg-paper ${className}`}>
      <p className="font-display text-[52px] font-semibold tracking-tight text-ink motion-safe:animate-breathe">Qipu</p>
    </div>
  );
}
