import type {
  DocumentFolderItem,
  DocumentItem,
  DocumentPreviewPayload,
  PresentationDeck,
  SupportedDocFormat,
} from "../types/documents";
import type { ChatMessage } from "../types/metis";
import { apiUrl } from "./api";
import { saveOrDownloadBlob } from "./nativeBridge";

const docInlineCache = new Map<string, string>();

function cacheDocInline(doc: unknown): void {
  if (!doc || typeof doc !== "object") return;
  const d = doc as Partial<DocumentItem>;
  if (d.id && typeof d.inlineBase64 === "string" && d.inlineBase64.length > 0) {
    docInlineCache.set(d.id, d.inlineBase64);
  }
}

function base64ToArrayBuffer(b64: string): ArrayBuffer {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

async function parseJson<T>(res: Response, fallback: string): Promise<T> {
  const raw = await res.text();
  let data: Record<string, unknown> = {};
  if (raw) {
    try {
      data = JSON.parse(raw) as Record<string, unknown>;
    } catch {
      if (!res.ok) throw new Error(raw.slice(0, 220) || fallback);
    }
  }
  if (!res.ok) {
    throw new Error(
      typeof data.error === "string" && data.error.trim()
        ? data.error
        : `${fallback} (HTTP ${res.status})`
    );
  }
  cacheDocInline(data.document);
  cacheDocInline(data.generatedDocument);
  return data as T;
}

export async function fetchVaultFiles(): Promise<{
  documents: DocumentItem[];
  folders: DocumentFolderItem[];
}> {
  const res = await fetch(apiUrl("/api/documents/files"));
  return parseJson(res, "Unable to load documents.");
}

export async function createDocFolder(
  name: string,
  color = "#1D4ED8"
): Promise<{ folder: DocumentFolderItem }> {
  const res = await fetch(apiUrl("/api/documents/folders"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name, color }),
  });
  return parseJson(res, "Unable to create folder.");
}

export async function deleteDocFolder(folderId: string): Promise<void> {
  const res = await fetch(apiUrl(`/api/documents/folders/${encodeURIComponent(folderId)}`), {
    method: "DELETE",
  });
  await parseJson(res, "Unable to delete folder.");
}

export async function uploadDocumentFile(
  file: File,
  folderId = "folder_general"
): Promise<{
  document: DocumentItem;
  extractedText: string;
  extractedHtml?: string;
  pageCount?: number;
}> {
  const form = new FormData();
  form.append("file", file);
  form.append("folderId", folderId);
  const res = await fetch(apiUrl("/api/documents/upload"), {
    method: "POST",
    body: form,
  });
  return parseJson(res, "File upload failed.");
}

export async function fetchDocumentPreview(
  id: string
): Promise<DocumentPreviewPayload> {
  const res = await fetch(apiUrl(`/api/documents/files/${encodeURIComponent(id)}/preview`));
  return parseJson(res, "Unable to load preview.");
}

export async function updateDocumentMeta(
  id: string,
  updates: { name?: string; folderId?: string; summary?: string }
): Promise<{ document: DocumentItem }> {
  const res = await fetch(apiUrl(`/api/documents/files/${encodeURIComponent(id)}`), {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(updates),
  });
  return parseJson(res, "Unable to update document.");
}

export async function deleteDocumentFile(id: string): Promise<void> {
  const res = await fetch(apiUrl(`/api/documents/files/${encodeURIComponent(id)}`), {
    method: "DELETE",
  });
  await parseJson(res, "Unable to delete document.");
}

