import { FONT, MONO } from "../lib/fonts.js";
import React, { useState } from "react";
import TabCard from "../components/TabCard.jsx";
import CreditReportCard from "../components/CreditReportCard.jsx";
import { devCheckProps } from "../lib/devPropCheck.js";
import AddLinkRow from "../components/AddLinkRow.jsx";
import SummaryCard from "../components/SummaryCard.jsx";


import { loanPeople, debtOwnerOptions } from "../lib/assetOwners.js";
import { useSharedOpenMap } from "../lib/sharedOpen.js";
import { LIEN_POSITIONS } from "../lib/lienPosition.js";

// Plain-English labels over the stored payoff values. The VALUES are what the
// DTI / cash-to-close math and saved scenarios key on — never change them;
// only the wording the borrower sees.
const PAYOFF_LABELED = [
  { value: "No", label: "Keep" },
  { value: "Yes - at Escrow", label: "Pay at escrow" },
  { value: "Yes - POC", label: "Pay before close" },
  { value: "Omit", label: "Omit" },
];

const isPaidOff = (d) => d.payoff === "Yes - at Escrow" || d.payoff === "Yes - POC";
const isLienType = (d) => d.type === "Mortgage" || d.type === "HELOC";

// Desktop grid — same grammar as the Assets table (hairline rows, no cell
// gridlines, derived colored column second-to-last, remove × last).
const COLS = "minmax(0,1.45fr) minmax(0,0.8fr) minmax(0,1fr) minmax(0,1fr) minmax(0,0.9fr) minmax(0,0.85fr) minmax(0,1.2fr) minmax(0,0.95fr) 36px";

// Rates as people quote them: 22% card, 4.875% mortgage. Up to 3 decimals,
// trailing zeros dropped.
const fmtRate = (r) => `${Number((r || 0).toFixed(3))}%`;

