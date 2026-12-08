import {
  AlertCircle,
  ArrowRight,
  Check,
  Copy,
  Download,
  FileCode2,
  FileSpreadsheet,
  FileText,
  Loader2,
  Presentation,
  ScanSearch,
  Send,
  Upload,
  Volume2,
  X,
} from "lucide-react";
import { useEffect, useRef, useState, type ChangeEvent } from "react";
import {
  downloadDataUrl,
  formatBytes,
  generateSpeech,
  streamAnalyzeMedia,
} from "../lib/api";
import type { GeneratedAsset, TextModelId } from "../types/metis";
import { MarkdownRenderer } from "./MarkdownRenderer";

interface AnalyzeStudioProps {
  incomingMedia?: {
    dataUrl: string;
    mimeType: string;
    name: string;
  } | null;
  onClearIncoming?: () => void;
  onSaveAsset: (asset: GeneratedAsset) => void;
}

const ANALYSIS_LENSES = [
  { id: "summary", label: "Executive Summary", desc: "Key points & takeaways" },
  { id: "extract", label: "Structured Extract", desc: "Tables, fields & OCR" },
  { id: "qa", label: "Document Q&A", desc: "Grounded file answers" },
  { id: "deep", label: "Deep Breakdown", desc: "Full multimodal inspection" },
  { id: "technical", label: "Technical Audit", desc: "Formulas, code & specs" },
  { id: "creative", label: "Creative Critique", desc: "Framing, tone & edits" },
  {
    id: "accessibility",
    label: "Alt & Transcript",
    desc: "WCAG descriptions & speech",
  },
];

function getDocumentFormatMeta(filename: string): {
  label: string;
  kind: "pdf" | "docx" | "xlsx" | "pptx" | "other";
} {
  const ext = filename.toLowerCase().split(".").pop() || "";
  if (ext === "pdf") return { label: "PDF Document", kind: "pdf" };
  if (ext === "docx") return { label: "Word Document (.docx)", kind: "docx" };
  if (ext === "xlsx") return { label: "Excel Workbook (.xlsx)", kind: "xlsx" };
  if (ext === "pptx")
    return { label: "PowerPoint Deck (.pptx)", kind: "pptx" };
  return { label: "Document ready for analysis", kind: "other" };
}

