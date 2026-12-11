// What homes in the ZIP pay, under Payment Breakdown's Insurance row on a
// California purchase, shown only while the row's "Annual" chevron is open
// (Chris 2026-12-03, .claude/mockups/home-insurance-by-area.html):
// what homes in the ZIP averaged (the Department of Insurance's latest year),
// with Use to put it in the box, and the CAL FIRE and FEMA flood zone chips
// when the address is in one (flood: Chris 2026-12-11, lib/floodZone.js). The box stays the person's number: nothing changes until Use.
import React from "react";
import { FONT } from "../lib/fonts.js";
import { highRiskPct, insuranceTrendPct } from "../lib/homeInsurance.js";
import { caInsurancePath } from "../lib/seoPaths.js";
import { openSite } from "./TaxSitePanel.jsx";
import { useWidth } from "../lib/useWidth.js";
import { useInsUplift, upliftAmount, INS_UPLIFT_MAX } from "../lib/insUplift.js";

// The small percent box: how much premiums are assumed to have risen since
// the data year (lib/insUplift.js). The person's own, kept on the device.
export function UpliftBox({ T, pct, setPct, year }) {
  const [draft, setDraft] = React.useState(null);
  return (
    <span style={{ display: "inline-flex", alignItems: "center", border: `1px solid ${T.inputBorder || T.cardBorder}`, borderRadius: 7, background: T.inputBg || T.card, padding: "0 5px 0 3px", margin: "0 2px", fontWeight: 700, color: T.text, verticalAlign: "baseline" }}>
      <input type="text" inputMode="numeric" aria-label={`Percent premiums have risen since ${year}`} title={`How much premiums are assumed to have risen since ${year}. Change it to what you are seeing.`}
        value={draft ?? String(pct)}
        onFocus={(e) => e.target.select()}
        onChange={(e) => { const raw = e.target.value.replace(/[^0-9]/g, "").slice(0, 3); setDraft(raw); if (raw !== "") setPct(Math.min(INS_UPLIFT_MAX, Number(raw))); }}
        onBlur={() => setDraft(null)}
        onKeyDown={(e) => { if (e.key === "Enter") e.target.blur(); }}
        style={{ width: "3.2ch", border: 0, outline: 0, background: "none", padding: 0, font: "inherit", color: "inherit", textAlign: "right" }} />%
    </span>
  );
}

export function verdictColor(T, level) {
  return level === "hard" ? T.red : level === "shop" ? T.orange : T.green;
}

export function floodColor(T, tone) {
  return tone === "high" ? T.red : tone === "watch" ? T.orange : T.textSecondary;
}

// compact: the small chip for a phone's Insurance row, where the full one ran
// into the monthly box (Chris 2026-12-07).
export function Chip({ color, children, title, compact }) {
  return (
    <span title={title} style={{ display: "inline-flex", alignItems: "center", gap: compact ? 3 : 5, fontSize: compact ? 9.5 : 11, fontWeight: 600, color, background: `${color}18`, border: `1px solid ${color}38`, borderRadius: 9999, padding: compact ? "1px 5px" : "2px 8px", whiteSpace: "nowrap", fontFamily: FONT }}>
      <span style={{ width: compact ? 5 : 6, height: compact ? 5 : 6, borderRadius: 3, background: color, flex: "none" }} />{children}
    </span>
  );
}

// The closed Insurance row's chips: flood, then hard to insure. They fit the
// room left on the row (Side Notes docked beside it, a phone), never run over
// the monthly box: both, then flood alone (it adds a bill), then one word.
export function InsuranceRowChips({ T, area, phone, onOpen }) {
  const [ref, w] = useWidth();
  const flood = area?.flood?.chip ? area.flood : null;
  const verdict = area?.verdict && area.verdict.level !== "easy" ? area.verdict : null;
  const short = phone || (w > 0 && w < (flood ? 100 : 110));
  const shortVerdict = verdict && (verdict.level === "hard" ? "Hard" : w > 0 && w < 68 ? "Shop" : verdict.label);
  const chip = (key, color, title, text) => (
    <span key={key} role="button" tabIndex={0} onClick={onOpen} style={{ cursor: "pointer", display: "inline-flex" }}
      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onOpen(); } }}>
      <Chip compact={short} color={color} title={title}>{text}</Chip>
    </span>
  );
  return (
    <span ref={ref} style={{ display: "flex", alignItems: "center", gap: 6, flex: "1 1 0", minWidth: 0, overflow: "hidden" }}>
      {flood && chip("flood", floodColor(T, flood.tone), `FEMA flood zone at this address: ${flood.label}`, short ? "Flood" : flood.chip)}
      {verdict && (!flood || (!phone && w >= 215)) && chip("verdict", verdictColor(T, verdict.level), `${verdict.label}: what homes in this ZIP pay, and why`, short ? shortVerdict : verdict.label)}
    </span>
  );
}