// ─── Household interest rate (Christo 2026-11-15) ───
// One balance-weighted rate across the mortgage and every debt. On a refi it
// prices the household today and after the new loan, so a debt-consolidation
// cash-out shows what the blend becomes. Math: lib/householdRate.js.
// The card folds down to the rate and its one line (Chris 2026-12-02); the
// choice is the person's own, kept on the device, never in the scenario.
const HOUSEHOLD_RATE_OPEN_KEY = "bp_household_rate_open";
function HouseholdRateCard({ T, isDesktop, fmt, info, Note }) {
  const [open, setOpen] = useState(() => {
    try { return localStorage.getItem(HOUSEHOLD_RATE_OPEN_KEY) !== "0"; } catch { return true; }
  });
  const toggle = () => setOpen(v => {
    try { localStorage.setItem(HOUSEHOLD_RATE_OPEN_KEY, v ? "0" : "1"); } catch { /* private mode */ }
    return !v;
  });
  if (!info || !info.today || info.today.items.length === 0) return null;
  const { mode, today, after, rows } = info;
  const isRefi = mode === "refi" && after;
  const big = { fontSize: 28, fontWeight: 800, fontFamily: FONT, letterSpacing: "-0.03em", lineHeight: 1.1 };
  const delta = isRefi && today.rate != null && after.rate != null ? after.rate - today.rate : null;
  const up = delta != null && delta > 0.005;
  const down = delta != null && delta < -0.005;
  const intDelta = isRefi ? after.monthlyInterest - today.monthlyInterest : 0;
  const missing = today.missing;
  const consolidatedAny = isRefi && rows.some(r => r.fate === "consolidated");
  const first = rows.find(r => r.key === "subject-1st");
  const newLoan = rows.find(r => r.key === "new-loan");

  const fateLabel = { replaced: "Replaced", consolidated: "Paid by refi", paid: "Paid off" };
  // Desktop: Debt | Rate | two money columns. Phones fold the rate under the name.
  const cols = isDesktop ? "minmax(0,1.6fr) minmax(0,0.7fr) minmax(0,0.9fr) minmax(0,0.9fr)" : "minmax(0,1.4fr) minmax(0,0.9fr) minmax(0,0.9fr)";
  const head = { display: "grid", gridTemplateColumns: cols, gap: 8, padding: "0 8px 7px", borderBottom: `1px solid ${T.separator}`, fontSize: 10, fontFamily: MONO, letterSpacing: "0.14em", textTransform: "uppercase", color: T.textTertiary, fontWeight: 700 };
  const row = { display: "grid", gridTemplateColumns: cols, gap: 8, padding: "10px 8px", borderBottom: `1px solid ${T.separator}`, fontSize: 13.5, alignItems: "baseline" };
  const num = { textAlign: "right", fontFamily: FONT, fontWeight: 600 };
  const rateCell = (r) => r.rateMissing
    ? <span style={{ color: T.orange, fontWeight: 600 }}>No rate</span>
    : <span>{fmtRate(r.rate)}</span>;

  const stat = (label, value, color) => (
    <div style={{ minWidth: 0 }}>
      <div style={{ fontSize: 11, color: T.textSecondary, fontWeight: 600, marginBottom: 2 }}>{label}</div>
      <div style={{ ...big, color }}>{value}</div>
    </div>
  );

  // The balances behind the blend, as one bar: a step of blue per debt, a
  // debt with no rate hatched in orange (it is left out of the blend).
  const mixRows = rows.filter(r => (isRefi ? r.fate !== "new" : true) && r.today > 0);
  const mixTotal = mixRows.reduce((t, r) => t + r.today, 0);
  const steps = [1, 0.62, 0.4, 0.26, 0.16];
  const hasRate = today.rate != null;
  const closedSub = missing.length > 0 ? `${missing.length} with no rate` : `${rows.length} ${rows.length === 1 ? "debt" : "debts"}`;

  return (
    <TabCard T={T} title="Household Interest Rate" open={!hasRate || open} onToggle={hasRate ? toggle : undefined}
      figure={hasRate && !open ? (isRefi && after.rate != null ? `${fmtRate(today.rate)} → ${fmtRate(after.rate)}` : fmtRate(today.rate)) : null}
      sub={hasRate && !open ? closedSub : null}
      figColor={hasRate && !open && missing.length > 0 ? T.orange : undefined}
      style={{ background: T.card, borderRadius: 16, boxShadow: T.cardShadow, padding: isDesktop ? "20px 24px 18px" : 16, marginBottom: 12 }}>
      {today.rate == null ? (
        <div style={{ fontSize: 13, color: T.textSecondary, lineHeight: 1.5 }}>
          Add each debt's interest rate above to see the household rate: one blended rate across the mortgage, car, cards and everything else.
        </div>
      ) : isRefi ? (<>
        <div style={{ display: "flex", alignItems: "flex-end", gap: isDesktop ? 28 : 16, flexWrap: "wrap" }}>
          {stat("Today", fmtRate(today.rate), T.text)}
          <div aria-hidden="true" style={{ fontSize: 20, color: T.textTertiary, paddingBottom: 4 }}>→</div>
          {stat("After the refi", after.rate != null ? fmtRate(after.rate) : "—", up ? T.red : down ? T.green : T.blue)}
          {delta != null && (up || down) && (
            <span style={{ alignSelf: "center", fontSize: 12, fontWeight: 700, padding: "3px 10px", borderRadius: 9999, fontFamily: FONT,
              color: up ? T.red : T.green, background: up ? `${T.red}14` : T.successBg }}>
              {up ? "+" : "−"}{Math.abs(delta).toFixed(2)} pts
            </span>
          )}
        </div>
        <div style={{ fontSize: 12, color: T.textSecondary, lineHeight: 1.5, marginTop: 8 }}>
          {up && first && newLoan && !first.rateMissing
            ? <>The blend goes up because the {fmtRate(first.rate)} first mortgage is replaced at {fmtRate(newLoan.rate)}. </>
            : down ? <>Higher-rate balances move onto the {fmtRate(newLoan?.rate)} loan. </> : null}
          Interest runs about <b style={{ color: T.text }}>{fmt(today.monthlyInterest)}/mo</b> today and <b style={{ color: T.text }}>{fmt(after.monthlyInterest)}/mo</b> after
          {Math.abs(intDelta) >= 1 ? <> ({intDelta > 0 ? "+" : "−"}{fmt(Math.abs(intDelta))}/mo)</> : null}.
        </div>
      </>) : (<>
        <div style={{ display: "flex", alignItems: "center", gap: isDesktop ? 28 : 16, flexWrap: "wrap" }}>
          <div className="bp-hr-rate" style={{ ...big, fontSize: isDesktop ? 46 : 38 }}>{fmtRate(today.rate)}</div>
          <div style={{ flex: "1 1 240px", minWidth: 0, fontSize: 13.5, color: T.textSecondary, lineHeight: 1.55 }}>
            One blended rate across <b style={{ color: T.text }}>{fmt(today.balance)}</b> owed.<br />
            About <b style={{ color: T.text }}>{fmt(today.monthlyInterest)}/mo</b> of the payments goes to interest.
          </div>
        </div>
      </>)}

      {hasRate && mixRows.length > 1 && mixTotal > 0 && (
        <div className="bp-hr-mix" role="img" aria-label={`Balances: ${mixRows.map(r => `${r.label} ${Math.round((r.today / mixTotal) * 100)}%`).join(", ")}`} style={{ marginTop: 16 }}>
          {mixRows.map((r, i) => (
            <span key={r.key} title={`${r.label}: ${fmt(r.today)}`} style={{ flex: `${r.today} 1 0`, background: r.rateMissing
              ? `repeating-linear-gradient(135deg, ${T.orange} 0 3px, ${T.orange}55 3px 6px)`
              : `color-mix(in srgb, ${T.blue} ${Math.round(steps[Math.min(i, steps.length - 1)] * 100)}%, ${T.card})` }} />
          ))}
        </div>
      )}

      {open && today.rate != null && (
        <div style={{ marginTop: 18, marginLeft: -8, marginRight: -8 }}>
          <div style={head}>
            <span>Debt</span>
            {isDesktop && <span style={{ textAlign: "right" }}>Rate</span>}
            <span style={{ textAlign: "right" }}>{isRefi ? "Today" : "Balance"}</span>
            <span style={{ textAlign: "right" }}>{isRefi ? "After refi" : "Interest/mo"}</span>
          </div>
          {rows.map(r => (
            <div key={r.key} className="bp-hr-row" style={row}>
              <span style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis" }}>
                <span style={{ color: T.text, fontWeight: r.fate === "new" ? 700 : 500 }}>{r.label}</span>
                {!isDesktop && <span style={{ display: "block", fontSize: 11, color: T.textTertiary }}>{rateCell(r)}</span>}
              </span>
              {isDesktop && <span style={{ ...num, fontWeight: 500, color: T.textSecondary }}>{rateCell(r)}</span>}
              {isRefi ? (<>
                <span style={{ ...num, color: r.today > 0 ? T.text : T.textTertiary }}>{r.today > 0 ? fmt(r.today) : "—"}</span>
                <span style={{ ...num, color: r.fate === "stays" || r.fate === "new" ? (r.fate === "new" ? T.blue : T.text) : T.green }}>
                  {r.fate === "stays" || r.fate === "new" ? fmt(r.after) : fateLabel[r.fate]}
                </span>
              </>) : (<>
                <span style={num}>{fmt(r.today)}</span>
                <span style={{ ...num, color: r.rateMissing ? T.textTertiary : T.text }}>{r.rateMissing ? "—" : fmt(r.monthlyInterest)}</span>
              </>)}
            </div>
          ))}
          <div style={{ ...row, borderBottom: "none", fontWeight: 700 }}>
            <span style={{ color: T.textSecondary, fontWeight: 600 }}>{isRefi ? "Total owed" : "Total"}</span>
            {isDesktop && <span />}
            <span style={num}>{fmt(today.totalOwed)}</span>
            <span style={num}>{isRefi ? fmt(after.totalOwed) : fmt(today.monthlyInterest)}</span>
          </div>
        </div>
      )}

      {open && missing.length > 0 && today.rate != null && (
        <Note label="Household rate · missing a rate" color={T.orange}
          title={`No rate entered for ${missing.map(m => m.label).join(", ")}`}
          fact={{ value: String(missing.length), label: missing.length === 1 ? "debt left out" : "debts left out" }}>
          {missing.length === 1 ? "It is" : "They are"} left out of the blend. Add {missing.length === 1 ? "its rate" : "the rates"} above to count {missing.length === 1 ? "it" : "them"}.
        </Note>
      )}
      {open && consolidatedAny && (
        <div style={{ fontSize: 11, color: T.textTertiary, lineHeight: 1.5, marginTop: 6 }}>
          Rates are weighted by balance. Debt moved onto a mortgage costs less interest each month but is paid off over more years.
        </div>
      )}
    </TabCard>
  );
}

