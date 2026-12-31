# Key & Credential Rotation

## Admin Password (`ADMIN_PASSWORD_HASH`)
Because the previous admin password was shared in plaintext during development, **rotate it before launching to production**.

1. Choose a strong unique passphrase (16+ characters).
2. Generate an `scrypt` hash locally without saving the password in Git:
   ```bash
   node scripts/hash-admin-password.mjs "YOUR_NEW_STRONG_PASSWORD"
   ```
3. Set `ADMIN_PASSWORD_HASH` in `.env.local` (local) and in your hosting provider's environment settings (Vercel / production).
4. Increment `ADMIN_SESSION_KEY_VERSION` (e.g., `1` → `2`) to immediately invalidate all existing admin sessions.
5. Restart / redeploy the application.

## Session Secret (`ADMIN_SESSION_SECRET`)
Generate a new 32-byte random secret:
```bash
node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"
```
Update `ADMIN_SESSION_SECRET` and redeploy. All previous cookies fail HMAC verification immediately.

## Firebase & Cloudinary Keys
- Rotate Firebase service accounts in **Google Cloud IAM** and update `FIREBASE_ADMIN_*` / `FIREBASE_SERVICE_ACCOUNT_JSON` in Vercel (and `FIREBASE_SERVICE_ACCOUNT` in GitHub Actions if used).
- Rotate Cloudinary API keys in the **Cloudinary Console** (Settings → API Keys) and update `CLOUDINARY_API_KEY` / `CLOUDINARY_API_SECRET` in Vercel.
