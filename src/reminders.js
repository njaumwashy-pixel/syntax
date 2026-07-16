/**
 * Reminder scheduling logic — pure, no I/O. Given a set of shifts, the current
 * time (in a target timezone) and a lead time, work out which shifts are due
 * for an email reminder and hasn't been sent yet.
 *
 * @module reminders
 */
import { DAYS, parseTime } from './schedule.js';

/**
 * Break a `Date` down into the day-of-week, minutes-since-midnight and calendar
 * date *as observed in a given IANA timezone*. Uses `Intl` so no timezone data
 * ships with the app.
 *
 * @param {Date} date
 * @param {string} timeZone  IANA zone, e.g. "Africa/Nairobi".
 * @returns {{ day: string, minutes: number, dateStr: string }}
 *   `day` is one of {@link DAYS}; `dateStr` is "YYYY-MM-DD" in that zone.
 */
export function zonedNow(date, timeZone) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    weekday: 'long',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(date);

  /** @type {Record<string, string>} */
  const map = {};
  for (const p of parts) map[p.type] = p.value;

  const day = map.weekday.toLowerCase();
  let hour = Number(map.hour);
  // Intl can emit "24" for midnight in hour12:false mode on some engines.
  if (hour === 24) hour = 0;
  const minutes = hour * 60 + Number(map.minute);
  const dateStr = `${map.year}-${map.month}-${map.day}`;

  return { day, minutes, dateStr };
}

/**
 * Stable per-day key identifying a single reminder, used to avoid sending the
 * same reminder twice.
 *
 * @param {string} dateStr  "YYYY-MM-DD".
 * @param {string} shiftId
 * @returns {string}
 */
export function reminderKey(dateStr, shiftId) {
  return `${dateStr}|${shiftId}`;
}

/**
 * @typedef {Object} DueReminder
 * @property {import('./schedule.js').Shift} shift
 * @property {number} minutesUntil  Whole minutes until the shift starts.
 * @property {string} key           {@link reminderKey} for de-duplication.
 */

/**
 * Determine which shifts should trigger a reminder right now.
 *
 * A shift is due when it falls on the current day and its start time is between
 * now and `now + leadMinutes` (inclusive), and a reminder for it hasn't already
 * been recorded in `sentKeys`.
 *
 * @param {Object} args
 * @param {import('./schedule.js').Shift[]} args.shifts
 * @param {string} args.day          Current day of week (see {@link DAYS}).
 * @param {number} args.minutes      Current minutes since midnight.
 * @param {string} args.dateStr      Current date "YYYY-MM-DD".
 * @param {number} args.leadMinutes  How far ahead to remind (> 0).
 * @param {Iterable<string>} [args.sentKeys]  Already-sent reminder keys.
 * @returns {DueReminder[]} Sorted by soonest start first.
 */
export function dueReminders({ shifts, day, minutes, dateStr, leadMinutes, sentKeys = [] }) {
  if (!DAYS.includes(/** @type {any} */ (day))) return [];
  if (typeof leadMinutes !== 'number' || leadMinutes <= 0) return [];
  const sent = sentKeys instanceof Set ? sentKeys : new Set(sentKeys);

  return shifts
    .filter((s) => s.day === day)
    .map((s) => ({ shift: s, minutesUntil: parseTime(s.start) - minutes }))
    .filter(({ minutesUntil }) => minutesUntil >= 0 && minutesUntil <= leadMinutes)
    .map(({ shift, minutesUntil }) => ({
      shift,
      minutesUntil,
      key: reminderKey(dateStr, shift.id),
    }))
    .filter(({ key }) => !sent.has(key))
    .sort((a, b) => a.minutesUntil - b.minutesUntil);
}

/**
 * Build the subject + plain-text body for a reminder email.
 *
 * @param {DueReminder} due
 * @returns {{ subject: string, text: string }}
 */
export function reminderEmail(due) {
  const { shift, minutesUntil } = due;
  const when =
    minutesUntil === 0
      ? 'now'
      : `in ${minutesUntil} minute${minutesUntil === 1 ? '' : 's'}`;
  const subject = `Reminder: "${shift.title}" starts ${when} (${shift.start})`;
  const lines = [
    `Your shift "${shift.title}" starts ${when}.`,
    '',
    `Day:   ${shift.day}`,
    `Time:  ${shift.start} – ${shift.end}`,
  ];
  if (shift.notes) lines.push(`Notes: ${shift.notes}`);
  lines.push('', '— SYNTAX Work Schedule');
  return { subject, text: lines.join('\n') };
}
