// src/lib/RefiSummaryPdf.jsx — Refinance Savings Summary, one page.
//
// A vector-PDF rendition of the spreadsheet Christo has closed refis with for
// years (screenshot 2026-07-22): Option 1 (monthly cash flow, current/new/
// delta), Option 2 (long-term difference), Cash to Close Summary, Net Cash
// Out. Optional page 2 is the Initial Fees Worksheet — the same page the
// standalone fees PDF renders (FeesWorksheetPage).
//
// Contract matches FeesWorksheetPdf: pure module, every input via props,
// loaded only through a dynamic import so react-pdf stays out of the main
// bundle. Fonts are registered by FeesWorksheetPdf.jsx on import.

import { fmtPhone } from "./phone.js";
import React from "react";
import { Document, Page, View, Text, StyleSheet } from "@react-pdf/renderer";
import { refiFeeRows, refiHeld, REFI_DEBTS_ROW } from "./refiUpfront.js";
import { FeesWorksheetPage } from "./FeesWorksheetPdf.jsx";
import { RateLadderPage } from "./RateLadderPdf.jsx";
import { VaResidualPage } from "./VaResidualPdf.jsx";

const usd = (v) =>
  v == null || !isFinite(v) || isNaN(v)
    ? "$0"
    : new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 0, maximumFractionDigits: 0 }).format(v);
const usd2 = (v) =>
  v == null || !isFinite(v) || isNaN(v)
    ? "$0.00"
    : new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(v);
const signed2 = (v) => (v > 0 ? "+" : v < 0 ? "−" : "") + usd2(Math.abs(v || 0));

const INDIGO = "#3B6BF5";
const INK = "#171717";
const SUB = "#525252";
const MUTED = "#737373";
const HAIR = "#E8E8E8";
const GREEN = "#12a150";
const ORANGE = "#d97706";
const RED = "#e5484d";
const TINT = "#EFF3FE";
const GREEN_TINT = "#E8F7EE";

const ROOMY = StyleSheet.create({
  page: { paddingTop: 14, paddingBottom: 12, paddingHorizontal: 34, fontFamily: "Inter", fontSize: 9, color: INK, backgroundColor: "#FFFFFF" },
  headerRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start" },
  loName: { fontFamily: "Inter-Bold", fontSize: 15 },
  loMeta: { fontSize: 8.5, color: SUB, marginTop: 2 },
  hTitle: { fontFamily: "Inter-Bold", fontSize: 17, color: INDIGO, textAlign: "right" },
  hSub: { fontSize: 8.5, color: SUB, textAlign: "right", marginTop: 2 },
  rule: { height: 2, backgroundColor: INDIGO, marginTop: 7, marginBottom: 6 },
  metaRow: { flexDirection: "row", justifyContent: "space-between", fontSize: 8, color: MUTED, marginBottom: 8 },
  estimateBar: { flexDirection: "row", alignItems: "center", backgroundColor: "#FDF3E1", borderRadius: 4, paddingVertical: 4, paddingHorizontal: 8, marginBottom: 6 },
  estimateTag: { fontFamily: "Inter-Bold", fontSize: 7.5, color: ORANGE, letterSpacing: 0.8, marginRight: 8 },
  estimateText: { fontSize: 8, color: SUB, flex: 1 },

  secHead: { backgroundColor: TINT, borderRadius: 4, paddingVertical: 3.5, paddingHorizontal: 8, marginTop: 6, marginBottom: 3 },
  secHeadText: { fontFamily: "Inter-Bold", fontSize: 9.5, color: INDIGO, letterSpacing: 0.4, textTransform: "uppercase" },

  // Option 1 table
  th: { flexDirection: "row", borderBottomWidth: 1, borderBottomColor: HAIR, paddingVertical: 3 },
  tr: { flexDirection: "row", borderBottomWidth: 0.5, borderBottomColor: HAIR, paddingVertical: 2 },
  trTotal: { flexDirection: "row", backgroundColor: GREEN_TINT, borderRadius: 3, paddingVertical: 4, marginTop: 2 },
  cLabel: { width: "31%", fontSize: 8.5, color: SUB, paddingLeft: 2 },
  cNum: { width: "23%", fontSize: 8.5, textAlign: "right", paddingRight: 4 },
  bold: { fontFamily: "Inter-Bold" },

  // Simple label:value line rows
  line: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 2, borderBottomWidth: 0.5, borderBottomColor: HAIR },
  lineLabel: { fontSize: 8.5, color: SUB },
  lineValue: { fontSize: 8.5, textAlign: "right" },
  lineTotal: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 4, paddingHorizontal: 6, backgroundColor: GREEN_TINT, borderRadius: 3, marginTop: 2 },

  note: { fontSize: 7, color: MUTED, marginTop: 2 },

  // Cost of Waiting table — compact so page 1 stays a single page
  cwLabel: { width: "24%", fontSize: 7.5, color: SUB, paddingLeft: 2 },
  cwNum: { width: "19%", fontSize: 7.5, textAlign: "right", paddingRight: 4 },
  twoCol: { flexDirection: "row", gap: 14, marginTop: 2 },
  col: { flex: 1 },

  // In-flow (NOT absolutely positioned): an absolute footer overlapped the
  // content once the Cost of Waiting table filled the page (Christo 7.24).
  foot: { marginTop: 10 },
  footText: { fontSize: 6.5, color: MUTED, lineHeight: 1.3 },
  footGen: { fontSize: 6.5, color: MUTED, marginTop: 2 },
});

