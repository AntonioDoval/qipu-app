import { expect, it } from 'vitest';
import { preferredLocale } from './locales';

it('takes the first of the languages that Qipu has', () => {
  expect(preferredLocale('en-GB,en;q=0.9,es;q=0.8'.split(','))).toBe('en');
  expect(preferredLocale(['fr-FR', 'pt-BR', 'en'])).toBe('pt');
  expect(preferredLocale(['de'])).toBe('es');
  expect(preferredLocale([''])).toBe('es');
});
