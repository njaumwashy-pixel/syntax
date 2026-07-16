import { describe, it, expect } from 'vitest';
import {
	DAYS,
	generateId,
	parseTime,
	formatTime,
	shiftDurationMinutes,
	formatDuration,
	validateShift,
	createShift,
	addShift,
	removeShift,
	updateShift,
	compareShifts,
	shiftsForDay,
	groupByDay,
	shiftsOverlap,
	detectConflicts,
	totalMinutes,
	minutesByDay,
	totalHours,
	weeklySummary,
} from '../src/schedule.js';

/** Convenience factory for tests. */
function shift(overrides = {}) {
	return createShift({
		title: 'Shift',
		day: 'monday',
		start: '09:00',
		end: '17:00',
		...overrides,
	});
}

describe('DAYS', () => {
	it('lists the seven days starting on Monday', () => {
		expect(DAYS).toEqual([
			'monday',
			'tuesday',
			'wednesday',
			'thursday',
			'friday',
			'saturday',
			'sunday',
		]);
	});
});

describe('generateId', () => {
	it('returns a non-empty string', () => {
		expect(typeof generateId()).toBe('string');
		expect(generateId().length).toBeGreaterThan(0);
	});

	it('returns distinct ids on successive calls', () => {
		const ids = new Set(Array.from({ length: 100 }, () => generateId()));
		expect(ids.size).toBe(100);
	});
});

describe('parseTime', () => {
	it('converts "HH:MM" to minutes since midnight', () => {
		expect(parseTime('00:00')).toBe(0);
		expect(parseTime('09:30')).toBe(570);
		expect(parseTime('23:59')).toBe(1439);
	});

	it('trims surrounding whitespace', () => {
		expect(parseTime('  08:15 ')).toBe(495);
	});

	it('accepts a single-digit hour', () => {
		expect(parseTime('9:05')).toBe(545);
	});

	it.each([
		['not a time'],
		['24:00'],
		['12:60'],
		['12'],
		['12:5'],
		['-1:00'],
		[''],
	])('throws on invalid input %s', (value) => {
		expect(() => parseTime(value)).toThrow(TypeError);
	});

	it('throws when given a non-string', () => {
		// @ts-expect-error testing runtime guard
		expect(() => parseTime(930)).toThrow(TypeError);
	});
});

describe('formatTime', () => {
	it('zero-pads hours and minutes', () => {
		expect(formatTime(0)).toBe('00:00');
		expect(formatTime(570)).toBe('09:30');
		expect(formatTime(1439)).toBe('23:59');
	});

	it('wraps values beyond a day', () => {
		expect(formatTime(1440)).toBe('00:00');
		expect(formatTime(1500)).toBe('01:00');
	});

	it('wraps negative values', () => {
		expect(formatTime(-60)).toBe('23:00');
	});

	it('rounds fractional minutes', () => {
		expect(formatTime(59.6)).toBe('01:00');
	});

	it('is the inverse of parseTime for valid times', () => {
		for (const t of ['00:00', '07:45', '13:37', '23:59']) {
			expect(formatTime(parseTime(t))).toBe(t);
		}
	});

	it('throws on non-finite input', () => {
		expect(() => formatTime(Number.NaN)).toThrow(TypeError);
		expect(() => formatTime(Infinity)).toThrow(TypeError);
	});
});

describe('shiftDurationMinutes', () => {
	it('computes a same-day duration', () => {
		expect(shiftDurationMinutes({ start: '09:00', end: '17:00' })).toBe(480);
	});

	it('handles overnight shifts that wrap past midnight', () => {
		expect(shiftDurationMinutes({ start: '22:00', end: '06:00' })).toBe(480);
	});

	it('treats an equal start and end as a full 24 hours', () => {
		expect(shiftDurationMinutes({ start: '08:00', end: '08:00' })).toBe(1440);
	});
});

describe('formatDuration', () => {
	it('formats hours and minutes', () => {
		expect(formatDuration(510)).toBe('8h 30m');
	});

	it('omits minutes when zero', () => {
		expect(formatDuration(120)).toBe('2h');
	});

	it('omits hours when under an hour', () => {
		expect(formatDuration(45)).toBe('45m');
	});

	it('clamps negatives to zero minutes', () => {
		expect(formatDuration(-10)).toBe('0m');
	});

	it('throws on non-finite input', () => {
		expect(() => formatDuration(Number.NaN)).toThrow(TypeError);
	});
});

