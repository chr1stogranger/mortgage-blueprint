import { FONT, MONO } from "../lib/fonts.js";
import React, { useState, useEffect, useCallback } from "react";
import Icon from "../Icon";
import { WEB_ORIGIN } from "../apiBase";
import {
  fetchShareAccessAsLo, addShareAccessAsLo, removeShareAccessAsLo, setShareAccessLevelAsLo,
  fetchShareAccessAsBorrower, addShareAccessAsBorrower, removeShareAccessAsBorrower, setShareAccessLevelAsBorrower,
} from "../api";
import { GUEST_LEVELS, LEVEL_LABEL, LEVEL_SAYS, normLevel } from "../lib/guestLevels.js";

/**
 * "People with access" — the share link's guest list (migration 021).
 * The link only opens for these emails (plus the loan team). The LO manages
 * the whole list; a borrower can add people (a parent, a second email) and
 * remove the ones borrowers added.
 *
 * Each added person has a level (Chris 2026-12-07, lib/guestLevels.js): Full
 * access, View only, or Realtor (the home and the loan, never income, assets,
 * debts or credit). It is picked when they are added and can be changed on
 * their row. Ops applies it: the page only chooses.
 */
const KIND_LABEL = { borrower: "Borrower", coborrower: "Co-Borrower" };