export async function createAiDocument(params: {
  prompt: string;
  format: SupportedDocFormat | "auto";
  style?: string;
  fileName?: string;
  folderId?: string;
  templateId?: string;
  author?: string;
  includeCoverPage?: boolean;
  includeToc?: boolean;
  watermark?: string;
  headerText?: string;
  footerText?: string;
  targetLength?: "concise" | "standard" | "comprehensive";
  slideCount?: number;
  audience?: string;
  contentDepth?: string;
  colorScheme?: string;
  sourceFile?: File | null;
  sourceDocId?: string;
  sourceContext?: string;
}): Promise<{
  document: DocumentItem;
  deckSpec?: PresentationDeck;
  sheets?: Array<{ name: string; rows: string[][] }>;
  message: string;
}> {
  const form = new FormData();
  form.append("prompt", params.prompt);
  form.append("format", params.format);
  if (params.style) form.append("style", params.style);
  if (params.fileName) form.append("fileName", params.fileName);
  if (params.folderId) form.append("folderId", params.folderId);
  if (params.templateId) form.append("templateId", params.templateId);
  if (params.author) form.append("author", params.author);
  if (params.includeCoverPage !== undefined)
    form.append("includeCoverPage", String(params.includeCoverPage));
  if (params.includeToc !== undefined) form.append("includeToc", String(params.includeToc));
  if (params.watermark) form.append("watermark", params.watermark);
  if (params.headerText) form.append("headerText", params.headerText);
  if (params.footerText) form.append("footerText", params.footerText);
  if (params.targetLength) form.append("targetLength", params.targetLength);
  if (params.slideCount) form.append("slideCount", String(params.slideCount));
  if (params.audience) form.append("audience", params.audience);
  if (params.contentDepth) form.append("contentDepth", params.contentDepth);
  if (params.colorScheme) form.append("colorScheme", params.colorScheme);
  if (params.sourceDocId) form.append("sourceDocId", params.sourceDocId);
  if (params.sourceContext) form.append("sourceContext", params.sourceContext);
  if (params.sourceFile) form.append("sourceFile", params.sourceFile);

  const res = await fetch(apiUrl("/api/documents/create"), {
    method: "POST",
    body: form,
  });
  return parseJson(res, "Document creation failed.");
}

export async function editPresentationSlide(params: {
  docId: string;
  slideNumber: number;
  instruction?: string;
  action?: "edit" | "add-slide" | "delete" | "move-up" | "move-down" | "export-pdf";
}): Promise<{
  document: DocumentItem;
  deckSpec: PresentationDeck;
  changeSummary: string;
}> {
  const res = await fetch(apiUrl("/api/documents/presentation/edit-slide"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
  });
  return parseJson(res, "Slide update failed.");
}

export async function editDocumentWithAi(params: {
  file?: File | null;
  docId?: string;
  instruction: string;
  outputFormat?: SupportedDocFormat | "same";
}): Promise<{
  document: DocumentItem;
  changeSummary: string;
  editedHtml?: string;
  editedMarkdown?: string;
}> {
  const form = new FormData();
  if (params.file) form.append("file", params.file);
  if (params.docId) form.append("docId", params.docId);
  form.append("instruction", params.instruction);
  form.append("outputFormat", params.outputFormat || "same");
  const res = await fetch(apiUrl("/api/documents/edit"), {
    method: "POST",
    body: form,
  });
  return parseJson(res, "AI document edit failed.");
}

export async function saveManualDocument(params: {
  title: string;
  html: string;
  format: SupportedDocFormat;
  fontSize?: number;
  lineSpacing?: number;
  marginPt?: number;
  headerText?: string;
  footerText?: string;
  includePageNumbers?: boolean;
  watermark?: string;
  folderId?: string;
}): Promise<{ document: DocumentItem; message: string }> {
  const res = await fetch(apiUrl("/api/documents/save-manual"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
  });
  return parseJson(res, "Failed to save edited document.");
}

export async function runPdfOperation(params: {
  operation:
    | "merge"
    | "split"
    | "reorder"
    | "delete-pages"
    | "rotate"
    | "watermark"
    | "header-footer"
    | "compress"
    | "images-to-pdf"
    | "insert-image";
  files?: File[];
  docId?: string;
  pageRange?: string;
  pageOrder?: string;
  deletePages?: string;
  rotateDegrees?: number;
  watermarkText?: string;
  headerText?: string;
  footerText?: string;
  addPageNumbers?: boolean;
  targetPage?: number;
  outputName?: string;
}): Promise<{ document: DocumentItem; summary: string; pageCount: number }> {
  const form = new FormData();
  form.append("operation", params.operation);
  for (const f of params.files || []) form.append("files", f);
  if (params.docId) form.append("docId", params.docId);
  if (params.pageRange) form.append("pageRange", params.pageRange);
  if (params.pageOrder) form.append("pageOrder", params.pageOrder);
  if (params.deletePages) form.append("deletePages", params.deletePages);
  if (params.rotateDegrees) form.append("rotateDegrees", String(params.rotateDegrees));
  if (params.watermarkText) form.append("watermarkText", params.watermarkText);
  if (params.headerText) form.append("headerText", params.headerText);
  if (params.footerText) form.append("footerText", params.footerText);
  if (params.addPageNumbers !== undefined)
    form.append("addPageNumbers", String(params.addPageNumbers));
  if (params.targetPage) form.append("targetPage", String(params.targetPage));
  if (params.outputName) form.append("outputName", params.outputName);

  const res = await fetch(apiUrl("/api/documents/pdf-ops"), {
    method: "POST",
    body: form,
  });
  return parseJson(res, "PDF operation failed.");
}

