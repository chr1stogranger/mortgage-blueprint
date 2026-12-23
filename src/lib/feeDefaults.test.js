import { describe, it, expect } from "vitest";
import { sheetState, appraisalPaidCredit,
  FEE_META, feeMetaFor, feeSectionsFor, standardSheet, normalizeSheet, parseFeeDefaults,
  readFeeDefaults, writeFeeDefaults, sheetTotal, feesMatchSheet, sheetFromScenario, FEE_DEFAULTS_KEY,
  sheetPctTotal, feeOnLoan, canonFeeDefaults, reconcileFeeDefaults, readSyncMarker, writeSyncMarker, fetchAccountFeeDefaults, pushAccountFeeDefaults,
} from "./feeDefaults.js";

const memStore = () => {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) };
};
const standardFees = () => Object.fromEntries(FEE_META.map((m) => [m.key, m.def]));

describe("standard sheets", () => {
  it("purchase carries every built-in fee at its factory amount", () => {
    const s = standardSheet("purchase");
    expect(Object.keys(s.fees)).toHaveLength(FEE_META.length);
    expect(s.fees.underwritingFee).toBe(1250);
    expect(s.fees.titleInsurance).toBe(2000);
    expect(sheetTotal(s)).toBe(12812);
  });
  it("refinance drops the purchase-only rows and leaves title and escrow on the schedule", () => {
    const s = standardSheet("refi");
    expect("ownersTitleIns" in s.fees).toBe(false);
    expect("homeWarranty" in s.fees).toBe(false);
    expect(s.fees.titleInsurance).toBeNull();
    expect(s.fees.escrowFee).toBeNull();
    expect("courierFee" in s.fees).toBe(false);
    expect(s.fees.appraisalFee).toBe(595);
    expect(sheetTotal(s)).toBe(4082);
    expect(feeMetaFor("refi")).toHaveLength(FEE_META.length - 6);
    expect(feeSectionsFor("refi").map((x) => x.id)).toEqual(["A", "B", "C", "E"]);
  });
});

describe("normalizeSheet", () => {
  it("lays stored values over the standard sheet and zeroes removed fees", () => {
    const s = normalizeSheet("purchase", { fees: { adminFee: 995, bogus: 5, appraisalFee: -4 }, hiddenFees: ["homeWarranty", "nope"] });
    expect(s.fees.adminFee).toBe(995);
    expect(s.fees.appraisalFee).toBe(850);
    expect(s.fees.homeWarranty).toBe(0);
    expect(s.hiddenFees).toEqual(["homeWarranty"]);
    expect("bogus" in s.fees).toBe(false);
  });
  it("keeps a pinned refinance title figure and an explicit schedule choice", () => {
    expect(normalizeSheet("refi", { fees: { titleInsurance: 900 } }).fees.titleInsurance).toBe(900);
    expect(normalizeSheet("refi", { fees: { titleInsurance: null } }).fees.titleInsurance).toBeNull();
    expect(normalizeSheet("purchase", { fees: { titleInsurance: null } }).fees.titleInsurance).toBe(2000);
  });
  it("keeps custom fees and credits, drops junk", () => {
    const s = normalizeSheet("purchase", { customFees: [
      { id: 1, section: "B", label: " Pest inspection ", amount: 150 },
      { id: 2, section: "CR", label: "Promo credit", amount: 500 },
      { id: 3, section: "Z", label: "x", amount: 1 }, { id: 4, section: "A", label: "  ", amount: 1 },
    ] });
    expect(s.customFees.map((f) => f.label)).toEqual(["Pest inspection", "Promo credit"]);
    expect(sheetTotal(s)).toBe(12812 + 150);
  });
});

