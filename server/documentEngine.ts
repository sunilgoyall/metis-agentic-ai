import { createRequire } from "module";
import crypto from "crypto";
import fs from "fs";
import os from "os";
import path from "path";
import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  Header,
  HeadingLevel,
  ImageRun,
  Packer,
  PageBreak,
  PageNumber,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableOfContents,
  TableRow,
  TextRun,
  WidthType,
} from "docx";
import ExcelJS from "exceljs";
import JSZip from "jszip";
import mammoth from "mammoth";
import Papa from "papaparse";
import { degrees, PDFDocument, rgb, StandardFonts } from "pdf-lib";
import type PptxGenJSType from "pptxgenjs";
import {
  cleanHexColor,
  cleanXmlText,
  normalizeAndRepairPptxBuffer,
  sha256Buffer,
  validateDocumentBuffer,
  type DocumentValidationResult,
} from "./documentValidator.ts";

export { validateDocumentBuffer, type DocumentValidationResult };

export type SupportedDocFormat =
  | "pdf"
  | "docx"
  | "pptx"
  | "xlsx"
  | "txt"
  | "csv"
  | "rtf"
  | "md"
  | "html"
  | "json"
  | "xml"
  | "odt"
  | "ods"
  | "odp";

export type DocumentSourceType =
  | "generated"
  | "uploaded"
  | "converted"
  | "edited"
  | "chat_export"
  | "template";

export interface StructuredTable {
  caption?: string;
  headers: string[];
  rows: string[][];
}

export interface StructuredSection {
  heading: string;
  level?: 1 | 2 | 3;
  paragraphs?: string[];
  bullets?: string[];
  codeBlock?: { language?: string; code: string };
  table?: StructuredTable;
  callout?: string;
  diagramSteps?: string[];
}

export interface StructuredDocumentSpec {
  title: string;
  subtitle?: string;
  author?: string;
  date?: string;
  style?: string;
  summary?: string;
  includeCoverPage?: boolean;
  includeToc?: boolean;
  headerText?: string;
  footerText?: string;
  includePageNumbers?: boolean;
  watermark?: string;
  fontSize?: number;
  lineSpacing?: number;
  marginPt?: number;
  sections: StructuredSection[];
}

export interface SlideChartSpec {
  type: "bar" | "line" | "pie";
  title?: string;
  labels: string[];
  values: number[];
  seriesName?: string;
}

export interface PresentationSlideSpec {
  slideNumber: number;
  title: string;
  subtitle?: string;
  layout:
    | "title"
    | "bullets"
    | "two_column"
    | "table"
    | "chart"
    | "diagram"
    | "conclusion";
  bullets?: string[];
  leftColumn?: string[];
  rightColumn?: string[];
  table?: StructuredTable;
  chart?: SlideChartSpec;
  diagramSteps?: string[];
  speakerNotes?: string;
}

export interface PresentationDeckSpec {
  title: string;
  subtitle?: string;
  topic?: string;
  audience?: string;
  style?: string;
  colorScheme?: string;
  slides: PresentationSlideSpec[];
}

export interface SpreadsheetSheetSpec {
  name: string;
  headers: string[];
  rows: Array<Array<string | number | null>>;
  /** Optional formula cells, e.g. { cell: "D14", formula: "SUM(D2:D13)", numFmt: "$#,##0.00" } */
  formulas?: Array<{
    cell: string;
    formula: string;
    labelCell?: string;
    label?: string;
    numFmt?: string;
  }>;
  summaryNotes?: string[];
}

export interface SpreadsheetWorkbookSpec {
  title: string;
  description?: string;
  sheets: SpreadsheetSheetSpec[];
}

export interface VaultDocumentMeta {
  id: string;
  name: string;
  format: SupportedDocFormat;
  mimeType: string;
  sizeBytes: number;
  folderId: string;
  sourceType: DocumentSourceType;
  summary: string;
  createdAt: number;
  updatedAt: number;
  history: Array<{ timestamp: number; note: string }>;
  storedFileName: string;
  sha256?: string;
  validation?: {
    valid: boolean;
    signature: string;
    checkedAt: number;
    metrics?: DocumentValidationResult["metrics"];
  };
  deckSpec?: PresentationDeckSpec;
  sheetPreview?: { sheets: Array<{ name: string; rows: string[][] }> };
}

export interface VaultFolder {
  id: string;
  name: string;
  color: string;
  createdAt: number;
  updatedAt: number;
}

export const FORMAT_MIME_MAP: Record<SupportedDocFormat, string> = {
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  txt: "text/plain; charset=utf-8",
  csv: "text/csv; charset=utf-8",
  rtf: "application/rtf",
  md: "text/markdown; charset=utf-8",
  html: "text/html; charset=utf-8",
  json: "application/json; charset=utf-8",
  xml: "application/xml; charset=utf-8",
  odt: "application/vnd.oasis.opendocument.text",
  ods: "application/vnd.oasis.opendocument.spreadsheet",
  odp: "application/vnd.oasis.opendocument.presentation",
};

export const SUPPORTED_FORMATS = new Set<SupportedDocFormat>(
  Object.keys(FORMAT_MIME_MAP) as SupportedDocFormat[]
);

function resolveWritableVaultRoot(): string {
  if (process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME) {
    return path.join(os.tmpdir(), "metis-storage", "documents");
  }
  const localRoot = path.resolve(process.cwd(), "storage", "documents");
  try {
    fs.mkdirSync(localRoot, { recursive: true });
    fs.accessSync(localRoot, fs.constants.W_OK);
    return localRoot;
  } catch {
    return path.join(os.tmpdir(), "metis-storage", "documents");
  }
}

const VAULT_ROOT = resolveWritableVaultRoot();
const INDEX_FILE = path.join(VAULT_ROOT, "index.json");

function ensureVaultDir(): void {
  if (!fs.existsSync(VAULT_ROOT)) {
    fs.mkdirSync(VAULT_ROOT, { recursive: true });
  }
}

export function isValidVaultId(id: string): boolean {
  return /^[a-zA-Z0-9_-]{8,80}$/.test(id);
}

export function resolveVaultFilePath(storedFileName: string): string {
  ensureVaultDir();
  const base = path.basename(storedFileName);
  const resolved = path.resolve(VAULT_ROOT, base);
  if (!resolved.startsWith(VAULT_ROOT + path.sep)) {
    throw new Error("Invalid file path reference.");
  }
  return resolved;
}

interface VaultIndexData {
  documents: VaultDocumentMeta[];
  folders: VaultFolder[];
}

const DEFAULT_FOLDERS: VaultFolder[] = [
  {
    id: "folder_general",
    name: "General",
    color: "#1D4ED8",
    createdAt: 1700000000000,
    updatedAt: 1700000000000,
  },
  {
    id: "folder_reports",
    name: "Reports & Research",
    color: "#0891B2",
    createdAt: 1700000000000,
    updatedAt: 1700000000000,
  },
  {
    id: "folder_exports",
    name: "Chat Exports",
    color: "#0284C7",
    createdAt: 1700000000000,
    updatedAt: 1700000000000,
  },
];

function writeVaultIndex(data: VaultIndexData): void {
  ensureVaultDir();
  const tmpPath = `${INDEX_FILE}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), "utf8");
  fs.renameSync(tmpPath, INDEX_FILE);
}

function readVaultIndex(): VaultIndexData {
  ensureVaultDir();
  let data: VaultIndexData;
  if (!fs.existsSync(INDEX_FILE)) {
    data = { documents: [], folders: DEFAULT_FOLDERS.map((f) => ({ ...f })) };
  } else {
    try {
      const raw = fs.readFileSync(INDEX_FILE, "utf8");
      const parsed = JSON.parse(raw) as Partial<VaultIndexData>;
      data = {
        documents: Array.isArray(parsed.documents) ? parsed.documents : [],
        folders:
          Array.isArray(parsed.folders) && parsed.folders.length > 0
            ? parsed.folders
            : DEFAULT_FOLDERS.map((f) => ({ ...f })),
      };
    } catch {
      data = { documents: [], folders: DEFAULT_FOLDERS.map((f) => ({ ...f })) };
    }
  }

  // Auto-recover any valid vault binaries on disk missing from index.json
  try {
    const indexedFiles = new Set(data.documents.map((d) => d.storedFileName));
    const diskEntries = fs.readdirSync(VAULT_ROOT);
    let recovered = false;
    for (const entry of diskEntries) {
      if (entry === "index.json" || entry.endsWith(".tmp")) continue;
      if (indexedFiles.has(entry)) continue;
      const m = entry.match(/^(doc_[a-zA-Z0-9_-]{8,60})\.([a-z0-9]{2,5})$/i);
      if (!m) continue;
      const [, docId, rawExt] = m;
      const ext = rawExt.toLowerCase() as SupportedDocFormat;
      if (!SUPPORTED_FORMATS.has(ext)) continue;
      const fullPath = resolveVaultFilePath(entry);
      const stat = fs.statSync(fullPath);
      if (!stat.isFile() || stat.size <= 0) continue;
      data.documents.push({
        id: docId,
        name: `Recovered ${ext.toUpperCase()} (${docId.slice(-6)}).${ext}`,
        format: ext,
        mimeType: FORMAT_MIME_MAP[ext],
        sizeBytes: stat.size,
        folderId: "folder_general",
        sourceType: "generated",
        summary: `Recovered ${ext.toUpperCase()} document from workspace storage.`,
        createdAt: Math.round(stat.birthtimeMs || stat.mtimeMs || Date.now()),
        updatedAt: Math.round(stat.mtimeMs || Date.now()),
        history: [{ timestamp: Date.now(), note: "Recovered into vault index" }],
        storedFileName: entry,
      });
      recovered = true;
    }
    if (recovered) {
      writeVaultIndex(data);
    }
  } catch {
    // Best-effort recovery
  }

  return data;
}

export function listVaultData(): VaultIndexData {
  const data = readVaultIndex();
  // Prune any orphaned metadata whose binary disappeared
  const validDocs = data.documents.filter((doc) => {
    try {
      const p = resolveVaultFilePath(doc.storedFileName);
      return fs.existsSync(p) && fs.statSync(p).size > 0;
    } catch {
      return false;
    }
  });
  return {
    documents: validDocs.sort((a, b) => b.updatedAt - a.updatedAt),
    folders: data.folders,
  };
}

export function getVaultDocument(id: string): VaultDocumentMeta | null {
  if (!isValidVaultId(id)) return null;
  const data = readVaultIndex();
  return data.documents.find((d) => d.id === id) || null;
}

export function sanitizeBaseFileName(raw: string, ext: string): string {
  const clean = raw
    .replace(/[<>:"/\\|?*\x00-\x1F]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 120);
  const stem = clean.replace(new RegExp(`\\.${ext}$`, "i"), "").trim() || "Metis Document";
  return `${stem}.${ext}`;
}

function writeBinaryFileAtomic(targetPath: string, buffer: Buffer): void {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw new Error("Refusing to write an empty document buffer to disk.");
  }
  const tmpPath = `${targetPath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, buffer);
  fs.renameSync(tmpPath, targetPath);

  // Post-write readback integrity check (verify byte count & SHA-256 match)
  const readBack = fs.readFileSync(targetPath);
  if (readBack.length !== buffer.length || sha256Buffer(readBack) !== sha256Buffer(buffer)) {
    try {
      fs.unlinkSync(targetPath);
    } catch {
      // Ignore cleanup failure
    }
    throw new Error("Disk write verification failed: stored binary does not match generated buffer.");
  }
}

export function saveBufferToVault(params: {
  buffer: Buffer;
  name: string;
  format: SupportedDocFormat;
  sourceType: DocumentSourceType;
  summary: string;
  folderId?: string;
  historyNote?: string;
  existingId?: string;
  deckSpec?: PresentationDeckSpec;
  sheetPreview?: { sheets: Array<{ name: string; rows: string[][] }> };
  validation?: VaultDocumentMeta["validation"];
}): VaultDocumentMeta {
  ensureVaultDir();
  const index = readVaultIndex();
  const now = Date.now();
  const safeName = sanitizeBaseFileName(params.name, params.format);
  const digest = sha256Buffer(params.buffer);

  if (params.existingId && isValidVaultId(params.existingId)) {
    const existing = index.documents.find((d) => d.id === params.existingId);
    if (existing) {
      const targetPath = resolveVaultFilePath(existing.storedFileName);
      writeBinaryFileAtomic(targetPath, params.buffer);
      existing.name = safeName;
      existing.sizeBytes = params.buffer.length;
      existing.sha256 = digest;
      existing.summary = params.summary.slice(0, 1800);
      existing.updatedAt = now;
      if (params.validation) existing.validation = params.validation;
      if (params.deckSpec) existing.deckSpec = params.deckSpec;
      if (params.sheetPreview) existing.sheetPreview = params.sheetPreview;
      existing.history = [
        { timestamp: now, note: params.historyNote || "Updated document" },
        ...existing.history,
      ].slice(0, 20);
      writeVaultIndex(index);
      return existing;
    }
  }

  const id = `doc_${crypto.randomUUID().replace(/-/g, "").slice(0, 20)}`;
  const storedFileName = `${id}.${params.format}`;
  const fullPath = resolveVaultFilePath(storedFileName);
  writeBinaryFileAtomic(fullPath, params.buffer);

  const meta: VaultDocumentMeta = {
    id,
    name: safeName,
    format: params.format,
    mimeType: FORMAT_MIME_MAP[params.format],
    sizeBytes: params.buffer.length,
    sha256: digest,
    validation: params.validation,
    folderId: params.folderId || "folder_general",
    sourceType: params.sourceType,
    summary: params.summary.slice(0, 1800),
    createdAt: now,
    updatedAt: now,
    history: [
      {
        timestamp: now,
        note: params.historyNote || `Created (${params.format.toUpperCase()})`,
      },
    ],
    storedFileName,
    deckSpec: params.deckSpec,
    sheetPreview: params.sheetPreview,
  };

  index.documents = [meta, ...index.documents].slice(0, 250);
  writeVaultIndex(index);
  return meta;
}

