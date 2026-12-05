# Minka · منكا

A bilingual (Arabic RTL / English) life planner: life areas and the wheel of life, goals with sub-goals and tasks, daily and recurring habits with streaks and a yearly heatmap, a day/week/month planner with drag-to-schedule, and a weekly review.

## Run

```bash
npm install
npm run dev      # http://localhost:3000
npm test         # logic tests (streaks, recurrence, goal progress)
npm run build
```

## How it is built

- Next.js 16 (App Router) + TypeScript + Tailwind v4. Styles live in `src/app/globals.css` (tokens + components, light and dark).
- Data is stored in the browser (`localStorage`, via Zustand persist in `src/store/minka.ts`). The UI renders on the client only (`src/components/app-frame.tsx`).
- Optional sign-in and cloud sync through Supabase (`src/lib/sync.ts`, `src/proxy.ts`), enabled when `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` are set; without them the app is local-only. The newer copy wins and the replaced device copy is kept as a backup in Settings.
- Pure logic with tests: `src/lib/habits.ts`, `goals.ts`, `tasks.ts`, `dates.ts`, `sync.ts` (conflict rule), `backup.ts`.
- Screens: `src/views/*` mounted by `src/app/<route>/page.tsx`.
- Strings: `src/lib/i18n.ts` (ar + en). Hijri dates use `Intl` with the Umm al-Qura calendar.
- Supabase: `0002_profile_data.sql` (JSON blob per profile) is what sync uses today; `0001_init.sql` is the relational schema planned for per-record sync.
