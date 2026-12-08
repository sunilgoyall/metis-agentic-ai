import {
  ArrowRight,
  Clock,
  Download,
  Edit3,
  Eye,
  FileSearch,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  LayoutTemplate,
  MessageSquareText,
  Presentation,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import { triggerDocumentDownload } from "../../lib/documentApi";
import {
  DOCUMENT_TEMPLATES,
  type DocumentItem,
  type DocumentStudioTab,
  type SupportedDocFormat,
} from "../../types/documents";
import { FormatIcon, formatDocDate, formatFileSize } from "./DocumentIcon";

interface DocumentDashboardViewProps {
  documents: DocumentItem[];
  onNavigate: (tab: DocumentStudioTab, presetFormat?: SupportedDocFormat) => void;
  onPreview: (doc: DocumentItem) => void;
  onEditDoc: (doc: DocumentItem) => void;
  onPickTemplate: (templateId: string) => void;
}

export function DocumentDashboardView({
  documents,
  onNavigate,
  onPreview,
  onEditDoc,
  onPickTemplate,
}: DocumentDashboardViewProps) {
  const recentDocs = documents.slice(0, 6);
  const historyEvents = documents
    .flatMap((doc) =>
      (doc.history || []).slice(0, 2).map((h) => ({
        docId: doc.id,
        docName: doc.name,
        format: doc.format,
        timestamp: h.timestamp,
        note: h.note,
        doc,
      }))
    )
    .sort((a, b) => b.timestamp - a.timestamp)
    .slice(0, 8);

  const mainActions: Array<{
    title: string;
    desc: string;
    icon: typeof FileText;
    onClick: () => void;
  }> = [
    {
      title: "Create Document",
      desc: "Generate PDF, DOCX, Markdown, HTML, RTF, or ODT from natural language.",
      icon: FileText,
      onClick: () => onNavigate("create", "pdf"),
    },
    {
      title: "Edit Document",
      desc: "AI-guided editing, rich-text layout studio, and full PDF toolkit.",
      icon: Edit3,
      onClick: () => onNavigate("edit"),
    },
    {
      title: "Convert File",
      desc: "Convert PDF, DOCX, PPTX, XLSX, CSV, HTML, Images, and OpenDocument.",
      icon: RefreshCw,
      onClick: () => onNavigate("convert"),
    },
    {
      title: "Create Presentation",
      desc: "Build styled PowerPoint decks with charts, diagrams, and speaker notes.",
      icon: Presentation,
      onClick: () => onNavigate("presentation"),
    },
    {
      title: "Create Spreadsheet",
      desc: "Generate Excel workbooks with structured tables and live formulas.",
      icon: FileSpreadsheet,
      onClick: () => onNavigate("create", "xlsx"),
    },
    {
      title: "Chat to PDF",
      desc: "Export entire Metis conversations into PDF, DOCX, Markdown, or HTML.",
      icon: MessageSquareText,
      onClick: () => onNavigate("chat-export"),
    },
    {
      title: "Analyze Document",
      desc: "Summarize long PDFs, extract tables, compare files, and ask Q&A.",
      icon: FileSearch,
      onClick: () => onNavigate("analyze"),
    },
  ];

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-8">
      {/* Hero Banner */}
      <section className="rounded-xl border border-[#1D4ED8]/20 dark:border-cyan-500/20 bg-gradient-to-br from-[#0F2557] via-[#1D4ED8] to-[#0E7490] text-white p-6 sm:p-8 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
        <div className="space-y-2 max-w-2xl">
          <p className="text-xs font-semibold tracking-wider text-cyan-200">
            Create. Edit. Convert. Organize.
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-balance">
            METIS DOCUMENT STUDIO
          </h1>
          <p className="text-sm sm:text-base text-blue-100 leading-relaxed">
            Your Ideas. Your Documents. Created by AI. Generate real PDFs, Word documents,
            PowerPoint decks, and formula-powered Excel workbooks in one workspace.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate("assistant")}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-white text-[#1D4ED8] hover:bg-blue-50 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer"
          >
            <Sparkles className="w-4 h-4" />
            <span>Open AI Assistant</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate("documents")}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-white/15 hover:bg-white/25 text-white border border-white/25 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap cursor-pointer"
          >
            <FolderOpen className="w-4 h-4" />
            <span>My Documents ({documents.length})</span>
          </button>
        </div>
      </section>

      {/* Main Action Cards */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            Core Document Workflows
          </h2>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            14 supported file formats
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {mainActions.map((act) => {
            const Icon = act.icon;
            return (
              <button
                key={act.title}
                type="button"
                onClick={act.onClick}
                className="group text-left p-4 rounded-xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 hover:border-[#1D4ED8] dark:hover:border-cyan-400/60 transition-colors flex flex-col justify-between gap-4 cursor-pointer"
              >
                <div className="space-y-2.5">
                  <div className="w-9 h-9 rounded-lg bg-[#1D4ED8]/10 dark:bg-[#1D4ED8]/20 text-[#1D4ED8] dark:text-cyan-300 flex items-center justify-center">
                    <Icon className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white group-hover:text-[#1D4ED8] dark:group-hover:text-cyan-300 transition-colors">
                      {act.title}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                      {act.desc}
                    </p>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 text-xs font-medium text-[#1D4ED8] dark:text-cyan-400">
                  <span>Open</span>
                  <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Recent Documents & Quick Access */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 rounded-xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Recent Documents
            </h2>
            <button
              type="button"
              onClick={() => onNavigate("documents")}
              className="text-xs font-medium text-[#1D4ED8] dark:text-cyan-400 hover:underline cursor-pointer"
            >
              View All
            </button>
          </div>

          {recentDocs.length === 0 ? (
            <div className="p-8 text-center space-y-3">
              <p className="text-sm text-slate-600 dark:text-slate-400">
                No documents created or uploaded yet. Generate your first PDF, Word file,
                presentation, or spreadsheet to see it here.
              </p>
              <button
                type="button"
                onClick={() => onNavigate("create", "pdf")}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-semibold cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Create First Document</span>
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {recentDocs.map((doc) => (
                <div
                  key={doc.id}
                  className="px-5 py-3 flex items-center justify-between gap-3 hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <FormatIcon format={doc.format} className="w-4 h-4 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                        {doc.name}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                        {doc.format.toUpperCase()} · {formatFileSize(doc.sizeBytes)} ·{" "}
                        {formatDocDate(doc.updatedAt)}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onPreview(doc)}
                      aria-label={`Preview ${doc.name}`}
                      className="p-1.5 rounded-lg text-slate-500 hover:text-[#1D4ED8] dark:hover:text-cyan-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <Eye className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onEditDoc(doc)}
                      aria-label={`Edit ${doc.name}`}
                      className="p-1.5 rounded-lg text-slate-500 hover:text-[#1D4ED8] dark:hover:text-cyan-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => triggerDocumentDownload(doc)}
                      aria-label={`Download ${doc.name}`}
                      className="p-1.5 rounded-lg text-slate-500 hover:text-[#1D4ED8] dark:hover:text-cyan-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <Download className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Document History & Quick Access */}
        <div className="rounded-xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2">
            <Clock className="w-4 h-4 text-[#1D4ED8] dark:text-cyan-400" />
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Document History
            </h2>
          </div>
          <div className="p-4 flex-1 space-y-3 overflow-y-auto max-h-72">
            {historyEvents.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 py-4 text-center">
                Document creations, edits, conversions, and chat exports will be tracked here.
              </p>
            ) : (
              historyEvents.map((ev, idx) => (
                <button
                  key={`${ev.docId}-${idx}`}
                  type="button"
                  onClick={() => onPreview(ev.doc)}
                  className="w-full text-left pb-3 border-b border-slate-100 dark:border-slate-800 last:border-b-0 last:pb-0 hover:opacity-80 cursor-pointer"
                >
                  <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                    {ev.docName}
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5 line-clamp-1">
                    {ev.note}
                  </p>
                  <p className="text-[11px] text-slate-400 font-mono tabular-nums mt-0.5">
                    {formatDocDate(ev.timestamp)}
                  </p>
                </button>
              ))
            )}
          </div>
        </div>
      </section>

      {/* Featured Templates */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <LayoutTemplate className="w-4 h-4 text-[#1D4ED8] dark:text-cyan-400" />
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              My Templates
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate("templates")}
            className="text-xs font-medium text-[#1D4ED8] dark:text-cyan-400 hover:underline cursor-pointer"
          >
            Browse all {DOCUMENT_TEMPLATES.length} templates
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {DOCUMENT_TEMPLATES.slice(0, 8).map((tpl) => (
            <button
              key={tpl.id}
              type="button"
              onClick={() => onPickTemplate(tpl.id)}
              className="text-left p-4 rounded-xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 hover:border-[#1D4ED8] dark:hover:border-cyan-400/60 transition-colors space-y-1.5 cursor-pointer"
            >
              <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                <span>{tpl.category}</span>
                <span className="font-mono font-semibold text-[#1D4ED8] dark:text-cyan-400">
                  {tpl.defaultFormat.toUpperCase()}
                </span>
              </div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                {tpl.name}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2">
                {tpl.description}
              </p>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
