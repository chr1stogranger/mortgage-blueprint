import { describe, it, expect } from "vitest";
import { buildComparePdf, compareColsFrom, compareDetail, compareEmailFigures, shortNames } from "./comparePdf.js";

const opt = (name, o = {}, isCurrent = false) => ({
  name, isCurrent,
  metrics: {
    isRefi: false, salesPrice: 1000000, downPct: 20, downAmt: 200000, loan: 800000, rate: 7, term: 30, loanType: "Conventional",
    pi: 5322.42, monthlyPayment: 6800, monthlyTax: 1100, ins: 300, mi: 0, hoaM: 0, cashToClose: 220000, closingCosts: 15000,
    costSeries: [15000, 70000, 125000, 180000, 235000, 290000], ...o,
  },
});

describe("compareDetail", () => {
  it("splits the first payment and nets rent", () => {
    const d = compareDetail(opt("a", { rent: 1000 }).metrics);
    expect(Math.round(d.interest)).toBe(4667);
    expect(Math.round(d.principal)).toBe(656);
    expect(d.net).toBe(5800);
    expect(d.prepaids).toBe(5000);
    expect(d.cost5).toBe(290000);
  });
});

describe("compareColsFrom", () => {
  const data = [opt("A", {}, false), opt("B", { downAmt: 50000, downPct: 5 }, true), { name: "R", metrics: { isRefi: true } }];
  it("drops refinances and keeps the saved order by default", () => {
    const { all, letterOf } = compareColsFrom(data);
    expect(all.map(c => c.e.name)).toEqual(["A", "B"]);
    expect(letterOf("B")).toBe("B");
  });
  it("follows a sort, and the letter stays with the option", () => {
    const { all, letterOf } = compareColsFrom(data, { key: "down", dir: "asc" });
    expect(all.map(c => c.e.name)).toEqual(["B", "A"]);
    expect(letterOf("A")).toBe("A");
  });
  it("breaks down four at most, the open one among them", () => {
    const many = ["A", "B", "C", "D", "E", "F"].map((n, i) => opt(n, { cashToClose: 200000 + i }, n === "F"));
    const { all, picked } = compareColsFrom(many);
    expect(all).toHaveLength(6);
    expect(picked).toHaveLength(4);
    expect(picked.some(c => c.e.name === "F")).toBe(true);
  });
});

describe("buildComparePdf", () => {
  const data = [
    opt("More down", { downAmt: 200000, downPct: 20, cashToClose: 220000, monthlyPayment: 6800 }, true),
    opt("Less down", { downAmt: 50000, downPct: 5, loan: 950000, pi: 6320, mi: 300, cashToClose: 70000, monthlyPayment: 8020, costSeries: [15000, 90000, 160000, 230000, 300000, 370000] }),
  ];
  const { all, picked, letterOf } = compareColsFrom(data);
  const doc = buildComparePdf({ all, picked, letterOf, borrowerName: "Test Five", lo: { loanOfficer: "A Loan Officer", companyName: "Xpert Home Lending" } });

  it("needs two options", () => {
    expect(buildComparePdf({ all: all.slice(0, 1) })).toBeNull();
  });
  it("marks the lowest payment, cash and cost, and no winner on price", () => {
    const at = k => doc.board.best[doc.board.keys.indexOf(k)];
    const net = at("net"), cash = at("cash"), cost5 = at("cost5");
    expect(doc.board.keys).not.toContain("price");
    expect(doc.board.keys).not.toContain("rate");
    expect(at("down")).toBe(-1);
    expect(net).toBe(0);
    expect(cash).toBe(1);
    expect(cost5).toBe(0);
  });
  it("ends each section on its total, with the winner", () => {
    const pay = doc.sections.find(s => s.title === "Monthly payment").rows.at(-1);
    expect(pay).toMatchObject({ label: "Total payment", band: true, best: 0, cells: ["$6,800/mo", "$8,020/mo"] });
    const cash = doc.sections.find(s => s.title === "Cash to close").rows.at(-1);
    expect(cash.cells).toEqual(["$220,000", "$70,000"]);
    expect(cash.best).toBe(1);
  });
  it("leaves out a line nobody has, and dashes it for the option without it", () => {
    const rows = doc.sections.find(s => s.title === "Monthly payment").rows;
    expect(rows.some(r => r.label === "HOA")).toBe(false);
    expect(rows.find(r => r.label === "Mortgage insurance").cells).toEqual(["—", "$300"]);
  });
  it("names no winner between options that read the same", () => {
    const same = compareColsFrom([opt("A", {}, true), opt("B")]);
    const d = buildComparePdf(same);
    expect(d.board.best.every(i => i === -1)).toBe(true);
    expect(compareEmailFigures(same)).toEqual([]);
  });
  it("gives the email its three headline figures", () => {
    expect([...compareEmailFigures({ all })]).toEqual([
      { label: "Lowest payment", value: "$6,800/mo", sub: "Conv. · 20% down · More down" },
      { label: "Least cash to close", value: "$70,000", sub: "Conv. · 5% down · Less down" },
      { label: "Lowest 5-year cost", value: "$290,000", sub: "Conv. · 20% down · More down" },
    ]);
  });
});