describe("storage", () => {
  it("round-trips both sheets and clears the key when neither is set", () => {
    const st = memStore();
    writeFeeDefaults(st, { purchase: { fees: { adminFee: 1 } }, refi: null });
    expect(readFeeDefaults(st)).toEqual({ purchase: { fees: { adminFee: 1 } }, refi: null });
    writeFeeDefaults(st, { purchase: null, refi: null });
    expect(st.getItem(FEE_DEFAULTS_KEY)).toBeNull();
    expect(readFeeDefaults(st)).toEqual({ purchase: null, refi: null });
  });
  it("carries the first-version single sheet to both sides", () => {
    const legacy = { savedAt: "2026-07-05T00:00:00.000Z", fees: { ...standardFees(), adminFee: 995, titleInsurance: 1800, appraisalFee: 700 }, customFees: [], hiddenFees: ["homeWarranty", "mersFee"] };
    const { purchase, refi } = parseFeeDefaults(JSON.stringify(legacy));
    expect(normalizeSheet("purchase", purchase).fees.titleInsurance).toBe(1800);
    const r = normalizeSheet("refi", refi);
    expect(r.fees.adminFee).toBe(995);
    expect(r.fees.titleInsurance).toBeNull();
    expect(r.fees.appraisalFee).toBe(595);
    expect(r.hiddenFees).toEqual(["mersFee"]);
  });
  it("survives garbage", () => {
    expect(parseFeeDefaults("{nope")).toEqual({ purchase: null, refi: null });
    expect(parseFeeDefaults(null)).toEqual({ purchase: null, refi: null });
  });
});

describe("feesMatchSheet", () => {
  const live = (over = {}) => ({ fees: { ...standardFees(), ...over.fees }, customFees: over.customFees || [], hiddenFees: over.hiddenFees || [] });
  it("an untouched scenario matches the standard purchase sheet", () => {
    expect(feesMatchSheet(live(), "purchase", null)).toBe(true);
  });
  it("an edited amount, an added fee or a removed fee no longer matches", () => {
    expect(feesMatchSheet(live({ fees: { adminFee: 800 } }), "purchase", null)).toBe(false);
    expect(feesMatchSheet(live({ customFees: [{ id: 1, section: "B", label: "Pest", amount: 100 }] }), "purchase", null)).toBe(false);
    expect(feesMatchSheet(live({ fees: { mersFee: 0 }, hiddenFees: ["mersFee"] }), "purchase", null)).toBe(false);
  });
  it("matches the LO's own sheet", () => {
    const sheet = { fees: { adminFee: 995 }, hiddenFees: ["mersFee"], customFees: [{ id: 9, section: "B", label: "Pest", amount: 100 }] };
    const cur = live({ fees: { adminFee: 995, mersFee: 0 }, hiddenFees: ["mersFee"], customFees: [{ id: 1, section: "B", label: "Pest", amount: 100 }] });
    expect(feesMatchSheet(cur, "purchase", sheet)).toBe(true);
  });
  it("a refinance ignores schedule-priced title and escrow and the purchase-only rows", () => {
    const cur = live({ fees: { appraisalFee: 595, titleInsurance: 755, escrowFee: 785, courierFee: 0, ownersTitleIns: 0 }, hiddenFees: ["ownersTitleIns"] });
    expect(feesMatchSheet(cur, "refi", null)).toBe(true);
    expect(feesMatchSheet(cur, "refi", { fees: { titleInsurance: 900 } })).toBe(false);
  });
});

describe("sheetFromScenario", () => {
  const cur = { fees: { ...standardFees(), adminFee: 500, titleInsurance: 755, escrowFee: 785 }, customFees: [{ id: 1, section: "A", label: "Lock fee", amount: 250 }], hiddenFees: ["homeWarranty"] };
  const now = new Date("2026-11-20T12:00:00Z");
  it("purchase takes every figure", () => {
    const s = sheetFromScenario("purchase", cur, { now });
    expect(s.fees.adminFee).toBe(500);
    expect(s.fees.titleInsurance).toBe(755);
    expect(s.fees.homeWarranty).toBe(0);
    expect(s.savedAt).toBe(now.toISOString());
    expect(s.customFees).toHaveLength(1);
  });
  it("refinance leaves title and escrow on the schedule unless they were typed", () => {
    expect(sheetFromScenario("refi", cur, { now }).fees.titleInsurance).toBeNull();
    const kept = sheetFromScenario("refi", cur, { now, keepTitleEscrow: true });
    expect(kept.fees.titleInsurance).toBe(755);
    expect(kept.hiddenFees).toEqual([]);
  });
});

