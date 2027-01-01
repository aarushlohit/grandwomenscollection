import { saveManualEmailDraft, type EmailDraftKind } from "@/lib/server/email-drafts";

export interface EmailSendResult {
  sent: boolean;
  provider: "resend" | "cloudflare" | "none";
  messageId?: string;
  draftId?: string | null;
  error?: string;
}

function parseFromHeader(raw: string): { name?: string; address: string } {
  const trimmed = raw.trim();
  const match = trimmed.match(/^(.+?)\s*<([^>]+)>$/);
  if (match) {
    return { name: match[1].trim().replace(/^"|"$/g, ""), address: match[2].trim() };
  }
  return { address: trimmed };
}

async function trySendViaResend(params: {
  from: string;
  to: string;
  subject: string;
  html: string;
  text: string;
  idempotencyKey?: string;
  attachments?: Array<{ filename: string; contentBase64: string }>;
}): Promise<{ ok: boolean; messageId?: string; error?: string }> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey) return { ok: false, error: "RESEND_API_KEY not configured" };

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        ...(params.idempotencyKey ? { "Idempotency-Key": params.idempotencyKey.slice(0, 200) } : {}),
      },
      signal: AbortSignal.timeout(10_000),
      body: JSON.stringify({
        from: params.from,
        to: [params.to],
        subject: params.subject,
        html: params.html,
        text: params.text,
        ...(params.attachments?.length
          ? {
              attachments: params.attachments.map((att) => ({
                filename: att.filename,
                content: att.contentBase64,
              })),
            }
          : {}),
      }),
    });
    const bodyText = await res.text().catch(() => "");
    if (!res.ok) {
      return {
        ok: false,
        error: `Resend HTTP ${res.status}: ${bodyText.slice(0, 180)}`,
      };
    }
    try {
      const parsed = JSON.parse(bodyText) as { id?: string };
      return { ok: true, messageId: parsed.id };
    } catch {
      return { ok: true };
    }
  } catch (err) {
    return { ok: false, error: `Resend error: ${err instanceof Error ? err.message : "network"}` };
  }
}

async function trySendViaCloudflare(params: {
  from: string;
  to: string;
  subject: string;
  html: string;
  text: string;
  attachments?: Array<{ filename: string; contentBase64: string }>;
}): Promise<{ ok: boolean; messageId?: string; error?: string }> {
  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID?.trim();
  const apiToken = process.env.CLOUDFLARE_EMAIL_API_TOKEN?.trim();
  if (!accountId || !apiToken) {
    return { ok: false, error: "Cloudflare Email Sending token not configured" };
  }

  const parsedFrom = parseFromHeader(params.from);
  try {
    const res = await fetch(
      `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/email/sending/send`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiToken}`,
          "Content-Type": "application/json",
        },
        signal: AbortSignal.timeout(10_000),
        body: JSON.stringify({
          from: parsedFrom.name ? parsedFrom : parsedFrom.address,
          to: params.to,
          subject: params.subject,
          html: params.html,
          text: params.text,
          ...(params.attachments?.length
            ? {
                attachments: params.attachments.map((att) => ({
                  filename: att.filename,
                  content: att.contentBase64,
                  type: "application/pdf",
                  disposition: "attachment",
                })),
              }
            : {}),
        }),
      },
    );
    const bodyText = await res.text().catch(() => "");
    if (!res.ok) {
      return {
        ok: false,
        error: `Cloudflare Email HTTP ${res.status}: ${bodyText.slice(0, 180)}`,
      };
    }
    try {
      const parsed = JSON.parse(bodyText) as {
        success?: boolean;
        result?: { message_id?: string; delivered?: string[]; queued?: string[] };
        errors?: Array<{ message?: string }>;
      };
      if (!parsed.success) {
        return {
          ok: false,
          error: `Cloudflare Email rejected: ${parsed.errors?.[0]?.message || "unknown"}`,
        };
      }
      return { ok: true, messageId: parsed.result?.message_id };
    } catch {
      return { ok: true };
    }
  } catch (err) {
    return { ok: false, error: `Cloudflare Email error: ${err instanceof Error ? err.message : "network"}` };
  }
}

/**
 * Tries Resend first, falls back to Cloudflare Email Sending REST API,
 * and if both fail (e.g. quota exhausted, domain unverified, API error),
 * automatically creates a Manual Email Draft in Admin → Email Drafts.
 */
export async function sendTransactionalEmailWithFallback(params: {
  orderId?: string;
  invoiceNumber?: string;
  kind?: EmailDraftKind;
  to: string;
  subject: string;
  html: string;
  text: string;
  idempotencyKey?: string;
  attachments?: Array<{ filename: string; contentBase64: string }>;
  saveDraftOnFailure?: boolean;
}): Promise<EmailSendResult> {
  if (!params.to || !params.to.includes("@")) {
    return { sent: false, provider: "none", error: "Missing recipient email." };
  }

  const from =
    process.env.INVOICE_FROM_EMAIL?.trim() || "Grand Women's Collections <orders@gwcdesigns.in>";
  const errors: string[] = [];
  const tried: string[] = [];

  if (process.env.RESEND_API_KEY?.trim()) {
    tried.push("resend");
    const r = await trySendViaResend({
      from,
      to: params.to,
      subject: params.subject,
      html: params.html,
      text: params.text,
      idempotencyKey: params.idempotencyKey,
      attachments: params.attachments,
    });
    if (r.ok) {
      return { sent: true, provider: "resend", messageId: r.messageId };
    }
    errors.push(r.error || "Resend failed");
  }

  if (process.env.CLOUDFLARE_ACCOUNT_ID?.trim() && process.env.CLOUDFLARE_EMAIL_API_TOKEN?.trim()) {
    tried.push("cloudflare");
    const cf = await trySendViaCloudflare({
      from,
      to: params.to,
      subject: params.subject,
      html: params.html,
      text: params.text,
      attachments: params.attachments,
    });
    if (cf.ok) {
      return { sent: true, provider: "cloudflare", messageId: cf.messageId };
    }
    errors.push(cf.error || "Cloudflare Email failed");
  }

  const reason = errors.length > 0 ? errors.join(" | ") : "No email provider configured";
  let draftId: string | null = null;
  if (params.saveDraftOnFailure !== false && params.orderId) {
    draftId = await saveManualEmailDraft({
      orderId: params.orderId,
      invoiceNumber: params.invoiceNumber,
      kind: params.kind ?? "invoice",
      to: params.to,
      subject: params.subject,
      bodyText: params.text,
      bodyHtml: params.html,
      failureReason: reason,
      providerTried: tried.length > 0 ? tried.join(",") : "none",
    });
  }

  return {
    sent: false,
    provider: "none",
    draftId,
    error: reason,
  };
}

export function buildOrderEmailText(params: {
  heading: string;
  customerName: string;
  orderId: string;
  invoiceNumber?: string;
  totalFormatted: string;
  summaryLine: string;
  siteUrl: string;
}): string {
  const trackUrl = `${params.siteUrl.replace(/\/$/, "")}/track?orderId=${encodeURIComponent(params.orderId)}`;
  return [
    `Grand Women's Collections — ${params.heading}`,
    "",
    `Dear ${params.customerName || "Valued Customer"},`,
    "",
    params.summaryLine,
    "",
    `Order ID: ${params.orderId}`,
    ...(params.invoiceNumber ? [`Receipt / Invoice No.: ${params.invoiceNumber}`] : []),
    `Amount: ${params.totalFormatted}`,
    "",
    `Track your order: ${trackUrl}`,
    "",
    "Grand Women's Collections · Pondicherry, India · WhatsApp: +91 91710 05823",
  ].join("\n");
}

