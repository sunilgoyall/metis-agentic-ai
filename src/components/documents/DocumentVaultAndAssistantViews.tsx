import {
  Check,
  Clock,
  Download,
  Edit3,
  Eye,
  FileText,
  Folder,
  FolderPlus,
  History,
  Loader2,
  MessageSquareText,
  Paperclip,
  Pencil,
  Search,
  Send,
  Sparkles,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { useMemo, useState } from "react";
import {
  createDocFolder,
  deleteDocFolder,
  deleteDocumentFile,
  sendDocumentAssistantMessage,
  triggerDocumentDownload,
  updateDocumentMeta,
  uploadDocumentFile,
} from "../../lib/documentApi";
import {
  ALL_FORMATS,
  type DocumentFolderItem,
  type DocumentItem,
} from "../../types/documents";
import type { ChatSession } from "../../types/metis";
import { MarkdownRenderer } from "../MarkdownRenderer";
import { ChatExportModal, loadFullSessionMessages } from "./ChatExportModal";
import { FormatIcon, formatDocDate, formatFileSize } from "./DocumentIcon";

// ---------------------------------------------------------------------------
// 1. MY DOCUMENTS — FULL FILE MANAGER (Folders, Search, Filter, Sort, Rename, History)
// ---------------------------------------------------------------------------

interface MyDocumentsViewProps {
  documents: DocumentItem[];
  folders: DocumentFolderItem[];
  onRefresh: () => Promise<void>;
  onDocumentSaved: (doc: DocumentItem) => void;
  onDocumentDeleted: (docId: string) => void;
  onFolderCreated: (folder: DocumentFolderItem) => void;
  onPreview: (doc: DocumentItem) => void;
  onEditDoc: (doc: DocumentItem) => void;
}

export function MyDocumentsView({
  documents,
  folders,
  onRefresh,
  onDocumentSaved,
  onDocumentDeleted,
  onFolderCreated,
  onPreview,
  onEditDoc,
}: MyDocumentsViewProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [formatFilter, setFormatFilter] = useState("all");
  const [activeFolderId, setActiveFolderId] = useState("all");
  const [sortBy, setSortBy] = useState<"newest" | "oldest" | "name" | "size">("newest");
  const [newFolderName, setNewFolderName] = useState("");
  const [creatingFolder, setCreatingFolder] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState("");
  const [historyDoc, setHistoryDoc] = useState<DocumentItem | null>(null);
  const [error, setError] = useState<string | null>(null);

  const filteredDocs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = documents.filter((doc) => {
      if (activeFolderId !== "all" && doc.folderId !== activeFolderId) return false;
      if (formatFilter !== "all" && doc.format !== formatFilter) return false;
      if (
        q &&
        !doc.name.toLowerCase().includes(q) &&
        !doc.summary.toLowerCase().includes(q) &&
        !doc.format.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === "newest") return b.updatedAt - a.updatedAt;
      if (sortBy === "oldest") return a.updatedAt - b.updatedAt;
      if (sortBy === "name") return a.name.localeCompare(b.name);
      return b.sizeBytes - a.sizeBytes;
    });
  }, [documents, activeFolderId, formatFilter, searchQuery, sortBy]);

  const handleUpload = async (file: File | undefined) => {
    if (!file) return;
    setUploading(true);
    setError(null);
    try {
      const targetFolder =
        activeFolderId !== "all" ? activeFolderId : "folder_general";
      const res = await uploadDocumentFile(file, targetFolder);
      onDocumentSaved(res.document);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setUploading(false);
    }
  };

  const handleCreateFolder = async () => {
    const clean = newFolderName.trim();
    if (!clean) return;
    setCreatingFolder(true);
    setError(null);
    try {
      const res = await createDocFolder(clean, "#1D4ED8");
      onFolderCreated(res.folder);
      setNewFolderName("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to create folder.");
    } finally {
      setCreatingFolder(false);
    }
  };

  const handleDeleteFolder = async (folderId: string) => {
    setError(null);
    try {
      await deleteDocFolder(folderId);
      if (activeFolderId === folderId) setActiveFolderId("all");
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to delete folder.");
    }
  };

  const handleCommitRename = async (docId: string) => {
    const clean = renameDraft.trim();
    if (!clean) {
      setRenamingId(null);
      return;
    }
    try {
      const res = await updateDocumentMeta(docId, { name: clean });
      onDocumentSaved(res.document);
      setRenamingId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Rename failed.");
    }
  };

  const handleMoveFolder = async (docId: string, folderId: string) => {
    try {
      const res = await updateDocumentMeta(docId, { folderId });
      onDocumentSaved(res.document);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Move failed.");
    }
  };

  const handleDeleteDoc = async (doc: DocumentItem) => {
    try {
      await deleteDocumentFile(doc.id);
      onDocumentDeleted(doc.id);
      if (historyDoc?.id === doc.id) setHistoryDoc(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Delete failed.");
    }
  };

  return (
    <div className="max-w-6xl mx-auto space-y-6 pb-12">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="font-editorial text-2xl sm:text-3xl font-semibold text-slate-900 dark:text-white tracking-tight">
            My Documents
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Organize generated and uploaded files in folders, inspect revision history, rename, preview, edit, or download anytime.
          </p>
        </div>

        <label className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#1D4ED8] hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer self-start">
          {uploading ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Upload className="w-4 h-4" />
          )}
          <span>{uploading ? "Uploading..." : "Upload Document"}</span>
          <input
            type="file"
            accept=".pdf,.docx,.pptx,.xlsx,.txt,.csv,.rtf,.md,.html,.json,.xml,.odt,.ods,.odp,image/png,image/jpeg"
            onChange={(e) => {
              void handleUpload(e.target.files?.[0]);
              e.target.value = "";
            }}
            className="hidden"
          />
        </label>
      </div>

      {error && (
        <p className="text-xs text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-500/25 rounded-xl px-4 py-2.5">
          {error}
        </p>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Folders Column */}
        <div className="lg:col-span-3 rounded-2xl border border-blue-100 dark:border-white/10 bg-white dark:bg-[#0F172A] p-4 space-y-4 self-start">
          <div className="space-y-1">
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 px-2 pb-1">
              Folders
            </p>
            <button
              type="button"
              onClick={() => setActiveFolderId("all")}
              className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold cursor-pointer ${
                activeFolderId === "all"
                  ? "bg-[#1D4ED8] text-white"
                  : "text-slate-700 dark:text-slate-300 hover:bg-blue-50 dark:hover:bg-white/5"
              }`}
            >
              <span className="inline-flex items-center gap-2">
                <Folder className="w-3.5 h-3.5" />
                All Documents
              </span>
              <span className="tabular-nums opacity-80">{documents.length}</span>
            </button>

            {folders.map((folder) => {
              const count = documents.filter((d) => d.folderId === folder.id).length;
              const isSelected = activeFolderId === folder.id;
              return (
                <div
                  key={folder.id}
                  className={`group flex items-center justify-between gap-1 px-3 py-2 rounded-xl text-xs font-medium ${
                    isSelected
                      ? "bg-blue-50 dark:bg-blue-950/40 text-[#1D4ED8] dark:text-cyan-300 font-semibold"
                      : "text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-white/[0.04]"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setActiveFolderId(folder.id)}
                    className="flex-1 flex items-center gap-2 min-w-0 text-left cursor-pointer"
                  >
                    <Folder className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{folder.name}</span>
                  </button>
                  <span className="text-[11px] opacity-70 tabular-nums">{count}</span>
                  {folder.id !== "folder_general" && (
                    <button
                      type="button"
                      onClick={() => handleDeleteFolder(folder.id)}
                      aria-label={`Delete folder ${folder.name}`}
                      className="opacity-0 group-hover:opacity-100 p-0.5 text-slate-400 hover:text-red-500 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          <div className="pt-3 border-t border-slate-100 dark:border-white/10 space-y-2">
            <input
              type="text"
              value={newFolderName}
              onChange={(e) => setNewFolderName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") void handleCreateFolder();
              }}
              placeholder="New folder name..."
              className="w-full rounded-xl border border-slate-200 dark:border-white/12 bg-slate-50 dark:bg-[#0B1220] px-3 py-2 text-xs text-slate-900 dark:text-white"
            />
            <button
              type="button"
              onClick={handleCreateFolder}
              disabled={creatingFolder || !newFolderName.trim()}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-blue-200 dark:border-blue-500/30 text-xs font-semibold text-[#1D4ED8] dark:text-cyan-300 hover:bg-blue-50 dark:hover:bg-blue-950/35 disabled:opacity-45 cursor-pointer"
            >
              <FolderPlus className="w-3.5 h-3.5" />
              Create Folder
            </button>
          </div>
        </div>

        {/* File Table & Filters */}
        <div className="lg:col-span-9 space-y-4">
          <div className="rounded-2xl border border-blue-100 dark:border-white/10 bg-white dark:bg-[#0F172A] p-4 flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by file name, summary, or format..."
                className="w-full rounded-xl border border-slate-200 dark:border-white/12 bg-slate-50 dark:bg-[#0B1220] pl-9 pr-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#1D4ED8]"
              />
            </div>

            <select
              value={formatFilter}
              onChange={(e) => setFormatFilter(e.target.value)}
              className="rounded-xl border border-slate-200 dark:border-white/12 bg-slate-50 dark:bg-[#0B1220] px-3 py-2 text-xs font-medium text-slate-800 dark:text-white"
            >
              <option value="all">All Formats</option>
              {ALL_FORMATS.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.label}
                </option>
              ))}
            </select>

            <select
              value={sortBy}
              onChange={(e) =>
                setSortBy(e.target.value as "newest" | "oldest" | "name" | "size")
              }
              className="rounded-xl border border-slate-200 dark:border-white/12 bg-slate-50 dark:bg-[#0B1220] px-3 py-2 text-xs font-medium text-slate-800 dark:text-white"
            >
              <option value="newest">Sort: Newest</option>
              <option value="oldest">Sort: Oldest</option>
              <option value="name">Sort: Name (A–Z)</option>
              <option value="size">Sort: Largest Size</option>
            </select>
          </div>

          <div className="rounded-2xl border border-blue-100 dark:border-white/10 bg-white dark:bg-[#0F172A] overflow-hidden">
            {filteredDocs.length === 0 ? (
              <div className="py-16 text-center space-y-2 px-4">
                <FileText className="w-8 h-8 text-blue-400 mx-auto" />
                <p className="text-sm font-semibold text-slate-900 dark:text-white">
                  No documents match your filter
                </p>
                <p className="text-xs text-slate-500">
                  Create a new document, export a Metis conversation, or upload an existing file above.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-white/8">
                {filteredDocs.map((doc) => (
                  <div
                    key={doc.id}
                    className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-blue-50/35 dark:hover:bg-white/[0.02] transition-colors"
                  >
                    <div className="flex items-start gap-3 min-w-0 flex-1">
                      <div className="p-2.5 rounded-xl bg-blue-50 dark:bg-blue-950/35 shrink-0">
                        <FormatIcon format={doc.format} className="w-5 h-5" />
                      </div>
                      <div className="min-w-0 flex-1">
                        {renamingId === doc.id ? (
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              value={renameDraft}
                              onChange={(e) => setRenameDraft(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") void handleCommitRename(doc.id);
                                if (e.key === "Escape") setRenamingId(null);
                              }}
                              autoFocus
                              className="rounded-lg border border-[#1D4ED8] bg-white dark:bg-[#0B1220] px-2.5 py-1 text-xs font-semibold text-slate-900 dark:text-white w-full max-w-xs"
                            />
                            <button
                              type="button"
                              onClick={() => void handleCommitRename(doc.id)}
                              className="p-1.5 rounded-lg bg-[#1D4ED8] text-white cursor-pointer"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onPreview(doc)}
                            className="text-sm font-semibold text-slate-900 dark:text-white hover:text-[#1D4ED8] dark:hover:text-cyan-300 truncate block max-w-full text-left cursor-pointer"
                          >
                            {doc.name}
                          </button>
                        )}
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
                          <span className="font-semibold uppercase text-[#1D4ED8] dark:text-cyan-300">
                            {doc.format}
                          </span>
                          <span>{formatFileSize(doc.sizeBytes)}</span>
                          <span>Created {formatDocDate(doc.createdAt)}</span>
                          <span>Modified {formatDocDate(doc.updatedAt)}</span>
                          <select
                            value={doc.folderId}
                            onChange={(e) => void handleMoveFolder(doc.id, e.target.value)}
                            aria-label={`Folder for ${doc.name}`}
                            className="bg-transparent border border-slate-200 dark:border-white/10 rounded px-1.5 py-0.5 text-[11px] text-slate-600 dark:text-slate-300"
                          >
                            {folders.map((f) => (
                              <option key={f.id} value={f.id}>
                                {f.name}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                      <button
                        type="button"
                        onClick={() => onPreview(doc)}
                        title="Preview"
                        className="p-2 rounded-lg border border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:border-[#1D4ED8] hover:text-[#1D4ED8] dark:hover:text-cyan-300 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onEditDoc(doc)}
                        title="Edit"
                        className="p-2 rounded-lg border border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:border-[#1D4ED8] hover:text-[#1D4ED8] dark:hover:text-cyan-300 cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setRenamingId(doc.id);
                          setRenameDraft(doc.name);
                        }}
                        title="Rename"
                        className="p-2 rounded-lg border border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:border-[#1D4ED8] hover:text-[#1D4ED8] cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setHistoryDoc((prev) => (prev?.id === doc.id ? null : doc))
                        }
                        title="Document History"
                        className="p-2 rounded-lg border border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:border-[#1D4ED8] hover:text-[#1D4ED8] cursor-pointer"
                      >
                        <History className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => triggerDocumentDownload(doc)}
                        title="Download"
                        className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg bg-[#1D4ED8] hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteDoc(doc)}
                        title="Delete"
                        className="p-2 rounded-lg border border-slate-200 dark:border-white/10 text-slate-500 hover:text-red-600 hover:border-red-300 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {historyDoc && (
            <div className="rounded-2xl border border-blue-200 dark:border-blue-500/30 bg-blue-50/60 dark:bg-blue-950/25 p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-[#1D4ED8] dark:text-cyan-300 inline-flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5" />
                  Document History — {historyDoc.name}
                </p>
                <button
                  type="button"
                  onClick={() => setHistoryDoc(null)}
                  className="text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="space-y-1.5">
                {(historyDoc.history || []).map((entry, idx) => (
                  <div
                    key={idx}
                    className="flex items-center justify-between gap-2 text-xs text-slate-700 dark:text-slate-300"
                  >
                    <span>{entry.note}</span>
                    <span className="text-[11px] text-slate-500 tabular-nums shrink-0">
                      {new Date(entry.timestamp).toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 2. AI DOCUMENT ASSISTANT VIEW (Conversational Document Orchestrator)
// ---------------------------------------------------------------------------

interface AiDocumentAssistantViewProps {
  documents: DocumentItem[];
  sessions: ChatSession[];
  onDocumentCreated: (doc: DocumentItem) => void;
  onPreview: (doc: DocumentItem) => void;
  onEditDoc: (doc: DocumentItem) => void;
}

const ASSISTANT_PROMPTS = [
  "Create a professional 8-slide PowerPoint presentation about Artificial Intelligence in 2026",
  "Create an Excel spreadsheet for tracking monthly personal expenses with live SUM and AVERAGE formulas",
  "Convert my latest Metis conversation into a formatted PDF document",
  "Create an executive project report PDF on Cloud Migration Strategy with a risk table",
];

export function AiDocumentAssistantView({
  documents,
  sessions,
  onDocumentCreated,
  onPreview,
  onEditDoc,
}: AiDocumentAssistantViewProps) {
  const [messages, setMessages] = useState<
    Array<{
      id: string;
      role: "user" | "assistant";
      content: string;
      generatedDocument?: DocumentItem;
    }>
  >([
    {
      id: "welcome",
      role: "assistant",
      content:
        "Welcome to the **Metis AI Document Assistant**. Tell me what file you want to create, edit, summarize, or export—from PDFs, Word reports, and PowerPoint decks to Excel spreadsheets with formulas or exporting your latest Metis conversation.",
    },
  ]);
  const [input, setInput] = useState("");
  const [attachedIds, setAttachedIds] = useState<string[]>([]);
  const [showAttachPicker, setShowAttachPicker] = useState(false);
  const [sending, setSending] = useState(false);

  const toggleAttach = (id: string) => {
    setAttachedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleSend = async (overrideText?: string) => {
    const prompt = (overrideText ?? input).trim();
    if (!prompt || sending) return;
    setInput("");

    const userMsg = {
      id: crypto.randomUUID(),
      role: "user" as const,
      content: prompt,
    };
    const nextMessages = [...messages, userMsg];
    setMessages(nextMessages);
    setSending(true);

    try {
      const latestSession = sessions.find((s) => s.messages.length > 0) || sessions[0];
      const fullLatestMsgs = latestSession
        ? loadFullSessionMessages(latestSession)
        : [];

      const res = await sendDocumentAssistantMessage({
        message: prompt,
        history: messages
          .filter((m) => m.id !== "welcome")
          .slice(-10)
          .map((m) => ({ role: m.role, content: m.content })),
        attachedDocIds: attachedIds,
        recentConversation:
          latestSession && fullLatestMsgs.length > 0
            ? {
                title: latestSession.title,
                messages: fullLatestMsgs.map((m) => ({
                  role: m.role,
                  text: m.text,
                  createdAt: m.createdAt,
                })),
              }
            : undefined,
      });

      if (res.generatedDocument) {
        onDocumentCreated(res.generatedDocument);
      }
      setMessages([
        ...nextMessages,
        {
          id: crypto.randomUUID(),
          role: "assistant",
          content: res.reply,
          generatedDocument: res.generatedDocument,
        },
      ]);
    } catch (err) {
      setMessages([
        ...nextMessages,
        {
          id: crypto.randomUUID(),
          role: "assistant",
          content: `I couldn't complete that document request: ${
            err instanceof Error ? err.message : "Request failed."
          }`,
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto h-full flex flex-col gap-4 pb-4">
      <div>
        <h2 className="font-editorial text-2xl sm:text-3xl font-semibold text-slate-900 dark:text-white tracking-tight">
          AI Document Assistant
        </h2>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
          Describe any document workflow in plain language—Metis builds, edits, analyzes, and delivers downloadable files right inside the thread.
        </p>
      </div>

      {/* Quick Prompts */}
      <div className="flex flex-wrap gap-2">
        {ASSISTANT_PROMPTS.map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => void handleSend(p)}
            disabled={sending}
            className="text-left text-xs px-3 py-1.5 rounded-xl border border-blue-200/80 dark:border-blue-500/25 bg-white dark:bg-[#0F172A] text-slate-700 dark:text-slate-200 hover:border-[#1D4ED8] hover:text-[#1D4ED8] dark:hover:text-cyan-300 transition-colors cursor-pointer"
          >
            {p}
          </button>
        ))}
      </div>

      {/* Thread */}
      <div className="flex-1 min-h-[340px] overflow-y-auto rounded-2xl border border-blue-100 dark:border-white/10 bg-white dark:bg-[#0F172A] p-4 sm:p-5 space-y-4">
        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`flex flex-col gap-2 ${
              msg.role === "user" ? "items-end" : "items-start"
            }`}
          >
            <div
              className={`max-w-[88%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                msg.role === "user"
                  ? "bg-[#1D4ED8] text-white"
                  : "bg-slate-50 dark:bg-[#0B1220] border border-slate-200 dark:border-white/10 text-slate-800 dark:text-slate-200"
              }`}
            >
              {msg.role === "assistant" ? (
                <MarkdownRenderer content={msg.content} />
              ) : (
                msg.content
              )}
            </div>

            {msg.generatedDocument && (
              <div className="max-w-[88%] rounded-xl border border-blue-200 dark:border-blue-500/30 bg-blue-50/70 dark:bg-blue-950/30 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <FormatIcon format={msg.generatedDocument.format} className="w-5 h-5 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                      {msg.generatedDocument.name}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                      {msg.generatedDocument.format.toUpperCase()} ·{" "}
                      {formatFileSize(msg.generatedDocument.sizeBytes)}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onPreview(msg.generatedDocument!)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-blue-200 dark:border-blue-500/30 bg-white dark:bg-[#0F172A] text-xs font-semibold text-[#1D4ED8] dark:text-cyan-300 cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    Preview
                  </button>
                  <button
                    type="button"
                    onClick={() => onEditDoc(msg.generatedDocument!)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-white/12 bg-white dark:bg-[#0F172A] text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => triggerDocumentDownload(msg.generatedDocument!)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#1D4ED8] text-white text-xs font-semibold cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download
                  </button>
                </div>
              </div>
            )}
          </div>
        ))}

        {sending && (
          <div className="inline-flex items-center gap-2 text-xs text-[#1D4ED8] dark:text-cyan-300 px-3 py-2 rounded-xl bg-blue-50 dark:bg-blue-950/30">
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
            <span>Working on your document request...</span>
          </div>
        )}
      </div>

      {/* Attach Vault Picker */}
      {showAttachPicker && documents.length > 0 && (
        <div className="rounded-xl border border-blue-200 dark:border-blue-500/25 bg-white dark:bg-[#0F172A] p-3 flex flex-wrap gap-1.5">
          {documents.slice(0, 10).map((doc) => {
            const active = attachedIds.includes(doc.id);
            return (
              <button
                key={doc.id}
                type="button"
                onClick={() => toggleAttach(doc.id)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs border cursor-pointer ${
                  active
                    ? "border-[#1D4ED8] bg-[#1D4ED8] text-white font-semibold"
                    : "border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-300"
                }`}
              >
                <span className="truncate max-w-[160px]">{doc.name}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Composer */}
      <div className="rounded-2xl border border-blue-200 dark:border-white/12 bg-white dark:bg-[#0F172A] p-2.5 flex items-center gap-2">
        <button
          type="button"
          onClick={() => setShowAttachPicker((v) => !v)}
          className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium cursor-pointer ${
            attachedIds.length > 0
              ? "bg-blue-50 dark:bg-blue-950/40 text-[#1D4ED8] dark:text-cyan-300 font-semibold"
              : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5"
          }`}
        >
          <Paperclip className="w-3.5 h-3.5" />
          <span>{attachedIds.length > 0 ? `${attachedIds.length} Attached` : "Attach"}</span>
        </button>

        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              void handleSend();
            }
          }}
          placeholder='Ask Metis: "Create a 10-slide deck on AI" or "Summarize my attached PDF"...'
          className="flex-1 bg-transparent text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none px-1"
        />

        <button
          type="button"
          onClick={() => void handleSend()}
          disabled={sending || !input.trim()}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#1D4ED8] hover:bg-blue-700 disabled:opacity-45 text-white text-xs font-semibold cursor-pointer"
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>Send</span>
          <Send className="w-3 h-3" />
        </button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 3. CHAT TO DOCUMENT VIEW (Export Any Metis Conversation)
// ---------------------------------------------------------------------------

interface ChatToDocumentViewProps {
  sessions: ChatSession[];
  onExported: (doc: DocumentItem) => void;
}

export function ChatToDocumentView({
  sessions,
  onExported,
}: ChatToDocumentViewProps) {
  const [activeExportSession, setActiveExportSession] = useState<ChatSession | null>(
    null
  );

  return (
    <div className="max-w-5xl mx-auto space-y-6 pb-12">
      <div>
        <h2 className="font-editorial text-2xl sm:text-3xl font-semibold text-slate-900 dark:text-white tracking-tight">
          Chat to Document
        </h2>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
          Convert any complete Metis conversation into a formatted PDF, Word (DOCX), Markdown, HTML, or plain text document—with full history preservation and selective message filtering.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {sessions.map((session) => {
          const allMsgs = loadFullSessionMessages(session);
          const lastSnippet = allMsgs[allMsgs.length - 1]?.text || "No messages yet.";
          return (
            <div
              key={session.id}
              className="rounded-2xl border border-blue-100 dark:border-white/10 bg-white dark:bg-[#0F172A] p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="p-2 rounded-xl bg-blue-50 dark:bg-blue-950/40 text-[#1D4ED8] dark:text-cyan-300 shrink-0">
                      <MessageSquareText className="w-4 h-4" />
                    </div>
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                      {session.title}
                    </h3>
                  </div>
                  <span className="text-[11px] font-semibold text-[#1D4ED8] dark:text-cyan-300 tabular-nums shrink-0">
                    {allMsgs.length} msg{allMsgs.length === 1 ? "" : "s"}
                  </span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2 leading-relaxed">
                  {lastSnippet}
                </p>
                <p className="text-[11px] text-slate-400 tabular-nums">
                  Updated {formatDocDate(session.updatedAt)}
                </p>
              </div>

              <button
                type="button"
                disabled={allMsgs.length === 0}
                onClick={() => setActiveExportSession(session)}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-[#1D4ED8] hover:bg-blue-700 disabled:opacity-40 text-white text-xs font-semibold cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export Conversation (PDF / DOCX / MD / HTML / TXT)</span>
              </button>
            </div>
          );
        })}
      </div>

      {activeExportSession && (
        <ChatExportModal
          open={true}
          session={activeExportSession}
          onClose={() => setActiveExportSession(null)}
          onExported={(doc) => {
            onExported(doc);
          }}
        />
      )}
    </div>
  );
}