export async function convertDocumentFiles(params: {
  files?: File[];
  docId?: string;
  targetFormat: SupportedDocFormat;
}): Promise<{ document: DocumentItem; formattingNotice: string }> {
  const form = new FormData();
  for (const f of params.files || []) form.append("files", f);
  if (params.docId) form.append("docId", params.docId);
  form.append("targetFormat", params.targetFormat);
  const res = await fetch(apiUrl("/api/documents/convert"), {
    method: "POST",
    body: form,
  });
  return parseJson(res, "Conversion failed.");
}

export async function analyzeDocuments(params: {
  files?: File[];
  docIds?: string[];
  mode:
    | "summarize"
    | "explain-simple"
    | "extract-key-info"
    | "extract-tables"
    | "compare"
    | "qa"
    | "condense-file";
  question?: string;
  history?: Array<{ role: "user" | "assistant"; content: string }>;
  outputFormat?: SupportedDocFormat;
  targetPages?: number;
}): Promise<{
  analysis: string;
  generatedDocument?: DocumentItem;
  documentsAnalyzed?: Array<{ name: string; pageCount?: number; characters?: number }>;
}> {
  const form = new FormData();
  for (const f of params.files || []) form.append("files", f);
  form.append("docIds", JSON.stringify(params.docIds || []));
  form.append("mode", params.mode);
  if (params.question) form.append("question", params.question);
  if (params.history) form.append("history", JSON.stringify(params.history));
  if (params.outputFormat) form.append("outputFormat", params.outputFormat);
  if (params.targetPages) form.append("targetPages", String(params.targetPages));

  const res = await fetch(apiUrl("/api/documents/analyze"), {
    method: "POST",
    body: form,
  });
  return parseJson(res, "Document analysis failed.");
}

export async function exportConversationToDocument(params: {
  title: string;
  format: "pdf" | "docx" | "txt" | "md" | "html";
  messages: ChatMessage[];
  speakerFilter: "both" | "userOnly" | "aiOnly";
  selectedMessageIds?: string[];
  dateStart?: string;
  dateEnd?: string;
  includeTimestamps: boolean;
  includeCodeBlocks: boolean;
  includeTables: boolean;
  includeImages: boolean;
  includeAttachments: boolean;
}): Promise<{
  document: DocumentItem;
  exportedMessageCount: number;
  message: string;
}> {
  const res = await fetch(apiUrl("/api/documents/export-chat"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
  });
  return parseJson(res, "Conversation export failed.");
}

export async function sendDocumentAssistantMessage(params: {
  message: string;
  history: Array<{ role: "user" | "assistant"; content: string }>;
  attachedDocIds: string[];
  recentConversation?: {
    title: string;
    messages: Array<{ role: string; text: string; createdAt?: number }>;
  };
}): Promise<{
  reply: string;
  generatedDocument?: DocumentItem;
}> {
  const res = await fetch(apiUrl("/api/documents/assistant"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
  });
  return parseJson(res, "AI Document Assistant failed.");
}

const CANONICAL_MIME_BY_EXT: Record<string, string> = {
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  odt: "application/vnd.oasis.opendocument.text",
  ods: "application/vnd.oasis.opendocument.spreadsheet",
  odp: "application/vnd.oasis.opendocument.presentation",
  csv: "text/csv; charset=utf-8",
  txt: "text/plain; charset=utf-8",
  md: "text/markdown; charset=utf-8",
  html: "text/html; charset=utf-8",
  json: "application/json; charset=utf-8",
  xml: "application/xml; charset=utf-8",
  rtf: "application/rtf",
};

