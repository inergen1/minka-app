# Minka — progress

Plan: `/Users/hussien/.claude/plans/i-think-minka-nested-taco.md`
Approved design prototype: https://claude.ai/artifact/UN75rfwhNvEiEwQ9kErpbT

## Decisions
- Supabase deferred by the user → data is local (Zustand + localStorage). Schema ready in `supabase/migrations/0001_init.sql`, not applied. Do not create a Supabase project without asking.
- Language is a store setting (no `/ar` `/en` routes) because pages are client-rendered; `dir` and theme are applied before paint by an inline script in `src/app/layout.tsx`.
- Pages set `export const instant = false` (client-only rendering).
- Avoid CSS class names that collide with Tailwind utilities (e.g. `ring` → `prog-ring`).

## Done (2026-10-18, first session)
- Scaffold (Next 16.4, React 19.3, Tailwind 4, Zustand 5, lucide-react, Vitest 5).
- Logic + 14 passing tests: recurrence, streaks, best streak, rates, tap-to-log values, goal progress roll-up.
- Welcome screen: start with sample data (a year of history) or from scratch (8 blank areas).
- Today: Gregorian + Hijri date, progress ring, habits grouped by prayer-anchored time slots with one-tap logging, today's tasks, review priorities, schedule timeline, next deadline goal.
- Life areas: wheel-of-life radar (now vs 3 months ago), lowest-area insight, area detail with editable vision, rating slider, goals and habits.
- Goals: area filter, collapsible tree (sub-goals + tasks), numeric metric editing, two-step delete, yearly timeline (Gantt).
- Habits: list with last-7-days dots, detail with stats, 12-month heatmap, linked goal, two-step delete.
- Planner: day / week / month, Hijri day numbers, drag-and-drop or tap-to-schedule tasks, remove a slot, now line.
- Weekly review: 4-step wizard (numbers, ratings, reflection, 3 priorities), saved reviews history.
- Quick add modal (habit / goal / task), toasts, settings menu (export JSON, reset), language and theme toggles.
- Web app manifest + icons (installable). Verified in browser: Arabic RTL dark desktop, English light 375px mobile, no horizontal overflow.

