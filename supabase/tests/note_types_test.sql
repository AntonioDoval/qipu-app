-- Migration 010: a note can be a text note, a matrix or a canvas, and nothing else.
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000a1', 'm1@example.com');

set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', false);
insert into public.items (kind, type, title, body, metadata)
  values ('note', 'matrix', 'Matriz', '', '{"matrix": {"columns": ["familia"]}}');

do $$ begin
  if not exists (select 1 from public.items where type = 'matrix' and metadata->'matrix'->'columns' ? 'familia') then
    raise exception 'the matrix was not saved';
  end if;
  begin
    insert into public.items (kind, type, title) values ('note', 'book', 'Not a note type');
    raise exception 'a note of type book was accepted';
  exception when check_violation then null;
  end;
end $$;
reset role;
