import crypto from "crypto";
import firebaseConfig from "../../firebase-applet-config.json";

const FIREBASE_CERTS_URL =
  "https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com";

export interface DecodedFirebaseIdToken {
  uid: string;
  email?: string;
  name?: string;
  [key: string]: unknown;
}

interface CertCache {
  certs: Record<string, string>;
  expiresAt: number;
  fetchedAt: number;
}

let certCache: CertCache | null = null;
let firebaseAdminUnavailable = false;
let firebaseAdminWarned = false;

function createAuthError(code: string, message: string): Error & { code: string } {
  const err = new Error(message) as Error & { code: string };
  err.code = code;
  return err;
}

function parseMaxAgeSeconds(cacheControl: string | null): number {
  if (!cacheControl) return 300;
  const match = cacheControl.match(/max-age=(\d+)/i);
  if (!match) return 300;
  const seconds = Number(match[1]);
  return Number.isFinite(seconds) && seconds > 0 ? Math.max(60, seconds) : 300;
}

async function getFirebasePublicCerts(
  forceRefresh = false
): Promise<Record<string, string>> {
  const now = Date.now();
  if (
    !forceRefresh &&
    certCache &&
    now < certCache.expiresAt
  ) {
    return certCache.certs;
  }

  const res = await fetch(FIREBASE_CERTS_URL);
  if (!res.ok) {
    if (certCache) return certCache.certs;
    throw createAuthError(
      "auth/internal-error",
      `Failed to fetch Firebase public certificates (${res.status}).`
    );
  }

  const certs = (await res.json()) as Record<string, string>;
  const ttlSec = parseMaxAgeSeconds(res.headers.get("cache-control"));
  certCache = {
    certs,
    fetchedAt: now,
    expiresAt: now + ttlSec * 1000,
  };
  return certs;
}

async function verifyFirebaseIdTokenWithCrypto(
  token: string,
  projectId: string
): Promise<DecodedFirebaseIdToken> {
  const parts = token.split(".");
  if (parts.length !== 3 || !parts[0] || !parts[1] || !parts[2]) {
    throw createAuthError("auth/argument-error", "Invalid Firebase ID token format.");
  }

  const [headerB64, payloadB64, signatureB64] = parts;
  let header: { alg?: unknown; kid?: unknown };
  let payload: Record<string, unknown>;
  try {
    header = JSON.parse(Buffer.from(headerB64, "base64url").toString("utf8"));
    payload = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf8"));
  } catch {
    throw createAuthError("auth/argument-error", "Malformed Firebase ID token encoding.");
  }

  if (header.alg !== "RS256" || typeof header.kid !== "string" || !header.kid) {
    throw createAuthError("auth/argument-error", "Unsupported Firebase ID token header.");
  }

  let certs = await getFirebasePublicCerts(false);
  let certPem = certs[header.kid];
  if (!certPem) {
    const canRefresh = !certCache || Date.now() - certCache.fetchedAt > 5000;
    if (canRefresh) {
      certs = await getFirebasePublicCerts(true);
      certPem = certs[header.kid];
    }
  }
  if (!certPem) {
    throw createAuthError("auth/argument-error", "Unknown Firebase ID token key ID.");
  }

  const verifier = crypto.createVerify("RSA-SHA256");
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();
  const isValidSig = verifier.verify(
    certPem,
    Buffer.from(signatureB64, "base64url")
  );
  if (!isValidSig) {
    throw createAuthError("auth/argument-error", "Invalid Firebase ID token signature.");
  }

  const nowSec = Math.floor(Date.now() / 1000);
  const exp = typeof payload.exp === "number" ? payload.exp : Number(payload.exp);
  if (!Number.isFinite(exp) || exp <= nowSec) {
    throw createAuthError("auth/id-token-expired", "Firebase ID token has expired.");
  }

  const iat = typeof payload.iat === "number" ? payload.iat : Number(payload.iat);
  if (!Number.isFinite(iat) || iat > nowSec + 300) {
    throw createAuthError("auth/argument-error", "Invalid Firebase ID token issued-at time.");
  }

  if (payload.auth_time !== undefined) {
    const authTime =
      typeof payload.auth_time === "number"
        ? payload.auth_time
        : Number(payload.auth_time);
    if (!Number.isFinite(authTime) || authTime > nowSec + 300) {
      throw createAuthError("auth/argument-error", "Invalid Firebase ID token auth_time.");
    }
  }

  if (payload.aud !== projectId) {
    throw createAuthError("auth/argument-error", "Firebase ID token audience mismatch.");
  }

  if (payload.iss !== `https://securetoken.google.com/${projectId}`) {
    throw createAuthError("auth/argument-error", "Firebase ID token issuer mismatch.");
  }

  const sub = payload.sub;
  if (typeof sub !== "string" || sub.length === 0 || sub.length > 128) {
    throw createAuthError("auth/argument-error", "Invalid Firebase ID token subject.");
  }

  return {
    ...payload,
    uid: sub,
    email: typeof payload.email === "string" ? payload.email : undefined,
    name: typeof payload.name === "string" ? payload.name : undefined,
  };
}

async function verifyFirebaseIdToken(
  token: string
): Promise<DecodedFirebaseIdToken> {
  const projectId = firebaseConfig.projectId;

  if (!firebaseAdminUnavailable) {
    let adminVerify: ((idToken: string) => Promise<DecodedFirebaseIdToken>) | null = null;
    try {
      const [{ initializeApp, getApps }, { getAuth }] = await Promise.all([
        import("firebase-admin/app"),
        import("firebase-admin/auth"),
      ]);
      if (!getApps().length) {
        initializeApp({ projectId });
      }
      const auth = getAuth();
      adminVerify = (idToken: string) =>
        auth.verifyIdToken(idToken) as Promise<DecodedFirebaseIdToken>;
    } catch (err) {
      firebaseAdminUnavailable = true;
      if (!firebaseAdminWarned) {
        firebaseAdminWarned = true;
        console.warn(
          "firebase-admin unavailable in this Node runtime; using native crypto JWT verifier:",
          err instanceof Error ? err.message : String(err)
        );
      }
    }

    if (adminVerify) {
      return await adminVerify(token);
    }
  }

  return verifyFirebaseIdTokenWithCrypto(token, projectId);
}

export const adminAuth = {
  verifyIdToken: verifyFirebaseIdToken,
};
