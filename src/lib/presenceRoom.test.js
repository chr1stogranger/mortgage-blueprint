import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createPresenceRoom, PRESENCE_GAP_MS } from './presenceRoom';

// A stand-in for the Supabase client: records presence writes and broadcasts,
// and lets a test play the server (subscribe status, presence sync, messages).
function fakeSupabase() {
  const sb = {
    channels: [],
    removed: [],
    channel(topic, params) {
      const ch = {
        topic, params, handlers: [], tracks: [], sent: [], state: {}, cb: null,
        on(type, filter, fn) { ch.handlers.push({ type, event: filter.event, fn }); return ch; },
        subscribe(cb) { ch.cb = cb; return ch; },
        presenceState() { return ch.state; },
        track(p) { ch.tracks.push({ at: Date.now(), p }); return Promise.resolve('ok'); },
        untrack() { return Promise.resolve('ok'); },
        send(m) { ch.sent.push(m); return Promise.resolve('ok'); },
        fire(type, event, payload) { ch.handlers.filter(h => h.type === type && h.event === event).forEach(h => h.fn(payload)); },
        sync(state) { ch.state = state; ch.fire('presence', 'sync'); },
      };
      sb.channels.push(ch);
      return ch;
    },
    removeChannel(ch) { sb.removed.push(ch); },
  };
  return sb;
}

const ME = { email: 'chris@example.com', name: 'Chris', avatarUrl: '', userType: 'lo' };
const heres = (ch) => ch.sent.filter(m => m.event === 'here');
const cursors = (ch) => ch.sent.filter(m => m.event === 'cursor');

