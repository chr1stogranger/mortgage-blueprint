import { describe, it, expect, vi } from 'vitest';
import { createSaveStatus, covers, rowToWrite, saveLabel } from './saveStatus';

const base = { price: 1, rate: 6, hoa: 0 };
const fail = (key, state, more) => ({ key, name: key, base, state, ...more });

describe('save label', () => {
  it('says saving, then saved, and where', () => {
    const s = createSaveStatus();
    s.pending(true);
    expect(saveLabel(s.get()).text).toBe('Saving…');
    s.saved('a', base); s.pending(false);
    expect(saveLabel(s.get()).text).toBe('Saved');
    expect(saveLabel(s.get()).title).toMatch(/^All changes saved to the cloud at \d+:\d\d [AP]M$/);
    expect(saveLabel(s.get(), 'device').text).toBe('Saved on this device');
    expect(saveLabel(s.get(), 'account').title).toMatch(/your account/);
  });

  it('a failed save stays until it goes through', () => {
    const s = createSaveStatus();
    s.failed(fail('a', { ...base, price: 2 }));
    s.pending(true); s.pending(false);
    expect(saveLabel(s.get())).toMatchObject({ text: 'Not saved', retry: true });
    s.saved('b', base);
    expect(saveLabel(s.get()).text).toBe('Not saved');
    s.saved('a', { ...base, price: 3 });
    expect(saveLabel(s.get()).text).toBe('Saved');
  });

  it('stays when the person moves to another scenario, and names the one left', () => {
    const s = createSaveStatus();
    s.opened('a'); s.failed(fail('a', { ...base, price: 2 })); s.opened('b');
    expect(s.job('a').left).toBe(true);
    expect(saveLabel(s.get()).title).toMatch(/"a"/);
    // Opened again on the old figures: saving those does not cover the edit.
    s.opened('a'); s.saved('a', { ...base, rate: 7 });
    expect(s.job('a')).toBeTruthy();
    s.saved('a', { ...base, price: 2, rate: 7 });
    expect(s.job('a')).toBe(null);
  });

  it('a second failure after coming back keeps the first edits', () => {
    const s = createSaveStatus();
    s.failed(fail('a', { ...base, price: 2, rate: 5 }, { left: true }));
    s.failed(fail('a', { ...base, rate: 7 }));
    expect(s.job('a').state).toEqual({ price: 2, rate: 7, hoa: 0 });
  });

  it('a refused rename or delete clears by itself', () => {
    vi.useFakeTimers();
    const s = createSaveStatus();
    s.refuse();
    expect(saveLabel(s.get())).toMatchObject({ tone: 'bad', text: "That didn't go through" });
    vi.advanceTimersByTime(5001);
    expect(saveLabel(s.get()).text).toBe('Saved');
    vi.useRealTimers();
  });

  it('tells listeners only when something changed', () => {
    const s = createSaveStatus(); const fn = vi.fn();
    s.subscribe(fn); s.pending(false); s.opened('a');
    expect(fn).not.toHaveBeenCalled();
    s.pending(true);
    expect(fn).toHaveBeenCalledTimes(1);
  });
});

describe('writing a scenario that was left', () => {
  const job = fail('a', { ...base, price: 2, rate: 7 });
  it('puts the edits on the row as it is now', () => {
    expect(rowToWrite(job, { ...base, hoa: 50 })).toEqual({ price: 2, rate: 7, hoa: 50 });
  });
  it('never over a newer change', () => {
    expect(rowToWrite(job, { ...base, price: 9 })).toEqual({ price: 9, rate: 7, hoa: 0 });
    expect(rowToWrite(job, { ...base, price: 9, rate: 8 })).toBe(null);
  });
  it('covers', () => {
    expect(covers(job, { ...base, price: 2, rate: 7, hoa: 9 })).toBe(true);
    expect(covers(job, base)).toBe(false);
  });
});
