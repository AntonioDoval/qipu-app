import { readFileSync } from 'node:fs';
import path from 'node:path';
import { parse, TYPE, type MessageFormatElement } from '@formatjs/icu-messageformat-parser';
import { describe, expect, it } from 'vitest';
import { locales } from '@/i18n/locales';
import { EXPORT_FOLDER_NAMES, NOTE_FOLDER_NAMES, REFERENCE_FOLDER_NAMES, TEXT_FOLDER_NAMES, TRASH_FOLDER_NAMES } from '@/data/types';

// Every language must have every message, so a new feature cannot forget one of them.

type Messages = { [key: string]: string | Messages };

const load = (locale: string): Messages => JSON.parse(readFileSync(path.join(process.cwd(), 'src/messages', `${locale}.json`), 'utf8'));

/** "settings.help.title" → its text, for every message in the file. */
function flatten(messages: Messages, prefix = ''): Map<string, string> {
  const out = new Map<string, string>();
  for (const [key, value] of Object.entries(messages)) {
    if (typeof value === 'string') out.set(prefix + key, value);
    else for (const [k, v] of flatten(value, `${prefix}${key}.`)) out.set(k, v);
  }
  return out;
}

/** The placeholders ({count}, {name}…) and rich-text tags (<b>, <mail>…) a message uses. */
function slots(message: string): string[] {
  const found = new Set<string>();
  const walk = (elements: MessageFormatElement[]) => {
    for (const el of elements) {
      if (el.type === TYPE.argument || el.type === TYPE.number || el.type === TYPE.date || el.type === TYPE.time) found.add(`{${el.value}}`);
      if (el.type === TYPE.plural || el.type === TYPE.select) {
        found.add(`{${el.value}}`);
        for (const option of Object.values(el.options)) walk(option.value);
      }
      if (el.type === TYPE.tag) {
        found.add(`<${el.value}>`);
        walk(el.children);
      }
    }
  };
  walk(parse(message));
  return [...found].sort();
}

describe('the message files', () => {
  const files = Object.fromEntries(locales.map((l) => [l, flatten(load(l))]));
  const [first, ...others] = locales;

  it.each(others)('%s has exactly the same messages as the first language', (locale) => {
    const keys = (l: string) => [...files[l].keys()].sort();
    expect(keys(locale)).toEqual(keys(first));
  });

  it.each(others)('%s uses the same placeholders and tags in every message', (locale) => {
    for (const [key, text] of files[first]) {
      const other = files[locale].get(key);
      if (other === undefined) continue; // reported by the test above
      expect(slots(other), `${locale}: ${key}`).toEqual(slots(text));
    }
  });

  // Qipu finds its Drive subfolders by name, in any language, so switching language never
  // makes a second "Notes" folder: every language's folder name must be in the lists.
  it.each(locales)('%s names Drive folders that Qipu recognises', (locale) => {
    const m = files[locale];
    expect(TEXT_FOLDER_NAMES).toContain(m.get('storage.textFolder'));
    expect(NOTE_FOLDER_NAMES).toContain(m.get('backup.notesFolder'));
    expect(REFERENCE_FOLDER_NAMES).toContain(m.get('backup.referencesFolder'));
    expect(EXPORT_FOLDER_NAMES).toContain(m.get('note.exportsFolder'));
    expect(TRASH_FOLDER_NAMES).toContain(m.get('backup.trashFolder'));
  });
});
