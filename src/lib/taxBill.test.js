import { describe, it, expect } from "vitest";
import { megabyteCounty, parseStreet, situsTerms, matchSitus, parseMegabyteBill, zillowTaxYear, taxYearLabel, billToFields, alamedaTerm, alamedaTerms, matchAlameda, parseAlamedaBill, contraCostaQuery, contraCostaApn, parseContraCostaBill, paidWord, paidLine, billFromReading, BILL_READING_SCHEMA, billNoteText, upsertBillNote, revertBillNote } from "./taxBill.js";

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
    expect(billToFields({ source: "county", total: 10252.5, fixed: 1200.5, ratePct: 1.1315 })).toEqual({ sellerTaxes: 10252.5, fixed: 1200.5, ratePct: 1.1315, estimate: false });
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

describe("Alameda County", () => {
  const rows = [
    { address: "1 LAKESIDE DR, OAKLAND, CA 94612-4681", apn: "8-702-99" },
    { address: "1 LAKESIDE DR 1001, OAKLAND, CA 94612-4681", apn: "8-702-1" },
    { address: "1 LAKESIDE DR 1002, OAKLAND, CA 94612-4681", apn: "8-702-2" },
    { address: "1 LAKESIDE DR, ALAMEDA, CA 94501", apn: "70-1-1" },
    { address: "10 LAKESIDE DR, OAKLAND, CA 94612", apn: "8-703-1" },
    { address: "1 LAKESIDE DR, OAKLAND, CA", apn: "../x" },
  ];
  it("searches by number and street name, without the suffix", () => {
    expect(alamedaTerm("2000 Shattuck Avenue #3, Berkeley")).toBe("2000 SHATTUCK");
    expect(alamedaTerm("TBD")).toBe("");
  });
  it("keeps the parcels at this number, street and city", () => {
    expect(matchAlameda(rows, "1 Lakeside Dr Unit 1002", "Oakland").map((c) => c.asmt)).toEqual(["8-702-2"]);
    expect(matchAlameda(rows, "1 Lakeside Dr", "Oakland").map((c) => c.asmt)).toEqual(["8-702-99"]);
    expect(matchAlameda(rows, "1 Lakeside Dr", "Alameda").map((c) => c.asmt)).toEqual(["70-1-1"]);
    expect(matchAlameda(rows.slice(1, 3), "1 Lakeside Dr", "Oakland")).toHaveLength(2);
    expect(matchAlameda(null, "1 Lakeside Dr", "Oakland")).toEqual([]);
    // A parcel number with a letter in the map book (4934 Stoneridge Ct, Oakland).
    expect(matchAlameda([{ address: "4934 STONERIDGE CT, OAKLAND, CA 94605-3872", apn: "37A-3157-44" }], "4934 Stoneridge Ct", "Oakland").map((c) => c.asmt)).toEqual(["37A-3157-44"]);
  });
  it("reads the rate, the fixed charges and the taxable value off the bill", () => {
    const html = `<p>Tax Year: 2026-2027</p><td>Parcel Number:</td><td>57-2025-1</td><td>Location of Property:</td><td>2000 SHATTUCK AVE, BERKELEY</td><td>Date of Assessement:</td>
      <td>TOTAL AD VALOREM TAX (AV TAX)</td><td>1.2313%</td><td>$45,281.98</td>
      <td>Total Fixed Charges and/or Special Assessments</td><td>$41,554.96</td>
      <td>TOTAL AD VALOREM TAX</td><td>$3,677,576.00</td><td>1.2313%</td><td>$45,281.98</td><td>Total Amount Billed</td><td>$99,999.00</td>`;
    expect(parseAlamedaBill(html)).toEqual({ paid: { first: null, second: null }, lines: [], total: 86836.94, ratePct: 1.2313, fixed: 41554.96, taxable: 3677576, situs: "2000 SHATTUCK AVE", cityLine: "BERKELEY", year: 2026, apn: "57-2025-1" });
    expect(parseAlamedaBill("<html>Session expired</html>")).toBeNull();
  });
});

