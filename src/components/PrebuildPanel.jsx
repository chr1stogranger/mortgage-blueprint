import { FONT, MONO } from "../lib/fonts.js";

// The ?prebuild= batch on screen (lib/prebuildRunner.js). It covers the whole
// page: the engine under it is running other files' numbers. No client names.
const WORD = { created: "created", exists: "already there", rebuilt: "rebuilt", skipped: "skipped", error: "failed" };

export default function PrebuildPanel({ T, fmt, view, onClose }) {
 const { done, total, step, guid, results = [], finished, error } = view;
 const failed = results.filter((r) => r.error).length;
 const flagged = results.filter((r) => !r.error && r.warnings.length).length;
 return (
  <div role="dialog" aria-modal="true" aria-label="Building refinance scenarios" style={{ position: "fixed", inset: 0, zIndex: 9996, background: T.bg || T.card, display: "flex", justifyContent: "center", padding: 16, fontFamily: FONT, color: T.text }}>
   <div style={{ width: "100%", maxWidth: 640, display: "flex", flexDirection: "column", gap: 12, minHeight: 0 }}>
    <div style={{ fontSize: 18, fontWeight: 700, marginTop: 24 }}>Refinance scenarios for closed loans</div>
    <div role="status" aria-live="polite" style={{ fontSize: 14, color: T.textSecondary }}>
     {finished
      ? error || `Done: ${done.toLocaleString()} of ${total.toLocaleString()}. ${failed ? `${failed.toLocaleString()} failed. ` : ""}${flagged ? `${flagged.toLocaleString()} to look at.` : ""}`
      : `${Math.min(done + 1, total).toLocaleString()} of ${total.toLocaleString()}. ${step || "Waiting a moment"}${guid ? ` (${guid.slice(0, 8)})` : ""}. Keep this tab in front.`}
    </div>
    <div style={{ flex: 1, minHeight: 0, overflowY: "auto", borderTop: `1px solid ${T.separator}` }}>
     {results.map((r) => (
      <div key={r.guid} style={{ padding: "8px 0", borderBottom: `1px solid ${T.separator}`, fontSize: 13, lineHeight: 1.5 }}>
       <span style={{ fontFamily: MONO, color: T.textSecondary }}>{r.guid.slice(0, 8)}</span>{" "}
       {r.closed && <>As closed {WORD[r.closed]}. </>}
       {r.occupancyFixed && <>Its occupancy was corrected. </>}
       {r.refi && <>Refinance {WORD[r.refi]}. </>}
       {r.summary?.monthlySavings != null && <>{fmt(r.summary.monthlySavings)}/mo, {fmt(r.summary.closingCosts)} costs.</>}
       {r.orphan && <div>{r.deleted?.length ? `Deleted the second as-closed scenario (${r.deleted.join(", ")}).` : `Second as-closed scenario left in place (${(r.orphans || [r.orphan]).join(", ")}).`}</div>}
       {r.error && <div style={{ color: T.red }}>{r.error}</div>}
       {r.warnings.length > 0 && <div style={{ color: T.textSecondary }}>{r.warnings.join("; ")}</div>}
      </div>
     ))}
    </div>
    {finished && <button type="button" onClick={onClose} style={{ alignSelf: "flex-start", minHeight: 44, padding: "0 20px", marginBottom: 16, borderRadius: 9999, border: `1px solid ${T.separator}`, background: T.inputBg, color: T.text, fontFamily: FONT, fontSize: 14, fontWeight: 600, cursor: "pointer" }}>Close</button>}
   </div>
  </div>
 );
}
