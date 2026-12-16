-- Behaviour checks for migration 015: sources get citekeys like bibliography items.
-- Every block raises an error if a rule is broken.

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000015a1', 'cite-a@example.com');

set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000015a1', false);

-- An interview with an alias, a second one with the same alias and year, and a source with no people.
insert into public.items (kind, type, title, csl) values
  ('source', 'interview', 'Entrevista con Doña R.',
   '{"author":[{"literal":"Doña R."}],"issued":{"date-parts":[[2026,3,14]]}}'),
  ('source', 'interview', 'Segunda entrevista',
   '{"author":[{"literal":"Doña R."}],"issued":{"date-parts":[[2026,4,2]]}}'),
  ('source', 'archival', 'Libro de bautismos de Ccatca', '{}'),
  ('bibliography', 'book', 'Argonauts of the Western Pacific',
   '{"author":[{"family":"Malinowski","given":"Bronisław"}],"issued":{"date-parts":[[1922]]}}');

do $$ begin
  if (select string_agg(citekey, ',' order by citekey) from public.items)
     is distinct from 'donar2026,donar2026b,librond,malinowski1922' then
    raise exception 'source citekeys wrong: %', (select string_agg(citekey, ',' order by citekey) from public.items);
  end if;
end $$;

-- Notes still have no citekey.
insert into public.items (kind, type, title, body) values ('note', 'note', 'Una nota', 'texto');
do $$ begin
  if (select citekey from public.items where kind = 'note') is not null then
    raise exception 'a note got a citekey';
  end if;
end $$;
do $$ begin
  begin
    update public.items set citekey = 'nota2026' where kind = 'note';
    raise exception 'a note accepted a citekey';
  exception when check_violation then null;
  end;
end $$;

-- A source's key can be changed, and stays unique per person.
update public.items set citekey = 'ccatca1900' where citekey = 'librond';
do $$ begin
  begin
    update public.items set citekey = 'donar2026' where citekey = 'ccatca1900';
    raise exception 'two items share a citekey';
  exception when unique_violation then null;
  end;
end $$;

reset role;
