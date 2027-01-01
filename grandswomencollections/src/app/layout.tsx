import type { Metadata } from "next";
import { Cormorant_Garamond, DM_Sans } from "next/font/google";
import { ThemeProvider } from "@/components/theme-provider";
import { AuthProvider } from "@/components/auth-provider";
import { CatalogProvider } from "@/components/catalog-provider";
import { CartSyncProvider } from "@/components/cart-sync-provider";
import { InlineEditProvider } from "@/components/admin/inline-edit-provider";
import { InlineEditBar } from "@/components/admin/inline-edit-bar";
import { FestivalDecorations } from "@/components/site/festival-decorations";
import { FloatingAssistant } from "@/components/site/floating-assistant";
import { SITE_NAME, SITE_TAGLINE } from "@/lib/constants";
import { serializeJsonLd } from "@/lib/server/security";
import "./globals.css";

const SITE_BASE = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "") || "https://grandwomenscollection.vercel.app";

const serif = Cormorant_Garamond({
  subsets: ["latin"],
  variable: "--font-serif",
  weight: ["300", "400", "500", "600", "700"],
  display: "swap",
});

const sans = DM_Sans({
  subsets: ["latin"],
  variable: "--font-sans",
  weight: ["300", "400", "500", "600", "700"],
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_BASE),
  title: {
    default: `${SITE_NAME} — South Indian Silk Sarees & Luxury Fashion`,
    template: `%s | ${SITE_NAME}`,
  },
  description:
    "Handpicked Kanchipuram silk sarees, bridal lehengas, occasionwear, and temple heritage jewellery curated in Pondicherry, India. Confirm orders directly on WhatsApp with insured Pan-India delivery.",
  keywords: [
    "Kanchipuram silk sarees",
    "bridal sarees Pondicherry",
    "South Indian luxury fashion",
    "Grand Women's Collections",
    "temple jewellery India",
    "festive lehengas",
    "pure zari silk sarees",
    "WhatsApp saree boutique",
  ],
  alternates: {
    canonical: "/",
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  openGraph: {
    title: `${SITE_NAME} — South Indian Silk Sarees & Luxury Fashion`,
    description: SITE_TAGLINE,
    type: "website",
    locale: "en_IN",
    url: SITE_BASE,
    siteName: SITE_NAME,
  },
  twitter: {
    card: "summary_large_image",
    title: `${SITE_NAME} — South Indian Silk Sarees & Luxury Fashion`,
    description: SITE_TAGLINE,
  },
};

const jsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "ClothingStore",
      "@id": `${SITE_BASE}/#store`,
      name: "Grand Women's Collections",
      description:
        "South Indian luxury boutique offering Kanchipuram silk sarees, bridal lehengas, occasionwear, and temple heritage jewellery.",
      url: SITE_BASE,
      priceRange: "₹₹₹",
      currenciesAccepted: "INR",
      telephone: "+91 91710 05823",
      email: "amudhaarivazhagan65@gmail.com",
      openingHours: "Mo-Su 00:00-23:59",
      openingHoursSpecification: [
        {
          "@type": "OpeningHoursSpecification",
          dayOfWeek: [
            "Monday",
            "Tuesday",
            "Wednesday",
            "Thursday",
            "Friday",
            "Saturday",
            "Sunday",
          ],
          opens: "00:00",
          closes: "23:59",
        },
      ],
      sameAs: [
        "https://www.instagram.com/grand_womens_collections/",
        "https://www.youtube.com/@1minutesarees",
      ],
      address: {
        "@type": "PostalAddress",
        addressLocality: "Pondicherry",
        addressRegion: "Puducherry",
        addressCountry: "IN",
      },
      geo: {
        "@type": "GeoCoordinates",
        latitude: 11.9416,
        longitude: 79.8083,
      },
      areaServed: {
        "@type": "Country",
        name: "India",
      },
    },
    {
      "@type": "WebSite",
      "@id": `${SITE_BASE}/#website`,
      url: SITE_BASE,
      name: "Grand Women's Collections",
      inLanguage: "en-IN",
      potentialAction: {
        "@type": "SearchAction",
        target: `${SITE_BASE}/shop?q={search_term_string}`,
        "query-input": "required name=search_term_string",
      },
    },
  ],
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en-IN" suppressHydrationWarning>
      <body className={`${serif.variable} ${sans.variable} font-sans`}>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }}
        />
        <ThemeProvider>
          <AuthProvider>
            <CatalogProvider>
              <CartSyncProvider>
                <InlineEditProvider>
                  <FestivalDecorations />
                  {children}
                  <InlineEditBar />
                  <FloatingAssistant />
                </InlineEditProvider>
              </CartSyncProvider>
            </CatalogProvider>
          </AuthProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
