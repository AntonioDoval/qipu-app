-- Migration 012: every matching item comes back with its number of matching pages, but only its
-- first three pages, with passages.
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000a9', 's3@example.com');

set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a9', false);
insert into public.items (id, kind, type, title, content_source, drive_file_id)
  values ('00000000-0000-0000-0000-00000000a901', 'bibliography', 'book', 'Trabajo', 'drive_pdf', 'drive-file-a901');
insert into public.item_pages (item_id, page, text)
  select '00000000-0000-0000-0000-00000000a901', n, 'El trabajo en la chacra, página ' || n from generate_series(1, 5) n;

do $$
declare
  n integer;
  counts integer[];
begin
  select count(*), array_agg(distinct s.page_count) into n, counts from public.search_pages($q$('trabajo')$q$) s;
  if n <> 3 or counts <> array[5] then raise exception 'expected 3 rows of an item with 5 pages, got % rows, counts %', n, counts; end if;
  select count(*) into n from public.search_pages($q$('trabajo')$q$) s where s.passages like '%⟦trabajo⟧%';
  if n <> 3 then raise exception 'expected passages on the 3 pages, got %', n; end if;
  select max(s.page) into n from public.search_pages($q$('trabajo')$q$) s;
  if n <> 3 then raise exception 'expected the first three pages, got up to page %', n; end if;
end $$;
reset role;
