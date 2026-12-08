import type {
  ConsultationPrepResult,
  GeneratedMedicalReport,
  HealthRiskAssessmentResult,
  LabReportAnalysisResult,
  MedicalImageAnalysisResult,
  MedicalReportCategory,
  MedicalVideoAnalysisResult,
  MedicationInfoResult,
  SymptomAnalysisResult,
  UrgencyLevel,
} from "../types/medical";
import { apiUrl, getClientTimeZone } from "./api";

async function compressImageForUpload(
  file: File,
  maxDim = 1280,
  quality = 0.82
): Promise<File> {
  if (!file.type.startsWith("image/") || file.size <= 750 * 1024) {
    return file;
  }
  try {
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ""));
      reader.onerror = () => reject(new Error("Read failed"));
      reader.readAsDataURL(file);
    });
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Decode failed"));
      el.src = dataUrl;
    });
    const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;
    ctx.drawImage(img, 0, 0, width, height);
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), "image/jpeg", quality)
    );
    if (!blob || blob.size >= file.size) return file;
    const baseName = file.name.replace(/\.[^.]+$/, "") || "medical_image";
    return new File([blob], `${baseName}.jpg`, { type: "image/jpeg" });
  } catch {
    return file;
  }
}

async function parseMedicalResponse<T>(
  res: Response,
  fallback: string
): Promise<T> {
  const raw = await res.text();
  let data: Record<string, unknown> = {};
  if (raw) {
    try {
      data = JSON.parse(raw) as Record<string, unknown>;
    } catch {
      if (!res.ok) throw new Error(raw.slice(0, 220) || fallback);
    }
  }
  if (!res.ok) {
    throw new Error(
      typeof data.error === "string" && data.error.trim()
        ? data.error
        : `${fallback} (HTTP ${res.status})`
    );
  }
  return data as T;
}

export async function analyzeMedicalSymptoms(payload: {
  symptoms: string;
  symptomList: string[];
  onset: string;
  severity: string;
  frequency: string;
  duration: string;
  medicalHistory: string;
  profileSummary: string;
  photos?: File[];
}): Promise<SymptomAnalysisResult> {
  const form = new FormData();
  form.append("symptoms", payload.symptoms);
  form.append("symptomList", payload.symptomList.join(", "));
  form.append("onset", payload.onset);
  form.append("severity", payload.severity);
  form.append("frequency", payload.frequency);
  form.append("duration", payload.duration);
  form.append("medicalHistory", payload.medicalHistory);
  form.append("profileSummary", payload.profileSummary);
  form.append("clientTimeZone", getClientTimeZone());
  if (payload.photos) {
    for (const p of payload.photos.slice(0, 4)) {
      const optimized = await compressImageForUpload(p, 1100, 0.78);
      form.append("photos", optimized);
    }
  }
  const res = await fetch(apiUrl("/api/medical/symptoms"), {
    method: "POST",
    body: form,
  });
  return parseMedicalResponse<SymptomAnalysisResult>(
    res,
    "Symptom analysis failed."
  );
}

export async function analyzeMedicalImage(payload: {
  image: File;
  imageType: string;
  bodyLocation: string;
  duration: string;
  notes: string;
  profileSummary: string;
}): Promise<MedicalImageAnalysisResult> {
  const form = new FormData();
  const optimized = await compressImageForUpload(payload.image, 1280, 0.82);
  form.append("image", optimized);
  form.append("imageType", payload.imageType);
  form.append("bodyLocation", payload.bodyLocation);
  form.append("duration", payload.duration);
  form.append("notes", payload.notes);
  form.append("profileSummary", payload.profileSummary);
  form.append("clientTimeZone", getClientTimeZone());
  const res = await fetch(apiUrl("/api/medical/image"), {
    method: "POST",
    body: form,
  });
  return parseMedicalResponse<MedicalImageAnalysisResult>(
    res,
    "Medical image analysis failed."
  );
}

