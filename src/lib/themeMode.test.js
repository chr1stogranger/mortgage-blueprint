import { describe, it, expect } from 'vitest';
import { initialThemeMode, THEME_KEY, THEME_RESET_KEY } from './themeMode.js';

const store = (seed = {}) => {
  const m = new Map(Object.entries(seed));
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(k, String(v)); }, dump: () => Object.fromEntries(m) };
};

describe('Blueprint opens light unless this device chose dark by hand', () => {
  it('opens light on a new device', () => {
    const s = store();
    expect(initialThemeMode(s)).toBe('light');
    expect(s.dump()).toEqual({ [THEME_RESET_KEY]: '1', [THEME_KEY]: 'light' });
  });

  it('puts a device that an old ?theme=dark link left in dark back to light, once', () => {
    const s = store({ [THEME_KEY]: 'dark' });
    expect(initialThemeMode(s)).toBe('light');
    expect(s.getItem(THEME_KEY)).toBe('light');
  });

  it('keeps dark when it was chosen after the reset', () => {
    const s = store({ [THEME_KEY]: 'dark' });
    initialThemeMode(s);            // the one-time reset
    s.setItem(THEME_KEY, 'dark');   // the person flips the toggle
    expect(initialThemeMode(s)).toBe('dark');
    expect(initialThemeMode(s)).toBe('dark');
  });

  it('treats anything else that was saved as light', () => {
    expect(initialThemeMode(store({ [THEME_RESET_KEY]: '1', [THEME_KEY]: 'auto' }))).toBe('light');
    expect(initialThemeMode(store({ [THEME_RESET_KEY]: '1' }))).toBe('light');
  });

  it('opens light when storage is blocked', () => {
    const blocked = { getItem: () => { throw new Error('denied'); }, setItem: () => { throw new Error('denied'); } };
    expect(initialThemeMode(blocked)).toBe('light');
  });
});