export default function InsuranceAreaLine({ T, area, monthly, onUse, onMore, fmt }) {
  const [uplift, setUplift] = useInsUplift();
  if (!area?.ins) return null;
  const { ins, fire, flood, verdict, lastYear } = area;
  // The reported average is a few years old: what goes in the box is the
  // estimate for today, the average plus the assumed increase.
  const today = upliftAmount(ins.avg, uplift);
  const avgMo = Math.round(today / 12);
  const trend = insuranceTrendPct(ins);
  const hi = highRiskPct(ins);
  const same = Math.abs((monthly || 0) - avgMo) < 1;
  const zoneColor = fire && (fire.zone === 1 ? T.orange : T.red);
  const sub = [
    trend && trend.pct > 0 ? `Up ${trend.pct}% since ${trend.from}` : null,
    hi != null && hi > 0 ? `insurers rate ${hi}% of homes here high or extreme wildfire risk` : null,
  ].filter(Boolean).join(" · ");
  return (
    <div style={{ marginLeft: 14, padding: "2px 0 6px" }}>
      <div style={{ background: T.bg, borderRadius: 12, padding: "9px 12px", fontFamily: FONT, fontSize: 12, color: T.textSecondary, lineHeight: 1.45 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          {fire && fire.zone > 0 && <Chip color={zoneColor} title="CAL FIRE Fire Hazard Severity Zone at this address">CAL FIRE: {fire.label} fire zone</Chip>}
          <span style={{ flex: "1 1 220px" }}>
            Homes in <b style={{ color: T.text }}>{ins.zip}</b> averaged <b style={{ color: T.text }}>{fmt(ins.avg)}/yr</b> in {lastYear}.
            {" "}Assuming premiums are up <UpliftBox T={T} pct={uplift} setPct={setUplift} year={lastYear} /> since, about <b style={{ color: T.text }}>{fmt(today)}/yr</b> today
            <span style={{ color: T.textTertiary }}> ({fmt(avgMo)}/mo)</span>
          </span>
          {!same && onUse && (
            <button type="button" onClick={() => onUse(avgMo * 12)} title={`Set Insurance to ${fmt(avgMo)}/mo: the ${lastYear} average for ${ins.zip} plus ${uplift}%`}
              style={{ marginLeft: "auto", background: "none", border: `1px solid ${T.blue}`, color: T.blue, borderRadius: 9999, padding: "3px 11px", fontSize: 11, fontWeight: 600, cursor: "pointer", fontFamily: FONT, whiteSpace: "nowrap" }}>
              Use {fmt(avgMo)}
            </button>
          )}
        </div>
        {/* Nothing for a minimal zone, like the fire chip: the Side Notes card says it. */}
        {flood?.text && (
          <div style={{ display: "flex", alignItems: "baseline", gap: 8, flexWrap: "wrap", marginTop: 6 }}>
            <Chip color={floodColor(T, flood.tone)} title="FEMA flood zone at this address">FEMA flood: {flood.label}</Chip>
            <span style={{ flex: "1 1 220px" }}>{flood.text}</span>
          </div>
        )}
        {(
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", marginTop: 5, fontSize: 11, color: T.textTertiary }}>
            {verdict && verdict.level !== "easy" && <Chip color={verdictColor(T, verdict.level)}>{verdict.label}</Chip>}
            {sub && <span>{sub}</span>}
            {onMore && <span role="button" tabIndex={0} onClick={onMore} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onMore(); } }}
              style={{ color: T.blue, fontWeight: 600, cursor: "pointer" }}>Insurance notes</span>}
            {/* The public map beside the Blueprint, opened on this ZIP (Chris 2026-12-03). */}
            <span role="button" tabIndex={0} onClick={() => openSite("ins", caInsurancePath(ins.zip))} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openSite("ins", caInsurancePath(ins.zip)); } }}
              style={{ color: T.blue, fontWeight: 600, cursor: "pointer" }}>Insurance map</span>
          </div>
        )}
      </div>
    </div>
  );
}
