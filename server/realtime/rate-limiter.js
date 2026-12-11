/** Sliding-window rate limiter. check(key) returns true when allowed. */
export function createRateLimiter({ max, windowMs }) {
  const hits = new Map();
  let lastSweep = Date.now();
  return {
    check(key, now = Date.now()) {
      if (now - lastSweep > windowMs * 2) {
        for (const [k, arr] of hits) if (!arr.length || now - arr[arr.length - 1] > windowMs) hits.delete(k);
        lastSweep = now;
      }
      const arr = (hits.get(key) || []).filter((t) => now - t < windowMs);
      if (arr.length >= max) {
        hits.set(key, arr);
        return false;
      }
      arr.push(now);
      hits.set(key, arr);
      return true;
    },
  };
}
