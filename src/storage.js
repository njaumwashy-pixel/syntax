/**
 * Persistence helpers for the schedule. Kept separate from {@link module:schedule}
 * so the pure logic stays testable and the storage layer can be swapped or
 * mocked. Works against any `Storage`-like object (defaults to `localStorage`).
 *
 * @module storage
 */

export const STORAGE_KEY = 'syntax.schedule.v1';

/**
 * Resolve a storage backend. Returns `null` when none is available (e.g. SSR or
 * a locked-down browser), so callers can degrade gracefully.
 *
 * @param {Storage} [backend]
 * @returns {Storage | null}
 */
function resolveBackend(backend) {
  if (backend) return backend;
  if (typeof globalThis !== 'undefined' && globalThis.localStorage) {
    return globalThis.localStorage;
  }
  return null;
}

/**
 * Load the persisted list of shifts. Returns an empty array when nothing is
 * stored or the stored value is corrupt.
 *
 * @param {Storage} [backend]
 * @returns {import('./schedule.js').Shift[]}
 */
export function loadShifts(backend) {
  const store = resolveBackend(backend);
  if (!store) return [];
  try {
    const raw = store.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

/**
 * Persist the list of shifts.
 *
 * @param {import('./schedule.js').Shift[]} shifts
 * @param {Storage} [backend]
 * @returns {boolean} `true` if the write succeeded.
 */
export function saveShifts(shifts, backend) {
  const store = resolveBackend(backend);
  if (!store) return false;
  try {
    store.setItem(STORAGE_KEY, JSON.stringify(shifts));
    return true;
  } catch {
    return false;
  }
}

/**
 * Remove all persisted schedule data.
 *
 * @param {Storage} [backend]
 * @returns {void}
 */
export function clearShifts(backend) {
  const store = resolveBackend(backend);
  if (store) store.removeItem(STORAGE_KEY);
}
