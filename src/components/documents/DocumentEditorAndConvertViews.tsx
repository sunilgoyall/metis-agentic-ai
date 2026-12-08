import DOMPurify from "dompurify";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowRightLeft,
  Bold,
  Check,
  Download,
  Edit3,
  Eye,
  FileSearch,
  FileText,
  Heading1,
  Heading2,
  Image as ImageIcon,
  Italic,
  List,
  ListOrdered,
  Loader2,
  MessageSquare,
  RotateCw,
  Save,
  Scissors,
  Send,
  Sparkles,
  Table2,
  Underline,
  Upload,
  Wand2,
} from "lucide-react";
import { useEffect, useRef, useState, type ChangeEvent } from "react";
import {
  analyzeDocuments,
  convertDocumentFiles,
  editDocumentWithAi,
  fetchDocumentPreview,
  renderPdfPagesToImages,
  runPdfOperation,
  saveManualDocument,
  triggerDocumentDownload,
} from "../../lib/documentApi";
import {
  ALL_FORMATS,
  type DocumentItem,
  type SupportedDocFormat,
} from "../../types/documents";
import { MarkdownRenderer } from "../MarkdownRenderer";
import { FormatIcon, formatFileSize } from "./DocumentIcon";

// ---------------------------------------------------------------------------
// 1. DOCUMENT EDITOR VIEW (AI Auto Edit + Manual Rich-Text Studio + PDF Toolkit)
// ---------------------------------------------------------------------------

interface DocumentEditorViewProps {
  documents: DocumentItem[];
  initialDoc?: DocumentItem | null;
  onClearInitialDoc?: () => void;
  onDocumentSaved: (doc: DocumentItem) => void;
  onPreview: (doc: DocumentItem) => void;
}

const AI_EDIT_PRESETS = [
  "Rewrite for clarity, fix all grammar and spelling, and elevate professional tone",
  "Make this resume ATS-friendly with quantified impact bullets and clean section headings",
  "Expand each section with deeper analysis, add a summary table, and improve structure",
  "Convert into a crisp executive report with key takeaways and action items",
  "Simplify technical language so a non-technical stakeholder can follow easily",
];

type PdfOpKind =
  | "merge"
  | "split"
  | "reorder"
  | "delete-pages"
  | "rotate"
  | "watermark"
  | "header-footer"
  | "insert-image"
  | "compress"
  | "images-to-pdf";

