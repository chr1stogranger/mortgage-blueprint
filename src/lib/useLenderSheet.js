// The lender's rate sheet for one scenario (Chris 2026-12-17: "i want Peter or
// any licensed LO to be able to update the rate sheet too and i need to be
// able to adjust them too"). Saved on the file through Ops
// (`?_route=lender-sheet`), which gives it to the book's loan officers only,
// comp included. Never on the scenario: the client's link reads that.
//
//   where: "loading"   asking Ops
//          "file"      shared with the book's loan officers
//          "device"    this device only: an assistant, no cloud scenario, or
//                      Ops out of reach
//   mine:  a sheet left on this device from before sharing. It is not sent up
//          by itself: the panel had promised it stayed here. `share()` sends it.

import { useCallback, useEffect, useRef, useState } from "react";
import { authFetch } from "../api.js";
import { loadSheet, saveSheet } from "./lenderPricing.js";

const URL = "/api/pipeline-data?_route=lender-sheet";
const CLOUD = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMPTY = { sheet: null, by: "", at: "", note: "", mine: false };

// `param` "borrower_id" is the file's pricing book (lib/downPricing.js): the
// same store, keyed by the client, holding every sheet priced for them.
export const usePricingBook = (borrowerId) => useLenderSheet(borrowerId, "borrower_id");

export function useLenderSheet(id, param = "scenario_id") {
  const lk = (x) => (param === "borrower_id" ? `file:${x}` : x); // the device copy's key
  const [st, setSt] = useState({ ...EMPTY, id, where: "loading" });
  const live = useRef({ id, rev: 0, busy: false, next: undefined, param, lk });

  const read = useCallback(async (forId, quiet) => {
    const l = live.current;
    const local = forId ? loadSheet(lk(forId)) : null;
    if (!CLOUD.test(String(forId || ""))) { setSt({ ...EMPTY, id: forId, where: "device", sheet: local }); return; }
    try {
      const { doc } = await authFetch(`${URL}&${param}=${forId}`);
      if (live.current !== l || l.busy || l.next !== undefined) return;
      if (quiet && (doc?.rev || 0) === l.rev) return;
      l.rev = doc?.rev || 0;
      setSt({ ...EMPTY, id: forId, where: "file", sheet: doc?.sheet || local, mine: !doc?.sheet && !!local, by: doc?.by || "", at: doc?.at || "" });
    } catch {
      if (live.current === l && !quiet) setSt({ ...EMPTY, id: forId, where: "device", sheet: local });
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    live.current = { id, rev: 0, busy: false, next: undefined, param, lk };
    setSt({ ...EMPTY, id, where: "loading" });
    read(id, false);
    // Someone else may have changed it while this tab was in the background.
    const back = () => { if (document.visibilityState === "visible") read(id, true); };
    document.addEventListener("visibilitychange", back);
    return () => document.removeEventListener("visibilitychange", back);
  }, [id, read]);

  // One save at a time; only the newest waiting one goes next.
  const push = useCallback(async (l) => {
    if (l.busy) return;
    l.busy = true;
    while (l.next !== undefined) {
      const sheet = l.next; l.next = undefined;
      try {
        const { doc } = await authFetch(URL, { method: "PUT", body: { [l.param]: l.id, sheet, rev: l.rev } });
        l.rev = doc.rev;
        saveSheet(l.lk(l.id), null); // the file has it now
        if (live.current === l) setSt((s) => ({ ...s, by: doc.by, at: doc.at, note: "" }));
      } catch (e) {
        const theirs = /someone else/i.test(e?.message || "") ? await authFetch(`${URL}&${l.param}=${l.id}`).catch(() => null) : null;
        if (theirs?.doc) {
          l.next = undefined; l.rev = theirs.doc.rev;
          if (live.current === l) setSt((s) => ({ ...s, sheet: theirs.doc.sheet, by: theirs.doc.by, at: theirs.doc.at, note: `${theirs.doc.by || "Someone else"} changed this sheet a moment ago. This is the latest one.` }));
        } else {
          saveSheet(l.lk(l.id), sheet);
          if (live.current === l) setSt((s) => ({ ...s, note: "Not saved to the file yet: kept on this device. Change it again to retry." }));
        }
      }
    }
    l.busy = false;
  }, []);

  const save = useCallback((sheet) => {
    const l = live.current;
    setSt((s) => ({ ...s, sheet, mine: false, note: "" }));
    if (st.where === "file") { l.next = sheet; push(l); } else saveSheet(l.lk(l.id), sheet);
  }, [st.where, push]);

  // A leftover on this device stays private while it is edited, until shared.
  const keepMine = useCallback((sheet) => { saveSheet(live.current.lk(live.current.id), sheet); setSt((s) => ({ ...s, sheet, mine: !!sheet })); }, []);

  const ready = st.id === id;
  return {
    sheet: ready ? st.sheet : null, where: ready ? st.where : "loading", by: st.by, at: st.at, note: ready ? st.note : "", mine: ready && st.mine,
    save: st.mine ? keepMine : save, replace: save, share: () => save(st.sheet),
  };
}
