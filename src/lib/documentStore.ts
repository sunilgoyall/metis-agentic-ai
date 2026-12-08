import type { User } from "firebase/auth";
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from "firebase/firestore";
import type { DocumentFolderItem, DocumentItem } from "../types/documents";
import { db, handleFirestoreError, OperationType } from "./firebase";

function clamp(val: string | undefined, max: number): string {
  return String(val || "").trim().slice(0, max);
}

/** Ensures `/docUsers/{uid}` root exists before subcollection writes (required by Firestore Master Gate). */
export async function ensureDocWorkspaceRoot(user: User): Promise<void> {
  const path = `docUsers/${user.uid}`;
  try {
    const ref = doc(db, "docUsers", user.uid);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        ownerId: user.uid,
        displayName: clamp(user.displayName || user.email || "Metis User", 120),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function syncDocumentMetaToCloud(
  user: User,
  item: DocumentItem
): Promise<void> {
  const path = `docUsers/${user.uid}/documents/${item.id}`;
  try {
    await ensureDocWorkspaceRoot(user);
    const ref = doc(db, "docUsers", user.uid, "documents", item.id);
    const existing = await getDoc(ref);
    const historyNotes = (item.history || [])
      .slice(0, 25)
      .map((h) => clamp(h.note, 280))
      .filter(Boolean);

    if (!existing.exists()) {
      await setDoc(ref, {
        ownerId: user.uid,
        name: clamp(item.name, 200) || "Metis Document",
        format: item.format,
        mimeType: clamp(item.mimeType, 140) || "application/octet-stream",
        sizeBytes: Math.max(0, Math.min(104857600, Math.round(item.sizeBytes || 0))),
        folderId: clamp(item.folderId, 128) || "folder_general",
        sourceType: item.sourceType,
        summary: clamp(item.summary, 2000),
        serverFileId: clamp(item.id, 128),
        historyNotes,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        name: clamp(item.name, 200) || "Metis Document",
        folderId: clamp(item.folderId, 128) || "folder_general",
        summary: clamp(item.summary, 2000),
        sizeBytes: Math.max(0, Math.min(104857600, Math.round(item.sizeBytes || 0))),
        serverFileId: clamp(item.id, 128),
        historyNotes,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteCloudDocumentMeta(
  user: User,
  docId: string
): Promise<void> {
  const path = `docUsers/${user.uid}/documents/${docId}`;
  try {
    await deleteDoc(doc(db, "docUsers", user.uid, "documents", docId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function syncFolderToCloud(
  user: User,
  folder: DocumentFolderItem
): Promise<void> {
  const path = `docUsers/${user.uid}/folders/${folder.id}`;
  try {
    await ensureDocWorkspaceRoot(user);
    const ref = doc(db, "docUsers", user.uid, "folders", folder.id);
    const existing = await getDoc(ref);
    if (!existing.exists()) {
      await setDoc(ref, {
        ownerId: user.uid,
        name: clamp(folder.name, 80) || "Folder",
        color: clamp(folder.color, 30) || "#1D4ED8",
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        name: clamp(folder.name, 80) || "Folder",
        color: clamp(folder.color, 30) || "#1D4ED8",
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function fetchCloudDocumentSnapshot(user: User): Promise<{
  documents: Array<{
    id: string;
    name: string;
    format: string;
    folderId: string;
    summary: string;
    sizeBytes: number;
    serverFileId: string;
    sourceType: string;
  }>;
  folders: Array<{ id: string; name: string; color: string }>;
}> {
  const docsPath = `docUsers/${user.uid}/documents`;
  const foldersPath = `docUsers/${user.uid}/folders`;
  try {
    const [docSnap, folderSnap] = await Promise.all([
      getDocs(
        query(
          collection(db, "docUsers", user.uid, "documents"),
          where("ownerId", "==", user.uid),
          limit(100)
        )
      ),
      getDocs(
        query(
          collection(db, "docUsers", user.uid, "folders"),
          where("ownerId", "==", user.uid),
          limit(40)
        )
      ),
    ]);
    return {
      documents: docSnap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          name: String(data.name || ""),
          format: String(data.format || "pdf"),
          folderId: String(data.folderId || "folder_general"),
          summary: String(data.summary || ""),
          sizeBytes: Number(data.sizeBytes || 0),
          serverFileId: String(data.serverFileId || d.id),
          sourceType: String(data.sourceType || "generated"),
        };
      }),
      folders: folderSnap.docs.map((f) => {
        const data = f.data();
        return {
          id: f.id,
          name: String(data.name || "Folder"),
          color: String(data.color || "#1D4ED8"),
        };
      }),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `${docsPath}|${foldersPath}`);
  }
}
