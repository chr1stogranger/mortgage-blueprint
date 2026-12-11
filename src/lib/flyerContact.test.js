import { describe, it, expect } from 'vitest';
import { cardState, markCard, visitorId, typePhone, contactProblem, SKIP_TTL_MS } from './flyerContact.js';

const store = () => { const m = {}; return { getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, m }; };

describe('flyer contact card', () => {
  it('remembers a sent card for good and a skip for a while, per flyer', () => {
    const ls = store();
    expect(cardState('a', ls)).toBe(null);
    markCard('a', 'skipped', ls, 1000);
    expect(cardState('a', ls, 2000)).toBe('skipped');
    expect(cardState('b', ls, 2000)).toBe(null);
    expect(cardState('a', ls, 1000 + SKIP_TTL_MS)).toBe(null);
    markCard('a', 'sent', ls, 3000);
    expect(cardState('a', ls, 3000 + SKIP_TTL_MS * 100)).toBe('sent');
  });
  it('survives no storage and a broken value', () => {
    expect(cardState('a', null)).toBe(null);
    expect(cardState('a', { getItem: () => '{nope' })).toBe(null);
    expect(() => markCard('a', 'sent', null)).not.toThrow();
  });
  it('keeps one id per browser', () => {
    const ls = store();
    const id = visitorId(ls);
    expect(id).toMatch(/^[a-f0-9]{32}$/);
    expect(visitorId(ls)).toBe(id);
    expect(visitorId(null)).toMatch(/^[a-f0-9]{32}$/);
  });
  it('formats a phone as it is typed', () => {
    expect(typePhone('415')).toBe('415');
    expect(typePhone('41555')).toBe('(415) 55');
    expect(typePhone('+1 415 555 2671')).toBe('(415) 555-2671');
    expect(typePhone('+44 20 7946 0958')).toBe('+44 20 7946 0958');
  });
  it('needs a name and one way to reach them', () => {
    expect(contactProblem({ name: 'Sam', phone: '(415) 555-2671' })).toBe(null);
    expect(contactProblem({ name: 'Sam', email: 's@b.example' })).toBe(null);
    expect(contactProblem({ name: ' ' }).field).toBe('name');
    expect(contactProblem({ name: 'Sam' }).field).toBe('reach');
    expect(contactProblem({ name: 'Sam', phone: '12' }).field).toBe('phone');
    expect(contactProblem({ name: 'Sam', email: 'x' }).field).toBe('email');
  });
});
