import { describe, it, expect, vi, afterEach } from 'vitest';
import { clientStage } from './clientStage';
import { pipelineRowFor, watchMyPipeline } from '../api';

describe('clientStage', () => {
  it('follows the live Arive stage over the saved label', () => {
    expect(clientStage({ class: 'live', status: 'CONDITIONS' }, 'lead')).toBe('live');
    expect(clientStage({ class: 'funded' }, 'lead')).toBe('funded');
    expect(clientStage({ class: 'lead', status: 'PREAPPROVED' }, 'active')).toBe('pre_approved');
    expect(clientStage({ class: 'lead', status: 'APPLICATION_INTAKE' }, 'active')).toBe('lead');
    expect(clientStage({ class: 'lead', status: 'QUALIFICATION' })).toBe('lead');
  });
  it('no Arive file: a saved lead stays Lead, anything else has no badge', () => {
    expect(clientStage(null, 'lead')).toBe('lead');
    expect(clientStage(null, 'active')).toBe('');
    expect(clientStage(null)).toBe('');
  });
  it('agrees with the open client\'s live loan banner', () => {
    const snapshot = { stage: 'APPROVED_WITH_CONDITION' };
    expect(clientStage(null, 'lead', { snapshot, answered: false })).toBe('live');
    expect(clientStage({ class: 'lead', status: 'APPLICATION_INTAKE' }, 'lead', { snapshot })).toBe('live');
    expect(clientStage(null, 'lead', { snapshot: { stage: 'LOAN_FUNDED' } })).toBe('funded');
    expect(clientStage({ class: 'funded' }, 'lead', { snapshot })).toBe('funded');
  });
  it('pipeline not read: no badge rather than the old saved label', () => {
    expect(clientStage(null, 'lead', { answered: false })).toBe('');
  });
  it('finds the row by Ops id, else by name', () => {
    const res = { loans: [{ bpClientId: 'b1', class: 'live' }, { borrower: 'Marcyes, Maxfield', class: 'live' }], leads: [{ borrower: 'Ann Lee', class: 'lead', status: 'QUALIFICATION' }] };
    expect(pipelineRowFor(res, { id: 'b1', name: 'X' })?.class).toBe('live');
    expect(pipelineRowFor(res, { id: 'b2', name: 'Maxfield Marcyes' })?.class).toBe('live');
    expect(pipelineRowFor(res, { id: 'b3', name: 'Lee, Ann' })?.status).toBe('QUALIFICATION');
    expect(pipelineRowFor(res, { id: 'b4', name: 'Nobody Here' })).toBe(null);
  });
});

describe('watchMyPipeline', () => {
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });
  it('asks again after a refusal and hands over the answer', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('localStorage', { getItem: (k) => (k === 'bp_token' ? 't' : null), setItem() {}, removeItem() {} });
    vi.stubGlobal('document', { visibilityState: 'visible', addEventListener() {}, removeEventListener() {} });
    const good = { loans: [{ bpClientId: 'b1', class: 'live' }] };
    const fetch = vi.fn()
      .mockResolvedValueOnce({ ok: false, status: 502, json: async () => ({ error: 'no' }) })
      .mockResolvedValue({ ok: true, status: 200, json: async () => good });
    vi.stubGlobal('fetch', fetch);
    const got = vi.fn();
    const stop = watchMyPipeline(got);
    await vi.advanceTimersByTimeAsync(1000);
    expect(got).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(5000);
    expect(got).toHaveBeenCalledWith(good);
    await vi.advanceTimersByTimeAsync(300000);
    expect(fetch).toHaveBeenCalledTimes(2);
    stop();
  });
});