describe("Contra Costa County", () => {
  it("turns a street and city into the search's own codes", () => {
    expect(contraCostaQuery("3500 Mount Diablo Boulevard", "Lafayette")).toEqual({ street: "3500 MT DIABLO", suffix: "BLVD", city: "LAF" });
    expect(contraCostaQuery("12 Oak Trail", "Walnut Creek")).toEqual({ street: "12 OAK TRAIL", suffix: "", city: "WALCR" });
    expect(contraCostaQuery("12 Oak St", "Oakland")).toBeNull();
    expect(contraCostaQuery("Oak St", "Orinda")).toBeNull();
    expect(contraCostaQuery("12 Oak St", "constructor")).toBeNull();
  });
  it("files the bill under the first nine digits of the parcel number", () => {
    expect(contraCostaApn("243-020-038-2")).toBe("243-020-038");
    expect(contraCostaApn("243020038")).toBe("243-020-038");
    expect(contraCostaApn("57-2025-1")).toBe("");
    expect(contraCostaApn("../../x")).toBe("");
  });
  it("reads the rate, the special assessments and the value off the bill", () => {
    const html = `<th>Property address</th><td>3500 MT DIABLO BLVD, LAFAYETTE CA</td><th>Assessor parcel number (APN)</th><td>243-020-038-2 0</td>
      <th>Net taxable value as of Jan 1, 2026</th><td>$475,217</td>
      <td>Total special taxes and assessments:</td><td>$3,317.80</td>
      <td>Total ad valorem taxes (Tax rate: 1.0833):</td><td>$5,148.02</td><td>Total amount due</td><td>$9,312.40</td>`;
    expect(parseContraCostaBill(html)).toEqual({ paid: { first: null, second: null }, lines: [], total: 8465.82, ratePct: 1.0833, fixed: 3317.8, taxable: 475217, situs: "3500 MT DIABLO BLVD", cityLine: "LAFAYETTE CA", year: 2026, apn: "243-020-038-2" });
    expect(parseContraCostaBill("<html>403 Forbidden</html>")).toBeNull();
  });
});