describe("the email's board", () => {
  const list = [opt("Conv. - 20%", {}, true), opt("Conv. - 5%", { downPct: 5, downAmt: 50000, loan: 950000, monthlyPayment: 8020, mi: 300, cashToClose: 70000, costSeries: [15000, 1, 2, 3, 4, 360000] })];
  const figs = compareEmailFigures({ all: compareColsFrom(list).all, letterOf: n => (n.includes("20") ? "A" : "B") });
  it("has a row per option, a bar per figure and the lowest marked", () => {
    expect(figs.board.heads).toEqual(["Down", "Payment", "Cash to close", "5-yr cost"]);
    // Loan type, then "20% Down", then the dollars, reading down the left.
    expect(figs.board.rows.map(r => [r.letter, r.name])).toEqual([["A", "Conventional"], ["B", "Conventional"]]);
    const [a, b] = figs.board.rows.map(r => r.cells);
    expect([a[0].text, b[0].text]).toEqual(["20% Down", "5% Down"]);
    expect(a.map(c => c.note)).toEqual(["$200,000", "Lowest", "+$150,000", "Lowest"]);
    expect(b.map(c => c.note)).toEqual(["$50,000", "+$1,220", "Lowest", "+$70,000"]);
    expect(a[0].fill).toBe(100);
    expect(b[0].fill).toBe(25);
    expect(a[1]).toMatchObject({ text: "$6,800", unit: "/mo", best: true });
  });
  it("says the options are in the Blueprint and links to it, only with an https link", async () => {
    const { buildRefiEmailHtml, buildRefiEmailText, BLUEPRINT_LINE } = await import("./refiEmail.js");
    const url = "https://blueprint.realstack.app?share=abc123";
    const html = buildRefiEmailHtml({ message: "Hi Pat,\n\nHere.\n\nCall me.", figures: figs, blueprintLink: url });
    expect(html).toContain(BLUEPRINT_LINE);
    expect(html).toContain(`<a href="${url}" target="_blank"`);
    expect(html).toContain(">Open your Blueprint</a>");
    expect(html.indexOf("Open your Blueprint")).toBeGreaterThan(html.indexOf("5-yr cost"));
    expect(html.indexOf("Open your Blueprint")).toBeLessThan(html.indexOf("Call me."));
    expect(buildRefiEmailText({ message: "Hi", figures: figs, blueprintLink: url })).toContain(`Open your Blueprint: ${url}`);
    for (const bad of ["", "http://x.test", "javascript:alert(1)", 'https://x.test/"><b>']) {
      expect(buildRefiEmailHtml({ message: "Hi", figures: figs, blueprintLink: bad })).not.toContain("Open your Blueprint");
    }
  });
  it("caps at the four ticked options and says how many more are on the PDF", async () => {
    const six = [20, 15, 10, 5, 3, 25].map((p, i) => opt(`Conv. - ${p}%`, { downPct: p, downAmt: 10000 * p, loan: 1000000 - 10000 * p, monthlyPayment: 9000 - 100 * p, cashToClose: 10000 * p + 20000 }, i === 0));
    const { all } = compareColsFrom(six);
    const f = compareEmailFigures({ all, picked: all.slice(2, 6) });
    expect(f.board.rows.map(r => r.cells[0].text)).toEqual(all.slice(2, 6).map(c => `${c.m.downPct}% Down`));
    expect(f.board.more).toBe(2);
    expect(f.board.rows.filter(r => r.cells[1].best).length).toBe(1);
    const { buildRefiEmailHtml } = await import("./refiEmail.js");
    expect(buildRefiEmailHtml({ message: "Hi", figures: f })).toContain("2 more options are on the attached PDF.");
    expect(compareEmailFigures({ all: all.slice(0, 4) }).board.more).toBe(0);
  });
  it("draws as a table with no image, and the boxes are gone", async () => {
    const { buildRefiEmailHtml, buildRefiEmailText } = await import("./refiEmail.js");
    const html = buildRefiEmailHtml({ message: "Hi Pat,\n\nHere they are.\n\nCall me.", figures: figs, attachmentName: "LoanOptions.pdf" });
    expect(html).toContain("5% Down");
    expect(html).toContain(">Conventional<");
    expect(html).toContain("+$1,220");
    expect(html).not.toMatch(/<img|<style|@media/i);
    expect(html).not.toContain("Lowest payment");
    expect(buildRefiEmailText({ message: "Hi", figures: figs })).toContain("Lowest payment: $6,800/mo");
  });
});

