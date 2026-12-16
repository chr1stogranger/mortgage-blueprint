// The Schedule E calculator inside an opened investment property (Chris
// 2026-12-15): his sheet's lines in Schedule E order, two tax years side by
// side, then the 1-year or 2-year figure that replaces 75% of rent in DTI.
// Every figure is `schedEOf` (lib/schedE.js): nothing is worked out here.
// CSS: "Schedule E" under "REO property panel" in index.css.
import React, { useState } from "react";
import { FONT, MONO } from "../lib/fonts.js";
import { latestTaxYear } from "../lib/schedE.js";
import { commaEdit, groupDigits, restoreCaret } from "../lib/liveComma.js";
import { useSharedOpen } from "../lib/sharedOpen.js";

const signed = (v, fmt) => `${v < 0 ? "−" : ""}${fmt(Math.abs(v))}`;

function Box({ T, value, onChange, label, plain, placeholder = "0" }) {
  const [draft, setDraft] = useState(null);
  const shown = draft != null ? draft : value ? groupDigits(String(value)) : "";
  return (
    <label className="bp-se-box" style={{ background: T.inputBg, borderColor: T.inputBorder || T.separator, color: T.textTertiary }}>
      {plain ? null : "$"}
      <input type="text" inputMode="decimal" aria-label={label} placeholder={placeholder} value={shown} style={{ color: T.text, fontFamily: FONT }}
        onFocus={(e) => { setDraft(shown); const el = e.target; setTimeout(() => el.select(), 0); }}
        onChange={(e) => {
          const el = e.target, v = el.value, t = v.replace(/[^0-9.]/g, "");
          const c = commaEdit(t, Math.min(v.slice(0, el.selectionStart ?? v.length).replace(/[^0-9.]/g, "").length, t.length));
          setDraft(c.text); restoreCaret(el, c.caret);
          onChange(parseFloat(t) || 0);
        }}
        onBlur={() => setDraft(null)} />
    </label>
  );
}

const LINES = [
  ["rents", "Rents received", "Line 3"],
  ["total", "Total expenses", "Line 20"],
  null,
  ["ins", "Insurance", "Line 9"],
  ["interest", "Mortgage interest", "Line 12"],
  ["taxes", "Taxes", "Line 16"],
  ["dep", "Depreciation", "Line 18"],
  ["hoa", "HOA dues", "Line 19, off the statement"],
  ["oneTime", "One-time expense", "If documented"],
];

