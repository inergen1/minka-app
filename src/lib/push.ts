/**
 * Web Push: reminders that arrive with the app closed.
 * Needs NEXT_PUBLIC_VAPID_PUBLIC_KEY, a signed-in user, and the push tables + send-reminders function
 * (supabase/migrations/0003_push.sql, supabase/functions/send-reminders). Without them the app keeps
 * the in-page reminders from notify.ts.
 */
import { supabase } from "./supabase";
import { upcomingReminders } from "./reminders";
import { DICT } from "./i18n";
import { useMinka } from "@/store/minka";

const VAPID = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;

export const pushAvailable = () =>
  !!VAPID && !!supabase && typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && typeof Notification !== "undefined";

/** iPhone/iPad only allow push for an app added to the Home Screen. */
export const needsInstallForPush = () =>
  typeof navigator !== "undefined" && /iPad|iPhone|iPod/.test(navigator.userAgent) && !window.matchMedia("(display-mode: standalone)").matches;

const b64 = (s: string) => {
  const p = "=".repeat((4 - (s.length % 4)) % 4), raw = atob((s + p).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
};

export async function pushEnabled(): Promise<boolean> {
  if (!pushAvailable()) return false;
  const reg = await navigator.serviceWorker.getRegistration();
  return !!(await reg?.pushManager.getSubscription());
}

/** Ask permission, subscribe this device, store the subscription and upload the schedule. */
export async function enablePush(): Promise<"on" | "denied" | "unavailable" | "signed-out"> {
  if (!pushAvailable() || !supabase) return "unavailable";
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return "signed-out";
  if ((await Notification.requestPermission()) !== "granted") return "denied";
  const reg = await navigator.serviceWorker.ready;
  const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(VAPID!) }));
  const j = sub.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } };
  const { error } = await supabase.from("push_subscriptions").upsert({
    endpoint: j.endpoint, user_id: user.id, p256dh: j.keys.p256dh, auth: j.keys.auth, user_agent: navigator.userAgent.slice(0, 200),
  });
  if (error) throw error;
  await uploadSchedule(true);
  return "on";
}

export async function disablePush() {
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  if (!sub) return;
  await supabase?.from("push_subscriptions").delete().eq("endpoint", sub.endpoint);
  await sub.unsubscribe();
}

let lastSchedule = "";
/** Send the next 7 days of reminders to the server (only when they changed, or when forced). */
export async function uploadSchedule(force = false) {
  if (!supabase || !(await pushEnabled())) return;
  const s = useMinka.getState(), t = DICT[s.lang];
  const items = upcomingReminders(s, new Date(), 7, s.lang, { habit: t.habitTimeBody, block: t.blockSoonBody })
    .map((r) => ({ key: r.key, at: r.at.toISOString(), title: r.title, body: r.body }));
  const sig = JSON.stringify(items);
  if (!force && sig === lastSchedule) return;
  const { error } = await supabase.rpc("replace_push_reminders", { items });
  if (error) throw error;
  lastSchedule = sig;
}
