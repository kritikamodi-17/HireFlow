type Bucket = { count: number; resetAt: number };

const g = globalThis as unknown as { hireflowRate?: Map<string, Bucket> };
const store = (g.hireflowRate ??= new Map<string, Bucket>());

/** Simple in-memory rate limiter (Redis stand-in). */
export function rateLimit(
  key: string,
  limit = 60,
  windowMs = 60_000,
): { ok: boolean; remaining: number } {
  const now = Date.now();
  const existing = store.get(key);
  if (!existing || existing.resetAt <= now) {
    store.set(key, { count: 1, resetAt: now + windowMs });
    return { ok: true, remaining: limit - 1 };
  }
  if (existing.count >= limit) {
    return { ok: false, remaining: 0 };
  }
  existing.count += 1;
  return { ok: true, remaining: limit - existing.count };
}
