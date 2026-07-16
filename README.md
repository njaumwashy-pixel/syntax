# SYNTAX — Work Schedule

A small work-schedule manager. Sign up, add shifts to a weekly grid, see total
hours and the busiest day at a glance, and get warned about overlapping shifts.
The UI is a build-free static site; accounts and per-user data are backed by
[Supabase](https://supabase.com), and reminder emails are sent by a scheduled
job.

## Features

- Email/password accounts (Supabase Auth); each user has a private schedule
- Add / remove shifts with title, day, start/end time and optional notes
- Weekly grid grouped by day, sorted by start time
- Live summary: shift count, total hours, busiest day, conflict count
- Overnight shifts (end time earlier than start) are handled correctly
- Overlapping shifts are detected and highlighted
- Shifts and reminder settings persist per-user in Supabase
- Email reminders before each shift, sent by a scheduled job

## Project layout

```
index.html          # the app (requires login)
login.html/.js      # sign-in page
signup.html/.js     # registration page
style.css           # dark, monospace SYNTAX theme
app.js              # DOM controller (wires the UI to the logic)
src/schedule.js     # pure scheduling logic — no DOM, fully unit tested
src/reminders.js    # pure reminder-scheduling logic — fully unit tested
src/config.js       # Supabase URL + anon key (public, client-safe)
src/supabaseClient.js  # shared Supabase browser client
src/auth.js         # sign up / in / out helpers
src/dataStore.js    # per-user shift + settings persistence (Supabase)
src/storage.js      # localStorage helpers (legacy, still unit tested)
scripts/send-reminders.mjs  # scheduled sender (reads Supabase)
supabase/schema.sql # tables + Row Level Security policies
test/               # Vitest unit tests
```

The scheduling rules live in `src/schedule.js` as pure functions so they can be
unit tested in isolation. `app.js` only handles rendering and event wiring.

## Setup

1. Create a free [Supabase](https://supabase.com) project.
2. In the SQL editor, run `supabase/schema.sql` to create the tables and RLS
   policies.
3. Copy your Project URL and anon (public) key from **Project Settings → API**
   into `src/config.js`.

## Running

The app is a static site — open `index.html` through a local server (ES modules
require `http://`, not `file://`):

```bash
npm install
npm run dev      # starts Vite on http://localhost:5173
```

Any static file server works too, e.g. `npx serve` or `python3 -m http.server`.
Visit `/signup.html` to create an account, then you'll land on the app.

## Tests

```bash
npm test         # run the unit tests once
npm run test:watch
npm run coverage # run with a coverage report
npm run lint
```

The suite covers time parsing/formatting, shift duration (including overnight),
validation, conflict detection, weekly totals/summary, reminder scheduling and
the storage layer.

## Email reminders

Each user sets a recipient email, timezone and lead time in the app's **Email
reminders** panel (stored per-user in Supabase). A scheduled GitHub Actions
workflow (`.github/workflows/reminders.yml`) runs `scripts/send-reminders.mjs`
every 5 minutes: for every user it finds shifts starting within their lead
window and emails a reminder via [Resend](https://resend.com), recording each
send in the `sent_reminders` table to avoid duplicates.

To enable reminders, add these repository secrets
(Settings → Secrets and variables → Actions):

- `SUPABASE_URL` — your project URL
- `SUPABASE_SERVICE_KEY` — the **service role** key (server-only; never ship it
  to the browser)
- `RESEND_API_KEY` — a Resend API key

Optionally set a repo variable `REMINDER_FROM` to a verified sender address
(defaults to Resend's `onboarding@resend.dev` sandbox sender).

Note: GitHub's scheduled runs are best-effort and can be delayed a few minutes
under load. Use the workflow's **Run workflow** button (with `dry_run`) to test.