describe("account sync", () => {
  const A = { purchase: { fees: { adminFee: 1 } }, refi: null };
  const B = { purchase: { fees: { adminFee: 2 } }, refi: { fees: { adminFee: 3 } } };
  const none = { purchase: null, refi: null };
  const me = "lo@example.test";
  const marker = (store, email = me) => ({ email, json: canonFeeDefaults(store) });

  it("the account wins on a device that has nothing pending", () => {
    expect(reconcileFeeDefaults({ local: A, marker: marker(A), email: me, server: B, serverHasRow: true })).toEqual({ store: B, push: false });
    expect(reconcileFeeDefaults({ local: A, marker: null, email: me, server: B, serverHasRow: true })).toEqual({ store: B, push: false });
  });
  it("an edit that never reached the account is sent up", () => {
    expect(reconcileFeeDefaults({ local: B, marker: marker(A), email: me, server: A, serverHasRow: true })).toEqual({ store: B, push: true });
  });
  it("a reset on another device comes down as the standard sheets", () => {
    expect(reconcileFeeDefaults({ local: A, marker: marker(A), email: me, server: none, serverHasRow: true }).store).toEqual(none);
  });
  it("first sync uploads this device's sheets", () => {
    expect(reconcileFeeDefaults({ local: A, marker: null, email: me, deviceOwner: me, server: null, serverHasRow: false })).toEqual({ store: A, push: true });
    expect(reconcileFeeDefaults({ local: none, marker: null, email: me, deviceOwner: "", server: null, serverHasRow: false })).toEqual({ store: none, push: false });
  });
  it("another LO's leftovers are not saved onto this account", () => {
    expect(reconcileFeeDefaults({ local: A, marker: marker(A, "other@example.test"), email: me, deviceOwner: "other@example.test", server: null, serverHasRow: false })).toEqual({ store: none, push: false });
    expect(reconcileFeeDefaults({ local: A, marker: marker(B, "other@example.test"), email: me, server: B, serverHasRow: true })).toEqual({ store: B, push: false });
  });
  it("the sync marker round-trips", () => {
    const st = memStore();
    expect(readSyncMarker(st)).toBeNull();
    writeSyncMarker(st, me, A);
    expect(readSyncMarker(st)).toEqual(marker(A));
  });
  it("reads and writes through Ops", async () => {
    const calls = [];
    const ok = (body) => async (url, opts) => { calls.push({ url, opts }); return { ok: true, json: async () => body }; };
    expect(await fetchAccountFeeDefaults("https://ops.test", "tok", ok({ sheets: A, updated_at: "2026-11-20T00:00:00Z" }))).toEqual({ server: A, serverHasRow: true });
    expect(await fetchAccountFeeDefaults("https://ops.test", "tok", ok({ sheets: null, updated_at: null }))).toEqual({ server: null, serverHasRow: false });
    expect(await fetchAccountFeeDefaults("https://ops.test", "tok", async () => ({ ok: false }))).toBeNull();
    expect(await fetchAccountFeeDefaults("https://ops.test", "tok", async () => { throw new Error("offline"); })).toBeNull();
    expect(await pushAccountFeeDefaults("https://ops.test", "tok", A, ok({ ok: true }))).toBe(true);
    const sent = calls[calls.length - 1];
    expect(sent.url).toBe("https://ops.test/api/pipeline-data?_route=bp-fee-defaults");
    expect(JSON.parse(sent.opts.body)).toEqual({ sheets: { v: 2, purchase: A.purchase, refi: null } });
    expect(sent.opts.headers.Authorization).toBe("Bearer tok");
    expect(await pushAccountFeeDefaults("https://ops.test", "tok", A, async () => ({ ok: false }))).toBe(false);
  });
});

