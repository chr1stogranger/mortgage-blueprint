import React from "react";
import { FONT } from "../lib/fonts.js";
import Icon from "../Icon";
import { taxYearLabel } from "../lib/taxBill.js";

// ── "Pull the tax bill" (Chris 2026-12-04) ──
// One quiet link at the foot of the Tax breakdown (and beside the seller's
// taxes in Side Notes, `compact`). It fills the fields itself, then says in
// one line what it filled and where the figures came from, with Undo. The
// state and the writing are lib/useTaxBill.js; this only draws it.
//
// A county bill is the bill. A listing record is an estimate and says so.

const usd = (n) => `$${Math.round(Number(n) || 0).toLocaleString("en-US")}`;

export default function TaxBillPull({ T, taxBill, isRefi, compact = false }) {
  if (!taxBill?.canPull) return null;
  const { status, bill, fields, candidates, pull, undo, canUndo } = taxBill;
  const link = { background: "none", border: "none", padding: 0, cursor: "pointer", fontSize: 11, fontWeight: 600, fontFamily: FONT, color: T.blue, whiteSpace: "nowrap", display: "inline-flex", alignItems: "center", gap: 4, textDecoration: "none" };
  const line = { fontSize: 11, color: T.textSecondary, lineHeight: 1.45, fontFamily: FONT };
  const wrap = compact ? { padding: "6px 14px 8px" } : { marginTop: 8, paddingTop: 8, borderTop: `1px solid ${T.separator}` };
  const whose = isRefi ? "the owner's" : "the seller's";

  if (status === "loading") {
    return <div style={wrap}><span style={{ ...line, color: T.textTertiary }}>Looking up the tax bill…</span></div>;
  }

  if (status === "pick") {
    return (
      <div style={wrap}>
        <div style={{ ...line, marginBottom: 4 }}>{candidates.length > 1 ? "More than one bill matches this address. Which one?" : "Is this the home?"}</div>
        <div style={{ display: "flex", flexDirection: "column", gap: 4, alignItems: "flex-start" }}>
          {candidates.map((c) => (
            <button key={c.asmt} type="button" onClick={() => pull(c.asmt)} style={{ ...link, whiteSpace: "normal", textAlign: "left" }}>
              {c.situs}{c.total > 0 ? ` · ${usd(c.total)} a year` : ""}
            </button>
          ))}
          <button type="button" onClick={undo} style={{ ...link, color: T.textTertiary }}>None of these</button>
        </div>
      </div>
    );
  }

  if (status === "done" && bill && fields) {
    const county = bill.source === "county";
    const parts = [
      `${usd(fields.sellerTaxes)} a year`,
      fields.ratePct ? `rate ${fields.ratePct.toFixed(4)}%` : null,
      fields.fixed !== null ? `fixed assessments ${usd(fields.fixed)}${fields.estimate ? " (estimate)" : ""}` : null,
    ].filter(Boolean).join(", ");
    return (
      <div style={wrap}>
        <div style={line}>
          <span style={{ fontWeight: 600, color: T.text }}>
            {county ? `${bill.county} County bill, ${taxYearLabel(bill.year)}` : `Listing record, ${bill.year}`}
          </span>
          {bill.situs ? ` · ${bill.situs}` : ""}
          {`: ${parts}.`}
          {county
            ? ` Filled in above${isRefi ? "" : ", and as the seller's taxes in Side Notes"}.`
            : ` ${fields.fixed !== null ? "The fixed assessments are worked out from the total, not read off a bill" : "This record does not show the fixed assessments"}: check them against ${whose} bill.`}
        </div>
        <div style={{ display: "flex", gap: 12, marginTop: 4, flexWrap: "wrap" }}>
          {county && bill.billUrl && (
            <a href={bill.billUrl} target="_blank" rel="noopener noreferrer" style={link}>View the bill <Icon name="external-link" size={11} /></a>
          )}
          {canUndo && <button type="button" onClick={undo} style={{ ...link, color: T.textTertiary }}>Undo</button>}
        </div>
      </div>
    );
  }

  return (
    <div style={wrap}>
      <button type="button" onClick={() => pull()} style={link}>
        <Icon name="search" size={11} /> {compact ? "Pull from the tax bill" : `Pull ${whose} tax bill`}
      </button>
      {status === "miss" && <div style={{ ...line, color: T.orange, marginTop: 3 }}>No tax bill found for this address. Read it off the county's site and type it in.</div>}
      {status === "error" && <div style={{ ...line, color: T.orange, marginTop: 3 }}>The lookup did not answer. Try again in a moment.</div>}
      {status === "idle" && !compact && <div style={{ ...line, color: T.textTertiary, marginTop: 2, fontSize: 10 }}>Fills the tax rate and fixed assessments from the bill on file for this address.</div>}
    </div>
  );
}
