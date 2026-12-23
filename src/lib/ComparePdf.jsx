// src/lib/ComparePdf.jsx
//
// The comparison as a one-page PDF (Chris 2026-12-21): the refinance
// summary's header (loan officer, title, rule, who and where), then what
// every option shares said ONCE beside a QR code to the live Blueprint, every
// option at a glance with the best in each column in green, and the
// breakdown of up to four of them under one row of short names. It draws lib/comparePdf.js
// buildComparePdf() and works nothing out. Inter only; importing
// FeesWorksheetPdf registers the fonts before anything renders.
import { fmtPhone } from "./phone.js";
import React from "react";
import { Document, Page, View, Text, StyleSheet, Svg, Path } from "@react-pdf/renderer";
import qrcode from "qrcode-generator";
import "./FeesWorksheetPdf.jsx";

const NAVY = "#0B2545", BLUE = "#3B6BF5", INK = "#171717", SUB = "#525252", MUTED = "#737373", HAIR = "#E1E6EE", GREEN = "#0E8A45", TINT = "#EEF3FB", GTINT = "#E7F6EC";

const s = StyleSheet.create({
  page: { paddingTop: 24, paddingBottom: 62, paddingHorizontal: 34, fontFamily: "Inter", fontSize: 8.5, color: INK, backgroundColor: "#FFFFFF" },
  headerRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start" },
  loName: { fontFamily: "Inter-Bold", fontSize: 15 },
  loMeta: { fontSize: 8.5, color: SUB, marginTop: 2 },
  hTitle: { fontFamily: "Inter-Bold", fontSize: 17, color: NAVY, textAlign: "right" },
  hSub: { fontSize: 8.5, color: SUB, textAlign: "right", marginTop: 2 },
  rule: { height: 2, backgroundColor: NAVY, marginTop: 7, marginBottom: 6 },
  metaRow: { flexDirection: "row", justifyContent: "space-between", fontSize: 8, color: MUTED, marginBottom: 7 },
  info: { flexDirection: "row", alignItems: "stretch", marginBottom: 4 },
  grid: { flex: 1, flexDirection: "row", flexWrap: "wrap", backgroundColor: TINT, borderRadius: 5, paddingVertical: 4, paddingHorizontal: 4 },
  gCell: { width: "33.33%", paddingVertical: 4, paddingHorizontal: 7 },
  gLabel: { fontFamily: "Inter-Bold", fontSize: 6.4, color: MUTED, letterSpacing: 0.7, textTransform: "uppercase" },
  gValue: { fontFamily: "Inter-Bold", fontSize: 9.2, color: INK, marginTop: 2 },
  qrBox: { marginLeft: 8, flexDirection: "row", alignItems: "center", borderWidth: 0.8, borderColor: HAIR, borderRadius: 5, paddingVertical: 5, paddingHorizontal: 7 },
  qrT: { fontFamily: "Inter-Bold", fontSize: 8, color: NAVY },
  qrS: { fontSize: 6.8, color: MUTED, marginTop: 2, lineHeight: 1.35 },
  optSub: { fontSize: 7, color: MUTED, textAlign: "center", marginTop: 1 },
  cap: { flexDirection: "row", alignItems: "center", backgroundColor: NAVY, borderRadius: 5, paddingVertical: 3.5, paddingHorizontal: 9, marginTop: 6 },
  capNo: { fontFamily: "Inter-Bold", fontSize: 7, color: "#9DB8E8", letterSpacing: 1, marginRight: 8 },
  capT: { fontFamily: "Inter-Bold", fontSize: 9.5, color: "#FFFFFF" },
  capR: { marginLeft: "auto", fontSize: 7.5, color: "#C9D6EC" },
  th: { flexDirection: "row", paddingVertical: 4, borderBottomWidth: 0.8, borderBottomColor: HAIR },
  thT: { fontFamily: "Inter-Bold", fontSize: 6.8, color: MUTED, letterSpacing: 0.7, textTransform: "uppercase" },
  tr: { flexDirection: "row", alignItems: "center", paddingVertical: 3, borderBottomWidth: 0.6, borderBottomColor: HAIR },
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

// Board columns by key: Down carries two figures, Rate one short one.
const FLEX = { price: 1, downPct: 0.5, down: 1.05, loan: 1, rate: 0.62, net: 1.05, cash: 1, cost5: 0.95 };

// The link as a QR code, drawn as one path so it stays sharp in print.
function Qr({ value, size = 50 }) {
  let q;
  try { q = qrcode(0, "M"); q.addData(value); q.make(); } catch { return null; }
  const n = q.getModuleCount();
  let d = "";
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += `M${c} ${r}h1v1h-1z`;
  return <Svg width={size} height={size} viewBox={`-1 -1 ${n + 2} ${n + 2}`}><Path d={d} fill="#0B2545" /></Svg>;
}

const Cap = ({ no, title, right, style }) => (
  <View style={[s.cap, style]} wrap={false}>
    <Text style={s.capNo}>{no}</Text>
    <Text style={s.capT}>{title}</Text>
    {!!right && <Text style={s.capR}>{right}</Text>}
  </View>
);

export function CompareDoc({ data: d }) {
  if (!d) return <Document><Page size="LETTER" style={s.page}><Text>Nothing to compare yet.</Text></Page></Document>;
  const dateStr = new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });
  const lo = d.lo || {};
  const nameW = d.board.rows.some(r => r.name.length > 26) ? 190 : 130;
  const facts = d.facts || [];
  const where = (facts.find(f => f.label === "Property" || f.label === "Location") || {}).value || "";
  const grid = facts.filter(f => f.label !== "Property" && f.label !== "Location");
  // One page, always (Chris 2026-12-22): the rows share whatever height the
  // fixed parts leave, so a file with more rows (points, HOA, rents, more
  // options on the board) gets tighter rows instead of a second page.
  const hasInfo = grid.length > 0 || !!d.link;
  const nBoard = d.board.rows.length;
  const nSec = d.sections.reduce((n, sec) => n + sec.rows.length, 0);
  const nBands = d.sections.reduce((n, sec) => n + sec.rows.filter(r => r.band).length, 0);
  const nRows = nBoard + nSec;
  // Measured off a render: header to the meta row 108, the shared facts and
  // QR 66 (38 on one line), the board's cap and heads 34, its note, the row
  // of names 42, a section cap 27. A board row is as tall as its letter (13.6),
  // a breakdown row its type (11.6), a total band 6 more.
  const room = 792 - 24 - 62 - (108 + (hasInfo ? (grid.length > 3 || d.link ? 66 : 38) : 0) + 34 + (d.lined ? 28 : 17) + 42 + d.sections.length * 27 + 8);
  const padFor = (board, row, band, saved) => (room + saved - nBoard * board - nSec * row - nBands * band) / (2 * nRows);
  // A long board (ten options and up) also gets smaller type and closer caps.
  // A board row with a line under its name (a loan type or term that differs) is two lines tall.
  const two = d.board.rows.some(r => r.spec) ? 7.4 : 0;
  const compact = padFor(13.6 + two, 11.6, 6, 0) < 1;
  const pad = Math.max(0.4, Math.min(3, compact ? padFor(11.6 + two, 10.4, 4, (d.sections.length + 1) * 3) : padFor(13.6 + two, 11.6, 6, 0)));
  const rowPad = { paddingVertical: pad }, bandPad = { paddingVertical: Math.min(4, pad + 1) };
  const cz = compact ? { fontSize: 7.7 } : null, bz = compact ? { fontSize: 8.8 } : null;
  const lz = compact ? { width: 11, height: 11, fontSize: 6.8, paddingTop: 1.5 } : null;
  const capGap = compact ? { marginTop: 3 } : null;
  const anyEst = d.options.some(o => o.est);
  return (
    <Document title={`Loan options compared${d.borrowerName ? `: ${d.borrowerName}` : ""}`} author={lo.loanOfficer || "Loan Officer"}>
      <Page size="LETTER" style={s.page}>
        {/* Header: the refinance summary's (Chris 2026-12-21) */}
        <View style={s.headerRow}>
          <View>
            <Text style={s.loName}>{lo.loanOfficer || "Loan Officer"}</Text>
            <Text style={s.loMeta}>Loan Officer{lo.loNmls ? ` · NMLS #${lo.loNmls}` : ""}</Text>
            {!!lo.loPhone && <Text style={s.loMeta}>{fmtPhone(lo.loPhone)}</Text>}
            {!!lo.loEmail && <Text style={s.loMeta}>{lo.loEmail}</Text>}
          </View>
          <View>
            <Text style={s.hTitle}>LOAN OPTIONS COMPARISON</Text>
            <Text style={s.hSub}>
              <Text style={{ color: INK, fontFamily: "Inter-Bold" }}>Real</Text>
              <Text style={{ color: BLUE, fontFamily: "Inter-Bold" }}>Stack</Text>
              {"  ·  Blueprint"}
            </Text>
          </View>
        </View>
        <View style={s.rule} />
        <View style={s.metaRow}>
          <Text>{d.borrowerName ? `Prepared for ${d.borrowerName}` : " "}</Text>
          <Text>{where || " "}</Text>
          <Text>{dateStr}</Text>
        </View>
        {(grid.length > 0 || !!d.link) && (
          <View style={s.info}>
            {grid.length > 0 && (
              <View style={s.grid}>
                {grid.map((f, i) => (
                  <View key={i} style={s.gCell}>
                    <Text style={s.gLabel}>{f.label}</Text>
                    <Text style={s.gValue}>{f.value}</Text>
                  </View>
                ))}
              </View>
            )}
            {!!d.link && (
              <View style={[s.qrBox, grid.length ? null : { marginLeft: 0 }]}>
                <Qr value={d.link} />
                <View style={{ marginLeft: 7, width: 92 }}>
                  <Text style={s.qrT}>Open these live</Text>
                  <Text style={s.qrS}>Scan to open your Blueprint and change any number.</Text>
                </View>
              </View>
            )}
          </View>
        )}

        <Cap no="01" style={capGap} title="At a glance" right={[`${d.count} options`, d.sortLabel].filter(Boolean).join(" · ")} />
        <View style={s.th}>
          <Text style={[s.thT, { width: nameW }]}>Loan type</Text>
          {d.board.heads.map((h, i) => <Text key={i} style={[s.thT, { flex: FLEX[d.board.keys[i]] || 1, textAlign: "right" }]}>{h}</Text>)}
        </View>
        {d.board.rows.map((r, ri) => (
          <View key={ri} style={[s.tr, rowPad]} wrap={false}>
            <View style={{ width: nameW, flexDirection: "row", alignItems: "center", paddingRight: 6 }}>
              <Text style={[s.letter, lz]}>{r.letter}</Text>
              <View style={{ flex: 1 }}>
                <Text style={[s.name, cz]}>{r.name}</Text>
                {!!r.spec && <Text style={s.spec}>{r.spec}</Text>}
              </View>
            </View>
            {r.cells.map((c, i) => <Text key={i} style={[s.num, cz, { flex: FLEX[d.board.keys[i]] || 1 }, d.board.best[i] === ri ? s.win : null]}>{c}</Text>)}
          </View>
        ))}
        <Text style={[s.note, { marginTop: 3 }]}>Green is the lowest in its column.{anyEst ? " An option that is not the one open in the Blueprint is a quick estimate; open it for exact figures." : ""}{d.lined ? ` ${d.lined}` : ""}</Text>

        {/* One row of names for every section under it */}
        <View style={[s.optRow, capGap]} wrap={false}>
          <View style={{ width: 150, justifyContent: "center", paddingLeft: 8 }}>
            <Text style={s.thT}>{d.partial ? `${d.options.length} of ${d.count} options` : "The breakdown"}</Text>
          </View>
          {d.options.map((o, i) => (
            <View key={i} style={s.optCell}>
              <Text style={[s.letter, { marginRight: 0, backgroundColor: "#FFFFFF" }]}>{o.letter}</Text>
              <Text style={s.optName}>{o.name}</Text>
              {!!o.sub && !/down/i.test(o.name) && <Text style={s.optSub}>{o.sub}</Text>}
            </View>
          ))}
        </View>
        {d.sections.map((sec, si) => (
          <View key={si} wrap={false}>
            <Cap no={String(si + 2).padStart(2, "0")} style={capGap} title={sec.title} />
            {sec.rows.map((r, ri) => (
              <View key={ri} style={[s.tr, rowPad, r.band ? s.band : null, r.band ? bandPad : null]}>
                <Text style={[s.label, cz, r.band ? s.bandL : null, r.band ? { paddingLeft: 8 } : null]}>{r.label}</Text>
                {r.cells.map((c, i) => (
                  <Text key={i} style={[s.cell, cz, r.band ? s.bandC : null, r.band ? bz : null, r.best === i ? (r.band ? s.bandWin : s.win) : null]}>{c}</Text>
                ))}
              </View>
            ))}
          </View>
        ))}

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
