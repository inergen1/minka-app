import { describe, expect, it } from "vitest";
import { resolveSync } from "./sync";

describe("resolveSync", () => {
  it("uploads when the cloud is empty and this device has data", () => {
    expect(resolveSync({ started: true, updatedAt: 5 }, null)).toBe("push");
    expect(resolveSync({ started: true, updatedAt: 5 }, { started: false })).toBe("push");
  });
  it("does nothing when neither side has data", () => {
    expect(resolveSync({ started: false, updatedAt: 0 }, null)).toBe("none");
  });
  it("a fresh device takes the cloud copy", () => {
    expect(resolveSync({ started: false, updatedAt: 0 }, { started: true, updatedAt: 1 })).toBe("pull");
  });
  it("keeps this device's data when it was edited after the cloud copy (offline edits are not lost)", () => {
    expect(resolveSync({ started: true, updatedAt: 200 }, { started: true, updatedAt: 100 })).toBe("push");
  });
  it("takes the cloud copy when it is newer", () => {
    expect(resolveSync({ started: true, updatedAt: 100 }, { started: true, updatedAt: 200 })).toBe("pull");
  });
  it("legacy data without timestamps goes to the cloud (the caller backs up the local copy first)", () => {
    expect(resolveSync({ started: true, updatedAt: 0 }, { started: true })).toBe("pull");
  });
});
