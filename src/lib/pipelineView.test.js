import { describe, it, expect } from 'vitest';
import {
  PIPELINE_SORT_KEY, readPipelineSort, writePipelineSort, splitByRecent,
  flyerKind, filterFlyers, flyerLeadsLabel, matchClients,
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
