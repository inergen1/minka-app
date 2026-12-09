import { supabase } from "./supabase";
import { emptyMeta, merge, sameData, type Doc } from "./merge";
import { applyRemote, DATA_KEYS, useMinka } from "@/store/minka";
import { uploadSchedule } from "./push";

const BACKUP_KEY = "minka-backup";

/** This device's copy, in the shape stored in profiles.data. */
function localDoc(): Doc {
  const s = useMinka.getState();
  return { ...(Object.fromEntries(DATA_KEYS.map((k) => [k, s[k]])) as Omit<Doc, "updatedAt" | "meta">), updatedAt: s.updatedAt, meta: s.meta ?? emptyMeta() };
}

/** Fill gaps in a copy read from the cloud (older app versions wrote fewer fields). */
function normalise(d: Partial<Doc> | null): Doc | null {
  if (!d || !d.started) return null;
  return {
    started: true, areas: d.areas ?? [], habits: d.habits ?? [], goals: d.goals ?? [], tasks: d.tasks ?? [],
    blocks: d.blocks ?? [], reviews: d.reviews ?? [], logs: d.logs ?? {}, updatedAt: d.updatedAt ?? 0, meta: d.meta ?? emptyMeta(),
  };
}

export function hasBackup() {
  try { return !!localStorage.getItem(BACKUP_KEY); } catch { return false; }
}

/** Restore the copy saved before the last time the cloud changed this device's data. */
export function restoreBackup(): boolean {
  try {
    const raw = localStorage.getItem(BACKUP_KEY);
    if (!raw) return false;
    const { meta: _meta, updatedAt: _u, ...data } = JSON.parse(raw) as Doc; // restoring is a new local edit
    void _meta; void _u;
    useMinka.setState(data);
    return true;
  } catch { return false; }
}

/** Sync is ready only after the first load, so a device never uploads before it has seen the cloud copy. */
let ready = false;
let onError: ((e: unknown) => void) | undefined;
export function setSyncErrorHandler(f: (e: unknown) => void) { onError = f; }

let queue: Promise<unknown> = Promise.resolve();
/** Run sync steps one at a time (load and saves never interleave). */
const serial = <T,>(f: () => Promise<T>) => { const p = queue.then(f, f); queue = p.catch(() => undefined); return p; };

/**
 * Read the cloud copy, merge it with this device record by record, apply the result here,
 * and write it back if the cloud was missing anything. Returns what changed.
 */
async function reconcile(): Promise<{ pulled: boolean; pushed: boolean }> {
  if (!supabase) return { pulled: false, pushed: false };
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { pulled: false, pushed: false };
  const { data, error } = await supabase.from("profiles").select("data").eq("id", user.id).maybeSingle();
  if (error) throw error;

  const local = localDoc();
  const cloud = normalise(data?.data as Partial<Doc> | null);
  if (!cloud && !local.started) return { pulled: false, pushed: false };
  const merged = cloud ? merge(local, cloud) : local;

  const pulled = !sameData(merged, local);
  if (pulled) {
    if (local.started) localStorage.setItem(BACKUP_KEY, JSON.stringify(local));
    applyRemote({ ...merged });
  }
  const pushed = !cloud || !sameData(merged, cloud) || JSON.stringify(merged.meta) !== JSON.stringify(cloud.meta);
  if (pushed) {
    const { lang, theme } = useMinka.getState();
    const { error: e2 } = await supabase.from("profiles").upsert({ id: user.id, data: merged, lang, ...(theme ? { theme } : {}) });
    if (e2) throw e2;
  }
  return { pulled, pushed };
}

/** First sync after sign-in. Returns "pull" when this device's data changed. */
export function loadFromCloud() {
  return serial(async () => {
    try {
      const r = await reconcile();
      ready = true;
      return r.pulled ? ("pull" as const) : r.pushed ? ("push" as const) : ("none" as const);
    } catch (e) {
      onError?.(e);
      return "error" as const;
    }
  });
}

/** Save = read, merge, write. Edits made meanwhile on another device are kept, not overwritten. */
export function saveToCloud() {
  if (!supabase || !ready) return Promise.resolve();
  return serial(async () => {
    try { await reconcile(); } catch (e) { onError?.(e); }
    try { await uploadSchedule(); } catch (e) { console.warn("push schedule", e); } // reminders for closed-app pushes
  });
}

let saveTimer: ReturnType<typeof setTimeout> | undefined;

/** Debounced save — call after every mutation when the user is signed in. */
export function scheduleSave() {
  if (!ready) return;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => { void saveToCloud(); }, 1500);
}

/** Pick up edits from other devices when the app comes back to the foreground. */
export function syncOnFocus() {
  const f = () => { if (ready && document.visibilityState === "visible") void saveToCloud(); };
  document.addEventListener("visibilitychange", f);
  return () => document.removeEventListener("visibilitychange", f);
}

export function resetSync() { ready = false; }
