import { describe, it, expect } from 'vitest';
import { createShift } from '../src/schedule.js';
import {
	zonedNow,
	reminderKey,
	dueReminders,
	reminderEmail,
} from '../src/reminders.js';

function shift(overrides = {}) {
	return createShift({
		title: 'Shift',
		day: 'monday',
		start: '09:00',
		end: '17:00',
		...overrides,
	});
}

describe('zonedNow', () => {
	it('reports day/minutes/date in the target timezone', () => {
		// 2024-01-01 08:30 UTC (a Monday).
		const d = new Date('2024-01-01T08:30:00Z');
		const utc = zonedNow(d, 'UTC');
		expect(utc.day).toBe('monday');
		expect(utc.minutes).toBe(8 * 60 + 30);
		expect(utc.dateStr).toBe('2024-01-01');
	});

	it('shifts the wall clock for a non-UTC zone', () => {
		// 08:30 UTC is 11:30 in Nairobi (UTC+3).
		const d = new Date('2024-01-01T08:30:00Z');
		const nbo = zonedNow(d, 'Africa/Nairobi');
		expect(nbo.minutes).toBe(11 * 60 + 30);
		expect(nbo.day).toBe('monday');
	});

	it('rolls over the date and day across a zone boundary', () => {
		// 23:30 UTC Monday is 02:30 Tuesday in Nairobi.
		const d = new Date('2024-01-01T23:30:00Z');
		const nbo = zonedNow(d, 'Africa/Nairobi');
		expect(nbo.day).toBe('tuesday');
		expect(nbo.dateStr).toBe('2024-01-02');
		expect(nbo.minutes).toBe(2 * 60 + 30);
	});
});

describe('reminderKey', () => {
	it('combines date and shift id', () => {
		expect(reminderKey('2024-01-01', 'abc')).toBe('2024-01-01|abc');
	});
});

describe('dueReminders', () => {
	const base = { day: 'monday', dateStr: '2024-01-01', leadMinutes: 30 };

	it('returns a shift starting within the lead window', () => {
		const s = shift({ start: '09:00' });
		const due = dueReminders({ ...base, shifts: [s], minutes: 8 * 60 + 40 }); // 20m before
		expect(due).toHaveLength(1);
		expect(due[0].shift.id).toBe(s.id);
		expect(due[0].minutesUntil).toBe(20);
		expect(due[0].key).toBe(reminderKey('2024-01-01', s.id));
	});

	it('includes a shift starting exactly now and exactly at the lead edge', () => {
		const now = shift({ start: '09:00' });
		const edge = shift({ start: '09:30' });
		const due = dueReminders({ ...base, shifts: [now, edge], minutes: 9 * 60 });
		expect(due.map((d) => d.minutesUntil).sort((a, b) => a - b)).toEqual([0, 30]);
	});

	it('excludes shifts already past their start time', () => {
		const s = shift({ start: '09:00' });
		expect(dueReminders({ ...base, shifts: [s], minutes: 9 * 60 + 1 })).toEqual([]);
	});

	it('excludes shifts beyond the lead window', () => {
		const s = shift({ start: '09:00' });
		expect(dueReminders({ ...base, shifts: [s], minutes: 8 * 60 })).toEqual([]); // 60m before
	});

	it('excludes shifts on other days', () => {
		const s = shift({ day: 'tuesday', start: '09:00' });
		expect(dueReminders({ ...base, shifts: [s], minutes: 8 * 60 + 45 })).toEqual([]);
	});

	it('skips reminders whose key was already sent', () => {
		const s = shift({ start: '09:00' });
		const key = reminderKey('2024-01-01', s.id);
		const due = dueReminders({ ...base, shifts: [s], minutes: 8 * 60 + 50, sentKeys: [key] });
		expect(due).toEqual([]);
	});

	it('accepts sentKeys as a Set', () => {
		const s = shift({ start: '09:00' });
		const sent = new Set([reminderKey('2024-01-01', s.id)]);
		expect(dueReminders({ ...base, shifts: [s], minutes: 8 * 60 + 50, sentKeys: sent })).toEqual([]);
	});

	it('sorts by soonest start first', () => {
		const later = shift({ start: '09:25' });
		const sooner = shift({ start: '09:05' });
		const due = dueReminders({ ...base, shifts: [later, sooner], minutes: 9 * 60 });
		expect(due.map((d) => d.minutesUntil)).toEqual([5, 25]);
	});

	it('returns nothing for a non-positive lead time or invalid day', () => {
		const s = shift({ start: '09:00' });
		expect(dueReminders({ ...base, leadMinutes: 0, shifts: [s], minutes: 9 * 60 })).toEqual([]);
		expect(dueReminders({ ...base, day: 'funday', shifts: [s], minutes: 9 * 60 })).toEqual([]);
	});
});

describe('reminderEmail', () => {
	it('phrases an imminent shift as "now"', () => {
		const s = shift({ title: 'Front desk', start: '09:00' });
		const { subject, text } = reminderEmail({ shift: s, minutesUntil: 0, key: 'k' });
		expect(subject).toContain('starts now');
		expect(subject).toContain('Front desk');
		expect(text).toContain('09:00 – 17:00');
	});

	it('uses singular/plural minutes and includes notes', () => {
		const s = shift({ title: 'Support', start: '09:00', notes: 'Bring badge' });
		expect(reminderEmail({ shift: s, minutesUntil: 1, key: 'k' }).subject).toContain('in 1 minute (');
		const many = reminderEmail({ shift: shift({ start: '09:00' }), minutesUntil: 30, key: 'k' });
		expect(many.subject).toContain('in 30 minutes');
		expect(reminderEmail({ shift: s, minutesUntil: 5, key: 'k' }).text).toContain('Notes: Bring badge');
	});
});
