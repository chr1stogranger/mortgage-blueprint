import React, { useId, useMemo, useState } from "react";
import { FONT, MONO } from "../lib/fonts.js";
import { useWidth } from "../lib/useWidth.js";
import { useTween, useSeen } from "../lib/useTween.js";
import { appreciationPct, equitySeries, crossoverYear, milestoneYears, startLabel, niceTicks, fmtAxis, curvePath, bandPath } from "../lib/equityChart.js";

// The Equity section's two charts and the breakdown between them (Chris
// 2026-12-03). One year is "in hand" at a time: move over either chart, drag
// on a phone, or tap a milestone, and the headline, the breakdown and both
// charts follow it. Nothing is picked until then, and the last year shows.
// The charts draw themselves in the first time they come on screen and glide
// when a number behind them changes; reduced motion gets them still.

const overline = (T) => ({ fontFamily: MONO, fontSize: 10, letterSpacing: "0.14em", textTransform: "uppercase", color: T.textTertiary, fontWeight: 500 });

function Num({ value, ms = 260, fmt }) {
  return fmt(useTween(value, ms));
}

export default function EquityCharts({ T, calc, fmt, salesPrice, appreciationRate, setAppreciationRate, Card }) {
  const uid = useId().replace(/:/g, "");
  const appPct = appreciationPct(appreciationRate);
  const rows = useMemo(
    () => equitySeries({ yearly: calc.yearlyData, price: salesPrice, loan: calc.amortLoan ?? calc.loan, appPct, downPayment: calc.amortDown ?? calc.dp, liens: calc.amortLiens }),
    [calc.yearlyData, salesPrice, calc.amortLoan, calc.loan, appPct, calc.amortDown, calc.dp, calc.amortLiens],
  );
  // The shapes glide to new figures; the readouts count on their own.
  const flat = useMemo(() => rows.flatMap((r) => [r.homeVal, r.bal, r.int, r.prin]), [rows]);
  const glide = useTween(flat, 550);
  const g = glide.length === flat.length ? glide : flat;
  const [seenRef, seen] = useSeen(0.15);
  const p = useTween(seen ? 1 : 0, 1500);
  const drawn = p >= 1;
  const [wRef, w] = useWidth();
  const [hover, setHover] = useState(null);
  const [pin, setPin] = useState(null);

  const n = rows.length, last = n - 1;
  if (n < 2) return null;
  const picked = hover ?? pin;
  const idx = Math.min(last, Math.max(0, picked ?? last));
  const act = rows[idx];
  const countMs = drawn ? 240 : 1300;
  const show = (v) => (seen ? v : 0);
  // Extra payments end the loan before the last charted year.
  const paidOff = rows.find((r) => r.year > 0 && r.bal - (calc.amortLiens || 0) <= 0.01)?.year ?? last;
  const yearLabel = (y) => (y === 0 ? "Today" : y === paidOff ? `Year ${y} · payoff` : y > paidOff ? `Year ${y} · paid off` : `Year ${y}`);

  // ── Equity chart geometry ──
  const W = Math.max(w, 0), H = Math.round(Math.min(290, Math.max(200, W * 0.5)));
  const pad = { t: 26, r: 14, b: 26, l: 46 };
  const cW = Math.max(1, W - pad.l - pad.r), cH = H - pad.t - pad.b;
  const { ticks, top } = niceTicks(Math.max(...rows.map((r) => r.homeVal), 1));
  const x = (i) => pad.l + (i / last) * cW;
  const y = (v) => pad.t + cH - (v / top) * cH;
  const valPts = rows.map((_, i) => [x(i), y(g[i * 4])]);
  const balPts = rows.map((_, i) => [x(i), y(g[i * 4 + 1])]);
  const base = rows.map((_, i) => [x(i), y(0)]);
  const xStep = last >= 15 ? (W < 340 ? 10 : 5) : last > 7 ? 2 : 1;
  const xLabels = rows.map((r) => r.year).filter((yr) => yr % xStep === 0 && !(yr !== last && last - yr < xStep * 0.6));
  if (!xLabels.includes(last)) xLabels.push(last);

  const pick = (i) => (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const at = i(e.clientX - rect.left);
    if (e.pointerType === "mouse") setHover(at); else setPin(at);
  };
  const eqAt = (px) => Math.min(last, Math.max(0, Math.round(((px - pad.l) / cW) * last)));
  const barAt = (px) => Math.min(last, Math.max(1, Math.floor(((px - pad.l) / cW) * last) + 1));
  const surface = (at) => ({
    onPointerMove: pick(at),
    onPointerDown: (e) => {
      const rect = e.currentTarget.getBoundingClientRect(), i = at(e.clientX - rect.left);
      setPin((cur) => (e.pointerType === "mouse" && cur === i ? null : i));
    },
    onPointerLeave: () => setHover(null),
    style: { cursor: "crosshair", touchAction: "pan-y" },
  });

  // ── What the equity is made of ──
  const parts = [
    { label: startLabel(act.start, act.dp), v: Math.max(0, act.start), color: T.blue },
    { label: "Principal paid", v: Math.max(0, act.prinPaid), color: T.green },
    { label: "Appreciation", v: Math.max(0, act.appreciation), color: T.cyan },
  ];
  const partSum = parts.reduce((s, d) => s + d.v, 0) || 1;

  // ── Principal and interest, year by year ──
  const BH = 190, bp = { t: 30, r: 14, b: 26, l: 46 };
  const bH = BH - bp.t - bp.b, band = cW / last;
  const barW = Math.max(2, Math.min(16, band * 0.66));
  const bt = niceTicks(Math.max(...rows.map((r) => r.int + r.prin), 1), 3);
  const by = (v) => bp.t + bH - (v / bt.top) * bH;
  const cross = crossoverYear(rows);
  const payYear = rows[Math.max(1, idx)];

  const stepRate = (d) => setAppreciationRate(Math.min(15, Math.max(0, Math.round((appPct + d) * 10) / 10)));
  // Drawn, not typed: a "−" and a "+" glyph sit at different heights in the font.
  const stepBtn = { background: "none", border: "none", color: T.textSecondary, cursor: "pointer", width: 38, height: 36, padding: 0, display: "flex", alignItems: "center", justifyContent: "center" };
  const stepIcon = (plus) => (
    <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true" style={{ display: "block" }}>
      <path d={plus ? "M1 6H11M6 1V11" : "M1 6H11"} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" fill="none" />
    </svg>
  );
  const dot = (c) => ({ width: 8, height: 8, borderRadius: 9999, background: c, display: "inline-block", flex: "none" });

  return (
    <div ref={seenRef}>
      {/* ── Equity growth ── */}
      <Card pad={18}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 10, flexWrap: "wrap" }}>
          <div style={{ minWidth: 0 }}>
            <div style={overline(T)}>Equity · {yearLabel(act.year)}</div>
            <div style={{ fontSize: 34, fontWeight: 700, color: T.green, letterSpacing: "-0.03em", lineHeight: 1.1, marginTop: 4, fontFamily: FONT }}>
              <Num value={show(act.equity)} ms={countMs} fmt={fmt} />
            </div>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <span style={{ fontSize: 13, color: T.textSecondary, fontWeight: 500 }}>Appreciation</span>
            <div style={{ display: "flex", alignItems: "center", background: T.inputBg, borderRadius: 9999, border: `1px solid ${T.separator}` }}>
              <button aria-label="Lower appreciation rate" onClick={() => stepRate(-0.5)} style={stepBtn}>{stepIcon(false)}</button>
              <span style={{ fontSize: 16, fontWeight: 700, color: T.text, minWidth: 44, textAlign: "center", fontFamily: FONT }}>{appPct}%</span>
              <button aria-label="Raise appreciation rate" onClick={() => stepRate(0.5)} style={stepBtn}>{stepIcon(true)}</button>
            </div>
          </div>
        </div>
        <div style={{ display: "flex", gap: 16, flexWrap: "wrap", marginTop: 8, fontSize: 12, color: T.textSecondary }}>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}><i style={dot(T.green)} />Home value <b style={{ color: T.text, fontWeight: 600 }}><Num value={show(act.homeVal)} ms={countMs} fmt={fmt} /></b></span>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}><i style={dot(T.textTertiary)} />{calc.amortLiens > 0 ? "Loan balances" : "Loan balance"} <b style={{ color: T.text, fontWeight: 600 }}><Num value={show(act.bal)} ms={countMs} fmt={fmt} /></b></span>
        </div>
        <div ref={wRef} style={{ marginTop: 6, height: H }}>
          {W > 0 && (
            <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Home value and loan balance by year. ${yearLabel(act.year)}: equity ${fmt(act.equity)}.`} style={{ display: "block", overflow: "visible" }}>
              <defs>
                <linearGradient id={`${uid}eq`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stopColor={T.green} stopOpacity="0.38" />
                  <stop offset="1" stopColor={T.green} stopOpacity="0.05" />
                </linearGradient>
                <linearGradient id={`${uid}debt`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stopColor={T.textTertiary} stopOpacity="0.2" />
                  <stop offset="1" stopColor={T.textTertiary} stopOpacity="0.03" />
                </linearGradient>
                <linearGradient id={`${uid}line`} gradientUnits="userSpaceOnUse" x1={pad.l} y1="0" x2={pad.l + cW} y2="0">
                  <stop offset="0" stopColor={T.cyan} />
                  <stop offset="1" stopColor={T.green} />
                </linearGradient>
                <clipPath id={`${uid}wipe`}><rect x={pad.l - 6} y={0} width={(cW + 12) * p} height={H} /></clipPath>
              </defs>
              {ticks.map((t) => (
                <g key={t}>
                  <line x1={pad.l} x2={pad.l + cW} y1={y(t)} y2={y(t)} stroke={T.separator} strokeWidth="1" strokeDasharray={t === 0 ? undefined : "2 4"} />
                  <text x={pad.l - 8} y={y(t) + 3.5} textAnchor="end" fill={T.textTertiary} fontSize="10.5" fontFamily={FONT}>{fmtAxis(t)}</text>
                </g>
              ))}
              {xLabels.map((yr) => (
                <text key={yr} x={x(yr)} y={H - 7} textAnchor={yr === 0 ? "start" : yr === last ? "end" : "middle"} fill={T.textTertiary} fontSize="10.5" fontFamily={FONT}>{yr === 0 ? "Today" : `Yr ${yr}`}</text>
              ))}
              <g clipPath={`url(#${uid}wipe)`}>
                <path d={bandPath(balPts, base)} fill={`url(#${uid}debt)`} />
                <path d={bandPath(valPts, balPts)} fill={`url(#${uid}eq)`} />
                <path d={curvePath(balPts)} fill="none" stroke={T.textTertiary} strokeWidth="1.5" strokeLinecap="round" />
                <path d={curvePath(valPts)} fill="none" stroke={`url(#${uid}line)`} strokeWidth="2.75" strokeLinecap="round" />
              </g>
              {/* The year in hand: the gap between the two lines is the equity. */}
              <g style={{ opacity: drawn || picked != null ? 1 : 0, transition: "opacity 0.4s ease" }} pointerEvents="none">
                <line x1={x(idx)} x2={x(idx)} y1={pad.t - 6} y2={y(0)} stroke={T.textTertiary} strokeWidth="1" strokeDasharray="2 3" opacity="0.6" />
                <line x1={x(idx)} x2={x(idx)} y1={valPts[idx][1]} y2={balPts[idx][1]} stroke={T.green} strokeWidth="3" strokeLinecap="round" />
                <circle cx={x(idx)} cy={balPts[idx][1]} r="4" fill={T.card} stroke={T.textTertiary} strokeWidth="2" />
                <circle className="bp-eq-halo" cx={x(idx)} cy={valPts[idx][1]} r="5" fill={T.green} />
                <circle cx={x(idx)} cy={valPts[idx][1]} r="5" fill={T.green} stroke={T.card} strokeWidth="2" />
                <g transform={`translate(${Math.min(pad.l + cW - 22, Math.max(pad.l + 22, x(idx)))},${pad.t - 16})`}>
                  <rect x="-22" y="-9" width="44" height="18" rx="9" fill={T.text} />
                  <text y="3.5" textAnchor="middle" fill={T.card} fontSize="10.5" fontWeight="600" fontFamily={FONT}>{act.year === 0 ? "Today" : `Yr ${act.year}`}</text>
                </g>
              </g>
              <rect x={0} y={0} width={W} height={H} fill="transparent" {...surface(eqAt)} />
            </svg>
          )}
        </div>
        <div style={{ display: "grid", gridTemplateColumns: `repeat(${milestoneYears(last).length}, 1fr)`, gap: 8, marginTop: 12 }}>
          {milestoneYears(last).map((yr) => {
            const on = idx === yr;
            return (
              <button key={yr} className="bp-eq-chip" aria-pressed={on} onClick={() => setPin((cur) => (cur === yr ? null : yr))}
                style={{ textAlign: "left", background: on ? `${T.green}14` : T.inputBg, border: `1px solid ${on ? T.green : "transparent"}`, borderRadius: 12, padding: "9px 12px", cursor: "pointer", fontFamily: FONT, color: T.text, minWidth: 0 }}>
                <div style={overline(T)}>Year {yr}</div>
                <div style={{ fontSize: 16, fontWeight: 700, color: T.green, marginTop: 2, letterSpacing: "-0.02em" }}><Num value={show(rows[yr].equity)} ms={countMs} fmt={(v) => fmt(v, true)} /></div>
              </button>
            );
          })}
        </div>
      </Card>

      {/* ── What that equity is made of ── */}
      <Card pad={18}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8, flexWrap: "wrap", marginBottom: 12 }}>
          <div style={{ fontSize: 14, fontWeight: 600 }}>What that equity is made of</div>
          <div style={overline(T)}>{yearLabel(act.year)}</div>
        </div>
        <div style={{ height: 12, borderRadius: 9999, background: T.inputBg, overflow: "hidden" }}>
          <div style={{ display: "flex", height: "100%", width: `${p * 100}%`, gap: 2 }}>
            {parts.map((d) => <div key={d.label} className="bp-eq-seg" style={{ flex: `0 0 ${(d.v / partSum) * 100}%`, minWidth: 0, background: d.color }} />)}
          </div>
        </div>
        <div style={{ marginTop: 10 }}>
          {parts.map((d) => (
            <div key={d.label} style={{ display: "flex", alignItems: "center", gap: 8, padding: "7px 0", borderBottom: `1px solid ${T.separator}`, fontSize: 13 }}>
              <i style={dot(d.color)} />
              <span style={{ color: T.textSecondary, flex: 1 }}>{d.label}</span>
              <span style={{ color: T.textTertiary, fontSize: 12, minWidth: 38, textAlign: "right" }}>{Math.round((d.v / partSum) * 100)}%</span>
              <span style={{ fontWeight: 600, minWidth: 96, textAlign: "right" }}><Num value={show(d.v)} ms={countMs} fmt={fmt} /></span>
            </div>
          ))}
          <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", paddingTop: 10, fontSize: 13, fontWeight: 600 }}>
            <span>Total equity</span>
            <span style={{ fontSize: 18, fontWeight: 700, color: T.green, letterSpacing: "-0.02em" }}><Num value={show(act.equity)} ms={countMs} fmt={fmt} /></span>
          </div>
        </div>
      </Card>

      {/* ── Principal and interest, year by year ── */}
      <Card pad={18}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8, flexWrap: "wrap" }}>
          <div style={{ fontSize: 14, fontWeight: 600 }}>Where each year's payments go</div>
          <div style={overline(T)}>Year {payYear.year}</div>
        </div>
        <div style={{ display: "flex", gap: 16, flexWrap: "wrap", marginTop: 8, fontSize: 12, color: T.textSecondary }}>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}><i style={dot(T.green)} />Principal <b style={{ color: T.text, fontWeight: 600 }}><Num value={show(payYear.prin)} ms={countMs} fmt={fmt} /></b></span>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}><i style={dot(T.blue)} />Interest <b style={{ color: T.text, fontWeight: 600 }}><Num value={show(payYear.int)} ms={countMs} fmt={fmt} /></b></span>
        </div>
        <div style={{ marginTop: 6, height: BH }}>
          {W > 0 && (
            <svg width={W} height={BH} viewBox={`0 0 ${W} ${BH}`} role="img" aria-label={`Principal and interest paid each year. Year ${payYear.year}: principal ${fmt(payYear.prin)}, interest ${fmt(payYear.int)}.`} style={{ display: "block", overflow: "visible" }}>
              {bt.ticks.map((t) => (
                <g key={t}>
                  <line x1={bp.l} x2={bp.l + cW} y1={by(t)} y2={by(t)} stroke={T.separator} strokeWidth="1" strokeDasharray={t === 0 ? undefined : "2 4"} />
                  <text x={bp.l - 8} y={by(t) + 3.5} textAnchor="end" fill={T.textTertiary} fontSize="10.5" fontFamily={FONT}>{fmtAxis(t)}</text>
                </g>
              ))}
              {cross != null && (() => {
                const cx = bp.l + (cross - 1) * band, right = cx > bp.l + cW * 0.6;
                return (
                  <g style={{ opacity: drawn ? 1 : 0, transition: "opacity 0.5s ease" }}>
                    <line x1={cx} x2={cx} y1={bp.t - 8} y2={by(0)} stroke={T.green} strokeWidth="1" strokeDasharray="3 3" />
                    <text x={cx + (right ? -6 : 6)} y={bp.t - 12} textAnchor={right ? "end" : "start"} fill={T.green} fontSize="10.5" fontWeight="600" fontFamily={FONT}>Principal passes interest · Yr {cross}</text>
                  </g>
                );
              })()}
              {rows.slice(1).map((r, k) => {
                const i = k + 1;
                // Each bar rises a little after the one before it.
                const rise = Math.min(1, Math.max(0, p * 1.7 - (k / last) * 0.7));
                const e = 1 - Math.pow(1 - rise, 3);
                const prin = g[i * 4 + 3] * e, int = g[i * 4 + 2] * e;
                const bx = bp.l + (k + 0.5) * band - barW / 2;
                const yP = by(prin), yI = by(prin + int), rad = Math.max(0, Math.min(3, barW / 2, (yP - yI) / 2));
                return (
                  <g key={r.year} className="bp-eq-bar" style={{ opacity: picked == null || i === idx ? 1 : 0.38 }}>
                    <rect x={bx} y={yP} width={barW} height={Math.max(0, by(0) - yP)} fill={T.green} />
                    {yP - yI > 0.5 && <path d={`M${bx},${yP} V${yI + rad} Q${bx},${yI} ${bx + rad},${yI} H${bx + barW - rad} Q${bx + barW},${yI} ${bx + barW},${yI + rad} V${yP} Z`} fill={T.blue} />}
                  </g>
                );
              })}
              {xLabels.filter((yr) => yr > 0).map((yr) => (
                <text key={yr} x={bp.l + (yr - 0.5) * band} y={BH - 7} textAnchor="middle" fill={T.textTertiary} fontSize="10.5" fontFamily={FONT}>Yr {yr}</text>
              ))}
              <rect x={0} y={0} width={W} height={BH} fill="transparent" {...surface(barAt)} />
            </svg>
          )}
        </div>
        {cross != null && (
          <div style={{ fontSize: 12, color: T.textSecondary, marginTop: 8, lineHeight: 1.45 }}>
            From year {cross} on, more of each payment goes to principal than to interest.
          </div>
        )}
      </Card>
    </div>
  );
}
