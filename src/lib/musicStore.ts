import {
  deleteDoc,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
} from "firebase/firestore";
import { db, handleFirestoreError, OperationType } from "./firebase";
import type { MusicFolderItem, MusicTrackItem } from "../types/music";

export async function ensureMusicWorkspaceRoot(
  userId: string,
  displayName?: string | null
): Promise<void> {
  const path = `musicUsers/${userId}`;
  try {
    const ref = doc(db, "musicUsers", userId);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        ownerId: userId,
        displayName: (displayName || "Metis Music Creator").slice(0, 120),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(
        ref,
        {
          ownerId: userId,
          displayName: (displayName || "Metis Music Creator").slice(0, 120),
          createdAt: snap.data().createdAt || serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function syncMusicFolderToCloud(
  userId: string,
  folder: MusicFolderItem
): Promise<void> {
  const path = `musicUsers/${userId}/folders/${folder.id}`;
  try {
    const ref = doc(db, "musicUsers", userId, "folders", folder.id);
    const snap = await getDoc(ref);
    await setDoc(ref, {
      ownerId: userId,
      name: folder.name.slice(0, 80),
      color: (folder.color || "#1D4ED8").slice(0, 30),
      createdAt: snap.exists() ? snap.data().createdAt : serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function syncMusicProjectToCloud(
  userId: string,
  track: MusicTrackItem
): Promise<void> {
  const path = `musicUsers/${userId}/projects/${track.id}`;
  try {
    const ref = doc(db, "musicUsers", userId, "projects", track.id);
    const snap = await getDoc(ref);
    const validFormats = new Set(["mp3", "wav", "flac", "ogg", "m4a", "mid", "mp4"]);
    const fmt = validFormats.has(track.format) ? track.format : "mp3";
    const bpm = Math.max(30, Math.min(300, Math.round(track.bpm || 110)));
    const durationSec = Math.max(0, Math.min(3600, Number(track.durationSec) || 0));

    await setDoc(ref, {
      ownerId: userId,
      title: (track.title || "Untitled Track").slice(0, 200),
      genre: (track.genre || "Original").slice(0, 80),
      mood: (track.mood || "Studio").slice(0, 80),
      bpm,
      musicalKey: (track.musicalKey || "C Major").slice(0, 30),
      durationSec,
      format: fmt,
      sourceType: track.sourceType || "composition",
      folderId: (track.folderId || "mfolder_all").slice(0, 128),
      serverTrackId: track.id,
      lyrics: (track.lyrics || "").slice(0, 12000),
      notes: (track.notes || "").slice(0, 2000),
      versionNotes: (track.history || [])
        .slice(-25)
        .map((h) => `v${h.version}: ${h.note}`.slice(0, 240)),
      createdAt: snap.exists() ? snap.data().createdAt : serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteCloudMusicProject(
  userId: string,
  trackId: string
): Promise<void> {
  const path = `musicUsers/${userId}/projects/${trackId}`;
  try {
    await deleteDoc(doc(db, "musicUsers", userId, "projects", trackId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}