export default function ReoSchedE({ T, r, c, fmt, updateReo, Note, narrow }) {
  const e = c.schedE;
  const [open, setOpen] = useSharedOpen(`reo.schedE.${r.id}`);
  if (!e.applies) return null;
  const s = r.schedE || {};
  const save = (patch) => updateReo(r.id, "schedE", { year: e.year, ...s, ...patch });
  const setLine = (i, k, v) => {
    const years = [{ ...(s.years?.[0] || {}) }, { ...(s.years?.[1] || {}) }];
    years[i][k] = v;
    save({ years });
  };
  const newest = latestTaxYear();
  const yearOpts = [...new Set([newest + 1, newest, newest - 1, newest - 2, e.year])].sort((a, b) => b - a);
  const names = [e.year, e.year - 1];
  const [a, b] = e.years;
  const basis = e.method === "2yr" ? `${e.year - 1} and ${e.year} average` : `${e.year}, 1-year`;
  const cellRow = (key, name, hint, cells, cls = "") => (
    <div key={key} className={`bp-se-row ${cls}`} style={{ borderColor: T.separator }}>
      <div className="bp-se-name" style={{ minWidth: 0 }}>
        <div style={{ fontSize: 13, fontWeight: 600, color: T.text }}>{name}</div>
        {hint && <div style={{ fontSize: 10.5, color: T.textTertiary }}>{hint}</div>}
      </div>
      {cells}
    </div>
  );
  const figures = (key, name, hint, get, strong) => cellRow(key, name, hint, e.years.map((y, i) => (
    <span key={i} style={{ textAlign: "right", paddingRight: 10, fontSize: strong ? 15 : 13, fontWeight: strong ? 800 : 600, color: !y.ready ? T.textTertiary : strong && y.monthly < 0 ? T.orange : T.text, whiteSpace: "nowrap" }}>
      {y.ready ? get(y) : "--"}
    </span>
  )), "fig");

  const method = (key, name, value, off, why) => {
    const on = e.ready && e.method === key;
    return (
      <button type="button" role="radio" aria-checked={on} disabled={off} onClick={() => save({ method: key })} className="bp-se-pick"
        style={{ background: on ? `${T.blue}12` : T.card, borderColor: on ? T.blue : T.separator, color: T.text }}>
        <i style={{ borderColor: on ? T.blue : T.textTertiary, background: on ? T.blue : "transparent", boxShadow: `inset 0 0 0 3px ${T.card}` }} aria-hidden />
        <span style={{ minWidth: 0, textAlign: "left" }}>
          <span style={{ display: "block", fontSize: 13, fontWeight: 700 }}>{name}</span>
          <span style={{ display: "block", fontSize: 11, color: T.textTertiary }}>{why}</span>
        </span>
        <b style={{ marginLeft: "auto", fontSize: 15, whiteSpace: "nowrap", textDecoration: off && value != null ? "line-through" : "none", color: off || value == null ? T.textTertiary : T.text }}>
          {value == null ? "--" : signed(value, fmt)}
        </b>
      </button>
    );
  };
  const problems = e.years.map((y, i) => y.problem && (
    y.problem === "total" ? `${names[i]}: type total expenses (line 20) before this year can count.`
      : `${names[i]}: the add-backs come to more than total expenses. Check line 20.`)).filter(Boolean);
  const part = e.years.map((y, i) => ({ y, i })).filter(({ y }) => y.partYear);

  return (
    <div className="bp-reo-card" style={{ background: T.card, border: `1px solid ${T.cardBorder}`, marginTop: 12, fontFamily: FONT }}><div className="bp-se-wrap">
      <button type="button" className="bp-se-head" aria-expanded={open} onClick={() => setOpen(!open)} style={{ color: T.text }}>
        <span style={{ minWidth: 0, textAlign: "left" }}>
          <span className="bp-reo-h" style={{ display: "block", fontFamily: MONO, color: T.textTertiary }}>Schedule E</span>
          <span style={{ display: "block", fontSize: 12, color: T.textSecondary, marginTop: 3 }}>
            {e.on ? `${basis}. Counts in DTI`
              : e.ready ? "Worked out, but 75% of rent is what counts" : "On the tax return? Work out its rental income here"}
          </span>
        </span>
        <span style={{ display: "flex", alignItems: "center", gap: 10, flexShrink: 0 }}>
          {e.ready && <b style={{ fontSize: 17, fontWeight: 800, color: e.monthly < 0 ? T.orange : T.green }}>{signed(e.monthly, fmt)}<span style={{ fontSize: 11.5, fontWeight: 600, color: T.textTertiary }}>/mo</span></b>}
          <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" style={{ color: open ? T.blue : T.textSecondary, transition: "transform 0.2s", transform: `rotate(${open ? 0 : -90}deg)` }}><path d="M4.5 8.5h15L12 17.5z" /></svg>
        </span>
      </button>
      {open && (
        <div className={`bp-se${narrow ? "" : " two"}`} style={{ borderTop: `1px solid ${T.separator}` }}>
          <div style={{ minWidth: 0 }}>
            <div className="bp-se-row" style={{ borderColor: "transparent" }}>
              <span className="bp-se-name" style={{ fontSize: 11, color: T.textTertiary }}>Tax year</span>
              <select aria-label="Most recent tax year" value={e.year} onChange={(ev) => save({ year: Number(ev.target.value) })} className="bp-se-year" style={{ color: T.text, borderColor: T.inputBorder || T.separator, background: T.inputBg, fontFamily: FONT }}>
                {yearOpts.map((y) => <option key={y} value={y}>{y}</option>)}
              </select>
              <span style={{ textAlign: "right", paddingRight: 10, fontSize: 13, fontWeight: 700, color: T.textSecondary }}>{e.year - 1}</span>
            </div>
            {LINES.map((l) => l
              ? cellRow(l[0], l[1], l[2], [0, 1].map((i) => <Box key={i} T={T} value={s.years?.[i]?.[l[0]]} onChange={(v) => setLine(i, l[0], v)} label={`${l[1]}, ${names[i]}`} />))
              : <div key="add" className="bp-reo-h" style={{ fontFamily: MONO, color: T.textTertiary, padding: "12px 0 4px" }}>Added back</div>)}
            {cellRow("days", "Fair rental days", "Line 2. Blank is a full year", [0, 1].map((i) => <Box key={i} T={T} plain placeholder="365" value={s.years?.[i]?.days} onChange={(v) => setLine(i, "days", Math.min(366, Math.round(v)))} label={`Fair rental days, ${names[i]}`} />))}
          </div>
          <div style={{ minWidth: 0 }}>
            <div className="bp-se-row figh" style={{ borderColor: "transparent" }}>
              <span />
              {names.map((n) => <span key={n} style={{ textAlign: "right", paddingRight: 10, fontSize: 13, fontWeight: 700, color: T.textSecondary }}>{n}</span>)}
            </div>
            {figures("net", "Net", "Rents − expenses", (y) => signed(y.net, fmt))}
            {figures("add", "Added back", null, (y) => `+${fmt(y.addBacks)}`)}
            {figures("adj", "Adjusted", "For the year", (y) => signed(y.adjusted, fmt))}
            {figures("mos", "Months", null, (y) => `÷ ${Math.round(y.months * 10) / 10}`)}
            {figures("mo", "A month", "Before PITIA", (y) => signed(y.monthly, fmt), true)}
            <div role="radiogroup" aria-label="Which years count" style={{ display: "grid", gap: 8, marginTop: 12 }}>
              {method("1yr", "1-year", e.oneYr, !a.ready, `${e.year}, Fannie Mae's method`)}
              {method("2yr", "2-year average", e.twoYr, !e.ready || e.twoYr == null || e.declining,
                e.declining ? "Declining, so the most recent year counts" : b.ready ? `${e.year - 1} and ${e.year}` : `Fill in ${e.year - 1} to use it`)}
            </div>
            {part.map(({ y, i }) => (
              <label key={i} className="bp-se-part" style={{ color: T.textSecondary }}>
                <input type="checkbox" checked={!!s.years?.[i]?.short} onChange={(ev) => setLine(i, "short", ev.target.checked)} />
                <span>{names[i]}: bought, first rented or down for repairs that year. Divide by {Math.round(y.days / 3) / 10} months, not 12. The lender will want it documented.</span>
              </label>
            ))}
          </div>
          <div style={{ gridColumn: "1 / -1" }}>
            {problems.length > 0 && <Note label="Schedule E · check" color={T.orange}>{problems.join(" ")}</Note>}
            {e.declining && <Note label="Schedule E · declining" color={T.orange}>{names[0]} came in under {names[1]}, so {names[0]} alone counts.</Note>}
            {e.on && c.dti > 0 && <Note label="Schedule E · experience" color={T.blue}>Income left over after PITIA counts only with 12 months of property management history. 365 fair rental days on the return shows it. Without it, the rent can only cover this property's own PITIA.</Note>}
            <div style={{ fontSize: 11, color: T.textTertiary, marginTop: 10, lineHeight: 1.5 }}>
              Fannie Mae B3-3.8-04: net income plus the add-backs, over the months, less the full PITIA. Interest, taxes, insurance and HOA are added back because today's PITIA comes off in their place.
            </div>
          </div>
        </div>
      )}
    </div></div>
  );
}

/** Which rent figure counts: the switch at the top of "How it counts in DTI". */
export function RentSource({ T, r, c, updateReo }) {
  const e = c.schedE;
  if (!e.ready) return null;
  const pick = (use) => updateReo(r.id, "schedE", { ...(r.schedE || {}), use });
  const opt = (on, use, label) => (
    <button type="button" role="radio" aria-checked={on} onClick={() => pick(use)}
      style={on ? { background: T.card, color: T.text, boxShadow: "0 1px 2px rgba(11,37,69,0.18)" } : { color: T.textTertiary }}>{label}</button>
  );
  return (
    <span className="bp-reo-per" role="radiogroup" aria-label="Which rental income counts in DTI" style={{ background: T.inputBg, borderColor: T.separator }}>
      {opt(!e.on, "rent", "75% of rent")}{opt(e.on, "schedE", "Schedule E")}
    </span>
  );
}
