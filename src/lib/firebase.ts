import { initializeApp } from "firebase/app";
import {
  getAuth,
  getRedirectResult,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type User,
} from "firebase/auth";
import { isAndroidNativeApp } from "./nativeBridge";
import {
  doc,
  getDocFromServer,
  getFirestore,
} from "firebase/firestore";
import firebaseConfig from "../../firebase-applet-config.json";

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: "select_account" });

export enum OperationType {
  CREATE = "create",
  UPDATE = "update",
  DELETE = "delete",
  LIST = "list",
  GET = "get",
  WRITE = "write",
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error("Firestore Error: ", JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

// Complete any pending redirect sign-in on boot without surfacing spurious errors
if (typeof window !== "undefined") {
  void getRedirectResult(auth).catch(() => {});
}

export async function signInWithGoogle(): Promise<User> {
  try {
    const result = await signInWithPopup(auth, googleProvider);
    return result.user;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (
      isAndroidNativeApp() &&
      (msg.includes("popup-blocked") ||
        msg.includes("operation-not-supported") ||
        msg.includes("web-storage-unsupported"))
    ) {
      await signInWithRedirect(auth, googleProvider);
      throw new Error(
        "Redirecting for Google sign-in. If your device blocks WebView OAuth, your data remains saved safely in the on-device Private Vault."
      );
    }
    throw err;
  }
}

export async function signOutMedicalAccount(): Promise<void> {
  await signOut(auth);
}

let connectionTested = false;
export async function testFirestoreConnection(): Promise<{
  online: boolean;
  message?: string;
}> {
  if (connectionTested) return { online: true };
  connectionTested = true;
  try {
    await getDocFromServer(doc(db, "test", "connection"));
    return { online: true };
  } catch (error) {
    if (
      error instanceof Error &&
      error.message.includes("the client is offline")
    ) {
      console.error("Please check your Firebase configuration.");
      return {
        online: false,
        message: "Unable to reach Firestore database. Check network or Firebase configuration.",
      };
    }
    // Permission denied on /test/connection confirms live server reachability
    return { online: true };
  }
}
