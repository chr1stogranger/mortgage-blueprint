// Things a person opens on the page (a chevron, a "How it's calculated", the
// PMI "When it comes off" rules) that the people following them should see
// open too (Chris 2026-12-03: in presentation mode, everything the loan
// officer opens has to open on the client's screen).
//
// Each one is a key. What I have open goes out through presence as
// `ui_open` (sync.setPresenceInfo, so it rides the "here" broadcast, never a
// presence write); while I follow someone in the same scenario, their
// `ui_open` wins over mine for every key they have touched. MortgageBlueprint
// provides the context; a component asks with useSharedOpen(key).
import { createContext, useContext, useEffect, useRef, useState } from "react";

export const SharedOpenContext = createContext(null);

/**
 * The context value MortgageBlueprint provides.
 * @param {object|null} follow  the leader's ui_open, or null when not following
 * @param {(map: object) => void} publish  sends my ui_open map
 * @param {{ current: object }} mineRef  my ui_open map, kept across renders
 */
export function sharedOpenValue(follow, publish, mineRef) {
  return {
    follow,
    report(key, open) {
      const cur = mineRef.current;
      if (!!cur[key] === open) return;
      mineRef.current = { ...cur, [key]: open };
      publish(mineRef.current);
    },
  };
}

/** What a key reads as: the leader's value when following and they set it, else mine. */
export function openFor(key, mine, follow) {
  const f = follow ? follow[key] : undefined;
  return typeof f === "boolean" ? f : !!mine;
}

/**
 * [open, setOpen] for one disclosure, shared with followers.
 * external: an existing [value, setValue] pair to share instead of own state
 * (state that lives in a parent, like the Tax row's "How it's calculated").
 */
export function useSharedOpen(key, init = false, external = null) {
  const ctx = useContext(SharedOpenContext);
  const own = useState(init);
  const [mine, setMine] = external || own;
  // Any change, from a click or from code (a jump that opens it), goes out.
  useEffect(() => { if (key) ctx?.report(key, !!mine); }, [key, mine]); // eslint-disable-line react-hooks/exhaustive-deps
  const open = key ? openFor(key, mine, ctx?.follow) : !!mine;
  const setOpen = (v) => setMine(!!(typeof v === "function" ? v(open) : v));
  return [open, setOpen];
}

/**
 * A set of open rows keyed by id ({ [id]: true }), shared the same way: each
 * id is the key prefix + id. Returns [view, setMap] where view lays the
 * leader's choices over mine.
 */
export function useSharedOpenMap(prefix, [mine, setMine]) {
  const ctx = useContext(SharedOpenContext);
  const prev = useRef({});
  useEffect(() => {
    const now = mine || {};
    for (const k of Object.keys({ ...prev.current, ...now })) ctx?.report(prefix + k, !!now[k]);
    prev.current = now;
  }, [mine]); // eslint-disable-line react-hooks/exhaustive-deps
  return [mergeFollowed(prefix, mine, ctx?.follow), setMine];
}

/** My open map with the leader's keys under this prefix laid over it. */
export function mergeFollowed(prefix, mine, follow) {
  if (!follow) return mine || {};
  const view = { ...(mine || {}) };
  for (const [k, v] of Object.entries(follow)) if (k.startsWith(prefix) && typeof v === "boolean") view[k.slice(prefix.length)] = v;
  return view;
}
