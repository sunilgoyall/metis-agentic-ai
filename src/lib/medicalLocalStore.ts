import type {
  GeneratedMedicalReport,
  HealthRecord,
  HealthVitalEntry,
  LabMetricItem,
  MedicalAppointment,
  MedicalAssessment,
  MedicalChatMessage,
  MedicalProfile,
} from "../types/medical";
import { MANDATORY_REPORT_DISCLAIMER } from "../types/medical";

const LOCAL_VAULT_STORAGE_KEY = "metis_medical_local_vault_v1";
export const LOCAL_MEDICAL_UID = "local_device_vault";

interface LocalMedicalVaultData {
  profile: MedicalProfile | null;
  assessments: MedicalAssessment[];
  records: HealthRecord[];
  reports: GeneratedMedicalReport[];
  vitals: HealthVitalEntry[];
  appointments: MedicalAppointment[];
  chatMessages: MedicalChatMessage[];
}

function emptyVault(): LocalMedicalVaultData {
  return {
    profile: null,
    assessments: [],
    records: [],
    reports: [],
    vitals: [],
    appointments: [],
    chatMessages: [],
  };
}

function readVault(): LocalMedicalVaultData {
  try {
    const raw = localStorage.getItem(LOCAL_VAULT_STORAGE_KEY);
    if (!raw) return emptyVault();
    const parsed = JSON.parse(raw) as Partial<LocalMedicalVaultData>;
    return {
      profile: parsed.profile ?? null,
      assessments: Array.isArray(parsed.assessments) ? parsed.assessments : [],
      records: Array.isArray(parsed.records) ? parsed.records : [],
      reports: Array.isArray(parsed.reports) ? parsed.reports : [],
      vitals: Array.isArray(parsed.vitals) ? parsed.vitals : [],
      appointments: Array.isArray(parsed.appointments) ? parsed.appointments : [],
      chatMessages: Array.isArray(parsed.chatMessages) ? parsed.chatMessages : [],
    };
  } catch {
    return emptyVault();
  }
}

