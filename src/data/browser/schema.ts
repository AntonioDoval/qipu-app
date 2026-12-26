// The tables of the database in the browser (SQLite): the same names and columns as the Supabase
// ones (supabase/migrations), so the data layer works on both. A new migration there that the app
// uses needs its twin here: add a step to MIGRATIONS, never edit one that people already have.
//
// What Postgres does with triggers on `items` (year, authors, citekey, revision, note history) is
// in ./engine.ts, with the JavaScript the in-memory version already used (../derive.ts).

const uuid = 'text not null';
const time = 'text not null'; // ISO 8601 in UTC, so text order is time order
const COLOR = '#[0-9a-fA-F][0-9a-fA-F][0-9a-fA-F][0-9a-fA-F][0-9a-fA-F][0-9a-fA-F]';

export const MIGRATIONS: readonly string[] = [
  `
create table profiles (
  id text primary key, email text not null default '', full_name text, avatar_url text,
  locale text not null default 'es', palette text not null, source_types text not null default '[]',
  drive_folder_id text, drive_folder_name text,
  citation_style text not null default 'apa', custom_style text
);
create table projects (
  id text primary key, user_id ${uuid},
  parent_id text references projects(id) on delete set null,
  name text not null check (length(trim(name)) between 1 and 200),
  description text check (length(description) <= 5000),
  color text not null default '#a89b85' check (color glob '${COLOR}'),
  archived integer not null default 0,
  created_at ${time}, updated_at ${time}
);
create index projects_parent on projects(parent_id);
create table tags (
  id text primary key, user_id ${uuid},
  path text not null check (length(path) between 1 and 200),
  -- The path without capitals (accents kept), as Postgres compares it: one tag per spelling.
  path_key text not null unique,
  color text check (color glob '${COLOR}'),
  created_at ${time}
);
create table items (
  id text primary key, user_id ${uuid},
  kind text not null check (kind in ('bibliography', 'source', 'note')),
  type text not null check (length(type) between 1 and 60),
  title text not null check (length(trim(title)) between 1 and 1000),
  citekey text unique,
  csl text not null default '{}', metadata text not null default '{}',
  body text check (length(body) <= 500000),
  content_source text not null default 'none' check (content_source in ('none', 'drive_pdf', 'drive_image', 'pasted')),
  drive_file_id text unique, file_name text,
  file_size integer check (file_size >= 0), file_sha256 text,
  page_count integer check (page_count >= 1), has_text_layer integer,
  anchor_item_id text references items(id) on delete set null,
  year integer, date_value text, date_precision text,
  creators_text text not null default '', sort_creator text not null default '',
  revision integer not null default 1,
  deleted_at text, created_at ${time}, updated_at ${time},
  check (kind <> 'note' or (type in ('note', 'matrix', 'canvas') and csl = '{}' and content_source = 'none' and citekey is null)),
  check (anchor_item_id is null or (kind = 'note' and anchor_item_id <> id)),
  check (content_source not in ('drive_pdf', 'drive_image') or drive_file_id is not null),
  check (content_source <> 'drive_image' or kind = 'source'),
  check (content_source <> 'pasted' or (kind = 'source' and body is not null))
);
create index items_created on items(created_at);
create index items_anchor on items(anchor_item_id) where anchor_item_id is not null;
create table note_versions (
  id text primary key, note_id ${uuid} references items(id) on delete cascade, user_id ${uuid},
  title text not null, body text, saved_at ${time}, created_at ${time}
);
create index note_versions_note on note_versions(note_id, created_at);
create table item_pages (
  id integer primary key,
  item_id ${uuid} references items(id) on delete cascade,
  page integer not null check (page >= 1),
  text text not null default '' check (length(text) <= 200000),
  unique (item_id, page)
);
-- The search index of the pages' text. It keeps only the words (without capitals or accents, by
-- the app's own rules: foldText), not a second copy of the text.
create virtual table pages_fts using fts5(
  text, content='', contentless_delete=1,
  tokenize="unicode61 remove_diacritics 0 categories 'L* N* M* Co'"
);
create trigger item_pages_added after insert on item_pages begin
  insert into pages_fts(rowid, text) values (new.id, qipu_fold(new.text));
end;
create trigger item_pages_changed after update of text on item_pages begin
  delete from pages_fts where rowid = old.id;
  insert into pages_fts(rowid, text) values (new.id, qipu_fold(new.text));
end;
create trigger item_pages_removed after delete on item_pages begin
  delete from pages_fts where rowid = old.id;
end;
create table annotations (
  id text primary key, user_id ${uuid},
  item_id ${uuid} references items(id) on delete cascade,
  kind text not null check (kind in ('highlight', 'square', 'circle', 'star', 'ink', 'comment')),
  color integer not null check (color between 1 and 5),
  page integer check (page >= 1), position text, quote text,
  text text check (length(text) <= 20000), locator text check (length(locator) <= 100),
  original_color text check (original_color glob '${COLOR}'),
  pdf_ref text check (length(pdf_ref) <= 100),
  deleted_at text, created_at ${time}, updated_at ${time},
  check (kind <> 'highlight' or (json_extract(quote, '$.exact') is not null and text is not null)),
  check (kind = 'highlight' or (page is not null and position is not null))
);
create index annotations_item on annotations(item_id);
create unique index annotations_pdf_ref on annotations(item_id, pdf_ref) where pdf_ref is not null;
create table item_tags (
  item_id ${uuid} references items(id) on delete cascade,
  tag_id ${uuid} references tags(id) on delete cascade,
  primary key (item_id, tag_id)
);
create index item_tags_tag on item_tags(tag_id);
create table annotation_tags (
  annotation_id ${uuid} references annotations(id) on delete cascade,
  tag_id ${uuid} references tags(id) on delete cascade,
  primary key (annotation_id, tag_id)
);
create index annotation_tags_tag on annotation_tags(tag_id);
create table item_projects (
  item_id ${uuid} references items(id) on delete cascade,
  project_id ${uuid} references projects(id) on delete cascade,
  primary key (item_id, project_id)
);
create index item_projects_project on item_projects(project_id);
create table item_links (
  from_item_id ${uuid} references items(id) on delete cascade,
  to_item_id ${uuid} references items(id) on delete cascade,
  origin text not null default 'manual' check (origin in ('manual', 'text')),
  created_at ${time},
  primary key (from_item_id, to_item_id, origin),
  check (from_item_id <> to_item_id)
);
create index item_links_to on item_links(to_item_id);
create table note_annotations (
  note_id ${uuid} references items(id) on delete cascade,
  annotation_id ${uuid} references annotations(id) on delete cascade,
  primary key (note_id, annotation_id)
);
create index note_annotations_annotation on note_annotations(annotation_id);
create table item_activity (
  user_id ${uuid}, item_id ${uuid} references items(id) on delete cascade, opened_at ${time},
  primary key (user_id, item_id)
);
create index item_activity_item on item_activity(item_id);
create table item_references (
  id text primary key, user_id ${uuid},
  citing_item_id ${uuid} references items(id) on delete cascade,
  cited_item_id text references items(id) on delete cascade,
  page integer not null check (page >= 1),
  confidence text not null check (confidence in ('sure', 'probable')),
  via text not null,
  status text not null default 'auto' check (status in ('auto', 'confirmed', 'rejected')),
  doi text, isbn text, snippet text not null default '' check (length(snippet) <= 1000),
  created_at ${time},
  check (cited_item_id is null or citing_item_id <> cited_item_id),
  check (cited_item_id is not null or doi is not null or isbn is not null)
);
create unique index item_references_pair on item_references(citing_item_id, cited_item_id) where cited_item_id is not null;
create unique index item_references_outside on item_references(citing_item_id, coalesce(doi, ''), coalesce(isbn, '')) where cited_item_id is null;
create index item_references_cited on item_references(cited_item_id);
create table item_reference_checks (
  item_id text primary key references items(id) on delete cascade, user_id ${uuid},
  state text not null check (state in ('done', 'no_text')), checked_at ${time}
);
create table author_matches (
  user_id ${uuid}, name_a text not null, name_b text not null, same integer not null, created_at ${time},
  primary key (user_id, name_a, name_b), check (name_a <> name_b)
);
-- Requests that changed something, with their answer: if the tab holding the database closes before
-- its answer arrives, the request is sent again and must not be done twice (./host.ts).
create table answered (id text primary key, answer text not null, at ${time});
`,
  // What is not in a Drive backup yet: `changes` counts every change, `saved` is the count that the
  // last backup includes, `since` is when the first change after it was made (null: nothing missing).
  `
create table drive_state (id integer primary key check (id = 1), changes integer not null, saved integer not null, since text);
insert into drive_state select 1, 1, 0, case when exists (select 1 from items) then strftime('%Y-%m-%dT%H:%M:%fZ', 'now') end;
`,
  // What changed in this library, to combine it with the same person's other devices (./changes.ts).
  // `sync_device`: this one's name, its clock and the changes of others it has. `sync_rows`: who wrote
  // each record and when; what was deleted for good; which record another turned out to be.
  // `sync_waiting`: what arrived before something it needs.
  `
create table sync_device (id integer primary key check (id = 1), device text not null, clock integer not null, mine integer not null, seen text not null);
create table sync_rows (
  tbl text not null, key text not null, seq integer not null,
  stamps text, has text, text text, gone text, into_key text,
  primary key (tbl, key)
) without rowid;
create index sync_rows_seq on sync_rows(tbl, seq);
create table sync_waiting (row text not null);
`,
];

/** The tables a backup holds (librarySnapshot): a change to one of them has to reach Drive. */
export const BACKED_UP_TABLES = new Set([
  'items', 'annotations', 'tags', 'item_tags', 'annotation_tags', 'projects', 'item_projects', 'item_links', 'note_annotations', 'profiles',
]);

/** What each device finds out by itself when it reads a PDF. */
export const COUNTED_HERE = new Set(['page_count', 'has_text_layer']);

/** Columns stored as JSON text, and as 0/1, whichever table they are in. */
export const JSON_COLUMNS = new Set(['csl', 'metadata', 'position', 'quote', 'palette', 'source_types']);
export const BOOLEAN_COLUMNS = new Set(['archived', 'has_text_layer', 'same']);
export const TIME_COLUMNS = new Set(['created_at', 'updated_at', 'deleted_at', 'saved_at', 'opened_at', 'checked_at']);
/** Ordered as people read names (Postgres does it with the language's own rules). */
export const NAME_COLUMNS = new Set(['tags.path', 'projects.name']);
