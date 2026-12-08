import { jsPDF } from "jspdf";
import { saveOrDownloadBlob } from "./nativeBridge";
import type {
  ConsultationPrepResult,
  GeneratedMedicalReport,
  HealthRecord,
  MedicalProfile,
} from "../types/medical";
import { MANDATORY_REPORT_DISCLAIMER } from "../types/medical";

function renderHeader(pdf: jsPDF, title: string, subtitle: string, dateStr: string) {
  const pageWidth = pdf.internal.pageSize.getWidth();
  pdf.setFillColor(29, 78, 216); // Royal Blue (#1D4ED8)
  pdf.rect(0, 0, pageWidth, 26, "F");

  pdf.setTextColor(255, 255, 255);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(14);
  pdf.text("METIS HEALTH", 14, 11);

  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(9);
  pdf.text("Intelligent Healthcare Assistance", 14, 17);
  pdf.text(`Date: ${dateStr}`, pageWidth - 14, 11, { align: "right" });
  pdf.text(subtitle, pageWidth - 14, 17, { align: "right" });

  // Mandatory Non-Diagnostic Banner
  pdf.setFillColor(254, 243, 199); // Soft Amber
  pdf.rect(14, 30, pageWidth - 28, 10, "F");
  pdf.setDrawColor(217, 119, 6);
  pdf.rect(14, 30, pageWidth - 28, 10, "S");
  pdf.setTextColor(146, 64, 14);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(8.5);
  pdf.text(
    "AI-GENERATED HEALTH INFORMATION – NOT A MEDICAL DIAGNOSIS.",
    pageWidth / 2,
    36.3,
    { align: "center" }
  );

  pdf.setTextColor(15, 23, 42);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(15);
  const titleLines = pdf.splitTextToSize(title, pageWidth - 28);
  pdf.text(titleLines, 14, 50);

  return 52 + titleLines.length * 6;
}

function addSection(
  pdf: jsPDF,
  y: number,
  heading: string,
  body: string | string[]
): number {
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const contentWidth = pageWidth - 28;

  const ensureSpace = (needed: number) => {
    if (y + needed > pageHeight - 20) {
      pdf.addPage();
      y = 20;
    }
  };

  const isEmpty =
    (typeof body === "string" && !body.trim()) ||
    (Array.isArray(body) && body.length === 0);
  if (isEmpty) return y;

  ensureSpace(16);
  pdf.setDrawColor(226, 232, 240);
  pdf.line(14, y, pageWidth - 14, y);
  y += 6;

  pdf.setTextColor(29, 78, 216);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(10.5);
  pdf.text(heading, 14, y);
  y += 5.5;

  pdf.setTextColor(30, 41, 59);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(9.5);

  if (typeof body === "string") {
    const lines = pdf.splitTextToSize(body.trim(), contentWidth);
    for (const line of lines) {
      ensureSpace(6);
      pdf.text(line, 14, y);
      y += 4.8;
    }
  } else {
    for (const item of body) {
      const lines = pdf.splitTextToSize(`• ${item}`, contentWidth - 2);
      for (const line of lines) {
        ensureSpace(6);
        pdf.text(line, 16, y);
        y += 4.8;
      }
    }
  }

  return y + 4;
}

function addFooters(pdf: jsPDF) {
  const pageCount = pdf.getNumberOfPages();
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();

  for (let i = 1; i <= pageCount; i++) {
    pdf.setPage(i);
    pdf.setDrawColor(226, 232, 240);
    pdf.line(14, pageHeight - 14, pageWidth - 14, pageHeight - 14);
    pdf.setTextColor(100, 116, 139);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(7.5);
    pdf.text(
      "AI-GENERATED HEALTH INFORMATION – NOT A MEDICAL DIAGNOSIS · Metis Medical Assistance",
      14,
      pageHeight - 9
    );
    pdf.text(`Page ${i} of ${pageCount}`, pageWidth - 14, pageHeight - 9, {
      align: "right",
    });
  }
}

