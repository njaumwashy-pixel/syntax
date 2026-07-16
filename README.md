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

## Project layout

```
index.html        # markup for the app
style.css         # dark, monospace SYNTAX theme
app.js            # DOM controller (wires the UI to the logic)
src/schedule.js   # pure scheduling logic — no DOM, fully unit tested
src/storage.js    # localStorage persistence helpers
test/             # Vitest unit tests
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
validation, conflict detection, weekly totals/summary and the storage layer.
