import { FONT, MONO } from "../lib/fonts.js";
import { washOn } from "../lib/onColor.js";
import { todayLocal } from "../lib/today.js";
import { commaEdit, groupDigits, restoreCaret } from "../lib/liveComma.js";
import React, { useState, useMemo, useEffect, useRef, Fragment } from "react";
import TabCard from "../components/TabCard.jsx";
import { useSharedOpenMap } from "../lib/sharedOpen.js";
import { ASSET_INCOME_PRESETS, computeAssetIncome, assetIncomePct, programDivisors } from "../lib/nonQm.js";
import { devCheckProps } from "../lib/devPropCheck.js";
import Icon from "../Icon";
import { useShown, CountUp } from "../components/Motion.jsx";
import { SumFrame, SumHero } from "../components/SummaryCard.jsx";
import BizIncome from "../components/BizIncome.jsx";
import { bizOf, isBizPay } from "../lib/bizIncome.js";
import Pennies from "../components/Pennies.jsx";
// The shared income-row engine: what a row counts for is decided there, once,
// for this tab, the DTI total, Compare and the saved summary.
import {
  isLumpSumIncome, isVariablePay, incomeMethodsFor, defaultIncomeMethod,
  incomeMethodOf, ytdMonthsOf, incomeRowDecline, incomeRowMethods, incomeRowMonthly,
  rawIncomeMethods, ytdAverageMonths, incomeRowYearsUsed, lumpSumPaid, incomeRowHasValue, isSelfEmployedPay,
} from "../lib/finance.js";
import { RSU_VEST_OPTIONS, RSU_GRANT_OPTIONS, RSU_YEARS_LEFT, rsuYearsLabel, rsuTag, rsuCheck } from "../lib/rsuVesting.js";

// Months of income to two decimals: the figure the math really divides by.
// A paystub through Dec 15 is 11 + 15/31 = 11.48 months, so 2025 + YTD is
// 23.48, never a rounded 23.5 the division would not match (Chris
// 2026-12-15). Whole and tenth figures drop their trailing zeros.
const monthsLabel = (n) => String(Math.round(n * 100) / 100);

// Money to the penny, for the averaging panel's qualifying figure and the
// math line under it (Chris 2026-12-15: "accurate down to the penny").
const cents = (n) => "$" + (Number(n) || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// Cents in small type, lifted off the line: the shared Pennies (components/Pennies.jsx).

const FREQ_OPTIONS = [
  { value: "Annual",       label: "Annual" },
  { value: "Bi-Annual",    label: "Bi-Annual" },
  { value: "Quarterly",    label: "Quarterly" },
  { value: "Monthly",      label: "Monthly" },
  { value: "Semi-Monthly", label: "Semi-Monthly" },
  { value: "Bi-Weekly",    label: "Bi-Weekly" },
  { value: "Weekly",       label: "Weekly" },
  { value: "Hourly",       label: "Hourly" },
];

const VERIFIED_BY_OPTIONS = [
  { value: "", label: "—" },
  { value: "Application", label: "Application" }, // what they stated on the 1003
  { value: "Verbal", label: "Verbal" },
  { value: "Paystub", label: "Paystub" },
  { value: "W-2", label: "W-2" },
  { value: "Tax Return", label: "Tax Return" },
  { value: "Award Letter", label: "Award Letter" },
  // Two kinds of VOE (Chris 2026-12-15). The stored value "VOE" stays the
  // written one the employer fills in, so rows saved before keep reading.
  // Short labels: the closed pill is narrow ("VOE (Work Number)" was cut off).
  { value: "VOE", label: "Written VOE" },
  { value: "VOE Work Number", label: "Work Number" },
];

// Variable-pay averaging methods. The legacy values "1Y+" and "2Y+" are
// preserved so existing scenarios keep computing correctly; the UI now
// surfaces 4 explicit choices: 1yr avg / 2yr avg / 1yr+YTD / 2yr+YTD.
const SELECTION_METHODS = [
  { value: "1Y+",     label: "1-yr avg",       short: "1-YR AVG" },
  { value: "2Y+",     label: "2-yr avg",       short: "2-YR AVG" },
  { value: "1Y_YTD",  label: "1-yr + YTD",     short: "1-YR + YTD" },
  { value: "2Y_YTD",  label: "2-yr + YTD",     short: "2-YR + YTD" },
];

// Plain-English label + jargon parenthetical for each pay type. The label
// matches what the broker (and a borrower watching the screen) reads.
function payTypeLabel(payType) {
  const map = {
    // ── Wage / W-2 income ────────────────────────────────────────
    "Salary":     { label: "Base Salary",       jargon: null,    variable: false },
    "Hourly":     { label: "Hourly wage",       jargon: null,    variable: false },
    "Overtime":   { label: "Overtime",          jargon: "OT",    variable: true  },
    "Bonus":      { label: "Bonus",             jargon: null,    variable: true  },
    "Commission": { label: "Commission",        jargon: null,    variable: true  },
    "RSU":        { label: "Stock vesting",     jargon: "RSU",   variable: true  },
    "Tips":       { label: "Tips",              jargon: null,    variable: true  },
    // ── Self-employment ─────────────────────────────────────────
    // All averaged over 2 years per Fannie/Freddie underwriting.
    "Sch-C":      { label: "Self-employment",   jargon: "Sch C", variable: true  },
    "1120-S":     { label: "S-Corp income",     jargon: "1120-S", variable: true },
    "1065":       { label: "Partnership",       jargon: "1065",  variable: true  },
    "1120":       { label: "Corporation",       jargon: "1120",  variable: true  },
    "Self-Emp":   { label: "Self-employment",   jargon: null,    variable: true  },
    "Self-Employment": { label: "Self-employment", jargon: null, variable: true  },
    // ── Fixed / award income (current amount, not averaged) ─────
    "Pension":      { label: "Pension",           jargon: null, variable: false },
    "SSI":          { label: "Social Security",   jargon: "SSI", variable: false },
    "Retirement":   { label: "Retirement income", jargon: null, variable: false },
    "Trust":        { label: "Trust income",      jargon: null, variable: false },
    "Child-Support":{ label: "Child support",     jargon: null, variable: false },
    "VA":           { label: "VA benefits",       jargon: null, variable: false },
    "Disability":   { label: "Disability",        jargon: null, variable: false },
    "Housing":      { label: "Housing allowance", jargon: null, variable: false },
    // ── Catch-all ───────────────────────────────────────────────
    "Other":      { label: "Other income",      jargon: null,    variable: true  },
  };
  // Which pay is variable is the engine's call (finance.js isVariablePay), so a
  // row can never show one figure here and count for another in the total.
  return { ...(map[payType] || { label: payType, jargon: null }), variable: isVariablePay(payType) };
}

// Pay-type dropdown options grouped to match Christo's reference
// spreadsheet. Order matters: most-common first within each group.
const PAY_TYPE_OPTIONS = [
  { group: "Wage / W-2", items: [
    { value: "Salary",       label: "Salary" },
    { value: "Hourly",       label: "Hourly" },
    { value: "Overtime",     label: "Overtime (OT)" },
    { value: "Bonus",        label: "Bonus" },
    { value: "Commission",   label: "Commission" },
    { value: "RSU",          label: "Stock (RSU)" },
    { value: "Tips",         label: "Tips" },
  ]},
  { group: "Self-employment", items: [
    { value: "Sch-C",        label: "Schedule C" },
    { value: "1120-S",       label: "S-Corp (1120-S)" },
    { value: "1065",         label: "Partnership (1065)" },
    { value: "1120",         label: "Corporation (1120)" },
    // What an Arive import says before anyone picks the return.
    { value: "Self-Employment", label: "Self-employed" },
  ]},
  { group: "Fixed / award income", items: [
    { value: "Pension",        label: "Pension" },
    { value: "SSI",            label: "Social Security" },
    { value: "Retirement",     label: "Retirement" },
    { value: "Trust",          label: "Trust" },
    { value: "Child-Support",  label: "Child support" },
    { value: "VA",             label: "VA benefits" },
    { value: "Disability",     label: "Disability" },
    { value: "Housing",        label: "Housing allowance" },
  ]},
  { group: "Other", items: [
    { value: "Other",        label: "Other" },
  ]},
];

// Render <optgroup>s so the long pay-type list stays scannable in the
// inline select dropdown. Used in both variable and non-variable
// component-row headers.
function PayTypeOptions() {
  return (
    <>
      {PAY_TYPE_OPTIONS.map(g => (
        <optgroup key={g.group} label={g.group}>
          {g.items.map(item => (
            <option key={item.value} value={item.value}>{item.label}</option>
          ))}
        </optgroup>
      ))}
    </>
  );
}

// toMonthly now imported from ../lib/finance.js (audit M-1 dedup).
// NOTE: the old local copy returned a/12 for UNRECOGNIZED frequencies while
// the parent returned a — a silent drift bug between two hand-mirrored
// copies. The shared version uses the parent's behavior; every frequency in
// FREQ_OPTIONS computes identically in both.

// Which averaging methods a pay type may use, and its default, live in the
// engine (finance.js incomeMethodsFor / defaultIncomeMethod). Christo
// 2026-12-02: overtime is always 1-yr + YTD or 2-yr + YTD; a once-a-year bonus
// is a 1-yr or 2-yr average, a bonus paid more often can also average with the
// year to date; self-employment goes off tax returns (1-yr or 2-yr).
const availableMethodsFor = (payType, frequency) => incomeMethodsFor(payType, frequency);

// Mo. Income for one row, honoring the user-picked Selection.
/** Underwriter monthly override (the lock next to $/mo). null/"" = not set. */
const moOverrideOf = (inc) =>
  inc && inc.moOverride !== undefined && inc.moOverride !== null && inc.moOverride !== ""
    ? (Number(inc.moOverride) || 0) : null;

/**
 * Dollar text input that keeps exactly what's typed while focused (so "85000."
 * keeps its decimal point) and shows grouped digits once blurred. The old
 * inputs re-formatted every keystroke, which swallowed the "." (2026-09-24).
 */
function MoneyInput({ value, onChange, onClear, style, placeholder = "0", autoFocus = false, ariaLabel }) {
  const [draft, setDraft] = useState(null); // null = not editing
  const empty = value === 0 || value === null || value === undefined || value === "";
  const shown = draft !== null ? draft
    : empty ? "" : Number(value).toLocaleString("en-US", { maximumFractionDigits: 2 });
  return (
    <input type="text" inputMode="decimal" value={shown} placeholder={placeholder} autoFocus={autoFocus} aria-label={ariaLabel}
      onFocus={() => setDraft(empty ? "" : groupDigits(String(value)))}
      onChange={(e) => {
        const el = e.target, v = String(el.value);
        const raw = v.replace(/[^0-9.]/g, "").replace(/(\..*)\./g, "$1");
        // Commas while typing, caret kept after the same digit.
        const keep = v.slice(0, el.selectionStart ?? v.length).replace(/[^0-9.]/g, "").length;
        const r = commaEdit(raw, Math.min(keep, raw.length));
        setDraft(r.text);
        restoreCaret(el, r.caret);
        const n = parseFloat(raw);
        onChange(Number.isNaN(n) ? 0 : n);
      }}
      onBlur={() => { if (onClear && draft === "") onClear(); setDraft(null); }}
      onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }}
      style={style} />
  );
}

/** Declining-income check for one income row (finance.js incomeRowDecline). */
const declineOf = (inc) => incomeRowDecline(inc);

/** Qualifying $/mo for one row: the engine's figure, the same one the total adds up. */
const computeMoIncome = (inc) => incomeRowMonthly(inc);

/** "Nov 15" from a YYYY-MM-DD paystub date. */
const shortDate = (iso) => {
  const [y, m, d] = String(iso || "").split("-").map(Number);
  return y && m && d ? new Date(y, m - 1, d).toLocaleDateString("en-US", { month: "short", day: "numeric" }) : "";
};

// Does this employer group have any dollar figure entered yet? Drives the
// B4 summary-first default: groups WITH a value collapse to a summary row,
// groups WITHOUT one (e.g. a freshly added employer) auto-expand into edit
// mode so the broker can start typing immediately.
function groupHasValue(components) {
  return components.some(incomeRowHasValue);
}

/** The most recent full year a row counts: the return's own year once its calculator is in use. */
const firstYearOf = (inc) => {
  const b = bizOf(inc);
  return b && (b.on || !((Number(inc.py1) || 0) > 0 || (Number(inc.py2) || 0) > 0)) ? b.year : inc.py1Year || (new Date().getFullYear() - 1);
};

const isoToDate = (iso) => {
  const [y, m, d] = String(iso || "").split("-").map(Number);
  return y ? new Date(y, (m || 1) - 1, d || 1) : null;
};

/** "Oct 29, 2016" from a YYYY-MM-DD date. */
const longDate = (iso) => {
  const d = isoToDate(iso);
  return d ? d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "";
};

/** "10.1 yr" from a start date to an end date (today when blank); "" when it can't be worked out. */
function tenureLabel(start, end) {
  const sd = isoToDate(start), ed = end ? isoToDate(end) : new Date();
  if (!sd || !ed || ed < sd) return "";
  const yrs = (ed - sd) / (365.25 * 864e5);
  return yrs >= 1 ? `${yrs.toFixed(1)} yr` : `${Math.max(1, Math.round(yrs * 12))} mo`;
}

/**
 * How one row is counted, as the short line under its figure on the employer's
 * summary row: where a fixed figure comes from, or which averaging method the
 * engine is using. `warn` marks declining income.
 */
function countedAs(inc) {
  const base = countedAsBase(inc);
  const tag = inc.payType === "RSU" ? rsuTag(inc) : "";
  return tag ? { ...base, text: `${base.text} · ${tag}` } : base;
}

function countedAsBase(inc) {
  if (moOverrideOf(inc) !== null) return { text: "set by hand" };
  const method = incomeMethodOf(inc);
  if (method === "Amount") {
    const by = (VERIFIED_BY_OPTIONS.find(v => v.value && v.value === inc.verifiedBy) || {}).label;
    if (by) return { text: by === "W-2" || inc.verifiedBy.startsWith("VOE") ? by : by.toLowerCase() };
    return { text: isVariablePay(inc.payType) ? "stated amount" : "current pay" };
  }
  if (method === "YTD") return { text: "year to date" };
  const label = (SELECTION_METHODS.find(m => m.value === method) || {}).label || method;
  const decline = declineOf(inc);
  if (!decline) return { text: label };
  const thisYear = new Date().getFullYear();
  if (decline.kind === "ytd") {
    const ytdYear = inc.ytdThru ? Number(String(inc.ytdThru).slice(0, 4)) || thisYear : thisYear;
    return { text: `declining · ${ytdYear} only`, warn: true };
  }
  // Last year below the year before: the 2-year methods count as their 1-year twin.
  const py1Year = firstYearOf(inc);
  if (method === "2Y+") return { text: `declining · ${py1Year} only`, warn: true };
  if (method === "2Y_YTD") return { text: "declining · 1-yr + YTD", warn: true };
  return { text: `declining · ${label}`, warn: true };
}

