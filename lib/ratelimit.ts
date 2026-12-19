import { createHash } from "node:crypto";
import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";

// 10 requests per minute and 100 per day per visitor.
// With Upstash env vars set, limits hold across all serverless instances and
// Redis stores only a hashed IP and a counter, never request text.
// Without them, a per-instance in-memory limiter is used (fine for local dev).

const PER_MINUTE = 10;
const PER_DAY = 100;

type Verdict = { ok: true } | { ok: false; retryAfter: number };

let upstash: { minute: Ratelimit; day: Ratelimit } | null | undefined;

function getUpstash() {
  if (upstash !== undefined) return upstash;
  if (process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN) {
    const redis = Redis.fromEnv();
    upstash = {
      minute: new Ratelimit({ redis, limiter: Ratelimit.slidingWindow(PER_MINUTE, "1 m"), prefix: "br:m" }),
      day: new Ratelimit({ redis, limiter: Ratelimit.fixedWindow(PER_DAY, "1 d"), prefix: "br:d" }),
    };
  } else {
    upstash = null;
  }
  return upstash;
}

const memory = new Map<string, number[]>();

function memoryLimit(id: string): Verdict {
  const now = Date.now();
  const hits = (memory.get(id) ?? []).filter((t) => now - t < 86_400_000);
  const lastMinute = hits.filter((t) => now - t < 60_000);
  if (lastMinute.length >= PER_MINUTE) {
    return { ok: false, retryAfter: Math.ceil((60_000 - (now - lastMinute[0])) / 1000) };
  }
  if (hits.length >= PER_DAY) {
    return { ok: false, retryAfter: Math.ceil((86_400_000 - (now - hits[0])) / 1000) };
  }
  hits.push(now);
  memory.set(id, hits);
  if (memory.size > 5000) memory.clear(); // keep memory bounded
  return { ok: true };
}

export function clientId(req: Request): string {
  const fwd = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const ip = fwd || req.headers.get("x-real-ip") || "unknown";
  return createHash("sha256").update(`briefready:${ip}`).digest("hex").slice(0, 32);
}

export async function checkRateLimit(id: string): Promise<Verdict> {
  const u = getUpstash();
  if (!u) return memoryLimit(id);
  try {
    const m = await u.minute.limit(id);
    if (!m.success) return { ok: false, retryAfter: Math.max(1, Math.ceil((m.reset - Date.now()) / 1000)) };
    const d = await u.day.limit(id);
    if (!d.success) return { ok: false, retryAfter: Math.max(1, Math.ceil((d.reset - Date.now()) / 1000)) };
    return { ok: true };
  } catch {
    // If Redis is unreachable, don't block users; fall back to memory.
    return memoryLimit(id);
  }
}

// ---------------------------------------------------------------------------
// Save / autosave limit for signed-in users: separate counters from /api/analyze.
// Autosave is debounced to ~1 request a second while typing, so 120 a minute is generous.
// ---------------------------------------------------------------------------

const SAVE_PER_MINUTE = 120;
let saveUpstash: Ratelimit | null | undefined;
const saveMemory = new Map<string, number[]>();

export async function checkSaveRateLimit(userId: string): Promise<Verdict> {
  if (saveUpstash === undefined) {
    saveUpstash =
      process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN
        ? new Ratelimit({ redis: Redis.fromEnv(), limiter: Ratelimit.slidingWindow(SAVE_PER_MINUTE, "1 m"), prefix: "br:s" })
        : null;
  }
  const id = createHash("sha256").update(`briefready-save:${userId}`).digest("hex").slice(0, 32);
  if (saveUpstash) {
    try {
      const r = await saveUpstash.limit(id);
      return r.success ? { ok: true } : { ok: false, retryAfter: Math.max(1, Math.ceil((r.reset - Date.now()) / 1000)) };
    } catch {
      // fall through to memory
    }
  }
  const now = Date.now();
  const hits = (saveMemory.get(id) ?? []).filter((t) => now - t < 60_000);
  if (hits.length >= SAVE_PER_MINUTE) return { ok: false, retryAfter: Math.ceil((60_000 - (now - hits[0])) / 1000) };
  hits.push(now);
  saveMemory.set(id, hits);
  if (saveMemory.size > 5000) saveMemory.clear();
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Named limits for the newer endpoints (call transcription, inbound email):
// `max` hits per `windowSec`, per key. Upstash when configured, memory otherwise.
// ---------------------------------------------------------------------------

const namedUpstash = new Map<string, Ratelimit | null>();
const namedMemory = new Map<string, number[]>();

export async function checkLimit(name: string, key: string, max: number, windowSec: number): Promise<Verdict> {
  const configKey = `${name}:${max}:${windowSec}`;
  if (!namedUpstash.has(configKey)) {
    namedUpstash.set(
      configKey,
      process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN
        ? new Ratelimit({ redis: Redis.fromEnv(), limiter: Ratelimit.slidingWindow(max, `${windowSec} s`), prefix: `br:${name}` })
        : null,
    );
  }
  const id = createHash("sha256").update(`briefready-${name}:${key}`).digest("hex").slice(0, 32);
  const u = namedUpstash.get(configKey);
  if (u) {
    try {
      const r = await u.limit(id);
      return r.success ? { ok: true } : { ok: false, retryAfter: Math.max(1, Math.ceil((r.reset - Date.now()) / 1000)) };
    } catch {
      // fall through to memory
    }
  }
  const now = Date.now();
  const windowMs = windowSec * 1000;
  const memKey = `${name}:${id}`;
  const hits = (namedMemory.get(memKey) ?? []).filter((t) => now - t < windowMs);
  if (hits.length >= max) return { ok: false, retryAfter: Math.ceil((windowMs - (now - hits[0])) / 1000) };
  hits.push(now);
  namedMemory.set(memKey, hits);
  if (namedMemory.size > 5000) namedMemory.clear();
  return { ok: true };
}