export async function analyzeMedicalVideoFrames(payload: {
  frames: File[];
  focusArea: string;
  notes: string;
  durationSec?: number;
  profileSummary: string;
}): Promise<MedicalVideoAnalysisResult> {
  const form = new FormData();
  for (const frame of payload.frames.slice(0, 8)) {
    const optimized = await compressImageForUpload(frame, 800, 0.72);
    form.append("frames", optimized);
  }
  form.append("focusArea", payload.focusArea);
  form.append("notes", payload.notes);
  if (payload.durationSec) {
    form.append("durationSec", String(Math.round(payload.durationSec)));
  }
  form.append("profileSummary", payload.profileSummary);
  form.append("clientTimeZone", getClientTimeZone());
  const res = await fetch(apiUrl("/api/medical/video"), {
    method: "POST",
    body: form,
  });
  return parseMedicalResponse<MedicalVideoAnalysisResult>(
    res,
    "Medical video analysis failed."
  );
}

export async function analyzeMedicalReportDocument(payload: {
  document?: File | null;
  pastedText?: string;
  reportCategory: string;
  age?: string;
  sex?: string;
  pregnancyStatus?: string;
  notes?: string;
}): Promise<LabReportAnalysisResult> {
  const form = new FormData();
  if (payload.document) {
    const optimized = await compressImageForUpload(payload.document, 1400, 0.84);
    form.append("document", optimized);
  }
  if (payload.pastedText) form.append("pastedText", payload.pastedText);
  form.append("reportCategory", payload.reportCategory);
  if (payload.age) form.append("age", payload.age);
  if (payload.sex) form.append("sex", payload.sex);
  if (payload.pregnancyStatus)
    form.append("pregnancyStatus", payload.pregnancyStatus);
  if (payload.notes) form.append("notes", payload.notes);
  form.append("clientTimeZone", getClientTimeZone());

  const res = await fetch(apiUrl("/api/medical/report-analyze"), {
    method: "POST",
    body: form,
  });
  return parseMedicalResponse<LabReportAnalysisResult>(
    res,
    "Medical report analysis failed."
  );
}

export async function generateStructuredMedicalReport(payload: {
  category: MedicalReportCategory;
  title?: string;
  reason: string;
  patientSnapshot: string;
  reportedSymptoms: string;
  medicalHistory: string;
  documentReferences: string[];
  sourceContext: string;
}): Promise<
  Omit<GeneratedMedicalReport, "id" | "ownerId" | "createdAt" | "updatedAt">
> {
  const res = await fetch(apiUrl("/api/medical/report-generate"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      ...payload,
      clientTimeZone: getClientTimeZone(),
    }),
  });
  return parseMedicalResponse<
    Omit<GeneratedMedicalReport, "id" | "ownerId" | "createdAt" | "updatedAt">
  >(res, "Report generation failed.");
}

export async function sendMedicalChatMessage(payload: {
  message: string;
  history: Array<{ role: "user" | "assistant"; content: string }>;
  profileContext: string;
  authorizedRecords: Array<{
    title: string;
    category: string;
    recordDate: string;
    summary: string;
  }>;
}): Promise<{
  reply: string;
  urgencyLevel: UrgencyLevel;
  emergencyAlert: boolean;
  emergencyGuidance: string;
}> {
  const res = await fetch(apiUrl("/api/medical/chat"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      ...payload,
      clientTimeZone: getClientTimeZone(),
    }),
  });
  return parseMedicalResponse<{
    reply: string;
    urgencyLevel: UrgencyLevel;
    emergencyAlert: boolean;
    emergencyGuidance: string;
  }>(res, "Medical AI chat failed.");
}

