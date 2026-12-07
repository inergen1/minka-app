import { describe, expect, it } from "vitest";
import { parseBackup } from "./backup";

const area = { id: "health", icon: "x", name: { ar: "ص", en: "H" }, now: 5, before: 5, vision: { ar: "", en: "" } };

describe("parseBackup", () => {
  it("accepts the export format", () => {
    const b = parseBackup(JSON.stringify({ areas: [area], habits: [], goals: [], tasks: [], blocks: [], logs: {}, reviews: [] }));
    expect(b?.areas).toHaveLength(1);
    expect(b?.started).toBe(true);
  });
  it("accepts a raw persisted value ({ state })", () => {
    expect(parseBackup(JSON.stringify({ state: { areas: [area], habits: [], goals: [], tasks: [] } }))).not.toBeNull();
  });
  it("rejects junk", () => {
    expect(parseBackup("not json")).toBeNull();
    expect(parseBackup(JSON.stringify({ areas: [] , habits: [], goals: [], tasks: [] }))).toBeNull();
    expect(parseBackup(JSON.stringify({ areas: [{ name: "no id" }], habits: [], goals: [], tasks: [] }))).toBeNull();
  });
});
