import { FONT } from "../lib/fonts.js";
import React, { useRef, useState } from "react";
import TabCard from "../components/TabCard.jsx";
import { useSharedOpenMap } from "../lib/sharedOpen.js";
import PlacesAddressInput from "../components/AddressAutocomplete.jsx";
import { devCheckProps } from "../lib/devPropCheck.js";
import { reoRow, reoMirrorLiens } from "../lib/reoDti.js";
import { ReoPayment, ReoCounts, ReoChips } from "../components/ReoProperty.jsx";
import ReoSchedE from "../components/ReoSchedE.jsx";
import { useWidth } from "../lib/useWidth.js";
import { sellFillFromReo, reoAddressLine } from "../lib/sellFromReo.js";
import SummaryCard from "../components/SummaryCard.jsx";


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
  if (import.meta.env.DEV) devCheckProps("ReoContent", props, ["T", "isDesktop", "calc", "fmt", "reos", "addReo", "updateReo", "removeReo", "syncReoPayment", "syncReoBalance", "debts", "setReos", "debtFree", "hasSellProperty", "setHasSellProperty", "sellLinkedReoId", "setSellLinkedReoId", "setSellPrice", "setSellMortgagePayoff", "setSellPrimaryRes", "ownsProperties", "setOwnsProperties", "Hero", "Card", "Inp", "Sel", "TextInp", "Note", "Progress", "REO_PROPERTY_TYPES", "REO_OCCUPANCY_TYPES", "isPulse", "markTouched", "GuidedNextButton", "setSellCostBasis"]);
  const {
  T, isDesktop, calc, fmt,
  reos, addReo, updateReo, removeReo,
  syncReoPayment, syncReoBalance,
  debts, setReos, debtFree,
  hasSellProperty, setHasSellProperty,
  sellLinkedReoId, setSellLinkedReoId,
  setSellPrice, setSellMortgagePayoff, setSellPrimaryRes,
  ownsProperties, setOwnsProperties,
  Hero, Card, Inp, Sel, TextInp, Note, Progress,
  REO_PROPERTY_TYPES, REO_OCCUPANCY_TYPES,
  isPulse, markTouched,
  hideHero = false,
  GuidedNextButton,
  // The sale's purchase price: filled from the row of the home being sold.
  setSellCostBasis,
} = props;

  const ACCENT = T.blue;
  // The section's own width decides one column or two (0 until measured).
  const [secRef, secW] = useWidth();
  // Sub-section banners use a soft light-indigo gradient (matches the Payment
  // Breakdown header style) with INDIGO text. Reads as a child of the main
  // 'Real Estate Owned' bright-indigo banner above without competing.
  // One row open at a time; which one follows the presenter (lib/sharedOpen.js).
  const [reoOpenMap, setReoOpenMap] = useSharedOpenMap("reo.row.", useState({}));
  const expandedRowId = Object.keys(reoOpenMap).find((k) => reoOpenMap[k]) ?? null;
  const setExpandedRowId = (id) => setReoOpenMap(id == null ? {} : { [id]: true });
  // "Remove property" asks once before it goes (the row has no × any more).
  const [confirmRemoveId, setConfirmRemoveId] = useState(null);

  const propTypeOpts = (REO_PROPERTY_TYPES || ["Single Family", "Duplex", "Triplex", "4-plex", "Condo", "Townhouse", "PUD", "Land", "Commercial"]).map(t => ({ value: t, label: t }));
  const occupOpts = (REO_OCCUPANCY_TYPES || ["Primary", "Primary (Subj)", "Departing", "Second", "Second (Subj)", "Invest.", "Invest. (Subj)"]).map(t => ({ value: t, label: t }));

  // Per-row figures: one engine, lib/reoDti.js reoRow (payment pieces, Total
  // PITIA, rent counted at 75%, what the row adds to DTI).
  const computeRow = (r) => {
    const c = reoRow(r, debts);
    return { ...c, net: c.cashFlow, income: c.rent, isInvestment: c.netsRent, dtiImpact: c.dti };
  };
  // Taxes and insurance each have their own switch. Both are written so a row
  // saved with the old single flag keeps the other one where it was.
  const setPays = (r, c) => (key, on) => {
    const tax = key === "tax" ? on : c.taxIn, ins = key === "ins" ? on : c.insIn;
    updateReo(r.id, "payIncludesTax", tax);
    updateReo(r.id, "payIncludesIns", ins);
    updateReo(r.id, "includesTI", tax && ins);
  };
  // Free and clear (Chris 2027-01-01): no loan, so the payment and balance go to
  // zero and taxes and insurance are typed in. What was typed comes back if it
  // is switched off again. Only offered with nothing linked in Debts.
  const beforeFree = useRef({});
  const setFree = (r, c) => c.linked.length > 0 ? null : (on) => {
    updateReo(r.id, "freeClear", on);
    const keys = ["payment", "mortgageBalance", "helocPayment", "helocBalance"];
    if (on) beforeFree.current[r.id] = Object.fromEntries(keys.map((k) => [k, r[k]]));
    const was = on ? {} : beforeFree.current[r.id];
    if (was) keys.forEach((k) => updateReo(r.id, k, was[k] || 0));
  };
  // Linking or unlinking a debt keeps the row in step with it, without writing
  // over a mortgage typed here (the same rule as linking from Debts).
  const linkDebt = (r, d, on) => {
    const to = on ? String(r.id) : "";
    const next = reoMirrorLiens(r, debts, debts.map(x => x.id === d.id ? { ...x, linkedReoId: to } : x));
    calc.updateDebt(d.id, "linkedReoId", to);
    updateReo(r.id, "payment", next.payment); updateReo(r.id, "mortgageBalance", next.mortgageBalance);
  };
  // The payment is typed on the row, or follows the one linked mortgage. With
  // several linked liens it is their sum and is changed in Debts.
  const paymentSetter = (r, c) => !c.hasLinked ? (v) => updateReo(r.id, "payment", v)
    : (c.linked.length === 1 ? (v) => syncReoPayment(r.id, v) : null);

  // Aggregate totals across all REOs
  const totals = reos.reduce((acc, r) => {
    const c = computeRow(r);
    acc.value += Number(r.value) || 0;
    acc.liens += c.liens;
    acc.expenses += c.expenses;
    acc.income += c.income;
    acc.counted += c.isSubject ? 0 : c.rentCounted;
    acc.net += c.net;
    acc.dtiImpact += c.dtiImpact;
    return acc;
  }, { value: 0, liens: 0, expenses: 0, income: 0, counted: 0, net: 0, dtiImpact: 0 });

  // Desktop row — same grammar as Assets / Debts: key inputs on the row,
  // derived columns (Net, Counts in DTI) colored, details in the chevron.
  // The address gets the room (street, city, state); the four boxes beside it
  // are a little narrower to make it (Chris 2026-12-07).
  const COLS = "minmax(0,2.5fr) minmax(0,0.85fr) minmax(0,0.85fr) minmax(0,0.85fr) minmax(0,0.8fr) minmax(0,0.9fr) minmax(0,0.95fr) 36px";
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

  // The glass tab's figure for both the empty and the filled card.
  const tabProps = {
    T, title: "Real Estate Owned",
    figure: reos.length === 0 ? "No properties" : fmt(totals.value),
    sub: reos.length === 0 ? null : `value · ${reos.length} ${reos.length === 1 ? "property" : "properties"}`,
  };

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
      <span style={{ fontSize: 10.5, color: T.textTertiary }}>{c.isSubject ? "subject: new payment counts" : c.isInvestment ? `${c.dtiImpact >= 0 ? "income" : "debt"} (${c.schedE.on ? "Schedule E" : "75% rule"})` : "debt (full PITIA)"}</span>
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
      displayValue={reoAddressLine(r)}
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
  // A HELOC typed on the property has its own balance box, so the Liens box
  // stays the first mortgage and says what is on top of it.
  const liensInput = (r, c, label) => (<div style={{ minWidth: 0 }}>{liensBox(r, c, label)}
    {c.helocBal > 0 && !(c.hasLinked && c.helocLinked.length) && <div style={{ fontSize: 10.5, color: T.textTertiary, marginTop: 3 }}>+ {fmt(c.helocBal)} HELOC</div>}
  </div>);
  const liensBox = (r, c, label) => c.hasLinked && c.helocBal > 0 && c.helocLinked.length === 0
    ? <Inp label={label} value={c.liens - c.helocBal} onChange={v => syncReoBalance(r.id, v)} sm />
    : c.hasLinked
    ? <Inp label={label} value={c.liens} onChange={v => syncReoBalance(r.id, v)} sm />
    : <Inp label={label} value={c.liens - c.helocBal} onChange={v => updateReo(r.id, "mortgageBalance", v)} sm />;

  // What the Total PITIA column is made of, in a few words.
  const pitiaNote = (c) => {
    if (c.missing.length) return <span style={{ color: T.orange }}>{c.missing.length === 2 ? "add tax and insurance" : `add ${c.missing[0]}`}</span>;
    const extra = [c.tax > 0 && "tax", c.ins > 0 && "ins", c.hoa > 0 && "HOA", c.helocPmt > 0 && "HELOC"].filter(Boolean);
    if (c.noMortgage) return `${c.freeClear ? "free and clear: " : ""}${extra.join(", ")}`;
    return extra.length ? `payment + ${extra.join(", ")}` : (c.taxIn && c.insIn ? "tax and ins in payment" : "payment only");
  };
  // The two cards of a property: Monthly payment | How it counts in DTI. Side
  // by side from 720px of section, stacked under that. Both bars are drawn on
  // one scale (the larger of gross rent and Total PITIA).
  const detailCards = (r, c, forceStack = false) => {
    const two = !forceStack && (secW ? secW >= 720 : !!isDesktop);
    // The payment card needs about 480px for name | switch | box on one line. Side by
    // side it gets a little over half the section, so under 980px it takes the
    // stacked row (switch, then per month | per year, under the name).
    const payNarrow = secW ? secW < (two ? 980 : 520) : !isDesktop;
    const scale = Math.max(c.expenses, c.rent, c.rentCounted, 1);
    return (<>
      <div className={`bp-reo${two ? " two" : ""}`}>
        <ReoPayment T={T} r={r} c={c} fmt={fmt} Inp={Inp} updateReo={updateReo} setPays={setPays(r, c)} setFree={setFree(r, c)} setPayment={paymentSetter(r, c)} scale={scale} narrow={payNarrow} />
        <ReoCounts T={T} r={r} c={c} fmt={fmt} scale={scale} updateReo={updateReo} />
      </div>
      <ReoSchedE T={T} r={r} c={c} fmt={fmt} updateReo={updateReo} Note={Note} narrow={!two} />
    </>);
  };

  // ─── Empty state — no REOs ───
  if (!reos || reos.length === 0) {
    return (<>
      <div style={{ marginTop: 20 }}>
        <TabCard {...tabProps} style={{ border: `1px solid ${T.cardBorder}`, borderRadius: 14, overflow: "hidden", background: T.card }}>
          <div style={{ padding: "24px 16px", textAlign: "center" }}>
            <button onClick={addReo} style={{
              background: "none", border: `2px dashed ${T.separator}`, color: ACCENT,
              fontSize: 14, fontWeight: 600, cursor: "pointer",
              padding: "16px 24px", borderRadius: 12, fontFamily: FONT,
            }}>+ Add Property</button>
            <div style={{ fontSize: 11, color: T.textTertiary, marginTop: 10, lineHeight: 1.5 }}>
              Primary, second-home, departing or investment properties. A rental counts 75% of its gross rent against its payment in DTI.
            </div>
          </div>
        </TabCard>
      </div>
      {GuidedNextButton && <GuidedNextButton />}
    </>);
  }

  return (<div ref={secRef} data-field="reo-section" className={isPulse && isPulse("reo-section")} onClick={() => markTouched && markTouched("reo-section")} style={{ borderRadius: 14, transition: "all 0.3s" }}>
    {eqfStyle}
    {/* overflow stays visible so the address suggestion list can drop past
        the card edge; the banner carries the top corner radius instead. */}
    <TabCard {...tabProps} style={{ border: `1px solid ${T.cardBorder}`, borderRadius: 14, background: T.card, marginTop: 20, marginBottom: 16 }}>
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
          <span>Gross rent</span>
          <span>Total PITIA</span>
          <span>Counts in DTI</span>
          <span></span>
        </div>

        {reos.map((r) => {
          const c = computeRow(r);
          const isExpanded = expandedRowId != null && expandedRowId === String(r.id);
          return (
            <div key={r.id} style={{ borderBottom: `1px solid ${T.separator}` }}>
              <div className="bp-eqf" style={{ display: "grid", gridTemplateColumns: COLS, gap: 8, padding: "10px 0", alignItems: "start" }}>
                <div style={{ display: "flex", alignItems: "flex-start", gap: 8, minWidth: 0 }}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    {addressField(r)}
                  </div>
                </div>
                <div style={{ minWidth: 0 }}><Sel value={r.occupancy || "Invest."} onChange={v => updateReo(r.id, "occupancy", v)} options={occupOpts} sm /></div>
                <div style={{ minWidth: 0 }}><Inp value={r.value} onChange={v => updateReo(r.id, "value", v)} sm /></div>
                <div style={{ minWidth: 0 }}>{liensInput(r, c)}</div>
                <div style={{ minWidth: 0 }}><Inp value={r.rentalIncome} onChange={v => updateReo(r.id, "rentalIncome", v)} sm /></div>
                <div style={{ minHeight: 42, display: "flex", flexDirection: "column", justifyContent: "center", gap: 1 }}>
                  <span style={{ fontSize: 13, fontFamily: FONT, fontWeight: 700, color: T.text }}>{fmt(c.expenses)}</span>
                  <span style={{ fontSize: 10.5, color: T.textTertiary }}>{pitiaNote(c)}</span>
                </div>
                <div style={{ minHeight: 42, display: "flex", alignItems: "center" }}>{dtiText(c)}</div>
                {/* Opens the property: on the right and drawn large, the same
                    chevron as an Income employer row (Chris 2026-12-15: the
                    small ▸ by the address was hard to find). The × that sat beside it
                    moved to "Remove property" at the foot of the opened
                    property: it was too close to a button clicked all day. */}
                <button onClick={() => setExpandedRowId(isExpanded ? null : r.id)} aria-label={isExpanded ? "Hide property details" : "Show property details"} aria-expanded={isExpanded} style={{
                  width: 36, height: 42, flexShrink: 0, padding: 0,
                  background: "none", border: "none", cursor: "pointer",
                  color: isExpanded ? ACCENT : T.textSecondary,
                  display: "flex", alignItems: "center", justifyContent: "center",
                }}>
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" style={{ transition: "transform 0.2s", transform: `rotate(${isExpanded ? 0 : -90}deg)` }}><path d="M4.5 8.5h15L12 17.5z" /></svg>
                </button>
              </div>

              {/* Expand panel: the payment and how it counts (components/ReoProperty.jsx),
                  then the property's own facts and its linked debts. */}
              {isExpanded && (
                <div className="bp-eqf" style={{ padding: 14, margin: "0 0 12px", background: T.subFoot || `${ACCENT}0a`, borderRadius: 18, border: `1px solid ${T.separator}` }}>
                  {detailCards(r, c)}
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap", margin: "12px 2px 14px" }}>
                    <ReoChips T={T} c={c} fmt={fmt} />
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
                    <div>
                      <div style={{ fontSize: 11, fontWeight: 700, color: T.textTertiary, fontFamily: FONT, letterSpacing: 1, textTransform: "uppercase", marginBottom: 8 }}>
                        Property
                      </div>
                      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, alignItems: "end" }}>
                        <Sel label="Type" value={r.propType || "Single Family"} onChange={v => updateReo(r.id, "propType", v)} options={propTypeOpts} sm />
                        <Inp label="Purchase Price" value={r.purchasePrice || 0} onChange={v => updateReo(r.id, "purchasePrice", v)} sm />
                      </div>
                    </div>
                    <div>
                      <div style={{ fontSize: 11, fontWeight: 700, color: T.textTertiary, fontFamily: FONT, letterSpacing: 1, textTransform: "uppercase", marginBottom: 8 }}>
                        Linked Debts ({c.linked.length})
                      </div>
                      {c.linked.length === 0 && (
                        <div style={{ fontSize: 11, color: T.textTertiary, marginBottom: 8 }}>
                          {c.freeClear ? "Free and clear: no loan to link." : "Link Mortgage or HELOC debts so payments don't double-count in DTI."}
                        </div>
                      )}
                      {c.linked.map(d => (
                        <div key={d.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "4px 0", fontSize: 12, color: T.textSecondary }}>
                          <span>{d.type}{d.name ? `: ${d.name}` : ""} · <span style={{ fontFamily: FONT, fontWeight: 600 }}>{fmt(d.monthly)}/mo</span></span>
                          <button onClick={() => linkDebt(r, d, false)} style={{
                            background: `${T.red}15`, border: "none", borderRadius: 6, padding: "3px 8px",
                            fontSize: 10, color: T.red, cursor: "pointer", fontWeight: 700, fontFamily: FONT,
                          }}>Unlink</button>
                        </div>
                      ))}
                      {(() => {
                        const unlinkable = debts.filter(d => (d.type === "Mortgage" || d.type === "HELOC") && !d.linkedReoId);
                        if (unlinkable.length === 0) return null;
                        return (
                          <div style={{ borderTop: `1px solid ${T.separator}`, marginTop: 8, paddingTop: 8 }}>
                            <div style={{ fontSize: 11, fontWeight: 600, color: T.textSecondary, marginBottom: 4 }}>Available to link:</div>
                            {unlinkable.map(d => (
                              <div key={d.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "4px 0", fontSize: 12, color: T.textSecondary }}>
                                <span>{d.type}{d.name ? `: ${d.name}` : ""} · <span style={{ fontFamily: FONT, fontWeight: 600 }}>{fmt(d.monthly)}/mo</span></span>
                                <button onClick={() => linkDebt(r, d, true)} style={{
                                  background: `${ACCENT}20`, border: "none", borderRadius: 6, padding: "3px 8px",
                                  fontSize: 10, color: ACCENT, cursor: "pointer", fontWeight: 700, fontFamily: FONT,
                                }}>Link</button>
                              </div>
                            ))}
                          </div>
                        );
                      })()}
                    </div>
                  </div>
                  <div style={{ display: "flex", justifyContent: "flex-end", alignItems: "center", gap: 10, flexWrap: "wrap", marginTop: 14, paddingTop: 10, borderTop: `1px solid ${T.separator}` }}>
                    {confirmRemoveId === r.id ? (<>
                      <span style={{ fontSize: 12.5, color: T.textSecondary, fontFamily: FONT }}>Remove {reoAddressLine(r) || "this property"}?</span>
                      <button onClick={() => { setConfirmRemoveId(null); setExpandedRowId(null); removeReo(r.id); }} style={{ background: T.red, color: "#fff", border: "none", borderRadius: 9999, padding: "6px 14px", fontSize: 12.5, fontWeight: 700, cursor: "pointer", fontFamily: FONT }}>Remove</button>
                      <button onClick={() => setConfirmRemoveId(null)} style={{ background: "none", color: T.textSecondary, border: `1px solid ${T.separator}`, borderRadius: 9999, padding: "5px 14px", fontSize: 12.5, fontWeight: 600, cursor: "pointer", fontFamily: FONT }}>Keep</button>
                    </>) : (
                      <button onClick={() => setConfirmRemoveId(r.id)} style={{ background: "none", border: "none", color: T.red, fontSize: 12.5, fontWeight: 600, cursor: "pointer", fontFamily: FONT, padding: "4px 2px" }}>Remove property</button>
                    )}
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
          <span>{fmt(totals.expenses)}</span>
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
                <span style={{ fontSize: 13, fontWeight: 600, color: T.textSecondary, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{reoAddressLine(r) || `Property ${i + 1}`}</span>
                <button onClick={() => removeReo(r.id)} style={{ background: "none", border: "none", color: T.red, fontSize: 13, cursor: "pointer", fontFamily: FONT, flexShrink: 0 }}>Remove</button>
              </div>
              {addressField(r, "Address")}
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                <Sel label="Type" value={r.propType || "Single Family"} onChange={v => updateReo(r.id, "propType", v)} options={propTypeOpts} sm />
                <Sel label="Occupancy" value={r.occupancy || "Invest."} onChange={v => updateReo(r.id, "occupancy", v)} options={occupOpts} sm />
                <Inp label="Value" value={r.value} onChange={v => updateReo(r.id, "value", v)} sm />
                {liensInput(r, c, c.hasLinked ? "Liens (linked)" : "Liens")}
                <Inp label="Purchase Price" value={r.purchasePrice || 0} onChange={v => updateReo(r.id, "purchasePrice", v)} sm />
                <Inp label="Gross rent" value={r.rentalIncome} onChange={v => updateReo(r.id, "rentalIncome", v)} sm />
              </div>
              <div style={{ margin: "10px 0 4px" }}>{detailCards(r, c, true)}</div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", paddingTop: 8, marginTop: 4, borderTop: `1px solid ${T.separator}`, fontSize: 13 }}>
                <span style={{ color: T.textSecondary }}>Net cash flow</span>
                <span style={{ fontWeight: 600, fontFamily: FONT, color: c.net >= 0 ? T.green : T.red }}>{fmt(c.net)}/mo</span>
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
    </TabCard>

    {/* ─── Planning to sell: picks the home being sold. The Seller Net sheet
        itself is its own section, right after REO on the Overview (and its own
        tab elsewhere). It used to be drawn here too, so it showed twice
        (Chris 2026-12-02). ─── */}
    {setHasSellProperty && (
      <Card>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 6, gap: 12 }}>
          <div>
            <span style={{ fontSize: 14, fontWeight: 600, color: T.text }}>Planning to sell a property?</span>
            <div style={{ fontSize: 11, color: T.textTertiary, marginTop: 2 }}>Pick which one to add its Seller Net sheet</div>
          </div>
        </div>
        <Sel label="" value={hasSellProperty ? (sellLinkedReoId || "__yes__") : ""} onChange={v => {
          if (v === "") {
            setHasSellProperty(false);
            setSellLinkedReoId && setSellLinkedReoId("");
          } else if (v === "__yes__") {
            setHasSellProperty(true);
            setSellLinkedReoId && setSellLinkedReoId("");
          } else {
            setHasSellProperty(true);
            setSellLinkedReoId && setSellLinkedReoId(v);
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
          ...reos.map((r, i) => ({ value: String(r.id), label: reoAddressLine(r) || `Property ${i + 1} (${fmt(r.value)})` })),
          { value: "__yes__", label: "Yes, I'll enter details manually" },
        ]} sm />
        {hasSellProperty && sellLinkedReoId && (() => {
          const reo = reos.find(r => String(r.id) === sellLinkedReoId);
          return reo ? (
            <div style={{ fontSize: 11, color: T.green, marginTop: 4, fontWeight: 500 }}>
              ✓ Seller Net sheet added. Linked to {reoAddressLine(reo) || "selected property"}
            </div>
          ) : null;
        })()}
        {hasSellProperty && !sellLinkedReoId && (
          <div style={{ fontSize: 11, color: T.green, marginTop: 4, fontWeight: 500 }}>
            ✓ Seller Net sheet added. Enter the sale there
          </div>
        )}
      </Card>
    )}

    {/* ─── BOTTOM SUMMARY — mirrors Assets / Debts / Income ─── */}
    {(() => {
      const equity = totals.value - totals.liens;
      // One card (Chris 2026-12-03): the DTI impact, then equity and cash flow
      // beside it. The sign says which side of DTI it lands on.
      return (<>
        <SummaryCard T={T} Card={Card} isDesktop={isDesktop}
          hero={{
            label: "REO DTI Impact",
            value: `${totals.dtiImpact >= 0 ? "+" : "−"}${fmt(Math.abs(totals.dtiImpact))}`,
            unit: "/mo",
            sub: totals.dtiImpact >= 0 ? "Net positive: adds to qualifying income" : "Net negative: adds to monthly debt obligations",
          }}
          panels={[
            { label: "Equity",
              rows: [["Total value", fmt(totals.value)], ["Total liens", fmt(totals.liens)]],
              total: { key: "Total equity", value: fmt(equity), tone: equity >= 0 ? "good" : "bad" } },
            { label: "Cash Flow",
              rows: [["Gross rent", `${fmt(totalRent)}/mo`], ["Total PITIA", `${fmt(totals.expenses)}/mo`]],
              total: { key: "Net cash flow", value: `${fmt(totals.net)}/mo`, tone: totals.net >= 0 ? "good" : "bad" } },
          ]} />
        <Note label="DTI · rental rule" color={T.blue}>
          An investment property, or a departing home you are renting out, counts 75% of its gross rent against its total PITIA. An investment property on the tax return can count its Schedule E income instead: open the property to work it out. A primary or second home counts its full PITIA as debt. HOA dues are always added on top of the mortgage payment.
        </Note>
      </>);
    })()}

    {GuidedNextButton && <GuidedNextButton />}
  </div>);
}
