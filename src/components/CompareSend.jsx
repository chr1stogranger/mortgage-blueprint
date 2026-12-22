// src/components/CompareSend.jsx
//
// Save or send the comparison as a PDF (Chris 2026-12-21). ONE piece, shown
// at the foot of the Compare tab and as the Share tab's "Comparison PDF"
// pick, so there is one PDF and one email wording behind both. A loan
// officer with Gmail or Outlook gets the composer, already open (the same
// one that sends the fees worksheet); everyone else gets "Keep a copy".
// `data` is lib/comparePdf.js buildComparePdf(): nothing is worked out here.
import React, { Suspense, useState } from "react";
import { FONT, MONO } from "../lib/fonts.js";
import Icon from "../Icon.jsx";
import { renderWorksheetBlob, worksheetFileName } from "./SendWorksheetModal.jsx";

const RefiSendComposer = React.lazy(() => import("./RefiSendComposer.jsx"));

export default function CompareSend({ T, data, figures = [], send = {}, footer = null, recap = "" }) {
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  if (!data) return null;
  const fileName = worksheetFileName(send.borrowerName || "", "Options", "compare");
  const make = () => renderWorksheetBlob({ data }, "compare");
  const fail = (e) => { console.error("Comparison PDF failed:", e); setError("Could not generate the PDF. Please try again."); };
  const view = () => {
    const w = window.open("", "_blank");
    setBusy("view"); setError("");
    make().then((blob) => {
      const u = URL.createObjectURL(blob);
      if (w) w.location.href = u; else window.open(u, "_blank");
      setTimeout(() => URL.revokeObjectURL(u), 60_000);
    }).catch((e) => { try { w?.close(); } catch { /* already gone */ } fail(e); }).finally(() => setBusy(""));
  };
  const download = () => {
    setBusy("save"); setError("");
    make().then((blob) => {
      const u = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = u; a.download = fileName;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(u), 10_000);
    }).catch(fail).finally(() => setBusy(""));
  };

  if (send.canSend) {
    return (
      <Suspense fallback={null}>
        <RefiSendComposer key={`compare:${send.borrowerId || "local"}`} T={T} docKind="compare"
          firstName={send.firstName || ""} borrowerName={send.borrowerName || ""} scenarioName="Options"
          defaultTo={send.defaultTo || ""} figures={figures} blueprintLink={send.link || ""} recap={recap}
          loInfo={send.loInfo || {}} signature={send.signature || ""}
          borrowerId={send.borrowerId || null} authEmail={send.authEmail || ""} realtorPartner={send.realtorPartner}
          buildPdfProps={() => ({ data })}
          onViewPdf={view} onDownloadPdf={download} pdfBusy={!!busy}
          footer={<>{error && <div role="alert" style={{ fontSize: 12.5, color: T.red, fontFamily: FONT, textAlign: "center", marginTop: 10 }}>{error}</div>}{footer}</>} />
      </Suspense>
    );
  }
  const pill = (primary) => ({
    display: "inline-flex", alignItems: "center", gap: 7, padding: "10px 18px", borderRadius: 9999, cursor: busy ? "default" : "pointer", opacity: busy ? 0.7 : 1,
    font: `700 13.5px ${FONT}`, border: primary ? "none" : `1px solid ${T.blue}55`,
    background: primary ? (T.cta || T.blue) : "transparent", color: primary ? "#fff" : T.blue,
  });
  return (
    <div id="compare-send" style={{ background: T.card, border: `1px solid ${T.cardBorder}`, borderRadius: 16, boxShadow: T.cardShadow, padding: "16px 18px", display: "flex", flexWrap: "wrap", alignItems: "center", gap: "12px 18px", fontFamily: FONT, scrollMarginTop: 120 }}>
      <div style={{ flex: "1 1 240px", minWidth: 0 }}>
        <div style={{ fontFamily: MONO, fontSize: 10, letterSpacing: "0.15em", textTransform: "uppercase", color: T.blue, fontWeight: 600 }}>Keep a copy</div>
        <div style={{ fontSize: 15.5, fontWeight: 700, color: T.text, marginTop: 3, letterSpacing: "-0.01em" }}>These options on one page</div>
        <div style={{ fontSize: 12.5, color: T.textSecondary, marginTop: 2, lineHeight: 1.5 }}>A snapshot of today's numbers to save, print or forward. It won't update when the Blueprint does.</div>
        {error && <div role="alert" style={{ fontSize: 12.5, color: T.red, marginTop: 6 }}>{error}</div>}
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        <button type="button" onClick={download} disabled={!!busy} style={pill(true)}><Icon name="download" size={14} />{busy === "save" ? "Generating…" : "Download PDF"}</button>
        <button type="button" onClick={view} disabled={!!busy} style={pill(false)}><Icon name="eye" size={14} />{busy === "view" ? "Opening…" : "View"}</button>
      </div>
      {footer}
    </div>
  );
}