const ZIP_CONTAINER_EXTS = new Set(["pptx", "docx", "xlsx", "odt", "ods", "odp"]);
const BINARY_DOCUMENT_EXTS = new Set(["pdf", "pptx", "docx", "xlsx", "odt", "ods", "odp"]);

function inferFormatExtension(doc: Pick<DocumentItem, "name"> & Partial<Pick<DocumentItem, "format">>): string {
  if (doc.format) return doc.format.toLowerCase();
  const match = /\.([a-z0-9]+)$/i.exec(doc.name || "");
  return match ? match[1].toLowerCase() : "";
}

function showDownloadErrorBanner(message: string): void {
  if (typeof document === "undefined") return;
  const existing = document.getElementById("metis-doc-download-toast");
  if (existing) existing.remove();
  const el = document.createElement("div");
  el.id = "metis-doc-download-toast";
  el.setAttribute("role", "alert");
  el.className =
    "fixed bottom-5 right-5 z-[9999] max-w-md rounded-xl border border-rose-500/40 bg-slate-950/95 px-4 py-3 text-sm text-rose-100 shadow-2xl backdrop-blur";
  el.textContent = message;
  document.body.appendChild(el);
  window.setTimeout(() => {
    el.remove();
  }, 6000);
}

/**
 * Binary-safe document downloader:
 * Fetches raw bytes as ArrayBuffer, verifies HTTP status, Content-Type,
 * non-zero length, and binary magic header (PK\x03\x04 / %PDF-) before
 * constructing a typed Blob so error JSON/HTML is never saved as a fake file.
 */
export async function downloadDocumentVerified(
  doc: Pick<DocumentItem, "downloadUrl" | "name"> & Partial<Pick<DocumentItem, "format" | "mimeType">>
): Promise<{ ok: boolean; error?: string }> {
  try {
    const ext = inferFormatExtension(doc);
    let arrayBuffer: ArrayBuffer | null = null;
    let serverContentType = "";

    const res = await fetch(apiUrl(doc.downloadUrl), {
      method: "GET",
      cache: "no-store",
      headers: {
        Accept: "*/*",
      },
    });

    if (res.ok) {
      serverContentType = (res.headers.get("content-type") || "").toLowerCase();
      if (
        BINARY_DOCUMENT_EXTS.has(ext) &&
        (serverContentType.includes("text/html") || serverContentType.includes("application/json"))
      ) {
        return {
          ok: false,
          error: `Server returned ${serverContentType} instead of a valid .${ext.toUpperCase()} binary.`,
        };
      }
      arrayBuffer = await res.arrayBuffer();
    } else {
      // Fallback to verified inlineBase64 if a Vercel serverless instance rotated
      const docIdMatch = doc.downloadUrl.match(/\/files\/([^/]+)\/download/);
      const docId = (doc as Partial<DocumentItem>).id || (docIdMatch ? docIdMatch[1] : "");
      const cachedB64 =
        (doc as Partial<DocumentItem>).inlineBase64 ||
        (docId ? docInlineCache.get(docId) : undefined);

      if (cachedB64) {
        arrayBuffer = base64ToArrayBuffer(cachedB64);
      } else {
        let errMsg = `Download failed (HTTP ${res.status}).`;
        try {
          const errData = await res.json();
          if (errData?.error) errMsg = String(errData.error);
        } catch {
          // Ignore parse errors
        }
        return { ok: false, error: errMsg };
      }
    }

    if (!arrayBuffer || arrayBuffer.byteLength === 0) {
      return { ok: false, error: "Downloaded file is empty (0 bytes)." };
    }

    const bytes = new Uint8Array(arrayBuffer);
    if (ZIP_CONTAINER_EXTS.has(ext)) {
      const isZip =
        bytes.length >= 4 &&
        bytes[0] === 0x50 &&
        bytes[1] === 0x4b &&
        bytes[2] === 0x03 &&
        bytes[3] === 0x04;
      if (!isZip) {
        return {
          ok: false,
          error: `Integrity check failed: downloaded .${ext.toUpperCase()} does not have a valid Office ZIP header.`,
        };
      }
    } else if (ext === "pdf") {
      const isPdf =
        bytes.length >= 5 &&
        bytes[0] === 0x25 &&
        bytes[1] === 0x50 &&
        bytes[2] === 0x44 &&
        bytes[3] === 0x46 &&
        bytes[4] === 0x2d;
      if (!isPdf) {
        return {
          ok: false,
          error: "Integrity check failed: downloaded PDF does not start with %PDF-.",
        };
      }
    }

    const exactMime =
      CANONICAL_MIME_BY_EXT[ext] ||
      doc.mimeType ||
      serverContentType ||
      "application/octet-stream";

    const downloadName =
      ext && !doc.name.toLowerCase().endsWith(`.${ext}`) ? `${doc.name}.${ext}` : doc.name;

    const blob = new Blob([arrayBuffer], { type: exactMime });
    await saveOrDownloadBlob(blob, downloadName, exactMime);

    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Failed to download document.",
    };
  }
}

