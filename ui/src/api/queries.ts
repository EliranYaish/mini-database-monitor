import { configError, supabase } from './supabaseClient';
import type { SeriesPoint } from '../types/seriesPoint';
import type { TopQuery } from '../types/topQuery';

function failIfMisconfigured() {
  if (configError) throw new Error(configError);
}

export async function fetchTopQueries(windowMinutes: number): Promise<TopQuery[]> {
  failIfMisconfigured();
  const { data, error } = await supabase.rpc('top_queries', { window_minutes: windowMinutes });
  if (error) throw new Error(error.message);
  return (data ?? []) as TopQuery[];
}

export async function fetchSeries(queryid: string, windowMinutes: number): Promise<SeriesPoint[]> {
  failIfMisconfigured();
  const { data, error } = await supabase.rpc('query_series', {
    p_queryid: queryid,
    window_minutes: windowMinutes,
  });
  if (error) throw new Error(error.message);
  return (data ?? []) as SeriesPoint[];
}
