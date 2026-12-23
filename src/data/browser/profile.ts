// The settings kept with the library. The first time, they start from the ones in Supabase: the Qipu
// folder in Drive, the colors, the citation style. Which folder it is also goes back there when it
// changes: without it, a browser that lost its library could not find the backups to restore.

import type { EngineRequest, Row } from './protocol';

/** The five highlight colors a new library starts with (migration 009). */
export const DEFAULT_PALETTE = ['#F0E442', '#E5484D', '#56B4E9', '#009E73', '#8E6BD8'].map((color) => ({ color, name: null }));

const COLUMNS = 'id, email, full_name, avatar_url, locale, palette, source_types, drive_folder_id, drive_folder_name, citation_style, custom_style';

interface ProfileSource {
  from: (table: 'profiles') => {
    select: (columns: typeof COLUMNS) => {
      eq: (column: 'id', value: string) => { single: () => PromiseLike<{ data: Row | null; error: { message: string } | null }> };
    };
  };
}

export async function firstProfile(supabase: ProfileSource, userId: string): Promise<Row> {
  const { data, error } = await supabase.from('profiles').select(COLUMNS).eq('id', userId).single();
  if (error || !data) throw new Error(`Could not load your settings: ${error?.message ?? 'not found'}`);
  return data;
}

/** What a request changes of the settings that Supabase also keeps (null: nothing). They say nothing of the research. */
export function settingsForAccount(request: EngineRequest): { drive_folder_id?: string; drive_folder_name?: string } | null {
  if (request.type !== 'table' || request.table !== 'profiles' || request.op !== 'update') return null;
  const row = request.rows?.[0] ?? {};
  return row.drive_folder_id ? { drive_folder_id: row.drive_folder_id as string, drive_folder_name: row.drive_folder_name as string } : null;
}
