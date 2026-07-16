import { describe, it, expect, beforeEach } from 'vitest';
import { STORAGE_KEY, loadShifts, saveShifts, clearShifts } from '../src/storage.js';

/** Minimal in-memory Storage-compatible backend for tests. */
function createMemoryStorage() {
	const map = new Map();
	return {
		getItem: (key) => (map.has(key) ? map.get(key) : null),
		setItem: (key, value) => {
			map.set(key, String(value));
		},
		removeItem: (key) => {
			map.delete(key);
		},
		get size() {
			return map.size;
		},
	};
}

/** A backend whose writes always throw (e.g. quota exceeded / disabled). */
function createFailingStorage() {
	return {
		getItem: () => {
			throw new Error('blocked');
		},
		setItem: () => {
			throw new Error('quota');
		},
		removeItem: () => {},
	};
}

describe('storage', () => {
	let store;

	beforeEach(() => {
		store = createMemoryStorage();
	});

	it('loadShifts returns an empty array when nothing is stored', () => {
		expect(loadShifts(store)).toEqual([]);
	});

	it('saveShifts then loadShifts round-trips the data', () => {
		const shifts = [{ id: '1', title: 'A', day: 'monday', start: '09:00', end: '17:00' }];
		expect(saveShifts(shifts, store)).toBe(true);
		expect(loadShifts(store)).toEqual(shifts);
	});

	it('saveShifts writes under the versioned key', () => {
		saveShifts([], store);
		expect(store.getItem(STORAGE_KEY)).toBe('[]');
	});

	it('loadShifts returns an empty array for corrupt JSON', () => {
		store.setItem(STORAGE_KEY, '{not json');
		expect(loadShifts(store)).toEqual([]);
	});

	it('loadShifts returns an empty array when stored value is not an array', () => {
		store.setItem(STORAGE_KEY, '{"a":1}');
		expect(loadShifts(store)).toEqual([]);
	});

	it('clearShifts removes stored data', () => {
		saveShifts([{ id: '1' }], store);
		clearShifts(store);
		expect(loadShifts(store)).toEqual([]);
	});

	it('gracefully handles a backend whose reads/writes throw', () => {
		const failing = createFailingStorage();
		expect(loadShifts(failing)).toEqual([]);
		expect(saveShifts([{ id: '1' }], failing)).toBe(false);
		expect(() => clearShifts(failing)).not.toThrow();
	});
});
