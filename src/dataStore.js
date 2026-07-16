/**
 * Supabase-backed persistence for shifts and reminder settings. Rows are scoped
 * to the signed-in user by Row Level Security (see supabase/schema.sql).
 *
 * DB columns use `start_time`/`end_time`; the app model uses `start`/`end`, so
 * this module maps between the two.
 *
 * @module dataStore
 */
import { supabase } from './supabaseClient.js';

/** @param {any} row @returns {import('./schedule.js').Shift} */
function rowToShift(row) {
  return {
    id: row.id,
    title: row.title,
    day: row.day,
    start: row.start_time,
    end: row.end_time,
    notes: row.notes ?? '',
  };
}

/**
 * Load all shifts for the current user, oldest first.
 * @returns {Promise<import('./schedule.js').Shift[]>}
 */
export async function fetchShifts() {
  const { data, error } = await supabase
    .from('shifts')
    .select('*')
    .order('created_at', { ascending: true });
  if (error) throw error;
  return (data ?? []).map(rowToShift);
}

/**
 * Insert a shift for the current user. Returns the stored shift (with its
 * database id).
 * @param {import('./schedule.js').Shift} shift
 * @returns {Promise<import('./schedule.js').Shift>}
 */
export async function insertShift(shift) {
  const { data: userData } = await supabase.auth.getUser();
  const userId = userData.user?.id;
  if (!userId) throw new Error('Not signed in');

  const { data, error } = await supabase
    .from('shifts')
    .insert({
      user_id: userId,
      title: shift.title,
      day: shift.day,
      start_time: shift.start,
      end_time: shift.end,
      notes: shift.notes ?? '',
    })
    .select()
    .single();
  if (error) throw error;
  return rowToShift(data);
}

/**
 * Delete one of the current user's shifts.
 * @param {string} id
 * @returns {Promise<void>}
 */
export async function deleteShift(id) {
  const { error } = await supabase.from('shifts').delete().eq('id', id);
  if (error) throw error;
}

/**
 * Load the current user's reminder settings, or sensible defaults.
 * @returns {Promise<{ email: string, timezone: string, leadMinutes: number }>}
 */
export async function fetchSettings() {
  const { data, error } = await supabase
    .from('reminder_settings')
    .select('*')
    .maybeSingle();
  if (error) throw error;
  if (!data) return { email: '', timezone: 'Africa/Nairobi', leadMinutes: 30 };
  return { email: data.email, timezone: data.timezone, leadMinutes: data.lead_minutes };
}

/**
 * Create or update the current user's reminder settings.
 * @param {{ email: string, timezone: string, leadMinutes: number }} settings
 * @returns {Promise<void>}
 */
export async function upsertSettings(settings) {
  const { data: userData } = await supabase.auth.getUser();
  const userId = userData.user?.id;
  if (!userId) throw new Error('Not signed in');

  const { error } = await supabase.from('reminder_settings').upsert({
    user_id: userId,
    email: settings.email,
    timezone: settings.timezone,
    lead_minutes: settings.leadMinutes,
    updated_at: new Date().toISOString(),
  });
  if (error) throw error;
}
