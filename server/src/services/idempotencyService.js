// JVM/Node-local stand-in for Redis `SET key NX EX 86400`.
// Node runs JS on a single thread and claim() has no `await` inside, so the
// check-and-set below is atomic: of N simultaneous callers exactly one wins.
const TTL_MS = 24 * 60 * 60 * 1000;
const seen = new Map(); // packetHash -> claimedAt (ms)

export const idempotencyService = {
  /** @returns {boolean} true if the caller is the first claimer, false if duplicate */
  claim(packetHash, now = Date.now()) {
    const claimedAt = seen.get(packetHash);
    if (claimedAt !== undefined && now - claimedAt < TTL_MS) return false;
    seen.set(packetHash, now);
    return true;
  },

  /** Give the hash back (only used when settlement failed for a retryable reason). */
  release(packetHash) {
    seen.delete(packetHash);
  },

  evictExpired(now = Date.now()) {
    for (const [hash, claimedAt] of seen) {
      if (now - claimedAt >= TTL_MS) seen.delete(hash);
    }
  },

  size: () => seen.size,
  clear: () => seen.clear(),
};

// Equivalent of @EnableScheduling cache eviction. unref() so it never blocks process exit.
export function startIdempotencyEviction(everyMs = 10 * 60 * 1000) {
  const timer = setInterval(() => idempotencyService.evictExpired(), everyMs);
  timer.unref();
  return timer;
}
