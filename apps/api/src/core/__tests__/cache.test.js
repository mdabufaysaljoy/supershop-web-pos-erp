import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  CACHE_KEYS,
  cacheDel,
  cacheGet,
  cacheInvalidatePattern,
  cacheRemember,
  cacheSet,
  clearCache,
} from '../cache.js';

afterEach(clearCache);

describe('CACHE_KEYS', () => {
  it('generates predictable namespaced keys', () => {
    expect(CACHE_KEYS.categoryTree('en')).toBe('supershop:cache:categories:tree:en');
    expect(CACHE_KEYS.categoryTreePattern()).toBe('supershop:cache:categories:tree:*');
    expect(CACHE_KEYS.siteChrome('ar')).toBe('supershop:cache:site:chrome:ar');
    expect(CACHE_KEYS.publicTracking()).toBe('supershop:cache:tracking:public');
  });
});

describe('process-local cache', () => {
  it('stores cloned values, expires them and deletes explicit keys', async () => {
    vi.useFakeTimers();
    const value = { nested: { ok: true } };
    await cacheSet('item', value, 2);
    value.nested.ok = false;
    expect(await cacheGet('item')).toEqual({ nested: { ok: true } });
    vi.advanceTimersByTime(2_001);
    expect(await cacheGet('item')).toBeNull();
    await cacheSet('item', 1);
    expect(await cacheDel('item')).toBe(1);
    expect(await cacheDel()).toBe(0);
    vi.useRealTimers();
  });

  it('remembers fetched values and invalidates matching namespaces', async () => {
    const fetcher = vi.fn().mockResolvedValue({ fresh: true });
    expect(await cacheRemember('supershop:cache:test:one', 60, fetcher)).toEqual({ fresh: true });
    expect(await cacheRemember('supershop:cache:test:one', 60, fetcher)).toEqual({ fresh: true });
    await cacheSet('supershop:cache:test:two', { fresh: true });
    await cacheSet('supershop:cache:other', { keep: true });
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(await cacheInvalidatePattern('supershop:cache:test:*')).toBe(2);
    expect(await cacheGet('supershop:cache:other')).toEqual({ keep: true });
  });
});
