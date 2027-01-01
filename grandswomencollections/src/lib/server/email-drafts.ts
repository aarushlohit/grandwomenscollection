import { FieldValue } from "firebase-admin/firestore";
import { getAdminDb } from "@/lib/server/firebase-admin";

export type EmailDraftKind = "invoice" | "tracking" | "refund";
export type EmailDraftStatus = "draft" | "sent" | "dismissed";

export interface EmailDraftRecord {
  id: string;
  orderId: string;
  invoiceNumber?: string;
  kind: EmailDraftKind;
  to: string;
  subject: string;
  bodyText: string;
  bodyHtml: string;
  status: EmailDraftStatus;
  failureReason: string;
  providerTried: string;
  attempts: number;
  createdAt: string;
  updatedAt: string;
  sentAt?: string;
}

const COLLECTION = "emailDrafts";

function toIso(value: unknown): string {
  if (typeof value === "string" && value.trim()) return value;
  if (value && typeof (value as { toDate?: () => Date }).toDate === "function") {
    return (value as { toDate: () => Date }).toDate().toISOString();
  }
  return new Date().toISOString();
}

export async function saveManualEmailDraft(params: {
  orderId: string;
  invoiceNumber?: string;
  kind: EmailDraftKind;
  to: string;
  subject: string;
  bodyText: string;
  bodyHtml: string;
  failureReason: string;
  providerTried: string;
}): Promise<string | null> {
  const db = getAdminDb();
  if (!db) return null;
  try {
    const ref = db.collection(COLLECTION).doc();
    await ref.set({
      orderId: params.orderId,
      ...(params.invoiceNumber ? { invoiceNumber: params.invoiceNumber } : {}),
      kind: params.kind,
      to: params.to.slice(0, 200),
      subject: params.subject.slice(0, 300),
      bodyText: params.bodyText.slice(0, 8000),
      bodyHtml: params.bodyHtml.slice(0, 16000),
      status: "draft",
      failureReason: params.failureReason.slice(0, 400),
      providerTried: params.providerTried.slice(0, 120),
      attempts: 1,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });
    return ref.id;
  } catch (err) {
    console.error("[email-drafts] Failed to save manual email draft:", err);
    return null;
  }
}

export async function listEmailDrafts(limitCount = 100): Promise<EmailDraftRecord[]> {
  const db = getAdminDb();
  if (!db) return [];
  const snap = await db
    .collection(COLLECTION)
    .orderBy("createdAt", "desc")
    .limit(Math.min(200, Math.max(1, limitCount)))
    .get();

  return snap.docs.map((doc) => {
    const d = doc.data() as Record<string, unknown>;
    return {
      id: doc.id,
      orderId: typeof d.orderId === "string" ? d.orderId : "",
      ...(typeof d.invoiceNumber === "string" && d.invoiceNumber
        ? { invoiceNumber: d.invoiceNumber }
        : {}),
      kind: (typeof d.kind === "string" ? d.kind : "invoice") as EmailDraftKind,
      to: typeof d.to === "string" ? d.to : "",
      subject: typeof d.subject === "string" ? d.subject : "",
      bodyText: typeof d.bodyText === "string" ? d.bodyText : "",
      bodyHtml: typeof d.bodyHtml === "string" ? d.bodyHtml : "",
      status: (typeof d.status === "string" ? d.status : "draft") as EmailDraftStatus,
      failureReason: typeof d.failureReason === "string" ? d.failureReason : "",
      providerTried: typeof d.providerTried === "string" ? d.providerTried : "none",
      attempts: typeof d.attempts === "number" ? d.attempts : 1,
      createdAt: toIso(d.createdAt),
      updatedAt: toIso(d.updatedAt ?? d.createdAt),
      ...(d.sentAt ? { sentAt: toIso(d.sentAt) } : {}),
    };
  });
}

export async function getEmailDraftById(id: string): Promise<EmailDraftRecord | null> {
  const db = getAdminDb();
  if (!db) return null;
  const doc = await db.collection(COLLECTION).doc(id).get();
  if (!doc.exists) return null;
  const d = doc.data() as Record<string, unknown>;
  return {
    id: doc.id,
    orderId: typeof d.orderId === "string" ? d.orderId : "",
    ...(typeof d.invoiceNumber === "string" && d.invoiceNumber
      ? { invoiceNumber: d.invoiceNumber }
      : {}),
    kind: (typeof d.kind === "string" ? d.kind : "invoice") as EmailDraftKind,
    to: typeof d.to === "string" ? d.to : "",
    subject: typeof d.subject === "string" ? d.subject : "",
    bodyText: typeof d.bodyText === "string" ? d.bodyText : "",
    bodyHtml: typeof d.bodyHtml === "string" ? d.bodyHtml : "",
    status: (typeof d.status === "string" ? d.status : "draft") as EmailDraftStatus,
    failureReason: typeof d.failureReason === "string" ? d.failureReason : "",
    providerTried: typeof d.providerTried === "string" ? d.providerTried : "none",
    attempts: typeof d.attempts === "number" ? d.attempts : 1,
    createdAt: toIso(d.createdAt),
    updatedAt: toIso(d.updatedAt ?? d.createdAt),
    ...(d.sentAt ? { sentAt: toIso(d.sentAt) } : {}),
  };
}

export async function updateEmailDraftStatus(
  id: string,
  patch: { status?: EmailDraftStatus; failureReason?: string; providerTried?: string; incrementAttempt?: boolean },
): Promise<void> {
  const db = getAdminDb();
  if (!db) throw new Error("Database unavailable.");
  await db.collection(COLLECTION).doc(id).set(
    {
      ...(patch.status ? { status: patch.status } : {}),
      ...(patch.status === "sent" ? { sentAt: new Date().toISOString() } : {}),
      ...(patch.failureReason !== undefined ? { failureReason: patch.failureReason.slice(0, 400) } : {}),
      ...(patch.providerTried !== undefined ? { providerTried: patch.providerTried.slice(0, 120) } : {}),
      ...(patch.incrementAttempt ? { attempts: FieldValue.increment(1) } : {}),
      updatedAt: FieldValue.serverTimestamp(),
    },
    { merge: true },
  );
}
