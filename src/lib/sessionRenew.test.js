import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

let session = null;
vi.mock('./supabaseClient', () => ({ getSession: async () => session }));

const me = 'lo@example.com';
let store; let api;
const answer = (status, body) => ({ ok: status < 400, status, json: async () => body });
beforeEach(async () => {
  vi.resetModules();
  store = { bp_token: 'old', bp_user: JSON.stringify({ email: me }) };
  vi.stubGlobal('localStorage', {
    getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; },
  });
  session = { access_token: 'sb', user: { email: me } };
  api = await import('../api.js');
});
afterEach(() => vi.unstubAllGlobals());

const ops = (renewed) => vi.fn(async (url, o) => {
  if (url.includes('resource=lo-session')) return renewed;
  return o.headers.Authorization === 'Bearer new' ? answer(200, [{ id: 's1' }]) : answer(401, {});
});

describe('a loan officer session that ran out', () => {
  it('is renewed and the call asked again, once for everyone waiting', async () => {
    const f = ops(answer(200, { token: 'new', user: { email: me } }));
    vi.stubGlobal('fetch', f);
    const got = await Promise.all([api.fetchScenarios('a'), api.fetchScenarios('b')]);
    expect(got).toEqual([[{ id: 's1' }], [{ id: 's1' }]]);
    expect(f.mock.calls.filter(([u]) => u.includes('lo-session'))).toHaveLength(1);
    expect(store.bp_token).toBe('new');
  });
  it('is never swapped for another address', async () => {
    session = { access_token: 'sb', user: { email: 'other@example.com' } };
    const f = ops(answer(200, { token: 'new', user: { email: 'other@example.com' } }));
    vi.stubGlobal('fetch', f);
    await expect(api.fetchScenarios('a')).rejects.toThrow('Session expired');
    expect(f).toHaveBeenCalledTimes(1);
    expect(store.bp_token).toBeUndefined();
  });
  it('stays out after a deliberate sign-out', async () => {
    store = { bp_signed_out: '1', bp_user: store.bp_user };
    const f = ops(answer(200, { token: 'new', user: { email: me } }));
    vi.stubGlobal('fetch', f);
    await expect(api.fetchScenarios('a')).rejects.toThrow('Not authenticated');
    expect(f).not.toHaveBeenCalled();
  });
});
