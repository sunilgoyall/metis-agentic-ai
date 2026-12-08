import crypto from "crypto";
import path from "path";
import ExcelJS from "exceljs";
import JSZip from "jszip";
import mammoth from "mammoth";
import Papa from "papaparse";
import { PDFDocument } from "pdf-lib";
import type { SupportedDocFormat } from "./documentEngine.ts";

export interface DocumentValidationResult {
  valid: boolean;
  format: SupportedDocFormat;
  sizeBytes: number;
  sha256: string;
  signature: string;
  checks: Array<{ name: string; passed: boolean; detail: string }>;
  errors: string[];
  metrics: {
    pageCount?: number;
    slideCount?: number;
    sheetCount?: number;
    rowCount?: number;
    wordCount?: number;
    formulaCount?: number;
    zipEntryCount?: number;
  };
}

/** Strips illegal XML 1.0 control characters so OOXML / ODF / XML parsers never reject files. */
export function cleanXmlText(input: unknown): string {
  return String(input ?? "")
    // Remove disallowed XML 1.0 control characters (keep \t, \n, \r)
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F\uFFFE\uFFFF]/g, "")
    .trimEnd();
}

/** Validates a 6-character RGB hex string without leading '#'. */
export function cleanHexColor(input: unknown, fallback = "1D4ED8"): string {
  const raw = String(input ?? "")
    .trim()
    .replace(/^#/, "")
    .toUpperCase();
  if (/^[0-9A-F]{6}$/.test(raw)) return raw;
  if (/^[0-9A-F]{3}$/.test(raw)) {
    return `${raw[0]}${raw[0]}${raw[1]}${raw[1]}${raw[2]}${raw[2]}`;
  }
  return fallback;
}

/** Computes hex SHA-256 digest of a Buffer. */
export function sha256Buffer(buffer: Buffer): string {
  return crypto.createHash("sha256").update(buffer).digest("hex");
}

/** Returns human-readable file signature label from leading magic bytes. */
export function inspectBinarySignature(buffer: Buffer): string {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) return "EMPTY";
  if (
    buffer.length >= 4 &&
    buffer[0] === 0x50 &&
    buffer[1] === 0x4b &&
    buffer[2] === 0x03 &&
    buffer[3] === 0x04
  ) {
    return "PK\\x03\\x04 (ZIP/OOXML)";
  }
  if (buffer.length >= 5 && buffer.subarray(0, 5).toString("ascii") === "%PDF-") {
    return buffer.subarray(0, 8).toString("ascii").replace(/[^\x20-\x7E]/g, "");
  }
  if (buffer.length >= 5 && buffer.subarray(0, 5).toString("ascii") === "{\\rtf") {
    return "{\\rtf (RTF)";
  }
  if (
    buffer.length >= 3 &&
    buffer[0] === 0xef &&
    buffer[1] === 0xbb &&
    buffer[2] === 0xbf
  ) {
    return "UTF-8-BOM";
  }
  return "UTF-8/TEXT";
}

/**
 * Lightweight strict XML 1.0 well-formedness checker.
 * Validates:
 * - No illegal XML 1.0 control characters
 * - No unescaped '<' inside attribute values or text
 * - Balanced open/close tag stack with matching tag names
 * - Properly closed comments, processing instructions, CDATA sections
 */
