// src/lib/vaEntitlement.test.js
//
// VA entitlement and the service check. Expected values are worked by hand
// from va.gov's loan limits and eligibility pages (read 2026-12-06), not by
// running the code under test.

import { describe, it, expect } from "vitest";
import {
  vaEntitlement, vaMinDownPct, vaServiceCheck, normalizeVaElig, DEFAULT_VA_ELIG, VA_ERAS,
} from "./vaEntitlement.js";

describe("vaEntitlement", () => {
  it("matches va.gov's own example: $900,000 limit, $50,000 used", () => {
    const e = vaEntitlement({ status: "partial", charged: 50000, countyLimit1Unit: 900000, price: 700000, loanWithFee: 715000 });
    expect(e.maxGuaranty).toBe(225000);
    expect(e.left).toBe(175000);
    expect(e.zeroDownMax).toBe(700000);
    expect(e.downNeeded).toBe(0);
    expect(e.chargedIsEstimate).toBe(false);
  });

  it("works the mockup's Alameda file: $1,249,125 limit, $120,000 used, $950,000 price", () => {
    const e = vaEntitlement({ status: "partial", charged: 120000, countyLimit1Unit: 1249125, price: 950000, loanWithFee: 935000 });
    expect(e.maxGuaranty).toBeCloseTo(312281.25, 2);
    expect(e.left).toBeCloseTo(192281.25, 2);
    expect(e.zeroDownMax).toBeCloseTo(769125, 2);
    // 25% of 950,000 = 237,500, less 192,281.25 left
    expect(e.downNeeded).toBeCloseTo(45218.75, 2);
    expect(e.downNeededPct).toBeCloseTo(4.7599, 3);
    expect(vaMinDownPct(e)).toBe(4.76);
  });

  it("full entitlement has no limit and no down payment", () => {
    const e = vaEntitlement({ status: "full", charged: 99999, countyLimit1Unit: 832750, price: 2500000, loanWithFee: 2550000 });
    expect(e.full).toBe(true);
    expect(e.zeroDownMax).toBeNull();
    expect(e.downNeeded).toBe(0);
    expect(vaMinDownPct(e)).toBe(0);
  });

  it("with nothing typed gives no figure, never a guess", () => {
    const e = vaEntitlement({ status: "partial", charged: null, priorLoan: null, countyLimit1Unit: 832750, price: 600000, loanWithFee: 600000 });
    expect(e.needsCharged).toBe(true);
    expect(e.left).toBeNull();
    expect(e.zeroDownMax).toBeNull();
    expect(e.downNeeded).toBeNull();
    expect(vaMinDownPct(e)).toBe(0);
  });

  it("estimates the charged amount as 25% of the old loan until the COE figure is typed", () => {
    const e = vaEntitlement({ status: "partial", priorLoan: 480000, countyLimit1Unit: 1249125, price: 950000, loanWithFee: 935000 });
    expect(e.charged).toBe(120000);
    expect(e.chargedIsEstimate).toBe(true);
    expect(e.zeroDownMax).toBeCloseTo(769125, 2);
    const typed = vaEntitlement({ status: "partial", charged: 100000, priorLoan: 480000, countyLimit1Unit: 1249125, price: 950000, loanWithFee: 935000 });
    expect(typed.charged).toBe(100000);
    expect(typed.chargedIsEstimate).toBe(false);
  });

  it("needs the county before it can say anything", () => {
    const e = vaEntitlement({ status: "partial", charged: 50000, countyLimit1Unit: null, price: 600000, loanWithFee: 600000 });
    expect(e.needsCounty).toBe(true);
    expect(e.zeroDownMax).toBeNull();
    expect(e.downNeeded).toBeNull();
  });

  it("never lets entitlement left go below zero", () => {
    const e = vaEntitlement({ status: "partial", charged: 300000, countyLimit1Unit: 832750, price: 400000, loanWithFee: 400000 });
    expect(e.left).toBe(0);
    expect(e.zeroDownMax).toBe(0);
    expect(e.downNeeded).toBe(100000);
  });

  it("flags a loan of $144,000 or less and gives no down payment figure", () => {
    const e = vaEntitlement({ status: "partial", charged: 20000, countyLimit1Unit: 832750, price: 150000, loanWithFee: 144000 });
    expect(e.smallLoan).toBe(true);
    expect(e.downNeeded).toBeNull();
    expect(vaEntitlement({ status: "partial", charged: 20000, countyLimit1Unit: 832750, price: 150000, loanWithFee: 144001 }).smallLoan).toBe(false);
  });
});

