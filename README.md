# SYNTAX — Work Schedule

A small, dependency-free work-schedule manager. Add shifts to a weekly grid,
see total hours and the busiest day at a glance, and get warned about
overlapping shifts. Everything runs in the browser and persists to
`localStorage` — no backend required.

## Features

- Add / remove shifts with title, day, start/end time and optional notes
- Weekly grid grouped by day, sorted by start time
- Live summary: shift count, total hours, busiest day, conflict count
- Overnight shifts (end time earlier than start) are handled correctly
- Overlapping shifts are detected and highlighted
- Schedule persists across reloads via `localStorage`
- Optional email reminders before each shift, sent by a scheduled job

## Project layout

```
index.html          # markup for the app
style.css           # dark, monospace SYNTAX theme
app.js              # DOM controller (wires the UI to the logic)
src/schedule.js     # pure scheduling logic — no DOM, fully unit tested
src/storage.js      # localStorage persistence helpers
src/reminders.js    # pure reminder-scheduling logic — fully unit tested
scripts/send-reminders.mjs  # scheduled sender (reads data/schedule.json)
data/schedule.json  # committed schedule + reminder settings for the sender
test/               # Vitest unit tests
```

The scheduling rules live in `src/schedule.js` as pure functions so they can be
unit tested in isolation. `app.js` only handles rendering and event wiring.

## Running

The app is a static site — open `index.html` through a local server (ES modules
require `http://`, not `file://`):

```bash
npm install
npm run dev      # starts Vite on http://localhost:5173
```

Any static file server works too, e.g. `npx serve` or `python3 -m http.server`.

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

A scheduled GitHub Actions workflow (`.github/workflows/reminders.yml`) runs
`scripts/send-reminders.mjs` every 5 minutes. It reads `data/schedule.json`
(recipient email, timezone, lead time and shifts), finds shifts starting within
the lead window, and emails a reminder via [Resend](https://resend.com). A
`data/sent-log.json` file (committed back by the job) prevents duplicate sends.

To enable reminders:

1. In the app, fill in the **Email reminders** panel and click
   **Download schedule.json**, then commit the file to `data/schedule.json`.
2. Create a free Resend API key and add it as a repository secret named
   `RESEND_API_KEY` (Settings → Secrets and variables → Actions).
3. Optionally set a repo variable `REMINDER_FROM` to a verified sender address
   (defaults to Resend's `onboarding@resend.dev` sandbox sender).

Note: GitHub's scheduled runs are best-effort and can be delayed a few minutes
under load. Use the workflow's **Run workflow** button (with `dry_run`) to test.