/** Width of an element, kept current. 0 until measured (and in a hidden tab). */
function useWidth() {
  const ref = useRef(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    setWidth(Math.round(el.getBoundingClientRect().width));
    if (typeof ResizeObserver === "undefined") return undefined;
    const ro = new ResizeObserver((entries) => setWidth(Math.round(entries[0].contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, width];
}

// ─── Variable-pay averaging panel (the 2nd-level chevron expand) ─────
// Trend bars + method list (Christo 2026-12-02, picked from side-by-side
// mockups). Each row reads year · the box you type in · a bar, so rising or
// declining shows before a number is read; the methods the pay type allows
// sit beside it as a short list with the monthly figure on each. The most
// recent paystub date is here too, because it sets the year-to-date pace.
function VariableCalcPanel({ inc, updateIncome, setPaystubThru, T, fmt, fmt2, ACCENT, isDesktop = true, Note }) {
  const now = new Date();
  const currentYear = now.getFullYear();
  const monthLabel = now.toLocaleString("default", { month: "short" });
  const lump = isLumpSumIncome(inc);
  const methods = incomeRowMethods(inc);
  const available = availableMethodsFor(inc.payType, inc.frequency);
  // A stated figure with no history yet (an import) shows the default method
  // as the one that takes over once a year is entered.
  const stated = incomeMethodOf(inc) === "Amount";
  const sel = stated ? defaultIncomeMethod(inc.payType, inc.frequency) : incomeMethodOf(inc);
  const decline = declineOf(inc);
  const ytdDecline = decline?.kind === "ytd";
  const override = moOverrideOf(inc);

  // The YTD figure runs through the most recent paystub when its date is on
  // the employer; otherwise it is assumed to run through this month.
  const ytdYear = inc.ytdThru ? Number(String(inc.ytdThru).slice(0, 4)) || currentYear : currentYear;
  const ytdMonths = ytdMonthsOf(inc);
  const ytd = Number(inc.ytd) || 0;
  const p1 = Number(inc.py1) || 0;
  const p2 = Number(inc.py2) || 0;
  // A once-a-year bonus is the year's amount as paid; anything else is a pace.
  const ytdAnn = ytd > 0 ? (lump ? ytd : (ytd * 12) / ytdMonths) : 0;

  // Year selectors: the broker can point py1 / py2 at a different year to
  // skip a distorted one. Each list leaves out the other slot's year so a
  // year can't be counted twice.
  const py1Year = inc.py1Year || (currentYear - 1);
  const py2Year = inc.py2Year || (currentYear - 2);
  const yearChoices = (excludeYear) => {
    const out = [];
    for (let y = currentYear - 1; y >= currentYear - 6; y--) out.push(y);
    return out.filter(y => y !== excludeYear);
  };

  // Which years the qualifying figure is built from: the engine's answer
  // (finance.js incomeYearsUsed). Declining income goes off the most recent
  // year, and a once-a-year bonus already paid this year is the most recent
  // year, so its averages are this year and last.
  const usedBy = (m) => incomeRowYearsUsed(inc, m);
  const paidThisYear = lumpSumPaid({ ytd, lumpSum: lump });
  const used = stated ? ["p2", "p1", "ytd"] : usedBy(sel);
  const annualOf = { ytd: ytdAnn, p1, p2 };
  const yearOf = { ytd: ytdYear, p1: py1Year, p2: py2Year };
  const annual = methods[sel] || 0;
  const monthly = annual / 12;
  const scale = Math.max(ytdAnn, p1, p2, 1);

  // Rising only when every year entered is at or above the one before it.
  const series = [p2, p1, ytdAnn].filter(v => v > 0);
  const rising = !decline && series.length >= 2 && series.every((v, i) => i === 0 || v >= series[i - 1]) && series[series.length - 1] > series[0];

  const yearSpan = (m) => {
    const u = usedBy(m);
    if (ytdDecline) return `${ytdYear} only`;
    const names = u.map(k => k === "ytd" ? (lump ? String(ytdYear) : `${ytdYear} to date`) : String(yearOf[k]));
    return names.length === 1 ? `${names[0]} only` : names.length === 2 ? names.join(" and ") : `${names[0]}, ${names[1]} and ${names[2]}`;
  };
  // What each method would have been before the declining rule took over.
  const rawAnnual = rawIncomeMethods({ ytd, py1: p1, py2: p2, monthsElapsed: ytdMonths, lumpSum: lump });

  const lbl = { fontFamily: MONO, fontSize: 10, letterSpacing: "0.08em", textTransform: "uppercase", color: T.textTertiary, fontWeight: 600 };
  const moneyWrap = {
    height: 34, borderRadius: 10, border: `1px solid ${T.inputBorder}`, background: T.inputBg,
    display: "flex", alignItems: "center", gap: 4, padding: "0 10px", boxSizing: "border-box", minWidth: 0,
  };
  const moneyInput = {
    background: "transparent", border: "none", outline: "none", flex: 1, minWidth: 0, padding: 0,
    fontFamily: FONT, fontSize: 13, fontWeight: 600, color: T.text, fontVariantNumeric: "tabular-nums",
  };
  const yearSelect = {
    fontSize: 13, fontWeight: 600, color: T.text, fontFamily: FONT, background: "transparent",
    border: "none", padding: 0, cursor: "pointer", outline: "none",
  };
  const dateInp = {
    padding: "5px 10px", borderRadius: 9999, border: `1px solid ${T.inputBorder}`,
    background: T.inputBg, color: T.text, fontSize: 12, fontFamily: FONT, outline: "none",
  };

  // One year: label · input · bar. On a phone the bar drops to its own thin
  // line under the label and input.
  const yearRow = (key, label, caption, captionColor, field, aria, barText) => {
    const value = annualOf[key];
    const on = used.includes(key);
    const pct = Math.max(value > 0 ? 3 : 0, Math.min(100, (value / scale) * 100));
    const low = key === "ytd" && ytdDecline;
    const solid = key === "ytd";
    const fill = low ? T.red : solid ? ACCENT : `${ACCENT}47`;
    const inside = pct >= 55;
    const bar = (
      <div style={{ position: "relative", height: isDesktop ? 26 : 8, borderRadius: 8, background: T.inputBg, overflow: "hidden" }}>
        <div style={{ position: "absolute", top: 0, bottom: 0, left: 0, width: `${pct}%`, borderRadius: 8, background: fill, transition: "width 0.25s" }} />
        {isDesktop && barText && (
          <span style={{
            position: "absolute", top: 0, bottom: 0, left: inside ? 10 : `calc(${pct}% + 8px)`,
            display: "flex", alignItems: "center", fontSize: 11, fontWeight: 600, fontFamily: FONT, whiteSpace: "nowrap",
            color: inside && (solid || low) ? "#fff" : T.textSecondary,
          }}>{barText}</span>
        )}
      </div>
    );
    return (
      <div key={key} style={{ opacity: on ? 1 : 0.45, transition: "opacity 0.2s" }}>
        <div style={{ display: "grid", gridTemplateColumns: isDesktop ? "136px 132px minmax(0, 1fr)" : "minmax(0, 1fr) 132px", gap: isDesktop ? 12 : 10, alignItems: "center" }}>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 13, fontWeight: 600, color: T.text, fontFamily: FONT }}>{label}</div>
            {caption && <div style={{ fontSize: 11, color: captionColor || T.textTertiary, fontFamily: FONT, marginTop: 1 }}>{caption}</div>}
          </div>
          <div style={moneyWrap}>
            <span style={{ color: T.textTertiary, fontSize: 13, fontFamily: FONT }}>$</span>
            <MoneyInput value={inc[field]} onChange={(v) => updateIncome(inc.id, field, v)} style={moneyInput} ariaLabel={aria} />
          </div>
          {isDesktop && bar}
        </div>
        {!isDesktop && <div style={{ marginTop: 6 }}>{bar}</div>}
        {!isDesktop && barText && <div style={{ fontSize: 11, color: T.textSecondary, fontFamily: FONT, marginTop: 3 }}>{barText}</div>}
      </div>
    );
  };

  const emptyNote = (key) => used.includes(key) && !(annualOf[key] > 0) && !stated ? "not entered, counts as $0" : null;
  const ytdCaption = inc.ytdThru
    ? `thru ${shortDate(inc.ytdThru)}${lump ? "" : ` · ${monthsLabel(ytdMonths)} mo`}`
    : `thru ${monthLabel}, no paystub date`;
  const ytdBarText = ytd > 0
    ? (ytdDecline && p1 > 0 ? `down ${Math.round((1 - ytdAnn / p1) * 100)}% from ${py1Year}`
      : lump ? null : `${fmt(ytdAnn)} a year at this pace`)
    : null;

  // The math behind the answer, in one line: dollars over the months they
  // cover (Chris 2026-12-02). Two full years and 10.7 months of year-to-date
  // is 34.7 months, not "3 years".
  const dollarsOf = { ytd, p1, p2 };
  const ytdAvgMonths = ytdAverageMonths(ytdMonths, lump);
  const monthsUsed = used.reduce((sum, k) => sum + (k === "ytd" ? ytdAvgMonths : 12), 0);
  const mathLine = stated ? null
    : ytdDecline ? <>{cents(ytd)} ÷ {monthsLabel(ytdAvgMonths)} months</>
    : used.length === 1 ? <>{cents(dollarsOf[used[0]])} ÷ 12 months</>
    : <>({used.map(k => cents(dollarsOf[k])).join(" + ")}) ÷ {monthsLabel(monthsUsed)} months = <strong style={{ color: T.text }}>{cents(monthly)}/mo</strong></>;

  const methodCard = (m, { active, dead, onPick, name, sub, amount }) => (
    <button key={m} type="button" onClick={onPick} disabled={dead || !onPick} aria-pressed={!!active}
      style={{
        display: "grid", gridTemplateColumns: "16px minmax(0, 1fr) auto", gap: 10, alignItems: "center",
        width: "100%", textAlign: "left", fontFamily: FONT, padding: "8px 12px", borderRadius: 12,
        border: `1px solid ${active ? ACCENT : T.separator}`, background: active ? `${ACCENT}12` : T.card,
        cursor: dead || !onPick ? "default" : "pointer", opacity: dead ? 0.45 : 1,
      }}>
      <span style={{
        width: 16, height: 16, borderRadius: "50%", boxSizing: "border-box",
        border: active ? `5px solid ${ACCENT}` : `1.5px solid ${T.inputBorder}`,
      }} />
      <span style={{ minWidth: 0 }}>
        <span style={{ display: "block", fontSize: 13, fontWeight: 600, color: T.text }}>{name}</span>
        <span style={{ display: "block", fontSize: 11, color: T.textTertiary, marginTop: 1 }}>{sub}</span>
      </span>
      <span style={{ fontSize: 13, fontWeight: 700, color: active ? T.orange : T.textSecondary, textDecoration: dead ? "line-through" : "none", whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>
        {amount}<span style={{ fontSize: 10, fontWeight: 500, color: T.textTertiary }}>/mo</span>
      </span>
    </button>
  );

  const declineText = decline && (ytdDecline ? (
    <><strong>Declining income.</strong> {py1Year} {fmt(p1)} → {ytdYear} {lump ? "" : "pace "}{fmt(decline.toAnnual)}, so it goes off {ytdYear} only: {fmt(decline.toAnnual)} a year = <strong>{fmt(decline.toAnnual / 12)}/mo</strong> on every method. The underwriter will want a written explanation for the drop and may ask whether it is likely to continue.</>
  ) : (
    <><strong>Declining income.</strong> {py2Year} {fmt(p2)} → {py1Year} {fmt(p1)}. Qualifying income goes off the most recent year, so {py2Year} is left out of the 2-year methods.</>
  ));

  return (
    <div style={{ borderTop: `1px solid ${T.separator}`, padding: isDesktop ? "14px 18px 16px 48px" : "12px 14px 14px", background: T.card }}>
      {/* Most recent paystub: one date per employer, the same one as the
          employer's dates row above. Editing it here updates every row. */}
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8, marginBottom: 12 }}>
        <span style={lbl}>Paystub through</span>
        <input type="date" aria-label="Most recent paystub date" value={inc.ytdThru || ""} max={todayLocal()}
          onChange={(e) => (setPaystubThru ? setPaystubThru(e.target.value) : updateIncome(inc.id, "ytdThru", e.target.value))} style={dateInp} />
        <span style={{ fontSize: 12, color: inc.ytdThru ? T.textSecondary : T.orange, fontFamily: FONT }}>
          {inc.ytdThru
            ? (lump
              ? (paidThisYear
                ? `The ${ytdYear} bonus is in, so it is the most recent year: the averages use ${ytdYear} and ${py1Year}. Clear it to average ${py1Year} and ${py2Year}.`
                : `Once the ${ytdYear} bonus is paid, enter it and it becomes the most recent year.`)
              : `Year-to-date covers ${monthsLabel(ytdMonths)} months.`)
            : (lump ? "The pay period end date on the most recent paystub." : "Add the pay period end date so the year-to-date pace is right. Without it, year-to-date is read as running through this month.")}
        </span>
      </div>

      {inc.payType === "RSU" && (() => {
        // Two questions that decide whether stock vesting can be used and
        // with which investor (Chris 2026-12-06). Rules in lib/rsuVesting.js.
        const pill = (on, onClick, text, aria) => (
          <button key={text} type="button" onClick={onClick} aria-pressed={on} aria-label={aria}
            style={{
              padding: "5px 12px", borderRadius: 9999, fontSize: 12, fontWeight: 600, fontFamily: FONT, cursor: "pointer",
              border: `1px solid ${on ? ACCENT : T.inputBorder}`, background: on ? `${ACCENT}14` : T.inputBg,
              color: on ? ACCENT : T.textSecondary, whiteSpace: "nowrap",
            }}>{text}</button>
        );
        const check = rsuCheck(inc);
        const toneColor = check && (check.tone === "warn" ? T.orange : check.tone === "ok" ? T.green : T.blue);
        return (
          <div style={{ marginBottom: 14 }}>
            <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: isDesktop ? 24 : 12 }}>
              <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 6 }}>
                <span style={{ ...lbl, marginRight: 4, flexBasis: isDesktop ? "auto" : "100%" }}>How it vests</span>
                {RSU_VEST_OPTIONS.map(o => pill(inc.rsuVest === o.value,
                  () => updateIncome(inc.id, "rsuVest", inc.rsuVest === o.value ? "" : o.value), o.label, `Vests: ${o.label}`))}
              </div>
              <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 6 }}>
                <span style={{ ...lbl, marginRight: 4, flexBasis: isDesktop ? "auto" : "100%" }}>Grant</span>
                {RSU_GRANT_OPTIONS.map(o => pill(inc.rsuGrant === o.value,
                  () => updateIncome(inc.id, "rsuGrant", inc.rsuGrant === o.value ? "" : o.value), o.label, `Grant: ${o.label}`))}
              </div>
              <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 6 }}>
                <span style={{ ...lbl, marginRight: 4, flexBasis: isDesktop ? "auto" : "100%" }}>Vesting left</span>
                {RSU_YEARS_LEFT.map(n => pill(Number(inc.rsuYearsLeft) === n,
                  () => updateIncome(inc.id, "rsuYearsLeft", Number(inc.rsuYearsLeft) === n ? 0 : n), rsuYearsLabel(n), `Vesting left: ${rsuYearsLabel(n)}`))}
              </div>
            </div>
            {check && Note && (
              <Note label={check.label} color={toneColor} style={{ marginTop: 10, marginBottom: 0 }}>{check.text}</Note>
            )}
          </div>
        );
      })()}

      <div style={{ display: "grid", gridTemplateColumns: isDesktop ? "minmax(0, 1fr) 330px" : "minmax(0, 1fr)", gap: isDesktop ? 28 : 16, alignItems: "start" }}>
        <div style={{ display: "grid", gap: isDesktop ? 9 : 12 }}>
          {yearRow("ytd", `${ytdYear} ${lump ? "paid" : "YTD"}`, ytdCaption, inc.ytdThru ? null : T.orange, "ytd", `${ytdYear} year-to-date income`, ytdBarText)}
          {yearRow("p1",
            <select value={py1Year} aria-label="Most recent full year" onChange={(e) => updateIncome(inc.id, "py1Year", parseInt(e.target.value, 10))} style={yearSelect}>
              {yearChoices(py2Year).map(y => <option key={y} value={y}>{y}</option>)}
            </select>,
            emptyNote("p1"), T.orange, "py1", `${py1Year} income`, null)}
          {yearRow("p2",
            <select value={py2Year} aria-label="Year before that" onChange={(e) => updateIncome(inc.id, "py2Year", parseInt(e.target.value, 10))} style={yearSelect}>
              {yearChoices(py1Year).map(y => <option key={y} value={y}>{y}</option>)}
            </select>,
            emptyNote("p2"), T.orange, "py2", `${py2Year} income`, null)}
          {(rising || decline) && (
            <div>
              <span style={{
                display: "inline-flex", alignItems: "center", gap: 5, fontSize: 11, fontWeight: 600, fontFamily: FONT,
                borderRadius: 9999, padding: "3px 9px",
                color: decline ? T.red : T.green, background: decline ? `${T.red}14` : `${T.green}14`,
              }}>{decline ? "▼ Declining" : "▲ Rising"}</span>
            </div>
          )}
          {decline && (Note
            ? <Note label="Income · declining" color={T.red} style={{ marginBottom: 0 }}>{declineText}</Note>
            : <div role="alert" style={{ borderLeft: `3px solid ${T.red}`, padding: "8px 12px", fontSize: 12, lineHeight: 1.5, color: T.textSecondary, fontFamily: FONT }}>{declineText}</div>)}
        </div>

        <div style={{ display: "grid", gap: 6 }}>
          <span style={lbl}>Averaging method</span>
          {available.map(m => {
            const meta = SELECTION_METHODS.find(x => x.value === m) || { label: m };
            if (ytdDecline) {
              return methodCard(m, { dead: true, name: meta.label, sub: "not used: income is declining", amount: <Pennies n={(rawAnnual[m] || 0) / 12} size={9} fmt={fmt2} /> });
            }
            return methodCard(m, {
              active: !stated && sel === m,
              onPick: () => updateIncome(inc.id, "selection", m),
              name: meta.label, sub: yearSpan(m), amount: <Pennies n={(methods[m] || 0) / 12} size={9} fmt={fmt2} />,
            });
          })}
          {ytdDecline && methodCard("only", { active: true, name: `${ytdYear} only`, sub: "most recent year, declining", amount: <Pennies n={ytdAnn / 12} size={9} fmt={fmt2} /> })}
          <div style={{ marginTop: 6 }}>
            <span style={{ fontSize: 24, fontWeight: 800, color: T.orange, letterSpacing: "-0.02em", fontFamily: FONT, fontVariantNumeric: "tabular-nums" }}>
              <Pennies n={override !== null ? override : stated ? incomeRowMonthly(inc) : monthly} size={11} fmt={fmt2} />
            </span>
            <span style={{ fontSize: 12, fontWeight: 600, color: T.textTertiary, fontFamily: FONT }}>/mo qualifying</span>
          </div>
          <div style={{ fontSize: 12, color: T.textSecondary, lineHeight: 1.5, fontFamily: FONT }}>
            {override !== null
              ? <>Set by hand. The method above works out to {fmt(monthly)}/mo; relock the monthly figure to use it.</>
              : stated
                ? <>Stated on the application. Enter a year above and it switches to the average.</>
                : mathLine}
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Component row inside an expanded employer block ────────────────
function ComponentRow({
  inc, isExpanded, onToggleExpand, updateIncome, removeIncome, setPaystubThru,
  monthsElapsed, T, fmt, fmt2, ACCENT, isDesktop = true,
  isFirst = true, isLast = true, isBorrower = false, Note,
}) {
  const meta = payTypeLabel(inc.payType);
  const isVar = meta.variable;
  const mo = computeMoIncome(inc);
  const sel = incomeMethodOf(inc);
  // Variable pay carrying a stated figure and no history yet (an import from
  // the application): it counts as stated until a year is entered.
  const stated = isVar && sel === "Amount";
  const methodLabel = stated ? "Stated, no history yet" : (SELECTION_METHODS.find(m => m.value === sel) || {}).label;
  const decline = isVar ? declineOf(inc) : null;
  const declining = !!decline;

  // When the pay type is changed by hand, start the row on that type's
  // default: averaging for variable pay, amount × frequency for fixed. Not on
  // mount: opening a file never rewrites it, and the engine already reads a
  // saved pick the pay type doesn't allow as the nearest allowed one.
  const lastPayType = useRef(inc.payType);
  useEffect(() => {
    if (lastPayType.current === inc.payType) return;
    lastPayType.current = inc.payType;
    const want = isVar
      ? (availableMethodsFor(inc.payType, inc.frequency).includes(inc.selection) ? inc.selection : defaultIncomeMethod(inc.payType, inc.frequency))
      : "Amount";
    if (want !== inc.selection) updateIncome(inc.id, "selection", want);
    // Switched to averaged pay with nothing entered yet: open the years panel,
    // the only place its figures go (Gina 2026-12-03 couldn't find it behind
    // the arrow and the row's "computed" cell).
    // A tax return pay type always opens onto its calculator (Chris 2027-01-01).
    if (isVar && !isExpanded && (isBizPay(inc.payType) || !groupHasValue([inc]))) onToggleExpand();
  }, [inc.payType]); // eslint-disable-line react-hooks/exhaustive-deps

  // Year-span suffix for the method chip — e.g. "· '24–'25" for a
  // 2-yr avg over 2024–2025. Helps the broker confirm at a glance
  // which calendar years are in the qualifying calc without
  // expanding the panel. Audit-trail visibility per the LLM Council.
  const cy = new Date().getFullYear();
  const py1Y = firstYearOf(inc);
  const py2Y = py1Y === (inc.py1Year || (cy - 1)) && !bizOf(inc)?.on ? inc.py2Year || (cy - 2) : py1Y - 1;
  const yy = (y) => String(y).slice(-2);
  let yearSpan = "";
  const prevDecline = decline?.kind === "prior";
  // When declining, the 2-year methods compute as 1-year only.
  // Reflect that in the year-span chip so the broker doesn't think
  // they're getting a 2-year average when the math protects against it.
  // A once-a-year bonus already paid this year is the most recent year.
  const paidThisYear = isVar && lumpSumPaid({ ytd: inc.ytd, lumpSum: isLumpSumIncome(inc) });
  const ytdY = inc.ytdThru ? Number(String(inc.ytdThru).slice(0, 4)) || cy : cy;
  if (decline?.kind === "ytd") yearSpan = ` · '${yy(cy)} only (declining)`;
  else if (paidThisYear && sel === "1Y+") yearSpan = ` · '${yy(ytdY)}`;
  else if (paidThisYear && sel === "2Y+") yearSpan = ` · '${yy(py1Y)}–'${yy(ytdY)}`;
  else if (isVar && (sel === "1Y+")) yearSpan = ` · '${yy(py1Y)}`;
  else if (isVar && (sel === "2Y+")) {
    if (prevDecline) {
      yearSpan = ` · '${yy(py1Y)} (declining)`;
    } else {
      const lo = Math.min(py1Y, py2Y), hi = Math.max(py1Y, py2Y);
      yearSpan = ` · '${yy(lo)}–'${yy(hi)}`;
    }
  }
  else if (isVar && (sel === "1Y_YTD")) yearSpan = ` · '${yy(py1Y)} + YTD`;
  else if (isVar && (sel === "2Y_YTD")) {
    if (prevDecline) {
      yearSpan = ` · '${yy(py1Y)} + YTD (declining)`;
    } else {
      const lo = Math.min(py1Y, py2Y), hi = Math.max(py1Y, py2Y);
      yearSpan = ` · '${yy(lo)}–'${yy(hi)} + YTD`;
    }
  }

  // Subline removed (2026-05-05) — was redundant with the inline
  // averaging-method chip and the pay-type dropdown right below.
  const dotColor = isVar ? T.orange : ACCENT;

  // V2 redesign (2026-05-05) — Assets-style tabular pill row.
  // Uniform 8-column grid for both variable and non-variable rows so
  // they align in a clean ledger-style table inside the expanded
  // employer card.
  // Columns: chevron · pay type · years · amount · freq · verified · $/mo · remove
  // Controls match the Assets / Debts tables (Inp / Sel sm): inputBg
  // ground, inputBorder hairline, 12px radius, ~38px tall.
  const pillSelect = (extra = {}) => ({
    width: "100%", padding: "0 12px", fontSize: 13, fontWeight: 500,
    border: `1px solid ${T.inputBorder}`, borderRadius: 12, height: 38,
    background: T.inputBg, color: T.text,
    fontFamily: FONT, cursor: "pointer", outline: "none",
    WebkitAppearance: "none", boxSizing: "border-box",
    ...extra,
  });
  const pillInputWrap = {
    background: T.inputBg, borderRadius: 12,
    border: `1px solid ${T.inputBorder}`,
    height: 38, padding: "0 12px", boxSizing: "border-box",
    display: "flex", alignItems: "center", gap: 4,
  };
  // Verified pill color logic (2026-05-05):
  // - Documentary verification (Paystub, W-2, Tax Return, Award Letter,
  //   Bank Statement, Grant doc, etc.) → green = solid documentation.
  // - "Verbal" / "Application" (stated on the 1003) → amber = self-reported,
  //   lender accepts but warrants caution.
  // - "" (not set) → amber dashed = not verified yet.
  const isVerbal = inc.verifiedBy === "Verbal" || inc.verifiedBy === "Application";
  const isDocVerified = !!inc.verifiedBy && !isVerbal;
  const verifiedInk = isDocVerified ? T.green : T.orange;
  const verifiedBg = isDocVerified ? `${T.green}10` : `${T.orange}08`;
  const verifiedPillStyle = {
    width: "100%", padding: "0 12px", fontSize: 12, height: 38,
    borderRadius: 9999, fontFamily: FONT, fontWeight: 500, boxSizing: "border-box",
    cursor: "pointer", outline: "none",
    color: verifiedInk,
    background: verifiedBg,
    border: isDocVerified
      ? `1px solid ${T.green}55`
      : (isVerbal
          ? `1px solid ${T.orange}55`
          : `0.5px dashed ${T.orange}50`),
  };

  // ── Shared building blocks, composed into a desktop ledger grid or a
  //    two-line mobile stack (B4: 375px must not overflow horizontally). ──

  // Chevron — variable rows only. Subtle: 22×22 tile with very light
  // orange tint, 11px glyph. Salary/Hourly rows have no chevron.
  const chevronEl = isVar ? (
    <button
      onClick={(e) => { e.stopPropagation(); onToggleExpand(); }}
      title={isExpanded ? "Hide averaging detail" : "Show averaging detail"}
      aria-label={isExpanded ? "Hide averaging detail" : "Show averaging detail"}
      aria-expanded={isExpanded}
      style={{
        // Plain chevron, same as the employer / other-income rows (Christo
        // 2026-09-24: "make the bonus averaging arrow match the others").
        width: 28, height: 28, padding: 0, flexShrink: 0,
        background: "transparent",
        border: "none",
        color: T.textSecondary, fontSize: 18,
        cursor: "pointer", display: "flex",
        alignItems: "center", justifyContent: "center",
        transform: `rotate(${isExpanded ? 0 : -90}deg)`,
        transition: "transform 0.2s",
      }}>▾</button>
  ) : null;

  const payTypeEl = (extra) => (
    <select
      value={inc.payType}
      onChange={(e) => updateIncome(inc.id, "payType", e.target.value)}
      style={pillSelect(extra)}>
      <PayTypeOptions />
    </select>
  );

  // Active method + year span as a compact amber chip (variable only).
  // A tap opens the years panel, where the figures are typed.
  const methodChipEl = (
    <button type="button" onClick={(e) => { e.stopPropagation(); onToggleExpand(); }} style={{
      fontSize: 11, color: T.orange, fontFamily: FONT, fontWeight: 500,
      padding: "9px 12px", background: `${T.orange}08`,
      border: `1px solid ${T.orange}33`, borderRadius: 9999, cursor: "pointer",
      whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis",
      textAlign: "center", minWidth: 0, boxSizing: "border-box",
    }} title={`${methodLabel}${yearSpan}: ${isExpanded ? "hide" : "enter or change"} the years`}>
      {/* Phone column is ~100px — show the method alone; the year span
          stays on desktop and in the tooltip / averaging panel. */}
      {methodLabel}{isDesktop ? (yearSpan.replace(" · ", " · ").trim() || "") : ""}
    </button>
  );

  // Amount — non-variable uses an editable pill; variable shows
  // "computed" italic since amount comes from the averaging panel.
  const amountEl = (extra) => (
    <div style={{ ...pillInputWrap, ...extra }}>
      <span style={{ color: T.textSecondary, fontSize: 14, fontWeight: 600 }}>$</span>
      <MoneyInput value={inc.amount} onChange={(v) => updateIncome(inc.id, "amount", v)} ariaLabel="Income amount" style={{
          background: "transparent", border: "none", outline: "none",
          flex: 1, fontSize: 14, fontWeight: 600, color: T.text, fontFamily: FONT,
          minWidth: 0, padding: 0, fontVariantNumeric: "tabular-nums",
        }} />
    </div>
  );

  // Frequency — important for both variable and non-variable. For
  // variable rows it's metadata (annual vs. quarterly bonus changes the
  // YTD eligibility per Fannie/Freddie); for non-variable rows it drives
  // the toMonthly() conversion.
  const freqEl = (extra) => (
    <select value={inc.frequency || "Annual"}
      onChange={(e) => updateIncome(inc.id, "frequency", e.target.value)}
      style={pillSelect(extra)}>
      {FREQ_OPTIONS.map(f => <option key={f.value} value={f.value}>{f.label}</option>)}
    </select>
  );

  // Verified-by and the monthly override are LO/underwriter attestations —
  // read-only on a borrower's share link so nobody self-certifies income.
  const verifiedEl = (extra) => isBorrower ? (
    <span style={{ ...verifiedPillStyle, ...extra, cursor: "default", display: "inline-flex", alignItems: "center" }}>
      {(VERIFIED_BY_OPTIONS.find(v => v.value === (inc.verifiedBy || "")) || {}).label || "not verified"}
    </span>
  ) : (
    <select
      value={inc.verifiedBy || ""}
      onChange={(e) => updateIncome(inc.id, "verifiedBy", e.target.value)}
      style={{ ...verifiedPillStyle, ...extra }}>
      {VERIFIED_BY_OPTIONS.map(v =>
        <option key={v.value} value={v.value} style={{ color: T.text, background: T.inputBg }}>{v.label || "not verified"}</option>
      )}
    </select>
  );

  // Monthly + underwriter override. The lock unlocks a $/mo field for the
  // figure UW says they're using (e.g. a bonus average they computed); it
  // replaces the computed monthly everywhere (totals, DTI). Re-lock = back to
  // the computed figure.
  const moOv = moOverrideOf(inc);
  const lockBtn = isBorrower ? null : (
    <button
      onClick={() => updateIncome(inc.id, "moOverride", moOv === null ? Math.round(mo * 100) / 100 : null)}
      title={moOv === null ? "Override: enter the monthly income underwriting is using" : "Remove override, use the computed monthly"}
      aria-label={moOv === null ? "Override monthly income" : "Remove monthly override"}
      style={{
        background: "none", border: "none", padding: 0, cursor: "pointer", flexShrink: 0,
        color: moOv === null ? T.textTertiary : ACCENT, fontSize: 12, lineHeight: 1,
        width: 16, display: "inline-flex", justifyContent: "center",
      }}><Icon name={moOv === null ? "lock" : "unlock"} size={13} /></button>
  );
  const moEl = (moOv === null || isBorrower) ? (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "flex-end", gap: 6, whiteSpace: "nowrap" }}>
      <span>
        <span style={{ fontFamily: FONT, fontWeight: 600, fontSize: 13, color: mo > 0 ? T.orange : T.textTertiary }}>
          <Pennies n={mo} size={9} fmt={fmt2} />
        </span>
        <span style={{ fontSize: 10, color: T.textTertiary, fontFamily: FONT, marginLeft: 2 }}>/mo</span>
      </span>
      {lockBtn}
    </div>
  ) : (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "flex-end", gap: 6, whiteSpace: "nowrap" }} title="Underwriter override">
      <div style={{ display: "flex", alignItems: "center", gap: 2, border: `1px solid ${ACCENT}66`, borderRadius: 9999, padding: "3px 8px", background: `${ACCENT}0d`, minWidth: 0 }}>
        <span style={{ fontSize: 12, color: T.textSecondary, fontFamily: FONT }}>$</span>
        <MoneyInput value={moOv} autoFocus onChange={(v) => updateIncome(inc.id, "moOverride", v)} onClear={() => updateIncome(inc.id, "moOverride", null)} ariaLabel="Monthly income override" style={{
          width: 64, background: "transparent", border: "none", outline: "none", padding: 0, textAlign: "right",
          fontFamily: FONT, fontWeight: 600, fontSize: 13, color: ACCENT, fontVariantNumeric: "tabular-nums",
        }} />
        <span style={{ fontSize: 10, color: T.textTertiary, fontFamily: FONT }}>/mo</span>
      </div>
      {lockBtn}
    </div>
  );

  // Remove — bare × glyph, matches Assets row pattern.
  const removeEl = (
    <button onClick={() => removeIncome(inc.id)}
      aria-label="Remove this component"
      title="Remove this component"
      style={{
        background: "transparent", border: "none",
        color: T.textTertiary, cursor: "pointer",
        fontSize: 16, padding: 0, lineHeight: 1,
        width: 22, height: 22, flexShrink: 0,
        display: "flex", alignItems: "center", justifyContent: "center",
      }}>×</button>
  );

  const rowBg = "transparent";
  const rowBorder = isFirst ? "none" : `1px solid ${T.separator}`;

  return (
    <div>
      {isDesktop ? (
        /* Tabular row — flat, no surrounding card border. Top divider on
           every row except the first within the expanded employer.
           Columns: chevron · pay type · years · amount · freq · verified
           · $/mo · remove */
        <div
          style={{
            display: "grid",
            gridTemplateColumns: INCOME_ROW_COLS,
            gap: 8, alignItems: "center", padding: "10px 16px",
            borderTop: rowBorder, background: rowBg,
          }}>
          {chevronEl || <div />}
          {payTypeEl()}
          {isVar ? methodChipEl : (
            <span style={{ color: T.textTertiary, fontSize: 12, padding: "0 6px" }}>—</span>
          )}
          {isVar && !stated ? (
            groupHasValue([inc]) ? (
              <span style={{ color: T.textTertiary, fontSize: 11, fontStyle: "italic", padding: "0 6px" }}>
                computed
              </span>
            ) : (
              <button type="button" onClick={(e) => { e.stopPropagation(); if (!isExpanded) onToggleExpand(); }}
                style={{ background: "none", border: "none", padding: "0 6px", cursor: "pointer", color: T.orange, fontSize: 12, fontWeight: 600, fontFamily: FONT, textAlign: "left" }}>
                Enter years
              </button>
            )
          ) : amountEl()}
          {freqEl()}
          {verifiedEl()}
          {moEl}
          {removeEl}
        </div>
      ) : (
        /* Mobile stack — line 1: chevron · pay type · $/mo · remove;
           line 2: wrapped pills (method / amount · freq · verified). */
        <div style={{ padding: "8px 14px 10px", borderTop: rowBorder, background: rowBg }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            {chevronEl}
            {payTypeEl({ flex: 1, width: "auto", minWidth: 0 })}
            {moEl}
            {removeEl}
          </div>
          {/* Three fixed columns: amount (or method) · frequency · verified.
              Verified lands on the right edge, under the $/mo figure
              (Christo 2026-09-23) rather than wrapping to its own line. */}
          <div style={{
            // Verified gets the widest share, no indent and a slim drawn
            // arrow, so "Work Number" / "Written VOE" read whole at 375px
            // (Chris 2026-12-15); the native arrow ate a third of the pill.
            display: "grid", gridTemplateColumns: "1fr 1fr 1.2fr", alignItems: "center",
            gap: 6, marginTop: 8,
          }}>
            {isVar && !stated ? methodChipEl : amountEl({ padding: "0 10px", minWidth: 0 })}
            {freqEl({ padding: "0 8px", minWidth: 0 })}
            {verifiedEl({
              padding: "0 18px 0 9px", minWidth: 0,
              WebkitAppearance: "none", appearance: "none",
              background: `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='10' height='6'><path d='M1 1l4 4 4-4' fill='none' stroke='${verifiedInk}' stroke-width='1.6' stroke-linecap='round' stroke-linejoin='round'/></svg>`)}") no-repeat right 7px center, ${verifiedBg}`,
            })}
          </div>
        </div>
      )}

      {/* Inline averaging panel for variable pay (under the row). */}
      {isVar && isExpanded && inc.payType === "Self-Employment" && (
        <div style={{ borderTop: `1px solid ${T.separator}`, padding: isDesktop ? "12px 18px 12px 48px" : "12px 14px", display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
          <span style={{ fontSize: 13, fontWeight: 600, color: T.text, fontFamily: FONT, marginRight: 4, flexBasis: isDesktop ? "auto" : "100%" }}>Which return is it on?</span>
          {[["Sch-C", "Schedule C"], ["1120-S", "S-Corp (1120-S)"], ["1065", "Partnership (1065)"], ["1120", "Corporation (1120)"]].map(([v, l]) => (
            <button key={v} type="button" onClick={() => updateIncome(inc.id, "payType", v)} style={{ padding: isDesktop ? "6px 14px" : "10px 14px", borderRadius: 9999, fontSize: 12, fontWeight: 600, fontFamily: FONT, cursor: "pointer", border: `1px solid ${T.inputBorder}`, background: T.inputBg, color: ACCENT, whiteSpace: "nowrap" }}>{l}</button>
          ))}
        </div>
      )}
      {isVar && isExpanded && isBizPay(inc.payType) && (
        <BizIncome inc={inc} updateIncome={updateIncome} T={T} fmt={fmt} fmt2={fmt2} ACCENT={ACCENT} isDesktop={isDesktop} override={moOverrideOf(inc)} Note={Note} />
      )}
      {isVar && isExpanded && !isBizPay(inc.payType) && (
        <VariableCalcPanel
          inc={inc} updateIncome={updateIncome} setPaystubThru={setPaystubThru}
          T={T} fmt={fmt} fmt2={fmt2} ACCENT={ACCENT} isDesktop={isDesktop} Note={Note}
        />
      )}
    </div>
  );
}

