import React, { useSyncExternalStore } from "react";
import Icon from "../Icon";
import { FONT } from "../lib/fonts";
import { saveLabel } from "../lib/saveStatus";

// The save label beside Share in the top bar (Chris 2027-01-01: the green dot
// it replaced meant nothing to anyone). `T` is the bar's palette. On a phone
// it is silent unless something is wrong, then hangs under the bar, where it
// takes no room from the client's name.
export default function SaveStatus({ T, store, where, onRetry, phone = false, tight = false, onNavy = false }) {
  const s = useSyncExternalStore(store.subscribe, store.get);
  const v = saveLabel(s, where);
  const bad = v.tone === "bad";
  if (phone && !bad) return null;
  const words = tight && v.short ? v.short : v.text;
  const red = phone || !onNavy ? "#C92A2A" : T.red;
  const base = { display: "inline-flex", alignItems: "center", gap: 4, whiteSpace: "nowrap", flexShrink: 0, fontFamily: FONT, fontSize: 11, fontWeight: 500, lineHeight: 1.2 };
  const el = bad ? (
    <button type="button" className="bp-save-bad" onClick={v.retry ? onRetry : undefined} disabled={!v.retry} title={v.title}
      aria-label={v.action ? `${v.text}. ${v.action}` : v.text}
      style={{ ...base, gap: 5, fontWeight: 600, fontSize: phone ? 13 : 11, color: red, cursor: v.retry ? "pointer" : "default",
        background: phone ? "#fff" : "transparent", border: `1px solid ${red}`, borderRadius: 9999,
        padding: phone ? "0 16px" : "3px 10px", minHeight: phone ? 40 : undefined, boxShadow: phone ? "0 6px 18px rgba(11,37,69,.22)" : undefined }}>
      <span>{v.text}</span>
      {v.action && <span style={{ textDecoration: "underline", textUnderlineOffset: 2 }}>{v.action}</span>}
    </button>
  ) : (
    <span data-save={v.tone} title={v.title} style={{ ...base, color: v.tone === "busy" ? T.textTertiary : T.textSecondary }}>
      {v.tone === "ok" && <Icon name="check" size={11} />}{words}
    </span>
  );
  return (<>
    {phone ? <div style={{ position: "absolute", top: "calc(100% + 8px)", left: 0, right: 0, display: "flex", justifyContent: "center", pointerEvents: "none" }}><span style={{ pointerEvents: "auto" }}>{el}</span></div> : el}
    {/* Only trouble is read out: "Saved" after every edit would be noise. */}
    {!phone && <span role="status" style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)" }}>{bad ? v.text : ""}</span>}
  </>);
}
