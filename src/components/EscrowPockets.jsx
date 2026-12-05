// Who pays the property tax and insurance bills (Chris 2026-12-05, option A
// "Two pockets" from .claude/mockups/escrow-control-options.html). It replaced
// the Tax + Ins / Tax only / P&I only pill, which never said what escrow is
// and left the mortgage payment in small gray type once a bill was paid
// outside it. Two pockets: what goes to the lender every month, and what the
// person pays themselves. One plain switch per bill.
import React from "react";
import { FONT, MONO } from "../lib/fonts.js";
import { useCount } from "./Motion.jsx";
import { useWidth } from "../lib/useWidth.js";

const over = (color) => ({ fontFamily: MONO, fontSize: 10, letterSpacing: "0.15em", textTransform: "uppercase", color, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" });

function Switch({ T, on, color, locked, label, onPick, width = 204 }) {
  const btn = (mine, text) => {
    const sel = on === mine;
    return (
      <button type="button" role="radio" aria-checked={sel} aria-disabled={locked && !mine ? true : undefined} onClick={() => onPick(mine)}
        style={{ flex: "1 1 0", minWidth: 0, position: "relative", zIndex: 1, border: "none", background: "none", borderRadius: 9999, padding: "6px 4px", textAlign: "center", fontSize: 12, fontWeight: 600, fontFamily: FONT, whiteSpace: "nowrap",
          cursor: locked && !mine ? "not-allowed" : "pointer", color: sel ? "#fff" : T.textSecondary, opacity: locked && !mine ? 0.5 : 1, transition: "color 0.25s" }}>
        {text}
      </button>
    );
  };
  return (
    <div role="radiogroup" aria-label={label} style={{ position: "relative", display: "flex", flexShrink: 0, width, background: T.inputBg, border: `1px solid ${T.cardBorder}`, borderRadius: 9999, padding: 3 }}>
      <span aria-hidden="true" style={{ position: "absolute", top: 3, bottom: 3, left: on ? 3 : "50%", width: "calc(50% - 3px)", borderRadius: 9999, background: on ? T.banner : color, boxShadow: "0 4px 12px -4px rgba(11,37,69,0.55)", transition: "left 0.4s cubic-bezier(0.3, 1.4, 0.4, 1), background 0.3s" }} />
      {btn(true, "Lender pays it")}{btn(false, "I pay it")}
    </div>
  );
}

/**
 * lender    the mortgage payment (what goes to the lender each month)
 * bills     [{ k: "tax" | "ins", label, monthly, color, escrowed }]
 * extras    [{ label, monthly }] always paid outside the mortgage (HOA)
 * inPayment the names in the lender's payment, e.g. ["Principal", "interest", "tax"]
 * locked    a loan type that requires escrow (its name), or ""
 * onPick(k, escrowed)
 */
export default function EscrowPockets({ T, fmt, lender, bills, extras = [], inPayment = [], locked = "", note = "", onPick, style }) {
  const [ref, w] = useWidth();
  const wide = w >= 780, tight = w > 0 && w < 430;
  const mine = [...bills.filter((b) => !b.escrowed && b.monthly > 0), ...extras.filter((e) => e.monthly > 0)];
  const own = mine.reduce((s, b) => s + b.monthly, 0);
  const split = own > 0.5;
  const lenderN = useCount(lender, true, 650), ownN = useCount(own, true, 650);
  const edge = (bills.find((b) => !b.escrowed && b.monthly > 0) || {}).color || T.textTertiary;
  return (
    <div ref={ref} style={{ display: "flex", flexDirection: "column", fontFamily: FONT, ...style }}>
      <div style={{ display: "grid", gridTemplateColumns: split ? "minmax(0, 1.25fr) minmax(0, 1fr)" : "minmax(0, 1fr) minmax(0, 0fr)", gap: split ? 9 : 0, transition: "grid-template-columns 0.6s cubic-bezier(0.3, 1.2, 0.4, 1), gap 0.6s" }}>
        <div style={{ minWidth: 0, borderRadius: 14, padding: "10px 14px", background: T.banner, color: "#fff", overflow: "hidden" }}>
          <div style={over("rgba(255,255,255,0.7)")}>{tight ? "To your lender" : "To your lender, every month"}</div>
          <div style={{ fontSize: 22, fontWeight: 700, letterSpacing: "-0.02em", marginTop: 2, whiteSpace: "nowrap" }}>{fmt(lenderN)}</div>
          <div style={{ fontSize: 11, opacity: 0.82, marginTop: 1, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{inPayment.join(", ")}</div>
        </div>
        <div aria-hidden={!split} style={{ minWidth: 0, borderRadius: 14, padding: split ? "8.5px 13px" : "8.5px 0", border: split ? `1.5px dashed ${edge}` : "0 dashed transparent", background: T.card, overflow: "hidden", opacity: split ? 1 : 0, transition: "opacity 0.4s 0.12s, padding 0.5s" }}>
          <div style={over(T.textTertiary)}>{tight ? "You pay yourself" : `You pay ${mine.length === 1 ? "this" : "these"} yourself`}</div>
          <div style={{ fontSize: 22, fontWeight: 700, letterSpacing: "-0.02em", marginTop: 2, whiteSpace: "nowrap", color: T.text }}>{fmt(ownN)}<span style={{ fontSize: 11, fontWeight: 500, color: T.textTertiary, marginLeft: 4 }}>{tight ? "/mo" : "a month, on average"}</span></div>
          <div style={{ fontSize: 11, color: T.textSecondary, marginTop: 1, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{mine.map((b) => `${b.short || b.label} ${fmt(b.monthly * 12)}${tight ? "/yr" : " a year"}`).join(" · ")}</div>
        </div>
      </div>
      <div style={{ fontSize: 13, fontWeight: 600, color: T.text, margin: "13px 0 6px" }}>Who pays the property tax and insurance bills?</div>
      <div style={{ display: "grid", gridTemplateColumns: wide ? "repeat(2, minmax(0, 1fr))" : "minmax(0, 1fr)", gap: wide ? "6px 22px" : 6 }}>
        {bills.map((b) => (
          <div key={b.k} style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
            <span style={{ flex: 1, minWidth: 0, display: "flex", alignItems: "baseline", gap: 7, fontSize: 13, color: T.text, whiteSpace: "nowrap", overflow: "hidden" }}>
              <i style={{ width: 8, height: 8, borderRadius: "50%", background: b.color, flexShrink: 0, alignSelf: "center" }} />
              {tight ? (b.short || b.label) : b.label}
              {b.monthly > 0 && !tight && <span style={{ fontSize: 11.5, color: T.textTertiary, overflow: "hidden", textOverflow: "ellipsis" }}>{fmt(b.monthly * 12)} a year</span>}
            </span>
            <Switch T={T} on={!!b.escrowed} color={b.color} locked={!!locked} label={`Who pays ${b.label.toLowerCase()}`} onPick={(escrowed) => onPick(b.k, escrowed)} width={tight ? 184 : 204} />
          </div>
        ))}
      </div>
      <div style={{ fontSize: 12, lineHeight: 1.45, color: T.textSecondary, marginTop: 10 }}>
        <b style={{ color: T.text, fontWeight: 600 }}>Escrow</b> (also called impounds): the lender adds 1/12 of the bill to each payment, holds it, and pays the bill for you when it comes due.
        {locked ? ` ${locked} loans require it for both.` : note ? ` ${note}` : ""}
      </div>
    </div>
  );
}
