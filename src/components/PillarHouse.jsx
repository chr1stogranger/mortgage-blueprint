import React, { useEffect, useRef, useState } from "react";
import { HOUSE_SEEN } from "../lib/pillarPulse.js";

// The Pre-Qualified house (Chris 2026-12-02). Every pillar cleared builds
// more of it on a blueprint-paper lot: foundation, framing, walls, roof.
// Clear them all and it becomes a home: lawn, lit windows, a front door,
// smoke from the chimney and the key. Same isometric build as the
// "hello to keys" section on christogranger.com, driven by a stage number
// instead of scroll.
//
// `built` is 0 to 5. Parts switch on by stage with CSS transitions (classes
// in index.css under .bp-house), each delayed so a jump of several stages
// plays in order. Nothing here runs on requestAnimationFrame, so it also
// builds in a background tab.

const U = 17, OX = 205, OY = 80;
const CX = Math.cos(Math.PI / 6) * U, CY = 0.5 * U;
const P = (x, y, z = 0) => [OX + (x - y) * CX, OY + (x + y) * CY - z * U];
const f1 = (n) => Math.round(n * 10) / 10;
const pts = (a) => a.map((q) => { const s = P(q[0], q[1], q[2] || 0); return `${f1(s[0])},${f1(s[1])}`; }).join(" ");
const lerp3 = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

// House footprint on the 12 x 12 lot, slab top, eave height, roof rise.
const hx0 = 2.8, hx1 = 8.4, hy0 = 3.4, hy1 = 8.2, B0 = 0.35, H = 4, R = 2.5;
const W = hx1 - hx0, D = hy1 - hy0, yc = (hy0 + hy1) / 2, ov = 0.38, zE = H - ov * (R / (D / 2));
const STAGE_MS = 520;

const BLUEPRINT = { top: "#3565EE", left: "#2648B8", right: "#1E3B9C" };
const LAWN = { top: "#C7EBD4", left: "#93C9A9", right: "#7DB894" };

// Module-level on purpose: a component declared inside PillarHouse would be a
// new type on every render and remount, and a remount kills the transitions.
const Stage = React.createContext({ shown: -1, dl: () => "0ms" });
const cls = (base, p) => `${base}${p.on ? " on" : ""}`;
// A group that leaves once stage `at` arrives.
function X({ at, o = 0.1, children }) {
  const { shown, dl } = React.useContext(Stage);
  return <g className={`ph-x${shown >= at ? " gone" : ""}`} style={{ transitionDelay: dl(at, o) }}>{children}</g>;
}
function Line({ a, b, p, className = "", ...rest }) {
  const s = P(a[0], a[1], a[2] || 0), e = P(b[0], b[1], b[2] || 0);
  return <line x1={f1(s[0])} y1={f1(s[1])} x2={f1(e[0])} y2={f1(e[1])} pathLength="1" className={p ? cls(`ph-draw ${className}`, p) : className || undefined} style={p ? { transitionDelay: p.d } : undefined} {...rest} />;
}
function Face({ a, fill, ...rest }) {
  return <polygon points={pts(a)} fill={fill} stroke={fill} strokeWidth="0.7" strokeLinejoin="round" {...rest} />;
}
function Box({ xs, ys, zs, t, l, r }) {
  const [x0, x1] = xs, [y0, y1] = ys, [z0, z1] = zs;
  return (<>
    <Face a={[[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]]} fill={l} />
    <Face a={[[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]]} fill={r} />
    <Face a={[[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]]} fill={t} />
  </>);
}
function G({ kind, p, from: drop, children }) {
  return <g className={cls(kind, p)} style={{ transitionDelay: p.d, ...(drop ? { "--from": drop } : null) }}>{children}</g>;
}

