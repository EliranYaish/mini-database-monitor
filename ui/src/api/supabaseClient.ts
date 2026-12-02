import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const configError =
  !url || !anonKey
    ? 'Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY. Copy ui/.env.example to ui/.env.local and fill it in.'
    : null;

// The tables and functions live in the `monitoring` schema.
export const supabase = createClient(url ?? 'http://localhost', anonKey ?? 'missing', {
  db: { schema: 'monitoring' },
});
