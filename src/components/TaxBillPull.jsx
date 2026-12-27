import React, { useRef, useState } from "react";
import { FONT } from "../lib/fonts.js";
import Icon from "../Icon";
import { taxYearLabel, paidLine } from "../lib/taxBill.js";

// ── "Pull the tax bill" (Chris 2026-12-04) ──
// One quiet link at the foot of the Tax breakdown (and beside the seller's
// taxes in Side Notes, `compact`). It fills the fields itself, then says in
// one line what it filled and where the figures came from, with Undo. The
// state and the writing are lib/useTaxBill.js; this only draws it.
//
// A county bill is the bill. A listing record is an estimate and says so. In a
// county whose bills can be read, a listing record means the county had no
// match (`bill.countyMiss`): it fills the yearly total only, and says why.
// A bill in hand (PDF or photo) can be chosen or dropped on the block when the
// reader is on (`taxBill.canRead`): the same figures, copied off the page.

const WHY = {
  not_bill: "That does not look like a property tax bill.",
  wrong_bill: "That is a supplemental or other tax notice. Use the yearly secured bill.",
  unclear: "The figures on this bill could not be read. Type them in from the bill.",
  file: "That file could not be opened. Use a PDF or a clear photo of the bill.",
  type: "Use a PDF or a photo (JPG or PNG) of the bill.",
  big: "That file is too large. Use a PDF under 3 MB, or a photo of the bill.",
  busy: "The bill reader is busy. Try again in a minute.",
  off: "The bill reader is not switched on.",
};

const usd = (n) => `$${Math.round(Number(n) || 0).toLocaleString("en-US")}`;

