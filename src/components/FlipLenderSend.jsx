// src/components/FlipLenderSend.jsx
//
// The Flip Deal tab's email to lenders (Chris 2026-12-04): the same send
// window as emailing a client their Blueprint (SendBlueprintModal), with the
// To / CC / BCC lines editable and the email previewed as it arrives. It goes
// to the loan officer, the lenders they tick ride in BCC, and it is sent from
// their own Gmail / Outlook through Ops with their Ops signature.
//
// The message starts as the scenario (lib/flipEmail.js) and follows it while
// nobody has typed in it; once edited it is the loan officer's words until
// "Start over from the scenario".
import React, { useEffect, useMemo, useRef, useState } from "react";
import { FONT, MONO } from "../lib/fonts.js";
import Icon from "../Icon.jsx";
import MessageLinkTools from "./MessageLinkTools.jsx";
import CcPicker from "./CcPicker.jsx";
import EmailPreview from "./EmailPreview.jsx";
import { useWidth } from "../lib/useWidth.js";
import { EMAIL_RE } from "../lib/emailCc.js";
import { gmailSendAvailable, getStoredGmailToken } from "../lib/gmailAuth.js";
import { mailName } from "../lib/microsoftAuth.js";
import { sendMailViaOps } from "../lib/opsMail.js";
import { unlinkify } from "../lib/emailLinks.js";
import { flipLenderEmailHtml } from "../lib/flipEmail.js";
import { loadContacts, saveContacts, addContact, bccOf } from "../lib/flipContacts.js";

