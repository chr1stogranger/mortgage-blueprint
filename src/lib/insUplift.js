// "It's 2023 data": how much to add to the Department of Insurance's latest
// ZIP averages to guess at today's premium (Chris 2026-12-04). An assumption
// the person can change, never data: the reported figure always stays beside
// it. Kept on the device (bp_ins_uplift), and the public map page reads the
// same key (scripts/seo-data/ins-map.client.js), so the docked panel and the
// Blueprint agree.
import { useEffect, useState } from "react";

export const INS_UPLIFT_KEY = "bp_ins_uplift";
export const INS_UPLIFT_DEFAULT = 30;
export const INS_UPLIFT_MAX = 150;
const EVENT = "bp:ins-uplift";

/** A whole percent from 0 to the max; anything unreadable is the default. */
export function cleanUplift(v) {
  if (v === null || v === undefined || v === "") return INS_UPLIFT_DEFAULT;
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(INS_UPLIFT_MAX, Math.max(0, n)) : INS_UPLIFT_DEFAULT;
}

/** The reported yearly average with the assumed increase on top, whole dollars. */
export function upliftAmount(amount, pct) {
  return Math.round(Number(amount) * (1 + cleanUplift(pct) / 100));
}

export function readUplift() {
  try { return cleanUplift(localStorage.getItem(INS_UPLIFT_KEY)); } catch { return INS_UPLIFT_DEFAULT; }
}

export function writeUplift(v) {
  const pct = cleanUplift(v);
  try { localStorage.setItem(INS_UPLIFT_KEY, String(pct)); } catch { /* private mode */ }
  try { window.dispatchEvent(new CustomEvent(EVENT, { detail: pct })); } catch { /* no window */ }
  return pct;
}

/** [pct, setPct], in step across the page (and with the docked map, through storage). */
export function useInsUplift() {
  const [pct, setPct] = useState(readUplift);
  useEffect(() => {
    const on = () => setPct(readUplift());
    window.addEventListener(EVENT, on);
    window.addEventListener("storage", on);
    return () => { window.removeEventListener(EVENT, on); window.removeEventListener("storage", on); };
  }, []);
  return [pct, writeUplift];
}
