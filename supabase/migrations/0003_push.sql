-- Push notifications that arrive with the app closed.
-- The app computes the next 7 days of reminders on the device and writes them to push_reminders;
-- the send-reminders function (run every minute by pg_cron) delivers the due ones to each
-- subscribed device with Web Push, then marks them sent.

create table if not exists public.push_subscriptions (
  endpoint   text primary key,
  user_id    uuid not null references auth.users (id) on delete cascade,
  p256dh     text not null,
  auth       text not null,
  user_agent text,
  created_at timestamptz not null default now()
);
create index if not exists push_subscriptions_user on public.push_subscriptions (user_id);
alter table public.push_subscriptions enable row level security;
create policy "own subscriptions" on public.push_subscriptions for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create table if not exists public.push_reminders (
  user_id  uuid not null references auth.users (id) on delete cascade,
  key      text not null,               -- e.g. habit:<id>:2026-12-10, block:<id>:2026-12-10
  at       timestamptz not null,
  title    text not null,
  body     text not null,
  sent_at  timestamptz,
  primary key (user_id, key)
);
create index if not exists push_reminders_due on public.push_reminders (at) where sent_at is null;
alter table public.push_reminders enable row level security;
create policy "own reminders" on public.push_reminders for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Replace a user's future, unsent reminders in one call (keeps the sent ones, so nothing is sent twice).
create or replace function public.replace_push_reminders(items jsonb)
returns void language plpgsql security invoker set search_path = public as $$
begin
  delete from public.push_reminders where user_id = auth.uid() and sent_at is null and at > now();
  insert into public.push_reminders (user_id, key, at, title, body)
  select auth.uid(), i->>'key', (i->>'at')::timestamptz, i->>'title', i->>'body'
  from jsonb_array_elements(items) as i
  where (i->>'at')::timestamptz > now()
  on conflict (user_id, key) do update set at = excluded.at, title = excluded.title, body = excluded.body
    where public.push_reminders.sent_at is null;
end $$;
grant execute on function public.replace_push_reminders(jsonb) to authenticated;
