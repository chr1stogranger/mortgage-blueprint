import { describe, it, expect } from "vitest";
import {
  buildRefiEmailHtml, buildRefiEmailText, defaultRefiMessage, defaultRefiSubject,
  fillRefiTemplate, refiEmailFigures, splitOpening,
  defaultPurchaseMessage, defaultPurchaseSubject, purchaseEmailFigures, illustrationMessage, illustrationSubject,
} from "./refiEmail.js";

const calc = {
  refiTest1Pass: true, refiTest2Pass: true, refiTest3Pass: true,
  refiPiMiSavings: 593.4, refiBreakevenMonths: 10, refiNetCashInHand: -6919,
};

describe("refiEmailFigures", () => {
  it("is empty until the current loan is entered", () => {
    expect(refiEmailFigures({ calc: { refiPiMiSavings: 0 }, rate: 6.125 })).toEqual([]);
  });

  it("reads savings, rate, breakeven and cash off the engine", () => {
    const f = refiEmailFigures({ calc, rate: 6.125, term: 30, loanType: "Conventional", currentRate: 7.5 });
    expect(f.map((x) => [x.label, x.value])).toEqual([
      ["Monthly savings", "$593/mo"],
      ["New rate", "6.125%"],
      ["Breakeven", "10 months"],
      ["Cash to close", "$6,919"],
    ]);
    expect(f[0].tone).toBe("good");
    expect(f[1].sub).toBe("Current loan 7.500% · 30-year · Conventional");
    expect(f[3].tone).toBeUndefined();
  });

  it("leaves the breakeven out when the loan officer switches it off", () => {
    const f = refiEmailFigures({ calc, rate: 6.125, breakeven: false });
    expect(f.map((x) => x.label)).toEqual(["Monthly savings", "New rate", "Cash to close"]);
  });

  it("keeps cash to close and net cash in hand apart", () => {
    const c = { ...calc, refiEstCashOut: -7018.55, refiSkipPmtAmt: 5846.64, refiEscrowRefund: 0, refiNetCashInHand: -1171.91 };
    const on = refiEmailFigures({ calc: c, rate: 6.5 });
    expect(on.map((x) => [x.label, x.value])).toEqual([
      ["Monthly savings", "$593/mo"], ["New rate", "6.500%"], ["Breakeven", "10 months"], ["Cash to close", "$7,019"],
    ]);
    const off = refiEmailFigures({ calc: c, rate: 6.5, breakeven: false });
    expect(off.map((x) => [x.label, x.value, x.sub])).toEqual([
      ["Monthly savings", "$593/mo", "Principal, interest and mortgage insurance"],
      ["New rate", "6.500%", ""],
      ["Cash to close", "$7,019", "Due at signing"],
      ["Net cash in hand", "\u2212$1,172", "After skipped payments"],
    ]);
    // Cash back at closing: the closing box is the closing table's figure, and
    // net cash in hand is the box after it.
    const back = { ...c, refiEstCashOut: 2551.3, refiNetCashInHand: 8397.94 };
    expect(refiEmailFigures({ calc: back, rate: 6.375, breakeven: false }).slice(2).map((x) => [x.label, x.value, x.sub, x.tone])).toEqual([
      ["Cash back", "$2,551", "At closing", "good"],
      ["Net cash in hand", "$8,398", "After skipped payments", "good"],
    ]);
    expect(refiEmailFigures({ calc: back, rate: 6.375 }).map((x) => x.label)).toEqual(["Monthly savings", "New rate", "Breakeven", "Cash back"]);
    // Skipped payments that more than cover it: money the client keeps.
    const ahead = refiEmailFigures({ calc: { ...c, refiNetCashInHand: 3607.31, refiEscrowRefund: 4000 }, rate: 6.5, breakeven: false });
    expect(ahead[3]).toEqual({ label: "Net cash in hand", value: "$3,607", sub: "After skipped payments and the escrow refund", tone: "good" });
  });

  it("calls a higher payment an increase and cash received cash back", () => {
    const f = refiEmailFigures({ calc: { ...calc, refiPiMiSavings: -210, refiBreakevenMonths: 0, refiNetCashInHand: 48000 }, rate: 6.5 });
    expect(f.map((x) => [x.label, x.value, x.tone])).toEqual([
      ["Monthly increase", "$210/mo", undefined],
      ["New rate", "6.500%", undefined],
      ["Cash back", "$48,000", "good"],
    ]);
  });
});