export function checkXmlWellFormed(xml: string, entryName = "xml"): string | null {
  if (!xml || !xml.trim()) {
    return `${entryName}: empty XML content`;
  }
  if (/[\x00-\x08\x0B\x0C\x0E-\x1F\uFFFE\uFFFF]/.test(xml)) {
    return `${entryName}: contains illegal XML 1.0 control character`;
  }

  // Strip XML declaration, processing instructions, comments, DOCTYPE, and CDATA
  let stripped = xml.replace(/^\uFEFF/, "");
  if (stripped.includes("<![CDATA[")) {
    const openCount = (stripped.match(/<!\[CDATA\[/g) || []).length;
    const closeCount = (stripped.match(/\]\]>/g) || []).length;
    if (openCount !== closeCount) {
      return `${entryName}: unclosed CDATA section`;
    }
    stripped = stripped.replace(/<!\[CDATA\[[\s\S]*?\]\]>/g, "");
  }
  stripped = stripped
    .replace(/<\?[\s\S]*?\?>/g, "")
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<!DOCTYPE[\s\S]*?>/gi, "");

  const stack: string[] = [];
  const tagRe = /<(\/?)([A-Za-z_][\w:.-]*)((?:\s+[^<>]*?)?)(\/?)>/g;
  let lastIndex = 0;
  let rootCount = 0;
  let match: RegExpExecArray | null;

  while ((match = tagRe.exec(stripped)) !== null) {
    const between = stripped.slice(lastIndex, match.index);
    if (between.includes("<") || between.includes(">")) {
      return `${entryName}: stray angle bracket in text content near offset ${lastIndex}`;
    }
    lastIndex = tagRe.lastIndex;

    const isClosing = match[1] === "/";
    const tagName = match[2];
    const attrs = match[3] || "";
    const isSelfClosing = match[4] === "/";

    if (isClosing && isSelfClosing) {
      return `${entryName}: malformed tag </${tagName}/>`;
    }

    // Check attribute quotes balance
    if (attrs) {
      let inDouble = false;
      let inSingle = false;
      for (let i = 0; i < attrs.length; i++) {
        const ch = attrs[i];
        if (ch === '"' && !inSingle) inDouble = !inDouble;
        else if (ch === "'" && !inDouble) inSingle = !inSingle;
      }
      if (inDouble || inSingle) {
        return `${entryName}: unclosed attribute quote in <${tagName}>`;
      }
    }

    if (isClosing) {
      const expected = stack.pop();
      if (expected !== tagName) {
        return `${entryName}: mismatched closing tag </${tagName}> (expected </${expected || "none"}>)`;
      }
    } else if (isSelfClosing) {
      if (stack.length === 0) rootCount += 1;
    } else {
      if (stack.length === 0) rootCount += 1;
      stack.push(tagName);
    }
  }

  const trailing = stripped.slice(lastIndex);
  if (trailing.includes("<") || trailing.includes(">")) {
    return `${entryName}: unclosed tag at end of XML`;
  }
  if (stack.length > 0) {
    return `${entryName}: unclosed tag(s): ${stack.slice(-3).join(", ")}`;
  }
  if (rootCount !== 1) {
    return `${entryName}: expected exactly 1 root element, found ${rootCount}`;
  }
  return null;
}

/** Resolves an OOXML .rels Target relative to its owning .rels file path. */
function resolveOoxmlRelTarget(relsEntryPath: string, rawTarget: string): string {
  const normalizedTarget = rawTarget.replace(/\\/g, "/");
  if (normalizedTarget.startsWith("/")) {
    return path.posix.normalize(normalizedTarget).replace(/^\/+/, "");
  }
  const parts = relsEntryPath.split("/");
  const baseDir =
    parts.length === 2 && parts[0] === "_rels"
      ? ""
      : parts.slice(0, -2).join("/");
  return path.posix.normalize(baseDir ? `${baseDir}/${normalizedTarget}` : normalizedTarget).replace(/^\/+/, "");
}

/**
 * Post-processes PPTX ZIP buffers generated by PptxGenJS to fix known ECMA-376 /
 * cross-device Office compatibility defects:
 * 1. Removes orphan `<c:axId>` references inside 2D charts (e.g., PptxGenJS emits 3
 *    `<c:axId>` tags in `<c:barChart>` when only 2 axes exist, causing PowerPoint/Android
 *    Office to reject the deck as corrupted!).
 * 2. Normalizes absolute `/ppt/...` relationship targets in `ppt/.../_rels/*.rels` to
 *    standard relative OPC paths (`../charts/chart1.xml`, etc.).
 * 3. Replaces zero-height table rows (`<a:tr h="0">`) with valid positive EMU height.
 * 4. Removes zero-width line declarations (`<a:ln w="0">`) where invalid.
 * 5. Repacks cleanly as standard PKZIP DEFLATE (DOS platform) for universal compatibility.
 */