describe("percent fees", () => {
  it("starts points as a percent and the origination fee in dollars, both at zero", () => {
    expect(standardSheet("purchase").pcts).toEqual({ discountAmt: 0, originatorComp: null });
    expect(standardSheet("refi").pcts).toEqual({ discountAmt: 0, originatorComp: null });
  });
  it("keeps a percent, leaves it out of the dollar total and caps it", () => {
    const s = normalizeSheet("purchase", { fees: { originatorComp: 900 }, pcts: { originatorComp: 1, discountAmt: 0.5 } });
    expect(s.pcts).toEqual({ discountAmt: 0.5, originatorComp: 1 });
    expect(s.fees.originatorComp).toBe(0);
    expect(sheetTotal(s)).toBe(12812);
    expect(sheetPctTotal(s)).toBe(1.5);
    expect(normalizeSheet("purchase", { pcts: { originatorComp: 40 } }).pcts.originatorComp).toBe(10);
  });
  it("a sheet saved in dollars stays in dollars", () => {
    const s = normalizeSheet("purchase", { fees: { originatorComp: 900, discountAmt: 500 } });
    expect(s.pcts).toEqual({ discountAmt: null, originatorComp: null });
    expect(sheetTotal(s)).toBe(12812 + 1400);
  });
  it("reads a hand-added Discount Points fee as the built-in row", () => {
    const raw = { customFees: [{ id: 1, section: "A", label: "Discount Points", amount: 2500 }, { id: 2, section: "A", label: "Rush fee", amount: 100 }] };
    const s = normalizeSheet("refi", raw);
    expect(s.fees.discountAmt).toBe(2500);
    expect(s.pcts.discountAmt).toBeNull();
    expect(s.customFees.map((f) => f.label)).toEqual(["Rush fee"]);
    expect(normalizeSheet("refi", s)).toEqual(s);
  });
  it("a removed origination fee drops its percent", () => {
    expect(normalizeSheet("purchase", { pcts: { originatorComp: 1 }, hiddenFees: ["originatorComp"] }).pcts.originatorComp).toBeNull();
  });
  it("matches and copies a scenario's percents", () => {
    const raw = { pcts: { originatorComp: 1 } };
    const sheet = normalizeSheet("purchase", raw);
    const live = { fees: sheet.fees, pcts: { originatorComp: 1, discountAmt: 0 }, customFees: [], hiddenFees: [] };
    expect(feesMatchSheet(live, "purchase", raw)).toBe(true);
    expect(feesMatchSheet({ ...live, pcts: { originatorComp: 1.25, discountAmt: 0 } }, "purchase", raw)).toBe(false);
    expect(sheetFromScenario("purchase", live).pcts).toEqual({ discountAmt: 0, originatorComp: 1 });
  });
  it("works a fee out on the loan", () => {
    expect(feeOnLoan(1, 0, 800000)).toBe(8000);
    expect(feeOnLoan(0.875, 0, 817450)).toBe(7152.69);
    expect(feeOnLoan(null, 995, 800000)).toBe(995);
    expect(feeOnLoan(0, 995, 800000)).toBe(0);
  });
});

describe("sheetState: a sheet as a new scenario's state", () => {
  it("the standard purchase sheet: origination in dollars, 0% points", () => {
    const st = sheetState("purchase", null, 100);
    expect(st.originatorPct).toBe(null);
    expect(st.discountPts).toBe(0);
    expect(st.discountAmt).toBe(null);
    expect(st.customFees).toEqual([]);
  });
  it("percent fees become the scenario's percents", () => {
    const st = sheetState("purchase", { fees: { processingFee: 995 }, pcts: { originatorComp: 1, discountAmt: 0.5 }, customFees: [{ section: "B", label: "HOA cert", amount: 150 }] }, 100);
    expect(st.processingFee).toBe(995);
    expect(st.originatorPct).toBe(1);
    expect(st.originatorComp).toBe(0);
    expect(st.discountPts).toBe(0.5);
    expect(st.discountAmt).toBe(null);
    expect(st.customFees).toEqual([{ id: 100, section: "B", label: "HOA cert", amount: 150 }]);
  });
  it("dollar points stay dollars, and a refinance starts with no purchase title lines", () => {
    const st = sheetState("refi", { fees: { discountAmt: 2500 }, pcts: { discountAmt: null } }, 1);
    expect(st.discountAmt).toBe(2500);
    expect(st.discountPts).toBe(0);
    // Title and escrow are left out, over a blank state's purchase figures too:
    // opening a refinance without them is what prices them on the schedule.
    const saved = JSON.parse(JSON.stringify({ titleInsurance: 2000, escrowFee: 2400, ...st }));
    expect("titleInsurance" in saved || "escrowFee" in saved).toBe(false);
    expect(st).toMatchObject({ courierFee: 0, loanTieInFee: 0, notaryFee: 0, envProtectionLien: 0 });
  });
  it("a refinance sheet with its own title and escrow keeps them", () => {
    expect(sheetState("refi", { fees: { titleInsurance: 700, escrowFee: 1200 } }, 1)).toMatchObject({ titleInsurance: 700, escrowFee: 1200 });
  });
});

describe("appraisal paid outside closing", () => {
  it("credits the fee back only once it is marked paid", () => {
    expect(appraisalPaidCredit({ appraisalPaid: true, appraisalFee: 850 })).toBe(850);
    expect(appraisalPaidCredit({ appraisalPaid: false, appraisalFee: 850 })).toBe(0);
    expect(appraisalPaidCredit({ appraisalFee: 850 })).toBe(0);
    expect(appraisalPaidCredit({ appraisalPaid: true, appraisalFee: 0 })).toBe(0);
    expect(appraisalPaidCredit(null)).toBe(0);
  });
});
