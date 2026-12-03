// ─── Changes — what the borrower side changed (loan team only) ──────────────
// Chris 2026-12-03: "an audit/history that only the loan officers can see of
// what the borrowers have changed. When they changed it. All the details
// there", and the loan officer's team. Every save made through the client's
// share link is logged by Ops (collab?resource=sync → scenario_changes) with
// the verified sign-in email and each field's old and new value. This tab
// reads it for the whole client across all their scenarios
// (collab?resource=client-changes, team roster + workspace checked by Ops).
//
// Never for borrowers: MortgageBlueprint lists the tab only for a signed-in
// loan officer (isCloud && !isBorrower), the render re-checks it, a follower
// is never pulled onto it, and the table has no borrower read in Supabase
// (migration 029).
import { useCallback, useEffect, useMemo, useState } from "react";
import { FONT, MONO } from "../lib/fonts.js";
import Icon from "../Icon";
import { fetchClientChanges } from "../api";
import { describeChange, groupSessions } from "../lib/changeLog.js";

const dayKey = (iso) => { const d = new Date(iso); return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`; };
const dayLabel = (iso) => {
  const d = new Date(iso), now = new Date();
  const y = new Date(now); y.setDate(now.getDate() - 1);
  if (dayKey(iso) === dayKey(now.toISOString())) return "Today";
  if (dayKey(iso) === dayKey(y.toISOString())) return "Yesterday";
  return d.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", ...(d.getFullYear() === now.getFullYear() ? {} : { year: "numeric" }) });
};
const clock = (iso) => new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
const fullStamp = (iso) => new Date(iso).toLocaleString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit", second: "2-digit", timeZoneName: "short" });

export default function ChangesTab({ T, isDesktop, borrowerId, clientName, Sec, Note }) {
  const [rows, setRows] = useState(null);   // null = loading
  const [error, setError] = useState("");
  const [scenario, setScenario] = useState("all");
  const [person, setPerson] = useState("all");

  const load = useCallback(async () => {
    if (!borrowerId) return;
    setError("");
    try {
      const data = await fetchClientChanges(borrowerId);
      setRows(Array.isArray(data?.changes) ? data.changes : []);
    } catch (e) {
      setError(e?.message || "Could not load the change log");
      setRows(r => r || []);
    }
  }, [borrowerId]);
  useEffect(() => { setRows(null); setScenario("all"); setPerson("all"); load(); }, [load]);

  const described = useMemo(() => (rows || []).map(describeChange).filter(Boolean), [rows]);
  const scenarios = useMemo(() => {
    const m = new Map();
    for (const r of described) m.set(r.scenario_id, r.scenario_name);
    return [...m];
  }, [described]);
  const people = useMemo(() => {
    const m = new Map();
    for (const r of described) { const k = r.changed_by_email || r.changed_by_name || "unknown"; if (!m.has(k)) m.set(k, r.changed_by_name || r.changed_by_email || "Unknown"); }
    return [...m];
  }, [described]);
  const shown = described.filter(r => (scenario === "all" || r.scenario_id === scenario)
    && (person === "all" || (r.changed_by_email || r.changed_by_name || "unknown") === person));
  const sessions = useMemo(() => groupSessions(shown), [shown]);   // eslint-disable-line react-hooks/exhaustive-deps

  const card = { background: T.card, border: `1px solid ${T.cardBorder}`, borderRadius: 16, boxShadow: T.cardShadow };
  const micro = { fontFamily: MONO, fontSize: 10.5, letterSpacing: "0.12em", textTransform: "uppercase", color: T.textTertiary };
  const pill = (on) => ({ padding: "7px 14px", borderRadius: 9999, border: `1px solid ${on ? T.blue : T.inputBorder}`, background: on ? T.blue : T.pillBg, color: on ? "#fff" : T.text, fontSize: 13, fontWeight: 600, fontFamily: FONT, cursor: "pointer", whiteSpace: "nowrap" });
  const select = { padding: "7px 12px", borderRadius: 9999, border: `1px solid ${T.inputBorder}`, background: T.inputBg || T.card, color: T.text, fontSize: 13, fontWeight: 600, fontFamily: FONT, maxWidth: 260 };

  let lastDay = "";
  return (
    <div data-changes-tab style={{ maxWidth: 1080, margin: "0 auto", fontFamily: FONT }}>
      <Sec title={clientName ? `Changes by ${clientName}'s side` : "Borrower changes"} hero action="Refresh" onAction={load}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", margin: "2px 2px 12px" }}>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 6, ...micro, color: T.textSecondary }}>
            <Icon name="lock" size={12} color={T.textSecondary} /> Only you and your team see this
          </span>
          <span style={{ flex: 1 }} />
          {scenarios.length > 1 && (
            <select aria-label="Scenario" value={scenario} onChange={e => setScenario(e.target.value)} style={select}>
              <option value="all">All scenarios</option>
              {scenarios.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
            </select>
          )}
          {people.length > 1 && (
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              <button type="button" onClick={() => setPerson("all")} style={pill(person === "all")}>Everyone</button>
              {people.map(([k, name]) => <button key={k} type="button" onClick={() => setPerson(k)} style={pill(person === k)}>{name}</button>)}
            </div>
          )}
        </div>

        {error && <Note color={T.red}>{error}</Note>}

        {rows === null ? (
          <div style={{ ...card, padding: 28, textAlign: "center", color: T.textTertiary, fontSize: 14 }}>Loading changes…</div>
        ) : sessions.length === 0 ? (
          <div style={{ ...card, padding: "26px 22px", color: T.textSecondary, fontSize: 14.5, lineHeight: 1.5 }}>
            {described.length ? "Nothing matches these filters." : "No changes from the borrower side yet. When anyone on the share link edits this client's Blueprint, each change shows up here: who, when, and the value before and after."}
          </div>
        ) : sessions.map((s) => {
          const day = dayLabel(s.end);
          const showDay = day !== lastDay;
          lastDay = day;
          const span = clock(s.start) === clock(s.end) ? clock(s.end) : `${clock(s.start)} – ${clock(s.end)}`;
          return (
            <div key={`${s.rows[0].id}`}>
              {showDay && <div style={{ ...micro, margin: "18px 4px 8px" }}>{day}</div>}
              <div data-change-session style={{ ...card, padding: isDesktop ? "14px 20px 8px" : "12px 16px 6px", marginBottom: 10 }}>
                <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 12, flexWrap: "wrap", paddingBottom: 8, borderBottom: `1px solid ${T.separator}` }}>
                  <span style={{ minWidth: 0 }}>
                    <span style={{ fontSize: 15.5, fontWeight: 700, color: T.text }}>{s.name || s.email || "Unknown"}</span>
                    {s.name && s.email && <span style={{ fontSize: 13, color: T.textTertiary, marginLeft: 8 }}>{s.email}</span>}
                    <span style={{ display: "block", fontSize: 13, color: T.textSecondary, marginTop: 2 }}>in {s.scenario_name}</span>
                  </span>
                  <span style={{ fontSize: 13.5, fontWeight: 600, color: T.textSecondary, whiteSpace: "nowrap" }}>{span}</span>
                </div>
                {[...s.rows].reverse().map((r) => (
                  <div key={r.id} data-change-row style={{ display: "flex", gap: 14, padding: "9px 0", borderBottom: `1px solid ${T.separator}` }}>
                    <span title={fullStamp(r.created_at)} style={{ width: 66, flexShrink: 0, fontSize: 12.5, color: T.textTertiary, paddingTop: 1 }}>{clock(r.created_at)}</span>
                    <span style={{ flex: 1, minWidth: 0, display: "grid", gap: 5 }}>
                      {r.items.map((it, i) => (
                        <span key={i} style={{ fontSize: 14, lineHeight: 1.4, color: T.text, overflowWrap: "anywhere" }}>
                          <span style={{ color: T.textSecondary }}>{it.label}</span>
                          {it.text != null ? (
                            <span style={{ fontWeight: 600, color: it.kind === "remove" ? T.red : it.kind === "add" ? T.green : T.text }}> {it.text}</span>
                          ) : (
                            <span>
                              {": "}
                              <span style={{ textDecoration: "line-through", textDecorationColor: T.textTertiary, color: T.textTertiary }}>{it.from}</span>
                              <span style={{ color: T.textTertiary }}> → </span>
                              <span style={{ fontWeight: 700 }}>{it.to}</span>
                            </span>
                          )}
                        </span>
                      ))}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
        {rows && rows.length >= 500 && (
          <div style={{ fontSize: 13, color: T.textTertiary, margin: "6px 4px 0" }}>Showing the latest 500 saves.</div>
        )}
      </Sec>
    </div>
  );
}