export default function FlipLenderSend({
  T,
  scenarioText,     // the scenario as the message (no signature)
  fullText,         // the same with the sign-off, for Copy
  subjectDefault,
  lo = {},          // { name, nmls, company, email }
  signature = "",   // Ops signature (HTML) or plain text
  borrowerId,       // the client's loan team for the CC chips
  authEmail = "",
}) {
  const [ref, width] = useWidth();
  const wide = width >= 820;
  const [contacts, setContacts] = useState(loadContacts);
  const [draftName, setDraftName] = useState("");
  const [draftEmail, setDraftEmail] = useState("");
  const [addErr, setAddErr] = useState("");
  const [to, setTo] = useState(lo.email || "");
  const [cc, setCc] = useState([]);
  const [subject, setSubject] = useState(null);   // null: follows the scenario
  const [message, setMessage] = useState(null);   // null: follows the scenario
  const messageRef = useRef(null);
  const [phase, setPhase] = useState("idle");     // idle | sending | sent | error
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  useEffect(() => { if (!to && lo.email) setTo(lo.email); }, [lo.email]); // eslint-disable-line react-hooks/exhaustive-deps

  const msg = message ?? scenarioText;
  const subj = subject ?? subjectDefault;
  const bcc = bccOf(contacts);
  const toList = to.split(/[,;\s]+/).map((x) => x.trim().toLowerCase()).filter(Boolean);
  const toOk = toList.length > 0 && toList.every((e) => EMAIL_RE.test(e));
  const ccExclude = useMemo(() => [...toList, ...bcc], [to, contacts]); // eslint-disable-line react-hooks/exhaustive-deps
  const canMail = gmailSendAvailable();
  const linked = !!getStoredGmailToken();
  const busy = phase === "sending";
  const ready = toOk && bcc.length > 0 && msg.trim().length > 0;
  const html = useMemo(() => flipLenderEmailHtml({ message: msg, signature, lo }), [msg, signature, lo]);

  const update = (next) => setContacts(saveContacts(next));
  const toggle = (email) => update(contacts.map((c) => (c.email === email ? { ...c, on: !c.on } : c)));
  const remove = (email) => update(contacts.filter((c) => c.email !== email));
  const add = () => {
    const r = addContact(contacts, { name: draftName, email: draftEmail });
    if (r.error) { setAddErr(r.error); return; }
    update(r.list); setDraftName(""); setDraftEmail(""); setAddErr("");
  };

  const send = async () => {
    if (!ready || busy) return;
    setPhase("sending"); setError("");
    try {
      await sendMailViaOps({
        to: toList.join(", "),
        subject: subj.trim() || subjectDefault,
        htmlBody: flipLenderEmailHtml({ message: msg, signature, lo }),
        fromName: lo.name || undefined,
        cc: cc.length ? cc.join(", ") : undefined,
        bcc: bcc.join(", "),
      });
      setPhase("sent");
    } catch (e) {
      setPhase("error");
      setError(e?.message || "Something went wrong sending the email.");
    }
  };
  // Mail-app path: plain text, the sign-off spelled out.
  const mailApp = () => {
    if (!ready) return;
    const sig = [lo.name, lo.nmls ? `NMLS #${lo.nmls}` : "", lo.company].filter(Boolean).join("\n");
    const body = `${unlinkify(msg.replace(/\s+$/, ""))}\n${sig}`;
    const q = [`subject=${encodeURIComponent(subj)}`, `body=${encodeURIComponent(body)}`,
      cc.length ? `cc=${cc.map(encodeURIComponent).join(",")}` : "", `bcc=${bcc.map(encodeURIComponent).join(",")}`].filter(Boolean).join("&");
    window.open(`mailto:${toList.map(encodeURIComponent).join(",")}?${q}`, "_self");
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(message != null ? unlinkify(msg) : fullText); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { setCopied(false); }
  };

  const label = { display: "block", fontFamily: MONO, fontSize: 10, fontWeight: 600, letterSpacing: "0.12em", textTransform: "uppercase", color: T.textTertiary, marginBottom: 6 };
  const input = { width: "100%", boxSizing: "border-box", background: T.inputBg, borderRadius: 12, border: `1px solid ${T.inputBorder}`, padding: "10px 13px", color: T.text, fontSize: 15, outline: "none", fontFamily: FONT };
  const quiet = { background: "none", border: "none", padding: 0, color: T.blue, fontSize: 12.5, fontWeight: 600, fontFamily: FONT, cursor: "pointer" };
  const small = { fontSize: 12, color: T.textTertiary, fontFamily: FONT, lineHeight: 1.5 };

  const lenders = (
    <div style={{ marginBottom: 14 }}>
      <span style={label}>BCC · lenders</span>
      {contacts.length === 0 ? (
        <div style={{ ...small, marginBottom: 8 }}>Add the lenders you send flips to. They stay on this device, and the ones you tick are ticked next time.</div>
      ) : (
        <div role="group" aria-label="Lenders" style={{ border: `1px solid ${T.separator}`, borderRadius: 12, overflow: "hidden", marginBottom: 8 }}>
          {contacts.map((c, i) => (
            <label key={c.email} style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 12px", borderTop: i ? `1px solid ${T.separator}` : "none", cursor: "pointer", fontFamily: FONT }}>
              <input type="checkbox" checked={c.on} onChange={() => toggle(c.email)} style={{ width: 17, height: 17, accentColor: T.blue, flexShrink: 0 }} />
              <span style={{ flex: 1, minWidth: 0 }}>
                <span style={{ display: "block", fontSize: 14, fontWeight: 600, color: T.text, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{c.name || c.email}</span>
                {c.name && <span style={{ display: "block", fontSize: 12, color: T.textTertiary, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{c.email}</span>}
              </span>
              <button type="button" aria-label={`Remove ${c.name || c.email}`} onClick={(e) => { e.preventDefault(); remove(c.email); }}
                style={{ background: "none", border: "none", color: T.textTertiary, cursor: "pointer", padding: 4, display: "flex" }}>
                <Icon name="x" size={13} />
              </button>
            </label>
          ))}
        </div>
      )}
      <form onSubmit={(e) => { e.preventDefault(); add(); }} style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <input value={draftName} onChange={(e) => setDraftName(e.target.value)} placeholder="Lender or rep" aria-label="Lender name"
          style={{ ...input, flex: "1 1 120px", width: "auto", borderRadius: 9999, padding: "8px 14px", fontSize: 14 }} />
        <input value={draftEmail} onChange={(e) => { setDraftEmail(e.target.value); setAddErr(""); }} placeholder="Email" inputMode="email" autoCapitalize="none" aria-label="Lender email"
          style={{ ...input, flex: "2 1 160px", width: "auto", borderRadius: 9999, padding: "8px 14px", fontSize: 14 }} />
        <button type="submit" disabled={!draftEmail.trim()}
          style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "8px 14px", borderRadius: 9999, border: `1px solid ${T.separator}`, background: "transparent", color: T.textSecondary, fontSize: 13, fontWeight: 600, fontFamily: FONT, cursor: draftEmail.trim() ? "pointer" : "default", opacity: draftEmail.trim() ? 1 : 0.55 }}>
          <Icon name="plus" size={13} />Add lender
        </button>
      </form>
      {addErr && <div role="alert" style={{ fontSize: 12.5, color: T.red, fontFamily: FONT, marginTop: 6 }}>{addErr}</div>}
      <div style={{ ...small, marginTop: 6 }}>{bcc.length ? `${bcc.length} lender${bcc.length === 1 ? "" : "s"} in BCC: none of them sees the others.` : "Tick at least one lender."}</div>
    </div>
  );

  const form = (
    <div style={{ minWidth: 0 }}>
      <div style={{ marginBottom: 14 }}>
        <label style={label} htmlFor="flip-send-to">To</label>
        <input id="flip-send-to" value={to} onChange={(e) => setTo(e.target.value)} placeholder="you@yourcompany.com" inputMode="email" autoCapitalize="none" style={input} />
        <div style={{ ...small, marginTop: 6 }}>{toOk ? "It comes to you; the lenders reply to you." : "Enter the email it goes to (yours)."}</div>
      </div>
      <div style={{ marginBottom: 14 }}>
        <CcPicker T={T} borrowerId={borrowerId} authEmail={authEmail} exclude={ccExclude} onChange={setCc} />
      </div>
      {lenders}
      <div style={{ marginBottom: 14 }}>
        <label style={label} htmlFor="flip-send-subject">Subject</label>
        <input id="flip-send-subject" value={subj} onChange={(e) => setSubject(e.target.value)} style={input} />
      </div>
      <div style={{ marginBottom: 10 }}>
        <label style={label} htmlFor="flip-send-message">Message</label>
        <MessageLinkTools T={T} boxRef={messageRef} value={msg} onChange={setMessage} disabled={busy} />
        <textarea ref={messageRef} id="flip-send-message" value={msg} onChange={(e) => setMessage(e.target.value)} rows={14}
          style={{ ...input, resize: "vertical", lineHeight: 1.5, minHeight: 220, fontSize: 14 }} />
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "6px 16px", marginBottom: 14 }}>
        <button type="button" onClick={copy} style={quiet}>{copied ? "Copied" : "Copy the text"}</button>
        {(message != null || subject != null) && (
          <button type="button" onClick={() => { setMessage(null); setSubject(null); }} style={{ ...quiet, color: T.textSecondary }}>Start over from the scenario</button>
        )}
        <span style={small}>{message != null ? "Edited: scenario changes no longer flow in." : "Follows the scenario until you type in it. \"[ ]\" marks a blank figure."}</span>
      </div>
      {phase === "error" && <div role="alert" style={{ fontSize: 13, color: T.red, fontWeight: 600, marginBottom: 12, lineHeight: 1.5, fontFamily: FONT }}>{error}</div>}
      {phase === "sent" ? (
        <div role="status" style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 8, padding: "14px 0", fontSize: 15, fontWeight: 700, color: T.green, fontFamily: FONT }}>
          <Icon name="check" size={16} />{`Sent from your ${mailName()} to ${bcc.length} lender${bcc.length === 1 ? "" : "s"}`}
          <button type="button" onClick={() => setPhase("idle")} style={{ ...quiet, marginLeft: 8 }}>Send again</button>
        </div>
      ) : canMail ? (
        <>
          <button type="button" onClick={send} disabled={!ready || busy}
            style={{ width: "100%", padding: 14, border: "none", borderRadius: 9999, display: "flex", alignItems: "center", justifyContent: "center", gap: 8, background: !ready ? T.pillBg : (T.cta || T.blue), color: !ready ? T.textTertiary : "#fff", fontWeight: 700, fontSize: 15, fontFamily: FONT, cursor: !ready || busy ? "default" : "pointer", opacity: busy ? 0.7 : 1 }}>
            <Icon name="send" size={15} />
            {busy ? "Sending…" : linked ? `Send from my ${mailName()}` : `Connect ${mailName()} and send`}
          </button>
          <button type="button" onClick={mailApp} disabled={!ready || busy}
            style={{ width: "100%", marginTop: 10, padding: 11, background: "transparent", border: `1px solid ${T.separator}`, borderRadius: 9999, color: T.textSecondary, fontWeight: 600, fontSize: 13, cursor: !ready || busy ? "default" : "pointer", fontFamily: FONT }}>
            Use my mail app instead (plain text)
          </button>
        </>
      ) : (
        <button type="button" onClick={mailApp} disabled={!ready}
          style={{ width: "100%", padding: 14, border: "none", borderRadius: 9999, display: "flex", alignItems: "center", justifyContent: "center", gap: 8, background: !ready ? T.pillBg : (T.cta || T.blue), color: !ready ? T.textTertiary : "#fff", fontWeight: 700, fontSize: 15, fontFamily: FONT, cursor: !ready ? "default" : "pointer" }}>
          <Icon name="mail" size={15} />Open in my mail app
        </button>
      )}
    </div>
  );

  const preview = (
    <div style={{ minWidth: 0 }}>
      <span style={label}>Preview, as the lenders see it</span>
      <div style={{ background: "#ffffff", border: `1px solid ${T.inputBorder}`, borderRadius: 14, overflow: "hidden" }}>
        <div style={{ padding: "12px 16px", borderBottom: "1px solid #E5E8EE" }}>
          <div style={{ fontFamily: FONT, fontSize: 14.5, fontWeight: 700, color: "#111827", overflowWrap: "anywhere" }}>{subj.trim() || subjectDefault}</div>
          <div style={{ fontFamily: FONT, fontSize: 12, color: "#6B7280", marginTop: 2, overflowWrap: "anywhere" }}>{`${lo.name || "You"} to ${toList.join(", ") || "nobody yet"}`}</div>
          {cc.length > 0 && <div style={{ fontFamily: FONT, fontSize: 12, color: "#6B7280", marginTop: 2, overflowWrap: "anywhere" }}>CC {cc.join(", ")}</div>}
          <div style={{ fontFamily: FONT, fontSize: 12, color: "#6B7280", marginTop: 2, overflowWrap: "anywhere" }}>{bcc.length ? `BCC ${contacts.filter((c) => c.on).map((c) => c.name || c.email).join(", ")}` : "BCC: no lenders ticked"}</div>
        </div>
        <EmailPreview html={html} />
      </div>
    </div>
  );

  return (
    <div ref={ref} style={{ display: "grid", gridTemplateColumns: wide ? "minmax(0,1fr) minmax(0,1.25fr)" : "minmax(0,1fr)", gap: 20, alignItems: "start", padding: 16 }}>
      {form}{preview}
    </div>
  );
}