## Done (2026-10-18, same session, second pass)
- Offline: hand-written `public/sw.js` (network-first pages, cache-first static assets), registered in production only. Verified on `next start`: worker activated, all six pages cached.
- Edit habits and goals from their detail / tree (same form as Add, pre-filled; edits only change the current language's text). Icon picker for habits. A goal cannot be moved under itself.
- "3 months ago" on the wheel of life now comes from saved reviews when one is 90+ days old (`src/lib/ratings.ts`, tested). 16 tests pass.

## Done (2026-10-18, scheduled run 3)
- Edit / delete tasks: pencil button on every task row opens Quick add in edit mode (title, goal or area, due date) with a two-step delete. Editing a scheduled task updates its planner block's title and color; deleting removes the block (`updateTask` / `removeTask`, tested in `src/store/minka.test.ts`).
- Habit reminders: optional "Daily reminder" time on the habit form (`Habit.remind`, "HH:MM"). Saving one asks for notification permission. While the app is open, `AppFrame` checks every 30 s and shows a notification (through the service worker when registered) within the hour after the time, if the habit is due and not done (`dueReminders` in `src/lib/habits.ts`, tested). Tapping it opens / focuses the app (`notificationclick` in `public/sw.js`).
- Added `vitest.config.ts` (the `@/` alias) so store tests can import app modules. 19 tests pass; lint and build clean.
- NOT browser-verified this run: starting the preview server was declined in the unattended session. Next run should check the task edit modal and the reminder field (ar + en, 375px).

## Done (2026-12-05, phase 1 — stability)
- Goals header stats: progress is 0..1, compared against 100 before → "Completed" was always 0, "Overdue" included finished goals, average showed 0–1%. Now `goalStats()` in `src/lib/goals.ts` (tested).
- Tasks screen used `toISOString()` (UTC) for "today" → in Riyadh, today's tasks counted as yesterday's. Now local `key(today())`; `taskStats()` / `isOverdue()` in `src/lib/tasks.ts` (tested).
- Sync no longer silently overwrites a device: store keeps `updatedAt`; `resolveSync()` (tested) keeps the newer copy; before a cloud pull the local copy is saved to `localStorage["minka-backup"]` and can be restored from Settings. No uploads before the first cloud load. Sync errors show a toast.
- `middleware.ts` → `proxy.ts` (Next 16). Supabase is optional: without env vars the app runs local-only (no crash, sign-in hidden).
- Undo toast on every delete (habits, goals incl. sub-goals, tasks) via `withUndo()`; table deletes previously had no confirmation.
- Tasks record `completedAt`; the weekly review counts only tasks finished this week.
- Store v2 with `migrate`; new ids use `crypto.randomUUID()`.
- Import a JSON backup from Settings (validated by `parseBackup()`, tested; Undo available).
- New/edited text is saved in the current language only (the other language falls back for display). Vision editing too.
- Planner: reminders are now scheduled for newly placed tasks (was reading stale state); board "Today" drop uses the next full hour, not 9:00.
- Areas screen no longer crashes with an empty list. Notification texts and most hard-coded labels moved to `i18n.ts`.
- 36 tests pass; lint and tsc clean; `next build` passes (with Google Fonts stubbed, see below).

## Done (2026-12-08, phase 2 — design, charts, planner)
- New visual system (`globals.css` "design v2"): lapis / gold leaf / turquoise on mist; night sky in dark. Reem Kufi for headings and key numbers. Metrics sit in one ruled band instead of identical cards.
- Sun-path dial on Today (`components/sun-dial.tsx`): the day as an arc from Fajr to Isha, real prayer times for the chosen city or device location (`lib/sun.ts`, Umm al-Qura, tested against the published Riyadh timetable), the sun at the current time, habit slots pinned on the arc (tap → scroll to that slot). Compact drawing on phones; close labels drop to a second row.
- Chart kit without a library (`components/charts.tsx`): Spark, Bars, Donut, RingMeter, Ticks, ShareBar, Metric. Series in `lib/series.ts` (tested).
- Charts on every screen: Today (ring, this-week bars, 30-day line, streak bars), Habits (area donut, 12-week bars, weekday pattern), Goals (status donut, progress ring per goal, progress by area), Tasks (done per day, open tasks by area), Areas (10-tick rating, rating history), Review (this week vs last week by day).
- Navigation grouped and reordered by use: Daily (Today, Planner, Tasks, Habits) / Plan (Goals, Areas, Review).
- Planner: overlapping events side by side (`layoutColumns`, tested); 4h+ blocks become a background band; move and resize with mouse or touch (pointer events, 15-minute snap, drag across days); edit start and length in the event window; prayer-time lines across the grid; day-load bar in each header; month cells shaded by load with area dots; opens on Day view on phones and scrolls to the current hour.
- Toasts no longer block what is under them (only the Undo button takes presses).
- 46 tests; lint and tsc clean; build compiles (font stubbed locally); planner drag/resize/cross-day/modal checked with a scripted browser.

## Done (2026-12-09, phase 3 — per-record sync, push)
- Per-record sync (`lib/merge.ts`, tested): every record and habit-log entry has its own edit time, deletions leave tombstones (kept 120 days). Copies merge record by record, so edits to different records on different devices are all kept; the newer edit of the same record wins; a delete wins a tie. Every save is read → merge → write, and the app re-syncs when it returns to the foreground. Still one JSON column (`profiles.data`): no database change needed.
- Sync tested end to end with a fake Supabase (`lib/sync.test.ts`): offline edits on two devices, deletions, backup before changes.
- Push notifications with the app closed: reminder schedule built on the device (`lib/reminders.ts`, tested), `0003_push.sql` (subscriptions, reminders, `replace_push_reminders`), Edge Function `send-reminders` (Web Push, removes dead subscriptions), service worker shows pushes. Settings item appears once `NEXT_PUBLIC_VAPID_PUBLIC_KEY` is set. Setup steps in README. Not yet deployed: needs Minka's Supabase project and Vercel env.
- 27 icon names used by screens were not registered and showed a generic dot; all registered now.
- Table row actions sit on one line (rows were double height).
- 57 tests; lint and tsc clean.

## Next
1. Browser-check this run's changes (see above).
2. Full onboarding flow for "start from scratch" (rate wheel → write vision per area → pick habit templates).
3. Insights screen (completion by area, trends, best weekdays).
4. Resize scheduled blocks (duration is fixed at 1 hour).
5. When the user agrees: Supabase auth + sync (apply the migration, swap the store's persistence).

## Known issues
- `next/font/google` needs network at build time; self-hosting the fonts (e.g. @fontsource) would make builds and offline use independent of Google.
- Next 16.4.2 has moderate security advisories (npm audit); upgrade to the latest 16.4.x.
- Sync is still one JSON blob per user (newest device wins as a whole). Per-record merge is phase 2.
- Reminders only fire while the app is open (no push server). A reload inside the reminder hour can repeat a notification (the "already reminded" set is in memory).
- Drag-and-drop uses HTML5 DnD (desktop); on touch devices use tap-to-schedule.
