# Admin MFA (RFC 6238 TOTP)

The admin auth endpoint (`src/app/api/admin/auth/route.ts`) supports RFC 6238 6-digit TOTP codes using Node's built-in `crypto` module.

## Enabling MFA in Production
1. Generate a random base32 secret (20 bytes):
   ```bash
   node -e "const b=require('node:crypto').randomBytes(20);const A='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';let s='',v=0,bits=0;for(const x of b){v=(v<<8)|x;bits+=8;while(bits>=5){s+=A[(v>>>(bits-5))&31];bits-=5}}if(bits>0)s+=A[(v<<(5-bits))&31];console.log(s)"
   ```
2. Add the base32 secret to your authenticator app (Google Authenticator, 1Password, Authy) using type **TOTP**, **6 digits**, **30s period**, **SHA-1**.
3. Set these server environment variables in your host (Vercel / `.env.local`):
   ```env
   ADMIN_MFA_REQUIRED=true
   ADMIN_TOTP_SECRET=<YOUR_BASE32_SECRET>
   ```
4. Redeploy / restart. When `ADMIN_MFA_REQUIRED=true`, missing or invalid `ADMIN_TOTP_SECRET` **fails closed** (denies login).
