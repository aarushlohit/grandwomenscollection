import { afterEach, describe, expect, it, vi } from "vitest";
import { verifyTurnstileToken } from "@/lib/server/turnstile";
import { buildOrderEmailText, sendTransactionalEmailWithFallback } from "@/lib/server/email";

describe("turnstile verification and email fallback", () => {
  const origSecret = process.env.TURNSTILE_SECRET;
  const origSiteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
  const origHosts = process.env.TURNSTILE_HOSTNAMES;
  const origResend = process.env.RESEND_API_KEY;
  const origCfAccount = process.env.CLOUDFLARE_ACCOUNT_ID;
  const origCfEmailToken = process.env.CLOUDFLARE_EMAIL_API_TOKEN;

  afterEach(() => {
    vi.restoreAllMocks();
    if (origSecret === undefined) delete process.env.TURNSTILE_SECRET;
    else process.env.TURNSTILE_SECRET = origSecret;
    if (origSiteKey === undefined) delete process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
    else process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY = origSiteKey;
    if (origHosts === undefined) delete process.env.TURNSTILE_HOSTNAMES;
    else process.env.TURNSTILE_HOSTNAMES = origHosts;
    if (origResend === undefined) delete process.env.RESEND_API_KEY;
    else process.env.RESEND_API_KEY = origResend;
    if (origCfAccount === undefined) delete process.env.CLOUDFLARE_ACCOUNT_ID;
    else process.env.CLOUDFLARE_ACCOUNT_ID = origCfAccount;
    if (origCfEmailToken === undefined) delete process.env.CLOUDFLARE_EMAIL_API_TOKEN;
    else process.env.CLOUDFLARE_EMAIL_API_TOKEN = origCfEmailToken;
  });

  it("skips Turnstile when unconfigured and fails closed on missing token when configured", async () => {
    delete process.env.TURNSTILE_SECRET;
    delete process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
    delete process.env.TURNSTILE_HOSTNAMES;

    const req = new Request("https://gwcdesigns.in/api/admin/auth", { method: "POST" });
    expect(await verifyTurnstileToken({ request: req, token: "", expectedAction: "admin_login" })).toEqual({
      ok: true,
      skipped: true,
    });

    process.env.TURNSTILE_SECRET = "secret_test";
    process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY = "site_test";
    process.env.TURNSTILE_HOSTNAMES = "gwcdesigns.in";
    const missing = await verifyTurnstileToken({ request: req, token: "", expectedAction: "admin_login" });
    expect(missing.ok).toBe(false);
  });

  it("enforces action and hostname allowlist on Turnstile siteverify response", async () => {
    process.env.TURNSTILE_SECRET = "secret_test";
    process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY = "site_test";
    process.env.TURNSTILE_HOSTNAMES = "gwcdesigns.in";

    const req = new Request("https://gwcdesigns.in/api/orders/track", { method: "POST" });
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ success: true, action: "track_order", hostname: "gwcdesigns.in" }), {
          status: 200,
        }),
      ),
    );
    expect((await verifyTurnstileToken({ request: req, token: "tok_ok", expectedAction: "track_order" })).ok).toBe(true);

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ success: true, action: "checkout", hostname: "gwcdesigns.in" }), {
          status: 200,
        }),
      ),
    );
    expect((await verifyTurnstileToken({ request: req, token: "tok_wrong_action", expectedAction: "track_order" })).ok).toBe(false);
  });

  it("builds plain-text order emails and falls back gracefully when providers fail", async () => {
    const text = buildOrderEmailText({
      heading: "Order Confirmed",
      customerName: "Ananya",
      orderId: "ord_123",
      invoiceNumber: "GWC/2026-27/0005",
      totalFormatted: "₹12,000",
      summaryLine: "Thank you!",
      siteUrl: "https://gwcdesigns.in",
    });
    expect(text).toContain("GWC/2026-27/0005");
    expect(text).toContain("https://gwcdesigns.in/track?orderId=ord_123");

    process.env.RESEND_API_KEY = "re_test_key";
    delete process.env.CLOUDFLARE_ACCOUNT_ID;
    delete process.env.CLOUDFLARE_EMAIL_API_TOKEN;
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("quota exceeded", { status: 429 })));

    const res = await sendTransactionalEmailWithFallback({
      to: "buyer@example.com",
      subject: "Test",
      html: "<p>Hi</p>",
      text: "Hi",
      saveDraftOnFailure: false,
    });
    expect(res.sent).toBe(false);
    expect(res.error).toContain("429");
  });
});