function writeVault(data: LocalMedicalVaultData): void {
  try {
    localStorage.setItem(LOCAL_VAULT_STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota errors
  }
}

function newLocalId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID().replace(/[^a-zA-Z0-9_-]/g, "");
  }
  return `loc_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

function clampStr(value: unknown, maxLen: number): string {
  return String(value ?? "").trim().slice(0, maxLen);
}

function clampStringList(list: unknown, maxItems: number, maxItemLen = 280): string[] {
  if (!Array.isArray(list)) return [];
  return list
    .map((item) => String(item ?? "").trim().slice(0, maxItemLen))
    .filter(Boolean)
    .slice(0, maxItems);
}

function clampOptionalNumber(value: unknown, min: number, max: number): number | undefined {
  if (value === "" || value === null || value === undefined) return undefined;
  const n = Number(value);
  if (!Number.isFinite(n) || n < min || n > max) return undefined;
  return Number(n.toFixed(2));
}

export function getLocalMedicalProfile(): MedicalProfile | null {
  return readVault().profile;
}

export function ensureLocalMedicalProfile(consentAccepted = true): MedicalProfile {
  const vault = readVault();
  if (vault.profile) {
    if (consentAccepted && !vault.profile.consentAccepted) {
      vault.profile = {
        ...vault.profile,
        consentAccepted: true,
        updatedAt: Date.now(),
      };
      writeVault(vault);
    }
    return vault.profile;
  }
  const now = Date.now();
  const created: MedicalProfile = {
    ownerId: LOCAL_MEDICAL_UID,
    displayName: "Private Device User",
    consentAccepted,
    shareHealthProfileWithAi: true,
    emergencyRegion: "India (112)",
    conditions: [],
    allergies: [],
    medications: [],
    surgeries: [],
    familyHistory: [],
    emergencyContact: "",
    createdAt: now,
    updatedAt: now,
  };
  vault.profile = created;
  writeVault(vault);
  return created;
}

export function saveLocalMedicalProfile(
  updates: Partial<MedicalProfile>
): MedicalProfile {
  const vault = readVault();
  const existing = vault.profile ?? ensureLocalMedicalProfile(true);
  const age =
    updates.age !== undefined
      ? clampOptionalNumber(updates.age, 0, 130)
      : existing.age;
  const heightCm =
    updates.heightCm !== undefined
      ? clampOptionalNumber(updates.heightCm, 0, 300)
      : existing.heightCm;
  const weightKg =
    updates.weightKg !== undefined
      ? clampOptionalNumber(updates.weightKg, 0, 500)
      : existing.weightKg;

  const updated: MedicalProfile = {
    ...existing,
    ownerId: LOCAL_MEDICAL_UID,
    displayName: clampStr(updates.displayName ?? existing.displayName, 120),
    consentAccepted: Boolean(updates.consentAccepted ?? existing.consentAccepted),
    shareHealthProfileWithAi: Boolean(
      updates.shareHealthProfileWithAi ?? existing.shareHealthProfileWithAi
    ),
    emergencyRegion: clampStr(
      updates.emergencyRegion ?? existing.emergencyRegion ?? "India (112)",
      40
    ),
    age,
    biologicalSex: clampStr(updates.biologicalSex ?? existing.biologicalSex ?? "", 30),
    heightCm,
    weightKg,
    bloodGroup: clampStr(updates.bloodGroup ?? existing.bloodGroup ?? "", 10),
    conditions: clampStringList(updates.conditions ?? existing.conditions, 30),
    allergies: clampStringList(updates.allergies ?? existing.allergies, 30),
    medications: clampStringList(updates.medications ?? existing.medications, 40),
    surgeries: clampStringList(updates.surgeries ?? existing.surgeries, 30),
    familyHistory: clampStringList(updates.familyHistory ?? existing.familyHistory, 30),
    emergencyContact: clampStr(
      updates.emergencyContact ?? existing.emergencyContact ?? "",
      160
    ),
    updatedAt: Date.now(),
  };
  vault.profile = updated;
  writeVault(vault);
  return updated;
}

export function listLocalMedicalAssessments(): MedicalAssessment[] {
  return readVault().assessments;
}

export function createLocalMedicalAssessment(
  input: Omit<MedicalAssessment, "id" | "ownerId" | "createdAt" | "updatedAt">
): MedicalAssessment {
  const vault = readVault();
  const now = Date.now();
  const created: MedicalAssessment = {
    id: newLocalId(),
    ownerId: LOCAL_MEDICAL_UID,
    kind: input.kind,
    title: clampStr(input.title || "Medical Assessment", 160),
    summary: clampStr(input.summary, 12000),
    urgencyLevel: input.urgencyLevel || "routine",
    findings: clampStringList(input.findings, 25),
    possibleExplanations: clampStringList(input.possibleExplanations, 20),
    warningSigns: clampStringList(input.warningSigns, 20),
    nextSteps: clampStringList(input.nextSteps, 20),
    doctorQuestions: clampStringList(input.doctorQuestions, 20),
    metadata: input.metadata || {},
    allowAiAccess: Boolean(input.allowAiAccess),
    createdAt: now,
    updatedAt: now,
  };
  vault.assessments = [created, ...vault.assessments].slice(0, 50);
  writeVault(vault);
  return created;
}

export function listLocalHealthRecords(): HealthRecord[] {
  return readVault().records;
}

export function createLocalHealthRecord(
  input: Omit<HealthRecord, "id" | "ownerId" | "createdAt" | "updatedAt">
): HealthRecord {
  const vault = readVault();
  const now = Date.now();
  const metrics: LabMetricItem[] = Array.isArray(input.extractedMetrics)
    ? input.extractedMetrics.slice(0, 60)
    : [];
  const created: HealthRecord = {
    id: newLocalId(),
    ownerId: LOCAL_MEDICAL_UID,
    title: clampStr(input.title || "Health Record", 160),
    category: input.category || "other",
    recordDate: clampStr(input.recordDate || new Date().toISOString().slice(0, 10), 20),
    fileName: clampStr(input.fileName, 200),
    mimeType: clampStr(input.mimeType, 100),
    summary: clampStr(input.summary, 12000),
    extractedMetrics: metrics,
    notes: clampStr(input.notes, 4000),
    allowAiAccess: Boolean(input.allowAiAccess),
    createdAt: now,
    updatedAt: now,
  };
  vault.records = [created, ...vault.records].slice(0, 60);
  writeVault(vault);
  return created;
}

export function updateLocalHealthRecord(
  id: string,
  updates: Partial<
    Pick<HealthRecord, "title" | "category" | "recordDate" | "notes" | "allowAiAccess">
  >
): void {
  const vault = readVault();
  vault.records = vault.records.map((r) =>
    r.id === id ? { ...r, ...updates, updatedAt: Date.now() } : r
  );
  writeVault(vault);
}

export function deleteLocalHealthRecord(id: string): void {
  const vault = readVault();
  vault.records = vault.records.filter((r) => r.id !== id);
  writeVault(vault);
}

export function listLocalGeneratedReports(): GeneratedMedicalReport[] {
  return readVault().reports;
}

export function createLocalGeneratedReport(
  input: Omit<GeneratedMedicalReport, "id" | "ownerId" | "createdAt" | "updatedAt">
): GeneratedMedicalReport {
  const vault = readVault();
  const now = Date.now();
  const created: GeneratedMedicalReport = {
    id: newLocalId(),
    ownerId: LOCAL_MEDICAL_UID,
    category: clampStr(input.category || "General Health Assessment", 100),
    title: clampStr(input.title || "AI Health Report", 160),
    assessmentDate: clampStr(
      input.assessmentDate || new Date().toISOString().slice(0, 10),
      40
    ),
    reason: clampStr(input.reason, 600),
    patientSnapshot: clampStr(input.patientSnapshot, 2500),
    reportedSymptoms: clampStr(input.reportedSymptoms, 3500),
    medicalHistory: clampStr(input.medicalHistory, 3500),
    documentReferences: clampStringList(input.documentReferences, 20),
    aiObservations: clampStr(input.aiObservations, 10000),
    possibleInterpretations: clampStr(input.possibleInterpretations, 8000),
    recommendations: clampStringList(input.recommendations, 20),
    warningSigns: clampStringList(input.warningSigns, 20),
    limitations: clampStr(input.limitations, 2500),
    disclaimer: clampStr(input.disclaimer || MANDATORY_REPORT_DISCLAIMER, 500),
    createdAt: now,
    updatedAt: now,
  };
  vault.reports = [created, ...vault.reports].slice(0, 40);
  writeVault(vault);
  return created;
}

export function deleteLocalGeneratedReport(id: string): void {
  const vault = readVault();
  vault.reports = vault.reports.filter((r) => r.id !== id);
  writeVault(vault);
}

export function listLocalHealthVitals(): HealthVitalEntry[] {
  return readVault().vitals;
}

export function createLocalHealthVital(
  input: Omit<HealthVitalEntry, "id" | "ownerId" | "createdAt" | "updatedAt">
): HealthVitalEntry {
  const vault = readVault();
  const now = Date.now();
  const created: HealthVitalEntry = {
    id: newLocalId(),
    ownerId: LOCAL_MEDICAL_UID,
    recordedDate: clampStr(
      input.recordedDate || new Date().toISOString().slice(0, 10),
      30
    ),
    weightKg: clampOptionalNumber(input.weightKg, 0, 500),
    systolicBp: clampOptionalNumber(input.systolicBp, 0, 300),
    diastolicBp: clampOptionalNumber(input.diastolicBp, 0, 200),
    bloodGlucoseMgDl: clampOptionalNumber(input.bloodGlucoseMgDl, 0, 1000),
    heartRateBpm: clampOptionalNumber(input.heartRateBpm, 0, 260),
    sleepHours: clampOptionalNumber(input.sleepHours, 0, 24),
    waterLiters: clampOptionalNumber(input.waterLiters, 0, 20),
    activityMinutes: clampOptionalNumber(input.activityMinutes, 0, 1440),
    notes: clampStr(input.notes, 500),
    createdAt: now,
    updatedAt: now,
  };
  vault.vitals = [created, ...vault.vitals].slice(0, 90);
  writeVault(vault);
  return created;
}

export function deleteLocalHealthVital(id: string): void {
  const vault = readVault();
  vault.vitals = vault.vitals.filter((v) => v.id !== id);
  writeVault(vault);
}

export function listLocalMedicalAppointments(): MedicalAppointment[] {
  return readVault().appointments;
}

export function createLocalMedicalAppointment(
  input: Omit<MedicalAppointment, "id" | "ownerId" | "createdAt" | "updatedAt">
): MedicalAppointment {
  const vault = readVault();
  const now = Date.now();
  const created: MedicalAppointment = {
    id: newLocalId(),
    ownerId: LOCAL_MEDICAL_UID,
    doctorName: clampStr(input.doctorName || "Doctor", 120),
    specialty: clampStr(input.specialty || "General Medicine", 100),
    clinic: clampStr(input.clinic, 160),
    appointmentDate: clampStr(input.appointmentDate, 40),
    reason: clampStr(input.reason, 500),
    status: input.status || "upcoming",
    createdAt: now,
    updatedAt: now,
  };
  vault.appointments = [created, ...vault.appointments].slice(0, 30);
  writeVault(vault);
  return created;
}

export function updateLocalAppointmentStatus(
  id: string,
  status: "completed" | "cancelled"
): void {
  const vault = readVault();
  vault.appointments = vault.appointments.map((a) =>
    a.id === id ? { ...a, status, updatedAt: Date.now() } : a
  );
  writeVault(vault);
}

export function deleteLocalMedicalAppointment(id: string): void {
  const vault = readVault();
  vault.appointments = vault.appointments.filter((a) => a.id !== id);
  writeVault(vault);
}

export function listLocalMedicalChatMessages(): MedicalChatMessage[] {
  return readVault().chatMessages;
}

export function createLocalMedicalChatMessage(
  input: Omit<MedicalChatMessage, "id" | "ownerId" | "createdAt">
): MedicalChatMessage {
  const vault = readVault();
  const created: MedicalChatMessage = {
    id: newLocalId(),
    ownerId: LOCAL_MEDICAL_UID,
    role: input.role,
    content: clampStr(input.content, 16000),
    urgencyLevel: input.urgencyLevel || "routine",
    referencedRecordIds: clampStringList(input.referencedRecordIds, 20, 128),
    createdAt: Date.now(),
  };
  vault.chatMessages = [...vault.chatMessages, created].slice(-100);
  writeVault(vault);
  return created;
}

export function clearLocalMedicalChatHistory(): void {
  const vault = readVault();
  vault.chatMessages = [];
  writeVault(vault);
}

export function deleteAllLocalMedicalData(): void {
  try {
    localStorage.removeItem(LOCAL_VAULT_STORAGE_KEY);
  } catch {
    // Ignore
  }
}
