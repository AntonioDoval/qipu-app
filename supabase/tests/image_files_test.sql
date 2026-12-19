-- Image files (migration 018): a source can keep an image file; it must have one, and only
-- sources can; other values for content_source are still refused.
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000b8', 'img@example.com');

set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000b8', false);

do $$
begin
  insert into public.items (kind, type, title, content_source, drive_file_id, file_name)
    values ('source', 'image', 'Feria de Huancayo', 'drive_image', 'drive-file-1', 'Feria de Huancayo_2026.jpg');

  begin
    insert into public.items (kind, type, title, content_source) values ('source', 'image', 'Sin archivo', 'drive_image');
    raise exception 'an image item without its file was accepted';
  exception when check_violation then null;
  end;

  begin
    insert into public.items (kind, type, title, content_source, drive_file_id)
      values ('bibliography', 'book', 'Un libro', 'drive_image', 'drive-file-2');
    raise exception 'a bibliography item with an image file was accepted';
  exception when check_violation then null;
  end;

  begin
    insert into public.items (kind, type, title, content_source) values ('source', 'image', 'Otro', 'drive_video');
    raise exception 'an unknown content source was accepted';
  exception when check_violation then null;
  end;
end $$;

reset role;
