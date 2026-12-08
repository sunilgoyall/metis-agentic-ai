import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Check,
  CheckCircle2,
  Download,
  FileCode,
  FileText,
  GripVertical,
  Loader2,
  Plus,
  Printer,
  Redo2,
  Save,
  ShieldCheck,
  Sparkles,
  Trash2,
  Undo2,
  Wand2,
} from "lucide-react";
import { useState, type DragEvent } from "react";
import {
  downloadVerifiedExport,
  exportResumeVerifiedApi,
  generateResumeApi,
  improveResumeWithAiApi,
  type ResumeExportVerification,
} from "../../lib/resumeApi";
import { printNativeOrBrowser } from "../../lib/nativeBridge";
import {
  RESUME_ROLE_CATEGORIES,
  RESUME_TEMPLATES,
  type AdditionalSectionKind,
  type ResumeDocument,
  type ResumeFontFamily,
  type ResumeHeadingStyle,
  type ResumeRoleCategory,
  type ResumeSectionKey,
  type ResumeSkillsGroup,
} from "../../types/resume";
import { ResumePreviewSheet } from "./ResumePreviewSheet";

const BUILDER_STEPS = [
  { id: "personal", label: "Personal Info" },
  { id: "summary", label: "Summary" },
  { id: "education", label: "Education" },
  { id: "experience", label: "Experience" },
  { id: "projects", label: "Projects" },
  { id: "skills", label: "Technical Skills" },
  { id: "certifications", label: "Certifications" },
  { id: "additional", label: "Additional & Generate" },
] as const;

const SECTION_LABELS: Record<ResumeSectionKey, string> = {
  summary: "Professional Summary",
  experience: "Work Experience",
  projects: "Projects",
  skills: "Technical Skills",
  education: "Education",
  certifications: "Certifications & Achievements",
  additional: "Additional Sections",
};

const SKILL_CATEGORIES: Array<{ key: keyof ResumeSkillsGroup; label: string; placeholder: string }> = [
  { key: "languages", label: "Programming Languages", placeholder: "e.g. TypeScript, Python, Java, SQL" },
  { key: "frameworks", label: "Frameworks & Libraries", placeholder: "e.g. React, Node.js, Express, FastAPI" },
  { key: "databases", label: "Databases", placeholder: "e.g. PostgreSQL, MongoDB, Redis, MySQL" },
  { key: "cloud", label: "Cloud Technologies", placeholder: "e.g. AWS, Google Cloud, Docker, Kubernetes" },
  { key: "tools", label: "Developer Tools", placeholder: "e.g. Git, GitHub Actions, Linux, Postman" },
  { key: "csConcepts", label: "Core CS Concepts", placeholder: "e.g. Data Structures, Algorithms, DBMS, System Design" },
  { key: "other", label: "Other Relevant Technologies", placeholder: "e.g. REST APIs, GraphQL, WebSockets, CI/CD" },
];

const ADDITIONAL_KINDS: Array<{ kind: AdditionalSectionKind; label: string }> = [
  { kind: "internships", label: "Internships" },
  { kind: "research", label: "Research" },
  { kind: "publications", label: "Publications" },
  { kind: "leadership", label: "Leadership" },
  { kind: "volunteering", label: "Volunteering" },
  { kind: "extracurricular", label: "Extracurricular Activities" },
  { kind: "languages", label: "Languages" },
  { kind: "interests", label: "Relevant Interests" },
  { kind: "custom", label: "Custom Section" },
];

const ACCENT_PRESETS = [
  "#1D4ED8",
  "#1E3A8A",
  "#0369A1",
  "#0E7490",
  "#0F766E",
  "#0F172A",
  "#334155",
  "#1E40AF",
];

const AI_QUICK_COMMANDS = [
  "Make my professional summary shorter and sharper",
  "Improve all project descriptions with stronger action verbs",
  "Make this resume more suitable for backend developer roles",
  "Remove unnecessary repetition without losing technical facts",
  "Make the entire resume fit cleanly on one page",
  "Improve the wording naturally without changing any facts",
];

function uid(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
}

// ---------------------------------------------------------------------------
// 1. GUIDED 8-STEP AI RESUME BUILDER WIZARD
// ---------------------------------------------------------------------------

interface AiResumeBuilderViewProps {
  resume: ResumeDocument;
  onChange: (next: ResumeDocument) => void;
  onCompleteAndEdit: (generated: ResumeDocument) => void;
}