describe("shortNames and the shared header", () => {
  const st = { propertyAddress: "4934 Stoneridge Court, Oakland, California 94605", propertyTBD: false, city: "Oakland", propertyState: "California", propertyZip: "94605", propType: "Single Family", loanPurpose: "Purchase Primary" };
  const at = (name, pct, o = {}) => ({ ...opt(name, { downPct: pct, downAmt: 10000 * pct, loan: 1000000 - 10000 * pct, cashToClose: 10000 * pct + 20000, ...o }), state: st });
  it("drops the address and what every name repeats, and says down payment", () => {
    const list = [at("Conv. - 20% - 4934 Stoneridge Court", 20), at("Conv. - 5% - 4934 Stoneridge Court", 5)];
    expect(shortNames(list)).toEqual({ "Conv. - 20% - 4934 Stoneridge Court": "Conv. · 20% down", "Conv. - 5% - 4934 Stoneridge Court": "Conv. · 5% down" });
  });
  it("keeps what a name says beyond type and down payment", () => {
    const list = [at("Conv. - 20% - 4934 Stoneridge Court", 20), at("Conv. - 20% - with buydown - 4934 Stoneridge Court", 20)];
    expect(Object.values(shortNames(list))).toEqual(["Conv. · 20% down", "Conv. · 20% down · with buydown"]);
  });
  it("shows points side by side, and leaves them out when switched off", () => {
    const list = [at("A", 20, { points: 8000, loan: 800000 }), at("B", 5, { lenderCredit: 16, loan: 800000 }), at("C", 10)];
    const row = d => d.sections.find(x => x.title === "Cash to close").rows.find(r => /^Points/.test(r.label));
    expect(row(buildComparePdf(compareColsFrom(list))).cells).toEqual(["$8,000 · 1 pts", "−$16 credit · 0.002 pts", "None"]);
    expect(row(buildComparePdf({ ...compareColsFrom(list), points: false }))).toBeUndefined();
  });
  it("shows prepaids apart from credits, and the rows add up to cash to close", () => {
    const list = [at("A", 20, { credits: 30016, payoffs: 4000, cashToClose: 200000 + 15000 + 17000 + 4000 - 30016, closingCosts: 15000 }), at("B", 5)];
    const d = buildComparePdf(compareColsFrom(list));
    const rows = d.sections.find(x => x.title === "Cash to close").rows;
    const cell = l => rows.find(r => r.label === l).cells;
    expect(rows.map(r => r.label)).not.toContain("Prepaids and credits");
    expect(cell("Prepaids")[0]).toBe("$17,000");
    expect(cell("Credits")).toEqual(["−$30,016", "—"]);
    expect(cell("Debts paid at closing")).toEqual(["$4,000", "—"]);
  });
  it("under a final statement the money already received is a credit, never a negative prepaid", () => {
    // Down $200,000, closing $20,000, prepaids $8,000, funds in $250,000:
    // cash to close is -$22,000. The live option sends funds in inside credits.
    const list = [at("A", 20, { credits: 250000, payoffs: 0, closingCosts: 20000, cashToClose: 200000 + 20000 + 8000 - 250000 }), at("B", 5)];
    const d = compareDetail(list[0].metrics);
    expect(d.prepaids).toBe(8000);
    expect(d.credits).toBe(250000);
    const rows = buildComparePdf(compareColsFrom(list)).sections.find(x => x.title === "Cash to close").rows;
    expect(rows.find(r => r.label === "Prepaids").cells[0]).toBe("$8,000");
    expect(rows.find(r => r.label === "Credits").cells[0]).toBe("−$250,000");
  });
  it("keeps a copy mark without repeating the percent", () => {
    const list = [at("Conv. - 20%", 20), at("Conv. - 20% (2)", 20)];
    expect(Object.values(shortNames(list))).toEqual(["Conv. · 20% down", "Conv. · 20% down · (2)"]);
  });
  it("keeps the part that differs", () => {
    const list = [at("Conv. - 20% - 4934 Stoneridge Court", 20), at("FHA - 3.5% - 4934 Stoneridge Court", 3.5, { loanType: "FHA" })];
    expect(Object.values(shortNames(list))).toEqual(["Conv. · 20% down", "FHA · 3.5% down"]);
  });
  it("keeps full names when the short ones would collide", () => {
    const list = [at("Conv. - 4934 Stoneridge Court", 20), at("Conv.", 20)];
    expect(Object.values(shortNames(list))).toEqual(["Conv. - 4934 Stoneridge Court", "Conv."]);
  });
  it("puts what the options share in the header, never loan to value", () => {
    const cols = compareColsFrom([at("Conv. - 20% - 4934 Stoneridge Court", 20), at("Conv. - 5% - 4934 Stoneridge Court", 5)]);
    const d = buildComparePdf({ ...cols, link: "https://blueprint.realstack.app/?share=abc" });
    expect(d.facts).toEqual([
      { label: "Property", value: "4934 Stoneridge Court, Oakland, California 94605" },
      { label: "Property type", value: "Single Family" },
      { label: "Occupancy", value: "Primary residence" },
      { label: "Purchase price", value: "$1,000,000" },
      { label: "Loan type", value: "Conventional" },
      { label: "Term", value: "30-yr fixed" },
      { label: "Rate", value: "7%" },
    ]);
    expect(d.board.heads).toEqual(["Down", "Down payment", "Loan amount", "Payment", "Cash to close", "5-yr cost"]);
    // The percent is its own column, so the first column is the loan type alone.
    expect(d.board.rows.map(r => r.name)).toEqual(["Conventional", "Conventional"]);
    expect(d.board.rows.map(r => r.cells.slice(0, 2))).toEqual([["20%", "$200,000"], ["5%", "$50,000"]]);
    expect(JSON.stringify(d)).not.toMatch(/loan to value|LTV/i);
    expect(d.link).toContain("?share=abc");
  });

  it("carries the down payment recap only when it is added, without its own greeting", async () => {
    const { buildRefiEmailHtml, buildRefiEmailText } = await import("./refiEmail.js");
    const recap = "Hi Willard, here is what a smaller down payment does at 7.125%:\n\n20% down ($800,000 loan): no points.\n15% down ($850,000 loan): $1,173 in points.";
    const base = { message: "Hi Willard,\n\nAttached.\n\nTalk soon.", blueprintLink: "https://blueprint.realstack.app/?share=abc" };
    expect(buildRefiEmailHtml(base)).not.toContain("Why the cost changes with the down payment");
    const html = buildRefiEmailHtml({ ...base, recap });
    expect(html).toContain("Why the cost changes with the down payment");
    expect(html).toContain("Here is what a smaller down payment does at 7.125%:");
    expect(html).not.toContain("Hi Willard, here");
    expect(html).toContain('<span style="font-weight:700;color:#111827;">15% down</span> ($850,000 loan)');
    expect(html.indexOf("Why the cost changes with the down payment")).toBeLessThan(html.indexOf("Open your Blueprint"));
    expect(html).not.toMatch(/<img|<style|@media/);
    expect(buildRefiEmailText({ ...base, recap })).toContain("15% down ($850,000 loan): $1,173 in points.");
  });
});
