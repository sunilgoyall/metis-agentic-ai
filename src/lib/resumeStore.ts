import type { User } from "firebase/auth";
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from "firebase/firestore";
import {
  RESUME_ROLE_CATEGORIES,
  type CoverLetterRecord,
  type ResumeDocument,
  type ResumeRoleCategory,
} from "../types/resume";
import { db, handleFirestoreError, OperationType } from "./firebase";

const LOCAL_RESUMES_KEY = "metis_resume_studio_resumes_v1";
const LOCAL_COVER_LETTERS_KEY = "metis_resume_studio_cover_letters_v1";

function clamp(val: string | undefined, max: number): string {
  return String(val || "").trim().slice(0, max);
}

function safeId(raw: string, prefix: string): string {
  const clean = String(raw || "").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 100);
  return clean.length >= 3 ? clean : `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
}

function toMillis(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof val === "number" && Number.isFinite(val)) return val;
  return Date.now();
}

// ---------------------------------------------------------------------------
// Local Private Device Vault (instant persistence & offline/Vercel fallback)
// ---------------------------------------------------------------------------

export function loadLocalResumes(): ResumeDocument[] {
  try {
    const raw = localStorage.getItem(LOCAL_RESUMES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveLocalResumes(resumes: ResumeDocument[]): void {
  try {
    localStorage.setItem(LOCAL_RESUMES_KEY, JSON.stringify(resumes.slice(0, 40)));
  } catch {
    // Ignore quota errors
  }
}

export function loadLocalCoverLetters(): CoverLetterRecord[] {
  try {
    const raw = localStorage.getItem(LOCAL_COVER_LETTERS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveLocalCoverLetters(letters: CoverLetterRecord[]): void {
  try {
    localStorage.setItem(LOCAL_COVER_LETTERS_KEY, JSON.stringify(letters.slice(0, 40)));
  } catch {
    // Ignore quota errors
  }
}

// ---------------------------------------------------------------------------
// Cloud Firestore Persistence (Strict Owner-Isolated Native Maps & Lists)
// ---------------------------------------------------------------------------

export async function ensureResumeWorkspaceRoot(user: User): Promise<void> {
  const path = `resumeUsers/${user.uid}`;
  try {
    const ref = doc(db, "resumeUsers", user.uid);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        ownerId: user.uid,
        displayName: clamp(user.displayName || user.email || "Metis User", 120),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

function buildSanitizedResumePayload(user: User, resume: ResumeDocument) {
  const validRole: ResumeRoleCategory = RESUME_ROLE_CATEGORIES.includes(resume.roleCategory)
    ? resume.roleCategory
    : "General";

  const payload: Record<string, unknown> = {
    ownerId: user.uid,
    title: clamp(resume.title, 160) || "Untitled Resume",
    roleCategory: validRole,
    targetRole: clamp(resume.targetRole, 140),
    targetCompany: clamp(resume.targetCompany, 140),
    personal: {
      fullName: clamp(resume.personal?.fullName, 140),
      headline: clamp(resume.personal?.headline, 180),
      email: clamp(resume.personal?.email, 140),
      phone: clamp(resume.personal?.phone, 60),
      location: clamp(resume.personal?.location, 140),
      linkedin: clamp(resume.personal?.linkedin, 200),
      github: clamp(resume.personal?.github, 200),
      portfolio: clamp(resume.personal?.portfolio, 200),
      otherLink: clamp(resume.personal?.otherLink, 200),
    },
    summary: clamp(resume.summary, 3000),
    education: (resume.education || []).slice(0, 15).map((ed) => ({
      id: safeId(ed.id, "edu"),
      institution: clamp(ed.institution, 180),
      degree: clamp(ed.degree, 140),
      branch: clamp(ed.branch, 140),
      startYear: clamp(ed.startYear, 24),
      graduationYear: clamp(ed.graduationYear, 24),
      grade: clamp(ed.grade, 60),
      coursework: clamp(ed.coursework, 400),
      achievements: clamp(ed.achievements, 400),
    })),
    experience: (resume.experience || []).slice(0, 25).map((ex) => ({
      id: safeId(ex.id, "exp"),
      company: clamp(ex.company, 160),
      jobTitle: clamp(ex.jobTitle, 140),
      location: clamp(ex.location, 120),
      duration: clamp(ex.duration, 80),
      responsibilities: clamp(ex.responsibilities, 1000),
      achievements: clamp(ex.achievements, 1000),
      technologies: clamp(ex.technologies, 300),
      bullets: (ex.bullets || []).slice(0, 12).map((b) => clamp(b, 400)).filter(Boolean),
    })),
    projects: (resume.projects || []).slice(0, 25).map((pr) => ({
      id: safeId(pr.id, "proj"),
      name: clamp(pr.name, 160),
      duration: clamp(pr.duration, 80),
      description: clamp(pr.description, 1000),
      contribution: clamp(pr.contribution, 800),
      functionalities: clamp(pr.functionalities, 800),
      technologies: clamp(pr.technologies, 300),
      githubUrl: clamp(pr.githubUrl, 220),
      liveUrl: clamp(pr.liveUrl, 220),
      bullets: (pr.bullets || []).slice(0, 10).map((b) => clamp(b, 400)).filter(Boolean),
    })),
    skills: {
      languages: (resume.skills?.languages || []).slice(0, 25).map((s) => clamp(s, 60)).filter(Boolean),
      frameworks: (resume.skills?.frameworks || []).slice(0, 25).map((s) => clamp(s, 60)).filter(Boolean),
      databases: (resume.skills?.databases || []).slice(0, 20).map((s) => clamp(s, 60)).filter(Boolean),
      cloud: (resume.skills?.cloud || []).slice(0, 20).map((s) => clamp(s, 60)).filter(Boolean),
      tools: (resume.skills?.tools || []).slice(0, 25).map((s) => clamp(s, 60)).filter(Boolean),
      csConcepts: (resume.skills?.csConcepts || []).slice(0, 25).map((s) => clamp(s, 80)).filter(Boolean),
      other: (resume.skills?.other || []).slice(0, 25).map((s) => clamp(s, 80)).filter(Boolean),
    },
    certifications: (resume.certifications || []).slice(0, 30).map((c) => ({
      id: safeId(c.id, "cert"),
      title: clamp(c.title, 180),
      issuer: clamp(c.issuer, 140),
      date: clamp(c.date, 40),
      category: clamp(c.category, 30) || "certification",
      details: clamp(c.details, 300),
    })),
    additionalSections: (resume.additionalSections || []).slice(0, 15).map((sec) => ({
      id: safeId(sec.id, "add"),
      kind: clamp(sec.kind, 40) || "custom",
      title: clamp(sec.title, 100) || "Additional",
      items: (sec.items || []).slice(0, 15).map((it) => ({
        id: safeId(it.id, "item"),
        heading: clamp(it.heading, 160),
        subheading: clamp(it.subheading, 160),
        date: clamp(it.date, 60),
        bullets: (it.bullets || []).slice(0, 8).map((b) => clamp(b, 350)).filter(Boolean),
      })),
    })),
    sectionOrder: (resume.sectionOrder || [
      "summary",
      "experience",
      "projects",
      "skills",
      "education",
      "certifications",
      "additional",
    ])
      .slice(0, 12)
      .map((k) => clamp(k, 40)),
    style: {
      templateId: clamp(resume.style?.templateId, 60) || "ats-single-column",
      fontFamily: clamp(resume.style?.fontFamily, 40) || "helvetica",
      fontSizePt: Math.max(8.5, Math.min(13, Number(resume.style?.fontSizePt) || 10.5)),
      lineSpacing: Math.max(1.1, Math.min(1.8, Number(resume.style?.lineSpacing) || 1.35)),
      marginIn: Math.max(0.4, Math.min(1.0, Number(resume.style?.marginIn) || 0.6)),
      accentColor: clamp(resume.style?.accentColor, 20) || "#1D4ED8",
      headingStyle: clamp(resume.style?.headingStyle, 30) || "underline",
      onePageMode: Boolean(resume.style?.onePageMode),
    },
    versionHistory: (resume.versionHistory || []).slice(0, 30).map((v) => ({
      id: safeId(v.id, "ver"),
      label: clamp(v.label, 120),
      timestamp: Number(v.timestamp) || Date.now(),
      summary: clamp(v.summary, 300),
      experienceBulletsCount: Number(v.experienceBulletsCount) || 0,
      projectBulletsCount: Number(v.projectBulletsCount) || 0,
      templateId: clamp(v.templateId, 60),
    })),
  };

  if (typeof resume.atsScore === "number" && Number.isFinite(resume.atsScore)) {
    payload.atsScore = Math.max(0, Math.min(100, Math.round(resume.atsScore)));
  }

  return payload;
}

export async function saveResumeToCloud(user: User, resume: ResumeDocument): Promise<void> {
  const docId = safeId(resume.id, "res");
  const path = `resumeUsers/${user.uid}/resumes/${docId}`;
  try {
    await ensureResumeWorkspaceRoot(user);
    const ref = doc(db, "resumeUsers", user.uid, "resumes", docId);
    const snap = await getDoc(ref);
    const data = buildSanitizedResumePayload(user, resume);
    if (!snap.exists()) {
      await setDoc(ref, {
        ...data,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const { ownerId: _ignored, ...updatable } = data;
      await updateDoc(ref, {
        ...updatable,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteResumeFromCloud(user: User, resumeId: string): Promise<void> {
  const docId = safeId(resumeId, "res");
  const path = `resumeUsers/${user.uid}/resumes/${docId}`;
  try {
    await deleteDoc(doc(db, "resumeUsers", user.uid, "resumes", docId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function fetchCloudResumes(user: User): Promise<ResumeDocument[]> {
  const path = `resumeUsers/${user.uid}/resumes`;
  try {
    const q = query(
      collection(db, "resumeUsers", user.uid, "resumes"),
      where("ownerId", "==", user.uid),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const raw = d.data() as Record<string, unknown>;
        return {
          ...(raw as unknown as ResumeDocument),
          id: d.id,
          createdAt: toMillis(raw.createdAt),
          updatedAt: toMillis(raw.updatedAt),
        };
      })
      .sort((a, b) => b.updatedAt - a.updatedAt);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function saveCoverLetterToCloud(
  user: User,
  letter: CoverLetterRecord
): Promise<void> {
  const docId = safeId(letter.id, "cl");
  const path = `resumeUsers/${user.uid}/coverLetters/${docId}`;
  try {
    await ensureResumeWorkspaceRoot(user);
    const ref = doc(db, "resumeUsers", user.uid, "coverLetters", docId);
    const snap = await getDoc(ref);
    const validTone = ["professional", "formal", "concise", "confident", "entry_level"].includes(
      letter.tone
    )
      ? letter.tone
      : "professional";
    const base = {
      ownerId: user.uid,
      title: clamp(letter.title, 180) || "Cover Letter",
      companyName: clamp(letter.companyName, 140),
      targetRole: clamp(letter.targetRole, 140),
      tone: validTone,
      content: clamp(letter.content, 12000) || " ",
      ...(letter.resumeId ? { resumeId: clamp(letter.resumeId, 128) } : {}),
    };
    if (!snap.exists()) {
      await setDoc(ref, {
        ...base,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const { ownerId: _ignored, ...updatable } = base;
      await updateDoc(ref, {
        ...updatable,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteCoverLetterFromCloud(
  user: User,
  letterId: string
): Promise<void> {
  const docId = safeId(letterId, "cl");
  const path = `resumeUsers/${user.uid}/coverLetters/${docId}`;
  try {
    await deleteDoc(doc(db, "resumeUsers", user.uid, "coverLetters", docId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function fetchCloudCoverLetters(user: User): Promise<CoverLetterRecord[]> {
  const path = `resumeUsers/${user.uid}/coverLetters`;
  try {
    const q = query(
      collection(db, "resumeUsers", user.uid, "coverLetters"),
      where("ownerId", "==", user.uid),
      limit(40)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const raw = d.data() as Record<string, unknown>;
        return {
          ...(raw as unknown as CoverLetterRecord),
          id: d.id,
          createdAt: toMillis(raw.createdAt),
          updatedAt: toMillis(raw.updatedAt),
        };
      })
      .sort((a, b) => b.updatedAt - a.updatedAt);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}
