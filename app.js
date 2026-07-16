/**
 * SYNTAX work-schedule UI. Thin controller that wires the DOM to the pure
 * logic in {@link module:schedule} and persists per-user via Supabase
 * ({@link module:dataStore}). Requires an authenticated session.
 */
import {
	DAYS,
	createShift,
	groupByDay,
	minutesByDay,
	detectConflicts,
	weeklySummary,
	shiftDurationMinutes,
	formatDuration,
} from './src/schedule.js';
import { requireAuth, signOut } from './src/auth.js';
import { isConfigured } from './src/config.js';
import {
	fetchShifts,
	insertShift,
	deleteShift,
	fetchSettings,
	upsertSettings,
} from './src/dataStore.js';

/** @type {import('./src/schedule.js').Shift[]} */
let shifts = [];
let settings = { email: '', timezone: 'Africa/Nairobi', leadMinutes: 30 };

const form = document.getElementById('shift-form');
const formError = document.getElementById('form-error');
const weekEl = document.getElementById('week');

const reminderForm = document.getElementById('reminder-form');
const reminderStatus = document.getElementById('reminder-status');
const emailInput = document.getElementById('email');
const timezoneInput = document.getElementById('timezone');
const leadInput = document.getElementById('lead');

const userEmailEl = document.getElementById('user-email');
const logoutBtn = document.getElementById('logout-btn');

const els = {
	shifts: document.getElementById('stat-shifts'),
	hours: document.getElementById('stat-hours'),
	busiest: document.getElementById('stat-busiest'),
	conflicts: document.getElementById('stat-conflicts'),
	conflictWrap: document.getElementById('stat-conflict-wrap'),
};

function showError(message) {
	formError.textContent = message;
	formError.hidden = false;
}

function clearError() {
	formError.textContent = '';
	formError.hidden = true;
}

/** Set of shift ids that are part of at least one conflict. */
function conflictingIds() {
	const ids = new Set();
	for (const [a, b] of detectConflicts(shifts)) {
		ids.add(a.id);
		ids.add(b.id);
	}
	return ids;
}

function renderSummary() {
	const summary = weeklySummary(shifts);
	els.shifts.textContent = String(summary.shiftCount);
	els.hours.textContent = formatDuration(summary.totalMinutes);
	els.busiest.textContent = summary.busiestDay
		? summary.busiestDay.slice(0, 3).toUpperCase()
		: '—';
	if (summary.conflictCount > 0) {
		els.conflicts.textContent = String(summary.conflictCount);
		els.conflictWrap.hidden = false;
	} else {
		els.conflictWrap.hidden = true;
	}
}

function renderWeek() {
	const grouped = groupByDay(shifts);
	const byDay = minutesByDay(shifts);
	const conflicts = conflictingIds();

	weekEl.innerHTML = '';
	for (const day of DAYS) {
		const col = document.createElement('div');
		col.className = 'day-col';

		const heading = document.createElement('h3');
		heading.textContent = day;
		col.appendChild(heading);

		const total = document.createElement('div');
		total.className = 'day-total';
		total.textContent = byDay[day] > 0 ? formatDuration(byDay[day]) : '—';
		col.appendChild(total);

		if (grouped[day].length === 0) {
			const empty = document.createElement('p');
			empty.className = 'empty';
			empty.textContent = 'No shifts';
			col.appendChild(empty);
		}

		for (const shift of grouped[day]) {
			col.appendChild(renderShift(shift, conflicts.has(shift.id)));
		}

		weekEl.appendChild(col);
	}
}

function renderShift(shift, isConflict) {
	const card = document.createElement('div');
	card.className = isConflict ? 'shift conflict' : 'shift';

	const titleRow = document.createElement('div');
	titleRow.className = 'shift-title';
	const titleText = document.createElement('span');
	titleText.textContent = shift.title;
	const removeBtn = document.createElement('button');
	removeBtn.className = 'remove-btn';
	removeBtn.type = 'button';
	removeBtn.setAttribute('aria-label', `Remove ${shift.title}`);
	removeBtn.textContent = '\u00d7';
	removeBtn.addEventListener('click', () => handleRemove(shift.id));
	titleRow.append(titleText, removeBtn);
	card.appendChild(titleRow);

	const time = document.createElement('div');
	time.className = 'shift-time';
	time.textContent = `${shift.start} – ${shift.end}`;
	card.appendChild(time);

	const duration = document.createElement('div');
	duration.className = 'shift-duration';
	duration.textContent = formatDuration(shiftDurationMinutes(shift));
	card.appendChild(duration);

	if (shift.notes) {
		const notes = document.createElement('div');
		notes.className = 'shift-notes';
		notes.textContent = shift.notes;
		card.appendChild(notes);
	}

	return card;
}

function render() {
	renderSummary();
	renderWeek();
}

async function handleRemove(id) {
	const previous = shifts;
	shifts = shifts.filter((s) => s.id !== id);
	render();
	try {
		await deleteShift(id);
	} catch (err) {
		shifts = previous;
		render();
		showError(err instanceof Error ? err.message : 'Could not remove shift');
	}
}

async function handleSubmit(event) {
	event.preventDefault();
	clearError();
	const data = new FormData(form);
	let draft;
	try {
		draft = createShift({
			title: data.get('title'),
			day: data.get('day'),
			start: data.get('start'),
			end: data.get('end'),
			notes: data.get('notes'),
		});
	} catch (err) {
		showError(err instanceof Error ? err.message : 'Could not add shift');
		return;
	}
	try {
		const stored = await insertShift(draft);
		shifts = [...shifts, stored];
		render();
		form.reset();
		document.getElementById('title').focus();
	} catch (err) {
		showError(err instanceof Error ? err.message : 'Could not save shift');
	}
}

function fillReminderForm() {
	emailInput.value = settings.email || '';
	timezoneInput.value = settings.timezone || '';
	leadInput.value = String(settings.leadMinutes || 30);
}

function showReminderStatus(message, isError = false) {
	reminderStatus.textContent = message;
	reminderStatus.hidden = false;
	reminderStatus.classList.toggle('is-error', isError);
}

function readReminderForm() {
	const lead = Number(leadInput.value);
	return {
		email: emailInput.value.trim(),
		timezone: timezoneInput.value.trim() || 'UTC',
		leadMinutes: Number.isFinite(lead) && lead > 0 ? Math.round(lead) : 30,
	};
}

async function handleReminderSubmit(event) {
	event.preventDefault();
	settings = readReminderForm();
	try {
		await upsertSettings(settings);
		showReminderStatus('Reminder settings saved.');
	} catch (err) {
		showReminderStatus(err instanceof Error ? err.message : 'Could not save settings', true);
	}
}

async function handleLogout() {
	try {
		await signOut();
	} finally {
		window.location.replace('login.html');
	}
}

async function init() {
	if (!isConfigured()) {
		showError('Supabase is not configured yet. Set your keys in src/config.js.');
		return;
	}
	const user = await requireAuth();
	if (!user) return; // redirected to login
	if (userEmailEl) userEmailEl.textContent = user.email ?? '';

	try {
		[shifts, settings] = await Promise.all([fetchShifts(), fetchSettings()]);
	} catch (err) {
		showError(err instanceof Error ? err.message : 'Could not load your schedule');
	}
	fillReminderForm();
	render();

	form.addEventListener('submit', handleSubmit);
	reminderForm.addEventListener('submit', handleReminderSubmit);
	if (logoutBtn) logoutBtn.addEventListener('click', handleLogout);
}

init();
