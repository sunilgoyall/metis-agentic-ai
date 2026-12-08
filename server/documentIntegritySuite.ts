import fs from "fs";
import os from "os";
import path from "path";
import {
  buildDocxFromStructuredSpec,
  buildOdpFromDeckSpec,
  buildOdsFromSheets,
  buildPdfFromStructuredSpec,
  buildPptxFromDeckSpec,
  buildXlsxFromWorkbookSpec,
  extractDocumentContent,
  renderStructuredSpecToFormat,
  type PresentationDeckSpec,
  type SpreadsheetWorkbookSpec,
  type StructuredDocumentSpec,
  type SupportedDocFormat,
} from "./documentEngine.ts";
import {
  sha256Buffer,
  validateDocumentBuffer,
  type DocumentValidationResult,
} from "./documentValidator.ts";

/** Valid 4x4 Royal Blue PNG binary (verified PNG magic bytes + IHDR/IDAT/IEND). */
const SAMPLE_PNG_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAQAAAAECAYAAACp8Z5+AAAAFElEQVR4nGP4z8DwH4b/M2CAAQAAzQ8B/4W4s2wAAAAASUVORK5CYII=";

export interface FormatIntegrityReport {
  format: SupportedDocFormat;
  passed: boolean;
  sizeBytes: number;
  signature: string;
  durationMs: number;
  diskRoundTripOk: boolean;
  reopenContentOk: boolean;
  checks: DocumentValidationResult["checks"];
  metrics: DocumentValidationResult["metrics"];
  errors: string[];
}

export interface DocumentIntegritySuiteReport {
  passed: boolean;
  totalFormats: number;
  passedFormats: number;
  failedFormats: number;
  totalDurationMs: number;
  testedAt: string;
  results: FormatIntegrityReport[];
}

function buildComprehensiveTestSpec(): StructuredDocumentSpec {
  return {
    title: "Metis Document Integrity & Multilingual Verification Report",
    subtitle: "Automated QA — Special Chars (& < > \" ' € ₹ %) & Multilingual (हिन्दी · Café · 日本語)",
    author: "Metis Document Studio QA",
    date: new Date().toLocaleDateString("en-US", {
      year: "numeric",
      month: "long",
      day: "numeric",
    }),
    style: "Technical",
    summary:
      "End-to-end validation covering multi-page typography, tables, embedded PNG imagery, special XML characters (& < > \" '), and multilingual text (Café, résumé, हिन्दी, 日本語).",
    includeCoverPage: true,
    includeToc: true,
    headerText: "Metis Integrity Verification Suite",
    footerText: "Verified Binary Output",
    includePageNumbers: true,
    sections: [
      {
        heading: "1. Executive Architecture & Standards",
        level: 1,
        paragraphs: [
          "This report verifies structural validity across PDF, DOCX, PPTX, XLSX, CSV, TXT, MD, HTML, JSON, XML, RTF, and OpenDocument formats. Special entities such as R&D <2026> \"Alpha\" & 'Beta' must remain intact.",
          "Multilingual validation string: Café résumé naïve · भारतीय संविधान (हिन्दी) · 品質検証 (日本語) · Budget €42,500 / ₹3,50,000.",
          "Every generated artifact must pass binary magic-byte inspection, archive integrity checks, strict XML 1.0 well-formedness, OPC relationship target validation, disk readback hash equality, and third-party parser reopening.",
        ],
        bullets: [
          "Binary-safe ArrayBuffer -> typed Blob downloads with MIME and signature checks",
          "OOXML chart axis repair and relative OPC relationship targets",
          "Atomic disk writes with post-write SHA-256 verification",
        ],
        diagramSteps: ["Input Spec", "Library Render", "OOXML Normalize", "Validate", "Verified Export"],
        callout: "All formats undergo automated validation before any file is marked ready for download.",
      },
      {
        heading: "2. Cross-Device Compatibility Matrix",
        level: 1,
        paragraphs: [
          "Modern enterprise and personal workflows span Windows, macOS, Linux, Android, and iOS viewers. Table structures below test header styling, cell borders, alternating shading, and escaped characters.",
          "Consistent cross-device openability requires standard PKZIP compression, non-zero table row heights, valid cell coordinates, and standard PDF cross-reference tables.",
        ],
        table: {
          caption: "Table 1: Verified Format Matrix & Standards",
          headers: ["Format", "Standard", "Signature", "Target Readers"],
          rows: [
            ["PPTX", "ECMA-376 PresentationML", "PK\\x03\\x04", "PowerPoint, LibreOffice, Android Office"],
            ["DOCX", "ECMA-376 WordprocessingML", "PK\\x03\\x04", "Word, Google Docs, LibreOffice"],
            ["PDF", "ISO 32000-1 (PDF 1.7)", "%PDF-1.7", "Acrobat, Chrome, Apple Preview, Android"],
            ["XLSX", "ECMA-376 SpreadsheetML", "PK\\x03\\x04", "Excel, Google Sheets, Calc"],
            ["CSV", "RFC 4180 + UTF-8 BOM", "UTF-8-BOM", "Excel, Sheets, Python, SQL"],
          ],
        },
        codeBlock: {
          language: "typescript",
          code: "const result = await validateDocumentBuffer(buffer, 'pptx');\nif (!result.valid) throw new Error(result.errors.join('; '));",
        },
      },
      {
        heading: "3. Extended Multi-Page Content Verification",
        level: 1,
        paragraphs: [
          "Multi-page pagination ensures headers, footers, page numbering, and section flow never clip or produce malformed content streams on page transitions.",
          "When rendering longer analytical documents (3+ pages), each page break maintains clean margins, readable typography, balanced line spacing, and non-overlapping footers.",
          "Embedded raster graphics (PNG/JPEG) are validated by magic bytes prior to insertion so corrupted image buffers can never break downstream document packaging.",
        ],
        bullets: [
          "Page 1: Styled cover page with title, subtitle, summary, and metadata",
          "Page 2: Structured Table of Contents with clean hierarchy",
          "Page 3+: Body sections, flow diagrams, comparison table, code block, and embedded PNG figure",
        ],
      },
    ],
  };
}

