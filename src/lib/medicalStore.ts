import type { User } from "firebase/auth";
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from "firebase/firestore";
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
import { db, handleFirestoreError, OperationType } from "./firebase";

// --- Defensive Payload Sanitization (Synced to firebase-blueprint.json) ---
function clampStr(value: unknown, maxLen: number): string {
  return String(value ?? "").trim().slice(0, maxLen);
}

function clampStringList(
  list: unknown,
  maxItems: number,
  maxItemLen = 280
): string[] {
  if (!Array.isArray(list)) return [];
  return list
    .map((item) => String(item ?? "").trim().slice(0, maxItemLen))
    .filter(Boolean)
    .slice(0, maxItems);
}

function clampOptionalNumber(
  value: unknown,
  min: number,
  max: number
): number | undefined {
  if (value === "" || value === null || value === undefined) return undefined;
  const n = Number(value);
  if (!Number.isFinite(n) || n < min || n > max) return undefined;
  return Number(n.toFixed(2));
}

function toMillis(ts: unknown): number {
  if (ts instanceof Timestamp) return ts.toMillis();
  if (typeof ts === "number") return ts;
  if (ts && typeof ts === "object" && "seconds" in ts) {
    return Number((ts as { seconds: number }).seconds) * 1000;
  }
  return Date.now();
}

function newSafeId(): string {
  return crypto.randomUUID().replace(/[^a-zA-Z0-9_-]/g, "");
}

