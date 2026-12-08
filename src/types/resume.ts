export type ResumeWorkspaceView =
  | "dashboard"
  | "builder"
  | "upload"
  | "editor"
  | "ats"
  | "matcher"
  | "improver"
  | "cover-letter"
  | "summary"
  | "skills"
  | "templates"
  | "library"
  | "compare"
  | "interview";

export type ResumeRoleCategory =
  | "General"
  | "Software Engineer"
  | "Backend Developer"
  | "Frontend Developer"
  | "Full-Stack Developer"
  | "Data Analyst"
  | "AI/ML Engineer"
  | "Cybersecurity"
  | "Cloud Engineer"
  | "Business Analyst"
  | "Researcher"
  | "Company-Specific";

export const RESUME_ROLE_CATEGORIES: ResumeRoleCategory[] = [
  "General",
  "Software Engineer",
  "Backend Developer",
  "Frontend Developer",
  "Full-Stack Developer",
  "Data Analyst",
  "AI/ML Engineer",
  "Cybersecurity",
  "Cloud Engineer",
  "Business Analyst",
  "Researcher",
  "Company-Specific",
];

export type ResumeFontFamily =
  | "plus-jakarta"
  | "source-serif"
  | "helvetica"
  | "georgia"
  | "dm-sans"
  | "ibm-mono";

export type ResumeHeadingStyle = "underline" | "caps-clean" | "left-bar" | "minimal";

export type ResumeSectionKey =
  | "summary"
  | "experience"
  | "projects"
  | "skills"
  | "education"
  | "certifications"
  | "additional";

export interface ResumePersonalInfo {
  fullName: string;
  headline: string;
  email: string;
  phone: string;
  location: string;
  linkedin: string;
  github: string;
  portfolio: string;
  otherLink: string;
}

export interface ResumeEducationEntry {
  id: string;
  institution: string;
  degree: string;
  branch: string;
  startYear: string;
  graduationYear: string;
  grade: string;
  coursework: string;
  achievements: string;
}

export interface ResumeExperienceEntry {
  id: string;
  company: string;
  jobTitle: string;
  location: string;
  duration: string;
  responsibilities: string;
  achievements: string;
  technologies: string;
  bullets: string[];
}

export interface ResumeProjectEntry {
  id: string;
  name: string;
  duration: string;
  description: string;
  contribution: string;
  functionalities: string;
  technologies: string;
  githubUrl: string;
  liveUrl: string;
  bullets: string[];
}

export interface ResumeSkillsGroup {
  languages: string[];
  frameworks: string[];
  databases: string[];
  cloud: string[];
  tools: string[];
  csConcepts: string[];
  other: string[];
}

export interface ResumeCertificationEntry {
  id: string;
  title: string;
  issuer: string;
  date: string;
  category: "certification" | "course" | "academic" | "hackathon" | "competition" | "publication" | "award";
  details: string;
}

export type AdditionalSectionKind =
  | "internships"
  | "research"
  | "publications"
  | "leadership"
  | "volunteering"
  | "extracurricular"
  | "languages"
  | "interests"
  | "custom";

export interface ResumeAdditionalItem {
  id: string;
  heading: string;
  subheading: string;
  date: string;
  bullets: string[];
}

export interface ResumeAdditionalSection {
  id: string;
  kind: AdditionalSectionKind;
  title: string;
  items: ResumeAdditionalItem[];
}

export interface ResumeStyleConfig {
  templateId: string;
  fontFamily: ResumeFontFamily;
  fontSizePt: number; // 9 - 12
  lineSpacing: number; // 1.15 - 1.6
  marginIn: number; // 0.45 - 0.9
  accentColor: string; // hex e.g. #1D4ED8
  headingStyle: ResumeHeadingStyle;
  onePageMode: boolean;
}

export interface ResumeVersionSnapshot {
  id: string;
  label: string;
  timestamp: number;
  summary: string;
  experienceBulletsCount: number;
  projectBulletsCount: number;
  templateId: string;
}

