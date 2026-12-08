import { onAuthStateChanged, type User } from "firebase/auth";
import {
  ArrowRight,
  BarChart3,
  Briefcase,
  Check,
  ChevronRight,
  Cloud,
  CloudOff,
  Compass,
  Copy,
  Download,
  Edit3,
  FilePlus2,
  FileText,
  FolderOpen,
  GitCompare,
  History,
  LayoutDashboard,
  LayoutGrid,
  Loader2,
  LogIn,
  LogOut,
  Mail,
  MessageSquare,
  PenTool,
  Plus,
  Search,
  Sparkles,
  Target,
  Trash2,
  Upload,
  Wand2,
} from "lucide-react";
import { type ComponentType, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { auth, signInWithGoogle, signOutMedicalAccount, testFirestoreConnection } from "../../lib/firebase";
import { downloadVerifiedExport, exportResumeVerifiedApi } from "../../lib/resumeApi";
import {
  deleteCoverLetterFromCloud,
  deleteResumeFromCloud,
  fetchCloudCoverLetters,
  fetchCloudResumes,
  loadLocalCoverLetters,
  loadLocalResumes,
  saveCoverLetterToCloud,
  saveLocalCoverLetters,
  saveLocalResumes,
  saveResumeToCloud,
} from "../../lib/resumeStore";
import {
  createEmptyResume,
  RESUME_ROLE_CATEGORIES,
  RESUME_TEMPLATES,
  type CoverLetterRecord,
  type ResumeDocument,
  type ResumeRoleCategory,
  type ResumeTemplateSpec,
  type ResumeWorkspaceView,
} from "../../types/resume";
import {
  AtsAnalyzerView,
  JobDescriptionMatcherView,
  ResumeCompareView,
  ResumeUploadView,
} from "./ResumeAnalysisAndMatchViews";
import {
  AiResumeBuilderView,
  InteractiveResumeEditorView,
} from "./ResumeBuilderAndEditorViews";
import {
  CoverLetterGeneratorView,
  InterviewPrepView,
  SkillsRecommendationView,
  SummaryGeneratorView,
} from "./ResumeCareerToolsViews";
import { ResumeSparkleIcon } from "./ResumeIcon";
import { ResumePreviewSheet } from "./ResumePreviewSheet";

// Editable sample preview data used ONLY for blank template thumbnails or when a user explicitly clicks "Load Sample Resume"
function createSamplePreviewResume(templateId = "ats-single-column"): ResumeDocument {
  const base = createEmptyResume("Sample Software Engineer Resume", "Software Engineer", templateId);
  return {
    ...base,
    title: "Sample — Full-Stack Software Engineer",
    targetRole: "Software Engineer",
    targetCompany: "",
    personal: {
      fullName: "Jordan Patel",
      headline: "Software Engineer · Distributed Web Systems",
      email: "jordan.patel@example.com",
      phone: "+1 (555) 014-8920",
      location: "Austin, TX, USA",
      linkedin: "linkedin.com/in/jordanpatel-dev",
      github: "github.com/jordanpatel-dev",
      portfolio: "jordanpatel.dev",
      otherLink: "",
    },
    summary:
      "Software Engineer with hands-on experience designing TypeScript/Node.js backend services, responsive React interfaces, and PostgreSQL data pipelines. Focused on clean architecture, test coverage, and reliable production deployments.",
    education: [
      {
        id: "edu_sample_1",
        institution: "State University of Technology",
        degree: "B.S. in Computer Science",
        branch: "Software Systems",
        startYear: "2020",
        graduationYear: "2024",
        grade: "3.82 / 4.0 GPA",
        coursework: "Data Structures & Algorithms, Operating Systems, Database Systems, Distributed Computing",
        achievements: "Dean's List (6 semesters), ACM Programming Club Member",
      },
    ],
    experience: [
      {
        id: "exp_sample_1",
        company: "Northstar Cloud Labs",
        jobTitle: "Software Engineer",
        location: "Austin, TX",
        duration: "Jun 2024 – Present",
        responsibilities: "Build and maintain customer-facing web dashboards and REST APIs.",
        achievements: "Improved API latency and automated CI/CD release verification.",
        technologies: "TypeScript, React, Node.js, PostgreSQL, Docker",
        bullets: [
          "Engineered modular REST API endpoints in Node.js and TypeScript serving billing and analytics workflows.",
          "Optimized PostgreSQL query indexing and pagination, reducing p95 dashboard load latency across core views.",
          "Implemented automated integration tests and containerized CI checks to catch schema regressions before release.",
        ],
      },
      {
        id: "exp_sample_2",
        company: "Veridian Systems",
        jobTitle: "Software Engineering Intern",
        location: "Remote",
        duration: "May 2023 – Aug 2023",
        responsibilities: "Developed reusable React component primitives and telemetry views.",
        achievements: "Shipped keyboard-accessible data tables and documentation.",
        technologies: "React, Tailwind CSS, TypeScript, Jest",
        bullets: [
          "Built accessible React data table components with server-side filtering and deterministic CSV exports.",
          "Collaborated with backend engineers to standardize error responses and client retry handling.",
        ],
      },
    ],
    projects: [
      {
        id: "proj_sample_1",
        name: "TraceFlow Queue Monitor",
        duration: "2024",
        description: "Real-time job queue inspection tool for background workers.",
        contribution: "Sole developer for backend ingestion service and React dashboard.",
        functionalities: "Dead-letter inspection, retry controls, latency histograms.",
        technologies: "TypeScript, Redis, Express, React",
        githubUrl: "github.com/jordanpatel-dev/traceflow",
        liveUrl: "",
        bullets: [
          "Built a lightweight Redis queue inspector displaying worker throughput, retry schedules, and failure payloads.",
          "Added batch replay controls with idempotency guards to safely recover stalled background jobs.",
        ],
      },
    ],
    skills: {
      languages: ["TypeScript", "JavaScript", "Python", "SQL"],
      frameworks: ["React", "Node.js", "Express", "Tailwind CSS"],
      databases: ["PostgreSQL", "Redis"],
      cloud: ["Docker", "Linux", "GitHub Actions"],
      tools: ["Git", "Vitest", "Postman"],
      csConcepts: ["Data Structures", "REST API Design", "Relational Modeling", "System Design"],
      other: [],
    },
    certifications: [
      {
        id: "cert_sample_1",
        title: "AWS Certified Cloud Practitioner",
        issuer: "Amazon Web Services",
        date: "2024",
        category: "certification",
        details: "",
      },
    ],
    additionalSections: [],
  };
}

function resumeHasContent(r: ResumeDocument | undefined): boolean {
  if (!r) return false;
  return Boolean(
    r.personal?.fullName?.trim() ||
      r.summary?.trim() ||
      r.experience?.length > 0 ||
      r.projects?.length > 0 ||
      r.education?.length > 0
  );
}

function formatShortDate(ts: number): string {
  try {
    return new Date(ts).toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  } catch {
    return "";
  }
}

const WORKSPACE_NAV: Array<{
  id: ResumeWorkspaceView;
  label: string;
  shortLabel: string;
  icon: ComponentType<{ className?: string }>;
}> = [
  { id: "dashboard", label: "Dashboard", shortLabel: "Home", icon: LayoutDashboard },
  { id: "builder", label: "AI Resume Builder", shortLabel: "Builder", icon: Wand2 },
  { id: "upload", label: "Upload Resume", shortLabel: "Upload", icon: Upload },
  { id: "editor", label: "Live Editor", shortLabel: "Editor", icon: PenTool },
  { id: "ats", label: "ATS Analyzer", shortLabel: "ATS Score", icon: BarChart3 },
  { id: "matcher", label: "Job Matcher", shortLabel: "JD Match", icon: Target },
  { id: "improver", label: "Resume Improver", shortLabel: "Improver", icon: Sparkles },
  { id: "cover-letter", label: "Cover Letter", shortLabel: "Cover Letter", icon: Mail },
  { id: "summary", label: "Summary Gen", shortLabel: "Summary", icon: FileText },
  { id: "skills", label: "Skills Guide", shortLabel: "Skills", icon: Compass },
  { id: "templates", label: "Templates", shortLabel: "Templates", icon: LayoutGrid },
  { id: "library", label: "My Resumes", shortLabel: "Library", icon: FolderOpen },
  { id: "compare", label: "Compare", shortLabel: "Compare", icon: GitCompare },
  { id: "interview", label: "Interview Prep", shortLabel: "Interview", icon: MessageSquare },
];

export function ResumeStudioModule() {
  const [resumes, setResumes] = useState<ResumeDocument[]>(() => {
    const local = loadLocalResumes();
    if (local.length > 0) return local;
    return [createEmptyResume("My Primary Resume", "Software Engineer", "ats-single-column")];
  });
  const [activeResumeId, setActiveResumeId] = useState<string>(() => {
    const local = loadLocalResumes();
    return local[0]?.id || "";
  });
  const [coverLetters, setCoverLetters] = useState<CoverLetterRecord[]>(() =>
    loadLocalCoverLetters()
  );

  const [activeView, setActiveView] = useState<ResumeWorkspaceView>("dashboard");
  const [comparePair, setComparePair] = useState<[string, string]>(["", ""]);
  const [undoStack, setUndoStack] = useState<ResumeDocument[]>([]);
  const [redoStack, setRedoStack] = useState<ResumeDocument[]>([]);

  // Auth & Cloud Sync state
  const [user, setUser] = useState<User | null>(auth.currentUser);
  const [cloudStatus, setCloudStatus] = useState<"local" | "syncing" | "synced" | "offline">("local");
  const [cloudNote, setCloudNote] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);

  // Library / Templates local filters & inline actions
  const [libraryQuery, setLibraryQuery] = useState("");
  const [libraryRoleFilter, setLibraryRoleFilter] = useState<string>("ALL");
  const [templateCategory, setTemplateCategory] = useState<"all" | "ats" | "modern" | "specialized">("all");
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState("");
  const [exportingKey, setExportingKey] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const syncTimerRef = useRef<number | null>(null);

  // Ensure activeResumeId always points to a valid resume
  useEffect(() => {
    if (!resumes.some((r) => r.id === activeResumeId) && resumes[0]) {
      setActiveResumeId(resumes[0].id);
    }
  }, [resumes, activeResumeId]);

  const activeResume = useMemo(
    () => resumes.find((r) => r.id === activeResumeId) || resumes[0],
    [resumes, activeResumeId]
  );

  // Immediate local persistence
  useEffect(() => {
    saveLocalResumes(resumes);
  }, [resumes]);

  useEffect(() => {
    saveLocalCoverLetters(coverLetters);
  }, [coverLetters]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3600);
  }, []);

  // Firebase Auth & Firestore boot sync
  useEffect(() => {
    let active = true;
    testFirestoreConnection().then((res) => {
      if (!active) return;
      if (!res.online) {
        setCloudStatus("offline");
        setCloudNote("Cloud offline — changes are saved safely in this browser's Private Device Vault.");
      }
    });

    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      if (!active) return;
      setUser(nextUser);
      if (!nextUser) {
        setCloudStatus("local");
        return;
      }
      if (!nextUser.emailVerified) {
        setCloudStatus("local");
        setCloudNote("Verify your account email to enable Firestore Cloud Sync.");
        return;
      }

      setCloudStatus("syncing");
      try {
        const [cloudResumes, cloudLetters] = await Promise.all([
          fetchCloudResumes(nextUser),
          fetchCloudCoverLetters(nextUser),
        ]);
        if (!active) return;

        if (cloudResumes.length > 0) {
          setResumes((localList) => {
            const byId = new Map<string, ResumeDocument>();
            for (const r of localList) {
              if (resumeHasContent(r)) byId.set(r.id, r);
            }
            for (const c of cloudResumes) {
              const existing = byId.get(c.id);
              if (!existing || c.updatedAt >= existing.updatedAt) {
                byId.set(c.id, c);
              }
            }
            const merged = Array.from(byId.values()).sort((a, b) => b.updatedAt - a.updatedAt);
            return merged.length > 0 ? merged : localList;
          });
        }
        if (cloudLetters.length > 0) {
          setCoverLetters((localLetters) => {
            const byId = new Map<string, CoverLetterRecord>();
            for (const l of localLetters) byId.set(l.id, l);
            for (const c of cloudLetters) {
              const existing = byId.get(c.id);
              if (!existing || c.updatedAt >= existing.updatedAt) byId.set(c.id, c);
            }
            return Array.from(byId.values()).sort((a, b) => b.updatedAt - a.updatedAt);
          });
        }
        setCloudStatus("synced");
        setCloudNote(null);
      } catch {
        if (!active) return;
        setCloudStatus("offline");
        setCloudNote("Cloud sync unavailable right now — using Private Device Vault.");
      }
    });

    return () => {
      active = false;
      unsub();
      if (syncTimerRef.current) window.clearTimeout(syncTimerRef.current);
    };
  }, []);

  // Debounced Firestore save for active resume (never writes on every keystroke)
  const scheduleCloudSync = useCallback(
    (docToSync: ResumeDocument) => {
      if (!user || !user.emailVerified) return;
      if (syncTimerRef.current) window.clearTimeout(syncTimerRef.current);
      setCloudStatus("syncing");
      syncTimerRef.current = window.setTimeout(async () => {
        try {
          await saveResumeToCloud(user, docToSync);
          setCloudStatus("synced");
          setCloudNote(null);
        } catch {
          setCloudStatus("offline");
          setCloudNote("Saved locally; cloud sync will retry on next edit.");
        }
      }, 1500);
    },
    [user]
  );

  // Core state mutator with Undo/Redo support
  const updateActiveResume = useCallback(
    (next: ResumeDocument, recordUndo = true) => {
      const stamped: ResumeDocument = { ...next, updatedAt: Date.now() };
      setResumes((prev) => {
        const current = prev.find((r) => r.id === stamped.id);
        if (recordUndo && current) {
          setUndoStack((u) => [...u.slice(-29), current]);
          setRedoStack([]);
        }
        const exists = prev.some((r) => r.id === stamped.id);
        return exists
          ? prev.map((r) => (r.id === stamped.id ? stamped : r))
          : [stamped, ...prev];
      });
      scheduleCloudSync(stamped);
    },
    [scheduleCloudSync]
  );

  const handleUndo = useCallback(() => {
    setUndoStack((prev) => {
      if (prev.length === 0) return prev;
      const previousDoc = prev[prev.length - 1];
      if (activeResume) {
        setRedoStack((r) => [...r.slice(-29), activeResume]);
      }
      setResumes((list) =>
        list.map((item) => (item.id === previousDoc.id ? previousDoc : item))
      );
      scheduleCloudSync(previousDoc);
      return prev.slice(0, -1);
    });
  }, [activeResume, scheduleCloudSync]);

  const handleRedo = useCallback(() => {
    setRedoStack((prev) => {
      if (prev.length === 0) return prev;
      const restored = prev[prev.length - 1];
      if (activeResume) {
        setUndoStack((u) => [...u.slice(-29), activeResume]);
      }
      setResumes((list) =>
        list.map((item) => (item.id === restored.id ? restored : item))
      );
      scheduleCloudSync(restored);
      return prev.slice(0, -1);
    });
  }, [activeResume, scheduleCloudSync]);

  const handleSaveSnapshot = useCallback(
    (label: string) => {
      if (!activeResume) return;
      const expBullets = activeResume.experience.reduce((acc, e) => acc + (e.bullets?.length || 0), 0);
      const projBullets = activeResume.projects.reduce((acc, p) => acc + (p.bullets?.length || 0), 0);
      const snap = {
        id: `ver_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        label: label.trim() || `Snapshot ${activeResume.versionHistory.length + 1}`,
        timestamp: Date.now(),
        summary: activeResume.summary.slice(0, 260),
        experienceBulletsCount: expBullets,
        projectBulletsCount: projBullets,
        templateId: activeResume.style.templateId,
      };
      updateActiveResume(
        {
          ...activeResume,
          versionHistory: [snap, ...(activeResume.versionHistory || [])].slice(0, 25),
        },
        false
      );
      showToast(`Saved version snapshot: ${snap.label}`);
    },
    [activeResume, updateActiveResume, showToast]
  );

  // Resume lifecycle handlers
  const handleCreateNewResume = (
    templateId = "ats-single-column",
    openView: ResumeWorkspaceView = "builder",
    roleCategory: ResumeRoleCategory = "Software Engineer"
  ) => {
    const fresh = createEmptyResume(
      `Resume ${resumes.length + 1}`,
      roleCategory,
      templateId
    );
    setResumes((prev) => [fresh, ...prev]);
    setActiveResumeId(fresh.id);
    setUndoStack([]);
    setRedoStack([]);
    setActiveView(openView);
    scheduleCloudSync(fresh);
  };

  const handleLoadSampleResume = () => {
    const sample = createSamplePreviewResume(activeResume?.style?.templateId || "ats-single-column");
    setResumes((prev) => [sample, ...prev]);
    setActiveResumeId(sample.id);
    setUndoStack([]);
    setRedoStack([]);
    setActiveView("editor");
    scheduleCloudSync(sample);
    showToast("Loaded editable sample resume — replace all details with your real background.");
  };

  const handleDuplicateResume = (source: ResumeDocument) => {
    const now = Date.now();
    const copy: ResumeDocument = {
      ...JSON.parse(JSON.stringify(source)),
      id: `res_${now}_${Math.random().toString(36).slice(2, 7)}`,
      title: `${source.title} (Copy)`,
      createdAt: now,
      updatedAt: now,
    };
    setResumes((prev) => [copy, ...prev]);
    setActiveResumeId(copy.id);
    scheduleCloudSync(copy);
    showToast(`Duplicated "${source.title}".`);
  };

  const handleDeleteResume = async (id: string) => {
    setResumes((prev) => {
      const next = prev.filter((r) => r.id !== id);
      if (next.length === 0) {
        const fresh = createEmptyResume("My Primary Resume", "Software Engineer", "ats-single-column");
        setActiveResumeId(fresh.id);
        return [fresh];
      }
      if (id === activeResumeId) {
        setActiveResumeId(next[0].id);
      }
      return next;
    });
    if (user && user.emailVerified) {
      try {
        await deleteResumeFromCloud(user, id);
      } catch {
        // Keep local deletion smooth
      }
    }
    showToast("Resume deleted.");
  };

  const handleApplyTemplate = (tpl: ResumeTemplateSpec, createNew: boolean) => {
    if (createNew) {
      handleCreateNewResume(tpl.id, "builder", "Software Engineer");
      showToast(`Started new resume with ${tpl.name}.`);
      return;
    }
    if (!activeResume) return;
    updateActiveResume({
      ...activeResume,
      sectionOrder: [...tpl.recommendedOrder],
      style: {
        ...activeResume.style,
        templateId: tpl.id,
        fontFamily: tpl.defaultFont,
        accentColor: tpl.defaultAccent,
        headingStyle: tpl.defaultHeadingStyle,
      },
    });
    showToast(`Applied "${tpl.name}" template to "${activeResume.title}".`);
    setActiveView("editor");
  };

  const handleQuickExport = async (doc: ResumeDocument, format: "pdf" | "docx") => {
    const key = `${doc.id}_${format}`;
    setExportingKey(key);
    try {
      const exported = await exportResumeVerifiedApi(doc, format);
      downloadVerifiedExport(exported);
      showToast(`Verified ${format.toUpperCase()} downloaded (${exported.fileName}).`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : `Failed to export ${format.toUpperCase()}.`);
    } finally {
      setExportingKey(null);
    }
  };

  // Cover letter handlers
  const handleSaveCoverLetter = async (letter: CoverLetterRecord) => {
    setCoverLetters((prev) => {
      const exists = prev.some((l) => l.id === letter.id);
      return exists ? prev.map((l) => (l.id === letter.id ? letter : l)) : [letter, ...prev];
    });
    if (user && user.emailVerified) {
      try {
        await saveCoverLetterToCloud(user, letter);
      } catch {
        // Local copy already stored
      }
    }
    showToast("Cover letter saved.");
  };

  const handleDeleteCoverLetter = async (id: string) => {
    setCoverLetters((prev) => prev.filter((l) => l.id !== id));
    if (user && user.emailVerified) {
      try {
        await deleteCoverLetterFromCloud(user, id);
      } catch {
        // Local delete succeeded
      }
    }
    showToast("Cover letter removed.");
  };

  // Auth handlers
  const handleSignIn = async () => {
    setAuthBusy(true);
    setCloudNote(null);
    try {
      await signInWithGoogle();
      showToast("Signed in — syncing your resumes to Firestore.");
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes("unauthorized-domain")) {
        setCloudNote(
          "Google sign-in is disabled on this preview domain — your resumes remain saved privately in this browser."
        );
      } else if (!msg.includes("popup-closed-by-user")) {
        setCloudNote("Could not sign in right now. Continuing in Private Device Vault.");
      }
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOut = async () => {
    setAuthBusy(true);
    try {
      await signOutMedicalAccount();
      setCloudStatus("local");
      showToast("Signed out. Resumes stay available in local browser storage.");
    } finally {
      setAuthBusy(false);
    }
  };

  // Derived collections
  const filteredResumes = useMemo(() => {
    const q = libraryQuery.trim().toLowerCase();
    return resumes.filter((r) => {
      if (libraryRoleFilter !== "ALL" && r.roleCategory !== libraryRoleFilter) return false;
      if (!q) return true;
      return (
        r.title.toLowerCase().includes(q) ||
        r.targetRole.toLowerCase().includes(q) ||
        r.targetCompany.toLowerCase().includes(q) ||
        r.personal.fullName.toLowerCase().includes(q)
      );
    });
  }, [resumes, libraryQuery, libraryRoleFilter]);

  const filteredTemplates = useMemo(() => {
    if (templateCategory === "all") return RESUME_TEMPLATES;
    return RESUME_TEMPLATES.filter((t) => t.category === templateCategory);
  }, [templateCategory]);

  const recentSnapshots = useMemo(() => {
    return resumes
      .flatMap((r) =>
        (r.versionHistory || []).map((v) => ({
          ...v,
          resumeId: r.id,
          resumeTitle: r.title,
        }))
      )
      .sort((a, b) => b.timestamp - a.timestamp)
      .slice(0, 6);
  }, [resumes]);

  // Preview base for template thumbnails (uses user's active resume if it has content, else clean sample)
  const thumbnailBaseResume = useMemo(() => {
    if (resumeHasContent(activeResume)) return activeResume;
    return createSamplePreviewResume("ats-single-column");
  }, [activeResume]);

  return (
    <div className="h-full w-full flex flex-col bg-[#F7FAFF] dark:bg-[#070B14] text-slate-900 dark:text-slate-100 overflow-hidden">
      {/* Top Studio Header & Navigation Bar */}
      <div className="shrink-0 border-b border-slate-200/80 dark:border-white/10 bg-white/90 dark:bg-[#0B1120]/90 backdrop-blur-md">
        <div className="px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3">
          {/* Identity & Active Resume Switcher */}
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setActiveView("dashboard")}
              className="inline-flex items-center gap-2.5 text-left cursor-pointer shrink-0"
            >
              <div className="w-8 h-8 rounded-lg bg-[#1D4ED8] dark:bg-[#1D4ED8]/90 text-white flex items-center justify-center shadow-xs">
                <ResumeSparkleIcon className="w-4 h-4 text-cyan-200" />
              </div>
              <div className="hidden sm:block">
                <p className="text-xs font-bold tracking-wide text-[#1D4ED8] dark:text-cyan-300 leading-none">
                  METIS RESUME STUDIO
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-none">
                  Build Your Future. One Resume at a Time.
                </p>
              </div>
            </button>

            <span className="hidden sm:inline-block h-5 w-px bg-slate-200 dark:bg-white/10" aria-hidden="true" />

            {/* Active Resume Dropdown */}
            <div className="flex items-center gap-2 min-w-0">
              <label htmlFor="active-resume-select" className="sr-only">
                Active resume
              </label>
              <select
                id="active-resume-select"
                value={activeResume?.id || ""}
                onChange={(e) => {
                  setActiveResumeId(e.target.value);
                  setUndoStack([]);
                  setRedoStack([]);
                }}
                className="max-w-[190px] sm:max-w-[260px] truncate text-xs font-medium px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-white/12 bg-slate-50 dark:bg-[#11192D] text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/40 cursor-pointer"
              >
                {resumes.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.title}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => handleCreateNewResume("ats-single-column", "builder")}
                title="Create new resume"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span className="hidden md:inline">New</span>
              </button>
            </div>
          </div>

          {/* Right Cloud Sync & Account Control */}
          <div className="flex items-center gap-2.5 shrink-0">
            <span className="hidden xl:inline-flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
              {cloudStatus === "syncing" && (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#1D4ED8] dark:text-cyan-400" />
                  <span>Syncing…</span>
                </>
              )}
              {cloudStatus === "synced" && (
                <>
                  <Cloud className="w-3.5 h-3.5 text-[#1D4ED8] dark:text-cyan-400" />
                  <span>Cloud Synced</span>
                </>
              )}
              {cloudStatus === "local" && (
                <>
                  <CloudOff className="w-3.5 h-3.5 text-slate-400" />
                  <span>Private Device Vault</span>
                </>
              )}
              {cloudStatus === "offline" && (
                <>
                  <CloudOff className="w-3.5 h-3.5 text-amber-500" />
                  <span>Local Vault</span>
                </>
              )}
            </span>

            {user ? (
              <button
                type="button"
                onClick={handleSignOut}
                disabled={authBusy}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-white/12 bg-white dark:bg-[#11192D] hover:border-slate-300 dark:hover:border-white/25 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5 text-slate-400" />
                <span className="hidden sm:inline max-w-[120px] truncate">
                  {user.displayName || user.email}
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleSignIn}
                disabled={authBusy}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[#1D4ED8]/30 dark:border-cyan-400/30 bg-[#1D4ED8]/5 dark:bg-cyan-500/10 hover:bg-[#1D4ED8]/10 text-xs font-medium text-[#1D4ED8] dark:text-cyan-300 transition-colors whitespace-nowrap cursor-pointer"
              >
                {authBusy ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <LogIn className="w-3.5 h-3.5" />
                )}
                <span>Sync with Google</span>
              </button>
            )}
          </div>
        </div>

        {/* Horizontal Tool Navigation Strip */}
        <div className="px-4 sm:px-6 border-t border-slate-100 dark:border-white/6 overflow-x-auto">
          <nav aria-label="Resume Studio Tools" className="flex items-center gap-1 py-1.5 min-w-max">
            {WORKSPACE_NAV.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeView === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveView(tab.id)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    isActive
                      ? "bg-[#1D4ED8] text-white shadow-xs"
                      : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.06] hover:text-slate-900 dark:hover:text-white"
                  }`}
                >
                  <Icon
                    className={`w-3.5 h-3.5 shrink-0 ${
                      isActive ? "text-cyan-200" : "text-[#1D4ED8] dark:text-cyan-400/85"
                    }`}
                  />
                  <span>{tab.shortLabel}</span>
                  {tab.id === "library" && (
                    <span
                      className={`text-[10px] font-mono tabular-nums ${
                        isActive ? "text-cyan-100" : "text-slate-400"
                      }`}
                    >
                      {resumes.length}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {cloudNote && (
          <div className="px-4 sm:px-6 py-1.5 bg-slate-50 dark:bg-[#0D1528] border-t border-slate-200/70 dark:border-white/8 text-[11px] text-slate-600 dark:text-slate-300 flex items-center justify-between gap-2">
            <span>{cloudNote}</span>
            <button
              type="button"
              onClick={() => setCloudNote(null)}
              className="text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}
      </div>

      {/* Transient Notification Banner */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-50 max-w-md px-4 py-2.5 rounded-xl bg-[#0F172A] dark:bg-white text-white dark:text-slate-900 text-xs font-medium shadow-lg border border-white/10 dark:border-slate-200 flex items-center gap-2"
        >
          <Check className="w-4 h-4 text-cyan-400 dark:text-[#1D4ED8] shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {/* Main Scrollable Viewport */}
      <div className="flex-1 min-h-0 overflow-y-auto">
        {/* ------------------------------------------------------------------ */}
        {/* VIEW 1: DASHBOARD                                                  */}
        {/* ------------------------------------------------------------------ */}
        {activeView === "dashboard" && (
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-8">
            {/* Top Welcome Hero */}
            <section className="rounded-2xl bg-gradient-to-br from-[#0F2557] via-[#1D4ED8] to-[#0E7490] text-white p-6 sm:p-8 shadow-sm">
              <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
                <div className="max-w-2xl space-y-2.5">
                  <p className="text-xs font-semibold tracking-widest uppercase text-cyan-200">
                    Metis Resume Studio
                  </p>
                  <h1 className="font-editorial text-2xl sm:text-3xl lg:text-4xl font-semibold tracking-tight text-white">
                    Your Career Deserves a Better Resume.
                  </h1>
                  <p className="text-sm sm:text-base text-blue-100 leading-relaxed">
                    Build Your Future. One Resume at a Time. Craft truthful, ATS-ready resumes, match
                    job descriptions without inventing experience, generate tailored cover letters,
                    and export verified PDF and Word documents.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleCreateNewResume("ats-single-column", "builder")}
                    className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-white text-[#1D4ED8] hover:bg-blue-50 text-sm font-semibold shadow-xs transition-colors cursor-pointer"
                  >
                    <FilePlus2 className="w-4 h-4" />
                    <span>Create New Resume</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveView("upload")}
                    className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-white/14 hover:bg-white/22 text-white border border-white/25 text-sm font-semibold transition-colors cursor-pointer"
                  >
                    <Upload className="w-4 h-4" />
                    <span>Upload Existing Resume</span>
                  </button>
                </div>
              </div>

              {/* Clean Quiet Metrics Row */}
              <div className="mt-6 pt-5 border-t border-white/15 flex flex-wrap items-center justify-between gap-4 text-xs text-blue-100">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 tabular-nums">
                  <span>{resumes.length} Saved Resume{resumes.length === 1 ? "" : "s"}</span>
                  <span aria-hidden="true">·</span>
                  <span>{RESUME_TEMPLATES.length} ATS &amp; Modern Templates</span>
                  <span aria-hidden="true">·</span>
                  <span>{coverLetters.length} Cover Letter{coverLetters.length === 1 ? "" : "s"}</span>
                  <span aria-hidden="true">·</span>
                  <span>Verified PDF, DOCX &amp; TXT Export</span>
                </div>
                {!resumeHasContent(activeResume) && (
                  <button
                    type="button"
                    onClick={handleLoadSampleResume}
                    className="inline-flex items-center gap-1.5 text-cyan-200 hover:text-white font-medium underline underline-offset-4 cursor-pointer"
                  >
                    <span>Load Sample Software Engineer Resume to Explore</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </section>

            {/* Quick Actions Grid */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  Quick Actions
                </h2>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  Active: {activeResume?.title}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                {[
                  {
                    view: "builder" as ResumeWorkspaceView,
                    title: "AI Resume Builder",
                    desc: "Step-by-step guided builder that drafts strictly from your real inputs.",
                    icon: Wand2,
                  },
                  {
                    view: "ats" as ResumeWorkspaceView,
                    title: "ATS Resume Analyzer",
                    desc: "7-category heuristic compatibility review with 1-click safe fixes.",
                    icon: BarChart3,
                  },
                  {
                    view: "matcher" as ResumeWorkspaceView,
                    title: "Job Description Matcher",
                    desc: "Compare against a JD, surface skill gaps, and create a tailored copy.",
                    icon: Target,
                  },
                  {
                    view: "cover-letter" as ResumeWorkspaceView,
                    title: "Cover Letter Generator",
                    desc: "Draft tailored letters in 5 tones with verified PDF & DOCX export.",
                    icon: Mail,
                  },
                  {
                    view: "improver" as ResumeWorkspaceView,
                    title: "Resume Improver",
                    desc: "Strengthen verbs, tighten bullets, and fit onto 1 page interactively.",
                    icon: Sparkles,
                  },
                  {
                    view: "summary" as ResumeWorkspaceView,
                    title: "Summary Generator",
                    desc: "Generate 5 distinct professional summary variations and insert in 1 click.",
                    icon: FileText,
                  },
                  {
                    view: "skills" as ResumeWorkspaceView,
                    title: "Skills Recommendation",
                    desc: "Role-specific technologies, certifications, and project ideas to study.",
                    icon: Compass,
                  },
                  {
                    view: "interview" as ResumeWorkspaceView,
                    title: "Interview Preparation",
                    desc: "Resume-grounded technical, project, DSA, and HR practice questions.",
                    icon: MessageSquare,
                  },
                ].map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.view}
                      type="button"
                      onClick={() => setActiveView(item.view)}
                      className="group text-left p-4 rounded-xl bg-white dark:bg-[#0D1424] border border-slate-200/80 dark:border-white/10 hover:border-[#1D4ED8]/50 dark:hover:border-cyan-400/50 transition-all cursor-pointer flex flex-col justify-between gap-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="w-9 h-9 rounded-lg bg-[#1D4ED8]/10 dark:bg-cyan-500/10 text-[#1D4ED8] dark:text-cyan-300 flex items-center justify-center shrink-0">
                          <Icon className="w-4 h-4" />
                        </div>
                        <ChevronRight className="w-4 h-4 text-slate-300 dark:text-slate-600 group-hover:text-[#1D4ED8] dark:group-hover:text-cyan-300 group-hover:translate-x-0.5 transition-all" />
                      </div>
                      <div>
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                          {item.title}
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                          {item.desc}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Lower Two-Column Workspace Overview */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Recent Resumes (2 cols) */}
              <section className="lg:col-span-2 rounded-2xl bg-white dark:bg-[#0D1424] border border-slate-200/80 dark:border-white/10 p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                    Recent Resumes
                  </h2>
                  <button
                    type="button"
                    onClick={() => setActiveView("library")}
                    className="text-xs font-medium text-[#1D4ED8] dark:text-cyan-300 hover:underline cursor-pointer"
                  >
                    Open My Resumes ({resumes.length})
                  </button>
                </div>

                <div className="divide-y divide-slate-100 dark:divide-white/8">
                  {resumes.slice(0, 5).map((r) => {
                    const tpl = RESUME_TEMPLATES.find((t) => t.id === r.style?.templateId);
                    const isCurrent = r.id === activeResume?.id;
                    return (
                      <div
                        key={r.id}
                        className="py-3 flex flex-wrap items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setActiveResumeId(r.id);
                                setActiveView("editor");
                              }}
                              className="text-sm font-semibold text-slate-900 dark:text-white hover:text-[#1D4ED8] dark:hover:text-cyan-300 truncate cursor-pointer"
                            >
                              {r.title}
                            </button>
                            {isCurrent && (
                              <span className="text-[11px] font-semibold text-[#1D4ED8] dark:text-cyan-300">
                                Active
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                            {r.roleCategory} · {tpl?.name || "ATS Single-Column"}
                            {typeof r.atsScore === "number" ? ` · ATS Heuristic ${r.atsScore}/100` : ""}
                            {" · "}Updated {formatShortDate(r.updatedAt)}
                          </p>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setActiveResumeId(r.id);
                              setActiveView("editor");
                            }}
                            className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-white/12 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-[#1D4ED8]/50 cursor-pointer"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => handleQuickExport(r, "pdf")}
                            disabled={exportingKey === `${r.id}_pdf`}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#1D4ED8]/10 dark:bg-cyan-500/15 text-[#1D4ED8] dark:text-cyan-300 hover:bg-[#1D4ED8]/20 text-xs font-medium cursor-pointer"
                          >
                            {exportingKey === `${r.id}_pdf` ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Download className="w-3.5 h-3.5" />
                            )}
                            <span>PDF</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* Career Recommendations & Resume History (1 col) */}
              <div className="space-y-6">
                <section className="rounded-2xl bg-white dark:bg-[#0D1424] border border-slate-200/80 dark:border-white/10 p-5 space-y-3">
                  <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                    Career Recommendations
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                    Suggested next steps based on your active workspace state:
                  </p>
                  <div className="space-y-2">
                    <button
                      type="button"
                      onClick={() => setActiveView(resumeHasContent(activeResume) ? "ats" : "builder")}
                      className="w-full text-left p-3 rounded-xl bg-slate-50 dark:bg-[#11192D] hover:bg-blue-50/70 dark:hover:bg-[#16213B] transition-colors cursor-pointer"
                    >
                      <p className="text-xs font-semibold text-slate-900 dark:text-white">
                        {resumeHasContent(activeResume)
                          ? "Run ATS Compatibility Check"
                          : "Complete Your Base Profile"}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        {resumeHasContent(activeResume)
                          ? "Check structure, keywords, and readability before applying."
                          : "Use the 8-step builder or upload your current PDF/DOCX."}
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => setActiveView("matcher")}
                      className="w-full text-left p-3 rounded-xl bg-slate-50 dark:bg-[#11192D] hover:bg-blue-50/70 dark:hover:bg-[#16213B] transition-colors cursor-pointer"
                    >
                      <p className="text-xs font-semibold text-slate-900 dark:text-white">
                        Tailor for a Target Job Description
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        Paste a role description to align wording truthfully and spot skill gaps.
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => setActiveView("interview")}
                      className="w-full text-left p-3 rounded-xl bg-slate-50 dark:bg-[#11192D] hover:bg-blue-50/70 dark:hover:bg-[#16213B] transition-colors cursor-pointer"
                    >
                      <p className="text-xs font-semibold text-slate-900 dark:text-white">
                        Practice Mock Interview Questions
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        Rehearse technical, project deep-dive, and HR questions with rubric feedback.
                      </p>
                    </button>
                  </div>
                </section>

                <section className="rounded-2xl bg-white dark:bg-[#0D1424] border border-slate-200/80 dark:border-white/10 p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-semibold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
                      <History className="w-4 h-4 text-[#1D4ED8] dark:text-cyan-400" />
                      <span>Resume History</span>
                    </h2>
                    {resumes.length >= 2 && (
                      <button
                        type="button"
                        onClick={() => {
                          setComparePair([resumes[0].id, resumes[1].id]);
                          setActiveView("compare");
                        }}
                        className="text-[11px] font-medium text-[#1D4ED8] dark:text-cyan-300 hover:underline cursor-pointer"
                      >
                        Compare Versions
                      </button>
                    )}
                  </div>
                  {recentSnapshots.length === 0 ? (
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Save named snapshots inside the Live Editor to track revisions over time.
                    </p>
                  ) : (
                    <ul className="space-y-2 text-xs">
                      {recentSnapshots.map((s) => (
                        <li
                          key={s.id}
                          className="flex items-center justify-between gap-2 text-slate-600 dark:text-slate-300"
                        >
                          <span className="truncate">
                            <strong className="font-medium text-slate-900 dark:text-white">
                              {s.label}
                            </strong>{" "}
                            · {s.resumeTitle}
                          </span>
                          <span className="text-[11px] text-slate-400 tabular-nums shrink-0">
                            {formatShortDate(s.timestamp)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              </div>
            </div>

            {/* Featured Saved Templates Preview Strip */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                    Featured Resume Templates
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    ATS-friendly, Modern, and Role-Specialized templates ready for 1-click switching.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveView("templates")}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#1D4ED8] dark:text-cyan-300 hover:underline cursor-pointer"
                >
                  <span>Explore All {RESUME_TEMPLATES.length} Templates</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {RESUME_TEMPLATES.slice(0, 4).map((tpl) => {
                  const previewDoc: ResumeDocument = {
                    ...thumbnailBaseResume,
                    sectionOrder: [...tpl.recommendedOrder],
                    style: {
                      ...thumbnailBaseResume.style,
                      templateId: tpl.id,
                      fontFamily: tpl.defaultFont,
                      accentColor: tpl.defaultAccent,
                      headingStyle: tpl.defaultHeadingStyle,
                    },
                  };
                  return (
                    <div
                      key={tpl.id}
                      className="rounded-xl bg-white dark:bg-[#0D1424] border border-slate-200/80 dark:border-white/10 overflow-hidden flex flex-col"
                    >
                      <div className="h-44 overflow-hidden bg-slate-100 dark:bg-[#090F1D] p-3 border-b border-slate-100 dark:border-white/8 pointer-events-none select-none">
                        <div className="origin-top-left scale-[0.42] w-[238%]">
                          <ResumePreviewSheet resume={previewDoc} compactThumbnail />
                        </div>
                      </div>
                      <div className="p-3.5 flex-1 flex flex-col justify-between gap-2.5">
                        <div>
                          <p className="text-xs font-semibold text-slate-900 dark:text-white">
                            {tpl.name}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                            {tpl.categoryLabel} · {tpl.targetAudience}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleApplyTemplate(tpl, false)}
                          className="w-full py-1.5 rounded-lg bg-[#1D4ED8]/10 dark:bg-cyan-500/15 hover:bg-[#1D4ED8] hover:text-white text-[#1D4ED8] dark:text-cyan-300 text-xs font-semibold transition-colors cursor-pointer"
                        >
                          Use Template
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
        )}

        {/* ------------------------------------------------------------------ */}
        {/* VIEW 2: AI RESUME BUILDER (8-STEP GUIDED WIZARD)                   */}
        {/* ------------------------------------------------------------------ */}
        {activeView === "builder" && activeResume && (
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
            <AiResumeBuilderView
              resume={activeResume}
              onChange={(next) => updateActiveResume(next)}
              onCompleteAndEdit={(generated) => {
                updateActiveResume(generated);
                setActiveView("editor");
                showToast("Resume generated from your verified inputs — opened in Live Editor.");
              }}
            />
          </div>
        )}

        {/* ------------------------------------------------------------------ */}
        {/* VIEW 3: UPLOAD EXISTING RESUME                                     */}
        {/* ------------------------------------------------------------------ */}
        {activeView === "upload" && (
          <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
            <ResumeUploadView
              onImportResume={(parsed, nextView) => {
                setResumes((prev) => [parsed, ...prev]);
                setActiveResumeId(parsed.id);
                setUndoStack([]);
                setRedoStack([]);
                scheduleCloudSync(parsed);
                setActiveView(nextView);
                showToast(`Imported "${parsed.title}" into Resume Studio.`);
              }}
            />
          </div>
        )}

        {/* ------------------------------------------------------------------ */}
        {/* VIEW 4 & 7: INTERACTIVE LIVE EDITOR / RESUME IMPROVER              */}
        {/* ------------------------------------------------------------------ */}
        {(activeView === "editor" || activeView === "improver") && activeResume && (
          <div className="h-full min-h-[680px]">
            <InteractiveResumeEditorView
              key={`${activeResume.id}_${activeView}`}
              resume={activeResume}
              initialFocus={activeView === "improver" ? "ai" : "content"}
              onChange={(next) => updateActiveResume(next)}
              onSaveVersion={handleSaveSnapshot}
              canUndo={undoStack.length > 0}
              canRedo={redoStack.length > 0}
              onUndo={handleUndo}
              onRedo={handleRedo}
            />
          </div>
        )}

        {/* ------------------------------------------------------------------ */}
        {/* VIEW 5: ATS RESUME ANALYZER                                        */}
        {/* ------------------------------------------------------------------ */}
        {activeView === "ats" && activeResume && (
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
            <AtsAnalyzerView
              resume={activeResume}
              onUpdateResume={(next) => {
                updateActiveResume(next);
                showToast("Applied ATS improvement to your active resume.");
              }}
              onScoreUpdated={(score) => {
                updateActiveResume({ ...activeResume, atsScore: score }, false);
              }}
            />
          </div>
        )}

        {/* ------------------------------------------------------------------ */}
        {/* VIEW 6: JOB DESCRIPTION MATCHER                                    */}
        {/* ------------------------------------------------------------------ */}
        {activeView === "matcher" && activeResume && (
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
            <JobDescriptionMatcherView
              resume={activeResume}
              onSaveTailoredResume={(tailored, openCompareWithOriginal) => {
                const originalId = activeResume.id;
                setResumes((prev) => [tailored, ...prev]);
                setActiveResumeId(tailored.id);
                scheduleCloudSync(tailored);
                if (openCompareWithOriginal) {
                  setComparePair([originalId, tailored.id]);
                  setActiveView("compare");
                } else {
                  setActiveView("editor");
                }
                showToast(`Saved tailored resume "${tailored.title}".`);
              }}
              onReplaceActiveResume={(parsed) => {
                setResumes((prev) => [parsed, ...prev]);
                setActiveResumeId(parsed.id);
                scheduleCloudSync(parsed);
                showToast(`Loaded "${parsed.title}" for JD matching.`);
              }}
            />
          </div>
        )}

        {/* ------------------------------------------------------------------ */}
        {/* VIEW 8: COVER LETTER GENERATOR                                     */}
        {/* ------------------------------------------------------------------ */}
        {activeView === "cover-letter" && activeResume && (
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
            <CoverLetterGeneratorView
              resume={activeResume}
              savedLetters={coverLetters}
              onSaveLetter={handleSaveCoverLetter}
              onDeleteLetter={handleDeleteCoverLetter}
            />
          </div>
        )}

        {/* ------------------------------------------------------------------ */}
        {/* VIEW 9: PROFESSIONAL SUMMARY GENERATOR                             */}
        {/* ------------------------------------------------------------------ */}
        {activeView === "summary" && activeResume && (
          <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
            <SummaryGeneratorView
              resume={activeResume}
              onInsertSummary={(summaryText) => {
                updateActiveResume({ ...activeResume, summary: summaryText });
                setActiveView("editor");
                showToast("Inserted summary into your active resume.");
              }}
            />
          </div>
        )}

        {/* ------------------------------------------------------------------ */}
        {/* VIEW 10: SKILLS RECOMMENDATION                                     */}
        {/* ------------------------------------------------------------------ */}
        {activeView === "skills" && activeResume && (
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
            <SkillsRecommendationView resume={activeResume} />
          </div>
        )}

        {/* ------------------------------------------------------------------ */}
        {/* VIEW 11: 19 RESUME TEMPLATES GALLERY                               */}
        {/* ------------------------------------------------------------------ */}
        {activeView === "templates" && (
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <h1 className="font-editorial text-2xl font-semibold text-slate-900 dark:text-white">
                  Resume Template Gallery
                </h1>
                <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                  {RESUME_TEMPLATES.length} clean, ATS-compatible layouts. Switch templates anytime
                  without losing your content.
                </p>
              </div>

              <div className="flex items-center gap-1.5 bg-white dark:bg-[#0D1424] p-1 rounded-xl border border-slate-200 dark:border-white/10">
                {[
                  { id: "all" as const, label: `All (${RESUME_TEMPLATES.length})` },
                  {
                    id: "ats" as const,
                    label: `ATS-Friendly (${RESUME_TEMPLATES.filter((t) => t.category === "ats").length})`,
                  },
                  {
                    id: "modern" as const,
                    label: `Modern (${RESUME_TEMPLATES.filter((t) => t.category === "modern").length})`,
                  },
                  {
                    id: "specialized" as const,
                    label: `Specialized (${RESUME_TEMPLATES.filter((t) => t.category === "specialized").length})`,
                  },
                ].map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setTemplateCategory(cat.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                      templateCategory === cat.id
                        ? "bg-[#1D4ED8] text-white"
                        : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.06]"
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {filteredTemplates.map((tpl) => {
                const isSelected = activeResume?.style?.templateId === tpl.id;
                const previewDoc: ResumeDocument = {
                  ...thumbnailBaseResume,
                  sectionOrder: [...tpl.recommendedOrder],
                  style: {
                    ...thumbnailBaseResume.style,
                    templateId: tpl.id,
                    fontFamily: tpl.defaultFont,
                    accentColor: tpl.defaultAccent,
                    headingStyle: tpl.defaultHeadingStyle,
                  },
                };
                return (
                  <div
                    key={tpl.id}
                    className={`rounded-2xl bg-white dark:bg-[#0D1424] border overflow-hidden flex flex-col transition-all ${
                      isSelected
                        ? "border-[#1D4ED8] ring-2 ring-[#1D4ED8]/20"
                        : "border-slate-200/80 dark:border-white/10 hover:border-[#1D4ED8]/45"
                    }`}
                  >
                    <div className="h-56 overflow-hidden bg-slate-100 dark:bg-[#090F1D] p-3.5 border-b border-slate-100 dark:border-white/8 pointer-events-none select-none">
                      <div className="origin-top-left scale-[0.44] w-[227%]">
                        <ResumePreviewSheet resume={previewDoc} compactThumbnail />
                      </div>
                    </div>

                    <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                            {tpl.name}
                          </h3>
                          {isSelected && (
                            <span className="text-[11px] font-semibold text-[#1D4ED8] dark:text-cyan-300">
                              Active
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          {tpl.categoryLabel} · {tpl.targetAudience} · ATS-Safe
                        </p>
                        <p className="text-xs text-slate-600 dark:text-slate-300 mt-2 leading-relaxed">
                          {tpl.description}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => handleApplyTemplate(tpl, false)}
                          className="flex-1 py-2 px-3 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-semibold transition-colors cursor-pointer"
                        >
                          Apply to Active
                        </button>
                        <button
                          type="button"
                          onClick={() => handleApplyTemplate(tpl, true)}
                          className="py-2 px-3 rounded-lg border border-slate-200 dark:border-white/12 hover:border-[#1D4ED8]/50 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
                        >
                          Start New
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ------------------------------------------------------------------ */}
        {/* VIEW 12: MY RESUMES LIBRARY                                        */}
        {/* ------------------------------------------------------------------ */}
        {activeView === "library" && (
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <h1 className="font-editorial text-2xl font-semibold text-slate-900 dark:text-white">
                  My Resumes
                </h1>
                <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                  Manage general, role-specific, and company-tailored resumes with version history
                  and verified downloads.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleCreateNewResume("ats-single-column", "builder")}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-semibold cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>New Resume</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveView("upload")}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-200 dark:border-white/12 bg-white dark:bg-[#0D1424] text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  <Upload className="w-4 h-4" />
                  <span>Import File</span>
                </button>
              </div>
            </div>

            {/* Search & Role Category Filter */}
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative flex-1 min-w-[220px]">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={libraryQuery}
                  onChange={(e) => setLibraryQuery(e.target.value)}
                  placeholder="Search by title, role, company, or candidate name..."
                  className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-white/12 bg-white dark:bg-[#0D1424] text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/40"
                />
              </div>

              <select
                value={libraryRoleFilter}
                onChange={(e) => setLibraryRoleFilter(e.target.value)}
                aria-label="Filter by role category"
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-white/12 bg-white dark:bg-[#0D1424] text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                <option value="ALL">All Role Categories</option>
                {RESUME_ROLE_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            {/* Resume Cards */}
            {filteredResumes.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 dark:border-white/15 p-10 text-center space-y-3">
                <Briefcase className="w-8 h-8 mx-auto text-slate-400" />
                <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                  No resumes match your current filter.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setLibraryQuery("");
                    setLibraryRoleFilter("ALL");
                  }}
                  className="text-xs font-semibold text-[#1D4ED8] dark:text-cyan-300 hover:underline cursor-pointer"
                >
                  Clear filters
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {filteredResumes.map((r) => {
                  const tpl = RESUME_TEMPLATES.find((t) => t.id === r.style?.templateId);
                  const isActive = r.id === activeResume?.id;
                  const isRenaming = renamingId === r.id;
                  return (
                    <div
                      key={r.id}
                      className={`rounded-2xl bg-white dark:bg-[#0D1424] border p-5 space-y-4 ${
                        isActive
                          ? "border-[#1D4ED8] ring-1 ring-[#1D4ED8]/25"
                          : "border-slate-200/80 dark:border-white/10"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          {isRenaming ? (
                            <div className="flex items-center gap-2">
                              <input
                                type="text"
                                value={renameDraft}
                                onChange={(e) => setRenameDraft(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter" && renameDraft.trim()) {
                                    const updated = {
                                      ...r,
                                      title: renameDraft.trim(),
                                      updatedAt: Date.now(),
                                    };
                                    setResumes((prev) =>
                                      prev.map((item) => (item.id === r.id ? updated : item))
                                    );
                                    scheduleCloudSync(updated);
                                    setRenamingId(null);
                                  }
                                }}
                                autoFocus
                                className="flex-1 px-2.5 py-1 rounded-lg border border-[#1D4ED8] bg-slate-50 dark:bg-[#11192D] text-sm font-semibold text-slate-900 dark:text-white"
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  if (renameDraft.trim()) {
                                    const updated = {
                                      ...r,
                                      title: renameDraft.trim(),
                                      updatedAt: Date.now(),
                                    };
                                    setResumes((prev) =>
                                      prev.map((item) => (item.id === r.id ? updated : item))
                                    );
                                    scheduleCloudSync(updated);
                                  }
                                  setRenamingId(null);
                                }}
                                className="px-2.5 py-1 rounded-lg bg-[#1D4ED8] text-white text-xs font-medium cursor-pointer"
                              >
                                Save
                              </button>
                            </div>
                          ) : (
                            <div className="flex items-center gap-2">
                              <h3 className="text-base font-semibold text-slate-900 dark:text-white truncate">
                                {r.title}
                              </h3>
                              {isActive && (
                                <span className="text-[11px] font-semibold text-[#1D4ED8] dark:text-cyan-300 shrink-0">
                                  Active
                                </span>
                              )}
                            </div>
                          )}

                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
                            {r.roleCategory}
                            {r.targetCompany ? ` · ${r.targetCompany}` : ""} ·{" "}
                            {tpl?.name || "ATS Single-Column"}
                            {typeof r.atsScore === "number" ? ` · ATS ${r.atsScore}/100` : ""}
                          </p>
                          <p className="text-[11px] text-slate-400 mt-0.5 tabular-nums">
                            {r.personal.fullName || "Unnamed candidate"} · {r.experience.length} exp ·{" "}
                            {r.projects.length} projects · {r.versionHistory.length} snapshots ·
                            Updated {formatShortDate(r.updatedAt)}
                          </p>
                        </div>
                      </div>

                      {/* Actions Row */}
                      <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 dark:border-white/8">
                        <button
                          type="button"
                          onClick={() => {
                            setActiveResumeId(r.id);
                            setActiveView("editor");
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-semibold cursor-pointer"
                        >
                          <PenTool className="w-3.5 h-3.5" />
                          <span>Edit</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleQuickExport(r, "pdf")}
                          disabled={exportingKey === `${r.id}_pdf`}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-white/12 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-[#1D4ED8]/50 cursor-pointer"
                        >
                          {exportingKey === `${r.id}_pdf` ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Download className="w-3.5 h-3.5" />
                          )}
                          <span>PDF</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleQuickExport(r, "docx")}
                          disabled={exportingKey === `${r.id}_docx`}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-white/12 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-[#1D4ED8]/50 cursor-pointer"
                        >
                          {exportingKey === `${r.id}_docx` ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Download className="w-3.5 h-3.5" />
                          )}
                          <span>DOCX</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setRenamingId(r.id);
                            setRenameDraft(r.title);
                          }}
                          title="Rename resume"
                          className="p-1.5 rounded-lg border border-slate-200 dark:border-white/12 text-slate-600 dark:text-slate-300 hover:text-[#1D4ED8] cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>

                        <button
                          type="button"
                          onClick={() => handleDuplicateResume(r)}
                          title="Duplicate resume"
                          className="p-1.5 rounded-lg border border-slate-200 dark:border-white/12 text-slate-600 dark:text-slate-300 hover:text-[#1D4ED8] cursor-pointer"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>

                        {resumes.length >= 2 && (
                          <button
                            type="button"
                            onClick={() => {
                              const other = resumes.find((o) => o.id !== r.id) || r;
                              setComparePair([r.id, other.id]);
                              setActiveView("compare");
                            }}
                            title="Compare against another resume"
                            className="p-1.5 rounded-lg border border-slate-200 dark:border-white/12 text-slate-600 dark:text-slate-300 hover:text-[#1D4ED8] cursor-pointer"
                          >
                            <GitCompare className="w-3.5 h-3.5" />
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => handleDeleteResume(r.id)}
                          title="Delete resume"
                          className="ml-auto p-1.5 rounded-lg text-slate-400 hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ------------------------------------------------------------------ */}
        {/* VIEW 13: SIDE-BY-SIDE RESUME COMPARISON                            */}
        {/* ------------------------------------------------------------------ */}
        {activeView === "compare" && (
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
            <ResumeCompareView
              resumes={resumes}
              initialLeftId={comparePair[0] || resumes[0]?.id}
              initialRightId={comparePair[1] || resumes[1]?.id || resumes[0]?.id}
            />
          </div>
        )}

        {/* ------------------------------------------------------------------ */}
        {/* VIEW 14: INTERVIEW PREPARATION & MOCK INTERVIEW                    */}
        {/* ------------------------------------------------------------------ */}
        {activeView === "interview" && activeResume && (
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
            <InterviewPrepView resume={activeResume} />
          </div>
        )}
      </div>
    </div>
  );
}

export default ResumeStudioModule;