// --- 1. Medical Profile (Root Document) ---
export async function getMedicalProfile(
  uid: string
): Promise<MedicalProfile | null> {
  const path = `medicalUsers/${uid}`;
  try {
    const snap = await getDoc(doc(db, "medicalUsers", uid));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      ownerId: uid,
      displayName: d.displayName || "",
      consentAccepted: Boolean(d.consentAccepted),
      shareHealthProfileWithAi: Boolean(d.shareHealthProfileWithAi),
      emergencyRegion: d.emergencyRegion || "India (112)",
      age: typeof d.age === "number" ? d.age : undefined,
      biologicalSex: d.biologicalSex || "",
      heightCm: typeof d.heightCm === "number" ? d.heightCm : undefined,
      weightKg: typeof d.weightKg === "number" ? d.weightKg : undefined,
      bloodGroup: d.bloodGroup || "",
      conditions: Array.isArray(d.conditions) ? d.conditions : [],
      allergies: Array.isArray(d.allergies) ? d.allergies : [],
      medications: Array.isArray(d.medications) ? d.medications : [],
      surgeries: Array.isArray(d.surgeries) ? d.surgeries : [],
      familyHistory: Array.isArray(d.familyHistory) ? d.familyHistory : [],
      emergencyContact: d.emergencyContact || "",
      createdAt: toMillis(d.createdAt),
      updatedAt: toMillis(d.updatedAt),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function ensureMedicalProfile(
  user: User,
  consentAccepted = true
): Promise<MedicalProfile> {
  const existing = await getMedicalProfile(user.uid);
  if (existing) {
    if (consentAccepted && !existing.consentAccepted) {
      return saveMedicalProfile(user.uid, { ...existing, consentAccepted: true });
    }
    return existing;
  }

  const path = `medicalUsers/${user.uid}`;
  const payload = {
    ownerId: user.uid,
    displayName: clampStr(user.displayName || user.email?.split("@")[0] || "Patient", 120),
    consentAccepted,
    shareHealthProfileWithAi: true,
    emergencyRegion: "India (112)",
    conditions: [] as string[],
    allergies: [] as string[],
    medications: [] as string[],
    surgeries: [] as string[],
    familyHistory: [] as string[],
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, "medicalUsers", user.uid), payload);
    return {
      ...payload,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function saveMedicalProfile(
  uid: string,
  profile: Partial<MedicalProfile>
): Promise<MedicalProfile> {
  const path = `medicalUsers/${uid}`;
  const existing = await getMedicalProfile(uid);

  const age = clampOptionalNumber(profile.age, 0, 130);
  const heightCm = clampOptionalNumber(profile.heightCm, 0, 300);
  const weightKg = clampOptionalNumber(profile.weightKg, 0, 500);

  const cleanFields: Record<string, unknown> = {
    displayName: clampStr(profile.displayName ?? existing?.displayName ?? "", 120),
    consentAccepted: Boolean(profile.consentAccepted ?? existing?.consentAccepted ?? true),
    shareHealthProfileWithAi: Boolean(
      profile.shareHealthProfileWithAi ?? existing?.shareHealthProfileWithAi ?? true
    ),
    emergencyRegion: clampStr(
      profile.emergencyRegion ?? existing?.emergencyRegion ?? "India (112)",
      40
    ),
    biologicalSex: clampStr(profile.biologicalSex ?? existing?.biologicalSex ?? "", 30),
    bloodGroup: clampStr(profile.bloodGroup ?? existing?.bloodGroup ?? "", 10),
    conditions: clampStringList(profile.conditions ?? existing?.conditions, 30),
    allergies: clampStringList(profile.allergies ?? existing?.allergies, 30),
    medications: clampStringList(profile.medications ?? existing?.medications, 40),
    surgeries: clampStringList(profile.surgeries ?? existing?.surgeries, 30),
    familyHistory: clampStringList(profile.familyHistory ?? existing?.familyHistory, 30),
    emergencyContact: clampStr(
      profile.emergencyContact ?? existing?.emergencyContact ?? "",
      160
    ),
    updatedAt: serverTimestamp(),
  };

  if (age !== undefined) cleanFields.age = age;
  if (heightCm !== undefined) cleanFields.heightCm = heightCm;
  if (weightKg !== undefined) cleanFields.weightKg = weightKg;

  try {
    if (!existing) {
      await setDoc(doc(db, "medicalUsers", uid), {
        ownerId: uid,
        ...cleanFields,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, "medicalUsers", uid), cleanFields);
    }
    return {
      ownerId: uid,
      displayName: cleanFields.displayName as string,
      consentAccepted: cleanFields.consentAccepted as boolean,
      shareHealthProfileWithAi: cleanFields.shareHealthProfileWithAi as boolean,
      emergencyRegion: cleanFields.emergencyRegion as string,
      age,
      biologicalSex: cleanFields.biologicalSex as string,
      heightCm,
      weightKg,
      bloodGroup: cleanFields.bloodGroup as string,
      conditions: cleanFields.conditions as string[],
      allergies: cleanFields.allergies as string[],
      medications: cleanFields.medications as string[],
      surgeries: cleanFields.surgeries as string[],
      familyHistory: cleanFields.familyHistory as string[],
      emergencyContact: cleanFields.emergencyContact as string,
      createdAt: existing?.createdAt ?? Date.now(),
      updatedAt: Date.now(),
    };
  } catch (err) {
    handleFirestoreError(
      err,
      existing ? OperationType.UPDATE : OperationType.CREATE,
      path
    );
  }
}

// --- 2. Medical Assessments ---
export async function listMedicalAssessments(
  uid: string
): Promise<MedicalAssessment[]> {
  const path = `medicalUsers/${uid}/assessments`;
  try {
    const q = query(
      collection(db, "medicalUsers", uid, "assessments"),
      where("ownerId", "==", uid),
      orderBy("createdAt", "desc"),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => {
      const d = docSnap.data();
      return {
        id: docSnap.id,
        ownerId: d.ownerId,
        kind: d.kind,
        title: d.title,
        summary: d.summary || "",
        urgencyLevel: d.urgencyLevel || "routine",
        findings: Array.isArray(d.findings) ? d.findings : [],
        possibleExplanations: Array.isArray(d.possibleExplanations)
          ? d.possibleExplanations
          : [],
        warningSigns: Array.isArray(d.warningSigns) ? d.warningSigns : [],
        nextSteps: Array.isArray(d.nextSteps) ? d.nextSteps : [],
        doctorQuestions: Array.isArray(d.doctorQuestions) ? d.doctorQuestions : [],
        metadata: d.metadata && typeof d.metadata === "object" ? d.metadata : {},
        allowAiAccess: Boolean(d.allowAiAccess),
        createdAt: toMillis(d.createdAt),
        updatedAt: toMillis(d.updatedAt),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function createMedicalAssessment(
  uid: string,
  input: Omit<MedicalAssessment, "id" | "ownerId" | "createdAt" | "updatedAt">
): Promise<MedicalAssessment> {
  const id = newSafeId();
  const path = `medicalUsers/${uid}/assessments/${id}`;

  const cleanMeta: Record<string, string | number | boolean> = {};
  if (input.metadata && typeof input.metadata === "object") {
    for (const [k, v] of Object.entries(input.metadata).slice(0, 15)) {
      if (typeof v === "string") cleanMeta[k] = v.slice(0, 200);
      else if (typeof v === "number" && Number.isFinite(v)) cleanMeta[k] = v;
      else if (typeof v === "boolean") cleanMeta[k] = v;
    }
  }

  const payload = {
    ownerId: uid,
    kind: input.kind,
    title: clampStr(input.title || "Medical Assessment", 160),
    summary: clampStr(input.summary, 12000),
    urgencyLevel: input.urgencyLevel || "routine",
    findings: clampStringList(input.findings, 25),
    possibleExplanations: clampStringList(input.possibleExplanations, 20),
    warningSigns: clampStringList(input.warningSigns, 20),
    nextSteps: clampStringList(input.nextSteps, 20),
    doctorQuestions: clampStringList(input.doctorQuestions, 20),
    metadata: cleanMeta,
    allowAiAccess: Boolean(input.allowAiAccess),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, "medicalUsers", uid, "assessments", id), payload);
    return {
      id,
      ...payload,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function deleteMedicalAssessment(
  uid: string,
  id: string
): Promise<void> {
  const path = `medicalUsers/${uid}/assessments/${id}`;
  try {
    await deleteDoc(doc(db, "medicalUsers", uid, "assessments", id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// --- 3. Personal Health Records ---
export async function listHealthRecords(uid: string): Promise<HealthRecord[]> {
  const path = `medicalUsers/${uid}/records`;
  try {
    const q = query(
      collection(db, "medicalUsers", uid, "records"),
      where("ownerId", "==", uid),
      orderBy("createdAt", "desc"),
      limit(60)
    );
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => {
      const d = docSnap.data();
      return {
        id: docSnap.id,
        ownerId: d.ownerId,
        title: d.title,
        category: d.category || "other",
        recordDate: d.recordDate || "",
        fileName: d.fileName || "",
        mimeType: d.mimeType || "",
        summary: d.summary || "",
        extractedMetrics: Array.isArray(d.extractedMetrics)
          ? (d.extractedMetrics as LabMetricItem[])
          : [],
        notes: d.notes || "",
        allowAiAccess: Boolean(d.allowAiAccess),
        createdAt: toMillis(d.createdAt),
        updatedAt: toMillis(d.updatedAt),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function createHealthRecord(
  uid: string,
  input: Omit<HealthRecord, "id" | "ownerId" | "createdAt" | "updatedAt">
): Promise<HealthRecord> {
  const id = newSafeId();
  const path = `medicalUsers/${uid}/records/${id}`;

  const metrics: LabMetricItem[] = Array.isArray(input.extractedMetrics)
    ? input.extractedMetrics.slice(0, 60).map((m) => ({
        testName: clampStr(m.testName, 120),
        measuredValue: clampStr(m.measuredValue, 60),
        unit: clampStr(m.unit, 40),
        referenceRange: clampStr(m.referenceRange, 100),
        status: m.status || "needs_context",
        clinicalSignificance: clampStr(m.clinicalSignificance, 300),
      }))
    : [];

  const payload = {
    ownerId: uid,
    title: clampStr(input.title || "Health Record", 160),
    category: input.category || "other",
    recordDate: clampStr(
      input.recordDate || new Date().toISOString().slice(0, 10),
      20
    ),
    fileName: clampStr(input.fileName, 200),
    mimeType: clampStr(input.mimeType, 100),
    summary: clampStr(input.summary, 12000),
    extractedMetrics: metrics,
    notes: clampStr(input.notes, 4000),
    allowAiAccess: Boolean(input.allowAiAccess),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, "medicalUsers", uid, "records", id), payload);
    return {
      id,
      ...payload,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateHealthRecord(
  uid: string,
  id: string,
  updates: Partial<
    Pick<HealthRecord, "title" | "category" | "recordDate" | "notes" | "allowAiAccess">
  >
): Promise<void> {
  const path = `medicalUsers/${uid}/records/${id}`;
  const clean: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (updates.title !== undefined) clean.title = clampStr(updates.title, 160);
  if (updates.category !== undefined) clean.category = updates.category;
  if (updates.recordDate !== undefined)
    clean.recordDate = clampStr(updates.recordDate, 20);
  if (updates.notes !== undefined) clean.notes = clampStr(updates.notes, 4000);
  if (updates.allowAiAccess !== undefined)
    clean.allowAiAccess = Boolean(updates.allowAiAccess);

  try {
    await updateDoc(doc(db, "medicalUsers", uid, "records", id), clean);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteHealthRecord(uid: string, id: string): Promise<void> {
  const path = `medicalUsers/${uid}/records/${id}`;
  try {
    await deleteDoc(doc(db, "medicalUsers", uid, "records", id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// --- 4. Generated Medical Reports ---
export async function listGeneratedReports(
  uid: string
): Promise<GeneratedMedicalReport[]> {
  const path = `medicalUsers/${uid}/reports`;
  try {
    const q = query(
      collection(db, "medicalUsers", uid, "reports"),
      where("ownerId", "==", uid),
      orderBy("createdAt", "desc"),
      limit(40)
    );
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => {
      const d = docSnap.data();
      return {
        id: docSnap.id,
        ownerId: d.ownerId,
        category: d.category || "General Health Assessment",
        title: d.title || "Medical Report",
        assessmentDate: d.assessmentDate || "",
        reason: d.reason || "",
        patientSnapshot: d.patientSnapshot || "",
        reportedSymptoms: d.reportedSymptoms || "",
        medicalHistory: d.medicalHistory || "",
        documentReferences: Array.isArray(d.documentReferences)
          ? d.documentReferences
          : [],
        aiObservations: d.aiObservations || "",
        possibleInterpretations: d.possibleInterpretations || "",
        recommendations: Array.isArray(d.recommendations) ? d.recommendations : [],
        warningSigns: Array.isArray(d.warningSigns) ? d.warningSigns : [],
        limitations: d.limitations || "",
        disclaimer: d.disclaimer || MANDATORY_REPORT_DISCLAIMER,
        createdAt: toMillis(d.createdAt),
        updatedAt: toMillis(d.updatedAt),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function createGeneratedReport(
  uid: string,
  input: Omit<
    GeneratedMedicalReport,
    "id" | "ownerId" | "createdAt" | "updatedAt"
  >
): Promise<GeneratedMedicalReport> {
  const id = newSafeId();
  const path = `medicalUsers/${uid}/reports/${id}`;

  const payload = {
    ownerId: uid,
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
    disclaimer: clampStr(
      input.disclaimer || MANDATORY_REPORT_DISCLAIMER,
      500
    ),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, "medicalUsers", uid, "reports", id), payload);
    return {
      id,
      ...payload,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function deleteGeneratedReport(
  uid: string,
  id: string
): Promise<void> {
  const path = `medicalUsers/${uid}/reports/${id}`;
  try {
    await deleteDoc(doc(db, "medicalUsers", uid, "reports", id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// --- 5. Health Vitals & Tracking ---
export async function listHealthVitals(uid: string): Promise<HealthVitalEntry[]> {
  const path = `medicalUsers/${uid}/vitals`;
  try {
    const q = query(
      collection(db, "medicalUsers", uid, "vitals"),
      where("ownerId", "==", uid),
      orderBy("createdAt", "desc"),
      limit(90)
    );
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => {
      const d = docSnap.data();
      return {
        id: docSnap.id,
        ownerId: d.ownerId,
        recordedDate: d.recordedDate || "",
        weightKg: typeof d.weightKg === "number" ? d.weightKg : undefined,
        systolicBp: typeof d.systolicBp === "number" ? d.systolicBp : undefined,
        diastolicBp: typeof d.diastolicBp === "number" ? d.diastolicBp : undefined,
        bloodGlucoseMgDl:
          typeof d.bloodGlucoseMgDl === "number" ? d.bloodGlucoseMgDl : undefined,
        heartRateBpm:
          typeof d.heartRateBpm === "number" ? d.heartRateBpm : undefined,
        sleepHours: typeof d.sleepHours === "number" ? d.sleepHours : undefined,
        waterLiters: typeof d.waterLiters === "number" ? d.waterLiters : undefined,
        activityMinutes:
          typeof d.activityMinutes === "number" ? d.activityMinutes : undefined,
        notes: d.notes || "",
        createdAt: toMillis(d.createdAt),
        updatedAt: toMillis(d.updatedAt),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function createHealthVital(
  uid: string,
  input: Omit<HealthVitalEntry, "id" | "ownerId" | "createdAt" | "updatedAt">
): Promise<HealthVitalEntry> {
  const id = newSafeId();
  const path = `medicalUsers/${uid}/vitals/${id}`;

  const payload: Record<string, unknown> = {
    ownerId: uid,
    recordedDate: clampStr(
      input.recordedDate || new Date().toISOString().slice(0, 10),
      30
    ),
    notes: clampStr(input.notes, 500),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const weightKg = clampOptionalNumber(input.weightKg, 0, 500);
  const systolicBp = clampOptionalNumber(input.systolicBp, 0, 300);
  const diastolicBp = clampOptionalNumber(input.diastolicBp, 0, 200);
  const bloodGlucoseMgDl = clampOptionalNumber(input.bloodGlucoseMgDl, 0, 1000);
  const heartRateBpm = clampOptionalNumber(input.heartRateBpm, 0, 260);
  const sleepHours = clampOptionalNumber(input.sleepHours, 0, 24);
  const waterLiters = clampOptionalNumber(input.waterLiters, 0, 20);
  const activityMinutes = clampOptionalNumber(input.activityMinutes, 0, 1440);

  if (weightKg !== undefined) payload.weightKg = weightKg;
  if (systolicBp !== undefined) payload.systolicBp = systolicBp;
  if (diastolicBp !== undefined) payload.diastolicBp = diastolicBp;
  if (bloodGlucoseMgDl !== undefined) payload.bloodGlucoseMgDl = bloodGlucoseMgDl;
  if (heartRateBpm !== undefined) payload.heartRateBpm = heartRateBpm;
  if (sleepHours !== undefined) payload.sleepHours = sleepHours;
  if (waterLiters !== undefined) payload.waterLiters = waterLiters;
  if (activityMinutes !== undefined) payload.activityMinutes = activityMinutes;

  try {
    await setDoc(doc(db, "medicalUsers", uid, "vitals", id), payload);
    return {
      id,
      ownerId: uid,
      recordedDate: payload.recordedDate as string,
      weightKg,
      systolicBp,
      diastolicBp,
      bloodGlucoseMgDl,
      heartRateBpm,
      sleepHours,
      waterLiters,
      activityMinutes,
      notes: payload.notes as string,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function deleteHealthVital(uid: string, id: string): Promise<void> {
  const path = `medicalUsers/${uid}/vitals/${id}`;
  try {
    await deleteDoc(doc(db, "medicalUsers", uid, "vitals", id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// --- 6. Medical Appointments ---
export async function listMedicalAppointments(
  uid: string
): Promise<MedicalAppointment[]> {
  const path = `medicalUsers/${uid}/appointments`;
  try {
    const q = query(
      collection(db, "medicalUsers", uid, "appointments"),
      where("ownerId", "==", uid),
      orderBy("createdAt", "desc"),
      limit(30)
    );
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => {
      const d = docSnap.data();
      return {
        id: docSnap.id,
        ownerId: d.ownerId,
        doctorName: d.doctorName || "",
        specialty: d.specialty || "",
        clinic: d.clinic || "",
        appointmentDate: d.appointmentDate || "",
        reason: d.reason || "",
        status: d.status || "upcoming",
        createdAt: toMillis(d.createdAt),
        updatedAt: toMillis(d.updatedAt),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function createMedicalAppointment(
  uid: string,
  input: Omit<MedicalAppointment, "id" | "ownerId" | "createdAt" | "updatedAt">
): Promise<MedicalAppointment> {
  const id = newSafeId();
  const path = `medicalUsers/${uid}/appointments/${id}`;

  const payload = {
    ownerId: uid,
    doctorName: clampStr(input.doctorName || "Doctor", 120),
    specialty: clampStr(input.specialty || "General Medicine", 100),
    clinic: clampStr(input.clinic, 160),
    appointmentDate: clampStr(input.appointmentDate, 40),
    reason: clampStr(input.reason, 500),
    status: input.status || "upcoming",
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, "medicalUsers", uid, "appointments", id), payload);
    return {
      id,
      ...payload,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateAppointmentStatus(
  uid: string,
  id: string,
  status: "completed" | "cancelled"
): Promise<void> {
  const path = `medicalUsers/${uid}/appointments/${id}`;
  try {
    await updateDoc(doc(db, "medicalUsers", uid, "appointments", id), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteMedicalAppointment(
  uid: string,
  id: string
): Promise<void> {
  const path = `medicalUsers/${uid}/appointments/${id}`;
  try {
    await deleteDoc(doc(db, "medicalUsers", uid, "appointments", id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// --- 7. Private Medical AI Chat Messages ---
export async function listMedicalChatMessages(
  uid: string
): Promise<MedicalChatMessage[]> {
  const path = `medicalUsers/${uid}/chatMessages`;
  try {
    const q = query(
      collection(db, "medicalUsers", uid, "chatMessages"),
      where("ownerId", "==", uid),
      orderBy("createdAt", "asc"),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => {
      const d = docSnap.data();
      return {
        id: docSnap.id,
        ownerId: d.ownerId,
        role: d.role || "user",
        content: d.content || "",
        urgencyLevel: d.urgencyLevel || "routine",
        referencedRecordIds: Array.isArray(d.referencedRecordIds)
          ? d.referencedRecordIds
          : [],
        createdAt: toMillis(d.createdAt),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function createMedicalChatMessage(
  uid: string,
  input: Omit<MedicalChatMessage, "id" | "ownerId" | "createdAt">
): Promise<MedicalChatMessage> {
  const id = newSafeId();
  const path = `medicalUsers/${uid}/chatMessages/${id}`;
  const payload = {
    ownerId: uid,
    role: input.role,
    content: clampStr(input.content, 16000),
    urgencyLevel: input.urgencyLevel || "routine",
    referencedRecordIds: clampStringList(input.referencedRecordIds, 20, 128),
    createdAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, "medicalUsers", uid, "chatMessages", id), payload);
    return {
      id,
      ...payload,
      createdAt: Date.now(),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function clearMedicalChatHistory(uid: string): Promise<void> {
  const path = `medicalUsers/${uid}/chatMessages`;
  try {
    const q = query(
      collection(db, "medicalUsers", uid, "chatMessages"),
      where("ownerId", "==", uid),
      limit(100)
    );
    const snap = await getDocs(q);
    if (snap.empty) return;
    const batch = writeBatch(db);
    snap.docs.forEach((d) => batch.delete(d.ref));
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// --- Complete User-Controlled Deletion ---
export async function deleteAllMedicalData(uid: string): Promise<void> {
  const subcollections = [
    "assessments",
    "records",
    "reports",
    "vitals",
    "appointments",
    "chatMessages",
  ];
  try {
    for (const sub of subcollections) {
      const q = query(
        collection(db, "medicalUsers", uid, sub),
        where("ownerId", "==", uid),
        limit(200)
      );
      const snap = await getDocs(q);
      if (!snap.empty) {
        const batch = writeBatch(db);
        snap.docs.forEach((d) => batch.delete(d.ref));
        await batch.commit();
      }
    }
    await deleteDoc(doc(db, "medicalUsers", uid));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `medicalUsers/${uid}`);
  }
}
