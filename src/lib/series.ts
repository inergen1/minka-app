import { addDays, key, sod } from "./dates";
import { isDone, isDue } from "./habits";
import type { Habit, Logs, Task } from "./types";

export interface DayPoint { key: string; date: Date; due: number; done: number; rate: number }

/** Share of due habits done on each of the last `n` days (oldest first, ending at `end`). */
export function habitDays(habits: Habit[], logs: Logs, end: Date, n: number): DayPoint[] {
  return Array.from({ length: n }, (_, i) => {
    const date = addDays(sod(end), i - n + 1);
    const due = habits.filter((h) => isDue(h, date));
    const done = due.filter((h) => isDone(logs, h, date)).length;
    return { key: key(date), date, due: due.length, done, rate: due.length ? done / due.length : 0 };
  });
}

/** One habit, completion per week for the last `weeks` weeks (weeks ending at `end`). */
export function habitWeeks(h: Habit, logs: Logs, end: Date, weeks: number) {
  return Array.from({ length: weeks }, (_, w) => {
    let due = 0, done = 0;
    for (let i = 0; i < 7; i++) {
      const d = addDays(sod(end), -((weeks - 1 - w) * 7 + (6 - i)));
      if (!isDue(h, d)) continue;
      due++;
      if (isDone(logs, h, d)) done++;
    }
    return { due, done, rate: due ? done / due : 0, start: addDays(sod(end), -((weeks - 1 - w) * 7 + 6)) };
  });
}

/** One habit, completion rate by weekday (index = JS getDay) over the last `days` days. */
export function weekdayRates(h: Habit, logs: Logs, end: Date, days = 84) {
  const due = Array(7).fill(0), done = Array(7).fill(0);
  for (let k = 0; k < days; k++) {
    const d = addDays(sod(end), -k);
    if (!isDue(h, d)) continue;
    due[d.getDay()]++;
    if (isDone(logs, h, d)) done[d.getDay()]++;
  }
  return due.map((n, i) => (n ? done[i] / n : null));
}

/** Tasks completed per day over the last `n` days (needs completedAt). */
export function tasksDoneDays(tasks: Task[], end: Date, n: number) {
  const counts = new Map<string, number>();
  for (const t of tasks) if (t.done && t.completedAt) counts.set(t.completedAt, (counts.get(t.completedAt) ?? 0) + 1);
  return Array.from({ length: n }, (_, i) => {
    const date = addDays(sod(end), i - n + 1);
    return { key: key(date), date, value: counts.get(key(date)) ?? 0 };
  });
}

/** Group a list into counts by a key, keeping first-seen order. */
export function countBy<T>(xs: T[], f: (x: T) => string) {
  const m = new Map<string, number>();
  for (const x of xs) m.set(f(x), (m.get(f(x)) ?? 0) + 1);
  return [...m.entries()].map(([id, value]) => ({ id, value }));
}

/** Overlapping time blocks laid out in side-by-side columns (like a calendar day). */
export function layoutColumns<T extends { s: number; d: number }>(items: T[]) {
  const sorted = [...items].sort((a, b) => a.s - b.s || b.d - a.d);
  const out: { item: T; col: number; cols: number }[] = [];
  let group: { item: T; col: number; cols: number }[] = [], groupEnd = -Infinity;
  const flush = () => { const n = Math.max(...group.map((g) => g.col)) + 1; group.forEach((g) => (g.cols = n)); out.push(...group); group = []; };
  for (const item of sorted) {
    if (group.length && item.s >= groupEnd) flush();
    const ends: number[] = [];
    group.forEach((g) => { ends[g.col] = Math.max(ends[g.col] ?? -Infinity, g.item.s + g.item.d); });
    let col = ends.findIndex((e) => e <= item.s);
    if (col < 0) col = ends.length;
    group.push({ item, col, cols: 1 });
    groupEnd = Math.max(groupEnd, item.s + item.d);
  }
  if (group.length) flush();
  return out;
}
