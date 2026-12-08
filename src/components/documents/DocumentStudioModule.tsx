import { onAuthStateChanged, type User } from "firebase/auth";
import {
  ArrowRightLeft,
  Cloud,
  CloudOff,
  Edit3,
  FilePlus2,
  FileSearch,
  FolderOpen,
  LayoutDashboard,
  LayoutTemplate,
  Loader2,
  MessageSquareText,
  Presentation,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { fetchVaultFiles, deleteDocumentFile } from "../../lib/documentApi";
import {
  deleteCloudDocumentMeta,
  syncDocumentMetaToCloud,
  syncFolderToCloud,
} from "../../lib/documentStore";
import {
  auth,
  signInWithGoogle,
  signOutMedicalAccount,
} from "../../lib/firebase";
import type {
  DocumentFolderItem,
  DocumentItem,
  DocumentStudioTab,
  SupportedDocFormat,
} from "../../types/documents";
import type { ChatSession } from "../../types/metis";
import {
  DocumentCreatorView,
  PresentationDesignerView,
  TemplatesLibraryView,
} from "./DocumentCreatorAndPptxViews";
import { DocumentDashboardView } from "./DocumentDashboardView";
import {
  DocumentAnalyzerView,
  DocumentConverterView,
  DocumentEditorView,
} from "./DocumentEditorAndConvertViews";
import {
  DocumentPreviewModal,
  DocumentSparkleIcon,
} from "./DocumentIcon";
import {
  AiDocumentAssistantView,
  ChatToDocumentView,
  MyDocumentsView,
} from "./DocumentVaultAndAssistantViews";

interface DocumentStudioModuleProps {
  sessions: ChatSession[];
}

const NAV_ITEMS: Array<{
  id: DocumentStudioTab;
  label: string;
  icon: typeof LayoutDashboard;
}> = [
  { id: "dashboard", label: "Overview", icon: LayoutDashboard },
  { id: "create", label: "Create New", icon: FilePlus2 },
  { id: "presentation", label: "Presentations", icon: Presentation },
  { id: "edit", label: "Edit & PDF", icon: Edit3 },
  { id: "convert", label: "Convert Files", icon: ArrowRightLeft },
  { id: "analyze", label: "Analyze Docs", icon: FileSearch },
  { id: "chat-export", label: "Chat to Doc", icon: MessageSquareText },
  { id: "assistant", label: "AI Assistant", icon: Sparkles },
  { id: "documents", label: "My Documents", icon: FolderOpen },
  { id: "templates", label: "Templates", icon: LayoutTemplate },
];

export function DocumentStudioModule({ sessions }: DocumentStudioModuleProps) {
  const [activeTab, setActiveTab] = useState<DocumentStudioTab>("dashboard");
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [folders, setFolders] = useState<DocumentFolderItem[]>([]);
  const [loadingVault, setLoadingVault] = useState(true);
  const [previewDoc, setPreviewDoc] = useState<DocumentItem | null>(null);
  const [editingDoc, setEditingDoc] = useState<DocumentItem | null>(null);
  const [creatorFormat, setCreatorFormat] = useState<SupportedDocFormat | "auto">("auto");
  const [creatorPrompt, setCreatorPrompt] = useState<string>("");
  const [selectedTemplateId, setSelectedTemplateId] = useState<string | null>(null);

  // Optional Cloud Sync via Firebase Auth + Firestore
  const [cloudUser, setCloudUser] = useState<User | null>(() => auth.currentUser);
  const [syncingCloud, setSyncingCloud] = useState(false);
  const [cloudNote, setCloudNote] = useState<string | null>(null);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => setCloudUser(u));
    return unsub;
  }, []);

  const refreshVault = useCallback(async () => {
    setLoadingVault(true);
    try {
      const data = await fetchVaultFiles();
      setDocuments(data.documents || []);
      setFolders(data.folders || []);
    } catch {
      // Keep existing state if transient error
    } finally {
      setLoadingVault(false);
    }
  }, []);

  useEffect(() => {
    void refreshVault();
  }, [refreshVault]);

  const handleDocumentSaved = useCallback(
    (doc: DocumentItem) => {
      setDocuments((prev) => {
        const exists = prev.some((d) => d.id === doc.id);
        return exists
          ? prev.map((d) => (d.id === doc.id ? doc : d))
          : [doc, ...prev];
      });
      if (cloudUser) {
        void syncDocumentMetaToCloud(cloudUser, doc).catch(() => {});
      }
    },
    [cloudUser]
  );

  const handleDocumentDeleted = useCallback(
    (docId: string) => {
      setDocuments((prev) => prev.filter((d) => d.id !== docId));
      setPreviewDoc((prev) => (prev?.id === docId ? null : prev));
      if (cloudUser) {
        void deleteCloudDocumentMeta(cloudUser, docId).catch(() => {});
      }
    },
    [cloudUser]
  );

  const handleFolderCreated = useCallback(
    (folder: DocumentFolderItem) => {
      setFolders((prev) => [...prev, folder]);
      if (cloudUser) {
        void syncFolderToCloud(cloudUser, folder).catch(() => {});
      }
    },
    [cloudUser]
  );

  const handleToggleCloudSync = async () => {
    setCloudNote(null);
    if (cloudUser) {
      await signOutMedicalAccount();
      setCloudNote("Cloud sync disconnected.");
      return;
    }
    setSyncingCloud(true);
    try {
      const user = await signInWithGoogle();
      await Promise.all([
        ...folders.slice(0, 10).map((f) => syncFolderToCloud(user, f).catch(() => {})),
        ...documents.slice(0, 20).map((d) => syncDocumentMetaToCloud(user, d).catch(() => {})),
      ]);
      setCloudNote("Synced with your cloud workspace.");
    } catch {
      setCloudNote("Cloud sign-in cancelled.");
    } finally {
      setSyncingCloud(false);
    }
  };

  const handleNavigate = (tab: DocumentStudioTab, presetFormat?: SupportedDocFormat) => {
    if (presetFormat) setCreatorFormat(presetFormat);
    setActiveTab(tab);
  };

  const handleEditDocument = (doc: DocumentItem) => {
    setEditingDoc(doc);
    setPreviewDoc(null);
    setActiveTab("edit");
  };

  const handleRegenerateDocument = (doc: DocumentItem) => {
    setCreatorFormat(doc.format);
    setCreatorPrompt(
      `Create an enhanced, publication-ready version of "${doc.name.replace(/\.[^.]+$/, "")}". ${doc.summary || ""}`
    );
    setPreviewDoc(null);
    setActiveTab("create");
  };

  return (
    <div className="h-full w-full flex flex-col bg-[#F7FAFF] dark:bg-[#070B14] text-slate-900 dark:text-slate-100 overflow-hidden">
      {/* Studio Sub-Header & Horizontal Navigation Bar */}
      <div className="shrink-0 border-b border-blue-100 dark:border-white/10 bg-white/95 dark:bg-[#0C1322]/95 backdrop-blur-sm">
        <div className="px-4 sm:px-6 pt-3 pb-2 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#1D4ED8] to-[#06B6D4] text-white flex items-center justify-center shadow-xs">
              <DocumentSparkleIcon className="w-4 h-4" />
            </div>
            <div>
              <h1 className="text-sm sm:text-base font-bold tracking-tight text-slate-900 dark:text-white leading-tight">
                METIS DOCUMENT STUDIO
              </h1>
              <p className="text-[11px] text-slate-500 dark:text-cyan-300/80">
                Your Ideas. Your Documents. Created by AI.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {cloudNote && (
              <span className="hidden md:inline text-[11px] text-[#1D4ED8] dark:text-cyan-300">
                {cloudNote}
              </span>
            )}
            <button
              type="button"
              onClick={() => void refreshVault()}
              title="Refresh documents"
              className="p-2 rounded-xl border border-blue-100 dark:border-white/10 bg-slate-50 dark:bg-white/[0.03] text-slate-600 dark:text-slate-300 hover:text-[#1D4ED8] dark:hover:text-cyan-300 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingVault ? "animate-spin" : ""}`} />
            </button>
            <button
              type="button"
              onClick={() => void handleToggleCloudSync()}
              disabled={syncingCloud}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                cloudUser
                  ? "border-cyan-400/40 bg-cyan-500/10 text-cyan-700 dark:text-cyan-300"
                  : "border-blue-200 dark:border-white/12 bg-white dark:bg-[#0F172A] text-slate-700 dark:text-slate-200 hover:border-[#1D4ED8]"
              }`}
            >
              {syncingCloud ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : cloudUser ? (
                <Cloud className="w-3.5 h-3.5" />
              ) : (
                <CloudOff className="w-3.5 h-3.5" />
              )}
              <span>{cloudUser ? "Cloud Synced" : "Cloud Sync"}</span>
            </button>
          </div>
        </div>

        {/* Workspace Navigation Tabs */}
        <nav
          aria-label="Document Studio workspaces"
          className="px-4 sm:px-6 pb-2.5 flex items-center gap-1 overflow-x-auto no-scrollbar"
        >
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? "bg-[#1D4ED8] text-white shadow-xs"
                    : "text-slate-600 dark:text-slate-300 hover:bg-blue-50 dark:hover:bg-white/[0.05] hover:text-[#1D4ED8] dark:hover:text-cyan-300"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
                {item.id === "documents" && documents.length > 0 && (
                  <span
                    className={`text-[10px] tabular-nums px-1.5 py-0.2 rounded-md ${
                      active
                        ? "bg-white/20 text-white"
                        : "bg-blue-100/80 dark:bg-white/10 text-[#1D4ED8] dark:text-cyan-300"
                    }`}
                  >
                    {documents.length}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Main Scrollable Workspace */}
      <div className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 lg:px-8 pt-6">
        {activeTab === "dashboard" && (
          <DocumentDashboardView
            documents={documents}
            onNavigate={handleNavigate}
            onPreview={setPreviewDoc}
            onEditDoc={handleEditDocument}
            onPickTemplate={(templateId) => {
              setSelectedTemplateId(templateId);
              setActiveTab("templates");
            }}
          />
        )}

        {activeTab === "create" && (
          <DocumentCreatorView
            initialFormat={creatorFormat}
            initialPrompt={creatorPrompt}
            onCreated={handleDocumentSaved}
            onPreview={setPreviewDoc}
            onEditDoc={handleEditDocument}
          />
        )}

        {activeTab === "presentation" && (
          <PresentationDesignerView
            sessions={sessions}
            onCreated={handleDocumentSaved}
            onPreview={setPreviewDoc}
          />
        )}

        {activeTab === "edit" && (
          <DocumentEditorView
            documents={documents}
            initialDoc={editingDoc}
            onClearInitialDoc={() => setEditingDoc(null)}
            onDocumentSaved={handleDocumentSaved}
            onPreview={setPreviewDoc}
          />
        )}

        {activeTab === "convert" && (
          <DocumentConverterView
            documents={documents}
            onConverted={handleDocumentSaved}
            onPreview={setPreviewDoc}
          />
        )}

        {activeTab === "analyze" && (
          <DocumentAnalyzerView
            documents={documents}
            onCreated={handleDocumentSaved}
            onPreview={setPreviewDoc}
          />
        )}

        {activeTab === "chat-export" && (
          <ChatToDocumentView
            sessions={sessions}
            onExported={handleDocumentSaved}
          />
        )}

        {activeTab === "assistant" && (
          <AiDocumentAssistantView
            documents={documents}
            sessions={sessions}
            onDocumentCreated={handleDocumentSaved}
            onPreview={setPreviewDoc}
            onEditDoc={handleEditDocument}
          />
        )}

        {activeTab === "documents" && (
          <MyDocumentsView
            documents={documents}
            folders={folders}
            onRefresh={refreshVault}
            onDocumentSaved={handleDocumentSaved}
            onDocumentDeleted={handleDocumentDeleted}
            onFolderCreated={handleFolderCreated}
            onPreview={setPreviewDoc}
            onEditDoc={handleEditDocument}
          />
        )}

        {activeTab === "templates" && (
          <TemplatesLibraryView
            initialTemplateId={selectedTemplateId}
            onCreated={handleDocumentSaved}
            onPreview={setPreviewDoc}
          />
        )}
      </div>

      {/* Shared Document Preview Modal */}
      <DocumentPreviewModal
        doc={previewDoc}
        onClose={() => setPreviewDoc(null)}
        onEdit={handleEditDocument}
        onRegenerate={handleRegenerateDocument}
        onDelete={async (doc) => {
          try {
            await deleteDocumentFile(doc.id);
            handleDocumentDeleted(doc.id);
          } catch {
            // Keep modal state if failed
          }
        }}
      />
    </div>
  );
}
