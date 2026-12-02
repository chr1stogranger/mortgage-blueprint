import { FONT } from "../lib/fonts.js";
import React, { useState } from "react";
import SellContent from "./SellContent";
import PlacesAddressInput from "../components/AddressAutocomplete.jsx";
import { devCheckProps } from "../lib/devPropCheck.js";
import { reoNetsRent } from "../lib/reoDti.js";
import { sellFillFromReo } from "../lib/sellFromReo.js";


function AutoBadge({ T }) {
  return (
    <span style={{
      fontSize: 9, fontWeight: 700, color: T.textTertiary, fontFamily: FONT,
      letterSpacing: 1, padding: "2px 5px", border: `1px solid ${T.separator}`,
      borderRadius: 4, marginLeft: 6, lineHeight: 1, whiteSpace: "nowrap",
      display: "inline-flex", alignItems: "center",
    }}>AUTO</span>
  );
}

/* ═══════════════════════════════════════════════════════════════
   ReoContent — Real Estate Owned (rebuilt to match Christo's spreadsheet)
   Top: blue-banner Income Analysis table (must-have).
   Below: per-row expand for linked debts / equity / DTI impact details.
   Bottom: Planning-to-sell card + DTI Impact summary card.
   ═══════════════════════════════════════════════════════════════ */