describe("billFromReading (a dropped bill)", () => {
  const base = {
    kind: "annual_secured", tax_year_start: 2026, county: "Marin", situs: "12 Oak St", city: "Mill Valley", apn: "048-123-45",
    net_taxable_value: 800000, ad_valorem_rate_pct: 1.1315, ad_valorem_tax: 9052, fixed_charges: 1200.5, total_tax: 10252.5,
    lines: [
      { description: "GENERAL TAX LEVY", rate_pct: 1, amount: 8000 },
      { description: "SCHOOL BOND", rate_pct: 0.1315, amount: 1052 },
      { description: "MOSQUITO", rate_pct: null, amount: 24 },
      { description: "STORM WATER", rate_pct: null, amount: 1176.5 },
    ],
  };
  it("keeps the figures when the bill adds up", () => {
    const { bill } = billFromReading(base, "12 Oak Street, Mill Valley, CA");
    expect(bill).toMatchObject({ total: 10252.5, ratePct: 1.1315, fixed: 1200.5, taxable: 800000, situs: "12 OAK ST", cityLine: "MILL VALLEY", year: 2026, county: "Marin", situsMatch: true });
    expect(billToFields({ ...bill, source: "upload" })).toEqual({ sellerTaxes: 10252.5, fixed: 1200.5, ratePct: 1.1315, estimate: false });
  });
  it("falls back to the lines when the printed totals do not add up", () => {
    const { bill } = billFromReading({ ...base, ad_valorem_tax: 9999, fixed_charges: null }, "12 Oak St");
    expect(bill).toMatchObject({ fixed: 1200.5, ratePct: 1.1315 });
  });
  it("fills only the total when nothing adds up", () => {
    const { bill } = billFromReading({ ...base, ad_valorem_tax: 9000, fixed_charges: 500, lines: [] }, "12 Oak St");
    expect(bill).toMatchObject({ total: 10252.5, fixed: null, ratePct: null });
    expect(billToFields({ ...bill, source: "upload" })).toEqual({ sellerTaxes: 10252.5, fixed: null, ratePct: null, estimate: false });
  });
  it("drops a rate that does not explain the tax on the value", () => {
    // read as a decimal (0.011315) or off another column
    expect(billFromReading({ ...base, ad_valorem_rate_pct: 0.011315, lines: [] }, "12 Oak St").bill.ratePct).toBeNull();
    expect(billFromReading({ ...base, ad_valorem_rate_pct: 1.25, lines: [] }, "12 Oak St").bill.ratePct).toBeNull();
    expect(billFromReading({ ...base, net_taxable_value: null }, "12 Oak St").bill.ratePct).toBe(1.1315);
  });
  it("adds the lines when no total is printed", () => {
    expect(billFromReading({ ...base, total_tax: null, ad_valorem_tax: null, fixed_charges: null }, "12 Oak St").bill).toMatchObject({ total: 10252.5, fixed: 1200.5 });
  });
  it("says when the bill is for another house number", () => {
    expect(billFromReading(base, "14 Oak St").bill.situsMatch).toBe(false);
    expect(billFromReading({ ...base, situs: null }, "12 Oak St").bill.situsMatch).toBeNull();
  });
  it("turns away what is not a yearly secured bill, or has no total", () => {
    expect(billFromReading({ ...base, kind: "not_a_tax_bill" }, "12 Oak St")).toEqual({ reason: "not_bill" });
    expect(billFromReading({ ...base, kind: "supplemental" }, "12 Oak St")).toEqual({ reason: "wrong_bill" });
    expect(billFromReading({ ...base, total_tax: null, lines: [] }, "12 Oak St")).toEqual({ reason: "unclear" });
    expect(billFromReading(null, "12 Oak St")).toEqual({ reason: "not_bill" });
    expect(billFromReading({ ...base, total_tax: -5, lines: [] }, "12 Oak St")).toEqual({ reason: "unclear" });
  });
  it("asks for every field, so a blank is a null and never left out", () => {
    expect(BILL_READING_SCHEMA.required.sort()).toEqual(Object.keys(BILL_READING_SCHEMA.properties).sort());
  });
});

