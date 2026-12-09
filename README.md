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

## Push notifications (reminders with the app closed)

The app computes the next 7 days of reminders on the device (`src/lib/reminders.ts`) and stores them
in `push_reminders`; the `send-reminders` Edge Function delivers the due ones with Web Push every minute.
Until this is set up, the app keeps its in-page reminders and hides the "Turn on notifications" item.

1. VAPID keys: `npx web-push generate-vapid-keys`
2. Vercel env: `NEXT_PUBLIC_VAPID_PUBLIC_KEY=<public key>` (then redeploy)
3. Database: apply `supabase/migrations/0003_push.sql`
4. Function: `supabase functions deploy send-reminders --no-verify-jwt`
   (it checks its own `CRON_SECRET` instead of a user token)
5. Function secrets: `supabase secrets set VAPID_PUBLIC_KEY=… VAPID_PRIVATE_KEY=… VAPID_SUBJECT=mailto:you@example.com CRON_SECRET=<long random string>`
6. Schedule it (SQL editor; needs the `pg_cron` and `pg_net` extensions):
   ```sql
   select cron.schedule('minka-send-reminders', '* * * * *', $$
     select net.http_post(
       url := 'https://<project-ref>.supabase.co/functions/v1/send-reminders',
       headers := jsonb_build_object('Authorization', 'Bearer <CRON_SECRET>')
     ) $$);
   ```
7. In the app: sign in → Settings → "Turn on notifications on this device" (on iPhone, from the Home Screen app).
