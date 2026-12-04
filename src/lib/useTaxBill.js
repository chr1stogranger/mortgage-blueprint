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
 *   apply(fields, bill) / restore(snapshot)  write to the scenario
 *
 * status: idle | loading | done | pick | miss | error. Everything is dropped
 * when the address changes: a result only ever describes the home on screen.
 */
export function useTaxBill({ address, city, county, state, enabled, cityRatePct, snapshot, apply, restore }) {
  const where = [address, city, county, state].map((v) => String(v || "").trim()).join("|");
  const canPull = !!enabled && !!parseStreet(address);
  const [st, setSt] = useState({ where: "", status: "idle" });
  const live = useRef({});
  live.current = { where, cityRatePct, snapshot, apply, restore };
  const seq = useRef(0);
  useEffect(() => { seq.current += 1; }, [where]);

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
        live.current.apply?.(fields, data);
        return setSt({ where: at, status: "done", bill: data, fields, before });
      }
      if (data.reason === "pick" && Array.isArray(data.candidates) && data.candidates.length) {
        return setSt({ where: at, status: "pick", candidates: data.candidates.slice(0, 6), county: data.county });
      }
      return setSt({ where: at, status: "miss" });
    } catch {
      if (mine === seq.current) setSt({ where: at, status: "error" });
    }
  }, [canPull, address, city, county, state]);

  const cur = st.where === where ? st : { status: "idle" };
  const undo = useCallback(() => {
    setSt((s) => {
      if (s.status === "done" && s.before) live.current.restore?.(s.before);
      return { where: s.where, status: "idle" };
    });
  }, []);

  return { canPull, status: cur.status, bill: cur.bill || null, fields: cur.fields || null, candidates: cur.candidates || [], pull, undo, canUndo: cur.status === "done" && !!cur.before };
}
