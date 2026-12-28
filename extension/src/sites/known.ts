// The sites whose lists get their buttons by themselves. The same ones are in the manifest (both
// read known.json): the browser runs the extension's script on no others. Anywhere else, the person
// asks for the buttons with Qipu's toolbar button.

import known from './known.json';
import { isScholarList } from './scholar';

/** SciELO is one site per country, and its search. One left out only misses the buttons by themselves. */
const SITES = Object.values(known).flat();

export const isKnownSite = (address: string) => URL.canParse(address) && SITES.includes(new URL(address).hostname);
export const isKnownList = (address: string) => isScholarList(address) || isKnownSite(address);
