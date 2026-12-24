import { describe, expect, it } from "vitest";
import { useMinka } from "./minka";

describe("task editing", () => {
  it("keeps the scheduled block in step and removes it with the task", () => {
    const s = useMinka.getState();
    s.start("blank");
    const id = s.addTask({ area: "health", title: { ar: "أ", en: "A" }, done: false });
    useMinka.getState().schedule(id, "2026-10-18", 9);
    useMinka.getState().updateTask(id, { title: { ar: "ب", en: "B" }, area: "work" });
    const b = useMinka.getState().blocks.find((x) => x.task === id)!;
    expect(b.title.en).toBe("B");
    expect(b.area).toBe("work");
    useMinka.getState().removeTask(id);
    expect(useMinka.getState().tasks.some((x) => x.id === id)).toBe(false);
    expect(useMinka.getState().blocks.some((x) => x.task === id)).toBe(false);
  });
});

describe("store v2", () => {
  it("records when a task was completed and clears it when reopened", () => {
    useMinka.getState().start("blank");
    const id = useMinka.getState().addTask({ area: "health", title: { ar: "أ", en: "A" }, done: false });
    useMinka.getState().toggleTask(id);
    expect(useMinka.getState().tasks.find((x) => x.id === id)?.completedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    useMinka.getState().toggleTask(id);
    expect(useMinka.getState().tasks.find((x) => x.id === id)?.completedAt).toBeUndefined();
  });
  it("edits the vision only in the current language", () => {
    useMinka.getState().start("blank");
    const a = useMinka.getState().areas[0];
    useMinka.setState({ lang: "en" });
    useMinka.getState().setVision(a.id, "Fit");
    const v = useMinka.getState().areas[0].vision;
    expect(v.en).toBe("Fit");
    expect(v.ar).toBe(a.vision.ar);
  });
  it("Undo restores data removed by withUndo", async () => {
    const { withUndo, useUI } = await import("./minka");
    useMinka.getState().start("blank");
    const id = useMinka.getState().addTask({ area: "health", title: { ar: "أ", en: "A" }, done: false });
    withUndo("deleted", "undo", () => useMinka.getState().removeTask(id));
    expect(useMinka.getState().tasks.some((x) => x.id === id)).toBe(false);
    useUI.getState().toastAction!.run();
    expect(useMinka.getState().tasks.some((x) => x.id === id)).toBe(true);
  });
});
