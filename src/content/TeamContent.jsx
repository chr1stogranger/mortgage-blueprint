import { FONT, MONO } from "../lib/fonts.js";
import { fmtPhone, livePhone } from "../lib/phone.js";
import { restoreCaret } from "../lib/liveComma.js";
import React, { useState, useEffect, useRef, useCallback } from "react";
import Icon from "../Icon";
import { fetchDealTeam, saveDealTeam, fetchAriveDealTeam, addPartnerToDirectory } from "../api";
import { rosterLoanTeamFills, ariveOriginatorSlots } from "../lib/dealTeamFill.js";


// ─── Role model ──────────────────────────────────────────────────────────────
// One slot per role (the deal_team array is the storage; these define the UI).
// dirType = which Ops Partners contact_type feeds the directory picker;
// 'team' = pick from the team_members roster instead.
const ROLE_DEFS = [
  { key: "lo",               label: "Loan Officer",           section: "loan",   dirType: "team" },
  // A second loan officer on the file: the team LO working under the head LO.
  // Ops must list the role too (collab.js DEAL_TEAM_ROLES) or the save drops it.
  { key: "team_lo",          label: "Team Loan Officer",      section: "loan",   dirType: "team" },
  { key: "loa",              label: "Loan Officer Assistant", section: "loan",   dirType: "team" },
  { key: "processor",        label: "Loan Processor",         section: "loan",   dirType: "team" },
  { key: "buyers_agent",     label: "Buyer's Agent",          section: "agents", dirType: "Real Estate Agent" },
  { key: "buyers_agent_tc",  label: "Transaction Coordinator (Buyer Side)", section: "agents", dirType: "Real Estate Agent" },
  { key: "listing_agent",    label: "Listing Agent",          section: "agents", dirType: "Real Estate Agent", purchaseOnly: true },
  { key: "listing_agent_tc", label: "Transaction Coordinator (Listing Side)", section: "agents", dirType: "Real Estate Agent", purchaseOnly: true },
  { key: "escrow",           label: "Escrow Officer",         section: "closing", dirType: "Escrow Officer" },
  { key: "title",            label: "Title Officer",          section: "closing", dirType: "Escrow Officer" },
  { key: "insurance",        label: "Insurance Agent",        section: "closing", dirType: "Insurance Agent" },
];

const ROLE_LABEL = Object.fromEntries(ROLE_DEFS.map(r => [r.key, r.label]));
ROLE_LABEL.coborrower = "Co-Borrower";
ROLE_LABEL.other = "Other";

// Which directory contact_type a manual add is filed under (write-back to Ops Partners)
const DIR_WRITEBACK = {
  buyers_agent: "Real Estate Agent", buyers_agent_tc: "Real Estate Agent",
  listing_agent: "Real Estate Agent", listing_agent_tc: "Real Estate Agent",
  escrow: "Escrow Officer", title: "Escrow Officer", insurance: "Insurance Agent",
};


// ─── Tap-to-contact pill (tel: / mailto:) ────────────────────────────────────
function ContactPill({ T, icon, href, label }) {
  return (
    <a href={href} onClick={e => e.stopPropagation()} style={{
      display: "inline-flex", alignItems: "center", gap: 6, padding: "8px 14px",
      borderRadius: 9999, background: `${T.blue}14`, border: `1px solid ${T.blue}30`,
      color: T.blue, fontSize: 13, fontWeight: 600, fontFamily: FONT, textDecoration: "none",
    }}>
      <Icon name={icon} size={14} />{label}
    </a>
  );
}

