import { describe, it, expect } from 'vitest';
import {
  PIPELINE_SORT_KEY, readPipelineSort, writePipelineSort, splitByRecent,
  flyerKind, filterFlyers, flyerLeadsLabel, flyerScansLabel, matchClients, signInState, splitByInvite,
} from './pipelineView.js';

const store = (init = {}) => {
  const m = { ...init };
  return { getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, m };
};

describe('pipeline sort preference', () => {
  it('defaults to stage', () => {
    expect(readPipelineSort(store())).toBe('stage');
  });
  it('remembers recent', () => {
    const s = store();
    writePipelineSort('recent', s);
    expect(s.m[PIPELINE_SORT_KEY]).toBe('recent');
    expect(readPipelineSort(s)).toBe('recent');
  });
  it('ignores a value it does not know', () => {
    expect(readPipelineSort(store({ [PIPELINE_SORT_KEY]: 'amount' }))).toBe('stage');
  });
  it('survives storage that throws', () => {
    const broken = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('full'); } };
    expect(readPipelineSort(broken)).toBe('stage');
    expect(() => writePipelineSort('recent', broken)).not.toThrow();
  });
});

describe('splitByRecent', () => {
  const rows = [
    { id: 'a', bp: 'c1' }, { id: 'b', bp: null }, { id: 'c', bp: 'c3' }, { id: 'd', bp: 'c4' }, { id: 'e', bp: 'c5' },
  ];
  const touch = { c1: 100, c3: 300, c4: 300 };
  const touchedAt = (r) => (r.bp ? touch[r.bp] || 0 : 0);

  it('puts used Blueprints first, newest on top', () => {
    const { used } = splitByRecent(rows, touchedAt);
    expect(used.map((r) => r.id)).toEqual(['c', 'd', 'a']);
  });
  it('keeps a tie in the order it arrived', () => {
    const { used } = splitByRecent(rows, touchedAt);
    expect(used.slice(0, 2).map((r) => r.id)).toEqual(['c', 'd']);
  });
  it('leaves the rest in stage order', () => {
    const { rest } = splitByRecent(rows, touchedAt);
    expect(rest.map((r) => r.id)).toEqual(['b', 'e']);
  });
  it('loses no row', () => {
    const { used, rest } = splitByRecent(rows, touchedAt);
    expect(used.length + rest.length).toBe(rows.length);
  });
  it('handles nothing', () => {
    expect(splitByRecent(null, touchedAt)).toEqual({ used: [], rest: [] });
  });
});

describe('flyers on My Pipeline', () => {
  const flyers = [
    { id: 'f1', label: '12 Oak St, Mill Valley', template: 'openhouse', leads: 2 },
    { id: 'f2', label: '12 Oak St, Mill Valley', template: 'buydown', leads: 0 },
    { id: 'f3', label: '940 Pine Ave, Novato', template: 'something-new', leads: 1250 },
  ];

  it('names the two flyer kinds and nothing else', () => {
    expect(flyers.map(flyerKind)).toEqual(['Financing', 'Buydown', '']);
  });
  it('searches by address', () => {
    expect(filterFlyers(flyers, 'oak').map((f) => f.id)).toEqual(['f1', 'f2']);
    expect(filterFlyers(flyers, ' NOVATO ').map((f) => f.id)).toEqual(['f3']);
    expect(filterFlyers(flyers, '')).toHaveLength(3);
    expect(filterFlyers(null, 'oak')).toEqual([]);
  });
  it('counts leads in words, with commas, and says nothing for none', () => {
    expect(flyerLeadsLabel(1)).toBe('1 lead');
    expect(flyerLeadsLabel(2)).toBe('2 leads');
    expect(flyerLeadsLabel(1250)).toBe('1,250 leads');
    expect(flyerLeadsLabel(0)).toBe('');
    expect(flyerLeadsLabel(undefined)).toBe('');
    expect([flyerScansLabel(0), flyerScansLabel(1), flyerScansLabel(1250)]).toEqual(['', '1 scan', '1,250 scans']);
  });
});

describe("matchClients", () => {
  const clients = [
    { id: 1, name: "Chris Danger", email: "danger@test.example" },
    { id: 2, name: "Jane Lee", email: "jane@x.example" },
    { id: 3, name: "Dan Gerber", email: "dg@x.example" },
  ];
  it("finds Blueprint clients by name or email", () => {
    expect(matchClients(clients, "danger").map((c) => c.id)).toEqual([1]);
    expect(matchClients(clients, "X.EXAMPLE").map((c) => c.id)).toEqual([2, 3]);
  });
  it("leaves out clients already on a pipeline row", () => {
    expect(matchClients(clients, "dan", [1, null]).map((c) => c.id)).toEqual([3]);
  });
  it("returns nothing with no search, or when off", () => {
    expect(matchClients(clients, "  ")).toEqual([]);
    expect(matchClients(clients, "dan", [], true)).toEqual([]);
    expect(matchClients(null, "dan")).toEqual([]);
  });
});

