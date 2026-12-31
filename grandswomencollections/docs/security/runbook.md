# Security Runbook

## 1. Environment Variables
- Never commit `.env.local` or secret values.
- See `.env.example` for all required keys (`ADMIN_EMAIL`, `ADMIN_PASSWORD_HASH`, `ADMIN_ROLE`, `ADMIN_SESSION_SECRET`, `ADMIN_SESSION_KEY_VERSION`, optional `ADMIN_MFA_REQUIRED` / `ADMIN_TOTP_SECRET` / `ADMIN_IP_ALLOWLIST`).

## 2. Audit Logs & Rate Limiting
- Append-only admin audit events are written to Firestore `auditLogs` (fallback: structured JSON to server logs).
- Durable login rate-limit counters are stored in Firestore `rateLimits` with IP + hashed-email keys and exponential backoff (in-memory fallback when unconfigured).
- Product images are validated by magic bytes and uploaded directly to Cloudinary (`src/lib/server/cloudinary.ts`).

## 3. Incident Response
1. **Suspected admin compromise:** Increment `ADMIN_SESSION_KEY_VERSION`, rotate `ADMIN_SESSION_SECRET` and `ADMIN_PASSWORD_HASH` (see `key-rotation.md`), and review `auditLogs` in Firestore for unexpected mutations.
2. **Brute-force spike:** Check `admin.auth.rate_limited` and `admin.auth.login` failures; optionally restrict `/admin` with `ADMIN_IP_ALLOWLIST`.
3. **Key exposure:** Rotate immediately in the provider console (Firebase / Cloudinary / Vercel), redeploy, and inspect Git history.
