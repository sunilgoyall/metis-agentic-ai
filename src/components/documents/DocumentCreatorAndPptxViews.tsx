import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  FilePlus2,
  FileText,
  Loader2,
  Plus,
  Presentation,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import { useEffect, useState, type ChangeEvent } from "react";
import {
  createAiDocument,
  editPresentationSlide,
  triggerDocumentDownload,
} from "../../lib/documentApi";
import {
  ALL_FORMATS,
  DOCUMENT_STYLES,
  DOCUMENT_TEMPLATES,
  type DocumentItem,
  type DocumentStyleOption,
  type DocumentTemplate,
  type PresentationDeck,
  type SupportedDocFormat,
} from "../../types/documents";
import type { ChatSession } from "../../types/metis";
import { formatFileSize } from "./DocumentIcon";

// ---------------------------------------------------------------------------
// 1. AI DOCUMENT CREATOR VIEW (All 14 Formats + Auto-Detection + Styles)
// ---------------------------------------------------------------------------

interface DocumentCreatorViewProps {
  initialFormat?: SupportedDocFormat | "auto";
  initialPrompt?: string;
  onCreated: (doc: DocumentItem) => void;
  onPreview: (doc: DocumentItem) => void;
  onEditDoc: (doc: DocumentItem) => void;
}

const CREATOR_EXAMPLES = [
  {
    label: "Research Report (PDF)",
    format: "pdf" as const,
    style: "Research-oriented" as DocumentStyleOption,
    prompt:
      "Create a detailed research report on Agentic AI architectures, including an executive summary, comparison table of multi-agent frameworks, architecture flow diagram, evaluation challenges, and strategic recommendations.",
  },
  {
    label: "ATS Resume (DOCX)",
    format: "docx" as const,
    style: "Professional" as DocumentStyleOption,
    prompt:
      "Create an ATS-friendly Senior Software Engineer resume in Word format with a strong executive summary, technical skills matrix, quantified project achievements, and education section.",
  },
  {
    label: "Expense Tracker (XLSX)",
    format: "xlsx" as const,
    style: "Corporate" as DocumentStyleOption,
    prompt:
      "Create an Excel spreadsheet for tracking monthly household and business expenses across 12 categories with Budget vs Actual columns, variance, and live SUM and AVERAGE formulas.",
  },
  {
    label: "Startup Proposal (PDF)",
    format: "pdf" as const,
    style: "Corporate" as DocumentStyleOption,
    prompt:
      "Create a client-ready business proposal for an AI customer operations platform including problem analysis, 12-week rollout timeline, milestone table, and pricing tiers.",
  },
];

