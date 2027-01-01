import crypto from "node:crypto";
import { afterEach, describe, expect, it } from "vitest";
import {
  createAdminSessionToken,
  verifyAdminCredentials,
  verifyAdminSessionToken,
} from "@/lib/server/admin-auth";
import { mergeCartItems } from "@/lib/server/cart-store";

function makeScryptHash(password: string): string {
  const N = 1024;
  const r = 8;
  const p = 1;
  const salt = crypto.randomBytes(16);
  const derived = crypto.scryptSync(password, salt, 64, { N, r, p });
  return `scrypt:${N}:${r}:${p}:${salt.toString("base64url")}:${derived.toString("base64url")}`;
}

describe("admin auth hardening", () => {
  const keys = [
    "ADMIN_EMAIL",
    "ADMIN_PASSWORD_HASH",
    "ADMIN_ROLE",
    "ADMIN_SESSION_SECRET",
    "ADMIN_SESSION_KEY_VERSION",
    "ADMIN_TOTP_SECRET",
    "ADMIN_MFA_REQUIRED",
  ] as const;
  const saved = new Map<string, string | undefined>();

  for (const k of keys) saved.set(k, process.env[k]);

  afterEach(() => {
    for (const k of keys) {
      const val = saved.get(k);
      if (val === undefined) delete process.env[k];
      else process.env[k] = val;
    }
  });

  it("rejects ADMIN_SESSION_SECRET shorter than 32 characters", () => {
    process.env.ADMIN_EMAIL = "owner@gwcdesigns.in";
    process.env.ADMIN_PASSWORD_HASH = makeScryptHash("StrongTestPass!123");
    process.env.ADMIN_SESSION_SECRET = "too-short-secret-24bytes";

    expect(() =>
      createAdminSessionToken({ email: "owner@gwcdesigns.in", role: "super_admin" }),
    ).toThrow();
    expect(verifyAdminSessionToken("abc.def")).toBeNull();
  });

  it("invalidates an existing session cookie when ADMIN_EMAIL changes", () => {
    process.env.ADMIN_EMAIL = "owner@gwcdesigns.in";
    process.env.ADMIN_PASSWORD_HASH = makeScryptHash("StrongTestPass!123");
    process.env.ADMIN_SESSION_SECRET = "a-very-strong-test-secret-of-at-least-32-chars!!";
    process.env.ADMIN_SESSION_KEY_VERSION = "1";

    const token = createAdminSessionToken({
      email: "owner@gwcdesigns.in",
      role: "super_admin",
    });
    expect(verifyAdminSessionToken(token)?.email).toBe("owner@gwcdesigns.in");

    process.env.ADMIN_EMAIL = "new-owner@gwcdesigns.in";
    expect(verifyAdminSessionToken(token)).toBeNull();
  });

  it("does not expose an mfaRequired oracle on wrong TOTP codes", () => {
    process.env.ADMIN_EMAIL = "owner@gwcdesigns.in";
    process.env.ADMIN_PASSWORD_HASH = makeScryptHash("StrongTestPass!123");
    process.env.ADMIN_SESSION_SECRET = "a-very-strong-test-secret-of-at-least-32-chars!!";
    process.env.ADMIN_MFA_REQUIRED = "true";
    process.env.ADMIN_TOTP_SECRET = "JBSWY3DPEHPK3PXP";

    const result = verifyAdminCredentials("owner@gwcdesigns.in", "StrongTestPass!123", "000000");
    expect(result.ok).toBe(false);
    expect("mfaRequired" in result).toBe(false);
  });
});

describe("cart merge edge cases", () => {
  it("preserves existing server items unchanged when incoming guest bag is empty", () => {
    const existing = [
      { productId: "prd-10", quantity: 2, size: "Free Size" as const, color: "Ivory" as const },
    ];
    const merged = mergeCartItems(existing, []);
    expect(merged.items).toEqual(existing);
    expect(merged.previousCount).toBe(1);
    expect(merged.appendedCount).toBe(0);
  });
});
