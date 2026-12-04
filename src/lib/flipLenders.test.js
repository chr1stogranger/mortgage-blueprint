// src/lib/flipLenders.test.js — lender presets, the NEW-tab rule and the lender list.
import { describe, it, expect } from "vitest";
import { FLIP_LENDERS, flipLender, flipProjects, lenderPatch, sheetAge } from "./flipLenders.js";
import { flipSizing } from "./flip.js";
import { nextNewKeys, seenKey } from "./newTabs.js";
import { addContact, cleanContacts, bccOf } from "./flipContacts.js";

describe("LendSure preset (cheat sheet, Dec 2026)", () => {
  const ls = flipLender("lendsure");
  it("steps LTC up with experience and credit", () => {
    expect(ls.ltc({ projects: 0, fico: 760 })).toBe(80);
    expect(ls.ltc({ projects: 2, fico: 760 })).toBe(80);
    expect(ls.ltc({ projects: 3, fico: 680 })).toBe(85);
    expect(ls.ltc({ projects: 4, fico: 700 })).toBe(90);
  });
  it("counts flips, fix-and-holds and builds as projects", () => {
    expect(flipProjects({ flips: 1, refiHolds: 1, groundUp: 1, rentals: 9 })).toBe(3);
  });
  it("sizes their own worked example: $400K + $100K at 80% LTC is a $400K loan, $300K at closing", () => {
    const flip = { ...lenderPatch(ls, { exp: {}, fico: 700 }), rehab: 100000, arv: 700000 };
    const s = flipSizing({ price: 400000, flip, state: "Arizona" });
    expect(s.loan).toBe(400000);
    expect(s.base).toBe(300000);
    expect(s.down).toBe(100000);
    expect(s.binding).toBe("ltc");
  });
  it("caps at 65% of ARV in a judicial state, 70% elsewhere (their $571,429 / $615,385)", () => {
    const flip = { ...lenderPatch(ls, {}), rehab: 100000, arv: 600000 };
    expect(flipSizing({ price: 400000, flip, state: "Florida" }).max).toBeCloseTo(390000, 6);
    expect(flipSizing({ price: 400000, flip, state: "California" }).max).toBe(400000);
    expect(Math.round(400000 / 0.7)).toBe(571429);
  });
});

describe("presets", () => {
  it("each carries its sheet date and a reason for every limit", () => {
    for (const l of FLIP_LENDERS) {
      expect(l.sheet).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(typeof l.ltc({ projects: 0, fico: 700 })).toBe("number");
    }
  });
  it("calls a sheet over a year old stale", () => {
    expect(sheetAge("2024-09-23", new Date("2026-12-04")).stale).toBe(true);
    expect(sheetAge("2026-12-02", new Date("2026-12-04")).stale).toBe(false);
  });
  it("Park Place reproduces 45 Cerritos: $1.24M at 80% of cost", () => {
    const flip = { ...lenderPatch(flipLender("parkplace"), {}), rehab: 250000, arv: 2200000 };
    const s = flipSizing({ price: 1300000, flip, state: "California" });
    expect(s.loan).toBe(1240000);
    expect(flip.interestOn).toBe("full");
  });
  it("picking no lender only clears the pick", () => {
    expect(lenderPatch(null)).toEqual({ lender: "" });
  });
});

describe("NEW on add-on tabs", () => {
  const base = ["overview", "compare", "learn", "overview-setup", "overview-payment"];
  it("marks a tab the person's edit added", () => {
    expect(nextNewKeys({ prev: base, next: [...base, "flipdeal"] })).toEqual(["flipdeal"]);
  });
  it("ignores tabs that load in, and anything while a file is settling", () => {
    expect(nextNewKeys({ prev: base, next: [...base, "timeline", "notes", "workspace"] })).toEqual([]);
    expect(nextNewKeys({ prev: base, next: [...base, "reo"], settling: true })).toEqual([]);
    expect(nextNewKeys({ prev: null, next: [...base, "reo"] })).toEqual([]);
  });
  it("drops a tab that goes away, and one that was opened", () => {
    expect(nextNewKeys({ prev: [...base, "reo"], next: base, marked: ["reo"] })).toEqual([]);
    expect(seenKey(["reo", "overview-reo"], "reo")).toEqual(["overview-reo"]);
  });
  it("marks the jump-list row too", () => {
    expect(nextNewKeys({ prev: base, next: [...base, "reo", "overview-reo"] })).toEqual(["reo", "overview-reo"]);
  });
});

describe("the lender list", () => {
  it("adds a lender ticked, refuses a repeat or a bad address", () => {
    const a = addContact([], { name: "LendSure", email: " Raymond@Example.com " });
    expect(a.list).toEqual([{ name: "LendSure", email: "raymond@example.com", on: true }]);
    expect(addContact(a.list, { email: "raymond@example.com" }).error).toBeTruthy();
    expect(addContact(a.list, { email: "nope" }).error).toBeTruthy();
  });
  it("BCCs only the ticked ones, and cleans what was saved", () => {
    const list = cleanContacts([{ email: "a@x.com", on: true }, { email: "b@x.com" }, { email: "A@x.com", on: true }, { email: "bad" }]);
    expect(list.map((c) => c.email)).toEqual(["a@x.com", "b@x.com"]);
    expect(bccOf(list)).toEqual(["a@x.com"]);
  });
});
