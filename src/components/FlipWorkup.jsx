import { useState } from "react";
import { FONT, MONO } from "../lib/fonts.js";
import { groupDigits, liveComma, restoreCaret } from "../lib/liveComma.js";
import { normalizeFlip, defaultArvPct } from "../lib/flip.js";

// ── Fix & Flip workup (Chris 2026-12-03) ──
// The deal, how big the loan can be, what the investor needs in the bank and
// what's left if it sells at the after-repair value. Every figure comes from
// lib/flip.js through calc.flip, the same numbers the payment, the Loan Amount
// box and the Leverage pillar use. The only inputs are the scenario's `flip`
// (rehab, ARV, as-is value, the limit percents, reserve and selling costs);
// the price, rate and closing costs are the Blueprint's own.
//
// One component, two homes: the Side Notes card (desktop) and the Overview
// section where Side Notes isn't (phones, the Ops side panel). A borrower
// reads it; the loan officer edits.

const labelOf = (T) => ({ fontFamily: MONO, fontSize: 9.5, letterSpacing: "0.12em", color: T.textTertiary, textTransform: "uppercase" });
const usd = (v) => (v == null || !isFinite(v) ? "" : `$${Math.round(v).toLocaleString("en-US")}`);
const usdK = (v) => (v >= 999500 ? `$${parseFloat((v / 1e6).toFixed(2))}M` : `$${Math.round(v / 1000)}K`);
const pct0 = (r) => `${Math.round(r * 100)}%`;
const num = (text) => {
  const t = String(text).replace(/[$,\s]/g, "");
  if (t === "") return null;
  const k = /k$/i.test(t) ? 1e3 : /m$/i.test(t) ? 1e6 : 1;
  const n = parseFloat(t.replace(/[km]$/i, "")) * k;
  return Number.isFinite(n) && n >= 0 ? n : null;
};

// The text being typed lives here and goes up when the field is left, so a
// keystroke never re-renders the Blueprint.
function Field({ T, value, onSet, money, width, placeholder, aria, readOnly, suffix = "%" }) {
  const [draft, setDraft] = useState(null);
  const shown = draft !== null ? draft : value == null ? "" : money ? Math.round(value).toLocaleString("en-US") : groupDigits(String(value));
  const commit = () => { if (draft === null) return; const n = num(draft); setDraft(null); if (n !== value) onSet(n); };
  if (readOnly) return <span style={{ fontWeight: 700, color: value == null ? T.textTertiary : T.text }}>{value == null ? "Not set" : money ? usd(value) : value}</span>;
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 3, background: T.inputBg, border: `1px solid ${T.inputBorder}`, borderRadius: 8, padding: "2px 8px", boxSizing: "border-box" }}>
      {money && <span style={{ color: T.textTertiary, fontSize: 12 }}>$</span>}
      <input inputMode="decimal" aria-label={aria} value={shown} placeholder={placeholder}
        onChange={(e) => { const r = liveComma(e); setDraft(r.text); restoreCaret(e.target, r.caret); }} onBlur={commit}
        onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); if (e.key === "Escape") { setDraft(null); e.currentTarget.blur(); } }}
        style={{ width: width || (money ? 92 : 30), border: "none", outline: "none", background: "transparent", color: T.text, fontFamily: FONT, fontSize: 13, fontWeight: 600, textAlign: "right", padding: 0 }} />
      {!money && suffix && <span style={{ color: T.textTertiary, fontSize: 12 }}>{suffix}</span>}
    </span>
  );
}

