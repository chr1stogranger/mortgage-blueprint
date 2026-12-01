import { describe, it, expect } from 'vitest';
import {
  PENDING_TTL_MS, setPendingFlyer, readPendingFlyer, clearPendingFlyer,
  readFlyerParam, flyerOfListing, flyerScenarioPayload, loFirstName,
} from './flyerLead.js';

const TOKEN = 'a1B2c3D4e5F6';
const mem = () => {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), size: () => m.size };
};

describe('pending flyer', () => {
  it('remembers the flyer a visitor is signing in to save', () => {
    const ls = mem();
    expect(setPendingFlyer({ token: TOKEN, loName: 'Avery Stone' }, ls, 1000)).toBe(true);
    expect(readPendingFlyer(ls, 2000)).toEqual({ token: TOKEN, loName: 'Avery Stone' });
  });

  it('forgets it after the sign-in window', () => {
    const ls = mem();
    setPendingFlyer({ token: TOKEN }, ls, 1000);
    expect(readPendingFlyer(ls, 1000 + PENDING_TTL_MS - 1)).not.toBeNull();
    expect(readPendingFlyer(ls, 1000 + PENDING_TTL_MS)).toBeNull();
    expect(ls.size()).toBe(0);
  });

  it('refuses a token that is not a flyer token', () => {
    const ls = mem();
    expect(setPendingFlyer({ token: 'no spaces allowed' }, ls)).toBe(false);
    expect(setPendingFlyer(null, ls)).toBe(false);
    expect(readPendingFlyer(ls)).toBeNull();
  });

  it('ignores a damaged or future-dated note', () => {
    const ls = mem();
    ls.setItem('bp_flyer_pending', '{not json');
    expect(readPendingFlyer(ls, 5000)).toBeNull();
    ls.setItem('bp_flyer_pending', JSON.stringify({ token: TOKEN, at: 9000 }));
    expect(readPendingFlyer(ls, 5000)).toBeNull();
  });

  it('clears', () => {
    const ls = mem();
    setPendingFlyer({ token: TOKEN }, ls, 1000);
    clearPendingFlyer(ls);
    expect(readPendingFlyer(ls, 1500)).toBeNull();
    expect(() => clearPendingFlyer(null)).not.toThrow();
  });
});

describe('readFlyerParam', () => {
  it('reads a valid ?flyer= and nothing else', () => {
    expect(readFlyerParam(`?flyer=${TOKEN}`)).toBe(TOKEN);
    expect(readFlyerParam(`?theme=dark&flyer=${TOKEN}`)).toBe(TOKEN);
    expect(readFlyerParam('?flyer=<script>')).toBeNull();
    expect(readFlyerParam('?listing=' + TOKEN)).toBeNull();
    expect(readFlyerParam('')).toBeNull();
  });
});

describe('flyerOfListing', () => {
  it('is the flyer behind a listing payload', () => {
    expect(flyerOfListing({ token: TOKEN, lo: { name: 'Avery Stone' } })).toEqual({ token: TOKEN, loName: 'Avery Stone' });
    expect(flyerOfListing({ token: TOKEN })).toEqual({ token: TOKEN, loName: '' });
  });
  it('is never a chat plan, a place link, or nothing', () => {
    expect(flyerOfListing({ token: TOKEN, kind: 'plan' })).toBeNull();
    expect(flyerOfListing({ kind: 'place' })).toBeNull();
    expect(flyerOfListing(null)).toBeNull();
  });
});

describe('flyerScenarioPayload', () => {
  const plans = [
    { name: '12 Oak St · 20% Down', fresh: { downPct: 20 } },
    { name: '12 Oak St · FHA', fresh: { downPct: 3.5 } },
  ];
  it("sends the flyer's numbers for untouched columns", () => {
    expect(flyerScenarioPayload(plans)).toEqual([
      { name: '12 Oak St · 20% Down', state_data: { downPct: 20 } },
      { name: '12 Oak St · FHA', state_data: { downPct: 3.5 } },
    ]);
  });
  it("keeps the visitor's own numbers where they changed a column", () => {
    const saved = (n) => (n === '12 Oak St · FHA' ? { downPct: 5 } : null);
    expect(flyerScenarioPayload(plans, saved)[1].state_data).toEqual({ downPct: 5 });
    expect(flyerScenarioPayload(plans, saved)[0].state_data).toEqual({ downPct: 20 });
  });
  it('falls back to the flyer when the saved copy is unusable', () => {
    expect(flyerScenarioPayload(plans, () => 'text')[0].state_data).toEqual({ downPct: 20 });
    expect(flyerScenarioPayload(plans, () => { throw new Error('x'); })[0].state_data).toEqual({ downPct: 20 });
  });
  it('sends at most three and skips broken plans', () => {
    const many = [...plans, { name: 'C', fresh: {} }, { name: 'D', fresh: {} }, { name: '', fresh: {} }, { name: 'E' }];
    expect(flyerScenarioPayload(many)).toHaveLength(3);
    expect(flyerScenarioPayload(null)).toEqual([]);
  });
});

describe('loFirstName', () => {
  it('is the first name, or a plain fallback', () => {
    expect(loFirstName('Avery Stone')).toBe('Avery');
    expect(loFirstName('  ')).toBe('the loan officer');
  });
});
