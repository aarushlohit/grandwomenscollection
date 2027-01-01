/**
 * Optional Cloudflare edge cache purge called right after Admin catalog/storefront saves.
 * Safely no-ops when CLOUDFLARE_ZONE_ID or CLOUDFLARE_PURGE_TOKEN are unset.
 */
export async function purgeCloudflareCache(paths: string[]): Promise<void> {
  const zoneId = process.env.CLOUDFLARE_ZONE_ID?.trim();
  const token = process.env.CLOUDFLARE_PURGE_TOKEN?.trim();
  const siteBase = (process.env.NEXT_PUBLIC_SITE_URL || "https://gwcdesigns.com").replace(/\/$/, "");
  if (!zoneId || !token || paths.length === 0) return;

  const files = paths.map((p) => (p.startsWith("http") ? p : `${siteBase}${p.startsWith("/") ? p : `/${p}`}`));
  try {
    await fetch(`https://api.cloudflare.com/client/v4/zones/${encodeURIComponent(zoneId)}/purge_cache`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ files }),
      signal: AbortSignal.timeout(5_000),
    });
  } catch (err) {
    console.warn("[cloudflare-purge] Cache purge skipped:", err);
  }
}