// A notice bar (estimate, illustration, ARM) or a financed fee row takes the
// little room page 1 has left, so the rows close up to keep it on one page.
const TIGHT = { ...ROOMY,
  page: { ...ROOMY.page, paddingTop: 10, paddingBottom: 8 },
  rule: { ...ROOMY.rule, marginTop: 4, marginBottom: 4 }, metaRow: { ...ROOMY.metaRow, marginBottom: 5 },
  estimateBar: { ...ROOMY.estimateBar, paddingVertical: 3, marginBottom: 3 }, estimateText: { ...ROOMY.estimateText, fontSize: 7.5 },
  secHead: { ...ROOMY.secHead, paddingVertical: 2.5, marginTop: 4, marginBottom: 2 },
  th: { ...ROOMY.th, paddingVertical: 2 }, tr: { ...ROOMY.tr, paddingVertical: 1.3 }, trTotal: { ...ROOMY.trTotal, paddingVertical: 3 },
  line: { ...ROOMY.line, paddingVertical: 1.4 }, lineTotal: { ...ROOMY.lineTotal, paddingVertical: 3 }, foot: { marginTop: 5 },
};

const monthName = (m) => ["January","February","March","April","May","June","July","August","September","October","November","December"][((m - 1) % 12 + 12) % 12];