export interface ResumeDocument {
  id: string;
  title: string;
  roleCategory: ResumeRoleCategory;
  targetRole: string;
  targetCompany: string;
  personal: ResumePersonalInfo;
  summary: string;
  education: ResumeEducationEntry[];
  experience: ResumeExperienceEntry[];
  projects: ResumeProjectEntry[];
  skills: ResumeSkillsGroup;
  certifications: ResumeCertificationEntry[];
  additionalSections: ResumeAdditionalSection[];
  sectionOrder: ResumeSectionKey[];
  style: ResumeStyleConfig;
  atsScore?: number;
  versionHistory: ResumeVersionSnapshot[];
  createdAt: number;
  updatedAt: number;
}

export interface ResumeTemplateSpec {
  id: string;
  name: string;
  category: "ats" | "modern" | "specialized";
  categoryLabel: string;
  targetAudience: string;
  atsFriendly: boolean;
  layout: "single-column" | "modern-header" | "compact-tech" | "executive-serif";
  defaultAccent: string;
  defaultFont: ResumeFontFamily;
  defaultHeadingStyle: ResumeHeadingStyle;
  recommendedOrder: ResumeSectionKey[];
  description: string;
}

export const RESUME_TEMPLATES: ResumeTemplateSpec[] = [
  // ATS-Friendly (5)
  {
    id: "ats-single-column",
    name: "Single-Column Professional",
    category: "ats",
    categoryLabel: "ATS-Friendly",
    targetAudience: "Universal Online Applications",
    atsFriendly: true,
    layout: "single-column",
    defaultAccent: "#1E3A8A",
    defaultFont: "helvetica",
    defaultHeadingStyle: "underline",
    recommendedOrder: ["summary", "experience", "projects", "skills", "education", "certifications", "additional"],
    description: "Clean single-column hierarchy optimized for automated parser accuracy and human readability.",
  },
  {
    id: "ats-minimal-corporate",
    name: "Minimal Corporate",
    category: "ats",
    categoryLabel: "ATS-Friendly",
    targetAudience: "Enterprise, Consulting & Finance",
    atsFriendly: true,
    layout: "executive-serif",
    defaultAccent: "#0F172A",
    defaultFont: "georgia",
    defaultHeadingStyle: "caps-clean",
    recommendedOrder: ["summary", "experience", "education", "skills", "certifications", "projects", "additional"],
    description: "Restrained corporate typography with crisp horizontal rules and zero visual distractions.",
  },
  {
    id: "ats-technical-dev",
    name: "Technical Developer",
    category: "ats",
    categoryLabel: "ATS-Friendly",
    targetAudience: "Software & Systems Roles",
    atsFriendly: true,
    layout: "compact-tech",
    defaultAccent: "#1D4ED8",
    defaultFont: "dm-sans",
    defaultHeadingStyle: "underline",
    recommendedOrder: ["summary", "skills", "experience", "projects", "education", "certifications", "additional"],
    description: "Skills-forward layout emphasizing technical stacks, architecture impact, and code repositories.",
  },
  {
    id: "ats-graduate-fresher",
    name: "Graduate & Fresher",
    category: "ats",
    categoryLabel: "ATS-Friendly",
    targetAudience: "Students & Recent Graduates",
    atsFriendly: true,
    layout: "single-column",
    defaultAccent: "#0369A1",
    defaultFont: "plus-jakarta",
    defaultHeadingStyle: "underline",
    recommendedOrder: ["summary", "education", "projects", "skills", "experience", "certifications", "additional"],
    description: "Highlights education, coursework, academic projects, and core skills at the top of page one.",
  },
  {
    id: "ats-experienced-pro",
    name: "Experienced Professional",
    category: "ats",
    categoryLabel: "ATS-Friendly",
    targetAudience: "Mid-to-Senior Individual Contributors",
    atsFriendly: true,
    layout: "single-column",
    defaultAccent: "#1E40AF",
    defaultFont: "helvetica",
    defaultHeadingStyle: "caps-clean",
    recommendedOrder: ["summary", "experience", "skills", "projects", "certifications", "education", "additional"],
    description: "Balances leadership outcomes and career progression with clean ATS-parseable structure.",
  },
  // Modern (4)
  {
    id: "modern-professional",
    name: "Modern Professional",
    category: "modern",
    categoryLabel: "Modern",
    targetAudience: "Tech, Product & Operations",
    atsFriendly: true,
    layout: "modern-header",
    defaultAccent: "#1D4ED8",
    defaultFont: "plus-jakarta",
    defaultHeadingStyle: "left-bar",
    recommendedOrder: ["summary", "experience", "projects", "skills", "education", "certifications", "additional"],
    description: "Crisp top identity band with refined royal-blue accents while remaining single-column parseable.",
  },
  {
    id: "modern-minimalist",
    name: "Minimalist",
    category: "modern",
    categoryLabel: "Modern",
    targetAudience: "Design-Conscious Engineers & PMs",
    atsFriendly: true,
    layout: "single-column",
    defaultAccent: "#334155",
    defaultFont: "dm-sans",
    defaultHeadingStyle: "minimal",
    recommendedOrder: ["summary", "experience", "projects", "skills", "education", "certifications", "additional"],
    description: "Generous breathing room, subtle dividers, and refined neutral hierarchy.",
  },
  {
    id: "modern-contemporary",
    name: "Contemporary",
    category: "modern",
    categoryLabel: "Modern",
    targetAudience: "Startups & High-Growth Teams",
    atsFriendly: true,
    layout: "modern-header",
    defaultAccent: "#0E7490",
    defaultFont: "plus-jakarta",
    defaultHeadingStyle: "underline",
    recommendedOrder: ["summary", "experience", "projects", "skills", "education", "certifications", "additional"],
    description: "Deep cyan-slate header treatment paired with crisp modern sans-serif readability.",
  },
  {
    id: "modern-executive",
    name: "Executive",
    category: "modern",
    categoryLabel: "Modern",
    targetAudience: "Engineering Managers, Directors & VPs",
    atsFriendly: true,
    layout: "executive-serif",
    defaultAccent: "#1E293B",
    defaultFont: "source-serif",
    defaultHeadingStyle: "caps-clean",
    recommendedOrder: ["summary", "experience", "skills", "education", "certifications", "projects", "additional"],
    description: "Editorial serif authority tailored for senior leadership, scope, and strategic outcomes.",
  },
  // Specialized (10)
  {
    id: "spec-software-engineer",
    name: "Software Engineer",
    category: "specialized",
    categoryLabel: "Specialized",
    targetAudience: "Generalist SWE & Systems",
    atsFriendly: true,
    layout: "compact-tech",
    defaultAccent: "#1D4ED8",
    defaultFont: "dm-sans",
    defaultHeadingStyle: "underline",
    recommendedOrder: ["summary", "skills", "experience", "projects", "education", "certifications", "additional"],
    description: "Engineered for algorithmic rigor, distributed systems impact, and engineering velocity.",
  },
  {
    id: "spec-backend",
    name: "Backend Developer",
    category: "specialized",
    categoryLabel: "Specialized",
    targetAudience: "APIs, Databases & Infrastructure",
    atsFriendly: true,
    layout: "compact-tech",
    defaultAccent: "#1E3A8A",
    defaultFont: "helvetica",
    defaultHeadingStyle: "caps-clean",
    recommendedOrder: ["summary", "skills", "experience", "projects", "education", "certifications", "additional"],
    description: "Highlights API throughput, database design, reliability, and backend tooling.",
  },
  {
    id: "spec-frontend",
    name: "Frontend Developer",
    category: "specialized",
    categoryLabel: "Specialized",
    targetAudience: "Web UI, React & Design Systems",
    atsFriendly: true,
    layout: "modern-header",
    defaultAccent: "#0284C7",
    defaultFont: "plus-jakarta",
    defaultHeadingStyle: "underline",
    recommendedOrder: ["summary", "projects", "experience", "skills", "education", "certifications", "additional"],
    description: "Showcases interactive web applications, live links, accessibility, and frontend architecture.",
  },
  {
    id: "spec-fullstack",
    name: "Full-Stack Developer",
    category: "specialized",
    categoryLabel: "Specialized",
    targetAudience: "End-to-End Product Engineering",
    atsFriendly: true,
    layout: "compact-tech",
    defaultAccent: "#1D4ED8",
    defaultFont: "plus-jakarta",
    defaultHeadingStyle: "underline",
    recommendedOrder: ["summary", "skills", "experience", "projects", "education", "certifications", "additional"],
    description: "Balances UI craft, backend APIs, cloud deployments, and shipped full-stack projects.",
  },
  {
    id: "spec-data-analyst",
    name: "Data Analyst",
    category: "specialized",
    categoryLabel: "Specialized",
    targetAudience: "SQL, BI & Quantitative Insights",
    atsFriendly: true,
    layout: "single-column",
    defaultAccent: "#0F766E",
    defaultFont: "dm-sans",
    defaultHeadingStyle: "underline",
    recommendedOrder: ["summary", "skills", "experience", "projects", "certifications", "education", "additional"],
    description: "Prioritizes SQL, analytical pipelines, dashboards, and decision-driving findings.",
  },
  {
    id: "spec-ai-ml",
    name: "AI / ML Engineer",
    category: "specialized",
    categoryLabel: "Specialized",
    targetAudience: "Machine Learning, LLMs & Applied AI",
    atsFriendly: true,
    layout: "compact-tech",
    defaultAccent: "#2563EB",
    defaultFont: "dm-sans",
    defaultHeadingStyle: "caps-clean",
    recommendedOrder: ["summary", "skills", "experience", "projects", "education", "additional", "certifications"],
    description: "Surfaces ML frameworks, model deployment, evaluations, and research publications.",
  },
  {
    id: "spec-cybersecurity",
    name: "Cybersecurity Professional",
    category: "specialized",
    categoryLabel: "Specialized",
    targetAudience: "AppSec, SecOps & Threat Defense",
    atsFriendly: true,
    layout: "single-column",
    defaultAccent: "#1E293B",
    defaultFont: "helvetica",
    defaultHeadingStyle: "caps-clean",
    recommendedOrder: ["summary", "certifications", "skills", "experience", "projects", "education", "additional"],
    description: "Elevates security certifications, threat assessments, audits, and compliance tooling.",
  },
  {
    id: "spec-cloud",
    name: "Cloud Engineer",
    category: "specialized",
    categoryLabel: "Specialized",
    targetAudience: "DevOps, SRE & Cloud Architecture",
    atsFriendly: true,
    layout: "compact-tech",
    defaultAccent: "#0369A1",
    defaultFont: "helvetica",
    defaultHeadingStyle: "underline",
    recommendedOrder: ["summary", "skills", "certifications", "experience", "projects", "education", "additional"],
    description: "Foregrounds cloud platforms, IaC, CI/CD reliability, and infrastructure certifications.",
  },
  {
    id: "spec-business-analyst",
    name: "Business Analyst",
    category: "specialized",
    categoryLabel: "Specialized",
    targetAudience: "Strategy, Requirements & Process",
    atsFriendly: true,
    layout: "executive-serif",
    defaultAccent: "#1E3A8A",
    defaultFont: "source-serif",
    defaultHeadingStyle: "underline",
    recommendedOrder: ["summary", "experience", "skills", "projects", "education", "certifications", "additional"],
    description: "Structured around stakeholder alignment, process optimization, and business metrics.",
  },
  {
    id: "spec-researcher",
    name: "Researcher & Academic",
    category: "specialized",
    categoryLabel: "Specialized",
    targetAudience: "R&D, Labs & Graduate Applications",
    atsFriendly: true,
    layout: "executive-serif",
    defaultAccent: "#0F172A",
    defaultFont: "georgia",
    defaultHeadingStyle: "caps-clean",
    recommendedOrder: ["summary", "education", "additional", "projects", "experience", "skills", "certifications"],
    description: "Prioritizes education, research output, publications, and academic honors.",
  },
];

