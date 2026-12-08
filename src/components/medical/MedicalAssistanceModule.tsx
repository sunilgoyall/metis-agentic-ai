import { onAuthStateChanged, type User } from "firebase/auth";
import {
  Activity,
  ChevronDown,
  ClipboardList,
  FileHeart,
  FileSearch,
  FileText,
  LayoutDashboard,
  Loader2,
  Lock,
  MessageSquareHeart,
  PhoneCall,
  Pill,
  ScanEye,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Stethoscope,
  Video,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import {
  auth,
  signInWithGoogle,
  signOutMedicalAccount,
  testFirestoreConnection,
} from "../../lib/firebase";
import {
  clearMedicalChatHistory,
  createGeneratedReport,
  createHealthRecord,
  createHealthVital,
  createMedicalAppointment,
  createMedicalAssessment,
  createMedicalChatMessage,
  deleteAllMedicalData,
  deleteGeneratedReport,
  deleteHealthRecord,
  deleteHealthVital,
  deleteMedicalAppointment,
  ensureMedicalProfile,
  getMedicalProfile,
  listGeneratedReports,
  listHealthRecords,
  listHealthVitals,
  listMedicalAppointments,
  listMedicalAssessments,
  listMedicalChatMessages,
  saveMedicalProfile,
  updateAppointmentStatus,
  updateHealthRecord,
} from "../../lib/medicalStore";
import {
  clearLocalMedicalChatHistory,
  createLocalGeneratedReport,
  createLocalHealthRecord,
  createLocalHealthVital,
  createLocalMedicalAppointment,
  createLocalMedicalAssessment,
  createLocalMedicalChatMessage,
  deleteAllLocalMedicalData,
  deleteLocalGeneratedReport,
  deleteLocalHealthRecord,
  deleteLocalHealthVital,
  deleteLocalMedicalAppointment,
  ensureLocalMedicalProfile,
  getLocalMedicalProfile,
  listLocalGeneratedReports,
  listLocalHealthRecords,
  listLocalHealthVitals,
  listLocalMedicalAppointments,
  listLocalMedicalAssessments,
  listLocalMedicalChatMessages,
  saveLocalMedicalProfile,
  updateLocalAppointmentStatus,
  updateLocalHealthRecord,
} from "../../lib/medicalLocalStore";
import type {
  GeneratedMedicalReport,
  HealthRecord,
  HealthVitalEntry,
  MedicalAppointment,
  MedicalAssessment,
  MedicalChatMessage,
  MedicalProfile,
  MedicalTab,
} from "../../types/medical";
import {
  LabReportAnalyzerView,
  MedicalImageAnalysisView,
  MedicalVideoAnalysisView,
  SymptomAnalyzerView,
} from "./ClinicalAnalysisViews";
import {
  ConsultationPrepView,
  HealthRecordsView,
  HealthTrackerView,
  MedicalSettingsView,
} from "./HealthVaultAndTrackerViews";
import { MedicalDashboardView } from "./MedicalDashboardView";
import { MedicalCrossPulseIcon, MedicalErrorBoundary } from "./MedicalIcon";
import {
  HealthRiskAssessmentView,
  MedicalAiChatView,
  MedicationInfoView,
  ReportGeneratorView,
} from "./MedicalReportsAndChatViews";

const MEDICAL_NAV: Array<{
  id: MedicalTab;
  label: string;
  icon: typeof LayoutDashboard;
}> = [
  { id: "dashboard", label: "Medical Dashboard", icon: LayoutDashboard },
  { id: "symptoms", label: "Symptom Analyzer", icon: Stethoscope },
  { id: "image", label: "Image Analysis", icon: ScanEye },
  { id: "video", label: "Video Analysis", icon: Video },
  { id: "lab-analyzer", label: "Medical Reports", icon: FileSearch },
  { id: "report-generator", label: "Report Generator", icon: FileText },
  { id: "chat", label: "Medical AI Chat", icon: MessageSquareHeart },
  { id: "risk", label: "Health Assessment", icon: ShieldAlert },
  { id: "medication", label: "Medication Information", icon: Pill },
  { id: "records", label: "Health Records", icon: FileHeart },
  { id: "tracker", label: "Health Tracker", icon: Activity },
  { id: "consultation", label: "Consultation Preparation", icon: ClipboardList },
  { id: "settings", label: "Settings", icon: Settings },
];

const LOCAL_MODE_PREF_KEY = "metis_medical_use_local_vault";

function MedicalAssistanceInner() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [localVaultActive, setLocalVaultActive] = useState<boolean>(() => {
    try {
      return localStorage.getItem(LOCAL_MODE_PREF_KEY) === "true";
    } catch {
      return false;
    }
  });
  const [authError, setAuthError] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [dbError, setDbError] = useState<string | null>(null);
  const [loadingVault, setLoadingVault] = useState(false);

  const [activeTab, setActiveTab] = useState<MedicalTab>("dashboard");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [reportPrefillContext, setReportPrefillContext] = useState<string>("");

  const [profile, setProfile] = useState<MedicalProfile | null>(null);
  const [assessments, setAssessments] = useState<MedicalAssessment[]>([]);
  const [records, setRecords] = useState<HealthRecord[]>([]);
  const [reports, setReports] = useState<GeneratedMedicalReport[]>([]);
  const [vitals, setVitals] = useState<HealthVitalEntry[]>([]);
  const [appointments, setAppointments] = useState<MedicalAppointment[]>([]);
  const [chatMessages, setChatMessages] = useState<MedicalChatMessage[]>([]);

  const [consentChecked, setConsentChecked] = useState(false);
  const [acceptingConsent, setAcceptingConsent] = useState(false);

  const isLocalMode = !user && localVaultActive;

  useEffect(() => {
    void testFirestoreConnection().then((status) => {
      if (!status.online && status.message && !localVaultActive) {
        setDbError(status.message);
      }
    });
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      if (firebaseUser) {
        setLocalVaultActive(false);
      }
      setAuthReady(true);
    });
    return unsubscribe;
  }, [localVaultActive]);

  const loadLocalVault = useCallback(() => {
    setLoadingVault(true);
    setDbError(null);
    try {
      const existingProfile = getLocalMedicalProfile();
      setProfile(existingProfile);
      if (existingProfile?.consentAccepted) {
        setAssessments(listLocalMedicalAssessments());
        setRecords(listLocalHealthRecords());
        setReports(listLocalGeneratedReports());
        setVitals(listLocalHealthVitals());
        setAppointments(listLocalMedicalAppointments());
        setChatMessages(listLocalMedicalChatMessages());
      } else {
        setAssessments([]);
        setRecords([]);
        setReports([]);
        setVitals([]);
        setAppointments([]);
        setChatMessages([]);
      }
    } finally {
      setLoadingVault(false);
    }
  }, []);

  const loadMedicalVault = useCallback(async (uid: string) => {
    setLoadingVault(true);
    setDbError(null);
    try {
      const existingProfile = await getMedicalProfile(uid);
      setProfile(existingProfile);
      if (existingProfile?.consentAccepted) {
        const [
          loadedAssessments,
          loadedRecords,
          loadedReports,
          loadedVitals,
          loadedAppointments,
          loadedMessages,
        ] = await Promise.all([
          listMedicalAssessments(uid),
          listHealthRecords(uid),
          listGeneratedReports(uid),
          listHealthVitals(uid),
          listMedicalAppointments(uid),
          listMedicalChatMessages(uid),
        ]);
        setAssessments(loadedAssessments);
        setRecords(loadedRecords);
        setReports(loadedReports);
        setVitals(loadedVitals);
        setAppointments(loadedAppointments);
        setChatMessages(loadedMessages);
      }
    } catch (err) {
      setDbError(
        err instanceof Error
          ? err.message
          : "Unable to load your private medical records."
      );
    } finally {
      setLoadingVault(false);
    }
  }, []);

  useEffect(() => {
    if (!authReady) return;
    if (user?.uid) {
      void loadMedicalVault(user.uid);
    } else if (localVaultActive) {
      loadLocalVault();
    } else {
      setProfile(null);
      setAssessments([]);
      setRecords([]);
      setReports([]);
      setVitals([]);
      setAppointments([]);
      setChatMessages([]);
    }
  }, [authReady, user, localVaultActive, loadMedicalVault, loadLocalVault]);

  const handleOpenLocalVault = () => {
    setAuthError(null);
    setDbError(null);
    try {
      localStorage.setItem(LOCAL_MODE_PREF_KEY, "true");
    } catch {
      // Ignore
    }
    setLocalVaultActive(true);
  };

  const handleSignOutVault = async () => {
    try {
      localStorage.removeItem(LOCAL_MODE_PREF_KEY);
    } catch {
      // Ignore
    }
    setLocalVaultActive(false);
    if (user) {
      await signOutMedicalAccount();
    } else {
      setProfile(null);
      setAssessments([]);
      setRecords([]);
      setReports([]);
      setVitals([]);
      setAppointments([]);
      setChatMessages([]);
    }
  };

  const handleGoogleSignIn = async () => {
    setSigningIn(true);
    setAuthError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (
        msg.includes("unauthorized-domain") ||
        msg.includes("popup-blocked") ||
        msg.includes("operation-not-supported")
      ) {
        setAuthError(
          `Google Sign-In is not enabled for this host (${window.location.hostname}) in Firebase Authorized Domains yet. Click "Continue in Private Device Vault" below to use all Metis Medical Assistance features immediately with private on-device storage.`
        );
      } else {
        setAuthError(
          msg || "Sign-in was cancelled or failed. You can also continue in Private Device Vault below."
        );
      }
    } finally {
      setSigningIn(false);
    }
  };

  const handleAcceptConsent = async () => {
    if ((!user && !localVaultActive) || !consentChecked || acceptingConsent) return;
    setAcceptingConsent(true);
    setDbError(null);
    try {
      if (isLocalMode) {
        const initialized = ensureLocalMedicalProfile(true);
        setProfile(initialized);
        loadLocalVault();
      } else if (user) {
        const initialized = await ensureMedicalProfile(user, true);
        setProfile(initialized);
        await loadMedicalVault(user.uid);
      }
    } catch (err) {
      setDbError(
        err instanceof Error
          ? err.message
          : "Unable to initialize your private medical profile."
      );
    } finally {
      setAcceptingConsent(false);
    }
  };

  // --- Loading Auth ---
  if (!authReady) {
    return (
      <div className="h-full flex items-center justify-center bg-[#F4F7FB] dark:bg-[#090E17]">
        <div className="flex items-center gap-2.5 text-sm text-slate-600 dark:text-slate-300">
          <Loader2 className="w-5 h-5 animate-spin text-[#1D4ED8]" />
          <span>Initializing Metis Medical Assistance...</span>
        </div>
      </div>
    );
  }

  // --- Sign-In Gate (Cloud Vault or Private Device Vault) ---
  if (!user && !localVaultActive) {
    return (
      <div className="h-full overflow-y-auto bg-[#F4F7FB] dark:bg-[#090E17] flex items-center justify-center p-6">
        <div className="max-w-lg w-full rounded-2xl border border-blue-200/80 dark:border-blue-500/20 bg-white dark:bg-[#111827] p-7 sm:p-8 space-y-6">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-[#1D4ED8] text-white flex items-center justify-center shrink-0">
              <MedicalCrossPulseIcon className="w-6 h-6" />
            </div>
            <div>
              <p className="text-xs font-semibold text-[#1D4ED8] dark:text-cyan-400">
                METIS MEDICAL ASSISTANCE
              </p>
              <h1 className="text-xl font-semibold text-slate-900 dark:text-white">
                Open your private health vault
              </h1>
            </div>
          </div>

          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            Intelligent Healthcare. Informed Decisions. Better Living. Your
            symptoms, medical reports, scans, and health logs stay isolated from
            general Metis conversations — sync across devices with Google or
            keep everything privately on this device.
          </p>

          <ul className="space-y-2 text-xs text-slate-600 dark:text-slate-300 border-t border-b border-slate-100 dark:border-slate-800 py-4">
            <li className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#1D4ED8] dark:text-cyan-400 shrink-0" />
              <span>
                Owner-only Cloud Firestore sync or Private Device Vault storage
              </span>
            </li>
            <li className="flex items-center gap-2">
              <Lock className="w-4 h-4 text-[#1D4ED8] dark:text-cyan-400 shrink-0" />
              <span>
                Per-document AI consent toggles and one-click complete data
                deletion
              </span>
            </li>
            <li className="flex items-center gap-2">
              <PhoneCall className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" />
              <span>
                Informational AI guidance only — in an emergency in India, call
                112 immediately
              </span>
            </li>
          </ul>

          {authError && (
            <div className="rounded-lg border border-amber-300 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-950/40 p-3 text-xs text-amber-800 dark:text-amber-200 leading-relaxed">
              {authError}
            </div>
          )}

          <div className="space-y-2.5">
            <button
              type="button"
              onClick={handleGoogleSignIn}
              disabled={signingIn}
              className="w-full py-3 px-4 rounded-xl bg-[#1D4ED8] hover:bg-blue-700 text-white text-sm font-semibold transition-colors disabled:opacity-50 inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              {signingIn ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Lock className="w-4 h-4" />
              )}
              <span>
                {signingIn
                  ? "Authenticating..."
                  : "Continue with Google (Cloud Sync)"}
              </span>
            </button>

            <button
              type="button"
              onClick={handleOpenLocalVault}
              className="w-full py-3 px-4 rounded-xl border border-blue-200 dark:border-blue-500/30 bg-blue-50/60 dark:bg-blue-950/30 hover:bg-blue-100/70 dark:hover:bg-blue-900/40 text-[#1D4ED8] dark:text-cyan-300 text-sm font-semibold transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Smartphone className="w-4 h-4" />
              <span>Continue in Private Device Vault</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // --- Explicit Informed Consent Onboarding ---
  if (!loadingVault && (!profile || !profile.consentAccepted)) {
    return (
      <div className="h-full overflow-y-auto bg-[#F4F7FB] dark:bg-[#090E17] flex items-center justify-center p-6">
        <div className="max-w-xl w-full rounded-2xl border border-blue-200 dark:border-blue-500/20 bg-white dark:bg-[#111827] p-7 space-y-5">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#1D4ED8] text-white flex items-center justify-center">
              <MedicalCrossPulseIcon className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs font-semibold text-[#1D4ED8] dark:text-cyan-400">
                METIS HEALTH · INFORMED CONSENT & SAFETY
              </p>
              <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
                Before you enter Metis Medical Assistance
              </h2>
            </div>
          </div>

          <div className="space-y-2.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            <p>
              1. <strong>Not a Medical Diagnosis:</strong> Metis Medical
              Assistance provides evidence-based general health information and
              document organization. It cannot diagnose conditions, interpret
              imaging with radiologist-level certainty, or prescribe or alter
              medications.
            </p>
            <p>
              2. <strong>Emergency Escalation:</strong> Never delay emergency
              care. If you experience chest pain, severe shortness of breath,
              stroke signs, heavy bleeding, or any medical emergency, call{" "}
              <strong>112 (India)</strong> or your local emergency service
              immediately.
            </p>
            <p>
              3. <strong>Privacy & Control:</strong> All personal health
              details are optional, stored privately{" "}
              {isLocalMode
                ? "in your local Private Device Vault on this browser"
                : `under your authenticated account (${user?.email || ""})`}
              , strictly isolated from general Metis chats, and removable at any
              time.
            </p>
          </div>

          <label className="flex items-start gap-2.5 p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-xs text-slate-800 dark:text-slate-200 cursor-pointer">
            <input
              type="checkbox"
              checked={consentChecked}
              onChange={(e) => setConsentChecked(e.target.checked)}
              className="mt-0.5 accent-[#1D4ED8]"
            />
            <span>
              I understand that Metis Medical Assistance provides AI-generated
              health information only (not a medical diagnosis) and I consent to
              storing my optional health records privately.
            </span>
          </label>

          {dbError && (
            <div className="rounded-lg border border-red-300 dark:border-red-500/30 bg-red-50 dark:bg-red-950/40 p-3 text-xs text-red-700 dark:text-red-300">
              {dbError}
            </div>
          )}

          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => void handleSignOutVault()}
              className="text-xs font-medium text-slate-500 hover:text-slate-800 dark:hover:text-white cursor-pointer"
            >
              {isLocalMode ? "Back" : "Sign out"}
            </button>
            <button
              type="button"
              disabled={!consentChecked || acceptingConsent}
              onClick={handleAcceptConsent}
              className="px-5 py-2.5 rounded-xl bg-[#1D4ED8] hover:bg-blue-700 text-white text-xs font-semibold disabled:opacity-40 inline-flex items-center gap-2 cursor-pointer"
            >
              {acceptingConsent && (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              )}
              <span>Enter Metis Medical Assistance</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  const activeNavMeta =
    MEDICAL_NAV.find((n) => n.id === activeTab) || MEDICAL_NAV[0];

  const handleSaveAssessment = async (
    item: Omit<MedicalAssessment, "id" | "ownerId" | "createdAt" | "updatedAt">
  ) => {
    const created = isLocalMode
      ? createLocalMedicalAssessment(item)
      : await createMedicalAssessment(user!.uid, item);
    setAssessments((prev) => [created, ...prev]);
  };

  const handleSaveRecord = async (
    rec: Omit<HealthRecord, "id" | "ownerId" | "createdAt" | "updatedAt">
  ) => {
    const created = isLocalMode
      ? createLocalHealthRecord(rec)
      : await createHealthRecord(user!.uid, rec);
    setRecords((prev) => [created, ...prev]);
  };

  const handleToggleRecordAi = async (id: string, allow: boolean) => {
    if (isLocalMode) {
      updateLocalHealthRecord(id, { allowAiAccess: allow });
    } else {
      await updateHealthRecord(user!.uid, id, { allowAiAccess: allow });
    }
    setRecords((prev) =>
      prev.map((r) => (r.id === id ? { ...r, allowAiAccess: allow } : r))
    );
  };

  const handleDeleteRecord = async (id: string) => {
    if (isLocalMode) {
      deleteLocalHealthRecord(id);
    } else {
      await deleteHealthRecord(user!.uid, id);
    }
    setRecords((prev) => prev.filter((r) => r.id !== id));
  };

  const handleSaveReport = async (
    rep: Omit<
      GeneratedMedicalReport,
      "id" | "ownerId" | "createdAt" | "updatedAt"
    >
  ) => {
    const created = isLocalMode
      ? createLocalGeneratedReport(rep)
      : await createGeneratedReport(user!.uid, rep);
    setReports((prev) => [created, ...prev]);
    return created;
  };

  const handleDeleteReport = async (id: string) => {
    if (isLocalMode) {
      deleteLocalGeneratedReport(id);
    } else {
      await deleteGeneratedReport(user!.uid, id);
    }
    setReports((prev) => prev.filter((r) => r.id !== id));
  };

  const handleAddVital = async (
    v: Omit<HealthVitalEntry, "id" | "ownerId" | "createdAt" | "updatedAt">
  ) => {
    const created = isLocalMode
      ? createLocalHealthVital(v)
      : await createHealthVital(user!.uid, v);
    setVitals((prev) => [created, ...prev]);
  };

  const handleDeleteVital = async (id: string) => {
    if (isLocalMode) {
      deleteLocalHealthVital(id);
    } else {
      await deleteHealthVital(user!.uid, id);
    }
    setVitals((prev) => prev.filter((v) => v.id !== id));
  };

  const handleAddAppointment = async (input: {
    doctorName: string;
    specialty: string;
    clinic: string;
    appointmentDate: string;
    reason: string;
  }) => {
    const created = isLocalMode
      ? createLocalMedicalAppointment({ ...input, status: "upcoming" })
      : await createMedicalAppointment(user!.uid, {
          ...input,
          status: "upcoming",
        });
    setAppointments((prev) => [created, ...prev]);
  };

  const handleCompleteAppointment = async (id: string) => {
    if (isLocalMode) {
      updateLocalAppointmentStatus(id, "completed");
    } else {
      await updateAppointmentStatus(user!.uid, id, "completed");
    }
    setAppointments((prev) =>
      prev.map((a) => (a.id === id ? { ...a, status: "completed" } : a))
    );
  };

  const handleDeleteAppointment = async (id: string) => {
    if (isLocalMode) {
      deleteLocalMedicalAppointment(id);
    } else {
      await deleteMedicalAppointment(user!.uid, id);
    }
    setAppointments((prev) => prev.filter((a) => a.id !== id));
  };

  const handleAppendChatMessage = async (
    msg: Omit<MedicalChatMessage, "id" | "ownerId" | "createdAt">
  ) => {
    const created = isLocalMode
      ? createLocalMedicalChatMessage(msg)
      : await createMedicalChatMessage(user!.uid, msg);
    setChatMessages((prev) => [...prev, created]);
  };

  const handleClearChat = async () => {
    if (isLocalMode) {
      clearLocalMedicalChatHistory();
    } else {
      await clearMedicalChatHistory(user!.uid);
    }
    setChatMessages([]);
  };

  const handleSaveProfile = async (updates: Partial<MedicalProfile>) => {
    const saved = isLocalMode
      ? saveLocalMedicalProfile(updates)
      : await saveMedicalProfile(user!.uid, updates);
    setProfile(saved);
  };

  const handleDeleteAllData = async () => {
    if (isLocalMode) {
      deleteAllLocalMedicalData();
    } else {
      await deleteAllMedicalData(user!.uid);
    }
    setProfile(null);
    setAssessments([]);
    setRecords([]);
    setReports([]);
    setVitals([]);
    setAppointments([]);
    setChatMessages([]);
    setConsentChecked(false);
  };

  return (
    <div className="h-full flex flex-col md:flex-row bg-[#F4F7FB] dark:bg-[#090E17] text-slate-900 dark:text-slate-100 overflow-hidden">
      {/* Dedicated Medical Assistance Left Sidebar (Desktop) */}
      <aside className="hidden md:flex md:flex-col w-[240px] shrink-0 h-full bg-white dark:bg-[#0E1525] border-r border-slate-200 dark:border-slate-800">
        <div className="px-4 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-[#1D4ED8] text-white flex items-center justify-center shrink-0">
            <MedicalCrossPulseIcon className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-bold tracking-tight text-slate-900 dark:text-white truncate">
              METIS HEALTH
            </p>
            <p className="text-[10px] text-slate-500 dark:text-cyan-400 truncate">
              Medical Assistance
            </p>
          </div>
        </div>

        <nav
          aria-label="Medical Assistance Navigation"
          className="flex-1 overflow-y-auto p-2.5 space-y-0.5"
        >
          {MEDICAL_NAV.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? "bg-[#1D4ED8] text-white"
                    : "text-slate-600 dark:text-slate-300 hover:bg-blue-50 dark:hover:bg-slate-800/70 hover:text-[#1D4ED8] dark:hover:text-cyan-300"
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-slate-100 dark:border-slate-800 space-y-1.5 text-[11px]">
          <a
            href="tel:112"
            className="w-full py-2 px-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-500/30 text-red-700 dark:text-red-300 font-semibold flex items-center justify-center gap-1.5 hover:bg-red-100 dark:hover:bg-red-950/60 transition-colors"
          >
            <PhoneCall className="w-3.5 h-3.5" />
            <span>Emergency: Call 112</span>
          </a>
        </div>
      </aside>

      {/* Mobile Sub-Navigation Bar */}
      <div className="md:hidden shrink-0 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1525] px-4 py-2.5">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="inline-flex items-center gap-2 text-xs font-semibold text-[#1D4ED8] dark:text-cyan-400 cursor-pointer"
          >
            <MedicalCrossPulseIcon className="w-4 h-4" />
            <span>METIS HEALTH · {activeNavMeta.label}</span>
            <ChevronDown className="w-4 h-4" />
          </button>
          <a
            href="tel:112"
            className="text-[11px] font-semibold text-red-600 dark:text-red-400 inline-flex items-center gap-1"
          >
            <PhoneCall className="w-3 h-3" />
            <span>112</span>
          </a>
        </div>
        {mobileMenuOpen && (
          <div className="grid grid-cols-2 gap-1.5 pt-3 pb-1">
            {MEDICAL_NAV.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(item.id);
                    setMobileMenuOpen(false);
                  }}
                  className={`flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium text-left cursor-pointer ${
                    active
                      ? "bg-[#1D4ED8] text-white"
                      : "bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-300"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Active Medical Viewport */}
      <div className="flex-1 min-w-0 h-full overflow-y-auto px-4 sm:px-6 lg:px-8 py-6">
        <div className="max-w-6xl mx-auto space-y-4">
          {dbError && (
            <div className="rounded-lg border border-red-300 dark:border-red-500/30 bg-red-50 dark:bg-red-950/40 p-3 text-xs text-red-700 dark:text-red-300">
              {dbError}
            </div>
          )}

          {loadingVault ? (
            <div className="py-16 flex items-center justify-center gap-2 text-sm text-slate-500">
              <Loader2 className="w-5 h-5 animate-spin text-[#1D4ED8]" />
              <span>Loading your private medical vault...</span>
            </div>
          ) : (
            <>
              {activeTab === "dashboard" && (
                <MedicalDashboardView
                  profile={profile}
                  assessments={assessments}
                  records={records}
                  reports={reports}
                  vitals={vitals}
                  appointments={appointments}
                  onNavigate={setActiveTab}
                  onAddAppointment={handleAddAppointment}
                  onCompleteAppointment={handleCompleteAppointment}
                />
              )}

              {activeTab === "symptoms" && (
                <SymptomAnalyzerView
                  profile={profile}
                  assessments={assessments}
                  onSaveAssessment={handleSaveAssessment}
                  onSendToReportGenerator={(ctx) => {
                    setReportPrefillContext(ctx);
                    setActiveTab("report-generator");
                  }}
                />
              )}

              {activeTab === "image" && (
                <MedicalImageAnalysisView
                  profile={profile}
                  assessments={assessments}
                  onSaveAssessment={handleSaveAssessment}
                />
              )}

              {activeTab === "video" && (
                <MedicalVideoAnalysisView
                  profile={profile}
                  assessments={assessments}
                  onSaveAssessment={handleSaveAssessment}
                />
              )}

              {activeTab === "lab-analyzer" && (
                <LabReportAnalyzerView
                  profile={profile}
                  onSaveRecord={handleSaveRecord}
                  onSendToReportGenerator={(ctx) => {
                    setReportPrefillContext(ctx);
                    setActiveTab("report-generator");
                  }}
                />
              )}

              {activeTab === "report-generator" && (
                <ReportGeneratorView
                  profile={profile}
                  assessments={assessments}
                  records={records}
                  reports={reports}
                  prefillContext={reportPrefillContext}
                  onClearPrefill={() => setReportPrefillContext("")}
                  onSaveReport={handleSaveReport}
                  onDeleteReport={handleDeleteReport}
                />
              )}

              {activeTab === "chat" && (
                <MedicalAiChatView
                  profile={profile}
                  records={records}
                  messages={chatMessages}
                  onToggleRecordAiAccess={handleToggleRecordAi}
                  onAppendMessage={handleAppendChatMessage}
                  onClearHistory={handleClearChat}
                />
              )}

              {activeTab === "risk" && (
                <HealthRiskAssessmentView
                  profile={profile}
                  onSaveAssessment={handleSaveAssessment}
                />
              )}

              {activeTab === "medication" && (
                <MedicationInfoView
                  profile={profile}
                  onSaveAssessment={handleSaveAssessment}
                />
              )}

              {activeTab === "records" && (
                <HealthRecordsView
                  profile={profile}
                  records={records}
                  onCreateRecord={handleSaveRecord}
                  onToggleAiAccess={handleToggleRecordAi}
                  onDeleteRecord={handleDeleteRecord}
                />
              )}

              {activeTab === "tracker" && (
                <HealthTrackerView
                  vitals={vitals}
                  onAddVital={handleAddVital}
                  onDeleteVital={handleDeleteVital}
                />
              )}

              {activeTab === "consultation" && (
                <ConsultationPrepView
                  profile={profile}
                  assessments={assessments}
                  records={records}
                  appointments={appointments}
                  onDeleteAppointment={handleDeleteAppointment}
                />
              )}

              {activeTab === "settings" && (
                <MedicalSettingsView
                  userEmail={
                    isLocalMode
                      ? "Private Device Vault (On-Device Storage)"
                      : user?.email || ""
                  }
                  profile={profile}
                  onSaveProfile={handleSaveProfile}
                  onSignOut={handleSignOutVault}
                  onDeleteAllData={handleDeleteAllData}
                />
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export function MedicalAssistanceModule() {
  return (
    <MedicalErrorBoundary>
      <MedicalAssistanceInner />
    </MedicalErrorBoundary>
  );
}
