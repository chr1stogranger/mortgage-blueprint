// src/lib/ComparePdf.jsx
//
// The comparison as a one-page PDF (Chris 2026-12-21): every option at a
// glance with the best in each column in green, then the breakdown of up to
// four of them under ONE row of option names. It draws lib/comparePdf.js
// buildComparePdf() and works nothing out. Inter only; importing
// FeesWorksheetPdf registers the fonts before anything renders.
import React from "react";
import { Document, Page, View, Text, StyleSheet } from "@react-pdf/renderer";
import "./FeesWorksheetPdf.jsx";

const NAVY = "#0B2545", BLUE = "#3B6BF5", INK = "#171717", SUB = "#525252", MUTED = "#737373", HAIR = "#E1E6EE", GREEN = "#0E8A45", TINT = "#EEF3FB", GTINT = "#E7F6EC";

const s = StyleSheet.create({
  page: { paddingTop: 24, paddingBottom: 56, paddingHorizontal: 34, fontFamily: "Inter", fontSize: 8.5, color: INK, backgroundColor: "#FFFFFF" },
  headerRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start" },
  loName: { fontFamily: "Inter-Bold", fontSize: 14 },
  loMeta: { fontSize: 8, color: SUB, marginTop: 2 },
  hTitle: { fontFamily: "Inter-Bold", fontSize: 18, color: NAVY, textAlign: "right", letterSpacing: -0.3 },
  hSub: { fontSize: 8.5, color: SUB, textAlign: "right", marginTop: 3 },
  cap: { flexDirection: "row", alignItems: "center", backgroundColor: NAVY, borderRadius: 5, paddingVertical: 3.5, paddingHorizontal: 9, marginTop: 6 },
  capNo: { fontFamily: "Inter-Bold", fontSize: 7, color: "#9DB8E8", letterSpacing: 1, marginRight: 8 },
  capT: { fontFamily: "Inter-Bold", fontSize: 9.5, color: "#FFFFFF" },
  capR: { marginLeft: "auto", fontSize: 7.5, color: "#C9D6EC" },
  th: { flexDirection: "row", paddingVertical: 4, borderBottomWidth: 0.8, borderBottomColor: HAIR },
  thT: { fontFamily: "Inter-Bold", fontSize: 6.8, color: MUTED, letterSpacing: 0.7, textTransform: "uppercase" },
  tr: { flexDirection: "row", alignItems: "center", paddingVertical: 2.4, borderBottomWidth: 0.6, borderBottomColor: HAIR },
  letter: { width: 13, height: 13, borderRadius: 3.5, backgroundColor: TINT, color: BLUE, fontFamily: "Inter-Bold", fontSize: 7.5, textAlign: "center", paddingTop: 2, marginRight: 6 },
  name: { fontFamily: "Inter-Bold", fontSize: 8.5 },
  spec: { fontSize: 7, color: MUTED, marginTop: 1 },
  num: { flex: 1, textAlign: "right", fontSize: 8.5 },
  win: { color: GREEN, fontFamily: "Inter-Bold" },
  optRow: { flexDirection: "row", alignItems: "stretch", marginTop: 6, borderRadius: 5, backgroundColor: TINT },
  optCell: { flex: 1, paddingVertical: 5, paddingHorizontal: 6, alignItems: "center" },
  optName: { fontFamily: "Inter-Bold", fontSize: 8.5, textAlign: "center", marginTop: 3 },
  label: { width: 150, fontSize: 8.2, color: SUB, paddingRight: 6 },
  cell: { flex: 1, textAlign: "center", fontSize: 8.6 },
  band: { backgroundColor: TINT, borderBottomWidth: 0, borderRadius: 4, paddingVertical: 4 },
  bandL: { fontFamily: "Inter-Bold", color: NAVY },
  bandC: { fontFamily: "Inter-Bold", fontSize: 10, color: NAVY },
  bandWin: { color: GREEN },
  note: { fontSize: 7.2, color: MUTED, marginTop: 5, lineHeight: 1.4 },
  foot: { position: "absolute", left: 34, right: 34, bottom: 14 },
  disclaimer: { fontSize: 6.4, color: MUTED, lineHeight: 1.35 },
  footBrand: { fontSize: 7.5, fontFamily: "Inter-Bold", color: INK, marginTop: 4 },
  footGen: { fontSize: 6.8, color: MUTED, marginTop: 1 },
});

// Board columns: Down carries two figures, Rate one short one.
const FLEX = [1, 1.45, 0.62, 1.05, 1, 0.95];

const Cap = ({ no, title, right }) => (
  <View style={s.cap} wrap={false}>
    <Text style={s.capNo}>{no}</Text>
    <Text style={s.capT}>{title}</Text>
    {!!right && <Text style={s.capR}>{right}</Text>}
  </View>
);

