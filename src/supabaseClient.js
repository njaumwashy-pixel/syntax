/**
 * Shared Supabase browser client. Loaded from a CDN so the app stays a
 * build-free static site.
 *
 * @module supabaseClient
 */
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { SUPABASE_URL, SUPABASE_ANON_KEY, isConfigured } from './config.js';

// Fall back to a syntactically valid placeholder when the project isn't
// configured yet, so importing this module never throws. The UI checks
// `isConfigured()` before making any calls.
const url = isConfigured() ? SUPABASE_URL : 'https://placeholder.supabase.co';
const key = isConfigured() ? SUPABASE_ANON_KEY : 'placeholder-anon-key';

/** @type {import('https://esm.sh/@supabase/supabase-js@2').SupabaseClient} */
export const supabase = createClient(url, key, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
  },
});
