-- Author names (migration 021): own rows only, one answer per pair, nothing for anonymous visitors.
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-000000000a21', 'authors-a@example.com'),
  ('00000000-0000-0000-0000-000000000b21', 'authors-b@example.com');

set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000a21', false);

do $$
begin
  insert into public.author_matches (name_a, name_b, same) values ('Mauss, M.', 'Mauss, Marcel', true);
  begin
    insert into public.author_matches (name_a, name_b, same) values ('Mauss, M.', 'Mauss, Marcel', false);
    raise exception 'a pair was accepted twice';
  exception when unique_violation then null;
  end;
  begin
    insert into public.author_matches (name_a, name_b, same) values ('Mauss, M.', 'Mauss, M.', true);
    raise exception 'a name matched with itself was accepted';
  exception when check_violation then null;
  end;
  -- Changing one's mind.
  update public.author_matches set same = false;
  if (select count(*) from public.author_matches where not same) <> 1 then raise exception 'the answer did not change'; end if;
end $$;

-- Another person: sees nothing, changes nothing, and cannot write in someone else's name.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000b21', false);

do $$
begin
  if (select count(*) from public.author_matches) <> 0 then raise exception 'another person sees the answers'; end if;
  delete from public.author_matches;
  begin
    insert into public.author_matches (user_id, name_a, name_b, same) values ('00000000-0000-0000-0000-000000000a21', 'A', 'B', true);
    raise exception 'a row for someone else was accepted';
  exception when insufficient_privilege then null;
  end;
end $$;

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000a21', false);
do $$
begin
  if (select count(*) from public.author_matches) <> 1 then raise exception 'another person deleted the answer'; end if;
end $$;

reset role;
set role anon;
do $$
begin
  perform 1 from public.author_matches;
  raise exception 'an anonymous visitor could read the table';
exception when insufficient_privilege then null;
end $$;
reset role;
