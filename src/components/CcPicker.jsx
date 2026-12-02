// src/components/CcPicker.jsx
//
// The CC row of an email sent to a client from Blueprint: the client's loan
// team and the LO's "always CC" addresses as chips (ticked by default), a box
// to add anyone else, and "Save as my default". Rules in lib/emailCc.js.
// Reports the ticked addresses through onChange.
import React, { useEffect, useMemo, useState } from "react";
import { FONT, MONO } from "../lib/fonts.js";
import Icon from "../Icon.jsx";
import { fetchDealTeam } from "../api";
import { EMAIL_RE, ccChips, loadCcDefaults, loanTeamCc, saveCcDefaults } from "../lib/emailCc.js";

const low = (v) => String(v || "").trim().toLowerCase();
const sameSet = (a, b) => a.length === b.length && a.every((x) => b.includes(x));

export default function CcPicker({
  T,
  borrowerId,        // loads the client's Deal Team + the Ops roster
  authEmail,         // the signed-in LO
  exclude = [],      // never CC'd: the To line and the sender's own address
  extra = [],        // optional extra chips, off by default: [{ email, name, label }]
  onChange,          // (emails[]) => void
}) {
  const [defaults, setDefaults] = useState(loadCcDefaults);
  const [raw, setRaw] = useState(null);      // { deal_team, roster } once loaded
  const [added, setAdded] = useState([]);     // typed in for this send
  const [touched, setTouched] = useState({}); // email → true/false once the LO clicks a chip
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const excludeKey = exclude.map(low).filter(Boolean).join("|");
  const skip = useMemo(() => (excludeKey ? excludeKey.split("|") : []), [excludeKey]);

  useEffect(() => {
    if (!borrowerId) return undefined;
    let live = true;
    fetchDealTeam(borrowerId, true)
      .then((d) => { if (live) setRaw({ deal_team: d?.deal_team, roster: d?.directory?.team }); })
      .catch(() => { /* no team chips; saved addresses still show */ });
    return () => { live = false; };
  }, [borrowerId]);
  const team = useMemo(() => (raw ? loanTeamCc(raw.deal_team, raw.roster, authEmail, skip) : []), [raw, authEmail, skip]);

  const { chips, on } = useMemo(() => {
    const base = ccChips(team, defaults, skip);
    const seen = new Set(base.chips.map((c) => c.email));
    const more = [];
    for (const email of added) {
      if (seen.has(email) || skip.includes(email)) continue;
      seen.add(email);
      more.push({ email, name: "", label: "Added for this email", kind: "added", startOn: true });
    }
    for (const x of extra) {
      const email = low(x?.email);
      if (!EMAIL_RE.test(email) || seen.has(email) || skip.includes(email)) continue;
      seen.add(email);
      more.push({ email, name: x.name || "", label: x.label || "", kind: "extra", startOn: false });
    }
    const all = [...base.chips, ...more];
    const start = new Set([...base.on, ...more.filter((c) => c.startOn).map((c) => c.email)]);
    return { chips: all, on: all.map((c) => c.email).filter((e) => (e in touched ? touched[e] : start.has(e))) };
  }, [team, defaults, skip, added, extra, touched]);

  const onKey = on.join(",");
  useEffect(() => { onChange?.(on); }, [onKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const toggle = (email) => { setNote(""); setTouched((t) => ({ ...t, [email]: !on.includes(email) })); };

  const add = () => {
    const email = low(draft);
    if (!email) return;
    if (!EMAIL_RE.test(email)) { setError("Enter a valid email"); return; }
    if (skip.includes(email)) { setError("They're already on this email"); return; }
    setAdded((a) => (a.includes(email) ? a : [...a, email]));
    setTouched((t) => ({ ...t, [email]: true }));
    setDraft(""); setError(""); setNote("");
  };

  // What saving would store: every ticked address that is not a teammate is
  // "always CC"; every unticked teammate is switched off by default.
  // A one-off extra (the client's realtor) is never saved.
  const teamEmails = chips.filter((c) => c.kind === "team").map((c) => c.email);
  const extraEmails = chips.filter((c) => c.kind === "extra").map((c) => c.email);
  const nextAlways = on.filter((e) => !teamEmails.includes(e) && !extraEmails.includes(e));
  const nextOff = [...new Set([...defaults.off.filter((e) => !teamEmails.includes(e)), ...teamEmails.filter((e) => !on.includes(e))])];
  const dirty = !sameSet(nextAlways, defaults.always) || !sameSet(nextOff, defaults.off);
  const saveDefault = () => {
    setDefaults(saveCcDefaults({ always: nextAlways, off: nextOff }));
    setAdded([]);
    setTouched((t) => Object.fromEntries(Object.entries(t).filter(([e]) => extraEmails.includes(e))));
    setNote("Saved as your default CC on this device");
  };

  // One person can sit on the team under two addresses (two roles, two
  // emails): show the address then, so the two chips can be told apart.
  const nameCount = {};
  for (const c of chips) if (c.name) nameCount[low(c.name)] = (nameCount[low(c.name)] || 0) + 1;
  const chipText = (c) => (!c.name ? c.email : nameCount[low(c.name)] > 1 ? `${c.name} · ${c.email}` : c.name);

  const label = { display: "block", fontFamily: MONO, fontSize: 10, fontWeight: 600, letterSpacing: "0.12em", textTransform: "uppercase", color: T.textTertiary, marginBottom: 6 };
  const chip = (isOn) => ({
    display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12.5, fontFamily: FONT, fontWeight: 600,
    cursor: "pointer", borderRadius: 9999, padding: "6px 12px", maxWidth: "100%",
    color: isOn ? T.blue : T.textTertiary,
    background: isOn ? `${T.blue}14` : "transparent",
    border: `1px ${isOn ? "solid" : "dashed"} ${isOn ? `${T.blue}50` : T.separator}`,
  });
  const quiet = { background: "none", border: "none", padding: 0, color: T.blue, fontSize: 12.5, fontWeight: 600, fontFamily: FONT, cursor: "pointer" };

  return (
    <div>
      <span style={label}>CC</span>
      {chips.length > 0 && (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 8 }}>
          {chips.map((c) => {
            const isOn = on.includes(c.email);
            return (
              <button key={c.email} type="button" aria-pressed={isOn} onClick={() => toggle(c.email)}
                title={[c.label, c.name ? c.email : ""].filter(Boolean).join(" · ")} style={chip(isOn)}>
                <Icon name={isOn ? "check" : "plus"} size={12} />
                <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{chipText(c)}</span>
              </button>
            );
          })}
        </div>
      )}
      <form onSubmit={(e) => { e.preventDefault(); add(); }} style={{ display: "flex", gap: 8 }}>
        <input value={draft} onChange={(e) => { setDraft(e.target.value); setError(""); }}
          placeholder="Add an email to CC" inputMode="email" autoCapitalize="none" autoComplete="off" aria-label="Add an email to CC"
          style={{ flex: 1, minWidth: 0, boxSizing: "border-box", background: T.inputBg, borderRadius: 9999, border: `1px solid ${T.inputBorder}`, padding: "8px 14px", color: T.text, fontSize: 16, outline: "none", fontFamily: FONT }} />
        <button type="submit" disabled={!draft.trim()}
          style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "8px 14px", borderRadius: 9999, border: `1px solid ${T.separator}`, background: "transparent", color: T.textSecondary, fontSize: 13, fontWeight: 600, fontFamily: FONT, cursor: draft.trim() ? "pointer" : "default", opacity: draft.trim() ? 1 : 0.55, flexShrink: 0 }}>
          <Icon name="plus" size={13} />Add
        </button>
      </form>
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "4px 14px", marginTop: 8, minHeight: 18 }}>
        {error && <span role="alert" style={{ fontSize: 12.5, color: T.red, fontFamily: FONT }}>{error}</span>}
        {dirty && !error && <button type="button" onClick={saveDefault} style={quiet}>Save as my default CC</button>}
        {note && !dirty && !error && <span role="status" style={{ fontSize: 12.5, color: T.green, fontFamily: FONT, display: "inline-flex", alignItems: "center", gap: 5 }}><Icon name="check" size={12} />{note}</span>}
        {!dirty && !note && !error && (
          <span style={{ fontSize: 12, color: T.textTertiary, fontFamily: FONT, lineHeight: 1.5 }}>
            {chips.length ? "Ticked people are copied. Click one to leave them off this email." : "Nobody is copied. Add your team here and save it as your default."}
          </span>
        )}
      </div>
    </div>
  );
}
