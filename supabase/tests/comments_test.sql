-- Migration 007: a comment is an annotation with its own text, on a PDF page.
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000f1', 'c1@example.com');

set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000f1', false);
insert into public.items (id, kind, type, title)
  values ('00000000-0000-0000-0000-0000000000f2', 'bibliography', 'book', 'Essai sur le don');

insert into public.annotations (item_id, kind, color, page, position, text, locator)
  values ('00000000-0000-0000-0000-0000000000f2', 'comment', 2, 17,
          '{"at": [72, 700], "show": "icon"}', 'compare with Malinowski', 'p. 17');

do $$ begin
  if not exists (select 1 from public.annotations where kind = 'comment' and text = 'compare with Malinowski') then
    raise exception 'comment was not saved';
  end if;
  -- Like shapes, a comment needs a page and a place on it.
  begin
    insert into public.annotations (item_id, kind, color, text)
      values ('00000000-0000-0000-0000-0000000000f2', 'comment', 1, 'nowhere');
    raise exception 'a comment without a page was accepted';
  exception when check_violation then null;
  end;
  begin
    insert into public.annotations (item_id, kind, color, page, position)
      values ('00000000-0000-0000-0000-0000000000f2', 'sticker', 1, 1, '{"at": [0, 0]}');
    raise exception 'an unknown kind was accepted';
  exception when check_violation then null;
  end;
end $$;
reset role;
