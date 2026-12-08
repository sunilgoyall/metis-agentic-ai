import {
  AlertCircle,
  Check,
  Copy,
  Download,
  FileText,
  Loader2,
  Lock,
  MessageSquareHeart,
  Pill,
  Printer,
  Send,
  Share2,
  ShieldAlert,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  generateStructuredMedicalReport,
  lookupMedicationInfo,
  runHealthRiskAssessment,
  sendMedicalChatMessage,
  streamMedicalChatMessage,
} from "../../lib/medicalApi";
import { downloadMedicalReportPdf } from "../../lib/medicalPdf";
import {
  MEDICAL_REPORT_CATEGORIES,
  type GeneratedMedicalReport,
  type HealthRecord,
  type HealthRiskAssessmentResult,
  type MedicalAssessment,
  type MedicalChatMessage,
  type MedicalProfile,
  type MedicalReportCategory,
  type MedicationInfoResult,
} from "../../types/medical";
import { EmergencyEscalationBanner } from "./MedicalIcon";

function buildPatientSnapshot(profile: MedicalProfile | null): string {
  if (!profile) return "";
  return [
    profile.displayName ? `Name: ${profile.displayName}` : "",
    profile.age ? `Age: ${profile.age} yrs` : "",
    profile.biologicalSex ? `Sex: ${profile.biologicalSex}` : "",
    profile.heightCm ? `Height: ${profile.heightCm} cm` : "",
    profile.weightKg ? `Weight: ${profile.weightKg} kg` : "",
    profile.bloodGroup ? `Blood Group: ${profile.bloodGroup}` : "",
  ]
    .filter(Boolean)
    .join(" · ");
}

function buildMedicalHistoryString(profile: MedicalProfile | null): string {
  if (!profile) return "";
  return [
    profile.conditions?.length
      ? `Conditions: ${profile.conditions.join(", ")}`
      : "",
    profile.allergies?.length ? `Allergies: ${profile.allergies.join(", ")}` : "",
    profile.medications?.length
      ? `Medications: ${profile.medications.join(", ")}`
      : "",
    profile.surgeries?.length ? `Surgeries: ${profile.surgeries.join(", ")}` : "",
    profile.familyHistory?.length
      ? `Family History: ${profile.familyHistory.join(", ")}`
      : "",
  ]
    .filter(Boolean)
    .join("\n");
}

