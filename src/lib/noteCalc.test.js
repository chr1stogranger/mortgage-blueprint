import { describe, it, expect } from "vitest";
import { evalCalcLines, formatCalc } from "./noteCalc.js";

const one = (line, vars) => evalCalcLines(line, vars)[0];
const shown = (line, vars) => { const r = one(line, vars); return formatCalc(r.value, r.kind); };

describe("noteCalc", () => {
 it("works the Mill Valley tax bill example", () => {
  const rows = evalCalcLines([
   "adValorem = 1% + 0.1003% + 0.0185%",
   "fixed = $5,263.00 - 1,309.36 - 131.20 - 24.20",
   "newTax = price * adValorem + fixed",
  ].join("\n"), { price: { v: 1250000, k: "money" } });
  expect(formatCalc(rows[0].value, rows[0].kind)).toBe("1.1188%");
  expect(formatCalc(rows[1].value, rows[1].kind)).toBe("$3,798.24");
  expect(formatCalc(rows[2].value, rows[2].kind)).toBe("$17,783.24");
 });

 it("parses literals with commas, $, %, k and m", () => {
  expect(one("1,250,000").value).toBe(1250000);
  expect(shown("$850k")).toBe("$850,000.00");
  expect(one("1.2m").value).toBe(1200000);
  expect(shown("20% of 850k")).toBe("170,000");
 });

 it("keeps function argument commas apart from thousands commas", () => {
  expect(one("sum(1,2,3)").value).toBe(6);
  expect(one("sum(1,000, 2)").value).toBe(1002);
  expect(one("max(1, 2,500)").value).toBe(2500);
 });

 it("handles precedence, parens, powers and unary minus", () => {
  expect(one("2 + 3 * 4").value).toBe(14);
  expect(one("(2 + 3) * 4").value).toBe(20);
  expect(one("2 ^ 3 ^ 2").value).toBe(512);
  expect(one("-2 * -3").value).toBe(6);
  expect(one("10 × 3 ÷ 2").value).toBe(15);
 });

 it("computes a mortgage payment with pmt", () => {
  expect(shown("pmt(6.5%, 30, 800k)")).toBe("$5,056.54");
  expect(shown("pmt(6.5, 30, 800000)")).toBe("$5,056.54");
  expect(shown("round(pmt(0%, 30, 360000))")).toBe("$1,000.00");
 });

 it("supports labels, comments, ans and prose without throwing", () => {
  const rows = evalCalcLines("# bill\nTotal tax: 2,631.50 * 2\nans / 12\ncall the county Monday\n\n12:30");
  expect(rows[0].value).toBeNull();
  expect(rows[1].value).toBe(5263);
  expect(rows[2].value).toBeCloseTo(438.5833, 4);
  expect(rows[3]).toEqual({ value: null, error: null });
  expect(rows[4].value).toBeNull();
  expect(rows[5].value).toBeNull();
 });

 it("flags broken math but never throws", () => {
  expect(one("5 / 0").error).toBe("divide by zero");
  expect(one("2 + ").error).toBeTruthy();
  expect(one("x * 2").value).toBeNull();
 });

 it("reads scenario variables case-insensitively", () => {
  expect(one("LOAN / 2", { loan: { v: 500000, k: "money" } }).value).toBe(250000);
 });

 it("formats kinds", () => {
  expect(formatCalc(-1234.5, "money")).toBe("-$1,234.50");
  expect(formatCalc(0.0125, "pct")).toBe("1.25%");
  expect(formatCalc(1234.5678, "num")).toBe("1,234.57");
  expect(formatCalc(null, "num")).toBe("");
 });
});