/**
 * Mandatory validated save pipeline:
 * 1. Normalizes/repairs PPTX OOXML if needed.
 * 2. Runs full structural + parser validation (validateDocumentBuffer).
 * 3. Rejects invalid files explicitly instead of saving broken exports.
 * 4. Writes atomically and verifies disk readback SHA-256.
 */
export async function saveValidatedBufferToVault(params: {
  buffer: Buffer;
  name: string;
  format: SupportedDocFormat;
  sourceType: DocumentSourceType;
  summary: string;
  folderId?: string;
  historyNote?: string;
  existingId?: string;
  deckSpec?: PresentationDeckSpec;
  sheetPreview?: { sheets: Array<{ name: string; rows: string[][] }> };
}): Promise<{ meta: VaultDocumentMeta; validation: DocumentValidationResult }> {
  let finalBuffer = params.buffer;
  if (params.format === "pptx") {
    finalBuffer = await normalizeAndRepairPptxBuffer(finalBuffer);
  }
  const validation = await validateDocumentBuffer(finalBuffer, params.format);
  if (!validation.valid) {
    throw new Error(
      `Generated ${params.format.toUpperCase()} failed integrity validation: ${validation.errors.join("; ")}`
    );
  }
  const meta = saveBufferToVault({
    ...params,
    buffer: finalBuffer,
    validation: {
      valid: validation.valid,
      signature: validation.signature,
      checkedAt: Date.now(),
      metrics: validation.metrics,
    },
  });
  return { meta, validation };
}

export function updateVaultDocumentMeta(
  id: string,
  updates: { name?: string; folderId?: string; summary?: string }
): VaultDocumentMeta | null {
  if (!isValidVaultId(id)) return null;
  const index = readVaultIndex();
  const doc = index.documents.find((d) => d.id === id);
  if (!doc) return null;
  const now = Date.now();
  if (typeof updates.name === "string" && updates.name.trim()) {
    doc.name = sanitizeBaseFileName(updates.name.trim(), doc.format);
    doc.history = [{ timestamp: now, note: `Renamed to ${doc.name}` }, ...doc.history].slice(0, 20);
  }
  if (typeof updates.folderId === "string") {
    doc.folderId = updates.folderId;
  }
  if (typeof updates.summary === "string") {
    doc.summary = updates.summary.slice(0, 1800);
  }
  doc.updatedAt = now;
  writeVaultIndex(index);
  return doc;
}

export function deleteVaultDocument(id: string): boolean {
  if (!isValidVaultId(id)) return false;
  const index = readVaultIndex();
  const idx = index.documents.findIndex((d) => d.id === id);
  if (idx === -1) return false;
  const [removed] = index.documents.splice(idx, 1);
  try {
    const filePath = resolveVaultFilePath(removed.storedFileName);
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
  } catch {
    // Ignore file unlink failure
  }
  writeVaultIndex(index);
  return true;
}

export function createVaultFolder(name: string, color = "#1D4ED8"): VaultFolder {
  const index = readVaultIndex();
  const now = Date.now();
  const folder: VaultFolder = {
    id: `folder_${crypto.randomUUID().replace(/-/g, "").slice(0, 14)}`,
    name: name.trim().slice(0, 80) || "Untitled Folder",
    color: color.trim().slice(0, 30) || "#1D4ED8",
    createdAt: now,
    updatedAt: now,
  };
  index.folders.push(folder);
  writeVaultIndex(index);
  return folder;
}

export function deleteVaultFolder(folderId: string): boolean {
  const index = readVaultIndex();
  const before = index.folders.length;
  index.folders = index.folders.filter((f) => f.id !== folderId);
  if (index.folders.length === before) return false;
  for (const doc of index.documents) {
    if (doc.folderId === folderId) doc.folderId = "folder_general";
  }
  writeVaultIndex(index);
  return true;
}

// ---------------------------------------------------------------------------
// Text, HTML & XML Safety Utilities
// ---------------------------------------------------------------------------

