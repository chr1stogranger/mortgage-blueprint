import { useState } from "react";
import TabCard from "../components/TabCard.jsx";
import { FONT, MONO } from "../lib/fonts.js";
import { useWidth } from "../lib/useWidth.js";
import { groupDigits, liveComma, restoreCaret } from "../lib/liveComma.js";
import { normalizeAio, aioSpan, aioMaxLtv, aioUpfrontMi, AIO_RULES, AIO_TRENDS, AIO_FREQS, AIO_COMP_TERMS } from "../lib/aio.js";

// ── All In One tab (Chris 2026-12-04) ──
// The comparison simulator for the All In One loan type: a first-lien home
// equity line with a checking account built in, against a traditional loan
// of the same size. It shows up when the loan type is All In One.
//
// Nothing here is a second copy of a Blueprint figure: the loan amount, home
// value and today's 30-year rate are the Blueprint's own, and every result
// comes from lib/aio.js through `view` (aioCompare). The only inputs are the
// scenario's `aio`: the household's deposits and spending, the line's margin
// and index, and the traditional loan to hold it against. The household
// figures start blank and nothing is simulated until deposits are typed in.
// Anyone who can edit the scenario types the household; only the loan officer
// sets the margin and index (`canPrice`).

const usd = (v) => (v == null || !isFinite(v) ? "—" : `${v < 0 ? "−" : ""}$${Math.round(Math.abs(v)).toLocaleString("en-US")}`);
const usdK = (v) => (v >= 999500 ? `$${parseFloat((v / 1e6).toFixed(2))}M` : `$${Math.round(v / 1000)}K`);
const pct3 = (v) => `${Number(v).toFixed(3)}%`;
const num = (text) => {
  const t = String(text).replace(/[$,%\s]/g, "");
  if (t === "") return null;
  const k = /k$/i.test(t) ? 1e3 : /m$/i.test(t) ? 1e6 : 1;
  const n = parseFloat(t.replace(/[km]$/i, "")) * k;
  return Number.isFinite(n) && n >= 0 ? n : null;
};

// Typed text stays in the field and goes up when the field is left, so a
// keystroke never re-renders the Blueprint. Module-level so a parent render
// never remounts a field mid-edit.
function NumField({ T, value, onSet, money, suffix, placeholder, aria, disabled }) {
  const [draft, setDraft] = useState(null);
  const shown = draft !== null ? draft : value == null ? "" : money ? Math.round(value).toLocaleString("en-US") : groupDigits(String(value));
  const commit = () => { if (draft === null) return; const n = num(draft); setDraft(null); if (n !== value) onSet(n); };
  return (
    <span style={{ display: "flex", alignItems: "center", gap: 4, width: "100%", boxSizing: "border-box", background: disabled ? T.subFoot : T.inputBg, border: `1px solid ${disabled ? "transparent" : T.inputBorder}`, borderRadius: 10, padding: "8px 11px", minHeight: 38 }}>
      {money && <span style={{ color: T.textTertiary }}>$</span>}
      <input inputMode="decimal" aria-label={aria} value={shown} placeholder={placeholder} disabled={disabled}
        onChange={(e) => { const r = liveComma(e); setDraft(r.text); restoreCaret(e.target, r.caret); }} onBlur={commit}
        onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); if (e.key === "Escape") { setDraft(null); e.currentTarget.blur(); } }}
        style={{ flex: 1, minWidth: 0, border: "none", outline: "none", background: "transparent", color: T.text, fontFamily: FONT, fontSize: 14, fontWeight: 600, padding: 0 }} />
      {suffix && <span style={{ color: T.textTertiary, fontSize: 13, whiteSpace: "nowrap" }}>{suffix}</span>}
    </span>
  );
}
function Pick({ T, value, options, onSet, aria, disabled }) {
  return (
    <select aria-label={aria} value={value} disabled={disabled} onChange={(e) => onSet(e.target.value)}
      style={{ width: "100%", boxSizing: "border-box", background: disabled ? T.subFoot : T.inputBg, border: `1px solid ${disabled ? "transparent" : T.inputBorder}`, borderRadius: 10, padding: "8px 9px", minHeight: 38, fontFamily: FONT, fontSize: 14, fontWeight: 600, color: T.text }}>
      {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
    </select>
  );
}
function Row({ T, label, hint, children, wide }) {
  return (
    <div style={{ display: "grid", gridTemplateColumns: wide ? "minmax(0,1fr) minmax(0,1fr)" : "minmax(0,1.15fr) minmax(0,1fr)", gap: 12, alignItems: "center", padding: "9px 16px", borderTop: `1px solid ${T.separator}` }}>
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: 13.5, fontWeight: 500, color: T.text }}>{label}</div>
        {hint ? <div style={{ fontSize: 11.5, color: T.textTertiary, lineHeight: 1.35, marginTop: 1 }}>{hint}</div> : null}
      </div>
      <div style={{ minWidth: 0 }}>{children}</div>
    </div>
  );
}
function Panel({ T, Card, title, tag, children }) {
  return (
    <TabCard T={T} title={title} chip={tag || null} style={{ background: T.card, borderRadius: 16, boxShadow: T.cardShadow, marginBottom: 12, overflow: "hidden" }}>
      {children}
    </TabCard>
  );
}

