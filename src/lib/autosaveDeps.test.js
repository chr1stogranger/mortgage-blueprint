// An edit is saved by an effect that lists what it watches. The closing date was
// missing from that list, so changing only the date was lost on the next load
// (found 2026-12-23). Reads the source: what a scenario saves about its closing
// has to be watched too.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";

const src = readFileSync(new URL("../MortgageBlueprint.jsx", import.meta.url), "utf8");
const words = (s) => new Set(s.match(/[A-Za-z_]\w*/g) || []);

describe("autosave watches what a closing is made of", () => {
  const start = src.indexOf("}, [salesPrice, downPct, loanLock, rate, rateCustom");
  const watched = words(src.slice(start, src.indexOf("]);", start)));
  const at = src.indexOf("salesPrice, downPct, loanLock, rate, rateCustom, rateAdjs, term, loanType");
  const saved = words(src.slice(at, start));
  it.each(["closingMonth", "closingDay", "closingYear", "settled", "propertyTaxesInstallment", "sellersProratedTaxCredit", "transferTaxSplit", "transferTaxCountySplit",
    "buyerPaysComm", "buyerCommPct", "hoaTransferFee", "ownersTitleIns", "homeWarranty", "refiNewLoanAmtOverride", "customFees", "sellerCredit"])("%s", (k) => {
    expect(start).toBeGreaterThan(0);
    expect(saved.has(k)).toBe(true);
    expect(watched.has(k)).toBe(true);
  });
});
