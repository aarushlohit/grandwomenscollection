/**
 * Optimizes trusted Cloudinary delivery URLs with automatic format (`f_auto`),
 * quality (`q_auto`), and width capping to keep free-tier bandwidth tiny.
 * Non-Cloudinary URLs are returned unchanged.
 */
export function optimizeImageUrl(url: string, width = 900): string {
  if (!url) return url;
  const safeWidth = Math.max(120, Math.min(2400, Math.round(width)));
  if (!url.includes("res.cloudinary.com") || !url.includes("/upload/")) {
    return url;
  }
  // Avoid duplicating transforms if already present.
  if (/\/upload\/(?:[^/]*,)?(?:f_auto|q_auto|w_\d+)/.test(url)) {
    return url;
  }
  return url.replace("/upload/", `/upload/f_auto,q_auto,w_${safeWidth},c_limit/`);
}
