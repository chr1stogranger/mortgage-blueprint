import { useCallback, useEffect, useRef, useState } from "react";
import { apiUrl } from "../apiBase";
import { billToFields, parseStreet } from "./taxBill.js";

/**
 * "Pull the tax bill": the current owner's bill for the property address,
 * from /api/tax-bill (the county's own bill where it can be read, else the
 * listing record's tax history). Rules in lib/taxBill.js.
 *
 *   enabled      the person may edit the tax fields
 *   cityRatePct  the Blueprint's own rate for the city (to estimate with)
 *   snapshot()   → the fields as they are now, kept for Undo
 *   apply(fields, bill) / restore(snapshot)  write to the scenario; apply
 *                answers { noted } when it also kept the pull on the Notes page
 *
 * A bill in hand can be dropped in instead (`read(file)`, a PDF or a photo):
 * /api/tax-bill-read copies the figures off it. `canRead` is false until that
 * reader is switched on. A bill for another house number waits for a yes
 * (status "confirm", then `confirm()`).
 *
 * status: idle | loading | reading | done | pick | confirm | miss | unread |
 * error. `why` says why a file was not read. Everything is dropped
 * when the address changes: a result only ever describes the home on screen.
 */
// Is the reader switched on? Asked once per page load.
let readerOn = null;
const askReader = () => (readerOn ||= fetch(apiUrl("/api/tax-bill-read")).then((r) => (r.ok ? r.json() : null)).then((d) => !!d?.on).catch(() => false));

const MAX_FILE = 3_000_000;
const FILE_TYPES = ["application/pdf", "image/jpeg", "image/png", "image/webp"];

export const toBase64 = (blob) => new Promise((done, fail) => {
  const fr = new FileReader();
  fr.onload = () => done(String(fr.result).split(",")[1] || "");
  fr.onerror = () => fail(fr.error);
  fr.readAsDataURL(blob);
});

// A phone photo is several megabytes: scale it to 2,200px on the long side.
export async function shrinkPhoto(file) {
  const img = await createImageBitmap(file);
  const k = Math.min(1, 2200 / Math.max(img.width, img.height));
  const c = document.createElement("canvas");
  c.width = Math.round(img.width * k);
  c.height = Math.round(img.height * k);
  c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
  return new Promise((done) => c.toBlob(done, "image/jpeg", 0.85));
}

export function useTaxBill({ address, city, county, state, enabled, cityRatePct, snapshot, apply, restore }) {
  const where = [address, city, county, state].map((v) => String(v || "").trim()).join("|");
  const canPull = !!enabled && !!parseStreet(address);
  const [st, setSt] = useState({ where: "", status: "idle" });
  const live = useRef({});
  live.current = { where, cityRatePct, snapshot, apply, restore };
  const seq = useRef(0);
  useEffect(() => { seq.current += 1; }, [where]);
  const [canRead, setCanRead] = useState(false);
  useEffect(() => {
    if (!canPull) return undefined;
    let alive = true;
    askReader().then((on) => { if (alive) setCanRead(on); });
    return () => { alive = false; };
  }, [canPull]);

  const pull = useCallback(async (asmt) => {
    if (!canPull) return;
    const at = live.current.where;
    const mine = ++seq.current;
    setSt({ where: at, status: "loading" });
    try {
      // A free-typed full address ("12 Oak St, Napa, CA") names its own city;
      // the Blueprint's city may still be the last ZIP's. The lookup reads it.
      const typedFull = String(address).split(",").length > 2;
      const q = new URLSearchParams(typedFull ? { address: String(address).trim() }
        : { address: String(address).trim(), city: String(city || ""), county: String(county || ""), state: String(state || "") });
      if (asmt) q.set("asmt", asmt);
      const r = await fetch(apiUrl(`/api/tax-bill?${q}`));
      const data = r.ok ? await r.json() : null;
      if (mine !== seq.current) return; // the address moved on, or a newer pull
      if (!data) return setSt({ where: at, status: "error" });
      if (data.ok) {
        const fields = billToFields(data, { cityRatePct: live.current.cityRatePct });
        if (!fields) return setSt({ where: at, status: "miss" });
        const before = live.current.snapshot?.() ?? null;
        const out = live.current.apply?.(fields, data);
        return setSt({ where: at, status: "done", bill: data, fields, before, noted: !!out?.noted });
      }
      if (data.reason === "pick" && Array.isArray(data.candidates) && data.candidates.length) {
        return setSt({ where: at, status: "pick", candidates: data.candidates.slice(0, 6), county: data.county });
      }
      return setSt({ where: at, status: "miss" });
    } catch {
      if (mine === seq.current) setSt({ where: at, status: "error" });
    }
  }, [canPull, address, city, county, state]);

  // Fill from a bill the reader copied, keeping what was there for Undo.
  const fill = (at, data) => {
    const fields = billToFields(data, { cityRatePct: live.current.cityRatePct });
    if (!fields) return setSt({ where: at, status: "unread", why: "unclear" });
    const before = live.current.snapshot?.() ?? null;
    const out = live.current.apply?.(fields, data);
    return setSt({ where: at, status: "done", bill: data, fields, before, noted: !!out?.noted });
  };

  const read = useCallback(async (file) => {
    if (!canPull || !file) return;
    const at = live.current.where;
    const mine = ++seq.current;
    if (!FILE_TYPES.includes(file.type)) return setSt({ where: at, status: "unread", why: "type" });
    setSt({ where: at, status: "reading" });
    try {
      const photo = file.type !== "application/pdf";
      const blob = photo && file.size > 900_000 ? await shrinkPhoto(file) : file;
      if (!blob || blob.size > MAX_FILE) { if (mine === seq.current) setSt({ where: at, status: "unread", why: "big" }); return; }
      const r = await fetch(apiUrl("/api/tax-bill-read"), {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ file: await toBase64(blob), type: blob.type || file.type, address: String(address || "") }),
      });
      const data = await r.json().catch(() => null);
      if (mine !== seq.current) return;
      if (r.status === 429) return setSt({ where: at, status: "unread", why: "busy" });
      if (!data) return setSt({ where: at, status: "error" });
      if (!data.ok) return setSt(data.reason === "error" ? { where: at, status: "error" } : { where: at, status: "unread", why: data.reason });
      if (data.situsMatch === false) return setSt({ where: at, status: "confirm", bill: data });
      return fill(at, data);
    } catch {
      if (mine === seq.current) setSt({ where: at, status: "error" });
    }
  }, [canPull, address]);

  const confirm = () => {
    if (st.status === "confirm" && st.bill && st.where === where) fill(st.where, st.bill);
  };

  const cur = st.where === where ? st : { status: "idle" };
  // restore writes to the scenario, so it runs here and not inside the updater
  // (React may call an updater twice, and a setState inside one is a no-op).
  const undo = useCallback(() => {
    if (st.status === "done" && st.before) live.current.restore?.(st.before);
    setSt({ where: st.where, status: "idle" });
  }, [st]);

  return {
    canPull, status: cur.status, bill: cur.bill || null, fields: cur.fields || null, candidates: cur.candidates || [], pull, undo, canUndo: cur.status === "done" && !!cur.before,
    canRead: canPull && canRead, read, confirm, why: cur.why || "", noted: !!cur.noted,
  };
}
