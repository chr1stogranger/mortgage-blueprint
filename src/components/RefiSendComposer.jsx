// src/components/RefiSendComposer.jsx
//
// Send the refinance savings summary, from the page (Chris 2026-12-03). It
// sits at the end of Review & send, already open: the words on the left, the
// email exactly as it will arrive on the right, one Send button. It replaced a
// Share card (name, email, Email / PDF / Preview) with a second Email / Print
// PDF row under it and two more PDF buttons above: six buttons, two emails,
// and the preview was a PDF in a new tab.
//
// The email is lib/refiEmail.js: the loan officer's words, a panel of headline
// figures, the Refi Summary PDF attached, their Ops signature. It goes from
// their own Gmail / Outlook through Ops, like every other email from here.
//
// Loan officers only. Everyone else gets the small "email it to me" card the
// parent draws instead.
//
// Several scenarios in one email (Chris 2026-12-10): when the file has more
// than one refinance scenario (a client's 2026 and 2027, after the loan
// adjusts), "Attach the summary for" lists them as checkboxes, the open one
// ticked. Each ticked scenario adds its own Refi Summary PDF, named with the
// scenario; the parent draws the others (renderScenarioPdf).
import React, { useMemo, useRef, useState } from "react";
import { FONT, MONO } from "../lib/fonts.js";
import Icon from "../Icon.jsx";
import MessageLinkTools from "./MessageLinkTools.jsx";
import CcPicker from "./CcPicker.jsx";
import EmailPreview from "./EmailPreview.jsx";
import { getStoredGmailToken } from "../lib/gmailAuth.js";
import { mailName } from "../lib/microsoftAuth.js";
import { sendMailViaOps } from "../lib/opsMail.js";
import { useWidth } from "../lib/useWidth.js";
import { MAX_B64_CHARS, blobToBase64, renderWorksheetBlob, worksheetFileName } from "./SendWorksheetModal.jsx";
import {
  buildRefiEmailHtml, buildRefiEmailText, clearRefiTemplate, defaultRefiMessage, defaultRefiSubject,
  fillRefiTemplate, loadRefiTemplate, saveRefiTemplate,
  defaultPurchaseMessage, defaultPurchaseSubject, defaultCompareMessage, defaultCompareSubject, illustrationMessage, illustrationSubject,
} from "../lib/refiEmail.js";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const TWO_COL_MIN = 720;

// What changes between the two documents it can send. "refi" is the Refi
// Summary (Review & send and the Share tab); "fees" is a purchase's fees
// worksheet (Share tab); "compare" is the options side by side (the foot of
// Compare and the Share tab).
const COPY = {
  refi: {
    subject: defaultRefiSubject, message: defaultRefiMessage, overline: "Refinance savings summary",
    title: "Send the summary", note: null, tile: (fees) => (fees ? "Savings summary and closing costs" : "Savings summary"),
  },
  fees: {
    subject: defaultPurchaseSubject, message: defaultPurchaseMessage, overline: "Purchase fees worksheet",
    title: "Send the worksheet", note: "Your payment, closing costs and cash to close on one page.", tile: () => "Fees worksheet",
  },
  compare: {
    subject: defaultCompareSubject, message: defaultCompareMessage, overline: "Your loan options, side by side",
    title: "Send the comparison", note: "Every option on one page, with the lowest payment, cash to close and 5-year cost marked.", tile: () => "Options side by side",
  },
};

