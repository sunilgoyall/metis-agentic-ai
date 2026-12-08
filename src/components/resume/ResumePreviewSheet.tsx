import { useMemo } from "react";
import {
  RESUME_TEMPLATES,
  type ResumeDocument,
  type ResumeFontFamily,
  type ResumeSectionKey,
} from "../../types/resume";

interface ResumePreviewSheetProps {
  resume: ResumeDocument;
  compactThumbnail?: boolean;
  highlightMode?: "none" | "print";
  id?: string;
}

const FONT_STACK_MAP: Record<ResumeFontFamily, string> = {
  "plus-jakarta": '"Plus Jakarta Sans", system-ui, -apple-system, sans-serif',
  "dm-sans": '"DM Sans", system-ui, -apple-system, sans-serif',
  helvetica: '"Helvetica Neue", Helvetica, Arial, sans-serif',
  georgia: 'Georgia, "Times New Roman", serif',
  "source-serif": '"Source Serif 4", Georgia, serif',
  "ibm-mono": '"IBM Plex Mono", "JetBrains Mono", ui-monospace, monospace',
};

function sanitizeExternalUrl(raw: string): string | null {
  const trimmed = String(raw || "").trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (/^[a-z0-9.-]+\.[a-z]{2,}(\/.*)?$/i.test(trimmed)) return `https://${trimmed}`;
  return null;
}

