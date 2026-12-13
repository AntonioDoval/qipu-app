-- Migration 011: search_pages returns every matching page, several passages each, only the
-- person's own pages, and understands the app's query syntax (phrases, prefixes, exclusions).
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a7', 's1@example.com'),
  ('00000000-0000-0000-0000-0000000000a8', 's2@example.com');

set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a7', false);
insert into public.items (id, kind, type, title, content_source, drive_file_id)
  values ('00000000-0000-0000-0000-00000000a701', 'bibliography', 'book', 'Deudas', 'drive_pdf', 'drive-file-a701');
insert into public.item_pages (item_id, page, text) values
  ('00000000-0000-0000-0000-00000000a701', 1, 'Acá nadie fía. ' || repeat('relleno ', 60) || 'Pero todos deben, y las deudas pesan.'),
  ('00000000-0000-0000-0000-00000000a701', 2, 'El banco presta; la familia también fía.'),
  ('00000000-0000-0000-0000-00000000a701', 3, 'Nada que ver.');

do $$
declare
  n integer;
  passages text;
begin
  select count(*) into n from public.search_pages($q$('fia')$q$);
  if n <> 2 then raise exception 'expected 2 pages with "fia", got %', n; end if;

  select s.passages into passages from public.search_pages($q$('fia') | ('deud':*)$q$) s where s.page = 1;
  if passages not like '%⟦fía⟧%' or passages not like '%⟦deudas⟧%' or passages not like '%⟪⟫%' then
    raise exception 'page 1 should give two marked passages, got %', passages;
  end if;

  select count(*) into n from public.search_pages($q$(('todos' <-> 'deben'))$q$);
  if n <> 1 then raise exception 'phrase search found % pages', n; end if;

  select count(*) into n from public.search_pages($q$('fia' & !'banco')$q$);
  if n <> 1 then raise exception 'exclusion found % pages', n; end if;

  select count(*) into n from public.search_pages($q$('fia')$q$, array['00000000-0000-0000-0000-000000000000']::uuid[]);
  if n <> 0 then raise exception 'item filter ignored'; end if;
end $$;

-- Someone else finds nothing.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a8', false);
do $$ begin
  if exists (select 1 from public.search_pages($q$('fia')$q$)) then
    raise exception 'search_pages shows another person''s pages';
  end if;
end $$;
reset role;

-- Not for anonymous visitors.
do $$ begin
  if has_function_privilege('anon', 'public.search_pages(text, uuid[])', 'execute') then
    raise exception 'anon can run search_pages';
  end if;
end $$;
