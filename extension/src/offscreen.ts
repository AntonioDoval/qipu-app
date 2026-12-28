// A page nobody sees, where the background has an article's page read (fetchPdf.ts). The article's
// scripts don't run and its images aren't loaded: it is only taken apart.

import { grab } from './grab';

chrome.runtime.onMessage.addListener((message: { parse?: string; url?: string }, sender, reply) => {
  if (sender.id !== chrome.runtime.id || sender.tab || typeof message.parse !== 'string') return;
  reply(grab(new DOMParser().parseFromString(message.parse, 'text/html'), message.url));
});