export function buildOrderEmailHtml(params: {
  heading: string;
  customerName: string;
  orderId: string;
  invoiceNumber?: string;
  totalFormatted: string;
  summaryLine: string;
  siteUrl: string;
}): string {
  const safeName = escapeHtml(params.customerName || "Valued Customer");
  const safeHeading = escapeHtml(params.heading);
  const safeSummary = escapeHtml(params.summaryLine);
  const safeOrderId = escapeHtml(params.orderId);
  const safeInvoice = params.invoiceNumber ? escapeHtml(params.invoiceNumber) : "";
  const safeTotal = escapeHtml(params.totalFormatted);
  const trackUrl = `${params.siteUrl.replace(/\/$/, "")}/track?orderId=${encodeURIComponent(params.orderId)}`;
  return `
    <div style="font-family: Georgia, serif; background:#f7f4ed; padding:32px; color:#171310;">
      <div style="max-width:560px; margin:0 auto; background:#ffffff; border:1px solid #e6dfd1; border-radius:16px; padding:32px;">
        <p style="font-family: sans-serif; font-size:11px; letter-spacing:0.25em; text-transform:uppercase; color:#9a7230; margin:0;">Grand Women's Collections</p>
        <h1 style="font-weight:400; font-size:28px; margin:12px 0 8px;">${safeHeading}</h1>
        <p style="font-family: sans-serif; font-size:14px; color:#5b5248; line-height:1.6;">Dear ${safeName},</p>
        <p style="font-family: sans-serif; font-size:14px; color:#5b5248; line-height:1.6;">${safeSummary}</p>
        <div style="font-family: sans-serif; background:#f7f4ed; border-radius:12px; padding:16px; margin:20px 0; font-size:13px;">
          <div><strong>Order ID:</strong> ${safeOrderId}</div>
          ${safeInvoice ? `<div style="margin-top:6px;"><strong>Receipt / Invoice No.:</strong> ${safeInvoice}</div>` : ""}
          <div style="margin-top:6px;"><strong>Amount:</strong> ${safeTotal}</div>
        </div>
        <a href="${trackUrl}" style="display:inline-block; font-family: sans-serif; background:#241b16; color:#f7f4ed; text-decoration:none; padding:12px 24px; border-radius:999px; font-size:11px; font-weight:600; letter-spacing:0.16em; text-transform:uppercase;">Track Your Order</a>
        <p style="font-family: sans-serif; font-size:11px; color:#8a8076; margin-top:28px; border-top:1px solid #eee7da; padding-top:16px;">
          Grand Women's Collections · Pondicherry, India · WhatsApp: +91 91710 05823
        </p>
      </div>
    </div>
  `;
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}
