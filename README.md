
# TimeLeak

A productivity board and focus timer for organizing work into categories, boards, tasks, notes, and timed focus sessions.

TimeLeak combines a drag-and-drop workspace with an adaptive countdown timer, daily/weekly-style focus summaries, hourly charts, manual time-entry ranges, and persistent JSON storage.

## Features

- **Category and board workspace** — create, edit, delete, search, filter, and reorder categories and boards.
- **Task management** — add tasks with normal, medium, or high priority, mark tasks complete, edit them, sort them, and hide completed tasks.
- **Board notes** — create and edit notes attached to a board.
- **Focus timer** — run, pause, resume, stop, reset, and relabel timers in an accessible UI.
- **Live focus tracking** — the timer continues accurately across tab visibility changes and resumes with elapsed focus time accounted for.
- **Persian/RTL interface** — Persian labels and digit formatting, plus light and dark themes.
- **Focus history** — review sessions by date, hourly breakdowns, timeline segments, and multi-day comparisons.
- **Manual focus ranges** — add a past or current-day focus interval manually.
- **Dual persistence** — browser `localStorage` is used immediately, while Express API routes synchronize data to the server JSON database.
- **Data reconciliation** — server snapshots hydrate the UI and reconcile fresh local/server state without overwriting newer local changes.

## How it fits together

`src/main.tsx` mounts `src/App.tsx`, which owns the workspace, focus sessions, timer state, and daily summaries. `App.tsx` hydrates state from `GET /api/db`, then persists changes to both browser storage and server API endpoints.

Pure operations in `src/utils/boardLogic.ts` transform categories, boards, and tasks. `src/utils/timerLogic.ts` calculates elapsed focus time, daily summaries, hourly breakdowns, manual ranges, and session reconciliation. The JSON database in `server/jsonDb.ts` validates incoming payloads and writes `workspace.json`, `focus-sessions.json`, `daily-summaries.json`, and `active-timer.json` atomically to the data directory.

In development, `server.ts` runs Vite as middleware. In production, it serves the built `dist` directory. A 404 is returned for unknown routes in the production fallback.

## Requirements

- Node.js 18 or newer
- npm

## Install and run

```
npm install
npm run dev
```

