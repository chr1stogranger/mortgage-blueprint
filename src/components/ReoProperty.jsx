// The REO row's detail panel (Chris 2026-12-07): what the property costs a
// month and how it counts in DTI.
//
//   Monthly payment   mortgage payment, then property tax and insurance, each
//                     with its own "in payment" switch (a payment can carry
//                     both, one or neither), then HOA dues, which are never in
//                     a mortgage payment. It ends on Total PITIA. With no loan
//                     on the property there is no payment to be in, so the two
//                     switches are gone and both are typed; "Free and clear"
//                     on the mortgage line says there is no loan.
//   How it counts     gross rent × 75% (or the Schedule E figure,
//                     ReoSchedE.jsx) less Total PITIA, ending on the figure
//                     that goes into DTI. A home with no rent offset says why.
//
// Every figure is `reoRow` (lib/reoDti.js): nothing is worked out here. The two
// bars share one scale, so the gap between them is the shortfall.
// CSS: "REO property panel" in index.css.
import React, { useEffect, useState } from "react";
import { FONT, MONO } from "../lib/fonts.js";
import { RENT_FACTOR } from "../lib/reoDti.js";
import { RentSource } from "./ReoSchedE.jsx";
import { commaEdit, groupDigits, restoreCaret } from "../lib/liveComma.js";

const HOA_COLOR = "#94A3B8";
const RENT_COLOR = "#10B981";

function useFilled() {
  const [on, setOn] = useState(false);
  useEffect(() => { const t = setTimeout(() => setOn(true), 60); return () => clearTimeout(t); }, []);
  return on;
}

const pctOf = (v, scale) => (scale > 0 ? `${Math.max(0, Math.min(100, (v / scale) * 100))}%` : "0%");

function Switch({ T, on, onChange, label, words = ["In payment", "Paid separately"] }) {
  return (
    <button type="button" role="switch" aria-checked={!!on} aria-label={label} className="bp-reo-sw"
      onClick={() => onChange(!on)}
      style={{ color: on ? T.green : T.textSecondary, background: on ? `${T.green}14` : T.inputBg, borderColor: on ? `${T.green}40` : T.separator }}>
      <i style={{ background: on ? T.green : T.textTertiary }} aria-hidden />
      {on ? words[0] : words[1]}
    </button>
  );
}

/** Per month | Per year: which figure is being typed. The row always stores the month. */
function Per({ T, per, onChange, what, short }) {
  const opt = (k, label) => (
    <button type="button" role="radio" aria-checked={per === k} onClick={() => onChange(k)}
      style={per === k ? { background: T.card, color: T.text, boxShadow: "0 1px 2px rgba(11,37,69,0.18)" } : { color: T.textTertiary }}>
      {label}
    </button>
  );
  return (
    <span className="bp-reo-per" role="radiogroup" aria-label={`${what} is typed per month or per year`} style={{ background: T.inputBg, borderColor: T.separator }}>
      {opt("mo", short ? "Monthly" : "Per month")}{opt("yr", short ? "Yearly" : "Per year")}
    </span>
  );
}

// Dollars and cents: two decimals, and only when there are cents.
const round2 = (v) => Math.round((Number(v) || 0) * 100) / 100;
const money = (v) => round2(v).toLocaleString("en-US", { maximumFractionDigits: 2 });

/** The yearly figure, typed beside the switch. It keeps what is typed while it has the cursor. */
function YearBox({ T, value, onChange, what, label = `${what} per year`, pre = "", post = "/yr", width }) {
  const [draft, setDraft] = useState(null);
  const shown = draft != null ? draft : (value ? money(value) : "");
  return (
    <span className="bp-reo-yr" style={{ ...(width ? { minWidth: width, maxWidth: width, boxSizing: "border-box" } : null), background: T.inputBg, borderColor: T.inputBorder || T.separator, color: T.textTertiary }}>
      {pre}$
      <input type="text" inputMode="decimal" aria-label={label} placeholder="0" value={shown}
        style={{ color: T.text, fontFamily: FONT }}
        onFocus={(e) => { setDraft(value ? groupDigits(String(round2(value))) : ""); const el = e.target; setTimeout(() => el.select(), 0); }}
        onChange={(e) => {
          const el = e.target, v = el.value;
          const t = v.replace(/[^0-9.]/g, "");
          // Commas while typing, caret kept after the same digit.
          const r = commaEdit(t, Math.min(v.slice(0, el.selectionStart ?? v.length).replace(/[^0-9.]/g, "").length, t.length));
          setDraft(r.text); restoreCaret(el, r.caret);
          onChange(parseFloat(t) || 0);
        }}
        onBlur={() => setDraft(null)} />
      {post}
    </span>
  );
}

