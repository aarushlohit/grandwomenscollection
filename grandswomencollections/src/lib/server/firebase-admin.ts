import { cert, getApps, initializeApp, type App } from "firebase-admin/app";
import { getAuth, type Auth } from "firebase-admin/auth";
import { getFirestore, type Firestore } from "firebase-admin/firestore";

const globalForFirebaseAdmin = globalThis as typeof globalThis & {
  __grandFirebaseAdminApp?: App | null;
  __grandFirebaseAdminWarned?: boolean;
};

function parseServiceAccountFromEnv(): {
  projectId: string;
  clientEmail: string;
  privateKey: string;
} | null {
  const rawJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim();
  if (rawJson) {
    try {
      const parsed = JSON.parse(rawJson) as {
        project_id?: string;
        client_email?: string;
        private_key?: string;
      };
      if (parsed.project_id && parsed.client_email && parsed.private_key) {
        return {
          projectId: parsed.project_id,
          clientEmail: parsed.client_email,
          privateKey: parsed.private_key.replace(/\\n/g, "\n"),
        };
      }
    } catch {
      console.error("[firebase-admin] FIREBASE_SERVICE_ACCOUNT_JSON could not be parsed.");
      return null;
    }
  }

  const projectId =
    process.env.FIREBASE_ADMIN_PROJECT_ID?.trim() ||
    process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.trim();
  const clientEmail = process.env.FIREBASE_ADMIN_CLIENT_EMAIL?.trim();
  const privateKey = process.env.FIREBASE_ADMIN_PRIVATE_KEY?.replace(/\\n/g, "\n");

  if (projectId && clientEmail && privateKey) {
    return { projectId, clientEmail, privateKey };
  }

  return null;
}

export function getAdminApp(): App | null {
  if (globalForFirebaseAdmin.__grandFirebaseAdminApp !== undefined) {
    return globalForFirebaseAdmin.__grandFirebaseAdminApp;
  }

  const existing = getApps()[0];
  if (existing) {
    globalForFirebaseAdmin.__grandFirebaseAdminApp = existing;
    return existing;
  }

  const creds = parseServiceAccountFromEnv();
  if (!creds) {
    if (!globalForFirebaseAdmin.__grandFirebaseAdminWarned) {
      globalForFirebaseAdmin.__grandFirebaseAdminWarned = true;
      console.warn(
        "[firebase-admin] Server credentials not set (FIREBASE_ADMIN_CLIENT_EMAIL / FIREBASE_ADMIN_PRIVATE_KEY or FIREBASE_SERVICE_ACCOUNT_JSON). Using read-only seed fallback.",
      );
    }
    globalForFirebaseAdmin.__grandFirebaseAdminApp = null;
    return null;
  }

  const app = initializeApp({
    credential: cert({
      projectId: creds.projectId,
      clientEmail: creds.clientEmail,
      privateKey: creds.privateKey,
    }),
    projectId: creds.projectId,
  });
  globalForFirebaseAdmin.__grandFirebaseAdminApp = app;
  return app;
}

export function getAdminDb(): Firestore | null {
  const app = getAdminApp();
  if (!app) return null;
  return getFirestore(app);
}

export function getAdminAuth(): Auth | null {
  const app = getAdminApp();
  if (!app) return null;
  return getAuth(app);
}