export function CompareDoc({ data: d }) {
  if (!d) return <Document><Page size="LETTER" style={s.page}><Text>Nothing to compare yet.</Text></Page></Document>;
  const dateStr = new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });
  const lo = d.lo || {};
  const nameW = 205;
  return (
    <Document title={`Loan options compared${d.borrowerName ? `: ${d.borrowerName}` : ""}`} author={lo.loanOfficer || "Loan Officer"}>
      <Page size="LETTER" style={s.page}>
        <View style={s.headerRow}>
          <View>
            <Text style={s.loName}>{lo.loanOfficer || "Loan Officer"}</Text>
            <Text style={s.loMeta}>Loan Officer{lo.loNmls ? ` · NMLS #${lo.loNmls}` : ""}</Text>
            {!!lo.loPhone && <Text style={s.loMeta}>{lo.loPhone}</Text>}
            {!!lo.loEmail && <Text style={s.loMeta}>{lo.loEmail}</Text>}
          </View>
          <View>
            <Text style={s.hTitle}>YOUR OPTIONS, SIDE BY SIDE</Text>
            <Text style={s.hSub}>{[d.borrowerName ? `Prepared for ${d.borrowerName}` : "", dateStr].filter(Boolean).join(" · ")}</Text>
          </View>
        </View>

        <Cap no="01" title="At a glance" right={[`${d.count} options`, d.sortLabel].filter(Boolean).join(" · ")} />
        <View style={s.th}>
          <Text style={[s.thT, { width: nameW }]}>Option</Text>
          {d.board.heads.map((h, i) => <Text key={i} style={[s.thT, { flex: FLEX[i], textAlign: "right" }]}>{h}</Text>)}
        </View>
        {d.board.rows.map((r, ri) => (
          <View key={ri} style={s.tr} wrap={false}>
            <View style={{ width: nameW, flexDirection: "row", alignItems: "center", paddingRight: 6 }}>
              <Text style={s.letter}>{r.letter}</Text>
              <View style={{ flex: 1 }}>
                <Text style={s.name}>{r.name}</Text>
                <Text style={s.spec}>{r.spec}</Text>
              </View>
            </View>
            {r.cells.map((c, i) => <Text key={i} style={[s.num, { flex: FLEX[i] }, d.board.best[i] === ri ? s.win : null]}>{c}</Text>)}
          </View>
        ))}
        <Text style={[s.note, { marginTop: 3 }]}>Green is the lowest in its column.{d.lined ? ` ${d.lined}` : ""}</Text>

        {/* One row of names for every section under it */}
        <View style={s.optRow} wrap={false}>
          <View style={{ width: 150, justifyContent: "center", paddingLeft: 8 }}>
            <Text style={s.thT}>{d.partial ? `${d.options.length} of ${d.count} options` : "The breakdown"}</Text>
          </View>
          {d.options.map((o, i) => (
            <View key={i} style={s.optCell}>
              <Text style={[s.letter, { marginRight: 0, backgroundColor: "#FFFFFF" }]}>{o.letter}</Text>
              <Text style={s.optName}>{o.name}</Text>
            </View>
          ))}
        </View>
        {d.sections.map((sec, si) => (
          <View key={si} wrap={false}>
            <Cap no={String(si + 2).padStart(2, "0")} title={sec.title} />
            {sec.rows.map((r, ri) => (
              <View key={ri} style={[s.tr, r.band ? s.band : null]}>
                <Text style={[s.label, r.band ? s.bandL : null, r.band ? { paddingLeft: 8 } : null]}>{r.label}</Text>
                {r.cells.map((c, i) => (
                  <Text key={i} style={[s.cell, r.band ? s.bandC : null, r.best === i ? (r.band ? s.bandWin : s.win) : null]}>{c}</Text>
                ))}
              </View>
            ))}
          </View>
        ))}
        {d.options.some(o => o.est) && <Text style={s.note}>Figures for an option that is not the one open in the Blueprint are a quick estimate; open that option for exact figures.</Text>}

        <View style={s.foot} fixed>
          <Text style={s.disclaimer}>
            This comparison is provided for illustrative and informational purposes only, based on the loan scenarios provided. It is a hypothetical
            estimate: NOT a Loan Estimate, loan approval, rate lock, or commitment to lend. Actual rates, payments, and costs could be higher and
            will vary based on credit profile, property details, and lender guidelines. Until you lock your rate, terms are subject to change.
          </Text>
          <Text style={s.footBrand}>{lo.companyName || ""}{lo.companyNmls ? ` · Company NMLS #${lo.companyNmls}` : ""}</Text>
          <Text style={s.footGen}>Generated by Mortgage Blueprint, powered by RealStack · {dateStr}</Text>
        </View>
      </Page>
    </Document>
  );
}