/** One line of the payment: a dot, the name, an optional switch, the amount. */
function Line({ T, color, name, hint, tools, sw, children, narrow }) {
  return (
    <div className={`bp-reo-line${narrow ? " narrow" : ""}`} style={{ borderTop: `1px solid ${T.separator}`, padding: "6px 0" }}>
      <div style={{ display: "flex", alignItems: "center", minWidth: 0 }}>
        <span className="bp-reo-dot" style={{ background: color }} aria-hidden />
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: 13.5, fontWeight: 600, color: T.text, fontFamily: FONT }}>{name}</div>
          {hint && <div style={{ fontSize: 11, color: T.textTertiary, marginTop: 1 }}>{hint}</div>}
          {tools && !narrow && <div style={{ marginTop: 1 }}>{tools}</div>}
        </div>
      </div>
      {sw || (narrow ? null : <span />)}
      <div style={{ minWidth: 0 }}>{children}</div>
      {/* A phone has no room beside the name: the per month | per year pick and the yearly box get a line of their own. */}
      {tools && narrow && <div className="bp-reo-tools" style={sw ? undefined : { gridRow: 2 }}>{tools}</div>}
    </div>
  );
}

const cardStyle = (T) => ({ background: T.card, border: `1px solid ${T.cardBorder}`, boxShadow: "0 1px 2px rgba(11,37,69,0.04), 0 8px 24px -16px rgba(11,37,69,0.18)" });
const head = (T) => ({ fontFamily: MONO, color: T.textTertiary });

/**
 * @param c       reoRow(r, debts)
 * @param setPays (key: "tax" | "ins", on: boolean) => void
 * @param setFree (on) => void, or null while a debt is linked (it has a loan)
 * @param setPayment  (value) => void, or null when the payment comes from linked debts and can't be typed here
 */