describe("buildRefiEmailHtml", () => {
  const figures = refiEmailFigures({ calc, rate: 6.125, term: 30, loanType: "Conventional", currentRate: 7.5 });

  it("escapes the message and carries the figures and the attachment", () => {
    const html = buildRefiEmailHtml({ message: "Hi <b>John</b>,\n\nSee attached.", figures, attachmentName: "RefiSummary-Sample-Dec3.pdf", includeFees: true });
    expect(html).toContain("Hi &lt;b&gt;John&lt;/b&gt;,");
    expect(html).toContain("$593/mo");
    expect(html).toContain("RefiSummary-Sample-Dec3.pdf");
    expect(html).toContain("closing costs on page 2");
    expect(html).toContain("Not a rate lock");
  });

  it("leaves the panel out with no figures", () => {
    const html = buildRefiEmailHtml({ message: "Hi", figures: [] });
    expect(html).not.toContain("#F6F8FB;border:1px solid #E1E6EE");
    expect(html).not.toContain("Attached:");
  });

  it("uses an HTML signature as is, and signer lines when there is none", () => {
    expect(buildRefiEmailHtml({ message: "x", signature: "<table><tr><td>Sig</td></tr></table>" })).toContain("<table><tr><td>Sig</td></tr></table>");
    const plain = buildRefiEmailHtml({ message: "x", loInfo: { loanOfficer: "Chris Granger", loNmls: "952015", companyName: "Xpert Home Lending" } });
    expect(plain).toContain("Chris Granger, NMLS #952015");
    expect(plain).toContain("Xpert Home Lending");
  });

  it("puts the figures under the opening, ahead of the next steps", () => {
    const html = buildRefiEmailHtml({ message: "Hi John,\n\nSummary attached.\n\nNext steps:\n1. Ask.", figures });
    expect(html.indexOf("Summary attached.")).toBeLessThan(html.indexOf("$593/mo"));
    expect(html.indexOf("$593/mo")).toBeLessThan(html.indexOf("Next steps:"));
    expect(splitOpening("Hi John,\n\nOne paragraph only.")).toEqual(["Hi John,\n\nOne paragraph only.", ""]);
  });

  it("has no paragraph tags for Ops to restyle", () => {
    expect(buildRefiEmailHtml({ message: "a\n\nb", figures })).not.toMatch(/<p[\s>]/);
  });
});

describe("wording", () => {
  it("greets by first name", () => {
    expect(defaultRefiMessage({ firstName: "John" }).startsWith("Hi John,")).toBe(true);
    expect(defaultRefiMessage().startsWith("Hi there,")).toBe(true);
    expect(defaultRefiSubject({ firstName: "John" })).toBe("John, your refinance savings summary");
  });

  it("fills a saved template", () => {
    expect(fillRefiTemplate({ message: "Hi {first}, numbers attached." }, { firstName: "Ana" })).toBe("Hi Ana, numbers attached.");
  });

  it("plain-text twin lists the figures", () => {
    const text = buildRefiEmailText({ message: "Hi", figures: [{ label: "Monthly savings", value: "$593/mo" }], loInfo: { loanOfficer: "Chris Granger" } });
    expect(text).toContain("Monthly savings: $593/mo");
    expect(text).toContain("Chris Granger");
  });
});

describe("purchase worksheet email", () => {
  it("reads payment, cash, rate and loan off the engine", () => {
    const f = purchaseEmailFigures({ calc: { housingPayment: 6899.2, cashToClose: 224171, loan: 800000 }, rate: 7.44, term: 30, loanType: "Conventional", salesPrice: 1000000 });
    expect(f.map((x) => [x.label, x.value])).toEqual([
      ["Monthly payment", "$6,899/mo"],
      ["Cash to close", "$224,171"],
      ["Rate", "7.440%"],
      ["Loan amount", "$800,000"],
    ]);
    expect(f[3].sub).toBe("On a $1,000,000 purchase");
  });

  it("is empty with no price", () => {
    expect(purchaseEmailFigures({ calc: { housingPayment: 500 }, salesPrice: 0 })).toEqual([]);
  });

  it("carries its own heading and attachment note", () => {
    const html = buildRefiEmailHtml({ message: defaultPurchaseMessage({ firstName: "Ana" }), overline: "Purchase fees worksheet", attachmentName: "FeesWorksheet-Lee-Dec3.pdf", attachmentNote: "Your payment, closing costs and cash to close." });
    expect(html).toContain("Purchase fees worksheet");
    expect(html).toContain("Your payment, closing costs and cash to close.");
    expect(html).not.toContain("savings summary on one page");
    expect(defaultPurchaseSubject({ firstName: "Ana" })).toBe("Ana, your purchase fees worksheet");
  });
});

describe("a refinance nobody has priced", () => {
  it("is written as what it would look like, never as an offer", () => {
    const m = illustrationMessage({ firstName: "Pat", rate: 6.125 });
    expect(m).toMatch(/^Hi Pat,/); expect(m).toMatch(/would look like if rates reach 6\.125%/);
    expect(m + illustrationSubject({ firstName: "Pat", rate: 6.125 })).not.toMatch(/lock|available|move forward|\u2014/i);
    expect(illustrationSubject({ rate: 6 })).toBe("What a refinance at 6% would look like");
    const at = (illustration) => refiEmailFigures({ calc, rate: 6.125, currentRate: 6.625, illustration }).find((f) => /rate/i.test(f.label));
    expect(at(true)).toMatchObject({ label: "Rate shown" }); expect(at(true).sub).toMatch(/not today's rate/); expect(at(false).label).toBe("New rate");
  });
});
