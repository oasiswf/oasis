import "server-only";
import { errorResponse } from "@/lib/server/http";

/**
 * Fixed-window, in-memory rate limiter for mutation endpoints.
 * Per-instance only: on multi-instance/serverless deployments, back this with a shared store
 * (e.g. Upstash Redis) using the same `limit(key)` contract.
 */
const buckets = new Map<string, { count: number; resetAt: number }>();

export function rateLimit(key: string, { limit, windowMs }: { limit: number; windowMs: number }) {
  const now = Date.now();
  const bucket = buckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    if (buckets.size > 10_000) {
      for (const [k, b] of buckets) if (b.resetAt <= now) buckets.delete(k);
    }
    return null;
  }
  bucket.count += 1;
  if (bucket.count > limit) {
    const retryAfter = Math.ceil((bucket.resetAt - now) / 1000);
    return errorResponse(429, "Too many requests. Please slow down.", { retryAfter });
  }
  return null;
}
