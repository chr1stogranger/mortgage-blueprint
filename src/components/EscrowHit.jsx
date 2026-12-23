import React, { useEffect, useState } from "react";
import { FONT } from "../lib/fonts.js";

/* ═══════════════════════════════════════════════════════════════
   THE ESCROW HIT, IN THE RATE SECTION (Chris 2026-12-23).
   A rate sheet can carry the lender's add-on for paying tax or insurance
   outside the payment (rateLadder.escrow). Where the rates are, a small
   switch says whether both are in the payment, and a red note says what
   leaving either one out costs. Shown only for a sheet with an add-on.
   Anyone can clear the note for themselves (its X, or a swipe): kept on the
   device per scenario and add-on (bp_escrow_hit_off), never on the file.
   The switch row and its "+0.125 pts" stay.
   The switch is the same pick as the Tax / Insurance chips on the payment
   card. Figures: `addOn` (escrowAddOn in MortgageBlueprint.jsx). CSS:
   "Escrow hit" in index.css.
   ═══════════════════════════════════════════════════════════════ */

const OFF_KEY = "bp_escrow_hit_off";
const readOff = () => { try { const v = JSON.parse(localStorage.getItem(OFF_KEY) || "[]"); return Array.isArray(v) ? v : []; } catch { return []; } };

export default function EscrowHit({ T, Note, addOn, fmt, escTax, escIns, canEdit = true, lockedBy = "", onSet, style }) {
  const offKey = addOn ? addOn.key || "" : "";
  const [off, setOff] = useState(() => !!offKey && readOff().includes(offKey));
  useEffect(() => { setOff(!!offKey && readOff().includes(offKey)); }, [offKey]);
  const clear = () => {
    setOff(true);
    try { localStorage.setItem(OFF_KEY, JSON.stringify([...readOff().filter((k) => k !== offKey), offKey].slice(-200))); } catch { /* storage blocked: cleared for this visit */ }
  };
  if (!addOn) return null;
  const pts = addOn.pts.toFixed(3), usd = fmt(addOn.usd);
  const both = !addOn.on;
  const out = !escTax && !escIns ? "tax and insurance" : !escTax ? "tax" : "insurance";
  const can = canEdit && !lockedBy && !!onSet;
  return (
    <div className="bp-esc-wrap" style={{ fontFamily: FONT, "--e-ink": T.text, "--e-sub": T.textSecondary, "--e-line": T.separator, "--e-bg": T.subFoot, "--e-good": T.green, "--e-bad": T.red, "--e-track": T.ringTrack, ...style }}>
      <div className={`bp-esc${both ? " ok" : " hit"}`}>
        <button type="button" role="switch" aria-checked={both} aria-label="Tax and insurance in the payment" className="sw" disabled={!can} title={lockedBy || undefined} onClick={() => can && onSet(!both)}><i /></button>
        <span className="lb">Tax and insurance in the payment</span>
        <span className="st">{both ? `No escrow cost · saves ${usd}` : `+${usd} closing cost · rate unchanged`}</span>
      </div>
      {/* A cost, never the rate (Chris 2026-12-23): the add-on is points paid
          at closing, and the wording says so every time. */}
      {!both && !off && <Note onDismiss={clear} label={`Escrows · ${pts} point hit`} color={T.red} title={`Paying ${out} yourself costs ${pts} points at closing`} fact={{ value: usd, label: "one-time cost" }} style={{ margin: "8px 0 0" }}>
        It is a one-time closing cost of {usd}, not a higher rate: the rate and the payment stay the same. This lender charges it when either tax or insurance is paid outside the payment. Both have to be in the payment to avoid it{can ? ": switch it on above." : "."}
      </Note>}
    </div>
  );
}
