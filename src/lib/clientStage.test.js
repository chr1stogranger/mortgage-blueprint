import { describe, it, expect } from 'vitest';
import { clientStage } from './clientStage';
import { pipelineRowFor } from '../api';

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
  it('finds the row by Ops id, else by name', () => {
    const res = { loans: [{ bpClientId: 'b1', class: 'live' }, { borrower: 'Marcyes, Maxfield', class: 'live' }], leads: [{ borrower: 'Ann Lee', class: 'lead', status: 'QUALIFICATION' }] };
    expect(pipelineRowFor(res, { id: 'b1', name: 'X' })?.class).toBe('live');
    expect(pipelineRowFor(res, { id: 'b2', name: 'Maxfield Marcyes' })?.class).toBe('live');
    expect(pipelineRowFor(res, { id: 'b3', name: 'Lee, Ann' })?.status).toBe('QUALIFICATION');
    expect(pipelineRowFor(res, { id: 'b4', name: 'Nobody Here' })).toBe(null);
  });
});
