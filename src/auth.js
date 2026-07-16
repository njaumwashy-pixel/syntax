/**
 * Thin authentication helpers over Supabase Auth. Kept small so the UI files
 * don't touch the SDK directly.
 *
 * @module auth
 */
import { supabase } from './supabaseClient.js';

/**
 * Register a new account with email + password.
 * @param {string} email
 * @param {string} password
 * @returns {Promise<import('https://esm.sh/@supabase/supabase-js@2').AuthResponse['data']>}
 */
export async function signUp(email, password) {
  const { data, error } = await supabase.auth.signUp({ email, password });
  if (error) throw error;
  return data;
}

/**
 * Sign in an existing user.
 * @param {string} email
 * @param {string} password
 */
export async function signIn(email, password) {
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw error;
  return data;
}

/** Sign the current user out. */
export async function signOut() {
  const { error } = await supabase.auth.signOut();
  if (error) throw error;
}

/**
 * Get the currently signed-in user, or `null`.
 * @returns {Promise<import('https://esm.sh/@supabase/supabase-js@2').User | null>}
 */
export async function getUser() {
  const { data } = await supabase.auth.getUser();
  return data.user ?? null;
}

/**
 * Redirect to the login page if there is no active session.
 * @param {string} [loginUrl]
 * @returns {Promise<import('https://esm.sh/@supabase/supabase-js@2').User | null>}
 */
export async function requireAuth(loginUrl = 'login.html') {
  const user = await getUser();
  if (!user) {
    window.location.replace(loginUrl);
    return null;
  }
  return user;
}
