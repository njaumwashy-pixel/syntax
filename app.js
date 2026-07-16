/**
 * SYNTAX work-schedule UI. Thin controller that wires the DOM to the pure
 * logic in {@link module:schedule} and persists via {@link module:storage}.
 */
import {
	DAYS,
	createShift,
	addShift,
	removeShift,
	groupByDay,
	minutesByDay,
	detectConflicts,
	weeklySummary,
	shiftDurationMinutes,
	formatDuration,
} from './src/schedule.js';
import { loadShifts, saveShifts, loadSettings, saveSettings } from './src/storage.js';

/** @type {import('./src/schedule.js').Shift[]} */
let shifts = loadShifts();
let settings = loadSettings();

const form = document.getElementById('shift-form');
const formError = document.getElementById('form-error');
const weekEl = document.getElementById('week');

const reminderForm = document.getElementById('reminder-form');
const reminderStatus = document.getElementById('reminder-status');
const emailInput = document.getElementById('email');
const timezoneInput = document.getElementById('timezone');
const leadInput = document.getElementById('lead');
const exportBtn = document.getElementById('export-btn');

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

function persist() {
	saveShifts(shifts);
}

function handleRemove(id) {
	shifts = removeShift(shifts, id);
	persist();
	render();
}

function handleSubmit(event) {
	event.preventDefault();
	clearError();
	const data = new FormData(form);
	try {
		const shift = createShift({
			title: data.get('title'),
			day: data.get('day'),
			start: data.get('start'),
			end: data.get('end'),
			notes: data.get('notes'),
		});
		shifts = addShift(shifts, shift);
		persist();
		render();
		form.reset();
		document.getElementById('title').focus();
	} catch (err) {
		showError(err instanceof Error ? err.message : 'Could not add shift');
	}
}

function fillReminderForm() {
	emailInput.value = settings.email || '';
	timezoneInput.value = settings.timezone || '';
	leadInput.value = String(settings.leadMinutes || 30);
}

function showReminderStatus(message) {
	reminderStatus.textContent = message;
	reminderStatus.hidden = false;
}

function readReminderForm() {
	const lead = Number(leadInput.value);
	return {
		email: emailInput.value.trim(),
		timezone: timezoneInput.value.trim() || 'UTC',
		leadMinutes: Number.isFinite(lead) && lead > 0 ? Math.round(lead) : 30,
	};
}

function handleReminderSubmit(event) {
	event.preventDefault();
	settings = readReminderForm();
	saveSettings(settings);
	showReminderStatus('Saved. Download schedule.json and commit it to activate reminders.');
}

function handleExport() {
	settings = readReminderForm();
	saveSettings(settings);
	const payload = { ...settings, shifts };
	const blob = new Blob([`${JSON.stringify(payload, null, 2)}\n`], { type: 'application/json' });
	const url = URL.createObjectURL(blob);
	const a = document.createElement('a');
	a.href = url;
	a.download = 'schedule.json';
	document.body.appendChild(a);
	a.click();
	a.remove();
	URL.revokeObjectURL(url);
	showReminderStatus('Downloaded schedule.json — commit it to data/schedule.json.');
}

form.addEventListener('submit', handleSubmit);
reminderForm.addEventListener('submit', handleReminderSubmit);
exportBtn.addEventListener('click', handleExport);
fillReminderForm();
render();
