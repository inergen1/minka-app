"use client";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { key, sod, weekStart } from "@/lib/dates";
import { nextValue, value } from "@/lib/habits";
import { blankAreas, sampleData } from "@/lib/seed";
import type { Area, Block, Goal, Habit, Lang, Logs, Review, Task } from "@/lib/types";
import type { Place } from "@/lib/sun";
import { emptyMeta, track, type Meta } from "@/lib/merge";

const uid = (p: string) =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : p + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);

interface Data {
  started: boolean;
  lang: Lang;
  theme: "light" | "dark" | null;
  areas: Area[];
  habits: Habit[];
  goals: Goal[];
  tasks: Task[];
  blocks: Block[];
  logs: Logs;
  reviews: Review[];
  /** Per-record edit times and deletion tombstones, for merging copies across devices. */
  meta: Meta;
  /** Location for prayer times (kept on this device, not synced). */
  place: Place | null;
  /** ms timestamp of the last change to user data on this device (drives sync conflict resolution). */
  updatedAt: number;
}

/** Keys that hold user data; a change to any of them bumps `updatedAt`. */
export const DATA_KEYS = ["started", "areas", "habits", "goals", "tasks", "blocks", "logs", "reviews"] as const;

interface Actions {
  start: (mode: "sample" | "blank") => void;
  reset: () => void;
  setLang: (l: Lang) => void;
  setTheme: (t: "light" | "dark") => void;
  hitHabit: (id: string, d?: Date) => void;
  toggleTask: (id: string) => void;
  setRating: (area: string, v: number) => void;
  setVision: (area: string, text: string) => void;
  addHabit: (h: Omit<Habit, "id">) => string;
  updateHabit: (id: string, patch: Partial<Habit>) => void;
  removeHabit: (id: string) => void;
  addGoal: (g: Omit<Goal, "id">) => string;
  updateGoal: (id: string, patch: Partial<Goal>) => void;
  updateMetric: (id: string, cur: number) => void;
  removeGoal: (id: string) => void;
  addTask: (t: Omit<Task, "id">) => string;
  updateTask: (id: string, patch: Partial<Task>) => void;
  removeTask: (id: string) => void;
  schedule: (taskId: string, date: string, hour: number) => void;
  unschedule: (taskId: string) => void;
  moveBlock: (blockId: string, date: string, hour: number) => void;
  removeBlock: (blockId: string) => void;
  /** Set a block's start (hours) and duration (hours), snapped to 15 minutes. */
  setBlockTime: (blockId: string, s: number, d: number, date?: string) => void;
  setPlace: (p: Place | null) => void;
  saveReview: (r: Omit<Review, "week">) => void;
}

const empty: Data = { started: false, lang: "ar", theme: null, areas: [], habits: [], goals: [], tasks: [], blocks: [], logs: {}, reviews: [], updatedAt: 0, place: null, meta: emptyMeta() };

