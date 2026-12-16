// src/lib/RateLadderPdf.jsx
//
// "Your rate options": an optional page appended to the Fees Worksheet and the
// Refi Savings Summary when the scenario has rates priced. The client's
// shortlist, never the whole matrix (Chris 2026-12-15): the starred rates side
// by side, which one costs least for how long, and the gap year by year.
// Takes the plain-data snapshot from lib/rateLadder.js ladderPdfData(), so it
// never recomputes: whatever the screen showed is what prints. Inter only
// (Brand Kit); fonts are registered by FeesWorksheetPdf.jsx, which imports
// this module, so registration always precedes render.

import React from "react";
import { Page, View, Text, StyleSheet } from "@react-pdf/renderer";

const NAVY = "#0B2545", BLUE = "#3B6BF5", INK = "#171717", SUB = "#525252", MUTED = "#737373", HAIR = "#E1E6EE", GREEN = "#0E8A45", TINT = "#EEF3FB";
const usd = (v) => "$" + Math.round(Math.abs(v || 0)).toLocaleString("en-US");
const rate = (r) => `${(+r).toFixed(3)}%`;
const dayText = (d) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d || ""); return m ? new Date(+m[1], m[2] - 1, +m[3]).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" }) : d; };
const yrs = (y) => `${y} ${y === 1 ? "year" : "years"}`;

const s = StyleSheet.create({
  page: { paddingTop: 34, paddingBottom: 46, paddingHorizontal: 38, fontFamily: "Inter", fontSize: 9, color: INK, backgroundColor: "#FFFFFF" },
  title: { fontFamily: "Inter-Bold", fontSize: 21, color: NAVY, letterSpacing: -0.4 },
  sub: { fontSize: 9, color: SUB, marginTop: 4 },
  lead: { marginTop: 18, marginBottom: 12, fontSize: 12, color: SUB },
  leadB: { fontFamily: "Inter-Bold", color: INK },
  track: { flexDirection: "row", height: 24, borderRadius: 6, overflow: "hidden", backgroundColor: TINT },
  seg: { alignItems: "center", justifyContent: "center", borderRightWidth: 1.5, borderRightColor: "#FFFFFF" },
  segT: { fontFamily: "Inter-Bold", fontSize: 8.5 },
  tick: { position: "absolute", fontSize: 7.5, color: MUTED },
  cards: { flexDirection: "row", gap: 10, marginTop: 14 },
  card: { flex: 1, borderWidth: 1, borderColor: HAIR, borderRadius: 9, paddingVertical: 13, paddingHorizontal: 13 },
  best: { backgroundColor: NAVY, borderColor: NAVY },
  kind: { fontSize: 8.5, color: SUB },
  rate: { fontFamily: "Inter-Bold", fontSize: 23, letterSpacing: -0.6, marginTop: 4, marginBottom: 9 },
  line: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 4.5, borderTopWidth: 0.7, borderTopColor: HAIR },
  k: { fontSize: 8, color: SUB },
  v: { fontSize: 9.5, fontFamily: "Inter-Bold" },
  verdict: { borderTopWidth: 0.7, borderTopColor: HAIR, paddingTop: 7, marginTop: 1 },
  h2: { fontFamily: "Inter-Bold", fontSize: 11.5, color: NAVY, marginTop: 24 },
  h2sub: { fontSize: 8.5, color: SUB, marginTop: 3, marginBottom: 7 },
  row: { flexDirection: "row", alignItems: "center", paddingVertical: 6.5, borderBottomWidth: 0.7, borderBottomColor: HAIR },
  cell: { flex: 1, textAlign: "right", fontSize: 9.5, color: SUB },
  note: { fontSize: 7.8, color: MUTED, lineHeight: 1.5, marginTop: 16 },
  foot: { position: "absolute", left: 38, right: 38, bottom: 16, fontSize: 6.8, color: MUTED, lineHeight: 1.35 },
});

// The first ten years, where the answer changes, on an even scale.
const SPAN = 120;

