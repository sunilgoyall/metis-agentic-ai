import {
  AlertCircle,
  Check,
  FileSearch,
  FileText,
  Film,
  Loader2,
  Plus,
  ScanEye,
  Stethoscope,
  Upload,
  X,
} from "lucide-react";
import { useRef, useState, type ChangeEvent } from "react";
import { extractKeyframesFromVideoSource } from "../../lib/mediaRenderer";
import {
  analyzeMedicalImage,
  analyzeMedicalReportDocument,
  analyzeMedicalSymptoms,
  analyzeMedicalVideoFrames,
} from "../../lib/medicalApi";
import type {
  HealthRecord,
  LabReportAnalysisResult,
  MedicalAssessment,
  MedicalImageAnalysisResult,
  MedicalProfile,
  MedicalVideoAnalysisResult,
  SymptomAnalysisResult,
} from "../../types/medical";
import { EmergencyEscalationBanner, UrgencyTextIndicator } from "./MedicalIcon";

function buildProfileSummary(profile: MedicalProfile | null): string {
  if (!profile || !profile.shareHealthProfileWithAi) return "";
  return [
    profile.age ? `Age: ${profile.age}` : "",
    profile.biologicalSex ? `Sex: ${profile.biologicalSex}` : "",
    profile.conditions?.length
      ? `Existing conditions: ${profile.conditions.join(", ")}`
      : "",
    profile.allergies?.length
      ? `Allergies: ${profile.allergies.join(", ")}`
      : "",
    profile.medications?.length
      ? `Current medications: ${profile.medications.join(", ")}`
      : "",
  ]
    .filter(Boolean)
    .join(" | ");
}

// ---------------------------------------------------------------------------
// 1. AI SYMPTOM ANALYZER
// ---------------------------------------------------------------------------
const COMMON_SYMPTOMS = [
  "Fever",
  "Headache",
  "Cough",
  "Fatigue",
  "Sore Throat",
  "Nausea",
  "Dizziness",
  "Body Aches",
  "Abdominal Pain",
  "Skin Rash",
  "Shortness of Breath",
  "Chest Tightness",
];