function buildComprehensiveDeckSpec(): PresentationDeckSpec {
  return {
    title: "Delimitation Bill 2026: Constitutional & Data Overview",
    subtitle: "5-Slide Verification Deck — Tables, Charts, Diagrams & Multilingual Text (हिन्दी · Café)",
    topic: "Delimitation Bill",
    audience: "Policy Makers & Analysts",
    style: "Corporate",
    colorScheme: "Royal Blue",
    slides: [
      {
        slideNumber: 1,
        title: "Delimitation Bill 2026: Overview",
        subtitle: "Electoral Constituency Restructuring & Constitutional Mandate (Articles 82 & 170)",
        layout: "title",
        speakerNotes: "Introduce the constitutional foundation and objectives of the Delimitation Bill.",
      },
      {
        slideNumber: 2,
        title: "Constitutional Framework & Key Milestones",
        subtitle: "Historical timeline from 1952 to post-2026 census projections",
        layout: "diagram",
        diagramSteps: ["1952 First Act", "1976 42nd Amend.", "2002 84th Amend.", "2026 Freeze Lift"],
        bullets: [
          "Articles 82 & 170 govern Lok Sabha & State Assembly seat allocation",
          "Special symbols test: 100% transparent & <verified> \"fairness\" — हिन्दी समर्थन",
        ],
        speakerNotes: "Walk through the four historical milestones and constitutional articles.",
      },
      {
        slideNumber: 3,
        title: "Comparative Analysis: 2002 vs 2026",
        layout: "table",
        table: {
          headers: ["Dimension", "2002 Framework", "2026 Proposed Scope"],
          rows: [
            ["Census Base", "2001 Census (Boundary only)", "Post-2026 Census Population"],
            ["Seat Cap", "Frozen at 543 Lok Sabha", "Under constitutional review"],
            ["Women's Reservation", "Not enacted", "33% reservation linked to delimitation"],
            ["GIS Mapping", "Manual & hybrid", "Digital geospatial boundary verification"],
          ],
        },
        speakerNotes: "Contrast the 2002 delimitation exercise with the upcoming 2026 framework.",
      },
      {
        slideNumber: 4,
        title: "Projected Regional Representation Index",
        subtitle: "Illustrative population growth impact across regional cohorts",
        layout: "chart",
        chart: {
          type: "bar",
          title: "Projected Growth Index by Region",
          seriesName: "Growth Index",
          labels: ["North", "West", "East", "South"],
          values: [142, 128, 121, 108],
        },
        bullets: [
          "Demographic divergence highlights the need for federal consensus",
          "Balanced representation safeguards both equity & population proportionality",
        ],
        speakerNotes: "Highlight the bar chart comparing regional growth indices.",
      },
      {
        slideNumber: 5,
        title: "Conclusion & Policy Way Forward",
        subtitle: "Building federal consensus & transparent geospatial governance",
        layout: "conclusion",
        bullets: [
          "Establish an independent, data-transparent Delimitation Commission",
          "Balance population proportionality with incentivized demographic governance",
          "Enable public audit & digital GIS boundary review",
        ],
        speakerNotes: "Summarize key policy takeaways and open the floor for questions.",
      },
    ],
  };
}

