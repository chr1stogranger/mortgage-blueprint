import { describe, it, expect } from "vitest";
import { groupDigits, commaEdit, dollarText, parseCommaNumber } from "./liveComma.js";

describe("groupDigits", () => {
  it("groups as you go", () => {
    expect(groupDigits("100")).toBe("100");
    expect(groupDigits("1000")).toBe("1,000");
    expect(groupDigits("10000")).toBe("10,000");
    expect(groupDigits("1234567")).toBe("1,234,567");
  });
  it("leaves the decimal part as typed", () => {
    expect(groupDigits("1234.")).toBe("1,234.");
    expect(groupDigits("1234.50")).toBe("1,234.50");
    expect(groupDigits("0.125")).toBe("0.125");
  });
  it("keeps a sign and drops leading zeros", () => {
    expect(groupDigits("-12000")).toBe("-12,000");
    expect(groupDigits("007000")).toBe("7,000");
    expect(groupDigits("-")).toBe("-");
  });
  it("leaves anything that is not a number alone", () => {
    expect(groupDigits("abc")).toBe("abc");
    expect(groupDigits("1.2.3")).toBe("1.2.3");
  });
});

describe("commaEdit", () => {
  it("adds the comma at the fourth digit and keeps the caret at the end", () => {
    expect(commaEdit("1000", 4)).toEqual({ text: "1,000", caret: 5 });
    expect(commaEdit("10,0000", 7)).toEqual({ text: "100,000", caret: 7 });
  });
  it("keeps the caret after the same digit when typing in the middle", () => {
    // "1,|000" type 5 → "15000" caret after the 5
    expect(commaEdit("1,5000", 3)).toEqual({ text: "15,000", caret: 2 });
  });
  it("handles a deletion that removes a comma", () => {
    expect(commaEdit("1,00", 4)).toEqual({ text: "100", caret: 3 });
  });
  it("returns non-numbers unchanged", () => {
    expect(commaEdit("12a", 3)).toEqual({ text: "12a", caret: 3 });
  });
});

describe("parseCommaNumber", () => {
  it("reads commas and dollar signs", () => {
    expect(parseCommaNumber("$1,234.5")).toBe(1234.5);
    expect(Number.isNaN(parseCommaNumber(""))).toBe(true);
  });
});

describe("dollarText", () => {
  it("shows both cents whenever there are any", () => {
    expect(dollarText(118.6)).toBe("118.60");
    expect(dollarText(15208.4)).toBe("15,208.40");
    expect(dollarText(1234567.891)).toBe("1,234,567.89");
    expect(dollarText(20000)).toBe("20,000");
    expect(dollarText(0)).toBe("0");
    expect(dollarText("")).toBe("");
  });
});