export function AiResumeBuilderView({
  resume,
  onChange,
  onCompleteAndEdit,
}: AiResumeBuilderViewProps) {
  const [stepIdx, setStepIdx] = useState(0);
  const [summaryCtx, setSummaryCtx] = useState({
    currentStatus: "",
    careerInterests: "",
    technicalBackground: "",
    yearsExperience: "",
    targetJobRole: resume.targetRole || "",
    majorAchievements: "",
  });
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [skillInputs, setSkillInputs] = useState<Record<string, string>>({});

  const updatePersonal = (field: keyof ResumeDocument["personal"], value: string) => {
    onChange({
      ...resume,
      personal: { ...resume.personal, [field]: value },
      updatedAt: Date.now(),
    });
  };

  const addSkillsFromInput = (catKey: keyof ResumeSkillsGroup) => {
    const raw = (skillInputs[catKey] || "").trim();
    if (!raw) return;
    const items = raw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const existing = resume.skills[catKey] || [];
    const merged = Array.from(new Set([...existing, ...items]));
    onChange({
      ...resume,
      skills: { ...resume.skills, [catKey]: merged },
      updatedAt: Date.now(),
    });
    setSkillInputs((prev) => ({ ...prev, [catKey]: "" }));
  };

  const removeSkill = (catKey: keyof ResumeSkillsGroup, idx: number) => {
    const nextList = [...(resume.skills[catKey] || [])];
    nextList.splice(idx, 1);
    onChange({
      ...resume,
      skills: { ...resume.skills, [catKey]: nextList },
      updatedAt: Date.now(),
    });
  };

  const handleGenerateResume = async () => {
    setError(null);
    setGenerating(true);
    try {
      const prepared: ResumeDocument = {
        ...resume,
        targetRole: summaryCtx.targetJobRole || resume.targetRole,
        title:
          resume.title === "Untitled Resume" && resume.personal.fullName
            ? `${resume.personal.fullName} — ${summaryCtx.targetJobRole || resume.roleCategory}`
            : resume.title,
      };
      const { resume: generated } = await generateResumeApi(prepared, summaryCtx);
      onCompleteAndEdit(generated);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not generate resume.");
    } finally {
      setGenerating(false);
    }
  };

  const inputCls =
    "w-full rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#0D1424] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/40 dark:focus:ring-cyan-400/40";
  const labelCls = "block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1";

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
      {/* Left: Guided Wizard */}
      <div className="xl:col-span-7 bg-white dark:bg-[#0D1424] border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
              AI Guided Resume Builder
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Step {stepIdx + 1} of {BUILDER_STEPS.length} · {BUILDER_STEPS[stepIdx].label}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <select
              value={resume.roleCategory}
              onChange={(e) =>
                onChange({ ...resume, roleCategory: e.target.value as ResumeRoleCategory, updatedAt: Date.now() })
              }
              aria-label="Resume role category"
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#111A2E] px-2.5 py-1.5 text-xs font-medium text-slate-800 dark:text-slate-200"
            >
              {RESUME_ROLE_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Step Progress Selector */}
        <div className="flex items-center gap-1.5 overflow-x-auto py-3 border-b border-slate-100 dark:border-slate-800/70">
          {BUILDER_STEPS.map((st, idx) => (
            <button
              key={st.id}
              type="button"
              onClick={() => setStepIdx(idx)}
              className={`px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                idx === stepIdx
                  ? "bg-[#1D4ED8] text-white"
                  : idx < stepIdx
                    ? "bg-[#1D4ED8]/10 text-[#1D4ED8] dark:bg-cyan-400/15 dark:text-cyan-300"
                    : "text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              }`}
            >
              {idx + 1}. {st.label}
            </button>
          ))}
        </div>

        <div className="py-5 space-y-4">
          {/* STEP 0: PERSONAL */}
          {stepIdx === 0 && (
            <div className="space-y-4">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Only include relevant professional contact details. Date of birth, religion, marital status, and photos are intentionally omitted to keep your resume ATS-compliant and unbiased.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className={labelCls}>Full Name *</label>
                  <input
                    type="text"
                    value={resume.personal.fullName}
                    onChange={(e) => updatePersonal("fullName", e.target.value)}
                    placeholder="e.g. Aarav Sharma"
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>Professional Headline / Target Title</label>
                  <input
                    type="text"
                    value={resume.personal.headline}
                    onChange={(e) => updatePersonal("headline", e.target.value)}
                    placeholder="e.g. Backend Software Engineer · Node.js & PostgreSQL"
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>Professional Email *</label>
                  <input
                    type="email"
                    value={resume.personal.email}
                    onChange={(e) => updatePersonal("email", e.target.value)}
                    placeholder="name@domain.com"
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>Phone Number</label>
                  <input
                    type="tel"
                    value={resume.personal.phone}
                    onChange={(e) => updatePersonal("phone", e.target.value)}
                    placeholder="+1 (555) 234-5678"
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>City & Country</label>
                  <input
                    type="text"
                    value={resume.personal.location}
                    onChange={(e) => updatePersonal("location", e.target.value)}
                    placeholder="Bengaluru, India"
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>LinkedIn Profile</label>
                  <input
                    type="text"
                    value={resume.personal.linkedin}
                    onChange={(e) => updatePersonal("linkedin", e.target.value)}
                    placeholder="linkedin.com/in/yourhandle"
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>GitHub Profile</label>
                  <input
                    type="text"
                    value={resume.personal.github}
                    onChange={(e) => updatePersonal("github", e.target.value)}
                    placeholder="github.com/yourhandle"
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>Portfolio Website</label>
                  <input
                    type="text"
                    value={resume.personal.portfolio}
                    onChange={(e) => updatePersonal("portfolio", e.target.value)}
                    placeholder="https://yourportfolio.dev"
                    className={inputCls}
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className={labelCls}>Other Professional Link (optional)</label>
                  <input
                    type="text"
                    value={resume.personal.otherLink}
                    onChange={(e) => updatePersonal("otherLink", e.target.value)}
                    placeholder="Kaggle, Google Scholar, Dribbble, or Technical Blog"
                    className={inputCls}
                  />
                </div>
              </div>
            </div>
          )}

          {/* STEP 1: SUMMARY CONTEXT */}
          {stepIdx === 1 && (
            <div className="space-y-3.5">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Share factual details about your background so Metis AI can craft a grounded, cliché-free professional summary when generating your resume.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className={labelCls}>Current Professional Status</label>
                  <input
                    type="text"
                    value={summaryCtx.currentStatus}
                    onChange={(e) => setSummaryCtx({ ...summaryCtx, currentStatus: e.target.value })}
                    placeholder="e.g. Final-year B.Tech CS Student / Software Engineer"
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>Target Job Role</label>
                  <input
                    type="text"
                    value={summaryCtx.targetJobRole}
                    onChange={(e) => {
                      setSummaryCtx({ ...summaryCtx, targetJobRole: e.target.value });
                      onChange({ ...resume, targetRole: e.target.value, updatedAt: Date.now() });
                    }}
                    placeholder="e.g. Full-Stack Engineer"
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>Years of Experience</label>
                  <input
                    type="text"
                    value={summaryCtx.yearsExperience}
                    onChange={(e) => setSummaryCtx({ ...summaryCtx, yearsExperience: e.target.value })}
                    placeholder="e.g. Fresh graduate (2 internships) or 4 years"
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>Career Interests / Focus Area</label>
                  <input
                    type="text"
                    value={summaryCtx.careerInterests}
                    onChange={(e) => setSummaryCtx({ ...summaryCtx, careerInterests: e.target.value })}
                    placeholder="e.g. Distributed backends, developer tooling, applied ML"
                    className={inputCls}
                  />
                </div>
              </div>
              <div>
                <label className={labelCls}>Technical Background Highlights</label>
                <textarea
                  rows={2}
                  value={summaryCtx.technicalBackground}
                  onChange={(e) => setSummaryCtx({ ...summaryCtx, technicalBackground: e.target.value })}
                  placeholder="Core languages, systems, or domains you have hands-on experience building with"
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Major Verified Achievements (optional)</label>
                <textarea
                  rows={2}
                  value={summaryCtx.majorAchievements}
                  onChange={(e) => setSummaryCtx({ ...summaryCtx, majorAchievements: e.target.value })}
                  placeholder="Only include real numbers or awards you can verify in an interview"
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Draft Professional Summary (optional — editable directly)</label>
                <textarea
                  rows={3}
                  value={resume.summary}
                  onChange={(e) => onChange({ ...resume, summary: e.target.value, updatedAt: Date.now() })}
                  placeholder="Leave blank to let Metis generate a tailored summary from your real inputs above, or type your own."
                  className={inputCls}
                />
              </div>
            </div>
          )}

          {/* STEP 2: EDUCATION */}
          {stepIdx === 2 && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Add your degrees, relevant coursework, and verified academic honors.
                </p>
                <button
                  type="button"
                  onClick={() =>
                    onChange({
                      ...resume,
                      education: [
                        ...resume.education,
                        {
                          id: uid("edu"),
                          institution: "",
                          degree: "",
                          branch: "",
                          startYear: "",
                          graduationYear: "",
                          grade: "",
                          coursework: "",
                          achievements: "",
                        },
                      ],
                      updatedAt: Date.now(),
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1D4ED8] text-white text-xs font-medium hover:bg-[#1E40AF] cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Education
                </button>
              </div>
              {resume.education.length === 0 && (
                <div className="py-8 text-center border border-dashed border-slate-300 dark:border-slate-700 rounded-lg text-xs text-slate-500">
                  No education entries yet. Click "Add Education" to record your degree.
                </div>
              )}
              {resume.education.map((ed, idx) => (
                <div
                  key={ed.id}
                  className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-[#0B1120] space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                      Education #{idx + 1}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        onChange({
                          ...resume,
                          education: resume.education.filter((x) => x.id !== ed.id),
                          updatedAt: Date.now(),
                        })
                      }
                      className="text-xs text-red-600 hover:underline inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Remove
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className={labelCls}>Institution</label>
                      <input
                        value={ed.institution}
                        onChange={(e) => {
                          const next = [...resume.education];
                          next[idx] = { ...ed, institution: e.target.value };
                          onChange({ ...resume, education: next, updatedAt: Date.now() });
                        }}
                        placeholder="University / College name"
                        className={inputCls}
                      />
                    </div>
                    <div>
                      <label className={labelCls}>Degree</label>
                      <input
                        value={ed.degree}
                        onChange={(e) => {
                          const next = [...resume.education];
                          next[idx] = { ...ed, degree: e.target.value };
                          onChange({ ...resume, education: next, updatedAt: Date.now() });
                        }}
                        placeholder="e.g. B.Tech, B.S., M.S., MBA"
                        className={inputCls}
                      />
                    </div>
                    <div>
                      <label className={labelCls}>Branch / Specialization</label>
                      <input
                        value={ed.branch}
                        onChange={(e) => {
                          const next = [...resume.education];
                          next[idx] = { ...ed, branch: e.target.value };
                          onChange({ ...resume, education: next, updatedAt: Date.now() });
                        }}
                        placeholder="e.g. Computer Science & Engineering"
                        className={inputCls}
                      />
                    </div>
                    <div>
                      <label className={labelCls}>CGPA / Percentage</label>
                      <input
                        value={ed.grade}
                        onChange={(e) => {
                          const next = [...resume.education];
                          next[idx] = { ...ed, grade: e.target.value };
                          onChange({ ...resume, education: next, updatedAt: Date.now() });
                        }}
                        placeholder="e.g. 8.7 / 10 or 3.8 GPA"
                        className={inputCls}
                      />
                    </div>
                    <div>
                      <label className={labelCls}>Start Year</label>
                      <input
                        value={ed.startYear}
                        onChange={(e) => {
                          const next = [...resume.education];
                          next[idx] = { ...ed, startYear: e.target.value };
                          onChange({ ...resume, education: next, updatedAt: Date.now() });
                        }}
                        placeholder="2021"
                        className={inputCls}
                      />
                    </div>
                    <div>
                      <label className={labelCls}>Graduation Year</label>
                      <input
                        value={ed.graduationYear}
                        onChange={(e) => {
                          const next = [...resume.education];
                          next[idx] = { ...ed, graduationYear: e.target.value };
                          onChange({ ...resume, education: next, updatedAt: Date.now() });
                        }}
                        placeholder="2025 (or Expected 2026)"
                        className={inputCls}
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className={labelCls}>Relevant Coursework</label>
                      <input
                        value={ed.coursework}
                        onChange={(e) => {
                          const next = [...resume.education];
                          next[idx] = { ...ed, coursework: e.target.value };
                          onChange({ ...resume, education: next, updatedAt: Date.now() });
                        }}
                        placeholder="Operating Systems, DBMS, Distributed Systems, Machine Learning"
                        className={inputCls}
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className={labelCls}>Academic Achievements</label>
                      <input
                        value={ed.achievements}
                        onChange={(e) => {
                          const next = [...resume.education];
                          next[idx] = { ...ed, achievements: e.target.value };
                          onChange({ ...resume, education: next, updatedAt: Date.now() });
                        }}
                        placeholder="Dean's List, Merit Scholarship, Top 5% of cohort"
                        className={inputCls}
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* STEP 3: WORK EXPERIENCE */}
          {stepIdx === 3 && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Describe your real responsibilities and achievements—Metis AI will convert them into crisp, action-oriented bullets without fabricating numbers.
                </p>
                <button
                  type="button"
                  onClick={() =>
                    onChange({
                      ...resume,
                      experience: [
                        ...resume.experience,
                        {
                          id: uid("exp"),
                          company: "",
                          jobTitle: "",
                          location: "",
                          duration: "",
                          responsibilities: "",
                          achievements: "",
                          technologies: "",
                          bullets: [],
                        },
                      ],
                      updatedAt: Date.now(),
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1D4ED8] text-white text-xs font-medium hover:bg-[#1E40AF] cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Experience
                </button>
              </div>
              {resume.experience.length === 0 && (
                <div className="py-8 text-center border border-dashed border-slate-300 dark:border-slate-700 rounded-lg text-xs text-slate-500">
                  No work experience entries added (students & freshers can skip straight to Projects).
                </div>
              )}
              {resume.experience.map((exp, idx) => (
                <div
                  key={exp.id}
                  className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-[#0B1120] space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                      Experience #{idx + 1}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        onChange({
                          ...resume,
                          experience: resume.experience.filter((x) => x.id !== exp.id),
                          updatedAt: Date.now(),
                        })
                      }
                      className="text-xs text-red-600 hover:underline inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Remove
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className={labelCls}>Company Name</label>
                      <input
                        value={exp.company}
                        onChange={(e) => {
                          const next = [...resume.experience];
                          next[idx] = { ...exp, company: e.target.value };
                          onChange({ ...resume, experience: next, updatedAt: Date.now() });
                        }}
                        placeholder="Acme Systems"
                        className={inputCls}
                      />
                    </div>
                    <div>
                      <label className={labelCls}>Job Title</label>
                      <input
                        value={exp.jobTitle}
                        onChange={(e) => {
                          const next = [...resume.experience];
                          next[idx] = { ...exp, jobTitle: e.target.value };
                          onChange({ ...resume, experience: next, updatedAt: Date.now() });
                        }}
                        placeholder="Software Engineer Intern / Backend Developer"
                        className={inputCls}
                      />
                    </div>
                    <div>
                      <label className={labelCls}>Employment Duration</label>
                      <input
                        value={exp.duration}
                        onChange={(e) => {
                          const next = [...resume.experience];
                          next[idx] = { ...exp, duration: e.target.value };
                          onChange({ ...resume, experience: next, updatedAt: Date.now() });
                        }}
                        placeholder="May 2024 – Aug 2024"
                        className={inputCls}
                      />
                    </div>
                    <div>
                      <label className={labelCls}>Location (optional)</label>
                      <input
                        value={exp.location}
                        onChange={(e) => {
                          const next = [...resume.experience];
                          next[idx] = { ...exp, location: e.target.value };
                          onChange({ ...resume, experience: next, updatedAt: Date.now() });
                        }}
                        placeholder="Remote / Hyderabad, India"
                        className={inputCls}
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className={labelCls}>Responsibilities</label>
                      <textarea
                        rows={2}
                        value={exp.responsibilities}
                        onChange={(e) => {
                          const next = [...resume.experience];
                          next[idx] = { ...exp, responsibilities: e.target.value };
                          onChange({ ...resume, experience: next, updatedAt: Date.now() });
                        }}
                        placeholder="What did you build, maintain, or own in this role?"
                        className={inputCls}
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className={labelCls}>Verified Achievements & Outcomes</label>
                      <textarea
                        rows={2}
                        value={exp.achievements}
                        onChange={(e) => {
                          const next = [...resume.experience];
                          next[idx] = { ...exp, achievements: e.target.value };
                          onChange({ ...resume, experience: next, updatedAt: Date.now() });
                        }}
                        placeholder="Concrete outcomes, speedups, or features shipped (only real metrics)"
                        className={inputCls}
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className={labelCls}>Technologies Used</label>
                      <input
                        value={exp.technologies}
                        onChange={(e) => {
                          const next = [...resume.experience];
                          next[idx] = { ...exp, technologies: e.target.value };
                          onChange({ ...resume, experience: next, updatedAt: Date.now() });
                        }}
                        placeholder="TypeScript, PostgreSQL, Docker, AWS Lambda"
                        className={inputCls}
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* STEP 4: PROJECTS */}
          {stepIdx === 4 && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Add academic, personal, or production projects with your specific engineering contribution.
                </p>
                <button
                  type="button"
                  onClick={() =>
                    onChange({
                      ...resume,
                      projects: [
                        ...resume.projects,
                        {
                          id: uid("proj"),
                          name: "",
                          duration: "",
                          description: "",
                          contribution: "",
                          functionalities: "",
                          technologies: "",
                          githubUrl: "",
                          liveUrl: "",
                          bullets: [],
                        },
                      ],
                      updatedAt: Date.now(),
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1D4ED8] text-white text-xs font-medium hover:bg-[#1E40AF] cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Project
                </button>
              </div>
              {resume.projects.length === 0 && (
                <div className="py-8 text-center border border-dashed border-slate-300 dark:border-slate-700 rounded-lg text-xs text-slate-500">
                  No projects added yet. Strong projects significantly boost technical resumes.
                </div>
              )}
              {resume.projects.map((proj, idx) => (
                <div
                  key={proj.id}
                  className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-[#0B1120] space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                      Project #{idx + 1}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        onChange({
                          ...resume,
                          projects: resume.projects.filter((x) => x.id !== proj.id),
                          updatedAt: Date.now(),
                        })
                      }
                      className="text-xs text-red-600 hover:underline inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Remove
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className={labelCls}>Project Name</label>
                      <input
                        value={proj.name}
                        onChange={(e) => {
                          const next = [...resume.projects];
                          next[idx] = { ...proj, name: e.target.value };
                          onChange({ ...resume, projects: next, updatedAt: Date.now() });
                        }}
                        placeholder="e.g. Distributed Task Queue Engine"
                        className={inputCls}
                      />
                    </div>
                    <div>
                      <label className={labelCls}>Project Duration</label>
                      <input
                        value={proj.duration}
                        onChange={(e) => {
                          const next = [...resume.projects];
                          next[idx] = { ...proj, duration: e.target.value };
                          onChange({ ...resume, projects: next, updatedAt: Date.now() });
                        }}
                        placeholder="Jan 2025 – Mar 2025"
                        className={inputCls}
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className={labelCls}>Project Description & Problem Solved</label>
                      <textarea
                        rows={2}
                        value={proj.description}
                        onChange={(e) => {
                          const next = [...resume.projects];
                          next[idx] = { ...proj, description: e.target.value };
                          onChange({ ...resume, projects: next, updatedAt: Date.now() });
                        }}
                        placeholder="Briefly explain what the system does and why you built it"
                        className={inputCls}
                      />
                    </div>
                    <div>
                      <label className={labelCls}>Individual Contribution</label>
                      <input
                        value={proj.contribution}
                        onChange={(e) => {
                          const next = [...resume.projects];
                          next[idx] = { ...proj, contribution: e.target.value };
                          onChange({ ...resume, projects: next, updatedAt: Date.now() });
                        }}
                        placeholder="What part did you design & implement?"
                        className={inputCls}
                      />
                    </div>
                    <div>
                      <label className={labelCls}>Major Functionalities</label>
                      <input
                        value={proj.functionalities}
                        onChange={(e) => {
                          const next = [...resume.projects];
                          next[idx] = { ...proj, functionalities: e.target.value };
                          onChange({ ...resume, projects: next, updatedAt: Date.now() });
                        }}
                        placeholder="Auth, real-time sync, query indexing, caching"
                        className={inputCls}
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className={labelCls}>Technologies Used</label>
                      <input
                        value={proj.technologies}
                        onChange={(e) => {
                          const next = [...resume.projects];
                          next[idx] = { ...proj, technologies: e.target.value };
                          onChange({ ...resume, projects: next, updatedAt: Date.now() });
                        }}
                        placeholder="React, Go, PostgreSQL, Redis, Docker"
                        className={inputCls}
                      />
                    </div>
                    <div>
                      <label className={labelCls}>GitHub Repository</label>
                      <input
                        value={proj.githubUrl}
                        onChange={(e) => {
                          const next = [...resume.projects];
                          next[idx] = { ...proj, githubUrl: e.target.value };
                          onChange({ ...resume, projects: next, updatedAt: Date.now() });
                        }}
                        placeholder="github.com/user/project"
                        className={inputCls}
                      />
                    </div>
                    <div>
                      <label className={labelCls}>Live Deployment Link</label>
                      <input
                        value={proj.liveUrl}
                        onChange={(e) => {
                          const next = [...resume.projects];
                          next[idx] = { ...proj, liveUrl: e.target.value };
                          onChange({ ...resume, projects: next, updatedAt: Date.now() });
                        }}
                        placeholder="https://project.vercel.app"
                        className={inputCls}
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* STEP 5: TECHNICAL SKILLS */}
          {stepIdx === 5 && (
            <div className="space-y-4">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Enter comma-separated skills you genuinely know and can discuss in an interview. Press Enter or click Add.
              </p>
              {SKILL_CATEGORIES.map((cat) => (
                <div key={cat.key} className="space-y-1.5">
                  <label className={labelCls}>{cat.label}</label>
                  <div className="flex gap-2">
                    <input
                      value={skillInputs[cat.key] || ""}
                      onChange={(e) =>
                        setSkillInputs((prev) => ({ ...prev, [cat.key]: e.target.value }))
                      }
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          addSkillsFromInput(cat.key);
                        }
                      }}
                      placeholder={cat.placeholder}
                      className={inputCls}
                    />
                    <button
                      type="button"
                      onClick={() => addSkillsFromInput(cat.key)}
                      className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#111A2E] text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-[#1D4ED8] cursor-pointer whitespace-nowrap"
                    >
                      Add
                    </button>
                  </div>
                  {(resume.skills[cat.key] || []).length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {(resume.skills[cat.key] || []).map((sk, idx) => (
                        <button
                          key={`${cat.key}-${sk}`}
                          type="button"
                          onClick={() => removeSkill(cat.key, idx)}
                          title="Click to remove"
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111A2E] text-xs text-slate-800 dark:text-slate-200 hover:border-red-400 hover:text-red-600 cursor-pointer"
                        >
                          <span>{sk}</span>
                          <span className="text-slate-400">×</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* STEP 6: CERTIFICATIONS & ACHIEVEMENTS */}
          {stepIdx === 6 && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Include verified certifications, online courses, hackathons, competitions, publications, or awards.
                </p>
                <button
                  type="button"
                  onClick={() =>
                    onChange({
                      ...resume,
                      certifications: [
                        ...resume.certifications,
                        {
                          id: uid("cert"),
                          title: "",
                          issuer: "",
                          date: "",
                          category: "certification",
                          details: "",
                        },
                      ],
                      updatedAt: Date.now(),
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1D4ED8] text-white text-xs font-medium hover:bg-[#1E40AF] cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Entry
                </button>
              </div>
              {resume.certifications.length === 0 && (
                <div className="py-8 text-center border border-dashed border-slate-300 dark:border-slate-700 rounded-lg text-xs text-slate-500">
                  No certifications or achievements added yet.
                </div>
              )}
              {resume.certifications.map((cert, idx) => (
                <div
                  key={cert.id}
                  className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-[#0B1120] space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                      Item #{idx + 1}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        onChange({
                          ...resume,
                          certifications: resume.certifications.filter((x) => x.id !== cert.id),
                          updatedAt: Date.now(),
                        })
                      }
                      className="text-xs text-red-600 hover:underline inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Remove
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className={labelCls}>Title</label>
                      <input
                        value={cert.title}
                        onChange={(e) => {
                          const next = [...resume.certifications];
                          next[idx] = { ...cert, title: e.target.value };
                          onChange({ ...resume, certifications: next, updatedAt: Date.now() });
                        }}
                        placeholder="e.g. AWS Certified Cloud Practitioner"
                        className={inputCls}
                      />
                    </div>
                    <div>
                      <label className={labelCls}>Category</label>
                      <select
                        value={cert.category}
                        onChange={(e) => {
                          const next = [...resume.certifications];
                          next[idx] = {
                            ...cert,
                            category: e.target.value as ResumeDocument["certifications"][number]["category"],
                          };
                          onChange({ ...resume, certifications: next, updatedAt: Date.now() });
                        }}
                        className={inputCls}
                      >
                        <option value="certification">Certification</option>
                        <option value="course">Online Course</option>
                        <option value="academic">Academic Achievement</option>
                        <option value="hackathon">Hackathon</option>
                        <option value="competition">Competition</option>
                        <option value="publication">Publication</option>
                        <option value="award">Award</option>
                      </select>
                    </div>
                    <div>
                      <label className={labelCls}>Issuer / Organization</label>
                      <input
                        value={cert.issuer}
                        onChange={(e) => {
                          const next = [...resume.certifications];
                          next[idx] = { ...cert, issuer: e.target.value };
                          onChange({ ...resume, certifications: next, updatedAt: Date.now() });
                        }}
                        placeholder="Amazon Web Services / IEEE / Coursera"
                        className={inputCls}
                      />
                    </div>
                    <div>
                      <label className={labelCls}>Date / Year</label>
                      <input
                        value={cert.date}
                        onChange={(e) => {
                          const next = [...resume.certifications];
                          next[idx] = { ...cert, date: e.target.value };
                          onChange({ ...resume, certifications: next, updatedAt: Date.now() });
                        }}
                        placeholder="2025"
                        className={inputCls}
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className={labelCls}>Brief Details (optional)</label>
                      <input
                        value={cert.details}
                        onChange={(e) => {
                          const next = [...resume.certifications];
                          next[idx] = { ...cert, details: e.target.value };
                          onChange({ ...resume, certifications: next, updatedAt: Date.now() });
                        }}
                        placeholder="Credential ID, placement rank, or concise context"
                        className={inputCls}
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* STEP 7: ADDITIONAL SECTIONS + GENERATE */}
          {stepIdx === 7 && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Add optional sections (Internships, Research, Publications, Leadership, Volunteering, Languages, etc.).
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {ADDITIONAL_KINDS.map((ak) => (
                    <button
                      key={ak.kind}
                      type="button"
                      onClick={() =>
                        onChange({
                          ...resume,
                          additionalSections: [
                            ...resume.additionalSections,
                            {
                              id: uid("add"),
                              kind: ak.kind,
                              title: ak.label,
                              items: [
                                { id: uid("item"), heading: "", subheading: "", date: "", bullets: [""] },
                              ],
                            },
                          ],
                          updatedAt: Date.now(),
                        })
                      }
                      className="px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-200 hover:border-[#1D4ED8] hover:text-[#1D4ED8] dark:hover:text-cyan-300 cursor-pointer"
                    >
                      + {ak.label}
                    </button>
                  ))}
                </div>
              </div>

              {resume.additionalSections.map((sec, sIdx) => (
                <div
                  key={sec.id}
                  className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-[#0B1120] space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <input
                      value={sec.title}
                      onChange={(e) => {
                        const next = [...resume.additionalSections];
                        next[sIdx] = { ...sec, title: e.target.value };
                        onChange({ ...resume, additionalSections: next, updatedAt: Date.now() });
                      }}
                      className="text-xs font-semibold bg-transparent border-b border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        onChange({
                          ...resume,
                          additionalSections: resume.additionalSections.filter((x) => x.id !== sec.id),
                          updatedAt: Date.now(),
                        })
                      }
                      className="text-xs text-red-600 hover:underline cursor-pointer"
                    >
                      Remove Section
                    </button>
                  </div>
                  {sec.items.map((item, iIdx) => (
                    <div key={item.id} className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <input
                        value={item.heading}
                        onChange={(e) => {
                          const next = [...resume.additionalSections];
                          const items = [...sec.items];
                          items[iIdx] = { ...item, heading: e.target.value };
                          next[sIdx] = { ...sec, items };
                          onChange({ ...resume, additionalSections: next, updatedAt: Date.now() });
                        }}
                        placeholder="Title / Role / Language"
                        className={inputCls}
                      />
                      <input
                        value={item.subheading}
                        onChange={(e) => {
                          const next = [...resume.additionalSections];
                          const items = [...sec.items];
                          items[iIdx] = { ...item, subheading: e.target.value };
                          next[sIdx] = { ...sec, items };
                          onChange({ ...resume, additionalSections: next, updatedAt: Date.now() });
                        }}
                        placeholder="Organization / Proficiency"
                        className={inputCls}
                      />
                      <input
                        value={item.date}
                        onChange={(e) => {
                          const next = [...resume.additionalSections];
                          const items = [...sec.items];
                          items[iIdx] = { ...item, date: e.target.value };
                          next[sIdx] = { ...sec, items };
                          onChange({ ...resume, additionalSections: next, updatedAt: Date.now() });
                        }}
                        placeholder="Year / Duration"
                        className={inputCls}
                      />
                      <textarea
                        rows={2}
                        value={item.bullets.join("\n")}
                        onChange={(e) => {
                          const next = [...resume.additionalSections];
                          const items = [...sec.items];
                          items[iIdx] = { ...item, bullets: e.target.value.split("\n") };
                          next[sIdx] = { ...sec, items };
                          onChange({ ...resume, additionalSections: next, updatedAt: Date.now() });
                        }}
                        placeholder="One bullet point per line"
                        className={`${inputCls} sm:col-span-3`}
                      />
                    </div>
                  ))}
                  <button
                    type="button"
                    onClick={() => {
                      const next = [...resume.additionalSections];
                      next[sIdx] = {
                        ...sec,
                        items: [
                          ...sec.items,
                          { id: uid("item"), heading: "", subheading: "", date: "", bullets: [] },
                        ],
                      };
                      onChange({ ...resume, additionalSections: next, updatedAt: Date.now() });
                    }}
                    className="text-xs text-[#1D4ED8] dark:text-cyan-400 font-medium hover:underline cursor-pointer"
                  >
                    + Add Item to {sec.title}
                  </button>
                </div>
              ))}

              <div className="p-4 rounded-xl border border-[#1D4ED8]/25 dark:border-cyan-400/25 bg-[#1D4ED8]/5 dark:bg-cyan-950/20 space-y-3">
                <div className="flex items-start gap-2.5">
                  <Sparkles className="w-4 h-4 text-[#1D4ED8] dark:text-cyan-400 shrink-0 mt-0.5" />
                  <div className="text-xs text-slate-700 dark:text-slate-300 space-y-1">
                    <p className="font-semibold text-slate-900 dark:text-white">
                      Ready to Generate with Metis AI Resume Engine
                    </p>
                    <p>
                      Metis will refine your summary, turn your raw experience & project notes into crisp action-oriented bullets, organize your technical skills, and maintain 100% factual accuracy (never inventing jobs, degrees, or metrics).
                    </p>
                  </div>
                </div>
                {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}
                <div className="flex flex-wrap gap-2.5">
                  <button
                    type="button"
                    disabled={generating}
                    onClick={handleGenerateResume}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-semibold transition-colors disabled:opacity-60 cursor-pointer whitespace-nowrap"
                  >
                    {generating ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        Generating Polished Resume…
                      </>
                    ) : (
                      <>
                        <Wand2 className="w-4 h-4" />
                        Generate Professional Resume with AI
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => onCompleteAndEdit(resume)}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1424] text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-[#1D4ED8] cursor-pointer whitespace-nowrap"
                  >
                    Open Directly in Live Editor
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer Prev / Next Controls */}
        <div className="flex items-center justify-between pt-4 border-t border-slate-200 dark:border-slate-800">
          <button
            type="button"
            disabled={stepIdx === 0}
            onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 disabled:opacity-40 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Previous
          </button>
          {stepIdx < BUILDER_STEPS.length - 1 ? (
            <button
              type="button"
              onClick={() => setStepIdx((i) => Math.min(BUILDER_STEPS.length - 1, i + 1))}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-semibold cursor-pointer"
            >
              Next: {BUILDER_STEPS[stepIdx + 1].label}
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          ) : (
            <button
              type="button"
              disabled={generating}
              onClick={handleGenerateResume}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-semibold disabled:opacity-60 cursor-pointer"
            >
              {generating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
              Generate Resume
            </button>
          )}
        </div>
      </div>

      {/* Right: Live Instant Preview */}
      <div className="xl:col-span-5 space-y-2.5">
        <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
          <span className="font-medium text-slate-700 dark:text-slate-300">Live ATS Preview</span>
          <span>Updates as you type</span>
        </div>
        <div className="overflow-auto max-h-[760px] rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100/70 dark:bg-[#060913] p-3">
          <ResumePreviewSheet resume={resume} />
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 2. INTERACTIVE LIVE RESUME EDITOR + AI EDITING ASSISTANT + VERIFIED EXPORTS
// ---------------------------------------------------------------------------

interface InteractiveResumeEditorViewProps {
  resume: ResumeDocument;
  initialFocus?: "content" | "ai";
  onChange: (next: ResumeDocument) => void;
  onSaveVersion: (label: string) => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
}

export function InteractiveResumeEditorView({
  resume,
  initialFocus = "content",
  onChange,
  onSaveVersion,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
}: InteractiveResumeEditorViewProps) {
  const [activePanel, setActivePanel] = useState<
    "personal" | "summary" | "experience" | "projects" | "skills" | "education" | "certifications" | "layout" | "ai"
  >(initialFocus === "ai" ? "ai" : "summary");
  const [aiCommand, setAiCommand] = useState("");
  const [aiScope, setAiScope] = useState("all");
  const [aiLoading, setAiLoading] = useState(false);
  const [aiNotice, setAiNotice] = useState<string | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);

  const [exportingFmt, setExportingFmt] = useState<"pdf" | "docx" | "txt" | null>(null);
  const [lastExport, setLastExport] = useState<ResumeExportVerification | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);
  const [draggedSection, setDraggedSection] = useState<ResumeSectionKey | null>(null);

  const handleExport = async (format: "pdf" | "docx" | "txt") => {
    setExportError(null);
    setExportingFmt(format);
    try {
      const verified = await exportResumeVerifiedApi(resume, format);
      setLastExport(verified);
      downloadVerifiedExport(verified);
    } catch (err) {
      setExportError(err instanceof Error ? err.message : `Failed to export ${format.toUpperCase()}.`);
    } finally {
      setExportingFmt(null);
    }
  };

  const handleRunAiCommand = async (cmdOverride?: string) => {
    const instruction = (cmdOverride ?? aiCommand).trim();
    if (!instruction) return;
    setAiError(null);
    setAiNotice(null);
    setAiLoading(true);
    try {
      const res = await improveResumeWithAiApi({
        resume,
        instruction,
        targetSection: aiScope,
      });
      onChange(res.resume);
      setAiNotice(res.explanation);
      if (!cmdOverride) setAiCommand("");
    } catch (err) {
      setAiError(err instanceof Error ? err.message : "AI editing command failed.");
    } finally {
      setAiLoading(false);
    }
  };

  const moveSection = (index: number, delta: -1 | 1) => {
    const next = [...resume.sectionOrder];
    const target = index + delta;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    onChange({ ...resume, sectionOrder: next, updatedAt: Date.now() });
  };

  const handleDropSection = (targetKey: ResumeSectionKey) => {
    if (!draggedSection || draggedSection === targetKey) return;
    const next = [...resume.sectionOrder];
    const fromIdx = next.indexOf(draggedSection);
    const toIdx = next.indexOf(targetKey);
    if (fromIdx === -1 || toIdx === -1) return;
    next.splice(fromIdx, 1);
    next.splice(toIdx, 0, draggedSection);
    onChange({ ...resume, sectionOrder: next, updatedAt: Date.now() });
    setDraggedSection(null);
  };

  const inputCls =
    "w-full rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#0B1120] px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/40 dark:focus:ring-cyan-400/40";

  return (
    <div className="space-y-4">
      {/* Top Editor Action & Verified Export Bar */}
      <div className="bg-white dark:bg-[#0D1424] border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <input
            value={resume.title}
            onChange={(e) => onChange({ ...resume, title: e.target.value, updatedAt: Date.now() })}
            aria-label="Resume title"
            className="text-sm font-semibold text-slate-900 dark:text-white bg-transparent border-b border-transparent hover:border-slate-300 focus:border-[#1D4ED8] focus:outline-none px-1 py-0.5 min-w-[180px]"
          />
          <div className="flex items-center gap-1 border-l border-slate-200 dark:border-slate-800 pl-2">
            <button
              type="button"
              onClick={onUndo}
              disabled={!canUndo}
              title="Undo"
              className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 disabled:opacity-35 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onRedo}
              disabled={!canRedo}
              title="Redo"
              className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 disabled:opacity-35 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <Redo2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              onSaveVersion(`Manual snapshot · ${new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`);
              setSavedNotice(true);
              window.setTimeout(() => setSavedNotice(false), 2200);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111A2E] text-xs font-medium text-slate-800 dark:text-slate-200 hover:border-[#1D4ED8] cursor-pointer whitespace-nowrap"
          >
            {savedNotice ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Save className="w-3.5 h-3.5 text-[#1D4ED8] dark:text-cyan-400" />}
            {savedNotice ? "Saved" : "Save Snapshot"}
          </button>

          <button
            type="button"
            onClick={() => printNativeOrBrowser(resume.title || "Metis Resume")}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5" /> Print
          </button>

          <button
            type="button"
            disabled={exportingFmt !== null}
            onClick={() => handleExport("pdf")}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-semibold disabled:opacity-60 cursor-pointer whitespace-nowrap"
          >
            {exportingFmt === "pdf" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
            Download PDF
          </button>

          <button
            type="button"
            disabled={exportingFmt !== null}
            onClick={() => handleExport("docx")}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#1D4ED8]/30 dark:border-cyan-400/30 bg-[#1D4ED8]/8 dark:bg-cyan-500/10 text-[#1D4ED8] dark:text-cyan-300 text-xs font-semibold hover:bg-[#1D4ED8]/15 disabled:opacity-60 cursor-pointer whitespace-nowrap"
          >
            {exportingFmt === "docx" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileText className="w-3.5 h-3.5" />}
            Download DOCX
          </button>

          <button
            type="button"
            disabled={exportingFmt !== null}
            onClick={() => handleExport("txt")}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-60 cursor-pointer whitespace-nowrap"
          >
            {exportingFmt === "txt" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileCode className="w-3.5 h-3.5" />}
            TXT
          </button>
        </div>
      </div>

      {/* Verified Binary Export Feedback */}
      {exportError && (
        <div className="p-3 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300">
          {exportError}
        </div>
      )}
      {lastExport && (
        <div className="p-3 rounded-lg border border-emerald-200 dark:border-emerald-900/50 bg-emerald-50/70 dark:bg-emerald-950/20 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 text-emerald-800 dark:text-emerald-300">
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span className="font-medium">
              Verified {lastExport.format.toUpperCase()} exported: {lastExport.fileName}
            </span>
            <span className="text-emerald-700/80 dark:text-emerald-400/80 tabular-nums">
              · {(lastExport.sizeBytes / 1024).toFixed(1)} KB · {lastExport.validation.signature}
              {lastExport.validation.metrics.pageCount ? ` · ${lastExport.validation.metrics.pageCount} page(s)` : ""}
              {lastExport.validation.metrics.zipEntryCount ? ` · ${lastExport.validation.metrics.zipEntryCount} OOXML entries` : ""}
            </span>
          </div>
          <span className="font-mono text-[11px] text-emerald-700/70 dark:text-emerald-400/70">
            SHA-256: {lastExport.validation.sha256.slice(0, 12)}…
          </span>
        </div>
      )}

      {/* Split Workspace */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Left Editor Controls */}
        <div className="xl:col-span-5 bg-white dark:bg-[#0D1424] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="flex items-center gap-1 overflow-x-auto p-2 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#090E1A]">
            {(
              [
                ["ai", "AI Assistant"],
                ["personal", "Personal"],
                ["summary", "Summary"],
                ["experience", "Experience"],
                ["projects", "Projects"],
                ["skills", "Skills"],
                ["education", "Education"],
                ["certifications", "Certs"],
                ["layout", "Design & Order"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setActivePanel(key)}
                className={`px-2.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  activePanel === key
                    ? "bg-[#1D4ED8] text-white"
                    : "text-slate-600 dark:text-slate-400 hover:bg-slate-200/60 dark:hover:bg-slate-800"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="p-4 max-h-[760px] overflow-y-auto space-y-4">
            {/* AI EDITING ASSISTANT */}
            {activePanel === "ai" && (
              <div className="space-y-3.5">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-[#1D4ED8] dark:text-cyan-400" />
                    AI Resume Editing Assistant
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    Give natural-language instructions to refine specific sections without starting over or fabricating facts.
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Scope
                  </label>
                  <select
                    value={aiScope}
                    onChange={(e) => setAiScope(e.target.value)}
                    className={inputCls}
                  >
                    <option value="all">Entire Resume</option>
                    <option value="summary">Professional Summary only</option>
                    <option value="experience">Work Experience bullets only</option>
                    <option value="projects">Projects section only</option>
                    <option value="skills">Technical Skills organization only</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Editing Command
                  </label>
                  <textarea
                    rows={3}
                    value={aiCommand}
                    onChange={(e) => setAiCommand(e.target.value)}
                    placeholder='e.g. "Make my professional summary shorter and emphasize backend API design."'
                    className={inputCls}
                  />
                </div>

                <button
                  type="button"
                  disabled={aiLoading || !aiCommand.trim()}
                  onClick={() => handleRunAiCommand()}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
                >
                  {aiLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Wand2 className="w-4 h-4" />}
                  {aiLoading ? "Applying Targeted Edit…" : "Apply AI Edit"}
                </button>

                {aiNotice && (
                  <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 text-xs text-emerald-800 dark:text-emerald-300 flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{aiNotice}</span>
                  </div>
                )}
                {aiError && (
                  <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
                    {aiError}
                  </div>
                )}

                <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2">
                  <p className="text-xs font-medium text-slate-600 dark:text-slate-400">
                    One-Click Editing Commands
                  </p>
                  <div className="space-y-1.5">
                    {AI_QUICK_COMMANDS.map((cmd) => (
                      <button
                        key={cmd}
                        type="button"
                        disabled={aiLoading}
                        onClick={() => handleRunAiCommand(cmd)}
                        className="w-full text-left px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 text-xs text-slate-700 dark:text-slate-300 hover:border-[#1D4ED8] hover:text-[#1D4ED8] dark:hover:text-cyan-300 transition-colors cursor-pointer"
                      >
                        {cmd}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* PERSONAL */}
            {activePanel === "personal" && (
              <div className="space-y-3">
                {(
                  [
                    ["fullName", "Full Name"],
                    ["headline", "Professional Headline"],
                    ["email", "Email"],
                    ["phone", "Phone"],
                    ["location", "City & Country"],
                    ["linkedin", "LinkedIn"],
                    ["github", "GitHub"],
                    ["portfolio", "Portfolio"],
                    ["otherLink", "Other Link"],
                  ] as const
                ).map(([k, lbl]) => (
                  <div key={k}>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                      {lbl}
                    </label>
                    <input
                      value={resume.personal[k]}
                      onChange={(e) =>
                        onChange({
                          ...resume,
                          personal: { ...resume.personal, [k]: e.target.value },
                          updatedAt: Date.now(),
                        })
                      }
                      className={inputCls}
                    />
                  </div>
                ))}
              </div>
            )}

            {/* SUMMARY */}
            {activePanel === "summary" && (
              <div className="space-y-3">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Professional Summary
                </label>
                <textarea
                  rows={6}
                  value={resume.summary}
                  onChange={(e) => onChange({ ...resume, summary: e.target.value, updatedAt: Date.now() })}
                  placeholder="Write a crisp, factual 2–4 sentence professional summary..."
                  className={inputCls}
                />
                <p className="text-[11px] text-slate-500 tabular-nums">
                  {resume.summary.trim() ? resume.summary.trim().split(/\s+/).length : 0} words · Ideal target: 40–75 words
                </p>
              </div>
            )}

            {/* EXPERIENCE */}
            {activePanel === "experience" && (
              <div className="space-y-4">
                <button
                  type="button"
                  onClick={() =>
                    onChange({
                      ...resume,
                      experience: [
                        ...resume.experience,
                        {
                          id: uid("exp"),
                          company: "",
                          jobTitle: "",
                          location: "",
                          duration: "",
                          responsibilities: "",
                          achievements: "",
                          technologies: "",
                          bullets: [""],
                        },
                      ],
                      updatedAt: Date.now(),
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1D4ED8] text-white text-xs font-medium cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Experience
                </button>
                {resume.experience.map((exp, idx) => (
                  <div
                    key={exp.id}
                    className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 space-y-2.5"
                  >
                    <div className="flex justify-between items-center">
                      <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                        {exp.jobTitle || `Role #${idx + 1}`}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          onChange({
                            ...resume,
                            experience: resume.experience.filter((x) => x.id !== exp.id),
                            updatedAt: Date.now(),
                          })
                        }
                        className="text-xs text-red-600 hover:underline cursor-pointer"
                      >
                        Delete
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        value={exp.jobTitle}
                        onChange={(e) => {
                          const next = [...resume.experience];
                          next[idx] = { ...exp, jobTitle: e.target.value };
                          onChange({ ...resume, experience: next, updatedAt: Date.now() });
                        }}
                        placeholder="Job Title"
                        className={inputCls}
                      />
                      <input
                        value={exp.company}
                        onChange={(e) => {
                          const next = [...resume.experience];
                          next[idx] = { ...exp, company: e.target.value };
                          onChange({ ...resume, experience: next, updatedAt: Date.now() });
                        }}
                        placeholder="Company"
                        className={inputCls}
                      />
                      <input
                        value={exp.duration}
                        onChange={(e) => {
                          const next = [...resume.experience];
                          next[idx] = { ...exp, duration: e.target.value };
                          onChange({ ...resume, experience: next, updatedAt: Date.now() });
                        }}
                        placeholder="Duration"
                        className={inputCls}
                      />
                      <input
                        value={exp.location}
                        onChange={(e) => {
                          const next = [...resume.experience];
                          next[idx] = { ...exp, location: e.target.value };
                          onChange({ ...resume, experience: next, updatedAt: Date.now() });
                        }}
                        placeholder="Location"
                        className={inputCls}
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-500 mb-1">
                        Bullet Points (one per line)
                      </label>
                      <textarea
                        rows={4}
                        value={exp.bullets.join("\n")}
                        onChange={(e) => {
                          const next = [...resume.experience];
                          next[idx] = { ...exp, bullets: e.target.value.split("\n") };
                          onChange({ ...resume, experience: next, updatedAt: Date.now() });
                        }}
                        className={inputCls}
                      />
                    </div>
                    <input
                      value={exp.technologies}
                      onChange={(e) => {
                        const next = [...resume.experience];
                        next[idx] = { ...exp, technologies: e.target.value };
                        onChange({ ...resume, experience: next, updatedAt: Date.now() });
                      }}
                      placeholder="Technologies used"
                      className={inputCls}
                    />
                  </div>
                ))}
              </div>
            )}

            {/* PROJECTS */}
            {activePanel === "projects" && (
              <div className="space-y-4">
                <button
                  type="button"
                  onClick={() =>
                    onChange({
                      ...resume,
                      projects: [
                        ...resume.projects,
                        {
                          id: uid("proj"),
                          name: "",
                          duration: "",
                          description: "",
                          contribution: "",
                          functionalities: "",
                          technologies: "",
                          githubUrl: "",
                          liveUrl: "",
                          bullets: [""],
                        },
                      ],
                      updatedAt: Date.now(),
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1D4ED8] text-white text-xs font-medium cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Project
                </button>
                {resume.projects.map((proj, idx) => (
                  <div
                    key={proj.id}
                    className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 space-y-2.5"
                  >
                    <div className="flex justify-between items-center">
                      <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                        {proj.name || `Project #${idx + 1}`}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          onChange({
                            ...resume,
                            projects: resume.projects.filter((x) => x.id !== proj.id),
                            updatedAt: Date.now(),
                          })
                        }
                        className="text-xs text-red-600 hover:underline cursor-pointer"
                      >
                        Delete
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        value={proj.name}
                        onChange={(e) => {
                          const next = [...resume.projects];
                          next[idx] = { ...proj, name: e.target.value };
                          onChange({ ...resume, projects: next, updatedAt: Date.now() });
                        }}
                        placeholder="Project Name"
                        className={inputCls}
                      />
                      <input
                        value={proj.duration}
                        onChange={(e) => {
                          const next = [...resume.projects];
                          next[idx] = { ...proj, duration: e.target.value };
                          onChange({ ...resume, projects: next, updatedAt: Date.now() });
                        }}
                        placeholder="Duration"
                        className={inputCls}
                      />
                      <input
                        value={proj.githubUrl}
                        onChange={(e) => {
                          const next = [...resume.projects];
                          next[idx] = { ...proj, githubUrl: e.target.value };
                          onChange({ ...resume, projects: next, updatedAt: Date.now() });
                        }}
                        placeholder="GitHub URL"
                        className={inputCls}
                      />
                      <input
                        value={proj.liveUrl}
                        onChange={(e) => {
                          const next = [...resume.projects];
                          next[idx] = { ...proj, liveUrl: e.target.value };
                          onChange({ ...resume, projects: next, updatedAt: Date.now() });
                        }}
                        placeholder="Live Demo URL"
                        className={inputCls}
                      />
                    </div>
                    <textarea
                      rows={3}
                      value={proj.bullets.join("\n")}
                      onChange={(e) => {
                        const next = [...resume.projects];
                        next[idx] = { ...proj, bullets: e.target.value.split("\n") };
                        onChange({ ...resume, projects: next, updatedAt: Date.now() });
                      }}
                      placeholder="Project bullet points (one per line)"
                      className={inputCls}
                    />
                    <input
                      value={proj.technologies}
                      onChange={(e) => {
                        const next = [...resume.projects];
                        next[idx] = { ...proj, technologies: e.target.value };
                        onChange({ ...resume, projects: next, updatedAt: Date.now() });
                      }}
                      placeholder="Tech stack"
                      className={inputCls}
                    />
                  </div>
                ))}
              </div>
            )}

            {/* SKILLS */}
            {activePanel === "skills" && (
              <div className="space-y-3">
                {SKILL_CATEGORIES.map((cat) => (
                  <div key={cat.key}>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      {cat.label} (comma-separated)
                    </label>
                    <input
                      value={(resume.skills[cat.key] || []).join(", ")}
                      onChange={(e) =>
                        onChange({
                          ...resume,
                          skills: {
                            ...resume.skills,
                            [cat.key]: e.target.value
                              .split(",")
                              .map((s) => s.trim())
                              .filter(Boolean),
                          },
                          updatedAt: Date.now(),
                        })
                      }
                      placeholder={cat.placeholder}
                      className={inputCls}
                    />
                  </div>
                ))}
              </div>
            )}

            {/* EDUCATION */}
            {activePanel === "education" && (
              <div className="space-y-3">
                <button
                  type="button"
                  onClick={() =>
                    onChange({
                      ...resume,
                      education: [
                        ...resume.education,
                        {
                          id: uid("edu"),
                          institution: "",
                          degree: "",
                          branch: "",
                          startYear: "",
                          graduationYear: "",
                          grade: "",
                          coursework: "",
                          achievements: "",
                        },
                      ],
                      updatedAt: Date.now(),
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1D4ED8] text-white text-xs font-medium cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Education
                </button>
                {resume.education.map((ed, idx) => (
                  <div
                    key={ed.id}
                    className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 space-y-2"
                  >
                    <div className="flex justify-between">
                      <span className="text-xs font-semibold">{ed.institution || `Education #${idx + 1}`}</span>
                      <button
                        type="button"
                        onClick={() =>
                          onChange({
                            ...resume,
                            education: resume.education.filter((x) => x.id !== ed.id),
                            updatedAt: Date.now(),
                          })
                        }
                        className="text-xs text-red-600 hover:underline cursor-pointer"
                      >
                        Delete
                      </button>
                    </div>
                    <input
                      value={ed.institution}
                      onChange={(e) => {
                        const next = [...resume.education];
                        next[idx] = { ...ed, institution: e.target.value };
                        onChange({ ...resume, education: next, updatedAt: Date.now() });
                      }}
                      placeholder="Institution"
                      className={inputCls}
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        value={ed.degree}
                        onChange={(e) => {
                          const next = [...resume.education];
                          next[idx] = { ...ed, degree: e.target.value };
                          onChange({ ...resume, education: next, updatedAt: Date.now() });
                        }}
                        placeholder="Degree"
                        className={inputCls}
                      />
                      <input
                        value={ed.branch}
                        onChange={(e) => {
                          const next = [...resume.education];
                          next[idx] = { ...ed, branch: e.target.value };
                          onChange({ ...resume, education: next, updatedAt: Date.now() });
                        }}
                        placeholder="Specialization"
                        className={inputCls}
                      />
                      <input
                        value={ed.graduationYear}
                        onChange={(e) => {
                          const next = [...resume.education];
                          next[idx] = { ...ed, graduationYear: e.target.value };
                          onChange({ ...resume, education: next, updatedAt: Date.now() });
                        }}
                        placeholder="Graduation Year"
                        className={inputCls}
                      />
                      <input
                        value={ed.grade}
                        onChange={(e) => {
                          const next = [...resume.education];
                          next[idx] = { ...ed, grade: e.target.value };
                          onChange({ ...resume, education: next, updatedAt: Date.now() });
                        }}
                        placeholder="CGPA / Grade"
                        className={inputCls}
                      />
                    </div>
                    <input
                      value={ed.coursework}
                      onChange={(e) => {
                        const next = [...resume.education];
                        next[idx] = { ...ed, coursework: e.target.value };
                        onChange({ ...resume, education: next, updatedAt: Date.now() });
                      }}
                      placeholder="Relevant coursework"
                      className={inputCls}
                    />
                  </div>
                ))}
              </div>
            )}

            {/* CERTIFICATIONS */}
            {activePanel === "certifications" && (
              <div className="space-y-3">
                <button
                  type="button"
                  onClick={() =>
                    onChange({
                      ...resume,
                      certifications: [
                        ...resume.certifications,
                        { id: uid("cert"), title: "", issuer: "", date: "", category: "certification", details: "" },
                      ],
                      updatedAt: Date.now(),
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1D4ED8] text-white text-xs font-medium cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Certification / Award
                </button>
                {resume.certifications.map((cert, idx) => (
                  <div
                    key={cert.id}
                    className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 space-y-2"
                  >
                    <div className="flex justify-between">
                      <span className="text-xs font-semibold">{cert.title || `Item #${idx + 1}`}</span>
                      <button
                        type="button"
                        onClick={() =>
                          onChange({
                            ...resume,
                            certifications: resume.certifications.filter((x) => x.id !== cert.id),
                            updatedAt: Date.now(),
                          })
                        }
                        className="text-xs text-red-600 hover:underline cursor-pointer"
                      >
                        Delete
                      </button>
                    </div>
                    <input
                      value={cert.title}
                      onChange={(e) => {
                        const next = [...resume.certifications];
                        next[idx] = { ...cert, title: e.target.value };
                        onChange({ ...resume, certifications: next, updatedAt: Date.now() });
                      }}
                      placeholder="Title"
                      className={inputCls}
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        value={cert.issuer}
                        onChange={(e) => {
                          const next = [...resume.certifications];
                          next[idx] = { ...cert, issuer: e.target.value };
                          onChange({ ...resume, certifications: next, updatedAt: Date.now() });
                        }}
                        placeholder="Issuer"
                        className={inputCls}
                      />
                      <input
                        value={cert.date}
                        onChange={(e) => {
                          const next = [...resume.certifications];
                          next[idx] = { ...cert, date: e.target.value };
                          onChange({ ...resume, certifications: next, updatedAt: Date.now() });
                        }}
                        placeholder="Date"
                        className={inputCls}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* DESIGN, TYPOGRAPHY & DRAG-AND-DROP SECTION ORDERING */}
            {activePanel === "layout" && (
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Active Template
                  </label>
                  <select
                    value={resume.style.templateId}
                    onChange={(e) => {
                      const tpl = RESUME_TEMPLATES.find((t) => t.id === e.target.value);
                      onChange({
                        ...resume,
                        style: {
                          ...resume.style,
                          templateId: e.target.value,
                          accentColor: tpl?.defaultAccent || resume.style.accentColor,
                          fontFamily: tpl?.defaultFont || resume.style.fontFamily,
                          headingStyle: tpl?.defaultHeadingStyle || resume.style.headingStyle,
                        },
                        updatedAt: Date.now(),
                      });
                    }}
                    className={inputCls}
                  >
                    {RESUME_TEMPLATES.map((t) => (
                      <option key={t.id} value={t.id}>
                        [{t.categoryLabel}] {t.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Font Family
                    </label>
                    <select
                      value={resume.style.fontFamily}
                      onChange={(e) =>
                        onChange({
                          ...resume,
                          style: { ...resume.style, fontFamily: e.target.value as ResumeFontFamily },
                          updatedAt: Date.now(),
                        })
                      }
                      className={inputCls}
                    >
                      <option value="helvetica">Helvetica / Arial (ATS)</option>
                      <option value="plus-jakarta">Plus Jakarta Sans</option>
                      <option value="dm-sans">DM Sans</option>
                      <option value="georgia">Georgia (Executive Serif)</option>
                      <option value="source-serif">Source Serif 4</option>
                      <option value="ibm-mono">IBM Plex Mono</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Heading Style
                    </label>
                    <select
                      value={resume.style.headingStyle}
                      onChange={(e) =>
                        onChange({
                          ...resume,
                          style: { ...resume.style, headingStyle: e.target.value as ResumeHeadingStyle },
                          updatedAt: Date.now(),
                        })
                      }
                      className={inputCls}
                    >
                      <option value="underline">Hairline Underline</option>
                      <option value="caps-clean">Bold Accent Rule</option>
                      <option value="left-bar">Accent Marker</option>
                      <option value="minimal">Minimal Clean</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1 tabular-nums">
                      Font: {resume.style.fontSizePt}pt
                    </label>
                    <input
                      type="range"
                      min={9}
                      max={12}
                      step={0.5}
                      value={resume.style.fontSizePt}
                      onChange={(e) =>
                        onChange({
                          ...resume,
                          style: { ...resume.style, fontSizePt: Number(e.target.value) },
                          updatedAt: Date.now(),
                        })
                      }
                      className="w-full accent-[#1D4ED8]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1 tabular-nums">
                      Spacing: {resume.style.lineSpacing.toFixed(2)}
                    </label>
                    <input
                      type="range"
                      min={1.15}
                      max={1.6}
                      step={0.05}
                      value={resume.style.lineSpacing}
                      onChange={(e) =>
                        onChange({
                          ...resume,
                          style: { ...resume.style, lineSpacing: Number(e.target.value) },
                          updatedAt: Date.now(),
                        })
                      }
                      className="w-full accent-[#1D4ED8]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1 tabular-nums">
                      Margin: {resume.style.marginIn.toFixed(2)}in
                    </label>
                    <input
                      type="range"
                      min={0.45}
                      max={0.9}
                      step={0.05}
                      value={resume.style.marginIn}
                      onChange={(e) =>
                        onChange({
                          ...resume,
                          style: { ...resume.style, marginIn: Number(e.target.value) },
                          updatedAt: Date.now(),
                        })
                      }
                      className="w-full accent-[#1D4ED8]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Accent Color
                  </label>
                  <div className="flex flex-wrap items-center gap-2">
                    {ACCENT_PRESETS.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        onClick={() =>
                          onChange({
                            ...resume,
                            style: { ...resume.style, accentColor: hex },
                            updatedAt: Date.now(),
                          })
                        }
                        aria-label={`Set accent color ${hex}`}
                        className={`w-6 h-6 rounded-md border-2 cursor-pointer ${
                          resume.style.accentColor === hex ? "border-slate-900 dark:border-white scale-110" : "border-transparent"
                        }`}
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                  </div>
                </div>

                <label className="flex items-center justify-between p-3 rounded-lg border border-slate-200 dark:border-slate-800 cursor-pointer">
                  <div>
                    <span className="text-xs font-medium text-slate-900 dark:text-white block">
                      One-Page Resume Mode
                    </span>
                    <span className="text-[11px] text-slate-500">
                      Automatically tightens margins & line height for single-page export
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={resume.style.onePageMode}
                    onChange={(e) =>
                      onChange({
                        ...resume,
                        style: { ...resume.style, onePageMode: e.target.checked },
                        updatedAt: Date.now(),
                      })
                    }
                    className="w-4 h-4 accent-[#1D4ED8]"
                  />
                </label>

                <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2">
                  <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                    Drag & Drop Section Order
                  </p>
                  <div className="space-y-1.5">
                    {resume.sectionOrder.map((secKey, idx) => (
                      <div
                        key={secKey}
                        draggable
                        onDragStart={() => setDraggedSection(secKey)}
                        onDragOver={(e: DragEvent<HTMLDivElement>) => e.preventDefault()}
                        onDrop={() => handleDropSection(secKey)}
                        className="flex items-center justify-between px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B1120] cursor-grab active:cursor-grabbing"
                      >
                        <div className="flex items-center gap-2 text-xs font-medium text-slate-800 dark:text-slate-200">
                          <GripVertical className="w-3.5 h-3.5 text-slate-400" />
                          <span>{SECTION_LABELS[secKey] || secKey}</span>
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => moveSection(idx, -1)}
                            disabled={idx === 0}
                            className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-800 disabled:opacity-30 cursor-pointer"
                            aria-label="Move section up"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => moveSection(idx, 1)}
                            disabled={idx === resume.sectionOrder.length - 1}
                            className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-800 disabled:opacity-30 cursor-pointer"
                            aria-label="Move section down"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right Live Preview */}
        <div className="xl:col-span-7 overflow-auto max-h-[820px] rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100/80 dark:bg-[#060913] p-4">
          <ResumePreviewSheet resume={resume} id="metis-resume-print-sheet" />
        </div>
      </div>
    </div>
  );
}
