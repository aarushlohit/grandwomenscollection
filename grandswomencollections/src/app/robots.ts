import type { MetadataRoute } from "next";

const SITE_BASE = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "") || "https://grandwomenscollection.vercel.app";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/shop", "/collections", "/categories", "/about", "/contact", "/faq", "/shipping", "/returns", "/privacy", "/terms", "/llms.txt"],
        disallow: ["/api/", "/cart", "/checkout", "/login", "/register", "/forgot-password", "/profile", "/orders", "/wishlist", "/admin-login"],
      },
    ],
    sitemap: `${SITE_BASE}/sitemap.xml`,
    host: SITE_BASE,
  };
}
