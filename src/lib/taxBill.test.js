import { describe, it, expect } from "vitest";
import { megabyteCounty, parseStreet, situsTerms, matchSitus, parseMegabyteBill, zillowTaxYear, taxYearLabel, billToFields } from "./taxBill.js";

const line = (code, desc, rate, total) => `
  <dl class="dl-horizontal">
    <dt>Tax Code</dt><dd>${code}</dd>
    <dt>Description</dt><dd>${desc}</dd>
    <dt>Rate</dt><dd>${rate}</dd>
    <dt>1<sup>st</sup> Installment</dt><dd>$1.00</dd>
    <dt>2<sup>nd</sup> Installment</dt><dd>$1.00</dd>
    <dt>Total</dt><dd>${total}</dd>
    <dt>Phone</dt><dd>(000) 000-0000</dd>
  </dl>`;
const BILL = `
  <dl><dt>Total Due</dt><dd>$9,999.00</dd></dl>
  <dl><dt>Tax Year</dt><dd>2026</dd><dt>Address</dt><dd>12 OAK ST</dd><dt></dt><dd>NAPA CA</dd></dl>
  ${line("00001", "PROP 13 TAX RATE", "1.000000", "$8,000.00")}
  ${line("18302", "SCHOOL BOND &amp; MORE", "0.131500", "$1,052.00")}
  ${line("74200", "MOSQUITO #1", "0.000000", "$24.00")}
  ${line("82800", "STORM WATER ASMT", "0.000000", "$1,176.50")}`;

describe("megabyteCounty", () => {
  it("finds a county on the shared system, with or without 'County'", () => {
    expect(megabyteCounty("Sonoma County")).toMatchObject({ county: "Sonoma", host: "common3.mptsweb.com", slug: "sonoma" });
    expect(megabyteCounty("San Joaquin")).toMatchObject({ slug: "sanjoaquin" });
  });
  it("has nothing for counties on their own site or with no address search", () => {
    expect(megabyteCounty("Marin")).toBeNull();
    expect(megabyteCounty("Monterey")).toBeNull();
    expect(megabyteCounty("")).toBeNull();
    expect(megabyteCounty("constructor")).toBeNull();
  });
});

describe("parseStreet / situsTerms", () => {
  it("splits number, direction, name, suffix and unit", () => {
    expect(parseStreet("123 N Main St Apt 4, Napa, CA")).toEqual({ number: "123", words: ["N", "MAIN"], core: ["MAIN"], suffix: "ST", unit: "4" });
    expect(parseStreet("45 Cerritos Ave #2").unit).toBe("2");
    expect(parseStreet("TBD")).toBeNull();
    expect(parseStreet("Main St")).toBeNull();
  });
  it("keeps a street whose name is a suffix word or a direction", () => {
    expect(parseStreet("10 The Way")).toMatchObject({ core: ["THE"], suffix: "WAY" });
    expect(situsTerms("10 The Way")).toEqual(["10 THE", "THE WAY"]);
    expect(parseStreet("200 West St").core).toEqual(["WEST"]);
  });
  it("gives search terms of 6 to 20 characters, most exact first", () => {
    expect(situsTerms("123 N Main St")).toEqual(["123 N MAIN", "123 MAIN", "MAIN ST"]);
    expect(situsTerms("100 Santa Rosa Plaza")).toEqual(["100 SANTA ROSA PLAZA", "SANTA ROSA PLAZA"]);
    expect(situsTerms("1 A St")).toEqual([]);
    situsTerms("12345 Rancho Santa Margarita Parkway").forEach((t) => expect(t.length).toBeLessThanOrEqual(20));
  });
});