export function AnalyzeStudio({
  incomingMedia,
  onClearIncoming,
  onSaveAsset,
}: AnalyzeStudioProps) {
  const [sourceKind, setSourceKind] = useState<"file" | "text">("file");
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [textContent, setTextContent] = useState("");
  const [mode, setMode] = useState("summary");
  const [model, setModel] = useState<TextModelId>("gemini-4-hydrogen");
  const [question, setQuestion] = useState("");
  const [result, setResult] = useState<{
    analysis: string;
    model: string;
    fileName: string;
  } | null>(null);
  const [qaHistory, setQaHistory] = useState<
    Array<{ question: string; answer: string }>
  >([]);
  const [followUpQuestion, setFollowUpQuestion] = useState("");
  const [isFollowingUp, setIsFollowingUp] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!incomingMedia) return;
    fetch(incomingMedia.dataUrl)
      .then((r) => r.blob())
      .then((blob) => {
        const f = new File([blob], incomingMedia.name, {
          type: incomingMedia.mimeType || blob.type,
        });
        setSourceKind("file");
        setFile(f);
        setPreviewUrl(incomingMedia.dataUrl);
        setResult(null);
        setAudioUrl(null);
        onClearIncoming?.();
      })
      .catch(() => {
        onClearIncoming?.();
      });
  }, [incomingMedia, onClearIncoming]);

  const handleFilePick = (e: ChangeEvent<HTMLInputElement>) => {
    const picked = e.target.files?.[0];
    if (!picked) return;
    setFile(picked);
    setPreviewUrl(URL.createObjectURL(picked));
    setResult(null);
    setQaHistory([]);
    setAudioUrl(null);
    setError(null);
    e.target.value = "";
  };

  const handleAnalyze = async () => {
    if (isLoading) return;
    if (sourceKind === "file" && !file) return;
    if (sourceKind === "text" && !textContent.trim()) return;

    setIsLoading(true);
    setError(null);
    setAudioUrl(null);
    setQaHistory([]);

    try {
      const initialName =
        sourceKind === "file" && file ? file.name : "Inline Text";
      setResult({
        analysis: "",
        model,
        fileName: initialName,
      });
      const data = await streamAnalyzeMedia(
        {
          file: sourceKind === "file" ? file : null,
          textContent: sourceKind === "text" ? textContent : undefined,
          prompt: question.trim(),
          mode,
          model,
        },
        {
          onMeta: (meta) => {
            setResult((prev) =>
              prev
                ? { ...prev, fileName: meta.fileName }
                : { analysis: "", model, fileName: meta.fileName }
            );
          },
          onChunk: (delta) => {
            setResult((prev) =>
              prev
                ? { ...prev, analysis: prev.analysis + delta }
                : { analysis: delta, model, fileName: initialName }
            );
          },
        }
      );
      setResult({
        analysis: data.analysis,
        model: data.model,
        fileName: data.fileName,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Analysis failed.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleFollowUp = async () => {
    if (!followUpQuestion.trim() || isFollowingUp) return;
    if (sourceKind === "file" && !file) return;
    if (sourceKind === "text" && !textContent.trim()) return;

    const q = followUpQuestion.trim();
    const priorHistory = qaHistory;
    setFollowUpQuestion("");
    setIsFollowingUp(true);
    setError(null);
    setQaHistory((prev) => [...prev, { question: q, answer: "" }]);

    try {
      const data = await streamAnalyzeMedia(
        {
          file: sourceKind === "file" ? file : null,
          textContent: sourceKind === "text" ? textContent : undefined,
          prompt: q,
          mode: "qa",
          model,
          history: priorHistory,
        },
        {
          onChunk: (delta) => {
            setQaHistory((prev) => {
              if (prev.length === 0) return prev;
              const next = [...prev];
              const last = next[next.length - 1];
              next[next.length - 1] = {
                ...last,
                answer: last.answer + delta,
              };
              return next;
            });
          },
        }
      );
      setQaHistory((prev) => {
        if (prev.length === 0) return prev;
        const next = [...prev];
        next[next.length - 1] = { question: q, answer: data.analysis };
        return next;
      });
    } catch (err) {
      setQaHistory((prev) => prev.slice(0, -1));
      setError(err instanceof Error ? err.message : "Follow-up failed.");
    } finally {
      setIsFollowingUp(false);
    }
  };

  const handleReadReport = async () => {
    if (!result || isSpeaking) return;
    setIsSpeaking(true);
    try {
      const cleanText = result.analysis.replace(/[#*`_~>-]/g, " ").slice(0, 1400);
      const speech = await generateSpeech({
        mode: "single",
        text: cleanText,
        voiceName: "Charon",
        style: "Analytical, crisp executive briefing",
      });
      const dataUrl = `data:${speech.mimeType};base64,${speech.audioBase64}`;
      setAudioUrl(dataUrl);
      onSaveAsset({
        id: crypto.randomUUID(),
        kind: "audio",
        title: `Analysis Briefing · ${result.fileName}`,
        prompt: cleanText.slice(0, 120),
        dataUrl,
        mimeType: speech.mimeType,
        model: speech.model,
        createdAt: Date.now(),
        meta: "Briefing · Charon · WAV",
      });
    } catch {
      // Ignore optional readout failure
    } finally {
      setIsSpeaking(false);
    }
  };

  const handleExportMarkdown = () => {
    if (!result) return;
    const blob = new Blob([result.analysis], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    downloadDataUrl(url, `metis-analysis-${Date.now().toString().slice(-5)}.md`);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div className="h-full overflow-y-auto px-4 sm:px-8 py-6">
      <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-[410px_1fr] gap-6 items-start">
        {/* Intake & Configuration */}
        <section className="rounded-xl border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#13161B] p-5 space-y-5">
          <div>
            <h2 className="font-editorial text-xl font-semibold text-neutral-900 dark:text-white">
              Analyze Docs & Files
            </h2>
            <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
              Summarize, extract tables, and ask grounded questions on PDF,
              Word, Excel, PowerPoint & media
            </p>
          </div>

          <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-neutral-100 dark:bg-white/[0.05]">
            <button
              type="button"
              onClick={() => setSourceKind("file")}
              className={`py-2 px-3 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                sourceKind === "file"
                  ? "bg-white dark:bg-[#1D222B] text-neutral-900 dark:text-white shadow-xs"
                  : "text-neutral-600 dark:text-neutral-400"
              }`}
            >
              Document / Media File
            </button>
            <button
              type="button"
              onClick={() => setSourceKind("text")}
              className={`py-2 px-3 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                sourceKind === "text"
                  ? "bg-white dark:bg-[#1D222B] text-neutral-900 dark:text-white shadow-xs"
                  : "text-neutral-600 dark:text-neutral-400"
              }`}
            >
              Paste Text / Code
            </button>
          </div>

          {sourceKind === "file" ? (
            <div>
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.docx,.xlsx,.pptx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.openxmlformats-officedocument.presentationml.presentation,image/*,video/*,audio/*,.txt,.md,.json,.csv,.ts,.tsx,.js,.py"
                onChange={handleFilePick}
                className="hidden"
              />
              {file && previewUrl ? (
                <div className="rounded-lg border border-neutral-200 dark:border-white/10 overflow-hidden bg-neutral-50 dark:bg-[#0D1014]">
                  <div className="flex items-center justify-between px-3 py-2 border-b border-neutral-200 dark:border-white/10 text-xs">
                    <span className="truncate font-medium text-neutral-800 dark:text-neutral-200">
                      {file.name}
                    </span>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-neutral-500 tabular-nums">
                        {formatBytes(file.size)}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setFile(null);
                          setPreviewUrl(null);
                          setQaHistory([]);
                        }}
                        className="text-neutral-400 hover:text-red-500 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <div className="p-3 flex items-center justify-center max-h-56 overflow-hidden">
                    {file.type.startsWith("image/") ? (
                      <img
                        src={previewUrl}
                        alt={file.name}
                        referrerPolicy="no-referrer"
                        className="max-h-48 rounded object-contain"
                      />
                    ) : file.type.startsWith("video/") ? (
                      <video
                        src={previewUrl}
                        controls
                        className="max-h-48 w-full rounded bg-black"
                      />
                    ) : file.type.startsWith("audio/") ? (
                      <audio
                        src={previewUrl}
                        controls
                        className="w-full h-10"
                      />
                    ) : (
                      (() => {
                        const meta = getDocumentFormatMeta(file.name);
                        return (
                          <div className="py-5 flex flex-col items-center gap-1.5 text-xs text-neutral-600 dark:text-neutral-300">
                            {meta.kind === "xlsx" ? (
                              <FileSpreadsheet className="w-6 h-6 text-emerald-600 dark:text-emerald-400" />
                            ) : meta.kind === "pptx" ? (
                              <Presentation className="w-6 h-6 text-amber-700 dark:text-[#E5A93B]" />
                            ) : meta.kind === "pdf" || meta.kind === "docx" ? (
                              <FileText className="w-6 h-6 text-amber-700 dark:text-[#E5A93B]" />
                            ) : (
                              <FileCode2 className="w-6 h-6 text-neutral-500" />
                            )}
                            <span className="font-medium">{meta.label}</span>
                            <span className="text-[11px] text-neutral-500">
                              Grounded via gemini-4-hydrogen
                            </span>
                          </div>
                        );
                      })()
                    )}
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full py-9 px-4 rounded-lg border border-dashed border-neutral-300 dark:border-white/15 hover:border-amber-600/60 dark:hover:border-[#E5A93B]/60 flex flex-col items-center gap-2 text-xs text-neutral-600 dark:text-neutral-400 transition-colors cursor-pointer"
                >
                  <Upload className="w-5 h-5" />
                  <span className="font-medium text-neutral-800 dark:text-neutral-200">
                    Upload PDF, Word (.docx), Excel (.xlsx), PowerPoint (.pptx), or media
                  </span>
                  <span className="text-[11px] text-neutral-500">
                    Large files & videos automatically route through the Files API
                  </span>
                </button>
              )}
            </div>
          ) : (
            <textarea
              rows={6}
              value={textContent}
              onChange={(e) => setTextContent(e.target.value)}
              placeholder="Paste source code, logs, research prose, JSON payloads, or legal clauses to audit..."
              className="w-full rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#0E1116] p-3 text-xs font-mono text-neutral-900 dark:text-white focus:outline-none focus:border-[#E5A93B]"
            />
          )}

          {/* Analysis Lens Selector */}
          <div className="space-y-2">
            <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300">
              Inspection Lens
            </label>
            <div className="grid grid-cols-1 gap-1.5">
              {ANALYSIS_LENSES.map((lens) => (
                <button
                  key={lens.id}
                  type="button"
                  onClick={() => setMode(lens.id)}
                  className={`flex items-center justify-between px-3 py-2 rounded-lg border text-left text-xs transition-colors cursor-pointer ${
                    mode === lens.id
                      ? "border-amber-600 dark:border-[#E5A93B] bg-amber-600/5 dark:bg-[#E5A93B]/10 text-neutral-900 dark:text-white"
                      : "border-neutral-200 dark:border-white/10 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-50 dark:hover:bg-white/[0.03]"
                  }`}
                >
                  <span className="font-medium">{lens.label}</span>
                  <span className="text-[11px] text-neutral-500">
                    {lens.desc}
                  </span>
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 text-xs">
            <div className="space-y-1.5">
              <label className="block font-medium text-neutral-700 dark:text-neutral-300">
                Specific Question (Optional)
              </label>
              <input
                type="text"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="e.g. Identify every architectural material or flag security bugs..."
                className="w-full rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#0E1116] px-3 py-2 text-neutral-900 dark:text-white focus:outline-none focus:border-[#E5A93B]"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block font-medium text-neutral-700 dark:text-neutral-300">
                Analysis Engine
              </label>
              <select
                value={model}
                onChange={(e) => setModel(e.target.value as TextModelId)}
                className="w-full rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#0E1116] px-3 py-2 text-neutral-900 dark:text-white focus:outline-none focus:border-[#E5A93B]"
              >
                <option value="gemini-4-hydrogen">
                  Metis Core (Default)
                </option>
                <option value="gemini-3.1-flash-lite">
                  Metis Swift (Fast)
                </option>
              </select>
            </div>
          </div>

          {error && (
            <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 flex items-start gap-2.5 text-xs text-red-700 dark:text-red-300">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <p>{error}</p>
            </div>
          )}

          <button
            type="button"
            onClick={handleAnalyze}
            disabled={
              isLoading ||
              (sourceKind === "file" ? !file : !textContent.trim())
            }
            className="w-full py-2.5 px-4 rounded-lg bg-[#D97706] dark:bg-[#E5A93B] text-white dark:text-[#101216] text-sm font-semibold hover:opacity-90 disabled:opacity-40 transition-opacity inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            {isLoading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Inspecting Content...</span>
              </>
            ) : (
              <>
                <ScanSearch className="w-4 h-4" />
                <span>Run Multimodal Analysis</span>
              </>
            )}
          </button>
        </section>

        {/* Analysis Report Pane */}
        <section className="rounded-xl border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#13161B] min-h-[540px] flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 border-b border-neutral-200 dark:border-white/10">
            <div className="text-xs text-neutral-500 dark:text-neutral-400">
              <span className="font-medium text-neutral-800 dark:text-neutral-200">
                Inspection Report
              </span>
              {result && (
                <>
                  <span className="mx-1.5" aria-hidden="true">
                    ·
                  </span>
                  <span>{result.fileName}</span>
                </>
              )}
            </div>

            {result && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleReadReport}
                  disabled={isSpeaking}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-white/10 cursor-pointer"
                >
                  {isSpeaking ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Volume2 className="w-3.5 h-3.5" />
                  )}
                  <span>Briefing Audio</span>
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await navigator.clipboard
                      .writeText(result.analysis)
                      .catch(() => {});
                    setCopied(true);
                    setTimeout(() => setCopied(false), 1600);
                  }}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-white/10 cursor-pointer"
                >
                  {copied ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-500" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleExportMarkdown}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-neutral-900 dark:bg-white text-white dark:text-neutral-950 hover:opacity-90 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export MD</span>
                </button>
              </div>
            )}
          </div>

          {audioUrl && (
            <div className="px-6 py-3 bg-neutral-50 dark:bg-[#0D1014] border-b border-neutral-200 dark:border-white/10">
              <audio src={audioUrl} controls autoPlay className="w-full h-9" />
            </div>
          )}

          <div className="p-6 flex-1">
            {isLoading ? (
              <div className="py-24 text-center space-y-3">
                <Loader2 className="w-7 h-7 animate-spin text-[#E5A93B] mx-auto" />
                <p className="text-sm font-medium text-neutral-800 dark:text-neutral-200">
                  Analyzing multimodal signals...
                </p>
                <p className="text-xs text-neutral-500">
                  Extracting structure, fine details, and grounded insights
                </p>
              </div>
            ) : result ? (
              <div className="space-y-6">
                <MarkdownRenderer content={result.analysis} />

                {/* Interactive Follow-Up Q&A Grounded in Uploaded Document */}
                <div className="pt-4 border-t border-neutral-200 dark:border-white/10 space-y-3">
                  <p className="text-xs font-semibold text-neutral-800 dark:text-neutral-200">
                    Ask Follow-Up Questions on {result.fileName}
                  </p>
                  {qaHistory.map((turn, idx) => (
                    <div
                      key={idx}
                      className="rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#0D1014] p-4 space-y-2"
                    >
                      <p className="text-xs font-semibold text-amber-800 dark:text-[#E5A93B] flex items-center gap-1.5">
                        <ArrowRight className="w-3.5 h-3.5" />
                        <span>{turn.question}</span>
                      </p>
                      <MarkdownRenderer content={turn.answer} />
                    </div>
                  ))}
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={followUpQuestion}
                      onChange={(e) => setFollowUpQuestion(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") handleFollowUp();
                      }}
                      placeholder="Ask a specific question grounded in this uploaded file..."
                      className="flex-1 rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#0E1116] px-3 py-2 text-xs text-neutral-900 dark:text-white focus:outline-none focus:border-[#E5A93B]"
                    />
                    <button
                      type="button"
                      onClick={handleFollowUp}
                      disabled={isFollowingUp || !followUpQuestion.trim()}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-neutral-900 dark:bg-white text-white dark:text-neutral-950 text-xs font-semibold disabled:opacity-40 cursor-pointer"
                    >
                      {isFollowingUp ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Send className="w-3.5 h-3.5" />
                      )}
                      <span>Ask</span>
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="py-24 max-w-md mx-auto text-center space-y-2.5">
                <ScanSearch className="w-8 h-8 mx-auto text-neutral-400 dark:text-neutral-600" />
                <p className="font-editorial text-xl text-neutral-800 dark:text-neutral-200">
                  Drop a document or artifact to begin
                </p>
                <p className="text-xs text-neutral-500 dark:text-neutral-400 leading-relaxed">
                  Metis analyzes PDFs, Word docs (.docx), Excel workbooks
                  (.xlsx), PowerPoint decks (.pptx), photos, videos, audio, and
                  source code using <span className="font-mono">gemini-4-hydrogen</span>.
                </p>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
