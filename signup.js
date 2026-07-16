import { signUp } from './src/auth.js';
import { isConfigured } from './src/config.js';

const form = document.getElementById('signup-form');
const errorEl = document.getElementById('auth-error');
const statusEl = document.getElementById('auth-status');

function showError(message) {
	errorEl.textContent = message;
	errorEl.hidden = false;
}

function showStatus(message) {
	statusEl.textContent = message;
	statusEl.hidden = false;
}

if (!isConfigured()) {
	showError('Supabase is not configured yet. Set your keys in src/config.js.');
	form.querySelector('button').disabled = true;
}

form.addEventListener('submit', async (event) => {
	event.preventDefault();
	errorEl.hidden = true;
	statusEl.hidden = true;
	const data = new FormData(form);
	try {
		const result = await signUp(String(data.get('email')), String(data.get('password')));
		// When email confirmation is on, there is no active session yet.
		if (result.session) {
			window.location.replace('index.html');
		} else {
			showStatus('Account created. Check your email to confirm, then log in.');
			form.reset();
		}
	} catch (err) {
		showError(err instanceof Error ? err.message : 'Could not sign up');
	}
});
