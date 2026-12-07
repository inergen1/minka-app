import { describe, expect, it } from "vitest";
import { key } from "./dates";
import { goalStats } from "./goals";
import { doneBetween, taskStats } from "./tasks";
import type { Goal, Task } from "./types";

const T = (ar: string) => ({ ar, en: ar });
const goal = (id: string, due: string, extra: Partial<Goal> = {}): Goal =>
  ({ id, area: "health", horizon: "quarter", start: "2026-01-01", due, title: T(id), ...extra });

describe("goalStats", () => {
  it("counts a finished goal as completed and never as overdue (progress is 0..1, not 0..100)", () => {
    const goals = [
      goal("done", "2026-01-31", { metric: { cur: 10, target: 10, unit: T("km") } }),
      goal("late", "2026-01-31", { metric: { cur: 2, target: 10, unit: T("km") } }),
      goal("open", "2027-01-31", { metric: { cur: 5, target: 10, unit: T("km") } }),
      goal("child", "2026-01-31", { parent: "open" }),
    ];
    const s = goalStats(goals, [], "2026-12-05");
    expect(s).toEqual({ total: 3, completed: 1, overdue: 1, notStarted: 0, avgPct: Math.round(((1 + 0.2 + 0.5) / 3) * 100) });
  });
  it("is all zeros with no goals", () => {
    expect(goalStats([], [], "2026-12-05")).toEqual({ total: 0, completed: 0, overdue: 0, notStarted: 0, avgPct: 0 });
  });
});

describe("taskStats", () => {
  const tasks: Task[] = [
    { id: "a", title: T("a"), done: false, due: "2026-12-05" },
    { id: "b", title: T("b"), done: false, due: "2026-12-04" },
    { id: "c", title: T("c"), done: true, due: "2026-12-01" },
    { id: "d", title: T("d"), done: false },
  ];
  it("uses the local date key, so a task due today is today's (not yesterday's in UTC+3)", () => {
    expect(taskStats(tasks, "2026-12-05")).toEqual({ total: 4, done: 1, dueToday: 1, overdue: 1, pct: 25 });
  });
  it("local midnight in Riyadh keeps the same calendar day", () => {
    const d = new Date(2026, 11, 5); // local midnight
    expect(key(d)).toBe("2026-12-05");
  });
});

describe("doneBetween", () => {
  it("counts only tasks completed inside the week", () => {
    const tasks: Task[] = [
      { id: "in", title: T("in"), done: true, completedAt: "2026-12-03" },
      { id: "old", title: T("old"), done: true, completedAt: "2026-11-20" },
      { id: "legacy", title: T("legacy"), done: true },
      { id: "open", title: T("open"), done: false },
    ];
    expect(doneBetween(tasks, "2026-11-29", "2026-12-05").map((t) => t.id)).toEqual(["in"]);
  });
});
