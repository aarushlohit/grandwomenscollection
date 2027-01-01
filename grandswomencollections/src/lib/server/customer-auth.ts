import { getAdminAuth } from "@/lib/server/firebase-admin";

export interface VerifiedCustomer {
  uid: string;
  email: string | null;
  name: string | null;
  picture: string | null;
  emailVerified: boolean;
}

/**
 * Verifies a Firebase Auth ID token from `Authorization: Bearer <token>`.
 * Never trusts client-supplied `userId` fields.
 */
export async function verifyCustomerRequest(
  request: Request,
  options?: { checkRevoked?: boolean },
): Promise<VerifiedCustomer | null> {
  const authHeader = request.headers.get("authorization");
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return null;
  }

  const token = authHeader.slice("Bearer ".length).trim();
  if (!token || token.length > 4096) {
    return null;
  }

  const adminAuth = getAdminAuth();
  if (!adminAuth) {
    return null;
  }

  try {
    const decoded = await adminAuth.verifyIdToken(token, options?.checkRevoked ?? false);
    if (!decoded.uid || typeof decoded.uid !== "string") {
      return null;
    }
    return {
      uid: decoded.uid,
      email: typeof decoded.email === "string" ? decoded.email : null,
      name: typeof decoded.name === "string" ? decoded.name : null,
      picture: typeof decoded.picture === "string" ? decoded.picture : null,
      emailVerified: Boolean(decoded.email_verified),
    };
  } catch {
    return null;
  }
}
