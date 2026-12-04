// What homes in the ZIP pay, under Payment Breakdown's Insurance row on a
// California purchase, shown only while the row's "Annual" chevron is open
// (Chris 2026-12-03, .claude/mockups/home-insurance-by-area.html):
// what homes in the ZIP averaged (the Department of Insurance's latest year),
// with Use to put it in the box, and the CAL FIRE zone chip when the address
// is in one. The box stays the person's number: nothing changes until Use.
import React from "react";
import { FONT } from "../lib/fonts.js";
import { highRiskPct, insuranceTrendPct } from "../lib/homeInsurance.js";
import { caInsurancePath } from "../lib/seoPaths.js";
import { openSite } from "./TaxSitePanel.jsx";

export function verdictColor(T, level) {
  return level === "hard" ? T.red : level === "shop" ? T.orange : T.green;
}

export function Chip({ color, children, title }) {
  return (
    <span title={title} style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 11, fontWeight: 600, color, background: `${color}18`, border: `1px solid ${color}38`, borderRadius: 9999, padding: "2px 8px", whiteSpace: "nowrap", fontFamily: FONT }}>
      <span style={{ width: 6, height: 6, borderRadius: 3, background: color }} />{children}
    </span>
  );
}

export default function InsuranceAreaLine({ T, area, monthly, onUse, onMore, fmt }) {
  if (!area?.ins) return null;
  const { ins, fire, verdict, lastYear } = area;
  const avgMo = Math.round(ins.avg / 12);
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
            Homes in <b style={{ color: T.text }}>{ins.zip}</b> averaged <b style={{ color: T.text }}>{fmt(ins.avg)}/yr</b> in {lastYear}
            <span style={{ color: T.textTertiary }}> ({fmt(avgMo)}/mo)</span>
          </span>
          {!same && onUse && (
            <button type="button" onClick={() => onUse(avgMo * 12)} title={`Set Insurance to ${fmt(avgMo)}/mo, the ${lastYear} average for ${ins.zip}`}
              style={{ marginLeft: "auto", background: "none", border: `1px solid ${T.blue}`, color: T.blue, borderRadius: 9999, padding: "3px 11px", fontSize: 11, fontWeight: 600, cursor: "pointer", fontFamily: FONT, whiteSpace: "nowrap" }}>
              Use {fmt(avgMo)}
            </button>
          )}
        </div>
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
