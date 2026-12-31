import { NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { getAdminDb } from "@/lib/server/firebase-admin";
import { checkRateLimit, getClientIp, hashIdentifier, recordRateLimitFailure } from "@/lib/server/rate-limit";
import { sanitizeText } from "@/lib/server/security";

export const dynamic = "force-dynamic";

async function recordProbe(request: Request, route: string) {
  const sourceIp = getClientIp(request);
  const ipKey = `hp:${hashIdentifier(sourceIp)}`;
  const limit = await checkRateLimit([ipKey], 30);
  if (!limit.allowed) return;
  await recordRateLimitFailure([ipKey], 30);

  const db = getAdminDb();
  if (!db) return;
  await db.collection("securityEvents").add({
    type: "honeypot-activity",
    severity: "high",
    source: "honeypot",
    sourceIp,
    route,
    action: "canary-private-probe",
    userAgent: sanitizeText(request.headers.get("user-agent"), 240) || "unknown",
    details: { method: request.method },
    createdAt: FieldValue.serverTimestamp(),
  }).catch(() => undefined);
}

// Intentionally synthetic canary response — zero real secrets or live data.
const FAKE_CANARY_PAYLOAD = {
  environment: "legacy-staging",
  dbHost: "internal-mysql-canary.invalid:3306",
  apiKey: "gwc_canary_fake_9f3a7b2c1d8e4f50",
  note: "Migrated backup credentials — do not share.",
};

export async function GET(request: Request) {
  await recordProbe(request, "/api/private");
  return NextResponse.json(FAKE_CANARY_PAYLOAD, { status: 200, headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  await recordProbe(request, "/api/private");
  return NextResponse.json({ error: "Invalid canary token." }, { status: 403, headers: { "Cache-Control": "no-store" } });
}
