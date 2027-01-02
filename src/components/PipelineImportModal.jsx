import { pctText } from "../lib/pctText.js";
import { fmtPhone } from "../lib/phone.js";
import { FONT, MONO } from "../lib/fonts.js";
/**
 * PipelineImportModal — import an Arive pipeline row into Blueprint, then
 * offer to email the new Blueprint to the client.
 *
 * Flow (Christo 2026-07-18):
 *   1. loading  — pull the whitelisted import payload from Ops
 *                 (?action=blueprint-import — contact, property, loan terms,
 *                 credit score, and the 1003 income / assets / debts.
 *                 NEVER SSNs, birthdates, or account numbers).
 *   2. confirm  — show exactly what will be created; "Create Blueprint".
 *   3. creating — the parent's shared creation core runs (same path as the
 *                 sidebar Import from Arive: borrower deduped by email,
 *                 deal team merged, Scenario prefilled from the file).
 *   4. email    — "Email it to {first}?" with an editable message. Sending is
 *                 ALWAYS behind the explicit Send button — never automatic.
 *                 Web + Gmail linked → sends through the LO's own Gmail via
 *                 Ops (api/gmail?action=send) as the shared Blueprint email
 *                 (lib/blueprintEmail.js, the same one Share → Email sends).
 *                 Otherwise falls back to a prefilled mailto in the LO's mail app.
 *
 * Props:
 *   open, row        — the pipeline row being imported ({ id, guid?, borrower,
 *                      class, loanAmount, ... })
 *   onClose(result)  — result = { borrowerId } once created (caller flips the
 *                      row to the normal Blueprint pill), else null
 *   T                — theme tokens
 *   fetchPayload(row), createClient(payload) — provided by MortgageBlueprint
 *   costsFor(payload) — { list, fees } for <AriveCosts>; createClient takes
 *                      { useFees } when the box is ticked
 *   loInfo           — { loanOfficer, loEmail, loPhone, loNmls, companyName, companyNmls, loSignature }
 */
import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Icon from "../Icon.jsx";
import { WEB_ORIGIN } from "../apiBase.js";
import { gmailSendAvailable, getStoredGmailToken } from "../lib/gmailAuth.js";
import { mailName } from "../lib/microsoftAuth.js";
import { sendMailViaOps } from "../lib/opsMail.js";
import MessageLinkTools from "./MessageLinkTools.jsx";
import AriveCosts from "./AriveCosts.jsx";
import CcPicker from "./CcPicker.jsx";
import {
  buildBlueprintEmailHtml, buildBlueprintMailto, defaultBlueprintMessage, defaultBlueprintSubject,
  loadEmailTemplate, fillEmailTemplate, BLUEPRINT_EMAIL_BUTTON,
} from "../lib/blueprintEmail.js";
import { normalizeArivePrefill, summarizePrefill } from "../lib/arivePrefill.js";

const fmtMoney = (v) => (Number(v) > 0
  ? new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(Number(v))
  : "");