describe("matchSitus", () => {
  const rows = [
    { Asmt: "860000785000", Taxyear: "2026", Situs1: "100 MAIN ST", RollCategory: "CU", RollYear: "0000" },
    { Asmt: "010660003000", Taxyear: "2026", Situs1: "100 MAIN ST", RollCategory: "CS", RollYear: "0000" },
    { Asmt: "062060025000", Taxyear: "2026", Situs1: "33100 MAIN ST", RollCategory: "CS", RollYear: "0000" },
    { Asmt: "062060025001", Taxyear: "2026", Situs1: "100 MAINE AVE", RollCategory: "CS", RollYear: "0000" },
  ];
  it("keeps only the current secured bill at this exact number and street", () => {
    expect(matchSitus(rows, "100 Main Street")).toEqual([{ asmt: "010660003000", year: "2026", rollYear: "0000", situs: "100 MAIN ST" }]);
  });
  it("takes one row that is not in a list, and nothing from junk", () => {
    expect(matchSitus(rows[1], "100 Main St")).toHaveLength(1);
    expect(matchSitus(null, "100 Main St")).toEqual([]);
    expect(matchSitus([{ Asmt: "../x", Situs1: "100 MAIN ST", RollCategory: "CS" }], "100 Main St")).toEqual([]);
  });
  it("narrows a condo building by unit", () => {
    const condos = ["1", "2", "12"].map((u, i) => ({ Asmt: `00000000000${i}`, Taxyear: "2026", Situs1: `50 ELM ST ${u}`, RollCategory: "CS", RollYear: "0000" }));
    expect(matchSitus(condos, "50 Elm St Unit 2").map((c) => c.situs)).toEqual(["50 ELM ST 2"]);
    expect(matchSitus(condos, "50 Elm St")).toHaveLength(3);
  });
});

describe("parseMegabyteBill", () => {
  it("adds rated lines into the rate and unrated lines into fixed assessments", () => {
    const b = parseMegabyteBill(BILL);
    expect(b.lines).toHaveLength(4);
    expect(b.ratePct).toBe(1.1315);
    expect(b.fixed).toBe(1200.5);
    expect(b.total).toBe(10252.5); // the lines, not "Total Due" (which can carry penalties)
    expect(b.taxable).toBe(800000);
    expect(b.situs).toBe("12 OAK ST");
    expect(b.cityLine).toBe("NAPA CA");
    expect(b.year).toBe(2026);
    expect(b.lines[1].desc).toBe("SCHOOL BOND & MORE");
  });
  it("is null for a page with no tax lines", () => {
    expect(parseMegabyteBill("<html>Sorry</html>")).toBeNull();
    expect(parseMegabyteBill(null)).toBeNull();
  });
});

describe("zillowTaxYear", () => {
  it("takes the most recent year that has tax paid", () => {
    const h = [
      { time: Date.UTC(2026, 5, 1), taxPaid: null, value: 900000 },
      { time: Date.UTC(2025, 5, 1), taxPaid: 10480.12, value: 880000 },
      { time: Date.UTC(2024, 5, 1), taxPaid: 10100, value: 860000 },
    ];
    expect(zillowTaxYear(h)).toEqual({ year: 2025, total: 10480.12, assessed: 880000 });
  });
  it("is null with no history or no tax paid", () => {
    expect(zillowTaxYear(undefined)).toBeNull();
    expect(zillowTaxYear([{ time: 1, taxPaid: 0, value: 5 }])).toBeNull();
  });
});

describe("billToFields", () => {
  it("reads a county bill straight across", () => {
    expect(billToFields({ source: "county", total: 10252.5, fixed: 1200.5, ratePct: 1.1315 })).toEqual({ sellerTaxes: 10253, fixed: 1201, ratePct: 1.1315, estimate: false });
  });
  it("leaves the rate alone when the bill's rate is not a believable one", () => {
    expect(billToFields({ source: "county", total: 500, fixed: 500, ratePct: 0 }).ratePct).toBeNull();
  });
  it("estimates fixed assessments from a listing record, as an estimate", () => {
    expect(billToFields({ source: "zillow", total: 12000, assessed: 900000 }, { cityRatePct: 1.2 })).toEqual({ sellerTaxes: 12000, fixed: 1200, ratePct: null, estimate: true });
  });
  it("fills only the total when the estimate is not believable", () => {
    expect(billToFields({ source: "zillow", total: 9000, assessed: 900000 }, { cityRatePct: 1.2 }).fixed).toBeNull();
    expect(billToFields({ source: "zillow", total: 30000, assessed: 900000 }, { cityRatePct: 1.2 }).fixed).toBeNull();
    expect(billToFields({ source: "zillow", total: 12000, assessed: null }, { cityRatePct: 1.2 }).fixed).toBeNull();
  });
  it("is null with no bill", () => {
    expect(billToFields(null)).toBeNull();
    expect(billToFields({ source: "county", total: 0 })).toBeNull();
  });
});

describe("taxYearLabel", () => {
  it("writes the fiscal year", () => {
    expect(taxYearLabel(2026)).toBe("2026-27");
    expect(taxYearLabel(2099)).toBe("2099-00");
    expect(taxYearLabel(null)).toBe("");
  });
});
