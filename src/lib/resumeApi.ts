import type {
  AtsAnalysisResult,
  AtsRecommendationItem,
  CoverLetterRecord,
  CoverLetterTone,
  InterviewPrepResult,
  JobMatchResult,
  MockInterviewEvaluation,
  ResumeDocument,
  SkillsRecommendationResult,
  SummaryVariation,
} from "../types/resume";
import { apiUrl } from "./api";
import { saveOrDownloadBase64 } from "./nativeBridge";

export interface ResumeExportVerification {
  fileName: string;
  format: "pdf" | "docx" | "txt";
  mimeType: string;
  sizeBytes: number;
  base64: string;
  validation: {
    valid: boolean;
    sizeBytes: number;
    sha256: string;
    signature: string;
    checks: Array<{ name: string; passed: boolean; detail: string }>;
    errors: string[];
    metrics: {
      pageCount?: number;
      wordCount?: number;
      zipEntryCount?: number;
    };
  };
}

async function parseJson<T>(res: Response): Promise<T> {
  const text = await res.text();
  let data: Record<string, unknown> = {};
  try {
    data = text ? (JSON.parse(text) as Record<string, unknown>) : {};
  } catch {
    data = { error: text || `Request failed (${res.status})` };
  }
  if (!res.ok) {
    throw new Error(String(data.error || `Resume Studio request failed (${res.status})`));
  }
  return data as T;
}

export async function parseUploadedResumeApi(file: File): Promise<{
  resume: ResumeDocument;
  rawText: string;
  fileType: "pdf" | "docx" | "txt";
  pageCount?: number;
  usedOcr: boolean;
  warnings: string[];
}> {
  const fd = new FormData();
  fd.append("file", file, file.name);
  const res = await fetch(apiUrl("/api/resume/parse"), {
    method: "POST",
    body: fd,
  });
  return parseJson(res);
}

export async function parseUploadedJdApi(file: File): Promise<{
  text: string;
  fileType: "pdf" | "docx" | "txt";
  pageCount?: number;
  usedOcr: boolean;
  warnings: string[];
}> {
  const fd = new FormData();
  fd.append("file", file, file.name);
  const res = await fetch(apiUrl("/api/resume/parse-jd"), {
    method: "POST",
    body: fd,
  });
  return parseJson(res);
}

export async function generateResumeApi(
  resume: ResumeDocument,
  summaryContext?: Record<string, string>
): Promise<{ resume: ResumeDocument }> {
  const res = await fetch(apiUrl("/api/resume/generate"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ resume, summaryContext }),
  });
  return parseJson(res);
}

export async function analyzeResumeAtsApi(params: {
  resume?: ResumeDocument;
  rawText?: string;
  targetRole?: string;
}): Promise<{ analysis: AtsAnalysisResult }> {
  const res = await fetch(apiUrl("/api/resume/ats-analyze"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
  });
  return parseJson(res);
}

export async function applyAtsRecommendationApi(
  resume: ResumeDocument,
  recommendation: AtsRecommendationItem
): Promise<{ resume: ResumeDocument; changeSummary: string }> {
  const res = await fetch(apiUrl("/api/resume/apply-recommendation"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ resume, recommendation }),
  });
  return parseJson(res);
}

export async function matchResumeToJdApi(params: {
  resume: ResumeDocument;
  jobDescription: string;
  companyName?: string;
  targetJobTitle?: string;
}): Promise<{ result: JobMatchResult }> {
  const res = await fetch(apiUrl("/api/resume/match-jd"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
  });
  return parseJson(res);
}

export async function improveResumeWithAiApi(params: {
  resume: ResumeDocument;
  instruction: string;
  targetSection?: string;
}): Promise<{ resume: ResumeDocument; explanation: string; modifiedSections: string[] }> {
  const res = await fetch(apiUrl("/api/resume/improve"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
  });
  return parseJson(res);
}

export async function generateSummariesApi(params: {
  jobRole: string;
  experienceLevel: string;
  skills: string;
  projects: string;
  education: string;
  interests: string;
  achievements: string;
}): Promise<{ variations: SummaryVariation[] }> {
  const res = await fetch(apiUrl("/api/resume/summaries"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
  });
  return parseJson(res);
}

export async function recommendSkillsApi(params: {
  resume?: ResumeDocument;
  targetRole: string;
  jobDescription?: string;
}): Promise<{ recommendations: SkillsRecommendationResult }> {
  const res = await fetch(apiUrl("/api/resume/skills-recommend"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
  });
  return parseJson(res);
}

export async function generateCoverLetterApi(params: {
  resume?: ResumeDocument;
  jobDescription: string;
  companyName: string;
  targetRole: string;
  relevantExperience: string;
  specificAchievements: string;
  tone: CoverLetterTone;
}): Promise<{ coverLetter: CoverLetterRecord; highlightsUsed: string[] }> {
  const res = await fetch(apiUrl("/api/resume/cover-letter"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
  });
  return parseJson(res);
}

export async function generateInterviewPrepApi(params: {
  resume?: ResumeDocument;
  jobDescription?: string;
  targetRole: string;
  categories?: string[];
}): Promise<{ prep: InterviewPrepResult }> {
  const res = await fetch(apiUrl("/api/resume/interview-prep"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
  });
  return parseJson(res);
}

export async function evaluateMockAnswerApi(params: {
  question: string;
  userAnswer: string;
  targetRole: string;
  resumeSummary?: string;
}): Promise<{ evaluation: MockInterviewEvaluation }> {
  const res = await fetch(apiUrl("/api/resume/interview-evaluate"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
  });
  return parseJson(res);
}

export async function exportResumeVerifiedApi(
  resume: ResumeDocument,
  format: "pdf" | "docx" | "txt"
): Promise<ResumeExportVerification> {
  const res = await fetch(apiUrl("/api/resume/export"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ resume, format }),
  });
  return parseJson(res);
}

export async function exportCoverLetterVerifiedApi(params: {
  title: string;
  senderName?: string;
  senderContact?: string;
  content: string;
  format: "pdf" | "docx";
}): Promise<ResumeExportVerification> {
  const res = await fetch(apiUrl("/api/resume/export-cover-letter"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
  });
  return parseJson(res);
}

/** Decode a verified base64 export, check leading magic bytes client-side, and trigger browser download. */
export function downloadVerifiedExport(exported: ResumeExportVerification): void {
  if (!exported?.validation?.valid || !exported.base64) {
    throw new Error("Export did not pass binary verification.");
  }
  const binary = atob(exported.base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  if (exported.format === "pdf") {
    const header = String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3], bytes[4]);
    if (header !== "%PDF-") {
      throw new Error("Downloaded PDF header verification failed.");
    }
  } else if (exported.format === "docx") {
    if (bytes[0] !== 0x50 || bytes[1] !== 0x4b || bytes[2] !== 0x03 || bytes[3] !== 0x04) {
      throw new Error("Downloaded DOCX archive signature verification failed.");
    }
  }

  void saveOrDownloadBase64(
    exported.base64,
    exported.fileName,
    exported.mimeType
  );
}
