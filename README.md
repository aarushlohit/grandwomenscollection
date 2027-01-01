# Grand Women's Collections

A luxury South Indian silk saree, bridal lehenga, and temple heritage jewellery boutique built on a **free-tier-first stack** — **Next.js 15 (Vercel)**, **Firebase Authentication & Cloud Firestore (Spark)**, **Cloudinary**, and **direct WhatsApp checkout**.

**Live Site:** https://gwcdesigns.in

---

## Key Features

- **Editorial Storefront (Desktop & Mobile):** Full-bleed campaign film hero, dynamic brand story, house collections, curated categories, trending grid, bridal banner, craftsmanship stories, occasion directory, and philosophy section.
- **Dual Checkout (Razorpay + WhatsApp):** Supports online **Razorpay** payments (UPI, Cards, NetBanking, Wallets) with HMAC-SHA256 verification and webhook fallback, alongside direct **WhatsApp** checkout — all with server-verified Firestore pricing and shipping calculation (complimentary above ₹15,000).
- **Automated Branded Invoices & Refunds:** On-the-fly **A4 PDF invoices** (`pdf-lib`, ₹0 storage cost) with sequential financial-year numbering (`GWC/2026-27/0001`), optional GST (`CGST/SGST` vs `IGST`), optional **Resend** email delivery, and full/partial **Razorpay or manual refunds** synced via webhook.
- **Order Tracking (Customer + Admin):** Privacy-verified `/track` page (Order ID / Invoice # + Email or Phone), 5-step progress stepper, courier & AWB tracking links, and full **Orders & Tracking** tab in `/admin` (status, courier, AWB, ETA, timeline notes, mark WhatsApp orders paid, download invoice, notify on WhatsApp, issue refunds).
- **Zero-Cost High-Traffic Caching:** `unstable_cache` with tag revalidation (`revalidateTag`) + optional **Cloudflare Cache Purge** cuts Firestore reads by ~99% while keeping admin edits instant, plus Cloudinary `f_auto,q_auto` URL optimization.
- **Login-Gated Checkout & Persistent Cart History:**
  - Customers can sign in with **Email/Password** or **Continue with Google**.
  - Guest bags persist in `localStorage` and **automatically merge and append** onto the customer's saved Firestore bag on login (variant-keyed by `productId + size + color`).
  - Full per-user `users/{uid}/cartHistory` timeline and past WhatsApp order history with one-click re-add/re-order.
- **Live Inline Storefront Editor (Non-Tech Owner Friendly):**
  - Signed-in admins can edit placeholders, upload photos directly to Cloudinary, edit copy, add/reorder/delete collections on `/collections`, assign sarees to collections inside `/collections/[slug]`, manage category covers on `/categories`, and quick-edit sarees on `/shop` and `/shop/[slug]` — right on the normal website via a floating bottom studio bar.
  - Draft edits preview live and publish to customers on **Save**. Normal visitors never see any editing UI or extra auth calls.
- **Mobile-First Admin Panel (`/admin`):** Sticky top bar, slide-over drawer, sticky bottom tab bar, 2×2 dashboard stats, responsive filters, bottom-sheet modals, multi-image drag-reorder uploader, Storefront editor, and Security Alerts feed.
- **Automatic Festival Decorations (IST / `Asia/Kolkata`):**
  - Automatically decorates the storefront for **New Year**, **Pongal / Sankranti**, **Republic Day**, **Holi**, **Tamil Puthandu / Ugadi / Vishu**, **Independence Day**, **Onam**, **Navaratri / Dussehra**, **Deepavali / Diwali**, and **Christmas** (2026–2030 calendar).
  - Admin-overridable anytime (`Automatic`, `Off`, or force any festival) from the live **Festival** button or `/admin → Storefront`.
  - Respects `prefers-reduced-motion`, uses `pointer-events-none`, and stays hidden on `/admin`.
- **SEO, GEO & AEO Ready:** `sitemap.xml`, `robots.txt`, `public/llms.txt`, `public/.well-known/security.txt`, and structured JSON-LD (`ClothingStore`, `WebSite`, `Product`, `FAQPage`).

---

## Tech Stack

| Layer | Technology |
| :--- | :--- |
| Framework | Next.js `15.5.31` (App Router), React 19, TypeScript |
| Styling & Motion | Tailwind CSS, Framer Motion, Lucide React |
| Hosting | Vercel (Hobby free tier) |
| Database & Customer Auth | Firebase Authentication & Cloud Firestore (Spark free tier) |
| Media Storage | Cloudinary (server-signed uploads with magic-byte validation) |
| State & Validation | Zustand, Zod |
| Testing | Vitest, ESLint, TypeScript (`tsc --noEmit`) |

---

## Repository Structure

```text
grandwomenscollection/
├── README.md
└── grandswomencollections/       # Next.js application root (Vercel Root Directory)
    ├── firestore.rules           # Least-privilege Firestore security rules
    ├── firestore.indexes.json    # Composite query indexes
    ├── public/
    │   ├── .well-known/security.txt
    │   └── llms.txt
    └── src/
        ├── app/                  # Storefront, /admin, /cart, /checkout, /orders, /api/*
        ├── components/
        │   ├── admin/            # Admin dashboard, inline visual editor, storefront editor
        │   └── site/             # Header, footer, editorial home, festival decorations
        ├── lib/
        │   ├── festivals.ts      # IST festival calendar & themes (2026–2030)
        │   ├── safe-redirect.ts  # Open-redirect allowlist validator
        │   ├── whatsapp.ts       # WhatsApp order URL/message builder
        │   └── server/           # Firebase Admin, Cloudinary, auth, rate-limit, security
        ├── store/                # Zustand stores (persistent cart & wishlist)
        └── tests/                # Unit tests (search, cart merge, redirects, festivals, security)
```

---

## Local Development

```bash
cd grandswomencollections
npm install
npm run dev
```

Create `grandswomencollections/.env.local` (never commit `.env*` or service account JSON files) with:

### Required Environment Variables

```env
# Public Firebase client config
NEXT_PUBLIC_FIREBASE_API_KEY=
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=
NEXT_PUBLIC_FIREBASE_PROJECT_ID=
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=
NEXT_PUBLIC_FIREBASE_APP_ID=
NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID=

# WhatsApp order destination (country code + number, digits only)
NEXT_PUBLIC_WHATSAPP_NUMBER=

# Cloudinary (server-side signed uploads)
CLOUDINARY_CLOUD_NAME=
CLOUDINARY_API_KEY=
CLOUDINARY_API_SECRET=
CLOUDINARY_UPLOAD_FOLDER=grand-womens/products

# Firebase Admin SDK (server-side only)
FIREBASE_ADMIN_PROJECT_ID=
FIREBASE_ADMIN_CLIENT_EMAIL=
FIREBASE_ADMIN_PRIVATE_KEY=

# Admin authentication (scrypt hash, never plaintext)
ADMIN_EMAIL=
ADMIN_PASSWORD_HASH=
ADMIN_ROLE=super_admin
ADMIN_SESSION_SECRET=
ADMIN_SESSION_KEY_VERSION=1
ADMIN_MFA_REQUIRED=false
ADMIN_MAX_FAILED_ATTEMPTS=8
ADMIN_RATE_LIMIT_WINDOW_MS=900000

# Optional: Razorpay online payments, automated refunds & webhooks
NEXT_PUBLIC_RAZORPAY_KEY_ID=
RAZORPAY_KEY_ID=
RAZORPAY_KEY_SECRET=
RAZORPAY_WEBHOOK_SECRET=

# Optional: GST Tax Invoice details (omit STORE_GSTIN for Bill of Supply / Order Receipt)
STORE_GSTIN=
STORE_GST_RATE_PERCENT=5
STORE_DEFAULT_HSN=5007

# Optional: Resend free-tier invoice & tracking emails (3,000/month)
RESEND_API_KEY=
INVOICE_FROM_EMAIL=

# Optional: Cloudflare Email Sending fallback (Workers Free: verified recipients; Paid: any recipient)
CLOUDFLARE_ACCOUNT_ID=
CLOUDFLARE_EMAIL_API_TOKEN=

# Optional: Cloudflare Turnstile bot verification (Managed mode; Edge Bot Fight Mode is active via DNS)
NEXT_PUBLIC_TURNSTILE_SITE_KEY=
TURNSTILE_SECRET=
TURNSTILE_HOSTNAMES=gwcdesigns.in,www.gwcdesigns.in

# Optional: Cloudflare edge cache purge on Admin edits
CLOUDFLARE_ZONE_ID=
CLOUDFLARE_PURGE_TOKEN=
```

---

## Verification & Quality Checks

```bash
cd grandswomencollections
npm run typecheck
npm run lint
npm run test
npm run build
```

Deploy Firestore security rules and indexes:

```bash
npx -y firebase-tools@latest deploy --only firestore:rules,firestore:indexes --project <PROJECT_ID> --non-interactive --config grandswomencollections/firebase.json
```

---

## Security Highlights

- **Stealth Admin Isolation:** Unauthenticated requests to `/admin` return `404`; all `/api/admin/*` routes verify the signed HttpOnly `grand_admin_session` cookie (HMAC-SHA256, `scrypt` password hashing, timing-safe checks, idle timeout with sliding refresh, and versioned revocation).
- **Zero-Trust Customer APIs:** `/api/cart`, `/api/account/profile`, and `/api/orders/whatsapp` verify Firebase ID tokens server-side (`firebase-admin/auth`) and recompute prices strictly from Firestore using batched `db.getAll` lookups.
- **CSRF & Header Hardening:** Shared `isSameOrigin()` checks both `Origin` and `Sec-Fetch-Site`; strict `CSP`, `HSTS preload`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, `COOP`, and `CORP` are enabled across all routes.
- **Upload & Input Defense:** Server-signed Cloudinary uploads validate MIME type, magic bytes (JPEG/PNG/WebP), and 10 MB cap. Image URLs are restricted to allowlisted hosts (`res.cloudinary.com`, `images.unsplash.com`, `/images/`), redirects use `safeNextPath()`, resource IDs are regex-validated, JSON-LD is escaped via `serializeJsonLd()`, and login/API endpoints apply Firestore-backed rate limiting with exponential backoff.
- **Append-Only Audit Logging:** Admin actions and security telemetry are recorded server-side without logging passwords, tokens, or session cookies.

---

## License

Private repository — all rights reserved by Grand Women's Collections.
