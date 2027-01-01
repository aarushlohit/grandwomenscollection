import { getClientIp } from "@/lib/server/rate-limit";

export function isTurnstileConfigured(): boolean {
  const secret = process.env.TURNSTILE_SECRET?.trim();
  const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim();
  const hostnames = process.env.TURNSTILE_HOSTNAMES?.trim();
  return Boolean(secret && siteKey && hostnames);
}

export async function verifyTurnstileToken(params: {
  request: Request;
  token: unknown;
  expectedAction: string;
}): Promise<{ ok: boolean; skipped?: boolean; reason?: string }> {
  if (!isTurnstileConfigured()) {
    return { ok: true, skipped: true };
  }

  const secret = process.env.TURNSTILE_SECRET!.trim();
  const expectedHostnames = new Set(
    (process.env.TURNSTILE_HOSTNAMES ?? "")
      .split(",")
      .map((h) => h.trim().toLowerCase())
      .filter(Boolean),
  );

  if (
    typeof params.token !== "string" ||
    params.token.length === 0 ||
    params.token.length > 2048 ||
    expectedHostnames.size === 0
  ) {
    return { ok: false, reason: "missing_or_invalid_token" };
  }

  try {
    const remoteip = getClientIp(params.request);
    const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      signal: AbortSignal.timeout(10_000),
      body: new URLSearchParams({
        secret,
        response: params.token,
        ...(remoteip && remoteip !== "local" ? { remoteip } : {}),
      }),
    });
    if (!res.ok) {
      return { ok: false, reason: `siteverify_http_${res.status}` };
    }
    const result = (await res.json()) as {
      success?: boolean;
      action?: string;
      hostname?: string;
    };
    const host = (result.hostname ?? "").toLowerCase();
    if (
      result.success !== true ||
      result.action !== params.expectedAction ||
      !expectedHostnames.has(host)
    ) {
      return { ok: false, reason: "siteverify_rejected" };
    }
    return { ok: true };
  } catch {
    // Fail closed on network / timeout errors when Turnstile is enabled.
    return { ok: false, reason: "siteverify_error" };
  }
}
