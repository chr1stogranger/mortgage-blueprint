/**
 * presenceRoom — who else is in this client's Blueprint, and where.
 *
 * One Supabase Realtime room per borrower (`presence:borrower:<id>`), shared
 * by every scenario in their file.
 *
 * Two lanes, on purpose (Christo 2026-12-01: he and Gina were in Edgar's file
 * together and neither saw the other):
 *
 *   - PRESENCE says who is here. Supabase closes the channel of any client
 *     that updates presence more than a handful of times in a few seconds
 *     ("Client presence rate limit exceeded": measured 2026-12-01, six
 *     updates 250ms apart close it, one every 5.5s is fine). Scroll position
 *     went out through presence four times a second, so anyone who scrolled
 *     dropped out of the room for good: no avatar, no pointer. Presence is
 *     now written when I join and at most once every PRESENCE_GAP_MS after.
 *   - BROADCAST ("here") carries where I am right now: scenario, tab, field,
 *     scroll, tax panel. No such limit. Sent on every change, and again
 *     whenever someone new shows up, so they don't wait for my next move.
 *
 * Each person's row is the presence payload with their newest "here" laid
 * over it (`rev` decides which is newer). A client from before this sends
 * only presence, and still shows.
 *
 * If the server closes the channel anyway, the room reopens itself.
 */

export const PRESENCE_GAP_MS = 15000;   // slow lane: one presence write per 15s at most
export const STATE_MS = 150;            // fast lane: coalesce rapid changes into one message
const REOPEN_MS = [1000, 3000, 10000, 30000];

const same = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b);

export function createPresenceRoom(supabase, roomId, userInfo, location, onPresenceChange, onCursor) {
  if (!supabase) return { channel: null, track: () => {}, sendCursor: () => {}, unsubscribe: () => {} };

  const topic = `presence:borrower:${roomId}`;
  const tabKey = `${userInfo.email || 'anonymous'}#${Math.random().toString(36).slice(2, 10)}`;

  let current = { scenario_id: location?.scenarioId || null, scenario_name: location?.scenarioName || '' };
  let rev = 0;               // bumps on every real change of `current`
  let presenceRev = -1;      // the rev presence last carried
  let lastPresenceAt = 0;
  let channel = null;
  let subscribed = false;
  let closedByUs = false;
  let stateTimer = null, presenceTimer = null, reopenTimer = null, reopenTries = 0;
  let known = new Set();     // presence keys seen at the last sync
  const remote = new Map();  // presence key → that tab's newest "here"

  const payload = () => ({
    email: userInfo.email,
    name: userInfo.name,
    avatar_url: userInfo.avatarUrl,
    user_type: userInfo.userType,
    ...current,
    rev,
    online_at: new Date().toISOString(),
  });

  const emit = () => {
    const state = channel ? channel.presenceState() : {};
    const users = [];
    for (const [key, presences] of Object.entries(state)) {
      if (!presences.length) continue;
      const p = presences[presences.length - 1];
      const r = remote.get(key);
      users.push(r && (r.rev ?? 0) >= (p.rev ?? -1) ? { ...p, ...r } : p);
    }
    for (const key of [...remote.keys()]) if (!state[key]) remote.delete(key);
    onPresenceChange(users);
  };

  const writePresence = () => {
    presenceTimer = null;
    if (!subscribed || presenceRev === rev) return;
    presenceRev = rev;
    lastPresenceAt = Date.now();
    channel.track(payload());
  };
  const queuePresence = () => {
    if (presenceTimer || !subscribed || presenceRev === rev) return;
    presenceTimer = setTimeout(writePresence, Math.max(0, PRESENCE_GAP_MS - (Date.now() - lastPresenceAt)));
  };
  const sendState = () => {
    stateTimer = null;
    if (!subscribed) return;
    channel.send({ type: 'broadcast', event: 'here', payload: { key: tabKey, ...payload() } });
    queuePresence();
  };
  const queueState = () => { if (!stateTimer) stateTimer = setTimeout(sendState, STATE_MS); };

  const reopen = () => {
    if (closedByUs || reopenTimer) return;
    const wait = REOPEN_MS[Math.min(reopenTries, REOPEN_MS.length - 1)];
    reopenTries += 1;
    reopenTimer = setTimeout(() => { reopenTimer = null; if (!closedByUs) open(); }, wait);
  };

  function open() {
    const ch = supabase.channel(topic, { config: { presence: { key: tabKey } } });
    channel = ch;
    known = new Set();
    ch
      .on('presence', { event: 'sync' }, () => {
        if (ch !== channel) return;
        const keys = new Set(Object.keys(ch.presenceState()));
        // Someone new: tell them where I am now, not as of my last presence write.
        let newcomer = false;
        for (const k of keys) if (k !== tabKey && !known.has(k)) newcomer = true;
        known = keys;
        if (newcomer) queueState();
        emit();
      })
      .on('broadcast', { event: 'here' }, ({ payload: p }) => {
        if (ch !== channel || !p?.key || p.key === tabKey) return;
        const prev = remote.get(p.key);
        if (prev && (prev.rev ?? 0) > (p.rev ?? 0)) return;
        const { key, ...rest } = p;
        remote.set(key, rest);
        emit();
      })
      // Live cursors ride broadcast too: they change many times a second,
      // and a change in who's here re-renders the whole Blueprint.
      .on('broadcast', { event: 'cursor' }, ({ payload: p }) => { if (p && p.email !== userInfo.email) onCursor?.(p); })
      .subscribe((status) => {
        if (ch !== channel || closedByUs) return;
        if (status === 'SUBSCRIBED') {
          subscribed = true;
          presenceRev = rev;
          lastPresenceAt = Date.now();
          ch.track(payload());
          // Stay on the slow steps until this channel has held for a while,
          // so a server that keeps closing it is never hammered.
          setTimeout(() => { if (ch === channel && subscribed) reopenTries = 0; }, 60000);
          return;
        }
        // CHANNEL_ERROR / TIMED_OUT: the library rejoins by itself and comes
        // back through SUBSCRIBED. CLOSED that we didn't ask for (the server
        // shut the channel) is final for this channel object: start another.
        subscribed = false;
        if (status === 'CLOSED') {
          channel = null;
          remote.clear();
          onPresenceChange([]);
          reopen();
        }
      });
  }
  open();

  return {
    get channel() { return channel; },
    // Merge into where I am (scenario_id, tab, field, page_scroll …) and tell
    // the room. Calls that change nothing send nothing.
    track: (partial = {}) => {
      let changed = false;
      for (const k of Object.keys(partial)) if (!same(current[k], partial[k])) { changed = true; break; }
      if (!changed) return;
      current = { ...current, ...partial };
      rev += 1;
      queueState();
    },
    sendCursor: (c) => {
      // Not while the channel is down: the library would fall back to one
      // HTTP request per pointer move.
      if (!subscribed || !channel) return;
      channel.send({ type: 'broadcast', event: 'cursor', payload: { email: userInfo.email, name: userInfo.name, ...c } });
    },
    unsubscribe: () => {
      closedByUs = true;
      subscribed = false;
      if (stateTimer) clearTimeout(stateTimer);
      if (presenceTimer) clearTimeout(presenceTimer);
      if (reopenTimer) clearTimeout(reopenTimer);
      const ch = channel;
      channel = null;
      if (ch) { try { ch.untrack(); } catch { /* already closed */ } supabase.removeChannel(ch); }
    },
  };
}
