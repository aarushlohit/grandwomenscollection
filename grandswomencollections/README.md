# Grand Women's Collections (Next.js App)

This is the Next.js 15 application root (configured as Vercel `Root Directory`). For the full project overview, environment variables, security architecture, and deployment instructions, see the [root README](../README.md).

## Commands

```bash
npm install
npm run dev
npm run typecheck
npm run lint
npm run test
npm run build
```

Deploy Firestore rules and indexes from `grandswomencollections/`:

```bash
npx -y firebase-tools@latest deploy --only firestore:rules,firestore:indexes --project <PROJECT_ID> --non-interactive
```
