// Publishable (anon) values only — safe in browser code. Never put the service_role key here.
// Vercel / local: set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY to override.
const FALLBACK_URL = "";
const FALLBACK_KEY = "";

export const SUPABASE_URL: string = (import.meta.env["VITE_SUPABASE_URL"] as string | undefined) || FALLBACK_URL;
export const SUPABASE_KEY: string =
  (import.meta.env["VITE_SUPABASE_PUBLISHABLE_KEY"] as string | undefined) || FALLBACK_KEY;
export const isSupabaseConfigured = Boolean(SUPABASE_URL && SUPABASE_KEY);
