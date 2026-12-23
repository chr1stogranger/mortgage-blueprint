import React from "react";
import { FONT } from "../lib/fonts.js";

/* ═══════════════════════════════════════════════════════════════
   THE ESCROW HIT, IN THE RATE SECTION (Chris 2026-12-23).
   A rate sheet can carry the lender's add-on for paying tax or insurance
   outside the payment (rateLadder.escrow). Where the rates are, a small
   switch says whether both are in the payment, and a red note says what
   leaving either one out costs. Shown only for a sheet with an add-on.
   The loan officer can clear the note (addOn.clear, for everyone on the
   file); the switch row and its "+0.125 pts" stay.
   The switch is the same pick as the Tax / Insurance chips on the payment
   card. Figures: `addOn` (escrowAddOn in MortgageBlueprint.jsx). CSS:
   "Escrow hit" in index.css.
   ═══════════════════════════════════════════════════════════════ */

export default function EscrowHit({ T, Note, addOn, fmt, escTax, escIns, canEdit = true, lockedBy = "", onSet, style }) {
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
        <span className="st">{both ? `No escrow hit · saves ${pts} pts` : `+${pts} pts · ${usd}`}</span>
      </div>
      {!both && !addOn.cleared && <Note onDismiss={addOn.clear || undefined} label={`Escrows · ${pts} point hit`} color={T.red} title={`Paying ${out} yourself adds ${pts} points to every rate`} fact={{ value: usd, label: "added to points" }} style={{ margin: "8px 0 0" }}>
        This lender charges it when either tax or insurance is paid outside the payment. Both have to be in the payment to avoid it{can ? ": switch it on above." : "."}
      </Note>}
    </div>
  );
}