// hideCopy: the Share tab puts the link (and its Copy button) right above.
export default function ShareAccessCard({ T, Card, isBorrower, borrowerId, shareToken, hideCopy = false }) {
  const [list, setList] = useState(null);     // null = loading
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [notice, setNotice] = useState("");
  const [level, setLevel] = useState("full");   // the level for the next person added

  const api = isBorrower
    ? { load: () => fetchShareAccessAsBorrower(shareToken), add: (e, l) => addShareAccessAsBorrower(shareToken, e, l), remove: (e) => removeShareAccessAsBorrower(shareToken, e), setLevel: (e, l) => setShareAccessLevelAsBorrower(shareToken, e, l) }
    : { load: () => fetchShareAccessAsLo(borrowerId), add: (e, l) => addShareAccessAsLo(borrowerId, e, l), remove: (e) => removeShareAccessAsLo(borrowerId, e), setLevel: (e, l) => setShareAccessLevelAsLo(borrowerId, e, l) };
  const ready = isBorrower ? !!shareToken : !!borrowerId;

  const run = useCallback(async (fn) => {
    setBusy(true); setError(""); setNotice("");
    try { const r = await fn(); setList(r.emails || []); return r; }
    catch (e) { setError(e.message || "Something went wrong"); return null; }
    finally { setBusy(false); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isBorrower, borrowerId, shareToken]);

  useEffect(() => {
    if (!ready) return;
    run(api.load);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, borrowerId, shareToken]);

  const add = async () => {
    const email = draft.trim().toLowerCase();
    if (!email) return;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { setError("Enter a valid email"); return; }
    const r = await run(() => api.add(email, level));
    if (!r) return;
    setDraft("");
    // Say what they were really given: the list Ops answered with, not the pick.
    const got = normLevel((r.emails || []).find(x => x.email === email)?.level);
    const as = got === "full" ? "" : ` as ${LEVEL_LABEL[got].toLowerCase()}`;
    // Ops emails new guests the link; `invited` is false when they were
    // already on the list or the send didn't go out.
    setNotice(r.invited ? `Emailed ${email}${as}. They sign in and it opens.` : `${email} can open it now${as} by signing in at blueprint.realstack.app.`);
    setLevel("full");
  };

  const changeLevel = async (email, next) => {
    const r = await run(() => api.setLevel(email, next));
    if (r) setNotice(`${email} is now ${LEVEL_LABEL[normLevel(next)].toLowerCase()}.`);
  };

  const copyLink = async () => {
    if (!shareToken) return;
    try {
      await navigator.clipboard.writeText(`${WEB_ORIGIN}?open=1`);
      setCopied(true); setTimeout(() => setCopied(false), 1800);
    } catch { setError("Couldn't copy. Long-press the address bar to share instead"); }
  };

  if (!ready) return null;

  return (
    <Card>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, marginBottom: 6 }}>
        <div style={{ fontSize: 10.5, fontWeight: 600, letterSpacing: 1.2, textTransform: "uppercase", fontFamily: MONO, color: T.textTertiary }}>People with access</div>
        {shareToken && !hideCopy && (
          <button onClick={copyLink} style={{
            display: "inline-flex", alignItems: "center", gap: 6, padding: "6px 12px", borderRadius: 9999,
            border: `1px solid ${T.blue}30`, background: `${T.blue}12`, color: T.blue,
            fontSize: 12, fontWeight: 600, fontFamily: FONT, cursor: "pointer",
          }}>
            <Icon name={copied ? "check" : "link"} size={13} />{copied ? "Copied" : "Copy sign-in page"}
          </button>
        )}
      </div>
      <div style={{ fontSize: 12.5, color: T.textSecondary, fontFamily: FONT, lineHeight: 1.5, marginBottom: 12 }}>
        {isBorrower
          ? "Only these emails can open your blueprint. Add a partner, a parent or your agent, pick what they can see, and we'll email them. They sign in and it opens."
          : "This Blueprint only opens for these emails (and your team), like a shared Google Sheet. Pick what each person can see. Anyone you add gets an email, signs in, and it opens. Replies come to you."}
      </div>

      {list === null ? (
        <div style={{ fontSize: 13, color: T.textTertiary, fontFamily: FONT, padding: "6px 0 10px" }}>Loading…</div>
      ) : (
        <div style={{ marginBottom: 12 }}>
          {list.length === 0 && (
            <div style={{ fontSize: 13, color: T.textTertiary, fontFamily: FONT, padding: "4px 0 8px" }}>
              {isBorrower
                ? "Only your loan officer's team can open this right now. Add your spouse, a co-borrower or your agent below."
                : "No emails yet. Add the borrower's email on the client record."}
            </div>
          )}
          {list.map(item => (
            <div key={item.email} style={{
              display: "flex", alignItems: "center", gap: 10, padding: "9px 0",
              borderTop: `1px solid ${T.separator}`,
            }}>
              <Icon name="mail" size={14} color={T.textTertiary} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 14, fontWeight: 600, color: T.text, fontFamily: FONT, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{item.email}</div>
                <div style={{ fontSize: 11.5, color: T.textTertiary, fontFamily: FONT }}>
                  {KIND_LABEL[item.kind] || (item.added_by_role === "lo" ? "Added by loan officer"
                    : item.added_by_role === "borrower" ? `Added by ${item.added_by_email || "borrower"}`
                    : "Has opened this blueprint")}
                </div>
              </div>
              {/* The borrower and co-borrower are always full; so is your own row. */}
              {item.kind === "added" && !item.self ? (
                <select aria-label={`Access for ${item.email}`} value={normLevel(item.level)} disabled={busy}
                  onChange={e => changeLevel(item.email, e.target.value)}
                  style={{
                    flexShrink: 0, appearance: "none", WebkitAppearance: "none", borderRadius: 9999, padding: "6px 12px",
                    border: `1px solid ${normLevel(item.level) === "full" ? T.separator : T.blue + "55"}`,
                    background: normLevel(item.level) === "full" ? "transparent" : `${T.blue}12`,
                    color: normLevel(item.level) === "full" ? T.textSecondary : T.blue,
                    fontSize: 12, fontWeight: 600, fontFamily: FONT, cursor: busy ? "wait" : "pointer", textAlign: "center",
                  }}>
                  {GUEST_LEVELS.map(l => <option key={l} value={l}>{LEVEL_LABEL[l]}</option>)}
                </select>
              ) : (
                <span style={{ flexShrink: 0, fontSize: 12, fontWeight: 600, color: T.textTertiary, fontFamily: FONT, padding: "0 4px" }}>{LEVEL_LABEL.full}</span>
              )}
              {item.removable && (
                <button aria-label={`Remove ${item.email}`} title="Remove access" disabled={busy}
                  onClick={() => run(() => api.remove(item.email))}
                  style={{
                    width: 28, height: 28, display: "flex", alignItems: "center", justifyContent: "center",
                    background: "transparent", border: `1px solid ${T.separator}`, borderRadius: 9999,
                    color: T.textSecondary, cursor: busy ? "wait" : "pointer", padding: 0, flexShrink: 0,
                  }}>
                  <Icon name="x" size={13} />
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {/* What the next person gets. One line under the picks says it plainly,
          before anything is shared. */}
      <div role="radiogroup" aria-label="Access for the person you add" style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 6 }}>
        {GUEST_LEVELS.map(l => {
          const on = level === l;
          return (
            <button key={l} type="button" role="radio" aria-checked={on} onClick={() => setLevel(l)} style={{
              padding: "7px 14px", borderRadius: 9999, cursor: "pointer", fontSize: 12.5, fontWeight: 600, fontFamily: FONT,
              border: `1px solid ${on ? T.blue : (T.inputBorder || T.separator)}`,
              background: on ? T.blue : "transparent", color: on ? "#fff" : T.textSecondary,
            }}>{LEVEL_LABEL[l]}</button>
          );
        })}
      </div>
      <div style={{ fontSize: 12, color: T.textSecondary, fontFamily: FONT, lineHeight: 1.5, marginBottom: 10 }}>{LEVEL_SAYS[level]}</div>
      <form onSubmit={e => { e.preventDefault(); add(); }} style={{ display: "flex", gap: 8 }}>
        <input value={draft} onChange={e => { setDraft(e.target.value); setError(""); setNotice(""); }}
          placeholder="name@email.com" inputMode="email" autoComplete="off" aria-label="Email to give access"
          style={{
            flex: 1, minWidth: 0, boxSizing: "border-box", background: T.inputBg || T.card, borderRadius: 9999,
            border: `1px solid ${T.inputBorder || T.separator}`, padding: "10px 14px", color: T.text,
            fontSize: 16, outline: "none", fontFamily: FONT,
          }} />
        <button type="submit" disabled={busy || !draft.trim()} style={{
          display: "inline-flex", alignItems: "center", gap: 6, padding: "10px 16px", borderRadius: 9999,
          border: "none", background: T.cta || T.blue, color: "#fff", fontSize: 14, fontWeight: 700, fontFamily: FONT,
          cursor: busy ? "wait" : "pointer", opacity: (busy || !draft.trim()) ? 0.55 : 1, flexShrink: 0,
        }}>
          <Icon name="plus" size={14} />Add
        </button>
      </form>
      {error && <div style={{ marginTop: 8, fontSize: 12.5, color: T.red, fontFamily: FONT }}>{error}</div>}
      {notice && !error && <div role="status" style={{ marginTop: 8, fontSize: 12.5, color: T.green, fontFamily: FONT, display: "flex", alignItems: "center", gap: 6 }}><Icon name="check" size={13} />{notice}</div>}
    </Card>
  );
}
