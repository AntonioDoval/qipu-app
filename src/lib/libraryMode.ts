// The browser-data trial (docs/browser-data-plan.md): the library lives in a database inside this
// browser instead of Supabase. Off unless the build says so, so merging this code changes nothing
// by itself: `npm run dev:browser` turns it on locally, netlify.toml for the trial's own address.
export const BROWSER_LIBRARY = process.env.NEXT_PUBLIC_QIPU_LIBRARY === 'browser';