export async function normalizeAndRepairPptxBuffer(rawBuffer: Buffer): Promise<Buffer> {
  const zip = await JSZip.loadAsync(rawBuffer);
  const entryNames = Object.keys(zip.files);

  // 1. Repair chart XML files (strip phantom <c:axId> referencing non-existent axes)
  for (const name of entryNames) {
    if (/^ppt\/charts\/chart\d+\.xml$/i.test(name)) {
      const xml = await zip.files[name].async("text");
      // Collect all real axis IDs declared inside catAx, valAx, dateAx, serAx
      const declaredAxes = new Set<string>();
      const axisBlockRe = /<c:(?:catAx|valAx|dateAx|serAx)\b[\s\S]*?<c:axId\s+val="([^"]+)"\s*\/>/g;
      let m: RegExpExecArray | null;
      while ((m = axisBlockRe.exec(xml)) !== null) {
        declaredAxes.add(m[1]);
      }

      let repaired = xml;
      if (declaredAxes.size > 0) {
        repaired = repaired.replace(
          /(<c:(?:barChart|lineChart|areaChart|scatterChart|bubbleChart|radarChart)\b[\s\S]*?<\/c:(?:barChart|lineChart|areaChart|scatterChart|bubbleChart|radarChart)>)/g,
          (chartBlock) =>
            chartBlock.replace(/<c:axId\s+val="([^"]+)"\s*\/>/g, (full, idVal) =>
              declaredAxes.has(idVal) ? full : ""
            )
        );
      }
      if (repaired !== xml) {
        zip.file(name, repaired);
      }
    }
  }

  // 2. Normalize leading-slash Targets in .rels files (e.g. Target="/ppt/charts/chart1.xml" -> Target="../charts/chart1.xml")
  for (const name of entryNames) {
    if (name.endsWith(".rels")) {
      const xml = await zip.files[name].async("text");
      const parts = name.split("/");
      const baseDir =
        parts.length === 2 && parts[0] === "_rels"
          ? ""
          : parts.slice(0, -2).join("/");

      const repaired = xml.replace(
        /(<Relationship\b[^>]*\bTarget=")(\/[^"]+)("[^>]*>)/g,
        (full, prefix: string, absTarget: string, suffix: string) => {
          if (/TargetMode="External"/i.test(full)) return full;
          const cleanAbs = absTarget.replace(/^\/+/, "");
          const relTarget = baseDir
            ? path.posix.relative(baseDir, cleanAbs)
            : cleanAbs;
          return `${prefix}${relTarget}${suffix}`;
        }
      );
      if (repaired !== xml) {
        zip.file(name, repaired);
      }
    }
  }

  // 3. Repair zero-height table rows (<a:tr h="0">) & any illegal XML control chars in slides
  for (const name of entryNames) {
    if (/^ppt\/slides\/slide\d+\.xml$/i.test(name)) {
      const xml = await zip.files[name].async("text");
      const repaired = xml
        .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F\uFFFE\uFFFF]/g, "")
        .replace(/<a:tr\s+h="0"/g, '<a:tr h="370840"')
        .replace(/<a:ln\s+w="0"\b/g, '<a:ln w="12700"');
      if (repaired !== xml) {
        zip.file(name, repaired);
      }
    }
  }

  const out = await zip.generateAsync({
    type: "nodebuffer",
    compression: "DEFLATE",
    compressionOptions: { level: 6 },
    platform: "DOS",
  });
  return Buffer.from(out);
}

/**
 * Validates OOXML ZIP archive integrity, required package parts, XML well-formedness,
 * and OPC relationship target resolution.
 */
