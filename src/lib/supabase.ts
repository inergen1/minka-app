import { createBrowserClient } from "@supabase/ssr";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

/** null when the Supabase env vars are not set: the app then runs local-only (no sign-in, no sync). */
export const supabase = url && key ? createBrowserClient(url, key) : null;

export type SupaUser = { id: string; email: string | undefined };