export function ReoPayment({ T, r, c, fmt, Inp, updateReo, setPays, setFree, setPayment, scale, narrow }) {
  const filled = useFilled();
  const insColor = T.purple || "#8B7BF0";
  const inside = [c.taxIn && "taxes", c.insIn && "insurance"].filter(Boolean);
  const payHint = c.freeClear ? "No loan on this property" : c.noMortgage ? "Type it, or link the mortgage from Debts" : c.hasLinked
    ? `From the linked mortgage${inside.length ? `, with ${inside.join(" and ")}` : ""}`
    : inside.length ? `Principal and interest, with ${inside.join(" and ")}` : "Principal and interest only";
  const segs = [
    { v: c.pi, color: T.blue },
    { v: c.helocPmt, color: `${T.blue}99` },
    { v: c.tax, color: T.orange },
    { v: c.ins, color: insColor },
    { v: c.hoa, color: HOA_COLOR },
  ].filter((s) => s.v > 0);
  // Tax and insurance are often known by the year (the tax bill, the policy).
  // "Per year" opens a box for that figure beside the switch; the box on the
  // right is always the month, to the cent. The yearly figure typed is kept
  // (16,000 a year is 1,333.33 a month, and 1,333.33 × 12 is not 16,000);
  // typing the month sets the year from it.
  // Typing an amount says it is paid separately, so a payment or a mortgage
  // added later never swallows it.
  const amount = (field, perKey, yrKey, what, inKey) => {
    const apart = () => { if (r[inKey] == null) updateReo(r.id, inKey, false); };
    const yr = r[perKey] === "yr";
    const monthly = round2(r[field]);
    const yearly = r[yrKey] != null && r[yrKey] !== "" ? round2(r[yrKey]) : round2(monthly * 12);
    return {
      hint: (
        <span style={{ display: narrow ? "flex" : "inline-flex", alignItems: "center", gap: 7, flexWrap: "wrap", marginTop: narrow ? 0 : 3 }}>
          <Per T={T} per={yr ? "yr" : "mo"} onChange={(k) => updateReo(r.id, perKey, k)} what={what} short={narrow} />
          {yr && <YearBox T={T} value={yearly} what={what}
            onChange={(v) => { apart(); updateReo(r.id, yrKey, v); updateReo(r.id, field, round2(v / 12)); }} />}
        </span>
      ),
      box: <Inp value={monthly} sm
        onChange={(v) => { apart(); updateReo(r.id, field, v); updateReo(r.id, yrKey, round2((Number(v) || 0) * 12)); }} />,
    };
  };
  const taxAmt = amount("reoTax", "reoTaxPer", "reoTaxYr", "Property tax", "payIncludesTax");
  const insAmt = amount("reoIns", "reoInsPer", "reoInsYr", "Insurance", "payIncludesIns");
  const inPay = (
    <div className="bp-reo-in" style={{ color: T.green, borderColor: `${T.green}55`, background: `${T.green}0d` }}>In the payment</div>
  );
  return (
    <div className="bp-reo-card" style={cardStyle(T)}>
      <div style={{ padding: narrow ? "16px 14px 10px" : "16px 18px 10px" }}>
        <div className="bp-reo-h" style={{ ...head(T), marginBottom: 8 }}>Monthly payment</div>
        <div className={`bp-reo-line${narrow ? " narrow" : ""}`} style={{ padding: "4px 0 8px" }}>
          <div style={{ display: "flex", alignItems: "center", minWidth: 0 }}>
            <span className="bp-reo-dot" style={{ background: T.blue }} aria-hidden />
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 13.5, fontWeight: 600, color: T.text, fontFamily: FONT }}>Mortgage payment</div>
              <div style={{ fontSize: 11, color: T.textTertiary, marginTop: 1 }}>{payHint}</div>
            </div>
          </div>
          {setFree && (c.noMortgage || r.freeClear)
            ? <Switch T={T} on={c.freeClear} onChange={setFree} label="Free and clear: no loan on this property" words={["Free and clear", "Free and clear"]} />
            : (narrow ? null : <span />)}
          <div style={{ minWidth: 0 }}>
            {c.freeClear
              ? <div className="bp-reo-in" style={{ color: T.textSecondary, borderColor: T.separator, background: T.inputBg }}>No mortgage</div>
              : setPayment
              ? <Inp value={round2(c.hasLinked ? c.pi : r.payment)} onChange={setPayment} sm />
              : <Inp value={round2(c.pi)} onChange={() => {}} sm readOnly />}
          </div>
        </div>
        {c.helocLinked.length > 0 ? (
          <Line T={T} color={`${T.blue}99`} name="HELOC payment" hint="From the linked HELOC" narrow={narrow}>
            <Inp value={round2(c.helocPmt)} onChange={() => {}} sm readOnly />
          </Line>
        ) : (
          <Line T={T} color={`${T.blue}99`} name="HELOC payment" narrow={narrow}
            tools={<span style={{ display: "inline-flex", marginTop: narrow ? 0 : 3 }}>
              <YearBox T={T} value={r.helocBalance || 0} label="HELOC balance" pre="Balance " post="" width={narrow ? 176 : undefined} onChange={(v) => updateReo(r.id, "helocBalance", v)} />
            </span>}>
            <Inp value={round2(r.helocPayment)} onChange={(v) => updateReo(r.id, "helocPayment", v)} sm />
          </Line>
        )}
        <Line T={T} color={T.orange} name="Property tax" narrow={narrow} tools={c.taxIn ? null : taxAmt.hint}
          sw={c.noMortgage ? null : <Switch T={T} on={c.taxIn} onChange={(v) => setPays("tax", v)} label="Property tax is in the mortgage payment" />}>
          {c.taxIn ? inPay : taxAmt.box}
        </Line>
        <Line T={T} color={insColor} name="Insurance" narrow={narrow} tools={c.insIn ? null : insAmt.hint}
          sw={c.noMortgage ? null : <Switch T={T} on={c.insIn} onChange={(v) => setPays("ins", v)} label="Insurance is in the mortgage payment" />}>
          {c.insIn ? inPay : insAmt.box}
        </Line>
        <Line T={T} color={HOA_COLOR} name="HOA dues" hint="Never part of a mortgage payment" narrow={narrow}>
          <Inp value={round2(r.reoHoa)} onChange={(v) => updateReo(r.id, "reoHoa", v)} sm />
        </Line>
      </div>
      <div style={{ padding: "0 18px 12px" }}>
        <div className="bp-reo-bar" style={{ background: T.inputBg, "--reo-gap": T.card }} aria-hidden>
          {segs.map((s, i) => <span key={i} className="bp-reo-seg" style={{ background: s.color, width: filled ? pctOf(s.v, scale) : 0 }} />)}
        </div>
      </div>
      <div className="bp-reo-total" style={{ background: T.subFoot || T.inputBg, borderTop: `1px solid ${T.separator}` }}>
        <div>
          <div className="bp-reo-h" style={{ fontFamily: MONO, color: T.text }}>Total PITIA</div>
          <div style={{ fontSize: 11, color: T.textTertiary, marginTop: 3 }}>
            {c.missing.length ? <span style={{ color: T.orange, fontWeight: 600 }}>{`Add the ${c.missing.length === 2 ? "property tax and insurance" : c.missing[0] === "tax" ? "property tax" : "insurance"}`}</span>
              : c.noMortgage ? (c.helocPmt > 0 ? "HELOC, taxes, insurance and HOA" : "Taxes, insurance and HOA")
              : c.helocPmt > 0 ? "Mortgage, HELOC, taxes, insurance and HOA" : "Principal, interest, taxes, insurance and HOA"}
          </div>
        </div>
        <div style={{ fontSize: 26, fontWeight: 800, letterSpacing: "-0.02em", color: T.text, fontFamily: FONT, whiteSpace: "nowrap" }}>
          {fmt(c.expenses)}<span style={{ fontSize: 13, fontWeight: 600, color: T.textTertiary }}>/mo</span>
        </div>
      </div>
    </div>
  );
}

