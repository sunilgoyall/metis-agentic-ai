import {
  Activity,
  ArrowRight,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  FileHeart,
  FileSearch,
  FileText,
  MessageSquareHeart,
  Pill,
  Plus,
  ScanEye,
  ShieldAlert,
  Stethoscope,
  Video,
} from "lucide-react";
import { useMemo, useState } from "react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type {
  GeneratedMedicalReport,
  HealthRecord,
  HealthVitalEntry,
  MedicalAppointment,
  MedicalAssessment,
  MedicalProfile,
  MedicalTab,
} from "../../types/medical";
import { UrgencyTextIndicator } from "./MedicalIcon";

interface MedicalDashboardViewProps {
  profile: MedicalProfile | null;
  assessments: MedicalAssessment[];
  records: HealthRecord[];
  reports: GeneratedMedicalReport[];
  vitals: HealthVitalEntry[];
  appointments: MedicalAppointment[];
  onNavigate: (tab: MedicalTab) => void;
  onAddAppointment: (input: {
    doctorName: string;
    specialty: string;
    clinic: string;
    appointmentDate: string;
    reason: string;
  }) => Promise<void>;
  onCompleteAppointment: (id: string) => Promise<void>;
}

const QUICK_ACTIONS: Array<{
  title: string;
  subtitle: string;
  tab: MedicalTab;
  icon: typeof Stethoscope;
}> = [
  {
    title: "Check Symptoms",
    subtitle: "Structured severity & urgency guidance",
    tab: "symptoms",
    icon: Stethoscope,
  },
  {
    title: "Analyze Medical Report",
    subtitle: "Extract lab ranges & plain-English summary",
    tab: "lab-analyzer",
    icon: FileSearch,
  },
  {
    title: "Analyze Medical Image",
    subtitle: "Inspect skin, wound, eye, or scan visuals",
    tab: "image",
    icon: ScanEye,
  },
  {
    title: "Analyze Medical Video",
    subtitle: "Frame-by-frame motion & visual checks",
    tab: "video",
    icon: Video,
  },
  {
    title: "Generate Medical Report",
    subtitle: "Download structured PDF health summaries",
    tab: "report-generator",
    icon: FileText,
  },
  {
    title: "Ask Medical AI",
    subtitle: "Private healthcare Q&A with authorized records",
    tab: "chat",
    icon: MessageSquareHeart,
  },
  {
    title: "Health Risk Assessment",
    subtitle: "BMI, lifestyle review & routine screenings",
    tab: "risk",
    icon: ShieldAlert,
  },
  {
    title: "Find Medical Guidance",
    subtitle: "Medication lookups & visit preparation",
    tab: "medication",
    icon: Pill,
  },
];