export function ResumePreviewSheet({
  resume,
  compactThumbnail = false,
  id,
}: ResumePreviewSheetProps) {
  const tpl = useMemo(
    () =>
      RESUME_TEMPLATES.find((t) => t.id === resume.style?.templateId) ||
      RESUME_TEMPLATES[0],
    [resume.style?.templateId]
  );

  const style = resume.style;
  const accent = style?.accentColor || tpl.defaultAccent || "#1D4ED8";
  const fontStack = FONT_STACK_MAP[style?.fontFamily || tpl.defaultFont] || FONT_STACK_MAP.helvetica;
  const baseFontPt = style?.onePageMode
    ? Math.max(8.5, (style?.fontSizePt || 10.5) * 0.92)
    : style?.fontSizePt || 10.5;
  const lineSpacing = style?.onePageMode
    ? Math.max(1.16, (style?.lineSpacing || 1.35) * 0.92)
    : style?.lineSpacing || 1.35;
  const paddingPx = Math.round((style?.marginIn || 0.6) * (compactThumbnail ? 28 : 54));

  const p = resume.personal;
  const contactItems = [
    p.email,
    p.phone,
    p.location,
    p.linkedin,
    p.github,
    p.portfolio,
    p.otherLink,
  ]
    .map((v) => String(v || "").trim())
    .filter(Boolean);

  const order: ResumeSectionKey[] =
    resume.sectionOrder && resume.sectionOrder.length > 0
      ? resume.sectionOrder
      : ["summary", "experience", "projects", "skills", "education", "certifications", "additional"];

  const renderSectionHeader = (title: string) => {
    const hs = style?.headingStyle || tpl.defaultHeadingStyle;
    if (hs === "left-bar") {
      return (
        <div
          className="flex items-center gap-2 mt-3.5 mb-1.5"
          style={{ borderLeft: `3px solid ${accent}`, paddingLeft: "8px" }}
        >
          <h2
            className="font-bold tracking-[0.06em] uppercase"
            style={{ color: accent, fontSize: `${baseFontPt + 0.5}pt` }}
          >
            {title}
          </h2>
        </div>
      );
    }
    if (hs === "minimal") {
      return (
        <h2
          className="font-bold tracking-[0.06em] uppercase mt-3.5 mb-1.5"
          style={{ color: accent, fontSize: `${baseFontPt + 0.5}pt` }}
        >
          {title}
        </h2>
      );
    }
    return (
      <div
        className="mt-3.5 mb-1.5 pb-0.5"
        style={{
          borderBottom:
            hs === "caps-clean" ? `1.25px solid ${accent}` : "1px solid #CBD5E1",
        }}
      >
        <h2
          className="font-bold tracking-[0.06em] uppercase"
          style={{ color: accent, fontSize: `${baseFontPt + 0.5}pt` }}
        >
          {title}
        </h2>
      </div>
    );
  };

  const renderSection = (key: ResumeSectionKey) => {
    if (key === "summary" && resume.summary?.trim()) {
      return (
        <section key="summary">
          {renderSectionHeader("Professional Summary")}
          <p className="text-slate-800 whitespace-pre-line">{resume.summary.trim()}</p>
        </section>
      );
    }

    if (key === "experience" && resume.experience?.length > 0) {
      return (
        <section key="experience">
          {renderSectionHeader("Work Experience")}
          <div className="space-y-2.5">
            {resume.experience.map((exp) => {
              const bullets = exp.bullets?.length
                ? exp.bullets
                : [exp.responsibilities, exp.achievements].filter(Boolean);
              return (
                <div key={exp.id}>
                  <div className="flex items-baseline justify-between gap-2">
                    <div className="font-semibold text-slate-900">
                      <span>{exp.jobTitle || "Role"}</span>
                      {exp.company && (
                        <span className="font-normal text-slate-700"> — {exp.company}</span>
                      )}
                    </div>
                    {exp.duration && (
                      <span className="text-slate-600 text-[0.9em] shrink-0 tabular-nums">
                        {exp.duration}
                      </span>
                    )}
                  </div>
                  {exp.location && (
                    <div className="text-slate-500 italic text-[0.9em]">{exp.location}</div>
                  )}
                  {bullets.length > 0 && (
                    <ul className="mt-1 space-y-0.5 list-disc pl-4 text-slate-800">
                      {bullets.map((b, i) => (
                        <li key={i}>{b}</li>
                      ))}
                    </ul>
                  )}
                  {exp.technologies?.trim() && (
                    <p className="mt-0.5 text-[0.9em] text-slate-600 italic">
                      Technologies: {exp.technologies}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      );
    }

    if (key === "projects" && resume.projects?.length > 0) {
      return (
        <section key="projects">
          {renderSectionHeader("Projects")}
          <div className="space-y-2.5">
            {resume.projects.map((proj) => {
              const bullets = proj.bullets?.length
                ? proj.bullets
                : [proj.description, proj.contribution, proj.functionalities].filter(Boolean);
              const gh = sanitizeExternalUrl(proj.githubUrl);
              const live = sanitizeExternalUrl(proj.liveUrl);
              return (
                <div key={proj.id}>
                  <div className="flex items-baseline justify-between gap-2">
                    <div className="font-semibold text-slate-900 flex flex-wrap items-baseline gap-2">
                      <span>{proj.name || "Project"}</span>
                      {!compactThumbnail && gh && (
                        <a
                          href={gh}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-normal text-[0.85em] underline"
                          style={{ color: accent }}
                        >
                          GitHub
                        </a>
                      )}
                      {!compactThumbnail && live && (
                        <a
                          href={live}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-normal text-[0.85em] underline"
                          style={{ color: accent }}
                        >
                          Live Demo
                        </a>
                      )}
                    </div>
                    {proj.duration && (
                      <span className="text-slate-600 text-[0.9em] shrink-0 tabular-nums">
                        {proj.duration}
                      </span>
                    )}
                  </div>
                  {bullets.length > 0 && (
                    <ul className="mt-1 space-y-0.5 list-disc pl-4 text-slate-800">
                      {bullets.map((b, i) => (
                        <li key={i}>{b}</li>
                      ))}
                    </ul>
                  )}
                  {proj.technologies?.trim() && (
                    <p className="mt-0.5 text-[0.9em] text-slate-600 italic">
                      Stack: {proj.technologies}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      );
    }

    if (key === "skills" && resume.skills) {
      const rows: Array<[string, string[]]> = [
        ["Languages", resume.skills.languages || []],
        ["Frameworks", resume.skills.frameworks || []],
        ["Databases", resume.skills.databases || []],
        ["Cloud", resume.skills.cloud || []],
        ["Developer Tools", resume.skills.tools || []],
        ["Core CS Concepts", resume.skills.csConcepts || []],
        ["Other", resume.skills.other || []],
      ].filter(([, arr]) => arr.length > 0) as Array<[string, string[]]>;
      if (rows.length === 0) return null;
      return (
        <section key="skills">
          {renderSectionHeader("Technical Skills")}
          <div className="space-y-0.5 text-slate-800">
            {rows.map(([label, arr]) => (
              <p key={label}>
                <span className="font-semibold text-slate-900">{label}: </span>
                <span>{arr.join(", ")}</span>
              </p>
            ))}
          </div>
        </section>
      );
    }

    if (key === "education" && resume.education?.length > 0) {
      return (
        <section key="education">
          {renderSectionHeader("Education")}
          <div className="space-y-2">
            {resume.education.map((ed) => {
              const years = [ed.startYear, ed.graduationYear].filter(Boolean).join(" – ");
              return (
                <div key={ed.id}>
                  <div className="flex items-baseline justify-between gap-2">
                    <div className="font-semibold text-slate-900">
                      {ed.institution || "Institution"}
                    </div>
                    {years && (
                      <span className="text-slate-600 text-[0.9em] shrink-0 tabular-nums">
                        {years}
                      </span>
                    )}
                  </div>
                  <div className="text-slate-700 italic text-[0.94em]">
                    {ed.degree || "Degree"}
                    {ed.branch ? ` in ${ed.branch}` : ""}
                    {ed.grade ? ` · ${ed.grade}` : ""}
                  </div>
                  {ed.coursework?.trim() && (
                    <p className="text-slate-700 text-[0.92em] mt-0.5">
                      <span className="font-medium text-slate-900">Coursework:</span> {ed.coursework}
                    </p>
                  )}
                  {ed.achievements?.trim() && (
                    <p className="text-slate-700 text-[0.92em] mt-0.5">
                      <span className="font-medium text-slate-900">Honors:</span> {ed.achievements}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      );
    }

    if (key === "certifications" && resume.certifications?.length > 0) {
      return (
        <section key="certifications">
          {renderSectionHeader("Certifications & Achievements")}
          <ul className="space-y-0.5 list-disc pl-4 text-slate-800">
            {resume.certifications.map((cert) => (
              <li key={cert.id}>
                <span className="font-medium text-slate-900">{cert.title}</span>
                {cert.issuer ? ` — ${cert.issuer}` : ""}
                {cert.date ? ` (${cert.date})` : ""}
                {cert.details ? `: ${cert.details}` : ""}
              </li>
            ))}
          </ul>
        </section>
      );
    }

    if (key === "additional" && resume.additionalSections?.length > 0) {
      return (
        <div key="additional">
          {resume.additionalSections.map((sec) => {
            if (!sec.items?.length) return null;
            return (
              <section key={sec.id}>
                {renderSectionHeader(sec.title || sec.kind)}
                <div className="space-y-2">
                  {sec.items.map((item) => (
                    <div key={item.id}>
                      {(item.heading || item.subheading) && (
                        <div className="flex items-baseline justify-between gap-2">
                          <div className="font-semibold text-slate-900">
                            {item.heading}
                            {item.subheading && (
                              <span className="font-normal text-slate-700">
                                {item.heading ? ` — ${item.subheading}` : item.subheading}
                              </span>
                            )}
                          </div>
                          {item.date && (
                            <span className="text-slate-600 text-[0.9em] shrink-0 tabular-nums">
                              {item.date}
                            </span>
                          )}
                        </div>
                      )}
                      {item.bullets?.length > 0 && (
                        <ul className="mt-0.5 space-y-0.5 list-disc pl-4 text-slate-800">
                          {item.bullets.map((b, i) => (
                            <li key={i}>{b}</li>
                          ))}
                        </ul>
                      )}
                    </div>
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      );
    }

    return null;
  };

  const isModernBand = tpl.layout === "modern-header";
  const isExecutiveCentered = tpl.layout === "executive-serif";

  return (
    <article
      id={id}
      className={`bg-white text-slate-900 border border-slate-200/90 shadow-sm mx-auto ${
        compactThumbnail ? "pointer-events-none select-none overflow-hidden" : "w-full max-w-[816px]"
      }`}
      style={{
        fontFamily: fontStack,
        fontSize: compactThumbnail ? "6.2pt" : `${baseFontPt}pt`,
        lineHeight: lineSpacing,
        padding: `${paddingPx}px`,
        minHeight: compactThumbnail ? "230px" : "980px",
      }}
    >
      {/* Candidate Header */}
      <header
        className={`pb-3 mb-2 ${isExecutiveCentered ? "text-center" : "text-left"} ${
          isModernBand ? "p-3.5 rounded-md mb-3" : ""
        }`}
        style={
          isModernBand
            ? { backgroundColor: `${accent}0D`, border: `1px solid ${accent}33` }
            : { borderBottom: `1.5px solid ${accent}` }
        }
      >
        <h1
          className="font-bold tracking-tight"
          style={{
            color: isModernBand ? accent : "#0F172A",
            fontSize: compactThumbnail ? "10pt" : `${Math.min(22, baseFontPt * 1.95)}pt`,
            lineHeight: 1.15,
          }}
        >
          {p.fullName?.trim() || "Your Full Name"}
        </h1>
        {p.headline?.trim() && (
          <p
            className="mt-0.5 font-medium"
            style={{ color: accent, fontSize: compactThumbnail ? "6.6pt" : `${baseFontPt + 0.6}pt` }}
          >
            {p.headline}
          </p>
        )}
        {contactItems.length > 0 && (
          <div
            className={`mt-1.5 flex flex-wrap gap-x-2 gap-y-0.5 text-slate-600 ${
              isExecutiveCentered ? "justify-center" : "justify-start"
            }`}
            style={{ fontSize: compactThumbnail ? "5.6pt" : `${Math.max(8, baseFontPt - 1)}pt` }}
          >
            {contactItems.map((item, idx) => (
              <span key={idx} className="inline-flex items-center gap-2">
                {idx > 0 && <span className="text-slate-400">·</span>}
                <span>{item}</span>
              </span>
            ))}
          </div>
        )}
      </header>

      {/* Ordered Resume Sections */}
      <div>{order.map((sectionKey) => renderSection(sectionKey))}</div>

      {!resume.summary &&
        resume.experience.length === 0 &&
        resume.projects.length === 0 &&
        resume.education.length === 0 && (
          <div className="py-12 text-center text-slate-400 text-xs">
            Fill in your details in the Builder or Editor to see your live ATS-formatted resume render here.
          </div>
        )}
    </article>
  );
}
