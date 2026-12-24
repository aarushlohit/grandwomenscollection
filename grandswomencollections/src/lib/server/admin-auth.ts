import crypto from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";

export const ADMIN_COOKIE_NAME = "grand_admin_session";
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7; // 7 days

export type AdminRole = "super_admin" | "admin" | "staff";

export interface AdminUser {
  email: string;
  role: AdminRole;
}

export interface AdminSession extends AdminUser {
  exp: number;
  nonce: string;
}

const VALID_ROLES: readonly AdminRole[] = ["super_admin", "admin", "staff"];

function isValidRole(value: string | undefined): value is AdminRole {
  return Boolean(value && VALID_ROLES.includes(value as AdminRole));
}

function getConfiguredAdmin(): { email: string; password: string; role: AdminRole } | null {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  const rawRole = process.env.ADMIN_ROLE?.trim().toLowerCase();
  const role: AdminRole = isValidRole(rawRole) ? rawRole : "super_admin";

  if (!email || !password || password.length === 0) {
    return null;
  }
  return { email, password, role };
}

function getSessionSecret(): string | null {
  const secret = process.env.ADMIN_SESSION_SECRET;
  if (secret && secret.length >= 16) return secret;
  return null;
}

function signPayload(payloadB64: string, secret: string): string {
  return crypto.createHmac("sha256", secret).update(payloadB64).digest("base64url");
}

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function verifyAdminCredentials(
  candidateEmail: string,
  candidatePassword: string,
): { ok: true; user: AdminUser } | { ok: false; error: string } {
  const configured = getConfiguredAdmin();
  const secret = getSessionSecret();
  if (!configured || !secret) {
    return {
      ok: false,
      error: "Admin authentication is not configured on the server.",
    };
  }

  if (
    !candidateEmail ||
    typeof candidateEmail !== "string" ||
    !candidatePassword ||
    typeof candidatePassword !== "string"
  ) {
    return { ok: false, error: "Please enter both email and password." };
  }

  const normalizedEmail = candidateEmail.trim().toLowerCase();
  const emailMatch = safeEqual(normalizedEmail, configured.email);
  const passwordMatch = safeEqual(candidatePassword, configured.password);

  if (!emailMatch || !passwordMatch) {
    return { ok: false, error: "Invalid email or password." };
  }

  return {
    ok: true,
    user: {
      email: configured.email,
      role: configured.role,
    },
  };
}

export function createAdminSessionToken(user: AdminUser): string {
  const secret = getSessionSecret();
  if (!secret) {
    throw new Error("ADMIN_SESSION_SECRET is not configured.");
  }
  const session: AdminSession = {
    email: user.email,
    role: user.role,
    exp: Date.now() + SESSION_MAX_AGE_SECONDS * 1000,
    nonce: crypto.randomBytes(12).toString("hex"),
  };
  const payloadB64 = Buffer.from(JSON.stringify(session), "utf8").toString("base64url");
  const signature = signPayload(payloadB64, secret);
  return `${payloadB64}.${signature}`;
}

export function verifyAdminSessionToken(token: string | undefined): AdminSession | null {
  if (!token) return null;
  const secret = getSessionSecret();
  if (!secret) return null;

  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [payloadB64, sig] = parts;
  if (!payloadB64 || !sig) return null;

  const expected = signPayload(payloadB64, secret);
  if (!safeEqual(sig, expected)) return null;

  try {
    const raw = Buffer.from(payloadB64, "base64url").toString("utf8");
    const parsed = JSON.parse(raw) as Partial<AdminSession>;
    if (
      typeof parsed.email !== "string" ||
      !isValidRole(parsed.role) ||
      typeof parsed.exp !== "number" ||
      !Number.isFinite(parsed.exp) ||
      Date.now() > parsed.exp ||
      typeof parsed.nonce !== "string"
    ) {
      return null;
    }
    return {
      email: parsed.email,
      role: parsed.role,
      exp: parsed.exp,
      nonce: parsed.nonce,
    };
  } catch {
    return null;
  }
}

export async function getAdminSession(): Promise<AdminSession | null> {
  const store = await cookies();
  const token = store.get(ADMIN_COOKIE_NAME)?.value;
  return verifyAdminSessionToken(token);
}

export async function isAdminAuthenticated(): Promise<boolean> {
  const session = await getAdminSession();
  return session !== null;
}

export async function requireAdminApi(
  allowedRoles: readonly AdminRole[] = ["super_admin", "admin"],
): Promise<NextResponse | null> {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json(
      { error: "Unauthorized. Please sign in with an authorized account." },
      { status: 401 },
    );
  }
  if (!allowedRoles.includes(session.role)) {
    return NextResponse.json(
      { error: "Forbidden. You do not have permission for this action." },
      { status: 403 },
    );
  }
  return null;
}

export function setAdminSessionCookie(response: NextResponse, user: AdminUser): void {
  const token = createAdminSessionToken(user);
  response.cookies.set(ADMIN_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_MAX_AGE_SECONDS,
  });
}

export function clearAdminSessionCookie(response: NextResponse): void {
  response.cookies.set(ADMIN_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
}
