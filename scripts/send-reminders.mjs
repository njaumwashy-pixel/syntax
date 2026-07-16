#!/usr/bin/env node
/**
 * Scheduled reminder sender. Reads the committed schedule, works out which
 * shifts start within the lead window, emails the recipient via Resend, and
 * records what was sent so the same reminder isn't repeated.
 *
 * Env:
 *   RESEND_API_KEY  (required to actually send)
 *   REMINDER_FROM   verified "from" address (default onboarding@resend.dev)
 *   DRY_RUN         if "true", log instead of sending
 *
 * Run from the repo root: `node scripts/send-reminders.mjs`
 */
import { readFile, writeFile } from 'node:fs/promises';
import { zonedNow, dueReminders, reminderEmail } from '../src/reminders.js';

const SCHEDULE_PATH = new URL('../data/schedule.json', import.meta.url);
const SENT_LOG_PATH = new URL('../data/sent-log.json', import.meta.url);

async function readJson(path, fallback) {
  try {
    return JSON.parse(await readFile(path, 'utf8'));
  } catch {
    return fallback;
  }
}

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
    const body = await res.text();
    throw new Error(`Resend API ${res.status}: ${body}`);
  }
  return res.json();
}

async function main() {
  const config = await readJson(SCHEDULE_PATH, null);
  if (!config) {
    console.error('No data/schedule.json found — nothing to do.');
    return;
  }

  const { email, timezone = 'UTC', leadMinutes = 30, shifts = [] } = config;
  if (!email) {
    console.log('No recipient email configured in data/schedule.json — skipping.');
    return;
  }

  const now = new Date();
  const { day, minutes, dateStr } = zonedNow(now, timezone);

  const sentLog = await readJson(SENT_LOG_PATH, {});
  const sentKeys = Object.keys(sentLog);

  const due = dueReminders({ shifts, day, minutes, dateStr, leadMinutes, sentKeys });
  console.log(`[${dateStr} ${day} ${minutes}m ${timezone}] ${due.length} reminder(s) due.`);
  if (due.length === 0) {
    await pruneLog(sentLog, dateStr);
    return;
  }

  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.REMINDER_FROM || 'SYNTAX <onboarding@resend.dev>';
  const dryRun = process.env.DRY_RUN === 'true';

  if (!apiKey && !dryRun) {
    throw new Error('RESEND_API_KEY is not set. Add it as a repo secret.');
  }

  for (const reminder of due) {
    const { subject, text } = reminderEmail(reminder);
    if (dryRun) {
      console.log(`DRY_RUN would email ${email}: ${subject}`);
    } else {
      await sendEmail({ apiKey, from, to: email, subject, text });
      console.log(`Sent to ${email}: ${subject}`);
    }
    sentLog[reminder.key] = new Date().toISOString();
  }

  await pruneLog(sentLog, dateStr);
}

/** Keep only entries for the current date so the log doesn't grow forever. */
async function pruneLog(sentLog, dateStr) {
  const pruned = {};
  for (const [key, value] of Object.entries(sentLog)) {
    if (key.startsWith(`${dateStr}|`)) pruned[key] = value;
  }
  await writeFile(SENT_LOG_PATH, `${JSON.stringify(pruned, null, 2)}\n`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