function buildComprehensiveWorkbookSpec(): SpreadsheetWorkbookSpec {
  return {
    title: "Monthly Expense Tracker (QA Verified)",
    description: "Structured monthly budget with live SUM, AVERAGE, and variance formulas",
    sheets: [
      {
        name: "Monthly Expenses",
        headers: ["Category", "Item", "Budget ($)", "Actual ($)", "Variance ($)"],
        rows: [
          ["Housing", "Rent & Maintenance", 1500, 1500, "=C2-D2"],
          ["Utilities", "Electricity, Water & Fiber", 240, 215, "=C3-D3"],
          ["Food", "Groceries & Café", 550, 520, "=C4-D4"],
          ["Transport", "Transit & Fuel", 180, 165, "=C5-D5"],
          ["Healthcare", "Insurance & Wellness", 220, 200, "=C6-D6"],
          ["Savings", "Index Fund & Emergency", 600, 650, "=C7-D7"],
        ],
        formulas: [
          { labelCell: "B9", label: "Total Monthly", cell: "C9", formula: "SUM(C2:C7)", numFmt: "$#,##0.00" },
          { cell: "D9", formula: "SUM(D2:D7)", numFmt: "$#,##0.00" },
          { cell: "E9", formula: "SUM(E2:E7)", numFmt: "$#,##0.00" },
          { labelCell: "B10", label: "Average / Category", cell: "D10", formula: "AVERAGE(D2:D7)", numFmt: "$#,##0.00" },
        ],
      },
      {
        name: "KPI Summary",
        headers: ["Metric", "Formula / Value", "Notes"],
        rows: [
          ["Total Planned Budget", "='Monthly Expenses'!C9", "Cross-sheet reference"],
          ["Total Actual Spend", "='Monthly Expenses'!D9", "Live linked total"],
          ["Net Variance", "='Monthly Expenses'!E9", "Positive = under budget"],
        ],
      },
    ],
  };
}

/**
 * Runs the comprehensive automated Document Integrity Test Suite across all supported formats.
 * Verifies: generation -> validation -> disk write & readback SHA-256 -> parser reopening -> content check.
 */
