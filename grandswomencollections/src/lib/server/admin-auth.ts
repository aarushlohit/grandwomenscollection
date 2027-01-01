import crypto from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";

export const ADMIN_COOKIE_NAME = "grand_admin_session";
/** Non-secret UI hint cookie (never trusted by APIs — avoids extra /api/admin/auth fetch for normal shoppers). */
export const ADMIN_UI_HINT_COOKIE_NAME = "gwc_admin_ui";
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7; // 7 days absolute expiry
const SESSION_IDLE_TIMEOUT_MS = 2 * 60 * 60 * 1000; // 2 hours idle timeout

export type AdminRole = "super_admin" | "admin" | "staff";

export interface AdminUser {
  email: string;
  role: AdminRole;
}

export interface AdminSession extends AdminUser {
  iat: number;
  lastActive: number;
  exp: number;
  nonce: string;
  v: string;
}

const VALID_ROLES: readonly AdminRole[] = ["super_admin", "admin", "staff"];

function isValidRole(value: string | undefined): value is AdminRole {
  return Boolean(value && VALID_ROLES.includes(value as AdminRole));
}

function getSessionKeyVersion(): string {
  return process.env.ADMIN_SESSION_KEY_VERSION?.trim() || "1";
}

function getConfiguredAdmin(): {
  email: string;
  passwordHash: string;
  role: AdminRole;
} | null {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const passwordHash = process.env.ADMIN_PASSWORD_HASH?.trim();
  const rawRole = process.env.ADMIN_ROLE?.trim().toLowerCase();
  const role: AdminRole = isValidRole(rawRole) ? rawRole : "super_admin";

  if (!email || !passwordHash) {
    return null;
  }
  return { email, passwordHash, role };
}

function getSessionSecret(): string | null {
  const secret = process.env.ADMIN_SESSION_SECRET;
  if (secret && secret.length >= 32) return secret;
  return null;
}

function signPayload(payloadB64: string, secret: string): string {
  return crypto.createHmac("sha256", secret).update(payloadB64).digest("base64url");
}

function safeEqual(a: string, b: string): boolean {
  const digestA = crypto.createHash("sha256").update(a).digest();
  const digestB = crypto.createHash("sha256").update(b).digest();
  return crypto.timingSafeEqual(digestA, digestB);
}

/**
 * Verifies a password against an scrypt hash formatted as:
 *   scrypt:<N>:<r>:<p>:<saltBase64Url>:<derivedKeyBase64Url>
 * (Also accepts `$` separator for compatibility; `:` avoids dotenv-expand issues.)
 * Never compares plaintext passwords.
 */