describe("the pull on the Notes page", () => {
  const now = new Date(2026, 11, 4);
  const bill = { source: "county", county: "Napa", year: 2026, situs: "12 OAK ST, NAPA CA", apn: "048-123-45", total: 10252.5, ratePct: 1.1315, fixed: 1200.5, taxable: 800000, billUrl: "https://example.test/bill",
    lines: [{ desc: "PROP 13", rate: 1, total: 8000 }, { desc: "MOSQUITO", rate: 0, total: 24 }, { desc: "STORM WATER", rate: 0, total: 1176.5 }] };
  const fields = billToFields(bill);
  it("says what the bill said, with one fixed assessments subtotal, and where it came from", () => {
    expect(billNoteText(bill, fields, now)).toBe([
      "Tax bill 2026-27 · 12 OAK ST, NAPA CA · APN 048-123-45",
      "$10,252.50 a year · rate 1.1315% · fixed assessments $1,200.50 · taxable value $800,000",
      "Source: Napa County's bill, pulled Dec 4, 2026",
      "https://example.test/bill",
    ].join("\n"));
  });
  it("marks a listing record's fixed assessments as worked out, and a read bill as read", () => {
    const z = { source: "zillow", year: 2025, situs: "2034 BEACH ST", total: 12000, assessed: 900000 };
    const t = billNoteText(z, billToFields(z, { cityRatePct: 1.2 }), now);
    expect(t).toContain("Tax record 2025 · 2034 BEACH ST");
    expect(t).toContain("fixed assessments about $1,200 (worked out, not on the record)");
    expect(t).not.toContain("rate ");
    const u = { ...bill, source: "upload", fixed: null, ratePct: null, lines: [] };
    const tu = billNoteText(u, billToFields(u), now);
    expect(tu).toContain("read by software");
    expect(tu).not.toContain("fixed assessments");
    expect(tu).not.toContain("https://");
    expect(billNoteText(null, null)).toBe("");
  });
  it("adds one block per bill, rewrites it on a second pull, and Undo takes it back", () => {
    const mine = { id: "a", type: "text", text: "call the agent" };
    const t1 = billNoteText(bill, fields, now);
    const first = upsertBillNote([mine], t1, "n1");
    expect(first.blocks).toEqual([mine, { id: "n1", type: "text", text: t1 }]);
    const t2 = billNoteText(bill, fields, new Date(2026, 11, 9));
    const second = upsertBillNote(first.blocks, t2, "n2");
    expect(second.blocks).toHaveLength(2);
    expect(second.blocks[1]).toEqual({ id: "n1", type: "text", text: t2 });
    expect(revertBillNote(second.blocks, second.was, t2)[1].text).toBe(t1);
    expect(revertBillNote(first.blocks, first.was, t1)).toEqual([mine]);
  });
  it("leaves a block the person has edited since", () => {
    const t1 = billNoteText(bill, fields, now);
    const { blocks, was } = upsertBillNote([], t1, "n1");
    const edited = blocks.map((b) => ({ ...b, text: `${b.text}\nseller says the sewer line is paid off` }));
    expect(revertBillNote(edited, was, t1)).toBe(edited);
    expect(revertBillNote(blocks, null, t1)).toBe(blocks);
  });
});

// Matt McCosland's file, 2026-12-08: the address picker wrote "524 North L
// Street", the county writes "524 N L ST". The search found nothing and an
// estimate off the listing record was filled in as if it were the bill.
describe("a street spelled another way than the county writes it", () => {
  const row = { address: "524 N L ST, LIVERMORE, CA 94551-2808", apn: "98-229-8-2" };
  it("searches Alameda under each spelling of the direction", () => {
    expect(alamedaTerms("524 North L Street").terms).toEqual(["524 NORTH L", "524 N L", "524 L"]);
    expect(alamedaTerms("524 N L St").terms).toEqual(["524 N L", "524 NORTH L", "524 L"]);
    expect(alamedaTerms("524 North L Street").guesses).toEqual([]);
    expect(alamedaTerms("524 L St")).toEqual({ terms: ["524 L"], guesses: ["524 N L", "524 S L", "524 E L", "524 W L"] });
    expect(alamedaTerms("2000 Shattuck Avenue").terms).toEqual(["2000 SHATTUCK"]);
    expect(alamedaTerms("TBD")).toEqual({ terms: [], guesses: [] });
  });
  it("matches the county's row whichever way the direction was typed", () => {
    for (const typed of ["524 North L Street", "524 N L St", "524 N. L St", "524 L St"]) {
      expect(matchAlameda([row], typed, "Livermore").map((c) => c.asmt)).toEqual(["98-229-8-2"]);
    }
  });
  it("never takes a home on the other side of the street name", () => {
    expect(matchAlameda([row], "524 South L Street", "Livermore")).toEqual([]);
    const both = [row, { address: "524 S L ST, LIVERMORE, CA 94550-1111", apn: "97-1-2" }];
    expect(matchAlameda(both, "524 L St", "Livermore")).toHaveLength(2); // asked, not guessed
    expect(matchAlameda(both, "524 S L St", "Livermore").map((c) => c.asmt)).toEqual(["97-1-2"]);
    // "E ST" is a street named E, not a direction.
    expect(matchAlameda([{ address: "10 E ST, HAYWARD, CA 94541", apn: "1-2-3" }], "10 E St", "Hayward")).toHaveLength(1);
  });
  it("searches the shared county system under the short spellings too", () => {
    expect(situsTerms("524 North Main Street")).toEqual(["524 NORTH MAIN", "524 N MAIN", "524 MAIN", "MAIN STREET", "MAIN ST"]);
    expect(situsTerms("1200 Jefferson Avenue")).toEqual(["1200 JEFFERSON", "JEFFERSON AVENUE", "JEFFERSON AVE", "JEFFERSON"]);
  });
  it("gives Contra Costa one second spelling, and only when there is one", () => {
    expect(contraCostaQuery("100 North Main Street", "Walnut Creek", { respelled: true })).toEqual({ street: "100 N MAIN", suffix: "ST", city: "WALCR" });
    expect(contraCostaQuery("100 N Main St", "Walnut Creek", { respelled: true })).toEqual({ street: "100 NORTH MAIN", suffix: "ST", city: "WALCR" });
    expect(contraCostaQuery("100 Main St", "Walnut Creek", { respelled: true })).toBeNull();
  });
  it("fills no estimate when the county's own search had no bill", () => {
    const record = { source: "zillow", year: 2025, total: 2447.54, assessed: 110987 };
    expect(billToFields(record, { cityRatePct: 1.1384 }).fixed).toBe(1180);
    expect(billToFields({ ...record, countyMiss: "Alameda" }, { cityRatePct: 1.1384 })).toEqual({ sellerTaxes: 2447.54, fixed: null, ratePct: null, estimate: true });
  });
});

