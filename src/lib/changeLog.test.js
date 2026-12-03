import { describe, it, expect } from "vitest";
import { fieldLabel, formatValue, describeField, describeChange, groupSessions, isQuietKey } from "./changeLog.js";

describe("fieldLabel", () => {
  it("uses the plain name for known fields", () => {
    expect(fieldLabel("salesPrice")).toBe("Purchase price");
    expect(fieldLabel("annualIns")).toBe("Insurance (yearly)");
  });
  it("spells out an unknown camelCase key", () => {
    expect(fieldLabel("refiCurEscrowIns")).toBe("Refi current escrow insurance");
  });
});

describe("formatValue", () => {
  it("money, percent, switches and blanks", () => {
    expect(formatValue("salesPrice", 850000)).toBe("$850,000");
    expect(formatValue("rate", 6.875)).toBe("6.875%");
    expect(formatValue("downPct", 20)).toBe("20%");
    expect(formatValue("creditScore", 740)).toBe("740");
    expect(formatValue("closingYear", 2027)).toBe("2027");
    expect(formatValue("includeEscrow", false)).toBe("off");
    expect(formatValue("hoa", null)).toBe("blank");
    expect(formatValue("loanType", "FHA")).toBe("FHA");
  });
});

describe("describeField", () => {
  it("a plain value reads before → after", () => {
    expect(describeField("salesPrice", { old: 800000, new: 850000 }))
      .toEqual([{ label: "Purchase price", from: "$800,000", to: "$850,000" }]);
  });
  it("a list says which row changed and how", () => {
    const old = [{ id: 1, bank: "HYSA - Andrew", value: 200000, forClosing: 90000 }];
    const now = [{ id: 1, bank: "HYSA - Andrew", value: 200000, forClosing: 100 }, { id: 2, bank: "Chase checking", value: 12000 }];
    const items = describeField("assets", { old, new: now });
    expect(items).toContainEqual({ label: "Assets", text: "added Chase checking ($12,000)", kind: "add" });
    expect(items).toContainEqual({ label: "Assets: HYSA - Andrew · For closing", from: "$90,000", to: "$100" });
  });
  it("a removed row", () => {
    expect(describeField("debts", { old: [{ id: 9, name: "Visa", balance: 3000 }], new: [] }))
      .toEqual([{ label: "Debts", text: "removed Visa ($3,000)", kind: "remove" }]);
  });
  it("an object field lists the keys inside it", () => {
    expect(describeField("sideNotes", { old: { lockDays: 30 }, new: { lockDays: 45 } }))
      .toEqual([{ label: "Side notes: Lock days", from: "30", to: "45" }]);
  });
});

describe("describeChange", () => {
  it("leaves out switches the app flips by itself", () => {
    expect(isQuietKey("autoJumboSwitch")).toBe(true);
    expect(isQuietKey("annualInsAuto")).toBe(true);
    expect(isQuietKey("salesPrice")).toBe(false);
    expect(describeChange({ field_diffs: { autoJumboSwitch: { old: false, new: true } } })).toBeNull();
    expect(describeChange({ field_diffs: { autoJumboSwitch: { old: false, new: true }, hoa: { old: 0, new: 250 } } }).items)
      .toEqual([{ label: "HOA", from: "$0", to: "$250" }]);
  });
});

describe("groupSessions", () => {
  const r = (id, t, who = "a@x.com", sc = "s1") => ({ id, created_at: t, changed_by_email: who, scenario_id: sc });
  it("one person's saves close together in one scenario are one session", () => {
    const g = groupSessions([r(3, "2026-12-02T10:10:00Z"), r(2, "2026-12-02T10:00:00Z"), r(1, "2026-12-02T08:00:00Z")]);
    expect(g.map(s => s.rows.map(x => x.id))).toEqual([[3, 2], [1]]);
    expect(g[0].start).toBe("2026-12-02T10:00:00Z");
  });
  it("another person or scenario starts a new one", () => {
    expect(groupSessions([r(2, "2026-12-02T10:01:00Z", "b@x.com"), r(1, "2026-12-02T10:00:00Z")]).length).toBe(2);
    expect(groupSessions([r(2, "2026-12-02T10:01:00Z", "a@x.com", "s2"), r(1, "2026-12-02T10:00:00Z")]).length).toBe(2);
  });
});
