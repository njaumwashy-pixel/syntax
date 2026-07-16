/**
 * SYNTAX — work schedule logic.
 *
 * This module is intentionally free of any DOM / browser dependencies so the
 * scheduling rules can be unit tested in isolation. All functions are pure:
 * they never mutate their inputs and always return new values.
 *
 * @module schedule
 */

/** Ordered list of the days of the week used across the app. */
export const DAYS = /** @type {const} */ ([
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
  'sunday',
]);

const MINUTES_IN_DAY = 24 * 60;

/**
 * @typedef {Object} Shift
 * @property {string} id       Unique identifier.
 * @property {string} title    Human readable label (e.g. "Front desk").
 * @property {string} day      One of {@link DAYS}.
 * @property {string} start    Start time as "HH:MM" (24h).
 * @property {string} end      End time as "HH:MM" (24h). May be earlier than
 *                             `start` to denote an overnight shift.
 * @property {string} [notes]  Optional free-form notes.
 */

/**
 * Generate a reasonably unique id. Uses `crypto.randomUUID` when available and
 * falls back to a timestamp + random suffix otherwise (e.g. older runtimes).
 *
 * @returns {string}
 */
export function generateId() {
  const c = typeof globalThis !== 'undefined' ? globalThis.crypto : undefined;
  if (c && typeof c.randomUUID === 'function') {
    return c.randomUUID();
  }
  return `id-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Parse a "HH:MM" string into minutes since midnight.
 *
 * @param {string} value
 * @returns {number} Minutes since midnight (0–1439).
 * @throws {TypeError} If the value is not a valid "HH:MM" time.
 */
export function parseTime(value) {
  if (typeof value !== 'string') {
    throw new TypeError('Time must be a string in "HH:MM" format');
  }
  const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!match) {
    throw new TypeError(`Invalid time: "${value}". Expected "HH:MM"`);
  }
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) {
    throw new TypeError(`Invalid time: "${value}". Hours 0–23, minutes 0–59`);
  }
  return hours * 60 + minutes;
}

/**
 * Format minutes-since-midnight back into a zero-padded "HH:MM" string.
 * Values are wrapped into a single day (so 1440 -> "00:00").
 *
 * @param {number} totalMinutes
 * @returns {string}
 * @throws {TypeError} If the value is not a finite number.
 */
export function formatTime(totalMinutes) {
  if (typeof totalMinutes !== 'number' || !Number.isFinite(totalMinutes)) {
    throw new TypeError('Minutes must be a finite number');
  }
  const wrapped = ((Math.round(totalMinutes) % MINUTES_IN_DAY) + MINUTES_IN_DAY) % MINUTES_IN_DAY;
  const hours = Math.floor(wrapped / 60);
  const minutes = wrapped % 60;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

/**
 * Duration of a shift in minutes. Shifts whose end time is less than or equal
 * to their start time are treated as overnight and wrap past midnight.
 *
 * @param {Pick<Shift, 'start' | 'end'>} shift
 * @returns {number} Duration in minutes (always > 0).
 */
export function shiftDurationMinutes(shift) {
  const start = parseTime(shift.start);
  const end = parseTime(shift.end);
  const diff = end - start;
  return diff > 0 ? diff : diff + MINUTES_IN_DAY;
}

/**
 * Format a minute count as a compact "Hh Mm" string.
 *
 * @param {number} totalMinutes
 * @returns {string} e.g. "8h 30m", "45m", "2h".
 */
export function formatDuration(totalMinutes) {
  if (typeof totalMinutes !== 'number' || !Number.isFinite(totalMinutes)) {
    throw new TypeError('Minutes must be a finite number');
  }
  const rounded = Math.max(0, Math.round(totalMinutes));
  const hours = Math.floor(rounded / 60);
  const minutes = rounded % 60;
  if (hours === 0) return `${minutes}m`;
  if (minutes === 0) return `${hours}h`;
  return `${hours}h ${minutes}m`;
}

/**
 * Validate raw shift input.
 *
 * @param {Partial<Shift>} input
 * @returns {{ valid: boolean, errors: string[] }}
 */
export function validateShift(input) {
  const errors = [];
  if (!input || typeof input !== 'object') {
    return { valid: false, errors: ['Shift data is required'] };
  }

  if (!input.title || String(input.title).trim() === '') {
    errors.push('Title is required');
  }

  if (!DAYS.includes(/** @type {any} */ (input.day))) {
    errors.push('A valid day of the week is required');
  }

  let startOk = false;
  let endOk = false;
  try {
    parseTime(/** @type {string} */ (input.start));
    startOk = true;
  } catch {
    errors.push('Start time must be in "HH:MM" format');
  }
  try {
    parseTime(/** @type {string} */ (input.end));
    endOk = true;
  } catch {
    errors.push('End time must be in "HH:MM" format');
  }

  if (startOk && endOk && parseTime(input.start) === parseTime(input.end)) {
    errors.push('Start and end time cannot be identical');
  }

  return { valid: errors.length === 0, errors };
}

/**
 * Build a normalized {@link Shift} from raw input, assigning an id and trimming
 * text fields.
 *
 * @param {Partial<Shift>} input
 * @returns {Shift}
 * @throws {Error} If the input fails {@link validateShift}.
 */
export function createShift(input) {
  const { valid, errors } = validateShift(input);
  if (!valid) {
    throw new Error(`Invalid shift: ${errors.join(', ')}`);
  }
  /** @type {Shift} */
  const shift = {
    id: input.id ? String(input.id) : generateId(),
    title: String(input.title).trim(),
    day: /** @type {string} */ (input.day),
    start: formatTime(parseTime(/** @type {string} */ (input.start))),
    end: formatTime(parseTime(/** @type {string} */ (input.end))),
  };
  if (input.notes && String(input.notes).trim() !== '') {
    shift.notes = String(input.notes).trim();
  }
  return shift;
}

/**
 * Return a new list with `shift` appended.
 *
 * @param {Shift[]} shifts
 * @param {Shift} shift
 * @returns {Shift[]}
 */
export function addShift(shifts, shift) {
  return [...shifts, shift];
}

/**
 * Return a new list with the shift matching `id` removed.
 *
 * @param {Shift[]} shifts
 * @param {string} id
 * @returns {Shift[]}
 */
export function removeShift(shifts, id) {
  return shifts.filter((s) => s.id !== id);
}

/**
 * Return a new list with the shift matching `id` shallow-merged with `patch`.
 * The `id` field can never be changed via a patch.
 *
 * @param {Shift[]} shifts
 * @param {string} id
 * @param {Partial<Shift>} patch
 * @returns {Shift[]}
 */
export function updateShift(shifts, id, patch) {
  return shifts.map((s) => (s.id === id ? { ...s, ...patch, id: s.id } : s));
}

/**
 * Compare two shifts for stable ordering: by day (week order) then start time.
 *
 * @param {Shift} a
 * @param {Shift} b
 * @returns {number}
 */
export function compareShifts(a, b) {
  const dayDiff = DAYS.indexOf(/** @type {any} */ (a.day)) - DAYS.indexOf(/** @type {any} */ (b.day));
  if (dayDiff !== 0) return dayDiff;
  return parseTime(a.start) - parseTime(b.start);
}

/**
 * All shifts on a given day, sorted by start time.
 *
 * @param {Shift[]} shifts
 * @param {string} day
 * @returns {Shift[]}
 */
export function shiftsForDay(shifts, day) {
  return shifts
    .filter((s) => s.day === day)
    .sort((a, b) => parseTime(a.start) - parseTime(b.start));
}

/**
 * Group shifts by day. Every day in {@link DAYS} is present as a key, mapping to
 * a (possibly empty) array sorted by start time.
 *
 * @param {Shift[]} shifts
 * @returns {Record<string, Shift[]>}
 */
export function groupByDay(shifts) {
  /** @type {Record<string, Shift[]>} */
  const grouped = {};
  for (const day of DAYS) {
    grouped[day] = shiftsForDay(shifts, day);
  }
  return grouped;
}

/**
 * Whether two shifts on the same day overlap in time. Overnight shifts are
 * compared on their in-day portion only. Shifts that merely touch at an
 * endpoint (one ends exactly when the other starts) do not count as overlap.
 *
 * @param {Shift} a
 * @param {Shift} b
 * @returns {boolean}
 */
export function shiftsOverlap(a, b) {
  if (a.day !== b.day) return false;
  const aStart = parseTime(a.start);
  const aEnd = aStart + shiftDurationMinutes(a);
  const bStart = parseTime(b.start);
  const bEnd = bStart + shiftDurationMinutes(b);
  return aStart < bEnd && bStart < aEnd;
}

/**
 * Find every pair of overlapping shifts.
 *
 * @param {Shift[]} shifts
 * @returns {Array<[Shift, Shift]>}
 */
export function detectConflicts(shifts) {
  /** @type {Array<[Shift, Shift]>} */
  const conflicts = [];
  for (let i = 0; i < shifts.length; i += 1) {
    for (let j = i + 1; j < shifts.length; j += 1) {
      if (shiftsOverlap(shifts[i], shifts[j])) {
        conflicts.push([shifts[i], shifts[j]]);
      }
    }
  }
  return conflicts;
}

/**
 * Total scheduled minutes across all provided shifts.
 *
 * @param {Shift[]} shifts
 * @returns {number}
 */
export function totalMinutes(shifts) {
  return shifts.reduce((sum, s) => sum + shiftDurationMinutes(s), 0);
}

/**
 * Total scheduled minutes per day. Every day in {@link DAYS} is present.
 *
 * @param {Shift[]} shifts
 * @returns {Record<string, number>}
 */
export function minutesByDay(shifts) {
  /** @type {Record<string, number>} */
  const totals = {};
  for (const day of DAYS) totals[day] = 0;
  for (const s of shifts) {
    if (Object.prototype.hasOwnProperty.call(totals, s.day)) {
      totals[s.day] += shiftDurationMinutes(s);
    }
  }
  return totals;
}

/**
 * Total scheduled hours across all shifts, rounded to two decimals.
 *
 * @param {Shift[]} shifts
 * @returns {number}
 */
export function totalHours(shifts) {
  return Math.round((totalMinutes(shifts) / 60) * 100) / 100;
}

/**
 * A lightweight summary of a week's schedule, useful for dashboards.
 *
 * @param {Shift[]} shifts
 * @returns {{
 *   shiftCount: number,
 *   totalMinutes: number,
 *   totalHours: number,
 *   busiestDay: string | null,
 *   conflictCount: number,
 * }}
 */
export function weeklySummary(shifts) {
  const byDay = minutesByDay(shifts);
  let busiestDay = null;
  let busiestMinutes = 0;
  for (const day of DAYS) {
    if (byDay[day] > busiestMinutes) {
      busiestMinutes = byDay[day];
      busiestDay = day;
    }
  }
  return {
    shiftCount: shifts.length,
    totalMinutes: totalMinutes(shifts),
    totalHours: totalHours(shifts),
    busiestDay,
    conflictCount: detectConflicts(shifts).length,
  };
}
