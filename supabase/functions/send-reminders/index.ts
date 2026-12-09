// Delivers due reminders as Web Push notifications. Called every minute by pg_cron (see README).
// Secrets: VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT (mailto:you@example.com), CRON_SECRET.
// SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided by Supabase.
import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3";

const env = (k: string) => { const v = Deno.env.get(k); if (!v) throw new Error(`missing ${k}`); return v; };

Deno.serve(async (req) => {
  if (req.headers.get("authorization") !== `Bearer ${env("CRON_SECRET")}`) return new Response("forbidden", { status: 403 });
  webpush.setVapidDetails(env("VAPID_SUBJECT"), env("VAPID_PUBLIC_KEY"), env("VAPID_PRIVATE_KEY"));
  const db = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });

  // Due now, not sent, and not older than 30 minutes (a late reminder is worse than none).
  const now = new Date();
  const { data: due, error } = await db.from("push_reminders").select("user_id, key, title, body")
    .is("sent_at", null).lte("at", now.toISOString()).gte("at", new Date(+now - 30 * 60_000).toISOString()).limit(500);
  if (error) return new Response(error.message, { status: 500 });
  if (!due?.length) return Response.json({ sent: 0 });

  const users = [...new Set(due.map((r) => r.user_id))];
  const { data: subs } = await db.from("push_subscriptions").select("endpoint, user_id, p256dh, auth").in("user_id", users);
  let sent = 0;
  const gone: string[] = [];
  for (const r of due) {
    const payload = JSON.stringify({ title: r.title, body: r.body, tag: r.key, url: "/today" });
    for (const s of subs?.filter((x) => x.user_id === r.user_id) ?? []) {
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 1800 });
        sent++;
      } catch (e) {
        const code = (e as { statusCode?: number }).statusCode;
        if (code === 404 || code === 410) gone.push(s.endpoint); // the device unsubscribed
      }
    }
    await db.from("push_reminders").update({ sent_at: now.toISOString() }).eq("user_id", r.user_id).eq("key", r.key);
  }
  if (gone.length) await db.from("push_subscriptions").delete().in("endpoint", gone);
  return Response.json({ sent, due: due.length, removed: gone.length });
});
