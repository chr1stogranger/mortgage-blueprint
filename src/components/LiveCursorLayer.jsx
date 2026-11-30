import { FONT } from "../lib/fonts.js";
import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { presenceRoot, findByKey, pointAnchor, pointFromAnchor, presenceColor } from "../lib/fieldPresence";

/**
 * LiveCursorLayer — the other person's mouse pointer during live co-editing
 * (Christo 2026-11-30).
 *
 * Screen coordinates would point at the wrong thing (phone vs desktop, a
 * different window width), so the pointer is sent pinned to a control: "40%
 * across the Purchase Price box", or "30px right of the Rate field" when it
 * sits between controls. The other screen redraws it on its own copy of that
 * control. Sent as realtime broadcast (not presence) so a moving mouse never
 * re-renders the Blueprint itself — only this layer.
 *
 * Mouse only: a phone has no pointer to show, so it sends nothing.
 */
const SEND_MS = 100;   // ~10/s, Supabase's default per-client broadcast rate

export default function LiveCursorLayer({ users = [], tab, scenarioId, sendCursor, subscribeCursor }) {
  // ── Send mine ──────────────────────────────────────────────────────────
  const metaRef = useRef({ tab, scenarioId });
  useLayoutEffect(() => { metaRef.current = { tab, scenarioId }; }, [tab, scenarioId]);
  const lastPosRef = useRef(null);       // last mouse x/y over the Blueprint, or null
  const resendRef = useRef(() => {});
  useEffect(() => {
    if (!sendCursor) return;
    let t = null, last = 0, lastSent = '';
    const send = () => {
      t = null; last = Date.now();
      const p = lastPosRef.current;
      const a = p ? pointAnchor(presenceRoot(), p.x, p.y) : null;
      const msg = { tab: metaRef.current.tab, scenario_id: metaRef.current.scenarioId || null, a };
      const s = JSON.stringify(msg);
      if (s === lastSent) return;
      lastSent = s;
      sendCursor(msg);
    };
    const queue = () => { if (!t) t = setTimeout(send, Math.max(0, SEND_MS - (Date.now() - last))); };
    resendRef.current = () => { lastSent = ''; queue(); };
    const onMove = (e) => {
      if (e.pointerType && e.pointerType !== 'mouse') return;
      const root = presenceRoot();
      lastPosRef.current = root && root.contains(e.target) ? { x: e.clientX, y: e.clientY } : null;
      queue();
    };
    const onLeave = (e) => { if (!e.relatedTarget) { lastPosRef.current = null; queue(); } };
    const onHide = () => { lastPosRef.current = null; queue(); };
    document.addEventListener('pointermove', onMove, { passive: true });
    document.addEventListener('mouseout', onLeave);
    window.addEventListener('blur', onHide);
    // Scrolling moves the page under a still mouse: re-anchor.
    window.addEventListener('scroll', queue, { passive: true });
    return () => {
      document.removeEventListener('pointermove', onMove);
      document.removeEventListener('mouseout', onLeave);
      window.removeEventListener('blur', onHide);
      window.removeEventListener('scroll', queue);
      if (t) clearTimeout(t);
      // Leaving the Blueprint (another scenario, unmount): take mine down.
      try { sendCursor({ tab: null, scenario_id: null, a: null }); } catch { /* channel gone */ }
    };
  }, [sendCursor]);
  // A tab or scenario change moves me without the mouse moving.
  useEffect(() => { resendRef.current(); }, [tab, scenarioId]);

  // ── Draw theirs ────────────────────────────────────────────────────────
  const [cursors, setCursors] = useState({});   // email → { name, tab, scenario_id, a }
  useEffect(() => {
    if (!subscribeCursor) return;
    return subscribeCursor((c) => {
      if (!c?.email) return;
      setCursors(prev => ({ ...prev, [c.email]: c }));
    });
  }, [subscribeCursor]);

  const online = new Set(users.map(u => u.email));
  const targets = !subscribeCursor ? [] : Object.values(cursors).filter(c => c.a && online.has(c.email) && c.tab === tab && c.scenario_id === (scenarioId || null));
  const sig = targets.map(c => `${c.email}|${c.a.key}|${c.a.fx ?? ''}|${c.a.fy ?? ''}|${c.a.dx ?? ''}|${c.a.dy ?? ''}`).join(',');

  const [dots, setDots] = useState([]);
  const elsRef = useRef(new Map());
  useEffect(() => {
    if (!targets.length) return;   // render already shows nothing
    let raf = 0, lastResolve = -1e9, prevStr = '';
    elsRef.current = new Map();
    const frame = (now) => {
      // Find each anchor's element when it changes and ~2x/s after (sections
      // expand, lists re-render); measure it every frame (scroll, layout).
      if (now - lastResolve > 500) {
        lastResolve = now;
        const root = presenceRoot();
        const m = new Map();
        for (const c of targets) { const el = findByKey(root, c.a.key); if (el) m.set(c.email, el); }
        elsRef.current = m;
      }
      const headerH = parseFloat(document.documentElement.style.getPropertyValue('--bp-header-h')) || 0;
      const next = [];
      for (const c of targets) {
        const p = pointFromAnchor(elsRef.current.get(c.email), c.a);
        if (!p || p.y < headerH || p.y > window.innerHeight) continue;
        next.push({
          email: c.email, color: presenceColor(c.email),
          name: String(c.name || c.email || '').split(/[\s@]/)[0],
          x: Math.min(Math.max(p.x, 0), window.innerWidth - 12), y: p.y,
        });
      }
      const str = JSON.stringify(next);
      if (str !== prevStr) { prevStr = str; setDots(next); }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig, tab]);

  if (!targets.length || !dots.length) return null;
  return (
    <div aria-hidden="true" style={{ position: 'fixed', inset: 0, pointerEvents: 'none', zIndex: 41 }}>
      {dots.map(d => (
        <div key={d.email} style={{
          position: 'fixed', left: 0, top: 0, transform: `translate(${d.x}px, ${d.y}px)`,
          transition: 'transform 110ms linear', willChange: 'transform',
        }}>
          <svg width="18" height="22" viewBox="0 0 18 22" style={{ display: 'block', filter: 'drop-shadow(0 1px 2px rgba(10,17,32,0.35))' }}>
            <path d="M1.5 1.5 L1.5 17.5 L5.8 13.6 L8.6 20 L11.4 18.8 L8.7 12.6 L14.6 12.4 Z"
              fill={d.color} stroke="#fff" strokeWidth="1.5" strokeLinejoin="round" />
          </svg>
          <div style={{
            position: 'absolute', left: 14, top: 16, padding: '2px 8px', borderRadius: 9999,
            background: d.color, color: '#fff', fontFamily: FONT, fontSize: 11, fontWeight: 600,
            whiteSpace: 'nowrap', boxShadow: '0 2px 6px rgba(10,17,32,0.25)',
          }}>{d.name}</div>
        </div>
      ))}
    </div>
  );
}
