import { NextResponse } from "next/server";
import {
  clearAdminSessionCookie,
  getAdminSession,
  isMfaRequired,
  setAdminSessionCookie,
  verifyAdminCredentials,
} from "@/lib/server/admin-auth";
import { recordAuditEvent } from "@/lib/server/audit-log";
import {
  checkRateLimit,
  clearRateLimit,
  getClientIp,
  hashIdentifier,
  recordRateLimitFailure,
} from "@/lib/server/rate-limit";
import { isSameOrigin } from "@/lib/server/security";
import { verifyTurnstileToken } from "@/lib/server/turnstile";

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await getAdminSession();
  if (!session) {
    const res = NextResponse.json(
      { authenticated: false, mfaRequired: isMfaRequired() },
      { headers: { "Cache-Control": "no-store" } },
    );
    clearAdminSessionCookie(res);
    return res;
  }
  return NextResponse.json(
    {
      authenticated: true,
      mfaRequired: isMfaRequired(),
      user: {
        email: session.email,
        role: session.role,
      },
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(request: Request) {
  if (!isSameOrigin(request)) {
    await recordAuditEvent({
      request,
      action: "admin.auth.csrf_blocked",
      resource: "/api/admin/auth",
      outcome: "denied",
    });
    return NextResponse.json(
      { error: "Forbidden cross-origin request." },
      { status: 403, headers: { "Cache-Control": "no-store" } },
    );
  }

  let email = "";
  let password = "";
  let totp = "";
  let turnstileToken = "";
  try {
    const body = (await request.json()) as {
      email?: string;
      password?: string;
      totp?: string;
      "cf-turnstile-response"?: string;
    };
    email = typeof body?.email === "string" ? body.email : "";
    password = typeof body?.password === "string" ? body.password : "";
    totp = typeof body?.totp === "string" ? body.totp : "";
    turnstileToken =
      typeof body?.["cf-turnstile-response"] === "string" ? body["cf-turnstile-response"] : "";
  } catch {
    return NextResponse.json(
      { error: "Invalid login request." },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  const botCheck = await verifyTurnstileToken({
    request,
    token: turnstileToken,
    expectedAction: "admin_login",
  });
  if (!botCheck.ok) {
    return NextResponse.json(
      { error: "Bot verification failed. Please complete the security check and retry." },
      { status: 403, headers: { "Cache-Control": "no-store" } },
    );
  }

  const ipKey = `ip:${hashIdentifier(getClientIp(request))}`;
  const acctKey = `acct:${hashIdentifier(email || "empty")}`;
  const limitKeys = [ipKey, acctKey];

  const limit = await checkRateLimit(limitKeys);
  if (!limit.allowed) {
    await recordAuditEvent({
      request,
      actorEmail: email ? `sha256:${hashIdentifier(email)}` : "anonymous",
      action: "admin.auth.rate_limited",
      resource: "/api/admin/auth",
      outcome: "denied",
      details: { retryAfterSec: limit.retryAfterSec ?? 60 },
    });
    return NextResponse.json(
      { error: "Too many failed attempts. Please wait a few minutes and try again." },
      {
        status: 429,
        headers: {
          "Cache-Control": "no-store",
          "Retry-After": String(limit.retryAfterSec ?? 60),
        },
      },
    );
  }

  const result = verifyAdminCredentials(email, password, totp);
  if (!result.ok) {
    await recordRateLimitFailure(limitKeys);
    await recordAuditEvent({
      request,
      actorEmail: email ? `sha256:${hashIdentifier(email)}` : "anonymous",
      action: "admin.auth.login",
      resource: "/api/admin/auth",
      outcome: "failure",
      details: { reason: result.reason },
    });
    return NextResponse.json(
      {
        error: result.error,
        ...(result.mfaRequired ? { mfaRequired: true } : {}),
      },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  }

  await clearRateLimit(limitKeys);
  await recordAuditEvent({
    request,
    actorEmail: result.user.email,
    role: result.user.role,
    action: "admin.auth.login",
    resource: "/api/admin/auth",
    outcome: "success",
  });

  const response = NextResponse.json(
    {
      authenticated: true,
      user: result.user,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
  setAdminSessionCookie(response, result.user);
  return response;
}

export async function DELETE(request: Request) {
  if (!isSameOrigin(request)) {
    await recordAuditEvent({
      request,
      action: "admin.auth.csrf_blocked",
      resource: "/api/admin/auth",
      outcome: "denied",
    });
    return NextResponse.json(
      { error: "Forbidden cross-origin request." },
      { status: 403, headers: { "Cache-Control": "no-store" } },
    );
  }

  const session = await getAdminSession();
  await recordAuditEvent({
    request,
    actorEmail: session?.email ?? "anonymous",
    role: session?.role ?? "none",
    action: "admin.auth.logout",
    resource: "/api/admin/auth",
    outcome: "success",
  });

  const response = NextResponse.json(
    { authenticated: false },
    { headers: { "Cache-Control": "no-store" } },
  );
  clearAdminSessionCookie(response);
  return response;
}