export function escapeHtml(input: string): string {
  return String(input || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function escapeXml(input: string): string {
  return cleanXmlText(input)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/** Strips active script/event vectors from user-provided rich HTML before storing or rendering. */
export function sanitizeRichHtml(rawHtml: string): string {
  return String(rawHtml || "")
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?>[\s\S]*?<\/style>/gi, "")
    .replace(/<(iframe|object|embed|form|meta|link|base)[\s\S]*?>[\s\S]*?(<\/\1>)?/gi, "")
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/(href|src)\s*=\s*(?:"\s*javascript:[^"]*"|'\s*javascript:[^']*')/gi, '$1="#"');
}

/** Normalizes arbitrary Unicode text into safe WinAnsi characters for pdf-lib StandardFonts. */
export function toWinAnsiSafe(input: string): string {
  const replacements: Record<string, string> = {
    "\u2018": "'",
    "\u2019": "'",
    "\u201C": '"',
    "\u201D": '"',
    "\u2013": "-",
    "\u2014": "--",
    "\u2026": "...",
    "\u2022": "*",
    "\u25CF": "*",
    "\u25E6": "-",
    "\u2192": "->",
    "\u2190": "<-",
    "\u2194": "<->",
    "\u2264": "<=",
    "\u2265": ">=",
    "\u2260": "!=",
    "\u00A0": " ",
    "\u20B9": "Rs.",
    "\u20AC": "EUR ",
    "\u2713": "[x]",
    "\u2714": "[x]",
    "\u2717": "[ ]",
    "\u2605": "*",
    "\u00B7": " - ",
    "\t": "    ",
  };
  let out = String(input || "");
  for (const [k, v] of Object.entries(replacements)) {
    out = out.split(k).join(v);
  }
  // Keep printable ASCII + Latin-1 supplement (WinAnsi supported)
  let safe = "";
  for (let i = 0; i < out.length; i++) {
    const code = out.charCodeAt(i);
    if (code === 10 || code === 13 || (code >= 32 && code <= 126) || (code >= 160 && code <= 255)) {
      safe += out[i];
    } else {
      safe += " ";
    }
  }
  return safe;
}

export function detectFormatFromFilename(fileName: string, mimeType = ""): SupportedDocFormat {
  const ext = path.extname(fileName || "").replace(".", "").toLowerCase();
  if (SUPPORTED_FORMATS.has(ext as SupportedDocFormat)) {
    return ext as SupportedDocFormat;
  }
  const lowerMime = mimeType.toLowerCase();
  if (lowerMime.includes("pdf")) return "pdf";
  if (lowerMime.includes("wordprocessingml")) return "docx";
  if (lowerMime.includes("presentationml")) return "pptx";
  if (lowerMime.includes("spreadsheetml")) return "xlsx";
  if (lowerMime.includes("csv")) return "csv";
  if (lowerMime.includes("html")) return "html";
  if (lowerMime.includes("json")) return "json";
  if (lowerMime.includes("xml")) return "xml";
  if (lowerMime.includes("markdown")) return "md";
  if (lowerMime.includes("rtf")) return "rtf";
  if (lowerMime.includes("opendocument.text")) return "odt";
  if (lowerMime.includes("opendocument.spreadsheet")) return "ods";
  if (lowerMime.includes("opendocument.presentation")) return "odp";
  return "txt";
}

// ---------------------------------------------------------------------------
// 1. REAL DOCUMENT EXTRACTION ENGINE (PDF, DOCX, PPTX, XLSX, ODT/ODS/ODP, etc.)
// ---------------------------------------------------------------------------

export interface ExtractedDocumentContent {
  text: string;
  html?: string;
  pageCount?: number;
  sheets?: Array<{ name: string; rows: string[][] }>;
  slides?: Array<{ slideNumber: number; title: string; text: string; notes?: string }>;
  tables?: StructuredTable[];
}

export async function extractDocumentContent(
  buffer: Buffer,
  format: SupportedDocFormat
): Promise<ExtractedDocumentContent> {
  if (format === "pdf") {
    try {
      const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
      const loadingTask = pdfjs.getDocument({
        data: new Uint8Array(buffer),
        useSystemFonts: true,
      });
      const pdf = await loadingTask.promise;
      const numPages = pdf.numPages;
      const pages: string[] = [];
      for (let i = 1; i <= numPages; i++) {
        const page = await pdf.getPage(i);
        const content = await page.getTextContent();
        const pageText = (content.items as Array<{ str?: string }>)
          .map((item) => item.str || "")
          .join(" ")
          .replace(/\s+/g, " ")
          .trim();
        if (pageText) {
          pages.push(`--- Page ${i} ---\n${pageText}`);
        }
      }
      await loadingTask.destroy();
      return {
        text:
          pages.join("\n\n") ||
          "No selectable text layer was detected in this PDF (it may contain scanned images).",
        pageCount: numPages,
      };
    } catch {
      const pdfDoc = await PDFDocument.load(buffer, { ignoreEncryption: true });
      return {
        text: `PDF document loaded (${pdfDoc.getPageCount()} pages). Text layer extraction was limited for this PDF structure.`,
        pageCount: pdfDoc.getPageCount(),
      };
    }
  }

  if (format === "docx") {
    const [rawRes, htmlRes] = await Promise.all([
      mammoth.extractRawText({ buffer }),
      mammoth.convertToHtml({ buffer }),
    ]);
    return {
      text: rawRes.value.trim(),
      html: sanitizeRichHtml(htmlRes.value),
    };
  }

  if (format === "xlsx") {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buffer as unknown as Parameters<ExcelJS.Xlsx["load"]>[0]);
    const sheets: Array<{ name: string; rows: string[][] }> = [];
    const tables: StructuredTable[] = [];
    const textParts: string[] = [];

    wb.eachSheet((ws) => {
      const rows: string[][] = [];
      ws.eachRow({ includeEmpty: false }, (row) => {
        const vals = (row.values as unknown[]).slice(1).map((cell) => {
          if (cell == null) return "";
          if (typeof cell === "object" && "result" in (cell as Record<string, unknown>)) {
            const obj = cell as { result?: unknown; formula?: string };
            return obj.result != null
              ? String(obj.result)
              : obj.formula
                ? `=${obj.formula}`
                : "";
          }
          if (typeof cell === "object" && "text" in (cell as Record<string, unknown>)) {
            return String((cell as { text?: unknown }).text || "");
          }
          return String(cell);
        });
        rows.push(vals);
      });
      sheets.push({ name: ws.name, rows });
      if (rows.length > 0) {
        tables.push({
          caption: ws.name,
          headers: rows[0],
          rows: rows.slice(1, 200),
        });
      }
      textParts.push(
        `## Sheet: ${ws.name}\n${rows.map((r) => r.join(" | ")).join("\n")}`
      );
    });

    return {
      text: textParts.join("\n\n"),
      sheets,
      tables,
    };
  }

  if (format === "csv") {
    const raw = buffer.toString("utf8").replace(/^\uFEFF/, "");
    const parsed = Papa.parse<string[]>(raw, { skipEmptyLines: true });
    const rows = (parsed.data || []).map((r) => r.map((c) => String(c ?? "")));
    return {
      text: rows.map((r) => r.join(" | ")).join("\n"),
      sheets: [{ name: "Sheet1", rows }],
      tables:
        rows.length > 0
          ? [{ caption: "CSV Data", headers: rows[0], rows: rows.slice(1, 200) }]
          : [],
    };
  }

  if (format === "pptx") {
    const zip = await JSZip.loadAsync(buffer);
    const slideFiles = Object.keys(zip.files)
      .filter((k) => /^ppt\/slides\/slide\d+\.xml$/i.test(k))
      .sort((a, b) => {
        const na = Number(a.match(/slide(\d+)\.xml/i)?.[1] || 0);
        const nb = Number(b.match(/slide(\d+)\.xml/i)?.[1] || 0);
        return na - nb;
      });
    const slides: Array<{ slideNumber: number; title: string; text: string; notes?: string }> = [];
    for (let i = 0; i < slideFiles.length; i++) {
      const xml = await zip.files[slideFiles[i]].async("text");
      const texts = Array.from(xml.matchAll(/<a:t[^>]*>([\s\S]*?)<\/a:t>/g))
        .map((m) => m[1].replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").trim())
        .filter(Boolean);
      const slideNum = i + 1;
      const notesFile = zip.files[`ppt/notesSlides/notesSlide${slideNum}.xml`];
      let notes = "";
      if (notesFile) {
        const nXml = await notesFile.async("text");
        notes = Array.from(nXml.matchAll(/<a:t[^>]*>([\s\S]*?)<\/a:t>/g))
          .map((m) => m[1].trim())
          .filter(Boolean)
          .join(" ");
      }
      slides.push({
        slideNumber: slideNum,
        title: texts[0] || `Slide ${slideNum}`,
        text: texts.join("\n"),
        notes: notes || undefined,
      });
    }
    return {
      text: slides
        .map((s) => `Slide ${s.slideNumber}: ${s.title}\n${s.text}${s.notes ? `\nNotes: ${s.notes}` : ""}`)
        .join("\n\n"),
      slides,
      pageCount: slides.length,
    };
  }

  if (format === "odt" || format === "ods" || format === "odp") {
    try {
      const zip = await JSZip.loadAsync(buffer);
      const contentFile = zip.files["content.xml"];
      if (contentFile) {
        const xml = await contentFile.async("text");
        const stripped = xml
          .replace(/<\/(text:p|text:h|table:table-row|draw:page)>/g, "\n")
          .replace(/<[^>]+>/g, " ")
          .replace(/&amp;/g, "&")
          .replace(/&lt;/g, "<")
          .replace(/&gt;/g, ">")
          .replace(/[ \t]+/g, " ")
          .replace(/\n{3,}/g, "\n\n")
          .trim();
        return { text: stripped };
      }
    } catch {
      // Fallback below
    }
  }

  if (format === "rtf") {
    const raw = buffer.toString("utf8");
    const plain = raw
      .replace(/\\par[d]?/g, "\n")
      .replace(/\\tab/g, "\t")
      .replace(/\\'[0-9a-fA-F]{2}/g, "")
      .replace(/\\[a-z]+-?\d* ?/g, "")
      .replace(/[{}]/g, "")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
    return { text: plain };
  }

  if (format === "html") {
    const raw = buffer.toString("utf8");
    const cleanHtml = sanitizeRichHtml(raw);
    const plain = cleanHtml
      .replace(/<\/(p|div|h1|h2|h3|h4|li|tr|br)>/gi, "\n")
      .replace(/<[^>]+>/g, " ")
      .replace(/&nbsp;/g, " ")
      .replace(/&amp;/g, "&")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/[ \t]+/g, " ")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
    return { text: plain, html: cleanHtml };
  }

  // TXT, MD, JSON, XML
  return { text: buffer.toString("utf8") };
}

// ---------------------------------------------------------------------------
// 2. REAL PDF BUILDER (pdf-lib) — Professional Typography, Tables, TOC, Watermarks
// ---------------------------------------------------------------------------

export async function buildPdfFromStructuredSpec(
  spec: StructuredDocumentSpec,
  embeddedImages?: Array<{ label?: string; bytes: Uint8Array; mimeType: string }>
): Promise<Buffer> {
  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle(toWinAnsiSafe(spec.title || "Metis Document"));
  pdfDoc.setAuthor(toWinAnsiSafe(spec.author || "Metis Document Studio"));
  pdfDoc.setCreator("Metis Document Studio");
  pdfDoc.setCreationDate(new Date());

  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const fontMono = await pdfDoc.embedFont(StandardFonts.Courier);

  const pageWidth = 595.28; // A4
  const pageHeight = 841.89;
  const margin = Math.max(36, Math.min(72, spec.marginPt || 52));
  const contentWidth = pageWidth - margin * 2;
  const bodySize = Math.max(9.5, Math.min(13, spec.fontSize || 10.5));
  const lineGap = bodySize * (spec.lineSpacing || 1.45);

  const royalBlue = rgb(0.114, 0.306, 0.847); // #1D4ED8
  const cyanAccent = rgb(0.024, 0.569, 0.698); // #0891B2
  const darkInk = rgb(0.09, 0.11, 0.16);
  const mutedInk = rgb(0.38, 0.43, 0.52);
  const lightBorder = rgb(0.84, 0.88, 0.94);
  const softFill = rgb(0.95, 0.97, 1.0);
  const codeBg = rgb(0.94, 0.95, 0.97);

  const wrapText = (
    text: string,
    font: typeof fontRegular,
    size: number,
    maxWidth: number
  ): string[] => {
    const safe = toWinAnsiSafe(text);
    const out: string[] = [];
    for (const para of safe.split(/\r?\n/)) {
      if (!para.trim()) {
        out.push("");
        continue;
      }
      const words = para.split(/\s+/);
      let line = "";
      for (const word of words) {
        const candidate = line ? `${line} ${word}` : word;
        if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
          line = candidate;
        } else {
          if (line) out.push(line);
          if (font.widthOfTextAtSize(word, size) > maxWidth) {
            let chunk = "";
            for (const ch of word) {
              if (font.widthOfTextAtSize(chunk + ch, size) > maxWidth) {
                out.push(chunk);
                chunk = ch;
              } else {
                chunk += ch;
              }
            }
            line = chunk;
          } else {
            line = word;
          }
        }
      }
      if (line) out.push(line);
    }
    return out;
  };

  // Optional Cover Page
  const shouldDrawCover =
    spec.includeCoverPage !== false && (spec.sections.length >= 3 || Boolean(spec.includeCoverPage));
  if (shouldDrawCover) {
    const cover = pdfDoc.addPage([pageWidth, pageHeight]);
    cover.drawRectangle({
      x: 0,
      y: pageHeight - 16,
      width: pageWidth,
      height: 16,
      color: royalBlue,
    });
    cover.drawRectangle({
      x: 0,
      y: pageHeight - 20,
      width: pageWidth * 0.45,
      height: 4,
      color: cyanAccent,
    });

    cover.drawText(toWinAnsiSafe((spec.style || "PROFESSIONAL DOCUMENT").toUpperCase()), {
      x: margin,
      y: pageHeight - 150,
      size: 10,
      font: fontBold,
      color: cyanAccent,
    });

    let titleY = pageHeight - 195;
    const titleLines = wrapText(spec.title || "Untitled Document", fontBold, 28, contentWidth);
    for (const line of titleLines.slice(0, 4)) {
      cover.drawText(line, {
        x: margin,
        y: titleY,
        size: 28,
        font: fontBold,
        color: darkInk,
      });
      titleY -= 36;
    }

    if (spec.subtitle) {
      titleY -= 8;
      const subLines = wrapText(spec.subtitle, fontRegular, 14, contentWidth);
      for (const line of subLines.slice(0, 4)) {
        cover.drawText(line, {
          x: margin,
          y: titleY,
          size: 14,
          font: fontRegular,
          color: mutedInk,
        });
        titleY -= 20;
      }
    }

    cover.drawLine({
      start: { x: margin, y: titleY - 16 },
      end: { x: margin + 120, y: titleY - 16 },
      thickness: 2.5,
      color: royalBlue,
    });

    if (spec.summary) {
      let sumY = titleY - 48;
      const sumLines = wrapText(spec.summary, fontRegular, 11, contentWidth);
      for (const line of sumLines.slice(0, 8)) {
        cover.drawText(line, {
          x: margin,
          y: sumY,
          size: 11,
          font: fontRegular,
          color: darkInk,
        });
        sumY -= 17;
      }
    }

    cover.drawLine({
      start: { x: margin, y: 120 },
      end: { x: pageWidth - margin, y: 120 },
      thickness: 0.75,
      color: lightBorder,
    });
    cover.drawText(
      toWinAnsiSafe(`Prepared by: ${spec.author || "Metis Document Studio"}`),
      { x: margin, y: 96, size: 10, font: fontBold, color: darkInk }
    );
    cover.drawText(
      toWinAnsiSafe(`Date: ${spec.date || new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" })}`),
      { x: margin, y: 78, size: 9.5, font: fontRegular, color: mutedInk }
    );
  }

  // Optional Table of Contents page (populated with real section page numbers after rendering)
  let tocPage: ReturnType<PDFDocument["addPage"]> | null = null;
  if (spec.includeToc && spec.sections.length >= 2) {
    tocPage = pdfDoc.addPage([pageWidth, pageHeight]);
  }

  let currentPage = pdfDoc.addPage([pageWidth, pageHeight]);
  let cursorY = pageHeight - margin - 18;
  const bottomLimit = margin + 32;

  const ensureSpace = (neededHeight: number) => {
    if (cursorY - neededHeight < bottomLimit) {
      currentPage = pdfDoc.addPage([pageWidth, pageHeight]);
      cursorY = pageHeight - margin - 18;
    }
  };

  // Document inline header when no cover page
  if (!shouldDrawCover) {
    const titleLines = wrapText(spec.title || "Untitled Document", fontBold, 20, contentWidth);
    for (const line of titleLines) {
      ensureSpace(26);
      currentPage.drawText(line, {
        x: margin,
        y: cursorY,
        size: 20,
        font: fontBold,
        color: darkInk,
      });
      cursorY -= 25;
    }
    if (spec.subtitle) {
      for (const line of wrapText(spec.subtitle, fontRegular, 11.5, contentWidth)) {
        ensureSpace(17);
        currentPage.drawText(line, {
          x: margin,
          y: cursorY,
          size: 11.5,
          font: fontRegular,
          color: mutedInk,
        });
        cursorY -= 16;
      }
    }
    currentPage.drawLine({
      start: { x: margin, y: cursorY - 4 },
      end: { x: pageWidth - margin, y: cursorY - 4 },
      thickness: 1.5,
      color: royalBlue,
    });
    cursorY -= 22;
  }

  const tocEntries: Array<{ heading: string; pageNumber: number }> = [];

  for (const section of spec.sections) {
    const level = section.level || 1;
    const hSize = level === 1 ? 15 : level === 2 ? 12.5 : 11;
    const headingLines = wrapText(section.heading || "Section", fontBold, hSize, contentWidth);
    ensureSpace(headingLines.length * (hSize + 5) + 28);

    tocEntries.push({
      heading: section.heading || "Section",
      pageNumber: pdfDoc.getPageCount(),
    });

    cursorY -= level === 1 ? 8 : 4;
    for (const line of headingLines) {
      currentPage.drawText(line, {
        x: margin,
        y: cursorY,
        size: hSize,
        font: fontBold,
        color: level === 1 ? royalBlue : darkInk,
      });
      cursorY -= hSize + 4;
    }
    if (level === 1) {
      currentPage.drawLine({
        start: { x: margin, y: cursorY + 2 },
        end: { x: margin + 96, y: cursorY + 2 },
        thickness: 1,
        color: lightBorder,
      });
      cursorY -= 8;
    }

    // Paragraphs
    for (const para of section.paragraphs || []) {
      const lines = wrapText(para, fontRegular, bodySize, contentWidth);
      for (const line of lines) {
        ensureSpace(lineGap + 2);
        if (line) {
          currentPage.drawText(line, {
            x: margin,
            y: cursorY,
            size: bodySize,
            font: fontRegular,
            color: darkInk,
          });
        }
        cursorY -= lineGap;
      }
      cursorY -= 5;
    }

    // Bullets
    for (const bullet of section.bullets || []) {
      const lines = wrapText(bullet, fontRegular, bodySize, contentWidth - 18);
      lines.forEach((line, idx) => {
        ensureSpace(lineGap + 2);
        if (idx === 0) {
          currentPage.drawText("*", {
            x: margin + 5,
            y: cursorY,
            size: bodySize,
            font: fontBold,
            color: cyanAccent,
          });
        }
        currentPage.drawText(line, {
          x: margin + 16,
          y: cursorY,
          size: bodySize,
          font: fontRegular,
          color: darkInk,
        });
        cursorY -= lineGap;
      });
      cursorY -= 2;
    }

    // Diagram flow steps
    if (section.diagramSteps && section.diagramSteps.length > 0) {
      ensureSpace(58);
      const steps = section.diagramSteps.slice(0, 6);
      const boxGap = 10;
      const boxW = (contentWidth - boxGap * (steps.length - 1)) / steps.length;
      const boxH = 44;
      steps.forEach((step, idx) => {
        const bx = margin + idx * (boxW + boxGap);
        currentPage.drawRectangle({
          x: bx,
          y: cursorY - boxH,
          width: boxW,
          height: boxH,
          color: softFill,
          borderColor: royalBlue,
          borderWidth: 0.8,
        });
        const stepLines = wrapText(step, fontBold, 8, boxW - 8).slice(0, 3);
        let sy = cursorY - 14;
        for (const sl of stepLines) {
          currentPage.drawText(sl, {
            x: bx + 4,
            y: sy,
            size: 8,
            font: fontBold,
            color: darkInk,
          });
          sy -= 10;
        }
        if (idx < steps.length - 1) {
          currentPage.drawText("->", {
            x: bx + boxW + 1,
            y: cursorY - boxH / 2 - 3,
            size: 8,
            font: fontBold,
            color: cyanAccent,
          });
        }
      });
      cursorY -= boxH + 14;
    }

    // Callout box
    if (section.callout) {
      const cLines = wrapText(section.callout, fontRegular, bodySize - 0.5, contentWidth - 24);
      const boxH = cLines.length * (lineGap - 1) + 18;
      ensureSpace(boxH + 10);
      currentPage.drawRectangle({
        x: margin,
        y: cursorY - boxH + 8,
        width: contentWidth,
        height: boxH,
        color: softFill,
        borderColor: lightBorder,
        borderWidth: 0.75,
      });
      let cy = cursorY - 6;
      for (const cl of cLines) {
        currentPage.drawText(cl, {
          x: margin + 12,
          y: cy,
          size: bodySize - 0.5,
          font: fontRegular,
          color: darkInk,
        });
        cy -= lineGap - 1;
      }
      cursorY -= boxH + 8;
    }

    // Code block
    if (section.codeBlock?.code) {
      const codeLines = wrapText(section.codeBlock.code, fontMono, 8.5, contentWidth - 20);
      const chunkSize = 35;
      for (let start = 0; start < codeLines.length; start += chunkSize) {
        const slice = codeLines.slice(start, start + chunkSize);
        const boxH = slice.length * 11.5 + 18;
        ensureSpace(boxH + 8);
        currentPage.drawRectangle({
          x: margin,
          y: cursorY - boxH + 8,
          width: contentWidth,
          height: boxH,
          color: codeBg,
          borderColor: lightBorder,
          borderWidth: 0.6,
        });
        let cy = cursorY - 6;
        for (const cl of slice) {
          currentPage.drawText(cl, {
            x: margin + 10,
            y: cy,
            size: 8.5,
            font: fontMono,
            color: darkInk,
          });
          cy -= 11.5;
        }
        cursorY -= boxH + 6;
      }
    }

    // Table
    if (section.table && section.table.headers.length > 0) {
      const cols = Math.min(section.table.headers.length, 7);
      const colW = contentWidth / cols;
      const cellSize = 8.5;

      const drawRow = (cells: string[], isHeader: boolean, altRow: boolean) => {
        const wrappedCols = cells.slice(0, cols).map((c) =>
          wrapText(String(c ?? ""), isHeader ? fontBold : fontRegular, cellSize, colW - 10).slice(0, 4)
        );
        const maxLines = Math.max(1, ...wrappedCols.map((w) => w.length));
        const rowH = maxLines * 11.5 + 10;
        ensureSpace(rowH + 4);

        currentPage.drawRectangle({
          x: margin,
          y: cursorY - rowH,
          width: contentWidth,
          height: rowH,
          color: isHeader ? royalBlue : altRow ? softFill : rgb(1, 1, 1),
          borderColor: lightBorder,
          borderWidth: 0.6,
        });

        wrappedCols.forEach((lines, cIdx) => {
          const cx = margin + cIdx * colW;
          if (cIdx > 0) {
            currentPage.drawLine({
              start: { x: cx, y: cursorY },
              end: { x: cx, y: cursorY - rowH },
              thickness: 0.5,
              color: lightBorder,
            });
          }
          let ty = cursorY - 12;
          for (const ln of lines) {
            currentPage.drawText(ln, {
              x: cx + 5,
              y: ty,
              size: cellSize,
              font: isHeader ? fontBold : fontRegular,
              color: isHeader ? rgb(1, 1, 1) : darkInk,
            });
            ty -= 11.5;
          }
        });
        cursorY -= rowH;
      };

      if (section.table.caption) {
        ensureSpace(18);
        currentPage.drawText(toWinAnsiSafe(section.table.caption), {
          x: margin,
          y: cursorY,
          size: 9.5,
          font: fontBold,
          color: mutedInk,
        });
        cursorY -= 14;
      }
      drawRow(section.table.headers, true, false);
      (section.table.rows || []).slice(0, 60).forEach((row, idx) => {
        drawRow(row, false, idx % 2 === 1);
      });
      cursorY -= 12;
    }
  }

  // Optional embedded images
  if (embeddedImages && embeddedImages.length > 0) {
    for (const img of embeddedImages.slice(0, 8)) {
      try {
        const embedded = img.mimeType.includes("png")
          ? await pdfDoc.embedPng(img.bytes)
          : await pdfDoc.embedJpg(img.bytes);
        const dims = embedded.scaleToFit(contentWidth, 240);
        ensureSpace(dims.height + 28);
        if (img.label) {
          currentPage.drawText(toWinAnsiSafe(img.label), {
            x: margin,
            y: cursorY,
            size: 9,
            font: fontBold,
            color: mutedInk,
          });
          cursorY -= 14;
        }
        currentPage.drawImage(embedded, {
          x: margin,
          y: cursorY - dims.height,
          width: dims.width,
          height: dims.height,
        });
        cursorY -= dims.height + 16;
      } catch {
        // Skip unsupported raster format cleanly
      }
    }
  }

  // Populate TOC page if enabled
  if (tocPage) {
    tocPage.drawText("Table of Contents", {
      x: margin,
      y: pageHeight - margin - 20,
      size: 20,
      font: fontBold,
      color: royalBlue,
    });
    tocPage.drawLine({
      start: { x: margin, y: pageHeight - margin - 30 },
      end: { x: pageWidth - margin, y: pageHeight - margin - 30 },
      thickness: 1.2,
      color: lightBorder,
    });
    let ty = pageHeight - margin - 58;
    for (const entry of tocEntries.slice(0, 32)) {
      const label = toWinAnsiSafe(entry.heading).slice(0, 72);
      const pgStr = String(entry.pageNumber);
      tocPage.drawText(label, {
        x: margin,
        y: ty,
        size: 11,
        font: fontRegular,
        color: darkInk,
      });
      tocPage.drawText(pgStr, {
        x: pageWidth - margin - fontBold.widthOfTextAtSize(pgStr, 11),
        y: ty,
        size: 11,
        font: fontBold,
        color: royalBlue,
      });
      ty -= 20;
      if (ty < margin + 30) break;
    }
  }

  // Apply headers, footers, page numbers, and optional watermark to all pages
  const allPages = pdfDoc.getPages();
  const totalPages = allPages.length;
  const headerStr = toWinAnsiSafe(spec.headerText || spec.title || "Metis Document Studio").slice(0, 75);
  const footerStr = toWinAnsiSafe(spec.footerText || "Created with Metis Document Studio").slice(0, 75);

  allPages.forEach((page, idx) => {
    const isCover = shouldDrawCover && idx === 0;
    if (!isCover) {
      page.drawText(headerStr, {
        x: margin,
        y: pageHeight - 30,
        size: 8,
        font: fontRegular,
        color: mutedInk,
      });
      page.drawLine({
        start: { x: margin, y: pageHeight - 36 },
        end: { x: pageWidth - margin, y: pageHeight - 36 },
        thickness: 0.4,
        color: lightBorder,
      });
      page.drawLine({
        start: { x: margin, y: 36 },
        end: { x: pageWidth - margin, y: 36 },
        thickness: 0.4,
        color: lightBorder,
      });
      page.drawText(footerStr, {
        x: margin,
        y: 22,
        size: 8,
        font: fontRegular,
        color: mutedInk,
      });
      if (spec.includePageNumbers !== false) {
        const pLabel = `Page ${idx + 1} of ${totalPages}`;
        page.drawText(pLabel, {
          x: pageWidth - margin - fontRegular.widthOfTextAtSize(pLabel, 8),
          y: 22,
          size: 8,
          font: fontRegular,
          color: mutedInk,
        });
      }
    }

    if (spec.watermark?.trim()) {
      const wm = toWinAnsiSafe(spec.watermark.trim()).slice(0, 40);
      page.drawText(wm, {
        x: pageWidth * 0.18,
        y: pageHeight * 0.42,
        size: 46,
        font: fontBold,
        color: rgb(0.75, 0.8, 0.88),
        opacity: 0.25,
        rotate: degrees(38),
      });
    }
  });

  // Ensure standard cross-reference table (useObjectStreams: false) for maximum compatibility
  // across Adobe Reader, Apple Preview, Chrome, Android, iOS, and mobile viewers.
  const pdfBytes = await pdfDoc.save({ useObjectStreams: false });
  return Buffer.from(pdfBytes);
}

// ---------------------------------------------------------------------------
// 3. REAL MICROSOFT WORD (.DOCX) BUILDER (docx)
// ---------------------------------------------------------------------------

export async function buildDocxFromStructuredSpec(
  spec: StructuredDocumentSpec,
  embeddedImages?: Array<{ label?: string; bytes: Uint8Array; mimeType: string }>
): Promise<Buffer> {
  const children: Array<Paragraph | Table | TableOfContents> = [];

  const safeSections: StructuredSection[] =
    Array.isArray(spec.sections) && spec.sections.length > 0
      ? spec.sections
      : [
          {
            heading: cleanXmlText(spec.title || "Document Overview"),
            level: 1,
            paragraphs: [cleanXmlText(spec.summary || "Document content generated by Metis Document Studio.")],
          },
        ];

  if (spec.includeCoverPage !== false && safeSections.length >= 2) {
    children.push(
      new Paragraph({
        spacing: { before: 1400, after: 200 },
        children: [
          new TextRun({
            text: cleanXmlText((spec.style || "PROFESSIONAL DOCUMENT").toUpperCase()),
            bold: true,
            size: 20,
            color: "0891B2",
          }),
        ],
      }),
      new Paragraph({
        spacing: { after: 240 },
        children: [
          new TextRun({
            text: cleanXmlText(spec.title || "Untitled Document"),
            bold: true,
            size: 56,
            color: "1D4ED8",
          }),
        ],
      })
    );
    if (spec.subtitle) {
      children.push(
        new Paragraph({
          spacing: { after: 300 },
          children: [
            new TextRun({
              text: cleanXmlText(spec.subtitle),
              size: 28,
              color: "475569",
            }),
          ],
        })
      );
    }
    if (spec.summary) {
      children.push(
        new Paragraph({
          spacing: { after: 480 },
          children: [
            new TextRun({
              text: cleanXmlText(spec.summary),
              size: 22,
              color: "1E293B",
            }),
          ],
        })
      );
    }
    children.push(
      new Paragraph({
        spacing: { before: 1200 },
        children: [
          new TextRun({
            text: cleanXmlText(`Prepared by: ${spec.author || "Metis Document Studio"}`),
            bold: true,
            size: 22,
          }),
        ],
      }),
      new Paragraph({
        children: [
          new TextRun({
            text: cleanXmlText(
              `Date: ${spec.date || new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" })}`
            ),
            size: 20,
            color: "64748B",
          }),
          new PageBreak(),
        ],
      })
    );
  } else {
    children.push(
      new Paragraph({
        heading: HeadingLevel.TITLE,
        spacing: { after: 160 },
        children: [
          new TextRun({
            text: cleanXmlText(spec.title || "Untitled Document"),
            bold: true,
            color: "1D4ED8",
            size: 40,
          }),
        ],
      })
    );
    if (spec.subtitle) {
      children.push(
        new Paragraph({
          spacing: { after: 220 },
          children: [new TextRun({ text: cleanXmlText(spec.subtitle), color: "64748B", size: 24 })],
        })
      );
    }
  }

  if (spec.includeToc && safeSections.length >= 2) {
    children.push(
      new Paragraph({
        heading: HeadingLevel.HEADING_1,
        spacing: { after: 160 },
        children: [new TextRun({ text: "Table of Contents", bold: true, color: "1D4ED8" })],
      }),
      ...safeSections.map(
        (sec, idx) =>
          new Paragraph({
            spacing: { after: 80 },
            indent: { left: sec.level === 2 ? 360 : sec.level === 3 ? 720 : 0 },
            children: [
              new TextRun({
                text: `${idx + 1}. ${cleanXmlText(sec.heading || `Section ${idx + 1}`)}`,
                size: 22,
                color: sec.level === 1 || !sec.level ? "0F172A" : "475569",
                bold: sec.level === 1 || !sec.level,
              }),
            ],
          })
      ),
      new Paragraph({ children: [new PageBreak()] })
    );
  }

  for (const section of safeSections) {
    const headingLevel =
      section.level === 2
        ? HeadingLevel.HEADING_2
        : section.level === 3
          ? HeadingLevel.HEADING_3
          : HeadingLevel.HEADING_1;

    children.push(
      new Paragraph({
        heading: headingLevel,
        spacing: { before: 280, after: 120 },
        children: [
          new TextRun({
            text: cleanXmlText(section.heading || "Section"),
            bold: true,
            color: section.level === 1 || !section.level ? "1D4ED8" : "0F172A",
          }),
        ],
      })
    );

    for (const para of section.paragraphs || []) {
      const cleanPara = cleanXmlText(para);
      if (!cleanPara.trim()) continue;
      children.push(
        new Paragraph({
          spacing: { after: 140, line: Math.round((spec.lineSpacing || 1.35) * 240) },
          children: [
            new TextRun({
              text: cleanPara,
              size: Math.round((spec.fontSize || 11) * 2),
            }),
          ],
        })
      );
    }

    for (const bullet of section.bullets || []) {
      const cleanBullet = cleanXmlText(bullet);
      if (!cleanBullet.trim()) continue;
      children.push(
        new Paragraph({
          bullet: { level: 0 },
          spacing: { after: 80 },
          children: [new TextRun({ text: cleanBullet, size: Math.round((spec.fontSize || 11) * 2) })],
        })
      );
    }

    if (section.diagramSteps && section.diagramSteps.length > 0) {
      children.push(
        new Paragraph({
          spacing: { before: 120, after: 140 },
          shading: { type: ShadingType.CLEAR, fill: "EFF6FF" },
          children: [
            new TextRun({
              text: `Process Flow: ${section.diagramSteps.map((s) => cleanXmlText(s)).join("  →  ")}`,
              bold: true,
              color: "1D4ED8",
              size: 20,
            }),
          ],
        })
      );
    }

    if (section.callout) {
      children.push(
        new Paragraph({
          spacing: { before: 120, after: 140 },
          shading: { type: ShadingType.CLEAR, fill: "F0F9FF" },
          children: [
            new TextRun({
              text: cleanXmlText(section.callout),
              italics: true,
              color: "0F172A",
              size: 21,
            }),
          ],
        })
      );
    }

    if (section.codeBlock?.code) {
      for (const line of cleanXmlText(section.codeBlock.code).split(/\r?\n/)) {
        children.push(
          new Paragraph({
            spacing: { after: 20 },
            shading: { type: ShadingType.CLEAR, fill: "F1F5F9" },
            children: [
              new TextRun({
                text: line || " ",
                font: "Courier New",
                size: 18,
                color: "0F172A",
              }),
            ],
          })
        );
      }
      children.push(new Paragraph({ spacing: { after: 100 }, children: [] }));
    }

    if (section.table && Array.isArray(section.table.headers) && section.table.headers.length > 0) {
      const cleanHeaders = section.table.headers.map((h) => cleanXmlText(h || "Column"));
      const headerRow = new TableRow({
        tableHeader: true,
        children: cleanHeaders.map(
          (h) =>
            new TableCell({
              shading: { type: ShadingType.CLEAR, fill: "1D4ED8" },
              children: [
                new Paragraph({
                  children: [
                    new TextRun({ text: h, bold: true, color: "FFFFFF", size: 20 }),
                  ],
                }),
              ],
            })
        ),
      });

      const dataRows = (section.table.rows || []).map(
        (r, rowIdx) =>
          new TableRow({
            children: cleanHeaders.map((_, colIdx) => {
              const cellText = cleanXmlText(Array.isArray(r) ? r[colIdx] ?? "" : "");
              return new TableCell({
                shading:
                  rowIdx % 2 === 1
                    ? { type: ShadingType.CLEAR, fill: "F8FAFC" }
                    : undefined,
                children: [
                  new Paragraph({
                    children: [new TextRun({ text: cellText, size: 19 })],
                  }),
                ],
              });
            }),
          })
      );

      children.push(
        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          borders: {
            top: { style: BorderStyle.SINGLE, size: 4, color: "CBD5E1" },
            bottom: { style: BorderStyle.SINGLE, size: 4, color: "CBD5E1" },
            left: { style: BorderStyle.SINGLE, size: 4, color: "CBD5E1" },
            right: { style: BorderStyle.SINGLE, size: 4, color: "CBD5E1" },
            insideHorizontal: { style: BorderStyle.SINGLE, size: 2, color: "E2E8F0" },
            insideVertical: { style: BorderStyle.SINGLE, size: 2, color: "E2E8F0" },
          },
          rows: [headerRow, ...dataRows],
        }),
        new Paragraph({ spacing: { after: 140 }, children: [] })
      );
    }
  }

  if (embeddedImages && embeddedImages.length > 0) {
    for (const img of embeddedImages.slice(0, 6)) {
      try {
        const bytes = img.bytes;
        if (!bytes || bytes.length < 16) continue;
        const isPng =
          bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
        const isJpg = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
        if (!isPng && !isJpg) continue;
        const imgType = isPng ? "png" : "jpg";
        if (img.label) {
          children.push(
            new Paragraph({
              spacing: { before: 140, after: 60 },
              children: [new TextRun({ text: cleanXmlText(img.label), bold: true, size: 20 })],
            })
          );
        }
        children.push(
          new Paragraph({
            spacing: { after: 180 },
            children: [
              new ImageRun({
                data: bytes,
                transformation: { width: 440, height: 260 },
                type: imgType,
              }),
            ],
          })
        );
      } catch {
        // Skip incompatible image
      }
    }
  }

  const doc = new Document({
    creator: cleanXmlText(spec.author || "Metis Document Studio"),
    title: cleanXmlText(spec.title || "Metis Document"),
    features: { updateFields: true },
    sections: [
      {
        headers: {
          default: new Header({
            children: [
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                children: [
                  new TextRun({
                    text: cleanXmlText(spec.headerText || spec.title || "Metis Document Studio"),
                    color: "64748B",
                    size: 18,
                  }),
                ],
              }),
            ],
          }),
        },
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({
                    text: cleanXmlText(`${spec.footerText || "Metis Document Studio"}  |  Page `),
                    color: "64748B",
                    size: 18,
                  }),
                  new TextRun({ children: [PageNumber.CURRENT], color: "1D4ED8", size: 18 }),
                  new TextRun({ text: " of ", color: "64748B", size: 18 }),
                  new TextRun({ children: [PageNumber.TOTAL_PAGES], color: "1D4ED8", size: 18 }),
                ],
              }),
            ],
          }),
        },
        children,
      },
    ],
  });

  return Buffer.from(await Packer.toBuffer(doc));
}