export async function runDocumentIntegritySuite(
  formatsToTest?: SupportedDocFormat[]
): Promise<DocumentIntegritySuiteReport> {
  const startedAt = Date.now();
  const targetFormats: SupportedDocFormat[] =
    formatsToTest && formatsToTest.length > 0
      ? formatsToTest
      : ["pptx", "docx", "pdf", "xlsx", "csv", "txt", "md", "html", "json", "xml", "rtf", "odt", "ods", "odp"];

  const spec = buildComprehensiveTestSpec();
  const deck = buildComprehensiveDeckSpec();
  const workbook = buildComprehensiveWorkbookSpec();
  const pngBytes = new Uint8Array(Buffer.from(SAMPLE_PNG_BASE64, "base64"));
  const embeddedImages = [
    { label: "Figure 1: Verified Embedded PNG Asset", bytes: pngBytes, mimeType: "image/png" },
  ];

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "metis-doc-qa-"));
  const results: FormatIntegrityReport[] = [];

  try {
    for (const fmt of targetFormats) {
      const t0 = Date.now();
      const errors: string[] = [];
      let buffer: Buffer = Buffer.alloc(0);
      let validation: DocumentValidationResult | null = null;
      let diskRoundTripOk = false;
      let reopenContentOk = false;

      try {
        if (fmt === "pptx") {
          buffer = await buildPptxFromDeckSpec(deck, [
            { slideIndex: 1, dataUri: `data:image/png;base64,${SAMPLE_PNG_BASE64}`, label: "QA Badge" },
          ]);
        } else if (fmt === "docx") {
          buffer = await buildDocxFromStructuredSpec(spec, embeddedImages);
        } else if (fmt === "pdf") {
          buffer = await buildPdfFromStructuredSpec(spec, embeddedImages);
        } else if (fmt === "xlsx") {
          buffer = (await buildXlsxFromWorkbookSpec(workbook)).buffer;
        } else if (fmt === "odp") {
          buffer = await buildOdpFromDeckSpec(deck);
        } else if (fmt === "ods") {
          buffer = await buildOdsFromSheets([
            {
              name: "Expenses",
              rows: [
                ["Category", "Amount"],
                ["Housing", "1500"],
                ["Café & Food", "520"],
              ],
            },
          ]);
        } else {
          buffer = (await renderStructuredSpecToFormat(spec, fmt, embeddedImages)).buffer;
        }

        // Write to disk & read back to simulate full server persistence round-trip
        const diskPath = path.join(tmpDir, `qa_test.${fmt}`);
        fs.writeFileSync(diskPath, buffer);
        const readBack = fs.readFileSync(diskPath);
        diskRoundTripOk =
          readBack.length === buffer.length && sha256Buffer(readBack) === sha256Buffer(buffer);
        if (!diskRoundTripOk) {
          errors.push("Disk write/readback hash mismatch.");
        }

        // Full structural + parser validation on the read-back file
        validation = await validateDocumentBuffer(readBack, fmt);
        if (!validation.valid) {
          errors.push(...validation.errors);
        }

        // Re-extract content to guarantee real-world readability
        const extracted = await extractDocumentContent(readBack, fmt);
        reopenContentOk = Boolean(extracted.text && extracted.text.trim().length >= 20);
        if (!reopenContentOk) {
          errors.push("Reopened file yielded insufficient readable text content.");
        }

        // Extra format assertions
        if (fmt === "pptx" && (validation.metrics.slideCount || 0) < 5) {
          errors.push(`Expected 5 slides in PPTX, found ${validation.metrics.slideCount || 0}.`);
        }
        if (fmt === "pdf" && (validation.metrics.pageCount || 0) < 3) {
          errors.push(`Expected >=3 pages in PDF, found ${validation.metrics.pageCount || 0}.`);
        }
        if (fmt === "xlsx" && (validation.metrics.formulaCount || 0) < 4) {
          errors.push(`Expected >=4 live Excel formulas, found ${validation.metrics.formulaCount || 0}.`);
        }
      } catch (err) {
        errors.push(err instanceof Error ? err.message : String(err));
      }

      results.push({
        format: fmt,
        passed: errors.length === 0 && Boolean(validation?.valid) && diskRoundTripOk && reopenContentOk,
        sizeBytes: buffer.length,
        signature: validation?.signature || "ERROR",
        durationMs: Date.now() - t0,
        diskRoundTripOk,
        reopenContentOk,
        checks: validation?.checks || [],
        metrics: validation?.metrics || {},
        errors,
      });
    }
  } finally {
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch {
      // Ignore temp cleanup errors
    }
  }

  const passedFormats = results.filter((r) => r.passed).length;
  return {
    passed: passedFormats === results.length,
    totalFormats: results.length,
    passedFormats,
    failedFormats: results.length - passedFormats,
    totalDurationMs: Date.now() - startedAt,
    testedAt: new Date().toISOString(),
    results,
  };
}
