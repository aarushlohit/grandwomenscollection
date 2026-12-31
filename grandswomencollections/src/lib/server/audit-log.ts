import crypto from "node:crypto";
import { getAdminDb } from "@/lib/server/firebase-admin";
import { getClientIp } from "@/lib/server/rate-limit";

export interface AuditEventInput {
  request?: Request;
  actorEmail?: string;
  role?: string;
  action: string;
  resource: string;
  outcome: "success" | "failure" | "denied";
  details?: Record<string, string | number | boolean | null>;
}

interface AuditEventRecord {
  id: string;
  timestamp: string;
  requestId: string;
  actorEmail: string;
  role: string;
  ip: string;
  userAgent: string;
  action: string;
  resource: string;
  outcome: "success" | "failure" | "denied";
  details?: Record<string, string | number | boolean | null>;
}

const AUDIT_LOGS_COLLECTION = "auditLogs";

/**
 * Append-only audit log writer. Stores events in Firestore when configured
 * and falls back to structured JSON logs on stdout (never writes local files).
 * Never pass plaintext passwords, session cookies, TOTP secrets, or tokens in `details`.
 */
export async function recordAuditEvent(input: AuditEventInput): Promise<void> {
  const requestId =
    input.request?.headers.get("x-request-id")?.trim() || crypto.randomUUID();
  const record: AuditEventRecord = {
    id: crypto.randomUUID(),
    timestamp: new Date().toISOString(),
    requestId,
    actorEmail: input.actorEmail ?? "anonymous",
    role: input.role ?? "none",
    ip: input.request ? getClientIp(input.request) : "internal",
    userAgent: (input.request?.headers.get("user-agent") ?? "unknown").slice(0, 240),
    action: input.action,
    resource: input.resource,
    outcome: input.outcome,
    ...(input.details ? { details: input.details } : {}),
  };

  const db = getAdminDb();
  if (db) {
    try {
      await db.collection(AUDIT_LOGS_COLLECTION).doc(record.id).set(record);
      return;
    } catch {
      // Fall through to structured stdout log.
    }
  }
  console.info(JSON.stringify({ auditEvent: record }));
}
