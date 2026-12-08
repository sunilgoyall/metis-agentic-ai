import {
  Check,
  Download,
  Eye,
  FileText,
  Loader2,
  X,
} from "lucide-react";
import { useMemo, useState } from "react";
import {
  exportConversationToDocument,
  triggerDocumentDownload,
} from "../../lib/documentApi";
import type { DocumentItem } from "../../types/documents";
import type { ChatMessage, ChatSession } from "../../types/metis";
import { DocumentPreviewModal } from "./DocumentIcon";

const SESSIONS_STORAGE_KEY = "metis_sessions_v1";

/** Loads the complete session from persistent storage merged with live in-memory messages so zero messages or attachments are silently dropped. */
export function loadFullSessionMessages(session: ChatSession): ChatMessage[] {
  try {
    const raw = localStorage.getItem(SESSIONS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as ChatSession[];
      const persisted = Array.isArray(parsed)
        ? parsed.find((s) => s.id === session.id)
        : undefined;
      if (persisted && persisted.messages.length > session.messages.length) {
        return persisted.messages;
      }
    }
  } catch {
    // Fallback to live session
  }
  return session.messages || [];
}

interface ChatExportModalProps {
  open: boolean;
  session: ChatSession;
  onClose: () => void;
  onExported?: (doc: DocumentItem) => void;
}

