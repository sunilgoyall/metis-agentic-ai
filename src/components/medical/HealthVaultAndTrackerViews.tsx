import {
  Activity,
  Calendar,
  Check,
  ClipboardList,
  Download,
  FileHeart,
  Loader2,
  Lock,
  LogOut,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
} from "lucide-react";
import { useMemo, useRef, useState } from "react";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  analyzeMedicalReportDocument,
  generateConsultationPrep,
} from "../../lib/medicalApi";
import {
  downloadConsultationPrepPdf,
  exportPersonalHealthRecordsJson,
} from "../../lib/medicalPdf";
import { saveOrDownloadBlob } from "../../lib/nativeBridge";
import type {
  ConsultationPrepResult,
  HealthRecord,
  HealthRecordCategory,
  HealthVitalEntry,
  MedicalAppointment,
  MedicalAssessment,
  MedicalProfile,
} from "../../types/medical";
import { EmergencyEscalationBanner } from "./MedicalIcon";

// ---------------------------------------------------------------------------
// 1. PERSONAL HEALTH RECORDS VAULT
// ---------------------------------------------------------------------------
const RECORD_CATEGORIES: Array<{ value: HealthRecordCategory; label: string }> = [
  { value: "lab_report", label: "Lab Report" },
  { value: "prescription", label: "Prescription" },
  { value: "imaging", label: "Imaging / Scan" },
  { value: "consultation_note", label: "Doctor Note" },
  { value: "assessment", label: "Assessment" },
  { value: "vaccination", label: "Vaccination" },
  { value: "other", label: "Other" },
];