export const useMinka = create<Data & Actions>()(
  persist(
    (set, get) => ({
      ...empty,
      start: (mode) => {
        const base = mode === "sample" ? sampleData(sod(new Date())) : { areas: blankAreas(), habits: [], goals: [], tasks: [], blocks: [], logs: {} };
        set({ ...base, reviews: [], started: true });
      },
      reset: () => set({ ...empty, lang: get().lang, theme: get().theme, place: get().place }),
      setLang: (lang) => set({ lang }),
      setTheme: (theme) => set({ theme }),
      hitHabit: (id, d = new Date()) => {
        const { habits, logs } = get();
        const h = habits.find((x) => x.id === id);
        if (!h) return;
        const nv = nextValue(h, value(logs, h, d));
        set({ logs: { ...logs, [id]: { ...logs[id], [key(d)]: nv } } });
      },
      toggleTask: (id) =>
        set({
          tasks: get().tasks.map((t) =>
            t.id === id ? (t.done ? { ...t, done: false, completedAt: undefined } : { ...t, done: true, completedAt: key(new Date()) }) : t,
          ),
        }),
      setRating: (area, v) => set({ areas: get().areas.map((a) => (a.id === area ? { ...a, now: v } : a)) }),
      // Only the current language's text changes; the other keeps its own value.
      setVision: (area, text) =>
        set({ areas: get().areas.map((a) => (a.id === area ? { ...a, vision: { ...a.vision, [get().lang]: text } } : a)) }),
      addHabit: (h) => {
        const id = uid("h");
        set({ habits: [...get().habits, { ...h, id }], logs: { ...get().logs, [id]: {} } });
        return id;
      },
      updateHabit: (id, patch) => set({ habits: get().habits.map((h) => (h.id === id ? { ...h, ...patch } : h)) }),
      removeHabit: (id) => {
        const logs = { ...get().logs };
        delete logs[id];
        set({ habits: get().habits.filter((h) => h.id !== id), logs });
      },
      addGoal: (g) => {
        const id = uid("g");
        set({ goals: [...get().goals, { ...g, id }] });
        return id;
      },
      updateGoal: (id, patch) => set({ goals: get().goals.map((g) => (g.id === id ? { ...g, ...patch } : g)) }),
      updateMetric: (id, cur) =>
        set({ goals: get().goals.map((g) => (g.id === id && g.metric ? { ...g, metric: { ...g.metric, cur: Math.max(0, cur) } } : g)) }),
      removeGoal: (id) => {
        const { goals, tasks, habits, blocks } = get();
        const gone = new Set<string>();
        const walk = (gid: string) => { gone.add(gid); goals.filter((g) => g.parent === gid).forEach((g) => walk(g.id)); };
        walk(id);
        const goneTasks = new Set(tasks.filter((t) => t.goal && gone.has(t.goal)).map((t) => t.id));
        set({
          goals: goals.filter((g) => !gone.has(g.id)),
          tasks: tasks.filter((t) => !goneTasks.has(t.id)),
          blocks: blocks.filter((b) => !b.task || !goneTasks.has(b.task)),
          habits: habits.map((h) => (h.goal && gone.has(h.goal) ? { ...h, goal: null } : h)),
        });
      },
      addTask: (t) => {
        const id = uid("t");
        set({ tasks: [...get().tasks, { ...t, id }] });
        return id;
      },
      updateTask: (id, patch) => {
        const { tasks, goals, blocks } = get();
        const nt = tasks.map((t) => (t.id === id ? { ...t, ...patch } : t));
        const t = nt.find((x) => x.id === id);
        if (!t) return;
        // Keep a scheduled block's title and color in step with its task.
        const area = t.area ?? goals.find((g) => g.id === t.goal)?.area ?? "work";
        set({ tasks: nt, blocks: blocks.map((b) => (b.task === id ? { ...b, title: t.title, area } : b)) });
      },
      removeTask: (id) => set({ tasks: get().tasks.filter((t) => t.id !== id), blocks: get().blocks.filter((b) => b.task !== id) }),
      schedule: (taskId, date, hour) => {
        const { tasks, goals, blocks } = get();
        const t = tasks.find((x) => x.id === taskId);
        if (!t) return;
        const area = t.area ?? goals.find((g) => g.id === t.goal)?.area ?? "work";
        set({ blocks: [...blocks.filter((b) => b.task !== taskId), { id: uid("b"), date, s: hour, d: 1, area, title: t.title, task: taskId }] });
      },
      unschedule: (taskId) => set({ blocks: get().blocks.filter((b) => b.task !== taskId) }),
      moveBlock: (blockId, date, hour) => set({ blocks: get().blocks.map((b) => b.id === blockId ? { ...b, date, s: hour } : b) }),
      removeBlock: (blockId) => set({ blocks: get().blocks.filter((b) => b.id !== blockId) }),
      setBlockTime: (blockId, start, dur, date) => {
        const q = (h: number) => Math.round(h * 4) / 4;
        const d = Math.max(0.25, q(dur)), s = Math.min(24 - d, Math.max(0, q(start)));
        set({ blocks: get().blocks.map((b) => (b.id === blockId ? { ...b, s, d, ...(date && !b.dows ? { date } : {}) } : b)) });
      },
      setPlace: (place) => set({ place }),
      saveReview: (r) => {
        const week = key(weekStart(new Date()));
        set({ reviews: [{ ...r, week }, ...get().reviews.filter((x) => x.week !== week)] });
      },
    }),
    {
      name: "minka",
      version: 3,
      // v1 → v2: adds updatedAt (sync) and optional Task.completedAt. Older data stays valid.
      migrate: (persisted, version) => {
        const s = (persisted ?? {}) as Partial<Data>;
        // v2 → v3: per-record sync metadata (empty: existing records count as never edited).
        if (version < 3) return { ...s, updatedAt: s.updatedAt ?? 0, place: s.place ?? null, meta: s.meta ?? emptyMeta() } as Data & Actions;
        return s as Data & Actions;
      },
    },
  ),
);

/** Apply data from elsewhere (cloud, an imported backup) without counting it as a local edit. */
let applyingRemote = false;
export function applyRemote(patch: Partial<Data>) {
  applyingRemote = true;
  try { useMinka.setState(patch); } finally { applyingRemote = false; }
}

useMinka.subscribe((s, prev) => {
  // Skip only while saved data is being loaded (that is not an edit). Without persistence (tests) always track.
  if (applyingRemote || (useMinka.persist && !useMinka.persist.hasHydrated())) return;
  if (DATA_KEYS.some((k) => s[k] !== prev[k])) {
    const now = Date.now();
    useMinka.setState({ updatedAt: now, meta: track(prev, s, s.meta ?? emptyMeta(), now) });
  }
});

/** Non-persisted UI state shared across screens. */
interface UI {
  quickAdd: null | "habit" | "goal" | "task";
  editId: string | null;
  toast: string | null;
  /** Optional action shown on the toast (e.g. Undo). */
  toastAction: { label: string; run: () => void } | null;
  habitSel: string | null;
  selectHabit: (id: string) => void;
  openQuickAdd: (tab?: "habit" | "goal" | "task", editId?: string) => void;
  closeQuickAdd: () => void;
  showToast: (msg: string, action?: { label: string; run: () => void }) => void;
}
let toastTimer: ReturnType<typeof setTimeout> | undefined;
export const useUI = create<UI>()((set) => ({
  quickAdd: null,
  editId: null,
  toast: null,
  toastAction: null,
  habitSel: null,
  selectHabit: (habitSel) => set({ habitSel }),
  openQuickAdd: (tab = "habit", editId) => set({ quickAdd: tab, editId: editId ?? null }),
  closeQuickAdd: () => set({ quickAdd: null, editId: null }),
  showToast: (toast, action) => {
    clearTimeout(toastTimer);
    set({ toast, toastAction: action ?? null });
    toastTimer = setTimeout(() => set({ toast: null, toastAction: null }), action ? 6000 : 2600);
  },
}));

/** Run a destructive change and offer Undo on a toast; Undo restores the data exactly as it was. */
export function withUndo(message: string, undoLabel: string, change: () => void) {
  const s = useMinka.getState();
  const before = Object.fromEntries(DATA_KEYS.map((k) => [k, s[k]])) as Partial<Data>;
  change();
  useUI.getState().showToast(message, { label: undoLabel, run: () => useMinka.setState(before) });
}
