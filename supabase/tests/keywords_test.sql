-- Migration 006: search finds items by their document keywords (and still by title, author, text).
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000e1', 'k1@example.com');

set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000e1', false);
insert into public.items (kind, type, title, csl, metadata) values
  ('bibliography', 'article-journal', 'Del emprendedor al superviviente',
   '{"author":[{"family":"Diana Menéndez"}],"keyword":"subjetividad, empresario de sí"}',
   '{"keywords_auto":"repartidores"}');

do $$ begin
  if not exists (select 1 from public.search_library('subjetividad')) then
    raise exception 'search misses document keywords';
  end if;
  if not exists (select 1 from public.search_library('empresario de si')) then
    raise exception 'keyword search is not accent-insensitive';
  end if;
  if not exists (select 1 from public.search_library('repartidores')) then
    raise exception 'search misses automatic keywords';
  end if;
  if not exists (select 1 from public.search_library('superviviente')) then
    raise exception 'search no longer finds titles';
  end if;
end $$;
reset role;