export default function PillarHouse({ built = 0, style }) {
  const ref = useRef(null);
  // `shown` is the stage on screen (-1 = nothing drawn yet), `from` the stage
  // it was showing before the last change: delays are counted from there.
  const [st, setSt] = useState({ shown: -1, from: -1 });
  // The house builds while it is on screen (always, where the browser can't
  // tell us). A pillar cleared further down the page waits: the stage it adds
  // plays when the house is next in view, which is where the top bar's pulsing
  // pillar chip sends a tap (lib/pillarPulse.js).
  const [seen, setSeen] = useState(() => typeof IntersectionObserver === "undefined");
  const still = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;

  useEffect(() => {
    if (typeof IntersectionObserver === "undefined" || !ref.current) return undefined;
    const io = new IntersectionObserver((es) => { setSeen(es[es.length - 1].isIntersecting); }, { threshold: HOUSE_SEEN });
    io.observe(ref.current);
    return () => io.disconnect();
  }, []);
  // Follow `built` while seen. Set during render (React's derived-state
  // pattern): the stage before it is already on screen, so the change animates.
  if (seen && st.shown !== built) setSt({ shown: built, from: st.shown });

  const { shown, from } = st;
  const done = shown >= 5;
  // When a part of stage `s` starts, `o` of a stage later.
  const dl = (s, o = 0) => (still || s <= from ? "0ms" : `${Math.round((s - from - 1 + o) * STAGE_MS)}ms`);
  const on = (s, o) => ({ on: shown >= s, d: dl(s, o) });

  const lot = done ? LAWN : BLUEPRINT;
  const lotStyle = (fill) => ({ fill, transition: still ? "none" : "fill 0.9s ease", transitionDelay: dl(5, 0) });

  const z = 0.01;
  const planLines = [
    [[hx0, hy1], [hx1, hy1]], [[hx1, hy1], [hx1, hy0]], [[hx1, hy0], [hx0, hy0]], [[hx0, hy0], [hx0, hy1]],
    [[5.9, hy0], [5.9, hy1]], [[hx0, 6], [5.9, 6]], [[5.9, 5.2], [hx1, 5.2]],
  ];
  const wallWire = [
    [[hx0, hy1, 0], [hx0, hy1, H]], [[hx1, hy1, 0], [hx1, hy1, H]], [[hx1, hy0, 0], [hx1, hy0, H]],
    [[hx0, hy1, H], [hx1, hy1, H]],
  ];
  const roofWire = [
    [[hx1, hy1, H], [hx1, yc, H + R]], [[hx1, yc, H + R], [hx1, hy0, H]],
    [[hx1, yc, H + R], [hx0, yc, H + R]], [[hx0, yc, H + R], [hx0, hy1, H]],
  ];
  const wire = (segs, base) => segs.map((s, i) => ["u", "o"].map((c) => <Line key={`${i}${c}`} a={s[0]} b={s[1]} p={on(0, base + i * 0.06)} className={`wire-${c}`} />));
  const RX = [0, 1, 2, 3, 4, 5].map((i) => hx0 + (W / 5) * i);

  const rA = [hx0 - ov, hy1 + ov, zE], rB = [hx1 + ov, hy1 + ov, zE], rC = [hx1 + ov, yc, H + R + 0.02], rD = [hx0 - ov, yc, H + R + 0.02], rE = [hx1 + ov, hy0 - ov, zE];
  const dz = (q) => [q[0], q[1], q[2] - 0.27];

  const TRIM = "#0B2545";
  const win = (plane, c, a0, a1, z0, z1, o) => {
    const q = plane === "y" ? (a, zz) => [a, c, zz] : (a, zz) => [c, a, zz];
    const m1 = [P(...q((a0 + a1) / 2, z0)), P(...q((a0 + a1) / 2, z1))], m2 = [P(...q(a0, (z0 + z1) / 2)), P(...q(a1, (z0 + z1) / 2))];
    return (
      <G kind="ph-pop ph-popc" p={on(5, o)}>
        <polygon points={pts([q(a0, z0), q(a1, z0), q(a1, z1), q(a0, z1)])} className="pane" stroke={TRIM} strokeWidth="1.4" strokeLinejoin="round" />
        {[m1, m2].map((m, i) => <line key={i} x1={f1(m[0][0])} y1={f1(m[0][1])} x2={f1(m[1][0])} y2={f1(m[1][1])} stroke={TRIM} strokeWidth="1" />)}
      </G>
    );
  };

  const ridge = P(5.6, yc, H + R), smokeAt = P(3.9, 4.7, 7.5), knob = P(hx1, 6.56, 1.55), tree = P(1.7, 10.3);

  return (
    <Stage.Provider value={{ shown, dl }}>
    <div ref={ref} className={`bp-house${still ? " still" : ""}${done ? " home" : ""}`} style={style}>
      <svg viewBox="0 0 410 300" role="img" aria-label={done ? "A finished home with the lights on" : `A house being built, stage ${Math.max(0, shown)} of 5`} style={{ display: "block", width: "100%", height: "auto" }}>
        <ellipse cx="205" cy="286" rx="150" ry="9" fill="#0B2545" opacity="0.1" />

        {/* The lot: blueprint paper while building, a lawn once it is a home. */}
        <polygon points={pts([[0, 12, 0], [12, 12, 0], [12, 12, -0.7], [0, 12, -0.7]])} style={lotStyle(lot.left)} />
        <polygon points={pts([[12, 0, 0], [12, 12, 0], [12, 12, -0.7], [12, 0, -0.7]])} style={lotStyle(lot.right)} />
        <polygon points={pts([[0, 0], [12, 0], [12, 12], [0, 12]])} style={lotStyle(lot.top)} />
        <X at={5} o={0}>
          {Array.from({ length: 11 }, (_, i) => i + 1).map((i) => (<React.Fragment key={i}>
            <Line a={[i, 0]} b={[i, 12]} stroke="#fff" strokeWidth="0.7" opacity="0.28" />
            <Line a={[0, i]} b={[12, i]} stroke="#fff" strokeWidth="0.7" opacity="0.28" />
          </React.Fragment>))}
        </X>
        <Line a={[0, 12]} b={[12, 12]} stroke="#fff" strokeWidth="1.2" opacity="0.55" />
        <Line a={[12, 12]} b={[12, 0]} stroke="#fff" strokeWidth="1.2" opacity="0.3" />

        {/* The plans, drawn on the lot. */}
        <X at={5} o={0}>
          {planLines.map((s, i) => <Line key={i} a={[s[0][0], s[0][1], z]} b={[s[1][0], s[1][1], z]} p={on(0, i * 0.05)} className="plan" />)}
        </X>

        {/* 1 · foundation */}
        <G kind="ph-drop" p={on(1, 0.05)} from="-60px">
          <Box xs={[hx0 - 0.25, hx1 + 0.25]} ys={[hy0 - 0.25, hy1 + 0.25]} zs={[0, B0]} t="#F2F4F8" l="#D5DBE6" r="#C0C9D7" />
        </G>

        {/* 2 · framing, far side first so it shows through */}
        <X at={4} o={0.35}>
          <g className="frame back">
            <Line a={[hx0, hy0, B0]} b={[hx0, hy0, H]} p={on(2, 0.02)} />
            <Line a={[hx0, hy0, H]} b={[hx1, hy0, H]} p={on(2, 0.25)} />
            <Line a={[hx0, hy0, H]} b={[hx0, hy1, H]} p={on(2, 0.25)} />
            {RX.map((x, i) => <Line key={i} a={[x, hy0, H]} b={[x, yc, H + R]} p={on(2, 0.4 + i * 0.03)} />)}
          </g>
        </X>

        {/* The house as a wireframe: what is still to build. */}
        <X at={3} o={0.05}>{wire(wallWire, 0.35)}</X>
        <X at={4} o={0.3}>{wire(roofWire, 0.6)}</X>

        {/* 5 · stepping stones to the door */}
        {[[8.62, 9.3], [9.55, 10.25], [10.5, 11.2], [11.4, 11.95]].map((xs, i) => (
          <G key={i} kind="ph-pop" p={on(5, 0.3 + i * 0.07)}><Box xs={xs} ys={[6.35, 7.35]} zs={[0, 0.1]} t="#F1F3F8" l="#B4BFCF" r="#B4BFCF" /></G>
        ))}

        {/* The chimney sits behind the ridge, so it is drawn before the roof. */}
        <G kind="ph-drop" p={on(4, 0)} from="-60px">
          <Box xs={[3.5, 4.3]} ys={[4.3, 5.1]} zs={[4.6, 7.1]} t="#F4F6FA" l="#F4F6FA" r="#D9DFEA" />
          <Box xs={[3.42, 4.38]} ys={[4.22, 5.18]} zs={[7.1, 7.34]} t={TRIM} l={TRIM} r={TRIM} />
        </G>

        <X at={3} o={0.1}>
          <g className="frame">
            {Array.from({ length: 9 }, (_, i) => hx0 + (W / 8) * i).map((x, i) => <Line key={`s${i}`} a={[x, hy1, B0]} b={[x, hy1, H]} p={on(2, 0.04 + i * 0.03)} />)}
            {Array.from({ length: 7 }, (_, j) => hy0 + (D / 6) * j).map((y, j) => <Line key={`g${j}`} a={[hx1, y, B0]} b={[hx1, y, H + R * (1 - Math.abs(y - yc) / (D / 2))]} p={on(2, 0.16 + j * 0.03)} />)}
            <Line a={[hx0, hy1, H]} b={[hx1, hy1, H]} p={on(2, 0.3)} />
            <Line a={[hx1, hy1, H]} b={[hx1, hy0, H]} p={on(2, 0.36)} />
          </g>
        </X>
        <X at={4} o={0.4}>
          <g className="frame">
            <Line a={[hx0, yc, H + R]} b={[hx1, yc, H + R]} p={on(2, 0.44)} />
            {RX.map((x, i) => <Line key={i} a={[x, hy1, H]} b={[x, yc, H + R]} p={on(2, 0.46 + i * 0.03)} />)}
          </g>
        </X>

        {/* 3 · walls */}
        <G kind="ph-drop" p={on(3, 0.05)} from="-110px">
          <Face a={[[hx0, hy1, B0], [hx1, hy1, B0], [hx1, hy1, H], [hx0, hy1, H]]} fill="#FCFDFF" />
        </G>
        <G kind="ph-drop" p={on(3, 0.25)} from="-110px">
          <Face a={[[hx1, hy0, B0], [hx1, hy1, B0], [hx1, hy1, H], [hx1, yc, H + R], [hx1, hy0, H]]} fill="#E1E8F3" />
        </G>

        {/* 5 · windows with the lights on, and the front door */}
        {win("y", hy1, 3.6, 4.9, 1.35, 2.85, 0.05)}
        {win("y", hy1, 6.3, 7.6, 1.35, 2.85, 0.12)}
        {win("x", hx1, 4.1, 5.4, 1.35, 2.85, 0.19)}
        {win("x", hx1, 5.35, 6.25, 3.75, 4.75, 0.26)}
        <G kind="ph-pop" p={on(5, 0.16)}>
          <polygon points={pts([[hx1, 6.3, B0], [hx1, 7.4, B0], [hx1, 7.4, 2.8], [hx1, 6.3, 2.8]])} fill="#3B6BF5" stroke={TRIM} strokeWidth="1.4" strokeLinejoin="round" />
          <circle cx={f1(knob[0])} cy={f1(knob[1])} r="1.4" fill="#fff" />
        </G>

        {/* 4 · roof */}
        <G kind="ph-drop" p={on(4, 0.1)} from="-130px">
          <Face a={[rA, rB, rC, rD]} fill="#1C3D73" />
          {[0.25, 0.5, 0.75].map((t) => <Line key={t} a={lerp3(rA, rD, t)} b={lerp3(rB, rC, t)} stroke="#fff" strokeWidth="1" opacity="0.11" />)}
          <Face a={[rB, rC, rE, dz(rE), dz(rC), dz(rB)]} fill={TRIM} />
          <Face a={[rA, rB, dz(rB), dz(rA)]} fill={TRIM} />
          <Line a={rD} b={rC} stroke="#fff" strokeWidth="1.2" opacity="0.25" strokeLinecap="round" />
        </G>

        {/* 5 · shrubs along the front, a tree, smoke, the key */}
        {[[3.1, 8.85, 7], [5.5, 8.9, 8.5], [8.0, 8.95, 6.2]].map((b, i) => {
          const s = P(b[0], b[1], 0.3);
          return (<G key={i} kind="ph-pop" p={on(5, 0.4 + i * 0.07)}>
            <circle cx={f1(s[0])} cy={f1(s[1])} r={b[2]} fill="#2F9E67" />
            <circle cx={f1(s[0] + b[2] * 0.7)} cy={f1(s[1] + 2)} r={b[2] * 0.72} fill="#49B87F" />
          </G>);
        })}
        <G kind="ph-pop" p={on(5, 0.5)}>
          <line x1={f1(tree[0])} y1={f1(tree[1])} x2={f1(tree[0])} y2={f1(tree[1] - 36)} stroke="#8A5A2B" strokeWidth="5" strokeLinecap="round" />
          <circle cx={f1(tree[0])} cy={f1(tree[1] - 50)} r="24" fill="#2F9E67" />
          <circle cx={f1(tree[0] + 12)} cy={f1(tree[1] - 62)} r="18" fill="#49B87F" />
          <circle cx={f1(tree[0] - 8)} cy={f1(tree[1] - 68)} r="11" fill="#7AD3A3" />
        </G>
        <g className={cls("ph-fade smoke", on(5, 0.9))} style={{ transitionDelay: dl(5, 0.9) }}>
          {[0, 1, 2].map((i) => <circle key={i} cx={f1(smokeAt[0])} cy={f1(smokeAt[1])} r="5.5" style={{ animationDelay: `${i * 1.05}s` }} />)}
        </g>
        <g transform={`translate(${f1(ridge[0])} ${f1(ridge[1] - 46)})`}>
          <G kind="ph-pop ph-popc" p={on(5, 0.75)}>
            <circle r="19" fill="#F4C24A" stroke="#fff" strokeWidth="2.6" />
            <g transform="rotate(-38)">
              <circle cx="-5" cy="0" r="4.2" fill="none" stroke="#fff" strokeWidth="2.6" />
              <path d="M-0.8 0H10M6.4 0V4M9.8 0V3.3" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" />
            </g>
            {[[-29, -13, 1], [27, -18, 0.8], [31, 11, 0.6]].map((s, i) => (
              <g key={i} transform={`translate(${s[0]} ${s[1]}) scale(${s[2]})`}><path d="M0-7Q1-1 7 0Q1 1 0 7Q-1 1-7 0Q-1-1 0-7Z" className="spark" style={{ animationDelay: `${i * 0.4}s` }} /></g>
            ))}
          </G>
        </g>
      </svg>
    </div>
    </Stage.Provider>
  );
}