describe('validateShift', () => {
	it('accepts a well-formed shift', () => {
		expect(validateShift({ title: 'A', day: 'monday', start: '09:00', end: '17:00' })).toEqual({
			valid: true,
			errors: [],
		});
	});

	it('requires a title', () => {
		const result = validateShift({ title: '   ', day: 'monday', start: '09:00', end: '17:00' });
		expect(result.valid).toBe(false);
		expect(result.errors).toContain('Title is required');
	});

	it('requires a valid day', () => {
		const result = validateShift({ title: 'A', day: 'funday', start: '09:00', end: '17:00' });
		expect(result.valid).toBe(false);
		expect(result.errors).toContain('A valid day of the week is required');
	});

	it('flags malformed times', () => {
		const result = validateShift({ title: 'A', day: 'monday', start: '9', end: 'noon' });
		expect(result.valid).toBe(false);
		expect(result.errors).toContain('Start time must be in "HH:MM" format');
		expect(result.errors).toContain('End time must be in "HH:MM" format');
	});

	it('rejects identical start and end times', () => {
		const result = validateShift({ title: 'A', day: 'monday', start: '09:00', end: '09:00' });
		expect(result.valid).toBe(false);
		expect(result.errors).toContain('Start and end time cannot be identical');
	});

	it('reports multiple errors at once', () => {
		const result = validateShift({ title: '', day: 'x', start: 'y', end: 'z' });
		expect(result.errors.length).toBeGreaterThanOrEqual(3);
	});

	it('handles a missing / non-object input', () => {
		expect(validateShift(undefined)).toEqual({ valid: false, errors: ['Shift data is required'] });
		expect(validateShift(null).valid).toBe(false);
	});
});

describe('createShift', () => {
	it('normalizes fields and assigns an id', () => {
		const s = createShift({ title: '  Front desk ', day: 'monday', start: '9:00', end: '17:05' });
		expect(s.title).toBe('Front desk');
		expect(s.start).toBe('09:00');
		expect(s.end).toBe('17:05');
		expect(typeof s.id).toBe('string');
		expect(s.id.length).toBeGreaterThan(0);
	});

	it('keeps a provided id', () => {
		expect(createShift({ id: 'abc', title: 'A', day: 'monday', start: '09:00', end: '10:00' }).id).toBe('abc');
	});

	it('includes trimmed notes when present', () => {
		expect(createShift({ title: 'A', day: 'monday', start: '09:00', end: '10:00', notes: '  hi ' }).notes).toBe('hi');
	});

	it('omits blank notes', () => {
		expect(createShift({ title: 'A', day: 'monday', start: '09:00', end: '10:00', notes: '   ' })).not.toHaveProperty('notes');
	});

	it('throws with a descriptive message on invalid input', () => {
		expect(() => createShift({ title: '', day: 'monday', start: '09:00', end: '10:00' })).toThrow(/Invalid shift/);
	});
});

describe('addShift / removeShift / updateShift', () => {
	it('addShift appends without mutating the original', () => {
		const a = shift({ title: 'A' });
		const list = [a];
		const b = shift({ title: 'B' });
		const next = addShift(list, b);
		expect(next).toHaveLength(2);
		expect(list).toHaveLength(1);
		expect(next[1]).toBe(b);
	});

	it('removeShift removes only the matching id', () => {
		const a = shift();
		const b = shift();
		const next = removeShift([a, b], a.id);
		expect(next).toEqual([b]);
	});

	it('removeShift is a no-op for an unknown id', () => {
		const a = shift();
		expect(removeShift([a], 'nope')).toEqual([a]);
	});

	it('updateShift merges a patch but preserves the id', () => {
		const a = shift({ title: 'A' });
		const [updated] = updateShift([a], a.id, { title: 'B', id: 'hacked' });
		expect(updated.title).toBe('B');
		expect(updated.id).toBe(a.id);
	});

	it('updateShift leaves non-matching shifts untouched', () => {
		const a = shift({ title: 'A' });
		const b = shift({ title: 'B' });
		const result = updateShift([a, b], a.id, { title: 'Z' });
		expect(result[1]).toBe(b);
	});
});

