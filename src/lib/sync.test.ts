import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Doc } from "./merge";

// Node has no localStorage; the sync keeps its backup there.
const mem = new Map<string, string>();
vi.stubGlobal("localStorage", {
  getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, String(v)),
  removeItem: (k: string) => void mem.delete(k), clear: () => mem.clear(), key: () => null, length: 0,
});

// An in-memory stand-in for the profiles table.
const cloud: { row: { id: string; data: Doc | null } | null } = { row: null };
vi.mock("./supabase", () => ({
  supabase: {
    auth: { getUser: async () => ({ data: { user: { id: "u1" } } }) },
    from: () => ({
      select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: cloud.row, error: null }) }) }),
      upsert: async (row: { id: string; data: Doc }) => { cloud.row = JSON.parse(JSON.stringify(row)); return { error: null }; },
    }),
  },
}));

const { useMinka } = await import("@/store/minka");
const { loadFromCloud, saveToCloud, resetSync } = await import("./sync");

const titles = () => useMinka.getState().tasks.map((t) => t.title.en);

describe("sync with the cloud (fake Supabase)", () => {
  beforeEach(() => {
    localStorage.clear();
    resetSync();
    cloud.row = null;
    useMinka.getState().reset();
    useMinka.getState().start("blank");
  });

  it("uploads this device's data when the cloud is empty", async () => {
    useMinka.getState().addTask({ title: { ar: "a", en: "local" }, done: false });
    expect(await loadFromCloud()).toBe("push");
    expect(cloud.row?.data?.tasks.map((t) => t.title.en)).toEqual(["local"]);
  });

  it("keeps an edit from another device and this device's own edit", async () => {
    const id = useMinka.getState().addTask({ title: { ar: "a", en: "shared" }, done: false });
    await loadFromCloud(); // both sides now hold "shared"

    // Another device renames the task later (its copy goes straight to the cloud).
    const other = JSON.parse(JSON.stringify(cloud.row!.data)) as Doc;
    other.tasks[0].title.en = "renamed elsewhere";
    other.meta.ts[`tasks:${id}`] = Date.now() + 10_000;
    other.updatedAt = Date.now() + 10_000;
    cloud.row!.data = other;

    // Meanwhile this device adds a different task, then saves.
    useMinka.getState().addTask({ title: { ar: "b", en: "added here" }, done: false });
    await saveToCloud();

    expect(titles()).toEqual(["renamed elsewhere", "added here"]);
    expect(cloud.row?.data?.tasks.map((t) => t.title.en)).toEqual(["renamed elsewhere", "added here"]);
  });

  it("a deletion on this device reaches the cloud and stays deleted", async () => {
    const id = useMinka.getState().addTask({ title: { ar: "a", en: "temp" }, done: false });
    await loadFromCloud();
    useMinka.getState().removeTask(id);
    await saveToCloud();

    expect(cloud.row?.data?.tasks).toEqual([]);
    await loadFromCloud();
    expect(titles()).toEqual([]);
  });

  it("keeps a backup of this device's copy before changing it", async () => {
    useMinka.getState().addTask({ title: { ar: "a", en: "mine" }, done: false });
    cloud.row = { id: "u1", data: { ...(JSON.parse(JSON.stringify(useMinka.getState())) as Doc), tasks: [{ id: "x", title: { ar: "x", en: "theirs" }, done: false }], meta: { ts: { "tasks:x": Date.now() + 5000 }, del: {} } } };
    expect(await loadFromCloud()).toBe("pull");
    expect(titles()).toContain("theirs");
    expect(localStorage.getItem("minka-backup")).toContain("mine");
  });
});