// ---------------------------------------------------------------------------
// 4. REAL POWERPOINT (.PPTX) BUILDER (pptxgenjs)
// ---------------------------------------------------------------------------

const PPTX_THEMES: Record<
  string,
  { bg: string; coverBg: string; primary: string; accent: string; text: string; muted: string; surface: string }
> = {
  "Royal Blue": {
    bg: "FFFFFF",
    coverBg: "0F2557",
    primary: "1D4ED8",
    accent: "06B6D4",
    text: "0F172A",
    muted: "475569",
    surface: "EFF6FF",
  },
  "Dark Tech": {
    bg: "0B1120",
    coverBg: "090E1A",
    primary: "38BDF8",
    accent: "22D3EE",
    text: "F8FAFC",
    muted: "94A3B8",
    surface: "1E293B",
  },
  "Corporate Slate": {
    bg: "F8FAFC",
    coverBg: "1E293B",
    primary: "1E40AF",
    accent: "0284C7",
    text: "0F172A",
    muted: "475569",
    surface: "E2E8F0",
  },
  "Emerald Research": {
    bg: "FFFFFF",
    coverBg: "064E3B",
    primary: "047857",
    accent: "0891B2",
    text: "0F172A",
    muted: "475569",
    surface: "ECFDF5",
  },
  "Minimalist": {
    bg: "FFFFFF",
    coverBg: "111827",
    primary: "111827",
    accent: "1D4ED8",
    text: "111827",
    muted: "6B7280",
    surface: "F3F4F6",
  },
};