export function RateLadderPage(p) {
  const d = p.rateLadder;
  if (!d || !d.options || !d.options.length) return null;
  const dateStr = new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });
  const best = d.options.find((o) => o.best), many = d.options.length > 1, after = d.taxRate > 0;
  const segs = d.windows.filter((w) => w.from < SPAN).map((w) => ({ ...w, pct: (Math.min(w.to, SPAN) - w.from) / SPAN * 100 }));
  const tight = d.options.length > 4;
  return (
    <Page size="LETTER" style={s.page}>
      <Text style={s.title}>Your rate options</Text>
      <Text style={s.sub}>{[p.borrowerName, p.scenarioName, `${usd(d.loan)} loan`, d.asOf ? `pricing as of ${dayText(d.asOf)}` : "", d.estimated ? "estimated pricing" : ""].filter(Boolean).join("  ·  ")}</Text>

      {many ? (<>
        <Text style={s.lead}>If you keep this loan {yrs(d.holdYears)}, <Text style={s.leadB}>{rate(best.rate)} costs the least.</Text></Text>
        <View style={s.track}>
          {segs.map((w) => {
            const hot = w.rate === best.rate;
            return <View key={w.rate} style={[s.seg, { width: `${w.pct}%`, backgroundColor: hot ? BLUE : "#D6E0F5" }]}>{w.pct > 11 ? <Text style={[s.segT, { color: hot ? "#FFFFFF" : NAVY }]}>{rate(w.rate)}</Text> : null}</View>;
          })}
        </View>
        <View style={{ height: 13, marginTop: 4 }}>
          {[0, 2, 4, 6, 8, 10].map((y) => <Text key={y} style={[s.tick, y === 10 ? { right: 0 } : { left: `${y * 10}%` }]}>{y === 0 ? "Closing" : `${y} yr`}</Text>)}
        </View>
      </>) : <View style={{ height: 14 }} />}

      <View style={s.cards}>
        {d.options.map((o) => {
          const on = many && o.best, none = Math.abs(o.points) < 100, credit = o.points < 0 && !none;
          const soft = on ? { color: "#C9D6EE" } : null, ink = on ? { color: "#FFFFFF" } : null, rule = on ? { borderTopColor: "#34507F" } : null;
          return (
            <View key={o.rate} style={[s.card, on ? s.best : null, tight ? { paddingHorizontal: 8 } : null]}>
              <Text style={[s.kind, soft]}>{none ? "No points" : credit ? "Lender credit" : "Pay points"}</Text>
              <Text style={[s.rate, ink, tight ? { fontSize: 16 } : null]}>{rate(o.rate)}</Text>
              <View style={[s.line, rule]}><Text style={[s.k, soft]}>{credit ? (tight ? "Back" : "Back at closing") : tight ? "Points" : "Points at closing"}</Text><Text style={[s.v, credit ? { color: on ? "#B4FBE2" : GREEN } : ink]}>{none ? "None" : usd(o.points)}</Text></View>
              <View style={[s.line, rule]}><Text style={[s.k, soft]}>{tight ? "P&I" : "Principal & interest"}</Text><Text style={[s.v, ink]}>{usd(o.pi)}/mo</Text></View>
              {many ? <View style={[s.verdict, rule]}>
                <Text style={[{ fontFamily: "Inter-Bold", fontSize: 8.8 }, ink]}>{o.best ? "Costs the least" : `${usd(o.extra)} more`} over {yrs(d.holdYears)}</Text>
                <Text style={[{ fontSize: 8, color: SUB, marginTop: 3, lineHeight: 1.4 }, soft]}>{o.label}</Text>
              </View> : null}
            </View>
          );
        })}
      </View>

      {many ? (<>
        <Text style={s.h2}>If your plans change</Text>
        <Text style={s.h2sub}>What each rate costs over the cheapest one, by how long you keep the loan.</Text>
        <View style={[s.row, { borderBottomColor: NAVY }]}>
          <Text style={{ width: 110, paddingLeft: 4, fontSize: 8.5, color: SUB }}>Keep the loan</Text>
          {d.options.map((o) => <Text key={o.rate} style={[s.cell, { fontFamily: "Inter-Bold", color: INK, paddingRight: 4 }]}>{rate(o.rate)}</Text>)}
        </View>
        {d.years.map((y) => (
          <View key={y.year} style={[s.row, y.year === d.holdYears ? { backgroundColor: TINT } : null]}>
            <Text style={{ width: 110, paddingLeft: 4, fontSize: 9.5, fontFamily: y.year === d.holdYears ? "Inter-Bold" : "Inter" }}>{yrs(y.year)}</Text>
            {y.extra.map((v, i) => <Text key={i} style={[s.cell, { paddingRight: 4 }, v < 0.5 ? { fontFamily: "Inter-Bold", color: GREEN } : null]}>{v < 0.5 ? "Costs least" : `+${usd(v)}`}</Text>)}
          </View>
        ))}
      </>) : null}

      <Text style={s.note}>
        Cost is cash at closing plus the monthly principal and interest{after ? `, after estimated tax savings (${d.taxLabel}: ${d.taxNote})` : ", before any tax savings"}. {after ? (d.isRefi ? "Points on a refinance deduct over the life of the loan, so no upfront savings are counted. " : "Points paid on a purchase deduct in the year you close; a lender credit has no tax effect. ") : ""}It leaves out the loan balance, which a lower rate pays down faster.{after ? " Check tax questions with your CPA." : ""}
      </Text>

      <View style={s.foot}>
        <Text>Estimates only, not a commitment to lend. {d.locked ? `${d.locked}.` : "Not a rate lock: pricing changes daily."} {p.loanOfficer || ""}{p.loNmls ? ` · NMLS #${p.loNmls}` : ""}{p.companyName ? ` · ${p.companyName}` : ""}{p.companyNmls ? ` · Company NMLS #${p.companyNmls}` : ""} · Generated by Mortgage Blueprint, powered by RealStack · {dateStr}</Text>
      </View>
    </Page>
  );
}
