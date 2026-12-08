import {
  Award,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Compass,
  Download,
  FileText,
  Info,
  Loader2,
  Mail,
  MessageSquare,
  Save,
  Sparkles,
  Trash2,
} from "lucide-react";
import { useState } from "react";
import {
  downloadVerifiedExport,
  evaluateMockAnswerApi,
  exportCoverLetterVerifiedApi,
  generateCoverLetterApi,
  generateInterviewPrepApi,
  generateSummariesApi,
  recommendSkillsApi,
} from "../../lib/resumeApi";
import type {
  CoverLetterRecord,
  CoverLetterTone,
  InterviewPrepResult,
  MockInterviewEvaluation,
  ResumeDocument,
  SkillsRecommendationResult,
  SummaryVariation,
} from "../../types/resume";

// ---------------------------------------------------------------------------
// 1. AI COVER LETTER GENERATOR (5 Tones, Editable, Verified PDF & DOCX Export)
// ---------------------------------------------------------------------------

interface CoverLetterGeneratorViewProps {
  resume: ResumeDocument;
  savedLetters: CoverLetterRecord[];
  onSaveLetter: (letter: CoverLetterRecord) => void;
  onDeleteLetter: (id: string) => void;
}

const TONE_OPTIONS: Array<{ value: CoverLetterTone; label: string }> = [
  { value: "professional", label: "Professional" },
  { value: "formal", label: "Formal" },
  { value: "concise", label: "Concise" },
  { value: "confident", label: "Confident" },
  { value: "entry_level", label: "Entry-Level / Fresher" },
];

