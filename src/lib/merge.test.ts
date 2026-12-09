import { describe, expect, it } from "vitest";
import { emptyMeta, merge, sameData, track, type Doc } from "./merge";
import type { Task } from "./types";

const T = (s: string) => ({ ar: s, en: s });
const task = (id: string, title = id, done = false): Task => ({ id, title: T(title), done });
const base = (): Doc => ({
  started: true, areas: [], habits: [], goals: [], blocks: [], reviews: [],
  tasks: [task("a"), task("b")], logs: { h1: { "2026-12-01": 1 } }, updatedAt: 100, meta: emptyMeta(),
});
/** Apply an edit the way the store does: new data + tracked meta. */
const edit = (d: Doc, change: Partial<Doc>, now: number): Doc => {
  const next = { ...d, ...change };
  return { ...next, updatedAt: now, meta: track(d, next, d.meta, now) };
};

describe("per-record merge", () => {
  it("keeps edits to different records made on two devices", () => {
    const start = base();
    const phone = edit(start, { tasks: [task("a", "A from phone"), task("b")] }, 200);
    const laptop = edit(start, { tasks: [task("a"), task("b", "B from laptop")] }, 300);
    const m = merge(phone, laptop);
    expect(m.tasks.map((t) => t.title.en)).toEqual(["A from phone", "B from laptop"]);
    expect(merge(laptop, phone).tasks.map((t) => t.title.en)).toEqual(["A from phone", "B from laptop"]);
  });

  it("the newer edit of the same record wins", () => {
    const start = base();
    const phone = edit(start, { tasks: [task("a", "old"), task("b")] }, 200);
    const laptop = edit(start, { tasks: [task("a", "new"), task("b")] }, 300);
    expect(merge(phone, laptop).tasks[0].title.en).toBe("new");
  });

  it("a deletion wins over an older edit, and a newer edit wins over a deletion", () => {
    const start = base();
    const del = edit(start, { tasks: [task("b")] }, 300);
    const olderEdit = edit(start, { tasks: [task("a", "edited"), task("b")] }, 200);
    expect(merge(olderEdit, del).tasks.map((t) => t.id)).toEqual(["b"]);
    const newerEdit = edit(start, { tasks: [task("a", "edited"), task("b")] }, 400);
    expect(merge(newerEdit, del).tasks.map((t) => t.id)).toEqual(["a", "b"]);
  });

  it("adds records created on either device", () => {
    const start = base();
    const phone = edit(start, { tasks: [...start.tasks, task("p")] }, 200);
    const laptop = edit(start, { tasks: [...start.tasks, task("l")] }, 300);
    expect(merge(phone, laptop).tasks.map((t) => t.id)).toEqual(["a", "b", "p", "l"]);
  });

  it("merges habit logs entry by entry, including un-ticking", () => {
    const start = base();
    const phone = edit(start, { logs: { h1: { "2026-12-01": 1, "2026-12-02": 1 } } }, 200);
    const laptop = edit(start, { logs: { h1: {} } }, 300); // un-ticked Dec 1 later
    expect(merge(phone, laptop).logs).toEqual({ h1: { "2026-12-02": 1 } });
  });

  it("legacy copies without record times fall back to the copy edited last", () => {
    const a = { ...base(), tasks: [task("a", "A1")], updatedAt: 100 };
    const b = { ...base(), tasks: [task("a", "A2")], updatedAt: 200 };
    expect(merge(a, b).tasks[0].title.en).toBe("A2");
    expect(merge(b, a).tasks[0].title.en).toBe("A2");
  });

  it("is idempotent", () => {
    const start = base();
    const x = edit(start, { tasks: [task("a", "x"), task("c")] }, 500);
    const m = merge(x, start);
    expect(sameData(merge(m, m), m)).toBe(true);
    expect(sameData(merge(m, x), m)).toBe(true);
  });
});