export async function buildPptxFromDeckSpec(
  deck: PresentationDeckSpec,
  embeddedImages?: Array<{ slideIndex?: number; dataUri: string; label?: string }>
): Promise<Buffer> {
  const requireCjs = createRequire(import.meta.url);
  const loadedPptx = requireCjs("pptxgenjs") as
    | typeof PptxGenJSType
    | { default?: typeof PptxGenJSType };
  const PptxConstructor =
    (loadedPptx as { default?: typeof PptxGenJSType }).default ||
    (loadedPptx as typeof PptxGenJSType);
  const pptx = new PptxConstructor();
  pptx.layout = "LAYOUT_WIDE";
  pptx.author = "Metis Document Studio";
  pptx.company = "Metis AI";
  pptx.subject = cleanXmlText(deck.topic || deck.subtitle || deck.title || "Presentation");
  pptx.title = cleanXmlText(deck.title || "Metis Presentation");

  const rawTheme = PPTX_THEMES[deck.colorScheme || "Royal Blue"] || PPTX_THEMES["Royal Blue"];
  const theme = {
    bg: cleanHexColor(rawTheme.bg, "FFFFFF"),
    coverBg: cleanHexColor(rawTheme.coverBg, "0F2557"),
    primary: cleanHexColor(rawTheme.primary, "1D4ED8"),
    accent: cleanHexColor(rawTheme.accent, "06B6D4"),
    text: cleanHexColor(rawTheme.text, "0F172A"),
    muted: cleanHexColor(rawTheme.muted, "475569"),
    surface: cleanHexColor(rawTheme.surface, "EFF6FF"),
  };

  const slides: PresentationSlideSpec[] =
    Array.isArray(deck.slides) && deck.slides.length > 0
      ? deck.slides
      : [
          {
            slideNumber: 1,
            title: cleanXmlText(deck.title || "Presentation"),
            subtitle: cleanXmlText(deck.subtitle || "Generated by Metis Document Studio"),
            layout: "title",
          },
        ];

  const deckTitleClean = cleanXmlText(deck.title || "Metis Presentation");

  for (let i = 0; i < slides.length; i++) {
    const s = slides[i];
    const slide = pptx.addSlide();
    const isCover = i === 0 || s.layout === "title";
    const isConclusion = s.layout === "conclusion";
    const slideTitle = cleanXmlText(s.title || deckTitleClean || `Slide ${i + 1}`);
    const slideSubtitle = cleanXmlText(s.subtitle || (isCover ? deck.subtitle || "" : ""));
    const cleanBullets = (Array.isArray(s.bullets) ? s.bullets : [])
      .map((b) => cleanXmlText(b))
      .filter((b) => b.trim().length > 0);

    if (isCover || isConclusion) {
      slide.background = { color: theme.coverBg };
      slide.addShape(pptx.ShapeType.rect, {
        x: 0,
        y: 0,
        w: 0.22,
        h: 7.5,
        fill: { color: theme.accent },
        line: { type: "none" },
      });
      slide.addText(cleanXmlText((deck.style || "PRESENTATION").toUpperCase()), {
        x: 0.9,
        y: 1.4,
        w: 11,
        h: 0.4,
        fontSize: 12,
        bold: true,
        color: theme.accent,
        fontFace: "Calibri",
      });
      slide.addText(slideTitle, {
        x: 0.9,
        y: 2.0,
        w: 11.4,
        h: 1.8,
        fontSize: 36,
        bold: true,
        color: "FFFFFF",
        fontFace: "Calibri",
      });
      if (slideSubtitle) {
        slide.addText(slideSubtitle, {
          x: 0.9,
          y: 3.95,
          w: 10.5,
          h: 1.0,
          fontSize: 18,
          color: "CBD5E1",
          fontFace: "Calibri",
        });
      }
      if (isConclusion && cleanBullets.length > 0) {
        slide.addText(
          cleanBullets.slice(0, 6).map((b) => ({
            text: b,
            options: { bullet: true, breakLine: true },
          })),
          {
            x: 0.9,
            y: 4.5,
            w: 11,
            h: 2.0,
            fontSize: 16,
            color: "E2E8F0",
            fontFace: "Calibri",
          }
        );
      }
      slide.addText(
        cleanXmlText(`Metis Document Studio  ·  ${deck.audience || "Executive Deck"}`),
        {
          x: 0.9,
          y: 6.75,
          w: 10,
          h: 0.35,
          fontSize: 11,
          color: "94A3B8",
          fontFace: "Calibri",
        }
      );
    } else {
      slide.background = { color: theme.bg };
      // Top accent bar (valid no-border fill)
      slide.addShape(pptx.ShapeType.rect, {
        x: 0,
        y: 0,
        w: 13.33,
        h: 0.1,
        fill: { color: theme.primary },
        line: { type: "none" },
      });
      slide.addText(slideTitle, {
        x: 0.7,
        y: 0.38,
        w: 11.5,
        h: 0.68,
        fontSize: 25,
        bold: true,
        color: theme.primary,
        fontFace: "Calibri",
      });
      if (slideSubtitle) {
        slide.addText(slideSubtitle, {
          x: 0.7,
          y: 1.06,
          w: 11.5,
          h: 0.4,
          fontSize: 13,
          color: theme.muted,
          fontFace: "Calibri",
        });
      }

      const contentY = slideSubtitle ? 1.58 : 1.28;

      // Validate chart pairs strictly so we never emit broken OOXML chart XML
      const validChartPairs: Array<{ label: string; value: number }> = [];
      if (s.layout === "chart" && s.chart && Array.isArray(s.chart.labels) && Array.isArray(s.chart.values)) {
        const count = Math.min(s.chart.labels.length, s.chart.values.length, 8);
        for (let ci = 0; ci < count; ci++) {
          const lbl = cleanXmlText(s.chart.labels[ci]).trim();
          const num = Number(s.chart.values[ci]);
          if (lbl && Number.isFinite(num)) {
            validChartPairs.push({ label: lbl, value: num });
          }
        }
      }

      if (s.layout === "chart" && validChartPairs.length >= 2) {
        const chartType =
          s.chart?.type === "pie"
            ? pptx.ChartType.pie
            : s.chart?.type === "line"
              ? pptx.ChartType.line
              : pptx.ChartType.bar;
        const chartTitle = cleanXmlText(s.chart?.title || "");
        slide.addChart(
          chartType,
          [
            {
              name: cleanXmlText(s.chart?.seriesName || slideTitle || "Series 1").slice(0, 60),
              labels: validChartPairs.map((p) => p.label),
              values: validChartPairs.map((p) => p.value),
            },
          ],
          {
            x: 0.7,
            y: contentY,
            w: cleanBullets.length > 0 ? 7.4 : 11.8,
            h: 4.8,
            showLegend: true,
            showTitle: Boolean(chartTitle),
            title: chartTitle || undefined,
            chartColors: [theme.primary, theme.accent, "0284C7", "0F766E", "4F46E5", "64748B"],
          }
        );
        if (cleanBullets.length > 0) {
          slide.addShape(pptx.ShapeType.roundRect, {
            x: 8.4,
            y: contentY,
            w: 4.2,
            h: 4.8,
            fill: { color: theme.surface },
            line: { color: theme.accent, width: 1 },
          });
          slide.addText(
            cleanBullets.slice(0, 6).map((b) => ({
              text: b,
              options: { bullet: true, breakLine: true },
            })),
            {
              x: 8.65,
              y: contentY + 0.3,
              w: 3.7,
              h: 4.2,
              fontSize: 14,
              color: theme.text,
              valign: "top",
              fontFace: "Calibri",
            }
          );
        }
      } else if (s.layout === "table" && s.table && Array.isArray(s.table.headers) && s.table.headers.length > 0) {
        const cleanHeaders = s.table.headers.slice(0, 7).map((h) => cleanXmlText(h || "Column"));
        const colW = Array(cleanHeaders.length).fill(Number((11.9 / cleanHeaders.length).toFixed(2)));
        const rows = [
          cleanHeaders.map((h) => ({
            text: h,
            options: { bold: true, fill: { color: theme.primary }, color: "FFFFFF", fontSize: 13 },
          })),
          ...(Array.isArray(s.table.rows) ? s.table.rows : []).slice(0, 8).map((r, rIdx) =>
            cleanHeaders.map((_, cIdx) => ({
              text: cleanXmlText(Array.isArray(r) ? r[cIdx] ?? "" : ""),
              options: {
                fill: { color: rIdx % 2 === 1 ? theme.surface : theme.bg },
                color: theme.text,
                fontSize: 12,
              },
            }))
          ),
        ];
        slide.addTable(rows, {
          x: 0.7,
          y: contentY,
          w: 11.9,
          colW,
          rowH: 0.44,
          border: { pt: 0.75, color: "CBD5E1" },
          margin: 0.08,
          fontFace: "Calibri",
        });
      } else if (s.layout === "diagram" && Array.isArray(s.diagramSteps) && s.diagramSteps.length > 0) {
        const steps = s.diagramSteps
          .map((st) => cleanXmlText(st))
          .filter(Boolean)
          .slice(0, 5);
        if (steps.length > 0) {
          const gap = 0.35;
          const boxW = (11.9 - gap * (steps.length - 1)) / steps.length;
          steps.forEach((step, idx) => {
            const x = 0.7 + idx * (boxW + gap);
            slide.addShape(pptx.ShapeType.roundRect, {
              x,
              y: contentY + 0.45,
              w: boxW,
              h: 2.3,
              fill: { color: idx % 2 === 0 ? theme.primary : theme.surface },
              line: { color: theme.primary, width: 1.2 },
            });
            slide.addText(`${idx + 1}. ${step}`, {
              x: x + 0.14,
              y: contentY + 0.7,
              w: boxW - 0.28,
              h: 1.8,
              fontSize: 14,
              bold: true,
              color: idx % 2 === 0 ? "FFFFFF" : theme.text,
              align: "center",
              valign: "middle",
              fontFace: "Calibri",
            });
            if (idx < steps.length - 1) {
              slide.addText("→", {
                x: x + boxW + 0.03,
                y: contentY + 1.3,
                w: 0.3,
                h: 0.5,
                fontSize: 20,
                bold: true,
                color: theme.accent,
                align: "center",
                fontFace: "Calibri",
              });
            }
          });
        }
        if (cleanBullets.length > 0) {
          slide.addText(
            cleanBullets.slice(0, 5).map((b) => ({
              text: b,
              options: { bullet: true, breakLine: true },
            })),
            {
              x: 0.7,
              y: contentY + 3.15,
              w: 11.9,
              h: 2.0,
              fontSize: 14,
              color: theme.text,
              fontFace: "Calibri",
            }
          );
        }
      } else if (s.layout === "two_column") {
        const left = (s.leftColumn?.length ? s.leftColumn : cleanBullets.slice(0, 3))
          .map((b) => cleanXmlText(b))
          .filter(Boolean);
        const right = (s.rightColumn?.length ? s.rightColumn : cleanBullets.slice(3, 6))
          .map((b) => cleanXmlText(b))
          .filter(Boolean);
        const safeLeft = left.length > 0 ? left : ["Key insights & highlights"];
        const safeRight = right.length > 0 ? right : ["Supporting details & outcomes"];

        slide.addShape(pptx.ShapeType.roundRect, {
          x: 0.7,
          y: contentY,
          w: 5.75,
          h: 4.9,
          fill: { color: theme.surface },
          line: { color: "CBD5E1", width: 0.75 },
        });
        slide.addText(
          safeLeft.map((b) => ({ text: b, options: { bullet: true, breakLine: true } })),
          {
            x: 0.95,
            y: contentY + 0.3,
            w: 5.25,
            h: 4.3,
            fontSize: 15,
            color: theme.text,
            valign: "top",
            fontFace: "Calibri",
          }
        );
        slide.addShape(pptx.ShapeType.roundRect, {
          x: 6.85,
          y: contentY,
          w: 5.75,
          h: 4.9,
          fill: { color: theme.surface },
          line: { color: "CBD5E1", width: 0.75 },
        });
        slide.addText(
          safeRight.map((b) => ({ text: b, options: { bullet: true, breakLine: true } })),
          {
            x: 7.1,
            y: contentY + 0.3,
            w: 5.25,
            h: 4.3,
            fontSize: 15,
            color: theme.text,
            valign: "top",
            fontFace: "Calibri",
          }
        );
      } else {
        const bullets = cleanBullets.length > 0 ? cleanBullets : [slideSubtitle || "Key takeaway"];
        slide.addText(
          bullets.slice(0, 8).map((b) => ({
            text: b,
            options: { bullet: true, breakLine: true, paraSpaceAfter: 12 },
          })),
          {
            x: 0.8,
            y: contentY + 0.15,
            w: 11.6,
            h: 5.0,
            fontSize: 18,
            color: theme.text,
            valign: "top",
            fontFace: "Calibri",
          }
        );
      }

      // Optional embedded slide image (valid data URI: data:image/png;base64,... or jpeg)
      const slideImg = embeddedImages?.find((img) => (img.slideIndex ?? 1) === i);
      if (slideImg?.dataUri && /^data:image\/(png|jpeg|jpg);base64,/i.test(slideImg.dataUri)) {
        slide.addImage({
          data: slideImg.dataUri,
          x: 9.6,
          y: 4.8,
          w: 2.9,
          h: 1.8,
        });
      }

      // Footer & slide number
      slide.addText(deckTitleClean, {
        x: 0.7,
        y: 7.0,
        w: 9.5,
        h: 0.3,
        fontSize: 10,
        color: theme.muted,
        fontFace: "Calibri",
      });
      slide.addText(`${i + 1} / ${slides.length}`, {
        x: 11.4,
        y: 7.0,
        w: 1.2,
        h: 0.3,
        fontSize: 10,
        bold: true,
        color: theme.primary,
        align: "right",
        fontFace: "Calibri",
      });
    }

    if (s.speakerNotes && cleanXmlText(s.speakerNotes).trim()) {
      slide.addNotes(cleanXmlText(s.speakerNotes));
    }
  }

  const out = await pptx.write({ outputType: "nodebuffer" });
  const rawBuffer = Buffer.isBuffer(out) ? out : Buffer.from(out as Uint8Array);
  // Post-process & repair OOXML defects (orphan chart axId, absolute rels targets, zero-height rows)
  return await normalizeAndRepairPptxBuffer(rawBuffer);
}

