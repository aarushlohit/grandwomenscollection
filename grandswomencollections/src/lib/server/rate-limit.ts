import crypto from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";

interface RateLimitEntry {
  count: number;
  windowStart: number;
  lockoutUntil: number;
}

type RateLimitStore = Record<string, RateLimitEntry>;

const SECURITY_DIR = path.join(process.cwd(), "data", "security");
const RATE_LIMIT_FILE = path.join(SECURITY_DIR, "rate-limits.json");

const DEFAULT_MAX_ATTEMPTS = 8;
const DEFAULT_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const BASE_LOCKOUT_MS = 60 * 1000; // 1 minute exponential backoff base
const MAX_LOCKOUT_MS = 60 * 60 * 1000; // 1 hour cap

function getMaxAttempts(): number {
  const raw = Number(process.env.ADMIN_MAX_FAILED_ATTEMPTS);
  return Number.isInteger(raw) && raw >= 3 && raw <= 50 ? raw : DEFAULT_MAX_ATTEMPTS;
}

function getWindowMs(): number {
  const raw = Number(process.env.ADMIN_RATE_LIMIT_WINDOW_MS);
  return Number.isFinite(raw) && raw >= 60_000 ? raw : DEFAULT_WINDOW_MS;
}

export function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  return request.headers.get("x-real-ip")?.trim() || "local";
}

export function hashIdentifier(value: string): string {
  return crypto.createHash("sha256").update(value.trim().toLowerCase()).digest("hex").slice(0, 24);
}

async function readStore(): Promise<RateLimitStore> {
  try {
    const raw = await fs.readFile(RATE_LIMIT_FILE, "utf8");
    const parsed = JSON.parse(raw) as unknown;
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as RateLimitStore;
    }
  } catch {
    // First run or unreadable store -> start fresh.
  }
  return {};
}

async function writeStore(store: RateLimitStore): Promise<void> {
  await fs.mkdir(SECURITY_DIR, { recursive: true });
  const tempFile = `${RATE_LIMIT_FILE}.${crypto.randomUUID()}.tmp`;
  await fs.writeFile(tempFile, JSON.stringify(store), "utf8");
  await fs.rename(tempFile, RATE_LIMIT_FILE);
}

function pruneExpired(store: RateLimitStore, now: number, windowMs: number): void {
  for (const [key, entry] of Object.entries(store)) {
    if (now > entry.lockoutUntil && now - entry.windowStart > windowMs) {
      delete store[key];
    }
  }
}

export async function checkRateLimit(keys: string[]): Promise<{
  allowed: boolean;
  retryAfterSec?: number;
}> {
  const now = Date.now();
  const windowMs = getWindowMs();
  const maxAttempts = getMaxAttempts();
  const store = await readStore();
  pruneExpired(store, now, windowMs);

  let maxRetryAfterMs = 0;
  for (const key of keys) {
    const entry = store[key];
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

export async function recordRateLimitFailure(keys: string[]): Promise<void> {
  const now = Date.now();
  const windowMs = getWindowMs();
  const maxAttempts = getMaxAttempts();
  const store = await readStore();
  pruneExpired(store, now, windowMs);

  for (const key of keys) {
    const existing = store[key];
    if (!existing || now - existing.windowStart > windowMs) {
      store[key] = { count: 1, windowStart: now, lockoutUntil: 0 };
    } else {
      existing.count += 1;
      if (existing.count >= maxAttempts) {
        const overflow = existing.count - maxAttempts;
        const lockoutMs = Math.min(MAX_LOCKOUT_MS, BASE_LOCKOUT_MS * 2 ** overflow);
        existing.lockoutUntil = now + lockoutMs;
      }
    }
  }

  await writeStore(store);
}

export async function clearRateLimit(keys: string[]): Promise<void> {
  const store = await readStore();
  let changed = false;
  for (const key of keys) {
    if (key in store) {
      delete store[key];
      changed = true;
    }
  }
  if (changed) {
    await writeStore(store);
  }
}