export function ChatExportModal({
  open,
  session,
  onClose,
  onExported,
}: ChatExportModalProps) {
  const fullMessages = useMemo(
    () => loadFullSessionMessages(session),
    [session]
  );

  const [format, setFormat] = useState<"pdf" | "docx" | "txt" | "md" | "html">("pdf");
  const [speakerFilter, setSpeakerFilter] = useState<"both" | "userOnly" | "aiOnly">("both");
  const [selectionMode, setSelectionMode] = useState<"all" | "selected" | "dateRange">("all");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [dateStart, setDateStart] = useState("");
  const [dateEnd, setDateEnd] = useState("");
  const [includeTimestamps, setIncludeTimestamps] = useState(true);
  const [includeCodeBlocks, setIncludeCodeBlocks] = useState(true);
  const [includeTables, setIncludeTables] = useState(true);
  const [includeImages, setIncludeImages] = useState(true);
  const [includeAttachments, setIncludeAttachments] = useState(true);
  const [customTitle, setCustomTitle] = useState(session.title || "Metis Conversation");
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [exportedDoc, setExportedDoc] = useState<DocumentItem | null>(null);
  const [exportedCount, setExportedCount] = useState(0);
  const [previewDoc, setPreviewDoc] = useState<DocumentItem | null>(null);

  if (!open) return null;

  const toggleMsgId = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleExport = async () => {
    if (fullMessages.length === 0) {
      setError("This conversation has no messages yet.");
      return;
    }
    if (selectionMode === "selected" && selectedIds.length === 0) {
      setError("Select at least one message to export.");
      return;
    }
    setExporting(true);
    setError(null);
    try {
      const res = await exportConversationToDocument({
        title: customTitle.trim() || session.title || "Metis Conversation",
        format,
        messages: fullMessages,
        speakerFilter,
        selectedMessageIds: selectionMode === "selected" ? selectedIds : undefined,
        dateStart: selectionMode === "dateRange" && dateStart ? dateStart : undefined,
        dateEnd: selectionMode === "dateRange" && dateEnd ? dateEnd : undefined,
        includeTimestamps,
        includeCodeBlocks,
        includeTables,
        includeImages,
        includeAttachments,
      });
      setExportedDoc(res.document);
      setExportedCount(res.exportedMessageCount);
      onExported?.(res.document);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Conversation export failed.");
    } finally {
      setExporting(false);
    }
  };

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 backdrop-blur-xs p-4"
        role="dialog"
        aria-modal="true"
        aria-label="Export Conversation"
      >
        <div className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-xl bg-white dark:bg-[#0E1422] border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <FileText className="w-5 h-5 text-[#1D4ED8] dark:text-cyan-400 shrink-0" />
              <div className="min-w-0">
                <h2 className="text-base font-semibold text-slate-900 dark:text-white truncate">
                  Export Conversation
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                  {fullMessages.length} full message{fullMessages.length === 1 ? "" : "s"} loaded from persistent history
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close export modal"
              className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-5">
            {/* Title */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Document Title
              </label>
              <input
                type="text"
                value={customTitle}
                onChange={(e) => setCustomTitle(e.target.value)}
                className="w-full px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#131B2E] text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/40"
              />
            </div>

            {/* Format */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Export Format
              </label>
              <div className="grid grid-cols-5 gap-2">
                {(["pdf", "docx", "txt", "md", "html"] as const).map((fmt) => (
                  <button
                    key={fmt}
                    type="button"
                    onClick={() => setFormat(fmt)}
                    className={`py-2 px-2 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                      format === fmt
                        ? "bg-[#1D4ED8] text-white border-[#1D4ED8]"
                        : "bg-white dark:bg-[#131B2E] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-[#1D4ED8]/50"
                    }`}
                  >
                    {fmt.toUpperCase()}
                  </button>
                ))}
              </div>
            </div>

            {/* Scope & Speaker Filters */}
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Message Scope
                </label>
                <div className="flex gap-1.5">
                  {(
                    [
                      { id: "all", label: "Entire Chat" },
                      { id: "selected", label: "Selected" },
                      { id: "dateRange", label: "Date Range" },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setSelectionMode(opt.id)}
                      className={`flex-1 py-2 px-2 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap cursor-pointer ${
                        selectionMode === opt.id
                          ? "bg-[#1D4ED8]/10 dark:bg-[#1D4ED8]/25 text-[#1D4ED8] dark:text-cyan-200 border-[#1D4ED8]/40"
                          : "border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Participants
                </label>
                <div className="flex gap-1.5">
                  {(
                    [
                      { id: "both", label: "User & AI" },
                      { id: "userOnly", label: "User Only" },
                      { id: "aiOnly", label: "AI Only" },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setSpeakerFilter(opt.id)}
                      className={`flex-1 py-2 px-2 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap cursor-pointer ${
                        speakerFilter === opt.id
                          ? "bg-[#1D4ED8]/10 dark:bg-[#1D4ED8]/25 text-[#1D4ED8] dark:text-cyan-200 border-[#1D4ED8]/40"
                          : "border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Optional Date Range */}
            {selectionMode === "dateRange" && (
              <div className="grid grid-cols-2 gap-3 p-3 rounded-lg bg-slate-50 dark:bg-[#131B2E] border border-slate-200 dark:border-slate-700">
                <div>
                  <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
                    From Date
                  </label>
                  <input
                    type="date"
                    value={dateStart}
                    onChange={(e) => setDateStart(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0E1422] text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
                    To Date
                  </label>
                  <input
                    type="date"
                    value={dateEnd}
                    onChange={(e) => setDateEnd(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0E1422] text-xs"
                  />
                </div>
              </div>
            )}

            {/* Optional Message Picker */}
            {selectionMode === "selected" && (
              <div className="max-h-44 overflow-y-auto rounded-lg border border-slate-200 dark:border-slate-700 divide-y divide-slate-100 dark:divide-slate-800">
                {fullMessages.map((m, i) => {
                  const checked = selectedIds.includes(m.id);
                  return (
                    <label
                      key={m.id}
                      className="flex items-start gap-2.5 p-2.5 text-xs hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleMsgId(m.id)}
                        className="mt-0.5 accent-[#1D4ED8]"
                      />
                      <div className="min-w-0">
                        <span className="font-semibold text-slate-800 dark:text-slate-200">
                          #{i + 1} {m.role === "user" ? "User" : "Metis AI"}:
                        </span>{" "}
                        <span className="text-slate-600 dark:text-slate-400 line-clamp-1">
                          {m.text || "(Attachment)"}
                        </span>
                      </div>
                    </label>
                  );
                })}
              </div>
            )}

            {/* Inclusion Toggles */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                Content & Layout Options
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
                {[
                  { label: "Include Timestamps", checked: includeTimestamps, set: setIncludeTimestamps },
                  { label: "Include Code Blocks", checked: includeCodeBlocks, set: setIncludeCodeBlocks },
                  { label: "Include Tables", checked: includeTables, set: setIncludeTables },
                  { label: "Include Images", checked: includeImages, set: setIncludeImages },
                  { label: "Include Attachments", checked: includeAttachments, set: setIncludeAttachments },
                ].map((opt) => (
                  <label
                    key={opt.label}
                    className="flex items-center gap-2 p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-[#131B2E] cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={opt.checked}
                      onChange={(e) => opt.set(e.target.checked)}
                      className="accent-[#1D4ED8]"
                    />
                    <span className="text-slate-700 dark:text-slate-200">{opt.label}</span>
                  </label>
                ))}
              </div>
            </div>

            {error && (
              <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 text-xs text-red-700 dark:text-red-300">
                {error}
              </div>
            )}

            {exportedDoc && (
              <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/50 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Check className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-emerald-900 dark:text-emerald-200 truncate">
                      {exportedDoc.name}
                    </p>
                    <p className="text-xs text-emerald-700 dark:text-emerald-300">
                      Exported {exportedCount} message{exportedCount === 1 ? "" : "s"} · Saved to My Documents
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setPreviewDoc(exportedDoc)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-emerald-300 dark:border-emerald-800 text-xs font-medium text-emerald-800 dark:text-emerald-200 cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>Preview</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => triggerDocumentDownload(exportedDoc)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-semibold cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2.5 bg-slate-50/70 dark:bg-[#0B101D]">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800 cursor-pointer"
            >
              Close
            </button>
            <button
              type="button"
              disabled={exporting || fullMessages.length === 0}
              onClick={handleExport}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-50 text-white text-xs font-semibold transition-colors cursor-pointer"
            >
              {exporting ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Generating {format.toUpperCase()}…</span>
                </>
              ) : (
                <>
                  <Download className="w-3.5 h-3.5" />
                  <span>Generate {format.toUpperCase()} Document</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      <DocumentPreviewModal doc={previewDoc} onClose={() => setPreviewDoc(null)} />
    </>
  );
}
