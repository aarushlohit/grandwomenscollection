/**
 * Shared OWASP Top 10 server-side security helpers.
 */

const TRUSTED_IMAGE_HOSTS = new Set(["res.cloudinary.com", "images.unsplash.com"]);

export function isSafeOriginHeader(
  origin: string | null,
  rawHost: string | null,
  requireHttps = process.env.NODE_ENV === "production",
): boolean {
  if (!origin || !rawHost) return false;
  const host = rawHost.split(",")[0]?.trim().toLowerCase();
  if (!host) return false;
  try {
    const parsed = new URL(origin);
    if (requireHttps && parsed.protocol !== "https:") return false;
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return false;
    return parsed.host.toLowerCase() === host;
  } catch {
    return false;
  }
}

export function isSafeImageUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return true; // Empty string intentionally renders editorial placeholder.
  if (trimmed.length > 2048 || trimmed.includes("..") || /[\u0000-\u001f]/.test(trimmed)) {
    return false;
  }
  if (trimmed.startsWith("/images/")) {
    return !trimmed.startsWith("//") && !trimmed.includes("\\");
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:") return false;
    return TRUSTED_IMAGE_HOSTS.has(parsed.hostname.toLowerCase());
  } catch {
    return false;
  }
}

export function isValidResourceId(id: string): boolean {
  return /^[a-zA-Z0-9_-]{1,128}$/.test(id);
}

export function isSameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) {
    // Reject cross-site and subdomain same-site fetch metadata when browsers omit Origin.
    const secFetchSite = request.headers.get("sec-fetch-site");
    return secFetchSite !== "cross-site" && secFetchSite !== "same-site";
  }
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (isSafeOriginHeader(origin, host)) return true;
  // Also allow canonical configured site URL if behind a proxy normalizing Host differently.
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (siteUrl) {
    try {
      return isSafeOriginHeader(origin, new URL(siteUrl).host);
    } catch {
      return false;
    }
  }
  return false;
}

export function isSafeHref(href: string): boolean {
  const trimmed = href.trim();
  if (!trimmed || trimmed.length > 512 || /[\u0000-\u001f]/.test(trimmed)) return false;
  // Allow only single-slash internal paths (reject protocol-relative //evil.com and schemes).
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) return true;
  if (trimmed.startsWith("#")) return true;
  return false;
}

export function safeRedirectPath(candidate: string | null | undefined, fallback = "/"): string {
  if (!candidate || typeof candidate !== "string") return fallback;
  const trimmed = candidate.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.includes("\\")) {
    return fallback;
  }
  return trimmed;
}

export function sanitizeText(value: unknown, maxLength: number): string {
  if (typeof value !== "string") return "";
  return value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim().slice(0, maxLength);
}

/**
 * Safe JSON-LD serializer preventing `</script>` breakout / XSS.
 */
export function serializeJsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}
