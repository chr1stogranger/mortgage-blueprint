import { describe, it, expect } from 'vitest';
import { fmtPhone, typePhone, phoneEdit } from './phone.js';
import { pctText } from './pctText.js';
import { boxText } from './liveComma.js';

describe('phone numbers', () => {
  it('reads as (415) 310-5519 however it was saved', () => {
    for (const p of ['4153105519', '415-310-5519', '+1 415 310 5519', '14153105519', 4153105519]) expect(fmtPhone(p)).toBe('(415) 310-5519');
    expect(fmtPhone(null)).toBe('');
  });
  it('never drops what is typed beside a number', () => {
    expect(fmtPhone('415 555 0100 · sam@x.com')).toBe('415 555 0100 · sam@x.com');
    expect(fmtPhone('415 555 0100 ext')).toBe('415 555 0100 ext');
    expect(fmtPhone('+44 20 7946 0958')).toBe('+44 20 7946 0958');
  });
  it('formats digit by digit, and deletes the same way', () => {
    let v = '';
    for (const d of '4153105519') v = typePhone(v + d);
    expect(v).toBe('(415) 310-5519');
    for (let i = 0; i < 20 && v; i++) v = typePhone(v.slice(0, -1));
    expect(v).toBe('');
  });
  it('keeps the caret after the same digit', () => {
    expect(phoneEdit('4153', 4)).toEqual({ text: '(415) 3', caret: 7 });
    // The 3 of "310" taken out of the middle.
    expect(phoneEdit('(415) 10-5519', 6)).toEqual({ text: '(415) 105-519', caret: 4 });
  });
});

describe('pctText', () => {
  it('two decimals at most, none it does not need', () => {
    expect(pctText(55.555556)).toBe('55.56');
    expect(pctText(20)).toBe('20');
    expect(pctText(3.5)).toBe('3.5');
    expect(pctText(null)).toBe('0');
  });
});

describe('a number box at rest', () => {
  it('goes by its own sign', () => {
    expect(boxText(1234.5, '$')).toBe('1,234.50');
    expect(boxText(2250000, '$')).toBe('2,250,000');
    expect(boxText(0, '$')).toBe('0');
    expect(boxText(0.555556, '', '%')).toBe('0.556');
    expect(boxText(7.375, '', '%')).toBe('7.375');
    expect(boxText(12.34567, '', 'mos')).toBe('12.34567');
    expect(boxText('', '$')).toBe('');
  });
});
