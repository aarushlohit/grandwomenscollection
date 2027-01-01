const ALLOWED_PREFIXES = [
  "/checkout",
  "/cart",
  "/orders",
  "/profile",
  "/wishlist",
  "/shop",
  "/categories",
  "/category",
  "/collections",
  "/about",
  "/contact",
];

/**
 * Validates post-auth redirect targets against OWASP open-redirect attacks.
 * Allows only relative single-slash internal storefront routes.
 */
export function safeNextPath(raw: string | null | undefined, fallback = "/profile"): string {
  if (!raw || typeof raw !== "string") return fallback;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 256) return fallback;
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.includes("\\")) {
    return fallback;
  }
  if (/[\u0000-\u001f\u007f]/.test(trimmed)) {
    return fallback;
  }
  const pathOnly = trimmed.split("?")[0]?.split("#")[0] ?? "";
  if (pathOnly === "/") return "/";
  const allowed = ALLOWED_PREFIXES.some(
    (prefix) => pathOnly === prefix || pathOnly.startsWith(`${prefix}/`),
  );
  return allowed ? trimmed : fallback;
}