function verifyScryptHash(password: string, storedHash: string): boolean {
  const delimiter = storedHash.includes(":") ? ":" : "$";
  const parts = storedHash.split(delimiter);
  if (parts.length !== 6 || parts[0] !== "scrypt") return false;
  const N = Number(parts[1]);
  const r = Number(parts[2]);
  const p = Number(parts[3]);
  const saltB64 = parts[4];
  const expectedB64 = parts[5];

  if (
    !Number.isInteger(N) ||
    N < 1024 ||
    !Number.isInteger(r) ||
    r < 1 ||
    !Number.isInteger(p) ||
    p < 1 ||
    !saltB64 ||
    !expectedB64
  ) {
    return false;
  }

  try {
    const salt = Buffer.from(saltB64, "base64url");
    const expected = Buffer.from(expectedB64, "base64url");
    if (salt.length < 8 || expected.length < 32) return false;
    const derived = crypto.scryptSync(password, salt, expected.length, { N, r, p });
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

function decodeBase32(input: string): Buffer | null {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  const cleaned = input.toUpperCase().replace(/[^A-Z2-7]/g, "");
  if (!cleaned) return null;

  let bits = 0;
  let value = 0;
  const output: number[] = [];

  for (const ch of cleaned) {
    const idx = alphabet.indexOf(ch);
    if (idx === -1) return null;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      output.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(output);
}

function generateTotpCode(secretBytes: Buffer, counter: number): string {
  const counterBuf = Buffer.alloc(8);
  counterBuf.writeBigUInt64BE(BigInt(counter));
  const hmac = crypto.createHmac("sha1", secretBytes).update(counterBuf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const code =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  return String(code % 1_000_000).padStart(6, "0");
}

export function isMfaRequired(): boolean {
  const flag = process.env.ADMIN_MFA_REQUIRED?.trim().toLowerCase();
  const secret = process.env.ADMIN_TOTP_SECRET?.trim();
  return flag === "true" || Boolean(secret);
}

export function verifyTotpCode(candidateCode: string | undefined): {
  ok: boolean;
  error?: string;
} {
  const secretStr = process.env.ADMIN_TOTP_SECRET?.trim();
  const mfaRequired = isMfaRequired();

  if (!mfaRequired) return { ok: true };
  if (!secretStr) {
    // Fail closed when MFA is marked required without a configured secret.
    return { ok: false, error: "MFA is required but not configured on the server." };
  }

  const normalized = (candidateCode ?? "").replace(/\s+/g, "");
  if (!/^\d{6}$/.test(normalized)) {
    return { ok: false, error: "Please enter a valid 6-digit authenticator code." };
  }

  const secretBytes = decodeBase32(secretStr);
  if (!secretBytes || secretBytes.length < 10) {
    return { ok: false, error: "MFA configuration error on the server." };
  }

  const currentStep = Math.floor(Date.now() / 1000 / 30);
  // Allow +/- 1 time step (30s clock skew)
  for (let skew = -1; skew <= 1; skew += 1) {
    const expected = generateTotpCode(secretBytes, currentStep + skew);
    if (safeEqual(normalized, expected)) {
      return { ok: true };
    }
  }
  return { ok: false, error: "Invalid authenticator code." };
}

export function verifyAdminCredentials(
  candidateEmail: string,
  candidatePassword: string,
  candidateTotp?: string,
):
  | { ok: true; user: AdminUser }
  | { ok: false; error: string; mfaRequired?: boolean; reason: string } {
  const configured = getConfiguredAdmin();
  const secret = getSessionSecret();
  if (!configured || !secret) {
    return {
      ok: false,
      error: "Admin authentication is not configured on the server.",
      reason: "server_not_configured",
    };
  }

  if (
    !candidateEmail ||
    typeof candidateEmail !== "string" ||
    !candidatePassword ||
    typeof candidatePassword !== "string"
  ) {
    return {
      ok: false,
      error: "Please enter both email and password.",
      reason: "missing_credentials",
    };
  }

  const normalizedEmail = candidateEmail.trim().toLowerCase();
  const emailMatch = safeEqual(normalizedEmail, configured.email);
  const passwordMatch = verifyScryptHash(candidatePassword, configured.passwordHash);

  if (!emailMatch || !passwordMatch) {
    return {
      ok: false,
      error: "Invalid email or password.",
      reason: "invalid_credentials",
    };
  }

  if (isMfaRequired()) {
    const mfaResult = verifyTotpCode(candidateTotp);
    if (!mfaResult.ok) {
      return {
        ok: false,
        error: "Invalid email, password, or authenticator code.",
        reason: "mfa_failed",
      };
    }
  }

  return {
    ok: true,
    user: {
      email: configured.email,
      role: configured.role,
    },
  };
}

export function createAdminSessionToken(
  user: AdminUser,
  existingIat?: number,
): string {
  const secret = getSessionSecret();
  if (!secret) {
    throw new Error("ADMIN_SESSION_SECRET is not configured.");
  }
  const now = Date.now();
  const iat = existingIat ?? now;
  const session: AdminSession = {
    email: user.email,
    role: user.role,
    iat,
    lastActive: now,
    exp: iat + SESSION_MAX_AGE_SECONDS * 1000,
    nonce: crypto.randomBytes(12).toString("hex"),
    v: getSessionKeyVersion(),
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
    const now = Date.now();
    if (
      typeof parsed.email !== "string" ||
      !isValidRole(parsed.role) ||
      typeof parsed.exp !== "number" ||
      !Number.isFinite(parsed.exp) ||
      now > parsed.exp ||
      typeof parsed.nonce !== "string" ||
      typeof parsed.v !== "string" ||
      parsed.v !== getSessionKeyVersion()
    ) {
      return null;
    }

    const configured = getConfiguredAdmin();
    if (!configured || !safeEqual(parsed.email.toLowerCase(), configured.email)) {
      return null;
    }

    const iat = typeof parsed.iat === "number" ? parsed.iat : now;
    const lastActive = typeof parsed.lastActive === "number" ? parsed.lastActive : iat;
    if (now - lastActive > SESSION_IDLE_TIMEOUT_MS) {
      return null;
    }

    return {
      email: parsed.email,
      role: parsed.role,
      iat,
      lastActive,
      exp: parsed.exp,
      nonce: parsed.nonce,
      v: parsed.v,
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
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  }
  if (!allowedRoles.includes(session.role)) {
    return NextResponse.json(
      { error: "Forbidden. You do not have permission for this action." },
      { status: 403, headers: { "Cache-Control": "no-store" } },
    );
  }
  return null;
}

export function setAdminSessionCookie(
  response: NextResponse,
  user: AdminUser,
  existingIat?: number,
): void {
  const token = createAdminSessionToken(user, existingIat);
  response.cookies.set(ADMIN_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_MAX_AGE_SECONDS,
  });
  response.cookies.set(ADMIN_UI_HINT_COOKIE_NAME, "1", {
    httpOnly: false,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_MAX_AGE_SECONDS,
  });
}

/**
 * Slides `lastActive` forward on authenticated admin writes without extending the 7-day `iat`.
 */
export function refreshAdminSessionCookie(response: NextResponse, session: AdminSession): void {
  const remainingSec = Math.max(60, Math.floor((session.exp - Date.now()) / 1000));
  const token = createAdminSessionToken({ email: session.email, role: session.role }, session.iat);
  response.cookies.set(ADMIN_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: remainingSec,
  });
  response.cookies.set(ADMIN_UI_HINT_COOKIE_NAME, "1", {
    httpOnly: false,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: remainingSec,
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
  response.cookies.set(ADMIN_UI_HINT_COOKIE_NAME, "", {
    httpOnly: false,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
}
