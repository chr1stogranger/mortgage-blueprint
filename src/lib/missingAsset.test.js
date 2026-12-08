// A browser that loads Blueprint while a deploy is rolling over can ask for a
// bundle file the answering deployment does not have. That request must get a
// 404 the browser will not keep, never the app page with a long cache: Ops
// served index.html for a missing /assets/ file under a one-year immutable
// cache and the tab stayed blank (2026-12-07). These rules are what keep
// Blueprint out of that.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const config = JSON.parse(readFileSync(new URL('../../vercel.json', import.meta.url), 'utf8'));
const MISSING = '/assets/index-NOPE12345.js';
const matches = (source, path) => new RegExp(`^${source}$`).test(path);

describe('a missing bundle file', () => {
  it('is never answered with the app page', () => {
    const hit = config.rewrites.find((r) => matches(r.source, MISSING));
    expect(hit).toBeUndefined();
  });

  it('still lets every page fall back to the app', () => {
    const fallback = config.rewrites.find((r) => r.destination === '/index.html');
    expect(fallback).toBeTruthy();
    for (const path of ['/calculator', '/markets/ca', '/r/abc']) {
      expect(matches(fallback.source, path)).toBe(true);
    }
    expect(matches(fallback.source, '/api/rates')).toBe(false);
  });

  it('gets no long-lived cache header', () => {
    for (const rule of config.headers) {
      if (!matches(rule.source, MISSING)) continue;
      const cache = rule.headers.find((h) => h.key.toLowerCase() === 'cache-control');
      if (cache) expect(cache.value).not.toMatch(/immutable|max-age=[1-9]/);
    }
  });
});
