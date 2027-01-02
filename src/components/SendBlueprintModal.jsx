// src/components/SendBlueprintModal.jsx
//
// Email a client their live Blueprint from inside the app (2026-12-01):
// edit the subject, the message and the button label on the left, see the
// email exactly as it will arrive on the right, then send it from the loan
// officer's own Gmail / Outlook through Ops with their Ops signature.
//
// Replaces the plain-text mailto: draft, which could not carry a button and
// picked up a second signature from the mail app.
//
// Recipients are picked from People with access, never typed: the link only
// opens for those emails, so a typed address would get a button that turns
// them away. (Adding someone under People with access already emails them.)
import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { FONT, MONO } from "../lib/fonts.js";
import Icon from "../Icon.jsx";
import MessageLinkTools from "./MessageLinkTools.jsx";
import CcPicker from "./CcPicker.jsx";
import EmailPreview from "./EmailPreview.jsx";
import { gmailSendAvailable, getStoredGmailToken } from "../lib/gmailAuth.js";
import { mailName } from "../lib/microsoftAuth.js";
import { sendMailViaOps } from "../lib/opsMail.js";
import { fetchShareAccessAsLo } from "../api";
import {
  BLUEPRINT_EMAIL_BUTTON, buildBlueprintEmailHtml, buildBlueprintMailto,
  defaultBlueprintMessage, defaultBlueprintSubject,
  loadEmailTemplate, saveEmailTemplate, clearEmailTemplate, fillEmailTemplate,
  EMAIL_WORDINGS, wordingDefaults,
} from "../lib/blueprintEmail.js";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const KIND_LABEL = { borrower: "Borrower", coborrower: "Co-borrower" };

