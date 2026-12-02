import { describe, it, expect } from "vitest";
import { evalSheet, normalizeSheet, sheetRows, SHEET_MIN_ROWS, SHEET_MAX_ROWS } from "./miniSheet.js";

describe("normalizeSheet", () => {
  it("keeps real cells that hold something", () => {
    expect(normalizeSheet({ a1: " 5 ", B2: "=A1*2", D1: "x", A0: "x", A41: "x", C3: "", B9: 12, A2: { no: 1 } }))
      .toEqual({ A1: "5", B2: "=A1*2", B9: "12" });
  });
  it("is empty for anything that isn't a sheet", () => {
    expect(normalizeSheet(null)).toEqual({});
    expect(normalizeSheet("A1")).toEqual({});
  });
});

describe("sheetRows", () => {
  it("draws six rows, then one blank row under the last used", () => {
    expect(sheetRows({})).toBe(SHEET_MIN_ROWS);
    expect(sheetRows({ A3: "x" })).toBe(SHEET_MIN_ROWS);
    expect(sheetRows({ B6: "x" })).toBe(7);
    expect(sheetRows({ C40: "x" })).toBe(SHEET_MAX_ROWS);
  });
});

describe("evalSheet", () => {
  it("adds, subtracts, multiplies and divides cells", () => {
    const r = evalSheet({ B1: "450000", B2: "90000", C1: "=B1-B2", C2: "=B1+B2", C3: "=B2/B1", C4: "=B1*2" });
    expect(r.C1).toMatchObject({ type: "formula", value: 360000 });
    expect(r.C2.value).toBe(540000);
    expect(r.C3.value).toBeCloseTo(0.2);
    expect(r.C4.value).toBe(900000);
  });
  it("reads numbers the way they are typed", () => {
    const r = evalSheet({ A1: "$450,000", A2: "6.5%", A3: "850k", A4: "-1,250.50", A5: "=A1*20%" });
    expect(r.A1).toMatchObject({ type: "num", value: 450000, kind: "money" });
    expect(r.A2.value).toBeCloseTo(0.065);
    expect(r.A2.kind).toBe("pct");
    expect(r.A3.value).toBe(850000);
    expect(r.A4.value).toBe(-1250.5);
    expect(r.A5).toMatchObject({ value: 90000, kind: "money" });
  });
  it("treats everything else as a label", () => {
    const r = evalSheet({ A1: "Down payment", A2: "2-1 buydown", A3: "12/25" });
    expect(r.A1.type).toBe("text");
    expect(r.A2.type).toBe("text");
    expect(r.A3.type).toBe("text");
  });
  it("sums a range, counting blanks and labels as zero", () => {
    const r = evalSheet({ A1: "Fees", B1: "100", B2: "250.5", B4: "49.5", C1: "=sum(B1:B4)", C2: "=sum(A1:B4)", C3: "=b1+b3" });
    expect(r.C1.value).toBe(400);
    expect(r.C2.value).toBe(400);
    expect(r.C3.value).toBe(100);
  });
  it("follows formulas that point at formulas, whatever the order", () => {
    const r = evalSheet({ C1: "=C2*2", C2: "=B1+1", B1: "4" });
    expect(r.C2.value).toBe(5);
    expect(r.C1.value).toBe(10);
  });
  it("uses the loan's figures by name", () => {
    const r = evalSheet({ A1: "=price*20%", A2: "=price-A1" }, { price: { v: 500000, k: "money" } });
    expect(r.A1).toMatchObject({ value: 100000, kind: "money" });
    expect(r.A2.value).toBe(400000);
  });
  it("flags a formula it can't work out instead of guessing", () => {
    const r = evalSheet({ A1: "=A2", A2: "=A1", B1: "=5/0", B2: "=B1+1", B3: "=", B4: "=nope+1" });
    expect(r.A1).toMatchObject({ type: "error", error: "refers back to itself" });
    expect(r.A2.type).toBe("error");
    expect(r.B1.type).toBe("error");
    expect(r.B2).toMatchObject({ type: "error", error: "B1 has an error" });
    expect(r.B3.type).toBe("error");
    expect(r.B4.type).toBe("error");
  });
  it("leaves empty cells out", () => {
    expect(evalSheet({})).toEqual({});
    expect(evalSheet({ A1: "  " })).toEqual({});
  });
});
