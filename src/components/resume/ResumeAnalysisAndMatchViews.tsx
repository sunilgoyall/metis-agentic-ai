import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  FileUp,
  GitCompare,
  Info,
  Loader2,
  ScanSearch,
  Sparkles,
  Target,
  Upload,
  Wand2,
} from "lucide-react";
import { useRef, useState } from "react";
import {
  analyzeResumeAtsApi,
  applyAtsRecommendationApi,
  matchResumeToJdApi,
  parseUploadedJdApi,
  parseUploadedResumeApi,
} from "../../lib/resumeApi";
import type {
  AtsAnalysisResult,
  AtsRecommendationItem,
  JobMatchResult,
  ResumeDocument,
} from "../../types/resume";

// ---------------------------------------------------------------------------
// 1. UPLOAD EXISTING RESUME VIEW (PDF + OCR, DOCX, TXT)
// ---------------------------------------------------------------------------

interface ResumeUploadViewProps {
  onImportResume: (parsed: ResumeDocument, nextView: "editor" | "ats" | "matcher") => void;
}

export function ResumeUploadView({ onImportResume }: ResumeUploadViewProps) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{
    resume: ResumeDocument;
    rawText: string;
    fileType: string;
    pageCount?: number;
    usedOcr: boolean;
    warnings: string[];
  } | null>(null);

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    setLoading(true);
    try {
      const parsed = await parseUploadedResumeApi(file);
      setResult(parsed);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not parse uploaded file.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-5">
      <div className="bg-white dark:bg-[#0D1424] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
            Upload Existing Resume
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Upload a PDF, DOCX, or TXT resume (up to 12 MB). Scanned PDFs automatically run OCR extraction, and any unreadable sections are transparently flagged.
          </p>
        </div>

        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            handleFile(e.dataTransfer.files?.[0]);
          }}
          className="border-2 border-dashed border-slate-300 dark:border-slate-700 rounded-xl p-8 text-center space-y-3 bg-slate-50/70 dark:bg-[#080D1A]"
        >
          <input
            ref={fileRef}
            type="file"
            accept=".pdf,.docx,.txt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain"
            className="hidden"
            onChange={(e) => handleFile(e.target.files?.[0])}
          />
          <FileUp className="w-8 h-8 mx-auto text-[#1D4ED8] dark:text-cyan-400" />
          <div>
            <p className="text-sm font-medium text-slate-900 dark:text-white">
              Drop your resume here or select a file
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Supported formats: PDF · DOCX · TXT · Max 12 MB
            </p>
          </div>
          <button
            type="button"
            disabled={loading}
            onClick={() => fileRef.current?.click()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-semibold disabled:opacity-60 cursor-pointer"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
            {loading ? "Extracting & Structuring Resume…" : "Choose Resume File"}
          </button>
        </div>

        {error && (
          <div className="p-3 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300">
            {error}
          </div>
        )}
      </div>

      {result && (
        <div className="bg-white dark:bg-[#0D1424] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
            <div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                {result.resume.personal.fullName || result.resume.title}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                Format: {result.fileType.toUpperCase()}
                {result.pageCount ? ` · ${result.pageCount} page(s)` : ""}
                {result.usedOcr ? " · Gemini OCR Used" : " · Direct Text Extraction"}
                {" · "}
                {result.resume.experience.length} experience · {result.resume.projects.length} projects ·{" "}
                {result.resume.education.length} education
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => onImportResume(result.resume, "editor")}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                Open in Live Editor <ArrowRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onImportResume(result.resume, "ats")}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#1D4ED8]/30 dark:border-cyan-400/30 text-[#1D4ED8] dark:text-cyan-300 text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                Run ATS Analysis
              </button>
              <button
                type="button"
                onClick={() => onImportResume(result.resume, "matcher")}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer whitespace-nowrap"
              >
                Tailor to Job Description
              </button>
            </div>
          </div>

          {result.warnings.length > 0 && (
            <div className="p-3 rounded-lg border border-amber-200 dark:border-amber-900/60 bg-amber-50/80 dark:bg-amber-950/25 text-xs text-amber-900 dark:text-amber-200 space-y-1">
              <p className="font-semibold flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5" /> Extraction Notes (Please Review)
              </p>
              {result.warnings.map((w, i) => (
                <p key={i}>• {w}</p>
              ))}
            </div>
          )}

          <div>
            <p className="text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
              Extracted Raw Text Preview
            </p>
            <pre className="max-h-56 overflow-auto p-3 rounded-lg bg-slate-50 dark:bg-[#080D1A] border border-slate-200 dark:border-slate-800 text-[11px] text-slate-700 dark:text-slate-300 whitespace-pre-wrap font-mono">
              {result.rawText.slice(0, 4500)}
              {result.rawText.length > 4500 ? "\n\n... (truncated preview; full text structured into resume)" : ""}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// 2. ATS RESUME ANALYZER VIEW
// ---------------------------------------------------------------------------

interface AtsAnalyzerViewProps {
  resume: ResumeDocument;
  onUpdateResume: (next: ResumeDocument) => void;
  onScoreUpdated: (score: number) => void;
}

export function AtsAnalyzerView({
  resume,
  onUpdateResume,
  onScoreUpdated,
}: AtsAnalyzerViewProps) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [targetRole, setTargetRole] = useState(resume.targetRole || resume.roleCategory || "");
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [applyingId, setApplyingId] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<AtsAnalysisResult | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const runAnalysis = async (resumeToCheck: ResumeDocument = resume) => {
    setError(null);
    setNotice(null);
    setLoading(true);
    try {
      const { analysis: res } = await analyzeResumeAtsApi({
        resume: resumeToCheck,
        targetRole,
      });
      setAnalysis(res);
      onScoreUpdated(res.overallScore);
    } catch (err) {
      setError(err instanceof Error ? err.message : "ATS analysis failed.");
    } finally {
      setLoading(false);
    }
  };

  const handleUploadAndAnalyze = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    setUploading(true);
    try {
      const parsed = await parseUploadedResumeApi(file);
      onUpdateResume(parsed.resume);
      await runAnalysis(parsed.resume);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not upload and analyze resume.");
    } finally {
      setUploading(false);
    }
  };

  const handleApplyRecommendation = async (rec: AtsRecommendationItem) => {
    setError(null);
    setNotice(null);
    setApplyingId(rec.id);
    try {
      const res = await applyAtsRecommendationApi(resume, rec);
      onUpdateResume(res.resume);
      setNotice(res.changeSummary);
      setAnalysis((prev) =>
        prev
          ? {
              ...prev,
              recommendations: prev.recommendations.map((r) =>
                r.id === rec.id ? { ...r, applied: true } : r
              ),
            }
          : prev
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not apply recommendation.");
    } finally {
      setApplyingId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-white dark:bg-[#0D1424] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <ScanSearch className="w-5 h-5 text-[#1D4ED8] dark:text-cyan-400" />
              ATS Resume Compatibility Analyzer
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Active resume: <span className="font-medium text-slate-800 dark:text-slate-200">{resume.title}</span>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileRef}
              type="file"
              accept=".pdf,.docx,.txt"
              className="hidden"
              onChange={(e) => handleUploadAndAnalyze(e.target.files?.[0])}
            />
            <button
              type="button"
              disabled={uploading || loading}
              onClick={() => fileRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-[#1D4ED8] cursor-pointer whitespace-nowrap"
            >
              {uploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
              Upload Different Resume
            </button>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          <input
            value={targetRole}
            onChange={(e) => setTargetRole(e.target.value)}
            placeholder="Target role for ATS keyword check (e.g. Backend Software Engineer, Data Analyst)"
            className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1120] px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
          />
          <button
            type="button"
            disabled={loading}
            onClick={() => runAnalysis(resume)}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-semibold disabled:opacity-60 cursor-pointer whitespace-nowrap"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
            {loading ? "Analyzing ATS Structure…" : "Run ATS Compatibility Audit"}
          </button>
        </div>

        <div className="flex items-start gap-2 text-[11px] text-slate-500 dark:text-slate-400">
          <Info className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#1D4ED8] dark:text-cyan-400" />
          <span>
            Scores are internal heuristic assessments of formatting, section structure, and keyword clarity—not a guaranteed score from an external employer's ATS.
          </span>
        </div>

        {error && (
          <div className="p-3 rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300">
            {error}
          </div>
        )}
        {notice && (
          <div className="p-3 rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/30 text-xs text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{notice}</span>
          </div>
        )}
      </div>

      {analysis && (
        <div className="space-y-5">
          {/* Score Overview + 7 Categories */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-4 bg-white dark:bg-[#0D1424] border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between space-y-4">
              <div>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Internal Heuristic ATS Score
                </p>
                <div className="mt-2 flex items-baseline gap-2">
                  <span className="text-4xl font-bold text-[#1D4ED8] dark:text-cyan-400 tabular-nums">
                    {analysis.overallScore}
                  </span>
                  <span className="text-sm text-slate-400 tabular-nums">/ 100</span>
                </div>
                <div className="mt-3 h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#1D4ED8] dark:bg-cyan-400 transition-all"
                    style={{ width: `${analysis.overallScore}%` }}
                  />
                </div>
                <p className="mt-3 text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                  {analysis.verdict}
                </p>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 pt-3 border-t border-slate-100 dark:border-slate-800">
                {analysis.disclaimer}
              </p>
            </div>

            <div className="lg:col-span-8 bg-white dark:bg-[#0D1424] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3.5">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                7-Category Heuristic Breakdown
              </h3>
              <div className="space-y-3">
                {analysis.categories.map((cat) => (
                  <div key={cat.key} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-800 dark:text-slate-200">
                        {cat.label}
                      </span>
                      <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                        {cat.score}/100 · {cat.status.replace("_", " ")}
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          cat.score >= 80
                            ? "bg-emerald-600"
                            : cat.score >= 60
                              ? "bg-[#1D4ED8] dark:bg-cyan-400"
                              : "bg-amber-600"
                        }`}
                        style={{ width: `${cat.score}%` }}
                      />
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">{cat.summary}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Strengths & Parsing Risks */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="bg-white dark:bg-[#0D1424] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-2.5">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Verified Strengths
              </h3>
              <ul className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300">
                {analysis.strengths.map((s, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                    <span>{s}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="bg-white dark:bg-[#0D1424] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-2.5">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Potential Parsing Risks
              </h3>
              {analysis.parsingRisks.length === 0 ? (
                <p className="text-xs text-emerald-700 dark:text-emerald-400">
                  No major ATS parsing risks detected in this resume structure.
                </p>
              ) : (
                <ul className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300">
                  {analysis.parsingRisks.map((r, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                      <span>{r}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          {/* Actionable Recommendations (Apply Individually) */}
          <div className="bg-white dark:bg-[#0D1424] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Actionable Recommendations
              </h3>
              <span className="text-xs text-slate-500 tabular-nums">
                {analysis.recommendations.length} item(s)
              </span>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {analysis.recommendations.map((rec) => (
                <div key={rec.id} className="py-3.5 flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-semibold text-slate-800 dark:text-slate-200">{rec.category}</span>
                      {" · "}
                      <span
                        className={
                          rec.priority === "high"
                            ? "text-amber-700 dark:text-amber-400 font-medium"
                            : "text-slate-500"
                        }
                      >
                        {rec.priority} priority
                      </span>
                    </div>
                    <p className="text-xs font-medium text-slate-900 dark:text-white">{rec.issue}</p>
                    <p className="text-xs text-slate-600 dark:text-slate-300">{rec.recommendation}</p>
                  </div>
                  <div className="shrink-0">
                    {rec.applied ? (
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Applied
                      </span>
                    ) : rec.canAutoApply ? (
                      <button
                        type="button"
                        disabled={applyingId !== null}
                        onClick={() => handleApplyRecommendation(rec)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#1D4ED8]/35 dark:border-cyan-400/35 text-[#1D4ED8] dark:text-cyan-300 text-xs font-semibold hover:bg-[#1D4ED8]/10 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                      >
                        {applyingId === rec.id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Wand2 className="w-3.5 h-3.5" />
                        )}
                        Apply Improvement
                      </button>
                    ) : (
                      <span className="text-[11px] text-slate-500">Manual fact entry needed</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// 3. JOB DESCRIPTION MATCHER & CUSTOMIZATION ENGINE
// ---------------------------------------------------------------------------

interface JobDescriptionMatcherViewProps {
  resume: ResumeDocument;
  onSaveTailoredResume: (tailored: ResumeDocument, openCompareWithOriginal: boolean) => void;
  onReplaceActiveResume: (parsed: ResumeDocument) => void;
}

export function JobDescriptionMatcherView({
  resume,
  onSaveTailoredResume,
  onReplaceActiveResume,
}: JobDescriptionMatcherViewProps) {
  const jdFileRef = useRef<HTMLInputElement | null>(null);
  const resFileRef = useRef<HTMLInputElement | null>(null);
  const [companyName, setCompanyName] = useState(resume.targetCompany || "");
  const [targetJobTitle, setTargetJobTitle] = useState(resume.targetRole || "");
  const [jobDescription, setJobDescription] = useState("");
  const [loading, setLoading] = useState(false);
  const [parsingJd, setParsingJd] = useState(false);
  const [parsingRes, setParsingRes] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [matchResult, setMatchResult] = useState<JobMatchResult | null>(null);

  const handleUploadJd = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    setParsingJd(true);
    try {
      const parsed = await parseUploadedJdApi(file);
      setJobDescription(parsed.text);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not read Job Description file.");
    } finally {
      setParsingJd(false);
    }
  };

  const handleUploadResume = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    setParsingRes(true);
    try {
      const parsed = await parseUploadedResumeApi(file);
      onReplaceActiveResume(parsed.resume);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not parse uploaded resume.");
    } finally {
      setParsingRes(false);
    }
  };

  const handleRunMatch = async () => {
    setError(null);
    setLoading(true);
    try {
      const { result } = await matchResumeToJdApi({
        resume,
        jobDescription,
        companyName,
        targetJobTitle,
      });
      setMatchResult(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Job description matching failed.");
    } finally {
      setLoading(false);
    }
  };

  const inputCls =
    "w-full rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#0B1120] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/40";

  return (
    <div className="space-y-5">
      <div className="bg-white dark:bg-[#0D1424] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <Target className="w-5 h-5 text-[#1D4ED8] dark:text-cyan-400" />
              Tailor Resume to Job Description
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Active resume: <span className="font-medium text-slate-800 dark:text-slate-200">{resume.title}</span> · Metis never adds unverified skills to your tailored resume.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <input
              ref={resFileRef}
              type="file"
              accept=".pdf,.docx,.txt"
              className="hidden"
              onChange={(e) => handleUploadResume(e.target.files?.[0])}
            />
            <button
              type="button"
              disabled={parsingRes}
              onClick={() => resFileRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer whitespace-nowrap"
            >
              {parsingRes ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
              Upload Existing Resume
            </button>
            <input
              ref={jdFileRef}
              type="file"
              accept=".pdf,.docx,.txt"
              className="hidden"
              onChange={(e) => handleUploadJd(e.target.files?.[0])}
            />
            <button
              type="button"
              disabled={parsingJd}
              onClick={() => jdFileRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#1D4ED8]/35 dark:border-cyan-400/35 text-[#1D4ED8] dark:text-cyan-300 text-xs font-medium cursor-pointer whitespace-nowrap"
            >
              {parsingJd ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileUp className="w-3.5 h-3.5" />}
              Upload Job Description PDF / DOCX
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Target Company Name
            </label>
            <input
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              placeholder="e.g. Stripe, Atlassian, Infosys"
              className={inputCls}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Target Job Title
            </label>
            <input
              value={targetJobTitle}
              onChange={(e) => setTargetJobTitle(e.target.value)}
              placeholder="e.g. Backend Software Engineer"
              className={inputCls}
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
            Job Description (Paste full text or upload PDF/DOCX above)
          </label>
          <textarea
            rows={7}
            value={jobDescription}
            onChange={(e) => setJobDescription(e.target.value)}
            placeholder="Paste required qualifications, responsibilities, preferred skills, and tech stack from the job posting..."
            className={inputCls}
          />
        </div>

        {error && (
          <div className="p-3 rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300">
            {error}
          </div>
        )}

        <button
          type="button"
          disabled={loading || jobDescription.trim().length < 40}
          onClick={handleRunMatch}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
        >
          {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
          {loading ? "Analyzing JD & Tailoring Resume…" : "Analyze Match & Generate Customized Resume"}
        </button>
      </div>

      {matchResult && (
        <div className="space-y-5">
          {/* Summary & Action Bar */}
          <div className="bg-white dark:bg-[#0D1424] border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex items-baseline gap-3">
                <span className="text-3xl font-bold text-[#1D4ED8] dark:text-cyan-400 tabular-nums">
                  {matchResult.alignmentEstimate}%
                </span>
                <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                  Heuristic Role Alignment · {matchResult.targetJobTitle}
                  {matchResult.companyName ? ` · ${matchResult.companyName}` : ""}
                </span>
              </div>
              <p className="text-xs text-slate-700 dark:text-slate-300 max-w-2xl">
                {matchResult.roleSummary}
              </p>
              <p className="text-[11px] text-slate-500">{matchResult.disclaimer}</p>
            </div>
            <div className="flex flex-wrap gap-2 shrink-0">
              <button
                type="button"
                onClick={() => onSaveTailoredResume(matchResult.tailoredResume, true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                <GitCompare className="w-3.5 h-3.5" />
                Save & Compare Original vs Tailored
              </button>
              <button
                type="button"
                onClick={() => onSaveTailoredResume(matchResult.tailoredResume, false)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-800 dark:text-slate-200 cursor-pointer whitespace-nowrap"
              >
                Open Tailored in Editor
              </button>
            </div>
          </div>

          {/* Strict 3-Way Skill Distinction */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="bg-white dark:bg-[#0D1424] border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2.5">
              <h3 className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                1. Skills Already Demonstrated ({matchResult.demonstratedSkills.length})
              </h3>
              <p className="text-[11px] text-slate-500">
                Backed by real project or work experience evidence on your resume.
              </p>
              <ul className="space-y-2 text-xs">
                {matchResult.demonstratedSkills.map((s, i) => (
                  <li key={i} className="pb-2 border-b border-slate-100 dark:border-slate-800/80 last:border-0">
                    <span className="font-semibold text-slate-900 dark:text-white">{s.skill}</span>
                    <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">{s.evidence}</p>
                  </li>
                ))}
              </ul>
            </div>

            <div className="bg-white dark:bg-[#0D1424] border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2.5">
              <h3 className="text-xs font-semibold text-[#1D4ED8] dark:text-cyan-400">
                2. Skills Claimed Without Project Proof ({matchResult.claimedSkills.length})
              </h3>
              <p className="text-[11px] text-slate-500">
                Listed in your skills section—strengthen by adding concrete bullet examples if applicable.
              </p>
              <ul className="space-y-2 text-xs">
                {matchResult.claimedSkills.length === 0 && (
                  <li className="text-slate-500">All listed JD-relevant skills have supporting evidence.</li>
                )}
                {matchResult.claimedSkills.map((s, i) => (
                  <li key={i} className="pb-2 border-b border-slate-100 dark:border-slate-800/80 last:border-0">
                    <span className="font-semibold text-slate-900 dark:text-white">{s.skill}</span>
                    <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">{s.note}</p>
                  </li>
                ))}
              </ul>
            </div>

            <div className="bg-white dark:bg-[#0D1424] border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2.5">
              <h3 className="text-xs font-semibold text-amber-700 dark:text-amber-400">
                3. Missing Skills for Future Learning ({matchResult.missingSkillsForLearning.length})
              </h3>
              <p className="text-[11px] text-slate-500">
                Not found on your resume and NOT added to your tailored version.
              </p>
              <ul className="space-y-2 text-xs">
                {matchResult.missingSkillsForLearning.map((s, i) => (
                  <li key={i} className="pb-2 border-b border-slate-100 dark:border-slate-800/80 last:border-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-900 dark:text-white">{s.skill}</span>
                      <span className="text-[11px] text-slate-500">{s.importance}</span>
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">{s.learningTip}</p>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* Recommendations & Missing Keywords */}
          <div className="bg-white dark:bg-[#0D1424] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Targeted Improvement Guidance
            </h3>
            {matchResult.missingKeywords.length > 0 && (
              <p className="text-xs text-slate-600 dark:text-slate-300">
                <span className="font-semibold text-slate-900 dark:text-white">Notable JD terms not yet referenced: </span>
                {matchResult.missingKeywords.join(" · ")}
              </p>
            )}
            <ul className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300 list-disc pl-4">
              {matchResult.improvementRecommendations.map((rec, i) => (
                <li key={i}>{rec}</li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// 4. SIDE-BY-SIDE RESUME COMPARISON VIEW
// ---------------------------------------------------------------------------

interface ResumeCompareViewProps {
  resumes: ResumeDocument[];
  initialLeftId?: string;
  initialRightId?: string;
}

function flattenSkills(r: ResumeDocument): string[] {
  const s = r.skills;
  if (!s) return [];
  return [
    ...(s.languages || []),
    ...(s.frameworks || []),
    ...(s.databases || []),
    ...(s.cloud || []),
    ...(s.tools || []),
    ...(s.csConcepts || []),
    ...(s.other || []),
  ];
}

function flattenBullets(r: ResumeDocument): string[] {
  const expB = (r.experience || []).flatMap((e) => e.bullets || []);
  const projB = (r.projects || []).flatMap((p) => p.bullets || []);
  return [...expB, ...projB].map((b) => b.trim()).filter(Boolean);
}

export function ResumeCompareView({
  resumes,
  initialLeftId,
  initialRightId,
}: ResumeCompareViewProps) {
  const [leftId, setLeftId] = useState(initialLeftId || resumes[0]?.id || "");
  const [rightId, setRightId] = useState(
    initialRightId || resumes[1]?.id || resumes[0]?.id || ""
  );

  const left = resumes.find((r) => r.id === leftId) || resumes[0];
  const right = resumes.find((r) => r.id === rightId) || resumes[1] || resumes[0];

  if (!left || !right) {
    return (
      <div className="bg-white dark:bg-[#0D1424] border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center text-sm text-slate-500">
        Create or duplicate at least two resume versions to compare them side by side.
      </div>
    );
  }

  const leftSkills = new Set(flattenSkills(left).map((s) => s.toLowerCase()));
  const rightSkills = new Set(flattenSkills(right).map((s) => s.toLowerCase()));
  const addedSkills = flattenSkills(right).filter((s) => !leftSkills.has(s.toLowerCase()));
  const removedSkills = flattenSkills(left).filter((s) => !rightSkills.has(s.toLowerCase()));

  const leftBullets = flattenBullets(left);
  const rightBullets = flattenBullets(right);
  const leftBulletSet = new Set(leftBullets);
  const rightBulletSet = new Set(rightBullets);
  const addedOrModifiedBullets = rightBullets.filter((b) => !leftBulletSet.has(b));
  const removedOrReplacedBullets = leftBullets.filter((b) => !rightBulletSet.has(b));

  const formatChanges: string[] = [];
  if (left.style.templateId !== right.style.templateId) {
    formatChanges.push(`Template changed: ${left.style.templateId} → ${right.style.templateId}`);
  }
  if (left.style.fontFamily !== right.style.fontFamily) {
    formatChanges.push(`Font changed: ${left.style.fontFamily} → ${right.style.fontFamily}`);
  }
  if (left.sectionOrder.join(",") !== right.sectionOrder.join(",")) {
    formatChanges.push(`Section order updated: ${right.sectionOrder.join(" → ")}`);
  }

  return (
    <div className="space-y-5">
      <div className="bg-white dark:bg-[#0D1424] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <GitCompare className="w-5 h-5 text-[#1D4ED8] dark:text-cyan-400" />
              Side-by-Side Resume Comparison
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Compare your original resume against tailored or updated versions.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 w-full sm:w-auto">
            <select
              value={left.id}
              onChange={(e) => setLeftId(e.target.value)}
              aria-label="Baseline resume version"
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1120] px-3 py-1.5 text-xs font-medium text-slate-800 dark:text-slate-200"
            >
              {resumes.map((r) => (
                <option key={r.id} value={r.id}>
                  Original: {r.title}
                </option>
              ))}
            </select>
            <select
              value={right.id}
              onChange={(e) => setRightId(e.target.value)}
              aria-label="Comparison resume version"
              className="rounded-lg border border-[#1D4ED8]/40 dark:border-cyan-400/40 bg-white dark:bg-[#0B1120] px-3 py-1.5 text-xs font-medium text-slate-800 dark:text-slate-200"
            >
              {resumes.map((r) => (
                <option key={r.id} value={r.id}>
                  Compare: {r.title}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* High-Level Change Metrics */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#0B1120]">
            <p className="text-[11px] text-slate-500">New / Refined Bullets</p>
            <p className="text-lg font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
              +{addedOrModifiedBullets.length}
            </p>
          </div>
          <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#0B1120]">
            <p className="text-[11px] text-slate-500">Replaced / Removed Bullets</p>
            <p className="text-lg font-semibold text-amber-700 dark:text-amber-400 tabular-nums">
              -{removedOrReplacedBullets.length}
            </p>
          </div>
          <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#0B1120]">
            <p className="text-[11px] text-slate-500">Skill Keyword Delta</p>
            <p className="text-lg font-semibold text-[#1D4ED8] dark:text-cyan-400 tabular-nums">
              +{addedSkills.length} / -{removedSkills.length}
            </p>
          </div>
          <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#0B1120]">
            <p className="text-[11px] text-slate-500">Format & Order Updates</p>
            <p className="text-lg font-semibold text-slate-900 dark:text-white tabular-nums">
              {formatChanges.length}
            </p>
          </div>
        </div>
      </div>

      {/* Side-by-Side Summary & Bullet Diffs */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white dark:bg-[#0D1424] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <div className="pb-2 border-b border-slate-100 dark:border-slate-800">
            <p className="text-xs font-semibold text-slate-500">Baseline Version</p>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{left.title}</h3>
          </div>
          <div>
            <p className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Summary</p>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              {left.summary || "(Empty summary)"}
            </p>
          </div>
          <div>
            <p className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Experience & Project Bullets
            </p>
            <ul className="space-y-1.5 text-xs">
              {leftBullets.map((b, i) => {
                const removed = !rightBulletSet.has(b);
                return (
                  <li
                    key={i}
                    className={`p-2 rounded-md ${
                      removed
                        ? "bg-amber-50 dark:bg-amber-950/30 text-amber-950 dark:text-amber-200"
                        : "text-slate-700 dark:text-slate-300"
                    }`}
                  >
                    {removed ? "− " : "• "}
                    {b}
                  </li>
                );
              })}
            </ul>
          </div>
        </div>

        <div className="bg-white dark:bg-[#0D1424] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <div className="pb-2 border-b border-slate-100 dark:border-slate-800">
            <p className="text-xs font-semibold text-[#1D4ED8] dark:text-cyan-400">Updated / Tailored Version</p>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{right.title}</h3>
          </div>
          <div>
            <p className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Summary</p>
            <p
              className={`text-xs leading-relaxed p-2 rounded-md ${
                left.summary !== right.summary
                  ? "bg-emerald-50 dark:bg-emerald-950/30 text-emerald-950 dark:text-emerald-200"
                  : "text-slate-600 dark:text-slate-300"
              }`}
            >
              {right.summary || "(Empty summary)"}
            </p>
          </div>
          <div>
            <p className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Experience & Project Bullets
            </p>
            <ul className="space-y-1.5 text-xs">
              {rightBullets.map((b, i) => {
                const added = !leftBulletSet.has(b);
                return (
                  <li
                    key={i}
                    className={`p-2 rounded-md ${
                      added
                        ? "bg-emerald-50 dark:bg-emerald-950/30 text-emerald-950 dark:text-emerald-200"
                        : "text-slate-700 dark:text-slate-300"
                    }`}
                  >
                    {added ? "+ " : "• "}
                    {b}
                  </li>
                );
              })}
            </ul>
          </div>
          {formatChanges.length > 0 && (
            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1">
              <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Formatting & Layout Changes
              </p>
              {formatChanges.map((fc, i) => (
                <p key={i} className="text-xs text-slate-600 dark:text-slate-400">
                  • {fc}
                </p>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
