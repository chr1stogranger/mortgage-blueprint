// src/lib/opsMail.js
//
// Send an email from the loan officer's own mailbox (Gmail, or Outlook for
// Microsoft sign-ins) through Ops' /api/gmail?action=send. One place for the
// token dance: use the stored token, and on a 401 re-authorise once (silently
// if the browser allows it) and retry once.
import {
  clearGmailToken, requestGmailToken, ensureGmailToken,
} from "./gmailAuth.js";
import { mailName } from "./microsoftAuth.js";

const API_BASE = import.meta.env.VITE_API_BASE || "https://ops.realstack.app";

/** @param {object} payload { to, subject, htmlBody, fromName?, cc?, bcc?, attachments?, log? } */
export async function sendMailViaOps(payload) {
  const post = (token) => fetch(`${API_BASE}/api/gmail?action=send`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify(payload),
  });
  let token = await ensureGmailToken();
  let res = await post(token);
  if (res.status === 401) {
    clearGmailToken();
    token = await requestGmailToken({ silent: true }).catch(() => requestGmailToken());
    res = await post(token);
  }
  if (res.status === 403) {
    const j = await res.json().catch(() => ({}));
    throw new Error(j.error === "Email not authorized"
      ? `This ${mailName() === "Outlook" ? "Microsoft" : "Google"} account isn't authorized to send. Link one of your work ${mailName()} accounts.`
      : (j.error || "Not authorized"));
  }
  if (!res.ok) {
    const j = await res.json().catch(() => ({}));
    throw new Error(j.error || `Send failed (${res.status})`);
  }
  return res.json().catch(() => ({}));
}