export function DocumentCreatorView({
  initialFormat = "auto",
  initialPrompt = "",
  onCreated,
  onPreview,
  onEditDoc,
}: DocumentCreatorViewProps) {
  const [prompt, setPrompt] = useState(initialPrompt);
  const [format, setFormat] = useState<SupportedDocFormat | "auto">(initialFormat);
  const [style, setStyle] = useState<DocumentStyleOption>("Professional");
  const [targetLength, setTargetLength] = useState<"concise" | "standard" | "comprehensive">(
    "standard"
  );
  const [fileName, setFileName] = useState("");
  const [includeCoverPage, setIncludeCoverPage] = useState(true);
  const [includeToc, setIncludeToc] = useState(true);
  const [headerText, setHeaderText] = useState("");
  const [footerText, setFooterText] = useState("");
  const [watermark, setWatermark] = useState("");
  const [sourceFile, setSourceFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resultDoc, setResultDoc] = useState<DocumentItem | null>(null);
  const [resultMsg, setResultMsg] = useState<string | null>(null);

  useEffect(() => {
    setFormat(initialFormat);
  }, [initialFormat]);

  useEffect(() => {
    if (initialPrompt) setPrompt(initialPrompt);
  }, [initialPrompt]);

  const handleGenerate = async () => {
    if (!prompt.trim() && !sourceFile) {
      setError("Describe the document you want Metis to create.");
      return;
    }
    setLoading(true);
    setError(null);
    setResultDoc(null);
    try {
      const res = await createAiDocument({
        prompt: prompt.trim(),
        format,
        style,
        targetLength,
        fileName: fileName.trim() || undefined,
        includeCoverPage,
        includeToc,
        headerText: headerText.trim() || undefined,
        footerText: footerText.trim() || undefined,
        watermark: watermark.trim() || undefined,
        sourceFile,
      });
      setResultDoc(res.document);
      setResultMsg(res.message);
      onCreated(res.document);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to generate document.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900 dark:text-white">
          AI Document Creator
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
          Describe any report, spreadsheet, resume, invoice, assignment, or technical specification — Metis builds the real formatted file.
        </p>
      </div>

      {/* Quick Starters */}
      <div className="flex flex-wrap gap-2">
        {CREATOR_EXAMPLES.map((ex) => (
          <button
            key={ex.label}
            type="button"
            onClick={() => {
              setPrompt(ex.prompt);
              setFormat(ex.format);
              setStyle(ex.style);
            }}
            className="px-3 py-1.5 rounded-lg text-xs font-medium bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-[#1D4ED8] dark:hover:border-cyan-400 transition-colors cursor-pointer"
          >
            {ex.label}
          </button>
        ))}
      </div>

      <div className="rounded-xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-5">
        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
            What would you like to create?
          </label>
          <textarea
            rows={4}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Example: Create a comprehensive business proposal for a sustainable packaging startup with pricing table and rollout milestones in PDF format..."
            className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1322] text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/40 resize-y"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Output File Format
            </label>
            <select
              value={format}
              onChange={(e) => setFormat(e.target.value as SupportedDocFormat | "auto")}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1322] text-sm text-slate-900 dark:text-white"
            >
              <option value="auto">Auto-detect from prompt</option>
              {ALL_FORMATS.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.label} — {f.desc}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Document Style
            </label>
            <select
              value={style}
              onChange={(e) => setStyle(e.target.value as DocumentStyleOption)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1322] text-sm text-slate-900 dark:text-white"
            >
              {DOCUMENT_STYLES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Content Depth
            </label>
            <select
              value={targetLength}
              onChange={(e) =>
                setTargetLength(e.target.value as "concise" | "standard" | "comprehensive")
              }
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1322] text-sm text-slate-900 dark:text-white"
            >
              <option value="concise">Concise (Executive Brief)</option>
              <option value="standard">Standard (Structured Multi-Section)</option>
              <option value="comprehensive">Comprehensive (Deep Report / Long-Form)</option>
            </select>
          </div>
        </div>

        {/* Optional Metadata & Layout Options */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Custom File Name (optional)
            </label>
            <input
              type="text"
              value={fileName}
              onChange={(e) => setFileName(e.target.value)}
              placeholder="Auto-titled by AI"
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1322] text-xs text-slate-900 dark:text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Header / Footer Label (optional)
            </label>
            <input
              type="text"
              value={headerText}
              onChange={(e) => {
                setHeaderText(e.target.value);
                setFooterText(e.target.value);
              }}
              placeholder="e.g., Q4 Strategy Brief · Confidential"
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1322] text-xs text-slate-900 dark:text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              PDF Watermark (optional)
            </label>
            <input
              type="text"
              value={watermark}
              onChange={(e) => setWatermark(e.target.value)}
              placeholder="e.g., DRAFT or CONFIDENTIAL"
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1322] text-xs text-slate-900 dark:text-white"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
          <div className="flex flex-wrap items-center gap-4 text-xs text-slate-700 dark:text-slate-300">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={includeCoverPage}
                onChange={(e) => setIncludeCoverPage(e.target.checked)}
                className="accent-[#1D4ED8]"
              />
              <span>Include Title / Cover Page</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={includeToc}
                onChange={(e) => setIncludeToc(e.target.checked)}
                className="accent-[#1D4ED8]"
              />
              <span>Automatic Table of Contents</span>
            </label>
            <label className="inline-flex items-center gap-1.5 text-[#1D4ED8] dark:text-cyan-400 font-medium cursor-pointer">
              <Upload className="w-3.5 h-3.5" />
              <span>{sourceFile ? sourceFile.name : "Attach Reference File"}</span>
              <input
                type="file"
                className="hidden"
                onChange={(e: ChangeEvent<HTMLInputElement>) =>
                  setSourceFile(e.target.files?.[0] || null)
                }
              />
            </label>
          </div>

          <button
            type="button"
            disabled={loading}
            onClick={handleGenerate}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-50 text-white text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Building File…</span>
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                <span>Generate Document</span>
              </>
            )}
          </button>
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 text-xs text-red-700 dark:text-red-300">
            {error}
          </div>
        )}

        {resultDoc && (
          <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/50 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <Check className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <div className="min-w-0">
                <p className="text-sm font-semibold text-emerald-900 dark:text-emerald-100 truncate">
                  {resultDoc.name}
                </p>
                <p className="text-xs text-emerald-700 dark:text-emerald-300 font-mono tabular-nums">
                  {resultMsg} · {formatFileSize(resultDoc.sizeBytes)}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onPreview(resultDoc)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-emerald-300 dark:border-emerald-800 text-xs font-medium text-emerald-900 dark:text-emerald-200 cursor-pointer"
              >
                <Eye className="w-3.5 h-3.5" />
                <span>Preview</span>
              </button>
              <button
                type="button"
                onClick={() => onEditDoc(resultDoc)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Edit</span>
              </button>
              <button
                type="button"
                onClick={() => triggerDocumentDownload(resultDoc)}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-semibold cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download {resultDoc.format.toUpperCase()}</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 2. AI POWERPOINT DESIGNER VIEW (Full Deck Generation + Per-Slide AI Editor)
// ---------------------------------------------------------------------------

interface PresentationDesignerViewProps {
  sessions: ChatSession[];
  onCreated: (doc: DocumentItem) => void;
  onPreview: (doc: DocumentItem) => void;
}

const PPTX_STYLES = [
  "Corporate",
  "Educational",
  "Technology",
  "Startup pitch",
  "Research",
  "Minimalist",
  "Creative",
];

const PPTX_THEMES = [
  "Royal Blue",
  "Dark Tech",
  "Corporate Slate",
  "Emerald Research",
  "Minimalist",
];

export function PresentationDesignerView({
  sessions,
  onCreated,
  onPreview,
}: PresentationDesignerViewProps) {
  const [topic, setTopic] = useState("");
  const [slideCount, setSlideCount] = useState(10);
  const [audience, setAudience] = useState("Executive & Technical Audience");
  const [style, setStyle] = useState("Technology");
  const [contentDepth, setContentDepth] = useState("Detailed");
  const [colorScheme, setColorScheme] = useState("Royal Blue");
  const [format, setFormat] = useState<"pptx" | "odp">("pptx");
  const [sourceFile, setSourceFile] = useState<File | null>(null);
  const [selectedSessionId, setSelectedSessionId] = useState("");

  const [generating, setGenerating] = useState(false);
  const [editingSlide, setEditingSlide] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeDoc, setActiveDoc] = useState<DocumentItem | null>(null);
  const [deck, setDeck] = useState<PresentationDeck | null>(null);
  const [selectedSlideIdx, setSelectedSlideIdx] = useState(0);
  const [slideInstruction, setSlideInstruction] = useState("");
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const handleGenerateDeck = async () => {
    const selectedChat = sessions.find((s) => s.id === selectedSessionId);
    if (!topic.trim() && !sourceFile && !selectedChat) {
      setError("Enter a presentation topic, upload a source file, or select a Metis conversation.");
      return;
    }
    setGenerating(true);
    setError(null);
    setStatusMsg(null);
    try {
      const chatContext = selectedChat
        ? selectedChat.messages
            .map((m) => `${m.role === "user" ? "User" : "Metis"}: ${m.text}`)
            .join("\n\n")
        : undefined;

      const res = await createAiDocument({
        prompt:
          topic.trim() ||
          (selectedChat
            ? `Create a clear presentation deck based on the conversation "${selectedChat.title}".`
            : "Create a structured presentation from the uploaded document."),
        format,
        style,
        slideCount,
        audience,
        contentDepth,
        colorScheme,
        sourceFile,
        sourceContext: chatContext,
      });
      setActiveDoc(res.document);
      if (res.deckSpec) {
        setDeck(res.deckSpec);
        setSelectedSlideIdx(0);
      }
      setStatusMsg(res.message);
      onCreated(res.document);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Presentation generation failed.");
    } finally {
      setGenerating(false);
    }
  };

  const handleSlideAction = async (
    action: "edit" | "add-slide" | "delete" | "move-up" | "move-down" | "export-pdf"
  ) => {
    if (!activeDoc || !deck) return;
    if ((action === "edit" || action === "add-slide") && !slideInstruction.trim()) {
      setError("Enter an instruction for the slide (e.g., 'Replace the paragraph with a 4-step architecture diagram').");
      return;
    }
    setEditingSlide(true);
    setError(null);
    try {
      const res = await editPresentationSlide({
        docId: activeDoc.id,
        slideNumber: selectedSlideIdx + 1,
        instruction: slideInstruction.trim(),
        action,
      });
      if (action === "export-pdf") {
        setStatusMsg(res.changeSummary);
        onCreated(res.document);
        triggerDocumentDownload(res.document);
      } else {
        setActiveDoc(res.document);
        setDeck(res.deckSpec);
        setStatusMsg(res.changeSummary);
        setSlideInstruction("");
        if (action === "delete") {
          setSelectedSlideIdx((i) => Math.max(0, Math.min(i, res.deckSpec.slides.length - 1)));
        } else if (action === "move-up") {
          setSelectedSlideIdx((i) => Math.max(0, i - 1));
        } else if (action === "move-down") {
          setSelectedSlideIdx((i) => Math.min(res.deckSpec.slides.length - 1, i + 1));
        } else if (action === "add-slide") {
          setSelectedSlideIdx((i) => Math.min(res.deckSpec.slides.length - 1, i + 1));
        }
        onCreated(res.document);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Slide edit failed.");
    } finally {
      setEditingSlide(false);
    }
  };

  const currentSlide = deck?.slides[selectedSlideIdx];

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900 dark:text-white">
          AI PowerPoint Designer
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
          Generate structured presentations from prompts, PDFs, Word docs, or Metis chats — then refine any individual slide using natural language.
        </p>
      </div>

      {/* Generator Controls */}
      <div className="rounded-xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-5 space-y-4">
        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
            Presentation Topic & Brief
          </label>
          <textarea
            rows={3}
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder="Example: Artificial Intelligence in Modern Healthcare — market growth chart, clinical workflow diagram, safety governance table, and 2026 roadmap..."
            className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1322] text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/40"
          />
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Slides ({slideCount})
            </label>
            <input
              type="number"
              min={4}
              max={24}
              value={slideCount}
              onChange={(e) => setSlideCount(Math.max(4, Math.min(24, Number(e.target.value) || 10)))}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1322] text-xs font-mono tabular-nums"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Design Style
            </label>
            <select
              value={style}
              onChange={(e) => setStyle(e.target.value)}
              className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1322] text-xs"
            >
              {PPTX_STYLES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Color Scheme
            </label>
            <select
              value={colorScheme}
              onChange={(e) => setColorScheme(e.target.value)}
              className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1322] text-xs"
            >
              {PPTX_THEMES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Content Depth
            </label>
            <select
              value={contentDepth}
              onChange={(e) => setContentDepth(e.target.value)}
              className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1322] text-xs"
            >
              <option value="Concise">Concise</option>
              <option value="Detailed">Detailed</option>
              <option value="Executive Deep Dive">Deep Dive</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Target Audience
            </label>
            <input
              type="text"
              value={audience}
              onChange={(e) => setAudience(e.target.value)}
              className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1322] text-xs"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Format
            </label>
            <select
              value={format}
              onChange={(e) => setFormat(e.target.value as "pptx" | "odp")}
              className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1322] text-xs"
            >
              <option value="pptx">PowerPoint (.pptx)</option>
              <option value="odp">OpenDocument (.odp)</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-[#1D4ED8] cursor-pointer">
              <Upload className="w-3.5 h-3.5 text-[#1D4ED8] dark:text-cyan-400" />
              <span>{sourceFile ? sourceFile.name : "Import PDF / Word / PPTX"}</span>
              <input
                type="file"
                accept=".pdf,.docx,.pptx,.txt,.md"
                className="hidden"
                onChange={(e) => setSourceFile(e.target.files?.[0] || null)}
              />
            </label>

            <select
              value={selectedSessionId}
              onChange={(e) => setSelectedSessionId(e.target.value)}
              className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1322] text-xs max-w-[240px]"
            >
              <option value="">Or build from a Metis Chat…</option>
              {sessions
                .filter((s) => s.messages.length > 0)
                .map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.title} ({s.messages.length} msgs)
                  </option>
                ))}
            </select>
          </div>

          <button
            type="button"
            disabled={generating}
            onClick={handleGenerateDeck}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-50 text-white text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer"
          >
            {generating ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Designing {slideCount} Slides…</span>
              </>
            ) : (
              <>
                <Presentation className="w-4 h-4" />
                <span>Generate Presentation</span>
              </>
            )}
          </button>
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 text-xs text-red-700 dark:text-red-300">
            {error}
          </div>
        )}
        {statusMsg && (
          <div className="p-3 rounded-lg bg-cyan-50 dark:bg-cyan-950/30 border border-cyan-200 dark:border-cyan-900/50 text-xs text-cyan-900 dark:text-cyan-200">
            {statusMsg}
          </div>
        )}
      </div>

      {/* Interactive Slide Deck Studio & Per-Slide Natural Language Editor */}
      {deck && activeDoc && currentSlide && (
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-5">
          {/* Slide List Sidebar */}
          <div className="rounded-xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-3 space-y-2 max-h-[540px] overflow-y-auto">
            <div className="flex items-center justify-between px-1 pb-1">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 font-mono">
                Slides ({deck.slides.length})
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={editingSlide || selectedSlideIdx === 0}
                  onClick={() => handleSlideAction("move-up")}
                  aria-label="Move slide up"
                  className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35 cursor-pointer"
                >
                  <ArrowUp className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={editingSlide || selectedSlideIdx >= deck.slides.length - 1}
                  onClick={() => handleSlideAction("move-down")}
                  aria-label="Move slide down"
                  className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35 cursor-pointer"
                >
                  <ArrowDown className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={editingSlide || deck.slides.length <= 2}
                  onClick={() => handleSlideAction("delete")}
                  aria-label="Delete slide"
                  className="p-1 rounded text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30 disabled:opacity-35 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
            {deck.slides.map((sl, i) => (
              <button
                key={`${sl.slideNumber}-${sl.title}`}
                type="button"
                onClick={() => setSelectedSlideIdx(i)}
                className={`w-full text-left p-2.5 rounded-lg border text-xs transition-colors cursor-pointer ${
                  selectedSlideIdx === i
                    ? "bg-[#1D4ED8]/10 dark:bg-[#1D4ED8]/25 border-[#1D4ED8] text-[#1D4ED8] dark:text-cyan-200"
                    : "border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/40"
                }`}
              >
                <p className="font-mono text-[10px] opacity-70">
                  Slide {i + 1} · {sl.layout}
                </p>
                <p className="font-semibold truncate mt-0.5">{sl.title}</p>
              </button>
            ))}
          </div>

          {/* Active Slide Preview & Natural-Language Editor */}
          <div className="lg:col-span-3 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={selectedSlideIdx === 0}
                  onClick={() => setSelectedSlideIdx((i) => Math.max(0, i - 1))}
                  className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40 cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="text-xs font-mono tabular-nums text-slate-600 dark:text-slate-400">
                  Slide {selectedSlideIdx + 1} / {deck.slides.length}
                </span>
                <button
                  type="button"
                  disabled={selectedSlideIdx >= deck.slides.length - 1}
                  onClick={() =>
                    setSelectedSlideIdx((i) => Math.min(deck.slides.length - 1, i + 1))
                  }
                  className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40 cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => onPreview(activeDoc)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium cursor-pointer"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>Full Preview</span>
                </button>
                <button
                  type="button"
                  disabled={editingSlide}
                  onClick={() => handleSlideAction("export-pdf")}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium cursor-pointer"
                >
                  <FilePlus2 className="w-3.5 h-3.5" />
                  <span>Export PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => triggerDocumentDownload(activeDoc)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-semibold cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download {activeDoc.format.toUpperCase()}</span>
                </button>
              </div>
            </div>

            {/* Visual Slide Card */}
            <div
              className={`aspect-video rounded-xl border p-6 sm:p-8 flex flex-col justify-between overflow-y-auto ${
                currentSlide.layout === "title" || currentSlide.layout === "conclusion"
                  ? "bg-[#0F2557] text-white border-[#1D4ED8]/40"
                  : "bg-white dark:bg-[#111827] text-slate-900 dark:text-white border-slate-200 dark:border-slate-800"
              }`}
            >
              <div>
                <p className="text-[11px] font-mono text-cyan-500 mb-1.5">
                  Slide {currentSlide.slideNumber} · {currentSlide.layout.replace("_", " ")}
                </p>
                <h3 className="text-xl sm:text-2xl font-bold">{currentSlide.title}</h3>
                {currentSlide.subtitle && (
                  <p className="text-sm opacity-80 mt-1">{currentSlide.subtitle}</p>
                )}

                {currentSlide.diagramSteps && currentSlide.diagramSteps.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2 mt-4">
                    {currentSlide.diagramSteps.map((step, i) => (
                      <div key={i} className="flex items-center gap-2">
                        <span className="px-3 py-2 rounded-lg bg-[#1D4ED8]/10 dark:bg-cyan-500/15 border border-[#1D4ED8]/30 text-xs font-semibold">
                          {i + 1}. {step}
                        </span>
                        {i < currentSlide.diagramSteps!.length - 1 && (
                          <span className="text-cyan-500 font-bold">→</span>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {currentSlide.chart && currentSlide.chart.labels?.length > 0 && (
                  <div className="mt-4 space-y-2">
                    <p className="text-xs font-semibold opacity-80">
                      {currentSlide.chart.title || currentSlide.chart.seriesName} ({currentSlide.chart.type} chart)
                    </p>
                    <div className="space-y-1.5">
                      {currentSlide.chart.labels.map((lbl, idx) => {
                        const val = Number(currentSlide.chart!.values[idx]) || 0;
                        const max = Math.max(1, ...currentSlide.chart!.values.map((v) => Number(v) || 0));
                        return (
                          <div key={lbl} className="flex items-center gap-3 text-xs">
                            <span className="w-28 truncate">{lbl}</span>
                            <div className="flex-1 h-2.5 rounded bg-slate-200/70 dark:bg-slate-800 overflow-hidden">
                              <div
                                className="h-full bg-[#1D4ED8] dark:bg-cyan-400"
                                style={{ width: `${Math.max(4, (val / max) * 100)}%` }}
                              />
                            </div>
                            <span className="w-12 text-right font-mono tabular-nums">{val}</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {currentSlide.table && currentSlide.table.headers?.length > 0 && (
                  <div className="overflow-x-auto mt-4">
                    <table className="w-full text-xs border-collapse">
                      <thead>
                        <tr className="bg-[#1D4ED8] text-white">
                          {currentSlide.table.headers.map((h, i) => (
                            <th key={i} className="px-2.5 py-1.5 text-left">
                              {h}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {currentSlide.table.rows.map((r, ri) => (
                          <tr key={ri} className="border-b border-slate-200 dark:border-slate-700">
                            {r.map((c, ci) => (
                              <td key={ci} className="px-2.5 py-1.5">
                                {c}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {currentSlide.bullets && currentSlide.bullets.length > 0 && (
                  <ul className="mt-4 space-y-1.5 text-sm list-disc pl-5">
                    {currentSlide.bullets.map((b, i) => (
                      <li key={i}>{b}</li>
                    ))}
                  </ul>
                )}
              </div>

              {currentSlide.speakerNotes && (
                <div className="mt-4 pt-3 border-t border-slate-400/20 text-xs opacity-80">
                  <span className="font-semibold">Speaker Notes: </span>
                  {currentSlide.speakerNotes}
                </div>
              )}
            </div>

            {/* Natural-Language Slide Editor Bar */}
            <div className="rounded-xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-4 space-y-2.5">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Edit Slide {selectedSlideIdx + 1} with Natural Language
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={slideInstruction}
                  onChange={(e) => setSlideInstruction(e.target.value)}
                  placeholder="e.g., Make this slide more visual and replace the bullets with a 4-step process diagram..."
                  className="flex-1 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1322] text-xs sm:text-sm"
                />
                <button
                  type="button"
                  disabled={editingSlide}
                  onClick={() => handleSlideAction("edit")}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-50 text-white text-xs font-semibold whitespace-nowrap cursor-pointer"
                >
                  {editingSlide ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                  <span>Update Slide</span>
                </button>
                <button
                  type="button"
                  disabled={editingSlide}
                  onClick={() => handleSlideAction("add-slide")}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Insert New Slide</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// 3. TEMPLATES LIBRARY VIEW (All 14 Customizable Ready-Made Templates)
// ---------------------------------------------------------------------------

interface TemplatesLibraryViewProps {
  initialTemplateId?: string | null;
  onCreated: (doc: DocumentItem) => void;
  onPreview: (doc: DocumentItem) => void;
}

export function TemplatesLibraryView({
  initialTemplateId,
  onCreated,
  onPreview,
}: TemplatesLibraryViewProps) {
  const [category, setCategory] = useState("All");
  const [selected, setSelected] = useState<DocumentTemplate | null>(() =>
    initialTemplateId
      ? DOCUMENT_TEMPLATES.find((t) => t.id === initialTemplateId) || null
      : null
  );
  const [values, setValues] = useState<Record<string, string>>({});
  const [format, setFormat] = useState<SupportedDocFormat>("pdf");
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [generatedDoc, setGeneratedDoc] = useState<DocumentItem | null>(null);

  useEffect(() => {
    if (initialTemplateId) {
      const found = DOCUMENT_TEMPLATES.find((t) => t.id === initialTemplateId) || null;
      if (found) {
        setSelected(found);
        setFormat(found.defaultFormat);
        setValues({});
        setGeneratedDoc(null);
      }
    }
  }, [initialTemplateId]);

  const categories = [
    "All",
    ...Array.from(new Set(DOCUMENT_TEMPLATES.map((t) => t.category))),
  ];
  const filtered =
    category === "All"
      ? DOCUMENT_TEMPLATES
      : DOCUMENT_TEMPLATES.filter((t) => t.category === category);

  const handleOpenTemplate = (tpl: DocumentTemplate) => {
    setSelected(tpl);
    setFormat(tpl.defaultFormat);
    setValues({});
    setGeneratedDoc(null);
    setError(null);
  };

  const handleGenerateFromTemplate = async () => {
    if (!selected) return;
    setGenerating(true);
    setError(null);
    try {
      const builtPrompt = selected.buildPrompt(values);
      const res = await createAiDocument({
        prompt: builtPrompt,
        format,
        style: selected.style,
        templateId: selected.id,
        includeCoverPage: format === "pdf" || format === "docx",
        includeToc: selected.id === "research_paper" || selected.id === "project_report" || selected.id === "internship_report",
      });
      setGeneratedDoc(res.document);
      onCreated(res.document);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Template generation failed.");
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">
            Document Templates
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Customize any of {DOCUMENT_TEMPLATES.length} ready-made professional templates and generate a real downloadable file.
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                category === cat
                  ? "bg-[#1D4ED8] text-white"
                  : "bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300"
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Customizer Drawer Card when a Template is Selected */}
      {selected && (
        <div className="rounded-xl bg-white dark:bg-[#111827] border border-[#1D4ED8]/40 dark:border-cyan-500/40 p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-xs font-medium text-[#1D4ED8] dark:text-cyan-400">
                {selected.category} · {selected.style} style
              </p>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                Customize: {selected.name}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {selected.description}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSelected(null)}
              className="text-xs text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
            >
              Close
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {selected.fields.map((f) => (
              <div key={f.key} className={f.multiline ? "sm:col-span-2" : ""}>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {f.label}
                </label>
                {f.multiline ? (
                  <textarea
                    rows={3}
                    value={values[f.key] || ""}
                    onChange={(e) => setValues((p) => ({ ...p, [f.key]: e.target.value }))}
                    placeholder={f.placeholder}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1322] text-sm"
                  />
                ) : (
                  <input
                    type="text"
                    value={values[f.key] || ""}
                    onChange={(e) => setValues((p) => ({ ...p, [f.key]: e.target.value }))}
                    placeholder={f.placeholder}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1322] text-sm"
                  />
                )}
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-2 text-xs">
              <span className="font-medium text-slate-600 dark:text-slate-400">Format:</span>
              <select
                value={format}
                onChange={(e) => setFormat(e.target.value as SupportedDocFormat)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1322] text-xs"
              >
                {ALL_FORMATS.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.label}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              disabled={generating}
              onClick={handleGenerateFromTemplate}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-50 text-white text-xs sm:text-sm font-semibold cursor-pointer"
            >
              {generating ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Generating {format.toUpperCase()}…</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  <span>Generate from Template</span>
                </>
              )}
            </button>
          </div>

          {error && (
            <p className="text-xs text-red-600 dark:text-red-400">{error}</p>
          )}
          {generatedDoc && (
            <div className="p-3.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/50 flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs sm:text-sm font-semibold text-emerald-900 dark:text-emerald-200">
                Created: {generatedDoc.name}
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => onPreview(generatedDoc)}
                  className="px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-emerald-300 text-xs font-medium cursor-pointer"
                >
                  Preview
                </button>
                <button
                  type="button"
                  onClick={() => triggerDocumentDownload(generatedDoc)}
                  className="px-3.5 py-1.5 rounded-lg bg-[#1D4ED8] text-white text-xs font-semibold cursor-pointer"
                >
                  Download
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Template Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {filtered.map((tpl) => (
          <div
            key={tpl.id}
            className="p-5 rounded-xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 hover:border-[#1D4ED8] dark:hover:border-cyan-400/60 transition-colors flex flex-col justify-between gap-4"
          >
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>{tpl.category}</span>
                <span className="font-mono font-semibold text-[#1D4ED8] dark:text-cyan-400">
                  {tpl.defaultFormat.toUpperCase()}
                </span>
              </div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                {tpl.name}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                {tpl.description}
              </p>
            </div>
            <button
              type="button"
              onClick={() => handleOpenTemplate(tpl)}
              className="w-full py-2 px-3 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-[#1D4ED8] hover:text-white text-xs font-semibold text-slate-800 dark:text-slate-200 transition-colors cursor-pointer"
            >
              Customize & Generate
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
