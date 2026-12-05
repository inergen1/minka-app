import type { Task } from "./types";

/** A task is late when it is open and its due date (yyyy-mm-dd, local) is before today. */
export const isOverdue = (t: Task, todayKey: string) => !t.done && !!t.due && t.due < todayKey;

export function taskStats(tasks: Task[], todayKey: string) {
  const total = tasks.length, done = tasks.filter((t) => t.done).length;
  return {
    total,
    done,
    dueToday: tasks.filter((t) => !t.done && t.due === todayKey).length,
    overdue: tasks.filter((t) => isOverdue(t, todayKey)).length,
    pct: total ? Math.round((done / total) * 100) : 0,
  };
}

/** Tasks finished in [fromKey, toKey] (inclusive). Tasks done before completedAt existed are not counted. */
export const doneBetween = (tasks: Task[], fromKey: string, toKey: string) =>
  tasks.filter((t) => t.done && !!t.completedAt && t.completedAt >= fromKey && t.completedAt <= toKey);
