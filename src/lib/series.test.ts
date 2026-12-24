import { describe, expect, it } from "vitest";
import { countBy, habitDays, habitWeeks, layoutColumns, tasksDoneDays, weekdayRates } from "./series";
import type { Habit, Logs } from "./types";

const T = { ar: "x", en: "x" };
const daily: Habit = { id: "a", area: "health", slot: "fajr", icon: "x", name: T, type: "check" };
const fridays: Habit = { ...daily, id: "b", freq: { kind: "days", days: [5] } };
const end = new Date(2026, 11, 6); // Sunday
const logs: Logs = { a: { "2026-12-06": 1, "2026-12-05": 1 }, b: { "2026-12-04": 1 } };

describe("series", () => {
  it("habitDays: rate per day over due habits", () => {
    const s = habitDays([daily, fridays], logs, end, 3);
    expect(s.map((p) => p.key)).toEqual(["2026-12-04", "2026-12-05", "2026-12-06"]);
    expect(s.map((p) => [p.done, p.due])).toEqual([[1, 2], [1, 1], [1, 1]]);
  });
  it("habitWeeks: last week has 2 of 7 done for a daily habit", () => {
    const w = habitWeeks(daily, logs, end, 2);
    expect(w[1]).toMatchObject({ due: 7, done: 2 });
    expect(w[0]).toMatchObject({ due: 7, done: 0 });
  });
  it("weekdayRates: null for weekdays never due", () => {
    const r = weekdayRates(fridays, logs, end, 14);
    expect(r[5]).toBe(0.5);
    expect(r[1]).toBeNull();
  });
  it("tasksDoneDays counts by completedAt", () => {
    const s = tasksDoneDays([{ id: "t", title: T, done: true, completedAt: "2026-12-06" }, { id: "u", title: T, done: true }], end, 2);
    expect(s.map((x) => x.value)).toEqual([0, 1]);
  });
  it("countBy keeps first-seen order", () => {
    expect(countBy(["b", "a", "b"], (x) => x)).toEqual([{ id: "b", value: 2 }, { id: "a", value: 1 }]);
  });
  it("layoutColumns puts overlapping blocks side by side and lone blocks full width", () => {
    const r = layoutColumns([{ s: 9, d: 2 }, { s: 10, d: 1 }, { s: 13, d: 1 }]);
    expect(r.map((x) => [x.item.s, x.col, x.cols])).toEqual([[9, 0, 2], [10, 1, 2], [13, 0, 1]]);
  });
  it("layoutColumns reuses a free column", () => {
    const r = layoutColumns([{ s: 9, d: 3 }, { s: 9, d: 1 }, { s: 10, d: 1 }]);
    expect(r.map((x) => [x.item.s, x.item.d, x.col])).toEqual([[9, 3, 0], [9, 1, 1], [10, 1, 1]]);
  });
});