describe('presenceRoom', () => {
  beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date('2026-12-01T17:00:00Z')); });
  afterEach(() => { vi.useRealTimers(); });

  const start = (onUsers = () => {}, onCursor = () => {}) => {
    const sb = fakeSupabase();
    const room = createPresenceRoom(sb, 'b1', ME, { scenarioId: 's1', scenarioName: 'Purchase' }, onUsers, onCursor);
    sb.channels[0].cb('SUBSCRIBED');
    return { sb, room, ch: sb.channels[0] };
  };

  it('joins the borrower room and says who I am once', () => {
    const { ch } = start();
    expect(ch.topic).toBe('presence:borrower:b1');
    expect(ch.tracks).toHaveLength(1);
    expect(ch.tracks[0].p).toMatchObject({ email: ME.email, user_type: 'lo', scenario_id: 's1' });
  });

  // The bug: scroll position went out through presence four times a second,
  // and Supabase closes the channel of a client that does that.
  it('a minute of scrolling writes presence a handful of times, never close together', () => {
    const { ch, room } = start();
    for (let i = 0; i < 240; i++) {
      room.track({ page_scroll: { frac: i / 240, key: `Rate#${i}` } });
      vi.advanceTimersByTime(250);
    }
    expect(ch.tracks.length).toBeLessThanOrEqual(6);
    for (let i = 1; i < ch.tracks.length; i++) {
      expect(ch.tracks[i].at - ch.tracks[i - 1].at).toBeGreaterThanOrEqual(PRESENCE_GAP_MS);
    }
    // …while the other screen still got every move, by broadcast.
    expect(heres(ch).length).toBeGreaterThan(100);
    expect(heres(ch).at(-1).payload.page_scroll.key).toBe('Rate#239');
  });

  it('presence catches up with the last change once the gap has passed', () => {
    const { ch, room } = start();
    room.track({ tab: 'costs' });
    vi.advanceTimersByTime(PRESENCE_GAP_MS + 1000);
    expect(ch.tracks).toHaveLength(2);
    expect(ch.tracks[1].p.tab).toBe('costs');
    vi.advanceTimersByTime(PRESENCE_GAP_MS * 4);   // nothing new: nothing more written
    expect(ch.tracks).toHaveLength(2);
  });

  it('a call that changes nothing sends nothing', () => {
    const { ch, room } = start();
    room.track({ tab: 'overview' });
    vi.advanceTimersByTime(500);
    const n = heres(ch).length;
    room.track({ tab: 'overview' });
    room.track({ scenario_id: 's1' });
    vi.advanceTimersByTime(500);
    expect(heres(ch)).toHaveLength(n);
  });

  it("lays a person's newest broadcast over their presence row", () => {
    const seen = [];
    const { ch } = start((u) => seen.push(u));
    ch.sync({ 'gina@example.com#a': [{ email: 'gina@example.com', name: 'Gina', user_type: 'lo', tab: 'overview', rev: 1 }] });
    expect(seen.at(-1)[0].tab).toBe('overview');
    ch.fire('broadcast', 'here', { payload: { key: 'gina@example.com#a', email: 'gina@example.com', name: 'Gina', user_type: 'lo', tab: 'costs', rev: 3 } });
    expect(seen.at(-1)[0]).toMatchObject({ email: 'gina@example.com', tab: 'costs' });
    // An older message arriving late doesn't move her back.
    ch.fire('broadcast', 'here', { payload: { key: 'gina@example.com#a', email: 'gina@example.com', tab: 'income', rev: 2 } });
    expect(seen.at(-1)[0].tab).toBe('costs');
    // Her slow presence write, once newer, wins again.
    ch.sync({ 'gina@example.com#a': [{ email: 'gina@example.com', name: 'Gina', user_type: 'lo', tab: 'qualify', rev: 5 }] });
    expect(seen.at(-1)[0].tab).toBe('qualify');
  });

  it('still shows someone on a version from before this (presence only, no rev)', () => {
    const seen = [];
    const { ch } = start((u) => seen.push(u));
    ch.sync({ 'old@example.com#z': [{ email: 'old@example.com', name: 'Old', tab: 'overview', page_scroll: { frac: 0.4 } }] });
    expect(seen.at(-1)).toEqual([{ email: 'old@example.com', name: 'Old', tab: 'overview', page_scroll: { frac: 0.4 } }]);
  });

  it('tells a newcomer where I am without waiting for my next move', () => {
    const { ch, room } = start();
    room.track({ tab: 'costs' });
    vi.advanceTimersByTime(1000);
    const n = heres(ch).length;
    ch.sync({ 'gina@example.com#a': [{ email: 'gina@example.com', rev: 0 }] });
    vi.advanceTimersByTime(500);
    expect(heres(ch)).toHaveLength(n + 1);
    expect(heres(ch).at(-1).payload).toMatchObject({ email: ME.email, tab: 'costs' });
    // The same people syncing again is not a newcomer.
    ch.sync({ 'gina@example.com#a': [{ email: 'gina@example.com', rev: 1 }] });
    vi.advanceTimersByTime(500);
    expect(heres(ch)).toHaveLength(n + 1);
  });

  it('reopens the room when the server closes the channel', () => {
    const seen = [];
    const { sb, ch, room } = start((u) => seen.push(u));
    ch.sync({ 'gina@example.com#a': [{ email: 'gina@example.com', rev: 0 }] });
    room.track({ tab: 'costs' });
    vi.advanceTimersByTime(500);

    ch.cb('CLOSED');                       // "Client presence rate limit exceeded"
    expect(seen.at(-1)).toEqual([]);
    room.sendCursor({ tab: 'costs', a: { key: 'Rate#0' } });
    expect(cursors(ch)).toHaveLength(0);   // no HTTP fallback while down

    vi.advanceTimersByTime(1500);
    expect(sb.channels).toHaveLength(2);
    const ch2 = sb.channels[1];
    ch2.cb('SUBSCRIBED');
    expect(ch2.tracks).toHaveLength(1);
    expect(ch2.tracks[0].p).toMatchObject({ email: ME.email, tab: 'costs', scenario_id: 's1' });
    room.sendCursor({ tab: 'costs', a: { key: 'Rate#0' } });
    expect(cursors(ch2)).toHaveLength(1);
    // A late callback from the dead channel changes nothing.
    ch.cb('CLOSED');
    vi.advanceTimersByTime(60000);
    expect(sb.channels).toHaveLength(2);
  });

  it('backs off when the server keeps closing it', () => {
    const { sb } = start();
    sb.channels[0].cb('CLOSED');
    vi.advanceTimersByTime(1000);
    expect(sb.channels).toHaveLength(2);
    sb.channels[1].cb('SUBSCRIBED');
    sb.channels[1].cb('CLOSED');
    vi.advanceTimersByTime(1000);
    expect(sb.channels).toHaveLength(2);   // second try waits longer
    vi.advanceTimersByTime(2000);
    expect(sb.channels).toHaveLength(3);
  });

  it('leaving is final: no reopen, nothing sent afterwards', () => {
    const { sb, ch, room } = start();
    room.track({ tab: 'costs' });
    room.unsubscribe();
    ch.cb('CLOSED');
    vi.advanceTimersByTime(120000);
    expect(sb.channels).toHaveLength(1);
    expect(sb.removed).toEqual([ch]);
    expect(heres(ch)).toHaveLength(0);
    expect(ch.tracks).toHaveLength(1);
  });

  it("passes on the other person's pointer, not my own from another tab", () => {
    const got = [];
    const { ch } = start(() => {}, (c) => got.push(c));
    ch.fire('broadcast', 'cursor', { payload: { email: 'gina@example.com', a: { key: 'Rate#0' } } });
    ch.fire('broadcast', 'cursor', { payload: { email: ME.email, a: { key: 'Rate#0' } } });
    expect(got).toHaveLength(1);
    expect(got[0].email).toBe('gina@example.com');
  });
});
