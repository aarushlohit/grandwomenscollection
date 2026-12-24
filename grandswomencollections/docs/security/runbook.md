# Security Runbook

## 1. Environment Variables
- Never commit `.env.local` or secret values.
- See `.env.example` for all required keys (`ADMIN_EMAIL`, `ADMIN_PASSWORD_HASH`, `ADMIN_ROLE`, `ADMIN_SESSION_SECRET`, `ADMIN_SESSION_KEY_VERSION`, optional `ADMIN_MFA_REQUIRED` / `ADMIN_TOTP_SECRET` / `ADMIN_IP_ALLOWLIST`).

## 2. Audit Logs & Rate Limiting
- Append-only admin audit events are written to `data/security/audit-events.jsonl` (fallback: structured JSON to server logs).
- Durable login rate-limit counters are stored in `data/security/rate-limits.json` with IP + hashed-email keys and exponential backoff.
- On multi-instance serverless hosts (Vercel), migrate `audit-log.ts` and `rate-limit.ts` to a shared external store (Firestore / Upstash Redis) and move `catalog-store.ts` uploads to Firebase Storage.

## 3. Incident Response
1. **Suspected admin compromise:** Increment `ADMIN_SESSION_KEY_VERSION`, rotate `ADMIN_SESSION_SECRET` and `ADMIN_PASSWORD_HASH` (see `key-rotation.md`), and review `audit-events.jsonl` for unexpected mutations.
2. **Brute-force spike:** Check `admin.auth.rate_limited` and `admin.auth.login` failures; optionally restrict `/admin` with `ADMIN_IP_ALLOWLIST`.
3. **Key exposure:** Rotate immediately in the provider console (Firebase / Razorpay / Vercel), redeploy, and inspect Git history.