// ─── One filled contact card ─────────────────────────────────────────────────
function ContactCard({ T, entry, roleLabel, onEdit, onRemove, readOnly }) {
  // One compact row (2026-10-31, "make Deal Team fit the screen"): who on the
  // left, call / email / edit / remove as icon buttons on the right.
  const iconBtn = { width: 30, height: 30, display: "inline-flex", alignItems: "center", justifyContent: "center", borderRadius: 9999, flexShrink: 0, padding: 0, cursor: "pointer", textDecoration: "none" };
  return (
    <div style={{
      background: T.card, border: `1px solid ${T.separator}`, borderRadius: 12,
      padding: "10px 12px", marginBottom: 8, display: "flex", alignItems: "center", gap: 10,
    }}>
      <div style={{ minWidth: 0, flex: 1 }}>
        <div style={{ fontSize: 10, fontWeight: 600, letterSpacing: 1.1, textTransform: "uppercase", fontFamily: MONO, color: T.textTertiary, marginBottom: 2, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
          {roleLabel}
        </div>
        <div style={{ fontSize: 14.5, fontWeight: 700, color: T.text, fontFamily: FONT, letterSpacing: "-0.01em", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
          {entry.name || <span style={{ color: T.textTertiary, fontWeight: 500 }}>Name pending</span>}
          {entry.company && <span style={{ fontSize: 12.5, fontWeight: 500, color: T.textSecondary }}> · {entry.company}</span>}
        </div>
      </div>
      <div style={{ display: "flex", gap: 4, flexShrink: 0 }}>
        {entry.phone && (
          <a href={`tel:${String(entry.phone).replace(/[^\d+]/g, "")}`} title={fmtPhone(entry.phone)} aria-label={`Call ${entry.name || roleLabel}`}
            style={{ ...iconBtn, background: `${T.blue}14`, color: T.blue }}><Icon name="phone" size={14} /></a>
        )}
        {entry.email && (
          <a href={`mailto:${entry.email}`} title={entry.email} aria-label={`Email ${entry.name || roleLabel}`}
            style={{ ...iconBtn, background: `${T.blue}14`, color: T.blue }}><Icon name="mail" size={14} /></a>
        )}
        {!readOnly && (<>
          <button onClick={onEdit} aria-label={`Edit ${roleLabel}`} style={{ ...iconBtn, background: "transparent", border: "none", color: T.textTertiary }}>
            <Icon name="edit" size={14} />
          </button>
          <button onClick={onRemove} aria-label={`Remove ${roleLabel}`} style={{ ...iconBtn, background: "transparent", border: "none", color: T.textTertiary }}>
            <Icon name="x" size={14} />
          </button>
        </>)}
      </div>
    </div>
  );
}
function EmptySlot({ T, role, candidates, onPick, onManual }) {
  const [open, setOpen] = useState(false);
  const [manual, setManual] = useState(false);
  const [draft, setDraft] = useState({ name: "", company: "", email: "", phone: "" });
  const inp = (field, placeholder, inputMode) => (
    <input value={draft[field]} placeholder={placeholder} inputMode={inputMode}
      onChange={e => { const r = field === "phone" ? livePhone(e) : null, v = r ? r.text : e.target.value; setDraft(d => ({ ...d, [field]: v })); if (r) restoreCaret(e.target, r.caret); }}
      style={{ width: "100%", boxSizing: "border-box", background: T.inputBg, borderRadius: 10, border: `1px solid ${T.inputBorder}`, padding: "10px 12px", color: T.text, fontSize: 14, outline: "none", fontFamily: FONT, marginBottom: 8 }} />
  );

  if (!open) {
    return (
      <button onClick={() => setOpen(true)} style={{
        display: "flex", alignItems: "center", gap: 8, width: "100%", boxSizing: "border-box",
        background: T.cardGlass || "transparent", border: `1.5px dashed ${T.separator}`, borderRadius: 12,
        padding: "10px 12px", marginBottom: 8, cursor: "pointer", color: T.textSecondary,
        fontSize: 13.5, fontWeight: 500, fontFamily: FONT, textAlign: "left",
      }}>
        <Icon name="plus" size={15} /> Add {ROLE_LABEL[role]}
      </button>
    );
  }

  return (
    <div style={{ background: T.card, border: `1px solid ${T.blue}50`, borderRadius: 14, padding: "14px 16px", marginBottom: 10 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
        <span style={{ fontSize: 13, fontWeight: 700, color: T.text, fontFamily: FONT }}>Add {ROLE_LABEL[role]}</span>
        <button aria-label="Close" onClick={() => { setOpen(false); setManual(false); }} style={{ background: "none", border: "none", cursor: "pointer", color: T.textTertiary, padding: 4 }}>
          <Icon name="x" size={15} />
        </button>
      </div>
      {!manual && candidates.length > 0 && (
        <>
          <select defaultValue="" onChange={e => {
            const c = candidates[Number(e.target.value)];
            if (c) { onPick(c); setOpen(false); }
          }} style={{ width: "100%", background: T.inputBg, borderRadius: 10, border: `1px solid ${T.inputBorder}`, padding: "11px 12px", color: T.text, fontSize: 14, fontWeight: 500, outline: "none", cursor: "pointer", fontFamily: FONT, WebkitAppearance: "none", marginBottom: 8 }}>
            <option value="" disabled>Choose from your contacts…</option>
            {candidates.map((c, i) => (
              <option key={i} value={i}>{c.name}{c.company ? ` (${c.company})` : ""}</option>
            ))}
          </select>
          <button onClick={() => setManual(true)} style={{ background: "none", border: "none", color: T.blue, fontSize: 13, fontWeight: 600, cursor: "pointer", fontFamily: FONT, padding: 0 }}>
            + Enter details manually instead
          </button>
        </>
      )}
      {(manual || candidates.length === 0) && (
        <>
          {inp("name", "Full name")}
          {DIR_WRITEBACK[role] && inp("company", "Company")}
          {inp("email", "Email", "email")}
          {inp("phone", "Phone", "tel")}
          <button disabled={!draft.name.trim() && !draft.email.trim()} onClick={() => { onManual(draft); setOpen(false); setManual(false); setDraft({ name: "", company: "", email: "", phone: "" }); }}
            style={{ width: "100%", padding: "11px 0", borderRadius: 9999, border: "none", background: T.cta || T.blue, color: "#fff", fontSize: 14, fontWeight: 700, fontFamily: FONT, cursor: "pointer", opacity: (!draft.name.trim() && !draft.email.trim()) ? 0.5 : 1 }}>
            Add to team
          </button>
        </>
      )}
    </div>
  );
}

// Says, on the roster, who can open the file. Only the borrower and the
// co-borrower get in from here; everyone else is added under Share, People
// with access (LLM council 2026-11-23: keep "who do I call" and "who can open
// this" as two screens that agree with each other).
function CanOpen({ T }) {
  return (
    <div style={{ display: "inline-flex", alignItems: "center", gap: 6, marginTop: 10, fontSize: 12, fontWeight: 600, color: T.textSecondary, fontFamily: FONT }}>
      <Icon name="eye" size={13} color={T.green} />
      Can open this Blueprint
    </div>
  );
}

// ─── Main tab ────────────────────────────────────────────────────────────────
export default function TeamContent({
  T, isDesktop, isBorrower, isCloud, isRefi, activeBorrower, borrowerMode, auth,
  Hero, Card, Sec, Note, TextInp, onRenameClient, onUpdateClientContact,
}) {
  const borrowerId = isBorrower ? borrowerMode?.borrower?.id : activeBorrower?.id;

  const [team, setTeam] = useState(() =>
    isBorrower ? (borrowerMode?.borrower?.deal_team || []) : []
  );
  const [coEmail, setCoEmail] = useState("");
  const [directory, setDirectory] = useState({ partners: [], team: [] });
  const [loading, setLoading] = useState(!isBorrower);
  const [saveState, setSaveState] = useState("");        // '', 'saving', 'saved', 'error'
  const [ariveState, setAriveState] = useState("");      // '', 'loading', 'done', 'none', 'error'
  const [ariveMsg, setAriveMsg] = useState("");
  const [editingRole, setEditingRole] = useState(null);
  const [editingName, setEditingName] = useState(false);   // inline-edit the client's name
  const [nameDraft, setNameDraft] = useState("");
  // The client's own email and phone (Chris 2026-12-03): typed here, saved to
  // the client when the box is left. Drafts follow the open client.
  const [contactDraft, setContactDraft] = useState({ email: "", phone: "" });
  const [contactMsg, setContactMsg] = useState("");
  useEffect(() => {
    setContactDraft({ email: activeBorrower?.email || "", phone: activeBorrower?.phone ? fmtPhone(activeBorrower.phone) : "" });
    setContactMsg("");
  }, [activeBorrower?.id, activeBorrower?.email, activeBorrower?.phone]);
  const saveContact = async (field) => {
    if (!onUpdateClientContact) return;
    // The phone box shows the number formatted: same digits, nothing to save.
    const digits = (v) => String(v || "").replace(/\D/g, "");
    if (field === "phone" && digits(contactDraft.phone) === digits(activeBorrower?.phone)) return;
    const msg = await onUpdateClientContact({ [field]: contactDraft[field] });
    setContactMsg(msg || "");
  };
  const saveTimer = useRef(null);
  const loadedRef = useRef(false);

  const getEntry = (role) => team.find(e => e.role === role) || null;

  // ── Load roster + directory (LO mode) ──
  useEffect(() => {
    if (isBorrower || !borrowerId) { setLoading(false); return; }
    let cancelled = false;
    setLoading(true);
    loadedRef.current = false;
    fetchDealTeam(borrowerId, true)
      .then(data => {
        if (cancelled) return;
        let t = Array.isArray(data.deal_team) ? data.deal_team : [];
        const dirTeam = data.directory?.team || [];
        // Auto-fill the loan team from the roster on open: the signed-in LO
        // plus the team LO, LOA and processor the roster links to them (rules
        // in lib/dealTeamFill.js). Empty slots only, marked source 'team'.
        const fills = rosterLoanTeamFills(t, dirTeam, auth?.user?.email);
        if (fills.length) t = [...t, ...fills];
        setTeam(t);
        setCoEmail(data.coborrower_email || "");
        setDirectory({ partners: data.directory?.partners || [], team: dirTeam });
        loadedRef.current = true;
        // Persist roster auto-fills right away so Ops + borrower view see them
        if (fills.length) queueSave(t, data.coborrower_email || "");
      })
      .catch(() => { if (!cancelled) setSaveState("error"); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [borrowerId, isBorrower]);

  // ── Debounced save (LO mode) ──
  const queueSave = useCallback((nextTeam, nextCoEmail) => {
    if (isBorrower || !borrowerId) return;
    setSaveState("saving");
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      saveDealTeam(borrowerId, nextTeam, nextCoEmail)
        .then(() => {
          setSaveState("saved");
          // The Assets Owner menu names the co-borrower from here.
          try { window.dispatchEvent(new CustomEvent("bp-deal-team", { detail: { borrowerId, team: nextTeam } })); } catch { /* old browser */ }
        })
        .catch(() => setSaveState("error"));
    }, 700);
  }, [isBorrower, borrowerId]);
  useEffect(() => () => { if (saveTimer.current) clearTimeout(saveTimer.current); }, []);

  const updateTeam = (updater) => {
    setTeam(prev => {
      const next = updater(prev);
      queueSave(next, coEmail);
      return next;
    });
  };

  const setRoleEntry = (role, data, source = "manual") => {
    updateTeam(prev => {
      const rest = prev.filter(e => e.role !== role);
      return [...rest, { role, name: data.name || "", email: data.email || "", phone: data.phone || "", company: data.company || "", source }];
    });
  };

  const removeRole = (role) => updateTeam(prev => prev.filter(e => e.role !== role));

  const handleManualAdd = (role, draft) => {
    setRoleEntry(role, draft, "manual");
    // Write back to the shared Ops Partners directory (deduped server-side)
    if (DIR_WRITEBACK[role] && (draft.name || "").trim()) {
      addPartnerToDirectory({
        name: draft.name.trim(), company: (draft.company || "").trim(),
        email: (draft.email || "").trim(), phone: (draft.phone || "").trim(),
        contact_type: DIR_WRITEBACK[role],
      }).catch(() => {});
    }
  };

  // ── Arive auto-fill (fills empty slots only) ──
  const runAriveFill = async () => {
    const email = activeBorrower?.email;
    if (!email) { setAriveState("error"); setAriveMsg("This client has no email on file. Add one first."); return; }
    setAriveState("loading"); setAriveMsg("");
    try {
      const data = await fetchAriveDealTeam(email);
      if (!data.found || !data.suggestions) {
        setAriveState("none"); setAriveMsg("No Arive loan matches this client's email yet.");
        return;
      }
      const s = data.suggestions;
      // Compute the merged roster OUTSIDE setState so the fill count and the
      // co-borrower email sync are exact (no double-run updater surprises).
      const next = [...team];
      let filled = 0;
      const has = (role) => next.some(e => e.role === role);
      const put = (role, c) => {
        if (!c || !(c.name || c.email) || has(role)) return;
        next.push({ role, name: c.name || "", email: c.email || "", phone: c.phone || "", company: c.company || "", source: "arive" });
        filled++;
      };
      put("coborrower", s.coborrower);
      put("buyers_agent", s.buyers_agent);
      put("buyers_agent_tc", s.buyers_agent_tc);
      put("listing_agent", s.listing_agent);
      put("listing_agent_tc", s.listing_agent_tc);
      put("escrow", s.escrow);
      put("insurance", s.insurance);
      // Loan team: resolve LO/processor names against the roster for emails/phones
      const roster = directory.team || [];
      const resolve = (c) => {
        if (!c) return c;
        const m = roster.find(x => (x.email && c.email && x.email.toLowerCase() === c.email.toLowerCase())
          || (x.name && c.name && x.name.toLowerCase() === c.name.toLowerCase()));
        return m ? { ...c, email: c.email || m.email, phone: c.phone || m.phone || "" } : c;
      };
      // A file a team LO originated: they go in Team Loan Officer, and the LO
      // they work under in Loan Officer.
      for (const slot of ariveOriginatorSlots(s.lo, roster)) put(slot.role, slot.contact);
      put("processor", resolve(s.processor));

      const nextCoEmail = (!coEmail && s.coborrower?.email) ? s.coborrower.email : coEmail;
      if (nextCoEmail !== coEmail) setCoEmail(nextCoEmail);
      setTeam(next);
      if (filled > 0 || nextCoEmail !== coEmail) queueSave(next, nextCoEmail);
      setAriveState("done");
      setAriveMsg(filled > 0
        ? `Filled ${filled} contact${filled === 1 ? "" : "s"} from Arive${data.loan?.lender ? ` (${data.loan.lender} file)` : ""}.`
        : "Arive loan found, but every slot is already filled. Nothing overwritten.");
    } catch {
      setAriveState("error"); setAriveMsg("Couldn't reach Arive: try again in a minute.");
    }
  };

  // ── Directory candidates per role ──
  const candidatesFor = (role) => {
    const def = ROLE_DEFS.find(r => r.key === role);
    if (!def) return [];
    if (def.dirType === "team") {
      // Team LOs lead the Team Loan Officer list; any LO can be the second one.
      const want = role === "lo" ? ["admin", "lo", "team_lo"] : role === "team_lo" ? ["team_lo", "lo", "admin"] : [role];
      return (directory.team || [])
        .filter(m => want.includes(m.role))
        .sort((x, y) => want.indexOf(x.role) - want.indexOf(y.role))
        .map(m => ({ name: m.name, email: m.email, phone: m.phone || "", company: "" }));
    }
    return (directory.partners || [])
      .filter(p => (p.contact_type || "Real Estate Agent") === def.dirType)
      .map(p => ({ name: p.name || "", email: p.email || "", phone: p.phone || "", company: p.company || "" }));
  };

  // ── Role slot renderer (LO mode) ──
  const renderSlot = (role) => {
    const entry = getEntry(role);
    if (editingRole === role && entry) {
      return (
        <EditCard key={role} T={T} role={role} entry={entry}
          onSave={(draft) => { setRoleEntry(role, draft, entry.source || "manual"); setEditingRole(null); }}
          onCancel={() => setEditingRole(null)} />
      );
    }
    if (entry) {
      return (
        <ContactCard key={role} T={T} entry={entry} roleLabel={ROLE_LABEL[role]}
          onEdit={() => setEditingRole(role)} onRemove={() => removeRole(role)} />
      );
    }
    return (
      <EmptySlot key={role} T={T} role={role} candidates={candidatesFor(role)}
        onPick={(c) => setRoleEntry(role, c, "directory")}
        onManual={(draft) => handleManualAdd(role, draft)} />
    );
  };

  // ════════ BORROWER MODE — read-only "here's your team" ════════
  if (isBorrower) {
    const order = ["lo", "team_lo", "loa", "processor", "buyers_agent", "buyers_agent_tc", "listing_agent", "listing_agent_tc", "escrow", "title", "insurance", "other"];
    const visible = order.map(r => ({ role: r, entry: getEntry(r) })).filter(x => x.entry);
    return (
      <div style={{ maxWidth: 1240, margin: "0 auto", paddingTop: 10 }}>
        <Hero value="Your Deal Team" label="The people working on your home loan. One tap to reach any of them" />
        {visible.length === 0 ? (
          <Card>
            <div style={{ textAlign: "center", padding: "24px 8px", color: T.textSecondary, fontFamily: FONT, fontSize: 14, lineHeight: 1.6 }}>
              <Icon name="users" size={28} />
              <div style={{ marginTop: 10 }}>Your loan officer is putting your deal team together.<br />Check back soon!</div>
            </div>
          </Card>
        ) : (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(300px, 1fr))", columnGap: 12 }}>
            {visible.map(({ role, entry }) => (
              <ContactCard key={role} T={T} entry={entry} roleLabel={ROLE_LABEL[role]} readOnly />
            ))}
          </div>
        )}
      </div>
    );
  }

  // ════════ LO MODE ════════
  if (!isCloud || !borrowerId) {
    return (
      <div style={{ maxWidth: 640, margin: "0 auto", paddingTop: 10 }}>
        <Hero value="Deal Team" label="Who's working this deal. Borrowers, agents, escrow, title, insurance" />
        <Note label="Deal team · cloud clients">Open a cloud client (sign in and pick a client) to build their deal team.</Note>
      </div>
    );
  }

  const statusText = saveState === "saving" ? "Saving…" : saveState === "saved" ? "Saved" : saveState === "error" ? "Save failed: retrying on next change" : "";

  return (
    <div style={{ maxWidth: 1240, margin: "0 auto", paddingTop: 10 }}>
      <Hero value="Deal Team" label={`Everyone working ${activeBorrower?.name ? `${activeBorrower.name}'s` : "this"} deal: shared with Ops and visible in the client's blueprint`} />

      {/* Arive auto-fill + save status row */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, marginBottom: 14, flexWrap: "wrap" }}>
        <button onClick={runAriveFill} disabled={ariveState === "loading"} className={T.onColor ? "bp-rainbow-pill" : undefined} style={{
          display: "inline-flex", alignItems: "center", gap: 7, padding: "10px 18px",
          borderRadius: 9999, cursor: ariveState === "loading" ? "wait" : "pointer",
          // On a colored background the blue pill sank into the page: Ops' ink
          // rainbow pill instead (Chris 2026-11-18).
          ...(T.onColor ? {} : { border: "none", background: "linear-gradient(135deg, #3B6BF5, #2B4FCE)", color: "#fff", boxShadow: "0 0 20px rgba(59,107,245,0.25)" }),
          fontSize: 13.5, fontWeight: 700, fontFamily: FONT, opacity: ariveState === "loading" ? 0.7 : 1,
        }}>
          <Icon name="zap" size={14} />{ariveState === "loading" ? "Checking Arive…" : "Auto-fill from Arive"}
        </button>
        {statusText && (
          <span style={{ fontSize: 12, fontFamily: FONT, color: saveState === "error" ? T.red : T.textTertiary }}>{statusText}</span>
        )}
      </div>
      {ariveMsg && (
        <Note label="Arive" color={ariveState === "error" || ariveState === "none" ? T.orange : T.green}>{ariveMsg}</Note>
      )}

      {loading ? (
        <Card><div style={{ textAlign: "center", padding: 20, color: T.textSecondary, fontFamily: FONT, fontSize: 14 }}>Loading deal team…</div></Card>
      ) : (
        <>
          {/* Three columns when there's room, one on phones (2026-10-31: the
              640px single column left most of the panel empty and ran five
              screens tall). Who can open the share link moved to the Share
              tab, next to the link itself. */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", columnGap: 18, alignItems: "start" }}>
          <div>
          {/* ── Borrowers ── */}
          <Sec title="Borrowers">
            <Card>
              <div style={{ fontSize: 10.5, fontWeight: 600, letterSpacing: 1.2, textTransform: "uppercase", fontFamily: MONO, color: T.textTertiary, marginBottom: 4 }}>Borrower</div>
              {editingName ? (
                <input
                  value={nameDraft}
                  autoFocus
                  onChange={e => setNameDraft(e.target.value)}
                  onKeyDown={e => {
                    if (e.key === "Enter") { const v = nameDraft.trim(); if (v && v !== activeBorrower?.name && onRenameClient) onRenameClient(v); setEditingName(false); }
                    if (e.key === "Escape") setEditingName(false);
                  }}
                  onBlur={() => { const v = nameDraft.trim(); if (v && v !== activeBorrower?.name && onRenameClient) onRenameClient(v); setEditingName(false); }}
                  style={{ width: "100%", maxWidth: 320, boxSizing: "border-box", background: T.inputBg || T.card, border: `1px solid ${T.blue}`, borderRadius: 8, padding: "6px 10px", fontSize: 16, fontWeight: 700, color: T.text, fontFamily: FONT, outline: "none" }}
                />
              ) : (
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <div style={{ fontSize: 16, fontWeight: 700, color: T.text, fontFamily: FONT }}>{activeBorrower?.name || "—"}</div>
                  {onRenameClient && !isBorrower && activeBorrower?.id && (
                    <button aria-label="Rename client"
                      onClick={() => { setNameDraft(activeBorrower?.name || ""); setEditingName(true); }}
                      title="Rename client"
                      style={{ width: 26, height: 26, display: "flex", alignItems: "center", justifyContent: "center", background: `${T.blue}12`, border: `1px solid ${T.blue}30`, borderRadius: 8, cursor: "pointer", color: T.blue, flexShrink: 0, padding: 0 }}
                    >
                      <Icon name="edit" size={14} color={T.blue} />
                    </button>
                  )}
                </div>
              )}
              {onUpdateClientContact && isCloud && activeBorrower?.id ? (
                <div style={{ marginTop: 10 }}>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", columnGap: 10 }}>
                    <div onBlur={() => saveContact("email")} onKeyDown={e => { if (e.key === "Enter") e.target.blur?.(); }}>
                      <TextInp label="Email" value={contactDraft.email} placeholder="name@email.com" inputMode="email"
                        onChange={v => { setContactMsg(""); setContactDraft(d => ({ ...d, email: v })); }} sm />
                    </div>
                    <div onBlur={() => saveContact("phone")} onKeyDown={e => { if (e.key === "Enter") e.target.blur?.(); }}>
                      <TextInp label="Phone" value={contactDraft.phone} placeholder="(555) 555-5555" inputMode="tel" phone
                        onChange={v => setContactDraft(d => ({ ...d, phone: v }))} sm />
                    </div>
                  </div>
                  {contactMsg && <div role="alert" style={{ fontSize: 12, color: T.red, fontFamily: FONT, marginTop: 2 }}>{contactMsg}</div>}
                  {!activeBorrower?.email && !contactMsg && (
                    <div style={{ fontSize: 12, color: T.textTertiary, fontFamily: FONT, marginTop: 2, lineHeight: 1.5 }}>
                      Add their email so they can sign in and open this Blueprint.
                    </div>
                  )}
                </div>
              ) : (activeBorrower?.phone || activeBorrower?.email) && (
                <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 10 }}>
                  {activeBorrower?.phone && <ContactPill T={T} icon="phone" href={`tel:${String(activeBorrower.phone).replace(/[^\d+]/g, "")}`} label={fmtPhone(activeBorrower.phone)} />}
                  {activeBorrower?.email && <ContactPill T={T} icon="mail" href={`mailto:${activeBorrower.email}`} label={activeBorrower.email} />}
                </div>
              )}
              {activeBorrower?.email && <div><CanOpen T={T} /></div>}
            </Card>
            <Card>
              <div style={{ fontSize: 10.5, fontWeight: 600, letterSpacing: 1.2, textTransform: "uppercase", fontFamily: MONO, color: T.textTertiary, marginBottom: 8 }}>Co-Borrower</div>
              <TextInp label="Name" value={getEntry("coborrower")?.name || ""} placeholder="Co-borrower's full name"
                onChange={v => setRoleEntry("coborrower", { ...(getEntry("coborrower") || {}), name: v }, getEntry("coborrower")?.source || "manual")} sm />
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", columnGap: 10 }}>
              <TextInp label="Email" value={coEmail || getEntry("coborrower")?.email || ""} placeholder="name@email.com" inputMode="email"
                onChange={v => {
                  setCoEmail(v);
                  const cur = getEntry("coborrower") || {};
                  setTeam(prev => {
                    const rest = prev.filter(e => e.role !== "coborrower");
                    const next = [...rest, { role: "coborrower", name: cur.name || "", email: v, phone: cur.phone || "", company: "", source: cur.source || "manual" }];
                    queueSave(next, v); // pass the NEW email — updateTeam would close over the old one
                    return next;
                  });
                }} sm />
              <TextInp label="Phone" value={fmtPhone(getEntry("coborrower")?.phone)} placeholder="(555) 555-5555" inputMode="tel" phone
                onChange={v => setRoleEntry("coborrower", { ...(getEntry("coborrower") || {}), phone: v }, getEntry("coborrower")?.source || "manual")} sm />
              </div>
              {/\S+@\S+\.\S+/.test(coEmail || getEntry("coborrower")?.email || "") && <div><CanOpen T={T} /></div>}
              <div style={{ fontSize: 12, color: T.textTertiary, fontFamily: FONT, marginTop: 6, lineHeight: 1.5 }}>
                Their email links their sign-in to this blueprint, so they co-edit the same file. Anyone else is added under Share, People with access.
              </div>
            </Card>
          </Sec>
          </div>

          <div>
          {/* ── Loan Team ── */}
          <Sec title="Loan Team">
            {["lo", "team_lo", "loa", "processor"].map(renderSlot)}
          </Sec>

          {/* ── Escrow / Title / Insurance ── */}
          <Sec title="Escrow, Title & Insurance">
            {["escrow", "title", "insurance"].map(renderSlot)}
          </Sec>
          </div>

          {/* ── Agents (purchase) ── */}
          {!isRefi && (
            <div>
            <Sec title="Real Estate Agents">
              {["buyers_agent", "buyers_agent_tc", "listing_agent", "listing_agent_tc"].map(renderSlot)}
            </Sec>
            </div>
          )}
          </div>
        </>
      )}
    </div>
  );
}

// ─── Inline edit card ────────────────────────────────────────────────────────
function EditCard({ T, role, entry, onSave, onCancel }) {
  const [draft, setDraft] = useState({ name: entry.name || "", company: entry.company || "", email: entry.email || "", phone: fmtPhone(entry.phone) });
  const inp = (field, placeholder, inputMode) => (
    <input value={draft[field]} placeholder={placeholder} inputMode={inputMode}
      onChange={e => { const r = field === "phone" ? livePhone(e) : null, v = r ? r.text : e.target.value; setDraft(d => ({ ...d, [field]: v })); if (r) restoreCaret(e.target, r.caret); }}
      style={{ width: "100%", boxSizing: "border-box", background: T.inputBg, borderRadius: 10, border: `1px solid ${T.inputBorder}`, padding: "10px 12px", color: T.text, fontSize: 14, outline: "none", fontFamily: FONT, marginBottom: 8 }} />
  );
  return (
    <div style={{ background: T.card, border: `1px solid ${T.blue}50`, borderRadius: 14, padding: "14px 16px", marginBottom: 10 }}>
      <div style={{ fontSize: 13, fontWeight: 700, color: T.text, fontFamily: FONT, marginBottom: 10 }}>Edit {ROLE_LABEL[role]}</div>
      {inp("name", "Full name")}
      {inp("company", "Company")}
      {inp("email", "Email", "email")}
      {inp("phone", "Phone", "tel")}
      <div style={{ display: "flex", gap: 8 }}>
        <button onClick={() => onSave(draft)} style={{ flex: 1, padding: "10px 0", borderRadius: 9999, border: "none", background: T.cta || T.blue, color: "#fff", fontSize: 14, fontWeight: 700, fontFamily: FONT, cursor: "pointer" }}>Save</button>
        <button onClick={onCancel} style={{ flex: 1, padding: "10px 0", borderRadius: 9999, border: `1px solid ${T.separator}`, background: "transparent", color: T.textSecondary, fontSize: 14, fontWeight: 600, fontFamily: FONT, cursor: "pointer" }}>Cancel</button>
      </div>
    </div>
  );
}