export function CoverLetterGeneratorView({
  resume,
  savedLetters,
  onSaveLetter,
  onDeleteLetter,
}: CoverLetterGeneratorViewProps) {
  const [companyName, setCompanyName] = useState(resume.targetCompany || "");
  const [targetRole, setTargetRole] = useState(resume.targetRole || "");
  const [tone, setTone] = useState<CoverLetterTone>("professional");
  const [jobDescription, setJobDescription] = useState("");
  const [relevantExperience, setRelevantExperience] = useState("");
  const [specificAchievements, setSpecificAchievements] = useState("");

  const [activeLetter, setActiveLetter] = useState<CoverLetterRecord | null>(
    savedLetters[0] || null
  );
  const [highlights, setHighlights] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState<"pdf" | "docx" | null>(null);
  const [savedFeedback, setSavedFeedback] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleGenerate = async () => {
    setError(null);
    setLoading(true);
    try {
      const res = await generateCoverLetterApi({
        resume,
        jobDescription,
        companyName,
        targetRole,
        relevantExperience,
        specificAchievements,
        tone,
      });
      setActiveLetter(res.coverLetter);
      setHighlights(res.highlightsUsed || []);
      onSaveLetter(res.coverLetter);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Cover letter generation failed.");
    } finally {
      setLoading(false);
    }
  };

  const handleExport = async (format: "pdf" | "docx") => {
    if (!activeLetter?.content.trim()) return;
    setError(null);
    setExporting(format);
    try {
      const contactLine = [
        resume.personal.email,
        resume.personal.phone,
        resume.personal.location,
        resume.personal.linkedin,
      ]
        .filter(Boolean)
        .join(" | ");
      const verified = await exportCoverLetterVerifiedApi({
        title: activeLetter.title,
        senderName: resume.personal.fullName,
        senderContact: contactLine,
        content: activeLetter.content,
        format,
      });
      downloadVerifiedExport(verified);
    } catch (err) {
      setError(err instanceof Error ? err.message : `Could not export ${format.toUpperCase()}.`);
    } finally {
      setExporting(null);
    }
  };

  const inputCls =
    "w-full rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#0B1120] px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/40";

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      {/* Left: Inputs */}
      <div className="lg:col-span-5 bg-white dark:bg-[#0D1424] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3.5">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <Mail className="w-4 h-4 text-[#1D4ED8] dark:text-cyan-400" />
            AI Cover Letter Generator
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Grounded in <span className="font-medium text-slate-700 dark:text-slate-300">{resume.title}</span>. Never fabricates experience or company facts.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Company Name
            </label>
            <input
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              placeholder="Acme Corp"
              className={inputCls}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Target Job Role
            </label>
            <input
              value={targetRole}
              onChange={(e) => setTargetRole(e.target.value)}
              placeholder="Software Engineer"
              className={inputCls}
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
            Tone
          </label>
          <div className="flex flex-wrap gap-1.5">
            {TONE_OPTIONS.map((t) => (
              <button
                key={t.value}
                type="button"
                onClick={() => setTone(t.value)}
                className={`px-2.5 py-1.5 rounded-md text-xs font-medium cursor-pointer transition-colors ${
                  tone === t.value
                    ? "bg-[#1D4ED8] text-white"
                    : "border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-[#1D4ED8]"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
            Job Description
          </label>
          <textarea
            rows={4}
            value={jobDescription}
            onChange={(e) => setJobDescription(e.target.value)}
            placeholder="Paste key responsibilities and requirements..."
            className={inputCls}
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
            Specific Experience to Emphasize (optional)
          </label>
          <textarea
            rows={2}
            value={relevantExperience}
            onChange={(e) => setRelevantExperience(e.target.value)}
            placeholder="Any specific project or domain overlap you want highlighted"
            className={inputCls}
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
            Verified Achievements (optional)
          </label>
          <input
            value={specificAchievements}
            onChange={(e) => setSpecificAchievements(e.target.value)}
            placeholder="Real outcomes or awards"
            className={inputCls}
          />
        </div>

        {error && (
          <div className="p-2.5 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
            {error}
          </div>
        )}

        <button
          type="button"
          disabled={loading}
          onClick={handleGenerate}
          className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-semibold disabled:opacity-60 cursor-pointer"
        >
          {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
          {loading ? "Drafting Personalized Letter…" : "Generate Cover Letter"}
        </button>

        {savedLetters.length > 0 && (
          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
            <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Saved Cover Letters ({savedLetters.length})
            </p>
            <div className="space-y-1.5 max-h-44 overflow-y-auto">
              {savedLetters.map((letter) => (
                <div
                  key={letter.id}
                  className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg border text-xs ${
                    activeLetter?.id === letter.id
                      ? "border-[#1D4ED8] bg-[#1D4ED8]/5 dark:bg-cyan-500/10"
                      : "border-slate-200 dark:border-slate-800"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setActiveLetter(letter)}
                    className="flex-1 text-left truncate font-medium text-slate-800 dark:text-slate-200 cursor-pointer"
                  >
                    {letter.title}
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteLetter(letter.id)}
                    aria-label="Delete cover letter"
                    className="text-slate-400 hover:text-red-600 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Right: Editable Preview & Verified Export */}
      <div className="lg:col-span-7 bg-white dark:bg-[#0D1424] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
          <input
            value={activeLetter?.title || "Cover Letter Draft"}
            onChange={(e) =>
              activeLetter && setActiveLetter({ ...activeLetter, title: e.target.value, updatedAt: Date.now() })
            }
            disabled={!activeLetter}
            className="text-sm font-semibold text-slate-900 dark:text-white bg-transparent focus:outline-none min-w-[200px]"
          />
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={!activeLetter}
              onClick={() => {
                if (!activeLetter) return;
                onSaveLetter({ ...activeLetter, updatedAt: Date.now() });
                setSavedFeedback(true);
                window.setTimeout(() => setSavedFeedback(false), 2000);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 disabled:opacity-40 cursor-pointer"
            >
              {savedFeedback ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Save className="w-3.5 h-3.5" />}
              {savedFeedback ? "Saved" : "Save"}
            </button>
            <button
              type="button"
              disabled={!activeLetter?.content || exporting !== null}
              onClick={() => handleExport("pdf")}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-semibold disabled:opacity-40 cursor-pointer"
            >
              {exporting === "pdf" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
              Export PDF
            </button>
            <button
              type="button"
              disabled={!activeLetter?.content || exporting !== null}
              onClick={() => handleExport("docx")}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#1D4ED8]/35 dark:border-cyan-400/35 text-[#1D4ED8] dark:text-cyan-300 text-xs font-semibold disabled:opacity-40 cursor-pointer"
            >
              {exporting === "docx" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileText className="w-3.5 h-3.5" />}
              Export DOCX
            </button>
          </div>
        </div>

        {activeLetter ? (
          <>
            <textarea
              rows={18}
              value={activeLetter.content}
              onChange={(e) =>
                setActiveLetter({ ...activeLetter, content: e.target.value, updatedAt: Date.now() })
              }
              className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-[#080D1A] p-4 text-sm leading-relaxed text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/30"
            />
            {highlights.length > 0 && (
              <div className="text-xs text-slate-600 dark:text-slate-400 space-y-1">
                <p className="font-semibold text-slate-800 dark:text-slate-200">
                  Real Resume Facts Woven Into This Letter:
                </p>
                <ul className="list-disc pl-4 space-y-0.5">
                  {highlights.map((h, i) => (
                    <li key={i}>{h}</li>
                  ))}
                </ul>
              </div>
            )}
          </>
        ) : (
          <div className="py-24 text-center text-xs text-slate-500">
            Enter a target company and role on the left to generate a personalized, authentic cover letter ready for PDF or DOCX export.
          </div>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 2. STANDALONE PROFESSIONAL SUMMARY GENERATOR (5 Variations)
// ---------------------------------------------------------------------------

interface SummaryGeneratorViewProps {
  resume: ResumeDocument;
  onInsertSummary: (summaryText: string) => void;
}

export function SummaryGeneratorView({
  resume,
  onInsertSummary,
}: SummaryGeneratorViewProps) {
  const [form, setForm] = useState({
    jobRole: resume.targetRole || "",
    experienceLevel: resume.experience.length > 0 ? `${resume.experience.length} role(s)` : "Student / Fresh Graduate",
    skills: [
      ...(resume.skills.languages || []),
      ...(resume.skills.frameworks || []),
      ...(resume.skills.databases || []),
    ].join(", "),
    projects: resume.projects.map((p) => p.name).filter(Boolean).join(", "),
    education: resume.education
      .map((e) => `${e.degree} ${e.branch} (${e.institution})`.trim())
      .join("; "),
    interests: "",
    achievements: "",
  });
  const [loading, setLoading] = useState(false);
  const [variations, setVariations] = useState<SummaryVariation[]>([]);
  const [insertedStyle, setInsertedStyle] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleGenerate = async () => {
    setError(null);
    setLoading(true);
    try {
      const res = await generateSummariesApi(form);
      setVariations(res.variations);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not generate summaries.");
    } finally {
      setLoading(false);
    }
  };

  const inputCls =
    "w-full rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#0B1120] px-3 py-2 text-xs text-slate-900 dark:text-slate-100";

  return (
    <div className="space-y-5">
      <div className="bg-white dark:bg-[#0D1424] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
            Professional Summary Generator
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Generate 5 distinct, cliché-free variations (Concise, Technical, Achievement-Oriented, Fresher-Focused, Experienced Professional) and insert your preferred version directly into your active resume.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Target Job Role
            </label>
            <input
              value={form.jobRole}
              onChange={(e) => setForm({ ...form, jobRole: e.target.value })}
              placeholder="e.g. Full-Stack Developer"
              className={inputCls}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Experience Level
            </label>
            <input
              value={form.experienceLevel}
              onChange={(e) => setForm({ ...form, experienceLevel: e.target.value })}
              placeholder="e.g. Fresh Graduate / 3 Years"
              className={inputCls}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Education
            </label>
            <input
              value={form.education}
              onChange={(e) => setForm({ ...form, education: e.target.value })}
              placeholder="B.Tech CS, IIT Delhi"
              className={inputCls}
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Technical Skills
            </label>
            <input
              value={form.skills}
              onChange={(e) => setForm({ ...form, skills: e.target.value })}
              placeholder="Python, TypeScript, React, PostgreSQL, Docker"
              className={inputCls}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Career Interests
            </label>
            <input
              value={form.interests}
              onChange={(e) => setForm({ ...form, interests: e.target.value })}
              placeholder="Scalable APIs, applied AI, cloud tooling"
              className={inputCls}
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Key Projects
            </label>
            <input
              value={form.projects}
              onChange={(e) => setForm({ ...form, projects: e.target.value })}
              placeholder="Briefly list real projects you built"
              className={inputCls}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Verified Achievements (optional)
            </label>
            <input
              value={form.achievements}
              onChange={(e) => setForm({ ...form, achievements: e.target.value })}
              placeholder="Only real awards or outcomes"
              className={inputCls}
            />
          </div>
        </div>

        {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}

        <button
          type="button"
          disabled={loading}
          onClick={handleGenerate}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-semibold disabled:opacity-60 cursor-pointer"
        >
          {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
          {loading ? "Generating 5 Variations…" : "Generate 5 Summary Variations"}
        </button>
      </div>

      {variations.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {variations.map((v) => (
            <div
              key={v.style}
              className="bg-white dark:bg-[#0D1424] border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{v.label}</h3>
                  <span className="text-[11px] text-slate-500">{v.bestFor}</span>
                </div>
                <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">{v.text}</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  onInsertSummary(v.text);
                  setInsertedStyle(v.style);
                }}
                className="self-start inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#1D4ED8]/35 dark:border-cyan-400/35 text-[#1D4ED8] dark:text-cyan-300 text-xs font-semibold hover:bg-[#1D4ED8]/10 cursor-pointer"
              >
                {insertedStyle === v.style ? (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> Inserted into Resume
                  </>
                ) : (
                  "Insert into Active Resume"
                )}
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// 3. AI SKILLS RECOMMENDATION ENGINE (Learning Guidance — Zero Fabrication)
// ---------------------------------------------------------------------------

interface SkillsRecommendationViewProps {
  resume: ResumeDocument;
}

export function SkillsRecommendationView({ resume }: SkillsRecommendationViewProps) {
  const [targetRole, setTargetRole] = useState(resume.targetRole || resume.roleCategory || "Software Engineer");
  const [jobDescription, setJobDescription] = useState("");
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<SkillsRecommendationResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleAnalyze = async () => {
    setError(null);
    setLoading(true);
    try {
      const res = await recommendSkillsApi({ resume, targetRole, jobDescription });
      setData(res.recommendations);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not generate skills roadmap.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-white dark:bg-[#0D1424] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <Compass className="w-5 h-5 text-[#1D4ED8] dark:text-cyan-400" />
            AI Skills Recommendation & Learning Roadmap
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Compares your verified skills in <span className="font-medium text-slate-700 dark:text-slate-200">{resume.title}</span> against industry expectations. Unverified skills are provided strictly for learning—never auto-inserted into your resume.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <input
            value={targetRole}
            onChange={(e) => setTargetRole(e.target.value)}
            placeholder="Target role (e.g. Cloud Engineer, AI/ML Engineer)"
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1120] px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
          />
          <button
            type="button"
            disabled={loading}
            onClick={handleAnalyze}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-semibold disabled:opacity-60 cursor-pointer"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
            {loading ? "Analyzing Skills & Career Gaps…" : "Analyze Skills & Generate Learning Plan"}
          </button>
        </div>

        <textarea
          rows={3}
          value={jobDescription}
          onChange={(e) => setJobDescription(e.target.value)}
          placeholder="Optional: paste a target job description for tailored gap analysis..."
          className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1120] px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
        />
        {error && <p className="text-xs text-red-600">{error}</p>}
      </div>

      {data && (
        <div className="space-y-4">
          <div className="p-3.5 rounded-lg border border-[#1D4ED8]/25 dark:border-cyan-400/25 bg-[#1D4ED8]/5 dark:bg-cyan-950/20 text-xs text-slate-700 dark:text-slate-300 flex items-start gap-2">
            <Info className="w-4 h-4 text-[#1D4ED8] dark:text-cyan-400 shrink-0 mt-0.5" />
            <span>{data.note}</span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-white dark:bg-[#0D1424] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-2.5">
              <h3 className="text-sm font-semibold text-emerald-700 dark:text-emerald-400">
                Existing Relevant Skills
              </h3>
              <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                {data.existingRelevantSkills.length
                  ? data.existingRelevantSkills.join(" · ")
                  : "Add skills to your resume to see matched strengths."}
              </p>
            </div>

            <div className="bg-white dark:bg-[#0D1424] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-2.5">
              <h3 className="text-sm font-semibold text-amber-700 dark:text-amber-400">
                Priority Skills to Learn Next
              </h3>
              <ul className="space-y-2 text-xs">
                {data.missingRequiredSkills.map((m, i) => (
                  <li key={i}>
                    <span className="font-semibold text-slate-900 dark:text-white">{m.skill}</span>
                    <span className="text-slate-400"> · {m.priority} priority — </span>
                    <span className="text-slate-600 dark:text-slate-300">{m.reason}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="bg-white dark:bg-[#0D1424] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-2.5">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Recommended Technologies & Core CS Concepts
              </h3>
              <ul className="space-y-2 text-xs">
                {data.recommendedTechnologies.map((t, i) => (
                  <li key={`t-${i}`}>
                    <span className="font-semibold text-slate-900 dark:text-white">{t.name}</span>
                    <span className="text-slate-400"> ({t.category}) — </span>
                    <span className="text-slate-600 dark:text-slate-300">{t.why}</span>
                  </li>
                ))}
                {data.coreConcepts.map((c, i) => (
                  <li key={`c-${i}`}>
                    <span className="font-semibold text-[#1D4ED8] dark:text-cyan-400">{c.concept}: </span>
                    <span className="text-slate-600 dark:text-slate-300">{c.applicationTip}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="bg-white dark:bg-[#0D1424] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                <Award className="w-4 h-4 text-[#1D4ED8] dark:text-cyan-400" />
                Certifications & Hands-On Portfolio Project Ideas
              </h3>
              <ul className="space-y-2 text-xs">
                {data.recommendedCertifications.map((cert, i) => (
                  <li key={`cert-${i}`}>
                    <span className="font-semibold text-slate-900 dark:text-white">{cert.name}</span>
                    <span className="text-slate-400"> · {cert.provider} — </span>
                    <span className="text-slate-600 dark:text-slate-300">{cert.relevance}</span>
                  </li>
                ))}
              </ul>
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2">
                {data.projectIdeas.map((p, i) => (
                  <div key={`p-${i}`} className="text-xs">
                    <p className="font-semibold text-slate-900 dark:text-white">{p.title}</p>
                    <p className="text-[11px] text-slate-500">Skills: {p.skillsPracticed.join(", ")}</p>
                    <p className="text-slate-600 dark:text-slate-300 mt-0.5">{p.scope}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// 4. AI INTERVIEW PREPARATION + INTERACTIVE MOCK INTERVIEW MODE
// ---------------------------------------------------------------------------

interface InterviewPrepViewProps {
  resume: ResumeDocument;
}

export function InterviewPrepView({ resume }: InterviewPrepViewProps) {
  const [targetRole, setTargetRole] = useState(resume.targetRole || resume.roleCategory || "Software Engineer");
  const [jobDescription, setJobDescription] = useState("");
  const [mode, setMode] = useState<"bank" | "mock">("bank");
  const [catFilter, setCatFilter] = useState<string>("all");
  const [loading, setLoading] = useState(false);
  const [prep, setPrep] = useState<InterviewPrepResult | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Mock interview state
  const [mockIdx, setMockIdx] = useState(0);
  const [mockAnswer, setMockAnswer] = useState("");
  const [evaluating, setEvaluating] = useState(false);
  const [evaluation, setEvaluation] = useState<MockInterviewEvaluation | null>(null);

  const handleGenerate = async () => {
    setError(null);
    setLoading(true);
    setEvaluation(null);
    setMockIdx(0);
    setMockAnswer("");
    try {
      const res = await generateInterviewPrepApi({
        resume,
        jobDescription,
        targetRole,
      });
      setPrep(res.prep);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not generate interview questions.");
    } finally {
      setLoading(false);
    }
  };

  const handleEvaluateMock = async () => {
    if (!prep?.questions[mockIdx] || !mockAnswer.trim()) return;
    setError(null);
    setEvaluating(true);
    try {
      const res = await evaluateMockAnswerApi({
        question: prep.questions[mockIdx].question,
        userAnswer: mockAnswer,
        targetRole,
        resumeSummary: resume.summary,
      });
      setEvaluation(res.evaluation);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not evaluate answer.");
    } finally {
      setEvaluating(false);
    }
  };

  const filteredQuestions =
    prep?.questions.filter((q) => catFilter === "all" || q.category === catFilter) || [];

  return (
    <div className="space-y-5">
      <div className="bg-white dark:bg-[#0D1424] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <MessageSquare className="w-5 h-5 text-[#1D4ED8] dark:text-cyan-400" />
              AI Interview Preparation & Mock Interview
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Generates technical, HR, project-specific, DSA, programming, and listed-tech questions from <span className="font-medium text-slate-700 dark:text-slate-300">{resume.title}</span>.
            </p>
          </div>
          {prep && (
            <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-[#080D1A]">
              <button
                type="button"
                onClick={() => setMode("bank")}
                className={`px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer ${
                  mode === "bank"
                    ? "bg-white dark:bg-[#142038] text-slate-900 dark:text-white shadow-xs"
                    : "text-slate-500"
                }`}
              >
                Question Bank ({prep.questions.length})
              </button>
              <button
                type="button"
                onClick={() => setMode("mock")}
                className={`px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer ${
                  mode === "mock"
                    ? "bg-white dark:bg-[#142038] text-slate-900 dark:text-white shadow-xs"
                    : "text-slate-500"
                }`}
              >
                Interactive Mock Interview
              </button>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <input
            value={targetRole}
            onChange={(e) => setTargetRole(e.target.value)}
            placeholder="Target role"
            className="sm:col-span-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1120] px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
          />
          <button
            type="button"
            disabled={loading}
            onClick={handleGenerate}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-semibold disabled:opacity-60 cursor-pointer whitespace-nowrap"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
            {loading ? "Preparing Questions…" : "Generate Interview Set"}
          </button>
        </div>

        <textarea
          rows={2}
          value={jobDescription}
          onChange={(e) => setJobDescription(e.target.value)}
          placeholder="Optional: paste target job description to tailor questions further..."
          className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1120] px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
        />

        {error && <p className="text-xs text-red-600">{error}</p>}
      </div>

      {prep && mode === "bank" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-1.5">
            {["all", "technical", "project", "dsa", "programming", "technology", "hr"].map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCatFilter(cat)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium capitalize cursor-pointer ${
                  catFilter === cat
                    ? "bg-[#1D4ED8] text-white"
                    : "border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1424] text-slate-600 dark:text-slate-300"
                }`}
              >
                {cat === "dsa" ? "DSA" : cat === "hr" ? "HR" : cat}
              </button>
            ))}
          </div>

          <div className="space-y-3">
            {filteredQuestions.map((q, idx) => {
              const open = expandedId === q.id;
              return (
                <div
                  key={q.id}
                  className="bg-white dark:bg-[#0D1424] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() => setExpandedId(open ? null : q.id)}
                    className="w-full p-4 text-left flex items-start justify-between gap-3 cursor-pointer hover:bg-slate-50/70 dark:hover:bg-white/[0.02]"
                  >
                    <div className="space-y-1">
                      <p className="text-[11px] text-slate-500 capitalize">
                        Q{idx + 1} · {q.category === "dsa" ? "DSA" : q.category === "hr" ? "HR" : q.category} · {q.difficulty}
                      </p>
                      <p className="text-sm font-medium text-slate-900 dark:text-white">{q.question}</p>
                    </div>
                    {open ? (
                      <ChevronUp className="w-4 h-4 text-slate-400 shrink-0 mt-1" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-slate-400 shrink-0 mt-1" />
                    )}
                  </button>
                  {open && (
                    <div className="px-4 pb-4 pt-1 border-t border-slate-100 dark:border-slate-800 space-y-2.5 text-xs">
                      <p className="text-slate-500 dark:text-slate-400">
                        <span className="font-semibold text-slate-700 dark:text-slate-300">Why interviewers ask this: </span>
                        {q.whyAsked}
                      </p>
                      <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#080D1A] text-slate-800 dark:text-slate-200 leading-relaxed">
                        <p className="font-semibold text-[#1D4ED8] dark:text-cyan-400 mb-1 flex items-center gap-1">
                          <BookOpen className="w-3.5 h-3.5" /> Suggested Answer & Explanation
                        </p>
                        <p className="whitespace-pre-line">{q.suggestedAnswer}</p>
                      </div>
                      {q.keyPoints?.length > 0 && (
                        <ul className="list-disc pl-4 text-slate-600 dark:text-slate-300 space-y-0.5">
                          {q.keyPoints.map((kp, i) => (
                            <li key={i}>{kp}</li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <p className="text-[11px] text-slate-500">{prep.disclaimer}</p>
        </div>
      )}

      {prep && mode === "mock" && prep.questions[mockIdx] && (
        <div className="bg-white dark:bg-[#0D1424] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span className="font-medium text-[#1D4ED8] dark:text-cyan-400 tabular-nums">
              Mock Interview Question {mockIdx + 1} of {prep.questions.length} ·{" "}
              {prep.questions[mockIdx].category.toUpperCase()}
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={mockIdx === 0}
                onClick={() => {
                  setMockIdx((i) => Math.max(0, i - 1));
                  setMockAnswer("");
                  setEvaluation(null);
                }}
                className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 disabled:opacity-40 cursor-pointer"
              >
                Prev
              </button>
              <button
                type="button"
                disabled={mockIdx >= prep.questions.length - 1}
                onClick={() => {
                  setMockIdx((i) => Math.min(prep.questions.length - 1, i + 1));
                  setMockAnswer("");
                  setEvaluation(null);
                }}
                className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 disabled:opacity-40 cursor-pointer"
              >
                Next Question
              </button>
            </div>
          </div>

          <div className="p-4 rounded-lg bg-slate-50 dark:bg-[#080D1A] border border-slate-200 dark:border-slate-800">
            <p className="text-sm font-semibold text-slate-900 dark:text-white">
              {prep.questions[mockIdx].question}
            </p>
          </div>

          <textarea
            rows={6}
            value={mockAnswer}
            onChange={(e) => setMockAnswer(e.target.value)}
            placeholder="Type your interview answer as you would explain it to an interviewer..."
            className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1120] p-3 text-sm text-slate-900 dark:text-slate-100"
          />

          <button
            type="button"
            disabled={evaluating || !mockAnswer.trim()}
            onClick={handleEvaluateMock}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
          >
            {evaluating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
            {evaluating ? "Evaluating Response…" : "Submit Answer for Constructive Feedback"}
          </button>

          {evaluation && (
            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {(
                  [
                    ["Technical Accuracy", evaluation.technicalAccuracy],
                    ["Clarity", evaluation.clarity],
                    ["Completeness", evaluation.completeness],
                    ["Communication", evaluation.communication],
                  ] as const
                ).map(([lbl, item]) => (
                  <div
                    key={lbl}
                    className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#080D1A] space-y-1"
                  >
                    <p className="text-[11px] text-slate-500">{lbl}</p>
                    <p
                      className={`text-xs font-semibold ${
                        item.rating === "Strong"
                          ? "text-emerald-700 dark:text-emerald-400"
                          : item.rating === "Developing"
                            ? "text-[#1D4ED8] dark:text-cyan-400"
                            : "text-amber-700 dark:text-amber-400"
                      }`}
                    >
                      {item.rating}
                    </p>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300">{item.feedback}</p>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <div>
                  <p className="font-semibold text-emerald-700 dark:text-emerald-400 mb-1">What Worked Well</p>
                  <ul className="list-disc pl-4 space-y-1 text-slate-700 dark:text-slate-300">
                    {evaluation.strengths.map((s, i) => (
                      <li key={i}>{s}</li>
                    ))}
                  </ul>
                </div>
                <div>
                  <p className="font-semibold text-amber-700 dark:text-amber-400 mb-1">How to Strengthen</p>
                  <ul className="list-disc pl-4 space-y-1 text-slate-700 dark:text-slate-300">
                    {evaluation.improvements.map((s, i) => (
                      <li key={i}>{s}</li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-[#080D1A] text-xs space-y-1">
                <p className="font-semibold text-[#1D4ED8] dark:text-cyan-400">Example Strong Response</p>
                <p className="text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                  {evaluation.sampleStrongAnswer}
                </p>
              </div>
              <p className="text-[11px] text-slate-500">{evaluation.disclaimer}</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