describe("normalizeVaElig", () => {
  it("fills defaults and drops unknown values", () => {
    expect(normalizeVaElig(null)).toEqual({ ...DEFAULT_VA_ELIG, service: { ...DEFAULT_VA_ELIG.service } });
    const v = normalizeVaElig({ status: "partial", reason: "kept", charged: "120000", priorLoan: "", coe: "bogus", service: { who: "veteran", era: "1990", months: 48, exception: "" } });
    expect(v.status).toBe("partial");
    expect(v.reason).toBe("kept");
    expect(v.charged).toBe(120000);
    expect(v.priorLoan).toBeNull();
    expect(v.coe).toBe("");
    expect(v.service.months).toBe(48);
    expect(normalizeVaElig({ status: "weird", reason: "x" })).toMatchObject({ status: "full", reason: "" });
  });
});

describe("vaServiceCheck", () => {
  const vet = (era, months, days, exception = "") => vaServiceCheck({ who: "veteran", era, months, days, exception });

  it("always ends on the Certificate of Eligibility", () => {
    expect(vet("1990", 48).rule).toMatch(/Certificate of Eligibility is what counts\.$/);
    expect(vaServiceCheck({}).rule).toMatch(/Certificate of Eligibility is what counts\.$/);
  });

  it("Aug 2, 1990 to today: 24 months, or the full call-up of 90 days", () => {
    expect(vet("1990", 24).key).toBe("meets");
    expect(vet("1990", 23).key).toBe("ask");     // could be a full call-up
    expect(vet("1990", 0, 89).key).toBe("short");
    expect(vet("1990", 0, 89, "medical").key).toBe("exception");
  });
  it("Sep 8, 1980 to Aug 1, 1990: 24 months, or the full call-up of 181 days", () => {
    expect(vet("1980", 24).key).toBe("meets");
    expect(vet("1980", 0, 181).key).toBe("ask");
    expect(vet("1980", 0, 180).key).toBe("short");
  });
  it("the older eras use their own day counts", () => {
    const cases = { 1975: 181, 1964: 90, 1955: 181, 1950: 90, 1947: 181, 1940: 90 };
    for (const [era, need] of Object.entries(cases)) {
      expect(vet(era, 0, need).key).toBe("meets");
      expect(vet(era, 0, need - 1).key).toBe("short");
    }
    expect(VA_ERAS).toHaveLength(8);
  });
  it("active duty needs 90 days", () => {
    expect(vaServiceCheck({ who: "active", days: 90 }).key).toBe("meets");
    expect(vaServiceCheck({ who: "active", days: 89 }).key).toBe("short");
  });
  it("Guard and Reserve: 90 days of active duty, or 6 years", () => {
    expect(vaServiceCheck({ who: "guard", days: 90 }).key).toBe("meets");
    expect(vaServiceCheck({ who: "reserve", months: 72 }).key).toBe("meets");
    expect(vaServiceCheck({ who: "reserve", days: 60 }).key).toBe("short");
  });
  it("surviving spouses and other than honorable go to VA", () => {
    expect(vaServiceCheck({ who: "spouse" }).key).toBe("ask");
    expect(vet("1990", 48, 0, "oth").key).toBe("ask");
  });
  it("asks when nothing is typed", () => {
    expect(vaServiceCheck({ who: "veteran", era: "1990" })).toMatchObject({ key: "ask", waiting: true });
    expect(vaServiceCheck({ who: "spouse" }).waiting).toBe(false);
    expect(vaServiceCheck({ who: "veteran" }).key).toBe("ask");
  });
});