// Balance by year: the line, the traditional loan, and the credit limit.
function PaydownChart({ T, years, hasComp }) {
  const W = 640, H = 250, L = 46, R = 10, TOP = 12, B = 26;
  const max = Math.max(1, ...years.map((y) => Math.max(y.limit, y.aio, y.comp || 0)));
  const x = (y) => L + (W - L - R) * (y / 30);
  const yy = (v) => TOP + (H - TOP - B) * (1 - v / max);
  const path = (key) => years.filter((p) => p[key] != null).map((p, i) => `${i ? "L" : "M"}${x(p.year).toFixed(1)},${yy(p[key]).toFixed(1)}`).join(" ");
  const area = `${path("aio")} L${x(30)},${yy(0)} L${x(0)},${yy(0)} Z`;
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => max * t);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Balance by year: All In One, the traditional loan and the credit limit" style={{ width: "100%", height: "auto", display: "block" }}>
      {ticks.map((t) => (
        <g key={t}>
          <line x1={L} x2={W - R} y1={yy(t)} y2={yy(t)} stroke={T.separator} strokeWidth="1" />
          <text x={L - 6} y={yy(t) + 3.5} textAnchor="end" fontSize="10.5" fill={T.textTertiary} fontFamily={FONT}>{t === 0 ? "$0" : usdK(t)}</text>
        </g>
      ))}
      {[0, 5, 10, 15, 20, 25, 30].map((y) => (
        <text key={y} x={x(y)} y={H - 8} textAnchor={y === 30 ? "end" : y === 0 ? "start" : "middle"} fontSize="10.5" fill={T.textTertiary} fontFamily={FONT}>{y === 0 ? "Closing" : `Yr ${y}`}</text>
      ))}
      <path d={path("limit")} fill="none" stroke={T.textTertiary} strokeWidth="1.5" strokeDasharray="4 4" />
      {hasComp && <path d={path("comp")} fill="none" stroke={T.orange} strokeWidth="2.25" />}
      <path d={area} fill={T.blue} opacity="0.1" />
      <path d={path("aio")} fill="none" stroke={T.blue} strokeWidth="2.75" />
    </svg>
  );
}