export default function ReoContent(props) {
  // Dev-only guard for curated-props drift (see src/lib/devPropCheck.js).
  if (import.meta.env.DEV) devCheckProps("ReoContent", props, ["T", "isDesktop", "calc", "fmt", "reos", "addReo", "updateReo", "removeReo", "syncReoPayment", "syncReoBalance", "debts", "setReos", "debtFree", "hasSellProperty", "setHasSellProperty", "sellLinkedReoId", "setSellLinkedReoId", "setSellPrice", "setSellMortgagePayoff", "setSellPrimaryRes", "ownsProperties", "setOwnsProperties", "Hero", "Card", "Sec", "Inp", "Sel", "TextInp", "Note", "Progress", "REO_PROPERTY_TYPES", "REO_OCCUPANCY_TYPES", "isPulse", "markTouched", "GuidedNextButton", "sellPrice", "sellMortgagePayoff", "sellCommission", "setSellCommission", "sellTransferTaxCity", "setSellTransferTaxCity", "sellEscrow", "setSellEscrow", "sellTitle", "setSellTitle", "sellOther", "setSellOther", "sellSellerCredit", "setSellSellerCredit", "sellCostBasis", "setSellCostBasis", "sellImprovements", "setSellImprovements", "sellYearsOwned", "setSellYearsOwned", "sellPrimaryRes", "married", "taxState", "TT_CITY_NAMES", "getTTForCity", "MRow"]);
  const {
  T, isDesktop, calc, fmt,
  reos, addReo, updateReo, removeReo,
  syncReoPayment, syncReoBalance,
  debts, setReos, debtFree,
  hasSellProperty, setHasSellProperty,
  sellLinkedReoId, setSellLinkedReoId,
  setSellPrice, setSellMortgagePayoff, setSellPrimaryRes,
  ownsProperties, setOwnsProperties,
  Hero, Card, Sec, Inp, Sel, TextInp, Note, Progress,
  REO_PROPERTY_TYPES, REO_OCCUPANCY_TYPES,
  isPulse, markTouched,
  hideHero = false,
  GuidedNextButton,
  // SellContent props (forwarded so the Seller Net calculator can render
  // inline below the "Planning to sell?" card via a chevron — same pattern
  // as the Property Tax breakdown in Monthly Payment).
  sellPrice, sellMortgagePayoff,
  sellCommission, setSellCommission,
  sellTransferTaxCity, setSellTransferTaxCity,
  sellEscrow, setSellEscrow,
  sellTitle, setSellTitle,
  sellOther, setSellOther,
  sellSellerCredit, setSellSellerCredit,
  sellSellerCreditPct = null, setSellSellerCreditPct,
  sellCostBasis, setSellCostBasis,
  sellImprovements, setSellImprovements,
  sellYearsOwned, setSellYearsOwned,
  sellPrimaryRes,
  married, taxState,
  TT_CITY_NAMES, getTTForCity, MRow,
} = props;

  // Default the inline Seller Net to OPEN once the user picks "yes" so they
  // see the calculator immediately. They can still collapse via the chevron.
  const [sellExpanded, setSellExpanded] = useState(true);
  const ACCENT = T.blue;
  // Sub-section banners use a soft light-indigo gradient (matches the Payment
  // Breakdown header style) with INDIGO text. Reads as a child of the main
  // 'Real Estate Owned' bright-indigo banner above without competing.
  const SUB_BG = T.subHead;
  const [expandedRowId, setExpandedRowId] = useState(null);

  const propTypeOpts = (REO_PROPERTY_TYPES || ["Single Family", "Duplex", "Triplex", "4-plex", "Condo", "Townhouse", "PUD", "Land", "Commercial"]).map(t => ({ value: t, label: t }));
  const occupOpts = (REO_OCCUPANCY_TYPES || ["Primary", "Primary (Subj)", "Departing", "Second", "Second (Subj)", "Invest.", "Invest. (Subj)"]).map(t => ({ value: t, label: t }));

  // Per-row derived values
  const computeRow = (r) => {
    const linked = debts.filter(d => d.linkedReoId === String(r.id) && (d.type === "Mortgage" || d.type === "HELOC"));
    const helocLinked = linked.filter(d => d.type === "HELOC");
    const mortLinked = linked.filter(d => d.type === "Mortgage");
    const linkedMortBal = mortLinked.reduce((s, d) => s + (Number(d.balance) || 0), 0);
    const linkedMortPmt = mortLinked.reduce((s, d) => s + (Number(d.monthly) || 0), 0);
    const helocPmt = helocLinked.reduce((s, d) => s + (Number(d.monthly) || 0), 0);
    const helocBal = helocLinked.reduce((s, d) => s + (Number(d.balance) || 0), 0);
    const hasLinked = mortLinked.length > 0;

    const liens = (hasLinked ? linkedMortBal : (Number(r.mortgageBalance) || 0)) + helocBal;
    const value = Number(r.value) || 0;
    const ltv = value > 0 ? (liens / value) * 100 : 0;
    const pi = hasLinked ? linkedMortPmt : (Number(r.payment) || 0);
    const tax = Number(r.reoTax) || 0;
    const ins = Number(r.reoIns) || 0;
    const hoa = Number(r.reoHoa) || 0;
    const expenses = pi + (r.includesTI ? 0 : (tax + ins + hoa)) + helocPmt;
    const income = Number(r.rentalIncome) || 0;
    const net = income - expenses;
    // A rental nets 75% of rent against the payment: an investment property,
    // or a departing home with rent typed in (lib/reoDti.js, same rule as the engine).
    const isInvestment = (r.propUse || "Investment") === "Investment" || (r.occupancy || "").startsWith("Invest") || reoNetsRent(r);
    // The subject row ("(Subj)") is the property being refinanced: its new
    // payment is the housing payment, so the row adds nothing to DTI here.
    const isSubject = /\(Subj\)\s*$/.test(r.occupancy || "");
    const dtiImpact = isSubject ? 0 : isInvestment ? (income * 0.75) - expenses : -expenses;
    const equity = value - liens;

    return { linked, mortLinked, helocLinked, liens, ltv, pi, helocPmt, helocBal, expenses, income, net, equity, isInvestment, isSubject, dtiImpact, hasLinked, linkedMortBal, linkedMortPmt };
  };

  // Aggregate totals across all REOs
  const totals = reos.reduce((acc, r) => {
    const c = computeRow(r);
    acc.value += Number(r.value) || 0;
    acc.liens += c.liens;
    acc.expenses += c.expenses;
    acc.income += c.income;
    acc.net += c.net;
    acc.dtiImpact += c.dtiImpact;
    return acc;
  }, { value: 0, liens: 0, expenses: 0, income: 0, net: 0, dtiImpact: 0 });

  // Desktop row — same grammar as Assets / Debts: key inputs on the row,
  // derived columns (Net, Counts in DTI) colored, details in the chevron.
  const COLS = "minmax(0,1.6fr) minmax(0,1fr) minmax(0,1fr) minmax(0,1fr) minmax(0,1fr) minmax(0,0.9fr) minmax(0,1fr) 28px";
  const totalRent = totals.income;

  // Equal-height fields (same fix as Debts): Inp renders taller than Sel.
  const eqfStyle = (
    <style>{`
      .bp-eqf select,
      .bp-eqf input[style*="border-radius: 12px"],
      .bp-eqf div[style*="border-radius: 12px"]:has(> input) {
        height: 42px !important; box-sizing: border-box !important;
        padding-top: 0 !important; padding-bottom: 0 !important;
      }
    `}</style>
  );

  const banner = (
    <div style={{
      background: SUB_BG, color: T.subHeadText,
      borderBottom: `1px solid ${T.subHeadBorder}`,
      borderRadius: "13px 13px 0 0",
      padding: "10px 16px",
      fontSize: 12, fontWeight: 700, letterSpacing: "0.08em",
      textTransform: "uppercase", fontFamily: FONT,
      display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap",
    }}>
      <span>Real Estate Owned</span>
      <span style={{ fontSize: 11, opacity: 0.85, fontFamily: FONT, letterSpacing: 0.5 }}>
        {reos.length === 0 ? "No properties" : `${fmt(totals.value)} value · ${reos.length} ${reos.length === 1 ? "property" : "properties"}`}
      </span>
    </div>
  );

  const addButton = (
    <button onClick={addReo} style={{
      width: "100%", padding: 12, marginTop: 10, background: `${ACCENT}10`,
      border: `1px dashed ${ACCENT}44`, borderRadius: 10,
      color: ACCENT, fontWeight: 600, fontSize: 13, cursor: "pointer", fontFamily: FONT,
    }}>+ Add Property</button>
  );

  // `right` — the mobile card, where the figure sits in the same right-hand
  // column as "Net cash flow" above it: right-aligned, same /mo unit, note
  // tucked under it (Christo 2026-09-23).
  const dtiText = (c, right = false) => (
    <div style={{ display: "flex", flexDirection: "column", alignItems: right ? "flex-end" : "flex-start", textAlign: right ? "right" : "left", gap: 1 }}>
      <span style={{ fontSize: 13, fontWeight: 600, fontFamily: FONT, color: c.dtiImpact >= 0 ? T.green : T.orange }}>
        {c.dtiImpact >= 0 ? "+" : "−"}{fmt(Math.abs(c.dtiImpact))}{right ? "/mo" : ""}
      </span>
      <span style={{ fontSize: 10.5, color: T.textTertiary }}>{c.isSubject ? "subject: new payment counts" : c.isInvestment ? (c.dtiImpact >= 0 ? "income (75% rule)" : "debt (75% rule)") : "debt (full PITIA)"}</span>
    </div>
  );
  // Address typeahead — the same geocoder-backed input the refi Property
  // Location card uses (Christo 2026-09-23). Picking a suggestion stores the
  // street as the display address plus city / state / zip / county on the
  // REO for later use; free typing still works as before.
  const addressField = (r, label) => (
    <PlacesAddressInput
      T={T}
      value={r.address || ""}
      onChange={v => updateReo(r.id, "address", v)}
      onSelect={sel => {
        updateReo(r.id, "address", sel.address || "");
        if (sel.city) updateReo(r.id, "city", sel.city);
        if (sel.state) updateReo(r.id, "state", sel.state);
        if (sel.county) updateReo(r.id, "county", sel.county);
        const z = String(sel.zip || "").replace(/[^0-9]/g, "").slice(0, 5);
        if (z.length === 5) updateReo(r.id, "zip", z);
      }}
      stateFormat="short"
      placeholder="Start typing an address..."
      label={label ? <div style={{ fontSize: 13, fontWeight: 500, color: T.textSecondary, marginBottom: 6, fontFamily: FONT }}>{label}</div> : null}
      containerStyle={{ marginBottom: 6 }}
      inputStyle={{ width: "100%", boxSizing: "border-box", background: T.inputBg, borderRadius: 12, border: `1px solid ${T.inputBorder || T.cardBorder}`, padding: "10px 12px", paddingRight: 32, color: T.text, fontSize: 13, outline: "none", fontFamily: FONT, WebkitAppearance: "none" }}
    />
  );
  const liensInput = (r, c, label) => c.hasLinked
    ? <Inp label={label} value={c.liens} onChange={v => syncReoBalance(r.id, v)} sm />
    : <Inp label={label} value={r.mortgageBalance} onChange={v => updateReo(r.id, "mortgageBalance", v)} sm />;

  // ─── Empty state — no REOs ───
  if (!reos || reos.length === 0) {
    return (<>
      <div style={{ marginTop: 20 }}>
        <div style={{ border: `1px solid ${T.cardBorder}`, borderRadius: 14, overflow: "hidden", background: T.card }}>
          {banner}
          <div style={{ padding: "24px 16px", textAlign: "center" }}>
            <button onClick={addReo} style={{
              background: "none", border: `2px dashed ${T.separator}`, color: ACCENT,
              fontSize: 14, fontWeight: 600, cursor: "pointer",
              padding: "16px 24px", borderRadius: 12, fontFamily: FONT,
            }}>+ Add Property</button>
            <div style={{ fontSize: 11, color: T.textTertiary, marginTop: 10, lineHeight: 1.5 }}>
              Primary, second-home, or investment properties. Investment rentals get the 75% income offset in DTI.
            </div>
          </div>
        </div>
      </div>
      {GuidedNextButton && <GuidedNextButton />}
    </>);
  }

  return (<div data-field="reo-section" className={isPulse && isPulse("reo-section")} onClick={() => markTouched && markTouched("reo-section")} style={{ borderRadius: 14, transition: "all 0.3s" }}>
    {eqfStyle}
    {/* overflow stays visible so the address suggestion list can drop past
        the card edge; the banner carries the top corner radius instead. */}
    <div style={{ border: `1px solid ${T.cardBorder}`, borderRadius: 14, background: T.card, marginTop: 20, marginBottom: 16 }}>
      {banner}
      <div style={{ padding: isDesktop ? "12px 16px" : "12px" }}>
      {isDesktop ? (<>
        {/* Column headers — Assets style */}
        <div style={{
          display: "grid", gridTemplateColumns: COLS, gap: 8,
          paddingBottom: 8, borderBottom: `1px solid ${T.separator}`,
          fontSize: 10, fontFamily: FONT, fontWeight: 700, letterSpacing: 1,
          textTransform: "uppercase", color: T.textTertiary,
        }}>
          <span>Address</span>
          <span>Occupancy</span>
          <span>Value</span>
          <span>Liens</span>
          <span>Rent</span>
          <span>Net / mo</span>
          <span>Counts in DTI</span>
          <span></span>
        </div>

        {reos.map((r) => {
          const c = computeRow(r);
          const isExpanded = expandedRowId === r.id;
          const piMerged = r.includesTI;
          return (
            <div key={r.id} style={{ borderBottom: `1px solid ${T.separator}` }}>
              <div className="bp-eqf" style={{ display: "grid", gridTemplateColumns: COLS, gap: 8, padding: "10px 0", alignItems: "start" }}>
                <div style={{ display: "flex", alignItems: "flex-start", gap: 8, minWidth: 0 }}>
                  <button onClick={() => setExpandedRowId(isExpanded ? null : r.id)} aria-label={isExpanded ? "Hide property details" : "Show property details"} aria-expanded={isExpanded} style={{
                    width: 26, height: 42, borderRadius: 6, flexShrink: 0,
                    background: "none", border: "none", color: isExpanded ? ACCENT : T.textTertiary,
                    fontSize: 16, lineHeight: 1, cursor: "pointer", padding: 0,
                    display: "flex", alignItems: "center", justifyContent: "center",
                    transform: isExpanded ? "rotate(90deg)" : "none", transition: "transform 0.2s",
                  }}>▸</button>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    {addressField(r)}
                  </div>
                </div>
                <div style={{ minWidth: 0 }}><Sel value={r.occupancy || "Invest."} onChange={v => updateReo(r.id, "occupancy", v)} options={occupOpts} sm /></div>
                <div style={{ minWidth: 0 }}><Inp value={r.value} onChange={v => updateReo(r.id, "value", v)} sm /></div>
                <div style={{ minWidth: 0 }}>{liensInput(r, c)}</div>
                <div style={{ minWidth: 0 }}><Inp value={r.rentalIncome} onChange={v => updateReo(r.id, "rentalIncome", v)} sm /></div>
                <div style={{ minHeight: 42, display: "flex", alignItems: "center", fontSize: 13, fontFamily: FONT, fontWeight: 600, color: c.net >= 0 ? T.green : T.red }}>
                  {fmt(c.net)}
                </div>
                <div style={{ minHeight: 42, display: "flex", alignItems: "center" }}>{dtiText(c)}</div>
                <button onClick={() => removeReo(r.id)} aria-label="Remove property" style={{
                  background: "none", border: "none", color: T.textTertiary, height: 42,
                  fontSize: 16, lineHeight: 1, cursor: "pointer", padding: 4,
                }}>×</button>
              </div>

              {/* Expand panel — property details + linked debts + equity detail */}
              {isExpanded && (
                <div className="bp-eqf" style={{ padding: "14px 16px", margin: "0 0 10px", background: `${ACCENT}0a`, borderRadius: 10 }}>
                  {/* Property Details — moved out of the collapsed row */}
                  <div style={{ marginBottom: 16 }}>
                    <div style={{ fontSize: 11, fontWeight: 700, color: T.textTertiary, fontFamily: FONT, letterSpacing: 1, textTransform: "uppercase", marginBottom: 8 }}>
                      Property Details
                    </div>
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 10, alignItems: "end" }}>
                      <Sel label="Type" value={r.propType || "Single Family"} onChange={v => updateReo(r.id, "propType", v)} options={propTypeOpts} sm />
                      <Inp label="Purchase Price" value={r.purchasePrice || 0} onChange={v => updateReo(r.id, "purchasePrice", v)} sm />
                      {c.hasLinked
                        ? <Inp label="P&I (auto)" value={c.pi} onChange={() => {}} sm readOnly />
                        : <Inp label={piMerged ? "Payment (PITIA)" : "P&I"} value={r.payment} onChange={v => updateReo(r.id, "payment", v)} sm />}
                      {!piMerged && <Inp label="Tax" value={r.reoTax} onChange={v => updateReo(r.id, "reoTax", v)} sm />}
                      {!piMerged && <Inp label="Insurance" value={r.reoIns} onChange={v => updateReo(r.id, "reoIns", v)} sm />}
                      {!piMerged && <Inp label="HOA" value={r.reoHoa} onChange={v => updateReo(r.id, "reoHoa", v)} sm />}
                    </div>
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "10px 0 0", marginTop: 10, borderTop: `1px solid ${T.separator}` }}>
                      <span style={{ fontSize: 12, color: T.textSecondary }}>Payment includes Tax, Ins &amp; HOA?</span>
                      <div role="switch" tabIndex={0} aria-checked={!!r.includesTI} aria-label="Payment includes tax, insurance and HOA" onKeyDown={e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); updateReo(r.id, "includesTI", !r.includesTI); } }} onClick={() => updateReo(r.id, "includesTI", !r.includesTI)} style={{ width: 44, height: 24, borderRadius: 99, background: r.includesTI ? T.green : T.inputBg, cursor: "pointer", padding: 2, transition: "all 0.3s", flexShrink: 0 }}>
                        <div style={{ width: 20, height: 20, borderRadius: 99, background: "#fff", transform: r.includesTI ? "translateX(20px)" : "translateX(0)", transition: "transform 0.3s", boxShadow: "0 1px 3px rgba(0,0,0,0.3)" }} />
                      </div>
                    </div>
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
                    <div>
                      <div style={{ fontSize: 11, fontWeight: 700, color: T.textTertiary, fontFamily: FONT, letterSpacing: 1, textTransform: "uppercase", marginBottom: 8 }}>
                        Linked Debts ({c.linked.length})
                      </div>
                      {c.linked.length === 0 && (
                        <div style={{ fontSize: 11, color: T.textTertiary, marginBottom: 8 }}>
                          Link Mortgage or HELOC debts so payments don't double-count in DTI.
                        </div>
                      )}
                      {c.linked.map(d => (
                        <div key={d.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "4px 0", fontSize: 12, color: T.textSecondary }}>
                          <span>{d.type}{d.name ? `: ${d.name}` : ""} · <span style={{ fontFamily: FONT, fontWeight: 600 }}>{fmt(d.monthly)}/mo</span></span>
                          <button onClick={() => calc.updateDebt(d.id, "linkedReoId", "")} style={{
                            background: `${T.red}15`, border: "none", borderRadius: 6, padding: "3px 8px",
                            fontSize: 10, color: T.red, cursor: "pointer", fontWeight: 700, fontFamily: FONT,
                          }}>Unlink</button>
                        </div>
                      ))}
                      {(() => {
                        const reoIdStr = String(r.id);
                        const unlinkable = debts.filter(d => (d.type === "Mortgage" || d.type === "HELOC") && !d.linkedReoId);
                        if (unlinkable.length === 0) return null;
                        return (
                          <div style={{ borderTop: `1px solid ${T.separator}`, marginTop: 8, paddingTop: 8 }}>
                            <div style={{ fontSize: 11, fontWeight: 600, color: T.textSecondary, marginBottom: 4 }}>Available to link:</div>
                            {unlinkable.map(d => (
                              <div key={d.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "4px 0", fontSize: 12, color: T.textSecondary }}>
                                <span>{d.type}{d.name ? `: ${d.name}` : ""} · <span style={{ fontFamily: FONT, fontWeight: 600 }}>{fmt(d.monthly)}/mo</span></span>
                                <button onClick={() => calc.updateDebt(d.id, "linkedReoId", reoIdStr)} style={{
                                  background: `${ACCENT}20`, border: "none", borderRadius: 6, padding: "3px 8px",
                                  fontSize: 10, color: ACCENT, cursor: "pointer", fontWeight: 700, fontFamily: FONT,
                                }}>Link</button>
                              </div>
                            ))}
                          </div>
                        );
                      })()}
                    </div>
                    <div>
                      <div style={{ fontSize: 11, fontWeight: 700, color: T.textTertiary, fontFamily: FONT, letterSpacing: 1, textTransform: "uppercase", marginBottom: 8 }}>
                        DTI &amp; Equity
                      </div>
                      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, fontSize: 12 }}>
                        <div>
                          <div style={{ color: T.textSecondary, fontSize: 11 }}>Equity</div>
                          <div style={{ fontFamily: FONT, fontWeight: 700, color: c.equity >= 0 ? T.green : T.red, fontSize: 14 }}>{fmt(c.equity)}</div>
                        </div>
                        <div>
                          <div style={{ color: T.textSecondary, fontSize: 11 }}>LTV</div>
                          <div style={{ fontFamily: FONT, fontWeight: 700, color: T.text, fontSize: 14 }}>{Number(r.value) > 0 ? `${c.ltv.toFixed(1)}%` : "—"}</div>
                        </div>
                        <div>
                          <div style={{ color: T.textSecondary, fontSize: 11 }}>Cash Flow</div>
                          <div style={{ fontFamily: FONT, fontWeight: 700, color: c.net >= 0 ? T.green : T.red, fontSize: 14 }}>{fmt(c.net)}/mo</div>
                        </div>
                        <div>
                          <div style={{ color: T.textSecondary, fontSize: 11 }}>DTI Impact</div>
                          <div style={{ fontFamily: FONT, fontWeight: 700, color: c.dtiImpact >= 0 ? T.green : T.orange, fontSize: 14 }}>{c.dtiImpact >= 0 ? "+" : ""}{fmt(c.dtiImpact)}/mo</div>
                          {c.isInvestment && c.income > 0 && (
                            <div style={{ fontSize: 10, color: T.textTertiary, marginTop: 2 }}>75% of {fmt(c.income)} − expenses</div>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          );
        })}

        {/* Totals rule — Assets style */}
        <div style={{
          display: "grid", gridTemplateColumns: COLS, gap: 8,
          padding: "12px 0 4px", borderTop: `2px solid ${T.separator}`, marginTop: -1,
          fontSize: 13, fontWeight: 700, fontFamily: FONT, color: T.text,
        }}>
          <span style={{ gridColumn: "1 / 3", color: T.textSecondary, fontWeight: 600 }}>Total</span>
          <span>{fmt(totals.value)}</span>
          <span>{fmt(totals.liens)}</span>
          <span>{fmt(totalRent)}</span>
          <span style={{ color: totals.net >= 0 ? T.green : T.red }}>{fmt(totals.net)}</span>
          <span style={{ color: totals.dtiImpact >= 0 ? T.green : T.orange }}>{totals.dtiImpact >= 0 ? "+" : "−"}{fmt(Math.abs(totals.dtiImpact))}</span>
          <span></span>
        </div>
        {addButton}
      </>) : (<>
        {/* ─── MOBILE: one tile per property (mirrors Debts / Assets) ─── */}
        {reos.map((r, i) => {
          const c = computeRow(r);
          return (
            <div key={r.id} className="bp-eqf" style={{ border: `1px solid ${T.separator}`, borderRadius: 14, padding: 12, marginBottom: 10 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8, gap: 8 }}>
                <span style={{ fontSize: 13, fontWeight: 600, color: T.textSecondary, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{r.address || `Property ${i + 1}`}</span>
                <button onClick={() => removeReo(r.id)} style={{ background: "none", border: "none", color: T.red, fontSize: 13, cursor: "pointer", fontFamily: FONT, flexShrink: 0 }}>Remove</button>
              </div>
              {addressField(r, "Address")}
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                <Sel label="Type" value={r.propType || "Single Family"} onChange={v => updateReo(r.id, "propType", v)} options={propTypeOpts} sm />
                <Sel label="Occupancy" value={r.occupancy || "Invest."} onChange={v => updateReo(r.id, "occupancy", v)} options={occupOpts} sm />
                <Inp label="Value" value={r.value} onChange={v => updateReo(r.id, "value", v)} sm />
                {liensInput(r, c, c.hasLinked ? "Liens (linked)" : "Liens")}
                <Inp label={c.hasLinked ? "P&I (linked)" : (r.includesTI ? "Payment (PITIA)" : "P&I")} value={c.hasLinked ? c.pi : r.payment} onChange={v => c.hasLinked ? syncReoPayment(r.id, v) : updateReo(r.id, "payment", v)} sm />
                <Inp label="Rent" value={r.rentalIncome} onChange={v => updateReo(r.id, "rentalIncome", v)} sm />
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 0" }}>
                <span style={{ fontSize: 12, color: T.textSecondary }}>Payment includes tax, ins &amp; HOA?</span>
                <div role="switch" tabIndex={0} aria-checked={!!r.includesTI} aria-label="Payment includes tax, insurance and HOA" onKeyDown={e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); updateReo(r.id, "includesTI", !r.includesTI); } }} onClick={() => updateReo(r.id, "includesTI", !r.includesTI)} style={{ width: 44, height: 24, borderRadius: 99, background: r.includesTI ? T.green : T.inputBg, cursor: "pointer", padding: 2, flexShrink: 0, boxSizing: "border-box" }}>
                  <div style={{ width: 20, height: 20, borderRadius: 99, background: "#fff", transform: r.includesTI ? "translateX(20px)" : "translateX(0)", transition: "transform 0.3s", boxShadow: "0 1px 3px rgba(0,0,0,0.3)" }} />
                </div>
              </div>
              {!r.includesTI && (
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8 }}>
                  <Inp label="Tax" value={r.reoTax} onChange={v => updateReo(r.id, "reoTax", v)} sm />
                  <Inp label="Ins" value={r.reoIns} onChange={v => updateReo(r.id, "reoIns", v)} sm />
                  <Inp label="HOA" value={r.reoHoa} onChange={v => updateReo(r.id, "reoHoa", v)} sm />
                </div>
              )}
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", paddingTop: 8, marginTop: 4, borderTop: `1px solid ${T.separator}`, fontSize: 13 }}>
                <span style={{ color: T.textSecondary }}>Net cash flow</span>
                <span style={{ fontWeight: 600, fontFamily: FONT, color: c.net >= 0 ? T.green : T.red }}>{fmt(c.net)}/mo</span>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", paddingTop: 6, fontSize: 13 }}>
                <span style={{ color: T.textSecondary }}>Counts in DTI</span>
                {dtiText(c, true)}
              </div>
            </div>
          );
        })}
        <div style={{ display: "flex", justifyContent: "space-between", padding: "8px 2px 0", fontSize: 13, fontWeight: 700 }}>
          <span style={{ color: T.textSecondary, fontWeight: 600 }}>Total · {fmt(totals.value)} value</span>
          <span style={{ fontFamily: FONT, color: totals.dtiImpact >= 0 ? T.green : T.orange }}>{totals.dtiImpact >= 0 ? "+" : "−"}{fmt(Math.abs(totals.dtiImpact))}/mo DTI</span>
        </div>
        {addButton}
      </>)}
      </div>
    </div>

    {/* ─── Planning to sell card + inline Seller Net (chevron-expanded) ─── */}
    {setHasSellProperty && (
      <Card>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 6, gap: 12 }}>
          <div>
            <span style={{ fontSize: 14, fontWeight: 600, color: T.text }}>Planning to sell a property?</span>
            <div style={{ fontSize: 11, color: T.textTertiary, marginTop: 2 }}>Pick which one to unlock the Seller Net calculator</div>
          </div>
          {/* Chevron — only visible once the user has said yes. Mirrors the
              Property Tax breakdown chevron in the Monthly Payment section. */}
          {hasSellProperty && (
            <span
              role="button"
              tabIndex={0}
              aria-label={sellExpanded ? "Hide Seller Net calculator" : "Show Seller Net calculator"}
              aria-expanded={sellExpanded}
              onClick={() => setSellExpanded(!sellExpanded)}
              onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setSellExpanded(!sellExpanded); } }}
              title={sellExpanded ? "Hide Seller Net calculator" : "Show Seller Net calculator"}
              style={{
                fontSize: 18, fontWeight: 700, color: T.blue,
                cursor: "pointer", padding: "2px 8px",
                lineHeight: 1, userSelect: "none",
                transform: `rotate(${sellExpanded ? 180 : 0}deg)`,
                transition: "transform 0.2s",
                flexShrink: 0,
              }}
            >▾</span>
          )}
        </div>
        <Sel label="" value={hasSellProperty ? (sellLinkedReoId || "__yes__") : ""} onChange={v => {
          if (v === "") {
            setHasSellProperty(false);
            setSellLinkedReoId && setSellLinkedReoId("");
          } else if (v === "__yes__") {
            setHasSellProperty(true);
            setSellLinkedReoId && setSellLinkedReoId("");
            setSellExpanded(true);
          } else {
            setHasSellProperty(true);
            setSellLinkedReoId && setSellLinkedReoId(v);
            setSellExpanded(true);
            const reo = reos.find(r => String(r.id) === v);
            if (reo) {
              // Price, payoff, primary residence (a departing home counts) and
              // what was paid for it, all from the REO row (lib/sellFromReo.js).
              const fill = sellFillFromReo(reo, debts);
              setSellPrice && setSellPrice(fill.price);
              setSellMortgagePayoff && setSellMortgagePayoff(fill.payoff);
              setSellPrimaryRes && setSellPrimaryRes(fill.primaryRes);
              if (fill.costBasis != null && setSellCostBasis) setSellCostBasis(fill.costBasis);
            }
          }
        }} options={[
          { value: "", label: "Not selling" },
          ...reos.map((r, i) => ({ value: String(r.id), label: r.address || `Property ${i + 1} (${fmt(r.value)})` })),
          { value: "__yes__", label: "Yes, I'll enter details manually" },
        ]} sm />
        {hasSellProperty && sellLinkedReoId && (() => {
          const reo = reos.find(r => String(r.id) === sellLinkedReoId);
          return reo ? (
            <div style={{ fontSize: 11, color: T.green, marginTop: 4, fontWeight: 500 }}>
              ✓ Seller Net unlocked. Linked to {reo.address || "selected property"}
            </div>
          ) : null;
        })()}
        {hasSellProperty && !sellLinkedReoId && (
          <div style={{ fontSize: 11, color: T.green, marginTop: 4, fontWeight: 500 }}>
            ✓ Seller Net unlocked. Manual entry mode
          </div>
        )}

        {/* Inline Seller Net calculator — opens when chevron is expanded.
            isDesktop=false forces the SellContent body to stack vertically
            (no sticky 50/50 split) so it fits inside the card's column. */}
        {hasSellProperty && sellExpanded && setSellCommission && (
          <div style={{ marginTop: 14, paddingTop: 14, borderTop: `1px solid ${T.separator}` }}>
            <SellContent
              T={T} isDesktop={false} calc={calc} fmt={fmt}
              reos={reos} debts={debts}
              sellLinkedReoId={sellLinkedReoId} setSellLinkedReoId={setSellLinkedReoId}
              sellPrice={sellPrice} setSellPrice={setSellPrice}
              sellMortgagePayoff={sellMortgagePayoff} setSellMortgagePayoff={setSellMortgagePayoff}
              sellCommission={sellCommission} setSellCommission={setSellCommission}
              sellTransferTaxCity={sellTransferTaxCity} setSellTransferTaxCity={setSellTransferTaxCity}
              sellEscrow={sellEscrow} setSellEscrow={setSellEscrow}
              sellTitle={sellTitle} setSellTitle={setSellTitle}
              sellOther={sellOther} setSellOther={setSellOther}
              sellSellerCredit={sellSellerCredit} setSellSellerCredit={setSellSellerCredit}
              sellSellerCreditPct={sellSellerCreditPct} setSellSellerCreditPct={setSellSellerCreditPct}
              sellCostBasis={sellCostBasis} setSellCostBasis={setSellCostBasis}
              sellImprovements={sellImprovements} setSellImprovements={setSellImprovements}
              sellYearsOwned={sellYearsOwned} setSellYearsOwned={setSellYearsOwned}
              sellPrimaryRes={sellPrimaryRes} setSellPrimaryRes={setSellPrimaryRes}
              married={married} taxState={taxState}
              TT_CITY_NAMES={TT_CITY_NAMES} getTTForCity={getTTForCity}
              Hero={Hero} Card={Card} Sec={Sec} Inp={Inp} Sel={Sel} Note={Note} MRow={MRow}
              GuidedNextButton={() => null}
            />
          </div>
        )}
      </Card>
    )}

    {/* ─── BOTTOM SUMMARY — mirrors Assets / Debts / Income ─── */}
    {(() => {
      const labelStyle = { fontSize: 11, fontFamily: FONT, letterSpacing: 1, textTransform: "uppercase", color: T.textTertiary, fontWeight: 700 };
      const kv = { display: "flex", justifyContent: "space-between", padding: "4px 0", fontSize: 13, gap: 12 };
      const totRow = { display: "flex", justifyContent: "space-between", padding: "8px 0 4px", fontSize: 14, borderTop: `1px solid ${T.separator}`, marginTop: 4 };
      const equity = totals.value - totals.liens;
      return (<>
        <Card plaid pad={16}>
          <div style={{ ...labelStyle, color: T.sumLab }}>REO DTI Impact</div>
          {/* Amber total — uniform with the other summary heroes; the sign says which side of DTI it lands on. */}
          <div style={{ fontSize: 22, fontWeight: 800, fontFamily: FONT, color: T.sumNum, letterSpacing: "-0.02em", marginTop: 2 }}>
            {totals.dtiImpact >= 0 ? "+" : "−"}{fmt(Math.abs(totals.dtiImpact))}<span style={{ fontSize: 13, color: T.sumLab, fontWeight: 600 }}>/mo</span>
          </div>
          <div style={{ fontSize: 11, color: T.sumLab, marginTop: 2 }}>
            {totals.dtiImpact >= 0 ? "Net positive: adds to qualifying income" : "Net negative: adds to monthly debt obligations"}
          </div>
        </Card>
        <div style={{ display: "grid", gridTemplateColumns: isDesktop ? "1fr 1fr" : "1fr", gap: 12, marginBottom: 12 }}>
          <Card pastel pad={16} style={{ marginBottom: 0 }}>
            <div style={{ ...labelStyle, marginBottom: 8 }}>Equity</div>
            <div style={kv}><span style={{ color: T.textSecondary }}>Total value</span><span style={{ fontFamily: FONT, fontWeight: 600 }}>{fmt(totals.value)}</span></div>
            <div style={kv}><span style={{ color: T.textSecondary }}>Total liens</span><span style={{ fontFamily: FONT, fontWeight: 600 }}>{fmt(totals.liens)}</span></div>
            <div style={totRow}><span style={{ fontWeight: 700 }}>Total equity</span><span style={{ fontFamily: FONT, fontWeight: 700, color: equity >= 0 ? T.green : T.red }}>{fmt(equity)}</span></div>
          </Card>
          <Card pastel pad={16} style={{ marginBottom: 0 }}>
            <div style={{ ...labelStyle, marginBottom: 8 }}>Cash Flow</div>
            <div style={kv}><span style={{ color: T.textSecondary }}>Rental income</span><span style={{ fontFamily: FONT, fontWeight: 600 }}>{fmt(totalRent)}/mo</span></div>
            <div style={kv}><span style={{ color: T.textSecondary }}>Expenses (PITIA + HELOC)</span><span style={{ fontFamily: FONT, fontWeight: 600 }}>{fmt(totals.expenses)}/mo</span></div>
            <div style={totRow}><span style={{ fontWeight: 700 }}>Net cash flow</span><span style={{ fontFamily: FONT, fontWeight: 700, color: totals.net >= 0 ? T.green : T.red }}>{fmt(totals.net)}/mo</span></div>
          </Card>
        </div>
        <Note color={T.blue}>
          DTI rule: Investment properties get 75% of gross rent netted against PITIA. Primary &amp; second-home PITIA counts as full debt.
        </Note>
      </>);
    })()}

    {GuidedNextButton && <GuidedNextButton />}
  </div>);
}