export default function DebtsContent(props) {
  // Dev-only guard for curated-props drift (see src/lib/devPropCheck.js).
  if (import.meta.env.DEV) devCheckProps("DebtsContent", props, ["T", "isDesktop", "calc", "fmt", "debts", "debtFree", "setDebtFree", "ownsProperties", "setOwnsProperties", "reos", "setReos", "syncDebtBalance", "syncDebtPayment", "guideTouched", "markTouched", "isPulse", "Hero", "Card", "Sec", "TextInp", "Inp", "Sel", "Note", "Progress", "DEBT_TYPES", "PAYOFF_OPTIONS", "GuidedNextButton", "ClusterContinue", "openMismoImport", "creditReport", "setCreditReport", "canEditCredit", "creditScore", "setCreditScore", "creditScoreFrom", "loanType", "assetClientName", "teamCoBorrower"]);
  const {
  T, isDesktop, calc, fmt,
  debts, debtFree, setDebtFree,
  ownsProperties, setOwnsProperties,
  reos, setReos,
  syncDebtBalance, syncDebtPayment,
  guideTouched, markTouched, isPulse,
  Card, TextInp, Inp, Sel, Note, Progress,
  DEBT_TYPES, GuidedNextButton, ClusterContinue,
  openMismoImport, openMismoExport,
  Sec, creditReport = null, setCreditReport, canEditCredit = false, creditScore, setCreditScore, creditScoreFrom = null, loanType, borrowerNames, numBorrowers, assetClientName, teamCoBorrower,
  // "credit" = only the Credit Report card, "debts" = everything after it
  // (Overview shows them as two sections); omitted = both (the Debts tab).
  part,
} = props;
  // Owners by name, from the Team tab's Borrowers (lib/assetOwners.js).
  const people = loanPeople({ borrowerNames, numBorrowers, clientName: assetClientName, coBorrowerName: teamCoBorrower });

  const [linkOpenId, setLinkOpenId] = useState(null);
  // A desktop row opens from the large chevron on its right, like REO and
  // Income employers (Chris 2026-12-15). One open at a time; which one
  // follows the presenter (lib/sharedOpen.js). Its × moved inside, to
  // "Remove debt" at the panel's foot, which asks once.
  const [debtOpenMap, setDebtOpenMap] = useSharedOpenMap("debt.row.", useState({}));
  const openDebtId = Object.keys(debtOpenMap).find((k) => debtOpenMap[k]) ?? null;
  const setOpenDebtId = (id) => setDebtOpenMap(id == null ? {} : { [id]: true });
  const [confirmRemoveId, setConfirmRemoveId] = useState(null);
  const lienOpts = [{ value: "", label: "Not set" }, ...LIEN_POSITIONS.map((p) => ({ value: p, label: `${p} lien` }))];
  // "Do you own any properties?" counts as answered Yes whenever a property is
  // already listed under REO (an import, a saved file, the Quick Start switch),
  // not only after a click here in this session (Chris 2026-12-01).
  const ownsAnswered = guideTouched.has("owns-properties-toggle") || (ownsProperties === true && (reos || []).length > 0);

  const totalMonthly = debts.reduce((s, d) => s + (Number(d.monthly) || 0), 0);
  const totalBalance = debts.reduce((s, d) => s + (Number(d.balance) || 0), 0);
  const countedInDti = debtFree ? 0 : (calc.totalMonthlyDebts || 0);
  const reoLinked = calc.reoLinkedDebtIds || new Set();
  const paidCount = debts.filter(isPaidOff).length;
  const reoCount = debts.filter(d => reoLinked.has(d.id)).length;
  const monthlyRemoved = debts.filter(d => isPaidOff(d) || d.payoff === "Omit").reduce((s, d) => s + (Number(d.monthly) || 0), 0);

  // Monthly/balance on a Mortgage/HELOC linked to an REO must flow through the
  // sync helpers so the REO's payment/balance stays in step.
  const setMonthly = (d, v) => (d.linkedReoId && isLienType(d)) ? syncDebtPayment(d.id, v) : calc.updateDebt(d.id, "monthly", v);
  const setBalance = (d, v) => (d.linkedReoId && isLienType(d)) ? syncDebtBalance(d.id, v) : calc.updateDebt(d.id, "balance", v);
  const setType = (d, v) => {
    calc.updateDebt(d.id, "type", v);
    if (v !== "Mortgage" && v !== "HELOC") calc.updateDebt(d.id, "linkedReoId", "");
  };
  const linkReo = (d, v) => {
    const oldReoId = d.linkedReoId;
    calc.updateDebt(d.id, "linkedReoId", v);
    const pmt = Number(d.monthly) || 0;
    const balN = Number(d.balance) || 0;
    if (oldReoId) {
      const otherLinkedOld = debts.filter(dd => dd.linkedReoId === oldReoId && dd.id !== d.id && isLienType(dd));
      const oldTotal = otherLinkedOld.reduce((s, dd) => s + (Number(dd.monthly) || 0), 0);
      const oldBalTotal = otherLinkedOld.reduce((s, dd) => s + (Number(dd.balance) || 0), 0);
      setReos(prev => prev.map(r => r.id === Number(oldReoId) ? { ...r, payment: oldTotal, mortgageBalance: oldBalTotal } : r));
    }
    if (v) {
      const otherLinkedNew = debts.filter(dd => dd.linkedReoId === v && dd.id !== d.id && isLienType(dd));
      const newTotal = otherLinkedNew.reduce((s, dd) => s + (Number(dd.monthly) || 0), 0) + pmt;
      const newBalTotal = otherLinkedNew.reduce((s, dd) => s + (Number(dd.balance) || 0), 0) + balN;
      setReos(prev => prev.map(r => r.id === Number(v) ? { ...r, payment: newTotal, mortgageBalance: newBalTotal } : r));
    }
  };

  const onAdd = () => {
    calc.addDebt("Revolving");
    setTimeout(() => {
      const rows = document.querySelectorAll("[data-debt-row]");
      if (rows.length) rows[rows.length - 1].scrollIntoView({ behavior: "smooth", block: "center" });
    }, 100);
  };

  const chip = (color, bg, children, extra) => (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 5, alignSelf: "flex-start", fontSize: 10.5, fontWeight: 600, padding: "2px 8px", borderRadius: 9999, maxWidth: "100%", color, background: bg, fontFamily: FONT, lineHeight: 1.35, ...extra }}>{children}</span>
  );
  // The desktop table's linked-property chip stays on one line (Chris
  // 2026-12-15: the address wrapped to two). It may run on under the Owner
  // and Type boxes, where the row is empty; a very long address ends in "…".
  const oneLine = { display: "block", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", maxWidth: 560 };

  // What this debt adds to back-end DTI — the Debts analog of Assets' "For Reserves".
  // `right` — the mobile card: stacks right-align under their right-hand
  // column, like REO's "Counts in DTI" (Christo 2026-09-23).
  const dtiCell = (d, right = false) => {
    const stack = { display: "flex", flexDirection: "column", alignItems: right ? "flex-end" : "flex-start", textAlign: right ? "right" : "left" };
    if (isPaidOff(d)) {
      const po = Number(d.payoffAmount) || Number(d.balance) || 0;
      return (
        <div style={{ ...stack, gap: 3 }}>
          <span style={{ fontSize: 13, fontWeight: 600, fontFamily: FONT, color: T.green }}>{fmt(0)}</span>
          {chip(T.green, T.successBg, d.payoff === "Yes - at Escrow" ? `✓ ${fmt(po)} paid at close` : "✓ Paid before close")}
        </div>
      );
    }
    if (d.payoff === "Omit") return <span style={{ fontSize: 13, fontWeight: 600, fontFamily: FONT, color: T.textTertiary }}>Omitted</span>;
    if (reoLinked.has(d.id)) {
      return (
        <div style={{ ...stack, gap: 2 }}>
          <span style={{ fontSize: 13, fontWeight: 600, fontFamily: FONT, color: T.textTertiary }}>via REO</span>
          <span style={{ fontSize: 11, color: T.textTertiary }}>75% rent offset</span>
        </div>
      );
    }
    const mo = Number(d.monthly) || 0;
    return <span style={{ fontSize: 13, fontWeight: 600, fontFamily: FONT, color: mo > 0 ? T.orange : T.textTertiary }}>{fmt(mo)}</span>;
  };

  // Linked-property chip under the creditor for Mortgage/HELOC rows. Tapping
  // it opens the link picker (replaces the old +/− row expander).
  const linkChip = (d, wide = false) => {
    if (!isLienType(d)) return null;
    const linked = reos.find(r => String(r.id) === d.linkedReoId);
    if (reos.length === 0) {
      return chip(T.textTertiary, T.pillBg, ownsProperties ? "Add property on REO tab to link" : "Not linked");
    }
    const idx = linked ? reos.indexOf(linked) : -1;
    return (
      <button onClick={() => wide ? setOpenDebtId(String(openDebtId) === String(d.id) ? null : d.id) : setLinkOpenId(linkOpenId === d.id ? null : d.id)} aria-expanded={wide ? String(openDebtId) === String(d.id) : linkOpenId === d.id}
        title={wide && linked ? `${d.lienPos ? `${d.lienPos} lien · ` : "Linked · "}${linked.address || `Property ${idx + 1}`}` : undefined}
        style={{ border: "none", cursor: "pointer", padding: 0, background: "none", alignSelf: "flex-start", ...(wide ? { width: "max-content", maxWidth: 560, position: "relative", zIndex: 1 } : null) }}>
        {linked
          ? chip(T.blue, `${T.blue}1a`, `${d.lienPos ? `${d.lienPos} lien · ` : "Linked · "}${linked.address || `Property ${idx + 1}`}`, wide ? oneLine : null)
          : chip(T.blue, `${T.blue}1a`, "+ Link property", wide ? oneLine : null)}
      </button>
    );
  };

  const linkPicker = (d) => (
    <div style={{ padding: "10px 12px", margin: "0 0 10px", background: `${T.blue}0a`, borderRadius: 10 }}>
      <Sel label="Linked REO Property" value={d.linkedReoId || ""} onChange={v => linkReo(d, v)}
        options={[{ value: "", label: "Not linked" }, ...reos.map((r, i) => ({ value: String(r.id), label: r.address || `Property ${i + 1}` }))]} sm />
      <div style={{ fontSize: 11, color: T.textSecondary, lineHeight: 1.5 }}>
        Linking keeps this payment from being counted twice. An investment property, or a departing home you are renting out, nets it against 75% of rent; a primary or second home counts full PITIA.
      </div>
    </div>
  );

  // The opened desktop row (UWM's liability panel, Chris 2026-12-15): for a
  // mortgage or HELOC, the property it is on and which lien it is; for any
  // debt, the months left (the 3.4 file carries it); then Remove debt.
  const debtPanel = (d) => {
    const lien = isLienType(d);
    const lbl = { fontSize: 11, fontWeight: 700, color: T.textTertiary, fontFamily: FONT, letterSpacing: 1, textTransform: "uppercase", marginBottom: 6 };
    return (
      <div className="bp-eqf" style={{ padding: 14, margin: "0 0 12px", background: T.subFoot || `${T.blue}0a`, borderRadius: 18, border: `1px solid ${T.separator}` }}>
        <div style={{ display: "grid", gridTemplateColumns: lien ? "minmax(0,2fr) minmax(0,1fr) minmax(0,1fr)" : "minmax(0,220px)", gap: 14, alignItems: "start" }}>
          {lien && (
            <div style={{ minWidth: 0 }}>
              <div style={lbl}>Property it is on</div>
              {reos.length > 0 ? (
                <Sel ariaLabel="Property it is on" value={d.linkedReoId || ""} onChange={v => linkReo(d, v)}
                  options={[{ value: "", label: "Not linked" }, ...reos.map((r, i) => ({ value: String(r.id), label: r.address || `Property ${i + 1}` }))]} sm />
              ) : (
                <div style={{ fontSize: 12, color: T.textTertiary, minHeight: 42, display: "flex", alignItems: "center" }}>{ownsProperties ? "Add the property on the REO tab to link it" : "No properties listed"}</div>
              )}
              <div style={{ fontSize: 11, color: T.textSecondary, lineHeight: 1.5 }}>
                Linking keeps this payment from being counted twice. An investment property, or a departing home you are renting out, nets it against 75% of rent; a primary or second home counts full PITIA.
              </div>
            </div>
          )}
          {lien && (
            <div style={{ minWidth: 0 }}>
              <div style={lbl}>Lien position</div>
              <Sel ariaLabel="Lien position" value={d.lienPos || ""} onChange={v => calc.updateDebt(d.id, "lienPos", v)} options={lienOpts} sm />
            </div>
          )}
          <div style={{ minWidth: 0 }}>
            <div style={lbl}>Months left</div>
            <Inp ariaLabel="Months left" value={d.months || ""} onChange={v => calc.updateDebt(d.id, "months", v)} prefix="" suffix="mo" sm />
          </div>
        </div>
        <div style={{ display: "flex", justifyContent: "flex-end", alignItems: "center", gap: 10, flexWrap: "wrap", marginTop: 10, paddingTop: 10, borderTop: `1px solid ${T.separator}` }}>
          {confirmRemoveId === d.id ? (<>
            <span style={{ fontSize: 12.5, color: T.textSecondary, fontFamily: FONT }}>Remove {d.name || "this debt"}?</span>
            <button onClick={() => { setConfirmRemoveId(null); setOpenDebtId(null); calc.removeDebt(d.id); }} style={{ background: T.red, color: "#fff", border: "none", borderRadius: 9999, padding: "6px 14px", fontSize: 12.5, fontWeight: 700, cursor: "pointer", fontFamily: FONT }}>Remove</button>
            <button onClick={() => setConfirmRemoveId(null)} style={{ background: "none", color: T.textSecondary, border: `1px solid ${T.separator}`, borderRadius: 9999, padding: "5px 14px", fontSize: 12.5, fontWeight: 600, cursor: "pointer", fontFamily: FONT }}>Keep</button>
          </>) : (
            <button onClick={() => setConfirmRemoveId(d.id)} style={{ background: "none", border: "none", color: T.red, fontSize: 12.5, fontWeight: 600, cursor: "pointer", fontFamily: FONT, padding: "4px 2px" }}>Remove debt</button>
          )}
        </div>
      </div>
    );
  };

  const payoffAmount = (d) => d.payoff === "Yes - at Escrow" ? (
    <Inp value={d.payoffAmount || ""} onChange={v => calc.updateDebt(d.id, "payoffAmount", v)} placeholder={(Number(d.balance) || 0).toLocaleString("en-US")} sm />
  ) : null;

  const debtFreeSwitch = (
    <button
      data-field="debt-free-toggle"
      className={isPulse("debt-free-toggle")}
      onClick={() => { setDebtFree(!debtFree); markTouched("debt-free-toggle"); }}
      role="switch"
      aria-checked={!!debtFree}
      title={debtFree ? "Turn off to enter consumer debts" : "Turn on if you have no consumer debts"}
      style={{
        display: "inline-flex", alignItems: "center", gap: 8, background: "none", border: "none", cursor: "pointer", padding: 0,
        fontFamily: FONT, fontSize: 12, fontWeight: 600, letterSpacing: 0, textTransform: "none",
        color: debtFree ? T.green : T.textSecondary,
      }}
    >
      <span style={{ width: 30, height: 18, borderRadius: 99, padding: 1, display: "inline-flex", transition: "all 0.2s", boxSizing: "border-box",
        background: debtFree ? T.green : T.inputBg, border: `1px solid ${debtFree ? T.green : T.separator}`, justifyContent: debtFree ? "flex-end" : "flex-start" }}>
        <span style={{ width: 14, height: 14, borderRadius: 99, background: debtFree ? "#fff" : T.textTertiary }} />
      </span>
      Debt-free
    </button>
  );


  // Fannie 3.4 (MISMO XML) import — LO-only; null for borrowers / read-only.
  const importLink = openMismoImport ? (
    <button onClick={openMismoImport} title="Fills Assets, Debts, and REO from the 1003 exported out of Arive"
      style={{ display: "block", margin: "10px auto 0", background: "none", border: "none", color: T.blue, fontSize: 12.5, fontWeight: 600, cursor: "pointer", fontFamily: FONT }}>
      Import from a Fannie Mae 3.4 file
    </button>
  ) : null;

  const emptyState = (
    <div style={{ padding: "20px 0", textAlign: "center" }}>
      <button onClick={onAdd} style={{ background: "none", border: `2px dashed ${T.separator}`, color: T.blue, fontSize: 14, fontWeight: 600, cursor: "pointer", padding: "16px 24px", borderRadius: 12, fontFamily: FONT }}>
        + Add Debt
      </button>
      <div style={{ fontSize: 11, color: T.textTertiary, marginTop: 8 }}>Or switch on Debt-free above if there's nothing on the credit report.</div>
      {importLink}
    </div>
  );

  return (<>
    {/* Equal-height fields. The shared Inp renders ~4px taller than Sel/TextInp
        (15px vs 13px text in the same padding), so a Balance/Rate box sat taller
        than its Owner/Payoff neighbour (Christo 2026-09-23). Pin all three to one
        height here rather than touching the app-wide components. */}
    <style>{`
      .bp-eqf select,
      .bp-eqf input[style*="border-radius: 12px"],
      .bp-eqf div[style*="border-radius: 12px"]:has(> input) {
        height: 42px !important; box-sizing: border-box !important;
        padding-top: 0 !important; padding-bottom: 0 !important;
      }
    `}</style>
    {/* Bureau-by-bureau scores + pull dates. First in Credit & Debts: scores, then
        the debts off the same credit report. Saving sets the scenario credit score. */}
    {part !== "debts" && <CreditReportCard T={T} isDesktop={isDesktop} Sec={Sec} Card={Card} creditReport={creditReport} setCreditReport={setCreditReport} canEdit={canEditCredit} creditScore={creditScore} setCreditScore={setCreditScore} creditScoreFrom={creditScoreFrom} ficoMin={calc.ficoMin} loanType={calc.loanTypeName || loanType} borrowerNames={{ ...borrowerNames, ...(people[0]?.named ? { 1: people[0].name } : {}), ...(people[1]?.named ? { 2: people[1].name } : {}) }} />}
    {part !== "credit" && <>

    {/* ─── Own Properties toggle — full width, structural (gates REO tab).
        First thing in the Debts section when Overview splits Credit out. ─── */}
    <div data-field="debts-section" style={{ marginTop: part === "debts" ? 0 : 20, marginBottom: 16 }}>
      {ownsAnswered && ClusterContinue && <ClusterContinue stepId="debts-section" />}
      <div data-field="owns-properties-toggle" className={isPulse("owns-properties-toggle")} style={{ borderRadius: 14, transition: "all 0.3s" }}>
        <Card>
          {/* Question left, Yes/No right on desktop (Christo 2026-09-23);
              stacked on phones. */}
          <div style={{ display: isDesktop ? "flex" : "block", alignItems: "center", justifyContent: "space-between", gap: 16 }}>
            <div>
              <span style={{ fontSize: 14, fontWeight: 600, color: T.text }}>Do you own any properties?</span>
              <span style={{ color: T.red, marginLeft: 3, fontSize: 13, fontWeight: 700, lineHeight: 1 }}>*</span>
              <div style={{ fontSize: 11, color: T.textTertiary, marginTop: 2 }}>Current home, investment properties, second homes</div>
            </div>
            {/* Light-blue segmented Yes/No — matches Quick Start selector. */}
            <div style={{ display: "flex", gap: 8, marginTop: isDesktop ? 0 : 12, width: isDesktop ? 260 : "auto", flexShrink: 0 }}>
              <button onClick={() => { setOwnsProperties(true); markTouched("owns-properties-toggle"); }} style={{
                flex: 1, padding: "10px 0", borderRadius: 12, fontSize: 14, fontWeight: 700, cursor: "pointer", transition: "all 0.2s", fontFamily: FONT,
                background: ownsProperties === true && ownsAnswered ? `${T.blue}22` : T.inputBg,
                color: ownsProperties === true && ownsAnswered ? T.blue : T.textSecondary,
                border: `2px solid ${ownsProperties === true && ownsAnswered ? T.blue : T.separator}`,
              }}>Yes</button>
              <button onClick={() => { setOwnsProperties(false); markTouched("owns-properties-toggle"); }} style={{
                flex: 1, padding: "10px 0", borderRadius: 12, fontSize: 14, fontWeight: 700, cursor: "pointer", transition: "all 0.2s", fontFamily: FONT,
                background: ownsProperties === false && ownsAnswered ? `${T.blue}22` : T.inputBg,
                color: ownsProperties === false && ownsAnswered ? T.blue : T.textSecondary,
                border: `2px solid ${ownsProperties === false && ownsAnswered ? T.blue : T.separator}`,
              }}>No</button>
            </div>
          </div>
          {ownsProperties && guideTouched.has("owns-properties-toggle") && (
            <div style={{ marginTop: 12, padding: "10px 14px", background: `${T.blue}10`, borderRadius: 12 }}>
              <div style={{ fontSize: 12, fontWeight: 600, color: T.blue, marginBottom: 3 }}>REO tab unlocked</div>
              <div style={{ fontSize: 11, color: T.textSecondary, lineHeight: 1.5 }}>Add your properties in the REO tab. Mortgage & HELOC debts below can be linked to specific properties so payments aren't counted twice in DTI.</div>
            </div>
          )}
        </Card>
      </div>
    </div>

    {calc.reoNegativeDebt > 0 && (
      <Note label="Real estate · in DTI" color={T.orange} style={{ marginBottom: 16 }}>
        {calc.reoPrimaryDebt > 0 && calc.reoInvestmentNet < 0
          ? `+${fmt(calc.reoPrimaryDebt)}/mo primary/2nd home PITIA + ${fmt(Math.abs(calc.reoInvestmentNet))}/mo rental property shortfall`
          : calc.reoPrimaryDebt > 0
            ? `+${fmt(calc.reoPrimaryDebt)}/mo primary/2nd home PITIA`
            : `+${fmt(Math.abs(calc.reoInvestmentNet))}/mo rental property shortfall`} added as debt in DTI.
      </Note>
    )}

    {/* ─── MONTHLY DEBTS — same container + banner as the Assets table ─── */}
    <TabCard T={T} title="Monthly Debts" chip={debtFreeSwitch}
      figure={debtFree ? null : debts.length === 0 ? "No debts" : `${fmt(totalMonthly)}/mo`}
      sub={!debtFree && debts.length > 0 && isDesktop ? `${debts.length} ${debts.length === 1 ? "account" : "accounts"}` : null}
      style={{ border: `1px solid ${T.cardBorder}`, borderRadius: 14, overflow: "hidden", background: T.card, marginBottom: 16 }}>
      <div style={{ padding: isDesktop ? "12px 16px" : "12px" }}>
        {debtFree ? (
          <div style={{ padding: "18px 0", textAlign: "center" }}>
            <div style={{ fontSize: 15, fontWeight: 700, color: T.green, marginBottom: 4 }}>No consumer debt: more buying power</div>
            <div style={{ fontSize: 12, color: T.textSecondary }}>More of your DTI capacity goes toward the new mortgage. Switch off Debt-free to add debts.</div>
          </div>
        ) : isDesktop ? (<>
          {/* Header row */}
          <div style={{
            display: "grid", gridTemplateColumns: COLS, gap: 8,
            paddingBottom: 8, borderBottom: `1px solid ${T.separator}`,
            fontSize: 10, fontFamily: FONT, letterSpacing: 1, textTransform: "uppercase",
            color: T.textTertiary, fontWeight: 700,
          }}>
            <span>Creditor</span>
            <span>Owner</span>
            <span>Type</span>
            <span>Balance</span>
            <span>Monthly</span>
            <span>Rate</span>
            <span>Payoff at Close</span>
            <span>Counts in DTI</span>
            <span></span>
          </div>

          {debts.length === 0 ? emptyState : debts.map((d) => (
            <div key={d.id} data-debt-row style={{ borderBottom: `1px solid ${T.separator}`, background: isPaidOff(d) ? `linear-gradient(90deg, ${T.successBg}, transparent 70%)` : "transparent" }}>
              <div className="bp-eqf" style={{ display: "grid", gridTemplateColumns: COLS, gap: 8, padding: "10px 0", alignItems: "start" }}>
                <div style={{ display: "flex", flexDirection: "column", gap: 0, minWidth: 0 }}>
                  <TextInp value={d.name || ""} onChange={v => calc.updateDebt(d.id, "name", v)} sm placeholder="e.g. Chase Sapphire" />
                  {linkChip(d, true)}
                </div>
                <div style={{ minWidth: 0 }}><Sel value={d.borrower || "Joint"} onChange={v => calc.updateDebt(d.id, "borrower", v)} options={debtOwnerOptions(people, d.borrower || "Joint")} sm /></div>
                <div style={{ minWidth: 0 }}><Sel value={d.type} onChange={v => setType(d, v)} options={DEBT_TYPES} sm /></div>
                <div style={{ minWidth: 0 }}><Inp value={d.balance} onChange={v => setBalance(d, v)} sm /></div>
                <div style={{ minWidth: 0 }}><Inp value={d.monthly} onChange={v => setMonthly(d, v)} sm /></div>
                <div style={{ minWidth: 0 }}><Inp value={d.rate} onChange={v => calc.updateDebt(d.id, "rate", v)} prefix="" suffix="%" step={0.01} sm /></div>
                <div style={{ minWidth: 0 }}>
                  <Sel value={d.payoff} onChange={v => calc.updateDebt(d.id, "payoff", v)} options={PAYOFF_LABELED} sm />
                  {payoffAmount(d)}
                </div>
                <div style={{ minHeight: 42, display: "flex", alignItems: "center" }}>{dtiCell(d)}</div>
                {(() => { const open = String(openDebtId) === String(d.id); return (
                  <button onClick={() => setOpenDebtId(open ? null : d.id)} aria-label={open ? "Hide debt details" : "Show debt details"} aria-expanded={open} style={{
                    width: 36, height: 42, padding: 0, background: "none", border: "none", cursor: "pointer",
                    color: open ? T.blue : T.textSecondary, display: "flex", alignItems: "center", justifyContent: "center",
                  }}>
                    <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" style={{ transition: "transform 0.2s", transform: `rotate(${open ? 0 : -90}deg)` }}><path d="M4.5 8.5h15L12 17.5z" /></svg>
                  </button>
                ); })()}
              </div>
              {String(openDebtId) === String(d.id) && debtPanel(d)}
            </div>
          ))}

          {debts.length > 0 && (
            <div style={{
              display: "grid", gridTemplateColumns: COLS, gap: 8,
              padding: "12px 0 4px", fontSize: 13, fontWeight: 700, color: T.text,
              borderTop: `2px solid ${T.separator}`, marginTop: -1,
            }}>
              <span style={{ gridColumn: "1 / 4", color: T.textSecondary, fontWeight: 600 }}>Total Debts</span>
              <span style={{ fontFamily: FONT }}>{fmt(totalBalance)}</span>
              <span style={{ fontFamily: FONT }}>{fmt(totalMonthly)}</span>
              <span></span>
              <span></span>
              <span style={{ fontFamily: FONT, color: T.orange }}>{fmt(countedInDti)}</span>
              <span></span>
            </div>
          )}
        </>) : (<>
          {/* ─── MOBILE: one tile per debt (mirrors Assets' card-per-account) ─── */}
          {debts.length === 0 ? emptyState : debts.map((d) => (
            <div key={d.id} data-debt-row className="bp-eqf" style={{ border: `1px solid ${T.separator}`, borderRadius: 14, padding: 12, marginBottom: 10, background: isPaidOff(d) ? T.successBg : "transparent" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8, gap: 8 }}>
                <span style={{ fontSize: 13, fontWeight: 600, color: T.textSecondary }}>{d.type || "Debt"}</span>
                <button onClick={() => calc.removeDebt(d.id)} style={{ background: "none", border: "none", color: T.red, fontSize: 13, cursor: "pointer", fontFamily: FONT }}>Remove</button>
              </div>
              <TextInp label="Creditor" value={d.name || ""} onChange={v => calc.updateDebt(d.id, "name", v)} sm placeholder="e.g. Chase Sapphire" />
              {isLienType(d) && <div style={{ display: "flex", marginBottom: 8 }}>{linkChip(d)}</div>}
              {linkOpenId === d.id && isLienType(d) && reos.length > 0 && linkPicker(d)}
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                <Sel label="Type" value={d.type} onChange={v => setType(d, v)} options={DEBT_TYPES} sm />
                <Sel label="Owner" value={d.borrower || "Joint"} onChange={v => calc.updateDebt(d.id, "borrower", v)} options={debtOwnerOptions(people, d.borrower || "Joint")} sm />
                <Inp label="Balance" value={d.balance} onChange={v => setBalance(d, v)} sm />
                <Inp label="Monthly" value={d.monthly} onChange={v => setMonthly(d, v)} sm />
                <Inp label="Rate" value={d.rate} onChange={v => calc.updateDebt(d.id, "rate", v)} prefix="" suffix="%" step={0.01} sm />
                <Sel label="Payoff at close" value={d.payoff} onChange={v => calc.updateDebt(d.id, "payoff", v)} options={PAYOFF_LABELED} sm />
                {isLienType(d) && <Sel label="Lien position" value={d.lienPos || ""} onChange={v => calc.updateDebt(d.id, "lienPos", v)} options={lienOpts} sm />}
              </div>
              {d.payoff === "Yes - at Escrow" && (
                <Inp label="Payoff Amount" value={d.payoffAmount || ""} onChange={v => calc.updateDebt(d.id, "payoffAmount", v)} placeholder={(Number(d.balance) || 0).toLocaleString("en-US")} sm tip={`Leave 0 to use full balance (${fmt(Number(d.balance) || 0)})`} />
              )}
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", paddingTop: 8, marginTop: 4, borderTop: `1px solid ${T.separator}`, fontSize: 13 }}>
                <span style={{ color: T.textSecondary }}>Counts in DTI</span>
                {dtiCell(d, true)}
              </div>
            </div>
          ))}
          {debts.length > 0 && (
            <div style={{ display: "flex", justifyContent: "space-between", padding: "8px 2px 0", fontSize: 13, fontWeight: 700 }}>
              <span style={{ color: T.textSecondary, fontWeight: 600 }}>Total · {fmt(totalBalance)} owed</span>
              <span style={{ fontFamily: FONT, color: T.orange }}>{fmt(countedInDti)}/mo in DTI</span>
            </div>
          )}
        </>)}
      </div>
      {/* A quiet link row like Income's "+ Add employer" (Chris 2026-12-02):
          debts get added now and then, so no full-width bar. */}
      {!debtFree && debts.length > 0 && (
        <AddLinkRow T={T} onClick={onAdd} label="Add debt" hint="a card, car, student loan or other monthly payment" wide={isDesktop} onImport={openMismoImport} onExport={openMismoExport} />
      )}
    </TabCard>

    <HouseholdRateCard T={T} isDesktop={isDesktop} fmt={fmt} info={calc.householdRate} Note={Note} />

    {/* ─── BOTTOM SUMMARY — mirrors Assets: amber total, then two cards ─── */}
    {(() => {
      const income = calc.qualifyingIncome || 0;
      const totalPayment = calc.totalPayment || 0;
      const dti = calc.yourDTI;
      const maxDti = calc.maxDTI || 0.50;
      const dtiOk = dti != null && dti <= maxDti;
      const headroom = income * maxDti - totalPayment;
      const payoffs = debtFree ? 0 : (calc.payoffAtClosing || 0);
      const parts = [];
      if (!debtFree && debts.length > 0) {
        parts.push(`${debts.length} ${debts.length === 1 ? "account" : "accounts"}`);
        if (paidCount > 0) parts.push(`${paidCount} paid at close`);
        if (reoCount > 0) parts.push(`${reoCount} handled through REO`);
      }
      const pct = (x) => `${(x * 100).toFixed(0)}%`;
      // One card (Chris 2026-12-03): the total, then back-end DTI and payoffs
      // beside it. Debt-free flips the total to green.
      const dtiPanel = calc.qualMethod === "flip"
        // Fix & Flip is sized on the deal (lib/flip.js): no DTI test.
        ? { empty: "A Fix & Flip loan doesn't use DTI. It is sized on the deal: cost, after-repair value and the as-is limit." }
        : income > 0 && dti != null
          ? {
            rows: [["Housing + debts", `${fmt(totalPayment)}/mo`], [`Max at ${pct(maxDti)} of ${fmt(income)} income`, `${fmt(income * maxDti)}/mo`]],
            total: { key: "Headroom", value: headroom >= 0 ? fmt(headroom) : `−${fmt(Math.abs(headroom))}`, tone: headroom >= 0 ? "good" : "bad" },
            bar: { value: dti, max: maxDti, tone: dtiOk ? "good" : "bad" },
            foot: { tone: dtiOk ? "good" : "bad", text: dtiOk ? `${(dti * 100).toFixed(2)}% of the ${pct(maxDti)} max` : `${(dti * 100).toFixed(2)}%: above the ${pct(maxDti)} max. Reduce debts or add income` },
          }
          : { empty: "Add income on the Income tab to see your back-end DTI." };
      const payoffPanel = paidCount > 0 && !debtFree
        ? {
          rows: [["Balances paid at escrow", fmt(payoffs)], ["Monthly removed from DTI", `${fmt(monthlyRemoved)}/mo`]],
          total: { key: "Added to cash to close", value: fmt(payoffs) },
          foot: { tone: "info", text: "Already included in Cash to Close on the Assets tab." },
        }
        : { empty: <>Nothing is being paid off at closing. Set a debt to <b>Pay at escrow</b> to drop its payment from DTI and roll the balance into cash to close.</> };
      return (
        <div>
          <SummaryCard T={T} Card={Card} isDesktop={isDesktop}
            hero={{
              label: "Total Monthly Debts",
              value: fmt(countedInDti), num: countedInDti, fmt,
              unit: "/mo counted in DTI",
              sub: debtFree ? "Debt-free" : parts.length ? parts.join(" · ") : "No debts entered yet",
              good: debtFree,
            }}
            panels={[{ label: "Back-End DTI", ...dtiPanel }, { label: "Payoffs at Close", ...payoffPanel }]} />
          <div style={{ textAlign: "center", marginTop: 8, marginBottom: 4 }}>
            <span style={{ fontSize: 11, color: T.green, fontWeight: 500 }}>✓ All changes auto-saved</span>
          </div>
        </div>
      );
    })()}

    <GuidedNextButton />
    </>}
  </>);
}
