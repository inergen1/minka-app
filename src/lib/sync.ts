import { supabase } from "./supabase";
import { applyRemote, DATA_KEYS, useMinka } from "@/store/minka";

type State = ReturnType<typeof useMinka.getState>;
type DataKey = (typeof DATA_KEYS)[number];
/** Serialisable slice of the store that we persist to Supabase. */
export type Snapshot = Pick<State, DataKey | "updatedAt">;

const BACKUP_KEY = "minka-backup";

function snapshot(): Snapshot {
  const s = useMinka.getState();
  return { ...(Object.fromEntries(DATA_KEYS.map((k) => [k, s[k]])) as Pick<State, DataKey>), updatedAt: s.updatedAt };
}

/**
 * Decide which copy wins when a signed-in device meets its cloud copy.
 * - "push": keep this device's data and upload it.
 * - "pull": replace this device's data with the cloud copy (the local copy is backed up first).
 * - "none": nothing to do.
 * The newer `updatedAt` wins; a device that never started always takes the cloud copy.
 * Ties (including legacy data with no timestamps) go to the cloud, as before, but with a local backup.
 */
export function resolveSync(
  local: { started: boolean; updatedAt: number },
  cloud: { started?: boolean; updatedAt?: number } | null,
): "push" | "pull" | "none" {
  if (!cloud || !cloud.started) return local.started ? "push" : "none";
  if (!local.started) return "pull";
  return local.updatedAt > (cloud.updatedAt ?? 0) ? "push" : "pull";
}

export function hasBackup() {
  try { return !!localStorage.getItem(BACKUP_KEY); } catch { return false; }
}

/** Restore the copy saved before the last cloud pull. */
export function restoreBackup(): boolean {
  try {
    const raw = localStorage.getItem(BACKUP_KEY);
    if (!raw) return false;
    useMinka.setState(JSON.parse(raw) as Partial<Snapshot>); // counts as a local edit → syncs up
    return true;
  } catch { return false; }
}

/** Sync is ready only after the first load, so a stale device never uploads before it has seen the cloud copy. */
let ready = false;
let inflight: Promise<"push" | "pull" | "none" | "error"> | null = null;
let onError: ((e: unknown) => void) | undefined;
export function setSyncErrorHandler(f: (e: unknown) => void) { onError = f; }

/** Fetch the cloud copy and reconcile with this device. Concurrent calls share one request. */
export function loadFromCloud() {
  inflight ??= (async () => {
    if (!supabase) return "none" as const;
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return "none" as const;
      const { data, error } = await supabase.from("profiles").select("data, lang, theme").eq("id", user.id).maybeSingle();
      if (error) throw error;

      const cloud = (data?.data ?? null) as Partial<Snapshot> | null;
      const local = useMinka.getState();
      const choice = resolveSync(local, cloud);
      if (choice === "pull" && cloud) {
        if (local.started) localStorage.setItem(BACKUP_KEY, JSON.stringify(snapshot()));
        applyRemote({
          started: cloud.started ?? false,
          areas: cloud.areas ?? [],
          habits: cloud.habits ?? [],
          goals: cloud.goals ?? [],
          tasks: cloud.tasks ?? [],
          blocks: cloud.blocks ?? [],
          logs: cloud.logs ?? {},
          reviews: cloud.reviews ?? [],
          updatedAt: cloud.updatedAt ?? 0,
          ...(data?.lang ? { lang: data.lang as "ar" | "en" } : {}),
          ...(data?.theme ? { theme: data.theme as "light" | "dark" } : {}),
        });
      }
      ready = true;
      if (choice === "push") await saveToCloud();
      return choice;
    } catch (e) {
      onError?.(e);
      return "error" as const;
    } finally {
      inflight = null;
    }
  })();
  return inflight;
}

/** Write current store state to Supabase (upsert). */
export async function saveToCloud(): Promise<void> {
  if (!supabase || !ready) return;
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return;
  const { lang, theme } = useMinka.getState();
  const { error } = await supabase.from("profiles").upsert({ id: user.id, data: snapshot(), lang, ...(theme ? { theme } : {}) });
  if (error) onError?.(error);
}

let saveTimer: ReturnType<typeof setTimeout> | undefined;

/** Debounced save — call after every mutation when the user is signed in. */
export function scheduleSave() {
  if (!ready) return;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => { saveToCloud().catch((e) => onError?.(e)); }, 1500);
}

export function resetSync() { ready = false; }
