import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

const HONEYPOT_PATHS = ["/admin-login", "/api/private", "/api/internal/auth"];
const ADMIN_COOKIE_NAME = "grand_admin_session";
const ADMIN_ROLES = new Set(["super_admin", "admin"]);

function applySecurityHeaders(response: NextResponse, pathname: string): NextResponse {
  response.headers.set("X-Grand-Security", "active");
  response.headers.set("Cross-Origin-Opener-Policy", "same-origin");
  response.headers.set("Cross-Origin-Resource-Policy", "same-site");

  if (HONEYPOT_PATHS.includes(pathname)) {
    response.headers.set("X-Honeypot-Triggered", "1");
  }
  return response;
}

function base64UrlToUint8Array(base64Url: string): Uint8Array {
  const padded = base64Url.replace(/-/g, "+").replace(/_/g, "/");
  const padLength = (4 - (padded.length % 4)) % 4;
  const binary = atob(padded + "=".repeat(padLength));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

async function hasValidAdminSession(token: string | undefined): Promise<boolean> {
  if (!token) return false;
  const secret = process.env.ADMIN_SESSION_SECRET;
  if (!secret || secret.length < 16) return false;

  const parts = token.split(".");
  if (parts.length !== 2) return false;
  const [payloadB64, sigB64] = parts;
  if (!payloadB64 || !sigB64) return false;

  try {
    const encoder = new TextEncoder();
    const key = await crypto.subtle.importKey(
      "raw",
      encoder.encode(secret),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["sign"],
    );
    const expectedBuffer = await crypto.subtle.sign(
      "HMAC",
      key,
      encoder.encode(payloadB64),
    );
    const expectedSig = new Uint8Array(expectedBuffer);
    const actualSig = base64UrlToUint8Array(sigB64);
    if (!constantTimeEqual(actualSig, expectedSig)) return false;

    const payloadBytes = base64UrlToUint8Array(payloadB64);
    const payload = JSON.parse(new TextDecoder().decode(payloadBytes)) as {
      email?: unknown;
      role?: unknown;
      exp?: unknown;
      nonce?: unknown;
    };

    if (
      typeof payload.email !== "string" ||
      typeof payload.role !== "string" ||
      !ADMIN_ROLES.has(payload.role) ||
      typeof payload.exp !== "number" ||
      !Number.isFinite(payload.exp) ||
      Date.now() > payload.exp ||
      typeof payload.nonce !== "string"
    ) {
      return false;
    }

    return true;
  } catch {
    return false;
  }
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (pathname === "/admin" || pathname.startsWith("/admin/")) {
    const token = request.cookies.get(ADMIN_COOKIE_NAME)?.value;
    const allowed = await hasValidAdminSession(token);
    if (!allowed) {
      // Return 404 so unauthenticated scanners cannot discover the admin dashboard URL.
      const notFoundResponse = NextResponse.rewrite(
        new URL("/__not-found", request.url),
        { status: 404 },
      );
      return applySecurityHeaders(notFoundResponse, pathname);
    }
  }

  const response = NextResponse.next();
  return applySecurityHeaders(response, pathname);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
