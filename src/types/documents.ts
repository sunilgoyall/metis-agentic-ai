export type SupportedDocFormat =
  | "pdf"
  | "docx"
  | "pptx"
  | "xlsx"
  | "txt"
  | "csv"
  | "rtf"
  | "md"
  | "html"
  | "json"
  | "xml"
  | "odt"
  | "ods"
  | "odp";

export type DocumentStudioTab =
  | "dashboard"
  | "create"
  | "presentation"
  | "edit"
  | "convert"
  | "analyze"
  | "chat-export"
  | "assistant"
  | "documents"
  | "templates";

export type DocumentStyleOption =
  | "Professional"
  | "Academic"
  | "Corporate"
  | "Minimal"
  | "Creative"
  | "Technical"
  | "Research-oriented";

export const DOCUMENT_STYLES: DocumentStyleOption[] = [
  "Professional",
  "Academic",
  "Corporate",
  "Minimal",
  "Creative",
  "Technical",
  "Research-oriented",
];

export const ALL_FORMATS: Array<{
  id: SupportedDocFormat;
  label: string;
  group: "Core Office & PDF" | "Web, Text & Data" | "OpenDocument";
  desc: string;
}> = [
  { id: "pdf", label: "PDF", group: "Core Office & PDF", desc: "Portable Document Format" },
  { id: "docx", label: "DOCX", group: "Core Office & PDF", desc: "Microsoft Word Document" },
  { id: "pptx", label: "PPTX", group: "Core Office & PDF", desc: "PowerPoint Presentation" },
  { id: "xlsx", label: "XLSX", group: "Core Office & PDF", desc: "Excel Workbook with Formulas" },
  { id: "txt", label: "TXT", group: "Web, Text & Data", desc: "Plain Text Document" },
  { id: "csv", label: "CSV", group: "Web, Text & Data", desc: "Comma-Separated Values" },
  { id: "rtf", label: "RTF", group: "Web, Text & Data", desc: "Rich Text Format" },
  { id: "md", label: "MD", group: "Web, Text & Data", desc: "Markdown Document" },
  { id: "html", label: "HTML", group: "Web, Text & Data", desc: "Styled Web Document" },
  { id: "json", label: "JSON", group: "Web, Text & Data", desc: "Structured JSON Data" },
  { id: "xml", label: "XML", group: "Web, Text & Data", desc: "Structured XML Document" },
  { id: "odt", label: "ODT", group: "OpenDocument", desc: "OpenDocument Text" },
  { id: "ods", label: "ODS", group: "OpenDocument", desc: "OpenDocument Spreadsheet" },
  { id: "odp", label: "ODP", group: "OpenDocument", desc: "OpenDocument Presentation" },
];

export interface DocumentValidationSummary {
  valid: boolean;
  format: SupportedDocFormat;
  sizeBytes: number;
  sha256: string;
  magicBytes: string;
  errors: string[];
  warnings: string[];
  details?: Record<string, unknown>;
}

export interface DocumentItem {
  id: string;
  name: string;
  format: SupportedDocFormat;
  mimeType: string;
  sizeBytes: number;
  folderId: string;
  sourceType: "generated" | "uploaded" | "converted" | "edited" | "chat_export" | "template";
  summary: string;
  createdAt: number;
  updatedAt: number;
  history: Array<{ timestamp: number; note: string }>;
  downloadUrl: string;
  previewUrl: string;
  hasDeckSpec?: boolean;
  slideCount?: number;
  sha256?: string;
  validation?: DocumentValidationSummary;
  inlineBase64?: string;
}

export interface DocumentFolderItem {
  id: string;
  name: string;
  color: string;
  createdAt: number;
  updatedAt: number;
}

export interface PresentationSlide {
  slideNumber: number;
  title: string;
  subtitle?: string;
  layout:
    | "title"
    | "bullets"
    | "two_column"
    | "table"
    | "chart"
    | "diagram"
    | "conclusion";
  bullets?: string[];
  leftColumn?: string[];
  rightColumn?: string[];
  diagramSteps?: string[];
  table?: { caption?: string; headers: string[]; rows: string[][] };
  chart?: {
    type: "bar" | "line" | "pie";
    title?: string;
    seriesName?: string;
    labels: string[];
    values: number[];
  };
  speakerNotes?: string;
}

export interface PresentationDeck {
  title: string;
  subtitle?: string;
  topic?: string;
  audience?: string;
  style?: string;
  colorScheme?: string;
  slides: PresentationSlide[];
}