describe('compareShifts / shiftsForDay / groupByDay', () => {
	it('compareShifts orders by day then start time', () => {
		const mon = shift({ day: 'monday', start: '10:00', end: '11:00' });
		const tue = shift({ day: 'tuesday', start: '08:00', end: '09:00' });
		const monEarly = shift({ day: 'monday', start: '08:00', end: '09:00' });
		expect(compareShifts(mon, tue)).toBeLessThan(0);
		expect(compareShifts(mon, monEarly)).toBeGreaterThan(0);
		expect(compareShifts(monEarly, monEarly)).toBe(0);
	});

	it('shiftsForDay filters and sorts by start', () => {
		const late = shift({ day: 'monday', start: '15:00', end: '16:00' });
		const early = shift({ day: 'monday', start: '08:00', end: '09:00' });
		const other = shift({ day: 'tuesday', start: '08:00', end: '09:00' });
		expect(shiftsForDay([late, early, other], 'monday')).toEqual([early, late]);
	});

	it('groupByDay returns every day as a key', () => {
		const grouped = groupByDay([shift({ day: 'friday' })]);
		expect(Object.keys(grouped)).toEqual([...DAYS]);
		expect(grouped.friday).toHaveLength(1);
		expect(grouped.monday).toEqual([]);
	});
});

describe('shiftsOverlap / detectConflicts', () => {
	it('detects overlapping shifts on the same day', () => {
		const a = shift({ day: 'monday', start: '09:00', end: '12:00' });
		const b = shift({ day: 'monday', start: '11:00', end: '13:00' });
		expect(shiftsOverlap(a, b)).toBe(true);
	});

	it('does not flag adjacent shifts that only touch endpoints', () => {
		const a = shift({ day: 'monday', start: '09:00', end: '12:00' });
		const b = shift({ day: 'monday', start: '12:00', end: '13:00' });
		expect(shiftsOverlap(a, b)).toBe(false);
	});

	it('does not flag shifts on different days', () => {
		const a = shift({ day: 'monday', start: '09:00', end: '12:00' });
		const b = shift({ day: 'tuesday', start: '09:00', end: '12:00' });
		expect(shiftsOverlap(a, b)).toBe(false);
	});

	it('accounts for overnight shifts in overlap', () => {
		const a = shift({ day: 'monday', start: '22:00', end: '06:00' });
		const b = shift({ day: 'monday', start: '23:00', end: '23:30' });
		expect(shiftsOverlap(a, b)).toBe(true);
	});

	it('detectConflicts returns each overlapping pair once', () => {
		const a = shift({ day: 'monday', start: '09:00', end: '12:00' });
		const b = shift({ day: 'monday', start: '11:00', end: '13:00' });
		const c = shift({ day: 'monday', start: '14:00', end: '15:00' });
		const conflicts = detectConflicts([a, b, c]);
		expect(conflicts).toHaveLength(1);
		expect(conflicts[0]).toEqual([a, b]);
	});

	it('detectConflicts returns an empty array when there are none', () => {
		expect(detectConflicts([shift()])).toEqual([]);
		expect(detectConflicts([])).toEqual([]);
	});
});

describe('totals', () => {
	it('totalMinutes sums all durations', () => {
		const list = [
			shift({ start: '09:00', end: '17:00' }),
			shift({ start: '18:00', end: '20:00' }),
		];
		expect(totalMinutes(list)).toBe(480 + 120);
	});

	it('totalMinutes of an empty list is zero', () => {
		expect(totalMinutes([])).toBe(0);
	});

	it('minutesByDay buckets durations per day', () => {
		const list = [
			shift({ day: 'monday', start: '09:00', end: '11:00' }),
			shift({ day: 'monday', start: '13:00', end: '14:00' }),
			shift({ day: 'friday', start: '09:00', end: '17:00' }),
		];
		const byDay = minutesByDay(list);
		expect(byDay.monday).toBe(180);
		expect(byDay.friday).toBe(480);
		expect(byDay.sunday).toBe(0);
		expect(Object.keys(byDay)).toEqual([...DAYS]);
	});

	it('totalHours rounds to two decimals', () => {
		const list = [shift({ start: '09:00', end: '09:45' })];
		expect(totalHours(list)).toBe(0.75);
	});
});

describe('weeklySummary', () => {
	it('summarizes counts, hours, busiest day and conflicts', () => {
		const list = [
			shift({ day: 'monday', start: '09:00', end: '17:00' }),
			shift({ day: 'monday', start: '16:00', end: '18:00' }),
			shift({ day: 'tuesday', start: '09:00', end: '10:00' }),
		];
		const summary = weeklySummary(list);
		expect(summary.shiftCount).toBe(3);
		expect(summary.totalMinutes).toBe(480 + 120 + 60);
		expect(summary.totalHours).toBe(11);
		expect(summary.busiestDay).toBe('monday');
		expect(summary.conflictCount).toBe(1);
	});

	it('reports a null busiest day for an empty schedule', () => {
		expect(weeklySummary([])).toEqual({
			shiftCount: 0,
			totalMinutes: 0,
			totalHours: 0,
			busiestDay: null,
			conflictCount: 0,
		});
	});
});
