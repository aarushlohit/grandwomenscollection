import { NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { getAdminDb } from "@/lib/server/firebase-admin";
import { checkRateLimit, getClientIp, hashIdentifier, recordRateLimitFailure } from "@/lib/server/rate-limit";
import { sanitizeText } from "@/lib/server/security";

export const dynamic = "force-dynamic";

async function recordProbe(request: Request) {
  const sourceIp = getClientIp(request);
  const ipKey = `hp:${hashIdentifier(sourceIp)}`;
  const limit = await checkRateLimit([ipKey], 30);
  if (!limit.allowed) return;
  await recordRateLimitFailure([ipKey], 30);

  const db = getAdminDb();
  if (!db) return;
  await db.collection("securityEvents").add({
    type: "honeypot-activity",
    severity: "critical",
    source: "honeypot",
    sourceIp,
    route: "/api/internal/auth",
    action: "canary-internal-auth-probe",
    userAgent: sanitizeText(request.headers.get("user-agent"), 240) || "unknown",
    details: { method: request.method },
    createdAt: FieldValue.serverTimestamp(),
  }).catch(() => undefined);
}

export async function GET(request: Request) {
  await recordProbe(request);
  return NextResponse.json(
    {
      service: "legacy-auth-bridge",
      status: "deprecated",
      canaryToken: "gwc_canary_internal_0000_fake_sig",
    },
    { status: 200, headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(request: Request) {
  await recordProbe(request);
  return NextResponse.json(
    { authenticated: false, error: "Legacy endpoint disabled." },
    { status: 401, headers: { "Cache-Control": "no-store" } },
  );
}