async function validateOoxmlPackage(
  buffer: Buffer,
  requiredFiles: string[],
  requiredPrefix: string,
  formatLabel: string
): Promise<{
  zip: JSZip;
  entryNames: Set<string>;
  errors: string[];
  checks: Array<{ name: string; passed: boolean; detail: string }>;
}> {
  const errors: string[] = [];
  const checks: Array<{ name: string; passed: boolean; detail: string }> = [];

  const isPkZip =
    buffer.length >= 4 &&
    buffer[0] === 0x50 &&
    buffer[1] === 0x4b &&
    buffer[2] === 0x03 &&
    buffer[3] === 0x04;
  checks.push({
    name: "ZIP Header Signature",
    passed: isPkZip,
    detail: isPkZip ? "Valid PK\\x03\\x04 archive signature" : "Missing ZIP header signature",
  });
  if (!isPkZip) {
    errors.push(`${formatLabel} file does not start with valid ZIP signature (PK\\x03\\x04).`);
    return { zip: new JSZip(), entryNames: new Set(), errors, checks };
  }

  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(buffer);
  } catch (err) {
    const msg = `Invalid or truncated ZIP archive: ${err instanceof Error ? err.message : String(err)}`;
    errors.push(msg);
    checks.push({ name: "ZIP Archive Integrity", passed: false, detail: msg });
    return { zip: new JSZip(), entryNames: new Set(), errors, checks };
  }

  const entryNames = new Set(Object.keys(zip.files).filter((k) => !zip.files[k].dir));
  checks.push({
    name: "ZIP Archive Integrity",
    passed: entryNames.size > 0,
    detail: `Opened cleanly with ${entryNames.size} packaged file(s)`,
  });

  // Check required OOXML entries
  const missing = requiredFiles.filter((req) => !entryNames.has(req));
  const hasPrefixed = Array.from(entryNames).some((k) => k.startsWith(requiredPrefix));
  const structureOk = missing.length === 0 && hasPrefixed;
  checks.push({
    name: "OOXML Required Parts",
    passed: structureOk,
    detail: structureOk
      ? `All core ${formatLabel} parts present`
      : `Missing: ${[...missing, ...(hasPrefixed ? [] : [`${requiredPrefix}*`])].join(", ")}`,
  });
  if (!structureOk) {
    errors.push(
      `${formatLabel} is missing required OOXML parts: ${[
        ...missing,
        ...(hasPrefixed ? [] : [`${requiredPrefix}*`]),
      ].join(", ")}`
    );
  }

  // Strict XML well-formedness & relationship target verification across ALL xml/rels entries
  let xmlCount = 0;
  let relsCount = 0;
  for (const name of entryNames) {
    if (name.endsWith(".xml") || name.endsWith(".rels")) {
      xmlCount += 1;
      const content = await zip.files[name].async("text");
      const xmlErr = checkXmlWellFormed(content, name);
      if (xmlErr) {
        errors.push(xmlErr);
      }

      if (name.endsWith(".rels")) {
        relsCount += 1;
        const relRe = /<Relationship\b([^>]+)\/>/g;
        let rm: RegExpExecArray | null;
        while ((rm = relRe.exec(content)) !== null) {
          const attrs = rm[1];
          if (/TargetMode\s*=\s*"External"/i.test(attrs)) continue;
          const targetMatch = attrs.match(/\bTarget\s*=\s*"([^"]+)"/);
          if (!targetMatch) continue;
          const rawTarget = targetMatch[1];
          if (/^https?:\/\//i.test(rawTarget) || rawTarget.startsWith("mailto:")) continue;
          const resolved = resolveOoxmlRelTarget(name, rawTarget);
          if (!entryNames.has(resolved)) {
            errors.push(`Broken relationship in ${name}: Target="${rawTarget}" -> "${resolved}" not found in archive`);
          }
        }
      }
    }
  }

  checks.push({
    name: "Strict XML & Relationship Verification",
    passed: errors.length === 0,
    detail:
      errors.length === 0
        ? `Verified ${xmlCount} XML/rels files and ${relsCount} relationship tables`
        : errors[0],
  });

  return { zip, entryNames, errors, checks };
}

/**
 * MANDATORY SERVER-SIDE DOCUMENT VALIDATOR.
 * Inspects the actual binary buffer before returning or saving any document to guarantee
 * cross-device openability (Windows, macOS, Android, iOS, Microsoft Office, LibreOffice, PDF readers).
 */