// ---------------------------------------------------------------------------
// 1. AI MEDICAL REPORT GENERATOR
// ---------------------------------------------------------------------------
export function ReportGeneratorView({
  profile,
  assessments,
  records,
  reports,
  prefillContext,
  onClearPrefill,
  onSaveReport,
  onDeleteReport,
}: {
  profile: MedicalProfile | null;
  assessments: MedicalAssessment[];
  records: HealthRecord[];
  reports: GeneratedMedicalReport[];
  prefillContext?: string;
  onClearPrefill?: () => void;
  onSaveReport: (
    r: Omit<GeneratedMedicalReport, "id" | "ownerId" | "createdAt" | "updatedAt">
  ) => Promise<GeneratedMedicalReport>;
  onDeleteReport: (id: string) => Promise<void>;
}) {
  const [category, setCategory] = useState<MedicalReportCategory>(
    "General Health Assessment"
  );
  const [reason, setReason] = useState("");
  const [reportedSymptoms, setReportedSymptoms] = useState("");
  const [sourceContext, setSourceContext] = useState(prefillContext || "");
  const [selectedRecordIds, setSelectedRecordIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeReport, setActiveReport] =
    useState<GeneratedMedicalReport | null>(reports[0] || null);
  const [shareConsent, setShareConsent] = useState(false);
  const [shareCopied, setShareCopied] = useState(false);

  useEffect(() => {
    if (prefillContext) {
      setSourceContext(prefillContext);
      onClearPrefill?.();
    }
  }, [prefillContext, onClearPrefill]);

  const toggleRecord = (id: string) => {
    setSelectedRecordIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleGenerate = async () => {
    if (loading) return;
    setLoading(true);
    setError(null);
    try {
      const linkedRecords = records.filter((r) =>
        selectedRecordIds.includes(r.id)
      );
      const combinedContext = [
        sourceContext.trim(),
        ...linkedRecords.map(
          (r) => `[${r.recordDate}] ${r.title}: ${r.summary}`
        ),
        ...assessments
          .slice(0, 3)
          .map((a) => `[Assessment] ${a.title}: ${a.summary}`),
      ]
        .filter(Boolean)
        .join("\n\n");

      const draft = await generateStructuredMedicalReport({
        category,
        reason: reason.trim() || `${category} prepared via Metis Health`,
        patientSnapshot: buildPatientSnapshot(profile),
        reportedSymptoms: reportedSymptoms.trim(),
        medicalHistory: buildMedicalHistoryString(profile),
        documentReferences: linkedRecords.map(
          (r) => `${r.title} (${r.recordDate})`
        ),
        sourceContext: combinedContext,
      });

      const saved = await onSaveReport(draft);
      setActiveReport(saved);
      setShareConsent(false);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not generate medical report."
      );
    } finally {
      setLoading(false);
    }
  };

  const handleConsentShare = async () => {
    if (!activeReport || !shareConsent) return;
    const text = [
      "AI-GENERATED HEALTH INFORMATION – NOT A MEDICAL DIAGNOSIS.",
      `${activeReport.title} (${activeReport.category})`,
      `Date: ${activeReport.assessmentDate}`,
      `Reason: ${activeReport.reason || ""}`,
      `Observations:\n${activeReport.aiObservations}`,
      activeReport.recommendations?.length
        ? `Recommendations:\n- ${activeReport.recommendations.join("\n- ")}`
        : "",
      activeReport.disclaimer,
    ]
      .filter(Boolean)
      .join("\n\n");

    try {
      if (navigator.share) {
        await navigator.share({ title: activeReport.title, text });
      } else {
        await navigator.clipboard.writeText(text);
        setShareCopied(true);
        setTimeout(() => setShareCopied(false), 2500);
      }
    } catch {
      // User dismissed native share sheet
    }
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-[400px_1fr] gap-6 items-start">
      {/* Report Builder */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-5 space-y-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
            AI Medical Report Generator
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Create structured informational reports with PDF export & print
            support
          </p>
        </div>

        <div className="space-y-3 text-xs">
          <div className="space-y-1">
            <label className="font-medium text-slate-600 dark:text-slate-400">
              Report Category
            </label>
            <select
              value={category}
              onChange={(e) =>
                setCategory(e.target.value as MedicalReportCategory)
              }
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1220] px-3 py-2 text-slate-900 dark:text-white"
            >
              {MEDICAL_REPORT_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label className="font-medium text-slate-600 dark:text-slate-400">
              Reason for Assessment
            </label>
            <input
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Annual blood work review & fatigue follow-up"
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1220] px-3 py-2 text-slate-900 dark:text-white"
            />
          </div>

          <div className="space-y-1">
            <label className="font-medium text-slate-600 dark:text-slate-400">
              Reported Symptoms (Optional)
            </label>
            <textarea
              rows={3}
              value={reportedSymptoms}
              onChange={(e) => setReportedSymptoms(e.target.value)}
              placeholder="Summarize current symptoms, onset, severity..."
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1220] p-2.5 text-slate-900 dark:text-white"
            />
          </div>

          <div className="space-y-1">
            <label className="font-medium text-slate-600 dark:text-slate-400">
              Additional Findings / Notes to Include
            </label>
            <textarea
              rows={3}
              value={sourceContext}
              onChange={(e) => setSourceContext(e.target.value)}
              placeholder="Lab results, image review observations, or doctor notes..."
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1220] p-2.5 text-slate-900 dark:text-white"
            />
          </div>

          {records.length > 0 && (
            <div className="space-y-1.5">
              <p className="font-medium text-slate-600 dark:text-slate-400">
                Reference Uploaded Health Records
              </p>
              <div className="max-h-32 overflow-y-auto space-y-1 border border-slate-200 dark:border-slate-800 rounded-lg p-2">
                {records.slice(0, 8).map((rec) => (
                  <label
                    key={rec.id}
                    className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer py-0.5"
                  >
                    <input
                      type="checkbox"
                      checked={selectedRecordIds.includes(rec.id)}
                      onChange={() => toggleRecord(rec.id)}
                      className="accent-[#1D4ED8]"
                    />
                    <span className="truncate">
                      {rec.title} ({rec.recordDate})
                    </span>
                  </label>
                ))}
              </div>
            </div>
          )}
        </div>

        {error && (
          <div className="rounded-lg border border-red-300 dark:border-red-500/30 bg-red-50 dark:bg-red-950/40 p-3 text-xs text-red-700 dark:text-red-300">
            {error}
          </div>
        )}

        <button
          type="button"
          onClick={handleGenerate}
          disabled={loading}
          className="w-full py-2.5 px-4 rounded-lg bg-[#1D4ED8] hover:bg-blue-700 text-white text-sm font-semibold disabled:opacity-40 inline-flex items-center justify-center gap-2 cursor-pointer"
        >
          {loading ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Compiling Structured Report...</span>
            </>
          ) : (
            <>
              <FileText className="w-4 h-4" />
              <span>Generate Report</span>
            </>
          )}
        </button>

        {/* Report History */}
        {reports.length > 0 && (
          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
            <p className="text-xs font-semibold text-slate-600 dark:text-slate-400">
              Saved Reports ({reports.length})
            </p>
            <div className="space-y-1.5 max-h-56 overflow-y-auto">
              {reports.map((rep) => (
                <div
                  key={rep.id}
                  className={`flex items-center justify-between gap-2 p-2.5 rounded-lg border text-xs cursor-pointer ${
                    activeReport?.id === rep.id
                      ? "border-[#1D4ED8] bg-blue-50/60 dark:bg-blue-950/30"
                      : "border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setActiveReport(rep);
                      setShareConsent(false);
                    }}
                    className="flex-1 text-left min-w-0 cursor-pointer"
                  >
                    <p className="font-semibold text-slate-900 dark:text-white truncate">
                      {rep.title}
                    </p>
                    <p className="text-[11px] text-slate-500 font-mono">
                      {rep.assessmentDate} · {rep.category}
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteReport(rep.id)}
                    aria-label="Delete report"
                    className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Report Document Viewer */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] overflow-hidden">
        {activeReport ? (
          <div>
            <div className="px-6 py-4 bg-amber-50 dark:bg-amber-950/40 border-b border-amber-200 dark:border-amber-500/30 text-center">
              <p className="text-xs font-semibold text-amber-900 dark:text-amber-300 tracking-wide">
                AI-GENERATED HEALTH INFORMATION – NOT A MEDICAL DIAGNOSIS.
              </p>
            </div>

            <div className="p-6 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
                <div>
                  <p className="text-xs font-medium text-[#1D4ED8] dark:text-cyan-400">
                    {activeReport.category} · {activeReport.assessmentDate}
                  </p>
                  <h3 className="text-xl font-semibold text-slate-900 dark:text-white mt-0.5">
                    {activeReport.title}
                  </h3>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => downloadMedicalReportPdf(activeReport)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1D4ED8] text-white text-xs font-semibold hover:bg-blue-700 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download PDF</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>Print</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <div className="space-y-1">
                  <h4 className="font-semibold text-slate-500 dark:text-slate-400">
                    Patient-Provided Information
                  </h4>
                  <p className="text-slate-800 dark:text-slate-200 whitespace-pre-line">
                    {activeReport.patientSnapshot || "Not provided."}
                  </p>
                </div>
                <div className="space-y-1">
                  <h4 className="font-semibold text-slate-500 dark:text-slate-400">
                    Reason for Assessment
                  </h4>
                  <p className="text-slate-800 dark:text-slate-200">
                    {activeReport.reason || "Informational health review."}
                  </p>
                </div>
              </div>

              {activeReport.reportedSymptoms && (
                <div className="space-y-1 text-xs">
                  <h4 className="font-semibold text-slate-900 dark:text-white">
                    Reported Symptoms
                  </h4>
                  <p className="text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                    {activeReport.reportedSymptoms}
                  </p>
                </div>
              )}

              {activeReport.medicalHistory && (
                <div className="space-y-1 text-xs">
                  <h4 className="font-semibold text-slate-900 dark:text-white">
                    Relevant Medical History
                  </h4>
                  <p className="text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                    {activeReport.medicalHistory}
                  </p>
                </div>
              )}

              <div className="space-y-1.5 text-sm">
                <h4 className="text-xs font-semibold text-[#1D4ED8] dark:text-cyan-400">
                  AI Observations
                </h4>
                <p className="text-slate-800 dark:text-slate-200 leading-relaxed whitespace-pre-line">
                  {activeReport.aiObservations}
                </p>
              </div>

              {activeReport.possibleInterpretations && (
                <div className="space-y-1.5 text-sm">
                  <h4 className="text-xs font-semibold text-slate-900 dark:text-white">
                    Possible Interpretations
                  </h4>
                  <p className="text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                    {activeReport.possibleInterpretations}
                  </p>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                {activeReport.recommendations &&
                  activeReport.recommendations.length > 0 && (
                    <div className="rounded-lg border border-blue-200 dark:border-blue-500/20 bg-blue-50/40 dark:bg-blue-950/20 p-4 space-y-1.5">
                      <h4 className="font-semibold text-[#1D4ED8] dark:text-cyan-300">
                        Recommendations
                      </h4>
                      <ul className="list-disc pl-4 space-y-1 text-slate-700 dark:text-slate-300">
                        {activeReport.recommendations.map((r, i) => (
                          <li key={i}>{r}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                {activeReport.warningSigns &&
                  activeReport.warningSigns.length > 0 && (
                    <div className="rounded-lg border border-amber-200 dark:border-amber-500/20 bg-amber-50/40 dark:bg-amber-950/20 p-4 space-y-1.5">
                      <h4 className="font-semibold text-amber-900 dark:text-amber-300">
                        Warning Signs
                      </h4>
                      <ul className="list-disc pl-4 space-y-1 text-amber-950/90 dark:text-amber-200/90">
                        {activeReport.warningSigns.map((w, i) => (
                          <li key={i}>{w}</li>
                        ))}
                      </ul>
                    </div>
                  )}
              </div>

              <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 p-4 space-y-2 text-xs">
                <p className="text-slate-600 dark:text-slate-300">
                  <span className="font-semibold text-slate-900 dark:text-white">
                    Limitations:
                  </span>{" "}
                  {activeReport.limitations}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {activeReport.disclaimer}
                </p>
              </div>

              {/* Explicit-Consent Share Bar */}
              <div className="border-t border-slate-100 dark:border-slate-800 pt-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                <label className="inline-flex items-center gap-2 text-slate-600 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={shareConsent}
                    onChange={(e) => setShareConsent(e.target.checked)}
                    className="accent-[#1D4ED8]"
                  />
                  <span>
                    I explicitly consent to copy/share this private health
                    summary
                  </span>
                </label>
                <button
                  type="button"
                  disabled={!shareConsent}
                  onClick={handleConsentShare}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 font-semibold text-slate-700 dark:text-slate-200 disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  {shareCopied ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Copied Summary</span>
                    </>
                  ) : (
                    <>
                      <Share2 className="w-3.5 h-3.5" />
                      <span>Share / Copy Summary</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="p-10 text-center space-y-2">
            <FileText className="w-8 h-8 text-[#1D4ED8] dark:text-cyan-400 mx-auto" />
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">
              Generate Professional Informational Health Reports
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              Choose one of the 8 medical report categories on the left to build
              a clean, downloadable PDF summary for personal tracking or doctor
              visits.
            </p>
          </div>
        )}
      </section>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 2. METIS MEDICAL AI CHATBOT (Strictly Isolated Healthcare Assistant)
// ---------------------------------------------------------------------------
const STARTER_MEDICAL_QUESTIONS = [
  "What does my uploaded blood report indicate in plain English?",
  "What are common reasons for persistent afternoon fatigue or headaches?",
  "How can I improve my sleep quality naturally with evidence-based habits?",
  "What questions should I ask my doctor at my next checkup?",
];

export function MedicalAiChatView({
  profile,
  records,
  messages,
  onToggleRecordAiAccess,
  onAppendMessage,
  onClearHistory,
}: {
  profile: MedicalProfile | null;
  records: HealthRecord[];
  messages: MedicalChatMessage[];
  onToggleRecordAiAccess: (recordId: string, allow: boolean) => Promise<void>;
  onAppendMessage: (
    msg: Omit<MedicalChatMessage, "id" | "ownerId" | "createdAt">
  ) => Promise<void>;
  onClearHistory: () => Promise<void>;
}) {
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [streamingReply, setStreamingReply] = useState("");
  const [emergencyBanner, setEmergencyBanner] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const authorizedRecords = records.filter((r) => r.allowAiAccess);

  useEffect(() => {
    scrollRef.current?.scrollTo({
      top: scrollRef.current.scrollHeight,
      behavior: "smooth",
    });
  }, [messages.length, sending, streamingReply]);

  const handleSend = async (customPrompt?: string) => {
    const text = (customPrompt ?? input).trim();
    if (!text || sending) return;
    setInput("");
    setError(null);
    setStreamingReply("");
    setSending(true);
    try {
      await onAppendMessage({
        role: "user",
        content: text,
        urgencyLevel: "routine",
        referencedRecordIds: authorizedRecords.map((r) => r.id),
      });

      const resp = await streamMedicalChatMessage(
        {
          message: text,
          history: messages.slice(-10).map((m) => ({
            role: m.role,
            content: m.content,
          })),
          profileContext: profile?.shareHealthProfileWithAi
            ? `${buildPatientSnapshot(profile)}\n${buildMedicalHistoryString(profile)}`
            : "",
          authorizedRecords: authorizedRecords.map((r) => ({
            title: r.title,
            category: r.category,
            recordDate: r.recordDate,
            summary: r.summary,
          })),
        },
        {
          onChunk: (delta) => {
            setStreamingReply((prev) => prev + delta);
          },
          onMeta: (meta) => {
            if (meta.emergencyAlert || meta.urgencyLevel === "emergency") {
              setEmergencyBanner(meta.emergencyGuidance);
            }
          },
        }
      ).catch(() =>
        sendMedicalChatMessage({
          message: text,
          history: messages.slice(-10).map((m) => ({
            role: m.role,
            content: m.content,
          })),
          profileContext: profile?.shareHealthProfileWithAi
            ? `${buildPatientSnapshot(profile)}\n${buildMedicalHistoryString(profile)}`
            : "",
          authorizedRecords: authorizedRecords.map((r) => ({
            title: r.title,
            category: r.category,
            recordDate: r.recordDate,
            summary: r.summary,
          })),
        })
      );

      if (resp.emergencyAlert || resp.urgencyLevel === "emergency") {
        setEmergencyBanner(resp.emergencyGuidance);
      }

      setStreamingReply("");
      await onAppendMessage({
        role: "assistant",
        content: resp.reply,
        urgencyLevel: resp.urgencyLevel,
        referencedRecordIds: authorizedRecords.map((r) => r.id),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Medical chat failed.");
    } finally {
      setStreamingReply("");
      setSending(false);
    }
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-[1fr_300px] gap-5 items-start">
      {/* Main Chat Canvas */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] flex flex-col h-[calc(100dvh-190px)] min-h-[520px]">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <MessageSquareHeart className="w-4 h-4 text-[#1D4ED8] dark:text-cyan-400" />
              <span>Metis Medical AI Assistant</span>
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Private healthcare conversation · Isolated from general Metis chat
            </p>
          </div>
          {messages.length > 0 && (
            <button
              type="button"
              onClick={onClearHistory}
              className="text-xs text-slate-500 hover:text-red-600 inline-flex items-center gap-1 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Clear Chat</span>
            </button>
          )}
        </div>

        {emergencyBanner && (
          <div className="px-4 pt-3">
            <EmergencyEscalationBanner guidance={emergencyBanner} compact />
          </div>
        )}

        <div
          ref={scrollRef}
          className="flex-1 overflow-y-auto px-5 py-4 space-y-4"
        >
          {messages.length === 0 ? (
            <div className="py-10 max-w-lg mx-auto text-center space-y-4">
              <MessageSquareHeart className="w-8 h-8 text-[#1D4ED8] dark:text-cyan-400 mx-auto" />
              <div className="space-y-1">
                <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                  Ask about symptoms, lab reports, sleep, or medications
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Metis Medical AI explains complex clinical terminology in
                  plain language and references only the records you explicitly
                  authorize on the right.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-left">
                {STARTER_MEDICAL_QUESTIONS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => handleSend(q)}
                    className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 hover:border-[#1D4ED8] text-xs text-slate-700 dark:text-slate-300 transition-colors cursor-pointer"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((m) => (
              <div
                key={m.id}
                className={`flex ${
                  m.role === "user" ? "justify-end" : "justify-start"
                }`}
              >
                <div
                  className={`max-w-[85%] rounded-xl px-4 py-3 text-sm leading-relaxed ${
                    m.role === "user"
                      ? "bg-[#1D4ED8] text-white"
                      : "bg-slate-50 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100"
                  }`}
                >
                  {m.role === "assistant" ? (
                    <div className="prose prose-sm dark:prose-invert max-w-none prose-p:my-1.5 prose-ul:my-1.5">
                      <ReactMarkdown remarkPlugins={[remarkGfm]}>
                        {m.content}
                      </ReactMarkdown>
                    </div>
                  ) : (
                    <p className="whitespace-pre-wrap">{m.content}</p>
                  )}
                </div>
              </div>
            ))
          )}
          {sending && streamingReply && (
            <div className="flex justify-start">
              <div className="max-w-[85%] rounded-xl px-4 py-3 text-sm leading-relaxed bg-slate-50 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100">
                <div className="prose prose-sm dark:prose-invert max-w-none prose-p:my-1.5 prose-ul:my-1.5">
                  <ReactMarkdown remarkPlugins={[remarkGfm]}>
                    {streamingReply}
                  </ReactMarkdown>
                </div>
              </div>
            </div>
          )}
          {sending && !streamingReply && (
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#1D4ED8]" />
              <span>Metis Health is reviewing your question...</span>
            </div>
          )}
        </div>

        {error && (
          <div className="mx-4 mb-2 rounded-lg border border-red-300 dark:border-red-500/30 bg-red-50 dark:bg-red-950/40 px-3 py-2 text-xs text-red-700 dark:text-red-300">
            {error}
          </div>
        )}

        <div className="p-3.5 border-t border-slate-200 dark:border-slate-800 flex items-end gap-2">
          <textarea
            rows={2}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                handleSend();
              }
            }}
            placeholder="Ask a medical question, explain a report term, or prepare questions for your doctor..."
            className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1220] p-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#1D4ED8] resize-none"
          />
          <button
            type="button"
            disabled={!input.trim() || sending}
            onClick={() => handleSend()}
            className="p-3 rounded-lg bg-[#1D4ED8] hover:bg-blue-700 text-white disabled:opacity-40 transition-colors cursor-pointer shrink-0"
            aria-label="Send medical question"
          >
            <Send className="w-4 h-4" />
          </button>
        </div>
      </section>

      {/* Document Authorization Sidebar */}
      <aside className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-4 space-y-3">
        <div className="flex items-center gap-2">
          <Lock className="w-4 h-4 text-[#1D4ED8] dark:text-cyan-400" />
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            AI Context Access
          </h3>
        </div>
        <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
          Choose exactly which saved medical documents Metis Medical AI may
          reference. General Metis chat never sees medical records.
        </p>

        <div className="border-t border-slate-100 dark:border-slate-800 pt-2.5 text-xs">
          <p className="font-medium text-slate-700 dark:text-slate-300">
            Health Profile:{" "}
            <span className="text-[#1D4ED8] dark:text-cyan-400">
              {profile?.shareHealthProfileWithAi ? "Shared" : "Hidden"}
            </span>
          </p>
        </div>

        <div className="space-y-2 border-t border-slate-100 dark:border-slate-800 pt-2.5">
          <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
            Health Records ({authorizedRecords.length}/{records.length} enabled)
          </p>
          {records.length === 0 ? (
            <p className="text-[11px] text-slate-500">
              No records uploaded yet. Analyze a lab report or add a record in
              Health Records.
            </p>
          ) : (
            <div className="space-y-1.5 max-h-72 overflow-y-auto">
              {records.map((rec) => (
                <label
                  key={rec.id}
                  className="flex items-start gap-2 p-2 rounded-lg border border-slate-200 dark:border-slate-800 text-xs cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/40"
                >
                  <input
                    type="checkbox"
                    checked={rec.allowAiAccess}
                    onChange={(e) =>
                      onToggleRecordAiAccess(rec.id, e.target.checked)
                    }
                    className="mt-0.5 accent-[#1D4ED8]"
                  />
                  <div className="min-w-0">
                    <p className="font-medium text-slate-800 dark:text-slate-200 truncate">
                      {rec.title}
                    </p>
                    <p className="text-[10px] text-slate-500 font-mono">
                      {rec.recordDate}
                    </p>
                  </div>
                </label>
              ))}
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 3. AI HEALTH RISK ASSESSMENT
// ---------------------------------------------------------------------------
export function HealthRiskAssessmentView({
  profile,
  onSaveAssessment,
}: {
  profile: MedicalProfile | null;
  onSaveAssessment: (
    item: Omit<MedicalAssessment, "id" | "ownerId" | "createdAt" | "updatedAt">
  ) => Promise<void>;
}) {
  const [age, setAge] = useState(profile?.age ? String(profile.age) : "");
  const [biologicalSex, setBiologicalSex] = useState(
    profile?.biologicalSex || ""
  );
  const [heightCm, setHeightCm] = useState(
    profile?.heightCm ? String(profile.heightCm) : ""
  );
  const [weightKg, setWeightKg] = useState(
    profile?.weightKg ? String(profile.weightKg) : ""
  );
  const [activityLevel, setActivityLevel] = useState(
    "Moderate (150 min/week walking or exercise)"
  );
  const [sleepHours, setSleepHours] = useState("7 hours / night");
  const [dietHabits, setDietHabits] = useState("Balanced home-cooked meals");
  const [smokingStatus, setSmokingStatus] = useState("Never smoked");
  const [alcoholUse, setAlcoholUse] = useState("None / Rarely");
  const [existingConditions, setExistingConditions] = useState(
    profile?.conditions?.join(", ") || ""
  );
  const [familyHistory, setFamilyHistory] = useState(
    profile?.familyHistory?.join(", ") || ""
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<HealthRiskAssessmentResult | null>(null);

  const handleAssess = async () => {
    if (loading) return;
    setLoading(true);
    setError(null);
    try {
      const res = await runHealthRiskAssessment({
        age: age ? Number(age) : undefined,
        biologicalSex: biologicalSex.trim(),
        heightCm: heightCm ? Number(heightCm) : undefined,
        weightKg: weightKg ? Number(weightKg) : undefined,
        activityLevel,
        sleepHours,
        dietHabits,
        smokingStatus,
        alcoholUse,
        existingConditions: existingConditions.trim(),
        familyHistory: familyHistory.trim(),
      });
      setResult(res);
      await onSaveAssessment({
        kind: "risk",
        title: `Preventive Health Assessment${res.bmi ? ` (BMI ${res.bmi})` : ""}`,
        summary: res.overallSummary,
        urgencyLevel: "routine",
        findings: res.potentialRiskFactors,
        nextSteps: [...res.preventiveSuggestions, ...res.routineScreenings],
        metadata: { bmi: res.bmi ?? 0, bmiCategory: res.bmiCategory },
        allowAiAccess: true,
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Health assessment failed."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-[410px_1fr] gap-6 items-start">
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-5 space-y-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
            Preventive Health Risk Assessment
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Optional lifestyle & preventive screening overview (not a validated
            clinical score)
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3 text-xs">
          <div className="space-y-1">
            <label className="text-slate-600 dark:text-slate-400 font-medium">
              Age (yrs)
            </label>
            <input
              type="number"
              value={age}
              onChange={(e) => setAge(e.target.value)}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1220] px-3 py-2 text-slate-900 dark:text-white"
            />
          </div>
          <div className="space-y-1">
            <label className="text-slate-600 dark:text-slate-400 font-medium">
              Sex
            </label>
            <input
              type="text"
              value={biologicalSex}
              onChange={(e) => setBiologicalSex(e.target.value)}
              placeholder="Optional"
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1220] px-3 py-2 text-slate-900 dark:text-white"
            />
          </div>
          <div className="space-y-1">
            <label className="text-slate-600 dark:text-slate-400 font-medium">
              Height (cm)
            </label>
            <input
              type="number"
              value={heightCm}
              onChange={(e) => setHeightCm(e.target.value)}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1220] px-3 py-2 text-slate-900 dark:text-white"
            />
          </div>
          <div className="space-y-1">
            <label className="text-slate-600 dark:text-slate-400 font-medium">
              Weight (kg)
            </label>
            <input
              type="number"
              value={weightKg}
              onChange={(e) => setWeightKg(e.target.value)}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1220] px-3 py-2 text-slate-900 dark:text-white"
            />
          </div>
        </div>

        <div className="space-y-3 text-xs">
          <div className="space-y-1">
            <label className="text-slate-600 dark:text-slate-400 font-medium">
              Physical Activity
            </label>
            <select
              value={activityLevel}
              onChange={(e) => setActivityLevel(e.target.value)}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1220] px-3 py-2 text-slate-900 dark:text-white"
            >
              <option>Sedentary (mostly desk / minimal exercise)</option>
              <option>Light (1–2 workouts or light daily walks)</option>
              <option>Moderate (150 min/week walking or exercise)</option>
              <option>Active (300+ min/week structured fitness)</option>
            </select>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div className="space-y-1">
              <label className="text-slate-600 dark:text-slate-400 font-medium">
                Sleep Pattern
              </label>
              <input
                type="text"
                value={sleepHours}
                onChange={(e) => setSleepHours(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1220] px-3 py-2 text-slate-900 dark:text-white"
              />
            </div>
            <div className="space-y-1">
              <label className="text-slate-600 dark:text-slate-400 font-medium">
                Smoking / Tobacco
              </label>
              <select
                value={smokingStatus}
                onChange={(e) => setSmokingStatus(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1220] px-2.5 py-2 text-slate-900 dark:text-white"
              >
                <option>Never smoked</option>
                <option>Former smoker</option>
                <option>Occasional</option>
                <option>Daily smoker / tobacco user</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div className="space-y-1">
              <label className="text-slate-600 dark:text-slate-400 font-medium">
                Alcohol Use
              </label>
              <select
                value={alcoholUse}
                onChange={(e) => setAlcoholUse(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1220] px-2.5 py-2 text-slate-900 dark:text-white"
              >
                <option>None / Rarely</option>
                <option>Occasional social</option>
                <option>Weekly</option>
                <option>Heavy / Daily</option>
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-slate-600 dark:text-slate-400 font-medium">
                Dietary Habits
              </label>
              <input
                type="text"
                value={dietHabits}
                onChange={(e) => setDietHabits(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1220] px-3 py-2 text-slate-900 dark:text-white"
              />
            </div>
          </div>
          <input
            type="text"
            value={existingConditions}
            onChange={(e) => setExistingConditions(e.target.value)}
            placeholder="Existing conditions (optional)"
            className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1220] px-3 py-2 text-slate-900 dark:text-white"
          />
          <input
            type="text"
            value={familyHistory}
            onChange={(e) => setFamilyHistory(e.target.value)}
            placeholder="Family medical history (e.g. diabetes, hypertension)"
            className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1220] px-3 py-2 text-slate-900 dark:text-white"
          />
        </div>

        {error && (
          <div className="rounded-lg border border-red-300 dark:border-red-500/30 bg-red-50 dark:bg-red-950/40 p-3 text-xs text-red-700 dark:text-red-300">
            {error}
          </div>
        )}

        <button
          type="button"
          onClick={handleAssess}
          disabled={loading}
          className="w-full py-2.5 px-4 rounded-lg bg-[#1D4ED8] hover:bg-blue-700 text-white text-sm font-semibold disabled:opacity-40 inline-flex items-center justify-center gap-2 cursor-pointer"
        >
          {loading ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Evaluating Lifestyle Factors...</span>
            </>
          ) : (
            <>
              <ShieldAlert className="w-4 h-4" />
              <span>Generate Health Assessment</span>
            </>
          )}
        </button>
      </section>

      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-6">
        {result ? (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
              <div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                  Preventive Wellness & Screening Summary
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Informational lifestyle review — not a validated clinical risk
                  prediction
                </p>
              </div>
              {result.bmi !== null && (
                <div className="text-right">
                  <p className="text-xs text-slate-500">Calculated BMI</p>
                  <p className="text-xl font-semibold font-mono tabular-nums text-[#1D4ED8] dark:text-cyan-400">
                    {result.bmi}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {result.bmiCategory}
                  </p>
                </div>
              )}
            </div>

            <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
              {result.overallSummary}
            </p>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-4 space-y-1.5">
                <h4 className="font-semibold text-slate-900 dark:text-white">
                  Lifestyle & Sleep Observations
                </h4>
                <ul className="list-disc pl-4 space-y-1 text-slate-700 dark:text-slate-300">
                  {[...result.lifestyleObservations, ...result.sleepAndActivityNotes].map(
                    (item, i) => (
                      <li key={i}>{item}</li>
                    )
                  )}
                </ul>
              </div>
              <div className="rounded-lg border border-amber-200 dark:border-amber-500/30 bg-amber-50/40 dark:bg-amber-950/20 p-4 space-y-1.5">
                <h4 className="font-semibold text-amber-900 dark:text-amber-300">
                  Potential Modifiable Risk Factors
                </h4>
                <ul className="list-disc pl-4 space-y-1 text-amber-950/90 dark:text-amber-200/90">
                  {result.potentialRiskFactors.map((r, i) => (
                    <li key={i}>{r}</li>
                  ))}
                </ul>
              </div>
              <div className="rounded-lg border border-blue-200 dark:border-blue-500/30 bg-blue-50/40 dark:bg-blue-950/20 p-4 space-y-1.5">
                <h4 className="font-semibold text-[#1D4ED8] dark:text-cyan-300">
                  Preventive Healthcare Suggestions
                </h4>
                <ul className="list-disc pl-4 space-y-1 text-slate-700 dark:text-slate-300">
                  {result.preventiveSuggestions.map((s, i) => (
                    <li key={i}>{s}</li>
                  ))}
                </ul>
              </div>
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-4 space-y-1.5">
                <h4 className="font-semibold text-slate-900 dark:text-white">
                  Routine Screenings to Discuss with a Physician
                </h4>
                <ul className="list-disc pl-4 space-y-1 text-slate-700 dark:text-slate-300">
                  {result.routineScreenings.map((sc, i) => (
                    <li key={i}>{sc}</li>
                  ))}
                </ul>
              </div>
            </div>

            <p className="text-[11px] text-slate-500 dark:text-slate-400 border-t border-slate-100 dark:border-slate-800 pt-3">
              {result.nonClinicalDisclaimer}
            </p>
          </div>
        ) : (
          <div className="py-10 text-center space-y-2">
            <ShieldAlert className="w-8 h-8 text-[#1D4ED8] dark:text-cyan-400 mx-auto" />
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">
              Preventive Lifestyle & Screening Overview
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              Enter optional metrics and habits on the left to calculate BMI,
              review modifiable risk factors, and view routine medical
              screenings worth discussing at your next checkup.
            </p>
          </div>
        )}
      </section>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 4. MEDICATION INFORMATION ASSISTANT
// ---------------------------------------------------------------------------
export function MedicationInfoView({
  profile,
  onSaveAssessment,
}: {
  profile: MedicalProfile | null;
  onSaveAssessment: (
    item: Omit<MedicalAssessment, "id" | "ownerId" | "createdAt" | "updatedAt">
  ) => Promise<void>;
}) {
  const [medName, setMedName] = useState("");
  const [prescriptionFile, setPrescriptionFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<MedicationInfoResult | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const handleLookup = async () => {
    if ((!medName.trim() && !prescriptionFile) || loading) return;
    setLoading(true);
    setError(null);
    try {
      const res = await lookupMedicationInfo({
        medicationName: medName.trim(),
        prescription: prescriptionFile,
        currentMedications: profile?.shareHealthProfileWithAi
          ? profile.medications?.join(", ")
          : "",
        allergies: profile?.shareHealthProfileWithAi
          ? profile.allergies?.join(", ")
          : "",
      });
      setResult(res);
      await onSaveAssessment({
        kind: "medication",
        title: `Medication Info: ${res.medicationName || medName}`,
        summary: `${res.genericName} (${res.drugCategory}). Uses: ${res.commonUses.join(", ")}.`,
        urgencyLevel: "routine",
        warningSigns: res.importantPrecautions,
        doctorQuestions: res.questionsForPharmacistOrDoctor,
        allowAiAccess: true,
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Medication lookup failed."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-[390px_1fr] gap-6 items-start">
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-5 space-y-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
            Medication Information Assistant
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Look up generic names, uses, precautions, and interactions — never
            alters prescribed dosages
          </p>
        </div>

        <div className="space-y-3 text-xs">
          <div className="space-y-1">
            <label className="font-medium text-slate-600 dark:text-slate-400">
              Medicine Brand or Generic Name
            </label>
            <input
              type="text"
              value={medName}
              onChange={(e) => setMedName(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleLookup()}
              placeholder="e.g. Metformin, Paracetamol, Amlodipine..."
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1220] px-3 py-2.5 text-sm text-slate-900 dark:text-white"
            />
          </div>

          <input
            ref={fileRef}
            type="file"
            accept="application/pdf,image/jpeg,image/jpg,image/png,image/webp"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) setPrescriptionFile(f);
              e.target.value = "";
            }}
            className="hidden"
          />

          {prescriptionFile ? (
            <div className="flex items-center justify-between p-2.5 rounded-lg border border-blue-200 dark:border-blue-500/30 bg-blue-50/40 dark:bg-blue-950/20">
              <span className="truncate font-medium text-slate-800 dark:text-slate-200">
                {prescriptionFile.name}
              </span>
              <button
                type="button"
                onClick={() => setPrescriptionFile(null)}
                className="p-1 text-slate-500 hover:text-red-600 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="w-full py-5 px-3 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 hover:border-[#1D4ED8] text-slate-600 dark:text-slate-400 flex flex-col items-center gap-1 cursor-pointer"
            >
              <Upload className="w-4 h-4 text-[#1D4ED8] dark:text-cyan-400" />
              <span>Or Upload Prescription (PDF, JPG, PNG)</span>
            </button>
          )}
        </div>

        {error && (
          <div className="rounded-lg border border-red-300 dark:border-red-500/30 bg-red-50 dark:bg-red-950/40 p-3 text-xs text-red-700 dark:text-red-300 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <button
          type="button"
          onClick={handleLookup}
          disabled={(!medName.trim() && !prescriptionFile) || loading}
          className="w-full py-2.5 px-4 rounded-lg bg-[#1D4ED8] hover:bg-blue-700 text-white text-sm font-semibold disabled:opacity-40 inline-flex items-center justify-center gap-2 cursor-pointer"
        >
          {loading ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Retrieving Drug Reference...</span>
            </>
          ) : (
            <>
              <Pill className="w-4 h-4" />
              <span>Lookup Medication Info</span>
            </>
          )}
        </button>
      </section>

      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-6">
        {result ? (
          <div className="space-y-5">
            <div className="border-b border-slate-100 dark:border-slate-800 pb-4">
              <p className="text-xs font-medium text-[#1D4ED8] dark:text-cyan-400">
                {result.drugCategory}
              </p>
              <h3 className="text-xl font-semibold text-slate-900 dark:text-white mt-0.5">
                {result.medicationName}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Generic Name:{" "}
                <span className="font-medium text-slate-800 dark:text-slate-200">
                  {result.genericName}
                </span>
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-4 space-y-1.5">
                <h4 className="font-semibold text-slate-900 dark:text-white">
                  Common Uses
                </h4>
                <ul className="list-disc pl-4 space-y-1 text-slate-700 dark:text-slate-300">
                  {result.commonUses.map((u, i) => (
                    <li key={i}>{u}</li>
                  ))}
                </ul>
              </div>
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-4 space-y-1.5">
                <h4 className="font-semibold text-slate-900 dark:text-white">
                  Common Side Effects
                </h4>
                <ul className="list-disc pl-4 space-y-1 text-slate-700 dark:text-slate-300">
                  {result.commonSideEffects.map((s, i) => (
                    <li key={i}>{s}</li>
                  ))}
                </ul>
              </div>
              <div className="rounded-lg border border-amber-200 dark:border-amber-500/30 bg-amber-50/40 dark:bg-amber-950/20 p-4 space-y-1.5">
                <h4 className="font-semibold text-amber-900 dark:text-amber-300">
                  Important Precautions
                </h4>
                <ul className="list-disc pl-4 space-y-1 text-amber-950/90 dark:text-amber-200/90">
                  {result.importantPrecautions.map((p, i) => (
                    <li key={i}>{p}</li>
                  ))}
                </ul>
              </div>
              <div className="rounded-lg border border-blue-200 dark:border-blue-500/30 bg-blue-50/40 dark:bg-blue-950/20 p-4 space-y-1.5">
                <h4 className="font-semibold text-[#1D4ED8] dark:text-cyan-300">
                  Known Interactions
                </h4>
                <ul className="list-disc pl-4 space-y-1 text-slate-700 dark:text-slate-300">
                  {result.knownInteractions.map((k, i) => (
                    <li key={i}>{k}</li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="text-xs space-y-2 border-t border-slate-100 dark:border-slate-800 pt-3">
              <p className="text-slate-700 dark:text-slate-300">
                <span className="font-semibold text-slate-900 dark:text-white">
                  Storage Instructions:
                </span>{" "}
                {result.storageInstructions}
              </p>
              <div>
                <p className="font-semibold text-slate-900 dark:text-white mb-1">
                  Questions to Ask Your Pharmacist or Doctor:
                </p>
                <ul className="list-disc pl-4 space-y-1 text-slate-700 dark:text-slate-300">
                  {result.questionsForPharmacistOrDoctor.map((q, i) => (
                    <li key={i}>{q}</li>
                  ))}
                </ul>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 pt-1">
                {result.generalInfoNotice} Never start, stop, or adjust a
                prescribed dosage without consulting your prescribing physician
                or pharmacist.
              </p>
            </div>
          </div>
        ) : (
          <div className="py-10 text-center space-y-2">
            <Pill className="w-8 h-8 text-[#1D4ED8] dark:text-cyan-400 mx-auto" />
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">
              Reliable General Medication Reference
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              Search any medicine or upload a clear prescription image to review
              its generic class, common uses, precautions, interactions, and
              storage details.
            </p>
          </div>
        )}
      </section>
    </div>
  );
}
