import React, { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Icon from "../Icon.jsx";
import { FONT, MONO } from "../lib/fonts.js";
import { loFirstName } from "../lib/flyerLead.js";
import { ASK_AFTER_MS, ASK_AFTER_EDIT_MS, cardState, contactProblem, markCard, typePhone, visitorId } from "../lib/flyerContact.js";
import { postFlyerScan, sendFlyerContact } from "../api.js";

// ── Contact card on a scanned flyer (?listing=<token>) ──
// Asked, not forced: it slides up after ~20 seconds, or shortly after the
// visitor changes a number, and "Just looking" closes it. When the flyer
// requires contact info it covers the page right away instead.
//
// `on`        a visitor (never a loan officer) is looking at this flyer
// `ready`     the first-visit welcome is closed: the wait starts then
// `openKey`   bump to open it by hand (the banner's button)
// `hold`      something else is on top (the sign-in sheet): wait
// `scenarios` async () => the flyer's scenarios, for the new lead's Blueprint
// `who`       { name, email } when they are already signed in
export default function FlyerContactCard({ T, isDesktop, listing, on, ready = true, hold = false, openKey = 0, scenarios, who = null, onSent }) {
 const token = listing?.token || "";
 const required = listing?.requireContact === true;
 const [open, setOpen] = useState(false);
 const [busy, setBusy] = useState(false);
 const [done, setDone] = useState(null);       // { email } once sent
 const [problem, setProblem] = useState(null); // { field, error }
 const [canPass, setCanPass] = useState(false); // required, but Ops could not take it
 const [form, setForm] = useState({ name: null, phone: "", email: null, website: "" }); // null = not typed yet
 const cardRef = useRef(null);
 const holdRef = useRef(hold);
 useEffect(() => { holdRef.current = hold; });

 // Count the scan: once per browser per flyer, never a loan officer's device.
 useEffect(() => {
  if (!on || !token) return undefined;
  const t = setTimeout(() => {
   try { if (localStorage.getItem("bp_lo_info_owner")) return; } catch { /* private window */ }
   postFlyerScan(token, visitorId());
  }, 1500);
  return () => clearTimeout(t);
 }, [on, token]);

 // When to ask.
 useEffect(() => {
  if (!on || !ready || !token) return undefined;
  const had = cardState(token);
  if (had === "sent" || (had === "skipped" && !required)) return undefined;
  if (required) {
   // The link leaves the address bar once it opens; put it back so a reload
   // asks again instead of walking past the card.
   try {
    const url = new URL(window.location.href);
    url.searchParams.set("listing", token);
    window.history.replaceState(null, "", url.pathname + url.search + url.hash);
   } catch { /* ignore */ }
   const t = setTimeout(() => setOpen(true), 900);
   return () => clearTimeout(t);
  }
  let timer = 0;
  const touch = !!window.matchMedia?.("(pointer: coarse)")?.matches;
  const ask = () => {
   const el = document.activeElement;
   const typing = touch && el && (el.tagName === "TEXTAREA" || (el.tagName === "INPUT" && !/^(range|checkbox|radio|button)$/.test(el.type)));
   // Never over the sign-in sheet or someone's open keyboard.
   if (typing || holdRef.current || document.hidden) { timer = setTimeout(ask, 2000); return; }
   if (!cardState(token)) setOpen(true);
  };
  timer = setTimeout(ask, ASK_AFTER_MS);
  const onEdit = (e) => {
   if (!e.isTrusted || cardRef.current?.contains(e.target)) return;
   clearTimeout(timer);
   timer = setTimeout(ask, ASK_AFTER_EDIT_MS);
  };
  document.addEventListener("input", onEdit, true);
  document.addEventListener("change", onEdit, true);
  return () => { clearTimeout(timer); document.removeEventListener("input", onEdit, true); document.removeEventListener("change", onEdit, true); };
 }, [on, ready, token, required]);

 // Opened from the banner.
 const [seenKey, setSeenKey] = useState(openKey);
 if (openKey !== seenKey) { setSeenKey(openKey); setDone(null); setProblem(null); setOpen(true); }

 // Signed in already: their name and email are filled in, still theirs to change.
 const values = { ...form, name: form.name ?? (who?.name || ""), email: form.email ?? (who?.email || "") };

 const blocking = open && on && ready && !hold && required && !done;
 // A required card holds the page still behind it, for a keyboard too.
 useEffect(() => {
  const root = document.getElementById("root");
  if (!blocking || !root) return undefined;
  root.inert = true;
  return () => { root.inert = false; };
 }, [blocking]);

 const close = useCallback((answer) => {
  if (answer) markCard(token, answer);
  if (required) {
   try {
    const url = new URL(window.location.href);
    url.searchParams.delete("listing");
    window.history.replaceState(null, "", url.pathname + url.search + url.hash);
   } catch { /* ignore */ }
  }
  setOpen(false);
 }, [token, required]);

 const submit = async (e) => {
  e.preventDefault();
  if (busy) return;
  const p = contactProblem(values);
  setProblem(p);
  if (p) return;
  setBusy(true);
  try {
   let list = [];
   try { list = (await scenarios?.()) || []; } catch { /* the lead matters more than the numbers */ }
   await sendFlyerContact({ t: token, ...values, scenarios: list });
   markCard(token, "sent");
   setDone({ email: values.email.trim() });
   onSent?.();
  } catch (err) {
   setProblem({ field: err?.field || "", error: err?.field || err?.status === 429 ? err.message : "Couldn't send that just now. Try again." });
   if (!err?.field) setCanPass(true);
  } finally { setBusy(false); }
 };

 if (!open || !on || !ready || hold) return null;
 const lo = listing.lo?.name || "";
 const firstName = lo ? loFirstName(lo) : "The loan officer";
 const home = listing.street || (listing.address || "").split(",")[0].trim();
 const set = (k) => (e) => {
  const v = k === "phone" ? typePhone(e.target.value) : e.target.value;
  setForm((f) => ({ ...f, [k]: v }));
  if (problem) setProblem(null);
 };
 const bad = (k) => problem && (problem.field === k || (problem.field === "reach" && k !== "name"));
 // 16px text: anything smaller makes an iPhone zoom the page on focus.
 const field = (k, label, props) => (
  <label style={{ display: "block", minWidth: 0 }}>
   <span style={{ display: "block", fontSize: 12, fontWeight: 600, color: T.textSecondary, marginBottom: 5 }}>{label}</span>
   <input value={values[k]} onChange={set(k)} disabled={busy} aria-invalid={bad(k) ? true : undefined} aria-describedby={bad(k) ? "flyer-card-problem" : undefined} {...props}
    style={{ width: "100%", boxSizing: "border-box", height: 46, padding: "0 14px", borderRadius: 12, fontFamily: FONT, fontSize: 16, color: T.text, background: T.inputBg || T.bg, border: `1px solid ${bad(k) ? T.orange : T.inputBorder || T.separator}` }} />
  </label>
 );
 const quiet = { background: "none", border: "none", color: T.textSecondary, fontFamily: FONT, fontSize: 13, fontWeight: 600, cursor: "pointer", minHeight: 44, padding: "0 14px" };
 const pill = { display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 8, width: "100%", minHeight: 48, borderRadius: 9999, border: "none", background: T.cta || T.accent, color: "#fff", fontFamily: FONT, fontSize: 15, fontWeight: 700, cursor: busy ? "default" : "pointer", opacity: busy ? 0.7 : 1 };

 const card = (
  <div ref={cardRef} className="bp-flyer-card" role="dialog" aria-modal={blocking || undefined} aria-labelledby="flyer-card-title"
   style={{
    background: T.card, color: T.text, fontFamily: FONT, boxSizing: "border-box",
    border: `1px solid ${T.cardBorder || T.separator}`, boxShadow: "0 -6px 40px rgba(8,18,40,0.28)",
    width: isDesktop ? 400 : "100%", maxHeight: "92dvh", overflowY: "auto",
    borderRadius: isDesktop ? 20 : "20px 20px 0 0",
    padding: isDesktop ? "20px 22px 14px" : "18px 18px calc(10px + env(safe-area-inset-bottom))",
   }}>
   {home && <div style={{ fontFamily: MONO, fontSize: 10, fontWeight: 500, letterSpacing: "0.12em", textTransform: "uppercase", color: T.textTertiary, marginBottom: 6 }}>{home}</div>}
   {done ? (
    <div role="status">
     <div id="flyer-card-title" style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 19, fontWeight: 700, letterSpacing: "-0.01em" }}>
      <Icon name="check" size={20} style={{ color: T.green, flexShrink: 0 }} />Sent. Thank you!
     </div>
     <div style={{ fontSize: 14, color: T.textSecondary, lineHeight: 1.5, margin: "8px 0 16px" }}>
      {done.email ? `Look for an email at ${done.email}. ` : ""}{firstName} has your info and will be in touch.
     </div>
     <button type="button" onClick={() => close()} style={pill}>Keep looking</button>
     <div style={{ height: 8 }} />
    </div>
   ) : (
    <form onSubmit={submit} noValidate>
     <div id="flyer-card-title" style={{ fontSize: 19, fontWeight: 700, letterSpacing: "-0.01em", lineHeight: 1.25 }}>
      {required ? "See the numbers for this home" : "Want these numbers sent to you?"}
     </div>
     <div style={{ fontSize: 14, color: T.textSecondary, lineHeight: 1.5, margin: "6px 0 14px" }}>
      {required ? "Leave your name and a phone or email to open them." : "Leave your name and a phone or email. No account needed."}
     </div>
     <div style={{ display: "grid", gap: 11 }}>
      {field("name", "Name", { name: "name", autoComplete: "name", autoFocus: required && isDesktop, maxLength: 60 })}
      {field("phone", "Phone", { name: "tel", type: "tel", inputMode: "tel", autoComplete: "tel", maxLength: 30 })}
      {field("email", "Email", { name: "email", type: "email", inputMode: "email", autoComplete: "email", autoCapitalize: "none", maxLength: 200 })}
      {/* People never see this one; bots fill it in. */}
      <input value={form.website} onChange={set("website")} name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" style={{ position: "absolute", left: -9999, width: 1, height: 1, opacity: 0 }} />
     </div>
     {problem && <div id="flyer-card-problem" role="alert" style={{ fontSize: 13, fontWeight: 600, color: T.orange, marginTop: 10 }}>{problem.error}</div>}
     <button type="submit" disabled={busy} style={{ ...pill, marginTop: 14 }}>
      {busy ? "Sending…" : required ? "Show me the numbers" : "Send me the numbers"}
     </button>
     <div style={{ fontSize: 11.5, color: T.textTertiary, lineHeight: 1.5, marginTop: 10 }}>
      Your info goes to {lo || "the loan officer"}, the loan officer on this flyer, who may call, text or email you about it.{" "}
      <a href="https://www.realstack.app/privacy" target="_blank" rel="noopener noreferrer" style={{ color: T.textSecondary }}>Privacy</a>
     </div>
     {(!required || canPass) && (
      <div style={{ textAlign: "center" }}>
       <button type="button" onClick={() => close(required ? null : "skipped")} style={quiet}>{required ? "Continue without sending" : "Just looking"}</button>
      </div>
     )}
    </form>
   )}
  </div>
 );

 return createPortal(
  <div style={{
   position: "fixed", zIndex: 1900,
   ...(blocking
    ? { inset: 0, background: "rgba(6,14,32,0.55)", backdropFilter: "blur(10px)", WebkitBackdropFilter: "blur(10px)", display: "flex", alignItems: isDesktop ? "center" : "flex-end", justifyContent: "center" }
    : isDesktop ? { right: 24, bottom: 24 } : { left: 0, right: 0, bottom: 0 }),
  }}>{card}</div>,
  document.body,
 );
}
