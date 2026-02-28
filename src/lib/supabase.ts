import { createClient } from "@supabase/supabase-js";

// Ensure we have URL and keys, but don't crash the build if they are missing locally (dev environment resilience).
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "https://placeholder-url.supabase.co";
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "placeholder-key";

export const supabase = createClient(supabaseUrl, supabaseAnonKey);
