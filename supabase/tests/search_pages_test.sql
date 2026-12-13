-- search_pages (migration 013): which pages match, only the person's own pages, and the app's
-- query syntax (phrases, prefixes, exclusions). page_passages makes the passages for given pages.
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a7', 's1@example.com'),
  ('00000000-0000-0000-0000-0000000000a8', 's2@example.com');

set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a7', false);
insert into public.items (id, kind, type, title, content_source, drive_file_id)
  values ('00000000-0000-0000-0000-00000000a701', 'bibliography', 'book', 'Deudas', 'drive_pdf', 'drive-file-a701'),
         ('00000000-0000-0000-0000-00000000a702', 'bibliography', 'book', 'Borrado', 'drive_pdf', 'drive-file-a702');
insert into public.item_pages (item_id, page, text) values
  ('00000000-0000-0000-0000-00000000a701', 1, 'Acá nadie fía. ' || repeat('relleno ', 60) || 'Pero todos deben, y las deudas pesan.'),
  ('00000000-0000-0000-0000-00000000a701', 2, 'El banco presta; la familia también fía.'),
  ('00000000-0000-0000-0000-00000000a701', 3, 'Nada que ver.'),
  ('00000000-0000-0000-0000-00000000a702', 1, 'También fía, pero está en la papelera.');
update public.items set deleted_at = now() where id = '00000000-0000-0000-0000-00000000a702';

do $$
declare
  n integer;
  passages text;
begin
  select count(*) into n from public.search_pages($q$('fia')$q$);
  if n <> 2 then raise exception 'expected 2 pages with "fia" (not the deleted item), got %', n; end if;

  select p.passages into passages
  from public.page_passages($q$('fia') | ('deud':*)$q$, array['00000000-0000-0000-0000-00000000a701']::uuid[], array[1]) p;
  if passages not like '%⟦fía⟧%' or passages not like '%⟦deudas⟧%' or passages not like '%⟪⟫%' then
    raise exception 'page 1 should give two marked passages, got %', passages;
  end if;

  select count(*) into n from public.page_passages($q$('fia')$q$, array['00000000-0000-0000-0000-00000000a702']::uuid[], array[1]);
  if n <> 0 then raise exception 'page_passages shows a deleted item'; end if;

  select count(*) into n from public.search_pages($q$(('todos' <-> 'deben'))$q$);
  if n <> 1 then raise exception 'phrase search found % pages', n; end if;

  select count(*) into n from public.search_pages($q$('fia' & !'banco')$q$);
  if n <> 1 then raise exception 'exclusion found % pages', n; end if;

  select count(*) into n from public.search_pages($q$('fia')$q$, array['00000000-0000-0000-0000-000000000000']::uuid[]);
  if n <> 0 then raise exception 'item filter ignored'; end if;
end $$;

-- Someone else finds nothing, and gets no passages of these pages.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a8', false);
do $$ begin
  if exists (select 1 from public.search_pages($q$('fia')$q$)) then
    raise exception 'search_pages shows another person''s pages';
  end if;
  if exists (select 1 from public.page_passages($q$('fia')$q$, array['00000000-0000-0000-0000-00000000a701']::uuid[], array[1])) then
    raise exception 'page_passages shows another person''s pages';
  end if;
end $$;
reset role;

-- Not for anonymous visitors.
do $$ begin
  if has_function_privilege('anon', 'public.search_pages(text, uuid[])', 'execute')
     or has_function_privilege('anon', 'public.page_passages(text, uuid[], integer[])', 'execute') then
    raise exception 'anon can run the search';
  end if;
end $$;