// A tax return row shows its calculator until someone folds it (Chris
// 2027-01-01); any other pay row stays folded until opened.
const componentOpen = (state, c) => state[c.id] ?? isBizPay(c.payType);

// ─── Employer group (top-level row + chevron-expand component list) ──
function EmployerGroup({
  source, components, borrowerNum, isExpanded, onToggleExpand,
  componentExpandState, toggleComponentExpand,
  updateIncome, addIncome, removeIncome, onSourceRename,
  monthsElapsed, T, fmt, fmt2, ACCENT, isDesktop = true, isBorrower = false, Note, rowW = 0,
}) {
  // Layout goes by the room the row really has (the Ops side panel and the
  // split-view pane are narrow on a desktop). Unmeasured: fall back to the
  // breakpoint.
  const wide = rowW > 0 ? rowW >= 820 : isDesktop;
  // Local edit state for the source field. Committing on every keystroke
  // would re-key the group (because grouping is by source), destroy the
  // input, and lose focus — so the user could only type one character
  // at a time. Buffer locally; commit on blur or Enter.
  const [draftSource, setDraftSource] = useState(source || "");
  const [confirmRemove, setConfirmRemove] = useState(false);
  useEffect(() => { setDraftSource(source || ""); }, [source]);
  const commitSource = () => {
    if (draftSource !== (source || "")) {
      // Renaming re-keys the group (`${borrower}::${source}`) — carry the
      // expand state over to the new key first so the card doesn't
      // collapse mid-edit.
      if (onSourceRename) onSourceRename(draftSource);
      components.forEach(c => updateIncome(c.id, "source", draftSource));
    }
  };

  const totalMo = components.reduce(
    (s, c) => s + computeMoIncome(c),
    0,
  );

  // Current vs. Previous employer status — derived from whether ANY
  // component in the group has an `end` date set. Toggling is a
  // group-level action: setting "Previous" stamps today's date on
  // every component's `end`; clearing it back to "Current" wipes
  // them all. For mortgage qualification the distinction matters —
  // current employers anchor the YTD slot; previous employers
  // contribute history without YTD annualization.
  const isPrevious = components.some(c => c.end && c.end !== "");
  const togglePrevEmployer = () => {
    if (isPrevious) {
      components.forEach(c => updateIncome(c.id, "end", ""));
    } else {
      const today = todayLocal();
      components.forEach(c => updateIncome(c.id, "end", today));
    }
  };
  const endDate = components.find(c => c.end)?.end || "";

  // Common employer subtitle: pull a representative job title or fallback.
  // For now we don't store a title separately, so use the source field with
  // the start date if available.
  const firstStart = components.find(c => c.start)?.start || "";
  // Most recent paystub date, one per employer (kept on every row).
  const paystubThru = components.find(c => c.ytdThru)?.ytdThru || "";
  const tenure = tenureLabel(firstStart, endDate);
  const partCount = `${components.length} component${components.length === 1 ? "" : "s"}`;
  // Opened header: "Since Oct 29, 2016 · 10.1 yr", or both dates for a previous employer.
  const sinceLine = !firstStart ? partCount
    : isPrevious && endDate ? `${longDate(firstStart)} to ${longDate(endDate)}${tenure ? ` · ${tenure}` : ""}`
    : `Since ${longDate(firstStart)}${tenure ? ` · ${tenure}` : ""}`;

  const nameSize = wide ? 20 : 18;
  const totalSize = wide ? 20 : 17;

  // Bigger than the averaging rows' own chevrons (Chris 2026-12-02): this one
  // opens the whole employer.
  const chevron = (
    <span aria-hidden="true" style={{
      color: T.textSecondary, flexShrink: 0,
      display: "flex", alignItems: "center", justifyContent: "center",
      width: 36, height: 36,
      transition: "transform 0.2s",
      transform: `rotate(${isExpanded ? 0 : -90}deg)`,
    }}>
      {/* Drawn, not the ▾ glyph: the glyph stays about 8px wide at any sane font size. */}
      <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><path d="M4.5 8.5h15L12 17.5z" /></svg>
    </span>
  );

  // Current / Previous as a read-only chip on the closed row; the opened
  // header carries the button that changes it.
  const statusChip = (
    <span style={{
      background: isPrevious ? `${T.textTertiary}14` : `${T.green}12`,
      color: isPrevious ? T.textSecondary : T.green,
      border: `1px solid ${isPrevious ? T.separator : T.green + "55"}`,
      fontSize: 10, fontWeight: 600, fontFamily: FONT, letterSpacing: 0.3,
      padding: "3px 9px", borderRadius: 9999, whiteSpace: "nowrap", flexShrink: 0,
    }}>{isPrevious ? "Previous" : "Current ✓"}</span>
  );

  const nameBlock = (
    <div style={{ minWidth: 0 }}>
      <div style={{
        fontSize: nameSize, fontWeight: 700, fontFamily: FONT, lineHeight: 1.15,
        color: source ? T.text : T.textTertiary, letterSpacing: "-0.02em",
        // A narrow row wraps the name rather than cut it: the total beside
        // it carries cents now and is about 22px wider (Chris 2026-12-15).
        ...(wide
          ? { whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }
          : { whiteSpace: "normal", overflowWrap: "anywhere" }),
      }}>{source || "Unnamed employer"}</div>
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 6 }}>
        {statusChip}
        {tenure && <span style={{ fontSize: 12, color: T.textTertiary, fontFamily: FONT, whiteSpace: "nowrap" }}>{tenure}</span>}
      </div>
    </div>
  );

  const totalBlock = (
    <div style={{ textAlign: "right", flexShrink: 0 }}>
      <div style={{ whiteSpace: "nowrap" }}>
        <span style={{ fontFamily: FONT, fontWeight: 700, fontSize: totalSize, color: T.text, letterSpacing: "-0.02em" }}>
          <Pennies n={totalMo} size={wide ? 12 : 11} fmt={fmt2} />
        </span>
        <span style={{ fontSize: 12, color: T.textTertiary, fontFamily: FONT, marginLeft: 2 }}>/mo</span>
      </div>
      {isPrevious && (
        <div style={{ fontSize: 11, color: T.textTertiary, fontFamily: FONT, marginTop: 2 }}>history only</div>
      )}
    </div>
  );

  // What the employer is made of: each kind of pay, its monthly figure and how
  // it is counted. Four across with room, three on a tighter row, two on a phone.
  const partCols = wide ? (rowW >= 1040 || rowW === 0 ? 4 : 3) : (rowW >= 520 ? 3 : 2);
  const partsBlock = (
    <div style={{ display: "grid", gridTemplateColumns: `repeat(${partCols}, minmax(0, 1fr))`, rowGap: 10, columnGap: wide ? 0 : 14, minWidth: 0 }}>
      {components.map((c) => {
        const how = countedAs(c);
        return (
          <div key={c.id} style={{
            minWidth: 0,
            borderLeft: `${wide ? 1 : 2}px solid ${T.separator}`,
            padding: wide ? "2px 14px" : "1px 0 1px 10px",
          }}>
            <div style={{
              fontFamily: MONO, fontSize: 10, fontWeight: 600, letterSpacing: "0.08em", textTransform: "uppercase",
              color: T.textTertiary, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis",
            }}>{payTypeLabel(c.payType).label}</div>
            <div style={{ fontFamily: FONT, fontSize: 15, fontWeight: 600, color: T.text, marginTop: 3, whiteSpace: "nowrap" }}>
              <Pennies n={computeMoIncome(c)} size={10} fmt={fmt2} /><span style={{ fontSize: 11, fontWeight: 400, color: T.textTertiary, marginLeft: 2 }}>/mo</span>
            </div>
            <div style={{
              fontFamily: FONT, fontSize: 11, marginTop: 1,
              color: how.warn ? T.orange : T.textTertiary, fontWeight: how.warn ? 600 : 400,
              whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis",
            }}>{how.text}</div>
          </div>
        );
      })}
    </div>
  );

  return (
    <div style={{ background: T.card, opacity: isPrevious && !isExpanded ? 0.58 : 1 }}>
      {!isExpanded ? (
        /* ── Closed row (Chris 2026-12-02, picked from side-by-side mockups):
              the name leads, the middle of the row shows what the employer is
              made of, the total and a larger chevron sit on the right. A row
              without the room stacks: name and total, then the parts. ── */
        wide ? (
          <div onClick={onToggleExpand} style={{
            display: "grid", gridTemplateColumns: "minmax(190px, 1fr) minmax(0, 2.6fr) minmax(140px, 0.8fr) 36px",
            gap: 20, alignItems: "center", padding: "14px 12px 14px 16px", cursor: "pointer",
          }}>
            {nameBlock}
            {partsBlock}
            {totalBlock}
            {chevron}
          </div>
        ) : (
          <div onClick={onToggleExpand} style={{ padding: "12px 8px 14px 14px", cursor: "pointer" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <div style={{ flex: 1, minWidth: 0 }}>{nameBlock}</div>
              {totalBlock}
              {chevron}
            </div>
            <div style={{ marginTop: 12, paddingRight: 6 }}>{partsBlock}</div>
          </div>
        )
      ) : (
      /* ── Opened header — one centered line: editable name ·
            Current/Previous pill · since · $/mo · chevron. Without the
            room, the since line drops underneath, indented to line up with
            the name text (Christo 2026-09-23: the three used to sit at
            different heights on mobile). ── */
      <div onClick={onToggleExpand}
        style={{
          padding: wide ? "10px 12px 10px 10px" : "10px 8px 10px 8px", cursor: "pointer",
          borderBottom: `1px solid ${T.separator}`,
        }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
          {/* Editable employer name */}
          <div style={{
            display: "flex", alignItems: "center", gap: 6,
            border: `1px dashed ${draftSource ? "transparent" : ACCENT + "55"}`,
            borderRadius: 6, padding: "2px 6px",
            background: draftSource ? "transparent" : `${ACCENT}06`,
            transition: "all 0.15s",
            minWidth: 0, flex: "0 1 auto",
          }}>
            <input
              type="text"
              value={draftSource}
              placeholder="Click to name this employer"
              // Size to the name so the Current pill hugs it instead of
              // floating after a fixed-width box.
              size={Math.max(4, (draftSource || "Click to name this employer").length)}
              onChange={(e) => setDraftSource(e.target.value)}
              onBlur={commitSource}
              onKeyDown={(e) => { if (e.key === "Enter") { commitSource(); e.target.blur(); } }}
              onClick={(e) => e.stopPropagation()}
              style={{
                fontSize: nameSize, fontWeight: 700, color: T.text,
                fontFamily: FONT, border: "none", outline: "none",
                background: "transparent", padding: 0, width: "auto",
                letterSpacing: "-0.02em", minWidth: 0, maxWidth: "100%",
              }}
            />
            {!draftSource && (
              <span style={{ color: ACCENT, fontSize: 11, opacity: 0.7, flexShrink: 0 }}>✎</span>
            )}
          </div>
          {/* Current / Previous toggle pill — sits immediately right of
              the employer name (Christo, 2026-05-05). */}
          <button
            onClick={(e) => { e.stopPropagation(); togglePrevEmployer(); }}
            title={isPrevious ? "Mark this as your current employer" : "Mark this as a previous employer"}
            style={{
              background: isPrevious ? `${T.textTertiary}14` : `${T.green}12`,
              color: isPrevious ? T.textSecondary : T.green,
              border: isPrevious
                ? `1px solid ${T.separator}`
                : `1px solid ${T.green}55`,
              fontSize: 10, fontWeight: 600, fontFamily: FONT,
              padding: "4px 10px", borderRadius: 9999,
              cursor: "pointer", letterSpacing: 0.3,
              textAlign: "center", whiteSpace: "nowrap",
              flexShrink: 0,
            }}>
            {isPrevious ? "Previous" : "Current ✓"}
          </button>
          {wide && (
            <span style={{ fontSize: 12, color: T.textTertiary, fontFamily: FONT, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", minWidth: 0 }}>
              {sinceLine}
            </span>
          )}
          <div style={{ flex: 1 }} />
          <div style={{ textAlign: "right", flexShrink: 0, whiteSpace: "nowrap" }}>
            <span style={{ fontFamily: FONT, fontWeight: 700, fontSize: totalSize, color: T.text, letterSpacing: "-0.02em" }}>
              <Pennies n={totalMo} size={wide ? 12 : 11} fmt={fmt2} />
            </span>
            <span style={{ fontSize: 12, color: T.textTertiary, fontFamily: FONT, marginLeft: 2 }}>/mo</span>
          </div>
          {chevron}
        </div>
        {!wide && (
          <div style={{ fontSize: 12, color: T.textTertiary, marginTop: 2, fontFamily: FONT, paddingLeft: 7 }}>
            {sinceLine}
          </div>
        )}
      </div>
      )}

      {/* Expanded employer — Assets-style tabular layout. Column
          header row prints once (desktop only — mobile rows stack),
          components map into flat rows of pill-style controls. */}
      {isExpanded && (
        <div>
          {/* Employment dates (restored 2026-09-24, dropped in the table
              restyle). Stored per component; edits apply to every component
              of this employer. Blank end date = current employer. */}
          {(() => {
            const start = firstStart;
            const end = endDate;
            // Tax returns have no paystub: the date is asked only when some
            // other kind of pay is on this employer.
            const returnsOnly = components.every(c => isSelfEmployedPay(c.payType));
            const hasYtdPay = components.some(c => payTypeLabel(c.payType).variable && !isLumpSumIncome(c) && !isSelfEmployedPay(c.payType));
            const setAll = (field, v) => components.forEach(c => updateIncome(c.id, field, v));
            const toDate = (v) => { const [y, m, d] = String(v).split("-").map(Number); return y ? new Date(y, (m || 1) - 1, d || 1) : null; };
            const sd = toDate(start), ed = end ? toDate(end) : new Date();
            const yrs = sd && ed && ed >= sd ? (ed - sd) / (365.25 * 864e5) : null;
            const dateInp = {
              padding: "6px 12px", borderRadius: 9999, border: `1px solid ${T.inputBorder || T.separator}`,
              background: T.inputBg || "transparent", color: T.text, fontSize: 13, fontFamily: FONT, outline: "none",
            };
            const lbl = { fontFamily: MONO, fontSize: 10, letterSpacing: "0.06em", textTransform: "uppercase", color: T.textTertiary };
            return (
              <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: isDesktop ? 16 : 10, padding: "12px 16px 4px" }}>
                <label style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <span style={lbl}>Start date</span>
                  <input type="date" aria-label="Employer start date" value={start} max={end || undefined} onChange={(e) => setAll("start", e.target.value)} style={dateInp} />
                </label>
                {/* Current employer has no end date (Christo 2026-11-29): the
                    field only shows once the header pill says Previous. */}
                {end && (
                  <label style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <span style={lbl}>End date</span>
                    <input type="date" aria-label="Employer end date" value={end} min={start || undefined}
                      onChange={(e) => { if (e.target.value) setAll("end", e.target.value); }} style={dateInp} />
                  </label>
                )}
                {yrs !== null && (
                  <span style={{ fontSize: 12, color: T.textSecondary, fontFamily: FONT, fontVariantNumeric: "tabular-nums" }}>
                    {yrs.toFixed(2)} yr{end ? "" : " to date"}
                  </span>
                )}
                {/* Most recent paystub (Christo 2026-12-02): the pay period end
                    date the year-to-date figures run through. Year-to-date pay
                    is annualized over January 1 to this date, so overtime at
                    $40k through Nov 15 is not read as a full 12 months. One
                    date per employer, kept on every row of it. */}
                {!end && !returnsOnly && (
                  <label style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <span style={lbl}>Paystub through</span>
                    <input type="date" aria-label="Most recent paystub date" value={paystubThru} max={todayLocal()}
                      onChange={(e) => setAll("ytdThru", e.target.value)} style={dateInp} />
                  </label>
                )}
                {!end && paystubThru && !returnsOnly && (
                  <span style={{ fontSize: 12, color: T.textSecondary, fontFamily: FONT, fontVariantNumeric: "tabular-nums" }}>
                    {monthsLabel(ytdMonthsOf({ ytdThru: paystubThru }))} mo of year-to-date
                  </span>
                )}
                {!end && !paystubThru && hasYtdPay && (
                  <span style={{ fontSize: 12, color: T.orange, fontFamily: FONT }}>
                    No paystub date: year-to-date is read as running through this month.
                  </span>
                )}
              </div>
            );
          })()}
          {/* Column headers — same 8-col grid as ComponentRow rows */}
          {isDesktop && (
            <div style={{
              display: "grid",
              gridTemplateColumns: INCOME_ROW_COLS,
              gap: 8, padding: "10px 16px 8px",
              fontSize: 10, color: T.textTertiary,
              fontWeight: 700, letterSpacing: 1,
              textTransform: "uppercase", fontFamily: FONT,
              borderBottom: `1px solid ${T.separator}`,
            }}>
              <div></div>
              <div>Pay type</div>
              <div>Years</div>
              <div>Amount</div>
              <div>Frequency</div>
              <div>Verified</div>
              <div style={{ textAlign: "right" }}>Monthly</div>
              <div></div>
            </div>
          )}

          {components.map((c, idx) => (
            <ComponentRow
              key={c.id}
              inc={c}
              isExpanded={componentOpen(componentExpandState, c)}
              onToggleExpand={() => toggleComponentExpand(c.id, componentOpen(componentExpandState, c))}
              updateIncome={updateIncome}
              removeIncome={removeIncome}
              setPaystubThru={(v) => components.forEach(x => updateIncome(x.id, "ytdThru", v))}
              monthsElapsed={monthsElapsed}
              T={T} fmt={fmt} fmt2={fmt2} ACCENT={ACCENT} isDesktop={isDesktop}
              isBorrower={isBorrower} Note={Note}
              isFirst={idx === 0}
              isLast={idx === components.length - 1}
            />
          ))}

          {/* + Add Income Type — full-width light-blue dashed bar */}
          <div style={{ padding: "10px 16px 4px" }}>
            <button
              onClick={() => addIncome(borrowerNum, source, paystubThru ? { ytdThru: paystubThru } : {})}
              style={{
                padding: 12, width: "100%",
                fontSize: 13, fontWeight: 600, color: ACCENT,
                background: `${ACCENT}10`,
                border: `1px dashed ${ACCENT}44`,
                borderRadius: 10, cursor: "pointer", fontFamily: FONT,
                textAlign: "center",
              }}>+ Add Income Type</button>
          </div>

          {/* Per-employer subtotal row, matching the "Total Funds"
              row in the Assets section. */}
          <div style={{
            margin: "8px 16px 0", padding: "12px 0",
            borderTop: `2px solid ${T.separator}`,
            display: "flex", justifyContent: "space-between", alignItems: "center",
            fontSize: 13, fontFamily: FONT, fontWeight: 700,
          }}>
            <span style={{ color: T.textSecondary, fontWeight: 600 }}>{source || "Employer"} total</span>
            <span style={{ color: isPrevious ? T.textTertiary : T.orange, fontVariantNumeric: "tabular-nums" }}>
              <Pennies n={totalMo} size={9} fmt={fmt2} />
              <span style={{ color: T.textTertiary, fontWeight: 600, fontSize: 11, marginLeft: 2 }}>/mo</span>
            </span>
          </div>

          {/* Remove the whole employer (Chris 2026-12-15: there was no way
              to, short of deleting each pay type). Asks once, since it takes
              every pay type with it. */}
          <div style={{ display: "flex", justifyContent: "flex-end", alignItems: "center", gap: 10, flexWrap: "wrap", padding: "0 16px 12px", fontSize: 12, fontFamily: FONT }}>
            {!confirmRemove ? (
              <button onClick={() => setConfirmRemove(true)} style={{
                background: "none", border: "none", padding: "6px 0", cursor: "pointer",
                color: T.red, fontSize: 12, fontWeight: 600, fontFamily: FONT,
              }}>Remove employer</button>
            ) : (<>
              <span style={{ color: T.textSecondary }}>
                Remove {source || "this employer"}{components.length > 1 ? ` and its ${components.length} pay types` : ""}?
              </span>
              <button onClick={() => { setConfirmRemove(false); components.forEach(c => removeIncome(c.id)); }} style={{
                background: T.red, color: "#fff", border: "none", borderRadius: 9999,
                padding: "6px 14px", fontSize: 12, fontWeight: 600, fontFamily: FONT, cursor: "pointer",
              }}>Remove</button>
              <button onClick={() => setConfirmRemove(false)} style={{
                background: "none", border: `1px solid ${T.separator}`, borderRadius: 9999, color: T.text,
                padding: "6px 14px", fontSize: 12, fontWeight: 600, fontFamily: FONT, cursor: "pointer",
              }}>Keep</button>
            </>)}
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Main component ─────────────────────────────────────────────────
// Desktop component-row columns, shared by the header and every row.
// minmax(0, …) pins each column to its share: a bare `fr` grows to its
// content's min width, so each row (its own grid) sized differently and the
// pills drifted off the headers (Christo 2026-09-23).
const INCOME_ROW_COLS = "24px minmax(0, 1.25fr) minmax(0, 1.25fr) minmax(0, 1fr) minmax(0, 1fr) minmax(0, 1.1fr) minmax(80px, 0.8fr) 22px";

// Other-income sources — the URLA (Form 1003) section 1e list, so the
// type an LO picks maps 1:1 onto the application.
const OTHER_INCOME_TYPES = [
  "Alimony", "Assets as Income", "Automobile Allowance", "Boarder Income", "Capital Gains",
  "Child Support", "Disability", "Foster Care", "Housing or Parsonage",
  "Interest and Dividends", "Mortgage Credit Certificate",
  "Mortgage Differential Payments", "Notes Receivable", "Public Assistance",
  "Retirement (Pension, IRA)", "Royalty Payments", "Separate Maintenance",
  "Social Security", "Trust", "Unemployment Benefits", "VA Compensation",
  "Other",
];

const ASSET_INCOME_TYPE = "Assets as Income";
const DEFAULT_ASSET_PRESET = "freddie";
const presetPct = (preset, age) => ({
  deposit: preset.pct.deposit, securities: preset.pct.securities,
  retirement: assetIncomePct("Retirement", preset.pct, age),
});
const assetIncomeDefaults = (age) => {
  const pr = ASSET_INCOME_PRESETS.find(x => x.id === DEFAULT_ASSET_PRESET) || ASSET_INCOME_PRESETS[0];
  return { program: pr.id, assetIds: null };
};
const divisorLabel = (pr, termMonths) => {
  const r = pr.divisor === "term" ? `${termMonths} mo, loan term` : `${pr.divisor} mo`;
  return pr.nonRetDivisor ? `÷ ${pr.nonRetDivisor} mo non-retirement, ${r} retirement` : `÷ ${r}`;
};

// Assets as income (Christo 2026-11-29): pick the accounts, closing comes off
// first, then the program's haircut per account type, then ÷ its months. The
// result is written into the row's $/mo so it totals like any other income.
function AssetIncomePanel({ item, setItem, ctx, T, ACCENT, isDesktop }) {
  const { assets = [], cashToClose = 0, extraDeposit = 0, termMonths = 360, borrowerAge = null, fmt } = ctx || {};
  // A preset is always read live (so a later age entry re-applies Freddie's
  // 180/240 split); only "custom" uses the stored haircut and months.
  const preset = ASSET_INCOME_PRESETS.find(x => x.id === item.program) || null;
  const fallback = ASSET_INCOME_PRESETS.find(x => x.id === DEFAULT_ASSET_PRESET);
  const live = preset || (item.program === "custom" ? null : fallback);
  const liveDv = live ? programDivisors(live, borrowerAge, termMonths) : null;
  const pct = live ? presetPct(live, borrowerAge) : (item.pct || presetPct(fallback, borrowerAge));
  const divisor = liveDv ? liveDv.ret : (item.divisor ?? 240);
  const nonRetDivisor = liveDv ? liveDv.nonRet : (item.nonRetDivisor ?? divisor);
  const res = computeAssetIncome({ assets, assetIds: item.assetIds ?? null, extraDeposit, cashToClose, pct, divisor, nonRetDivisor, termMonths, borrowerAge });
  const monthly = Math.round(res.monthly * 100) / 100;
  useEffect(() => {
    if (Math.abs((Number(item.amount) || 0) - monthly) > 0.004) setItem(item.id, { amount: monthly });
  }, [monthly]); // eslint-disable-line react-hooks/exhaustive-deps
  const eligibleRows = res.rows.filter(r => r.eligible);
  const pickedIds = item.assetIds ?? null;
  const allOn = pickedIds === null;
  const toggle = (id) => {
    const cur = pickedIds === null ? eligibleRows.map(r => r.id) : pickedIds;
    const next = cur.some(x => String(x) === String(id)) ? cur.filter(x => String(x) !== String(id)) : [...cur, id];
    setItem(item.id, { assetIds: next.length === eligibleRows.length ? null : next });
  };
  const pickPreset = (id) => {
    if (id === "custom") { setItem(item.id, { program: "custom", pct, divisor: res.months, nonRetDivisor: res.nonRetMonths }); return; }
    if (ASSET_INCOME_PRESETS.some(x => x.id === id)) setItem(item.id, { program: id });
  };
  // Any edit switches to custom, carrying the numbers on screen over.
  const custom = (patch) => setItem(item.id, { program: "custom", pct, divisor: res.months, nonRetDivisor: res.nonRetMonths, ...patch });
  const setPct = (k, v) => custom({ pct: { ...pct, [k]: Math.max(0, Math.min(100, v)) / 100 } });
  const months = res.months;
  const nonRetMonths = res.nonRetMonths;
  const lbl = { fontFamily: MONO, fontSize: 10, letterSpacing: "0.06em", textTransform: "uppercase", color: T.textTertiary };
  const box = {
    height: 32, boxSizing: "border-box", borderRadius: 9999, border: `1px solid ${T.inputBorder}`,
    background: T.inputBg, color: T.text, fontFamily: FONT, fontSize: 13, outline: "none", padding: "0 10px",
  };
  const num = (v, on) => (
    <input type="number" inputMode="decimal" value={v} onChange={(e) => on(Number(e.target.value) || 0)}
      style={{ ...box, width: 64, textAlign: "right" }} />
  );
  const pctLabel = (x) => `${Math.round(x * 1000) / 10}%`;
  const age = Number(borrowerAge) > 0 ? Number(borrowerAge) : null;
  return (
    <div style={{ margin: "2px 0 10px", padding: "10px 12px", borderRadius: 12, border: `1px solid ${T.separator}`, background: T.card }}>
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 10, marginBottom: 10 }}>
        <span style={lbl}>Program</span>
        <select value={preset ? preset.id : "custom"} onChange={(e) => pickPreset(e.target.value)}
          aria-label="Assets as income program" style={{ ...box, flex: isDesktop ? "0 1 360px" : "1 1 100%", cursor: "pointer" }}>
          {ASSET_INCOME_PRESETS.map(pr => (
            <option key={pr.id} value={pr.id}>{pr.label} ({divisorLabel(pr, termMonths)})</option>
          ))}
          <option value="custom">Custom haircut and months</option>
        </select>
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: isDesktop ? 16 : 10, marginBottom: 10 }}>
        <label style={{ display: "flex", alignItems: "center", gap: 6 }}><span style={lbl}>Cash</span>{num(Math.round(pct.deposit * 1000) / 10, v => setPct("deposit", v))}<span style={{ fontSize: 12, color: T.textTertiary }}>%</span></label>
        <label style={{ display: "flex", alignItems: "center", gap: 6 }}><span style={lbl}>Stocks</span>{num(Math.round(pct.securities * 1000) / 10, v => setPct("securities", v))}<span style={{ fontSize: 12, color: T.textTertiary }}>%</span></label>
        <label style={{ display: "flex", alignItems: "center", gap: 6 }}><span style={lbl}>Retirement</span>{num(Math.round(pct.retirement * 1000) / 10, v => setPct("retirement", v))}<span style={{ fontSize: 12, color: T.textTertiary }}>%</span></label>
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: isDesktop ? 16 : 10, marginBottom: 10 }}>
        <span style={lbl}>Divide by</span>
        <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, color: T.textSecondary, fontFamily: FONT }}>Cash &amp; stocks
          {num(nonRetMonths, v => custom({ nonRetDivisor: Math.max(1, Math.round(v)) }))}
          <span style={{ color: T.textTertiary }}>mo</span></label>
        <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, color: T.textSecondary, fontFamily: FONT }}>Retirement
          {num(months, v => custom({ divisor: Math.max(1, Math.round(v)) }))}
          <span style={{ color: T.textTertiary }}>mo</span></label>
      </div>
      {eligibleRows.length === 0 ? (
        <div style={{ fontSize: 12, color: T.textSecondary, fontFamily: FONT, padding: "6px 0" }}>
          No accounts yet. Add checking, savings, stocks or retirement on the Assets tab and they show up here to pick from. Gifts never count.
        </div>
      ) : (
        <div style={{ borderTop: `1px solid ${T.separator}` }}>
          <label style={{ display: "flex", alignItems: "center", gap: 8, padding: "8px 0", cursor: "pointer", fontSize: 12, fontWeight: 600, color: T.text, fontFamily: FONT }}>
            <input type="checkbox" checked={allOn} onChange={() => setItem(item.id, { assetIds: allOn ? [] : null })} />
            Use all accounts
          </label>
          {eligibleRows.map(r => (
            <label key={r.id} style={{ display: "grid", gridTemplateColumns: isDesktop ? "20px minmax(0,1.4fr) repeat(3, minmax(0,1fr)) minmax(0,1fr)" : "20px minmax(0,1fr) auto", alignItems: "center", gap: 8, padding: "6px 0", borderTop: `1px solid ${T.separator}`, cursor: "pointer", fontSize: 12, fontFamily: FONT, fontVariantNumeric: "tabular-nums" }}>
              <input type="checkbox" checked={r.on} onChange={() => toggle(r.id)} />
              <span style={{ color: T.text, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{r.label}<span style={{ color: T.textTertiary }}> · {r.type}</span></span>
              {isDesktop && <span style={{ color: T.textSecondary, textAlign: "right" }}>{fmt(r.value)}</span>}
              {isDesktop && <span style={{ color: r.toClosing > 0 ? T.orange : T.textTertiary, textAlign: "right" }}>{r.toClosing > 0 ? `−${fmt(r.toClosing)} closing` : "none to closing"}</span>}
              {isDesktop && <span style={{ color: T.textSecondary, textAlign: "right" }}>× {pctLabel(r.pct)} ÷ {r.months}</span>}
              <span style={{ color: r.on ? T.text : T.textTertiary, fontWeight: 600, textAlign: "right" }}>{r.on ? fmt(r.counted) : "not used"}</span>
            </label>
          ))}
        </div>
      )}
      <div style={{ marginTop: 8, padding: "8px 10px", borderRadius: 8, background: `${ACCENT}10`, color: ACCENT, fontSize: 12, fontFamily: FONT, lineHeight: 1.45 }}>
        {nonRetMonths === months
          ? <>{fmt(res.pool)} counted after closing ÷ {months} months = <strong>{fmt(monthly)}/mo</strong></>
          : <>{fmt(res.rows.filter(r => r.type !== "Retirement").reduce((a, r) => a + r.counted, 0))} ÷ {nonRetMonths} + {fmt(res.rows.filter(r => r.type === "Retirement").reduce((a, r) => a + r.counted, 0))} retirement ÷ {months} = <strong>{fmt(monthly)}/mo</strong></>}
        {cashToClose > 0 && <span style={{ color: T.textSecondary }}> · {fmt(cashToClose)} to close comes out first: earmarked accounts, then the ones not picked here.</span>}
      </div>
      {res.unfunded > 0 && (
        <div role="alert" style={{ marginTop: 6, fontSize: 12, color: T.red, fontFamily: FONT }}>
          The accounts don't cover cash to close; {fmt(res.unfunded)} is still short.
        </div>
      )}
      {preset?.minAge && (age === null || age < preset.minAge) && (
        <div style={{ marginTop: 6, fontSize: 12, color: T.orange, fontFamily: FONT }}>
          {preset.label.split(",")[0]} requires a borrower {preset.minAge}+ per your program matrix{age === null ? " (age not entered)" : ""}.
        </div>
      )}
      {age === null && live?.retirementAge && res.rows.some(r => r.on && r.type !== "Retirement") && (
        <div style={{ marginTop: 6, fontSize: 12, color: T.textTertiary, fontFamily: FONT }}>
          Age not entered: bank and stock accounts divided by {live.nonRetDivisor}. At {String(live.retirementAge).replace(".5", "½")}+ they divide by {months}.
        </div>
      )}
      {age === null && res.rows.some(r => r.on && r.type === "Retirement") && preset && preset.pct.retUnder !== preset.pct.retOver && (
        <div style={{ marginTop: 6, fontSize: 12, color: T.textTertiary, fontFamily: FONT }}>
          Age not entered: retirement counted at the under-59½ rate.
        </div>
      )}
    </div>
  );
}

