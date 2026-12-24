import { NextResponse } from "next/server";
import {
  clearAdminSessionCookie,
  getAdminSession,
  setAdminSessionCookie,
  verifyAdminCredentials,
} from "@/lib/server/admin-auth";

export const dynamic = "force-dynamic";

const MAX_FAILED_ATTEMPTS = 8;
const WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const failedAttempts = new Map<string, { count: number; resetAt: number }>();

function getClientKey(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  return "local";
}

function checkRateLimit(clientKey: string): { allowed: boolean; retryAfterSec?: number } {
  const now = Date.now();
  const entry = failedAttempts.get(clientKey);
  if (!entry || now >= entry.resetAt) {
    failedAttempts.delete(clientKey);
    return { allowed: true };
  }
  if (entry.count >= MAX_FAILED_ATTEMPTS) {
    return {
      allowed: false,
      retryAfterSec: Math.max(1, Math.ceil((entry.resetAt - now) / 1000)),
    };
  }
  return { allowed: true };
}

function recordFailedAttempt(clientKey: string): void {
  const now = Date.now();
  const entry = failedAttempts.get(clientKey);
  if (!entry || now >= entry.resetAt) {
    failedAttempts.set(clientKey, { count: 1, resetAt: now + WINDOW_MS });
  } else {
    entry.count += 1;
  }
}

function isSameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (!host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

export async function GET() {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json(
      { authenticated: false },
      { headers: { "Cache-Control": "no-store" } },
    );
  }
  return NextResponse.json(
    {
      authenticated: true,
      user: {
        email: session.email,
        role: session.role,
      },
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(request: Request) {
  if (!isSameOrigin(request)) {
    return NextResponse.json(
      { error: "Forbidden cross-origin request." },
      { status: 403, headers: { "Cache-Control": "no-store" } },
    );
  }

  const clientKey = getClientKey(request);
  const limit = checkRateLimit(clientKey);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Too many failed attempts. Please wait a few minutes and try again." },
      {
        status: 429,
        headers: {
          "Cache-Control": "no-store",
          "Retry-After": String(limit.retryAfterSec ?? 60),
        },
      },
    );
  }

  try {
    const body = (await request.json()) as { email?: string; password?: string };
    const email = typeof body?.email === "string" ? body.email : "";
    const password = typeof body?.password === "string" ? body.password : "";

    const result = verifyAdminCredentials(email, password);
    if (!result.ok) {
      recordFailedAttempt(clientKey);
      return NextResponse.json(
        { error: result.error },
        { status: 401, headers: { "Cache-Control": "no-store" } },
      );
    }

    failedAttempts.delete(clientKey);
    const response = NextResponse.json(
      {
        authenticated: true,
        user: result.user,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
    setAdminSessionCookie(response, result.user);
    return response;
  } catch {
    return NextResponse.json(
      { error: "Invalid login request." },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }
}

export async function DELETE(request: Request) {
  if (!isSameOrigin(request)) {
    return NextResponse.json(
      { error: "Forbidden cross-origin request." },
      { status: 403, headers: { "Cache-Control": "no-store" } },
    );
  }
  const response = NextResponse.json(
    { authenticated: false },
    { headers: { "Cache-Control": "no-store" } },
  );
  clearAdminSessionCookie(response);
  return response;
}
