import crypto from "crypto";
import type { NextFunction, Request, Response } from "express";
import { adminAuth } from "../lib/firebase-admin.ts";

export interface AuthenticatedUser {
  uid: string;
  email: string;
  displayName?: string;
  authProvider: "email" | "google";
}

export interface AuthRequest extends Request {
  user?: AuthenticatedUser;
}

// Ephemeral in-memory fallback if AUTH_SESSION_SECRET is not configured in process.env
const FALLBACK_SESSION_SECRET = crypto.randomBytes(32).toString("hex");

function getSessionSecret(): string {
  return (process.env.AUTH_SESSION_SECRET || "").trim() || FALLBACK_SESSION_SECRET;
}

const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

export function signEmailSessionToken(user: AuthenticatedUser): string {
  const payload = {
    uid: user.uid,
    email: user.email,
    displayName: user.displayName || "",
    authProvider: "email" as const,
    exp: Date.now() + SESSION_TTL_MS,
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto
    .createHmac("sha256", getSessionSecret())
    .update(encodedPayload)
    .digest("base64url");
  return `metis_v1.${encodedPayload}.${sig}`;
}

export function verifyEmailSessionToken(token: string): AuthenticatedUser | null {
  if (!token.startsWith("metis_v1.")) return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [, encodedPayload, providedSig] = parts;
  const expectedSig = crypto
    .createHmac("sha256", getSessionSecret())
    .update(encodedPayload)
    .digest("base64url");

  const providedBuf = Buffer.from(providedSig, "utf8");
  const expectedBuf = Buffer.from(expectedSig, "utf8");
  if (
    providedBuf.length !== expectedBuf.length ||
    !crypto.timingSafeEqual(providedBuf, expectedBuf)
  ) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(encodedPayload, "base64url").toString("utf8")
    ) as {
      uid?: string;
      email?: string;
      displayName?: string;
      exp?: number;
    };
    if (!parsed.uid || !parsed.email || !parsed.exp || parsed.exp < Date.now()) {
      return null;
    }
    return {
      uid: parsed.uid,
      email: parsed.email,
      displayName: parsed.displayName || "",
      authProvider: "email",
    };
  } catch {
    return null;
  }
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    res.status(401).json({ error: "Unauthorized: Missing authentication token." });
    return;
  }

  const token = authHeader.slice("Bearer ".length).trim();
  if (!token) {
    res.status(401).json({ error: "Unauthorized: Empty authentication token." });
    return;
  }

  // 1. Check Metis signed email-account session token
  if (token.startsWith("metis_v1.")) {
    const verified = verifyEmailSessionToken(token);
    if (!verified) {
      res.status(401).json({ error: "Unauthorized: Session expired or invalid." });
      return;
    }
    req.user = verified;
    next();
    return;
  }

  // 2. Verify Firebase Auth ID token
  try {
    const decodedToken = await adminAuth.verifyIdToken(token);
    req.user = {
      uid: decodedToken.uid,
      email: decodedToken.email || "",
      displayName: decodedToken.name || "",
      authProvider: "google",
    };
    next();
  } catch (error) {
    const code =
      error && typeof error === "object" && "code" in error
        ? String((error as { code?: unknown }).code || "")
        : "";
    if (code === "auth/id-token-expired") {
      res.status(401).json({
        error: "Unauthorized: Authentication token expired. Refreshing session.",
        code: "token_expired",
      });
      return;
    }
    console.warn("Firebase ID token verification rejected:", code || "invalid_token");
    res.status(401).json({ error: "Unauthorized: Invalid authentication token." });
  }
};
