import crypto from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";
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

const SECURITY_DIR = path.join(process.cwd(), "data", "security");
const AUDIT_LOG_FILE = path.join(SECURITY_DIR, "audit-events.jsonl");

/**
 * Append-only audit log writer. There is intentionally no update or delete path.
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

  try {
    await fs.mkdir(SECURITY_DIR, { recursive: true });
    await fs.appendFile(AUDIT_LOG_FILE, `${JSON.stringify(record)}\n`, "utf8");
  } catch {
    // Emit structured JSON fallback to server logs so events are never silently lost.
    console.info(JSON.stringify({ auditEvent: record }));
  }
}