export function RefiSummaryDoc(p) {
  const c = p.calc || {};
  const s = p.illustration || p.armNote || p.refiArmViewLabel || c.refiFromStatement === false || refiFeeRows(c).length || refiHeld(c) ? TIGHT : ROOMY;
  const dateStr = new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });
  const propLine = p.propertyTBD ? "TBD" : (p.propertyAddress || "—");
  const locLine = `${p.city || ""}${p.propertyState ? ", " + p.propertyState : ""}${p.propertyZip ? " " + p.propertyZip : ""}`;

  // ── Option 1 — monthly cash flow ──
  // Junior liens being paid off (2026-08-04, third lien 2026-08-07): each
  // one's payment sits on the CURRENT side and disappears on the new — a
  // subordinated lien's payment stays on BOTH sides — so they join the table,
  // the total, and the verdict figure, keeping every column reconcilable. The
  // current LOAN AMOUNT is everything the new loan replaces: first balance +
  // every paid-off junior. Deferred DPA liens (CalHFA MyHome / ZIP) print at
  // $0/$0 — no payment, but the client sees the lien is handled.
  const lienPmtSaved = c.refiLienPmtSaved || 0;
  const lienPmtCur = c.refiLienPmtCur || 0;
  const lienPmtNew = c.refiLienPmtNew || 0;
  const liens = c.refiLiens || [];
  // Consolidated consumer debts (2026-08-25): same treatment as paid-off
  // liens — their payments sit on the CURRENT side and vanish on the new.
  const paidDebts = c.refiPaidDebts || [];
  const debtPmtSaved = c.refiDebtPmtSaved || 0;
  const retiredPmtSaved = lienPmtSaved + debtPmtSaved;
  // Tax/ins rows carry over unchanged, so the LO can hide them to cut noise
  // (Christo 2026-08-04). Totals follow the visible rows.
  const showTI = p.refiShowTaxIns !== false;
  // Paying off a second: the current side is BOTH liens, so its rate is the
  // blended rate — beating the first's rate alone understates the win
  // (Christo 2026-08-04).
  const secondInPayoff = (c.refiCurTotalDebt ?? 0) > (c.refiEffBalance || 0);
  // No current payment entered (lib/refiGap.js): the new column and "--", never
  // a loan that costs $0 a month.
  const noPay = c.refiGap === "payment";
  const cur = {
    loan: c.refiCurTotalDebt ?? (c.refiEffBalance || 0),
    rate: secondInPayoff && c.refiBlendedRate > 0 ? c.refiBlendedRate : (Number(p.refiCurrentRate) || 0),
    prin: c.refiCurPrinThisMonth || 0, int: c.refiCurIntThisMonth || 0,
    tax: c.refiCurMonthlyTax || 0, ins: c.refiCurMonthlyIns || 0,
    mi: Number(p.refiCurrentMI) || 0, hoa: Number(p.hoa) || 0,
  };
  // Each total is the sum of the rows printed above it — nothing else
  // (Christo 2026-08-14). refiCurTotalPmt carries the servicer's escrow
  // COLLECTION (cushion + shortage spread in combined mode), which is not what
  // the Taxes/Insurance rows print — using it made "Monthly Payment saved"
  // disagree with the P&I+MI verdict by an invisible $262/mo, and neither
  // total counted the HOA row both columns print. A client footing a column
  // with a calculator now lands exactly on the total.
  cur.total = cur.prin + cur.int + cur.mi + lienPmtCur + debtPmtSaved + (showTI ? cur.tax + cur.ins + cur.hoa : 0);
  const nw = {
    loan: c.refiNewLoanAmt || 0, rate: Number(p.rate) || 0,
    prin: c.refiNewPrinThisMonth || 0, int: c.refiNewIntThisMonth || 0,
    tax: c.refiNewMonthlyTax || 0, ins: c.refiNewMonthlyIns || 0,
    mi: c.refiNewMI || 0, hoa: Number(p.hoa) || 0,
  };
  nw.total = nw.prin + nw.int + nw.mi + lienPmtNew + (showTI ? nw.tax + nw.ins + nw.hoa : 0);
  const savings = cur.total - nw.total; // positive = saving money
  // The verdict figure is P&I + MI only (doc 7.23) — taxes/insurance/HOA carry
  // over unchanged on a refi, so they cancel out of the savings math.
  const piMiSavings = (cur.prin + cur.int + cur.mi + lienPmtSaved + debtPmtSaved) - (nw.prin + nw.int + nw.mi);
  // Retired liens take the PMI slot when there's no PMI — you'd almost never
  // carry both, so it's either-or (Christo 2026-08-04). With PMI in play
  // anyway, every row prints.
  const pmiRow = ["PMI", usd2(cur.mi), usd2(nw.mi), signed2(nw.mi - cur.mi)];
  const lienRows = liens.map((L) => {
    const nwPmt = L.plan === "payoff" ? 0 : L.pmt;
    const label = L.pos === "2nd"
      ? (L.kind === "heloc" ? "HELOC Payment" : "2nd Lien Payment")
      : "3rd Lien Payment";
    return [label, usd2(L.pmt), usd2(nwPmt), signed2(nwPmt - L.pmt)];
  });
  const hasMi = cur.mi > 0 || nw.mi > 0;
  const lienLabel = c.refiLienLabel || "1st + 2nd";
  const rowsAll = [
    [secondInPayoff ? `Loan Amount (${lienLabel})` : "Loan Amount", usd2(cur.loan), usd2(nw.loan), signed2(nw.loan - cur.loan)],
    [secondInPayoff ? `Blended Rate (${lienLabel})` : "Rate", cur.rate.toFixed(3) + "%", nw.rate.toFixed(3) + "%", (nw.rate - cur.rate > 0 ? "+" : "") + (nw.rate - cur.rate).toFixed(3) + "%"],
    ["Principal", usd2(cur.prin), usd2(nw.prin), signed2(nw.prin - cur.prin)],
    ["Interest", usd2(cur.int), usd2(nw.int), signed2(nw.int - cur.int)],
    ...(showTI ? [
      ["Taxes", usd2(cur.tax), usd2(nw.tax), signed2(nw.tax - cur.tax)],
      ["Insurance", usd2(cur.ins), usd2(nw.ins), signed2(nw.ins - cur.ins)],
    ] : []),
    ...(lienRows.length ? (hasMi ? [pmiRow, ...lienRows] : lienRows) : [pmiRow]),
    // Consolidated debts — one aggregate row at the bottom, per Christo
    // 2026-08-25: today's payments vs $0 after the refi retires them.
    ...(paidDebts.length ? [[`Other Debts (${paidDebts.length} paid off)`, usd2(debtPmtSaved), usd2(0), signed2(-debtPmtSaved)]] : []),
    ...(showTI ? [["HOA", usd2(cur.hoa), usd2(nw.hoa), signed2(nw.hoa - cur.hoa)]] : []),
  ];
  const rows1 = noPay ? rowsAll.map((r, i) => (r[0] === "Principal" || r[0] === "Interest" ? [r[0], "--", r[2], "--"] : i > 1 ? [r[0], r[1], r[2], "--"] : r)) : rowsAll;

  // ── Option 2 — long term ──
  const maturity = (() => {
    // The app's effective maturity first — it prefers a stated/manual maturity
    // date, which survives modifications and recasts that closed-date + term
    // cannot see (the sheet printed Jul 2050 while the app honored the
    // statement's Jun 2054 — Christo 2026-08-08). Closed + term is only the
    // fallback.
    const eff = c.refiEffMaturity ? new Date(c.refiEffMaturity) : null;
    if (eff && !isNaN(eff)) return eff.toLocaleDateString("en-US", { year: "numeric", month: "short" });
    if (!p.refiClosedDate) return null;
    const [y, m] = String(p.refiClosedDate).split("-").map(Number);
    if (!y || !m) return null;
    const termMos = (Number(p.refiOriginalTerm) || 30) * 12;
    const d = new Date(y, m - 1 + termMos, 1);
    return d.toLocaleDateString("en-US", { year: "numeric", month: "short" });
  })();
  const accel = c.refiAccelPayoff || {};
  const accelPayoffDate = accel.newPayoffMos > 0
    ? (() => { const d = new Date(); d.setMonth(d.getMonth() + accel.newPayoffMos); return d.toLocaleDateString("en-US", { year: "numeric", month: "short" }); })()
    : null;
  const fewerPayments = Math.max(0, (accel.curPayoffMos || 0) - (accel.newPayoffMos || 0));
  const samePayment = (c.refiNewPi || 0) + Math.max(0, c.refiPiMiSavings || 0);
  // Option 2's lifetime savings must price the SAME-PAYMENT plan — what the
  // section is about — not the minimum-payment comparison (which goes negative
  // whenever a short remaining term restarts at 360 and clamped to a useless
  // $0, Christo 2026-08-04).
  //
  // With a paid-off second (Christo 2026-08-05): the CURRENT plan's true cost
  // is first P&I PLUS the second's carry every month — and because an
  // interest-only HELOC never amortizes, its ENTIRE principal is still owed
  // when the first pays off. Charge the current plan both (carry to the
  // first's payoff, then the untouched balance as a lump — the floor; in
  // reality the carry runs longer). The same-payment plan retires both liens,
  // so the two columns both end debt-free.
  // Retired-lien balances count whether or not they billed monthly — a
  // deferred CalHFA/ZIP lien's balance still comes due on the current plan.
  // Consolidated consumer debts get the same floor: their carry rides the
  // current plan (revolving minimums barely amortize) and their balances
  // are owed either way.
  const accelLifetimeSavings = (accel.newPayoffMos > 0 && accel.curPayoffMos > 0 && c.refiEffPI > 0)
    ? ((c.refiEffPI + lienPmtSaved + debtPmtSaved) * accel.curPayoffMos)
      + (c.refiLienPayoffBalTotal || 0)
      + (c.refiDebtBalTotal || 0)
      - (samePayment * accel.newPayoffMos)
      - (c.totalClosingCosts || 0)
    : 0;

  // ── Household interest rate (cash-out only, Christo 2026-11-15) ──
  // The blend across EVERY debt, today vs after the refi, row by row: what
  // the cash-out replaces, what it pays off, what stays. Math lives in
  // lib/householdRate.js (computed by the engine as calc.householdRate).
  // Only when it says more than the Rate row: there's debt beyond the first.
  const hh = c.householdRate;
  // The LO can switch it off per scenario (refiPdfHousehold); on by default.
  const showHousehold = p.refiPdfHousehold !== false && p.refiPurpose === "Cash-Out" && hh && hh.mode === "refi" && hh.after
    && hh.today.items.length > 1 && hh.today.rate != null && hh.after.rate != null;
  const pct = (r) => `${Number((r || 0).toFixed(3))}%`;
  const hhDelta = showHousehold ? hh.after.rate - hh.today.rate : 0;
  const signedUsd = (v) => (v > 0.5 ? "+" : v < -0.5 ? "−" : "") + usd(Math.abs(v || 0));
  // One line naming each debt and what happens to it, rate in parentheses.
  const hhNote = (compact) => {
    if (!showHousehold) return "";
    // Up to 3 names per group; past that, a count and the group's blended
    // rate, so a long debt list can't push page 1 onto a second page.
    const named = (fates) => {
      const g = hh.rows.filter(r => fates.includes(r.fate));
      if (g.length <= 3) return g.map(r => `${r.label}${r.rateMissing ? "" : ` (${pct(r.rate)})`}`).join(", ");
      const priced = g.filter(r => !r.rateMissing && r.balance > 0);
      const bal = priced.reduce((t, r) => t + r.balance, 0);
      return `${g.length} debts${bal > 0 ? ` averaging ${pct(priced.reduce((t, r) => t + r.balance * r.rate, 0) / bal)}` : ""}`;
    };
    const parts = [];
    // Half-width keeps only what the refi pays off; the replaced mortgage is
    // already in Option 1 and what stays is implied.
    const replaced = compact ? "" : named(["replaced"]); if (replaced) parts.push(`Replaced: ${replaced}.`);
    const paid = named(["consolidated", "paid"]); if (paid) parts.push(`Paid off: ${paid}.`);
    const stays = compact ? "" : named(["stays"]); if (stays) parts.push(`Stays: ${stays}.`);
    const nm = hh.today.missing.length;
    const miss = !nm ? "" : compact ? ` ${nm} without a rate left out.`
      : ` No rate given for ${nm > 2 ? `${nm} debts` : hh.today.missing.map(m => m.label).join(", ")}, so ${nm === 1 ? "it's" : "they're"} left out.`;
    return `${parts.join(" ")}${compact ? "" : " Weighted by balance."}${miss}`;
  };

  // Household block: compact = half-width (label | Today | After, change in
  // the note); full = Option 1's four-column grid with a Change column.
  const householdBlock = (compact) => {
    const L = compact ? [s.cLabel, { width: "40%" }] : [s.cLabel];
    const N = compact ? [s.cNum, { width: "30%" }] : [s.cNum];
    const deltaTxt = Math.abs(hhDelta) < 0.005 ? "No change" : `${hhDelta > 0 ? "+" : "−"}${Math.abs(hhDelta).toFixed(2)} pts`;
    const deltaColor = Math.abs(hhDelta) < 0.005 ? SUB : hhDelta > 0 ? RED : GREEN;
    const rows = [
      ["Total owed", usd(hh.today.totalOwed), usd(hh.after.totalOwed), signedUsd(hh.after.totalOwed - hh.today.totalOwed)],
      ["Interest / mo", usd(hh.today.monthlyInterest), usd(hh.after.monthlyInterest), signedUsd(hh.after.monthlyInterest - hh.today.monthlyInterest)],
    ];
    return (
      <>
        <View style={s.secHead}><Text style={s.secHeadText}>Household Interest Rate</Text></View>
        <View style={s.th}>
          <Text style={[...L, s.bold, { color: INK }]}>All debts</Text>
          <Text style={[...N, s.bold]}>Today</Text>
          <Text style={[...N, s.bold]}>After Refi</Text>
          {!compact && <Text style={[s.cNum, s.bold]}>Change</Text>}
        </View>
        {rows.map(([l, a, b, d]) => (
          <View key={l} style={s.tr}>
            <Text style={L}>{l}</Text>
            <Text style={N}>{a}</Text>
            <Text style={N}>{b}</Text>
            {!compact && <Text style={[s.cNum, { color: SUB }]}>{d}</Text>}
          </View>
        ))}
        <View style={s.trTotal}>
          <Text style={[...L, s.bold, { color: INK }]}>Household Rate</Text>
          <Text style={[...N, s.bold]}>{pct(hh.today.rate)}</Text>
          <Text style={[...N, s.bold, compact ? { color: deltaColor } : {}]}>{pct(hh.after.rate)}{compact && Math.abs(hhDelta) >= 0.005 ? ` (${hhDelta > 0 ? "+" : "−"}${Math.abs(hhDelta).toFixed(2)})` : ""}</Text>
          {!compact && <Text style={[s.cNum, s.bold, { color: deltaColor }]}>{deltaTxt}</Text>}
        </View>
        <Text style={s.note}>{hhNote(compact)}</Text>
      </>
    );
  };

  const cowRows = c.refiCostOfWaiting || [];
  const cowBlock = (compact) => {
    const L = compact ? [s.cwLabel, { width: "28%" }] : [s.cwLabel];
    const N = compact ? [s.cwNum, { width: "18%" }] : [s.cwNum];
    return (
      <>
        <View style={s.secHead}><Text style={s.secHeadText}>{compact ? "Cost of Waiting · Breakeven Mos" : "Cost of Waiting · Breakeven Analysis"}</Text></View>
        <View style={s.th}>
          <Text style={[...L, s.bold, { color: INK }]}>{compact ? "Rate drop" : "Waiting for"}</Text>
          {(compact ? ["1 Yr", "2 Yrs", "3 Yrs", "4 Yrs"] : ["1 Year", "2 Years", "3 Years", "4 Years"]).map((h) => (
            <Text key={h} style={[...N, s.bold]}>{h}</Text>
          ))}
        </View>
        <View style={s.tr}>
          <Text style={L}>Lost Savings</Text>
          {cowRows[0].years.map((cell, j) => (
            <Text key={j} style={N}>{usd(cell.lostSavings)}</Text>
          ))}
        </View>
        {cowRows.map((row, i) => (
          <View key={i} style={s.tr}>
            <Text style={L}>−{row.drop}%{compact ? "" : " rate drop"}</Text>
            {row.years.map((cell, j) => (
              <Text key={j} style={[...N, { color: cell.breakeven >= 120 ? RED : cell.breakeven >= 60 ? ORANGE : GREEN }]}>
                {cell.breakeven >= 999 ? "Never" : `${cell.breakeven} mo`}
              </Text>
            ))}
          </View>
        ))}
        {/* Compact: the header carries "breakeven months"; no room for the note. */}
        {!compact && <Text style={s.note}>Breakeven months: how long a future lower-rate refinance would take to catch up to the savings missed by waiting for that rate.</Text>}
      </>
    );
  };

  // ── Cash to close + net cash ──
  // One row for the financed fee and FHA's refund together: this page is full.
  const feeRows = refiFeeRows(c).filter(([l]) => l !== REFI_DEBTS_ROW), feeNet = feeRows.reduce((t, [, v]) => t + v, 0);
  const cashRows = [
    ["Future Loan", "+", c.refiNetNewLoan],
    ...(feeRows.length ? [[feeRows.length > 1 ? `FHA Upfront MIP, less ${usd(feeRows[1][1])} old refund` : feeRows[0][0], feeNet < 0 ? "−" : "+", Math.abs(feeNet)]] : []),
    ["Closing Costs", "−", c.refiNetClosingCosts],
    ["Prepaid Expenses", "−", c.refiNetPrepaids],
    ["Loans / Debts to Payoff", "−", (c.refiNetPayoff || 0) + (c.refiNetDebts || 0)],
    ...((c.refiNetCredits || 0) >= 0.5 ? [["Credits to Borrower", "+", c.refiNetCredits]] : []),
  ];
  const held = refiHeld(c); // a note under the payoff row, not a row
  const skipRows = (() => {
    const n = Number(p.refiSkipMonths) || 0;
    if (n <= 0 || noPay || !(c.refiCurTotalPmt > 0)) return [];
    // Which months get skipped (Christo 2026-08-04): closing early in the
    // month (2 skips) means the CLOSING month's own payment is the first one
    // skipped — close Sept 5 and you skip September AND October, not
    // October/November. Closing after the grace day (1 skip) made the
    // closing-month payment, so only the next month is skipped. The skipped
    // window is always the tail of [closing month, closing month + 1].
    const base = Number(p.closingMonth) || (new Date().getMonth() + 1);
    const first = base + (2 - Math.min(2, n));
    // A paid-off second stops billing at closing too — the skipped months
    // skip the WHOLE outlay, not just the first mortgage (Christo 2026-08-05).
    const perMonth = c.refiCurTotalPmt + (c.refiLienPmtSaved || 0);
    return Array.from({ length: n }, (_, i) => [`Skip ${monthName(first + i)} Payment`, perMonth]);
  })();

  return (
    <Document title={`Refi Savings Summary: ${p.scenarioName || ""}`} author={p.loanOfficer || "Loan Officer"}>
      <Page size="LETTER" style={s.page}>
        {/* Header */}
        <View style={s.headerRow}>
          <View>
            <Text style={s.loName}>{p.loanOfficer || "Loan Officer"}</Text>
            <Text style={s.loMeta}>Loan Officer{p.loNmls ? ` · NMLS #${p.loNmls}` : ""}</Text>
            {!!p.loPhone && <Text style={s.loMeta}>{fmtPhone(p.loPhone)}</Text>}
            {!!p.loEmail && <Text style={s.loMeta}>{p.loEmail}</Text>}
          </View>
          <View>
            <Text style={s.hTitle}>REFINANCE SAVINGS SUMMARY</Text>
            <Text style={s.hSub}>
              <Text style={{ color: INK, fontFamily: "Inter-Bold" }}>Real</Text>
              <Text style={{ color: INDIGO, fontFamily: "Inter-Bold" }}>Stack</Text>
              {"  ·  Blueprint"}
            </Text>
          </View>
        </View>
        <View style={s.rule} />
        <View style={s.metaRow}>
          <Text>{p.borrowerName ? `Prepared for ${p.borrowerName}` : " "}</Text>
          <Text>{propLine !== "—" ? `${propLine} · ${locLine}` : locLine}</Text>
          <Text>{dateStr}</Text>
        </View>
        {/* ARM "as of" view (2026-11-24): the current side is priced at a
            future worst-case adjustment. Say which one on the page. */}
        {p.refiArmViewLabel ? (
          <View style={s.estimateBar}>
            <Text style={s.estimateTag}>ARM</Text>
            <Text style={s.estimateText}>{p.refiArmViewLabel}</Text>
          </View>
        ) : null}
        {/* A refinance the software built off a closed loan, not priced yet. */}
        {p.illustration ? (
          <View style={s.estimateBar}>
            <Text style={s.estimateTag}>ILLUSTRATION</Text>
            <Text style={s.estimateText}>{p.illustration}{p.armNote ? ` ${p.armNote}` : ""}{c.refiFromStatement === false ? " The current loan is estimated from its original note." : ""}</Text>
          </View>
        ) : p.armNote ? (
          <View style={s.estimateBar}>
            <Text style={s.estimateTag}>ARM</Text>
            <Text style={s.estimateText}>{p.armNote}</Text>
          </View>
        ) : null}
        {/* No statement → the current loan was rebuilt from the original note.
            Say so on the page the borrower holds (Refi Hunter Phase 2). */}
        {c.refiFromStatement === false && !p.illustration && (
          <View style={s.estimateBar}>
            <Text style={s.estimateTag}>ESTIMATE</Text>
            <Text style={s.estimateText}>Your current balance and payment are estimated from the original loan, not read from a statement. Send your latest statement to firm these numbers up.</Text>
          </View>
        )}

        {/* ── Option 1: Cash Flow Savings ── */}
        <View style={s.secHead}><Text style={s.secHeadText}>Option 1 · Cash Flow Savings</Text></View>
        <View style={s.th}>
          <Text style={[s.cLabel, s.bold, { color: INK }]}> </Text>
          <Text style={[s.cNum, s.bold]}>Current</Text>
          <Text style={[s.cNum, s.bold]}>New</Text>
          <Text style={[s.cNum, s.bold]}>Delta</Text>
        </View>
        {rows1.map(([l, a, b, d], i) => (
          <View key={i} style={s.tr}>
            <Text style={s.cLabel}>{l}</Text>
            <Text style={s.cNum}>{a}</Text>
            <Text style={s.cNum}>{b}</Text>
            <Text style={[s.cNum, { color: SUB }]}>{d}</Text>
          </View>
        ))}
        <View style={s.trTotal}>
          <Text style={[s.cLabel, s.bold, { color: INK }]}>{showTI ? "Monthly Payment" : "Monthly P&I + MI"}</Text>
          <Text style={[s.cNum, s.bold]}>{noPay ? "--" : usd2(cur.total)}</Text>
          <Text style={[s.cNum, s.bold]}>{usd2(nw.total)}</Text>
          <Text style={[s.cNum, s.bold, { color: noPay ? SUB : savings >= 0 ? GREEN : RED }]}>{noPay ? "--" : savings >= 0 ? usd2(savings) + " saved" : signed2(nw.total - cur.total)}</Text>
        </View>
        {/* The breakeven sum: savings, cost, months. The send composer's
            Breakeven chip takes all three off together (Chris 2026-12-09): the
            savings are the table's total line and the cost is in Cash to Close
            and on the fees page, so without the months they only repeat. */}
        {p.hideBreakeven ? null : <>
        <View style={[s.line, { borderBottomWidth: 0, marginTop: 3 }]}>
          <Text style={[s.lineLabel, s.bold, { color: INK }]}>{retiredPmtSaved > 0 ? "Monthly Savings (P&I + MI + retired debts; taxes/ins/HOA unchanged)" : "Monthly Savings (P&I + MI; taxes/ins/HOA unchanged)"}</Text>
          <Text style={[s.lineValue, s.bold, { color: noPay ? SUB : piMiSavings >= 0 ? GREEN : RED }]}>{noPay ? "--" : piMiSavings >= 0 ? usd2(piMiSavings) : signed2(-piMiSavings)}</Text>
        </View>
        <View style={[s.line, { borderBottomWidth: 0 }]}>
          <Text style={[s.lineLabel, s.bold, { color: INK }]}>Refi Cost (closing costs only)</Text>
          <Text style={[s.lineValue, s.bold]}>{usd2(c.totalClosingCosts)}</Text>
        </View>
        <View style={[s.line, { borderBottomWidth: 0 }]}>
          <Text style={[s.lineLabel, s.bold, { color: INK }]}>Months to Break Even</Text>
          {/* Whole months, rounded up: the same figure the app and the 3-Point
              Test show. The PDF used to print the raw ratio (3.0 vs 4 on screen). */}
          <Text style={[s.lineValue, s.bold]}>{c.refiBreakevenMonths > 0 ? String(c.refiBreakevenMonths) : piMiSavings > 0 && c.totalClosingCosts > 0 ? String(Math.ceil(c.totalClosingCosts / piMiSavings)) : "—"}</Text>
        </View>
        </>}

        {/* ── Option 2: Long Term Difference ── */}
        <View style={s.secHead}><Text style={s.secHeadText}>Option 2 · Long-Term Difference (Reinvest the Savings)</Text></View>
        {[
          ["Current loan maturity date", maturity || "—"],
          ["Savings from doing the refinance", noPay ? "--" : usd2(Math.max(0, savings)) + "/mo"],
          ["Keep the same payment. Pays off when?", accelPayoffDate || "—"],
          ["How many fewer payments?", fewerPayments > 0 ? String(fewerPayments) : "—"],
          ["Monthly payment (P&I + MI, same-payment plan)", usd2(samePayment)],
        ].map(([l, v], i) => (
          <View key={i} style={s.line}>
            <Text style={s.lineLabel}>{l}</Text>
            <Text style={s.lineValue}>{v}</Text>
          </View>
        ))}
        <View style={s.lineTotal}>
          <Text style={[s.lineLabel, s.bold, { color: INK }]}>Savings over the life of the loan (same-payment plan)</Text>
          <Text style={[s.lineValue, s.bold, { color: accelLifetimeSavings >= 0 ? GREEN : RED }]}>{accelLifetimeSavings !== 0 ? usd(accelLifetimeSavings) : "—"}</Text>
        </View>
        {lienPmtSaved > 0 && (
          <Text style={s.note}>Current plan priced honestly: first P&I plus the {usd2(lienPmtSaved)}/mo junior-lien carry, and an interest-only lien never amortizes, so its full balance still comes due. The same-payment plan retires every lien.</Text>
        )}
        {lienPmtSaved === 0 && (c.refiLienPayoffBalTotal || 0) > 0 && (
          <Text style={s.note}>The junior lien{liens.length > 1 ? "s carry" : " carries"} no monthly payment, but {usd(c.refiLienPayoffBalTotal)} still comes due at payoff, sale, or refinance. The refinance retires {liens.length > 1 ? "them" : "it"} at closing.</Text>
        )}
        <Text style={s.note}>Option 3 is any blend of the two: bank part of the monthly savings, put the rest toward principal.</Text>


        {/* ── Cash to Close Summary ── */}
        <View style={s.twoCol}>
          <View style={s.col}>
            <View style={s.secHead}><Text style={s.secHeadText}>Cash to Close Summary</Text></View>
            {cashRows.map(([l, sign, v], i) => (
              <React.Fragment key={i}>
                <View style={s.line}>
                  <Text style={s.lineLabel}>{l}</Text>
                  <Text style={s.lineValue}>{sign} {usd2(v)}</Text>
                </View>
                {!!held && l === "Loans / Debts to Payoff" && <View style={s.line}><Text style={[s.lineLabel, { color: MUTED }]}>{`${held.label}: ${usd(held.amount)}`}</Text></View>}
              </React.Fragment>
            ))}
            <View style={s.lineTotal}>
              <Text style={[s.lineLabel, s.bold, { color: INK }]}>{(c.refiEstCashOut || 0) >= 0 ? "Estimated Cash Out" : "Estimated Cash to Close"}</Text>
              <Text style={[s.lineValue, s.bold, { color: (c.refiEstCashOut || 0) >= 0 ? GREEN : RED }]}>{usd2(c.refiEstCashOut)}</Text>
            </View>
            {p.refiPurpose !== "Cash-Out" && (
              <Text style={s.note}>Max cash back on a Rate/Term refi is the greater of $2,000 or 1% of the new loan balance.</Text>
            )}
          </View>

          {/* ── Net Cash Out ── */}
          <View style={s.col}>
            <View style={s.secHead}><Text style={s.secHeadText}>Net Cash in Hand</Text></View>
            <View style={s.line}>
              {/* The sign lives in the number, not in a "+/−" prefix — that
                  prefix printed "+/− -$8,537.56" on any negative figure, a
                  double sign that reads as a typo. signed2 is what every other
                  row in this file already uses; the label follows the sign the
                  same way the Estimated Cash Out row above does, so a positive
                  figure never sits under a "Cash to close" label. */}
              <Text style={s.lineLabel}>{(c.refiEstCashOut || 0) >= 0 ? "Cash out at closing" : "Cash to close"}</Text>
              <Text style={s.lineValue}>{signed2(c.refiEstCashOut)}</Text>
            </View>
            {skipRows.map(([l, v], i) => (
              <View key={i} style={s.line}>
                <Text style={s.lineLabel}>{l}</Text>
                <Text style={s.lineValue}>+ {usd2(v)}</Text>
              </View>
            ))}
            <View style={s.line}>
              <Text style={s.lineLabel}>Current escrow balance (refunded)</Text>
              <Text style={s.lineValue}>+ {usd2(c.refiEscrowRefund)}</Text>
            </View>
            {/* Blank filler rows so this column's total band lands at the SAME
                height as Estimated Cash to Close on the left (cashRows there;
                2 + skip count here) — Christo 7.24. */}
            {Array.from({ length: Math.max(0, cashRows.length + (held ? 1 : 0) - (2 + skipRows.length)) }, (_, i) => (
              <View key={"pad" + i} style={s.line}>
                <Text style={s.lineLabel}> </Text>
                <Text style={s.lineValue}> </Text>
              </View>
            ))}
            <View style={s.lineTotal}>
              <Text style={[s.lineLabel, s.bold, { color: INK }]}>Net Cash in Hand</Text>
              <Text style={[s.lineValue, s.bold, { color: (c.refiNetCashInHand || 0) >= 0 ? GREEN : RED }]}>{usd2(c.refiNetCashInHand)}</Text>
            </View>
            <Text style={s.note}>Skipped payments and the escrow refund arrive after closing. Cash you keep, not cash the loan pays out.</Text>
          </View>
        </View>

        {/* ── Household rate + Cost of Waiting ──
            Page 1 has ~15pt to spare once Cost of Waiting prints, so on a
            cash-out that shows the household rate the two sit side by side
            (compact) instead of stacking onto a second page. */}
        {showHousehold && cowRows.length > 0 ? (
          <View style={s.twoCol}>
            <View style={s.col}>{householdBlock(true)}</View>
            <View style={s.col}>{cowBlock(true)}</View>
          </View>
        ) : (
          <>
            {showHousehold && householdBlock(false)}
            {cowRows.length > 0 && cowBlock(false)}
          </>
        )}

        {/* Footer */}
        <View style={s.foot}>
          <Text style={s.footText}>
            This summary is an estimate for discussion, not a loan commitment, Loan Estimate, or rate lock. Figures are based on the
            information provided and current assumptions; actual rates, fees, and terms will vary based on credit profile, property
            details, and lender guidelines.
          </Text>
          <Text style={s.footGen}>
            {p.companyName || ""}{p.companyNmls ? ` · Company NMLS #${p.companyNmls}` : ""} · Generated by Mortgage Blueprint, powered by RealStack · {dateStr}
          </Text>
        </View>
      </Page>

      {/* Optional page 2 — the Initial Fees Worksheet, identical to the
          standalone fees PDF. */}
      {p.includeFees ? <FeesWorksheetPage {...p} /> : null}
      {/* Rate & Points Breakeven page, when the ladder module is on. */}
      {p.rateLadder ? <RateLadderPage {...p} /> : null}
      {p.vaResidual ? <VaResidualPage {...p} /> : null}
    </Document>
  );
}