export function DocumentEditorView({
  documents,
  initialDoc,
  onClearInitialDoc,
  onDocumentSaved,
  onPreview,
}: DocumentEditorViewProps) {
  const [mode, setMode] = useState<"ai" | "manual" | "pdf">("ai");

  // --- Mode A: AI Automatic Edit ---
  const [aiDocId, setAiDocId] = useState<string>(initialDoc?.id || "");
  const [aiUploadFile, setAiUploadFile] = useState<File | null>(null);
  const [aiInstruction, setAiInstruction] = useState("");
  const [aiOutputFormat, setAiOutputFormat] = useState<SupportedDocFormat | "same">("same");
  const [aiRunning, setAiRunning] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiResult, setAiResult] = useState<{
    document: DocumentItem;
    changeSummary: string;
  } | null>(null);

  // --- Mode B: Integrated Manual Rich-Text & Layout Editor ---
  const editorRef = useRef<HTMLDivElement | null>(null);
  const [manualTitle, setManualTitle] = useState("Untitled Metis Document");
  const [manualFormat, setManualFormat] = useState<SupportedDocFormat>("docx");
  const [fontFamily, setFontFamily] = useState("Inter, system-ui, sans-serif");
  const [fontSize, setFontSize] = useState(11);
  const [lineSpacing, setLineSpacing] = useState(1.45);
  const [marginPt, setMarginPt] = useState(54);
  const [headerText, setHeaderText] = useState("");
  const [footerText, setFooterText] = useState("");
  const [includePageNumbers, setIncludePageNumbers] = useState(true);
  const [watermark, setWatermark] = useState("");
  const [showLivePreview, setShowLivePreview] = useState(false);
  const [manualHtmlSnapshot, setManualHtmlSnapshot] = useState(
    "<h1>Document Title</h1><p>Start typing here, paste rich text, or load any document from My Documents above to edit manually with full formatting and layout controls.</p>"
  );
  const [manualLoadingDoc, setManualLoadingDoc] = useState(false);
  const [manualSaving, setManualSaving] = useState(false);
  const [manualError, setManualError] = useState<string | null>(null);
  const [manualSavedDoc, setManualSavedDoc] = useState<DocumentItem | null>(null);

  // --- Mode C: PDF Toolkit ---
  const [pdfOp, setPdfOp] = useState<PdfOpKind>("watermark");
  const [pdfDocId, setPdfDocId] = useState("");
  const [pdfFiles, setPdfFiles] = useState<File[]>([]);
  const [pageRange, setPageRange] = useState("1-3");
  const [pageOrder, setPageOrder] = useState("2,1,3");
  const [deletePages, setDeletePages] = useState("2");
  const [rotateDegrees, setRotateDegrees] = useState(90);
  const [watermarkText, setWatermarkText] = useState("CONFIDENTIAL");
  const [pdfHeaderText, setPdfHeaderText] = useState("Metis Document Studio");
  const [pdfFooterText, setPdfFooterText] = useState("Prepared with Metis AI");
  const [pdfAddPageNumbers, setPdfAddPageNumbers] = useState(true);
  const [targetPage, setTargetPage] = useState(1);
  const [pdfOutputName, setPdfOutputName] = useState("");
  const [pdfRunning, setPdfRunning] = useState(false);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [pdfResult, setPdfResult] = useState<{
    document: DocumentItem;
    summary: string;
    pageCount: number;
  } | null>(null);

  const pdfDocuments = documents.filter((d) => d.format === "pdf");

  useEffect(() => {
    if (initialDoc) {
      setAiDocId(initialDoc.id);
      if (initialDoc.format === "pdf") {
        setPdfDocId(initialDoc.id);
      }
      setManualTitle(initialDoc.name.replace(/\.[^.]+$/, ""));
      if (
        ["pdf", "docx", "html", "md", "txt", "rtf", "odt"].includes(
          initialDoc.format
        )
      ) {
        setManualFormat(initialDoc.format);
      }
      void loadDocIntoManualEditor(initialDoc.id);
      onClearInitialDoc?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialDoc]);

  useEffect(() => {
    if (mode === "manual" && editorRef.current && !showLivePreview) {
      const clean = DOMPurify.sanitize(manualHtmlSnapshot);
      if (editorRef.current.innerHTML !== clean) {
        editorRef.current.innerHTML = clean;
      }
    }
  }, [mode, showLivePreview, manualHtmlSnapshot]);

  const loadDocIntoManualEditor = async (docId: string) => {
    if (!docId) return;
    setManualLoadingDoc(true);
    setManualError(null);
    try {
      const payload = await fetchDocumentPreview(docId);
      setManualTitle(payload.document.name.replace(/\.[^.]+$/, ""));
      let nextHtml = "";
      if (payload.html) {
        nextHtml = DOMPurify.sanitize(payload.html);
      } else if (payload.text) {
        const safeBlocks = payload.text
          .split(/\n{2,}/)
          .filter((b) => b.trim())
          .map((block) => {
            const escaped = block
              .replace(/&/g, "&amp;")
              .replace(/</g, "&lt;")
              .replace(/>/g, "&gt;")
              .replace(/\n/g, "<br/>");
            return `<p>${escaped}</p>`;
          })
          .join("");
        nextHtml = DOMPurify.sanitize(safeBlocks || "<p></p>");
      } else {
        nextHtml = "<p>Loaded document has binary pages; switch to AI Edit or PDF Toolkit to modify directly, or write replacement content here.</p>";
      }
      setManualHtmlSnapshot(nextHtml);
      if (editorRef.current) {
        editorRef.current.innerHTML = nextHtml;
      }
    } catch (err) {
      setManualError(
        err instanceof Error ? err.message : "Could not load document into editor."
      );
    } finally {
      setManualLoadingDoc(false);
    }
  };

  const execFormat = (command: string, value?: string) => {
    editorRef.current?.focus();
    try {
      document.execCommand(command, false, value);
      if (editorRef.current) {
        setManualHtmlSnapshot(editorRef.current.innerHTML);
      }
    } catch {
      // Ignore unsupported browser commands
    }
  };

  const handleInsertTable = () => {
    const tableHtml =
      '<table style="width:100%;border-collapse:collapse;margin:12px 0;"><thead><tr><th style="border:1px solid #cbd5e1;padding:6px;background:#eff6ff;text-align:left;">Column 1</th><th style="border:1px solid #cbd5e1;padding:6px;background:#eff6ff;text-align:left;">Column 2</th><th style="border:1px solid #cbd5e1;padding:6px;background:#eff6ff;text-align:left;">Column 3</th></tr></thead><tbody><tr><td style="border:1px solid #cbd5e1;padding:6px;">Item A</td><td style="border:1px solid #cbd5e1;padding:6px;">Details</td><td style="border:1px solid #cbd5e1;padding:6px;">Status</td></tr><tr><td style="border:1px solid #cbd5e1;padding:6px;">Item B</td><td style="border:1px solid #cbd5e1;padding:6px;">Details</td><td style="border:1px solid #cbd5e1;padding:6px;">Status</td></tr></tbody></table><p></p>';
    execFormat("insertHTML", tableHtml);
  };

  const handleInsertImageFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        execFormat(
          "insertHTML",
          `<p><img src="${reader.result}" alt="${file.name.replace(/"/g, "")}" style="max-width:100%;height:auto;border-radius:8px;margin:8px 0;" /></p>`
        );
      }
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  const handleRunAiEdit = async () => {
    if (!aiUploadFile && !aiDocId) {
      setAiError("Select a document from My Documents or upload a file to edit.");
      return;
    }
    if (!aiInstruction.trim()) {
      setAiError("Describe how you want Metis to edit the document.");
      return;
    }
    setAiRunning(true);
    setAiError(null);
    setAiResult(null);
    try {
      const res = await editDocumentWithAi({
        file: aiUploadFile,
        docId: aiUploadFile ? undefined : aiDocId,
        instruction: aiInstruction.trim(),
        outputFormat: aiOutputFormat,
      });
      setAiResult({ document: res.document, changeSummary: res.changeSummary });
      if (res.editedHtml) {
        setManualHtmlSnapshot(DOMPurify.sanitize(res.editedHtml));
        setManualTitle(res.document.name.replace(/\.[^.]+$/, ""));
      }
      onDocumentSaved(res.document);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : "AI editing failed.");
    } finally {
      setAiRunning(false);
    }
  };

  const handleSaveManual = async () => {
    const htmlContent = editorRef.current?.innerHTML || manualHtmlSnapshot;
    if (!htmlContent.trim()) {
      setManualError("Document body is empty.");
      return;
    }
    setManualSaving(true);
    setManualError(null);
    setManualSavedDoc(null);
    try {
      const res = await saveManualDocument({
        title: manualTitle.trim() || "Edited Document",
        html: DOMPurify.sanitize(htmlContent),
        format: manualFormat,
        fontSize,
        lineSpacing,
        marginPt,
        headerText: headerText.trim() || undefined,
        footerText: footerText.trim() || undefined,
        includePageNumbers,
        watermark: watermark.trim() || undefined,
      });
      setManualSavedDoc(res.document);
      onDocumentSaved(res.document);
    } catch (err) {
      setManualError(err instanceof Error ? err.message : "Save failed.");
    } finally {
      setManualSaving(false);
    }
  };

  const handleRunPdfOp = async () => {
    setPdfRunning(true);
    setPdfError(null);
    setPdfResult(null);
    try {
      const res = await runPdfOperation({
        operation: pdfOp,
        files: pdfFiles,
        docId: pdfDocId || undefined,
        pageRange,
        pageOrder,
        deletePages,
        rotateDegrees,
        watermarkText,
        headerText: pdfHeaderText,
        footerText: pdfFooterText,
        addPageNumbers: pdfAddPageNumbers,
        targetPage,
        outputName: pdfOutputName.trim() || undefined,
      });
      setPdfResult(res);
      onDocumentSaved(res.document);
    } catch (err) {
      setPdfError(err instanceof Error ? err.message : "PDF operation failed.");
    } finally {
      setPdfRunning(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto space-y-6 pb-12">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="font-editorial text-2xl sm:text-3xl font-semibold text-slate-900 dark:text-white tracking-tight">
            Edit & PDF Studio
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Use natural-language AI editing, fine-tune content in the rich-text layout editor, or run precision PDF page operations.
          </p>
        </div>

        <div className="inline-flex rounded-xl border border-blue-200 dark:border-blue-500/25 bg-white dark:bg-[#0F172A] p-1 gap-1 self-start">
          {(
            [
              { id: "ai", label: "AI Automatic Edit", icon: Wand2 },
              { id: "manual", label: "Manual Rich-Text", icon: Edit3 },
              { id: "pdf", label: "PDF Toolkit", icon: Scissors },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = mode === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setMode(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? "bg-[#1D4ED8] text-white shadow-xs"
                    : "text-slate-600 dark:text-slate-300 hover:bg-blue-50 dark:hover:bg-white/5"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* MODE A: AI AUTOMATIC EDITING */}
      {mode === "ai" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 rounded-2xl border border-blue-100 dark:border-white/10 bg-white dark:bg-[#0F172A] p-5 sm:p-6 space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Choose from My Documents
                </label>
                <select
                  value={aiDocId}
                  onChange={(e) => {
                    setAiDocId(e.target.value);
                    if (e.target.value) setAiUploadFile(null);
                  }}
                  className="w-full rounded-xl border border-slate-200 dark:border-white/12 bg-slate-50 dark:bg-[#0B1220] px-3 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#1D4ED8]"
                >
                  <option value="">-- Select a saved document --</option>
                  {documents.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name} ({d.format.toUpperCase()})
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Or Upload Document to Edit
                </label>
                <label className="flex items-center justify-center gap-2 w-full rounded-xl border border-dashed border-blue-300 dark:border-blue-500/35 bg-blue-50/40 dark:bg-blue-950/20 px-3 py-2.5 text-xs font-medium text-[#1D4ED8] dark:text-cyan-300 hover:bg-blue-50 dark:hover:bg-blue-950/35 cursor-pointer transition-colors">
                  <Upload className="w-4 h-4 shrink-0" />
                  <span className="truncate">
                    {aiUploadFile ? aiUploadFile.name : "Upload PDF, DOCX, XLSX, TXT, MD..."}
                  </span>
                  <input
                    type="file"
                    accept=".pdf,.docx,.xlsx,.pptx,.txt,.md,.html,.rtf,.csv,.json,.xml,.odt,.ods,.odp"
                    onChange={(e) => {
                      const f = e.target.files?.[0] || null;
                      setAiUploadFile(f);
                      if (f) setAiDocId("");
                    }}
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                Editing Instructions
              </label>
              <textarea
                rows={4}
                value={aiInstruction}
                onChange={(e) => setAiInstruction(e.target.value)}
                placeholder='e.g. "Make this resume more professional and ATS-friendly, fix grammar, strengthen bullet points with metrics, and format cleanly."'
                className="w-full rounded-xl border border-slate-200 dark:border-white/12 bg-slate-50 dark:bg-[#0B1220] px-3.5 py-3 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#1D4ED8]"
              />
              <div className="flex flex-wrap gap-1.5 pt-1">
                {AI_EDIT_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setAiInstruction(preset)}
                    className="text-left text-[11px] px-2.5 py-1 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.03] text-slate-600 dark:text-slate-300 hover:border-[#1D4ED8]/40 hover:text-[#1D4ED8] dark:hover:text-cyan-300 transition-colors cursor-pointer"
                  >
                    {preset.slice(0, 52)}...
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-slate-100 dark:border-white/8">
              <div className="flex items-center gap-2">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                  Output Format:
                </span>
                <select
                  value={aiOutputFormat}
                  onChange={(e) =>
                    setAiOutputFormat(e.target.value as SupportedDocFormat | "same")
                  }
                  className="rounded-lg border border-slate-200 dark:border-white/12 bg-slate-50 dark:bg-[#0B1220] px-2.5 py-1.5 text-xs font-semibold text-slate-800 dark:text-white"
                >
                  <option value="same">Keep Original Format</option>
                  {ALL_FORMATS.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.label} — {f.desc}
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="button"
                onClick={handleRunAiEdit}
                disabled={aiRunning}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#1D4ED8] hover:bg-blue-700 disabled:opacity-50 text-white text-sm font-semibold transition-colors cursor-pointer"
              >
                {aiRunning ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Sparkles className="w-4 h-4" />
                )}
                <span>{aiRunning ? "Applying AI Edits..." : "Apply AI Edit"}</span>
              </button>
            </div>

            {aiError && (
              <p className="text-xs text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-500/25 rounded-xl px-3.5 py-2.5">
                {aiError}
              </p>
            )}
          </div>

          <div className="lg:col-span-5 rounded-2xl border border-blue-100 dark:border-white/10 bg-white dark:bg-[#0F172A] p-5 sm:p-6 flex flex-col justify-between">
            {aiResult ? (
              <div className="space-y-4">
                <div className="flex items-start gap-3">
                  <div className="p-2.5 rounded-xl bg-emerald-500/12 text-emerald-600 dark:text-emerald-400">
                    <Check className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold uppercase tracking-wide text-emerald-600 dark:text-emerald-400">
                      Edited Document Ready
                    </p>
                    <h3 className="text-base font-semibold text-slate-900 dark:text-white truncate mt-0.5">
                      {aiResult.document.name}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                      {aiResult.document.format.toUpperCase()} ·{" "}
                      {formatFileSize(aiResult.document.sizeBytes)}
                    </p>
                  </div>
                </div>

                <div className="rounded-xl bg-blue-50/70 dark:bg-blue-950/25 border border-blue-100 dark:border-blue-500/20 p-3.5 text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                  <p className="font-semibold text-[#1D4ED8] dark:text-cyan-300 mb-1">
                    Summary of Changes
                  </p>
                  {aiResult.changeSummary}
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => onPreview(aiResult.document)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-blue-200 dark:border-blue-500/30 text-xs font-semibold text-[#1D4ED8] dark:text-cyan-300 hover:bg-blue-50 dark:hover:bg-blue-950/40 cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    Preview
                  </button>
                  <button
                    type="button"
                    onClick={() => triggerDocumentDownload(aiResult.document)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#1D4ED8] hover:bg-blue-700 text-xs font-semibold text-white cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download
                  </button>
                  <button
                    type="button"
                    onClick={() => setMode("manual")}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-white/12 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/5 cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    Fine-Tune Manually
                  </button>
                </div>
              </div>
            ) : (
              <div className="h-full flex flex-col items-center justify-center text-center py-8 space-y-2.5">
                <div className="p-3 rounded-2xl bg-blue-50 dark:bg-blue-950/40 text-[#1D4ED8] dark:text-cyan-300">
                  <Wand2 className="w-6 h-6" />
                </div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Natural-Language Document Editing
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-xs leading-relaxed">
                  Metis reads your existing PDF, Word, Excel, Markdown, or text file, applies structural and writing improvements, and outputs a clean downloadable file.
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* MODE B: MANUAL RICH-TEXT & LAYOUT EDITOR */}
      {mode === "manual" && (
        <div className="rounded-2xl border border-blue-100 dark:border-white/10 bg-white dark:bg-[#0F172A] overflow-hidden">
          {/* Top Document Bar */}
          <div className="p-4 border-b border-slate-200 dark:border-white/10 flex flex-wrap items-center justify-between gap-3 bg-slate-50/70 dark:bg-[#0B1220]">
            <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[240px]">
              <input
                type="text"
                value={manualTitle}
                onChange={(e) => setManualTitle(e.target.value)}
                placeholder="Document title"
                className="rounded-lg border border-slate-200 dark:border-white/12 bg-white dark:bg-[#0F172A] px-3 py-1.5 text-sm font-semibold text-slate-900 dark:text-white min-w-[200px] flex-1 max-w-xs focus:outline-none focus:border-[#1D4ED8]"
              />
              <select
                defaultValue=""
                onChange={(e) => {
                  if (e.target.value) void loadDocIntoManualEditor(e.target.value);
                }}
                className="rounded-lg border border-slate-200 dark:border-white/12 bg-white dark:bg-[#0F172A] px-2.5 py-1.5 text-xs text-slate-700 dark:text-slate-200"
              >
                <option value="">
                  {manualLoadingDoc ? "Loading document..." : "Load from My Documents..."}
                </option>
                {documents.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  if (editorRef.current) {
                    setManualHtmlSnapshot(editorRef.current.innerHTML);
                  }
                  setShowLivePreview((v) => !v);
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${
                  showLivePreview
                    ? "border-[#1D4ED8] bg-blue-50 dark:bg-blue-950/40 text-[#1D4ED8] dark:text-cyan-300"
                    : "border-slate-200 dark:border-white/12 text-slate-700 dark:text-slate-200"
                }`}
              >
                <Eye className="w-3.5 h-3.5" />
                {showLivePreview ? "Back to Editor" : "Live Preview"}
              </button>

              <select
                value={manualFormat}
                onChange={(e) => setManualFormat(e.target.value as SupportedDocFormat)}
                className="rounded-lg border border-slate-200 dark:border-white/12 bg-white dark:bg-[#0F172A] px-2.5 py-1.5 text-xs font-semibold text-slate-800 dark:text-white"
              >
                <option value="docx">Export DOCX</option>
                <option value="pdf">Export PDF</option>
                <option value="html">Export HTML</option>
                <option value="md">Export MD</option>
                <option value="txt">Export TXT</option>
                <option value="rtf">Export RTF</option>
                <option value="odt">Export ODT</option>
              </select>

              <button
                type="button"
                onClick={handleSaveManual}
                disabled={manualSaving}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-[#1D4ED8] hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
              >
                {manualSaving ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Save className="w-3.5 h-3.5" />
                )}
                <span>Save & Export</span>
              </button>
            </div>
          </div>

          {/* Formatting Toolbar */}
          <div className="px-4 py-2.5 border-b border-slate-200 dark:border-white/10 flex flex-wrap items-center gap-1.5 bg-white dark:bg-[#0F172A]">
            <select
              value={fontFamily}
              onChange={(e) => setFontFamily(e.target.value)}
              aria-label="Font family"
              className="rounded-lg border border-slate-200 dark:border-white/12 bg-slate-50 dark:bg-[#0B1220] px-2 py-1 text-xs text-slate-800 dark:text-white"
            >
              <option value="Inter, system-ui, sans-serif">Sans-Serif (Inter)</option>
              <option value="Georgia, Cambria, serif">Serif (Georgia)</option>
              <option value="'JetBrains Mono', monospace">Monospace</option>
            </select>

            <select
              value={fontSize}
              onChange={(e) => setFontSize(Number(e.target.value))}
              aria-label="Font size"
              className="rounded-lg border border-slate-200 dark:border-white/12 bg-slate-50 dark:bg-[#0B1220] px-2 py-1 text-xs text-slate-800 dark:text-white tabular-nums"
            >
              {[10, 11, 12, 14, 16, 18].map((sz) => (
                <option key={sz} value={sz}>
                  {sz} pt
                </option>
              ))}
            </select>

            <div className="h-5 w-px bg-slate-200 dark:bg-white/10 mx-1" />

            {[
              { icon: Bold, label: "Bold", cmd: "bold" },
              { icon: Italic, label: "Italic", cmd: "italic" },
              { icon: Underline, label: "Underline", cmd: "underline" },
              { icon: AlignLeft, label: "Align Left", cmd: "justifyLeft" },
              { icon: AlignCenter, label: "Align Center", cmd: "justifyCenter" },
              { icon: AlignRight, label: "Align Right", cmd: "justifyRight" },
              { icon: List, label: "Bulleted List", cmd: "insertUnorderedList" },
              { icon: ListOrdered, label: "Numbered List", cmd: "insertOrderedList" },
            ].map((btn) => {
              const Icon = btn.icon;
              return (
                <button
                  key={btn.cmd}
                  type="button"
                  title={btn.label}
                  onClick={() => execFormat(btn.cmd)}
                  className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-blue-50 dark:hover:bg-white/10 hover:text-[#1D4ED8] dark:hover:text-cyan-300 cursor-pointer"
                >
                  <Icon className="w-4 h-4" />
                </button>
              );
            })}

            <div className="h-5 w-px bg-slate-200 dark:bg-white/10 mx-1" />

            <button
              type="button"
              title="Heading 1"
              onClick={() => execFormat("formatBlock", "H1")}
              className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-blue-50 dark:hover:bg-white/10 hover:text-[#1D4ED8] cursor-pointer"
            >
              <Heading1 className="w-4 h-4" />
            </button>
            <button
              type="button"
              title="Heading 2"
              onClick={() => execFormat("formatBlock", "H2")}
              className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-blue-50 dark:hover:bg-white/10 hover:text-[#1D4ED8] cursor-pointer"
            >
              <Heading2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              title="Insert Table"
              onClick={handleInsertTable}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-blue-50 dark:hover:bg-white/10 hover:text-[#1D4ED8] cursor-pointer"
            >
              <Table2 className="w-3.5 h-3.5" />
              Table
            </button>
            <label
              title="Insert Image"
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-blue-50 dark:hover:bg-white/10 hover:text-[#1D4ED8] cursor-pointer"
            >
              <ImageIcon className="w-3.5 h-3.5" />
              Image
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleInsertImageFile}
                className="hidden"
              />
            </label>
          </div>

          {/* Page Layout & Header/Footer Controls */}
          <div className="px-4 py-2.5 border-b border-slate-200 dark:border-white/10 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 bg-slate-50/50 dark:bg-[#0B1220]/70 text-xs">
            <label className="space-y-1">
              <span className="text-[11px] text-slate-500">Margins</span>
              <select
                value={marginPt}
                onChange={(e) => setMarginPt(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0F172A] px-2 py-1 text-slate-800 dark:text-white"
              >
                <option value={36}>Narrow (0.5 in)</option>
                <option value={54}>Standard (0.75 in)</option>
                <option value={72}>Wide (1.0 in)</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-[11px] text-slate-500">Line Spacing</span>
              <select
                value={lineSpacing}
                onChange={(e) => setLineSpacing(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0F172A] px-2 py-1 text-slate-800 dark:text-white"
              >
                <option value={1.15}>1.15</option>
                <option value={1.45}>1.45</option>
                <option value={1.75}>1.75</option>
                <option value={2.0}>2.0</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-[11px] text-slate-500">Header Text</span>
              <input
                type="text"
                value={headerText}
                onChange={(e) => setHeaderText(e.target.value)}
                placeholder="Optional header"
                className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0F172A] px-2 py-1 text-slate-800 dark:text-white"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[11px] text-slate-500">Footer Text</span>
              <input
                type="text"
                value={footerText}
                onChange={(e) => setFooterText(e.target.value)}
                placeholder="Optional footer"
                className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0F172A] px-2 py-1 text-slate-800 dark:text-white"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[11px] text-slate-500">Watermark</span>
              <input
                type="text"
                value={watermark}
                onChange={(e) => setWatermark(e.target.value)}
                placeholder="e.g. DRAFT"
                className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0F172A] px-2 py-1 text-slate-800 dark:text-white"
              />
            </label>
            <label className="flex items-center gap-2 pt-4 cursor-pointer text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={includePageNumbers}
                onChange={(e) => setIncludePageNumbers(e.target.checked)}
                className="rounded border-slate-300 accent-[#1D4ED8]"
              />
              <span>Page Numbers</span>
            </label>
          </div>

          {/* Editable Paper Surface / Live Preview */}
          <div className="p-5 sm:p-8 bg-slate-100/80 dark:bg-[#070B14] min-h-[420px]">
            <div
              className="max-w-3xl mx-auto bg-white text-slate-900 rounded-xl border border-slate-200 shadow-sm relative overflow-hidden"
              style={{
                padding: `${Math.round(marginPt * 0.65)}px`,
                fontFamily,
                fontSize: `${fontSize + 3}px`,
                lineHeight: lineSpacing,
              }}
            >
              {headerText && (
                <div className="text-[11px] text-slate-400 border-b border-slate-200 pb-2 mb-4 flex justify-between">
                  <span>{headerText}</span>
                  <span>{manualTitle}</span>
                </div>
              )}

              {showLivePreview ? (
                <div
                  className="prose prose-slate max-w-none min-h-[320px]"
                  dangerouslySetInnerHTML={{
                    __html: DOMPurify.sanitize(manualHtmlSnapshot),
                  }}
                />
              ) : (
                <div
                  ref={editorRef}
                  contentEditable
                  suppressContentEditableWarning
                  onInput={(e) =>
                    setManualHtmlSnapshot((e.target as HTMLDivElement).innerHTML)
                  }
                  className="prose prose-slate max-w-none min-h-[320px] focus:outline-none"
                />
              )}

              {(footerText || includePageNumbers) && (
                <div className="text-[11px] text-slate-400 border-t border-slate-200 pt-2 mt-6 flex justify-between">
                  <span>{footerText || "Metis Document Studio"}</span>
                  {includePageNumbers && <span>Page 1</span>}
                </div>
              )}
            </div>
          </div>

          {(manualError || manualSavedDoc) && (
            <div className="px-5 py-3.5 border-t border-slate-200 dark:border-white/10 bg-white dark:bg-[#0F172A] flex flex-wrap items-center justify-between gap-3">
              {manualError ? (
                <p className="text-xs text-red-600 dark:text-red-400">{manualError}</p>
              ) : manualSavedDoc ? (
                <>
                  <div className="flex items-center gap-2 text-xs text-emerald-700 dark:text-emerald-300 font-medium">
                    <Check className="w-4 h-4" />
                    <span>
                      Saved {manualSavedDoc.name} ({formatFileSize(manualSavedDoc.sizeBytes)})
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onPreview(manualSavedDoc)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-blue-200 dark:border-blue-500/30 text-xs font-semibold text-[#1D4ED8] dark:text-cyan-300 cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      Preview
                    </button>
                    <button
                      type="button"
                      onClick={() => triggerDocumentDownload(manualSavedDoc)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1D4ED8] text-white text-xs font-semibold cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Download
                    </button>
                  </div>
                </>
              ) : null}
            </div>
          )}
        </div>
      )}

      {/* MODE C: PDF TOOLKIT */}
      {mode === "pdf" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-4 rounded-2xl border border-blue-100 dark:border-white/10 bg-white dark:bg-[#0F172A] p-4 space-y-1.5">
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 px-2 pb-1">
              PDF Operations
            </p>
            {(
              [
                { id: "merge", label: "Merge Multiple PDFs" },
                { id: "split", label: "Split / Extract Pages" },
                { id: "reorder", label: "Reorder Pages" },
                { id: "delete-pages", label: "Delete Pages" },
                { id: "rotate", label: "Rotate Pages" },
                { id: "watermark", label: "Add Watermark" },
                { id: "header-footer", label: "Header, Footer & Page Numbers" },
                { id: "insert-image", label: "Insert Image into PDF" },
                { id: "compress", label: "Compress / Optimize PDF" },
                { id: "images-to-pdf", label: "Convert Images to PDF" },
              ] as Array<{ id: PdfOpKind; label: string }>
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setPdfOp(item.id);
                  setPdfError(null);
                  setPdfResult(null);
                }}
                className={`w-full text-left px-3 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                  pdfOp === item.id
                    ? "bg-[#1D4ED8] text-white"
                    : "text-slate-700 dark:text-slate-300 hover:bg-blue-50 dark:hover:bg-white/5"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="lg:col-span-8 rounded-2xl border border-blue-100 dark:border-white/10 bg-white dark:bg-[#0F172A] p-5 sm:p-6 space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {pdfOp !== "images-to-pdf" && (
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Saved PDF (Optional)
                  </label>
                  <select
                    value={pdfDocId}
                    onChange={(e) => setPdfDocId(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 dark:border-white/12 bg-slate-50 dark:bg-[#0B1220] px-3 py-2 text-sm text-slate-900 dark:text-white"
                  >
                    <option value="">-- Select saved PDF --</option>
                    {pdfDocuments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                  {pdfOp === "merge"
                    ? "Upload 2+ PDFs to Merge"
                    : pdfOp === "images-to-pdf"
                      ? "Upload PNG / JPG Images"
                      : pdfOp === "insert-image"
                        ? "Upload PDF + Image (or Saved PDF + Image)"
                        : "Or Upload PDF File"}
                </label>
                <label className="flex items-center justify-center gap-2 rounded-xl border border-dashed border-blue-300 dark:border-blue-500/35 bg-blue-50/40 dark:bg-blue-950/20 px-3 py-2 text-xs font-medium text-[#1D4ED8] dark:text-cyan-300 cursor-pointer">
                  <Upload className="w-4 h-4 shrink-0" />
                  <span className="truncate">
                    {pdfFiles.length > 0
                      ? `${pdfFiles.length} file(s) selected`
                      : "Choose file(s)"}
                  </span>
                  <input
                    type="file"
                    multiple={
                      pdfOp === "merge" ||
                      pdfOp === "images-to-pdf" ||
                      pdfOp === "insert-image"
                    }
                    accept={
                      pdfOp === "images-to-pdf"
                        ? "image/png,image/jpeg"
                        : pdfOp === "insert-image"
                          ? ".pdf,image/png,image/jpeg"
                          : ".pdf"
                    }
                    onChange={(e) => setPdfFiles(Array.from(e.target.files || []))}
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            {/* Operation-specific parameters */}
            {pdfOp === "split" && (
              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Pages to Extract (e.g. 1-3, 5)
                </span>
                <input
                  type="text"
                  value={pageRange}
                  onChange={(e) => setPageRange(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-white/12 bg-slate-50 dark:bg-[#0B1220] px-3 py-2 text-sm text-slate-900 dark:text-white"
                />
              </label>
            )}

            {pdfOp === "reorder" && (
              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                  New Page Order (comma-separated, e.g. 3,1,2)
                </span>
                <input
                  type="text"
                  value={pageOrder}
                  onChange={(e) => setPageOrder(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-white/12 bg-slate-50 dark:bg-[#0B1220] px-3 py-2 text-sm text-slate-900 dark:text-white"
                />
              </label>
            )}

            {pdfOp === "delete-pages" && (
              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Pages to Remove (e.g. 2, 4-5)
                </span>
                <input
                  type="text"
                  value={deletePages}
                  onChange={(e) => setDeletePages(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-white/12 bg-slate-50 dark:bg-[#0B1220] px-3 py-2 text-sm text-slate-900 dark:text-white"
                />
              </label>
            )}

            {pdfOp === "rotate" && (
              <div className="flex items-center gap-3">
                <RotateCw className="w-4 h-4 text-[#1D4ED8] dark:text-cyan-300" />
                <select
                  value={rotateDegrees}
                  onChange={(e) => setRotateDegrees(Number(e.target.value))}
                  className="rounded-xl border border-slate-200 dark:border-white/12 bg-slate-50 dark:bg-[#0B1220] px-3 py-2 text-sm text-slate-900 dark:text-white"
                >
                  <option value={90}>90° Clockwise</option>
                  <option value={180}>180° Upside Down</option>
                  <option value={270}>270° Counter-Clockwise</option>
                </select>
              </div>
            )}

            {pdfOp === "watermark" && (
              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Watermark Text
                </span>
                <input
                  type="text"
                  value={watermarkText}
                  onChange={(e) => setWatermarkText(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-white/12 bg-slate-50 dark:bg-[#0B1220] px-3 py-2 text-sm text-slate-900 dark:text-white"
                />
              </label>
            )}

            {pdfOp === "header-footer" && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Header Text
                  </span>
                  <input
                    type="text"
                    value={pdfHeaderText}
                    onChange={(e) => setPdfHeaderText(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 dark:border-white/12 bg-slate-50 dark:bg-[#0B1220] px-3 py-2 text-sm text-slate-900 dark:text-white"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Footer Text
                  </span>
                  <input
                    type="text"
                    value={pdfFooterText}
                    onChange={(e) => setPdfFooterText(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 dark:border-white/12 bg-slate-50 dark:bg-[#0B1220] px-3 py-2 text-sm text-slate-900 dark:text-white"
                  />
                </label>
                <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={pdfAddPageNumbers}
                    onChange={(e) => setPdfAddPageNumbers(e.target.checked)}
                    className="accent-[#1D4ED8]"
                  />
                  <span>Add automatic Page X of Y numbering</span>
                </label>
              </div>
            )}

            {pdfOp === "insert-image" && (
              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Target Page Number
                </span>
                <input
                  type="number"
                  min={1}
                  value={targetPage}
                  onChange={(e) => setTargetPage(Math.max(1, Number(e.target.value) || 1))}
                  className="w-32 rounded-xl border border-slate-200 dark:border-white/12 bg-slate-50 dark:bg-[#0B1220] px-3 py-2 text-sm text-slate-900 dark:text-white tabular-nums"
                />
              </label>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-white/8">
              <input
                type="text"
                value={pdfOutputName}
                onChange={(e) => setPdfOutputName(e.target.value)}
                placeholder="Optional output file name..."
                className="rounded-xl border border-slate-200 dark:border-white/12 bg-slate-50 dark:bg-[#0B1220] px-3 py-2 text-xs text-slate-900 dark:text-white min-w-[210px]"
              />

              <button
                type="button"
                onClick={handleRunPdfOp}
                disabled={pdfRunning}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#1D4ED8] hover:bg-blue-700 disabled:opacity-50 text-white text-sm font-semibold cursor-pointer"
              >
                {pdfRunning ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Scissors className="w-4 h-4" />
                )}
                <span>{pdfRunning ? "Processing PDF..." : "Run PDF Operation"}</span>
              </button>
            </div>

            {pdfError && (
              <p className="text-xs text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-500/25 rounded-xl px-3.5 py-2.5">
                {pdfError}
              </p>
            )}

            {pdfResult && (
              <div className="rounded-xl border border-emerald-200 dark:border-emerald-500/25 bg-emerald-50/70 dark:bg-emerald-950/20 p-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">
                    {pdfResult.document.name}
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                    {pdfResult.summary} · {pdfResult.pageCount} page(s) ·{" "}
                    {formatFileSize(pdfResult.document.sizeBytes)}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onPreview(pdfResult.document)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-blue-200 dark:border-blue-500/30 bg-white dark:bg-[#0F172A] text-xs font-semibold text-[#1D4ED8] dark:text-cyan-300 cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    Preview
                  </button>
                  <button
                    type="button"
                    onClick={() => triggerDocumentDownload(pdfResult.document)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1D4ED8] text-white text-xs font-semibold cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download PDF
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// 2. DOCUMENT CONVERSION ENGINE VIEW (All 14 Formats + Images <-> PDF)
// ---------------------------------------------------------------------------

interface DocumentConverterViewProps {
  documents: DocumentItem[];
  onConverted: (doc: DocumentItem) => void;
  onPreview: (doc: DocumentItem) => void;
}

export function DocumentConverterView({
  documents,
  onConverted,
  onPreview,
}: DocumentConverterViewProps) {
  const [selectedDocId, setSelectedDocId] = useState("");
  const [uploadFiles, setUploadFiles] = useState<File[]>([]);
  const [targetFormat, setTargetFormat] = useState<SupportedDocFormat | "png-pages">("docx");
  const [converting, setConverting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [convertedResult, setConvertedResult] = useState<{
    document: DocumentItem;
    formattingNotice: string;
  } | null>(null);
  const [pdfPageImages, setPdfPageImages] = useState<
    Array<{ pageNumber: number; dataUrl: string }>
  >([]);

  const handleConvert = async () => {
    if (uploadFiles.length === 0 && !selectedDocId) {
      setError("Upload one or more files or select a document from My Documents.");
      return;
    }
    setConverting(true);
    setError(null);
    setConvertedResult(null);
    setPdfPageImages([]);

    try {
      if (targetFormat === "png-pages") {
        let source: ArrayBuffer | string;
        if (uploadFiles.length > 0) {
          source = await uploadFiles[0].arrayBuffer();
        } else {
          const doc = documents.find((d) => d.id === selectedDocId);
          if (!doc || doc.format !== "pdf") {
            throw new Error("Please select or upload a PDF file to convert to PNG images.");
          }
          source = `/api/documents/files/${encodeURIComponent(doc.id)}/preview?raw=1`;
        }
        const rendered = await renderPdfPagesToImages(source, {
          maxPages: 25,
          scale: 1.8,
        });
        setPdfPageImages(rendered.images);
      } else {
        const res = await convertDocumentFiles({
          files: uploadFiles,
          docId: uploadFiles.length > 0 ? undefined : selectedDocId,
          targetFormat,
        });
        setConvertedResult(res);
        onConverted(res.document);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Conversion failed.");
    } finally {
      setConverting(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6 pb-12">
      <div>
        <h2 className="font-editorial text-2xl sm:text-3xl font-semibold text-slate-900 dark:text-white tracking-tight">
          Convert Files
        </h2>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
          Convert seamlessly between PDF, Word (DOCX), PowerPoint (PPTX), Excel (XLSX), CSV, Markdown, HTML, RTF, TXT, JSON, XML, ODT, ODS, ODP, and PNG page images.
        </p>
      </div>

      <div className="rounded-2xl border border-blue-100 dark:border-white/10 bg-white dark:bg-[#0F172A] p-5 sm:p-6 space-y-5">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">
              Upload Source File(s)
            </label>
            <label className="flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-blue-200 dark:border-blue-500/30 bg-blue-50/35 dark:bg-blue-950/20 px-4 py-6 text-center cursor-pointer hover:border-[#1D4ED8] transition-colors">
              <Upload className="w-6 h-6 text-[#1D4ED8] dark:text-cyan-300" />
              <span className="text-xs font-semibold text-slate-800 dark:text-white">
                {uploadFiles.length > 0
                  ? uploadFiles.map((f) => f.name).join(", ")
                  : "Drop or select PDF, DOCX, PPTX, XLSX, TXT, MD, HTML, CSV, PNG/JPG..."}
              </span>
              <span className="text-[11px] text-slate-500">
                Select multiple images when converting Images to PDF
              </span>
              <input
                type="file"
                multiple
                accept=".pdf,.docx,.pptx,.xlsx,.txt,.csv,.rtf,.md,.html,.json,.xml,.odt,.ods,.odp,image/png,image/jpeg"
                onChange={(e) => {
                  const files = Array.from(e.target.files || []);
                  setUploadFiles(files);
                  if (files.length > 0) setSelectedDocId("");
                }}
                className="hidden"
              />
            </label>
          </div>

          <div className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                Or Pick From My Documents
              </label>
              <select
                value={selectedDocId}
                onChange={(e) => {
                  setSelectedDocId(e.target.value);
                  if (e.target.value) setUploadFiles([]);
                }}
                className="w-full rounded-xl border border-slate-200 dark:border-white/12 bg-slate-50 dark:bg-[#0B1220] px-3 py-2.5 text-sm text-slate-900 dark:text-white"
              >
                <option value="">-- Select a saved document --</option>
                {documents.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name} ({d.format.toUpperCase()})
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                Target Format
              </label>
              <select
                value={targetFormat}
                onChange={(e) =>
                  setTargetFormat(e.target.value as SupportedDocFormat | "png-pages")
                }
                className="w-full rounded-xl border border-slate-200 dark:border-white/12 bg-slate-50 dark:bg-[#0B1220] px-3 py-2.5 text-sm font-semibold text-slate-900 dark:text-white"
              >
                <optgroup label="Core Office & PDF">
                  <option value="pdf">PDF — Portable Document Format</option>
                  <option value="docx">DOCX — Editable Microsoft Word</option>
                  <option value="pptx">PPTX — PowerPoint Presentation</option>
                  <option value="xlsx">XLSX — Excel Spreadsheet</option>
                  <option value="png-pages">PNG Images — Render PDF Pages to Images</option>
                </optgroup>
                <optgroup label="Web, Text & Data">
                  <option value="txt">TXT — Plain Text</option>
                  <option value="md">MD — Markdown</option>
                  <option value="html">HTML — Styled Web Page</option>
                  <option value="rtf">RTF — Rich Text Format</option>
                  <option value="csv">CSV — Comma-Separated Data</option>
                  <option value="json">JSON — Structured JSON</option>
                  <option value="xml">XML — Structured XML</option>
                </optgroup>
                <optgroup label="OpenDocument">
                  <option value="odt">ODT — OpenDocument Text</option>
                  <option value="ods">ODS — OpenDocument Spreadsheet</option>
                  <option value="odp">ODP — OpenDocument Presentation</option>
                </optgroup>
              </select>
            </div>
          </div>
        </div>

        {/* Popular One-Click Format Shortcuts */}
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 dark:border-white/8">
          <span className="text-[11px] font-medium text-slate-500">Quick targets:</span>
          {(
            [
              { label: "To PDF", value: "pdf" },
              { label: "To Word (DOCX)", value: "docx" },
              { label: "To PowerPoint (PPTX)", value: "pptx" },
              { label: "To Excel (XLSX)", value: "xlsx" },
              { label: "To CSV", value: "csv" },
              { label: "To Markdown", value: "md" },
              { label: "PDF to PNG Images", value: "png-pages" },
            ] as const
          ).map((q) => (
            <button
              key={q.value}
              type="button"
              onClick={() => setTargetFormat(q.value)}
              className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                targetFormat === q.value
                  ? "border-[#1D4ED8] bg-blue-50 dark:bg-blue-950/40 text-[#1D4ED8] dark:text-cyan-300"
                  : "border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:border-blue-300"
              }`}
            >
              {q.label}
            </button>
          ))}
        </div>

        <div className="flex justify-end">
          <button
            type="button"
            onClick={handleConvert}
            disabled={converting}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#1D4ED8] hover:bg-blue-700 disabled:opacity-50 text-white text-sm font-semibold cursor-pointer"
          >
            {converting ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <ArrowRightLeft className="w-4 h-4" />
            )}
            <span>{converting ? "Converting..." : "Convert Now"}</span>
          </button>
        </div>

        {error && (
          <p className="text-xs text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-500/25 rounded-xl px-3.5 py-2.5">
            {error}
          </p>
        )}

        {convertedResult && (
          <div className="rounded-xl border border-emerald-200 dark:border-emerald-500/25 bg-emerald-50/70 dark:bg-emerald-950/20 p-4 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <FormatIcon format={convertedResult.document.format} className="w-5 h-5" />
                <div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">
                    {convertedResult.document.name}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    {convertedResult.document.format.toUpperCase()} ·{" "}
                    {formatFileSize(convertedResult.document.sizeBytes)}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onPreview(convertedResult.document)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-blue-200 dark:border-blue-500/30 bg-white dark:bg-[#0F172A] text-xs font-semibold text-[#1D4ED8] dark:text-cyan-300 cursor-pointer"
                >
                  <Eye className="w-3.5 h-3.5" />
                  Preview
                </button>
                <button
                  type="button"
                  onClick={() => triggerDocumentDownload(convertedResult.document)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#1D4ED8] text-white text-xs font-semibold cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download
                </button>
              </div>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              {convertedResult.formattingNotice}
            </p>
          </div>
        )}

        {pdfPageImages.length > 0 && (
          <div className="space-y-3 pt-2">
            <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
              Rendered {pdfPageImages.length} PDF page(s) to PNG images:
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
              {pdfPageImages.map((pg) => (
                <div
                  key={pg.pageNumber}
                  className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B1220] p-2.5 space-y-2"
                >
                  <img
                    src={pg.dataUrl}
                    alt={`Page ${pg.pageNumber}`}
                    className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-white"
                  />
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-700 dark:text-slate-300 tabular-nums">
                      Page {pg.pageNumber}
                    </span>
                    <a
                      href={pg.dataUrl}
                      download={`page-${pg.pageNumber}.png`}
                      className="inline-flex items-center gap-1 text-[#1D4ED8] dark:text-cyan-300 font-semibold hover:underline"
                    >
                      <Download className="w-3.5 h-3.5" />
                      PNG
                    </a>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 3. AI DOCUMENT ANALYZER VIEW (Summarize, Extract, Compare, Condense & Q&A)
// ---------------------------------------------------------------------------

interface DocumentAnalyzerViewProps {
  documents: DocumentItem[];
  onCreated: (doc: DocumentItem) => void;
  onPreview: (doc: DocumentItem) => void;
}

export function DocumentAnalyzerView({
  documents,
  onCreated,
  onPreview,
}: DocumentAnalyzerViewProps) {
  const [selectedDocIds, setSelectedDocIds] = useState<string[]>([]);
  const [uploadFiles, setUploadFiles] = useState<File[]>([]);
  const [mode, setMode] = useState<
    "summarize" | "explain-simple" | "extract-key-info" | "extract-tables" | "compare" | "condense-file"
  >("summarize");
  const [focusPrompt, setFocusPrompt] = useState("");
  const [targetPages, setTargetPages] = useState(5);
  const [outputFormat, setOutputFormat] = useState<SupportedDocFormat>("pdf");
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [analysisText, setAnalysisText] = useState("");
  const [generatedDoc, setGeneratedDoc] = useState<DocumentItem | null>(null);
  const [analyzedMeta, setAnalyzedMeta] = useState<
    Array<{ name: string; pageCount?: number; characters?: number }>
  >([]);

  // Persistent follow-up Q&A over the selected documents
  const [qaHistory, setQaHistory] = useState<
    Array<{ role: "user" | "assistant"; content: string }>
  >([]);
  const [qaInput, setQaInput] = useState("");
  const [qaLoading, setQaLoading] = useState(false);

  const toggleDocId = (id: string) => {
    setSelectedDocIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleAnalyze = async () => {
    if (uploadFiles.length === 0 && selectedDocIds.length === 0) {
      setError("Upload one or more files or select documents from My Documents.");
      return;
    }
    setRunning(true);
    setError(null);
    setGeneratedDoc(null);
    try {
      const res = await analyzeDocuments({
        files: uploadFiles,
        docIds: selectedDocIds,
        mode,
        question: focusPrompt.trim() || undefined,
        outputFormat: mode === "condense-file" ? outputFormat : undefined,
        targetPages: mode === "condense-file" ? targetPages : undefined,
      });
      setAnalysisText(res.analysis);
      setAnalyzedMeta(res.documentsAnalyzed || []);
      if (res.generatedDocument) {
        setGeneratedDoc(res.generatedDocument);
        onCreated(res.generatedDocument);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Document analysis failed.");
    } finally {
      setRunning(false);
    }
  };

  const handleAskFollowUp = async () => {
    const q = qaInput.trim();
    if (!q || qaLoading) return;
    if (uploadFiles.length === 0 && selectedDocIds.length === 0) {
      setError("Select or upload at least one document before asking questions.");
      return;
    }
    const nextHistory = [...qaHistory, { role: "user" as const, content: q }];
    setQaHistory(nextHistory);
    setQaInput("");
    setQaLoading(true);
    setError(null);
    try {
      const res = await analyzeDocuments({
        files: uploadFiles,
        docIds: selectedDocIds,
        mode: "qa",
        question: q,
        history: qaHistory,
      });
      setQaHistory([
        ...nextHistory,
        { role: "assistant", content: res.analysis },
      ]);
    } catch (err) {
      setQaHistory([
        ...nextHistory,
        {
          role: "assistant",
          content: `Unable to answer right now: ${
            err instanceof Error ? err.message : "Analysis failed."
          }`,
        },
      ]);
    } finally {
      setQaLoading(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto space-y-6 pb-12">
      <div>
        <h2 className="font-editorial text-2xl sm:text-3xl font-semibold text-slate-900 dark:text-white tracking-tight">
          AI Document Analyzer
        </h2>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
          Summarize long reports and 100+ page PDFs, extract tables and key facts, compare multiple versions, condense into a shorter downloadable file, and ask follow-up questions.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Controls */}
        <div className="lg:col-span-5 rounded-2xl border border-blue-100 dark:border-white/10 bg-white dark:bg-[#0F172A] p-5 space-y-5">
          <div className="space-y-2">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">
              Upload 1–4 Documents
            </label>
            <label className="flex items-center justify-center gap-2 rounded-xl border border-dashed border-blue-300 dark:border-blue-500/35 bg-blue-50/40 dark:bg-blue-950/20 px-3 py-3 text-xs font-medium text-[#1D4ED8] dark:text-cyan-300 cursor-pointer">
              <Upload className="w-4 h-4 shrink-0" />
              <span className="truncate">
                {uploadFiles.length > 0
                  ? `${uploadFiles.length} uploaded file(s)`
                  : "Upload PDF, DOCX, PPTX, XLSX, TXT, MD..."}
              </span>
              <input
                type="file"
                multiple
                accept=".pdf,.docx,.pptx,.xlsx,.txt,.md,.html,.csv,.json,.xml,.rtf,.odt,.ods,.odp"
                onChange={(e) => setUploadFiles(Array.from(e.target.files || []).slice(0, 4))}
                className="hidden"
              />
            </label>
          </div>

          {documents.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                Or Select from My Documents ({selectedDocIds.length} selected)
              </p>
              <div className="max-h-40 overflow-y-auto space-y-1.5 pr-1">
                {documents.slice(0, 14).map((doc) => {
                  const checked = selectedDocIds.includes(doc.id);
                  return (
                    <button
                      key={doc.id}
                      type="button"
                      onClick={() => toggleDocId(doc.id)}
                      className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-left text-xs transition-colors cursor-pointer ${
                        checked
                          ? "border-[#1D4ED8] bg-blue-50 dark:bg-blue-950/40 text-[#1D4ED8] dark:text-cyan-300 font-semibold"
                          : "border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-white/[0.03]"
                      }`}
                    >
                      <span className="inline-flex items-center gap-2 min-w-0">
                        <FormatIcon format={doc.format} className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">{doc.name}</span>
                      </span>
                      <span className="text-[10px] uppercase opacity-75 shrink-0">
                        {doc.format}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="space-y-2">
            <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
              Analysis Mode
            </p>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  { id: "summarize", label: "Summarize" },
                  { id: "explain-simple", label: "Explain Simply" },
                  { id: "extract-key-info", label: "Extract Key Info" },
                  { id: "extract-tables", label: "Extract Tables" },
                  { id: "compare", label: "Compare Docs" },
                  { id: "condense-file", label: "Condense to File" },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setMode(m.id)}
                  className={`px-3 py-2 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                    mode === m.id
                      ? "border-[#1D4ED8] bg-[#1D4ED8] text-white"
                      : "border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-300 hover:border-blue-300"
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          {mode === "condense-file" && (
            <div className="grid grid-cols-2 gap-3 p-3 rounded-xl bg-blue-50/60 dark:bg-blue-950/25 border border-blue-100 dark:border-blue-500/20">
              <label className="space-y-1">
                <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                  Target Pages
                </span>
                <input
                  type="number"
                  min={1}
                  max={25}
                  value={targetPages}
                  onChange={(e) => setTargetPages(Math.max(1, Number(e.target.value) || 5))}
                  className="w-full rounded-lg border border-slate-200 dark:border-white/12 bg-white dark:bg-[#0F172A] px-2.5 py-1.5 text-xs text-slate-900 dark:text-white tabular-nums"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                  Export Format
                </span>
                <select
                  value={outputFormat}
                  onChange={(e) => setOutputFormat(e.target.value as SupportedDocFormat)}
                  className="w-full rounded-lg border border-slate-200 dark:border-white/12 bg-white dark:bg-[#0F172A] px-2.5 py-1.5 text-xs text-slate-900 dark:text-white"
                >
                  <option value="pdf">PDF</option>
                  <option value="docx">DOCX</option>
                  <option value="md">Markdown</option>
                  <option value="html">HTML</option>
                </select>
              </label>
            </div>
          )}

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">
              Optional Focus / Specific Question
            </label>
            <input
              type="text"
              value={focusPrompt}
              onChange={(e) => setFocusPrompt(e.target.value)}
              placeholder="e.g. Highlight financial risks, deadlines, and compliance clauses"
              className="w-full rounded-xl border border-slate-200 dark:border-white/12 bg-slate-50 dark:bg-[#0B1220] px-3 py-2 text-xs text-slate-900 dark:text-white"
            />
          </div>

          <button
            type="button"
            onClick={handleAnalyze}
            disabled={running}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#1D4ED8] hover:bg-blue-700 disabled:opacity-50 text-white text-sm font-semibold cursor-pointer"
          >
            {running ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <FileSearch className="w-4 h-4" />
            )}
            <span>
              {running
                ? "Analyzing Documents..."
                : mode === "condense-file"
                  ? `Condense Into ${targetPages}-Page ${outputFormat.toUpperCase()}`
                  : "Run Document Analysis"}
            </span>
          </button>

          {error && (
            <p className="text-xs text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-500/25 rounded-xl px-3 py-2">
              {error}
            </p>
          )}
        </div>

        {/* Right Output + Persistent Document Q&A */}
        <div className="lg:col-span-7 space-y-5">
          <div className="rounded-2xl border border-blue-100 dark:border-white/10 bg-white dark:bg-[#0F172A] p-5 sm:p-6 min-h-[260px] space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Analysis Report
              </h3>
              {analyzedMeta.length > 0 && (
                <span className="text-[11px] text-slate-500 tabular-nums">
                  {analyzedMeta
                    .map((d) =>
                      d.pageCount ? `${d.name} (${d.pageCount}p)` : d.name
                    )
                    .join(" · ")}
                </span>
              )}
            </div>

            {generatedDoc && (
              <div className="rounded-xl border border-emerald-200 dark:border-emerald-500/25 bg-emerald-50/70 dark:bg-emerald-950/20 p-3.5 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <FileText className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                  <div>
                    <p className="text-xs font-semibold text-slate-900 dark:text-white">
                      {generatedDoc.name}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Condensed document ready · {formatFileSize(generatedDoc.sizeBytes)}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onPreview(generatedDoc)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-blue-200 dark:border-blue-500/30 bg-white dark:bg-[#0F172A] text-xs font-semibold text-[#1D4ED8] dark:text-cyan-300 cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    Preview
                  </button>
                  <button
                    type="button"
                    onClick={() => triggerDocumentDownload(generatedDoc)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#1D4ED8] text-white text-xs font-semibold cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download
                  </button>
                </div>
              </div>
            )}

            {analysisText ? (
              <div className="text-sm text-slate-800 dark:text-slate-200 leading-relaxed">
                <MarkdownRenderer content={analysisText} />
              </div>
            ) : (
              <p className="text-xs text-slate-500 dark:text-slate-400 py-10 text-center">
                Select or upload documents and run any analysis mode to view structured insights, tables, or document comparisons here.
              </p>
            )}
          </div>

          {/* Follow-Up Document Q&A */}
          <div className="rounded-2xl border border-blue-100 dark:border-white/10 bg-white dark:bg-[#0F172A] p-5 space-y-3">
            <div className="flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-[#1D4ED8] dark:text-cyan-300" />
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Follow-Up Q&A (Retains Active Documents)
              </h3>
            </div>

            {qaHistory.length > 0 && (
              <div className="max-h-72 overflow-y-auto space-y-3 pr-1">
                {qaHistory.map((item, idx) => (
                  <div
                    key={idx}
                    className={`rounded-xl px-3.5 py-2.5 text-xs leading-relaxed ${
                      item.role === "user"
                        ? "bg-[#1D4ED8] text-white ml-8"
                        : "bg-slate-50 dark:bg-[#0B1220] border border-slate-200 dark:border-white/10 text-slate-800 dark:text-slate-200 mr-4"
                    }`}
                  >
                    {item.role === "assistant" ? (
                      <MarkdownRenderer content={item.content} />
                    ) : (
                      item.content
                    )}
                  </div>
                ))}
              </div>
            )}

            <div className="flex items-center gap-2">
              <input
                type="text"
                value={qaInput}
                onChange={(e) => setQaInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    void handleAskFollowUp();
                  }
                }}
                placeholder="Ask a follow-up question about the selected document(s)..."
                className="flex-1 rounded-xl border border-slate-200 dark:border-white/12 bg-slate-50 dark:bg-[#0B1220] px-3.5 py-2.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#1D4ED8]"
              />
              <button
                type="button"
                onClick={handleAskFollowUp}
                disabled={qaLoading || !qaInput.trim()}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#1D4ED8] hover:bg-blue-700 disabled:opacity-45 text-white text-xs font-semibold cursor-pointer"
              >
                {qaLoading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Send className="w-3.5 h-3.5" />
                )}
                Ask
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