export interface AtsCategoryScore {
  key:
    | "formatting"
    | "keywords"
    | "skills"
    | "experience"
    | "education"
    | "contentQuality"
    | "readability";
  label: string;
  score: number; // 0 - 100
  status: "strong" | "moderate" | "needs_attention";
  summary: string;
}

export interface AtsRecommendationItem {
  id: string;
  category: string;
  priority: "high" | "medium" | "low";
  issue: string;
  recommendation: string;
  canAutoApply: boolean;
  targetSection?: ResumeSectionKey;
  applied?: boolean;
}

export interface AtsAnalysisResult {
  overallScore: number; // 0 - 100 internal heuristic
  disclaimer: string;
  verdict: string;
  parsingRisks: string[];
  strengths: string[];
  categories: AtsCategoryScore[];
  recommendations: AtsRecommendationItem[];
  analyzedAt: number;
}

export interface JobMatchResult {
  companyName: string;
  targetJobTitle: string;
  alignmentEstimate: number; // 0 - 100 heuristic
  disclaimer: string;
  roleSummary: string;
  demonstratedSkills: Array<{ skill: string; evidence: string }>;
  claimedSkills: Array<{ skill: string; note: string }>;
  missingSkillsForLearning: Array<{
    skill: string;
    importance: "required" | "preferred";
    learningTip: string;
  }>;
  missingKeywords: string[];
  improvementRecommendations: string[];
  tailoredResume: ResumeDocument;
}

