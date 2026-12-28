// The one Qipu this extension works with, set when it is built (extension/build.mjs): staging for
// now, because production cannot receive captures yet. The local one with --local.
declare const __QIPU_SITE__: string;
export const SITE = __QIPU_SITE__;
export const LIBRARY = `${SITE}/library`;