const LedgerRow = ({ T, op, name, hint, value, strong, tone }) => (
  <div style={{ display: "grid", gridTemplateColumns: "18px minmax(0,1fr) auto", alignItems: "baseline", gap: 6, padding: "9px 0", borderTop: op ? `1px solid ${T.separator}` : "none" }}>
    <span style={{ fontSize: 13, fontWeight: 700, color: T.textTertiary, fontFamily: FONT }}>{op || ""}</span>
    <div style={{ minWidth: 0 }}>
      <div style={{ fontSize: 13.5, fontWeight: strong ? 700 : 500, color: T.text }}>{name}</div>
      {hint && <div style={{ fontSize: 11, color: T.textTertiary, marginTop: 1 }}>{hint}</div>}
    </div>
    <span style={{ fontSize: strong ? 16 : 14, fontWeight: strong ? 800 : 600, fontFamily: FONT, color: tone || T.text, whiteSpace: "nowrap" }}>{value}</span>
  </div>
);

export function ReoCounts({ T, r, c, fmt, scale, updateReo }) {
  const filled = useFilled();
  const pct = Math.round(RENT_FACTOR * 100);
  const occ = String(r.occupancy || "Invest.");
  const sign = (v) => `${v >= 0 ? "+" : "−"}${fmt(Math.abs(v))}`;
  let body;
  if (c.isSubject) {
    body = (
      <div style={{ fontSize: 13, lineHeight: 1.55, color: T.textSecondary, padding: "6px 0 10px" }}>
        This is the property on the loan. Its new payment is the housing payment, so this row adds nothing more to DTI.
      </div>
    );
  } else if (c.netsRent && c.schedE.on) {
    const e = c.schedE, two = e.method === "2yr";
    body = (<>
      <LedgerRow T={T} name="Schedule E income" hint={two ? `${e.year - 1} and ${e.year} average, after add-backs` : `${e.year}, after add-backs, ÷ ${Math.round(e.years[0].months * 10) / 10} months`}
        value={`${c.rentCounted < 0 ? "−" : ""}${fmt(Math.abs(c.rentCounted))}`} strong tone={c.rentCounted < 0 ? T.orange : RENT_COLOR} />
      <LedgerRow T={T} op="−" name="Total PITIA" value={fmt(c.expenses)} />
      <div style={{ padding: "8px 0 12px" }}>
        <div className="bp-reo-bar" style={{ background: T.inputBg }} aria-hidden>
          <span className="bp-reo-seg" style={{ background: RENT_COLOR, width: filled ? pctOf(c.rentCounted, scale) : 0 }} />
        </div>
        <div style={{ fontSize: 10.5, color: T.textTertiary, marginTop: 5 }}>
          {c.rentCounted < 0 ? "The property ran at a loss on paper, so the loss is added to the payment." : "Income counted against the payment, on the same scale as the bar beside it."}
        </div>
      </div>
    </>);
  } else if (c.netsRent) {
    body = (<>
      <LedgerRow T={T} name="Gross rent" hint="The full monthly rent" value={fmt(c.rent)} />
      <LedgerRow T={T} op="×" name={`${pct}% counted`} hint={`The other ${100 - pct}% is held back for vacancy and upkeep`} value={fmt(c.rentCounted)} strong tone={RENT_COLOR} />
      <LedgerRow T={T} op="−" name="Total PITIA" value={fmt(c.expenses)} />
      <div style={{ padding: "8px 0 12px" }}>
        <div className="bp-reo-bar" style={{ background: T.inputBg, "--reo-gap": T.card, color: RENT_COLOR }} aria-hidden>
          <span className="bp-reo-seg" style={{ background: RENT_COLOR, width: filled ? pctOf(c.rentCounted, scale) : 0 }} />
          <span className="bp-reo-seg hatch" style={{ width: filled ? pctOf(c.rent - c.rentCounted, scale) : 0 }} />
        </div>
        <div style={{ fontSize: 10.5, color: T.textTertiary, marginTop: 5 }}>
          Rent counted against the payment, on the same scale as the bar beside it.
        </div>
      </div>
    </>);
  } else {
    const departing = occ === "Departing";
    body = (<>
      <LedgerRow T={T} name="Rent counted" hint={departing ? "Renting it out? Type the gross rent on the row and 75% of it counts" : `No rent offset on a ${occ.startsWith("Second") ? "second home" : "primary home"}`} value={fmt(0)} />
      <LedgerRow T={T} op="−" name="Total PITIA" hint="The full payment counts as debt" value={fmt(c.expenses)} />
      <div style={{ height: 8 }} />
    </>);
  }
  const good = c.dti >= 0;
  return (
    <div className="bp-reo-card" style={cardStyle(T)}>
      <div style={{ padding: "16px 18px 0" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "6px 10px", marginBottom: 4 }}>
          <div className="bp-reo-h" style={head(T)}>How it counts in DTI</div>
          <RentSource T={T} r={r} c={c} updateReo={updateReo} />
        </div>
        {body}
      </div>
      <div className="bp-reo-plate">
        <div style={{ minWidth: 0 }}>
          <div className="bp-reo-h" style={{ fontFamily: MONO, color: "rgba(255,255,255,0.78)", display: "flex", alignItems: "center" }}>
            <span className={`bp-reo-led ${good ? "good" : "debt"}`} aria-hidden />
            {c.isSubject ? "Counted with the new loan" : good ? "Adds to income" : "Counts as debt"}
          </div>
          <div style={{ fontSize: 11.5, color: "rgba(255,255,255,0.7)", marginTop: 5 }}>
            {c.isSubject ? "Nothing added here" : c.netsRent ? `${c.rentCounted < 0 ? "−" : ""}${fmt(Math.abs(c.rentCounted))} ${c.schedE.on ? "Schedule E" : "rent counted"} − ${fmt(c.expenses)} PITIA` : "Full PITIA, no rent offset"}
          </div>
        </div>
        <div style={{ whiteSpace: "nowrap", fontFamily: FONT }}>
          <b>{c.isSubject ? fmt(0) : sign(c.dti)}</b><span style={{ fontSize: 13, fontWeight: 600, opacity: 0.75 }}>/mo</span>
        </div>
      </div>
    </div>
  );
}

/** Small read-only facts under the two cards. */
export function ReoChips({ T, c, fmt }) {
  const chip = (label, value, tone) => (
    <span className="bp-reo-chip" style={{ background: T.card, border: `1px solid ${T.separator}`, color: T.textSecondary }}>
      {label} <b style={{ fontFamily: FONT, fontWeight: 700, color: tone || T.text }}>{value}</b>
    </span>
  );
  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
      {chip("Equity", fmt(c.equity), c.equity >= 0 ? T.green : T.red)}
      {chip("LTV", c.value > 0 ? `${c.ltv.toFixed(1)}%` : "--")}
      {chip("Cash flow", `${fmt(c.cashFlow)}/mo`, c.cashFlow >= 0 ? T.green : T.red)}
    </div>
  );
}