export default function SendBlueprintModal({
  open, onClose, T,
  borrowerId,            // loads People with access for the recipient chips
  defaultTo = [],        // emails ticked when it opens (the client's)
  firstName = "",
  isRefi = false,
  shareUrl,
  loInfo = {},           // { loanOfficer, loEmail, loPhone, loNmls, companyName, companyNmls }
  signature = "",        // Ops signature (HTML) or a plain-text one
  realtorPartner,        // optional { name, email } — a CC chip, off by default
  authEmail = "",        // the signed-in LO (works out who their loan team is)
  borrowerName = "",
  onSent,                // () => void after the email goes out (either path)
  inline = false,        // drawn in the page (the Share tab), already open, instead of as a window
  footer,                // inline only: a node under the Send button (copy link, text, preview)
}) {
  // Mounted fresh for each send (the parent renders it only while open), so
  // the fields seed once: the LO's saved wording if they have one, otherwise
  // the built-in message.
  const [seed] = useState(() => {
    const to = (defaultTo || []).map((e) => String(e || "").trim().toLowerCase()).filter((e) => EMAIL_RE.test(e));
    const tpl = loadEmailTemplate();
    const filled = tpl ? fillEmailTemplate(tpl, { firstName }) : { message: defaultBlueprintMessage({ firstName }), buttonLabel: BLUEPRINT_EMAIL_BUTTON };
    return { to, saved: !!tpl, ...filled };
  });
  const seedTo = seed.to;
  const [people, setPeople] = useState(() => seedTo.map((email) => ({ email, kind: "borrower" })));
  const [picked, setPicked] = useState(() => new Set(seedTo));
  const [subject, setSubject] = useState(() => defaultBlueprintSubject({ firstName, isRefi, applyUrl: loInfo.applyUrl }));
  const [message, setMessage] = useState(seed.message);
  const messageRef = useRef(null);
  const [buttonLabel, setButtonLabel] = useState(seed.buttonLabel);
  // One line under the button. Like the subject it comes with the wording, never from a saved default.
  const [closing, setClosing] = useState("");
  const [usingSaved, setUsingSaved] = useState(seed.saved);
  // Which wording is in the fields: "new" (the first invite), "past" (the
  // past-client "your spreadsheet is now an app" email), "preapp" (the same
  // news for someone pre-approved and house hunting) or "next" (next steps). Never remembered:
  // the wrong one in front of a new lead would read badly.
  const [wording, setWording] = useState("new");
  const [savedNote, setSavedNote] = useState("");
  const [cc, setCc] = useState([]);           // from CcPicker: loan team + saved addresses
  const [phase, setPhase] = useState("idle"); // idle | sending | sent | error
  const [error, setError] = useState(null);

  // Everyone who can open it. A failed load leaves the client's own email.
  useEffect(() => {
    if (!open || !borrowerId) return;
    let live = true;
    fetchShareAccessAsLo(borrowerId)
      .then((r) => {
        if (!live) return;
        const rows = (r?.emails || []).filter((x) => EMAIL_RE.test(String(x?.email || "")))
          .map((x) => ({ email: String(x.email).toLowerCase(), kind: x.kind || "" }));
        if (!rows.length) return;
        const known = new Set(rows.map((x) => x.email));
        setPeople([...rows, ...seedTo.filter((e) => !known.has(e)).map((email) => ({ email, kind: "borrower" }))]);
      })
      .catch(() => { /* keep the seed list */ });
    return () => { live = false; };
  }, [open, borrowerId]); // eslint-disable-line react-hooks/exhaustive-deps

  const recipients = useMemo(() => people.map((p) => p.email).filter((e) => picked.has(e)), [people, picked]);
  const ccExclude = useMemo(() => [...recipients, loInfo.loEmail || ""], [recipients, loInfo.loEmail]);
  const ccExtra = useMemo(() => (realtorPartner?.email ? [{ email: realtorPartner.email, name: realtorPartner.name || "", label: "Realtor" }] : []), [realtorPartner]);
  const realtorOn = !!realtorPartner?.email && cc.includes(String(realtorPartner.email).toLowerCase());
  const canMail = gmailSendAvailable();
  const linked = !!getStoredGmailToken();
  const busy = phase === "sending";
  const ready = recipients.length > 0 && message.trim().length > 0;

  const emailArgs = { message, buttonLabel, closing, shareUrl, signInEmails: recipients, signature, loInfo };
  const previewHtml = useMemo(
    () => buildBlueprintEmailHtml(emailArgs),
    [message, buttonLabel, closing, shareUrl, recipients, signature, loInfo], // eslint-disable-line react-hooks/exhaustive-deps
  );

  if (!open) return null;

  const close = () => { if (!busy) onClose?.(false); };
  const toggle = (email) => setPicked((prev) => {
    const next = new Set(prev);
    if (next.has(email)) next.delete(email); else next.add(email);
    return next;
  });

  // Picking a wording refills subject, message and button from that wording's
  // saved default, else its built-in text.
  const pickWording = (kind) => {
    if (kind === wording || busy) return;
    const tpl = loadEmailTemplate(kind);
    const base = wordingDefaults(kind, { firstName, isRefi, applyUrl: loInfo.applyUrl });
    const filled = tpl ? fillEmailTemplate(tpl, { firstName }) : { message: base.message, buttonLabel: BLUEPRINT_EMAIL_BUTTON };
    setWording(kind);
    setSubject(base.subject);
    setMessage(filled.message);
    setButtonLabel(filled.buttonLabel);
    setClosing(base.closing || "");
    setUsingSaved(!!tpl);
    setSavedNote("");
  };
  const fallbackSubject = wordingDefaults(wording, { firstName, isRefi, applyUrl: loInfo.applyUrl }).subject;

  const handleSend = async () => {
    if (!ready || busy) return;
    setPhase("sending"); setError(null);
    try {
      await sendMailViaOps({
        to: recipients.join(", "),
        subject: subject.trim() || fallbackSubject,
        htmlBody: buildBlueprintEmailHtml(emailArgs),
        fromName: loInfo.loanOfficer || undefined,
        cc: cc.length ? cc.join(", ") : undefined,
        bcc: loInfo.loEmail || undefined,
        log: {
          borrowerEmail: recipients.join(", "),
          borrowerName: borrowerName || "",
          scenarioName: "Blueprint link",
          loEmail: loInfo.loEmail || "",
          sentVia: mailName().toLowerCase(),
          ccRealtor: realtorOn,
          // Ops stamps the client's row so the Leads tab shows it was sent.
          borrowerId: borrowerId || undefined,
          kind: wording === "past" || wording === "preapp" ? "past_client" : "invite",
        },
      });
      setPhase("sent");
      onSent?.();
      if (!inline) setTimeout(() => onClose(true), 1600);
    } catch (e) {
      setPhase("error");
      setError(e?.message || "Something went wrong sending the email.");
    }
  };

  // Mail-app path: plain text only, so the button becomes a spelled-out link.
  const handleMailApp = () => {
    if (!ready) return;
    window.open(buildBlueprintMailto({
      to: recipients,
      subject: subject.trim() || fallbackSubject,
      cc, bcc: loInfo.loEmail,
      message, buttonLabel, closing, shareUrl, loInfo,
    }), "_self");
    onSent?.();
    if (!inline) onClose(true);
  };

  const saveDefault = () => {
    saveEmailTemplate({ message, buttonLabel, firstName, kind: wording });
    setUsingSaved(true);
    setSavedNote("Saved as your default on this device");
  };
  const resetDefault = () => {
    clearEmailTemplate(wording);
    setMessage(wordingDefaults(wording, { firstName, isRefi, applyUrl: loInfo.applyUrl }).message);
    setButtonLabel(BLUEPRINT_EMAIL_BUTTON);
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

  const body = (
    <div style={{ display: "flex", flexWrap: "wrap", gap: 22, alignItems: "flex-start" }}>
      {/* ── Left: the words ── */}
      <div style={{ flex: "1 1 320px", minWidth: 0 }}>
        <div style={{ marginBottom: 14 }}>
          <span style={label}>To</span>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            {people.map((p) => {
              const on = picked.has(p.email);
              return (
                <button key={p.email} type="button" aria-pressed={on} onClick={() => toggle(p.email)} title={KIND_LABEL[p.kind] || "Has access"} style={chip(on)}>
                  <Icon name={on ? "check" : "plus"} size={12} />
                  <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{p.email}</span>
                </button>
              );
            })}
          </div>
          <div style={{ fontSize: 12, color: T.textTertiary, fontFamily: FONT, marginTop: 8, lineHeight: 1.5 }}>
            {people.length === 0
              ? "No email on this client's file yet. Add one on the Team tab."
              : "Only people with access can open it. To send it to someone else, add them under People with access first."}
          </div>
        </div>

        <div style={{ marginBottom: 14 }}>
          <CcPicker T={T} borrowerId={borrowerId} authEmail={authEmail} exclude={ccExclude} extra={ccExtra} onChange={setCc} />
        </div>

        <div style={{ marginBottom: 14 }}>
          <span style={label} id="bp-send-wording">Wording</span>
          <div role="group" aria-labelledby="bp-send-wording" style={{ display: "inline-flex", flexWrap: "wrap", maxWidth: "100%", gap: 4, padding: 3, borderRadius: 20, background: T.pillBg }}>
            {EMAIL_WORDINGS.map((w) => {
              const on = wording === w.key;
              return (
                <button key={w.key} type="button" aria-pressed={on} onClick={() => pickWording(w.key)}
                  style={{ border: "none", borderRadius: 9999, padding: "7px 14px", fontSize: 12.5, fontWeight: 600, fontFamily: FONT, cursor: on ? "default" : "pointer", background: on ? T.blue : "transparent", color: on ? "#fff" : T.textSecondary }}>
                  {w.label}
                </button>
              );
            })}
          </div>
          {wording === "next" && (
            <div style={{ fontSize: 12, color: T.textTertiary, fontFamily: FONT, marginTop: 8, lineHeight: 1.5 }}>
              For a new client: what the Blueprint is, then application, Blueprint, call.
            </div>
          )}
          {wording === "preapp" && (
            <div style={{ fontSize: 12, color: T.textTertiary, fontFamily: FONT, marginTop: 8, lineHeight: 1.5 }}>
              For pre-approved clients who are house hunting with a Google Sheets Blueprint. It says their numbers are in the app, so check this Blueprint before you send.
            </div>
          )}
          {wording === "past" && (
            <div style={{ fontSize: 12, color: T.textTertiary, fontFamily: FONT, marginTop: 8, lineHeight: 1.5 }}>
              For clients who have a Google Sheets Blueprint. It says their numbers are in the app, so check this Blueprint before you send.
            </div>
          )}
        </div>

        <div style={{ marginBottom: 14 }}>
          <label style={label} htmlFor="bp-send-subject">Subject</label>
          <input id="bp-send-subject" value={subject} onChange={(e) => setSubject(e.target.value)} style={input} />
        </div>

        <div style={{ marginBottom: 14 }}>
          <label style={label} htmlFor="bp-send-message">Message</label>
          <MessageLinkTools T={T} boxRef={messageRef} value={message} onChange={(v) => { setMessage(v); setSavedNote(""); }} disabled={busy} />
          <textarea ref={messageRef} id="bp-send-message" value={message} onChange={(e) => { setMessage(e.target.value); setSavedNote(""); }} rows={10}
            style={{ ...input, resize: "vertical", lineHeight: 1.5, minHeight: 190 }} />
          <div style={{ fontSize: 12, color: T.textTertiary, fontFamily: FONT, marginTop: 6, lineHeight: 1.5 }}>Put **two stars** around words to make them bold.</div>
        </div>

        <div style={{ marginBottom: 12 }}>
          <label style={label} htmlFor="bp-send-button">Button label</label>
          <input id="bp-send-button" value={buttonLabel} onChange={(e) => { setButtonLabel(e.target.value); setSavedNote(""); }} maxLength={40} placeholder={BLUEPRINT_EMAIL_BUTTON} style={input} />
        </div>

        <div style={{ marginBottom: 12 }}>
          <label style={label} htmlFor="bp-send-closing">Line under the button</label>
          <input id="bp-send-closing" value={closing} onChange={(e) => setClosing(e.target.value)} maxLength={120} placeholder="Optional" style={input} />
        </div>

        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "6px 16px", marginBottom: 16 }}>
          <button type="button" onClick={saveDefault} style={quiet}>Save as my default wording</button>
          {usingSaved && <button type="button" onClick={resetDefault} style={{ ...quiet, color: T.textSecondary }}>Reset to built-in</button>}
          {savedNote && <span role="status" style={{ fontSize: 12.5, color: T.green, fontFamily: FONT, display: "inline-flex", alignItems: "center", gap: 5 }}><Icon name="check" size={12} />{savedNote}</span>}
        </div>

        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 16 }}>
          {loInfo.loEmail && (
            <div style={{ fontSize: 12, fontFamily: FONT, color: T.textTertiary, background: T.pillBg, borderRadius: 9999, padding: "6px 12px" }}>
              BCC: {loInfo.loEmail}
            </div>
          )}
        </div>

        {phase === "error" && (
          <div role="alert" style={{ fontSize: 13, color: T.red, fontWeight: 600, marginBottom: 12, lineHeight: 1.5, fontFamily: FONT }}>{error}</div>
        )}
        {phase === "sent" ? (
          <div role="status" style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 8, padding: "14px 0", fontSize: 15, fontWeight: 700, color: T.green, fontFamily: FONT }}>
            <Icon name="check" size={16} />Sent from your {mailName()}
            {inline && <button type="button" onClick={() => setPhase("idle")} style={{ ...quiet, marginLeft: 8 }}>Send it again</button>}
          </div>
        ) : canMail ? (
          <>
            <button type="button" onClick={handleSend} disabled={!ready || busy}
              style={{
                width: "100%", padding: 15, border: "none", borderRadius: 9999, display: "flex", alignItems: "center", justifyContent: "center", gap: 8,
                background: !ready ? T.pillBg : (T.cta || T.blue), color: !ready ? T.textTertiary : "#fff",
                fontWeight: 700, fontSize: 15, fontFamily: FONT, cursor: !ready || busy ? "default" : "pointer", opacity: busy ? 0.7 : 1,
              }}>
              <Icon name="send" size={15} />
              {busy ? "Sending…" : linked ? `Send from my ${mailName()}` : `Connect ${mailName()} and send`}
            </button>
            {!linked && (
              <div style={{ fontSize: 12, color: T.textTertiary, textAlign: "center", marginTop: 10, fontFamily: FONT, lineHeight: 1.5 }}>
                A {mailName() === "Outlook" ? "Microsoft" : "Google"} window will ask permission to send email on your behalf. One time per browser.
              </div>
            )}
            <button type="button" onClick={handleMailApp} disabled={!ready || busy}
              style={{ width: "100%", marginTop: 10, padding: 12, background: "transparent", border: `1px solid ${T.separator}`, borderRadius: 9999, color: T.textSecondary, fontWeight: 600, fontSize: 13, cursor: !ready || busy ? "default" : "pointer", fontFamily: FONT }}>
              Use my mail app instead (plain text)
            </button>
          </>
        ) : (
          <>
            <button type="button" onClick={handleMailApp} disabled={!ready}
              style={{
                width: "100%", padding: 15, border: "none", borderRadius: 9999, display: "flex", alignItems: "center", justifyContent: "center", gap: 8,
                background: !ready ? T.pillBg : (T.cta || T.blue), color: !ready ? T.textTertiary : "#fff",
                fontWeight: 700, fontSize: 15, fontFamily: FONT, cursor: !ready ? "default" : "pointer",
              }}>
              <Icon name="mail" size={15} />Open in my mail app
            </button>
            <div style={{ fontSize: 12, color: T.textTertiary, textAlign: "center", marginTop: 10, fontFamily: FONT, lineHeight: 1.5 }}>
              Mail apps only take plain text from here, so the button goes out as a link. Send from Blueprint on the web for the designed email.
            </div>
          </>
        )}
        {inline && footer}
      </div>

      {/* ── Right: the email as it arrives (the wider column) ── */}
      <div style={{ flex: "2.5 1 380px", minWidth: 0 }}>
        <span style={label}>Preview{firstName ? `, as ${firstName} sees it` : ""}</span>
        <div style={{ background: "#ffffff", border: `1px solid ${T.inputBorder}`, borderRadius: 14, overflow: "hidden" }}>
          <div style={{ padding: "12px 16px", borderBottom: "1px solid #E5E8EE" }}>
            <div style={{ fontFamily: FONT, fontSize: 14.5, fontWeight: 700, color: "#111827", overflowWrap: "anywhere" }}>{subject.trim() || fallbackSubject}</div>
            <div style={{ fontFamily: FONT, fontSize: 12, color: "#6B7280", marginTop: 2, overflowWrap: "anywhere" }}>
              {loInfo.loanOfficer || "You"} to {recipients.length ? recipients.join(", ") : "nobody yet"}
            </div>
            {cc.length > 0 && (
              <div style={{ fontFamily: FONT, fontSize: 12, color: "#6B7280", marginTop: 2, overflowWrap: "anywhere" }}>CC {cc.join(", ")}</div>
            )}
          </div>
          <EmailPreview html={previewHtml} />
        </div>
        {!canMail && (
          <div style={{ fontSize: 12, color: T.textTertiary, fontFamily: FONT, marginTop: 8, lineHeight: 1.5 }}>
            This is the designed email. From this device it goes out as plain text through your mail app.
          </div>
        )}
      </div>
    </div>
  );

  // In the page: a card with the composer already open (Share tab, 2026-12-03).
  if (inline) {
    return (
      <div id="bp-send-live" style={{ background: T.card, color: T.text, border: `1px solid ${T.cardBorder}`, borderRadius: 18, boxShadow: T.cardShadow, overflow: "hidden" }}>
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "baseline", justifyContent: "space-between", gap: "4px 16px", padding: "14px 20px", background: T.subHead, borderBottom: `1px solid ${T.subHeadBorder}` }}>
          <div style={{ fontFamily: FONT, fontSize: 17, fontWeight: 700, letterSpacing: "-0.01em", color: T.subHeadText }}>{firstName ? `Email ${firstName} the live Blueprint` : "Email the live Blueprint"}</div>
          <div style={{ fontFamily: FONT, fontSize: 12.5, color: T.textSecondary }}>From your {mailName()}{loInfo.loEmail ? `, ${loInfo.loEmail}` : ""}, with your Ops signature</div>
        </div>
        <div style={{ padding: 20 }}>{body}</div>
      </div>
    );
  }

  return createPortal(
    <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.6)", zIndex: 1300, display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }} onClick={close}>
      <div role="dialog" aria-modal="true" aria-label="Email this Blueprint"
        style={{ background: T.card, color: T.text, borderRadius: 20, maxWidth: 1080, width: "100%", maxHeight: "calc(100dvh - 32px)", overflowY: "auto", padding: "20px 20px 22px", boxShadow: "0 24px 64px rgba(0,0,0,0.35)" }}
        onClick={(e) => e.stopPropagation()}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, marginBottom: 16 }}>
          <div style={{ fontSize: 18, fontWeight: 700, fontFamily: FONT, color: T.text }}>Email this Blueprint</div>
          <button aria-label="Close" onClick={close}
            style={{ background: T.pillBg, border: "none", borderRadius: 9999, width: 32, height: 32, display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", color: T.textSecondary, padding: 0, flexShrink: 0 }}>
            <Icon name="x" size={15} />
          </button>
        </div>
        {body}
      </div>
    </div>,
    document.body,
  );
}
