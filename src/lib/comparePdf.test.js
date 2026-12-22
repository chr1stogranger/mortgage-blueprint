import { describe, it, expect } from "vitest";
import { buildComparePdf, compareColsFrom, compareDetail, compareEmailFigures } from "./comparePdf.js";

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
    const [price, , , net, cash, cost5] = doc.board.best;
    expect(price).toBe(-1);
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
    expect(rows.find(r => r.label === "Mortgage insurance").cells).toEqual(["—", "$300/mo"]);
  });
  it("names no winner between options that read the same", () => {
    const same = compareColsFrom([opt("A", {}, true), opt("B")]);
    const d = buildComparePdf(same);
    expect(d.board.best.every(i => i === -1)).toBe(true);
    expect(compareEmailFigures(same)).toEqual([]);
  });
  it("gives the email its three headline figures", () => {
    expect(compareEmailFigures({ all })).toEqual([
      { label: "Lowest payment", value: "$6,800/mo", sub: "More down" },
      { label: "Least cash to close", value: "$70,000", sub: "Less down" },
      { label: "Lowest 5-year cost", value: "$290,000", sub: "More down" },
    ]);
  });
});
