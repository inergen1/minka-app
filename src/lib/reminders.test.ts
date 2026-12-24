import { describe, expect, it } from "vitest";
import { upcomingReminders } from "./reminders";
import type { Block, Habit, Task } from "./types";

const T = (s: string) => ({ ar: s, en: s });
const habits: Habit[] = [
  { id: "walk", area: "health", slot: "asr", icon: "x", name: T("Walk"), type: "check", remind: "15:30" },
  { id: "fri", area: "faith", slot: "dhuhr", icon: "x", name: T("Kahf"), type: "check", remind: "12:00", freq: { kind: "days", days: [5] } },
  { id: "silent", area: "health", slot: "asr", icon: "x", name: T("No reminder"), type: "check" },
];
const tasks: Task[] = [{ id: "t1", title: T("Done task"), done: true }];
const blocks: Block[] = [
  { id: "gym", dows: [0, 2], s: 18, d: 1, area: "health", title: T("Gym") },
  { id: "once", date: "2026-12-10", s: 9.5, d: 1, area: "work", title: T("Call") },
  { id: "doneTask", date: "2026-12-10", s: 11, d: 1, area: "work", title: T("x"), task: "t1" },
];
const body = { habit: "Time for your habit", block: "Starts in 15 minutes" };

describe("upcomingReminders", () => {
  // Wednesday 9 Dec 2026, 16:00
  const from = new Date(2026, 11, 9, 16, 0);
  const r = upcomingReminders({ habits, blocks, tasks }, from, 3, "en", body);
  const keys = r.map((x) => x.key);

  it("skips times already past today", () => { expect(keys).not.toContain("habit:walk:2026-12-09"); });
  it("includes daily habit reminders on the next days", () => {
    expect(keys).toContain("habit:walk:2026-12-10");
    expect(keys).toContain("habit:walk:2026-12-11");
  });
  it("respects habit days", () => { expect(keys).toContain("habit:fri:2026-12-11"); expect(keys.filter((k) => k.startsWith("habit:fri"))).toHaveLength(1); });
  it("fires 15 minutes before a block", () => {
    const call = r.find((x) => x.key === "block:once:2026-12-10")!;
    expect([call.at.getHours(), call.at.getMinutes()]).toEqual([9, 15]);
  });
  it("skips blocks of finished tasks and habits without a reminder time", () => {
    expect(keys.some((k) => k.includes("doneTask") || k.includes("silent"))).toBe(false);
  });
  it("is sorted by time", () => { expect(r.map((x) => +x.at)).toEqual([...r.map((x) => +x.at)].sort((a, b) => a - b)); });
});
