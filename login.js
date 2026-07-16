import { signIn, getUser } from './src/auth.js';
import { isConfigured } from './src/config.js';

const form = document.getElementById('login-form');
const errorEl = document.getElementById('auth-error');

function showError(message) {
	errorEl.textContent = message;
	errorEl.hidden = false;
}

async function init() {
	if (!isConfigured()) {
		showError('Supabase is not configured yet. Set your keys in src/config.js.');
		form.querySelector('button').disabled = true;
		return;
	}
	// Already signed in → go straight to the app.
	if (await getUser()) window.location.replace('index.html');
}

form.addEventListener('submit', async (event) => {
	event.preventDefault();
	errorEl.hidden = true;
	const data = new FormData(form);
	try {
		await signIn(String(data.get('email')), String(data.get('password')));
		window.location.replace('index.html');
	} catch (err) {
		showError(err instanceof Error ? err.message : 'Could not log in');
	}
});

init();