export function MedicalDashboardView({
  profile,
  assessments,
  records,
  reports,
  vitals,
  appointments,
  onNavigate,
  onAddAppointment,
  onCompleteAppointment,
}: MedicalDashboardViewProps) {
  const [showApptForm, setShowApptForm] = useState(false);
  const [doctorName, setDoctorName] = useState("");
  const [specialty, setSpecialty] = useState("General Physician");
  const [clinic, setClinic] = useState("");
  const [appointmentDate, setAppointmentDate] = useState("");
  const [reason, setReason] = useState("");
  const [savingAppt, setSavingAppt] = useState(false);

  const bmi = useMemo(() => {
    if (!profile?.heightCm || !profile?.weightKg) return null;
    const hm = profile.heightCm / 100;
    if (hm <= 0) return null;
    return Number((profile.weightKg / (hm * hm)).toFixed(1));
  }, [profile]);

  const upcomingAppointments = useMemo(
    () => appointments.filter((a) => a.status === "upcoming"),
    [appointments]
  );

  const recentRecommendations = useMemo(() => {
    const items: Array<{ source: string; text: string }> = [];
    for (const a of assessments.slice(0, 4)) {
      for (const step of (a.nextSteps || []).slice(0, 2)) {
        items.push({ source: a.title, text: step });
      }
    }
    return items.slice(0, 5);
  }, [assessments]);

  const chartData = useMemo(() => {
    return [...vitals]
      .reverse()
      .slice(-10)
      .map((v) => ({
        date: v.recordedDate.slice(5),
        systolic: v.systolicBp ?? null,
        diastolic: v.diastolicBp ?? null,
        heartRate: v.heartRateBpm ?? null,
        weight: v.weightKg ?? null,
      }));
  }, [vitals]);

  const handleSaveAppointment = async () => {
    if (!doctorName.trim() || !appointmentDate.trim() || savingAppt) return;
    setSavingAppt(true);
    try {
      await onAddAppointment({
        doctorName: doctorName.trim(),
        specialty: specialty.trim() || "General Physician",
        clinic: clinic.trim(),
        appointmentDate: appointmentDate.trim(),
        reason: reason.trim(),
      });
      setDoctorName("");
      setClinic("");
      setAppointmentDate("");
      setReason("");
      setShowApptForm(false);
    } finally {
      setSavingAppt(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <section className="rounded-xl border border-blue-200/80 dark:border-blue-500/20 bg-gradient-to-br from-[#1D4ED8] via-[#1E40AF] to-[#0E7490] text-white p-6">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-1.5">
            <p className="text-xs font-medium text-cyan-200">
              METIS HEALTH · Intelligent Healthcare Assistance
            </p>
            <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-balance">
              Welcome{profile?.displayName ? `, ${profile.displayName}` : ""}
            </h1>
            <p className="text-sm text-blue-100 max-w-2xl">
              Intelligent Healthcare. Informed Decisions. Better Living. Analyze
              symptoms, laboratory reports, medical scans, and track vitals in
              your private healthcare vault.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            <button
              type="button"
              onClick={() => onNavigate("symptoms")}
              className="px-4 py-2 rounded-lg bg-white text-[#1D4ED8] text-xs font-semibold hover:bg-blue-50 transition-colors whitespace-nowrap cursor-pointer"
            >
              Start Symptom Check
            </button>
            <button
              type="button"
              onClick={() => onNavigate("consultation")}
              className="px-4 py-2 rounded-lg bg-white/15 hover:bg-white/25 text-white border border-white/25 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
            >
              Prepare Doctor Visit
            </button>
          </div>
        </div>
      </section>

      {/* Top KPI Strip (4 columns) */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Medical Assessments
          </p>
          <p className="text-2xl font-semibold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
            {assessments.length}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
            Symptoms, scans & risk reviews
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Personal Health Records
          </p>
          <p className="text-2xl font-semibold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
            {records.length}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
            {records.filter((r) => r.allowAiAccess).length} authorized for AI
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Generated PDF Reports
          </p>
          <p className="text-2xl font-semibold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
            {reports.length}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
            Structured informational briefs
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Tracked Vital Entries
          </p>
          <p className="text-2xl font-semibold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
            {vitals.length}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
            {bmi !== null ? `Profile BMI: ${bmi}` : "Optional vitals log"}
          </p>
        </div>
      </section>

      {/* Quick Actions (8 Dedicated Healthcare Tools) */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Quick Actions
          </h2>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Select a specialized tool
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
          {QUICK_ACTIONS.map((action) => {
            const Icon = action.icon;
            return (
              <button
                key={action.title}
                type="button"
                onClick={() => onNavigate(action.tab)}
                className="group text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] hover:border-blue-500/60 dark:hover:border-cyan-400/50 p-4 transition-colors cursor-pointer flex items-start justify-between gap-3"
              >
                <div className="space-y-1 min-w-0">
                  <div className="inline-flex items-center gap-2 text-[#1D4ED8] dark:text-cyan-400">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="text-sm font-semibold text-slate-900 dark:text-white group-hover:text-[#1D4ED8] dark:group-hover:text-cyan-300 transition-colors">
                      {action.title}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                    {action.subtitle}
                  </p>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-[#1D4ED8] dark:group-hover:text-cyan-400 shrink-0 mt-0.5 transition-colors" />
              </button>
            );
          })}
        </div>
      </section>

      {/* Two-Column Overview: Health Summary + Appointments & Vitals Trend */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Personal Health Summary */}
        <section className="xl:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Personal Health Summary
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Optional self-reported baseline stored privately
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate("settings")}
              className="text-xs font-semibold text-[#1D4ED8] dark:text-cyan-400 hover:underline whitespace-nowrap cursor-pointer"
            >
              Edit Profile
            </button>
          </div>

          <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-xs border-t border-slate-100 dark:border-slate-800 pt-3">
            <div>
              <dt className="text-slate-500 dark:text-slate-400">Age / Sex</dt>
              <dd className="font-medium text-slate-900 dark:text-white mt-0.5 tabular-nums">
                {profile?.age ? `${profile.age} yrs` : "Not set"}
                {profile?.biologicalSex ? ` · ${profile.biologicalSex}` : ""}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500 dark:text-slate-400">Blood Group</dt>
              <dd className="font-medium text-slate-900 dark:text-white mt-0.5">
                {profile?.bloodGroup || "Optional"}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500 dark:text-slate-400">
                Height / Weight
              </dt>
              <dd className="font-medium text-slate-900 dark:text-white mt-0.5 tabular-nums">
                {profile?.heightCm ? `${profile.heightCm} cm` : "—"} /{" "}
                {profile?.weightKg ? `${profile.weightKg} kg` : "—"}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500 dark:text-slate-400">
                Emergency Region
              </dt>
              <dd className="font-medium text-slate-900 dark:text-white mt-0.5">
                {profile?.emergencyRegion || "India (112)"}
              </dd>
            </div>
          </dl>

          <div className="space-y-2.5 border-t border-slate-100 dark:border-slate-800 pt-3 text-xs">
            <div>
              <p className="text-slate-500 dark:text-slate-400 font-medium">
                Existing Conditions
              </p>
              <p className="text-slate-800 dark:text-slate-200 mt-0.5">
                {profile?.conditions?.length
                  ? profile.conditions.join(" · ")
                  : "None recorded"}
              </p>
            </div>
            <div>
              <p className="text-slate-500 dark:text-slate-400 font-medium">
                Known Allergies
              </p>
              <p className="text-slate-800 dark:text-slate-200 mt-0.5">
                {profile?.allergies?.length
                  ? profile.allergies.join(" · ")
                  : "None recorded"}
              </p>
            </div>
            <div>
              <p className="text-slate-500 dark:text-slate-400 font-medium">
                Current Medications
              </p>
              <p className="text-slate-800 dark:text-slate-200 mt-0.5">
                {profile?.medications?.length
                  ? profile.medications.join(" · ")
                  : "None recorded"}
              </p>
            </div>
            <div>
              <p className="text-slate-500 dark:text-slate-400 font-medium">
                Previous Surgeries & Family History
              </p>
              <p className="text-slate-800 dark:text-slate-200 mt-0.5">
                {[
                  ...(profile?.surgeries || []),
                  ...(profile?.familyHistory || []),
                ].join(" · ") || "None recorded"}
              </p>
            </div>
          </div>
        </section>

        {/* Right Column: Vitals Trend Chart + Upcoming Appointments */}
        <div className="xl:col-span-7 space-y-6">
          {/* Health Tracking Overview Chart */}
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Activity className="w-4 h-4 text-[#1D4ED8] dark:text-cyan-400" />
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  Health Monitoring History
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate("tracker")}
                className="text-xs font-semibold text-[#1D4ED8] dark:text-cyan-400 hover:underline whitespace-nowrap cursor-pointer"
              >
                Open Tracker
              </button>
            </div>

            {chartData.length > 0 ? (
              <div className="h-52 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chartData}>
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
                      dataKey="heartRate"
                      name="Heart Rate (bpm)"
                      stroke="#0EA5E9"
                      strokeWidth={1.8}
                      strokeDasharray="4 4"
                      connectNulls
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="py-8 text-center space-y-2">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  No vitals logged yet. Record blood pressure, heart rate,
                  glucose, weight, or sleep to visualize longitudinal trends.
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate("tracker")}
                  className="px-3.5 py-2 rounded-lg bg-[#1D4ED8] text-white text-xs font-semibold hover:bg-blue-700 transition-colors cursor-pointer"
                >
                  Log First Measurement
                </button>
              </div>
            )}
          </section>

          {/* Upcoming Appointments */}
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Calendar className="w-4 h-4 text-[#1D4ED8] dark:text-cyan-400" />
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  Upcoming Medical Appointments
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowApptForm((v) => !v)}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#1D4ED8] dark:text-cyan-400 hover:underline cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{showApptForm ? "Close" : "Add Appointment"}</span>
              </button>
            </div>

            {showApptForm && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 p-3.5 rounded-lg bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 text-xs">
                <input
                  type="text"
                  value={doctorName}
                  onChange={(e) => setDoctorName(e.target.value)}
                  placeholder="Doctor name (e.g. Dr. Mehta)"
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1220] px-3 py-2 text-slate-900 dark:text-white"
                />
                <input
                  type="text"
                  value={specialty}
                  onChange={(e) => setSpecialty(e.target.value)}
                  placeholder="Specialty (e.g. Cardiology)"
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1220] px-3 py-2 text-slate-900 dark:text-white"
                />
                <input
                  type="date"
                  value={appointmentDate}
                  onChange={(e) => setAppointmentDate(e.target.value)}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1220] px-3 py-2 text-slate-900 dark:text-white"
                />
                <input
                  type="text"
                  value={clinic}
                  onChange={(e) => setClinic(e.target.value)}
                  placeholder="Clinic / Hospital (optional)"
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1220] px-3 py-2 text-slate-900 dark:text-white"
                />
                <input
                  type="text"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Reason for visit"
                  className="sm:col-span-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1220] px-3 py-2 text-slate-900 dark:text-white"
                />
                <div className="sm:col-span-2 flex justify-end">
                  <button
                    type="button"
                    disabled={savingAppt || !doctorName.trim() || !appointmentDate}
                    onClick={handleSaveAppointment}
                    className="px-4 py-2 rounded-lg bg-[#1D4ED8] text-white font-semibold disabled:opacity-40 hover:bg-blue-700 cursor-pointer"
                  >
                    {savingAppt ? "Saving..." : "Save Appointment"}
                  </button>
                </div>
              </div>
            )}

            {upcomingAppointments.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                No upcoming appointments scheduled. Add a visit to prepare
                questions and summaries beforehand.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {upcomingAppointments.slice(0, 4).map((appt) => (
                  <div
                    key={appt.id}
                    className="py-2.5 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                        {appt.doctorName} · {appt.specialty}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                        {appt.appointmentDate}
                        {appt.clinic ? ` · ${appt.clinic}` : ""}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => onNavigate("consultation")}
                        className="text-xs font-medium text-[#1D4ED8] dark:text-cyan-400 hover:underline cursor-pointer"
                      >
                        Prepare
                      </button>
                      <button
                        type="button"
                        onClick={() => onCompleteAppointment(appt.id)}
                        title="Mark completed"
                        className="p-1.5 rounded-lg text-slate-400 hover:text-emerald-600 dark:hover:text-emerald-400 cursor-pointer"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>

      {/* Bottom 3-Column Feed: Recent Assessments, Uploaded Reports, AI Recommendations */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <ClipboardCheck className="w-4 h-4 text-[#1D4ED8] dark:text-cyan-400" />
              <span>Recent Assessments</span>
            </h3>
            <button
              type="button"
              onClick={() => onNavigate("symptoms")}
              className="text-xs text-[#1D4ED8] dark:text-cyan-400 hover:underline cursor-pointer"
            >
              New
            </button>
          </div>
          {assessments.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Completed symptom, image, video, and risk assessments will appear
              here.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {assessments.slice(0, 4).map((item) => (
                <div key={item.id} className="py-2.5 space-y-1">
                  <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                    {item.title}
                  </p>
                  <UrgencyTextIndicator level={item.urgencyLevel} />
                  <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2">
                    {item.summary}
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <FileHeart className="w-4 h-4 text-[#1D4ED8] dark:text-cyan-400" />
              <span>Recent Health Records</span>
            </h3>
            <button
              type="button"
              onClick={() => onNavigate("records")}
              className="text-xs text-[#1D4ED8] dark:text-cyan-400 hover:underline cursor-pointer"
            >
              View Vault
            </button>
          </div>
          {records.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Upload blood tests, prescriptions, or radiology reports in Lab
              Analyzer or Health Records.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {records.slice(0, 4).map((rec) => (
                <div key={rec.id} className="py-2.5 space-y-0.5">
                  <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                    {rec.title}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                    {rec.recordDate} · {rec.category.replace(/_/g, " ")} ·{" "}
                    {rec.allowAiAccess ? "AI enabled" : "Private only"}
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-5 space-y-3">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            Recent AI Next-Step Guidance
          </h3>
          {recentRecommendations.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Informational next steps from your symptom, image, and health risk
              reviews will be summarized here.
            </p>
          ) : (
            <ul className="space-y-2.5 text-xs text-slate-700 dark:text-slate-300">
              {recentRecommendations.map((rec, i) => (
                <li key={`${rec.source}-${i}`} className="leading-relaxed">
                  <span className="font-medium text-slate-900 dark:text-white">
                    {rec.source}:
                  </span>{" "}
                  {rec.text}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