export function HealthRecordsView({
  profile,
  records,
  onCreateRecord,
  onToggleAiAccess,
  onDeleteRecord,
}: {
  profile: MedicalProfile | null;
  records: HealthRecord[];
  onCreateRecord: (
    rec: Omit<HealthRecord, "id" | "ownerId" | "createdAt" | "updatedAt">
  ) => Promise<void>;
  onToggleAiAccess: (id: string, allow: boolean) => Promise<void>;
  onDeleteRecord: (id: string) => Promise<void>;
}) {
  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  const [showAdd, setShowAdd] = useState(false);
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<HealthRecordCategory>("lab_report");
  const [recordDate, setRecordDate] = useState(
    new Date().toISOString().slice(0, 10)
  );
  const [summary, setSummary] = useState("");
  const [notes, setNotes] = useState("");
  const [allowAiAccess, setAllowAiAccess] = useState(true);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return records.filter((r) => {
      if (categoryFilter !== "all" && r.category !== categoryFilter)
        return false;
      if (dateFrom && r.recordDate < dateFrom) return false;
      if (dateTo && r.recordDate > dateTo) return false;
      if (
        q &&
        !r.title.toLowerCase().includes(q) &&
        !r.summary.toLowerCase().includes(q) &&
        !(r.notes || "").toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [records, searchQuery, categoryFilter, dateFrom, dateTo]);

  const handleSave = async () => {
    if ((!title.trim() && !selectedFile) || saving) return;
    setSaving(true);
    setError(null);
    try {
      let finalSummary = summary.trim();
      let extractedMetrics: HealthRecord["extractedMetrics"] = [];
      let autoTitle = title.trim();

      if (selectedFile && !finalSummary) {
        const analyzed = await analyzeMedicalReportDocument({
          document: selectedFile,
          reportCategory: category.replace(/_/g, " "),
        });
        finalSummary = analyzed.plainLanguageSummary;
        extractedMetrics = analyzed.metrics;
        if (!autoTitle) autoTitle = analyzed.documentType || selectedFile.name;
      }

      await onCreateRecord({
        title: autoTitle || selectedFile?.name || "Health Record",
        category,
        recordDate: recordDate || new Date().toISOString().slice(0, 10),
        fileName: selectedFile?.name || "",
        mimeType: selectedFile?.type || "",
        summary: finalSummary || "Personal medical note recorded by user.",
        extractedMetrics,
        notes: notes.trim(),
        allowAiAccess,
      });

      setTitle("");
      setSummary("");
      setNotes("");
      setSelectedFile(null);
      setShowAdd(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save record.");
    } finally {
      setSaving(false);
    }
  };

  const downloadSingleRecord = (rec: HealthRecord) => {
    const content = [
      "METIS HEALTH — PERSONAL HEALTH RECORD",
      `Title: ${rec.title}`,
      `Category: ${rec.category}`,
      `Date: ${rec.recordDate}`,
      rec.fileName ? `Source File: ${rec.fileName}` : "",
      `\nSummary:\n${rec.summary}`,
      rec.notes ? `\nNotes:\n${rec.notes}` : "",
      rec.extractedMetrics?.length
        ? `\nExtracted Metrics:\n${rec.extractedMetrics.map((m) => `- ${m.testName}: ${m.measuredValue} ${m.unit} (Ref: ${m.referenceRange}) [${m.status}]`).join("\n")}`
        : "",
    ]
      .filter(Boolean)
      .join("\n");
    const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
    void saveOrDownloadBlob(
      blob,
      `health-record-${rec.recordDate}-${rec.id.slice(0, 6)}.txt`,
      "text/plain"
    );
  };

  return (
    <div className="space-y-5">
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <FileHeart className="w-5 h-5 text-[#1D4ED8] dark:text-cyan-400" />
              <span>Personal Health Records</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Private Firestore vault · Control per-record Medical AI access
              (never shared with general Metis chat)
            </p>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() =>
                exportPersonalHealthRecordsJson({
                  profile,
                  records,
                  exportedAt: new Date().toISOString(),
                })
              }
              disabled={records.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export All</span>
            </button>
            <button
              type="button"
              onClick={() => setShowAdd((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#1D4ED8] hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{showAdd ? "Close Form" : "Add / Upload Record"}</span>
            </button>
          </div>
        </div>

        {showAdd && (
          <div className="rounded-xl border border-blue-200 dark:border-blue-500/30 bg-blue-50/30 dark:bg-blue-950/20 p-4 space-y-3 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Record title (e.g. Annual CBC Report)"
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1220] px-3 py-2 text-slate-900 dark:text-white"
              />
              <select
                value={category}
                onChange={(e) =>
                  setCategory(e.target.value as HealthRecordCategory)
                }
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1220] px-3 py-2 text-slate-900 dark:text-white"
              >
                {RECORD_CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
              <input
                type="date"
                value={recordDate}
                onChange={(e) => setRecordDate(e.target.value)}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1220] px-3 py-2 text-slate-900 dark:text-white"
              />
            </div>

            <input
              ref={fileRef}
              type="file"
              accept="application/pdf,image/jpeg,image/png,image/webp,text/plain"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) setSelectedFile(f);
                e.target.value = "";
              }}
              className="hidden"
            />
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-dashed border-slate-300 dark:border-slate-600 bg-white dark:bg-[#0B1220] text-slate-700 dark:text-slate-300 hover:border-[#1D4ED8] cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>
                  {selectedFile
                    ? selectedFile.name
                    : "Attach PDF / Image for Auto-Extraction (Optional)"}
                </span>
              </button>
              <label className="inline-flex items-center gap-2 text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={allowAiAccess}
                  onChange={(e) => setAllowAiAccess(e.target.checked)}
                  className="accent-[#1D4ED8]"
                />
                <span>Allow Metis Medical AI to reference this record</span>
              </label>
            </div>

            <textarea
              rows={2}
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="Summary (leave blank if attaching a PDF/image to auto-extract summary)"
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1220] p-2.5 text-slate-900 dark:text-white"
            />
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Doctor notes or personal reminders (optional)"
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1220] px-3 py-2 text-slate-900 dark:text-white"
            />

            {error && <p className="text-red-600 dark:text-red-400">{error}</p>}

            <div className="flex justify-end">
              <button
                type="button"
                disabled={saving || (!title.trim() && !selectedFile)}
                onClick={handleSave}
                className="px-4 py-2 rounded-lg bg-[#1D4ED8] hover:bg-blue-700 text-white font-semibold disabled:opacity-40 inline-flex items-center gap-2 cursor-pointer"
              >
                {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{saving ? "Processing & Saving..." : "Save Record"}</span>
              </button>
            </div>
          </div>
        )}

        {/* Search & Date Filters */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search records..."
              className="w-full pl-8 pr-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1220] text-slate-900 dark:text-white"
            />
          </div>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1220] px-3 py-2 text-slate-900 dark:text-white"
          >
            <option value="all">All Categories</option>
            {RECORD_CATEGORIES.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            aria-label="Filter from date"
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1220] px-3 py-2 text-slate-900 dark:text-white"
          />
          <input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            aria-label="Filter to date"
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1220] px-3 py-2 text-slate-900 dark:text-white"
          />
        </div>
      </section>

      {/* Records List */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] divide-y divide-slate-100 dark:divide-slate-800">
        {filtered.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
            No matching health records found. Upload a report or click &ldquo;Add
            / Upload Record&rdquo; above.
          </div>
        ) : (
          filtered.map((rec) => (
            <div key={rec.id} className="p-4 sm:p-5 space-y-2">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    {rec.title}
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums mt-0.5">
                    {rec.recordDate} · {rec.category.replace(/_/g, " ")}
                    {rec.fileName ? ` · ${rec.fileName}` : ""}
                  </p>
                </div>
                <div className="flex items-center gap-3 shrink-0 text-xs">
                  <label className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={rec.allowAiAccess}
                      onChange={(e) =>
                        onToggleAiAccess(rec.id, e.target.checked)
                      }
                      className="accent-[#1D4ED8]"
                    />
                    <span>Medical AI Access</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => downloadSingleRecord(rec)}
                    className="p-1.5 rounded-lg text-slate-500 hover:text-[#1D4ED8] cursor-pointer"
                    title="Download record"
                  >
                    <Download className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteRecord(rec.id)}
                    className="p-1.5 rounded-lg text-slate-500 hover:text-red-600 cursor-pointer"
                    title="Delete record"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
              <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                {rec.summary}
              </p>
              {rec.notes && (
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Note: {rec.notes}
                </p>
              )}
            </div>
          ))
        )}
      </section>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 2. HEALTH MONITORING & TRACKING (Recharts Interactive Graphs)