export async function validateDocumentBuffer(
  buffer: Buffer,
  format: SupportedDocFormat
): Promise<DocumentValidationResult> {
  const errors: string[] = [];
  const checks: Array<{ name: string; passed: boolean; detail: string }> = [];
  const metrics: DocumentValidationResult["metrics"] = {};

  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    return {
      valid: false,
      format,
      sizeBytes: 0,
      sha256: "",
      signature: "EMPTY",
      checks: [{ name: "Non-Empty Binary", passed: false, detail: "Generated buffer is empty (0 bytes)" }],
      errors: ["Generated file buffer is empty (0 bytes)."],
      metrics,
    };
  }

  const sizeBytes = buffer.length;
  const sha256 = sha256Buffer(buffer);
  const signature = inspectBinarySignature(buffer);
  checks.push({
    name: "Non-Empty Binary",
    passed: sizeBytes > 0,
    detail: `${sizeBytes.toLocaleString()} bytes (${signature})`,
  });

  // 1. PPTX VALIDATION
  if (format === "pptx") {
    const pkg = await validateOoxmlPackage(
      buffer,
      [
        "[Content_Types].xml",
        "_rels/.rels",
        "ppt/presentation.xml",
        "ppt/_rels/presentation.xml.rels",
      ],
      "ppt/slides/slide",
      "PPTX"
    );
    checks.push(...pkg.checks);
    errors.push(...pkg.errors);
    metrics.zipEntryCount = pkg.entryNames.size;

    if (pkg.entryNames.size > 0) {
      const hasLayout = Array.from(pkg.entryNames).some((k) => /^ppt\/slideLayouts\/slideLayout\d+\.xml$/i.test(k));
      const hasMaster = Array.from(pkg.entryNames).some((k) => /^ppt\/slideMasters\/slideMaster\d+\.xml$/i.test(k));
      const slideFiles = Array.from(pkg.entryNames)
        .filter((k) => /^ppt\/slides\/slide\d+\.xml$/i.test(k))
        .sort();
      metrics.slideCount = slideFiles.length;

      checks.push({
        name: "Slide Layouts & Masters",
        passed: hasLayout && hasMaster && slideFiles.length >= 1,
        detail: `${slideFiles.length} slide(s), master=${hasMaster ? "ok" : "missing"}, layout=${hasLayout ? "ok" : "missing"}`,
      });
      if (!hasLayout || !hasMaster || slideFiles.length === 0) {
        errors.push("PPTX is missing valid slide master, slide layout, or slides.");
      }

      // Verify chart XML has no orphan axId & slides have readable text
      let totalWords = 0;
      for (const sf of slideFiles) {
        const xml = await pkg.zip.files[sf].async("text");
        if (/<a:tr\s+h="0"/.test(xml)) {
          errors.push(`${sf} contains zero-height table row (<a:tr h="0">).`);
        }
        const texts = Array.from(xml.matchAll(/<a:t[^>]*>([\s\S]*?)<\/a:t>/g)).map((m) => m[1]);
        totalWords += texts.join(" ").trim().split(/\s+/).filter(Boolean).length;
      }
      metrics.wordCount = totalWords;

      for (const cf of Array.from(pkg.entryNames).filter((k) => /^ppt\/charts\/chart\d+\.xml$/i.test(k))) {
        const cXml = await pkg.zip.files[cf].async("text");
        const declaredAxes = new Set<string>();
        const axRe = /<c:(?:catAx|valAx|dateAx|serAx)\b[\s\S]*?<c:axId\s+val="([^"]+)"\s*\/>/g;
        let am: RegExpExecArray | null;
        while ((am = axRe.exec(cXml)) !== null) declaredAxes.add(am[1]);
        const plotMatch = cXml.match(/<c:(?:barChart|lineChart|areaChart)\b[\s\S]*?<\/c:(?:barChart|lineChart|areaChart)>/);
        if (plotMatch && declaredAxes.size > 0) {
          const refs = Array.from(plotMatch[0].matchAll(/<c:axId\s+val="([^"]+)"\s*\/>/g)).map((m) => m[1]);
          const orphan = refs.filter((id) => !declaredAxes.has(id));
          if (orphan.length > 0) {
            errors.push(`${cf} references non-existent axis ID(s): ${orphan.join(", ")}`);
          }
        }
      }

      checks.push({
        name: "PPTX Slide Content & Chart Schema",
        passed: totalWords > 0 && !errors.some((e) => e.includes("axis") || e.includes("zero-height")),
        detail: `${slideFiles.length} slide(s) parsed cleanly (${totalWords} words)`,
      });
    }
  }

  // 2. DOCX VALIDATION
  else if (format === "docx") {
    const pkg = await validateOoxmlPackage(
      buffer,
      [
        "[Content_Types].xml",
        "_rels/.rels",
        "word/document.xml",
      ],
      "word/",
      "DOCX"
    );
    checks.push(...pkg.checks);
    errors.push(...pkg.errors);
    metrics.zipEntryCount = pkg.entryNames.size;

    try {
      const [rawRes, htmlRes] = await Promise.all([
        mammoth.extractRawText({ buffer }),
        mammoth.convertToHtml({ buffer }),
      ]);
      const words = rawRes.value.trim().split(/\s+/).filter(Boolean).length;
      metrics.wordCount = words;
      const ok = words > 0 || htmlRes.value.trim().length > 0;
      checks.push({
        name: "DOCX Parser Reopen (Mammoth)",
        passed: ok,
        detail: ok ? `Reopened cleanly (${words} words extracted)` : "No readable text found in DOCX",
      });
      if (!ok) errors.push("DOCX reopened with zero readable content.");
    } catch (err) {
      const msg = `DOCX failed parser reopen: ${err instanceof Error ? err.message : String(err)}`;
      errors.push(msg);
      checks.push({ name: "DOCX Parser Reopen (Mammoth)", passed: false, detail: msg });
    }
  }

  // 3. XLSX VALIDATION
  else if (format === "xlsx") {
    const pkg = await validateOoxmlPackage(
      buffer,
      [
        "[Content_Types].xml",
        "_rels/.rels",
        "xl/workbook.xml",
        "xl/_rels/workbook.xml.rels",
      ],
      "xl/worksheets/sheet",
      "XLSX"
    );
    checks.push(...pkg.checks);
    errors.push(...pkg.errors);
    metrics.zipEntryCount = pkg.entryNames.size;

    try {
      const wb = new ExcelJS.Workbook();
      await wb.xlsx.load(buffer as unknown as Parameters<ExcelJS.Xlsx["load"]>[0]);
      let rowCount = 0;
      let formulaCount = 0;
      wb.eachSheet((ws) => {
        ws.eachRow({ includeEmpty: false }, (row) => {
          rowCount += 1;
          row.eachCell((cell) => {
            if (cell.value && typeof cell.value === "object" && "formula" in cell.value) {
              formulaCount += 1;
            }
          });
        });
      });
      metrics.sheetCount = wb.worksheets.length;
      metrics.rowCount = rowCount;
      metrics.formulaCount = formulaCount;
      const ok = wb.worksheets.length >= 1 && rowCount >= 1;
      checks.push({
        name: "XLSX Workbook Reload (ExcelJS)",
        passed: ok,
        detail: `${wb.worksheets.length} sheet(s), ${rowCount} row(s), ${formulaCount} formula(s)`,
      });
      if (!ok) errors.push("XLSX workbook has no worksheets or rows.");
    } catch (err) {
      const msg = `XLSX failed ExcelJS reload: ${err instanceof Error ? err.message : String(err)}`;
      errors.push(msg);
      checks.push({ name: "XLSX Workbook Reload (ExcelJS)", passed: false, detail: msg });
    }
  }

  // 4. PDF VALIDATION
  else if (format === "pdf") {
    const hasHeader = buffer.subarray(0, 5).toString("ascii") === "%PDF-";
    const tailText = buffer.subarray(Math.max(0, buffer.length - 2048)).toString("latin1");
    const hasEof = tailText.includes("%%EOF");
    checks.push({
      name: "PDF Header & EOF Trailer",
      passed: hasHeader && hasEof,
      detail: hasHeader && hasEof ? `Valid ${signature} with %%EOF trailer` : "Invalid PDF header or missing %%EOF",
    });
    if (!hasHeader || !hasEof) {
      errors.push("PDF is missing %PDF- header or %%EOF trailer.");
    }

    try {
      const loaded = await PDFDocument.load(buffer, { ignoreEncryption: true });
      const pageCount = loaded.getPageCount();
      metrics.pageCount = pageCount;
      checks.push({
        name: "PDF Structure Reload (pdf-lib)",
        passed: pageCount >= 1,
        detail: `Loaded cleanly (${pageCount} page${pageCount === 1 ? "" : "s"})`,
      });
      if (pageCount < 1) errors.push("PDF contains 0 pages.");
    } catch (err) {
      const msg = `PDF failed pdf-lib reload: ${err instanceof Error ? err.message : String(err)}`;
      errors.push(msg);
      checks.push({ name: "PDF Structure Reload (pdf-lib)", passed: false, detail: msg });
    }

    // Secondary cross-parser check using pdfjs-dist (catches broken content streams)
    try {
      const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
      const task = pdfjs.getDocument({ data: new Uint8Array(buffer), useSystemFonts: true });
      const pdf = await task.promise;
      const firstPage = await pdf.getPage(1);
      const tc = await firstPage.getTextContent();
      const firstPageWords = (tc.items as Array<{ str?: string }>)
        .map((it) => it.str || "")
        .join(" ")
        .trim()
        .split(/\s+/)
        .filter(Boolean).length;
      metrics.pageCount = pdf.numPages;
      metrics.wordCount = firstPageWords;
      await task.destroy();
      checks.push({
        name: "PDF Rendering Parser (PDF.js)",
        passed: pdf.numPages >= 1,
        detail: `Parsed ${pdf.numPages} page(s) cleanly in PDF.js`,
      });
    } catch (err) {
      const msg = `PDF.js failed to open PDF: ${err instanceof Error ? err.message : String(err)}`;
      errors.push(msg);
      checks.push({ name: "PDF Rendering Parser (PDF.js)", passed: false, detail: msg });
    }
  }

  // 5. CSV VALIDATION
  else if (format === "csv") {
    const raw = buffer.toString("utf8").replace(/^\uFEFF/, "");
    const parsed = Papa.parse<string[]>(raw, { skipEmptyLines: true });
    const rowCount = parsed.data.length;
    metrics.rowCount = rowCount;
    const fatalErrors = (parsed.errors || []).filter((e) => e.type === "Quotes" || e.type === "Delimiter");
    const ok = rowCount >= 1 && fatalErrors.length === 0;
    checks.push({
      name: "CSV Structure & UTF-8 Encoding",
      passed: ok,
      detail: ok ? `${rowCount} row(s) parsed cleanly` : fatalErrors[0]?.message || "Empty CSV",
    });
    if (!ok) errors.push(fatalErrors[0]?.message || "CSV contains no readable rows.");
  }

  // 6. JSON VALIDATION
  else if (format === "json") {
    try {
      JSON.parse(buffer.toString("utf8"));
      checks.push({ name: "JSON Parse Check", passed: true, detail: "Valid JSON document" });
    } catch (err) {
      const msg = `Invalid JSON: ${err instanceof Error ? err.message : String(err)}`;
      errors.push(msg);
      checks.push({ name: "JSON Parse Check", passed: false, detail: msg });
    }
  }

  // 7. XML VALIDATION
  else if (format === "xml") {
    const xmlErr = checkXmlWellFormed(buffer.toString("utf8"), "document.xml");
    checks.push({
      name: "XML Well-Formedness",
      passed: !xmlErr,
      detail: xmlErr || "Valid XML 1.0 structure",
    });
    if (xmlErr) errors.push(xmlErr);
  }

  // 8. ODT / ODS / ODP VALIDATION
  else if (format === "odt" || format === "ods" || format === "odp") {
    const pkg = await validateOoxmlPackage(
      buffer,
      ["mimetype", "META-INF/manifest.xml", "content.xml"],
      "content.xml",
      format.toUpperCase()
    );
    checks.push(...pkg.checks);
    errors.push(...pkg.errors);
    metrics.zipEntryCount = pkg.entryNames.size;
  }

  // 9. RTF VALIDATION
  else if (format === "rtf") {
    const text = buffer.toString("utf8").trim();
    const ok = text.startsWith("{\\rtf") && text.endsWith("}");
    checks.push({
      name: "RTF Envelope Check",
      passed: ok,
      detail: ok ? "Valid {\\rtf1 ...} container" : "Missing RTF header/closing brace",
    });
    if (!ok) errors.push("Invalid RTF document container.");
  }

  // 10. HTML / TXT / MD VALIDATION
  else {
    const text = buffer.toString("utf8").trim();
    const words = text.split(/\s+/).filter(Boolean).length;
    metrics.wordCount = words;
    const ok = text.length > 0;
    checks.push({
      name: `${format.toUpperCase()} UTF-8 Content`,
      passed: ok,
      detail: ok ? `Valid UTF-8 (${words} words)` : "Document text is empty",
    });
    if (!ok) errors.push(`${format.toUpperCase()} file is empty.`);
  }

  return {
    valid: errors.length === 0,
    format,
    sizeBytes,
    sha256,
    signature,
    checks,
    errors,
    metrics,
  };
}
