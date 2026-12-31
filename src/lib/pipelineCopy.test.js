import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('./supabaseClient', () => ({ getSession: async () => null }));

const KIM = '11111111-2222-4333-8444-555555555555';
const answer = { loans: [{ id: '1', borrower: 'Willard Sample', class: 'live' }], leads: [{ id: '2', borrower: 'Ann Lee', class: 'lead' }] };
let store; let tab; let api; let copy; let fetch;
const area = (get) => new Proxy({
  getItem: (k) => get()[k] ?? null, setItem: (k, v) => { get()[k] = String(v); }, removeItem: (k) => { delete get()[k]; },
}, { ownKeys: () => Object.keys(get()), getOwnPropertyDescriptor: (_, k) => (k in get() ? { enumerable: true, configurable: true, value: get()[k] } : undefined) });
const load = async () => { vi.resetModules(); api = await import('../api.js'); copy = await import('./pipelineCopy.js'); };

beforeEach(async () => {
  vi.useFakeTimers({ now: 1_800_000_000_000 });
  store = { bp_token: 't', bp_user: JSON.stringify({ email: 'lo@example.com' }) };
  tab = {};
  vi.stubGlobal('localStorage', area(() => store));
  vi.stubGlobal('sessionStorage', area(() => tab));
  fetch = vi.fn(async () => ({ ok: true, status: 200, json: async () => answer }));
  vi.stubGlobal('fetch', fetch);
  await load();
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe('what the Pipeline tab opens on', () => {
  it('nothing the first time, then the last answer without asking again', async () => {
    expect(api.lastMyPipeline()).toBe(null);
    await api.fetchMyPipelineShared();
    expect(api.lastMyPipeline()).toMatchObject({ res: answer, fresh: true });
    vi.advanceTimersByTime(61_000);
    expect(api.lastMyPipeline()).toMatchObject({ res: answer, fresh: false });
    expect(fetch).toHaveBeenCalledTimes(1);
  });
  it('the tab joins a scan that is already running, and Refresh asks for a new one', async () => {
    await Promise.all([api.fetchMyPipelineShared(), api.fetchMyPipeline()]);
    expect(fetch).toHaveBeenCalledTimes(1);
    await api.fetchMyPipeline();
    expect(fetch).toHaveBeenCalledTimes(2);
  });
  it('is there after a reload, never fresh, and gone after a day', async () => {
    await api.fetchMyPipeline();
    await load();
    expect(api.lastMyPipeline()).toMatchObject({ res: answer, fresh: false });
    vi.advanceTimersByTime(copy.COPY_MAX_MS);
    expect(api.lastMyPipeline()).toBe(null);
  });
  it('is never handed to another person, another book or someone signed out', async () => {
    await api.fetchMyPipeline();
    const mine = { ...store };
    store.bp_user = JSON.stringify({ email: 'other@example.com' });
    expect(api.lastMyPipeline()).toBe(null);
    store = { ...mine }; tab.bp_book = KIM;
    expect(api.lastMyPipeline()).toBe(null);
    tab = {}; delete store.bp_token;
    expect(api.lastMyPipeline()).toBe(null);
  });
  it('an answer that lands after a sign-out is not kept', async () => {
    const p = api.fetchMyPipeline();
    delete store.bp_token;
    await p;
    expect(Object.keys(store).some((k) => k.startsWith('bp_pipeline_copy'))).toBe(false);
  });
  it('sign-out removes the copy of every book', async () => {
    await api.fetchMyPipeline();
    tab.bp_book = KIM;
    await api.fetchMyPipeline();
    expect(Object.keys(store).filter((k) => k.startsWith('bp_pipeline_copy'))).toHaveLength(2);
    copy.clearPipelineCopies();
    expect(Object.keys(store).filter((k) => k.startsWith('bp_pipeline_copy'))).toHaveLength(0);
  });
  it('a file just imported opens its client, and the copy is refreshed next time', async () => {
    await api.fetchMyPipeline();
    api.pipelineImported('client-9', '2');
    const last = api.lastMyPipeline();
    expect(last.fresh).toBe(false);
    expect(last.res.leads[0].bpClientId).toBe('client-9');
    expect(last.res.loans[0].bpClientId).toBeUndefined();
  });
});