export default function FlipWorkup({ T, flipCalc, flip, setFlip, readOnly, price, rate, cashToClose, assetsOnFile, propertyState }) {
  const f = normalizeFlip(flip);
  const s = flipCalc?.sizing || null;
  const cash = flipCalc?.cash || null;
  const exit = flipCalc?.exit || null;
  const interest = flipCalc?.interest || null;
  const set = readOnly || !setFlip ? null : (patch) => setFlip(patch);
  const line = `1px solid ${T.separator}`;
  const row = { display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, padding: "6px 14px", minHeight: 32, boxSizing: "border-box", borderBottom: line };
  const lab = { color: T.textSecondary, minWidth: 0 };
  const val = { fontWeight: 600, color: T.text, whiteSpace: "nowrap" };
  const group = (t, right) => (
    <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 8, padding: "10px 14px 4px", borderBottom: line }}>
      <span style={{ ...labelOf(T), color: T.subHeadText }}>{t}</span>
      {right ? <span style={{ fontSize: 11.5, color: T.textTertiary }}>{right}</span> : null}
    </div>
  );
  const pctField = (key, aria, fallback) => (
    <Field T={T} value={f[key] ?? fallback} onSet={(n) => set({ [key]: n })} aria={aria} readOnly={!set} />
  );
  const arvPct = f.arvPct ?? defaultArvPct(propertyState);

  return (
    <div style={{ fontFamily: FONT, fontSize: 13, lineHeight: 1.4, color: T.text }}>
      {group("The deal")}
      <div style={row}><span style={lab}>{s && s.refi ? "As-is value" : "Purchase price"}</span><span style={val}>{price > 0 ? usd(price) : "Not set"}</span></div>
      <div style={row}><span style={lab}>Rehab budget</span><Field T={T} money value={f.rehab} onSet={(n) => set({ rehab: n })} aria="Rehab budget" readOnly={!set} /></div>
      <div style={row}><span style={lab}>After-repair value <span style={{ color: T.textTertiary, fontSize: 12 }}>ARV</span></span><Field T={T} money value={f.arv} onSet={(n) => set({ arv: n })} aria="After-repair value" readOnly={!set} /></div>
      {(set || f.asIs > 0) && (
        <div style={row}><span style={lab}>As-is value <span style={{ color: T.textTertiary, fontSize: 12 }}>if under price</span></span><Field T={T} money value={f.asIs} onSet={(n) => set({ asIs: n })} placeholder={price > 0 ? Math.round(price).toLocaleString("en-US") : ""} aria="As-is value" readOnly={!set} /></div>
      )}
      <div style={row}><span style={lab}>Rate · term</span><span style={val}>{`${Number(rate || 0).toFixed(3).replace(/0$/, "")}% · ${f.months} mo`}<span style={{ color: T.textTertiary, fontWeight: 500 }}> interest-only</span></span></div>

      {group("Max loan: the lowest of", s ? null : "needs rehab + ARV")}
      {[
        { key: "ltc", name: <>{pctField("ltcPct", "Percent of cost")} of cost <span style={{ color: T.textTertiary, fontSize: 12 }}>{s ? usdK(s.cost) : "price + rehab"}</span></> },
        { key: "arv", name: <>{pctField("arvPct", "Percent of ARV", arvPct)} of ARV{s && s.judicial && f.arvPct == null ? <span style={{ color: T.textTertiary, fontSize: 12 }}> court foreclosure state</span> : null}</> },
        { key: "asis", name: <>{pctField("asIsPct", "Percent of as-is")} as-is + rehab</> },
      ].map((t) => {
        const test = s ? s.tests.find((x) => x.key === t.key) : null;
        const bind = s && s.binding === t.key;
        const top = s ? Math.max(...s.tests.map((x) => x.max)) : 1;
        return (
          <div key={t.key} style={{ padding: "6px 14px", borderBottom: line }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
              <span style={{ ...lab, display: "inline-flex", alignItems: "center", gap: 5, flexWrap: "wrap" }}>{t.name}</span>
              <span style={{ ...val, fontWeight: bind ? 800 : 600, color: bind ? T.blue : T.text }}>{test ? usd(test.max) : "—"}</span>
            </div>
            {test && (
              <span aria-hidden="true" style={{ display: "block", height: 6, borderRadius: 3, background: T.ringTrack, overflow: "hidden", marginTop: 5 }}>
                <span style={{ display: "block", height: 6, borderRadius: 3, width: `${Math.max(2, Math.round((test.max / top) * 100))}%`, background: bind ? T.blue : T.textTertiary, opacity: bind ? 1 : 0.45 }} />
              </span>
            )}
          </div>
        );
      })}
      {s && (
        <div style={{ padding: "9px 14px", background: T.subFoot, borderBottom: line }}>
          <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 10 }}>
            <span style={{ fontWeight: 700 }}>Loan</span>
            <span style={{ fontSize: 17, fontWeight: 800, color: T.sumNum || T.text }}>{usd(s.loan)}</span>
          </div>
          <div style={{ fontSize: 12, color: T.textSecondary, marginTop: 2 }}>
            {`${pct0(s.ltc)} of cost · ${pct0(s.arvLtv)} of ARV · ${pct0(s.asIsLtv)} as-is at closing`}
          </div>
          <div aria-hidden="true" style={{ display: "flex", height: 8, borderRadius: 4, overflow: "hidden", marginTop: 7 }}>
            <span style={{ flex: s.advance, background: T.blue }} />
            <span style={{ flex: s.holdback, background: T.green, opacity: 0.85 }} />
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 8, fontSize: 12, marginTop: 4 }}>
            <span><strong>{usdK(s.advance)}</strong> <span style={{ color: T.textSecondary }}>at closing</span></span>
            <span><strong>{usdK(s.holdback)}</strong> <span style={{ color: T.textSecondary }}>in rehab draws</span></span>
          </div>
          {!s.refi && (set || s.asked) && (
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, marginTop: 8 }}>
              <span style={{ fontSize: 12, color: s.overMax ? T.red : T.textSecondary }}>{s.overMax ? "Asked for more than the max" : "Smaller loan, if asked"}</span>
              <Field T={T} money value={f.loanReq} onSet={(n) => set({ loanReq: n || null, downReq: null })} placeholder={Math.round(s.max).toLocaleString("en-US")} aria="Loan asked for" readOnly={!set} />
            </div>
          )}
        </div>
      )}

      {s && cash && (<>
        {group("Cash the investor needs")}
        {s.refi
          ? <div style={row}><span style={lab}>{cashToClose < 0 ? "Cash back at closing" : "Cash to close"}</span><span style={val}>{usd(Math.abs(cashToClose))}</span></div>
          : (<>
            <div style={row}><span style={lab}>Down payment</span><span style={val}>{usd(s.down)}</span></div>
            <div style={row}><span style={lab}>{s.irHeld > 0 ? "Closing costs, prepaids, interest reserve" : "Closing costs and prepaids"}</span><span style={val}>{usd(Math.max(0, cashToClose - s.down))}</span></div>
          </>)}
        {cash.ownRehab > 0 && <div style={row}><span style={lab}>Rehab the lender doesn't fund</span><span style={val}>{usd(cash.ownRehab)}</span></div>}
        <div style={row}><span style={{ ...lab, display: "inline-flex", alignItems: "center", gap: 5 }}><Field T={T} value={f.reserveMonths} suffix="" width={22} onSet={(n) => set({ reserveMonths: n })} aria="Months of interest in reserve" readOnly={!set} />months of interest</span><span style={val}>{usd(cash.reserve)}</span></div>
        <div style={row}><span style={{ ...lab, display: "inline-flex", alignItems: "center", gap: 5 }}>{pctField("contingencyPct", "Rehab contingency percent")} rehab contingency</span><span style={val}>{usd(cash.contingency)}</span></div>
        <div style={{ ...row, background: T.subFoot, fontWeight: 700 }}><span>Total assets needed</span><span style={{ fontWeight: 800, color: T.sumNum || T.text }}>{usd(cash.total)}</span></div>
        {assetsOnFile > 0 && (
          <div style={{ ...row, fontSize: 12.5 }}>
            <span style={lab}>Assets on file</span>
            <span style={{ ...val, color: assetsOnFile >= cash.total ? T.green : T.red }}>
              {usd(assetsOnFile)}{assetsOnFile >= cash.total ? "" : ` · short ${usd(cash.total - assetsOnFile)}`}
            </span>
          </div>
        )}
      </>)}

      {s && exit && interest && (<>
        {group(`If it sells at the ARV in ${exit.hold} months`)}
        <div style={row}><span style={lab}>Sale price</span><span style={val}>{usd(exit.sale)}</span></div>
        <div style={row}><span style={{ ...lab, display: "inline-flex", alignItems: "center", gap: 5 }}>{pctField("agentPct", "Agent fees percent")} agent fees</span><span style={val}>{`−${usd(exit.agent)}`}</span></div>
        <div style={row}><span style={{ ...lab, display: "inline-flex", alignItems: "center", gap: 5 }}>{pctField("closePct", "Seller closing costs percent")} seller closing</span><span style={val}>{`−${usd(exit.closing)}`}</span></div>
        <div style={row}><span style={lab}>Loan payoff</span><span style={val}>{`−${usd(exit.payoff)}`}</span></div>
        <div style={row}><span style={lab}>{`Interest, ${exit.hold} months`}</span><span style={val}>{`−${usd(exit.interest)}`}</span></div>
        {exit.holding > 0 && <div style={row}><span style={lab}>{`Holding costs, ${exit.hold} months`}</span><span style={val}>{`−${usd(exit.holding)}`}</span></div>}
        <div style={row}><span style={lab}>{s.refi ? "Cash in the house" : "Cash put in"}</span><span style={val}>{`−${usd(exit.cashIn)}`}</span></div>
        <div style={{ ...row, background: T.subFoot, borderBottom: "none" }}>
          <span style={{ fontWeight: 700 }}>Profit{exit.returnOnCash != null ? <span style={{ fontWeight: 500, color: T.textSecondary }}>{` · ${pct0(exit.returnOnCash)} on cash`}</span> : null}</span>
          <span style={{ fontWeight: 800, fontSize: 15, color: exit.profit >= 0 ? (T.sumGood || T.green) : T.red }}>{exit.profit < 0 ? `−${usd(-exit.profit)}` : usd(exit.profit)}</span>
        </div>
      </>)}

      <div style={{ padding: "8px 14px", fontSize: 12, color: T.textSecondary, borderTop: line }}>
        {s && interest
          ? `Interest-only ${usd(interest.monthly)}/mo on the whole loan from closing. Limits are common market terms until a lender's are typed in.`
          : "A fix-and-flip loan is sized on the deal, not on income. Enter the rehab budget and after-repair value to size it."}
      </div>
    </div>
  );
}