export function SymptomAnalyzerView({
  profile,
  assessments,
  onSaveAssessment,
  onSendToReportGenerator,
}: {
  profile: MedicalProfile | null;
  assessments: MedicalAssessment[];
  onSaveAssessment: (
    item: Omit<MedicalAssessment, "id" | "ownerId" | "createdAt" | "updatedAt">
  ) => Promise<void>;
  onSendToReportGenerator: (contextText: string) => void;
}) {
  const [symptomsText, setSymptomsText] = useState("");
  const [selectedSymptoms, setSelectedSymptoms] = useState<string[]>([]);
  const [customSymptom, setCustomSymptom] = useState("");
  const [onset, setOnset] = useState("");
  const [severity, setSeverity] = useState("Moderate");
  const [frequency, setFrequency] = useState("Intermittent");
  const [duration, setDuration] = useState("");
  const [medicalHistory, setMedicalHistory] = useState("");
  const [photos, setPhotos] = useState<Array<{ file: File; url: string }>>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<SymptomAnalysisResult | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const toggleSymptom = (sym: string) => {
    setSelectedSymptoms((prev) =>
      prev.includes(sym) ? prev.filter((s) => s !== sym) : [...prev, sym]
    );
  };

  const addCustomSymptom = () => {
    const clean = customSymptom.trim();
    if (!clean) return;
    if (!selectedSymptoms.includes(clean)) {
      setSelectedSymptoms((prev) => [...prev, clean]);
    }
    setCustomSymptom("");
  };

  const handlePhotos = (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []).slice(0, 4 - photos.length);
    setPhotos((prev) => [
      ...prev,
      ...files.map((file) => ({ file, url: URL.createObjectURL(file) })),
    ]);
    e.target.value = "";
  };

  const handleAnalyze = async () => {
    if ((!symptomsText.trim() && selectedSymptoms.length === 0) || loading)
      return;
    setLoading(true);
    setError(null);
    try {
      const res = await analyzeMedicalSymptoms({
        symptoms: symptomsText.trim(),
        symptomList: selectedSymptoms,
        onset: onset.trim(),
        severity,
        frequency,
        duration: duration.trim(),
        medicalHistory: medicalHistory.trim(),
        profileSummary: buildProfileSummary(profile),
        photos: photos.map((p) => p.file),
      });
      setResult(res);
      await onSaveAssessment({
        kind: "symptom",
        title: `Symptom Check: ${(selectedSymptoms[0] || symptomsText).slice(0, 60)}`,
        summary: res.summary,
        urgencyLevel: res.urgencyLevel,
        possibleExplanations: res.possibleExplanations.map(
          (p) => `${p.condition} (${p.likelihoodNote}): ${p.explanation}`
        ),
        warningSigns: res.warningSigns,
        nextSteps: res.recommendedNextSteps,
        doctorQuestions: res.questionsForDoctor,
        metadata: { onset, severity, frequency, duration },
        allowAiAccess: true,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Symptom analysis failed.");
    } finally {
      setLoading(false);
    }
  };

  const pastSymptomChecks = assessments.filter((a) => a.kind === "symptom");

  return (
    <div className="grid grid-cols-1 xl:grid-cols-[430px_1fr] gap-6 items-start">
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-5 space-y-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
            AI Symptom Analyzer
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Structured informational assessment — never a confirmed diagnosis
          </p>
        </div>

        <div className="space-y-2">
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
            Select Common Symptoms
          </label>
          <div className="flex flex-wrap gap-1.5">
            {COMMON_SYMPTOMS.map((sym) => {
              const active = selectedSymptoms.includes(sym);
              return (
                <button
                  key={sym}
                  type="button"
                  onClick={() => toggleSymptom(sym)}
                  className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                    active
                      ? "border-[#1D4ED8] bg-blue-50 dark:bg-blue-950/60 text-[#1D4ED8] dark:text-cyan-300"
                      : "border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-blue-400"
                  }`}
                >
                  {sym}
                </button>
              );
            })}
          </div>
          <div className="flex gap-2 pt-1">
            <input
              type="text"
              value={customSymptom}
              onChange={(e) => setCustomSymptom(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && addCustomSymptom()}
              placeholder="Add another symptom..."
              className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1220] px-3 py-2 text-xs text-slate-900 dark:text-white"
            />
            <button
              type="button"
              onClick={addCustomSymptom}
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer inline-flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add</span>
            </button>
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
            Describe Your Symptoms in Detail
          </label>
          <textarea
            rows={4}
            value={symptomsText}
            onChange={(e) => setSymptomsText(e.target.value)}
            placeholder="Describe where it hurts, what triggers or relieves it, temperature readings, or associated symptoms..."
            className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1220] p-3 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#1D4ED8]"
          />
        </div>

        <div className="grid grid-cols-2 gap-3 text-xs">
          <div className="space-y-1">
            <label className="text-slate-600 dark:text-slate-400 font-medium">
              When It Started
            </label>
            <input
              type="text"
              value={onset}
              onChange={(e) => setOnset(e.target.value)}
              placeholder="e.g. 3 days ago"
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1220] px-3 py-2 text-slate-900 dark:text-white"
            />
          </div>
          <div className="space-y-1">
            <label className="text-slate-600 dark:text-slate-400 font-medium">
              Severity
            </label>
            <select
              value={severity}
              onChange={(e) => setSeverity(e.target.value)}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1220] px-2.5 py-2 text-slate-900 dark:text-white"
            >
              <option>Mild</option>
              <option>Moderate</option>
              <option>Severe</option>
              <option>Worsening Rapidly</option>
            </select>
          </div>
          <div className="space-y-1">
            <label className="text-slate-600 dark:text-slate-400 font-medium">
              Frequency
            </label>
            <select
              value={frequency}
              onChange={(e) => setFrequency(e.target.value)}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1220] px-2.5 py-2 text-slate-900 dark:text-white"
            >
              <option>Constant</option>
              <option>Intermittent</option>
              <option>Only at night / morning</option>
              <option>First occurrence</option>
            </select>
          </div>
          <div className="space-y-1">
            <label className="text-slate-600 dark:text-slate-400 font-medium">
              Episode Duration
            </label>
            <input
              type="text"
              value={duration}
              onChange={(e) => setDuration(e.target.value)}
              placeholder="e.g. 20 mins / all day"
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1220] px-3 py-2 text-slate-900 dark:text-white"
            />
          </div>
        </div>

        <div className="space-y-1.5 text-xs">
          <label className="text-slate-600 dark:text-slate-400 font-medium">
            Relevant Medical History / Context (Optional)
          </label>
          <input
            type="text"
            value={medicalHistory}
            onChange={(e) => setMedicalHistory(e.target.value)}
            placeholder="Recent travel, medications taken, chronic conditions..."
            className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1220] px-3 py-2 text-slate-900 dark:text-white"
          />
        </div>

        {/* Supporting Photos */}
        <div className="space-y-2 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-medium text-slate-600 dark:text-slate-400">
              Supporting Photographs (Optional, up to 4)
            </span>
            <span className="font-mono text-slate-400">{photos.length}/4</span>
          </div>
          <input
            ref={fileRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            multiple
            onChange={handlePhotos}
            className="hidden"
          />
          {photos.length > 0 && (
            <div className="grid grid-cols-4 gap-2">
              {photos.map((p, idx) => (
                <div
                  key={p.url}
                  className="relative aspect-square rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700"
                >
                  <img
                    src={p.url}
                    alt={`Symptom photo ${idx + 1}`}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setPhotos((prev) => prev.filter((_, i) => i !== idx))
                    }
                    className="absolute top-1 right-1 p-0.5 rounded bg-black/75 text-white cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          )}
          {photos.length < 4 && (
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="w-full py-2.5 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 hover:border-[#1D4ED8] text-slate-600 dark:text-slate-400 inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Attach Photo (JPG, PNG, WEBP)</span>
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
          onClick={handleAnalyze}
          disabled={
            loading || (!symptomsText.trim() && selectedSymptoms.length === 0)
          }
          className="w-full py-2.5 px-4 rounded-lg bg-[#1D4ED8] hover:bg-blue-700 text-white text-sm font-semibold disabled:opacity-40 transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
        >
          {loading ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Analyzing Symptoms...</span>
            </>
          ) : (
            <>
              <Stethoscope className="w-4 h-4" />
              <span>Analyze Symptoms</span>
            </>
          )}
        </button>
      </section>

      {/* Analysis Output */}
      <section className="space-y-5">
        {result ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-6 space-y-5">
            {(result.emergencyAlert || result.urgencyLevel === "emergency") && (
              <EmergencyEscalationBanner guidance={result.emergencyGuidance} />
            )}

            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
              <div className="space-y-1">
                <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                  Symptom Assessment Overview
                </h3>
                <UrgencyTextIndicator level={result.urgencyLevel} />
              </div>
              <button
                type="button"
                onClick={() =>
                  onSendToReportGenerator(
                    `Symptom Assessment Summary:\n${result.summary}\n\nPossible Explanations:\n${result.possibleExplanations.map((p) => `- ${p.condition} (${p.likelihoodNote}): ${p.explanation}`).join("\n")}\n\nRecommended Next Steps:\n${result.recommendedNextSteps.join("\n")}`
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-blue-200 dark:border-blue-500/30 text-xs font-semibold text-[#1D4ED8] dark:text-cyan-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Generate PDF Report</span>
              </button>
            </div>

            <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-200">
              {result.summary}
            </p>

            <div className="space-y-2.5">
              <h4 className="text-xs font-semibold text-slate-900 dark:text-white">
                Possible Explanations (Informational — Not a Confirmed Diagnosis)
              </h4>
              <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg">
                {result.possibleExplanations.map((item, idx) => (
                  <div key={idx} className="p-3.5 space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-slate-900 dark:text-white">
                        {item.condition}
                      </span>
                      <span className="text-xs text-[#1D4ED8] dark:text-cyan-400 font-medium">
                        {item.likelihoodNote}
                      </span>
                    </div>
                    <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                      {item.explanation}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="rounded-lg border border-amber-200 dark:border-amber-500/30 bg-amber-50/60 dark:bg-amber-950/20 p-4 space-y-2">
                <h4 className="text-xs font-semibold text-amber-900 dark:text-amber-300">
                  Warning Signs to Watch For
                </h4>
                <ul className="space-y-1.5 text-xs text-amber-950/90 dark:text-amber-200/90 list-disc pl-4">
                  {result.warningSigns.map((w, i) => (
                    <li key={i}>{w}</li>
                  ))}
                </ul>
              </div>
              <div className="rounded-lg border border-blue-200 dark:border-blue-500/30 bg-blue-50/60 dark:bg-blue-950/20 p-4 space-y-2">
                <h4 className="text-xs font-semibold text-blue-900 dark:text-cyan-300">
                  Recommended Next Steps
                </h4>
                <ul className="space-y-1.5 text-xs text-slate-800 dark:text-slate-200 list-disc pl-4">
                  {result.recommendedNextSteps.map((s, i) => (
                    <li key={i}>{s}</li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="space-y-2 text-xs text-slate-700 dark:text-slate-300 border-t border-slate-100 dark:border-slate-800 pt-4">
              <p>
                <span className="font-semibold text-slate-900 dark:text-white">
                  Medical Evaluation Advice:
                </span>{" "}
                {result.shouldSeeDoctor}
              </p>
              {result.questionsForDoctor.length > 0 && (
                <div>
                  <p className="font-semibold text-slate-900 dark:text-white mb-1">
                    Suggested Questions for Your Doctor:
                  </p>
                  <ul className="list-disc pl-4 space-y-1">
                    {result.questionsForDoctor.map((q, i) => (
                      <li key={i}>{q}</li>
                    ))}
                  </ul>
                </div>
              )}
              <p className="text-[11px] text-slate-500 dark:text-slate-400 pt-2">
                {result.uncertaintyNote}
              </p>
            </div>
          </div>
        ) : (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-8 text-center space-y-2">
            <Stethoscope className="w-8 h-8 text-[#1D4ED8] dark:text-cyan-400 mx-auto" />
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">
              Enter your symptoms for structured guidance
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto leading-relaxed">
              Metis Health evaluates onset, severity, duration, and optional
              photos to summarize possible explanations, red-flag warning signs,
              and appropriate care urgency.
            </p>
          </div>
        )}

        {pastSymptomChecks.length > 0 && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-5 space-y-3">
            <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
              Saved Symptom Assessments ({pastSymptomChecks.length})
            </h4>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {pastSymptomChecks.slice(0, 5).map((item) => (
                <div key={item.id} className="py-2.5 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-900 dark:text-white">
                      {item.title}
                    </span>
                    <UrgencyTextIndicator level={item.urgencyLevel} />
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2">
                    {item.summary}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 2. MEDICAL IMAGE ANALYSIS
// ---------------------------------------------------------------------------
export function MedicalImageAnalysisView({
  profile,
  assessments,
  onSaveAssessment,
}: {
  profile: MedicalProfile | null;
  assessments: MedicalAssessment[];
  onSaveAssessment: (
    item: Omit<MedicalAssessment, "id" | "ownerId" | "createdAt" | "updatedAt">
  ) => Promise<void>;
}) {
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string>("");
  const [imageType, setImageType] = useState("Skin / Rash / Lesion");
  const [bodyLocation, setBodyLocation] = useState("");
  const [duration, setDuration] = useState("");
  const [notes, setNotes] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<MedicalImageAnalysisResult | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const handleFile = (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    setImageFile(f);
    setPreviewUrl(URL.createObjectURL(f));
    setResult(null);
    setError(null);
    e.target.value = "";
  };

  const handleAnalyze = async () => {
    if (!imageFile || loading) return;
    setLoading(true);
    setError(null);
    try {
      const res = await analyzeMedicalImage({
        image: imageFile,
        imageType,
        bodyLocation: bodyLocation.trim(),
        duration: duration.trim(),
        notes: notes.trim(),
        profileSummary: buildProfileSummary(profile),
      });
      setResult(res);
      await onSaveAssessment({
        kind: "image",
        title: `Image Review: ${imageType}${bodyLocation ? ` (${bodyLocation})` : ""}`,
        summary: res.summary,
        urgencyLevel: res.urgencyLevel,
        findings: res.visibleObservations,
        possibleExplanations: res.possibleInterpretations,
        warningSigns: res.concerningCharacteristics,
        nextSteps: res.recommendedNextSteps,
        metadata: { imageType, bodyLocation, fileName: imageFile.name },
        allowAiAccess: true,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Image analysis failed.");
    } finally {
      setLoading(false);
    }
  };

  const imageHistory = assessments.filter((a) => a.kind === "image");

  return (
    <div className="grid grid-cols-1 xl:grid-cols-[410px_1fr] gap-6 items-start">
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-5 space-y-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
            Medical Image Analysis
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Upload skin photos, wounds, rashes, eye photos, or scans (JPG, PNG,
            WEBP)
          </p>
        </div>

        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/jpg,image/png,image/webp"
          onChange={handleFile}
          className="hidden"
        />

        {previewUrl ? (
          <div className="relative rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-950">
            <img
              src={previewUrl}
              alt="Uploaded medical preview"
              referrerPolicy="no-referrer"
              className="w-full max-h-60 object-contain"
            />
            <button
              type="button"
              onClick={() => {
                setImageFile(null);
                setPreviewUrl("");
              }}
              className="absolute top-2 right-2 p-1.5 rounded-lg bg-black/75 text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="w-full py-10 px-4 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 hover:border-[#1D4ED8] text-xs text-slate-600 dark:text-slate-400 flex flex-col items-center gap-2 cursor-pointer"
          >
            <Upload className="w-5 h-5 text-[#1D4ED8] dark:text-cyan-400" />
            <span className="font-medium text-slate-800 dark:text-slate-200">
              Upload Medical Photograph or Scan
            </span>
            <span>Supports JPG, JPEG, PNG, WEBP (max 20MB)</span>
          </button>
        )}

        <div className="space-y-3 text-xs">
          <div className="space-y-1">
            <label className="font-medium text-slate-600 dark:text-slate-400">
              Image Category
            </label>
            <select
              value={imageType}
              onChange={(e) => setImageType(e.target.value)}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1220] px-3 py-2 text-slate-900 dark:text-white"
            >
              <option>Skin / Rash / Lesion</option>
              <option>Visible Wound / Cut / Burn</option>
              <option>Swelling / Joint / Bruising</option>
              <option>Eye Photograph</option>
              <option>X-Ray / Radiology Scan</option>
              <option>Other Medical Image</option>
            </select>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <input
              type="text"
              value={bodyLocation}
              onChange={(e) => setBodyLocation(e.target.value)}
              placeholder="Body area (e.g. forearm)"
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1220] px-3 py-2 text-slate-900 dark:text-white"
            />
            <input
              type="text"
              value={duration}
              onChange={(e) => setDuration(e.target.value)}
              placeholder="Duration (e.g. 4 days)"
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1220] px-3 py-2 text-slate-900 dark:text-white"
            />
          </div>
          <textarea
            rows={3}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Describe itching, warmth, pain, spreading, or scan context..."
            className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1220] p-3 text-slate-900 dark:text-white"
          />
        </div>

        {error && (
          <div className="rounded-lg border border-red-300 dark:border-red-500/30 bg-red-50 dark:bg-red-950/40 p-3 text-xs text-red-700 dark:text-red-300">
            {error}
          </div>
        )}

        <button
          type="button"
          onClick={handleAnalyze}
          disabled={!imageFile || loading}
          className="w-full py-2.5 px-4 rounded-lg bg-[#1D4ED8] hover:bg-blue-700 text-white text-sm font-semibold disabled:opacity-40 inline-flex items-center justify-center gap-2 cursor-pointer"
        >
          {loading ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Examining Image...</span>
            </>
          ) : (
            <>
              <ScanEye className="w-4 h-4" />
              <span>Analyze Medical Image</span>
            </>
          )}
        </button>
      </section>

      <section className="space-y-5">
        {result ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-6 space-y-4">
            {(result.emergencyAlert || result.urgencyLevel === "emergency") && (
              <EmergencyEscalationBanner guidance={result.emergencyGuidance} />
            )}

            <div className="border-b border-slate-100 dark:border-slate-800 pb-3 space-y-1">
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                Structured Visual Findings
              </h3>
              <UrgencyTextIndicator level={result.urgencyLevel} />
            </div>

            <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
              {result.summary}
            </p>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-4 space-y-1.5">
                <h4 className="font-semibold text-slate-900 dark:text-white">
                  1. What Is Visibly Observed
                </h4>
                <ul className="list-disc pl-4 space-y-1 text-slate-700 dark:text-slate-300">
                  {result.visibleObservations.map((o, i) => (
                    <li key={i}>{o}</li>
                  ))}
                </ul>
              </div>
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-4 space-y-1.5">
                <h4 className="font-semibold text-slate-900 dark:text-white">
                  2. Potentially Medically Relevant Patterns
                </h4>
                <ul className="list-disc pl-4 space-y-1 text-slate-700 dark:text-slate-300">
                  {result.potentiallyRelevantPatterns.map((p, i) => (
                    <li key={i}>{p}</li>
                  ))}
                </ul>
              </div>
              <div className="rounded-lg border border-blue-200 dark:border-blue-500/30 bg-blue-50/40 dark:bg-blue-950/20 p-4 space-y-1.5">
                <h4 className="font-semibold text-[#1D4ED8] dark:text-cyan-300">
                  3. Possible Non-Diagnostic Interpretations
                </h4>
                <ul className="list-disc pl-4 space-y-1 text-slate-700 dark:text-slate-300">
                  {result.possibleInterpretations.map((p, i) => (
                    <li key={i}>{p}</li>
                  ))}
                </ul>
              </div>
              <div className="rounded-lg border border-amber-200 dark:border-amber-500/30 bg-amber-50/40 dark:bg-amber-950/20 p-4 space-y-1.5">
                <h4 className="font-semibold text-amber-900 dark:text-amber-300">
                  4. Concerning Characteristics & Limitations
                </h4>
                <ul className="list-disc pl-4 space-y-1 text-amber-950/90 dark:text-amber-200/90">
                  {result.concerningCharacteristics.map((c, i) => (
                    <li key={i}>{c}</li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 p-4 space-y-1.5 text-xs">
              <h4 className="font-semibold text-slate-900 dark:text-white">
                What Cannot Be Determined From This Image Alone
              </h4>
              <ul className="list-disc pl-4 space-y-1 text-slate-600 dark:text-slate-300">
                {result.cannotBeDetermined.map((c, i) => (
                  <li key={i}>{c}</li>
                ))}
              </ul>
            </div>

            <div className="space-y-2 text-xs text-slate-700 dark:text-slate-300">
              <p className="font-semibold text-slate-900 dark:text-white">
                Recommended Next Steps
              </p>
              <ul className="list-disc pl-4 space-y-1">
                {result.recommendedNextSteps.map((s, i) => (
                  <li key={i}>{s}</li>
                ))}
              </ul>
              <p className="pt-1 text-slate-600 dark:text-slate-400">
                {result.professionalEvaluationAdvice}
              </p>
            </div>
          </div>
        ) : (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-8 text-center space-y-2">
            <ScanEye className="w-8 h-8 text-[#1D4ED8] dark:text-cyan-400 mx-auto" />
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">
              Visual Observation & Safety Review
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto leading-relaxed">
              Every review strictly separates visible observations, potentially
              relevant clinical patterns, and what cannot be confirmed from a
              photograph or scan without a licensed physician or radiologist.
            </p>
          </div>
        )}

        {imageHistory.length > 0 && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-5 space-y-2.5">
            <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
              Image Analysis History ({imageHistory.length})
            </h4>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {imageHistory.slice(0, 5).map((item) => (
                <div key={item.id} className="py-2.5 space-y-0.5">
                  <p className="text-xs font-semibold text-slate-900 dark:text-white">
                    {item.title}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2">
                    {item.summary}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 3. MEDICAL VIDEO ANALYSIS (Real Keyframe Extraction + Multimodal AI)
// ---------------------------------------------------------------------------
export function MedicalVideoAnalysisView({
  profile,
  assessments,
  onSaveAssessment,
}: {
  profile: MedicalProfile | null;
  assessments: MedicalAssessment[];
  onSaveAssessment: (
    item: Omit<MedicalAssessment, "id" | "ownerId" | "createdAt" | "updatedAt">
  ) => Promise<void>;
}) {
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [videoUrl, setVideoUrl] = useState("");
  const [extractedFrames, setExtractedFrames] = useState<
    Array<{ file: File; previewUrl: string }>
  >([]);
  const [focusArea, setFocusArea] = useState("Movement / Range of Motion");
  const [notes, setNotes] = useState("");
  const [loading, setLoading] = useState(false);
  const [statusMsg, setStatusMsg] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<MedicalVideoAnalysisResult | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const handleUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    setVideoFile(f);
    setVideoUrl(URL.createObjectURL(f));
    setExtractedFrames([]);
    setResult(null);
    setError(null);
    e.target.value = "";
  };

  const handleAnalyze = async () => {
    if (!videoFile || !videoUrl || loading) return;
    setLoading(true);
    setError(null);
    setStatusMsg("Extracting sequential video frames...");
    try {
      const frames = await extractKeyframesFromVideoSource(videoUrl, 6);
      if (frames.length === 0) {
        throw new Error(
          "This video codec could not be decoded in your browser. Please upload a standard MP4 or WebM clip so frames can be analyzed honestly without guessing."
        );
      }
      setExtractedFrames(
        frames.map((file) => ({ file, previewUrl: URL.createObjectURL(file) }))
      );
      setStatusMsg(`Analyzing ${frames.length} chronological keyframes...`);
      const res = await analyzeMedicalVideoFrames({
        frames,
        focusArea,
        notes: notes.trim(),
        profileSummary: buildProfileSummary(profile),
      });
      setResult(res);
      await onSaveAssessment({
        kind: "video",
        title: `Video Review: ${focusArea}`,
        summary: res.videoSummary,
        urgencyLevel: res.urgencyLevel,
        findings: [...res.observedPatterns, ...res.changesAcrossFrames],
        warningSigns: res.potentialConcerns,
        nextSteps: res.recommendedNextSteps,
        metadata: {
          focusArea,
          fileName: videoFile.name,
          frameCount: res.frameCountAnalyzed,
        },
        allowAiAccess: true,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Video analysis failed.");
    } finally {
      setLoading(false);
      setStatusMsg("");
    }
  };

  const videoHistory = assessments.filter((a) => a.kind === "video");

  return (
    <div className="grid grid-cols-1 xl:grid-cols-[410px_1fr] gap-6 items-start">
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-5 space-y-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
            Medical Video Analysis
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Frame-by-frame multimodal inspection of movement, tremors, wounds,
            or swelling
          </p>
        </div>

        <input
          ref={inputRef}
          type="file"
          accept="video/mp4,video/webm,video/quicktime"
          onChange={handleUpload}
          className="hidden"
        />

        {videoUrl ? (
          <div className="relative rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-black">
            <video src={videoUrl} controls className="w-full max-h-52" />
            <button
              type="button"
              onClick={() => {
                setVideoFile(null);
                setVideoUrl("");
                setExtractedFrames([]);
              }}
              className="absolute top-2 right-2 p-1.5 rounded-lg bg-black/75 text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="w-full py-10 px-4 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 hover:border-[#1D4ED8] text-xs text-slate-600 dark:text-slate-400 flex flex-col items-center gap-2 cursor-pointer"
          >
            <Film className="w-5 h-5 text-[#1D4ED8] dark:text-cyan-400" />
            <span className="font-medium text-slate-800 dark:text-slate-200">
              Upload Short Medical Video Clip
            </span>
            <span>MP4, WebM, or MOV · Extracts up to 6 chronological frames</span>
          </button>
        )}

        <div className="space-y-3 text-xs">
          <div className="space-y-1">
            <label className="font-medium text-slate-600 dark:text-slate-400">
              Observation Focus
            </label>
            <select
              value={focusArea}
              onChange={(e) => setFocusArea(e.target.value)}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1220] px-3 py-2 text-slate-900 dark:text-white"
            >
              <option>Movement / Range of Motion</option>
              <option>Hand or Limb Tremor</option>
              <option>Walking / Gait Pattern</option>
              <option>Skin Condition / Rash Progression</option>
              <option>Visible Wound or Swelling</option>
              <option>Other Physical Symptom</option>
            </select>
          </div>

          <textarea
            rows={3}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Describe what you are demonstrating in the video, pain points, or when it started..."
            className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1220] p-3 text-slate-900 dark:text-white"
          />
        </div>

        {error && (
          <div className="rounded-lg border border-red-300 dark:border-red-500/30 bg-red-50 dark:bg-red-950/40 p-3 text-xs text-red-700 dark:text-red-300">
            {error}
          </div>
        )}

        <button
          type="button"
          onClick={handleAnalyze}
          disabled={!videoFile || loading}
          className="w-full py-2.5 px-4 rounded-lg bg-[#1D4ED8] hover:bg-blue-700 text-white text-sm font-semibold disabled:opacity-40 inline-flex items-center justify-center gap-2 cursor-pointer"
        >
          {loading ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>{statusMsg || "Analyzing Video..."}</span>
            </>
          ) : (
            <>
              <Film className="w-4 h-4" />
              <span>Extract Frames & Analyze</span>
            </>
          )}
        </button>
      </section>

      <section className="space-y-5">
        {extractedFrames.length > 0 && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-4 space-y-2.5">
            <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Analyzed Chronological Keyframes ({extractedFrames.length})
            </p>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
              {extractedFrames.map((f, idx) => (
                <div
                  key={f.previewUrl}
                  className="aspect-video rounded-md overflow-hidden border border-slate-200 dark:border-slate-700"
                >
                  <img
                    src={f.previewUrl}
                    alt={`Video frame ${idx + 1}`}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
              ))}
            </div>
          </div>
        )}

        {result ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-6 space-y-4">
            {(result.emergencyAlert || result.urgencyLevel === "emergency") && (
              <EmergencyEscalationBanner guidance={result.emergencyGuidance} />
            )}

            <div className="border-b border-slate-100 dark:border-slate-800 pb-3 space-y-1">
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                Video Frame Assessment ({result.frameCountAnalyzed} frames)
              </h3>
              <UrgencyTextIndicator level={result.urgencyLevel} />
            </div>

            <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
              {result.videoSummary}
            </p>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-4 space-y-1.5">
                <h4 className="font-semibold text-slate-900 dark:text-white">
                  Observed Visual Patterns
                </h4>
                <ul className="list-disc pl-4 space-y-1 text-slate-700 dark:text-slate-300">
                  {result.observedPatterns.map((p, i) => (
                    <li key={i}>{p}</li>
                  ))}
                </ul>
              </div>
              <div className="rounded-lg border border-blue-200 dark:border-blue-500/30 bg-blue-50/40 dark:bg-blue-950/20 p-4 space-y-1.5">
                <h4 className="font-semibold text-[#1D4ED8] dark:text-cyan-300">
                  Changes Across Frames
                </h4>
                <ul className="list-disc pl-4 space-y-1 text-slate-700 dark:text-slate-300">
                  {result.changesAcrossFrames.map((c, i) => (
                    <li key={i}>{c}</li>
                  ))}
                </ul>
              </div>
              <div className="rounded-lg border border-amber-200 dark:border-amber-500/30 bg-amber-50/40 dark:bg-amber-950/20 p-4 space-y-1.5">
                <h4 className="font-semibold text-amber-900 dark:text-amber-300">
                  Potential Concerns
                </h4>
                <ul className="list-disc pl-4 space-y-1 text-amber-950/90 dark:text-amber-200/90">
                  {result.potentialConcerns.map((c, i) => (
                    <li key={i}>{c}</li>
                  ))}
                </ul>
              </div>
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 p-4 space-y-1.5">
                <h4 className="font-semibold text-slate-900 dark:text-white">
                  Video Analysis Limitations
                </h4>
                <ul className="list-disc pl-4 space-y-1 text-slate-600 dark:text-slate-300">
                  {result.limitations.map((l, i) => (
                    <li key={i}>{l}</li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="space-y-1.5 text-xs">
              <h4 className="font-semibold text-slate-900 dark:text-white">
                Recommended Next Steps
              </h4>
              <ul className="list-disc pl-4 space-y-1 text-slate-700 dark:text-slate-300">
                {result.recommendedNextSteps.map((s, i) => (
                  <li key={i}>{s}</li>
                ))}
              </ul>
            </div>
          </div>
        ) : (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-8 text-center space-y-2">
            <Film className="w-8 h-8 text-[#1D4ED8] dark:text-cyan-400 mx-auto" />
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">
              Multimodal Frame Extraction & Review
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto leading-relaxed">
              Metis samples chronological keyframes directly from your clip and
              identifies visible motion or surface changes while transparently
              noting what requires an in-person clinical exam.
            </p>
          </div>
        )}

        {videoHistory.length > 0 && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-5 space-y-2.5">
            <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
              Past Video Reviews ({videoHistory.length})
            </h4>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {videoHistory.slice(0, 4).map((v) => (
                <div key={v.id} className="py-2 text-xs">
                  <p className="font-semibold text-slate-900 dark:text-white">
                    {v.title}
                  </p>
                  <p className="text-slate-500 dark:text-slate-400 line-clamp-2">
                    {v.summary}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 4. MEDICAL REPORT & LAB DOCUMENT ANALYZER
// ---------------------------------------------------------------------------
export function LabReportAnalyzerView({
  profile,
  onSaveRecord,
  onSendToReportGenerator,
}: {
  profile: MedicalProfile | null;
  onSaveRecord: (
    rec: Omit<HealthRecord, "id" | "ownerId" | "createdAt" | "updatedAt">
  ) => Promise<void>;
  onSendToReportGenerator: (contextText: string) => void;
}) {
  const [docFile, setDocFile] = useState<File | null>(null);
  const [pastedText, setPastedText] = useState("");
  const [reportCategory, setReportCategory] = useState("Blood Test / CBC");
  const [age, setAge] = useState(profile?.age ? String(profile.age) : "");
  const [sex, setSex] = useState(profile?.biologicalSex || "");
  const [pregnancyStatus, setPregnancyStatus] = useState("Not applicable");
  const [notes, setNotes] = useState("");
  const [loading, setLoading] = useState(false);
  const [savedToVault, setSavedToVault] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<LabReportAnalysisResult | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const handleAnalyze = async () => {
    if ((!docFile && !pastedText.trim()) || loading) return;
    setLoading(true);
    setError(null);
    setSavedToVault(false);
    try {
      const res = await analyzeMedicalReportDocument({
        document: docFile,
        pastedText: pastedText.trim(),
        reportCategory,
        age: age.trim(),
        sex: sex.trim(),
        pregnancyStatus:
          pregnancyStatus !== "Not applicable" ? pregnancyStatus : "",
        notes: notes.trim(),
      });
      setResult(res);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Medical report analysis failed."
      );
    } finally {
      setLoading(false);
    }
  };

  const handleSaveToRecords = async () => {
    if (!result || savedToVault) return;
    await onSaveRecord({
      title: `${result.documentType || reportCategory}${docFile ? ` (${docFile.name})` : ""}`,
      category: reportCategory.toLowerCase().includes("prescription")
        ? "prescription"
        : reportCategory.toLowerCase().includes("radiology") ||
            reportCategory.toLowerCase().includes("ecg")
          ? "imaging"
          : "lab_report",
      recordDate: new Date().toISOString().slice(0, 10),
      fileName: docFile?.name || "",
      mimeType: docFile?.type || "text/plain",
      summary: result.plainLanguageSummary,
      extractedMetrics: result.metrics,
      notes: result.clinicalContextNotes,
      allowAiAccess: true,
    });
    setSavedToVault(true);
  };

  const statusLabel = (
    status: "within_range" | "below_range" | "above_range" | "needs_context"
  ) => {
    if (status === "within_range")
      return {
        text: "Within Range",
        cls: "text-emerald-700 dark:text-emerald-400",
      };
    if (status === "below_range")
      return { text: "Below Range", cls: "text-amber-700 dark:text-amber-400" };
    if (status === "above_range")
      return { text: "Above Range", cls: "text-red-700 dark:text-red-400" };
    return { text: "Needs Context", cls: "text-blue-700 dark:text-cyan-400" };
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 xl:grid-cols-[390px_1fr] gap-6 items-start">
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-5 space-y-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
              Medical Report Analyzer
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Upload CBC, Lipid, LFT, KFT, Thyroid, Diabetes, Urine, ECG,
              Radiology, or Prescription PDFs/Images
            </p>
          </div>

          <input
            ref={inputRef}
            type="file"
            accept="application/pdf,image/jpeg,image/jpg,image/png,image/webp,text/plain"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) {
                setDocFile(f);
                setError(null);
              }
              e.target.value = "";
            }}
            className="hidden"
          />

          {docFile ? (
            <div className="flex items-center justify-between gap-2 p-3 rounded-lg border border-blue-200 dark:border-blue-500/30 bg-blue-50/50 dark:bg-blue-950/30 text-xs">
              <div className="min-w-0">
                <p className="font-semibold text-slate-900 dark:text-white truncate">
                  {docFile.name}
                </p>
                <p className="text-slate-500 dark:text-slate-400 font-mono">
                  {(docFile.size / 1024).toFixed(0)} KB · {docFile.type || "file"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDocFile(null)}
                className="p-1 rounded text-slate-500 hover:text-red-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="w-full py-7 px-4 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 hover:border-[#1D4ED8] text-xs text-slate-600 dark:text-slate-400 flex flex-col items-center gap-1.5 cursor-pointer"
            >
              <Upload className="w-5 h-5 text-[#1D4ED8] dark:text-cyan-400" />
              <span className="font-medium text-slate-800 dark:text-slate-200">
                Upload PDF, JPG, PNG Report
              </span>
              <span>Preserves exact report units & reference ranges</span>
            </button>
          )}

          <div className="space-y-1 text-xs">
            <label className="font-medium text-slate-600 dark:text-slate-400">
              Or Paste Lab Values / Report Text
            </label>
            <textarea
              rows={3}
              value={pastedText}
              onChange={(e) => setPastedText(e.target.value)}
              placeholder="e.g. Hemoglobin 11.4 g/dL (Ref 12.0-15.5), HbA1c 6.1%, TSH 4.8 mIU/L..."
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1220] p-2.5 text-slate-900 dark:text-white"
            />
          </div>

          <div className="space-y-3 text-xs">
            <select
              value={reportCategory}
              onChange={(e) => setReportCategory(e.target.value)}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1220] px-3 py-2 text-slate-900 dark:text-white"
            >
              <option>Blood Test / CBC</option>
              <option>Lipid Profile</option>
              <option>Liver Function Test (LFT)</option>
              <option>Kidney Function Test (KFT)</option>
              <option>Thyroid Panel (TSH / T3 / T4)</option>
              <option>Diabetes / HbA1c / Glucose</option>
              <option>Urine Test</option>
              <option>ECG / Cardiology Report</option>
              <option>Radiology / Imaging Report</option>
              <option>Prescription Document</option>
              <option>Other Medical Report</option>
            </select>

            <div className="grid grid-cols-3 gap-2">
              <input
                type="number"
                value={age}
                onChange={(e) => setAge(e.target.value)}
                placeholder="Age"
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1220] px-2.5 py-2 text-slate-900 dark:text-white"
              />
              <input
                type="text"
                value={sex}
                onChange={(e) => setSex(e.target.value)}
                placeholder="Sex"
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1220] px-2.5 py-2 text-slate-900 dark:text-white"
              />
              <select
                value={pregnancyStatus}
                onChange={(e) => setPregnancyStatus(e.target.value)}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1220] px-2 py-2 text-slate-900 dark:text-white"
              >
                <option>Not applicable</option>
                <option>Not pregnant</option>
                <option>Pregnant</option>
                <option>Postpartum</option>
              </select>
            </div>

            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Fasting status or reason for test (optional)"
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
            onClick={handleAnalyze}
            disabled={(!docFile && !pastedText.trim()) || loading}
            className="w-full py-2.5 px-4 rounded-lg bg-[#1D4ED8] hover:bg-blue-700 text-white text-sm font-semibold disabled:opacity-40 inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Extracting & Interpreting...</span>
              </>
            ) : (
              <>
                <FileSearch className="w-4 h-4" />
                <span>Analyze Medical Report</span>
              </>
            )}
          </button>
        </section>

        <section className="space-y-5">
          {result ? (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-6 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
                <div className="space-y-1">
                  <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                    {result.documentType}
                  </h3>
                  <UrgencyTextIndicator level={result.urgencyLevel} />
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={handleSaveToRecords}
                    disabled={savedToVault}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1D4ED8] text-white text-xs font-semibold hover:bg-blue-700 disabled:bg-emerald-600 cursor-pointer"
                  >
                    {savedToVault ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        <span>Saved to Health Records</span>
                      </>
                    ) : (
                      <span>Save to Health Records</span>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onSendToReportGenerator(
                        `Lab Report: ${result.documentType}\nSummary: ${result.plainLanguageSummary}\nExtracted Metrics:\n${result.metrics.map((m) => `- ${m.testName}: ${m.measuredValue} ${m.unit} (Ref: ${m.referenceRange}) [${m.status}]`).join("\n")}`
                      )
                    }
                    className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    Generate PDF Brief
                  </button>
                </div>
              </div>

              <div className="rounded-lg border border-blue-200/80 dark:border-blue-500/20 bg-blue-50/50 dark:bg-blue-950/20 p-4 space-y-1">
                <p className="text-xs font-semibold text-[#1D4ED8] dark:text-cyan-400">
                  Plain-Language Summary
                </p>
                <p className="text-sm text-slate-800 dark:text-slate-200 leading-relaxed">
                  {result.plainLanguageSummary}
                </p>
              </div>

              {result.metrics.length > 0 && (
                <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="bg-slate-50 dark:bg-slate-900/70 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400">
                        <th className="py-2.5 px-3 font-semibold">Test Name</th>
                        <th className="py-2.5 px-3 font-semibold text-right">
                          Measured Value
                        </th>
                        <th className="py-2.5 px-3 font-semibold">
                          Reference Range
                        </th>
                        <th className="py-2.5 px-3 font-semibold">Status</th>
                        <th className="py-2.5 px-3 font-semibold">
                          Clinical Significance
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {result.metrics.map((m, i) => {
                        const st = statusLabel(m.status);
                        return (
                          <tr
                            key={`${m.testName}-${i}`}
                            className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30"
                          >
                            <td className="py-2.5 px-3 font-medium text-slate-900 dark:text-white">
                              {m.testName}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                              {m.measuredValue} {m.unit}
                            </td>
                            <td className="py-2.5 px-3 font-mono tabular-nums text-slate-600 dark:text-slate-400 whitespace-nowrap">
                              {m.referenceRange}
                            </td>
                            <td className={`py-2.5 px-3 font-semibold whitespace-nowrap ${st.cls}`}>
                              {st.text}
                            </td>
                            <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300 leading-relaxed">
                              {m.clinicalSignificance}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <div className="rounded-lg border border-amber-200 dark:border-amber-500/30 bg-amber-50/40 dark:bg-amber-950/20 p-4 space-y-1.5">
                  <h4 className="font-semibold text-amber-900 dark:text-amber-300">
                    Important Abnormalities to Discuss
                  </h4>
                  {result.importantAbnormalities.length > 0 ? (
                    <ul className="list-disc pl-4 space-y-1 text-amber-950/90 dark:text-amber-200/90">
                      {result.importantAbnormalities.map((a, i) => (
                        <li key={i}>{a}</li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-slate-600 dark:text-slate-300">
                      No major abnormalities flagged in the extracted values.
                    </p>
                  )}
                </div>

                <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-4 space-y-1.5">
                  <h4 className="font-semibold text-slate-900 dark:text-white">
                    Questions to Ask Your Doctor
                  </h4>
                  <ul className="list-disc pl-4 space-y-1 text-slate-700 dark:text-slate-300">
                    {result.questionsForDoctor.map((q, i) => (
                      <li key={i}>{q}</li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="text-xs text-slate-600 dark:text-slate-400 space-y-1 border-t border-slate-100 dark:border-slate-800 pt-3">
                <p>
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    Clinical Correlation:
                  </span>{" "}
                  {result.clinicalContextNotes}
                </p>
                <p className="text-[11px]">{result.limitationsNote}</p>
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-8 text-center space-y-2">
              <FileSearch className="w-8 h-8 text-[#1D4ED8] dark:text-cyan-400 mx-auto" />
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                Understand Laboratory & Diagnostic Reports
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto leading-relaxed">
                Upload PDFs or clear photos of blood tests, thyroid panels,
                prescriptions, or radiology reports. Metis extracts measured
                values with exact units, compares report reference ranges, and
                explains findings in clear, non-alarmist language.
              </p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