export default function TaxBillPull({ T, taxBill, isRefi, compact = false }) {
  // Hooks first: the block is mounted before an address is typed, and
  // `canPull` flips on while it is mounted. Hooks under the return crashed the
  // tab ("Rendered more hooks than during the previous render").
  const picker = useRef(null);
  const [over, setOver] = useState(false);
  if (!taxBill?.canPull) return null;
  const { status, bill, fields, candidates, pull, undo, canUndo, canRead, read, confirm, why, noted, paid, setPaid, hasBill } = taxBill;
  const link = { background: "none", border: "none", padding: 0, cursor: "pointer", fontSize: 11, fontWeight: 600, fontFamily: FONT, color: T.blue, whiteSpace: "nowrap", display: "inline-flex", alignItems: "center", gap: 4, textDecoration: "none" };
  const line = { fontSize: 11, color: T.textSecondary, lineHeight: 1.45, fontFamily: FONT };
  const box = compact ? { padding: "6px 14px 8px" } : { marginTop: 8, paddingTop: 8, borderTop: `1px solid ${T.separator}` };
  // The whole block takes a dropped file once the reader is on.
  const drop = canRead ? {
    onDragOver: (e) => { e.preventDefault(); setOver(true); },
    onDragLeave: () => setOver(false),
    onDrop: (e) => { e.preventDefault(); setOver(false); read(e.dataTransfer?.files?.[0]); },
  } : {};
  const wrap = { ...box, ...drop, ...(over ? { outline: `2px dashed ${T.blue}`, outlineOffset: 2, borderRadius: 8 } : {}) };
  const whose = isRefi ? "the owner's" : "the seller's";
  // Paid or not, each installment (Chris 2026-12-22): shown once there is a
  // bill (pulled, added or typed) or a mark. Kept on the scenario.
  const marked = !!(paid?.first || paid?.second);
  const mark = (which, v, label) => {
    const on = paid?.[which] === v;
    const tone = v === "paid" ? T.green : T.orange;
    return (
      <button type="button" role="radio" aria-checked={on} title={on ? "Tap to clear" : undefined} onClick={() => setPaid(which, v)}
        style={{ border: "none", borderRadius: 9999, padding: "5px 11px", minHeight: 28, fontSize: 11, fontWeight: 700, fontFamily: FONT, cursor: "pointer", whiteSpace: "nowrap", background: on ? tone : "transparent", color: on ? "#fff" : T.textSecondary }}>{label}</button>
    );
  };
  const paidRow = setPaid && (status === "done" || hasBill || marked) ? (
    <div style={{ display: "flex", gap: "6px 14px", flexWrap: "wrap", alignItems: "center", marginTop: 6 }}>
      {[["first", "1st installment"], ["second", "2nd installment"]].map(([which, name]) => (
        <span key={which} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
          <span style={{ ...line, fontWeight: 600, color: paid?.[which] ? T.text : T.textSecondary }}>{name}</span>
          <span role="radiogroup" aria-label={`${name} of this year's tax bill`} style={{ display: "inline-flex", padding: 2, borderRadius: 9999, background: T.inputBg, border: `1px solid ${T.inputBorder}` }}>
            {mark(which, "paid", "Paid")}{mark(which, "unpaid", "Not paid")}
          </span>
        </span>
      ))}
    </div>
  ) : null;

  if (status === "loading") {
    return <div style={wrap}><span style={{ ...line, color: T.textTertiary }}>Looking up the tax bill…</span></div>;
  }

  if (status === "reading") {
    return <div style={wrap}><span style={{ ...line, color: T.textTertiary }}>Reading the bill…</span></div>;
  }

  if (status === "confirm" && bill) {
    return (
      <div style={wrap}>
        <div style={{ ...line, marginBottom: 4 }}>This bill is for <span style={{ fontWeight: 600, color: T.text }}>{bill.situs || "another address"}</span>, not the address on this Blueprint. Use it anyway?</div>
        <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
          <button type="button" onClick={confirm} style={link}>Use this bill</button>
          <button type="button" onClick={undo} style={{ ...link, color: T.textTertiary }}>No</button>
        </div>
      </div>
    );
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
    const upload = bill.source === "upload";
    const read2 = county || upload; // figures read off a bill, not worked out
    const parts = [
      `${Number(fields.sellerTaxes) % 1 ? `$${Number(fields.sellerTaxes).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : usd(fields.sellerTaxes)} a year`,
      fields.ratePct ? `rate ${fields.ratePct.toFixed(4)}%` : null,
      fields.fixed !== null ? `fixed assessments ${fields.estimate ? `${usd(fields.fixed)} (estimate)` : `$${Number(fields.fixed).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}` : null,
    ].filter(Boolean).join(", ");
    return (
      <div style={wrap}>
        <div style={line}>
          <span style={{ fontWeight: 600, color: T.text }}>
            {county ? `${bill.county} County bill, ${taxYearLabel(bill.year)}`
              : upload ? ["The bill you added", taxYearLabel(bill.year)].filter(Boolean).join(", ")
              : `Listing record, ${bill.year}`}
          </span>
          {bill.situs ? ` · ${bill.situs}` : ""}
          {`: ${parts}.`}
          {read2
            ? ` Filled in above${isRefi ? "" : ", and as the seller's taxes in Side Notes"}.${upload ? ` ${fields.fixed === null || !fields.ratePct ? "The rest did not add up on the page, so it was left alone. " : ""}Read by software: check it against the bill.` : ""}`
            : bill.countyMiss
              ? <span style={{ color: T.orange }}>{` ${bill.countyMiss} County has no bill under this address as it is typed, so this is the listing record, not the bill. The tax rate and fixed assessments were left alone. Check the address${canRead ? ", or add the bill" : ""}.`}</span>
              : ` ${fields.fixed !== null ? "The fixed assessments are worked out from the total, not read off a bill" : "This record does not show the fixed assessments"}: check them against ${whose} bill.`}
          {read2 && paidLine(bill.paid) ? ` ${county ? "The county shows the" : "The bill shows the"} ${paidLine(bill.paid).replace(" · ", ", the ")}: marked below.` : ""}
          {noted ? " Kept on the Notes page." : ""}
        </div>
        <div style={{ display: "flex", gap: 12, marginTop: 4, flexWrap: "wrap" }}>
          {county && bill.billUrl && (
            <a href={bill.billUrl} target="_blank" rel="noopener noreferrer" style={link}>View the bill <Icon name="external-link" size={11} /></a>
          )}
          {canUndo && <button type="button" onClick={undo} style={{ ...link, color: T.textTertiary }}>Undo</button>}
        </div>
        {paidRow}
      </div>
    );
  }

  return (
    <div style={wrap}>
      <div style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "center" }}>
        <button type="button" onClick={() => pull()} style={link}>
          <Icon name="search" size={11} /> {compact ? "Pull from the tax bill" : `Pull ${whose} tax bill`}
        </button>
        {canRead && (
          <>
            <button type="button" onClick={() => picker.current?.click()} style={{ ...link, color: status === "miss" || status === "unread" ? T.blue : T.textSecondary }}>
              or add the bill (PDF or photo)
            </button>
            <input ref={picker} type="file" accept="application/pdf,image/jpeg,image/png,image/webp" style={{ display: "none" }}
              onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; read(f); }} />
          </>
        )}
      </div>
      {paidRow}
      {status === "unread" && <div style={{ ...line, color: T.orange, marginTop: 3 }}>{WHY[why] || WHY.unclear}</div>}
      {status === "miss" && <div style={{ ...line, color: T.orange, marginTop: 3 }}>No tax bill found for this address. {canRead ? "Add the bill here, or read it off the county's site and type it in." : "Read it off the county's site and type it in."}</div>}
      {status === "error" && <div style={{ ...line, color: T.orange, marginTop: 3 }}>The lookup did not answer. Try again in a moment.</div>}
      {status === "idle" && !compact && <div style={{ ...line, color: T.textTertiary, marginTop: 2, fontSize: 10 }}>Fills the tax rate and fixed assessments from the bill on file for this address.{canRead ? " Have the bill? Add it or drop it here: it is read once and not kept." : ""}</div>}
    </div>
  );
}