// ---------------------------------------------------------------------------
export function HealthTrackerView({
  vitals,
  onAddVital,
  onDeleteVital,
}: {
  vitals: HealthVitalEntry[];
  onAddVital: (
    v: Omit<HealthVitalEntry, "id" | "ownerId" | "createdAt" | "updatedAt">
  ) => Promise<void>;
  onDeleteVital: (id: string) => Promise<void>;
}) {
  const [recordedDate, setRecordedDate] = useState(
    new Date().toISOString().slice(0, 10)
  );
  const [weightKg, setWeightKg] = useState("");
  const [systolicBp, setSystolicBp] = useState("");
  const [diastolicBp, setDiastolicBp] = useState("");
  const [bloodGlucoseMgDl, setBloodGlucoseMgDl] = useState("");
  const [heartRateBpm, setHeartRateBpm] = useState("");
  const [sleepHours, setSleepHours] = useState("");
  const [waterLiters, setWaterLiters] = useState("");
  const [activityMinutes, setActivityMinutes] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  const handleLog = async () => {
    if (saving) return;
    if (
      !weightKg &&
      !systolicBp &&
      !diastolicBp &&
      !bloodGlucoseMgDl &&
      !heartRateBpm &&
      !sleepHours &&
      !waterLiters &&
      !activityMinutes
    ) {
      return;
    }
    setSaving(true);
    try {
      await onAddVital({
        recordedDate,
        weightKg: weightKg ? Number(weightKg) : undefined,
        systolicBp: systolicBp ? Number(systolicBp) : undefined,
        diastolicBp: diastolicBp ? Number(diastolicBp) : undefined,
        bloodGlucoseMgDl: bloodGlucoseMgDl
          ? Number(bloodGlucoseMgDl)
          : undefined,
        heartRateBpm: heartRateBpm ? Number(heartRateBpm) : undefined,
        sleepHours: sleepHours ? Number(sleepHours) : undefined,
        waterLiters: waterLiters ? Number(waterLiters) : undefined,
        activityMinutes: activityMinutes ? Number(activityMinutes) : undefined,
        notes: notes.trim(),
      });
      setWeightKg("");
      setSystolicBp("");
      setDiastolicBp("");
      setBloodGlucoseMgDl("");
      setHeartRateBpm("");
      setSleepHours("");
      setWaterLiters("");
      setActivityMinutes("");
      setNotes("");
    } finally {
      setSaving(false);
    }
  };

  const latest = vitals[0] || null;
  const urgentReadingWarning = useMemo(() => {
    if (!latest) return null;
    if (
      (latest.systolicBp && latest.systolicBp >= 180) ||
      (latest.diastolicBp && latest.diastolicBp >= 120)
    ) {
      return `Your latest logged blood pressure (${latest.systolicBp}/${latest.diastolicBp} mmHg) is in a potentially hypertensive crisis range. Rest for 5 minutes and re-measure; if it stays >= 180/120 or you have chest pain, shortness of breath, headache, or vision changes, call 112 (India) or seek emergency care immediately.`;
    }
    if (latest.bloodGlucoseMgDl && latest.bloodGlucoseMgDl < 54) {
      return `Your latest logged blood glucose (${latest.bloodGlucoseMgDl} mg/dL) is critically low. Follow urgent hypoglycemia guidance and seek immediate emergency care (call 112) if experiencing confusion, weakness, or fainting.`;
    }
    if (latest.bloodGlucoseMgDl && latest.bloodGlucoseMgDl >= 300) {
      return `Your latest logged blood glucose (${latest.bloodGlucoseMgDl} mg/dL) is markedly elevated. Seek prompt medical attention — and emergency care (call 112) if accompanied by nausea, vomiting, rapid breathing, or confusion.`;
    }
    return null;
  }, [latest]);

  const chartSeries = useMemo(() => {
    return [...vitals]
      .reverse()
      .slice(-20)
      .map((v) => ({
        date: v.recordedDate.slice(5),
        systolic: v.systolicBp ?? null,
        diastolic: v.diastolicBp ?? null,
        glucose: v.bloodGlucoseMgDl ?? null,
        heartRate: v.heartRateBpm ?? null,
        weight: v.weightKg ?? null,
        sleep: v.sleepHours ?? null,
        activity: v.activityMinutes ?? null,
      }));
  }, [vitals]);

  return (
    <div className="space-y-6">
      {urgentReadingWarning && (
        <EmergencyEscalationBanner guidance={urgentReadingWarning} />
      )}

      <div className="grid grid-cols-1 xl:grid-cols-[380px_1fr] gap-6 items-start">
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-5 space-y-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <Activity className="w-5 h-5 text-[#1D4ED8] dark:text-cyan-400" />
              <span>Log Health Vitals</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              All fields optional · Never infer a diagnosis from a single
              isolated reading
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="col-span-2 space-y-1">
              <label className="text-slate-600 dark:text-slate-400 font-medium">
                Date
              </label>
              <input
                type="date"
                value={recordedDate}
                onChange={(e) => setRecordedDate(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1220] px-3 py-2 text-slate-900 dark:text-white"
              />
            </div>
            <div className="space-y-1">
              <label className="text-slate-600 dark:text-slate-400 font-medium">
                Systolic BP (mmHg)
              </label>
              <input
                type="number"
                value={systolicBp}
                onChange={(e) => setSystolicBp(e.target.value)}
                placeholder="120"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1220] px-3 py-2 text-slate-900 dark:text-white"
              />
            </div>
            <div className="space-y-1">
              <label className="text-slate-600 dark:text-slate-400 font-medium">
                Diastolic BP (mmHg)
              </label>
              <input
                type="number"
                value={diastolicBp}
                onChange={(e) => setDiastolicBp(e.target.value)}
                placeholder="80"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1220] px-3 py-2 text-slate-900 dark:text-white"
              />
            </div>
            <div className="space-y-1">
              <label className="text-slate-600 dark:text-slate-400 font-medium">
                Blood Glucose (mg/dL)
              </label>
              <input
                type="number"
                value={bloodGlucoseMgDl}
                onChange={(e) => setBloodGlucoseMgDl(e.target.value)}
                placeholder="95"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1220] px-3 py-2 text-slate-900 dark:text-white"
              />
            </div>
            <div className="space-y-1">
              <label className="text-slate-600 dark:text-slate-400 font-medium">
                Heart Rate (bpm)
              </label>
              <input
                type="number"
                value={heartRateBpm}
                onChange={(e) => setHeartRateBpm(e.target.value)}
                placeholder="72"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1220] px-3 py-2 text-slate-900 dark:text-white"
              />
            </div>
            <div className="space-y-1">
              <label className="text-slate-600 dark:text-slate-400 font-medium">
                Weight (kg)
              </label>
              <input
                type="number"
                step="0.1"
                value={weightKg}
                onChange={(e) => setWeightKg(e.target.value)}
                placeholder="70.5"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1220] px-3 py-2 text-slate-900 dark:text-white"
              />
            </div>
            <div className="space-y-1">
              <label className="text-slate-600 dark:text-slate-400 font-medium">
                Sleep (hrs)
              </label>
              <input
                type="number"
                step="0.5"
                value={sleepHours}
                onChange={(e) => setSleepHours(e.target.value)}
                placeholder="7.5"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1220] px-3 py-2 text-slate-900 dark:text-white"
              />
            </div>
            <div className="space-y-1">
              <label className="text-slate-600 dark:text-slate-400 font-medium">
                Water (liters)
              </label>
              <input
                type="number"
                step="0.2"
                value={waterLiters}
                onChange={(e) => setWaterLiters(e.target.value)}
                placeholder="2.5"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1220] px-3 py-2 text-slate-900 dark:text-white"
              />
            </div>
            <div className="space-y-1">
              <label className="text-slate-600 dark:text-slate-400 font-medium">
                Activity (min)
              </label>
              <input
                type="number"
                value={activityMinutes}
                onChange={(e) => setActivityMinutes(e.target.value)}
                placeholder="35"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1220] px-3 py-2 text-slate-900 dark:text-white"
              />
            </div>
            <div className="col-span-2 space-y-1">
              <label className="text-slate-600 dark:text-slate-400 font-medium">
                Notes (optional)
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Fasting reading, post-walk, morning check..."
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1220] px-3 py-2 text-slate-900 dark:text-white"
              />
            </div>
          </div>

          <button
            type="button"
            disabled={saving}
            onClick={handleLog}
            className="w-full py-2.5 px-4 rounded-lg bg-[#1D4ED8] hover:bg-blue-700 text-white text-sm font-semibold disabled:opacity-40 inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            {saving ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Plus className="w-4 h-4" />
            )}
            <span>Save Vital Entry</span>
          </button>
        </section>

        <section className="space-y-5">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-5 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Cardiovascular & Glucose Trends
            </h3>
            {chartSeries.length > 0 ? (
              <div className="h-60 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chartSeries}>
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke="rgba(148,163,184,0.2)"
                    />
                    <XAxis
                      dataKey="date"
                      tick={{ fontSize: 11, fill: "#64748B" }}
                    />
                    <YAxis tick={{ fontSize: 11, fill: "#64748B" }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#0F172A",
                        border: "1px solid #334155",
                        borderRadius: "8px",
                        fontSize: "12px",
                        color: "#F8FAFC",
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: "11px" }} />
                    <Line
                      type="monotone"
                      dataKey="systolic"
                      name="Systolic BP"
                      stroke="#1D4ED8"
                      strokeWidth={2}
                      connectNulls
                    />
                    <Line
                      type="monotone"
                      dataKey="diastolic"
                      name="Diastolic BP"
                      stroke="#06B6D4"
                      strokeWidth={2}
                      connectNulls
                    />
                    <Line
                      type="monotone"
                      dataKey="glucose"
                      name="Glucose (mg/dL)"
                      stroke="#F59E0B"
                      strokeWidth={2}
                      connectNulls
                    />
                    <Line
                      type="monotone"
                      dataKey="heartRate"
                      name="Heart Rate (bpm)"
                      stroke="#10B981"
                      strokeWidth={1.8}
                      connectNulls
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <p className="text-xs text-slate-500 py-8 text-center">
                Log measurements on the left to plot historical blood pressure,
                glucose, and heart rate trends.
              </p>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-5 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Measurement History ({vitals.length})
            </h3>
            {vitals.length === 0 ? (
              <p className="text-xs text-slate-500">
                No entries recorded yet.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                      <th className="py-2 pr-3">Date</th>
                      <th className="py-2 px-2 text-right">BP</th>
                      <th className="py-2 px-2 text-right">Glucose</th>
                      <th className="py-2 px-2 text-right">HR</th>
                      <th className="py-2 px-2 text-right">Weight</th>
                      <th className="py-2 px-2 text-right">Sleep</th>
                      <th className="py-2 px-2 text-right">Water</th>
                      <th className="py-2 pl-2"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono tabular-nums">
                    {vitals.slice(0, 15).map((v) => (
                      <tr key={v.id}>
                        <td className="py-2 pr-3 text-slate-800 dark:text-slate-200">
                          {v.recordedDate}
                        </td>
                        <td className="py-2 px-2 text-right text-slate-700 dark:text-slate-300">
                          {v.systolicBp || v.diastolicBp
                            ? `${v.systolicBp ?? "-"}/${v.diastolicBp ?? "-"}`
                            : "—"}
                        </td>
                        <td className="py-2 px-2 text-right text-slate-700 dark:text-slate-300">
                          {v.bloodGlucoseMgDl ?? "—"}
                        </td>
                        <td className="py-2 px-2 text-right text-slate-700 dark:text-slate-300">
                          {v.heartRateBpm ?? "—"}
                        </td>
                        <td className="py-2 px-2 text-right text-slate-700 dark:text-slate-300">
                          {v.weightKg ?? "—"}
                        </td>
                        <td className="py-2 px-2 text-right text-slate-700 dark:text-slate-300">
                          {v.sleepHours ?? "—"}
                        </td>
                        <td className="py-2 px-2 text-right text-slate-700 dark:text-slate-300">
                          {v.waterLiters ?? "—"}
                        </td>
                        <td className="py-2 pl-2 text-right">
                          <button
                            type="button"
                            onClick={() => onDeleteVital(v.id)}
                            className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                            aria-label="Delete vital entry"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 3. DOCTOR CONSULTATION PREPARATION
// ---------------------------------------------------------------------------
export function ConsultationPrepView({
  profile,
  assessments,
  records,
  appointments,
  onDeleteAppointment,
}: {
  profile: MedicalProfile | null;
  assessments: MedicalAssessment[];
  records: HealthRecord[];
  appointments: MedicalAppointment[];
  onDeleteAppointment: (id: string) => Promise<void>;
}) {
  const [specialty, setSpecialty] = useState("General Physician");
  const [appointmentReason, setAppointmentReason] = useState("");
  const [symptoms, setSymptoms] = useState("");
  const [timelineNotes, setTimelineNotes] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [prep, setPrep] = useState<ConsultationPrepResult | null>(null);

  const handleGenerate = async () => {
    if (loading) return;
    setLoading(true);
    setError(null);
    try {
      const profileSummary = profile
        ? [
            profile.age ? `Age: ${profile.age}` : "",
            profile.biologicalSex ? `Sex: ${profile.biologicalSex}` : "",
            profile.conditions?.length
              ? `Conditions: ${profile.conditions.join(", ")}`
              : "",
            profile.allergies?.length
              ? `Allergies: ${profile.allergies.join(", ")}`
              : "",
            profile.medications?.length
              ? `Current Medications: ${profile.medications.join(", ")}`
              : "",
          ]
            .filter(Boolean)
            .join("\n")
        : "";

      const res = await generateConsultationPrep({
        specialty,
        appointmentReason: appointmentReason.trim(),
        symptoms: symptoms.trim(),
        timelineNotes: timelineNotes.trim(),
        profileSummary,
        recentAssessments: assessments.slice(0, 4).map((a) => ({
          title: a.title,
          summary: a.summary,
        })),
        authorizedRecords: records
          .filter((r) => r.allowAiAccess)
          .slice(0, 4)
          .map((r) => ({
            title: r.title,
            recordDate: r.recordDate,
            summary: r.summary,
          })),
      });
      setPrep(res);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not prepare consultation summary."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-[400px_1fr] gap-6 items-start">
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-5 space-y-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <ClipboardList className="w-5 h-5 text-[#1D4ED8] dark:text-cyan-400" />
            <span>Doctor Consultation Prep</span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Organize symptoms, timeline, reports, and focused doctor questions
            into a concise visit pack
          </p>
        </div>

        <div className="space-y-3 text-xs">
          <div className="space-y-1">
            <label className="font-medium text-slate-600 dark:text-slate-400">
              Doctor Specialty
            </label>
            <input
              type="text"
              value={specialty}
              onChange={(e) => setSpecialty(e.target.value)}
              placeholder="e.g. General Physician, Dermatologist, Cardiologist"
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1220] px-3 py-2 text-slate-900 dark:text-white"
            />
          </div>
          <div className="space-y-1">
            <label className="font-medium text-slate-600 dark:text-slate-400">
              Main Reason for Appointment
            </label>
            <input
              type="text"
              value={appointmentReason}
              onChange={(e) => setAppointmentReason(e.target.value)}
              placeholder="e.g. Persistent headaches and borderline thyroid lab result"
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1220] px-3 py-2 text-slate-900 dark:text-white"
            />
          </div>
          <div className="space-y-1">
            <label className="font-medium text-slate-600 dark:text-slate-400">
              Symptoms to Discuss
            </label>
            <textarea
              rows={3}
              value={symptoms}
              onChange={(e) => setSymptoms(e.target.value)}
              placeholder="List main symptoms, triggers, severity..."
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1220] p-2.5 text-slate-900 dark:text-white"
            />
          </div>
          <div className="space-y-1">
            <label className="font-medium text-slate-600 dark:text-slate-400">
              Chronological Notes (Optional)
            </label>
            <textarea
              rows={2}
              value={timelineNotes}
              onChange={(e) => setTimelineNotes(e.target.value)}
              placeholder="e.g. Week 1 mild fatigue, Week 2 lab test done, Week 3 morning dizziness..."
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1220] p-2.5 text-slate-900 dark:text-white"
            />
          </div>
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
              <span>Building Visit Summary...</span>
            </>
          ) : (
            <span>Build Consultation Pack</span>
          )}
        </button>

        {appointments.length > 0 && (
          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
            <p className="text-xs font-semibold text-slate-600 dark:text-slate-400 flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5" />
              <span>Tracked Appointments ({appointments.length})</span>
            </p>
            <div className="space-y-1.5">
              {appointments.slice(0, 5).map((a) => (
                <div
                  key={a.id}
                  className="flex items-center justify-between gap-2 text-xs p-2 rounded-lg border border-slate-200 dark:border-slate-800"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setSpecialty(a.specialty);
                      setAppointmentReason(a.reason || "");
                    }}
                    className="text-left min-w-0 flex-1 cursor-pointer"
                  >
                    <p className="font-medium text-slate-900 dark:text-white truncate">
                      {a.doctorName} · {a.specialty}
                    </p>
                    <p className="text-[11px] text-slate-500 font-mono">
                      {a.appointmentDate} · {a.status}
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteAppointment(a.id)}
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

      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-6">
        {prep ? (
          <div className="space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
              <div>
                <p className="text-xs font-medium text-[#1D4ED8] dark:text-cyan-400">
                  Doctor Consultation Preparation Guide
                </p>
                <h3 className="text-lg font-semibold text-slate-900 dark:text-white mt-0.5">
                  {prep.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => downloadConsultationPrepPdf(prep, profile)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1D4ED8] hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download PDF Summary</span>
              </button>
            </div>

            <div className="space-y-2 text-xs">
              <h4 className="font-semibold text-slate-900 dark:text-white">
                Symptom Summary
              </h4>
              <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                {prep.symptomSummary}
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-4 space-y-1.5">
                <h4 className="font-semibold text-slate-900 dark:text-white">
                  Chronological Symptom Timeline
                </h4>
                <ul className="list-disc pl-4 space-y-1 text-slate-700 dark:text-slate-300">
                  {prep.chronologicalTimeline.map((t, i) => (
                    <li key={i}>{t}</li>
                  ))}
                </ul>
              </div>
              <div className="rounded-lg border border-blue-200 dark:border-blue-500/30 bg-blue-50/40 dark:bg-blue-950/20 p-4 space-y-1.5">
                <h4 className="font-semibold text-[#1D4ED8] dark:text-cyan-300">
                  Priority Questions for Your Doctor
                </h4>
                <ul className="list-disc pl-4 space-y-1 text-slate-700 dark:text-slate-300">
                  {prep.questionsForDoctor.map((q, i) => (
                    <li key={i}>{q}</li>
                  ))}
                </ul>
              </div>
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-4 space-y-1.5">
                <h4 className="font-semibold text-slate-900 dark:text-white">
                  Relevant Report Highlights & Items to Bring
                </h4>
                <ul className="list-disc pl-4 space-y-1 text-slate-700 dark:text-slate-300">
                  {[...prep.reportHighlights, ...prep.itemsToBring].map(
                    (h, i) => (
                      <li key={i}>{h}</li>
                    )
                  )}
                </ul>
              </div>
              <div className="rounded-lg border border-amber-200 dark:border-amber-500/30 bg-amber-50/40 dark:bg-amber-950/20 p-4 space-y-1.5">
                <h4 className="font-semibold text-amber-900 dark:text-amber-300">
                  Urgent Symptoms to Mention Immediately
                </h4>
                <ul className="list-disc pl-4 space-y-1 text-amber-950/90 dark:text-amber-200/90">
                  {prep.redFlagsToMentionImmediately.map((r, i) => (
                    <li key={i}>{r}</li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        ) : (
          <div className="py-10 text-center space-y-2">
            <ClipboardList className="w-8 h-8 text-[#1D4ED8] dark:text-cyan-400 mx-auto" />
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">
              Make Every Doctor Appointment More Effective
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              Metis synthesizes your symptoms, saved assessments, authorized lab
              reports, and medical history into a crisp 1-page consultation
              brief you can print or download as PDF.
            </p>
          </div>
        )}
      </section>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 4. MEDICAL SETTINGS, CONSENT & PERSONAL HEALTH PROFILE
// ---------------------------------------------------------------------------
export function MedicalSettingsView({
  userEmail,
  profile,
  onSaveProfile,
  onSignOut,
  onDeleteAllData,
}: {
  userEmail: string;
  profile: MedicalProfile | null;
  onSaveProfile: (updates: Partial<MedicalProfile>) => Promise<void>;
  onSignOut: () => Promise<void>;
  onDeleteAllData: () => Promise<void>;
}) {
  const [displayName, setDisplayName] = useState(profile?.displayName || "");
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
  const [bloodGroup, setBloodGroup] = useState(profile?.bloodGroup || "");
  const [conditions, setConditions] = useState(
    profile?.conditions?.join(", ") || ""
  );
  const [allergies, setAllergies] = useState(
    profile?.allergies?.join(", ") || ""
  );
  const [medications, setMedications] = useState(
    profile?.medications?.join(", ") || ""
  );
  const [surgeries, setSurgeries] = useState(
    profile?.surgeries?.join(", ") || ""
  );
  const [familyHistory, setFamilyHistory] = useState(
    profile?.familyHistory?.join(", ") || ""
  );
  const [emergencyContact, setEmergencyContact] = useState(
    profile?.emergencyContact || ""
  );
  const [emergencyRegion, setEmergencyRegion] = useState(
    profile?.emergencyRegion || "India (112)"
  );
  const [shareHealthProfileWithAi, setShareHealthProfileWithAi] = useState(
    profile?.shareHealthProfileWithAi ?? true
  );
  const [saving, setSaving] = useState(false);
  const [savedOk, setSavedOk] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const splitCsv = (val: string) =>
    val
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

  const handleSave = async () => {
    setSaving(true);
    setSavedOk(false);
    try {
      await onSaveProfile({
        displayName: displayName.trim(),
        age: age ? Number(age) : undefined,
        biologicalSex: biologicalSex.trim(),
        heightCm: heightCm ? Number(heightCm) : undefined,
        weightKg: weightKg ? Number(weightKg) : undefined,
        bloodGroup: bloodGroup.trim(),
        conditions: splitCsv(conditions),
        allergies: splitCsv(allergies),
        medications: splitCsv(medications),
        surgeries: splitCsv(surgeries),
        familyHistory: splitCsv(familyHistory),
        emergencyContact: emergencyContact.trim(),
        emergencyRegion,
        shareHealthProfileWithAi,
        consentAccepted: true,
      });
      setSavedOk(true);
      setTimeout(() => setSavedOk(false), 2500);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteEverything = async () => {
    setDeleting(true);
    try {
      await onDeleteAllData();
      setConfirmDelete(false);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="max-w-4xl space-y-6">
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
              Personal Health Profile & Privacy Settings
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Signed in privately as <span className="font-mono">{userEmail}</span>{" "}
              · All health fields are completely optional
            </p>
          </div>
          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
          <div className="space-y-1">
            <label className="font-medium text-slate-600 dark:text-slate-400">
              Display Name
            </label>
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1220] px-3 py-2 text-slate-900 dark:text-white"
            />
          </div>
          <div className="space-y-1">
            <label className="font-medium text-slate-600 dark:text-slate-400">
              Age (years)
            </label>
            <input
              type="number"
              value={age}
              onChange={(e) => setAge(e.target.value)}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1220] px-3 py-2 text-slate-900 dark:text-white"
            />
          </div>
          <div className="space-y-1">
            <label className="font-medium text-slate-600 dark:text-slate-400">
              Biological Sex (Optional)
            </label>
            <input
              type="text"
              value={biologicalSex}
              onChange={(e) => setBiologicalSex(e.target.value)}
              placeholder="e.g. Male, Female, Other"
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1220] px-3 py-2 text-slate-900 dark:text-white"
            />
          </div>
          <div className="space-y-1">
            <label className="font-medium text-slate-600 dark:text-slate-400">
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
            <label className="font-medium text-slate-600 dark:text-slate-400">
              Weight (kg)
            </label>
            <input
              type="number"
              step="0.1"
              value={weightKg}
              onChange={(e) => setWeightKg(e.target.value)}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1220] px-3 py-2 text-slate-900 dark:text-white"
            />
          </div>
          <div className="space-y-1">
            <label className="font-medium text-slate-600 dark:text-slate-400">
              Blood Group (Optional)
            </label>
            <select
              value={bloodGroup}
              onChange={(e) => setBloodGroup(e.target.value)}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1220] px-3 py-2 text-slate-900 dark:text-white"
            >
              <option value="">Not specified</option>
              <option>A+</option>
              <option>A-</option>
              <option>B+</option>
              <option>B-</option>
              <option>AB+</option>
              <option>AB-</option>
              <option>O+</option>
              <option>O-</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <div className="space-y-1">
            <label className="font-medium text-slate-600 dark:text-slate-400">
              Existing Conditions (comma-separated)
            </label>
            <input
              type="text"
              value={conditions}
              onChange={(e) => setConditions(e.target.value)}
              placeholder="e.g. Asthma, Hypothyroidism"
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1220] px-3 py-2 text-slate-900 dark:text-white"
            />
          </div>
          <div className="space-y-1">
            <label className="font-medium text-slate-600 dark:text-slate-400">
              Known Allergies (comma-separated)
            </label>
            <input
              type="text"
              value={allergies}
              onChange={(e) => setAllergies(e.target.value)}
              placeholder="e.g. Penicillin, Peanuts, Dust"
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1220] px-3 py-2 text-slate-900 dark:text-white"
            />
          </div>
          <div className="space-y-1">
            <label className="font-medium text-slate-600 dark:text-slate-400">
              Current Medications (comma-separated)
            </label>
            <input
              type="text"
              value={medications}
              onChange={(e) => setMedications(e.target.value)}
              placeholder="e.g. Vitamin D3, Levothyroxine 50mcg"
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1220] px-3 py-2 text-slate-900 dark:text-white"
            />
          </div>
          <div className="space-y-1">
            <label className="font-medium text-slate-600 dark:text-slate-400">
              Previous Surgeries (comma-separated)
            </label>
            <input
              type="text"
              value={surgeries}
              onChange={(e) => setSurgeries(e.target.value)}
              placeholder="e.g. Appendectomy (2019)"
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1220] px-3 py-2 text-slate-900 dark:text-white"
            />
          </div>
          <div className="space-y-1">
            <label className="font-medium text-slate-600 dark:text-slate-400">
              Family Medical History (comma-separated)
            </label>
            <input
              type="text"
              value={familyHistory}
              onChange={(e) => setFamilyHistory(e.target.value)}
              placeholder="e.g. Type 2 Diabetes, Hypertension"
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1220] px-3 py-2 text-slate-900 dark:text-white"
            />
          </div>
          <div className="space-y-1">
            <label className="font-medium text-slate-600 dark:text-slate-400">
              Emergency Contact & Region
            </label>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={emergencyContact}
                onChange={(e) => setEmergencyContact(e.target.value)}
                placeholder="Name / Phone"
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1220] px-3 py-2 text-slate-900 dark:text-white"
              />
              <select
                value={emergencyRegion}
                onChange={(e) => setEmergencyRegion(e.target.value)}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1220] px-2.5 py-2 text-slate-900 dark:text-white"
              >
                <option>India (112)</option>
                <option>United States (911)</option>
                <option>United Kingdom (999)</option>
                <option>European Union (112)</option>
              </select>
            </div>
          </div>
        </div>

        {/* Privacy Controls */}
        <div className="rounded-lg border border-blue-200 dark:border-blue-500/30 bg-blue-50/40 dark:bg-blue-950/20 p-4 space-y-2.5 text-xs">
          <div className="flex items-center gap-2 font-semibold text-[#1D4ED8] dark:text-cyan-400">
            <ShieldCheck className="w-4 h-4" />
            <span>Medical Privacy & Isolation Controls</span>
          </div>
          <label className="flex items-start gap-2.5 text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={shareHealthProfileWithAi}
              onChange={(e) => setShareHealthProfileWithAi(e.target.checked)}
              className="mt-0.5 accent-[#1D4ED8]"
            />
            <span>
              Allow Metis Medical Assistance tools (Symptom Analyzer, Medical AI
              Chat, Medication Lookup) to use my optional profile baseline for
              better context.
            </span>
          </label>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
            <Lock className="w-3.5 h-3.5 shrink-0" />
            <span>
              Your health records are stored in your private authenticated
              Firestore partition, strictly isolated from general Metis
              dialogues, and never used for model training without explicit
              consent.
            </span>
          </p>
        </div>

        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="px-5 py-2.5 rounded-lg bg-[#1D4ED8] hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-2 cursor-pointer"
          >
            {saving ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : savedOk ? (
              <Check className="w-3.5 h-3.5" />
            ) : null}
            <span>
              {saving
                ? "Saving..."
                : savedOk
                  ? "Profile Saved"
                  : "Save Health Profile"}
            </span>
          </button>
        </div>
      </section>

      {/* Danger Zone: Complete User-Controlled Data Deletion */}
      <section className="rounded-xl border border-red-200 dark:border-red-500/30 bg-white dark:bg-[#111827] p-5 space-y-3">
        <h3 className="text-sm font-semibold text-red-700 dark:text-red-400">
          Delete All Medical Assistance Data
        </h3>
        <p className="text-xs text-slate-600 dark:text-slate-400">
          Permanently remove your medical profile, assessments, uploaded record
          summaries, generated reports, vitals history, appointments, and
          private medical chat from Firestore. This does not affect your general
          Metis chats.
        </p>
        {confirmDelete ? (
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={deleting}
              onClick={handleDeleteEverything}
              className="px-3.5 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold cursor-pointer"
            >
              {deleting ? "Deleting..." : "Yes, Permanently Delete All Data"}
            </button>
            <button
              type="button"
              onClick={() => setConfirmDelete(false)}
              className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 cursor-pointer"
            >
              Cancel
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setConfirmDelete(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-red-300 dark:border-red-500/40 text-xs font-semibold text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Delete My Medical Data</span>
          </button>
        )}
      </section>
    </div>
  );
}
