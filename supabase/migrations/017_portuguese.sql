-- ═══════════════════════════════════════════════════════════════════════════════
-- Qipu — Migration 017: Portuguese
--
-- Qipu now speaks Brazilian Portuguese ('pt') besides Spanish and English, so a
-- profile's language may be 'pt' too. 001 declared the check inline, so Postgres
-- named it profiles_locale_check; it is replaced, not edited. No new table or
-- function: the permissions from 003 stay as they are.
-- ═══════════════════════════════════════════════════════════════════════════════

alter table public.profiles
  drop constraint profiles_locale_check,
  add constraint profiles_locale_check check (locale in ('es', 'en', 'pt'));
