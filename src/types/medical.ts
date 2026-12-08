export type MedicalTab =
  | "dashboard"
  | "symptoms"
  | "image"
  | "video"
  | "lab-analyzer"
  | "report-generator"
  | "chat"
  | "risk"
  | "medication"
  | "records"
  | "tracker"
  | "consultation"
  | "settings";

export type UrgencyLevel = "routine" | "soon" | "urgent" | "emergency";

export type AssessmentKind =
  | "symptom"
  | "image"
  | "video"
  | "risk"
  | "medication"
  | "consultation"
  | "lab";

export type HealthRecordCategory =
  | "lab_report"
  | "prescription"
  | "imaging"
  | "consultation_note"
  | "assessment"
  | "vaccination"
  | "other";

export type MedicalReportCategory =
  | "General Health Assessment"
  | "Symptom Assessment Report"
  | "Medical Image Analysis Report"
  | "Laboratory Report Interpretation"
  | "Health Risk Assessment"
  | "Medical History Summary"
  | "Personal Health Summary"
  | "Doctor Consultation Preparation Report";

export const MEDICAL_REPORT_CATEGORIES: MedicalReportCategory[] = [
  "General Health Assessment",
  "Symptom Assessment Report",
  "Medical Image Analysis Report",
  "Laboratory Report Interpretation",
  "Health Risk Assessment",
  "Medical History Summary",
  "Personal Health Summary",
  "Doctor Consultation Preparation Report",
];

export const MANDATORY_REPORT_DISCLAIMER =
  "AI-GENERATED HEALTH INFORMATION – NOT A MEDICAL DIAGNOSIS. This document summarizes user-provided details and AI informational analysis only. It does not constitute a clinical examination, confirmed diagnosis, prescription, or medical approval. Always consult a qualified physician for medical decisions. In an emergency in India, call 112 immediately.";

export interface MedicalProfile {
  ownerId: string;
  displayName?: string;
  consentAccepted: boolean;
  shareHealthProfileWithAi: boolean;
  emergencyRegion?: string;
  age?: number;
  biologicalSex?: string;
  heightCm?: number;
  weightKg?: number;
  bloodGroup?: string;
  conditions?: string[];
  allergies?: string[];
  medications?: string[];
  surgeries?: string[];
  familyHistory?: string[];
  emergencyContact?: string;
  createdAt?: number;
  updatedAt?: number;
}

export interface LabMetricItem {
  testName: string;
  measuredValue: string;
  unit: string;
  referenceRange: string;
  status: "within_range" | "below_range" | "above_range" | "needs_context";
  clinicalSignificance: string;
}

export interface MedicalAssessment {
  id: string;
  ownerId: string;
  kind: AssessmentKind;
  title: string;
  summary: string;
  urgencyLevel: UrgencyLevel;
  findings?: string[];
  possibleExplanations?: string[];
  warningSigns?: string[];
  nextSteps?: string[];
  doctorQuestions?: string[];
  metadata?: Record<string, string | number | boolean>;
  allowAiAccess: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface HealthRecord {
  id: string;
  ownerId: string;
  title: string;
  category: HealthRecordCategory;
  recordDate: string;
  fileName?: string;
  mimeType?: string;
  summary: string;
  extractedMetrics?: LabMetricItem[];
  notes?: string;
  allowAiAccess: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface GeneratedMedicalReport {
  id: string;
  ownerId: string;
  category: string;
  title: string;
  assessmentDate: string;
  reason?: string;
  patientSnapshot?: string;
  reportedSymptoms?: string;
  medicalHistory?: string;
  documentReferences?: string[];
  aiObservations: string;
  possibleInterpretations?: string;
  recommendations?: string[];
  warningSigns?: string[];
  limitations?: string;
  disclaimer: string;
  createdAt: number;
  updatedAt: number;
}

export interface HealthVitalEntry {
  id: string;
  ownerId: string;
  recordedDate: string;
  weightKg?: number;
  systolicBp?: number;
  diastolicBp?: number;
  bloodGlucoseMgDl?: number;
  heartRateBpm?: number;
  sleepHours?: number;
  waterLiters?: number;
  activityMinutes?: number;
  notes?: string;
  createdAt: number;
  updatedAt: number;
}

export interface MedicalAppointment {
  id: string;
  ownerId: string;
  doctorName: string;
  specialty: string;
  clinic?: string;
  appointmentDate: string;
  reason?: string;
  status: "upcoming" | "completed" | "cancelled";
  createdAt: number;
  updatedAt: number;
}

export interface MedicalChatMessage {
  id: string;
  ownerId: string;
  role: "user" | "assistant";
  content: string;
  urgencyLevel: UrgencyLevel;
  referencedRecordIds?: string[];
  createdAt: number;
}

// --- API Response Interfaces ---

export interface SymptomAnalysisResult {
  urgencyLevel: UrgencyLevel;
  emergencyAlert: boolean;
  emergencyGuidance: string;
  summary: string;
  possibleExplanations: Array<{
    condition: string;
    likelihoodNote: string;
    explanation: string;
  }>;
  warningSigns: string[];
  recommendedNextSteps: string[];
  shouldSeeDoctor: string;
  questionsForDoctor: string[];
  uncertaintyNote: string;
}

export interface MedicalImageAnalysisResult {
  urgencyLevel: UrgencyLevel;
  emergencyAlert: boolean;
  emergencyGuidance: string;
  visibleObservations: string[];
  potentiallyRelevantPatterns: string[];
  possibleInterpretations: string[];
  concerningCharacteristics: string[];
  cannotBeDetermined: string[];
  recommendedNextSteps: string[];
  professionalEvaluationAdvice: string;
  summary: string;
}

export interface MedicalVideoAnalysisResult {
  urgencyLevel: UrgencyLevel;
  emergencyAlert: boolean;
  emergencyGuidance: string;
  frameCountAnalyzed: number;
  videoSummary: string;
  observedPatterns: string[];
  changesAcrossFrames: string[];
  potentialConcerns: string[];
  limitations: string[];
  recommendedNextSteps: string[];
}

export interface LabReportAnalysisResult {
  documentType: string;
  plainLanguageSummary: string;
  urgencyLevel: UrgencyLevel;
  metrics: LabMetricItem[];
  importantAbnormalities: string[];
  clinicalContextNotes: string;
  questionsForDoctor: string[];
  limitationsNote: string;
}

export interface HealthRiskAssessmentResult {
  bmi: number | null;
  bmiCategory: string;
  overallSummary: string;
  lifestyleObservations: string[];
  potentialRiskFactors: string[];
  sleepAndActivityNotes: string[];
  preventiveSuggestions: string[];
  routineScreenings: string[];
  nonClinicalDisclaimer: string;
}

export interface MedicationInfoResult {
  medicationName: string;
  genericName: string;
  drugCategory: string;
  commonUses: string[];
  commonSideEffects: string[];
  importantPrecautions: string[];
  knownInteractions: string[];
  storageInstructions: string;
  questionsForPharmacistOrDoctor: string[];
  generalInfoNotice: string;
}

export interface ConsultationPrepResult {
  title: string;
  symptomSummary: string;
  chronologicalTimeline: string[];
  medicalHistoryOverview: string;
  reportHighlights: string[];
  questionsForDoctor: string[];
  itemsToBring: string[];
  redFlagsToMentionImmediately: string[];
}
