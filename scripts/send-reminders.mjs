#!/usr/bin/env node
/**
 * Scheduled reminder sender (per-user, Supabase-backed). For every user with a
 * recipient email, finds shifts starting within their lead window, emails them
 * via Resend, and records what was sent in `sent_reminders` so the same
 * reminder isn't repeated.
 *
 * Env:
 *   SUPABASE_URL          (required)
 *   SUPABASE_SERVICE_KEY  (required — service role key, bypasses RLS)
 *   RESEND_API_KEY        (required unless DRY_RUN)
 *   REMINDER_FROM         verified "from" address (default onboarding@resend.dev)
 *   DRY_RUN               if "true", log instead of sending
 *
 * Run from the repo root: `node scripts/send-reminders.mjs`
 */
import { createClient } from '@supabase/supabase-js';
import { zonedNow, dueReminders, reminderEmail } from '../src/reminders.js';

async function sendEmail({ apiKey, from, to, subject, text }) {
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ from, to, subject, text }),
  });
  if (!res.ok) {
    throw new Error(`Resend API ${res.status}: ${await res.text()}`);
  }
  return res.json();
}

async function main() {
  const url = process.env.SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_KEY;
  if (!url || !serviceKey) {
    throw new Error('SUPABASE_URL and SUPABASE_SERVICE_KEY are required.');
  }

  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.REMINDER_FROM || 'SYNTAX <onboarding@resend.dev>';
  const dryRun = process.env.DRY_RUN === 'true';
  if (!apiKey && !dryRun) {
    throw new Error('RESEND_API_KEY is not set. Add it as a repo secret.');
  }

  const supabase = createClient(url, serviceKey, { auth: { persistSession: false } });
  const now = new Date();

  const { data: users, error: usersErr } = await supabase
    .from('reminder_settings')
    .select('user_id, email, timezone, lead_minutes')
    .neq('email', '');
  if (usersErr) throw usersErr;

  let sentCount = 0;
  for (const user of users ?? []) {
    const { day, minutes, dateStr } = zonedNow(now, user.timezone || 'UTC');

    const { data: rows, error: shiftsErr } = await supabase
      .from('shifts')
      .select('id, title, day, start_time, end_time, notes')
      .eq('user_id', user.user_id);
    if (shiftsErr) throw shiftsErr;

    const shifts = (rows ?? []).map((r) => ({
      id: r.id,
      title: r.title,
      day: r.day,
      start: r.start_time,
      end: r.end_time,
      notes: r.notes ?? '',
    }));

    const candidates = dueReminders({
      shifts,
      day,
      minutes,
      dateStr,
      leadMinutes: user.lead_minutes || 30,
    });
    if (candidates.length === 0) continue;

    // Filter out reminders already recorded as sent.
    const keys = candidates.map((c) => c.key);
    const { data: already, error: sentErr } = await supabase
      .from('sent_reminders')
      .select('key')
      .in('key', keys);
    if (sentErr) throw sentErr;
    const sent = new Set((already ?? []).map((r) => r.key));

    for (const reminder of candidates) {
      if (sent.has(reminder.key)) continue;
      const { subject, text } = reminderEmail(reminder);
      if (dryRun) {
        console.log(`DRY_RUN would email ${user.email}: ${subject}`);
      } else {
        await sendEmail({ apiKey, from, to: user.email, subject, text });
        await supabase.from('sent_reminders').insert({ key: reminder.key });
        console.log(`Sent to ${user.email}: ${subject}`);
      }
      sentCount += 1;
    }
  }

  console.log(`Done. ${sentCount} reminder(s) processed for ${users?.length ?? 0} user(s).`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
