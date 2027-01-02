// The tax return calculator under a self-employed pay row (Chris 2027-01-01):
// Schedule C, 1065, 1120-S or 1120, whichever the row is. His sheet's lines,
// two tax years side by side, then what they come to. The same look as the
// Schedule E calculator on REO (CSS "Schedule E" in index.css, `.bp-se`), and
// like it nothing is worked out here: every figure is `bizOf`
// (lib/bizIncome.js), the one the DTI total reads.
import React, { useState } from "react";
import { FONT, MONO } from "../lib/fonts.js";
import { latestTaxYear } from "../lib/schedE.js";
import { incomeRowMonthly, incomeRowHasValue } from "../lib/finance.js";
import { bizOf, LIQ_LINES } from "../lib/bizIncome.js";
import { commaEdit, groupDigits, restoreCaret } from "../lib/liveComma.js";
import Pennies from "./Pennies.jsx";

const signed = (v, fmt) => `${v < -0.004 ? "−" : ""}${fmt(Math.abs(v))}`;
const blank = (v) => v === null || v === undefined || v === "";

/** Keeps a blank line blank (null), so an empty box is never read as $0. `neg` lines take a minus. */
function Box({ T, value, onChange, label, unit = "$", neg, max, placeholder = "0" }) {
  const [draft, setDraft] = useState(null);
  const shown = draft != null ? draft : blank(value) ? "" : `${value < 0 ? "-" : ""}${groupDigits(String(Math.abs(value)))}`;
  return (
    <label className="bp-se-box" style={{ background: T.inputBg, borderColor: T.inputBorder || T.separator, color: T.textTertiary }}>
      {unit === "$" ? "$" : null}
      <input type="text" inputMode={neg ? "text" : "decimal"} aria-label={label} placeholder={placeholder} value={shown} style={{ color: value < 0 ? T.orange : T.text, fontFamily: FONT }}
        onFocus={(e) => { setDraft(shown); const el = e.target; setTimeout(() => el.select(), 0); }}
        onChange={(e) => {
          const el = e.target, v = el.value;
          // A return prints a loss as (1,234): read the bracket as the minus.
          const minus = neg && /^\s*[-−(]/.test(v) ? "-" : "";
          const t = v.replace(/[^0-9.]/g, "").replace(/(\..*)\./g, "$1");
          const c = commaEdit(t, Math.min(v.slice(0, el.selectionStart ?? v.length).replace(/[^0-9.]/g, "").length, t.length));
          setDraft(minus + c.text); restoreCaret(el, c.caret + minus.length);
          const n = parseFloat(t);
          onChange(Number.isNaN(n) ? null : Math.min(max ?? Infinity, n) * (minus ? -1 : 1));
        }}
        onBlur={() => setDraft(null)} />
      {unit === "%" ? "%" : null}
    </label>
  );
}

export default function BizIncome({ T, inc, updateIncome, fmt, fmt2, ACCENT, isDesktop, override, Note }) {
  const b = bizOf(inc);
  const f = b.form, s = inc.biz || {};
  const names = [b.year, b.year - 1];
  const [a, p] = b.years;
  const save = (patch) => updateIncome(inc.id, "biz", { year: b.year, ...s, ...patch });
  const setIn = (list, i, k, v) => {
    const next = [{ ...(s[list]?.[0] || {}) }, { ...(s[list]?.[1] || {}) }];
    next[i][k] = v;
    save({ [list]: next });
  };
  const newest = latestTaxYear();
  const yearOpts = [...new Set([newest + 1, newest, newest - 1, newest - 2, b.year])].sort((x, y) => y - x);
  const k1 = f.kind === "k1";

  const row = (key, name, hint, cells, cls = "") => (
    <div key={key} className={`bp-se-row ${cls}`} style={{ borderColor: T.separator }}>
      <div className="bp-se-name" style={{ minWidth: 0 }}>
        <div style={{ fontSize: 13, fontWeight: 600, color: T.text }}>{name}</div>
        {hint && <div style={{ fontSize: 10.5, color: T.textTertiary }}>{hint}</div>}
      </div>
      {cells}
    </div>
  );
  const head = (text) => <div key={text} className="bp-reo-h" style={{ fontFamily: MONO, color: T.textTertiary, padding: "12px 0 4px" }}>{text}</div>;
  const line = ([k, name, hint, flag]) => row(k, name, hint, [0, 1].map((i) => (
    <Box key={i} T={T} unit={flag === "miles" ? "mi" : "$"} neg={flag === "neg"} value={s.years?.[i]?.[k]} onChange={(v) => setIn("years", i, k, v)} label={`${name}, ${names[i]}`} />)));
  const figure = (key, name, hint, get, strong) => row(key, name, hint, b.years.map((y, i) => {
    const v = y.ready ? get(y) : null;
    return (
      <span key={i} style={{ textAlign: "right", paddingRight: 10, fontSize: strong ? 15 : 13, fontWeight: strong ? 800 : 600, color: v === null ? T.textTertiary : v < 0 && strong ? T.orange : T.text, whiteSpace: "nowrap" }}>
        {v === null ? "--" : signed(v, fmt)}
      </span>
    );
  }), "fig");
  const pick = (key, { on, off, name, why, value, onPick, strike }) => (
    <button key={key} type="button" role="radio" aria-checked={on} disabled={off} onClick={onPick} className="bp-se-pick"
      style={{ background: on ? `${ACCENT}12` : T.card, borderColor: on ? ACCENT : T.separator, color: T.text }}>
      <i style={{ borderColor: on ? ACCENT : T.textTertiary, background: on ? ACCENT : "transparent", boxShadow: `inset 0 0 0 3px ${T.card}` }} aria-hidden />
      <span style={{ minWidth: 0, textAlign: "left" }}>
        <span style={{ display: "block", fontSize: 13, fontWeight: 700 }}>{name}</span>
        <span style={{ display: "block", fontSize: 11, color: T.textTertiary }}>{why}</span>
      </span>
      <b style={{ marginLeft: "auto", fontSize: 15, whiteSpace: "nowrap", textDecoration: strike ? "line-through" : "none", color: off || value == null ? T.textTertiary : T.text }}>
        {value == null ? "--" : signed(value, fmt)}
      </b>
    </button>
  );

  const dist = b.basis === "dist";
  const yearTotal = (y) => (dist ? y.distributed : y.ordinary);
  const typedTotals = !b.on && incomeRowHasValue(inc);
  const problems = b.years.map((y, i) => y.problem && (
    y.problem === "own" ? `${names[i]}: type the ownership percent before this year can count.`
      : `${names[i]}: type the income at the top before this year can count.`)).filter(Boolean);
  const used = b.method === "2Y+" ? [0, 1] : [0];
  const lowOwn = b.years.some((y) => y.own !== null && y.own < 25);
  const overPaid = dist && used.some((i) => b.years[i].distributed > b.years[i].ordinary + 0.5);
  const corp = f.kind === "corp";
  const noRate = b.years.some((y, i) => y.mileRate === null && !blank(s.years?.[i]?.miles));
  const liq = LIQ_LINES(inc.payType);
  const liqRow = ([k, name, hint]) => row(k, name, hint, [0, 1].map((i) => (
    <Box key={i} T={T} value={s.liq?.[i]?.[k] ?? (k === "notes" ? s.years?.[i]?.notes : null)} onChange={(v) => setIn("liq", i, k, v)} label={`${name}, liquidity, ${names[i]}`} />)));
  const ratioText = (l) => (!l.entered ? "--" : l.ratio === null ? "No debts" : l.ratio.toFixed(2));
  const sum = used.map((i) => signed(yearTotal(b.years[i]), fmt2));
  const note = (key, label, color, text) => <div key={key} style={{ marginTop: 10 }}>{Note ? <Note label={label} color={color} style={{ marginBottom: 0 }}>{text}</Note> : text}</div>;

  return (
    <div className="bp-se-wrap" style={{ borderTop: `1px solid ${T.separator}`, background: T.card, fontFamily: FONT }}>
      <div className={`bp-se bp-biz${isDesktop ? " two" : ""}`}>
        <div style={{ minWidth: 0 }}>
          <div className="bp-se-row" style={{ borderColor: "transparent" }}>
            <span className="bp-se-name bp-reo-h" style={{ fontFamily: MONO, color: T.textTertiary }}>{f.name}</span>
            <select aria-label="Most recent tax year" value={b.year} onChange={(ev) => save({ year: Number(ev.target.value) })} className="bp-se-year" style={{ color: T.text, borderColor: T.inputBorder || T.separator, background: T.inputBg, fontFamily: FONT }}>
              {yearOpts.map((y) => <option key={y} value={y}>{y}</option>)}
            </select>
            <span style={{ textAlign: "right", paddingRight: 10, fontSize: 13, fontWeight: 700, color: T.textSecondary }}>{b.year - 1}</span>
          </div>
          {f.base.map(line)}
          {f.own && row("own", "Ownership", f.own, [0, 1].map((i) => <Box key={i} T={T} unit="%" max={100} placeholder="--" value={s.years?.[i]?.own} onChange={(v) => setIn("years", i, "own", v)} label={`Ownership percent, ${names[i]}`} />))}
          <div className="bp-biz-five" style={{ borderColor: T.separator }}>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 13, fontWeight: 600, color: T.text }}>In business 5 years or more?</div>
              <div style={{ fontSize: 10.5, color: T.textTertiary }}>{f.own ? "And 25% or more theirs the whole time" : "Decides if one return is enough"}</div>
            </div>
            <div role="radiogroup" aria-label="In business 5 years or more">
              {[[true, "Yes"], [false, "No"], [null, "Not sure"]].map(([v, t]) => {
                const on = b.five === v;
                return <button key={t} type="button" role="radio" aria-checked={on} onClick={() => save({ five: v })} style={{ fontFamily: FONT, color: on ? ACCENT : T.textSecondary, background: on ? `${ACCENT}12` : T.card, borderColor: on ? ACCENT : T.separator }}>{t}</button>;
              })}
            </div>
          </div>
          {head("Added back")}
          {f.add.map((l) => line(l[3] === "miles" ? [l[0], l[1], `${l[2]}. ${names.map((n, i) => `${n}: ${b.years[i].mileRate ? `${Math.round(b.years[i].mileRate * 100)}¢` : "no rate"}`).join(", ")}`, l[3]] : l))}
          {head("Taken off")}
          {f.less.map(line)}
        </div>

        <div style={{ minWidth: 0 }}>
          <div className="bp-se-row figh" style={{ borderColor: "transparent" }}>
            <span />
            {names.map((n) => <span key={n} style={{ textAlign: "right", paddingRight: 10, fontSize: 13, fontWeight: 700, color: T.textSecondary }}>{n}</span>)}
          </div>
          {f.kind === "sole" && figure("net", "Net profit", null, (y) => y.ordinary - y.adjust)}
          {f.kind !== "sole" && figure("w2", "W-2", null, (y) => y.w2)}
          {k1 && !dist && figure("k1", "K-1 income", "Boxes 1, 2 and 3", (y) => y.k1)}
          {k1 && inc.payType === "1065" && figure("gp", "Guaranteed payments", null, (y) => y.gp)}
          {k1 && dist && figure("dist", "Distributions", null, (y) => y.dist)}
          {f.kind === "sole" && figure("adj", "Adjustments", "Added back − taken off", (y) => y.adjust)}
          {k1 && !dist && figure("adj", "Adjustments", "Your share of the business's", (y) => y.adjustShare)}
          {f.kind === "corp" && figure("biz", "The business", "Taxable income and adjustments", (y) => y.ordinary - y.w2)}
          {figure("yr", "For the year", null, yearTotal)}
          {figure("mo", "A month", "÷ 12", (y) => yearTotal(y) / 12, true)}

          {k1 && (
            <div role="radiogroup" aria-label="Which income counts" style={{ display: "grid", gap: 8, marginTop: 12 }}>
              {pick("ord", { on: !dist, name: "Business income", why: "W-2, K-1 income and adjustments", value: b.monthlyBy.ordinary, onPick: () => save({ basis: "ordinary" }) })}
              {pick("dist", { on: dist, name: "Distributions", why: inc.payType === "1065" ? "W-2, guaranteed payments and what was paid out" : "W-2 and what was paid out", value: b.monthlyBy.dist, onPick: () => save({ basis: "dist" }) })}
            </div>
          )}
          {k1 && head("Years")}
          <div role="radiogroup" aria-label="Which years count" style={{ display: "grid", gap: 8, marginTop: k1 ? 0 : 12 }}>
            {pick("1", { on: a.ready && b.method === "1Y+", off: !a.ready, name: "1-year", why: `${b.year} only`, value: b.oneYr, onPick: () => updateIncome(inc.id, "selection", "1Y+") })}
            {pick("2", { on: a.ready && b.method === "2Y+", off: b.twoYr === null || b.declining, strike: b.declining, name: "2-year average", value: b.twoYr,
              why: b.declining ? "Declining, so the most recent year counts" : p.ready ? `${b.year - 1} and ${b.year}` : `Fill in ${b.year - 1} to use it`, onPick: () => updateIncome(inc.id, "selection", "2Y+") })}
          </div>
          <div style={{ marginTop: 14 }}>
            <span style={{ fontSize: 24, fontWeight: 800, color: T.orange, letterSpacing: "-0.02em" }}>
              {override === null && !b.ready && !typedTotals ? "--" : <Pennies n={override !== null ? override : typedTotals ? incomeRowMonthly(inc) : b.monthly} size={11} fmt={fmt2} />}
            </span>
            <span style={{ fontSize: 12, fontWeight: 600, color: T.textTertiary }}>/mo qualifying</span>
          </div>
          <div style={{ fontSize: 12, color: T.textSecondary, lineHeight: 1.5 }}>
            {override !== null ? "Set by hand. Relock the monthly figure to use the calculator."
              : typedTotals ? "From the figure typed before. Fill in the return and the calculator takes over."
              : b.ready ? (used.length === 2 ? `(${sum.join(" + ")}) ÷ 24 months` : `${sum[0]} ÷ 12 months`)
              : `Fill in ${b.year} off the return.`}
          </div>
        </div>

        <div style={{ gridColumn: "1 / -1", minWidth: 0 }}>
          {problems.length > 0 && note("p", `${f.name} · check`, T.orange, problems.join(" "))}
          {b.declining && note("d", "Income · declining", T.orange, `${names[0]} came in under ${names[1]}, so ${names[0]} alone counts.${f.kind !== "sole" && !dist ? " Fannie Mae wants steady income and a positive trend before business income counts, so have the reason for the drop." : ""}`)}
          {b.oneReturn && (b.five === true ? note("one", "Income · one year", T.green, "Five years in business, so one year of returns is enough.")
            : b.five === false ? note("one", "Income · needs two years", T.orange, "Under five years in business, the lender wants two years of returns. Under two years of history, they look for a full 12 months on the return and similar pay before it.")
            : note("one", "Income · one year", T.blue, "One year is enough only when the business is five years old and was 25% or more theirs the whole time. Answer the question above."))}
          {lowOwn && note("own", "Ownership · under 25%", T.blue, corp ? "Under 25% is not treated as self-employed." : "Under 25% is not treated as self-employed. It takes two years of K-1s, and either distributions that match the income or a business that can pay it.")}
          {b.years.some((y) => y.excluded) && note("ex", "Form 1120 · W-2 only", T.orange, "A corporation's earnings count only when the borrower owns 100% of it.")}
          {overPaid && note("op", "Distributions · above income", T.orange, "More was paid out than the business income shows. The lender wants distributions in line with the income, so the higher figure may not hold.")}
          {noRate && note("mi", "Business miles · no rate", T.orange, "There is no IRS depreciation rate on file for one of these years, so its miles add nothing.")}
          {k1 && !dist && b.ready && !b.needsLiquidity && note("lo", "Liquidity · covered", T.green, "Distributions covered the business income, so no liquidity test is needed. The lender still wants to see a steady history of them.")}
          {b.needsLiquidity && (
            <>
              {note("ln", "Liquidity · needed", T.orange, corp ? "A corporation's earnings count only when the business can spare the cash. Show a ratio of 1 or more, off Schedule L."
                : `Distributions did not cover the business income in ${[...b.shortYears].reverse().join(" and ")}. Show the business can pay it: a ratio of 1 or more, off Schedule L.`)}
              <div className="bp-biz-liq">
                <div style={{ minWidth: 0 }}>{head("Liquidity test · owns")}{liq.assets.map(liqRow)}</div>
                <div style={{ minWidth: 0 }}>{head("Liquidity test · owes")}{liq.debts.map(liqRow)}</div>
              </div>
              {row("ratio", "Liquidity ratio", "Owns ÷ owes, inventory left out", b.liquidity.map((l, i) => (
                <span key={i} style={{ textAlign: "right", paddingRight: 10, fontSize: 15, fontWeight: 800, color: !l.entered ? T.textTertiary : l.ok ? T.green : T.orange, whiteSpace: "nowrap" }}>{ratioText(l)}</span>
              )), "fig")}
              {b.liquidity[0].entered && note("lr", b.liquidity[0].ok ? "Liquidity · passes" : "Liquidity · short", b.liquidity[0].ok ? T.green : T.orange,
                b.liquidity[0].ok ? `The business covers what it owes in ${names[0]}. Using business money for the down payment? Take it out of cash first.`
                  : `The business owes more than it has on hand in ${names[0]}. ${corp ? "Only the W-2 may count." : "Distributions may be the figure to use."}`)}
            </>
          )}
          <div style={{ fontSize: 11, color: T.textTertiary, marginTop: 10, lineHeight: 1.5 }}>
            Fannie Mae Selling Guide {{ "Sch-C": "B3-3.6-03", 1065: "B3-3.6-07 and B3-3.7-01", "1120-S": "B3-3.6-07 and B3-3.7-02", 1120: "B3-3.7-03" }[inc.payType]}, and B3-3.5-01 for how many years. Line numbers are off the 2025 forms. An older return can be a line off.
          </div>
        </div>
      </div>
    </div>
  );
}
