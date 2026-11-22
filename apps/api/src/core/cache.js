const cache = new Map();

/**
 * Standard cache key namespaces.
 */
export const CACHE_KEYS = {
  categoryTree: (lang) => `supershop:cache:categories:tree:${lang}`,
  categoryTreePattern: () => 'supershop:cache:categories:tree:*',
  publicTracking: () => 'supershop:cache:tracking:public',
  publicProduct: (slug, lang) => `supershop:cache:product:${slug}:${lang}`,
  publicProductPattern: (slug = '*') => `supershop:cache:product:${slug}:*`,
  siteChrome: (lang) => `supershop:cache:site:chrome:${lang}`,
  siteChromePattern: () => 'supershop:cache:site:chrome:*',
};

/** Whether a cache entry still has time remaining. */
const alive = (entry) => entry && entry.expiresAt > Date.now();

/**
 * Gets an item from the process-local cache.
 * @template T
 * @param {string} key
 * @returns {Promise<T | null>}
 */
export async function cacheGet(key) {
  const entry = cache.get(key);
  if (!alive(entry)) {
    cache.delete(key);
    return null;
  }
  return structuredClone(entry.value);
}

/**
 * Sets an item with a TTL in seconds.
 * @param {string} key
 * @param {unknown} value
 * @param {number} [ttlSeconds=300]
 * @returns {Promise<boolean>}
 */
export async function cacheSet(key, value, ttlSeconds = 300) {
  cache.set(key, {
    value: structuredClone(value),
    expiresAt: Date.now() + Math.max(1, ttlSeconds) * 1000,
  });
  return true;
}

/**
 * Deletes one or more keys.
 * @param {...string} keys
 * @returns {Promise<number>}
 */
export async function cacheDel(...keys) {
  const validKeys = keys.filter(Boolean);
  if (!validKeys.length) return 0;
  let deleted = 0;
  for (const key of validKeys) if (cache.delete(key)) deleted += 1;
  return deleted;
}

/**
 * Cache-aside helper with source fallback on a cache miss.
 * @template T
 * @param {string} key
 * @param {number} ttlSeconds
 * @param {() => Promise<T>} fetcherFn
 * @returns {Promise<T>}
 */
export async function cacheRemember(key, ttlSeconds, fetcherFn) {
  const cached = await cacheGet(key);
  if (cached !== null && cached !== undefined) {
    return cached;
  }

  const fresh = await fetcherFn();
  if (fresh !== null && fresh !== undefined) {
    void cacheSet(key, fresh, ttlSeconds);
  }
  return fresh;
}

/**
 * Invalidates keys matching the cache namespace's `*` wildcard patterns.
 * @param {string} pattern
 * @returns {Promise<number>} deleted count
 */
export async function cacheInvalidatePattern(pattern) {
  const escaped = pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replaceAll('*', '.*');
  const matcher = new RegExp(`^${escaped}$`);
  let deleted = 0;
  for (const key of cache.keys()) if (matcher.test(key) && cache.delete(key)) deleted += 1;
  return deleted;
}

export function clearCache() {
  cache.clear();
}
