import { createBrowserClient } from "@supabase/ssr";

export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
export const SUPABASE_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";

/** Without Supabase settings the app runs in demo mode and saves to this browser only. */
export const demoMode = !SUPABASE_URL || !SUPABASE_KEY;

export const browserClient = () => createBrowserClient(SUPABASE_URL, SUPABASE_KEY);
