import { describe, it, expect } from "vitest";
import { saveUndo, loadUndo, clearUndo } from "./settleUndo.js";

const tab = () => { const m = {}; return { getItem: (k) => m[k] ?? null, setItem: (k, v) => { m[k] = v; }, removeItem: (k) => { delete m[k]; } }; };
const undo = { id: "s1", before: { escrowFee: 1500, settled: null }, note: { was: null, text: "" } };

describe("Undo for a settlement statement after a reload", () => {
  it("comes back for the same scenario while that read's fees are on it", () => {
    const s = tab();
    saveUndo(undo, "2026-12-15T20:00:00.000Z", s);
    expect(loadUndo("s1", "2026-12-15T20:00:00.000Z", s)).toEqual(undo);
    expect(loadUndo("s2", "2026-12-15T20:00:00.000Z", s)).toBe(null);
    expect(loadUndo("s1", "2026-12-16T20:00:00.000Z", s)).toBe(null); // read again since
    expect(loadUndo("s1", undefined, s)).toBe(null); // no statement on it any more
  });
  it("the next read replaces it, and Undo clears it", () => {
    const s = tab();
    saveUndo(undo, "a", s); saveUndo({ ...undo, id: "s2" }, "b", s);
    expect(loadUndo("s1", "a", s)).toBe(null);
    clearUndo(s);
    expect(loadUndo("s2", "b", s)).toBe(null);
  });
  it("a tab that will not store is not an error", () => {
    const full = { getItem: () => "{", setItem: () => { throw new Error("full"); }, removeItem: () => {} };
    expect(() => saveUndo(undo, "a", full)).not.toThrow();
    expect(loadUndo("s1", "a", full)).toBe(null);
    expect(loadUndo("s1", "a", null)).toBe(null);
  });
});
