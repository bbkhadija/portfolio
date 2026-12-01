import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { SUPABASE_KEY, SUPABASE_URL, isSupabaseConfigured } from "./supabase-config";

let client: SupabaseClient | null = null;

/** Returns the shared Supabase client, or null while the project is not connected yet. */
export function getSupabase(): SupabaseClient | null {
  if (!isSupabaseConfigured) return null;
  if (typeof window === "undefined") {
    // Server render: a fresh, session-less client per call (anon reads only).
    return createClient(SUPABASE_URL, SUPABASE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  client ??= createClient(SUPABASE_URL, SUPABASE_KEY);
  return client;
}

export function requireSupabase(): SupabaseClient {
  const sb = getSupabase();
  if (!sb) throw new Error("Supabase n'est pas encore connecté.");
  return sb;
}

export { isSupabaseConfigured };
