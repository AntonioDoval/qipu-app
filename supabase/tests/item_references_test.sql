-- Citations between items (migration 019): own rows only, both items must be the person's own,
-- a pair appears once, and deleting an item takes its citations with it.
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000ee', 'refs-a@example.com'),
  ('00000000-0000-0000-0000-0000000000ef', 'refs-b@example.com');

set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000ee', false);

do $$
declare
  a uuid; b uuid; c uuid;
begin
  insert into public.items (kind, type, title) values ('bibliography', 'book', 'A') returning id into a;
  insert into public.items (kind, type, title) values ('bibliography', 'book', 'B') returning id into b;
  insert into public.item_references (citing_item_id, cited_item_id, page, confidence, via) values (a, b, 3, 'sure', 'title');

  begin
    insert into public.item_references (citing_item_id, cited_item_id, page, confidence, via) values (a, b, 4, 'sure', 'title');
    raise exception 'a pair was accepted twice';
  exception when unique_violation then null;
  end;

  begin
    insert into public.item_references (citing_item_id, cited_item_id, page, confidence, via) values (a, a, 1, 'sure', 'title');
    raise exception 'an item citing itself was accepted';
  exception when check_violation then null;
  end;

  begin
    insert into public.item_references (citing_item_id, page, confidence, via) values (a, 1, 'probable', 'title');
    raise exception 'an outside citation with no DOI or ISBN was accepted';
  exception when check_violation then null;
  end;

  insert into public.item_references (citing_item_id, page, confidence, via, doi) values (a, 2, 'sure', 'doi', '10.1086/318444');
  insert into public.item_reference_checks (item_id, state) values (a, 'done');

  perform set_config('qipu.a', a::text, false);
  perform set_config('qipu.b', b::text, false);
end $$;

-- Another person: sees nothing, and cannot point at the first person's items.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000ef', false);

do $$
declare
  mine uuid;
begin
  if (select count(*) from public.item_references) <> 0 then raise exception 'another person sees citations'; end if;
  insert into public.items (kind, type, title) values ('bibliography', 'book', 'Mine') returning id into mine;
  begin
    insert into public.item_references (citing_item_id, cited_item_id, page, confidence, via)
      values (mine, current_setting('qipu.a')::uuid, 1, 'sure', 'title');
    raise exception 'a citation to someone else''s item was accepted';
  exception when insufficient_privilege then null;
  end;
end $$;

-- Back to the first person: deleting an item removes its citations.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000ee', false);

do $$
begin
  delete from public.items where id = current_setting('qipu.b')::uuid;
  if exists (select 1 from public.item_references where cited_item_id is not null) then
    raise exception 'citations to a deleted item stayed';
  end if;
end $$;

-- Migration 020: the two newer ways are accepted, an unknown one is not.
do $$
declare
  a uuid;
  b uuid;
  c uuid;
begin
  insert into public.items (kind, type, title) values ('bibliography', 'book', 'Citing') returning id into a;
  insert into public.items (kind, type, title) values ('bibliography', 'book', 'Cited by year') returning id into b;
  insert into public.items (kind, type, title) values ('bibliography', 'book', 'Cited by hand') returning id into c;
  insert into public.item_references (citing_item_id, cited_item_id, page, confidence, via) values (a, b, 1, 'probable', 'author-year');
  insert into public.item_references (citing_item_id, cited_item_id, page, confidence, via) values (a, c, 1, 'sure', 'manual');
  begin
    update public.item_references set via = 'guess' where citing_item_id = a;
    raise exception 'an unknown way of finding was accepted';
  exception when check_violation then null;
  end;
  delete from public.items where id in (a, b, c);
end $$;
