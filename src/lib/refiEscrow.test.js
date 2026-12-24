import { describe, it, expect } from "vitest";
import { refiEscrowNote, refiEscrowShift, refiShiftRow } from "./refiEscrow.js";

// Made-up bills: tax $700 and insurance $130 a month.
const cur = { tax: 700, ins: 130 }, nw = cur;
const fmt = (v) => `$${Math.round(v).toLocaleString("en-US")}`;
const both = { tax: true, ins: true }, none = { tax: false, ins: false };
const note = (curIn, newIn) => refiEscrowNote({ cur, nw, curIn, newIn, fmt });
const shift = (curIn, newIn) => refiEscrowShift({ cur, nw, curIn, newIn });

describe("tax and insurance on the two sides of a refinance", () => {
  it("in both payments: nothing moved, nothing to say", () => {
    expect(shift(both, both)).toBe(0);
    expect(note(both, both)).toBe("");
  });
  it("in the current payment only: the drop is not savings", () => {
    expect(shift(both, none)).toBe(830);
    const t = note(both, none);
    expect(t).toContain("drops by $830/mo");
    expect(t).toContain("not savings");
    expect(t).not.toContain("both the current");
    expect(refiShiftRow(830)).toEqual({ label: "Tax / insurance you now pay yourself", amount: -830 });
  });
  it("in the new payment only: the rise is not a cost", () => {
    expect(shift(none, both)).toBe(-830);
    expect(note(none, both)).toContain("not an added cost");
    expect(refiShiftRow(-830).amount).toBe(830);
  });
  it("in neither: paid separately on both", () => {
    expect(shift(none, none)).toBe(0);
    expect(note(none, none)).toContain("paid separately on both the current and the new loan");
    expect(refiShiftRow(0)).toBe(null);
  });
  it("tax and insurance each follow their own switches", () => {
    const t = note(both, { tax: true, ins: false });
    expect(shift(both, { tax: true, ins: false })).toBe(130);
    expect(t).toContain("Insurance ($130/mo) is in the current payment and not in the new one");
    expect(t).toContain("Tax ($700/mo) is in both payments");
  });
});