/** Triggers verified binary-safe browser file download using the backend attachment URL. */
export function triggerDocumentDownload(
  doc: Pick<DocumentItem, "downloadUrl" | "name"> & Partial<Pick<DocumentItem, "format" | "mimeType">>,
  onError?: (message: string) => void
): void {
  void downloadDocumentVerified(doc).then((result) => {
    if (!result.ok) {
      const msg = result.error || "Unable to download document.";
      if (onError) {
        onError(msg);
      } else {
        showDownloadErrorBanner(msg);
      }
    }
  });
}

/** Runs the server-side automated document generation and integrity verification suite. */
export async function runDocumentIntegrityTest(formats?: SupportedDocFormat[]): Promise<{
  passed: boolean;
  total: number;
  passedCount: number;
  failedCount: number;
  durationMs: number;
  results: Array<{
    format: SupportedDocFormat;
    fileName: string;
    sizeBytes: number;
    sha256: string;
    passed: boolean;
    errors: string[];
    warnings: string[];
    extractedSummary?: string;
    durationMs: number;
  }>;
}> {
  const res = await fetch(apiUrl("/api/documents/integrity-test"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(formats ? { formats } : {}),
  });
  return parseJson(res, "Document integrity test suite failed.");
}

/** Renders PDF bytes or URL into crisp PNG data URLs in the browser using PDF.js (for previews & PDF -> Images conversion). */
export async function renderPdfPagesToImages(
  source: ArrayBuffer | Uint8Array | string,
  options?: { maxPages?: number; scale?: number }
): Promise<{ pageCount: number; images: Array<{ pageNumber: number; dataUrl: string }> }> {
  const pdfjs = await import("pdfjs-dist");
  const workerUrl = new URL(
    "pdfjs-dist/build/pdf.worker.min.mjs",
    import.meta.url
  ).toString();
  if (!pdfjs.GlobalWorkerOptions.workerSrc) {
    pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
  }

  let data: Uint8Array;
  if (typeof source === "string") {
    const resp = await fetch(apiUrl(source));
    if (!resp.ok) throw new Error("Unable to load PDF binary for preview.");
    data = new Uint8Array(await resp.arrayBuffer());
  } else if (source instanceof Uint8Array) {
    data = source;
  } else {
    data = new Uint8Array(source);
  }

  const loadingTask = pdfjs.getDocument({ data });
  const pdf = await loadingTask.promise;
  const pageCount = pdf.numPages;
  const maxPages = Math.min(pageCount, options?.maxPages || 12);
  const scale = options?.scale || 1.35;
  const images: Array<{ pageNumber: number; dataUrl: string }> = [];

  for (let p = 1; p <= maxPages; p++) {
    const page = await pdf.getPage(p);
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    const ctx = canvas.getContext("2d");
    if (ctx) {
      await page.render({ canvasContext: ctx, viewport, canvas }).promise;
      images.push({
        pageNumber: p,
        dataUrl: canvas.toDataURL("image/png"),
      });
    }
  }
  await loadingTask.destroy();
  return { pageCount, images };
}