export type CoverLetterTone =
  | "professional"
  | "formal"
  | "concise"
  | "confident"
  | "entry_level";

export interface CoverLetterRecord {
  id: string;
  title: string;
  companyName: string;
  targetRole: string;
  tone: CoverLetterTone;
  content: string;
  resumeId?: string;
  createdAt: number;
  updatedAt: number;
}

export interface SummaryVariation {
  style: "concise" | "technical" | "achievement" | "fresher" | "experienced";
  label: string;
  text: string;
  bestFor: string;
}

export interface SkillsRecommendationResult {
  targetRole: string;
  existingRelevantSkills: string[];
  missingRequiredSkills: Array<{ skill: string; reason: string; priority: "high" | "medium" }>;
  recommendedTechnologies: Array<{ name: string; category: string; why: string }>;
  coreConcepts: Array<{ concept: string; applicationTip: string }>;
  recommendedCertifications: Array<{ name: string; provider: string; relevance: string }>;
  projectIdeas: Array<{ title: string; skillsPracticed: string[]; scope: string }>;
  note: string;
}

export interface InterviewQuestionItem {
  id: string;
  category: "technical" | "hr" | "project" | "dsa" | "programming" | "technology";
  difficulty: "foundational" | "intermediate" | "advanced";
  question: string;
  whyAsked: string;
  suggestedAnswer: string;
  keyPoints: string[];
}

