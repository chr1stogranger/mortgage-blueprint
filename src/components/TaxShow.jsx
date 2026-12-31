import TabCard from "./TabCard.jsx";
import React, { useEffect, useRef, useState } from "react";
import { FONT, MONO } from "../lib/fonts.js";

/* ═══════════════════════════════════════════════════════════════
   TAX SAVINGS: the showpieces (Chris 2026-12-03)
   The pieces of the Tax Savings section that move: the headline band,
   the write-off example, the cap meters, the before / after cards and
   the effective-rate tiles. Every figure is handed in by TaxContent;
   nothing here does tax math.

   Motion rules (CSS under ".bp-tax" in index.css):
     • a piece plays once, when it first scrolls into view
     • figures count up from zero, then glide between values on an edit
     • prefers-reduced-motion and print get the finished frame, no motion
   ═══════════════════════════════════════════════════════════════ */

// The mint used for "money you keep" on a brand band (white type, both brands).
const MINT = "#B4FBE2";

const noMotion = () =>
  typeof window === "undefined" ||
  !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);

// The two sides of every comparison: a renter against owning, or, when a home
// is owned today, that home against the new one (TaxContent passes the names).
const SIDES = ["Renting", "Owning"];

/** True once the element has been on screen. Stays true. */
export function useInView(threshold = 0.2) {
  const ref = useRef(null);
  // Nothing to wait for without an observer, or when motion is off.
  const [seen, setSeen] = useState(() => typeof IntersectionObserver === "undefined" || noMotion());
  useEffect(() => {
    const el = ref.current;
    if (!el || seen) return undefined;
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) { setSeen(true); io.disconnect(); }
    }, { threshold, rootMargin: "0px 0px -6% 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, [seen, threshold]);
  return [ref, seen];
}

/** A figure that counts up when `run` turns on, then glides to each new value.
    Always lands on the real number: a timer finishes it if frames never come
    (a background tab gets no animation frames). */
export function CountUp({ value, format, run = true, ms = 1100 }) {
  const [shown, setShown] = useState(value);
  const from = useRef(0);
  const started = useRef(false);
  useEffect(() => {
    if (!run || noMotion()) return undefined;
    const start = from.current;
    const dur = started.current ? 380 : ms;
    started.current = true;
    const t0 = performance.now();
    let raf = 0;
    let done = false;
    const land = () => { done = true; from.current = value; setShown(value); };
    const tick = (now) => {
      const p = Math.min(1, (now - t0) / dur);
      if (p >= 1) { land(); return; }
      const v = start + (value - start) * (1 - Math.pow(1 - p, 4));
      from.current = v;
      setShown(v);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    const safety = setTimeout(() => { if (!done) { cancelAnimationFrame(raf); land(); } }, dur + 300);
    return () => { cancelAnimationFrame(raf); clearTimeout(safety); };
  }, [value, run, ms]);
  // Until it runs (and with motion off) it simply reads the real figure.
  return <>{format(run && !noMotion() ? shown : value)}</>;
}

/** Fades and lifts its children in, once, when they scroll into view. */
export function Rise({ children, delay = 0, style }) {
  const [ref, seen] = useInView(0.12);
  return (
    <div ref={ref} className={`bp-tax-rise${seen ? " in" : ""}`} style={{ transitionDelay: `${delay}ms`, ...style }}>
      {children}
    </div>
  );
}

const overline = (color) => ({
  fontFamily: MONO, fontSize: 10.5, fontWeight: 600, letterSpacing: "0.15em",
  textTransform: "uppercase", color, lineHeight: 1.4,
});

// A bar that grows to `pct` once `on`. The class carries the easing.
function Grow({ on, pct, delay = 0, style, className = "", children }) {
  return (
    <div className={`bp-tax-bar ${className}`} style={{ width: on ? `${Math.max(0, Math.min(100, pct))}%` : 0, transitionDelay: `${delay}ms`, ...style }}>{children}</div>
  );
}

/* ── Headline band ──────────────────────────────────────────────
   The year's savings, counted up, beside the year's income tax bill
   renting vs owning. The gap between the two bars IS the savings. */
export function TaxHero({ T, fmt, wide, label, amount, monthly, good = true, before = 0, after = 0, chips = [], names = SIDES }) {
  const [ref, seen] = useInView(0.3);
  const showBill = before > 0;
  const max = Math.max(before, after, 1);
  const saved = before - after;
  const lo = Math.min(before, after);
  const accent = good ? MINT : "#FFD9A8";
  const row = { display: "grid", gridTemplateColumns: "66px minmax(0, 1fr) auto", alignItems: "center", gap: 12 };
  const track = { height: 14, borderRadius: 99, background: "rgba(255,255,255,0.16)", overflow: "hidden", display: "flex" };
  const figure = { fontFamily: FONT, fontWeight: 700, fontSize: 15, minWidth: 84, textAlign: "right" };
  return (
    <div ref={ref} className={`bp-tax-hero${seen ? " in" : ""}`}
      style={{ ...T.band, position: "relative", overflow: "hidden", borderRadius: 20, padding: wide ? "30px 34px" : "22px 20px", marginBottom: 12, fontFamily: FONT }}>
      <div className="bp-tax-sheen" aria-hidden="true" />
      <div style={{ position: "relative", display: "grid", gridTemplateColumns: wide && showBill ? "minmax(0, 1fr) minmax(0, 1.15fr)" : "minmax(0, 1fr)", gap: wide ? 44 : 24, alignItems: "center" }}>
        <div style={{ minWidth: 0 }}>
          <div style={overline("rgba(255,255,255,0.82)")}>{label}</div>
          <div style={{ fontSize: wide ? 68 : 48, fontWeight: 800, letterSpacing: "-0.045em", lineHeight: 1, marginTop: 10, color: "#fff" }}>
            <CountUp value={amount} format={(v) => fmt(Math.round(v))} run={seen} ms={1300} />
          </div>
          <div style={{ marginTop: 12, fontSize: wide ? 16 : 14, color: "rgba(255,255,255,0.86)", lineHeight: 1.4 }}>
            <span style={{ color: accent, fontWeight: 700 }}>
              <CountUp value={monthly} format={(v) => fmt(Math.round(v))} run={seen} ms={1300} />
            </span>
            {" "}a month · first-year estimate
          </div>
          {chips.length > 0 && (
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 16 }}>
              {chips.map((c, i) => (
                <span key={c.label} className="bp-tax-chip" style={{ transitionDelay: `${500 + i * 110}ms`, display: "inline-flex", alignItems: "baseline", gap: 7, padding: "6px 12px", borderRadius: 9999, background: "rgba(255,255,255,0.13)", border: "1px solid rgba(255,255,255,0.24)", fontSize: 12.5, color: "rgba(255,255,255,0.82)" }}>
                  {c.label}
                  <strong style={{ color: "#fff", fontWeight: 700 }}>{c.value < 0 ? "+" : ""}{fmt(Math.abs(c.value))}</strong>
                  {c.value < 0 && <span style={{ fontSize: 11 }}>added</span>}
                </span>
              ))}
            </div>
          )}
        </div>
        {showBill && (
          <div style={{ minWidth: 0 }}>
            <div style={{ ...overline("rgba(255,255,255,0.82)"), marginBottom: 14 }}>Income tax for the year</div>
            <div style={{ ...row, marginBottom: 12 }}>
              <span style={{ fontSize: 13, color: "rgba(255,255,255,0.82)" }}>{names[0]}</span>
              <div style={track}>
                <Grow on={seen} pct={(before / max) * 100} delay={250} style={{ background: "rgba(255,255,255,0.5)", borderRadius: 99 }} />
              </div>
              <span style={{ ...figure, color: "rgba(255,255,255,0.86)" }}>{fmt(before)}</span>
            </div>
            <div style={row}>
              <span style={{ fontSize: 13, color: "#fff", fontWeight: 600 }}>{names[1]}</span>
              <div style={track}>
                <Grow on={seen} pct={(lo / max) * 100} delay={450} style={{ background: "#fff", borderRadius: saved !== 0 ? "99px 0 0 99px" : 99 }} />
                {saved !== 0 && (
                  <Grow on={seen} pct={(Math.abs(saved) / max) * 100} delay={1150} className={good ? "bp-tax-saved" : "bp-tax-added"} style={{ borderRadius: "0 99px 99px 0" }} />
                )}
              </div>
              <span style={{ ...figure, color: "#fff" }}>{fmt(after)}</span>
            </div>
            {saved !== 0 && (
              <div className="bp-tax-chip" style={{ transitionDelay: "1500ms", marginTop: 14, textAlign: "right", fontSize: 13, color: "rgba(255,255,255,0.86)" }}>
                <strong style={{ color: accent, fontWeight: 700, fontSize: 15 }}>{fmt(Math.abs(saved))}</strong>{" "}
                {good ? "stays with you" : "more in tax"}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

/* ── How a write-off works ──────────────────────────────────────
   The teaching example ($100,000 income, $30,000 of write-offs, 25%)
   as two bars: the write-off is carved out of the second one. */
export function WriteOffExample({ T, wide }) {
  const [ref, seen] = useInView(0.35);
  const YEARS = [
    { label: "Year 1", sub: "No write-offs", off: 0, taxable: "$100,000", tax: "$25,000" },
    { label: "Year 2", sub: "$30,000 of write-offs", off: 30, taxable: "$70,000", tax: "$17,500" },
  ];
  const seg = { height: 46, display: "flex", flexDirection: "column", justifyContent: "center", padding: "0 12px", overflow: "hidden", whiteSpace: "nowrap", boxSizing: "border-box" };
  return (
    <div ref={ref}>
      {YEARS.map((y, i) => (
        <div key={y.label} style={{ display: "grid", gridTemplateColumns: wide ? "112px minmax(0, 1fr) 132px" : "minmax(0, 1fr) auto", gap: wide ? 16 : "6px 12px", alignItems: "center", marginBottom: i === 0 ? 14 : 0 }}>
          <div>
            <div style={{ fontSize: 14, fontWeight: 700, color: T.text }}>{y.label}</div>
            <div style={{ fontSize: 11.5, color: T.textTertiary, marginTop: 1 }}>{y.sub}</div>
          </div>
          {!wide && (
            <div style={{ textAlign: "right" }}>
              <span style={{ fontSize: 11.5, color: T.textTertiary }}>Taxes owed </span>
              <span style={{ fontSize: 15, fontWeight: 700, color: T.text }}>{y.tax}</span>
            </div>
          )}
          <div style={{ display: "flex", borderRadius: 12, overflow: "hidden", background: T.blue, gridColumn: wide ? "auto" : "1 / -1" }}>
            {y.off > 0 && (
              <Grow on={seen} pct={y.off} delay={500} className="bp-tax-carve" style={{ ...seg, padding: 0, color: T.green, borderRight: `2px solid ${T.card}`, background: `repeating-linear-gradient(135deg, ${T.green}30 0 7px, ${T.green}12 7px 14px), ${T.card}`, flexShrink: 0 }}>
                <span style={{ fontSize: 14, fontWeight: 700, padding: "0 12px" }}>$30,000</span>
                <span style={{ fontSize: 10.5, padding: "0 12px", color: T.textSecondary }}>write-off</span>
              </Grow>
            )}
            <div style={{ ...seg, flex: 1, color: "#fff", minWidth: 0 }}>
              <span style={{ fontSize: 14, fontWeight: 700 }}>{y.taxable}</span>
              <span style={{ fontSize: 10.5, opacity: 0.85 }}>taxable at 25%</span>
            </div>
          </div>
          {wide && (
            <div style={{ textAlign: "right" }}>
              <div style={{ fontSize: 11.5, color: T.textTertiary }}>Taxes owed</div>
              <div style={{ fontSize: 18, fontWeight: 700, color: T.text, letterSpacing: "-0.02em" }}>{y.tax}</div>
            </div>
          )}
        </div>
      ))}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 14, flexWrap: "wrap", marginTop: 16, paddingTop: 14, borderTop: `1px solid ${T.separator}` }}>
        <div style={{ fontSize: 12.5, color: T.textSecondary, lineHeight: 1.6, flex: "1 1 280px", minWidth: 0 }}>
          Same income, but Year 2 has $30,000 in write-offs (the striped part). That income is never taxed, which saves $7,500 at a 25% rate.
        </div>
        <div className={`bp-tax-pop${seen ? " in" : ""}`} style={{ textAlign: "right", flexShrink: 0 }}>
          <div style={overline(T.textTertiary)}>Difference</div>
          <div style={{ fontSize: 26, fontWeight: 800, color: T.green, letterSpacing: "-0.03em", lineHeight: 1.1 }}>$7,500</div>
        </div>
      </div>
    </div>
  );
}

/* ── Cap meter ──────────────────────────────────────────────────
   How much of a federal cap is used. Past the cap the bar turns
   orange and striped: that part does not count. */
export function CapMeter({ T, label, tip, InfoTip, value, cap, valueText, capText, note }) {
  const [ref, seen] = useInView(0.4);
  const over = value > cap;
  const scale = Math.max(value, cap, 1);
  return (
    <div ref={ref} style={{ minWidth: 0 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 10, flexWrap: "wrap" }}>
        <span style={{ fontSize: 12.5, fontWeight: 600, color: T.text, display: "inline-flex", alignItems: "center" }}>{label}{tip && InfoTip && <InfoTip text={tip} />}</span>
        <span style={{ fontSize: 12, color: over ? T.orange : T.textSecondary, fontWeight: over ? 700 : 500 }}>{valueText}</span>
      </div>
      <div style={{ position: "relative", marginTop: 8, paddingBottom: 18 }}>
        <div style={{ height: 10, borderRadius: 99, background: T.ringTrack || T.separator, overflow: "hidden", display: "flex" }}>
          <Grow on={seen} pct={(Math.min(value, cap) / scale) * 100} delay={150} style={{ background: T.blue, borderRadius: over ? "99px 0 0 99px" : 99 }} />
          {over && <Grow on={seen} pct={((value - cap) / scale) * 100} delay={950} style={{ background: `repeating-linear-gradient(135deg, ${T.orange} 0 5px, ${T.orange}88 5px 10px)`, borderRadius: "0 99px 99px 0" }} />}
        </div>
        {/* The cap itself: a tick with its figure under it. */}
        <div style={{ position: "absolute", top: -3, left: `${(cap / scale) * 100}%`, width: 2, height: 16, marginLeft: -1, borderRadius: 1, background: T.text }} />
        <div style={{ position: "absolute", top: 16, ...(cap / scale > 0.7 ? { right: `${100 - (cap / scale) * 100}%` } : { left: `${(cap / scale) * 100}%` }), fontSize: 10.5, color: T.textTertiary, whiteSpace: "nowrap" }}>{capText}</div>
      </div>
      {note && <div style={{ fontSize: 11, color: T.textTertiary, lineHeight: 1.5, marginTop: 4 }}>{note}</div>}
    </div>
  );
}

/* ── Before / after, one tax return ─────────────────────────────
   Renting vs owning for the federal or the state return: how much of
   the income gets taxed, then the tax bracket by bracket. */
export function ReturnCard({
  T, fmt, InfoTip, wide, title, incomeLabel, income,
  before, after, rows = [], total, credit, savings, rateDigits = 0, openEnded = "+", none, names = SIDES,
}) {
  const [ref, seen] = useInView(0.15);
  const cols = "1.4fr 0.6fr 1fr 1fr 0.9fr";
  const cut = before.taxable - after.taxable;
  const scale = Math.max(income, 1);
  const line = { display: "grid", gridTemplateColumns: "66px minmax(0, 1fr) auto", alignItems: "center", gap: 10 };
  const track = { height: 12, borderRadius: 99, background: T.ringTrack || T.separator, overflow: "hidden", display: "flex" };
  return (
    <TabCard T={T} title={title} style={{ background: T.card, borderRadius: 16, boxShadow: T.cardShadow, padding: 18, marginBottom: 0, flexGrow: 1, display: "flex", flexDirection: "column" }}>
      <div ref={ref} className={seen ? "bp-tax-in" : ""} style={{ display: "flex", flexDirection: "column", flex: 1, fontFamily: FONT }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12 }}>
          <div style={{ minWidth: 0 }}>
            <div style={overline(T.textTertiary)}>{names[0]} vs {names[1].toLowerCase()}</div>
            {!none && <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", marginTop: 6 }}>
              {incomeLabel}
              <span style={{ fontSize: 13, fontWeight: 700, color: T.text }}>{fmt(income)}</span>
            </div>}
          </div>
          {!none && (
            <div style={{ textAlign: "right", flexShrink: 0 }}>
              <div style={{ fontSize: 30, fontWeight: 800, letterSpacing: "-0.035em", lineHeight: 1, color: savings > 0 ? T.green : savings < -0.5 ? T.orange : T.textTertiary }}>
                <CountUp value={Math.abs(savings)} format={(v) => fmt(Math.round(v))} run={seen} />
              </div>
              {/* Against a home or loan they already have, the tax can go up. */}
              <div style={{ fontSize: 11.5, color: T.textSecondary, marginTop: 4 }}>{savings < -0.5 ? "more tax a year" : "saved a year"} · {fmt(Math.abs(savings) / 12)}/mo</div>
            </div>
          )}
        </div>

        {none ? (
          <div style={{ padding: "28px 12px", textAlign: "center", margin: "auto 0" }}>
            <div style={{ fontSize: 15, fontWeight: 700, color: T.text, marginBottom: 4 }}>{none}</div>
            <div style={{ fontSize: 12.5, color: T.textSecondary, lineHeight: 1.6 }}>You still get the federal benefit{wide ? " shown on the left" : " shown above"}.</div>
          </div>
        ) : (<>
          {/* How much of the income is taxed. The track is the whole income. */}
          <div style={{ margin: "16px 0 14px", padding: "14px 0", borderTop: `1px solid ${T.separator}`, borderBottom: `1px solid ${T.separator}` }}>
            <div style={{ ...overline(T.textTertiary), marginBottom: 10 }}>Income that gets taxed</div>
            <div style={line}>
              <span style={{ fontSize: 12.5, color: T.textSecondary }}>{names[0]}</span>
              <div style={track}><Grow on={seen} pct={(before.taxable / scale) * 100} delay={150} style={{ background: T.textTertiary, borderRadius: 99 }} /></div>
              <span style={{ fontSize: 13.5, fontWeight: 700, color: T.text, minWidth: 78, textAlign: "right" }}>{fmt(before.taxable)}</span>
            </div>
            <div style={{ fontSize: 11, color: T.textTertiary, margin: "3px 0 10px 76px", display: "flex", alignItems: "center", flexWrap: "wrap" }}>
              less {fmt(before.deduction)} · {before.label}{before.tip && InfoTip && <InfoTip text={before.tip} />}
            </div>
            <div style={line}>
              <span style={{ fontSize: 12.5, color: T.text, fontWeight: 600 }}>{names[1]}</span>
              <div style={track}>
                <Grow on={seen} pct={(after.taxable / scale) * 100} delay={350} style={{ background: T.blue, borderRadius: cut > 0 ? "99px 0 0 99px" : 99 }} />
                {cut > 0 && <Grow on={seen} pct={(cut / scale) * 100} delay={1050} style={{ background: `repeating-linear-gradient(135deg, ${T.green} 0 5px, ${T.green}77 5px 10px)`, borderRadius: "0 99px 99px 0" }} />}
              </div>
              <span style={{ fontSize: 13.5, fontWeight: 700, color: T.text, minWidth: 78, textAlign: "right" }}>{fmt(after.taxable)}</span>
            </div>
            <div style={{ fontSize: 11, color: T.textTertiary, margin: "3px 0 0 76px", display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
              <span>less {fmt(after.deduction)} · {after.label}</span>
              {cut > 0 && <span style={{ color: T.green, fontWeight: 700 }}>{fmt(cut)} less income taxed</span>}
            </div>
          </div>

          <div style={{ overflowX: "auto", flex: 1, display: "flex", flexDirection: "column" }}>
            <div style={{ display: "grid", gridTemplateColumns: cols, columnGap: 6, fontSize: 10, color: T.textTertiary, fontWeight: 700, paddingBottom: 6, borderBottom: `1px solid ${T.separator}`, letterSpacing: 0.5, textTransform: "uppercase" }}>
              <span>Bracket</span>
              <span style={{ textAlign: "right" }}>Rate</span>
              <span style={{ textAlign: "right" }}>{names[0]}</span>
              <span style={{ textAlign: "right" }}>{names[1]}</span>
              <span style={{ textAlign: "right" }}>Savings</span>
            </div>
            {rows.map((r, i) => {
              const sav = r.before - r.after;
              const idle = r.before === 0 && r.after === 0;
              return (
                <div key={i} className="bp-tax-row" style={{ transitionDelay: `${250 + i * 55}ms`, display: "grid", gridTemplateColumns: cols, columnGap: 6, padding: "6px 0", borderBottom: `1px solid ${T.separator}`, fontSize: 11.5, color: idle ? T.textTertiary : T.text, boxShadow: sav > 0 ? `inset 3px 0 0 ${T.green}` : "none", paddingLeft: sav > 0 ? 8 : 0, background: sav > 0 ? `${T.green}0D` : "transparent" }}>
                  <span style={{ color: idle ? T.textTertiary : T.textSecondary }}>{fmt(r.from)}{r.to === Infinity ? openEnded : `–${fmt(r.to)}`}</span>
                  <span style={{ textAlign: "right", color: idle ? T.textTertiary : T.textSecondary }}>{(r.rate * 100).toFixed(rateDigits)}%</span>
                  <span style={{ textAlign: "right", fontWeight: 500 }}>{fmt(r.before)}</span>
                  <span style={{ textAlign: "right", fontWeight: 500 }}>{fmt(r.after)}</span>
                  <span style={{ textAlign: "right", fontWeight: 700, color: sav > 0 ? T.green : T.textTertiary }}>{sav > 0 ? fmt(sav) : "·"}</span>
                </div>
              );
            })}
            {/* A state credit comes off the tax itself, after the brackets. */}
            {credit && (credit.before > 0.5 || credit.after > 0.5) && (
              <div style={{ display: "grid", gridTemplateColumns: cols, columnGap: 6, padding: "6px 0", borderBottom: `1px solid ${T.separator}`, fontSize: 11.5, color: T.text }}>
                <span style={{ color: T.textSecondary }}>Tax credit</span>
                <span />
                <span style={{ textAlign: "right", fontWeight: 500 }}>{credit.before > 0.5 ? `-${fmt(credit.before)}` : "·"}</span>
                <span style={{ textAlign: "right", fontWeight: 500 }}>{credit.after > 0.5 ? `-${fmt(credit.after)}` : "·"}</span>
                <span style={{ textAlign: "right", fontWeight: 700, color: credit.after > credit.before ? T.green : T.textTertiary }}>{credit.after > credit.before ? fmt(credit.after - credit.before) : "·"}</span>
              </div>
            )}
            <div style={{ display: "grid", gridTemplateColumns: cols, columnGap: 6, padding: "10px 0 0", marginTop: "auto", fontSize: 12.5, fontWeight: 700, color: T.text }}>
              <span>Total taxes</span>
              <span />
              <span style={{ textAlign: "right" }}>{fmt(total.before)}</span>
              <span style={{ textAlign: "right" }}>{fmt(total.after)}</span>
              <span style={{ textAlign: "right", color: savings > 0 ? T.green : T.textTertiary }}>{fmt(savings)}</span>
            </div>
          </div>
        </>)}
      </div>
    </TabCard>
  );
}

/* ── Effective rates ────────────────────────────────────────────
   Federal, state and combined: the rate renting, the rate owning,
   and how many points came off. */
export function RateTiles({ T, wide, items, names = SIDES }) {
  const [ref, seen] = useInView(0.3);
  const max = Math.max(...items.map((it) => it.before), 0.0001) * 1.04;
  return (
    <div ref={ref} style={{ display: "grid", gridTemplateColumns: wide ? `repeat(${items.length}, minmax(0, 1fr))` : "minmax(0, 1fr)", fontFamily: FONT }}>
      {items.map((it, i) => {
        const drop = (it.before - it.after) * 100;
        const pct = (v) => `${(v * 100).toFixed(it.digits)}%`;
        return (
          <div key={it.label} style={{ padding: wide ? `2px ${i === items.length - 1 ? 0 : 22}px 2px ${i === 0 ? 0 : 22}px` : `${i === 0 ? 0 : 16}px 0 ${i === items.length - 1 ? 0 : 16}px`, borderLeft: wide && i > 0 ? `1px solid ${T.separator}` : "none", borderTop: !wide && i > 0 ? `1px solid ${T.separator}` : "none", minWidth: 0 }}>
            <div style={overline(it.strong ? T.text : T.textTertiary)}>{it.label}</div>
            <div style={{ display: "flex", alignItems: "baseline", gap: 10, flexWrap: "wrap", marginTop: 8 }}>
              <span style={{ fontSize: it.strong ? 36 : 30, fontWeight: 800, letterSpacing: "-0.035em", lineHeight: 1, color: drop > 0 ? T.green : T.text }}>
                <CountUp value={it.after} format={pct} run={seen} />
              </span>
              <span style={{ fontSize: 13, color: T.textTertiary, textDecoration: drop > 0 ? "line-through" : "none" }}>{pct(it.before)}</span>
              {drop > 0.005 && (
                <span className={`bp-tax-pop${seen ? " in" : ""}`} style={{ transitionDelay: "900ms", fontSize: 11, fontWeight: 700, color: T.green, padding: "2px 8px", borderRadius: 9999, border: `1px solid ${T.green}55` }}>
                  −{drop.toFixed(drop < 1 ? 2 : 1)} pts
                </span>
              )}
            </div>
            <div style={{ marginTop: 12, display: "grid", gap: 5 }}>
              {[
                { name: names[0], v: it.before, color: T.textTertiary, delay: 150 },
                { name: names[1], v: it.after, color: T.green, delay: 450 },
              ].map((b) => (
                <div key={b.name} style={{ display: "grid", gridTemplateColumns: "60px minmax(0, 1fr)", alignItems: "center", gap: 8 }}>
                  <span style={{ fontSize: 11, color: T.textTertiary }}>{b.name}</span>
                  <div style={{ height: 7, borderRadius: 99, background: T.ringTrack || T.separator, overflow: "hidden" }}>
                    <Grow on={seen} pct={(b.v / max) * 100} delay={b.delay} style={{ height: "100%", background: b.color, borderRadius: 99 }} />
                  </div>
                </div>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}
