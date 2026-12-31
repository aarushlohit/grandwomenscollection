import crypto from "node:crypto";
import { getAdminDb } from "@/lib/server/firebase-admin";

interface RateLimitEntry {
  count: number;
  windowStart: number;
  lockoutUntil: number;
}

const DEFAULT_MAX_ATTEMPTS = 8;
const DEFAULT_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const BASE_LOCKOUT_MS = 60 * 1000; // 1 minute exponential backoff base
const MAX_LOCKOUT_MS = 60 * 60 * 1000; // 1 hour cap
const MAX_MEMORY_ENTRIES = 5_000;
const RATE_LIMIT_COLLECTION = "rateLimits";

const memoryStore = new Map<string, RateLimitEntry>();

function pruneMemory(now: number, windowMs: number): void {
  if (memoryStore.size < MAX_MEMORY_ENTRIES) return;
  for (const [key, entry] of memoryStore.entries()) {
    if (now > entry.lockoutUntil && now - entry.windowStart > windowMs) {
      memoryStore.delete(key);
    }
  }
}

function getMaxAttempts(): number {
  const raw = Number(process.env.ADMIN_MAX_FAILED_ATTEMPTS);
  return Number.isInteger(raw) && raw >= 3 && raw <= 50 ? raw : DEFAULT_MAX_ATTEMPTS;
}

function getWindowMs(): number {
  const raw = Number(process.env.ADMIN_RATE_LIMIT_WINDOW_MS);
  return Number.isFinite(raw) && raw >= 60_000 ? raw : DEFAULT_WINDOW_MS;
}

function toDocId(key: string): string {
  return crypto.createHash("sha256").update(key).digest("hex").slice(0, 40);
}

export function getClientIp(request: Request): string {
  const cfIp = request.headers.get("cf-connecting-ip")?.trim();
  if (cfIp) return cfIp.slice(0, 64);
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first.slice(0, 64);
  }
  return (request.headers.get("x-real-ip")?.trim() || "local").slice(0, 64);
}

export function hashIdentifier(value: string): string {
  return crypto.createHash("sha256").update(value.trim().toLowerCase()).digest("hex").slice(0, 24);
}

async function readEntries(keys: string[]): Promise<Map<string, RateLimitEntry>> {
  const result = new Map<string, RateLimitEntry>();
  const missingKeys: string[] = [];

  for (const key of keys) {
    const mem = memoryStore.get(key);
    if (mem) {
      result.set(key, mem);
    } else {
      missingKeys.push(key);
    }
  }

  if (missingKeys.length === 0) return result;

  const db = getAdminDb();
  if (!db) return result;

  try {
    const refs = missingKeys.map((key) => db.collection(RATE_LIMIT_COLLECTION).doc(toDocId(key)));
    const snaps = await db.getAll(...refs);
    snaps.forEach((snap, idx) => {
      if (!snap.exists) return;
      const data = snap.data() as Partial<RateLimitEntry>;
      if (
        typeof data.count === "number" &&
        typeof data.windowStart === "number" &&
        typeof data.lockoutUntil === "number"
      ) {
        const entry = {
          count: data.count,
          windowStart: data.windowStart,
          lockoutUntil: data.lockoutUntil,
        };
        result.set(missingKeys[idx], entry);
        memoryStore.set(missingKeys[idx], entry);
      }
    });
  } catch {
    // Serve from in-memory map on Firestore errors.
  }
  return result;
}

export async function checkRateLimit(keys: string[], maxOverride?: number): Promise<{
  allowed: boolean;
  retryAfterSec?: number;
}> {
  const now = Date.now();
  const windowMs = getWindowMs();
  const maxAttempts = maxOverride ?? getMaxAttempts();
  pruneMemory(now, windowMs);
  const entries = await readEntries(keys);

  let maxRetryAfterMs = 0;
  for (const key of keys) {
    const entry = entries.get(key);
    if (!entry) continue;
    if (entry.lockoutUntil > now) {
      maxRetryAfterMs = Math.max(maxRetryAfterMs, entry.lockoutUntil - now);
    } else if (entry.count >= maxAttempts && now - entry.windowStart <= windowMs) {
      maxRetryAfterMs = Math.max(maxRetryAfterMs, entry.windowStart + windowMs - now);
    }
  }

  if (maxRetryAfterMs > 0) {
    return {
      allowed: false,
      retryAfterSec: Math.max(1, Math.ceil(maxRetryAfterMs / 1000)),
    };
  }
  return { allowed: true };
}

export async function recordRateLimitFailure(keys: string[], maxOverride?: number): Promise<void> {
  const now = Date.now();
  const windowMs = getWindowMs();
  const maxAttempts = maxOverride ?? getMaxAttempts();
  pruneMemory(now, windowMs);
  const entries = await readEntries(keys);
  const db = getAdminDb();

  const updated = new Map<string, RateLimitEntry>();
  for (const key of keys) {
    const existing = entries.get(key);
    let next: RateLimitEntry;
    if (!existing || now - existing.windowStart > windowMs) {
      next = { count: 1, windowStart: now, lockoutUntil: 0 };
    } else {
      const nextCount = existing.count + 1;
      let lockoutUntil = existing.lockoutUntil;
      if (nextCount >= maxAttempts) {
        const overflow = nextCount - maxAttempts;
        const lockoutMs = Math.min(MAX_LOCKOUT_MS, BASE_LOCKOUT_MS * 2 ** overflow);
        lockoutUntil = now + lockoutMs;
      }
      next = { count: nextCount, windowStart: existing.windowStart, lockoutUntil };
    }
    memoryStore.set(key, next);
    updated.set(key, next);
  }

  if (!db) return;
  try {
    const batch = db.batch();
    updated.forEach((entry, key) => {
      batch.set(db.collection(RATE_LIMIT_COLLECTION).doc(toDocId(key)), entry);
    });
    await batch.commit();
  } catch {
    // In-memory fallback already updated.
  }
}

export async function clearRateLimit(keys: string[]): Promise<void> {
  for (const key of keys) {
    memoryStore.delete(key);
  }
  const db = getAdminDb();
  if (!db) return;
  try {
    const batch = db.batch();
    for (const key of keys) {
      batch.delete(db.collection(RATE_LIMIT_COLLECTION).doc(toDocId(key)));
    }
    await batch.commit();
  } catch {
    // Ignore cleanup errors.
  }
}