import { journeyStep, JOURNEY, daysUntil, runwayItems, runwayLanes, runwaySpan, runwayTicks, readRunwayRange, writeRunwayRange } from './pipelineView.js';

describe('runway range', () => {
  const now = new Date('2026-12-09T15:00:00').getTime();
  const book = [{ estClosing: '2026-12-22' }, { estClosing: '2026-12-29' }, { estClosing: '2027-06-01' }];
  it('auto ends a week past the last closing inside 90 days', () => {
    expect(runwaySpan('auto', book, now)).toBe(27);
    expect(runwaySpan('auto', [{ estClosing: '2026-12-12' }], now)).toBe(21);
    expect(runwaySpan('auto', [{ estClosing: '2027-02-20' }], now)).toBe(80);
    expect(runwaySpan('auto', [], now)).toBe(30);
  });
  it('30 and 60 are fixed', () => {
    expect(runwaySpan('30', book, now)).toBe(30);
    expect(runwaySpan('60', book, now)).toBe(60);
  });
  it('ticks weekly on a short line, on the 1st and 15th on a long one', () => {
    expect(runwayTicks(1000, 27, now).map((t) => t.label)).toEqual(['Dec 16', 'Dec 23', 'Dec 30']);
    expect(runwayTicks(1000, 60, now).map((t) => t.label)).toEqual(['Dec 15', 'Jan 1', 'Jan 15', 'Feb 1']);
    runwayTicks(1000, 27, now).forEach((t) => expect(t.x).toBeGreaterThan(84));
  });
  it('remembers the pick, auto when nothing is saved', () => {
    const mem = {}; const store = { getItem: (k) => mem[k] ?? null, setItem: (k, v) => { mem[k] = v; } };
    expect(readRunwayRange(store)).toBe('auto');
    writeRunwayRange('30', store);
    expect(readRunwayRange(store)).toBe('30');
    mem.bp_pipeline_runway = 'junk';
    expect(readRunwayRange(store)).toBe('auto');
  });
});

describe('journey bar', () => {
  it('places Arive statuses on one scale', () => {
    expect(JOURNEY).toHaveLength(10);
    expect(journeyStep('APPLICATION_INTAKE')).toBe(0);
    expect(journeyStep('PREAPPROVED')).toBe(2);
    expect(journeyStep('clear_to_close')).toBe(7);
    expect(journeyStep('COMMISSION_PAID')).toBe(9);
  });
  it('has no place for a status off the scale', () => {
    expect(journeyStep('SUSPENDED')).toBeNull();
    expect(journeyStep('')).toBeNull();
  });
});

describe('closing runway', () => {
  const now = new Date('2026-12-09T15:00:00').getTime();
  it('counts calendar days', () => {
    expect(daysUntil('2026-12-09', now)).toBe(0);
    expect(daysUntil('2026-12-29', now)).toBe(20);
    expect(daysUntil('2026-12-01', now)).toBe(-8);
    expect(daysUntil('', now)).toBeNull();
    expect(daysUntil('junk', now)).toBeNull();
  });
  it('keeps the next 60 days, soonest first', () => {
    const rows = runwayItems([
      { id: 'late', estClosing: '2027-03-30' },
      { id: 'b', estClosing: '2027-01-08' },
      { id: 'past', estClosing: '2026-12-01' },
      { id: 'a', estClosing: '2026-12-29' },
      { id: 'none' },
    ], now);
    expect(rows.map((r) => r.loan.id)).toEqual(['a', 'b']);
    expect(rows[0].days).toBe(20);
  });
  it('gives overlapping labels their own row, then the dot alone', () => {
    const items = [0, 1, 2, 3, 4].map((i) => ({ loan: { id: i }, days: 30 }));
    const placed = runwayLanes(items, 800);
    expect(placed.map((p) => p.lane)).toEqual([0, 1, 2, 3, -1]);
    placed.forEach((p) => { expect(p.left).toBeGreaterThanOrEqual(0); expect(p.left + 176).toBeLessThanOrEqual(800); });
  });
  it('reuses a row once there is room', () => {
    const placed = runwayLanes([{ days: 5 }, { days: 50 }], 800);
    expect(placed.map((p) => p.lane)).toEqual([0, 0]);
  });
});

describe('signed in or not', () => {
  it('a row with no Blueprint is in neither list', () => {
    expect(signInState({ signedInAt: null }, null)).toBe(null);
    expect(signInState({ signedInAt: '2026-12-01T00:00:00Z' }, 'b1')).toBe('in');
    expect(signInState({}, 'b1')).toBe('not');
  });
  it('puts people who were sent it first, newest invite on top', () => {
    const { invited, rest } = splitByInvite([{ id: 1 }, { id: 2, invitedAt: '2026-12-08T00:00:00Z' }, { id: 3, invitedAt: '2026-12-20T00:00:00Z' }]);
    expect(invited.map((l) => l.id)).toEqual([3, 2]);
    expect(rest.map((l) => l.id)).toEqual([1]);
  });
});