export interface InterviewPrepResult {
  targetRole: string;
  questions: InterviewQuestionItem[];
  preparationChecklist: string[];
  disclaimer: string;
}

export interface MockInterviewEvaluation {
  technicalAccuracy: { rating: "Strong" | "Developing" | "Needs Work"; feedback: string };
  clarity: { rating: "Strong" | "Developing" | "Needs Work"; feedback: string };
  completeness: { rating: "Strong" | "Developing" | "Needs Work"; feedback: string };
  communication: { rating: "Strong" | "Developing" | "Needs Work"; feedback: string };
  strengths: string[];
  improvements: string[];
  sampleStrongAnswer: string;
  disclaimer: string;
}

export function createEmptyResume(
  title = "Untitled Resume",
  roleCategory: ResumeRoleCategory = "Software Engineer",
  templateId = "ats-single-column"
): ResumeDocument {
  const tpl = RESUME_TEMPLATES.find((t) => t.id === templateId) || RESUME_TEMPLATES[0];
  const now = Date.now();
  return {
    id: `res_${now}_${Math.random().toString(36).slice(2, 7)}`,
    title,
    roleCategory,
    targetRole: roleCategory === "General" ? "" : roleCategory,
    targetCompany: "",
    personal: {
      fullName: "",
      headline: "",
      email: "",
      phone: "",
      location: "",
      linkedin: "",
      github: "",
      portfolio: "",
      otherLink: "",
    },
    summary: "",
    education: [],
    experience: [],
    projects: [],
    skills: {
      languages: [],
      frameworks: [],
      databases: [],
      cloud: [],
      tools: [],
      csConcepts: [],
      other: [],
    },
    certifications: [],
    additionalSections: [],
    sectionOrder: [...tpl.recommendedOrder],
    style: {
      templateId: tpl.id,
      fontFamily: tpl.defaultFont,
      fontSizePt: 10.5,
      lineSpacing: 1.35,
      marginIn: 0.6,
      accentColor: tpl.defaultAccent,
      headingStyle: tpl.defaultHeadingStyle,
      onePageMode: true,
    },
    versionHistory: [],
    createdAt: now,
    updatedAt: now,
  };
}