// ---------------------------------------------------------------------------
// 5. REAL EXCEL (.XLSX) BUILDER (exceljs) WITH LIVE FORMULAS & STYLING
// ---------------------------------------------------------------------------

const EXCEL_CELL_REF_RE = /^[A-Z]{1,3}[1-9]\d{0,6}$/;

export async function buildXlsxFromWorkbookSpec(spec: SpreadsheetWorkbookSpec): Promise<{
  buffer: Buffer;
  sheetPreview: { sheets: Array<{ name: string; rows: string[][] }> };
}> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Metis Document Studio";
  wb.created = new Date();
  wb.modified = new Date();
  wb.title = cleanXmlText(spec.title || "Metis Workbook");

  const previewSheets: Array<{ name: string; rows: string[][] }> = [];
  const usedSheetNames = new Set<string>();
  const sourceSheets: SpreadsheetSheetSpec[] =
    Array.isArray(spec.sheets) && spec.sheets.length > 0
      ? spec.sheets
      : [{ name: "Sheet1", headers: ["Item", "Value"], rows: [["Summary", 0]] }];

  for (let sIdx = 0; sIdx < sourceSheets.length; sIdx++) {
    const sheetSpec = sourceSheets[sIdx];
    const baseName =
      cleanXmlText(sheetSpec.name || `Sheet${sIdx + 1}`)
        .replace(/[\\/*?:[\]]/g, "")
        .replace(/^'+|'+$/g, "")
        .trim()
        .slice(0, 28) || `Sheet${sIdx + 1}`;
    let safeName = baseName;
    let dupCounter = 2;
    while (usedSheetNames.has(safeName.toLowerCase())) {
      safeName = `${baseName.slice(0, 25)} ${dupCounter++}`;
    }
    usedSheetNames.add(safeName.toLowerCase());

    const ws = wb.addWorksheet(safeName, {
      views: [{ state: "frozen", ySplit: 1 }],
    });

    const headers =
      Array.isArray(sheetSpec.headers) && sheetSpec.headers.length > 0
        ? sheetSpec.headers.map((h) => cleanXmlText(h || "Column"))
        : ["Column 1"];
    const headerRow = ws.addRow(headers);
    headerRow.height = 24;
    headerRow.eachCell((cell) => {
      cell.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 11 };
      cell.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FF1D4ED8" },
      };
      cell.alignment = { vertical: "middle", horizontal: "left" };
      cell.border = {
        bottom: { style: "thin", color: { argb: "FF0891B2" } },
      };
    });

    const previewRows: string[][] = [headers.map((h) => String(h))];
    const rawRows = Array.isArray(sheetSpec.rows) ? sheetSpec.rows : [];

    for (let rIdx = 0; rIdx < rawRows.length; rIdx++) {
      const rawRow = Array.isArray(rawRows[rIdx]) ? rawRows[rIdx] : [];
      const convertedRow = rawRow.map((val) => {
        if (typeof val === "number") return Number.isFinite(val) ? val : 0;
        if (typeof val === "string") {
          const clean = cleanXmlText(val).trim();
          if (clean.startsWith("=") && clean.length > 1) {
            return { formula: clean.slice(1) };
          }
          return clean;
        }
        return val == null ? "" : cleanXmlText(String(val));
      });
      const added = ws.addRow(convertedRow);
      added.height = 20;
      if (rIdx % 2 === 1) {
        added.eachCell((cell) => {
          cell.fill = {
            type: "pattern",
            pattern: "solid",
            fgColor: { argb: "FFF8FAFC" },
          };
        });
      }
      previewRows.push(rawRow.map((v) => (v == null ? "" : cleanXmlText(String(v)))));
    }

    // Add explicit summary formula cells (strictly validate A1 coordinates!)
    if (Array.isArray(sheetSpec.formulas) && sheetSpec.formulas.length > 0) {
      for (const f of sheetSpec.formulas) {
        const labelCoord = String(f.labelCell || "").trim().toUpperCase();
        const formulaCoord = String(f.cell || "").trim().toUpperCase();
        const cleanFormula = cleanXmlText(f.formula || "").trim().replace(/^=+/, "");

        if (labelCoord && EXCEL_CELL_REF_RE.test(labelCoord) && f.label) {
          const lc = ws.getCell(labelCoord);
          lc.value = cleanXmlText(f.label);
          lc.font = { bold: true, color: { argb: "FF0F172A" } };
        }
        if (formulaCoord && EXCEL_CELL_REF_RE.test(formulaCoord) && cleanFormula) {
          const fc = ws.getCell(formulaCoord);
          fc.value = { formula: cleanFormula };
          fc.font = { bold: true, color: { argb: "FF1D4ED8" } };
          fc.fill = {
            type: "pattern",
            pattern: "solid",
            fgColor: { argb: "FFEFF6FF" },
          };
          if (f.numFmt) fc.numFmt = cleanXmlText(f.numFmt);
        }
      }
    }

    if (headers.length > 0 && rawRows.length > 0) {
      ws.autoFilter = {
        from: { row: 1, column: 1 },
        to: { row: rawRows.length + 1, column: headers.length },
      };
    }

    // Auto-size columns cleanly
    ws.columns.forEach((col, cIdx) => {
      const hLen = String(headers[cIdx] || "").length;
      const maxCell = Math.max(
        hLen,
        ...rawRows.slice(0, 60).map((r) => String(Array.isArray(r) ? r[cIdx] ?? "" : "").length)
      );
      col.width = Math.max(12, Math.min(42, maxCell + 4));
    });

    previewSheets.push({ name: safeName, rows: previewRows });
  }

  const out = await wb.xlsx.writeBuffer();
  return {
    buffer: Buffer.from(out),
    sheetPreview: { sheets: previewSheets },
  };
}

// ---------------------------------------------------------------------------
// 6. REAL ADDITIONAL FORMAT BUILDERS (ODT, ODS, ODP, RTF, HTML, MD, CSV, JSON, XML, TXT)
// ---------------------------------------------------------------------------

export function buildMarkdownFromSpec(spec: StructuredDocumentSpec): string {
  const lines: string[] = [];
  lines.push(`# ${spec.title || "Untitled Document"}`);
  if (spec.subtitle) lines.push(`*${spec.subtitle}*`);
  lines.push("");
  if (spec.summary) {
    lines.push(`> ${spec.summary}`);
    lines.push("");
  }
  for (const s of spec.sections) {
    const hashes = s.level === 3 ? "###" : s.level === 2 ? "##" : "##";
    lines.push(`${hashes} ${s.heading}`);
    lines.push("");
    for (const p of s.paragraphs || []) {
      lines.push(p);
      lines.push("");
    }
    for (const b of s.bullets || []) {
      lines.push(`- ${b}`);
    }
    if (s.bullets?.length) lines.push("");
    if (s.diagramSteps?.length) {
      lines.push(`**Process Flow:** ${s.diagramSteps.join(" → ")}`);
      lines.push("");
    }
    if (s.callout) {
      lines.push(`> ${s.callout}`);
      lines.push("");
    }
    if (s.codeBlock?.code) {
      lines.push("```" + (s.codeBlock.language || ""));
      lines.push(s.codeBlock.code);
      lines.push("```");
      lines.push("");
    }
    if (s.table && s.table.headers.length > 0) {
      lines.push(`| ${s.table.headers.join(" | ")} |`);
      lines.push(`| ${s.table.headers.map(() => "---").join(" | ")} |`);
      for (const r of s.table.rows || []) {
        lines.push(`| ${s.table.headers.map((_, i) => String(r[i] ?? "")).join(" | ")} |`);
      }
      lines.push("");
    }
  }
  return lines.join("\n").trim() + "\n";
}

export function buildHtmlFromSpec(spec: StructuredDocumentSpec): string {
  const sectionHtml = spec.sections
    .map((s) => {
      const tag = s.level === 3 ? "h3" : "h2";
      const parts: string[] = [`<${tag}>${escapeHtml(s.heading)}</${tag}>`];
      for (const p of s.paragraphs || []) {
        parts.push(`<p>${escapeHtml(p)}</p>`);
      }
      if (s.bullets?.length) {
        parts.push(`<ul>${s.bullets.map((b) => `<li>${escapeHtml(b)}</li>`).join("")}</ul>`);
      }
      if (s.diagramSteps?.length) {
        parts.push(
          `<div class="diagram">${s.diagramSteps
            .map((st) => `<span class="node">${escapeHtml(st)}</span>`)
            .join(`<span class="arrow">→</span>`)}</div>`
        );
      }
      if (s.callout) {
        parts.push(`<div class="callout">${escapeHtml(s.callout)}</div>`);
      }
      if (s.codeBlock?.code) {
        parts.push(`<pre><code>${escapeHtml(s.codeBlock.code)}</code></pre>`);
      }
      if (s.table && s.table.headers.length > 0) {
        parts.push(
          `<table><thead><tr>${s.table.headers
            .map((h) => `<th>${escapeHtml(h)}</th>`)
            .join("")}</tr></thead><tbody>${(s.table.rows || [])
            .map(
              (r) =>
                `<tr>${s.table!.headers
                  .map((_, i) => `<td>${escapeHtml(String(r[i] ?? ""))}</td>`)
                  .join("")}</tr>`
            )
            .join("")}</tbody></table>`
        );
      }
      return `<section>${parts.join("\n")}</section>`;
    })
    .join("\n");

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${escapeHtml(spec.title || "Metis Document")}</title>
<style>
  body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #0F172A; background: #F8FAFC; margin: 0; padding: 36px 20px; line-height: 1.65; }
  .sheet { max-width: 860px; margin: 0 auto; background: #FFFFFF; padding: 48px 54px; border: 1px solid #E2E8F0; border-radius: 10px; }
  h1 { color: #1D4ED8; font-size: 30px; margin: 0 0 8px; }
  .subtitle { color: #475569; font-size: 15px; margin-bottom: 24px; }
  h2 { color: #1D4ED8; font-size: 19px; border-bottom: 1px solid #E2E8F0; padding-bottom: 6px; margin-top: 28px; }
  h3 { color: #0F172A; font-size: 16px; margin-top: 20px; }
  table { width: 100%; border-collapse: collapse; margin: 16px 0; font-size: 14px; }
  th { background: #1D4ED8; color: #FFFFFF; text-align: left; padding: 9px 12px; }
  td { border: 1px solid #E2E8F0; padding: 8px 12px; }
  tr:nth-child(even) td { background: #F8FAFC; }
  pre { background: #0F172A; color: #E2E8F0; padding: 14px 16px; border-radius: 6px; overflow-x: auto; font-size: 13px; }
  .callout { background: #EFF6FF; border: 1px solid #BFDBFE; padding: 12px 16px; border-radius: 6px; margin: 14px 0; }
  .diagram { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin: 14px 0; }
  .diagram .node { background: #EFF6FF; border: 1px solid #1D4ED8; color: #1D4ED8; font-weight: 600; padding: 6px 12px; border-radius: 6px; font-size: 13px; }
  .diagram .arrow { color: #0891B2; font-weight: 700; }
  footer { margin-top: 36px; padding-top: 14px; border-top: 1px solid #E2E8F0; font-size: 12px; color: #64748B; }
</style>
</head>
<body>
  <article class="sheet">
    <h1>${escapeHtml(spec.title || "Metis Document")}</h1>
    ${spec.subtitle ? `<p class="subtitle">${escapeHtml(spec.subtitle)}</p>` : ""}
    ${spec.summary ? `<div class="callout">${escapeHtml(spec.summary)}</div>` : ""}
    ${sectionHtml}
    <footer>${escapeHtml(spec.footerText || "Created with Metis Document Studio")} · ${escapeHtml(spec.date || new Date().toLocaleDateString())}</footer>
  </article>
</body>
</html>`;
}

export function buildRtfFromSpec(spec: StructuredDocumentSpec): string {
  const esc = (s: string) =>
    toWinAnsiSafe(s)
      .replace(/\\/g, "\\\\")
      .replace(/\{/g, "\\{")
      .replace(/\}/g, "\\}")
      .replace(/\r?\n/g, "\\par\n");
  const body: string[] = [
    `{\\b\\fs36\\cf1 ${esc(spec.title || "Metis Document")}}\\par`,
  ];
  if (spec.subtitle) body.push(`{\\i\\fs22\\cf2 ${esc(spec.subtitle)}}\\par\\par`);
  for (const s of spec.sections) {
    body.push(`{\\b\\fs28\\cf1 ${esc(s.heading)}}\\par`);
    for (const p of s.paragraphs || []) {
      body.push(`{\\fs22 ${esc(p)}}\\par\\par`);
    }
    for (const b of s.bullets || []) {
      body.push(`{\\fs22 \\bullet  ${esc(b)}}\\par`);
    }
    if (s.table?.headers.length) {
      body.push(`{\\b\\fs20 ${esc(s.table.headers.join(" | "))}}\\par`);
      for (const r of s.table.rows || []) {
        body.push(`{\\fs20 ${esc(r.join(" | "))}}\\par`);
      }
      body.push("\\par");
    }
  }
  return `{\\rtf1\\ansi\\deff0{\\fonttbl{\\f0 Helvetica;}}{\\colortbl;\\red29\\green78\\blue216;\\red71\\green85\\blue105;}\\f0\n${body.join("\n")}\n}`;
}

export function buildPlainTextFromSpec(spec: StructuredDocumentSpec): string {
  const lines: string[] = [
    (spec.title || "Metis Document").toUpperCase(),
    "=".repeat(Math.min(72, (spec.title || "Metis Document").length + 4)),
  ];
  if (spec.subtitle) lines.push(spec.subtitle);
  lines.push("");
  if (spec.summary) {
    lines.push(spec.summary, "");
  }
  for (const s of spec.sections) {
    lines.push(s.heading, "-".repeat(Math.min(60, s.heading.length + 2)));
    for (const p of s.paragraphs || []) lines.push(p, "");
    for (const b of s.bullets || []) lines.push(`  * ${b}`);
    if (s.bullets?.length) lines.push("");
    if (s.codeBlock?.code) lines.push(s.codeBlock.code, "");
    if (s.table?.headers.length) {
      lines.push(s.table.headers.join("\t|\t"));
      for (const r of s.table.rows || []) lines.push(r.join("\t|\t"));
      lines.push("");
    }
  }
  return lines.join("\n").trim() + "\n";
}

export function buildXmlFromSpec(spec: StructuredDocumentSpec): string {
  const sectionsXml = spec.sections
    .map(
      (s) => `  <section heading="${escapeXml(s.heading)}">
${(s.paragraphs || []).map((p) => `    <paragraph>${escapeXml(p)}</paragraph>`).join("\n")}
${(s.bullets || []).map((b) => `    <item>${escapeXml(b)}</item>`).join("\n")}
  </section>`
    )
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>
<document title="${escapeXml(spec.title)}" author="${escapeXml(spec.author || "Metis Document Studio")}">
  <summary>${escapeXml(spec.summary || "")}</summary>
${sectionsXml}
</document>
`;
}

export async function buildOdtFromSpec(spec: StructuredDocumentSpec): Promise<Buffer> {
  const zip = new JSZip();
  zip.file("mimetype", "application/vnd.oasis.opendocument.text", { compression: "STORE" });
  zip.file(
    "META-INF/manifest.xml",
    `<?xml version="1.0" encoding="UTF-8"?>
<manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0" manifest:version="1.2">
  <manifest:file-entry manifest:full-path="/" manifest:media-type="application/vnd.oasis.opendocument.text"/>
  <manifest:file-entry manifest:full-path="content.xml" manifest:media-type="text/xml"/>
</manifest:manifest>`
  );
  const bodyBlocks: string[] = [
    `<text:h text:outline-level="1">${escapeXml(spec.title || "Metis Document")}</text:h>`,
  ];
  if (spec.subtitle) bodyBlocks.push(`<text:p>${escapeXml(spec.subtitle)}</text:p>`);
  for (const s of spec.sections) {
    bodyBlocks.push(`<text:h text:outline-level="2">${escapeXml(s.heading)}</text:h>`);
    for (const p of s.paragraphs || []) bodyBlocks.push(`<text:p>${escapeXml(p)}</text:p>`);
    for (const b of s.bullets || []) bodyBlocks.push(`<text:p>• ${escapeXml(b)}</text:p>`);
  }
  zip.file(
    "content.xml",
    `<?xml version="1.0" encoding="UTF-8"?>
<office:document-content xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" office:version="1.2">
  <office:body><office:text>${bodyBlocks.join("\n")}</office:text></office:body>
</office:document-content>`
  );
  return Buffer.from(await zip.generateAsync({ type: "nodebuffer" }));
}

export async function buildOdsFromSheets(
  sheets: Array<{ name: string; rows: string[][] }>
): Promise<Buffer> {
  const zip = new JSZip();
  zip.file("mimetype", "application/vnd.oasis.opendocument.spreadsheet", { compression: "STORE" });
  zip.file(
    "META-INF/manifest.xml",
    `<?xml version="1.0" encoding="UTF-8"?>
<manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0" manifest:version="1.2">
  <manifest:file-entry manifest:full-path="/" manifest:media-type="application/vnd.oasis.opendocument.spreadsheet"/>
  <manifest:file-entry manifest:full-path="content.xml" manifest:media-type="text/xml"/>
</manifest:manifest>`
  );
  const tablesXml = sheets
    .map((sh) => {
      const rowsXml = sh.rows
        .map(
          (row) =>
            `<table:table-row>${row
              .map(
                (cell) =>
                  `<table:table-cell office:value-type="string"><text:p>${escapeXml(cell)}</text:p></table:table-cell>`
              )
              .join("")}</table:table-row>`
        )
        .join("\n");
      return `<table:table table:name="${escapeXml(sh.name)}">${rowsXml}</table:table>`;
    })
    .join("\n");
  zip.file(
    "content.xml",
    `<?xml version="1.0" encoding="UTF-8"?>
<office:document-content xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:table="urn:oasis:names:tc:opendocument:xmlns:table:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" office:version="1.2">
  <office:body><office:spreadsheet>${tablesXml}</office:spreadsheet></office:body>
</office:document-content>`
  );
  return Buffer.from(await zip.generateAsync({ type: "nodebuffer" }));
}

export async function buildOdpFromDeckSpec(deck: PresentationDeckSpec): Promise<Buffer> {
  const zip = new JSZip();
  zip.file("mimetype", "application/vnd.oasis.opendocument.presentation", { compression: "STORE" });
  zip.file(
    "META-INF/manifest.xml",
    `<?xml version="1.0" encoding="UTF-8"?>
<manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0" manifest:version="1.2">
  <manifest:file-entry manifest:full-path="/" manifest:media-type="application/vnd.oasis.opendocument.presentation"/>
  <manifest:file-entry manifest:full-path="content.xml" manifest:media-type="text/xml"/>
</manifest:manifest>`
  );
  const pagesXml = deck.slides
    .map(
      (s, idx) => `<draw:page draw:name="Slide${idx + 1}">
  <draw:frame svg:width="24cm" svg:height="3cm" svg:x="2cm" svg:y="1.5cm">
    <draw:text-box><text:p>${escapeXml(s.title)}</text:p></draw:text-box>
  </draw:frame>
  <draw:frame svg:width="24cm" svg:height="12cm" svg:x="2cm" svg:y="5cm">
    <draw:text-box>${(s.bullets || [s.subtitle || ""])
      .filter(Boolean)
      .map((b) => `<text:p>• ${escapeXml(b)}</text:p>`)
      .join("")}</draw:text-box>
  </draw:frame>
</draw:page>`
    )
    .join("\n");
  zip.file(
    "content.xml",
    `<?xml version="1.0" encoding="UTF-8"?>
<office:document-content xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:draw="urn:oasis:names:tc:opendocument:xmlns:drawing:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" xmlns:svg="urn:oasis:names:tc:opendocument:xmlns:svg-compatible:1.0" office:version="1.2">
  <office:body><office:presentation>${pagesXml}</office:presentation></office:body>
</office:document-content>`
  );
  return Buffer.from(await zip.generateAsync({ type: "nodebuffer" }));
}

export function structuredSpecFromPlainText(
  title: string,
  text: string,
  tables?: StructuredTable[]
): StructuredDocumentSpec {
  const blocks = String(text || "")
    .split(/\n{2,}/)
    .map((b) => b.trim())
    .filter(Boolean);
  const sections: StructuredSection[] = [];
  let current: StructuredSection = { heading: "Document Content", level: 1, paragraphs: [], bullets: [] };

  for (const block of blocks) {
    if (/^#{1,3}\s+/.test(block)) {
      if ((current.paragraphs?.length || 0) > 0 || (current.bullets?.length || 0) > 0) {
        sections.push(current);
      }
      const level = block.startsWith("###") ? 3 : block.startsWith("##") ? 2 : 1;
      current = {
        heading: block.replace(/^#{1,3}\s+/, "").trim(),
        level: level as 1 | 2 | 3,
        paragraphs: [],
        bullets: [],
      };
    } else if (/^--- Page \d+ ---/.test(block)) {
      if ((current.paragraphs?.length || 0) > 0 || (current.bullets?.length || 0) > 0) {
        sections.push(current);
      }
      const lines = block.split("\n");
      current = {
        heading: lines[0].replace(/---/g, "").trim(),
        level: 2,
        paragraphs: lines.slice(1).filter(Boolean),
        bullets: [],
      };
    } else if (/^[-*•]\s+/.test(block)) {
      const items = block
        .split("\n")
        .map((l) => l.replace(/^[-*•]\s+/, "").trim())
        .filter(Boolean);
      current.bullets = [...(current.bullets || []), ...items];
    } else {
      current.paragraphs = [...(current.paragraphs || []), block];
    }
  }
  if ((current.paragraphs?.length || 0) > 0 || (current.bullets?.length || 0) > 0 || sections.length === 0) {
    sections.push(current);
  }
  if (tables && tables.length > 0) {
    for (const tbl of tables) {
      sections.push({
        heading: tbl.caption || "Extracted Table",
        level: 2,
        table: tbl,
      });
    }
  }
  return {
    title: title || "Converted Document",
    includeCoverPage: false,
    includePageNumbers: true,
    sections,
  };
}

export function structuredSpecFromRichHtml(
  title: string,
  html: string,
  layout?: {
    fontSize?: number;
    lineSpacing?: number;
    marginPt?: number;
    headerText?: string;
    footerText?: string;
    includePageNumbers?: boolean;
    watermark?: string;
  }
): StructuredDocumentSpec {
  const clean = sanitizeRichHtml(html);
  const tokens = clean
    .replace(/<(h1|h2|h3)[^>]*>([\s\S]*?)<\/\1>/gi, "\n@@HEADING:$1@@$2@@END@@\n")
    .replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, "\n@@BULLET@@$1@@END@@\n")
    .replace(/<(p|div|br)[^>]*>/gi, "\n")
    .replace(/<\/(p|div)>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"');

  const sections: StructuredSection[] = [];
  let current: StructuredSection = { heading: title || "Document", level: 1, paragraphs: [], bullets: [] };

  for (const rawLine of tokens.split("\n")) {
    const line = rawLine.trim();
    if (!line) continue;
    const hMatch = line.match(/^@@HEADING:(h[1-3])@@([\s\S]*?)@@END@@$/i);
    if (hMatch) {
      if ((current.paragraphs?.length || 0) > 0 || (current.bullets?.length || 0) > 0) {
        sections.push(current);
      }
      const lvl = hMatch[1].toLowerCase() === "h3" ? 3 : hMatch[1].toLowerCase() === "h2" ? 2 : 1;
      current = {
        heading: hMatch[2].trim() || "Section",
        level: lvl as 1 | 2 | 3,
        paragraphs: [],
        bullets: [],
      };
      continue;
    }
    const bMatch = line.match(/^@@BULLET@@([\s\S]*?)@@END@@$/i);
    if (bMatch) {
      current.bullets = [...(current.bullets || []), bMatch[1].trim()];
      continue;
    }
    current.paragraphs = [...(current.paragraphs || []), line];
  }
  if ((current.paragraphs?.length || 0) > 0 || (current.bullets?.length || 0) > 0 || sections.length === 0) {
    sections.push(current);
  }

  return {
    title: title || "Edited Document",
    includeCoverPage: false,
    fontSize: layout?.fontSize || 11,
    lineSpacing: layout?.lineSpacing || 1.45,
    marginPt: layout?.marginPt || 52,
    headerText: layout?.headerText,
    footerText: layout?.footerText,
    includePageNumbers: layout?.includePageNumbers !== false,
    watermark: layout?.watermark,
    sections,
  };
}

export async function renderStructuredSpecToFormat(
  spec: StructuredDocumentSpec,
  format: SupportedDocFormat,
  embeddedImages?: Array<{ label?: string; bytes: Uint8Array; mimeType: string }>
): Promise<{ buffer: Buffer; sheetPreview?: { sheets: Array<{ name: string; rows: string[][] }> } }> {
  switch (format) {
    case "pdf":
      return { buffer: await buildPdfFromStructuredSpec(spec, embeddedImages) };
    case "docx":
      return { buffer: await buildDocxFromStructuredSpec(spec, embeddedImages) };
    case "md":
      return { buffer: Buffer.from(buildMarkdownFromSpec(spec), "utf8") };
    case "html":
      return { buffer: Buffer.from(buildHtmlFromSpec(spec), "utf8") };
    case "rtf":
      return { buffer: Buffer.from(buildRtfFromSpec(spec), "utf8") };
    case "xml":
      return { buffer: Buffer.from(buildXmlFromSpec(spec), "utf8") };
    case "json":
      return { buffer: Buffer.from(JSON.stringify(spec, null, 2), "utf8") };
    case "odt":
      return { buffer: await buildOdtFromSpec(spec) };
    case "csv": {
      const table = spec.sections.find((s) => s.table?.headers.length)?.table;
      const rows = table
        ? [table.headers, ...(table.rows || [])]
        : [
            ["Section", "Content"],
            ...spec.sections.map((s) => [
              s.heading,
              [...(s.paragraphs || []), ...(s.bullets || [])].join(" "),
            ]),
          ];
      // Include UTF-8 BOM (\uFEFF) so Excel on Windows & Android preserves Unicode & currency symbols
      const csvText = "\uFEFF" + Papa.unparse(rows, { newline: "\r\n" });
      return { buffer: Buffer.from(csvText, "utf8") };
    }
    case "xlsx": {
      const sheets: SpreadsheetSheetSpec[] = [];
      for (const s of spec.sections) {
        if (s.table?.headers.length) {
          sheets.push({
            name: s.table.caption || s.heading || "Data",
            headers: s.table.headers,
            rows: s.table.rows || [],
          });
        }
      }
      if (sheets.length === 0) {
        sheets.push({
          name: "Document",
          headers: ["Section", "Details"],
          rows: spec.sections.map((s) => [
            s.heading,
            [...(s.paragraphs || []), ...(s.bullets || [])].join(" | "),
          ]),
        });
      }
      return await buildXlsxFromWorkbookSpec({ title: spec.title, sheets });
    }
    case "ods": {
      const table = spec.sections.find((s) => s.table?.headers.length)?.table;
      const rows = table
        ? [table.headers, ...(table.rows || [])]
        : [
            ["Section", "Details"],
            ...spec.sections.map((s) => [
              s.heading,
              [...(s.paragraphs || []), ...(s.bullets || [])].join(" "),
            ]),
          ];
      return { buffer: await buildOdsFromSheets([{ name: "Sheet1", rows }]) };
    }
    case "pptx":
    case "odp": {
      const deck: PresentationDeckSpec = {
        title: spec.title,
        subtitle: spec.subtitle,
        style: spec.style || "Professional",
        slides: [
          {
            slideNumber: 1,
            title: spec.title,
            subtitle: spec.subtitle || spec.summary,
            layout: "title",
          },
          ...spec.sections.slice(0, 18).map((s, idx) => ({
            slideNumber: idx + 2,
            title: s.heading,
            layout: (s.table?.headers.length
              ? "table"
              : s.diagramSteps?.length
                ? "diagram"
                : "bullets") as PresentationSlideSpec["layout"],
            bullets: [
              ...(s.bullets || []),
              ...(s.paragraphs || []).map((p) => p.slice(0, 180)),
            ].slice(0, 6),
            table: s.table,
            diagramSteps: s.diagramSteps,
          })),
        ],
      };
      return {
        buffer:
          format === "odp"
            ? await buildOdpFromDeckSpec(deck)
            : await buildPptxFromDeckSpec(deck),
      };
    }
    default:
      return { buffer: Buffer.from(buildPlainTextFromSpec(spec), "utf8") };
  }
}

// ---------------------------------------------------------------------------
// 7. REAL PDF TOOLKIT OPERATIONS (pdf-lib)
// ---------------------------------------------------------------------------

export async function runPdfToolkitOp(params: {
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
  pdfBuffers: Buffer[];
  imageFiles?: Array<{ buffer: Buffer; mimeType: string; name: string }>;
  pageRange?: string; // e.g., "1-3" or "2,4,5"
  pageOrder?: string; // e.g., "3,1,2"
  deletePages?: string; // e.g., "2,4"
  rotateDegrees?: number; // 90 | 180 | 270
  watermarkText?: string;
  headerText?: string;
  footerText?: string;
  addPageNumbers?: boolean;
  targetPage?: number;
}): Promise<{ buffer: Buffer; summary: string; pageCount: number }> {
  const parsePageIndices = (raw: string, total: number): number[] => {
    const out: number[] = [];
    for (const part of String(raw || "").split(",")) {
      const trimmed = part.trim();
      if (!trimmed) continue;
      const rangeMatch = trimmed.match(/^(\d+)\s*-\s*(\d+)$/);
      if (rangeMatch) {
        const a = Math.max(1, Number(rangeMatch[1]));
        const b = Math.min(total, Number(rangeMatch[2]));
        for (let p = a; p <= b; p++) out.push(p - 1);
      } else {
        const n = Number(trimmed);
        if (Number.isInteger(n) && n >= 1 && n <= total) out.push(n - 1);
      }
    }
    return out;
  };

  if (params.operation === "images-to-pdf") {
    if (!params.imageFiles?.length) {
      throw new Error("Upload at least one PNG or JPEG image to convert to PDF.");
    }
    const outPdf = await PDFDocument.create();
    for (const img of params.imageFiles) {
      const embedded = img.mimeType.includes("png")
        ? await outPdf.embedPng(img.buffer)
        : await outPdf.embedJpg(img.buffer);
      const page = outPdf.addPage([595.28, 841.89]);
      const dims = embedded.scaleToFit(515, 760);
      page.drawImage(embedded, {
        x: (595.28 - dims.width) / 2,
        y: (841.89 - dims.height) / 2,
        width: dims.width,
        height: dims.height,
      });
    }
    const bytes = await outPdf.save({ useObjectStreams: false });
    return {
      buffer: Buffer.from(bytes),
      summary: `Created a ${outPdf.getPageCount()}-page PDF from ${params.imageFiles.length} image(s).`,
      pageCount: outPdf.getPageCount(),
    };
  }

  if (params.operation === "merge") {
    if (params.pdfBuffers.length < 2) {
      throw new Error("Upload at least two PDF files to merge.");
    }
    const merged = await PDFDocument.create();
    for (const buf of params.pdfBuffers) {
      const src = await PDFDocument.load(buf, { ignoreEncryption: true });
      const copied = await merged.copyPages(src, src.getPageIndices());
      copied.forEach((p) => merged.addPage(p));
    }
    const bytes = await merged.save({ useObjectStreams: true });
    return {
      buffer: Buffer.from(bytes),
      summary: `Merged ${params.pdfBuffers.length} PDFs into ${merged.getPageCount()} pages.`,
      pageCount: merged.getPageCount(),
    };
  }

  if (!params.pdfBuffers[0]) {
    throw new Error("Provide a PDF file for this operation.");
  }

  const srcDoc = await PDFDocument.load(params.pdfBuffers[0], { ignoreEncryption: true });
  const total = srcDoc.getPageCount();

  if (params.operation === "split") {
    const indices = parsePageIndices(params.pageRange || "1", total);
    if (indices.length === 0) {
      throw new Error(`Invalid page range for a ${total}-page PDF (example: 1-3 or 2,4).`);
    }
    const splitDoc = await PDFDocument.create();
    const pages = await splitDoc.copyPages(srcDoc, indices);
    pages.forEach((p) => splitDoc.addPage(p));
    const bytes = await splitDoc.save({ useObjectStreams: true });
    return {
      buffer: Buffer.from(bytes),
      summary: `Extracted ${splitDoc.getPageCount()} page(s) (${params.pageRange || "1"}) from ${total}-page PDF.`,
      pageCount: splitDoc.getPageCount(),
    };
  }

  if (params.operation === "reorder") {
    const order = parsePageIndices(params.pageOrder || "", total);
    if (order.length === 0) {
      throw new Error(`Provide a comma-separated page order using numbers 1 to ${total}.`);
    }
    const reordered = await PDFDocument.create();
    const pages = await reordered.copyPages(srcDoc, order);
    pages.forEach((p) => reordered.addPage(p));
    const bytes = await reordered.save({ useObjectStreams: true });
    return {
      buffer: Buffer.from(bytes),
      summary: `Reordered PDF pages into sequence: ${order.map((i) => i + 1).join(", ")}.`,
      pageCount: reordered.getPageCount(),
    };
  }

  if (params.operation === "delete-pages") {
    const toDelete = new Set(parsePageIndices(params.deletePages || "", total));
    const keep = srcDoc.getPageIndices().filter((i) => !toDelete.has(i));
    if (keep.length === 0) {
      throw new Error("Cannot delete all pages from a PDF.");
    }
    const trimmed = await PDFDocument.create();
    const pages = await trimmed.copyPages(srcDoc, keep);
    pages.forEach((p) => trimmed.addPage(p));
    const bytes = await trimmed.save({ useObjectStreams: true });
    return {
      buffer: Buffer.from(bytes),
      summary: `Deleted ${toDelete.size} page(s); remaining document has ${trimmed.getPageCount()} pages.`,
      pageCount: trimmed.getPageCount(),
    };
  }

  if (params.operation === "rotate") {
    const angle = Number(params.rotateDegrees) || 90;
    const indices = params.pageRange
      ? parsePageIndices(params.pageRange, total)
      : srcDoc.getPageIndices();
    for (const idx of indices) {
      const page = srcDoc.getPage(idx);
      const current = page.getRotation().angle;
      page.setRotation(degrees((current + angle) % 360));
    }
    const bytes = await srcDoc.save({ useObjectStreams: true });
    return {
      buffer: Buffer.from(bytes),
      summary: `Rotated ${indices.length} page(s) by ${angle} degrees.`,
      pageCount: total,
    };
  }

  if (params.operation === "watermark") {
    const wm = toWinAnsiSafe(params.watermarkText || "CONFIDENTIAL").slice(0, 48);
    const fontBold = await srcDoc.embedFont(StandardFonts.HelveticaBold);
    for (const page of srcDoc.getPages()) {
      const { width, height } = page.getSize();
      page.drawText(wm, {
        x: width * 0.16,
        y: height * 0.44,
        size: 46,
        font: fontBold,
        color: rgb(0.114, 0.306, 0.847),
        opacity: 0.22,
        rotate: degrees(38),
      });
    }
    const bytes = await srcDoc.save({ useObjectStreams: true });
    return {
      buffer: Buffer.from(bytes),
      summary: `Applied watermark "${wm}" across all ${total} pages.`,
      pageCount: total,
    };
  }

  if (params.operation === "header-footer") {
    const font = await srcDoc.embedFont(StandardFonts.Helvetica);
    const pages = srcDoc.getPages();
    pages.forEach((page, idx) => {
      const { width, height } = page.getSize();
      if (params.headerText?.trim()) {
        page.drawText(toWinAnsiSafe(params.headerText.trim()).slice(0, 80), {
          x: 42,
          y: height - 24,
          size: 8.5,
          font,
          color: rgb(0.35, 0.4, 0.5),
        });
      }
      if (params.footerText?.trim()) {
        page.drawText(toWinAnsiSafe(params.footerText.trim()).slice(0, 80), {
          x: 42,
          y: 18,
          size: 8.5,
          font,
          color: rgb(0.35, 0.4, 0.5),
        });
      }
      if (params.addPageNumbers !== false) {
        const num = `Page ${idx + 1} of ${pages.length}`;
        page.drawText(num, {
          x: width - 42 - font.widthOfTextAtSize(num, 8.5),
          y: 18,
          size: 8.5,
          font,
          color: rgb(0.114, 0.306, 0.847),
        });
      }
    });
    const bytes = await srcDoc.save({ useObjectStreams: true });
    return {
      buffer: Buffer.from(bytes),
      summary: `Added header/footer & page numbering to all ${total} pages.`,
      pageCount: total,
    };
  }

  if (params.operation === "insert-image") {
    const img = params.imageFiles?.[0];
    if (!img) throw new Error("Upload a PNG or JPEG image to insert into the PDF.");
    const embedded = img.mimeType.includes("png")
      ? await srcDoc.embedPng(img.buffer)
      : await srcDoc.embedJpg(img.buffer);
    const targetIdx = Math.max(0, Math.min(total - 1, (Number(params.targetPage) || 1) - 1));
    const page = srcDoc.getPage(targetIdx);
    const { width, height } = page.getSize();
    const dims = embedded.scaleToFit(width * 0.45, height * 0.3);
    page.drawImage(embedded, {
      x: width - dims.width - 42,
      y: 52,
      width: dims.width,
      height: dims.height,
    });
    const bytes = await srcDoc.save({ useObjectStreams: true });
    return {
      buffer: Buffer.from(bytes),
      summary: `Inserted image "${img.name}" onto page ${targetIdx + 1} of ${total}.`,
      pageCount: total,
    };
  }

  // compress (repack with object streams & clean copy)
  const compressed = await PDFDocument.create();
  const copied = await compressed.copyPages(srcDoc, srcDoc.getPageIndices());
  copied.forEach((p) => compressed.addPage(p));
  const bytes = await compressed.save({ useObjectStreams: true, addDefaultPage: false });
  const beforeKb = Math.max(1, Math.round(params.pdfBuffers[0].length / 1024));
  const afterKb = Math.max(1, Math.round(bytes.length / 1024));
  return {
    buffer: Buffer.from(bytes),
    summary: `Repacked & optimized ${total}-page PDF (${beforeKb} KB -> ${afterKb} KB).`,
    pageCount: total,
  };
}
