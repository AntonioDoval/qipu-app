-- search_pages (migrations 012, 013): every matching item comes back with its number of matching
-- pages, but only its first three pages; page_passages takes at most 100 pages per call.
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000a9', 's3@example.com');

set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a9', false);
insert into public.items (id, kind, type, title, content_source, drive_file_id)
  values ('00000000-0000-0000-0000-00000000a901', 'bibliography', 'book', 'Trabajo', 'drive_pdf', 'drive-file-a901');
insert into public.item_pages (item_id, page, text)
  select '00000000-0000-0000-0000-00000000a901', n, 'El trabajo en la chacra, página ' || n from generate_series(1, 120) n;

do $$
declare
  n integer;
  counts integer[];
begin
  select count(*), array_agg(distinct s.page_count) into n, counts from public.search_pages($q$('trabajo')$q$) s;
  if n <> 3 or counts <> array[120] then raise exception 'expected 3 rows of an item with 120 pages, got % rows, counts %', n, counts; end if;
  select max(s.page) into n from public.search_pages($q$('trabajo')$q$) s;
  if n <> 3 then raise exception 'expected the first three pages, got up to page %', n; end if;
  select count(*) into n from public.page_passages($q$('trabajo')$q$,
    array_fill('00000000-0000-0000-0000-00000000a901'::uuid, array[120]), array(select generate_series(1, 120))) p
    where p.passages like '%⟦trabajo⟧%';
  if n <> 100 then raise exception 'expected passages for 100 pages at most, got %', n; end if;
end $$;
reset role;
