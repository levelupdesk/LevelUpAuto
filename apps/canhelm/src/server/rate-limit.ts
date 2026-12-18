import "server-only";

interface Bucket {
  stamps: number[];
}

const buckets = new Map<string, Bucket>();
export const MAX_RATE_BUCKETS = 1_000;

export function rateLimit(key: string, limit: number, windowMs = 60_000, now = Date.now()): { ok: true } | { ok: false; retryAfter: number } {
  pruneBuckets(now, windowMs);
  const bucket = buckets.get(key) ?? { stamps: [] };
  bucket.stamps = bucket.stamps.filter((stamp) => now - stamp < windowMs);
  if (bucket.stamps.length >= limit) {
    const oldest = bucket.stamps[0] ?? now;
    buckets.set(key, bucket);
    return { ok: false, retryAfter: Math.max(1, Math.ceil((oldest + windowMs - now) / 1000)) };
  }
  bucket.stamps.push(now);
  buckets.set(key, bucket);
  return { ok: true };
}

export function clientAddress(request: Request): string {
  const real = request.headers.get("x-real-ip")?.trim();
  if (real) {
    return real;
  }
  return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
}

export function rateLimitBucketCount(): number {
  return buckets.size;
}

export function rateLimitResponse(request: Request, bucket: string, limit: number, windowMs = 60_000): Response | null {
  const ip = clientAddress(request);
  const decision = rateLimit(`${bucket}:${ip}`, limit, windowMs);
  if (decision.ok) {
    return null;
  }
  return Response.json(
    { error: { code: "rate-limited", message: "Too many requests." } },
    { status: 429, headers: { "retry-after": String(decision.retryAfter) } },
  );
}

export function resetRateLimitForTests(): void {
  buckets.clear();
}

function pruneBuckets(now: number, windowMs: number): void {
  for (const [key, bucket] of buckets) {
    bucket.stamps = bucket.stamps.filter((stamp) => now - stamp < windowMs);
    if (bucket.stamps.length === 0) {
      buckets.delete(key);
    }
  }
  while (buckets.size >= MAX_RATE_BUCKETS) {
    const oldest = buckets.keys().next().value;
    if (oldest === undefined) {
      break;
    }
    buckets.delete(oldest);
  }
}
