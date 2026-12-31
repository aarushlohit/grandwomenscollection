import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/server/admin-auth";
import { getAdminDb } from "@/lib/server/firebase-admin";

export const dynamic = "force-dynamic";

export async function GET() {
  const unauthorized = await requireAdminApi();
  if (unauthorized) return unauthorized;

  const db = getAdminDb();
  if (!db) {
    return NextResponse.json(
      { events: [], summary: { total: 0, honeypot: 0, decoyLogins: 0, canaryProbes: 0 } },
      { headers: { "Cache-Control": "no-store" } },
    );
  }

  try {
    const [secSnap, auditSnap] = await Promise.all([
      db.collection("securityEvents").orderBy("createdAt", "desc").limit(100).get(),
      db.collection("auditLogs").orderBy("timestamp", "desc").limit(30).get(),
    ]);

    const events = secSnap.docs.map((doc) => {
      const data = doc.data() as Record<string, unknown>;
      const createdAt =
        typeof data.createdAt === "string"
          ? data.createdAt
          : data.createdAt && typeof (data.createdAt as { toDate?: () => Date }).toDate === "function"
            ? (data.createdAt as { toDate: () => Date }).toDate().toISOString()
            : "";
      return {
        id: doc.id,
        type: String(data.type ?? "security-event"),
        severity: String(data.severity ?? "medium"),
        source: String(data.source ?? "web"),
        sourceIp: String(data.sourceIp ?? "unknown"),
        route: String(data.route ?? ""),
        action: String(data.action ?? ""),
        userAgent: String(data.userAgent ?? ""),
        createdAt,
        details: data.details && typeof data.details === "object" ? data.details : {},
      };
    });

    const audits = auditSnap.docs.map((doc) => {
      const data = doc.data() as Record<string, unknown>;
      return {
        id: doc.id,
        timestamp: String(data.timestamp ?? ""),
        actorEmail: String(data.actorEmail ?? "anonymous"),
        role: String(data.role ?? "none"),
        action: String(data.action ?? ""),
        resource: String(data.resource ?? ""),
        outcome: String(data.outcome ?? ""),
        ip: String(data.ip ?? "unknown"),
      };
    });

    const summary = {
      total: events.length,
      honeypot: events.filter((e) => e.type === "honeypot-activity").length,
      decoyLogins: events.filter((e) => e.action === "decoy-login" || e.action === "decoy-login-attempt").length,
      canaryProbes: events.filter((e) => e.action.startsWith("canary-") || e.route.startsWith("/api/internal") || e.route.startsWith("/api/private")).length,
    };

    return NextResponse.json(
      { events, audits, summary },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (err) {
    console.error("[admin/security] Failed to load security events:", err);
    return NextResponse.json(
      { error: "Unable to load security alerts." },
      { status: 500, headers: { "Cache-Control": "no-store" } },
    );
  }
}