// Reconcile the typed breakdown with the per-borrower total (the calc's
// source of truth). Older scenarios, the Income sheet, and a collaborator on
// an older build only write the total — fold a mismatch into one row.
function resolveOtherItems(stored, total) {
  const list = Array.isArray(stored) ? stored : [];
  const sum = list.reduce((acc, it) => acc + (Number(it.amount) || 0), 0);
  if (Math.abs(sum - total) < 0.005) return list;
  if (!(total > 0)) return [];
  if (list.length === 1) return [{ ...list[0], amount: total }];
  return [{ id: "legacy", type: "Other", amount: total }];
}

// Other Monthly Income — one slim row per source (type dropdown + $/mo).
// Deliberately quiet: no rows means a single text link, not an open input.
function OtherIncomeRows({ items, onChange, T, ACCENT, isDesktop, borrowerNum, assetCtx }) {
  const setItem = (id, patch) => onChange(items.map(it => it.id === id ? { ...it, ...patch } : it));
  const setType = (id, type) => setItem(id, type === ASSET_INCOME_TYPE
    ? { type, ...assetIncomeDefaults(assetCtx?.borrowerAge) } : { type });
  const addItem = () => onChange([...items, { id: Date.now(), type: "", amount: 0 }]);
  const removeItem = (id) => onChange(items.filter(it => it.id !== id));
  const control = {
    height: 34, boxSizing: "border-box", borderRadius: 9999,
    border: `1px solid ${T.inputBorder}`, background: T.inputBg,
    fontFamily: FONT, fontSize: 13, color: T.text, outline: "none",
  };
  const addLink = (label) => (
    <button type="button" onClick={addItem} style={{
      background: "none", border: "none", padding: 0, cursor: "pointer",
      color: ACCENT, fontSize: 13, fontWeight: 600, fontFamily: FONT,
    }}>{label}</button>
  );
  if (items.length === 0) {
    return (
      <div style={{ borderTop: `1px solid ${T.separator}`, padding: "10px 16px", display: "flex", alignItems: "baseline", gap: 8, flexWrap: "wrap" }}>
        {addLink("+ Other income")}
        <span style={{ fontSize: 12, color: T.textTertiary, fontFamily: FONT }}>
          pension, Social Security, alimony, disability…
        </span>
      </div>
    );
  }
  return (
    <div style={{ borderTop: `1px solid ${T.separator}`, padding: "10px 16px" }}>
      <div style={{ fontSize: 10, fontFamily: MONO, letterSpacing: "0.1em", textTransform: "uppercase", color: T.textTertiary, marginBottom: 6 }}>
        Other income
      </div>
      {items.map(it => (<Fragment key={it.id}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
          <select
            value={it.type || ""}
            onChange={(e) => setType(it.id, e.target.value)}
            aria-label={`Other income type, borrower ${borrowerNum}`}
            style={{
              ...control, flex: 1, minWidth: 0, maxWidth: isDesktop ? 280 : "none",
              padding: "0 12px", cursor: "pointer", WebkitAppearance: "none",
              color: it.type ? T.text : T.textTertiary,
            }}>
            <option value="" disabled>Select type…</option>
            {OTHER_INCOME_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
          </select>
          <div style={{ ...control, width: isDesktop ? 150 : 124, flexShrink: 0, padding: "0 12px", display: "flex", alignItems: "center", gap: 3 }}>
            <span style={{ color: T.textTertiary }}>$</span>
            {it.type === ASSET_INCOME_TYPE ? (
              <span title="Worked out from the accounts below" style={{ flex: 1, minWidth: 0, fontSize: 13, fontWeight: 600, color: T.text, fontFamily: FONT, fontVariantNumeric: "tabular-nums" }}>
                {(Number(it.amount) || 0).toLocaleString("en-US", { maximumFractionDigits: 0 })}
              </span>
            ) : (
            <MoneyInput value={it.amount} onChange={(v) => setItem(it.id, { amount: v })}
              ariaLabel={`${it.type || "Other income"} monthly amount`}
              style={{ background: "transparent", border: "none", outline: "none", flex: 1, minWidth: 0, padding: 0, fontSize: 13, fontWeight: 600, color: T.text, fontFamily: FONT }} />
            )}
            <span style={{ fontSize: 11, color: T.textTertiary }}>/mo</span>
          </div>
          <button type="button" onClick={() => removeItem(it.id)} aria-label="Remove other income" style={{
            background: "transparent", border: "none", color: T.textTertiary, cursor: "pointer",
            width: 28, height: 28, padding: 0, flexShrink: 0,
            display: "flex", alignItems: "center", justifyContent: "center",
          }}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" style={{ pointerEvents: "none" }}>
              <path d="M18 6L6 18M6 6l12 12" />
            </svg>
          </button>
        </div>
        {it.type === ASSET_INCOME_TYPE && (
          <AssetIncomePanel item={it} setItem={setItem} ctx={assetCtx} T={T} ACCENT={ACCENT} isDesktop={isDesktop} />
        )}
      </Fragment>))}
      {addLink("+ Add another")}
    </div>
  );
}

export default function IncomeContent(props) {
  // Dev-only guard for curated-props drift (see src/lib/devPropCheck.js).
  if (import.meta.env.DEV) devCheckProps("IncomeContent", props, ["T", "isDesktop", "calc", "fmt", "fmt2", "incomes", "addIncome", "updateIncome", "removeIncome", "removeBorrower", "otherIncome", "setOtherIncome", "otherIncome2", "setOtherIncome2", "setNumBorrowers", "setBorrowerNames", "setOtherIncomeByBorrower", "Hero", "Card", "Sec", "TextInp", "Inp", "Sel", "Note", "Progress", "VARIABLE_PAY_TYPES", "PAY_TYPES", "loanType", "isPulse", "GuidedNextButton", "ClusterContinue"]);
  const {
  T, isDesktop, calc, fmt, fmt2,
  incomes, addIncome, updateIncome, removeIncome, removeBorrower,
  otherIncome, setOtherIncome, otherIncome2, setOtherIncome2,
  numBorrowers = 2, setNumBorrowers,
  borrowerNames = {}, setBorrowerNames,
  otherIncomeByBorrower = {}, setOtherIncomeByBorrower,
  otherIncomeItems = {}, setOtherIncomeItems,
  Hero, Card, Sec, TextInp, Inp, Sel, Note, Progress,
  VARIABLE_PAY_TYPES, PAY_TYPES, loanType,
  isPulse, GuidedNextButton, ClusterContinue,
  isBorrower = false,
  assets = [], term = 30, nonQm = null, isRefi = false,
} = props;

  const ACCENT = T.blue;
  const assetCtx = {
    assets, fmt, termMonths: (Number(term) || 30) * 12, borrowerAge: nonQm?.borrowerAge ?? null,
    cashToClose: isRefi ? 0 : Math.max(0, Number(calc?.cashToClose) || 0),
    extraDeposit: Number(calc?.saleProceedsAsset) || 0,
  };
  const monthsElapsed = Math.max(1, new Date().getMonth() + 1);

  // Expand state. B4 summary-first redesign (2026-07-17): default rules —
  //   * Employers WITH a dollar figure entered default to COLLAPSED
  //     (a clean summary row); the broker taps to edit.
  //   * Employers WITHOUT any figure yet (e.g. a freshly added one)
  //     default to EXPANDED so typing can start immediately.
  //   * Variable COMPONENTS default to COLLAPSED (the broker can
  //     open them when needed).
  // Keys: employers by `${borrower}::${source}`, components by inc.id.
  // Which employers and pay rows are open follows the presenter (lib/sharedOpen.js).
  const [expandedEmployers, setExpandedEmployers] = useSharedOpenMap("inc.emp.", useState(() => {
    const initial = {};
    const byKey = {};
    incomes.forEach(i => {
      const key = `${i.borrower || 1}::${i.source || ""}`;
      (byKey[key] = byKey[key] || []).push(i);
    });
    Object.keys(byKey).forEach(key => {
      if (!groupHasValue(byKey[key])) initial[key] = true; // empty → edit mode
    });
    return initial;
  }));
  const [expandedComponents, setExpandedComponents] = useSharedOpenMap("inc.row.", useState({}));

  // Auto-expand NEW empty employer groups as they appear (a fresh "+ Add
  // Employer" click lands in edit mode). Only touches keys we haven't
  // decided about yet — user toggles are always preserved.
  useEffect(() => {
    setExpandedEmployers(prev => {
      const next = { ...prev };
      let changed = false;
      const byKey = {};
      incomes.forEach(i => {
        const key = `${i.borrower || 1}::${i.source || ""}`;
        (byKey[key] = byKey[key] || []).push(i);
      });
      Object.keys(byKey).forEach(key => {
        if (next[key] == null && !groupHasValue(byKey[key])) {
          next[key] = true;
          changed = true;
        }
      });
      return changed ? next : prev;
    });
  }, [incomes]);

  // Group all incomes by (borrower, source). Each group becomes one
  // employer row with chevron-expand to its components.
  //
  // Order: insertion order within each borrower bucket. Christo
  // (2026-05-05): "if you're adding an employer it should be below
  // the previous employer, so the most recent employer is on top."
  // The current/most-recent job is entered first; subsequent +Add
  // clicks add older employers (or new blanks), which should appear
  // BELOW the existing ones. Alphabetical sort would float a freshly
  // added empty source ("" < "Apple") to the top — wrong.
  const employerGroups = useMemo(() => {
    const groups = [];
    const seen = new Map(); // key: `${borrower}::${source}` → group index
    incomes.forEach(inc => {
      const bor = inc.borrower || 1;
      const src = inc.source || "";
      const key = `${bor}::${src}`;
      let idx = seen.get(key);
      if (idx == null) {
        idx = groups.length;
        seen.set(key, idx);
        groups.push({ key, source: src, borrowerNum: bor, components: [] });
      }
      groups[idx].components.push(inc);
    });
    // Stable sort: BOR 1 groups first (in insertion order), then
    // BOR 2 groups (in insertion order). JS Array#sort is stable
    // (V8/SpiderMonkey both since ES2019), so equal-borrower groups
    // keep the order in which they first appeared in `incomes`.
    groups.sort((a, b) => a.borrowerNum - b.borrowerNum);
    return groups;
  }, [incomes]);

  const toggleEmployer = (key) => {
    setExpandedEmployers(prev => ({ ...prev, [key]: !prev[key] }));
  };
  const toggleComponent = (id, open) => {
    setExpandedComponents(prev => ({ ...prev, [id]: !(open ?? prev[id]) }));
  };
  // Calculators that open by themselves are marked open, so a follower sees
  // them fold when the presenter folds one.
  useEffect(() => {
    setExpandedComponents(prev => {
      const fresh = incomes.filter(i => isBizPay(i.payType) && prev[i.id] == null);
      return fresh.length ? { ...prev, ...Object.fromEntries(fresh.map(i => [i.id, true])) } : prev;
    });
  }, [incomes]);

  // Engine figure for the total card. The employment / other / rental split
  // and the DTI math live in the Debt-to-Income section, not here.
  const qualifyingIncome = calc.qualifyingIncome || 0;
  const isFHA = loanType === "FHA";
  // The room the section really has: the employer rows and the total card lay
  // themselves out by it, not by the window.
  const [sectionRef, sectionW] = useWidth();
  // The total card (Chris 2026-12-05): each kind of pay joins the mix bar in
  // turn the first time the card is on screen, and the total counts up.
  const [mixRef, mixShown, mixFresh] = useShown("income-total", 0.4);

  // Total qualifying $/mo across all groups. Mirrors the parent calc layer
  // (MortgageBlueprint.jsx → totalIncomeFromEntries) which excludes every
  // component of an EMPLOYER GROUP if any one of that group's components
  // has an `end` date stamped (i.e. the employer is marked Previous).
  // Per-component filtering wouldn't catch the case where the Current ↔
  // Previous toggle left only one component end-dated.
  const totalEmploymentMo = employerGroups.reduce((s, g) => {
    const groupIsPrevious = g.components.some(c => c.end && c.end !== "");
    if (groupIsPrevious) return s; // Previous employer — skip entire group.
    return s + g.components.reduce(
      (cs, c) => cs + computeMoIncome(c),
      0,
    );
  }, 0);

  // Build the borrower roster: 1..numBorrowers.
  const borrowerList = [];
  for (let n = 1; n <= numBorrowers; n++) borrowerList.push(n);

  // Per-borrower "Other Monthly Income" — back-compat with the legacy
  // single-borrower otherIncome / otherIncome2 state. For BOR ≥ 3 we
  // use the new otherIncomeByBorrower map.
  const getOther = (n) => {
    if (n === 1) return otherIncome || 0;
    if (n === 2) return otherIncome2 || 0;
    return otherIncomeByBorrower[n] || 0;
  };
  const setOther = (n, v) => {
    if (n === 1) setOtherIncome(v);
    else if (n === 2) setOtherIncome2(v);
    else if (setOtherIncomeByBorrower) setOtherIncomeByBorrower(prev => ({ ...prev, [n]: v }));
  };

  const setBorrowerName = (n, name) => {
    if (setBorrowerNames) setBorrowerNames(prev => ({ ...prev, [n]: name }));
  };

  // Distinct color accent per borrower so multi-borrower scrolling is
  // scannable. BOR 1 indigo, BOR 2 cyan, BOR 3+ purple/teal/coral.
  const borrowerAccent = (n) => {
    const accents = [ACCENT, T.cyan, T.purple || T.blue, T.green, T.orange];
    return accents[(n - 1) % accents.length] || ACCENT;
  };

  // Auto-hide empty trailing borrower cards (Christo 2026-05-12). If BOR N
  // (where N > 1) has no employer groups, no name set, and no Other Monthly
  // Income, don't render its card — the "+ Add Borrower" button below covers
  // that affordance. This also bypasses a click-not-firing edge case on the
  // trash button by removing the case where someone needs to delete an empty
  // BOR card at all: it never appears in the first place. BOR 1 always
  // renders (the calculator needs at least one borrower).
  const isBorrowerEmpty = (n) => {
    if (n === 1) return false;
    const hasGroups = employerGroups.some(g => g.borrowerNum === n);
    const hasName = (borrowerNames[n] || "").trim().length > 0;
    const hasOther = (getOther(n) || 0) > 0;
    return !hasGroups && !hasName && !hasOther;
  };

  // Compaction: if the trailing borrower (numBorrowers) is empty, drop
  // numBorrowers by one so state agrees with what's rendered. This handles
  // the case where a saved scenario has stale numBorrowers=2 with an empty
  // BOR 2 — we want state to read 1 so the next "+ Add Borrower" click
  // labels the new card "BOR 2" instead of "BOR 3". Runs whenever the
  // signals for emptiness change. No-op when not over-counted.
  useEffect(() => {
    if (!setNumBorrowers) return;
    if (numBorrowers <= 1) return;
    if (isBorrowerEmpty(numBorrowers)) {
      setNumBorrowers(prev => Math.max(1, prev - 1));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [numBorrowers, incomes, borrowerNames, otherIncomeByBorrower, otherIncome2]);

  // B4: slim borrower headers only make sense when MORE THAN ONE borrower
  // card actually renders. Counting rendered cards (not numBorrowers)
  // also covers the Overview embed, which doesn't pass numBorrowers and
  // falls back to the default of 2 with an empty (hidden) BOR 2.
  const renderedBorrowerCount = borrowerList.filter(n => !isBorrowerEmpty(n)).length;
  const showBorrowerHeaders = renderedBorrowerCount > 1;

  return (<>
    {/* HomeReady 3% down (not first-time buyer): qualifying income ≤ 80% AMI.
        Only income USED to qualify counts, so it can be trimmed. */}
    {calc?.homeReadyRelevant && Note && (
      <Note label={calc.threePctPath === "homeready" ? "3% down · HomeReady" : "3% down · check"} color={calc.threePctPath === "homeready" ? T.green : T.orange}>
        {calc.threePctPath === "homeready"
          ? `HomeReady 3% down: qualifying income ${fmt(calc.qualifyingAnnual)}/yr is under the ${fmt(calc.homeReadyLimit)} limit (80% of area median income). `
          : `HomeReady 3% down needs qualifying income at or under ${fmt(calc.homeReadyLimit)}/yr (80% of area median income). Currently ${fmt(calc.qualifyingAnnual)}/yr. `}
        You don&rsquo;t have to use every income source to qualify: if base salary alone qualifies, bonus, commission or RSU income can be left out, and only the income you use counts toward the limit.
      </Note>
    )}
    {/* marginBottom gives the .pulse-next indigo glow room to breathe — the
        Total Monthly Income card below used to sit flush against this box and
        paint over the bottom of the glow ring, clipping it. (Christo 2026-05-27.) */}
    <div ref={sectionRef} data-field="income-section" className={isPulse && isPulse("income-section")} style={{ marginTop: 20, marginBottom: 16, borderRadius: 14, transition: "all 0.3s" }}>
     {incomes.some(i => i.amount > 0 || i.py1 > 0) && ClusterContinue && <ClusterContinue stepId="income-section" />}
      {borrowerList.map((n) => {
        if (isBorrowerEmpty(n)) return null;
        const groups = employerGroups.filter(g => g.borrowerNum === n);
        // Per-borrower qualifying $/mo — excludes entire Previous employer
        // groups (any group whose components have an `end` date set). Matches
        // totalEmploymentMo above and the parent calc.employmentMonthlyIncome.
        // Previous-employer income is for history / averaging context, not
        // qualifying income.
        const subtotalMo = groups.reduce((s, g) => {
          const groupIsPrevious = g.components.some(c => c.end && c.end !== "");
          if (groupIsPrevious) return s; // Previous employer — skip entire group.
          return s + g.components.reduce(
            (cs, c) => cs + computeMoIncome(c),
            0,
          );
        }, 0);
        const otherMo = getOther(n);
        const totalForBorrower = subtotalMo + otherMo;
        const accent = borrowerAccent(n);
        const isLast = n === numBorrowers;
        const canRemove = numBorrowers > 1;
        // Initials for the slim-header disc: first letters of up to two
        // words of the borrower's name, else "B1"/"B2".
        const initials = (borrowerNames[n] || "").trim()
          .split(/\s+/).filter(Boolean).map(w => w[0]).join("")
          .slice(0, 2).toUpperCase() || `B${n}`;
        return (
          <TabCard key={n} T={T} title="Monthly Income"
            figure={groups.length === 0 && otherMo === 0 ? "No income yet" : <span><Pennies n={totalForBorrower} size={10} fmt={fmt2} />/mo</span>}
            sub={groups.length ? `${groups.length} ${groups.length === 1 ? "employer" : "employers"}` : null}
            style={{
            border: `1px solid ${T.cardBorder}`, borderRadius: 14,
            overflow: "hidden", background: T.card, marginBottom: 16,
          }}>
            {/* The tab carries "Monthly Income" and the subtotal. With more than
                one borrower, a slim row names whose income this card is. */}
            {showBorrowerHeaders && (<div style={{
              padding: "8px 10px 6px 16px", borderBottom: `1px solid ${T.separator}`, fontFamily: FONT,
              display: "flex", alignItems: "center", gap: 10, minHeight: 40, boxSizing: "border-box",
            }}>
              <>
                <div style={{
                  width: 24, height: 24, borderRadius: 9999, flexShrink: 0,
                  background: `${accent}24`, color: accent,
                  display: "flex", alignItems: "center", justifyContent: "center",
                  fontSize: 10, fontWeight: 700, fontFamily: FONT,
                  letterSpacing: "0.02em",
                }}>{initials}</div>
                <input
                  type="text"
                  value={borrowerNames[n] || ""}
                  placeholder={`Borrower ${n} name (optional)`}
                  onChange={(e) => setBorrowerName(n, e.target.value)}
                  aria-label={`Borrower ${n} name`}
                  style={{
                    flex: 1, minWidth: 0, fontSize: 13, fontWeight: 600,
                    color: T.text, background: "transparent",
                    border: "none", outline: "none", padding: 0,
                    fontFamily: FONT,
                  }}
                />
              </>
              <div style={{ display: "flex", alignItems: "center", gap: 6, flexShrink: 0 }}>
                {canRemove && showBorrowerHeaders && (
                  <button
                    type="button"
                    onPointerDown={(e) => { e.stopPropagation(); }}
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      const hasIncomes = incomes.some(i => i.borrower === n);
                      if (hasIncomes) {
                        if (!window.confirm(`Remove Borrower ${n}? Their employer entries will be deleted and any borrowers below them will shift up.`)) return;
                      }
                      if (removeBorrower) removeBorrower(n);
                      else if (setNumBorrowers) setNumBorrowers(numBorrowers - 1);
                    }}
                    title={`Remove Borrower ${n}`}
                    aria-label={`Remove Borrower ${n}`}
                    style={{
                      // 32×32 click target (still comfortably tappable —
                      // Christo report 2026-05-12). type=button +
                      // preventDefault + stopProp belt-and-suspenders the
                      // event from being swallowed. Ghost style: no fill,
                      // no border — the slim header stays quiet.
                      background: "transparent", border: "none",
                      color: T.textTertiary, cursor: "pointer",
                      width: 32, height: 32, borderRadius: 8, padding: 0,
                      display: "flex", alignItems: "center", justifyContent: "center",
                      fontFamily: FONT, flexShrink: 0,
                    }}>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ pointerEvents: "none" }}>
                      <polyline points="3 6 5 6 21 6" />
                      <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
                      <path d="M10 11v6" />
                      <path d="M14 11v6" />
                      <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
                    </svg>
                  </button>
                )}
              </div>
            </div>)}

            {/* Empty state per borrower — full-width dashed bar
                matching the '+ Add Debt' / '+ Add Property' pattern. */}
            {groups.length === 0 && (
              <div style={{ padding: "20px 16px", textAlign: "center" }}>
                <button onClick={() => addIncome(n, "")} style={{
                  background: "none", border: `2px dashed ${T.separator}`, color: ACCENT,
                  fontSize: 14, fontWeight: 600, cursor: "pointer",
                  padding: "16px 24px", borderRadius: 12, fontFamily: FONT,
                }}>+ Add Employer</button>
              </div>
            )}

            {/* Employer groups for this borrower — separated by a
                single T.separator line (B4 uniform card grammar). */}
            {groups.map((g, gi) => (
              <div key={g.key} style={{ borderTop: gi > 0 ? `1px solid ${T.separator}` : "none" }}>
                <EmployerGroup
                  source={g.source}
                  components={g.components}
                  borrowerNum={g.borrowerNum}
                  isExpanded={!!expandedEmployers[g.key]}
                  onToggleExpand={() => toggleEmployer(g.key)}
                  componentExpandState={expandedComponents}
                  toggleComponentExpand={toggleComponent}
                  updateIncome={updateIncome}
                  addIncome={addIncome}
                  removeIncome={removeIncome}
                  isBorrower={isBorrower}
                  Note={Note}
                  onSourceRename={(newSource) => {
                    // Renaming re-keys the group — carry the expand state
                    // to the new key so the card doesn't snap shut.
                    setExpandedEmployers(prev => {
                      if (prev[g.key] == null) return prev;
                      return { ...prev, [`${g.borrowerNum}::${newSource}`]: prev[g.key] };
                    });
                  }}
                  monthsElapsed={monthsElapsed}
                  T={T} fmt={fmt} fmt2={fmt2} ACCENT={accent} isDesktop={isDesktop} rowW={sectionW}
                />
              </div>
            ))}

            {/* + Add employer — a quiet link row, the same as "+ Other
                income" under it (Chris 2026-12-02: the full-width dashed
                bar was too big once an employer is on the page). */}
            {groups.length > 0 && (
              <div style={{ borderTop: `1px solid ${T.separator}`, padding: "10px 16px", display: "flex", alignItems: "baseline", gap: 8, flexWrap: "wrap" }}>
                <button type="button" onClick={() => addIncome(n, "")} style={{
                  background: "none", border: "none", padding: 0, cursor: "pointer",
                  color: ACCENT, fontSize: 13, fontWeight: 600, fontFamily: FONT,
                }}>+ Add employer</button>
                {(sectionW > 0 ? sectionW >= 520 : isDesktop) && (
                  <span style={{ fontSize: 12, color: T.textTertiary, fontFamily: FONT }}>
                    a second job, or a previous employer for the two-year history
                  </span>
                )}
              </div>
            )}

            <OtherIncomeRows
              items={resolveOtherItems(otherIncomeItems[n], getOther(n) || 0)}
              onChange={(next) => {
                if (setOtherIncomeItems) setOtherIncomeItems(prev => ({ ...prev, [n]: next }));
                setOther(n, next.reduce((acc, it) => acc + (Number(it.amount) || 0), 0));
              }}
              T={T} ACCENT={ACCENT} isDesktop={isDesktop} borrowerNum={n} assetCtx={assetCtx}
            />
          </TabCard>
        );
      })}

      {/* + Add Borrower — full-width light-blue dashed bar matching
          the rest of the Add buttons. Total moves below it. */}
      {setNumBorrowers && numBorrowers < 4 && (
        <button onClick={() => setNumBorrowers(numBorrowers + 1)} style={{
          display: "block", width: "100%",
          padding: 12,
          marginBottom: 16,
          borderRadius: 10,
          background: washOn(T, `${ACCENT}10`),
          border: `1px dashed ${ACCENT}44`,
          color: ACCENT, fontSize: 13, fontWeight: 600,
          cursor: "pointer", fontFamily: FONT,
          textAlign: "center",
        }}>+ Add Borrower</button>
      )}
    </div>

    {/* ─── BOTTOM SUMMARY: the total only. The Qualifying Income and
        Back-End DTI cards that sat under it repeated the Debt-to-Income
        section (Chris 2026-12-02). ─── */}
    {(() => {
      const currentEmployers = employerGroups.filter(g => !g.components.some(c => c.end && c.end !== "")).length;
      const parts = [`${fmt(qualifyingIncome * 12)}/yr`];
      if (currentEmployers > 0) parts.push(`${currentEmployers} current ${currentEmployers === 1 ? "employer" : "employers"}`);
      const previousEmployers = employerGroups.length - currentEmployers;
      if (previousEmployers > 0) parts.push(`${previousEmployers} previous ${previousEmployers === 1 ? "employer" : "employers"}, history only`);
      if (renderedBorrowerCount > 1) parts.push(`${renderedBorrowerCount} borrowers`);
      // Where the total comes from, as one bar: each kind of pay at the
      // current employers (the engine's own row figures), other income, and
      // whatever rental income the engine adds on top. Drawn only when there
      // is more than one piece: a single salary has no mix to show.
      const byType = new Map();
      employerGroups.forEach((g) => {
        if (g.components.some(c => c.end && c.end !== "")) return; // previous employer: history only
        g.components.forEach((c) => {
          const mo = computeMoIncome(c);
          if (mo > 0) {
            const label = payTypeLabel(c.payType).label;
            byType.set(label, (byType.get(label) || 0) + mo);
          }
        });
      });
      let mix = [...byType].map(([label, amount]) => ({ label, amount })).sort((a, b) => b.amount - a.amount);
      const otherMoAll = (Number(otherIncome) || 0) + (Number(otherIncome2) || 0);
      if (otherMoAll > 0) mix.push({ label: "Other income", amount: otherMoAll });
      const rentalMo = qualifyingIncome - totalEmploymentMo - otherMoAll;
      if (rentalMo > 1) mix.push({ label: "Rental income", amount: rentalMo });
      if (mix.length > 5) {
        const rest = mix.slice(4).reduce((s, m) => s + m.amount, 0);
        mix = [...mix.slice(0, 4), { label: "Everything else", amount: rest }];
      }
      const mixTotal = mix.reduce((s, m) => s + m.amount, 0);
      const showMix = mix.length > 1 && mixTotal > 0;
      // On the Plaid band the pieces are steps of white; on a white card they
      // are the palette's own colors.
      const mixColors = T.plaid
        ? ["#fff", "rgba(255,255,255,0.62)", "rgba(255,255,255,0.38)", "rgba(255,255,255,0.24)", "rgba(255,255,255,0.14)"]
        : [T.blue, T.orange, T.cyan, T.green, T.purple || T.textTertiary];
      const wideTotal = sectionW > 0 ? sectionW >= 720 : isDesktop;

      return (
        <SumFrame T={T} size={wideTotal && showMix ? "wide" : "narrow"} innerRef={mixRef}>
          <SumHero label="Total Monthly Income" num={qualifyingIncome} fmt={(v) => <Pennies n={v} size={20} fmt={fmt2} />} unit="/mo qualifying" sub={parts.join(" · ")} shown={mixShown} fresh={mixFresh}>
            {isFHA && (
              <div style={{ position: "relative", alignSelf: "flex-start", marginTop: 10, background: "rgba(255,255,255,0.16)", border: "1px solid rgba(255,255,255,0.4)", borderRadius: 9999, padding: "4px 10px", fontSize: 10, fontWeight: 700, color: "#fff", fontFamily: MONO, letterSpacing: "0.08em", textTransform: "uppercase" }}>
                FHA caps: front 47% / back 56.99%
              </div>
            )}
          </SumHero>
          {showMix && (
            <div className="bp-sum-body">
              <div className="bp-sum-pl" style={{ marginBottom: 10 }}>Where it comes from</div>
              <div className="bp-sum-mix" role="img" aria-label={`Income mix: ${mix.map(m => `${m.label} ${Math.round((m.amount / mixTotal) * 100)}%`).join(", ")}`}>
                {mix.map((m, i) => (
                  <span key={m.label} style={{ width: mixShown ? `${(m.amount / mixTotal) * 100}%` : 0, minWidth: mixShown ? 6 : 0, background: mixColors[i % mixColors.length], transitionDelay: `${i * 280}ms` }} />
                ))}
              </div>
              <div className="bp-sum-legend">
                {mix.map((m, i) => (
                  <div key={m.label} className="bp-sum-leg" style={{ "--c": mixColors[i % mixColors.length] }}>
                    <small>{m.label}</small>
                    <b>{fmt(m.amount)}<i>{Math.round((m.amount / mixTotal) * 100)}%</i></b>
                  </div>
                ))}
              </div>
            </div>
          )}
        </SumFrame>
      );
    })()}

    <GuidedNextButton />
  </>);
}
