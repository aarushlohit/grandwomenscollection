import { NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { getAdminDb } from "@/lib/server/firebase-admin";
import { checkRateLimit, getClientIp, hashIdentifier, recordRateLimitFailure } from "@/lib/server/rate-limit";
import { sanitizeText } from "@/lib/server/security";

export const dynamic = "force-dynamic";

// Intentionally synthetic decoy identity (completely isolated from real auth).
const DECOY_EMAIL = "ops-backup@gwc-internal.example";

async function logHoneypotEvent(request: Request, action: string, route: string, severity: "medium" | "high" | "critical", attemptedEmail?: string) {
  const sourceIp = getClientIp(request);
  const ipKey = `hp:${hashIdentifier(sourceIp)}`;
  const limit = await checkRateLimit([ipKey], 30);
  if (!limit.allowed) return;
  await recordRateLimitFailure([ipKey], 30);

  const db = getAdminDb();
  if (!db) return;

  try {
    await db.collection("securityEvents").add({
      type: "honeypot-activity",
      severity,
      source: "honeypot",
      sourceIp,
      route: sanitizeText(route, 200),
      action: sanitizeText(action, 80),
      userAgent: sanitizeText(request.headers.get("user-agent"), 240) || "unknown",
      details: {
        method: request.method,
        ...(attemptedEmail ? { attemptedUser: sanitizeText(attemptedEmail, 120) } : {}),
      },
      createdAt: FieldValue.serverTimestamp(),
    });
  } catch (err) {
    console.warn("[honeypot] Failed to persist alert:", err);
  }
}

export async function POST(request: Request) {
  try {
    const contentLength = Number(request.headers.get("content-length") ?? "0");
    if (Number.isFinite(contentLength) && contentLength > 4096) {
      return NextResponse.json(
        { ok: false, error: "Payload too large." },
        { status: 413, headers: { "Cache-Control": "no-store" } },
      );
    }
    const rawText = await request.text();
    if (rawText.length > 4096) {
      return NextResponse.json(
        { ok: false, error: "Payload too large." },
        { status: 413, headers: { "Cache-Control": "no-store" } },
      );
    }
    const body = (rawText ? JSON.parse(rawText) : {}) as {
      action?: unknown;
      route?: unknown;
      email?: unknown;
    };
    const action = sanitizeText(body.action, 80) || "decoy-login-attempt";
    const route = sanitizeText(body.route, 200) || "/admin-login";
    const email = sanitizeText(body.email, 120);

    // Never store or inspect any real password, cookie, or Authorization header.
    const matchedDecoy = email.toLowerCase() === DECOY_EMAIL;
    await logHoneypotEvent(
      request,
      matchedDecoy ? "decoy-login" : action,
      route,
      matchedDecoy || action.startsWith("canary-") ? "critical" : "high",
      email || undefined,
    );

    return NextResponse.json(
      { ok: true, mode: "recorded" },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return NextResponse.json({ ok: true }, { status: 200, headers: { "Cache-Control": "no-store" } });
  }
}

export async function GET(request: Request) {
  await logHoneypotEvent(request, "canary-probe", "/api/auth/honeypot", "high");
  return new NextResponse("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });
}