export default function AioContent({
  T, isDesktop, aio, setAio, readOnly, canPrice = true, view,
  loanAmount = 0, homeValue = 0, investment = false, fico = 0, marketRate = 0, isRefi = false,
  Card, Sec, Note,
}) {
  const [ref, width] = useWidth();
  const [tableOpen, setTableOpen] = useState(false);
  const a = normalizeAio(aio);
  const ro = readOnly || !setAio;
  const set = (patch) => { if (!ro) setAio(patch); };
  const two = width >= 900;
  const v = view || {};
  const r = v.rate || { index: AIO_RULES.index, margin: a.margin, rate: 0, cap: 0, floor: 0, floored: false, indexIsDefault: true };
  const comp = v.comp || null;
  const sim = v.sim || null;
  const ltv = homeValue > 0 && loanAmount > 0 ? (loanAmount / homeValue) * 100 : null;
  const maxLtv = aioMaxLtv(investment, fico);
  const mi = ltv != null && ltv <= maxLtv + 0.005 ? aioUpfrontMi({ ltv, fico, line: loanAmount }) : null;
  const leftover = a.deposits ? a.deposits - (a.spending || 0) : null;
  const priceOff = ro || !canPrice;
  const col = { display: "flex", flexDirection: "column", minWidth: 0 };
  const small = { fontSize: 12, color: T.textTertiary, lineHeight: 1.45 };
  const asOf = new Date(`${AIO_RULES.indexAsOf}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

  // ── the household ──
  const household = (
    <Panel T={T} Card={Card} title="The household" tag="What goes through the account">
      <Row T={T} label="Deposited each month" hint="Take-home pay and any other income that lands in checking">
        <NumField T={T} money value={a.deposits} onSet={(n) => set({ deposits: n })} aria="Deposited each month" placeholder="Take-home pay" disabled={ro} />
      </Row>
      <Row T={T} label="Paid">
        <Pick T={T} value={a.depositFreq} options={AIO_FREQS.map((f) => [f, f])} onSet={(f) => set({ depositFreq: f })} aria="How often pay arrives" disabled={ro} />
      </Row>
      <Row T={T} label="Spent each month" hint="Everything paid out of the account: bills, taxes, insurance, living. Not the loan's interest.">
        <NumField T={T} money value={a.spending} onSet={(n) => set({ spending: n })} aria="Spent each month" placeholder="All spending" disabled={ro} />
      </Row>
      {leftover != null && (
        <div style={{ display: "flex", justifyContent: "space-between", gap: 8, padding: "10px 16px", borderTop: `1px solid ${T.separator}`, background: T.subFoot, fontSize: 13.5 }}>
          <span style={{ color: T.textSecondary }}>Left over each month</span>
          <span style={{ fontWeight: 700, color: leftover > 0 ? T.green : T.red }}>{usd(leftover)}</span>
        </div>
      )}
      <Row T={T} label="Savings moved in at closing" hint="Cash that would sit in a bank. It lowers the balance and stays available.">
        <NumField T={T} money value={a.savings} onSet={(n) => set({ savings: n })} aria="Savings moved in at closing" placeholder="Optional" disabled={ro} />
      </Row>
      <Row T={T} label="A one-time deposit" hint="A bonus, an inheritance, a home sale">
        <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1.5fr) minmax(0,1fr)", gap: 6 }}>
          <NumField T={T} money value={a.lumpIn} onSet={(n) => set({ lumpIn: n })} aria="One-time deposit amount" placeholder="Optional" disabled={ro} />
          <NumField T={T} value={a.lumpInMonth} onSet={(n) => set({ lumpInMonth: n })} aria="Month of the one-time deposit" placeholder="Month" suffix="mo" disabled={ro} />
        </div>
      </Row>
      <Row T={T} label="A one-time expense" hint="A remodel, a car, a down payment on the next home">
        <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1.5fr) minmax(0,1fr)", gap: 6 }}>
          <NumField T={T} money value={a.lumpOut} onSet={(n) => set({ lumpOut: n })} aria="One-time expense amount" placeholder="Optional" disabled={ro} />
          <NumField T={T} value={a.lumpOutMonth} onSet={(n) => set({ lumpOutMonth: n })} aria="Month of the one-time expense" placeholder="Month" suffix="mo" disabled={ro} />
        </div>
      </Row>
    </Panel>
  );

  // ── the line ──
  const line = (
    <Panel T={T} Card={Card} title="The line" tag="30-year · variable">
      <Row T={T} label={isRefi ? "New loan amount" : "Loan amount"} hint={`The credit limit. It holds for 10 years, then steps down 1/240th a month.${ltv != null ? ` ${ltv.toFixed(1)}% of the home's value.` : ""}`}>
        <NumField T={T} money value={loanAmount || null} onSet={() => {}} aria="Loan amount" disabled />
      </Row>
      <Row T={T} label={AIO_RULES.indexName} hint={r.indexIsDefault ? `${pct3(AIO_RULES.index)} as of ${asOf}. Type this month's figure to update it.` : "Typed in. Clear it to use the published figure."}>
        <NumField T={T} value={a.index} onSet={(n) => set({ index: n })} aria="Index" placeholder={AIO_RULES.index.toFixed(3)} suffix="%" disabled={priceOff} />
      </Row>
      <Row T={T} label="Margin" hint="Fixed for the life of the loan">
        <Pick T={T} value={String(a.margin)} options={[...new Set([...AIO_RULES.margins, a.margin])].sort((x, y) => y - x).map((m) => [String(m), `${m.toFixed(3)}%`])} onSet={(m) => set({ margin: Number(m) })} aria="Margin" disabled={priceOff} />
      </Row>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8, padding: "10px 16px", borderTop: `1px solid ${T.separator}`, background: T.subFoot }}>
        <span style={{ fontSize: 13.5, color: T.textSecondary }}>Starting rate{r.floored ? " (the floor)" : ""}</span>
        <span style={{ fontSize: 17, fontWeight: 700, color: T.text }}>{pct3(r.rate)}</span>
      </div>
      <div style={{ padding: "8px 16px 10px", ...small }}>
        Floor {pct3(r.floor)} · never above {pct3(r.cap)} (the starting rate + {AIO_RULES.capOver.toFixed(2)}%) · the index resets on the 1st of each month
      </div>
      <Row T={T} label="Where rates go from here" hint="An assumption for the simulation, not a forecast">
        <Pick T={T} value={a.trend} options={AIO_TRENDS} onSet={(t) => set({ trend: t })} aria="Rate trend" disabled={ro} />
      </Row>
    </Panel>
  );

  // ── the traditional loan ──
  const traditional = (
    <Panel T={T} Card={Card} title="The traditional loan beside it" tag="Fixed rate">
      <Row T={T} label="Rate" hint={a.compRate ? "Typed in. Clear it to use today's 30-year fixed." : marketRate > 0 ? `Today's 30-year fixed, ${marketRate.toFixed(3)}%` : "Type the rate to compare against"}>
        <NumField T={T} value={a.compRate} onSet={(n) => set({ compRate: n })} aria="Traditional loan rate" placeholder={marketRate > 0 ? marketRate.toFixed(3) : ""} suffix="%" disabled={ro} />
      </Row>
      <Row T={T} label="Term">
        <Pick T={T} value={String(a.compTerm)} options={AIO_COMP_TERMS.map((t) => [String(t), `${t}-year fixed`])} onSet={(t) => set({ compTerm: Number(t) })} aria="Traditional loan term" disabled={ro} />
      </Row>
      <Row T={T} label="Extra principal each month">
        <NumField T={T} money value={a.compExtra} onSet={(n) => set({ compExtra: n })} aria="Extra principal each month" placeholder="Optional" disabled={ro} />
      </Row>
    </Panel>
  );

  // ── results ──
  const ready = !!v.ready && !!sim;
  const paysOff = ready && v.paysOff;
  const bandStyle = { ...(T.band || {}), borderRadius: 18, padding: two ? "20px 24px" : "16px 16px", marginBottom: 14, color: "#fff" };
  const headline = !ready ? (
    <div style={bandStyle}>
      <div style={{ fontFamily: MONO, fontSize: 10, letterSpacing: "0.15em", textTransform: "uppercase", opacity: 0.8 }}>All In One</div>
      <div style={{ fontSize: two ? 22 : 18, fontWeight: 700, marginTop: 4 }}>{loanAmount > 0 ? "Type what the household deposits each month to run the comparison" : "Set the price and down payment first"}</div>
      <div style={{ fontSize: 13.5, opacity: 0.85, marginTop: 6, lineHeight: 1.45 }}>
        Every deposit lowers the balance the day it lands and stays available to spend. Interest is charged on each day's balance{loanAmount > 0 && r.rate > 0 ? `: about ${usd(v.monthlyInterest)} a month on the full ${usd(loanAmount)} at ${pct3(r.rate)}` : ""}.
      </div>
    </div>
  ) : (
    <div style={bandStyle}>
      <div style={{ fontFamily: MONO, fontSize: 10, letterSpacing: "0.15em", textTransform: "uppercase", opacity: 0.8 }}>All In One · {paysOff ? "paid off in" : "not paid off by the household's money"}</div>
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "baseline", gap: "4px 18px", marginTop: 4 }}>
        <span style={{ fontSize: two ? 36 : 28, fontWeight: 700, lineHeight: 1.1 }}>{paysOff ? aioSpan(v.payoffMonth) : "30 yr"}</span>
        {paysOff && comp && v.monthsSooner > 0 && <span style={{ fontSize: 15, fontWeight: 600, opacity: 0.92 }}>{aioSpan(v.monthsSooner)} sooner than the {a.compTerm}-year fixed</span>}
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "6px 26px", marginTop: 12, fontSize: 13.5 }}>
        <span><span style={{ opacity: 0.8 }}>Interest paid </span><b>{usd(sim.totalInterest)}</b></span>
        {comp && <span><span style={{ opacity: 0.8 }}>{v.interestSaved >= 0 ? "Less interest than the traditional loan " : "More interest than the traditional loan "}</span><b>{usd(Math.abs(v.interestSaved))}</b></span>}
        <span><span style={{ opacity: 0.8 }}>Interest in year one, a month </span><b>{usd(v.firstYearAvgInterest)}</b></span>
      </div>
    </div>
  );

  const cell = { padding: "9px 14px", borderTop: `1px solid ${T.separator}`, fontSize: 13.5 };
  const sideBySide = (
    <Card pad="0px" style={{ overflow: "hidden" }}>
      <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1.2fr) minmax(0,1fr) minmax(0,1fr)" }}>
        <div style={{ padding: "10px 14px", background: T.subHead, borderBottom: `1px solid ${T.subHeadBorder}` }} />
        <div style={{ padding: "10px 14px", background: T.subHead, borderBottom: `1px solid ${T.subHeadBorder}`, fontSize: 13, fontWeight: 700, color: T.blue, textAlign: "right" }}>All In One</div>
        <div style={{ padding: "10px 14px", background: T.subHead, borderBottom: `1px solid ${T.subHeadBorder}`, fontSize: 13, fontWeight: 700, color: T.orange, textAlign: "right" }}>{a.compTerm}-year fixed</div>
        {[
          ["Rate", `${pct3(r.rate)} variable`, comp ? `${v.compRate.toFixed(3)}% fixed` : "—"],
          ["Required payment", ready ? `${usd(v.firstYearAvgInterest)} interest` : `${usd(v.monthlyInterest)} interest`, comp ? `${usd(comp.payment)} P&I` : "—"],
          ["Paid off in", ready ? (paysOff ? aioSpan(v.payoffMonth) : "30 yr, by the limit") : "—", comp ? aioSpan(comp.payoffMonth) : "—"],
          ["Total interest", ready ? usd(sim.totalInterest) : "—", comp ? usd(comp.totalInterest) : "—"],
          ["Money available", "Any time, up to the limit", "Locked in the home"],
        ].map(([label, x, y]) => (
          <div key={label} style={{ display: "contents" }}>
            <div style={{ ...cell, color: T.textSecondary }}>{label}</div>
            <div style={{ ...cell, textAlign: "right", fontWeight: 600 }}>{x}</div>
            <div style={{ ...cell, textAlign: "right", fontWeight: 600 }}>{y}</div>
          </div>
        ))}
      </div>
      <div style={{ padding: "8px 14px 10px", borderTop: `1px solid ${T.separator}`, ...small }}>
        The All In One has no set principal payment: its interest is drafted from the line on the 21st, and what the household leaves in the account does the paying down.
      </div>
    </Card>
  );

  const chart = ready ? (
    <Card style={{ marginTop: 14 }}>
      <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "baseline", gap: 8, marginBottom: 8 }}>
        <span style={{ fontSize: 14, fontWeight: 700, color: T.text }}>Balance, year by year</span>
        <span style={{ display: "inline-flex", flexWrap: "wrap", gap: 14, fontSize: 12, color: T.textSecondary }}>
          <span><span style={{ display: "inline-block", width: 14, height: 3, background: T.blue, borderRadius: 2, verticalAlign: "middle", marginRight: 5 }} />All In One</span>
          {comp && <span><span style={{ display: "inline-block", width: 14, height: 3, background: T.orange, borderRadius: 2, verticalAlign: "middle", marginRight: 5 }} />{a.compTerm}-year fixed</span>}
          <span><span style={{ display: "inline-block", width: 14, borderTop: `2px dashed ${T.textTertiary}`, verticalAlign: "middle", marginRight: 5 }} />Credit limit</span>
        </span>
      </div>
      <PaydownChart T={T} years={v.years} hasComp={!!comp} />
      <button type="button" onClick={() => setTableOpen((o) => !o)} style={{ marginTop: 8, background: "none", border: "none", padding: 0, color: T.blue, fontFamily: FONT, fontSize: 13, fontWeight: 600, cursor: "pointer" }}>
        {tableOpen ? "Hide the table" : "Show the table"}
      </button>
      {tableOpen && (
        <div style={{ marginTop: 8, overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12.5, fontFamily: FONT }}>
            <thead>
              <tr>{["Year", "All In One balance", "Credit limit", "Available", comp ? `${a.compTerm}-year fixed balance` : null].filter(Boolean).map((h, i) => (
                <th key={h} style={{ textAlign: i ? "right" : "left", padding: "6px 8px", fontFamily: MONO, fontSize: 9.5, letterSpacing: "0.1em", textTransform: "uppercase", color: T.textTertiary, fontWeight: 500, borderBottom: `1px solid ${T.separator}` }}>{h}</th>
              ))}</tr>
            </thead>
            <tbody>
              {v.years.filter((y) => y.year > 0 && (y.aio > 0 || (y.comp || 0) > 0 || y.year === 1 || v.years[y.year - 1].aio > 0 || (v.years[y.year - 1].comp || 0) > 0)).map((y) => (
                <tr key={y.year}>
                  <td style={{ padding: "5px 8px", borderBottom: `1px solid ${T.separator}` }}>{y.year}</td>
                  <td style={{ padding: "5px 8px", borderBottom: `1px solid ${T.separator}`, textAlign: "right", fontWeight: 600 }}>{usd(y.aio)}</td>
                  <td style={{ padding: "5px 8px", borderBottom: `1px solid ${T.separator}`, textAlign: "right" }}>{usd(y.limit)}</td>
                  <td style={{ padding: "5px 8px", borderBottom: `1px solid ${T.separator}`, textAlign: "right", color: T.green }}>{usd(Math.max(0, y.limit - y.aio))}</td>
                  {comp && <td style={{ padding: "5px 8px", borderBottom: `1px solid ${T.separator}`, textAlign: "right" }}>{usd(y.comp)}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  ) : null;

  const notes = (<>
    {fico > 0 && fico < AIO_RULES.minFico && (
      <Note label="Credit · check" color={T.orange} title={`Credit score under ${AIO_RULES.minFico}`}>
        The All In One starts at a {AIO_RULES.minFico} score. The score on this Blueprint is {fico}.
      </Note>
    )}
    {ltv != null && ltv > maxLtv + 0.005 && (
      <Note label="Loan to value · over" color={T.orange} title={`Over ${maxLtv}% of the home's value`}>
        {investment
          ? `The All In One goes to ${maxLtv}% on an investment property.`
          : maxLtv < AIO_RULES.maxLtvHigh
            ? `The All In One goes to ${maxLtv}% on a primary home, and to ${AIO_RULES.maxLtvHigh}% with a ${AIO_RULES.highLtvFico} score.`
            : `The All In One goes to ${maxLtv}% on a primary home.`} This loan is {ltv.toFixed(1)}%.
      </Note>
    )}
    {mi && (
      <Note label="Mortgage insurance" color={T.blue} title="One-time mortgage insurance above 80%">
        About {usd(mi.amount)} at closing ({mi.pct.toFixed(2)}% of the line), paid once. There is no monthly mortgage insurance. It is not in Cash to Close yet: add it under Costs.
      </Note>
    )}
    {loanAmount > AIO_RULES.maxLine ? (
      <Note label="Line size · over" color={T.orange} title={`Over the ${usdK(AIO_RULES.maxLine)} maximum line`}>
        The All In One stops at {usdK(AIO_RULES.maxLine)}. This line is {usd(loanAmount)}.
      </Note>
    ) : loanAmount > AIO_RULES.exceptionLine ? (
      <Note label="Line size · exception" color={T.orange} title={`A line over ${usdK(AIO_RULES.exceptionLine)} needs an exception`}>
        Lines from {usdK(AIO_RULES.exceptionLine)} to {usdK(AIO_RULES.maxLine)} are approved case by case.
      </Note>
    ) : null}
    {ready && !paysOff && (
      <Note label="Cash flow · check" color={T.orange} title="The household spends what it brings in">
        {leftover <= 0
          ? "With nothing left over each month the balance does not come down on its own."
          : `${usd(leftover)} a month left over does not cover the interest (about ${usd(v.monthlyInterest)} a month at the start).`}
        {sim.forcedMonth ? ` The balance reaches the limit in month ${sim.forcedMonth}, and from year 10 the limit steps down: ${usd(sim.forcedTotal)} would have to be paid in from elsewhere.` : ""}
      </Note>
    )}
    {ready && paysOff && v.same && (
      <Note label="Comparison · fixed loan" color={T.blue} title={`The same ${usd(leftover)} a month on the ${a.compTerm}-year fixed`}>
        Paid toward the traditional loan instead (its payment, the rest as extra principal), it is paid off in {aioSpan(v.same.payoffMonth)} with {usd(v.same.totalInterest)} of interest.
        {" "}That money goes into the home and stays there. In the All In One it stays available, and {a.savings ? `the ${usd(a.savings)} of savings works against the balance too` : "savings parked in the line work against the balance too"}.
      </Note>
    )}
    <div style={{ ...small, marginTop: 10 }}>
      An estimate for comparing the two loans, not a commitment to lend. The All In One rate changes monthly with the index; the simulation uses the rate path picked above and assumes deposits and spending stay level. Texas homesteads have their own terms, which are not modeled here.
    </div>
  </>);

  return (
    <div ref={ref} style={{ fontFamily: FONT, color: T.text }}>
      <Sec hero title="All In One">
        {headline}
        <div style={{ display: "grid", gridTemplateColumns: two ? "minmax(0,1fr) minmax(0,1.15fr)" : "minmax(0,1fr)", gap: 14, alignItems: "start" }}>
          <div style={col}>{household}{line}{traditional}</div>
          <div style={col}>{sideBySide}{chart}{notes}</div>
        </div>
        {!isDesktop && <div style={{ height: 8 }} />}
      </Sec>
    </div>
  );
}
