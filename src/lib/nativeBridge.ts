import { Capacitor } from "@capacitor/core";

interface MetisAndroidBridgeApi {
  saveAndShareBase64?: (
    base64: string,
    fileName: string,
    mimeType: string,
    openShareSheet: boolean
  ) => string;
  printCurrentPage?: (jobName: string) => void;
  openExternalUrl?: (url: string) => void;
  getAppVersion?: () => string;
}

function getAndroidBridge(): MetisAndroidBridgeApi | null {
  if (typeof window === "undefined") return null;
  const bridge = (window as unknown as { MetisAndroidBridge?: MetisAndroidBridgeApi })
    .MetisAndroidBridge;
  return bridge || null;
}

export function isAndroidNativeApp(): boolean {
  if (typeof window === "undefined") return false;
  if (getAndroidBridge()) return true;
  try {
    if (Capacitor.isNativePlatform()) return true;
  } catch {
    // ignore
  }
  const proto = window.location.protocol;
  return proto === "capacitor:" || proto === "file:";
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function blobToBase64(blob: Blob): Promise<string> {
  const buf = await blob.arrayBuffer();
  return bytesToBase64(new Uint8Array(buf));
}

function sanitizeFilename(name: string): string {
  const cleaned = String(name || "metis-file")
    .replace(/[\\/:*?"<>|\u0000-\u001F]/g, "_")
    .trim();
  return cleaned || "metis-file";
}

function triggerBrowserBlobDownload(blob: Blob, fileName: string): void {
  const objectUrl = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = objectUrl;
  a.download = fileName;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 15_000);
}

/**
 * Saves or downloads a base64 payload safely on both Web browsers and the native Android APK.
 * - On Android APK with MetisAndroidBridge: writes to Downloads/Metis and opens native Share/Open sheet.
 * - On mobile WebView without the Java bridge: tries Web Share API Level 2 (navigator.share with files).
 * - On desktop/mobile web: triggers a standard verified Blob download.
 */
export async function saveOrDownloadBase64(
  base64: string,
  fileName: string,
  mimeType: string,
  options?: { openShareSheet?: boolean }
): Promise<{ savedNatively: boolean; message?: string }> {
  const safeName = sanitizeFilename(fileName);
  const safeMime = mimeType || "application/octet-stream";
  const bridge = getAndroidBridge();

  if (bridge?.saveAndShareBase64) {
    try {
      const resultJson = bridge.saveAndShareBase64(
        base64,
        safeName,
        safeMime,
        options?.openShareSheet !== false
      );
      if (resultJson) {
        const parsed = JSON.parse(resultJson) as {
          ok?: boolean;
          path?: string;
          error?: string;
        };
        if (parsed.ok) {
          return {
            savedNatively: true,
            message: parsed.path ? `Saved to ${parsed.path}` : `Saved ${safeName}`,
          };
        }
      }
    } catch {
      // Fall through to Web Share / Blob fallback
    }
  }

  const bytes = base64ToBytes(base64);
  const arrayCopy = new Uint8Array(bytes.byteLength);
  arrayCopy.set(bytes);
  const blob = new Blob([arrayCopy], { type: safeMime });

  if (isAndroidNativeApp() && typeof navigator !== "undefined" && typeof navigator.share === "function") {
    try {
      const file = new File([blob], safeName, { type: safeMime });
      const nav = navigator as Navigator & {
        canShare?: (data: { files?: File[] }) => boolean;
      };
      if (!nav.canShare || nav.canShare({ files: [file] })) {
        await navigator.share({
          files: [file],
          title: safeName,
        });
        return { savedNatively: true, message: `Shared ${safeName}` };
      }
    } catch (err) {
      // If user dismissed share sheet, treat as handled; otherwise fall back
      if (err instanceof Error && err.name === "AbortError") {
        return { savedNatively: true };
      }
    }
  }

  triggerBrowserBlobDownload(blob, safeName);
  return { savedNatively: false };
}

/** Saves or downloads a Blob safely across Web and Android APK. */
export async function saveOrDownloadBlob(
  blob: Blob,
  fileName: string,
  mimeType?: string,
  options?: { openShareSheet?: boolean }
): Promise<{ savedNatively: boolean; message?: string }> {
  const safeName = sanitizeFilename(fileName);
  const safeMime = mimeType || blob.type || "application/octet-stream";

  if (isAndroidNativeApp()) {
    const base64 = await blobToBase64(blob);
    return saveOrDownloadBase64(base64, safeName, safeMime, options);
  }

  triggerBrowserBlobDownload(blob, safeName);
  return { savedNatively: false };
}

/** Saves or downloads a data: URL safely across Web and Android APK. */
export async function saveOrDownloadDataUrl(
  dataUrl: string,
  fileName: string
): Promise<{ savedNatively: boolean; message?: string }> {
  const safeName = sanitizeFilename(fileName);

  if (dataUrl.startsWith("data:")) {
    const commaIdx = dataUrl.indexOf(",");
    if (commaIdx > 0) {
      const header = dataUrl.slice(5, commaIdx);
      const mimeType = header.split(";")[0] || "application/octet-stream";
      const isBase64 = header.includes(";base64");
      const payload = dataUrl.slice(commaIdx + 1);

      if (isAndroidNativeApp()) {
        const base64 = isBase64 ? payload : btoa(unescape(encodeURIComponent(decodeURIComponent(payload))));
        return saveOrDownloadBase64(base64, safeName, mimeType);
      }
    }
  }

  if (isAndroidNativeApp()) {
    const res = await fetch(dataUrl);
    const blob = await res.blob();
    return saveOrDownloadBlob(blob, safeName, blob.type);
  }

  const link = document.createElement("a");
  link.href = dataUrl;
  link.download = safeName;
  link.rel = "noopener";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  return { savedNatively: false };
}

/** Prints the current document via Android PrintManager inside the APK or window.print() on web. */
export function printNativeOrBrowser(jobName = "Metis Document"): void {
  const bridge = getAndroidBridge();
  if (bridge?.printCurrentPage) {
    try {
      bridge.printCurrentPage(jobName);
      return;
    } catch {
      // Fall back to window.print
    }
  }
  if (typeof window !== "undefined" && typeof window.print === "function") {
    window.print();
  }
}

/** Safely opens an external HTTP(S) URL in Android's system browser when running in the APK. */
export function openSafeExternalUrl(url: string): boolean {
  const trimmed = String(url || "").trim();
  if (!/^https?:\/\//i.test(trimmed)) return false;
  const bridge = getAndroidBridge();
  if (bridge?.openExternalUrl) {
    try {
      bridge.openExternalUrl(trimmed);
      return true;
    } catch {
      return false;
    }
  }
  return false;
}