export default function RefiSendComposer({
  T,
  docKind = "refi",         // "refi" | "fees": which PDF, and the wording that goes with it
  firstName = "", borrowerName = "", scenarioName = "",
  defaultTo = "",
  figures = [],             // refiEmailFigures(...)
  loInfo = {},              // { loanOfficer, loEmail, loPhone, loNmls, companyName, companyNmls }
  signature = "",           // Ops signature (HTML) or a plain-text one
  borrowerId, authEmail, realtorPartner,
  footer,                   // optional node under the quiet links
  recap = "",               // Compare's down payment recap, offered as a chip ("" = none)
  blueprintLink = "",       // the client's live Blueprint: a line and a button under the figures ("" = none)
  buildPdfProps,            // (includeFees) => the PDF document's props
  scenarioChoices = [],     // [{ key, name, current }] the file's refinance scenarios, sidebar order
  renderScenarioPdf,        // (key, { includeFees, hideBreakeven }) => Promise<Blob> for one that is not open
  includeFees, onIncludeFees,
  showBreakeven = true, onShowBreakeven, // breakeven in the figures panel and on the PDF (one switch for both)
  attachExtra,              // optional node beside the attachment toggles (household rate)
  onViewPdf, onDownloadPdf, onPrintPdf, pdfBusy = false,
  onSent,                   // (recipients[]) => void once it has gone out
  illustration = 0,         // the rate of a prebuilt refinance nobody has priced (0 = a real quote)
}) {
  // An illustration never opens on wording that offers the rate, a saved default included.
  const shown = docKind === "refi" && illustration > 0;
  const copy = shown ? { ...COPY.refi, subject: (o) => illustrationSubject({ ...o, rate: illustration }), message: (o) => illustrationMessage({ ...o, rate: illustration }) } : COPY[docKind] || COPY.refi;
  const isRefiDoc = docKind === "refi";
  const [wrapRef, width] = useWidth();
  const twoCol = width >= TWO_COL_MIN;
  // Seeded once per mount: the page remounts it per scenario (key on the parent).
  const [seed] = useState(() => {
    const tpl = shown ? null : loadRefiTemplate(docKind);
    return { saved: !!tpl, message: tpl ? fillRefiTemplate(tpl, { firstName }) : copy.message({ firstName }) };
  });
  const [to, setTo] = useState(defaultTo || "");
  const [subject, setSubject] = useState(() => copy.subject({ firstName }));
  const [message, setMessage] = useState(seed.message);
  const messageRef = useRef(null);
  const [showFigures, setShowFigures] = useState(true);
  // The down payment recap from Compare (Chris 2026-12-22): only when added.
  // On unless switched off (Chris 2026-12-22); it only shows where there are why lines.
  const [showRecap, setShowRecap] = useState(true);
  // The sender's own blind copy: on by default, theirs to leave off for one email (Chris 2026-12-22).
  const [bccOn, setBccOn] = useState(true);
  const shownRecap = showRecap ? recap : "";
  const [usingSaved, setUsingSaved] = useState(seed.saved);
  const [savedNote, setSavedNote] = useState("");
  const [cc, setCc] = useState([]);
  const [phase, setPhase] = useState("idle"); // idle | sending | sent | error
  const [error, setError] = useState(null);
  const [step, setStep] = useState("");      // what Send is doing right now
  const multi = isRefiDoc && !!renderScenarioPdf && scenarioChoices.length > 1;
  const openKey = scenarioChoices.find((c) => c.current)?.key ?? "open";
  const [picked, setPicked] = useState(() => [openKey]);
  const attached = multi
    ? scenarioChoices.filter((c) => picked.includes(c.key))
    : [{ key: openKey, name: scenarioName, current: true }];
  const togglePick = (key) => setPicked((prev) => (prev.includes(key)
    ? (prev.length > 1 ? prev.filter((k) => k !== key) : prev)
    : [...prev, key]));
  const fileNameOf = (c) => worksheetFileName(borrowerName, c.name, docKind, { withScenario: attached.length > 1 });
  const [viewBusy, setViewBusy] = useState("");

  const recipients = useMemo(() => to.split(/[,;]+/).map((x) => x.trim()).filter(Boolean), [to]);
  const toValid = recipients.length > 0 && recipients.every((r) => EMAIL_RE.test(r));
  const ccExclude = useMemo(() => [...recipients, loInfo.loEmail || ""], [recipients, loInfo.loEmail]);
  const ccExtra = useMemo(() => (realtorPartner?.email ? [{ email: realtorPartner.email, name: realtorPartner.name || "", label: "Realtor" }] : []), [realtorPartner]);
  const realtorOn = !!realtorPartner?.email && cc.includes(String(realtorPartner.email).toLowerCase());
  const linked = !!getStoredGmailToken();
  const busy = phase === "sending";
  const ready = toValid && message.trim().length > 0;
  const fileNames = attached.map(fileNameOf);
  const shownFigures = showFigures ? figures : [];
  const subjectLine = subject.trim() || copy.subject({ firstName });

  const emailArgs = { message, figures: shownFigures, attachmentName: fileNames, includeFees, overline: copy.overline, attachmentNote: copy.note || "", signature, loInfo, blueprintLink, recap: shownRecap };
  const previewHtml = useMemo(
    () => buildRefiEmailHtml(emailArgs),
    [message, shownFigures, fileNames.join("|"), includeFees, docKind, signature, loInfo, blueprintLink, shownRecap], // eslint-disable-line react-hooks/exhaustive-deps
  );

  // A test goes to the sender alone (Chris 2026-12-22: "send test email to
  // loan officer"): the same email and PDF, "Test:" on the subject, nobody
  // copied, nothing logged on the client, and the composer stays as it was.
  const testTo = String(loInfo.loEmail || authEmail || "").trim();
  const [testNote, setTestNote] = useState("");
  const handleSend = async (test = false) => {
    if (test ? (busy || !testTo || !message.trim()) : (!ready || busy)) return;
    setPhase("sending"); setError(null); setTestNote("");
    try {
      // One PDF per ticked scenario, in sidebar order. The open one first so
      // its figures are drawn before any other scenario is loaded.
      const attachments = [];
      for (const c of [...attached].sort((a, b) => (b.current ? 1 : 0) - (a.current ? 1 : 0))) {
        setStep(attached.length > 1 ? `Preparing ${c.name}…` : "");
        const blob = c.current
          ? await renderWorksheetBlob(buildPdfProps(includeFees), docKind)
          : await renderScenarioPdf(c.key, { includeFees: !!includeFees, hideBreakeven: !showBreakeven });
        attachments.push({ order: attached.indexOf(c), filename: fileNameOf(c), mimeType: "application/pdf", contentBase64: await blobToBase64(blob) });
      }
      attachments.sort((a, b) => a.order - b.order);
      setStep("");
      const total = attachments.reduce((n, a) => n + a.contentBase64.length, 0);
      if (total > MAX_B64_CHARS) {
        throw new Error(attachments.length > 1
          ? "These PDFs are too large to send together. Untick a scenario, or leave out the closing costs page."
          : "The PDF is too large to attach. Download it and send it from your mail app.");
      }
      await sendMailViaOps({
        to: test ? testTo : recipients.join(", "),
        subject: test ? `Test: ${subjectLine}` : subjectLine,
        htmlBody: buildRefiEmailHtml(emailArgs),
        fromName: loInfo.loanOfficer || undefined,
        cc: !test && cc.length ? cc.join(", ") : undefined,
        bcc: test || !bccOn ? undefined : (testTo || undefined),
        attachments: attachments.map(({ filename, mimeType, contentBase64 }) => ({ filename, mimeType, contentBase64 })),
        log: test ? undefined : {
          borrowerEmail: recipients.join(", "),
          borrowerName: borrowerName || "",
          scenarioName: attached.map((c) => c.name).join(", ") || scenarioName || "",
          loEmail: loInfo.loEmail || "",
          sentVia: mailName().toLowerCase(),
          ccRealtor: realtorOn,
        },
      });
      if (test) { setPhase("idle"); setTestNote(`Test sent to ${testTo}. Nothing went to ${firstName || "the client"}.`); return; }
      setPhase("sent");
      onSent?.(recipients);
    } catch (e) {
      setStep("");
      setPhase("error");
      setError(e?.message || "Something went wrong sending the email.");
    }
  };

  // Mail-app path: plain text, and a mailto: can't carry the PDF.
  const handleMailApp = () => {
    const ccParam = cc.length ? `&cc=${cc.map(encodeURIComponent).join(",")}` : "";
    const bccParam = testTo && bccOn ? `&bcc=${encodeURIComponent(testTo)}` : "";
    const body = buildRefiEmailText({ message, figures: shownFigures, loInfo, blueprintLink, recap: shownRecap });
    window.open(`mailto:${recipients.map(encodeURIComponent).join(",")}?subject=${encodeURIComponent(subjectLine)}&body=${encodeURIComponent(body)}${ccParam}${bccParam}`, "_self");
  };

  // Open another scenario's PDF from its tile, the way the open one's does.
  const viewOther = async (c) => {
    if (viewBusy) return;
    const w = window.open("", "_blank");
    setViewBusy(c.key);
    try {
      const blob = await renderScenarioPdf(c.key, { includeFees: !!includeFees, hideBreakeven: !showBreakeven });
      const url = URL.createObjectURL(blob);
      if (w) w.location.href = url; else window.open(url, "_blank");
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (e) {
      try { w?.close(); } catch { /* ignore */ }
      setPhase("error"); setError(e?.message || "Couldn't draw that PDF.");
    }
    setViewBusy("");
  };

  const saveDefault = () => {
    saveRefiTemplate({ message, firstName, kind: docKind });
    setUsingSaved(true);
    setSavedNote("Saved as your default on this device");
  };
  const resetDefault = () => {
    clearRefiTemplate(docKind);
    setMessage(copy.message({ firstName }));
    setUsingSaved(false);
    setSavedNote("Back to the built-in wording");
  };

  const label = { display: "block", fontFamily: MONO, fontSize: 10, fontWeight: 600, letterSpacing: "0.12em", textTransform: "uppercase", color: T.textTertiary, marginBottom: 6 };
  const input = {
    width: "100%", boxSizing: "border-box", background: T.inputBg, borderRadius: 12,
    border: `1px solid ${T.inputBorder}`, padding: "11px 14px", color: T.text,
    fontSize: 16, outline: "none", fontFamily: FONT,
  };
  const chip = (on) => ({
    display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12.5, fontFamily: FONT, fontWeight: 600,
    cursor: "pointer", borderRadius: 9999, padding: "6px 12px", maxWidth: "100%",
    color: on ? T.blue : T.textTertiary,
    background: on ? `${T.blue}14` : "transparent",
    border: `1px ${on ? "solid" : "dashed"} ${on ? `${T.blue}50` : T.separator}`,
  });
  const quiet = { background: "none", border: "none", padding: 0, color: T.blue, fontSize: 12.5, fontWeight: 600, fontFamily: FONT, cursor: "pointer" };
  const dot = <span aria-hidden="true" style={{ color: T.textTertiary }}>·</span>;

  return (
    <div ref={wrapRef} id={docKind === "compare" ? "compare-send" : "refi-send"} style={{ background: T.card, color: T.text, border: `1px solid ${T.cardBorder}`, borderRadius: 18, boxShadow: T.cardShadow, overflow: "hidden", marginTop: 12, marginBottom: 12, scrollMarginTop: 120 }}>
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "baseline", justifyContent: "space-between", gap: "4px 16px", padding: "14px 20px", background: T.subHead, borderBottom: `1px solid ${T.subHeadBorder}` }}>
        <div style={{ fontFamily: FONT, fontSize: 17, fontWeight: 700, letterSpacing: "-0.01em", color: T.subHeadText }}>
          {firstName ? `Send it to ${firstName}` : copy.title}
        </div>
        <div style={{ fontFamily: FONT, fontSize: 12.5, color: T.textSecondary }}>
          From your {mailName()}{loInfo.loEmail ? `, ${loInfo.loEmail}` : ""}, with your Ops signature
        </div>
      </div>

      <div style={{ display: "flex", flexDirection: twoCol ? "row" : "column", alignItems: "stretch" }}>
        {/* ── The words. Under the preview when there is one column. ── */}
        <div style={{ flex: twoCol ? "0 0 42%" : "1 1 auto", minWidth: 0, boxSizing: "border-box", padding: 20, order: twoCol ? 0 : 1 }}>
          <div style={{ marginBottom: 14 }}>
            <label style={label} htmlFor="refi-send-to">To</label>
            <input id="refi-send-to" value={to} onChange={(e) => setTo(e.target.value)} placeholder="client@email.com, co-borrower@email.com" style={input} inputMode="email" autoCapitalize="none" autoComplete="off" />
            {to.trim() && !toValid && (
              <div style={{ fontSize: 12, color: T.orange, fontFamily: FONT, marginTop: 6 }}>Check the address. Separate more than one with a comma.</div>
            )}
          </div>

          <div style={{ marginBottom: 14 }}>
            <CcPicker T={T} borrowerId={borrowerId} authEmail={authEmail} exclude={ccExclude} extra={ccExtra} onChange={setCc} />
          </div>
          {/* The sender's blind copy (Chris 2026-12-22): on by default, said in the form, and theirs to turn off here. */}
          {testTo && (
            <div style={{ marginBottom: 14 }}>
              <span style={label}>BCC</span>
              <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                <button type="button" aria-pressed={bccOn} onClick={() => setBccOn((v) => !v)} title={bccOn ? "Leave yourself off this email" : "Blind-copy yourself on this email"} style={{ ...chip(bccOn), overflowWrap: "anywhere" }}>
                  <Icon name={bccOn ? "check" : "plus"} size={12} />{testTo}
                </button>
                <span style={{ fontFamily: FONT, fontSize: 12, color: T.textTertiary }}>{bccOn ? "On by default. Click to leave yourself off this email." : "You won't get a copy of this email. Click to add it back."}</span>
              </div>
            </div>
          )}

          <div style={{ marginBottom: 14 }}>
            <label style={label} htmlFor="refi-send-subject">Subject</label>
            <input id="refi-send-subject" value={subject} onChange={(e) => setSubject(e.target.value)} style={input} />
          </div>

          <div style={{ marginBottom: 10 }}>
            <label style={label} htmlFor="refi-send-message">Message</label>
            <MessageLinkTools T={T} boxRef={messageRef} value={message} onChange={(v) => { setMessage(v); setSavedNote(""); }} disabled={busy} />
            <textarea ref={messageRef} id="refi-send-message" value={message} onChange={(e) => { setMessage(e.target.value); setSavedNote(""); }} rows={11}
              style={{ ...input, fontSize: 15, resize: "vertical", lineHeight: 1.5, minHeight: 210 }} />
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "6px 16px", marginBottom: 18 }}>
            {!shown && <button type="button" onClick={saveDefault} style={quiet}>Save as my default wording</button>}
            {usingSaved && <button type="button" onClick={resetDefault} style={{ ...quiet, color: T.textSecondary }}>Reset to built-in</button>}
            {savedNote && <span role="status" style={{ fontSize: 12.5, color: T.green, fontFamily: FONT, display: "inline-flex", alignItems: "center", gap: 5 }}><Icon name="check" size={12} />{savedNote}</span>}
          </div>

          {multi && (
            <div style={{ marginBottom: 16 }}>
              <span style={label}>Attach the summary for</span>
              <div role="group" aria-label="Scenarios to attach" style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                {scenarioChoices.map((c) => {
                  const on = picked.includes(c.key);
                  const last = on && picked.length === 1;
                  return (
                    <label key={c.key} title={last ? "At least one summary goes with the email" : undefined}
                      style={{ display: "flex", alignItems: "center", gap: 10, minHeight: 40, padding: "4px 2px", cursor: last ? "default" : "pointer", fontFamily: FONT, fontSize: 14, color: T.text }}>
                      <input type="checkbox" checked={on} disabled={busy || last} onChange={() => togglePick(c.key)}
                        style={{ width: 18, height: 18, margin: 0, accentColor: T.blue, cursor: last ? "default" : "pointer", flexShrink: 0 }} />
                      <span style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontWeight: on ? 600 : 500 }}>{c.name}</span>
                      {c.current && <span style={{ fontSize: 12, color: T.textTertiary, flexShrink: 0 }}>open now</span>}
                    </label>
                  );
                })}
              </div>
              {picked.length > 1 && (
                <div style={{ fontSize: 12, color: T.textTertiary, fontFamily: FONT, lineHeight: 1.5, marginTop: 4 }}>
                  One PDF each. The headline figures in the email are {attached.find((c) => c.current) ? `${scenarioName}'s` : "the open scenario's"}.
                </div>
              )}
            </div>
          )}

          <div style={{ marginBottom: 18 }}>
            <span style={label}>In the email</span>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
              {figures.length > 0 && (
                <button type="button" aria-pressed={showFigures} onClick={() => setShowFigures((v) => !v)} title={showFigures ? "Leave the figures panel out of the email" : "Put the headline figures in the email"} style={chip(showFigures)}>
                  <Icon name={showFigures ? "check" : "plus"} size={12} />Headline figures
                </button>
              )}
              {!!recap && (
                <button type="button" aria-pressed={showRecap} onClick={() => setShowRecap((v) => !v)} title={showRecap ? "Leave the why lines out of the email" : "Add why the cost changes at each down payment (from What if they put less down?) to the email"} style={chip(showRecap)}>
                  <Icon name={showRecap ? "check" : "plus"} size={12} />Why the cost changes
                </button>
              )}
              {isRefiDoc && (
                <button type="button" aria-pressed={!!includeFees} onClick={() => onIncludeFees?.(!includeFees)} title={includeFees ? "Attach the summary only" : "Attach the closing costs page too"} style={chip(!!includeFees)}>
                  <Icon name={includeFees ? "check" : "plus"} size={12} />Closing costs page
                </button>
              )}
              {isRefiDoc && onShowBreakeven && (
                <button type="button" aria-pressed={!!showBreakeven} onClick={() => onShowBreakeven(!showBreakeven)} title={showBreakeven ? "Leave the breakeven out of the email and off the PDF" : "Show the breakeven in the email and on the PDF"} style={chip(!!showBreakeven)}>
                  <Icon name={showBreakeven ? "check" : "plus"} size={12} />Breakeven
                </button>
              )}
              {attachExtra}
            </div>
          </div>

          {phase === "error" && (
            <div role="alert" style={{ fontSize: 13, color: T.red, fontWeight: 600, marginBottom: 12, lineHeight: 1.5, fontFamily: FONT }}>{error}</div>
          )}
          {phase === "sent" ? (
            <div role="status" style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 6, padding: "14px 12px", borderRadius: 14, background: T.successBg, fontFamily: FONT }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 15, fontWeight: 700, color: T.green }}>
                <Icon name="check" size={16} />Sent to {recipients.join(", ")}
              </div>
              <button type="button" onClick={() => setPhase("idle")} style={quiet}>Send it again</button>
            </div>
          ) : (
            <>
              <button type="button" onClick={() => handleSend(false)} disabled={!ready || busy}
                style={{
                  width: "100%", padding: 15, border: "none", borderRadius: 9999, display: "flex", alignItems: "center", justifyContent: "center", gap: 8,
                  background: !ready ? T.pillBg : (T.cta || T.blue), color: !ready ? T.textTertiary : "#fff",
                  fontWeight: 700, fontSize: 15, fontFamily: FONT, cursor: !ready || busy ? "default" : "pointer", opacity: busy ? 0.7 : 1,
                }}>
                <Icon name="send" size={15} />
                {busy ? (step || "Sending…") : linked ? `Send from my ${mailName()}` : `Connect ${mailName()} and send`}
              </button>
              {!linked && (
                <div style={{ fontSize: 12, color: T.textTertiary, textAlign: "center", marginTop: 10, fontFamily: FONT, lineHeight: 1.5 }}>
                  A {mailName() === "Outlook" ? "Microsoft" : "Google"} window will ask permission to send email on your behalf. One time per browser.
                </div>
              )}
            </>
          )}

          {testNote && <div role="status" style={{ fontSize: 12.5, color: T.green, fontWeight: 600, textAlign: "center", marginTop: 12, fontFamily: FONT, lineHeight: 1.5 }}>{testNote}</div>}
          <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", alignItems: "center", gap: "6px 10px", marginTop: 14 }}>
            {testTo && phase !== "sent" && <button type="button" onClick={() => handleSend(true)} disabled={busy || !message.trim()} title={`Sends this email and its PDF to ${testTo} only. Nobody is copied and nothing goes to the client.`} style={{ ...quiet, opacity: busy || !message.trim() ? 0.6 : 1 }}>Send a test to me</button>}
            {testTo && phase !== "sent" && dot}
            <button type="button" onClick={onDownloadPdf} disabled={pdfBusy} style={{ ...quiet, opacity: pdfBusy ? 0.6 : 1 }}>{pdfBusy ? "Generating…" : "Download the PDF"}</button>
            {dot}
            {onPrintPdf && <button type="button" onClick={onPrintPdf} disabled={pdfBusy} style={{ ...quiet, opacity: pdfBusy ? 0.6 : 1 }}>Print</button>}
            {onPrintPdf && dot}
            <button type="button" onClick={handleMailApp} disabled={!toValid} title="Plain text, and your mail app can't take the PDF from here: download it and attach it" style={{ ...quiet, color: T.textSecondary, opacity: toValid ? 1 : 0.6 }}>Use my mail app</button>
          </div>
          {footer}
        </div>

        {/* ── The email as it arrives ── */}
        <div style={{ flex: "1 1 auto", minWidth: 0, boxSizing: "border-box", padding: twoCol ? "20px 20px 20px 4px" : "20px 20px 0", order: twoCol ? 1 : 0 }}>
          <span style={label}>Preview{firstName ? `, as ${firstName} sees it` : ""}</span>
          <div style={{ background: "#ffffff", border: `1px solid ${T.inputBorder}`, borderRadius: 14, overflow: "hidden" }}>
            <div style={{ padding: "12px 16px", borderBottom: "1px solid #E5E8EE" }}>
              <div style={{ fontFamily: FONT, fontSize: 14.5, fontWeight: 700, color: "#111827", overflowWrap: "anywhere" }}>{subjectLine}</div>
              <div style={{ fontFamily: FONT, fontSize: 12, color: "#6B7280", marginTop: 2, overflowWrap: "anywhere" }}>
                {loInfo.loanOfficer || "You"} to {recipients.length ? recipients.join(", ") : "nobody yet"}
              </div>
              {cc.length > 0 && (
                <div style={{ fontFamily: FONT, fontSize: 12, color: "#6B7280", marginTop: 2, overflowWrap: "anywhere" }}>CC {cc.join(", ")}</div>
              )}
              {testTo && bccOn && (
                <div style={{ fontFamily: FONT, fontSize: 12, color: "#6B7280", marginTop: 2, overflowWrap: "anywhere" }}>BCC {testTo}</div>
              )}
            </div>
            <EmailPreview html={previewHtml} />
            {/* The attachment, the way a mail app lists it under the message. */}
            <div style={{ padding: "4px 16px 16px", display: "flex", flexWrap: "wrap", gap: 8 }}>
              {attached.map((c, i) => (
                <button key={c.key} type="button" onClick={c.current ? onViewPdf : () => viewOther(c)} disabled={!!viewBusy} title="Open the attached PDF"
                  style={{ display: "inline-flex", alignItems: "center", gap: 10, maxWidth: "100%", minWidth: 0, padding: "9px 14px 9px 10px", borderRadius: 12, border: "1px solid #DDE2EA", background: "#F6F8FB", cursor: viewBusy ? "default" : "pointer", textAlign: "left" }}>
                  <span aria-hidden="true" style={{ flexShrink: 0, width: 30, height: 36, borderRadius: 5, background: "#fff", border: "1px solid #DDE2EA", display: "inline-flex", alignItems: "flex-end", justifyContent: "center", paddingBottom: 4, boxSizing: "border-box", fontFamily: MONO, fontSize: 8, fontWeight: 700, letterSpacing: "0.06em", color: "#C2362B" }}>PDF</span>
                  <span style={{ minWidth: 0 }}>
                    <span style={{ display: "block", fontFamily: FONT, fontSize: 13, fontWeight: 600, color: "#111827", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{fileNames[i]}</span>
                    <span style={{ display: "block", fontFamily: FONT, fontSize: 11.5, color: "#6B7280" }}>
                      {attached.length > 1 ? `${c.name} · ` : ""}{copy.tile(includeFees)} · {viewBusy === c.key ? "Preparing…" : "View"}
                    </span>
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