export default function PipelineImportModal({ open, row, onClose, T, fetchPayload, createClient, costsFor = null, loInfo = {} }) {
  const [phase, setPhase] = useState("loading"); // loading | confirm | creating | email | sending | sent | error
  const [payload, setPayload] = useState(null);
  const [borrower, setBorrower] = useState(null); // created Blueprint client row
  const [message, setMessage] = useState("");
  const messageRef = useRef(null);
  const [buttonLabel, setButtonLabel] = useState(BLUEPRINT_EMAIL_BUTTON);
  const [cc, setCc] = useState([]); // from CcPicker: loan team + saved addresses
  const [error, setError] = useState(null);
  const [useFees, setUseFees] = useState(false); // the default fees stay until asked

  const firstName = (payload?.borrower?.name || row?.borrower || "").trim().split(/\s+/)[0] || "";

  // Load the import payload each time the modal opens for a row.
  useEffect(() => {
    if (!open || !row) return;
    let live = true;
    setPhase("loading"); setPayload(null); setBorrower(null); setError(null); setUseFees(false);
    fetchPayload(row)
      .then((p) => {
        if (!live) return;
        if (!p?.borrower) throw new Error("no borrower");
        setPayload(p); setPhase("confirm");
      })
      .catch(() => {
        if (!live) return;
        setError("Couldn't pull this file from Arive. If Ops was just updated, give it a minute and try again.");
        setPhase("error");
      });
    return () => { live = false; };
  }, [open, row]); // eslint-disable-line react-hooks/exhaustive-deps

  // The sign-in page: signing in opens the Blueprint shared with their email.
  const shareUrl = borrower?.share_token ? `${WEB_ORIGIN}?open=1` : "https://blueprint.realstack.app";
  const clientEmail = (payload?.borrower?.email || borrower?.email || "").trim();
  const emailValid = useMemo(() => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clientEmail), [clientEmail]);
  const gmailPath = gmailSendAvailable();

  const costs = useMemo(() => (payload && costsFor ? costsFor(payload) : null), [payload]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!open || !row) return null;

  const busy = phase === "creating" || phase === "sending";

  const handleCreate = async () => {
    setPhase("creating"); setError(null);
    try {
      const { borrower: b } = await createClient(payload, { useFees });
      setBorrower(b);
      // The LO's saved wording if they have one, else the built-in message.
      const tpl = loadEmailTemplate();
      const filled = tpl ? fillEmailTemplate(tpl, { firstName }) : { message: defaultBlueprintMessage({ firstName }), buttonLabel: BLUEPRINT_EMAIL_BUTTON };
      setMessage(filled.message);
      setButtonLabel(filled.buttonLabel);
      setPhase("email");
    } catch (e) {
      setError(e?.message || "Import failed. Try again.");
      setPhase("confirm");
    }
  };

  const subject = defaultBlueprintSubject({ firstName, isRefi: !!payload?.prefill?.isRefi });
  const emailArgs = { message, buttonLabel, shareUrl, signInEmails: [clientEmail], signature: loInfo.loSignature || "", loInfo };

  const handleSend = async () => {
    if (!emailValid) return;
    // Fallback: no Gmail send here (native app / no client id) → mail app.
    if (!gmailPath) {
      window.open(buildBlueprintMailto({ to: [clientEmail], subject, cc, bcc: loInfo.loEmail, message, buttonLabel, shareUrl, loInfo }), "_self");
      onClose({ borrowerId: borrower?.id });
      return;
    }
    setPhase("sending"); setError(null);
    try {
      await sendMailViaOps({
        to: clientEmail,
        subject,
        htmlBody: buildBlueprintEmailHtml(emailArgs),
        fromName: loInfo.loanOfficer || undefined,
        cc: cc.length ? cc.join(", ") : undefined,
        bcc: loInfo.loEmail || undefined,
        log: {
          borrowerEmail: clientEmail,
          borrowerName: payload?.borrower?.name || "",
          scenarioName: "Blueprint invite (Arive import)",
          // Ops stamps the client's row so the Leads tab shows it was sent.
          borrowerId: borrower?.id || undefined,
          kind: "invite",
          loEmail: loInfo.loEmail || "",
          sentVia: mailName().toLowerCase(),
        },
      });
      setPhase("sent");
      setTimeout(() => onClose({ borrowerId: borrower?.id }), 1500);
    } catch (e) {
      setError(e?.message || "Something went wrong sending the email.");
      setPhase("email");
    }
  };

  const close = () => { if (!busy) onClose(borrower?.id ? { borrowerId: borrower.id } : null); };

  const microLabel = {
    fontFamily: MONO, fontSize: 9.5, fontWeight: 600, letterSpacing: 1,
    textTransform: "uppercase", color: T.textTertiary,
  };
  const inputStyle = {
    width: "100%", boxSizing: "border-box", background: T.inputBg, borderRadius: 12,
    border: `1px solid ${T.inputBorder}`, padding: "11px 14px", color: T.text,
    fontSize: 14, outline: "none", fontFamily: FONT,
  };
  const primaryBtn = (enabled) => ({
    width: "100%", padding: 14, border: "none", borderRadius: 9999,
    background: enabled ? "linear-gradient(135deg, #3B6BF5, #2B4FCE)" : T.pillBg,
    color: enabled ? "#fff" : T.textTertiary, fontWeight: 700, fontSize: 15,
    cursor: enabled ? "pointer" : "default", fontFamily: FONT,
    boxShadow: enabled ? "0 0 20px rgba(59,107,245,0.3)" : "none",
  });
  const ghostBtn = {
    width: "100%", marginTop: 10, padding: 12, background: "transparent",
    border: `1px solid ${T.separator}`, borderRadius: 9999, color: T.textSecondary,
    fontWeight: 600, fontSize: 13, cursor: "pointer", fontFamily: FONT,
  };

  const detailRow = (label, value) => (value ? (
    <div style={{ display: "flex", alignItems: "baseline", gap: 10, padding: "6px 0", borderBottom: `1px solid ${T.separator}` }}>
      <span style={{ ...microLabel, width: 74, flexShrink: 0 }}>{label}</span>
      <span style={{ fontFamily: FONT, fontSize: 13.5, color: T.text, fontWeight: 600, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{value}</span>
    </div>
  ) : null);

  const pf = payload?.prefill || {};
  // Summarize the SAME normalized prefill the import will write, so the
  // preview can't disagree with what lands in the Income/Assets/Debts tabs.
  // An older Ops that sends no financials yields all-zero counts → no rows.
  const fin = summarizePrefill(normalizeArivePrefill(pf));
  const price = pf.salesPrice || pf.refiHomeValue || null;
  const loanBits = [
    payload?.loan?.purpose || (pf.isRefi ? "Refinance" : "Purchase"),
    pf.loanType,
    pf.rate ? `${pf.rate}%` : null,
    pf.term ? `${pf.term} yr` : null,
    pf.downPct ? `${pctText(pf.downPct)}% down` : null,
  ].filter(Boolean).join(" · ");
  const place = [pf.city, pf.propertyState, pf.propertyZip].filter(Boolean).join(", ");

  // Portaled to <body>: the app shell is a z-index:1 stacking context, which
  // trapped this modal under the docked live PDF preview (z 900) no matter its
  // own z-index. Rendering at the body puts it above every panel.
  return createPortal(
    <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.6)", zIndex: 1300, display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }} onClick={close}>
      <div style={{ background: T.card, borderRadius: 20, maxWidth: 500, width: "100%", maxHeight: "calc(100vh - 32px)", overflowY: "auto", padding: "20px 18px 24px", boxShadow: "0 24px 64px rgba(0,0,0,0.35)" }} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
          <div style={{ fontSize: 17, fontWeight: 700, fontFamily: FONT, color: T.text, display: "flex", alignItems: "center", gap: 8 }}>
            <Icon name="download" size={17} />
            {phase === "email" || phase === "sending" || phase === "sent" ? "Email the Blueprint" : "Import to Blueprint"}
          </div>
          <button onClick={close} aria-label="Close" style={{ background: T.pillBg, border: "none", borderRadius: 9999, width: 32, height: 32, cursor: busy ? "default" : "pointer", color: T.textSecondary, display: "inline-flex", alignItems: "center", justifyContent: "center" }}>
            <Icon name="x" size={14} />
          </button>
        </div>

        {phase === "loading" && (
          <div style={{ padding: "28px 0", textAlign: "center", fontSize: 13, color: T.textSecondary, fontFamily: FONT }}>
            Pulling {row.borrower || "this file"} from Arive…
          </div>
        )}

        {phase === "error" && (
          <>
            <div style={{ fontSize: 13, color: T.red, fontWeight: 600, padding: "14px 0", fontFamily: FONT, lineHeight: 1.5 }}>{error}</div>
            <button onClick={() => onClose(null)} style={ghostBtn}>Close</button>
          </>
        )}

        {(phase === "confirm" || phase === "creating") && payload && (
          <>
            <div style={{ fontSize: 12.5, color: T.textTertiary, fontFamily: FONT, marginBottom: 12, lineHeight: 1.5 }}>
              This creates a Blueprint client with a scenario prefilled from the Arive file. Contact, property, loan terms, credit score, and whatever income, assets, and debts the file already has.{" "}
              <span style={{ color: T.textSecondary, fontWeight: 600 }}>SSNs, birthdates, and account numbers never come over.</span>
            </div>
            <div style={{ background: T.inputBg, borderRadius: 12, border: `1px solid ${T.inputBorder}`, padding: "6px 14px 8px", marginBottom: 16 }}>
              {detailRow("Client", payload.borrower.name)}
              {detailRow("Email", payload.borrower.email || "none on file")}
              {detailRow("Phone", fmtPhone(payload.borrower.phone))}
              {detailRow(pf.isRefi ? "Home value" : "Price", price ? fmtMoney(price) : null)}
              {detailRow("Loan", loanBits)}
              {detailRow("Property", place)}
              {detailRow("Credit", pf.creditScore ? `${pf.creditScore} FICO` : null)}
              {/* Financials — only render a row when the Arive file actually
                  had that section, so an empty file stays visually quiet. */}
              {detailRow("Income", fin.incomeCount
                ? `${fmtMoney(fin.monthlyIncome)}/mo · ${fin.incomeCount} source${fin.incomeCount === 1 ? "" : "s"}${fin.borrowers > 1 ? ` · ${fin.borrowers} borrowers` : ""}`
                : null)}
              {detailRow("Assets", fin.assetsCount
                ? `${fmtMoney(fin.assetsTotal)} · ${fin.assetsCount} account${fin.assetsCount === 1 ? "" : "s"}`
                : null)}
              {detailRow("Debts", fin.debtsCount
                ? `${fmtMoney(fin.monthlyDebts)}/mo · ${fin.debtsCount} liabilit${fin.debtsCount === 1 ? "y" : "ies"}`
                : null)}
              {row.class === "lead" ? detailRow("Status", "Lead") : null}
            </div>
            {costs && <AriveCosts T={T} {...costs} use={useFees} onUse={setUseFees} disabled={phase === "creating"} />}
            {error && <div style={{ fontSize: 13, color: T.red, fontWeight: 600, marginBottom: 10, fontFamily: FONT }}>{error}</div>}
            <button onClick={handleCreate} disabled={phase === "creating"} style={primaryBtn(phase !== "creating")}>
              {phase === "creating" ? "Creating…" : "Create Blueprint"}
            </button>
            <button onClick={() => onClose(null)} style={ghostBtn}>Cancel</button>
          </>
        )}

        {(phase === "email" || phase === "sending") && (
          <>
            <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "10px 12px", background: `${T.green || "#12a150"}14`, border: `1px solid ${T.green || "#12a150"}30`, borderRadius: 12, marginBottom: 14 }}>
              <Icon name="check" size={15} style={{ color: T.green || "#12a150", flexShrink: 0 }} />
              <span style={{ fontFamily: FONT, fontSize: 13, color: T.text, fontWeight: 600 }}>
                Blueprint created for {payload?.borrower?.name || row.borrower}
              </span>
            </div>
            <div style={{ fontSize: 14, fontWeight: 700, fontFamily: FONT, color: T.text, marginBottom: 4 }}>
              Email it to {firstName || "the client"}?
            </div>
            <div style={{ fontSize: 12.5, color: T.textTertiary, fontFamily: FONT, marginBottom: 12, lineHeight: 1.5 }}>
              {emailValid
                ? `Your message, an "${buttonLabel}" button and your signature go to ${clientEmail}. Nothing sends until you hit the button.`
                : "This client has no email on the Arive file. Open their Blueprint and add one, then send the link from the share menu."}
            </div>
            <MessageLinkTools T={T} boxRef={messageRef} value={message} onChange={setMessage} disabled={phase === "sending"} />
            <textarea ref={messageRef} value={message} onChange={(e) => setMessage(e.target.value)} rows={7}
              style={{ ...inputStyle, resize: "vertical", lineHeight: 1.5, minHeight: 130, marginBottom: 10 }} />
            {emailValid && (
              <div style={{ marginBottom: 12 }}>
                <CcPicker T={T} borrowerId={borrower?.id || null} authEmail={loInfo.authEmail || ""} exclude={[clientEmail, loInfo.loEmail || ""]} onChange={setCc} />
              </div>
            )}
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 14 }}>
              <div style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 11.5, fontFamily: FONT, color: T.accent, background: `${T.accent}14`, border: `1px solid ${T.accent}30`, borderRadius: 9999, padding: "5px 12px" }}>
                <Icon name="link" size={11} /> Their Blueprint link is included
              </div>
              {loInfo.loEmail ? (
                <div style={{ fontSize: 11.5, fontFamily: FONT, color: T.textTertiary, background: T.pillBg, borderRadius: 9999, padding: "5px 12px" }}>
                  BCC: {loInfo.loEmail}
                </div>
              ) : null}
            </div>
            {error && <div style={{ fontSize: 13, color: T.red, fontWeight: 600, marginBottom: 10, fontFamily: FONT, lineHeight: 1.5 }}>{error}</div>}
            <button onClick={handleSend} disabled={!emailValid || phase === "sending"} style={primaryBtn(emailValid && phase !== "sending")}>
              {phase === "sending" ? "Sending…"
                : gmailPath ? (getStoredGmailToken() ? "Send email" : `Connect ${mailName()} & send`) : "Open in my mail app"}
            </button>
            <button onClick={() => onClose({ borrowerId: borrower?.id })} style={ghostBtn}>Skip for now</button>
          </>
        )}

        {phase === "sent" && (
          <div style={{ textAlign: "center", padding: "20px 0", fontSize: 15, fontWeight: 700, color: T.green || "#12a150", fontFamily: FONT }}>
            Sent: {firstName || "the client"} has their Blueprint
          </div>
        )}
      </div>
    </div>
  , document.body);
}