export function downloadMedicalReportPdf(report: GeneratedMedicalReport): void {
  const pdf = new jsPDF({ unit: "mm", format: "a4" });
  let y = renderHeader(
    pdf,
    report.title,
    report.category,
    report.assessmentDate || new Date().toISOString().slice(0, 10)
  );

  y = addSection(pdf, y, "Patient-Provided Information", report.patientSnapshot || "Not specified.");
  y = addSection(pdf, y, "Reason for Assessment", report.reason || "General informational review.");
  y = addSection(pdf, y, "Reported Symptoms", report.reportedSymptoms || "None reported.");
  y = addSection(pdf, y, "Relevant Medical History", report.medicalHistory || "None provided.");
  y = addSection(
    pdf,
    y,
    "Uploaded Document References",
    report.documentReferences && report.documentReferences.length > 0
      ? report.documentReferences
      : ["No uploaded documents referenced."]
  );
  y = addSection(pdf, y, "AI Observations", report.aiObservations);
  y = addSection(
    pdf,
    y,
    "Possible Interpretations (Informational Only)",
    report.possibleInterpretations || ""
  );
  y = addSection(pdf, y, "Recommendations & Next Steps", report.recommendations || []);
  y = addSection(pdf, y, "Warning Signs Requiring Urgent Care", report.warningSigns || []);
  y = addSection(
    pdf,
    y,
    "Limitations of AI Assessment",
    report.limitations ||
      "This informational summary relies solely on user-provided details and cannot replace physical examination, clinical judgment, or diagnostic testing."
  );
  addSection(pdf, y, "Mandatory Medical Disclaimer", report.disclaimer || MANDATORY_REPORT_DISCLAIMER);

  addFooters(pdf);
  const safeName = report.title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 48);
  const fileName = `metis-health-${safeName || "report"}.pdf`;
  void saveOrDownloadBlob(pdf.output("blob"), fileName, "application/pdf");
}

export function downloadConsultationPrepPdf(
  prep: ConsultationPrepResult,
  profile: MedicalProfile | null
): void {
  const pdf = new jsPDF({ unit: "mm", format: "a4" });
  const today = new Date().toISOString().slice(0, 10);
  let y = renderHeader(
    pdf,
    prep.title || "Doctor Consultation Preparation Summary",
    "Consultation Preparation",
    today
  );

  const patientMeta = profile
    ? [
        profile.displayName ? `Name: ${profile.displayName}` : null,
        profile.age ? `Age: ${profile.age}` : null,
        profile.biologicalSex ? `Sex: ${profile.biologicalSex}` : null,
        profile.bloodGroup ? `Blood Group: ${profile.bloodGroup}` : null,
        profile.allergies?.length ? `Allergies: ${profile.allergies.join(", ")}` : null,
        profile.medications?.length ? `Current Medications: ${profile.medications.join(", ")}` : null,
      ]
        .filter(Boolean)
        .join(" | ")
    : "Patient details not entered.";

  y = addSection(pdf, y, "Patient Overview (Self-Reported)", patientMeta);
  y = addSection(pdf, y, "Symptom Summary", prep.symptomSummary);
  y = addSection(pdf, y, "Chronological Symptom Timeline", prep.chronologicalTimeline);
  y = addSection(pdf, y, "Medical History Overview", prep.medicalHistoryOverview);
  y = addSection(pdf, y, "Uploaded Report Highlights", prep.reportHighlights);
  y = addSection(pdf, y, "Questions to Ask Your Doctor", prep.questionsForDoctor);
  y = addSection(pdf, y, "Items to Bring to Your Appointment", prep.itemsToBring);
  y = addSection(
    pdf,
    y,
    "Urgent Symptoms to Mention Immediately",
    prep.redFlagsToMentionImmediately
  );
  addSection(pdf, y, "Mandatory Medical Disclaimer", MANDATORY_REPORT_DISCLAIMER);

  addFooters(pdf);
  void saveOrDownloadBlob(
    pdf.output("blob"),
    `metis-consultation-prep-${today}.pdf`,
    "application/pdf"
  );
}

export function exportPersonalHealthRecordsJson(payload: {
  profile: MedicalProfile | null;
  records: HealthRecord[];
  exportedAt: string;
}): void {
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: "application/json",
  });
  void saveOrDownloadBlob(
    blob,
    `metis-health-records-${new Date().toISOString().slice(0, 10)}.json`,
    "application/json"
  );
}
