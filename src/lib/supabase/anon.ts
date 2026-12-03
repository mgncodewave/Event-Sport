import "server-only";
import { createClient } from "@supabase/supabase-js";
import { publicEnv } from "@/lib/env";
import type { Database } from "./database.types";

/**
 * Anonymous client for the public site: no cookies, no session, nothing tied to a visitor, so what it reads can be
 * shared and cached. It only ever sees what the `anon` role may read (RLS: published events and their children).
 *
 * No automatic retry and a short timeout: the client retries a failed read three times (1 s, 2 s, 4 s), which would
 * hold a visitor on a blank page for 7 s before the "catalogue indisponible" message when the database is down.
 * The pages answer faster and offer a retry link instead.
 */
export function createSupabaseAnonClient() {
  const env = publicEnv();
  return createClient<Database>(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    db: { retry: false, timeout: 8000 },
  });
}