export async function streamMedicalChatMessage(
  payload: {
    message: string;
    history: Array<{ role: "user" | "assistant"; content: string }>;
    profileContext: string;
    authorizedRecords: Array<{
      title: string;
      category: string;
      recordDate: string;
      summary: string;
    }>;
  },
  callbacks: {
    onChunk: (delta: string) => void;
    onMeta?: (meta: {
      urgencyLevel: UrgencyLevel;
      emergencyAlert: boolean;
      emergencyGuidance: string;
    }) => void;
  },
  signal?: AbortSignal
): Promise<{
  reply: string;
  urgencyLevel: UrgencyLevel;
  emergencyAlert: boolean;
  emergencyGuidance: string;
}> {
  const res = await fetch(apiUrl("/api/medical/chat-stream"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      ...payload,
      clientTimeZone: getClientTimeZone(),
    }),
    signal,
  });

  if (res.status === 404 || !res.body) {
    const fallback = await sendMedicalChatMessage(payload);
    if (fallback.reply) callbacks.onChunk(fallback.reply);
    callbacks.onMeta?.({
      urgencyLevel: fallback.urgencyLevel,
      emergencyAlert: fallback.emergencyAlert,
      emergencyGuidance: fallback.emergencyGuidance,
    });
    return fallback;
  }

  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || "Medical AI chat failed.");
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let fullReply = "";
  let urgencyLevel: UrgencyLevel = "routine";
  let emergencyAlert = false;
  let emergencyGuidance = "";

  const processBlock = (block: string) => {
    const dataLines = block
      .split(/\r?\n/)
      .filter((line) => line.startsWith("data:"))
      .map((line) => line.slice(5).trim());
    if (dataLines.length === 0) return;
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(dataLines.join("\n"));
    } catch {
      return;
    }
    if (parsed.type === "chunk" && typeof parsed.text === "string") {
      fullReply += parsed.text;
      callbacks.onChunk(parsed.text);
    } else if (parsed.type === "meta" || parsed.type === "done") {
      if (typeof parsed.urgencyLevel === "string") {
        urgencyLevel = parsed.urgencyLevel as UrgencyLevel;
      }
      if (typeof parsed.emergencyAlert === "boolean") {
        emergencyAlert = parsed.emergencyAlert;
      }
      if (typeof parsed.emergencyGuidance === "string") {
        emergencyGuidance = parsed.emergencyGuidance;
      }
      if (parsed.type === "meta") {
        callbacks.onMeta?.({
          urgencyLevel,
          emergencyAlert,
          emergencyGuidance,
        });
      }
      if (
        parsed.type === "done" &&
        typeof parsed.reply === "string" &&
        !fullReply
      ) {
        fullReply = parsed.reply;
        callbacks.onChunk(parsed.reply);
      }
    } else if (parsed.type === "error") {
      throw new Error(String(parsed.message || "Medical AI chat failed."));
    }
  };

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const blocks = buffer.split(/\r?\n\r?\n/);
    buffer = blocks.pop() ?? "";
    for (const block of blocks) {
      if (block.trim()) processBlock(block);
    }
  }
  if (buffer.trim()) processBlock(buffer);

  return {
    reply: fullReply.trim(),
    urgencyLevel,
    emergencyAlert,
    emergencyGuidance,
  };
}

export async function runHealthRiskAssessment(payload: {
  age?: number;
  biologicalSex?: string;
  heightCm?: number;
  weightKg?: number;
  activityLevel: string;
  sleepHours: string;
  dietHabits: string;
  smokingStatus: string;
  alcoholUse: string;
  existingConditions: string;
  familyHistory: string;
}): Promise<HealthRiskAssessmentResult> {
  const res = await fetch(apiUrl("/api/medical/risk-assessment"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      ...payload,
      clientTimeZone: getClientTimeZone(),
    }),
  });
  return parseMedicalResponse<HealthRiskAssessmentResult>(
    res,
    "Health risk assessment failed."
  );
}

export async function lookupMedicationInfo(payload: {
  medicationName?: string;
  prescription?: File | null;
  currentMedications?: string;
  allergies?: string;
}): Promise<MedicationInfoResult> {
  const form = new FormData();
  if (payload.medicationName)
    form.append("medicationName", payload.medicationName);
  if (payload.prescription) form.append("prescription", payload.prescription);
  if (payload.currentMedications)
    form.append("currentMedications", payload.currentMedications);
  if (payload.allergies) form.append("allergies", payload.allergies);
  form.append("clientTimeZone", getClientTimeZone());

  const res = await fetch(apiUrl("/api/medical/medication"), {
    method: "POST",
    body: form,
  });
  return parseMedicalResponse<MedicationInfoResult>(
    res,
    "Medication information lookup failed."
  );
}

export async function generateConsultationPrep(payload: {
  specialty: string;
  appointmentReason: string;
  symptoms: string;
  timelineNotes: string;
  profileSummary: string;
  recentAssessments: Array<{ title: string; summary: string }>;
  authorizedRecords: Array<{
    title: string;
    recordDate: string;
    summary: string;
  }>;
}): Promise<ConsultationPrepResult> {
  const res = await fetch(apiUrl("/api/medical/consultation-prep"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      ...payload,
      clientTimeZone: getClientTimeZone(),
    }),
  });
  return parseMedicalResponse<ConsultationPrepResult>(
    res,
    "Consultation preparation failed."
  );
}