// Paid or not, each installment (Chris 2026-12-23). The page shapes are the
// counties' own, read 2026-12-23; every figure and date here is made up.
describe("paid or not, read off the bill", () => {
  const inst = (nth, sup, status, extra) => `<p class="h4">${nth}<sup>${sup}</sup> Installment</p><div class="separator-2"></div>
    <dl class="dl-horizontal"><dt>Paid Status</dt><dd>${status}</dd>${extra}<dt>Total Due</dt><dd>$1.00</dd><dt>Total Paid</dt><dd>$1.00</dd><dt>Balance</dt><dd>$0.00</dd></dl>`;
  it("reads a status word and nothing else", () => {
    expect(paidWord("PAID")).toBe("paid");
    expect(paidWord("PAID NOV 03, 2026 ")).toBe("paid");
    expect(paidWord("DUE")).toBe("unpaid");
    expect(paidWord("PAY BY 04/10/2027 ")).toBe("unpaid");
    expect(paidWord("NOT PAID")).toBe("unpaid");
    expect(paidWord("Unpaid")).toBe("unpaid");
    expect(paidWord("DELINQUENT")).toBe("unpaid");
    expect(paidWord("")).toBeNull();
    expect(paidWord("CALL TAX COLLECTOR")).toBeNull();
    expect(paidWord(null)).toBeNull();
  });
  it("the shared county system: Paid Status under each installment", () => {
    const page = `${inst(1, "st", "PAID", "<dt>Paid Date</dt><dd>11/3/2026</dd>")}${inst(2, "nd", "DUE", '<dt><span class="sr-only">Delinquent</span><span aria-hidden="true">Delinq.</span> Date</dt><dd>4/10/2027</dd>')}${BILL}`;
    expect(parseMegabyteBill(page).paid).toEqual({ first: "paid", second: "unpaid" });
    expect(parseMegabyteBill(`${inst(1, "st", "PAID", "")}${inst(2, "nd", "PAID", "")}${BILL}`).paid).toEqual({ first: "paid", second: "paid" });
    // A page with no status says nothing: the level lines' own "1st Installment" labels are not one.
    expect(parseMegabyteBill(BILL).paid).toEqual({ first: null, second: null });
  });
  it("Alameda: the words before each installment's amount", () => {
    const html = (a, b) => `<td>TOTAL AD VALOREM TAX (AV TAX)</td><td>1.2313%</td><td>$5,000.00</td>
      <th>First Installment</th><th>Second Installment</th><th>Total Amount Billed</th><td>${a}</td><td>$2,500.00</td><td>${b}</td><td>$2,500.00</td><td>$5,000.00</td>`;
    expect(parseAlamedaBill(html("PAID NOV 03, 2026", "PAY BY 04/10/2027")).paid).toEqual({ first: "paid", second: "unpaid" });
    expect(parseAlamedaBill(html("PAID NOV 03, 2026", "PAID MAR 02, 2027")).paid).toEqual({ first: "paid", second: "paid" });
    expect(parseAlamedaBill(html("PAY BY 12/10/2026", "PAY BY 04/10/2027")).paid).toEqual({ first: "unpaid", second: "unpaid" });
    expect(parseAlamedaBill(html("", "")).paid).toEqual({ first: null, second: null });
  });
  it("Contra Costa: the word after Status", () => {
    const html = (a, b) => `<td>Total ad valorem taxes (Tax rate: 1.0833):</td><td>$5,148.02</td><h3>Installments</h3>
      <h4>First installment</h4><th>Status</th><td>${a}</td><th>Notice</th><td>X</td><th>Amount paid</th><td>$1.00</td><th>Paid date</th><td>11/03/2026</td>
      <h4>Second installment</h4><th>Status</th><td>${b}</td><th>Notice</th><td>X</td>`;
    expect(parseContraCostaBill(html("PAID", "PAID")).paid).toEqual({ first: "paid", second: "paid" });
    expect(parseContraCostaBill(html("PAID", "DUE")).paid).toEqual({ first: "paid", second: "unpaid" });
    expect(parseContraCostaBill(html("PAID", "NOT PAID")).paid).toEqual({ first: "paid", second: "unpaid" });
    expect(parseContraCostaBill(html("PAID", "PENDING")).paid).toEqual({ first: "paid", second: null });
  });
  it("a dropped bill: only what the reader says the page states", () => {
    const base = { kind: "annual_secured", tax_year_start: 2026, county: "Marin", situs: "12 Oak St", city: "Mill Valley", apn: "1", net_taxable_value: null, lines: [], ad_valorem_rate_pct: null, ad_valorem_tax: null, fixed_charges: null, total_tax: 5000 };
    expect(billFromReading({ ...base, first_installment_status: "paid", second_installment_status: "unpaid" }, "12 Oak St").bill.paid).toEqual({ first: "paid", second: "unpaid" });
    expect(billFromReading({ ...base, first_installment_status: "not_stated", second_installment_status: "not_stated" }, "12 Oak St").bill.paid).toEqual({ first: null, second: null });
    expect(billFromReading(base, "12 Oak St").bill.paid).toEqual({ first: null, second: null });
    expect(billFromReading({ ...base, first_installment_status: "probably", second_installment_status: 1 }, "12 Oak St").bill.paid).toEqual({ first: null, second: null });
    expect(BILL_READING_SCHEMA.required).toContain("first_installment_status");
  });
  it("goes on the note, and never off a listing record", () => {
    const bill = { source: "county", county: "Napa", year: 2026, situs: "12 OAK ST", apn: "1", total: 5000, fixed: 100, paid: { first: "paid", second: "unpaid" } };
    const f = billToFields(bill);
    expect(paidLine(bill.paid)).toBe("1st installment paid · 2nd installment not paid");
    expect(billNoteText(bill, f)).toContain("1st installment paid · 2nd installment not paid (as the bill showed it that day)");
    expect(billNoteText({ ...bill, paid: { first: null, second: null } }, f)).not.toContain("installment");
    expect(billNoteText({ ...bill, source: "zillow", assessed: 400000 }, billToFields({ ...bill, source: "zillow", assessed: 400000 }))).not.toContain("installment");
  });
});
