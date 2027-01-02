/**
 * One answer to "is my work saved?", for the top bar (Chris 2027-01-01).
 *
 * It lives outside React state on purpose: a save starts and ends with every
 * edit, and holding it in MortgageBlueprint redrew the whole Blueprint each
 * time. Only the label listens.
 *
 * A failed save is kept as a job until it goes through, also after the person
 * has moved on to another scenario or client:
 *   { key, name, base, state, summary, borrowerId, left, signedOut }
 *   base = what the cloud held, state = what should have been written.
 *   left = the scenario is no longer the one on screen.
 */
import { changedKeys } from '../hooks/useBlueprintSync';

export function createSaveStatus() {
  let s = { pending: false, savedAt: null, refused: false, jobs: [] };
  const subs = new Set();
  const set = (patch) => {
    if (Object.keys(patch).every((k) => patch[k] === s[k])) return;
    s = { ...s, ...patch };
    subs.forEach((fn) => fn());
  };
  let refusedTimer = null;
  const job = (key) => s.jobs.find((j) => j.key === key) || null;
  return {
    get: () => s,
    subscribe: (fn) => { subs.add(fn); return () => subs.delete(fn); },
    job,
    pending: (on) => set({ pending: !!on }),
    /** The whole of `state` was written for `key` (no state = all of it). */
    saved(key, state) {
      const j = job(key);
      const done = !j || !j.left || !state || covers(j, state);
      set({ savedAt: new Date(), jobs: j && done ? s.jobs.filter((x) => x !== j) : s.jobs });
    },
    failed(next) {
      const merged = mergeJob(job(next.key), next);
      set({ jobs: [...s.jobs.filter((j) => j.key !== next.key), merged] });
    },
    drop(key) { if (job(key)) set({ jobs: s.jobs.filter((j) => j.key !== key) }); },
    /** Another scenario is on screen: nothing is on its way for it yet. */
    opened(key) {
      set({
        pending: false, savedAt: null,
        jobs: s.jobs.some((j) => j.key !== key && !j.left) ? s.jobs.map((j) => (j.key !== key && !j.left ? { ...j, left: true } : j)) : s.jobs,
      });
    },
    /** A rename, delete or the like did not go through, and was put back. */
    refuse() {
      clearTimeout(refusedTimer);
      set({ refused: true });
      refusedTimer = setTimeout(() => set({ refused: false }), 5000);
    },
  };
}

/** Does `state` already hold every edit the failed save was carrying? */
export function covers(job, state) {
  if (!job.state) return true;
  const off = new Set(changedKeys(job.state, state));
  return changedKeys(job.base || {}, job.state).every((k) => !off.has(k));
}

/** A second failure for a scenario that was left and opened again keeps the
 *  first one's edits under the new ones. */
function mergeJob(old, next) {
  if (!old?.left || !old.state || !next.state || covers(old, next.state)) return next;
  const state = { ...next.state };
  const newer = new Set(changedKeys(next.base || {}, next.state));
  for (const k of changedKeys(old.base || {}, old.state)) if (!newer.has(k)) state[k] = old.state[k];
  return { ...next, base: old.base, state, left: true };
}

/**
 * What to write for a failed save once its scenario has been left: the row as
 * it is now, with that save's edits, and only where nobody has changed the
 * field since. null = nothing left to write.
 */
export function rowToWrite(job, row) {
  if (!row || !job?.state) return null;
  const moved = new Set(changedKeys(job.base || {}, row));
  const keys = changedKeys(job.base || {}, job.state).filter((k) => !moved.has(k));
  if (!keys.length) return null;
  const out = { ...row };
  for (const k of keys) out[k] = job.state[k];
  return out;
}

const clock = (d) => d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });

/**
 * The words. where: 'cloud' | 'account' | 'device'.
 * tone: 'busy' | 'ok' | 'bad'; `retry` = a click tries again.
 */
export function saveLabel(s, where = 'cloud') {
  if (s.pending) return { tone: 'busy', text: 'Saving…', title: 'Your changes are being saved' };
  if (s.jobs.length) {
    const j = s.jobs.find((x) => !x.left) || s.jobs[0];
    const which = j.left && j.name ? `Your last changes to "${j.name}" are not saved yet.` : j.onDevice
      ? 'Saved on this device, but not in your account yet.' : 'Your last changes are not saved yet.';
    return {
      tone: 'bad', retry: true, text: j.onDevice ? 'Not synced' : 'Not saved', action: 'Try again',
      title: `${which} ${j.signedOut ? 'Your sign-in ran out: sign in again in another tab, then click here.' : 'Keep this page open and click to try again.'}`,
    };
  }
  if (s.refused) return { tone: 'bad', text: "That didn't go through", title: 'Your last change was not made. Try it again.' };
  const at = s.savedAt ? ` at ${clock(s.savedAt)}` : '';
  if (where === 'device') return { tone: 'ok', text: 'Saved on this device', short: 'On this device', title: `Saved on this device only${at}` };
  return { tone: 'ok', text: 'Saved', title: `All changes saved to ${where === 'account' ? 'your account' : 'the cloud'}${at}` };
}