export interface DocumentPreviewPayload {
  document: DocumentItem;
  previewKind: "pdf" | "slides" | "sheet" | "html" | "text";
  rawPdfUrl?: string;
  text?: string;
  html?: string;
  pageCount?: number;
  deckSpec?: PresentationDeck;
  slides?: Array<PresentationSlide | { slideNumber: number; title: string; text: string; notes?: string }>;
  sheets?: Array<{ name: string; rows: string[][] }>;
  validation?: DocumentValidationSummary;
}

export interface DocumentTemplate {
  id: string;
  name: string;
  category: string;
  defaultFormat: SupportedDocFormat;
  style: DocumentStyleOption;
  description: string;
  fields: Array<{
    key: string;
    label: string;
    placeholder: string;
    multiline?: boolean;
  }>;
  buildPrompt: (values: Record<string, string>) => string;
}

export const DOCUMENT_TEMPLATES: DocumentTemplate[] = [
  {
    id: "resume",
    name: "ATS-Friendly Resume",
    category: "Career",
    defaultFormat: "docx",
    style: "Professional",
    description: "Clean executive or technical resume with quantified achievements, skills matrix, and education.",
    fields: [
      { key: "fullName", label: "Full Name", placeholder: "Aarav Sharma" },
      { key: "targetRole", label: "Target Role", placeholder: "Senior Full-Stack AI Engineer" },
      { key: "experience", label: "Key Experience & Achievements", placeholder: "5 years building React/Node/Python apps, led 4-person team, reduced latency by 45%...", multiline: true },
      { key: "skills", label: "Core Skills & Education", placeholder: "TypeScript, Python, PyTorch, Cloud Architecture, B.Tech Computer Science" },
    ],
    buildPrompt: (v) =>
      `Create an ATS-friendly professional resume in DOCX format for ${v.fullName || "the candidate"} targeting ${v.targetRole || "a senior role"}. Include contact header, executive summary, core technical skills table, quantified professional experience (${v.experience || "relevant industry projects"}), and education (${v.skills || "relevant degrees and skills"}).`,
  },
  {
    id: "cover_letter",
    name: "Cover Letter",
    category: "Career",
    defaultFormat: "docx",
    style: "Professional",
    description: "Persuasive tailored cover letter aligning your impact with the hiring team's priorities.",
    fields: [
      { key: "applicant", label: "Your Name", placeholder: "Priya Verma" },
      { key: "companyRole", label: "Company & Role", placeholder: "Product Manager at Horizon Labs" },
      { key: "highlights", label: "Key Highlights to Emphasize", placeholder: "Shipped mobile onboarding that lifted retention 22%, cross-functional leadership", multiline: true },
    ],
    buildPrompt: (v) =>
      `Write a polished, persuasive cover letter for ${v.applicant || "the applicant"} applying for ${v.companyRole || "the target role"}. Emphasize these achievements: ${v.highlights || "measurable product impact and leadership"}.`,
  },
  {
    id: "research_paper",
    name: "Research Paper",
    category: "Academic",
    defaultFormat: "pdf",
    style: "Research-oriented",
    description: "Structured academic paper with Abstract, Literature Review, Methodology, Analysis Tables, and References.",
    fields: [
      { key: "topic", label: "Research Topic", placeholder: "Agentic AI Systems in Enterprise Workflow Automation" },
      { key: "scope", label: "Research Focus / Hypothesis", placeholder: "Evaluate multi-agent reliability, latency trade-offs, and human-in-the-loop safeguards", multiline: true },
    ],
    buildPrompt: (v) =>
      `Create a rigorous academic research paper on "${v.topic || "Agentic AI"}". Scope & research questions: ${v.scope || "Comprehensive survey, methodology, comparative benchmarks table, limitations, and future directions"}. Include Abstract, Introduction, Literature Review, Methodology, Comparative Evaluation Table, Discussion, Conclusion, and References.`,
  },
  {
    id: "college_assignment",
    name: "College Assignment",
    category: "Academic",
    defaultFormat: "docx",
    style: "Academic",
    description: "Well-organized coursework submission with clear explanations, diagrams, and worked examples.",
    fields: [
      { key: "course", label: "Subject / Course", placeholder: "CS-402 Machine Learning" },
      { key: "topic", label: "Assignment Prompt", placeholder: "Compare Supervised, Unsupervised, and Reinforcement Learning with real-world case studies", multiline: true },
      { key: "student", label: "Student Name / Roll No.", placeholder: "Rohan Mehta · Roll 21CS048" },
    ],
    buildPrompt: (v) =>
      `Create a high-scoring college assignment for course "${v.course || "Computer Science"}" by ${v.student || "Student"}. Topic: ${v.topic || "Machine Learning fundamentals"}. Include clear theoretical explanations, comparison tables, process flow diagrams, worked examples, and conclusion.`,
  },
  {
    id: "project_report",
    name: "Project Report",
    category: "Engineering & Academic",
    defaultFormat: "pdf",
    style: "Technical",
    description: "End-to-end project report with architecture flow, system design, testing metrics, and outcomes.",
    fields: [
      { key: "projectName", label: "Project Title", placeholder: "Smart Urban Traffic Optimization Platform" },
      { key: "stack", label: "Technology Stack & Scope", placeholder: "React, Node.js, Computer Vision, Edge IoT sensors, real-time analytics", multiline: true },
    ],
    buildPrompt: (v) =>
      `Create a comprehensive technical project report for "${v.projectName || "Software Engineering Project"}". Technology stack and goals: ${v.stack || "Full-stack system design"}. Include Executive Summary, Problem Statement, System Architecture Diagram, Module Breakdown, Testing & Performance Table, Challenges, and Future Scope.`,
  },
  {
    id: "business_proposal",
    name: "Business Proposal",
    category: "Business",
    defaultFormat: "pdf",
    style: "Corporate",
    description: "Client-ready proposal featuring problem framing, proposed solution, timeline, and pricing table.",
    fields: [
      { key: "client", label: "Client / Target Organization", placeholder: "Meridian Logistics Group" },
      { key: "offering", label: "Proposed Solution & Pricing Scope", placeholder: "AI demand forecasting dashboard, 12-week rollout, $45,000 fixed milestone pricing", multiline: true },
    ],
    buildPrompt: (v) =>
      `Create a compelling corporate business proposal for ${v.client || "a prospective client"}. Solution & commercial terms: ${v.offering || "Digital transformation engagement with milestones, deliverables, and transparent pricing table"}.`,
  },
  {
    id: "meeting_minutes",
    name: "Meeting Minutes",
    category: "Operations",
    defaultFormat: "docx",
    style: "Minimal",
    description: "Structured record of attendees, decisions made, action owners, and target deadlines.",
    fields: [
      { key: "meeting", label: "Meeting Title & Date", placeholder: "Q4 Product Roadmap Review" },
      { key: "notes", label: "Raw Discussion Notes", placeholder: "Agreed to launch mobile v2 by Nov 15; Sarah owns QA plan; DevOps to finalize CDN caching", multiline: true },
    ],
    buildPrompt: (v) =>
      `Create crisp, executive Meeting Minutes for "${v.meeting || "Team Sync"}". Convert these notes into Attendance, Agenda Summary, Key Decisions, Action Items Table (Owner, Task, Due Date, Status), and Next Meeting Date: ${v.notes || "Quarterly planning items"}.`,
  },
  {
    id: "invoice",
    name: "Business Invoice",
    category: "Finance",
    defaultFormat: "pdf",
    style: "Minimal",
    description: "Clean itemized client invoice with line items, taxes, totals, and payment instructions.",
    fields: [
      { key: "vendor", label: "Your Business / Freelancer Name", placeholder: "Metis Digital Consulting" },
      { key: "client", label: "Bill To (Client Name)", placeholder: "Apex Retail Pvt. Ltd." },
      { key: "items", label: "Line Items & Amounts", placeholder: "UI/UX Architecture ($3,200), Backend API Integration ($4,800), Tax 18%", multiline: true },
    ],
    buildPrompt: (v) =>
      `Create a clean, formal business invoice from "${v.vendor || "Service Provider"}" billed to "${v.client || "Client"}". Include invoice number, issue/due dates, itemized services table with subtotals, tax calculation, grand total, and bank/UPI payment terms for: ${v.items || "Professional consulting services"}.`,
  },
  {
    id: "financial_statement",
    name: "Financial Statement & Expense Tracker",
    category: "Finance",
    defaultFormat: "xlsx",
    style: "Corporate",
    description: "Multi-sheet Excel workbook with revenue, expenses, variance tracking, and live SUM/AVERAGE formulas.",
    fields: [
      { key: "entity", label: "Company / Personal Budget Name", placeholder: "FY 2026 Monthly Operating Budget" },
      { key: "categories", label: "Key Categories / Currency", placeholder: "Revenue, Cloud Hosting, Payroll, Marketing, Operations in USD", multiline: true },
    ],
    buildPrompt: (v) =>
      `Create a professional Excel financial workbook for "${v.entity || "Monthly Financial Report"}". Categories & context: ${v.categories || "Monthly income, categorized expenses, net profit, and KPI summary"}. Include live Excel formulas (SUM, AVERAGE, variance formulas) across cleanly formatted sheets.`,
  },
  {
    id: "project_documentation",
    name: "Project Documentation",
    category: "Engineering",
    defaultFormat: "md",
    style: "Technical",
    description: "Developer-ready architecture, setup guide, API reference, and deployment handbook.",
    fields: [
      { key: "project", label: "System / Repository Name", placeholder: "Atlas Payment Gateway API" },
      { key: "details", label: "Key Modules & Endpoints", placeholder: "OAuth2 auth, webhook verification, ledger transactions, Docker deployment", multiline: true },
    ],
    buildPrompt: (v) =>
      `Write comprehensive developer Project Documentation for "${v.project || "Software Platform"}". Cover Architecture Overview, Getting Started, Environment Variables Table, Core API Reference with code examples, Security Considerations, and Deployment: ${v.details || "Modern web service"}.`,
  },
  {
    id: "internship_report",
    name: "Internship Report",
    category: "Academic",
    defaultFormat: "pdf",
    style: "Academic",
    description: "University-ready internship report detailing company overview, weekly logs, deliverables, and learnings.",
    fields: [
      { key: "company", label: "Organization & Role", placeholder: "Data Science Intern at FinPulse Analytics" },
      { key: "work", label: "Projects Completed & Learnings", placeholder: "Built churn prediction pipeline, SQL ETL dashboards, presented to VP of Analytics", multiline: true },
    ],
    buildPrompt: (v) =>
      `Create a complete formal Internship Report for "${v.company || "Summer Internship"}". Include Title Page, Acknowledgement, Executive Summary, Organization Profile, Roles & Weekly Milestone Table, Technical Deliverables (${v.work || "key contributions"}), Skills Gained, and Conclusion.`,
  },
  {
    id: "presentation",
    name: "Executive Presentation Deck",
    category: "Presentations",
    defaultFormat: "pptx",
    style: "Corporate",
    description: "10-slide PowerPoint presentation with visual diagrams, data chart, comparison table, and speaker notes.",
    fields: [
      { key: "topic", label: "Presentation Topic", placeholder: "Enterprise AI Strategy for 2026" },
      { key: "audience", label: "Target Audience", placeholder: "Executive Leadership & Investors" },
      { key: "points", label: "Must-Include Themes", placeholder: "Market trends, ROI projections, 3-phase rollout roadmap, governance", multiline: true },
    ],
    buildPrompt: (v) =>
      `Create a polished 10-slide PowerPoint presentation on "${v.topic || "AI Innovation"}" for ${v.audience || "business stakeholders"}. Cover: ${v.points || "problem, solution, data chart, roadmap diagram, and executive call to action"}.`,
  },
  {
    id: "study_notes",
    name: "Structured Study Notes",
    category: "Academic",
    defaultFormat: "pdf",
    style: "Minimal",
    description: "Revision-friendly study guide with concept summaries, comparison tables, and practice questions.",
    fields: [
      { key: "subject", label: "Topic / Exam Subject", placeholder: "Operating Systems — Concurrency & Deadlocks" },
      { key: "chapters", label: "Key Subtopics", placeholder: "Mutexes, Semaphores, Banker's Algorithm, Deadlock Prevention vs Avoidance", multiline: true },
    ],
    buildPrompt: (v) =>
      `Create concise, high-retention Study Notes on "${v.subject || "Core Subject"}". Subtopics: ${v.chapters || "key definitions, formulas, comparison tables, memory mnemonics, and 5 exam practice questions with brief answers"}.`,
  },
  {
    id: "technical_documentation",
    name: "Technical Specification (RFC)",
    category: "Engineering",
    defaultFormat: "docx",
    style: "Technical",
    description: "Formal engineering design doc with requirements, data models, failure modes, and rollout plan.",
    fields: [
      { key: "system", label: "Feature / System Title", placeholder: "Multi-Region Document Indexing Pipeline" },
      { key: "requirements", label: "Functional & Non-Functional Requirements", placeholder: "99.95% SLA, <250ms p95 search latency, encryption at rest, zero-downtime migration", multiline: true },
    ],
    buildPrompt: (v) =>
      `Write a formal Technical Specification (RFC) for "${v.system || "Distributed System"}". Requirements & constraints: ${v.requirements || "scalability, reliability, security, and observability"}. Include Context, Goals/Non-Goals, Architecture Flow Diagram, Data Schema Table, Failure Mode Analysis, Security Review, and Rollout Milestones.`,
  },
];
