/**
 * Optional zero-dependency transactional email sender via Resend REST API (Free tier: 3,000/mo).
 * Safely no-ops when RESEND_API_KEY or INVOICE_FROM_EMAIL is not configured.
 */
export async function sendResendEmail(params: {
  to: string;
  subject: string;
  html: string;
  attachments?: Array<{ filename: string; contentBase64: string }>;
}): Promise<boolean> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = process.env.INVOICE_FROM_EMAIL?.trim();
  if (!apiKey || !from || !params.to || !params.to.includes("@")) {
    return false;
  }

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      signal: AbortSignal.timeout(8_000),
      body: JSON.stringify({
        from,
        to: [params.to],
        subject: params.subject,
        html: params.html,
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
    if (!res.ok) {
      console.warn("[email] Resend returned status", res.status);
      return false;
    }
    return true;
  } catch (err) {
    console.warn("[email] Non-blocking email error:", err);
    return false;
  }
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
          ${safeInvoice ? `<div style="margin-top:6px;"><strong>Invoice No.:</strong> ${safeInvoice}</div>` : ""}
          <div style="margin-top:6px;"><strong>Total:</strong> ${safeTotal}</div>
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
