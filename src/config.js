/**
 * Supabase project configuration. These are public, client-safe values — the
 * anon key is designed to be shipped in the browser and is protected by
 * Row Level Security policies (see supabase/schema.sql).
 *
 * Fill these in with your project's values from
 * Supabase → Project Settings → API.
 */
export const SUPABASE_URL = 'YOUR_SUPABASE_URL';
export const SUPABASE_ANON_KEY = 'YOUR_SUPABASE_ANON_KEY';

/** True once the placeholders above have been replaced with real values. */
export const isConfigured = () =>
  SUPABASE_URL.startsWith('http') && !SUPABASE_ANON_KEY.startsWith('YOUR_');
