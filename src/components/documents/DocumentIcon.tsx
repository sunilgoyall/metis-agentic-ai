import DOMPurify from "dompurify";
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Edit3,
  FileSpreadsheet,
  FileText,
  Loader2,
  Presentation,
  RefreshCw,
  Share2,
  Trash2,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";
import {
  fetchDocumentPreview,
  renderPdfPagesToImages,
  triggerDocumentDownload,
} from "../../lib/documentApi";
import type {
  DocumentItem,
  DocumentPreviewPayload,
  PresentationSlide,
} from "../../types/documents";

/** Custom SVG Icon: Document with AI sparkle (used in main left sidebar & Document Studio header). */
export function DocumentSparkleIcon({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M14 2.5H6.5A2.5 2.5 0 0 0 4 5v14a2.5 2.5 0 0 0 2.5 2.5h9.5A2.5 2.5 0 0 0 18.5 19v-7" />
      <path d="M13.5 2.5V7a1.5 1.5 0 0 0 1.5 1.5h3.5" />
      <path d="M7.5 12.5h5.5" />
      <path d="M7.5 16h7" />
      <path
        d="M19 3l.7 1.9L21.6 5.6l-1.9.7L19 8.2l-.7-1.9-1.9-.7 1.9-.7L19 3z"
        fill="currentColor"
        stroke="none"
      />
    </svg>
  );
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatDocDate(ts: number): string {
  try {
    return new Date(ts).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  } catch {
    return "";
  }
}

export function FormatIcon({
  format,
  className = "w-4 h-4",
}: {
  format: string;
  className?: string;
}) {
  const f = format.toLowerCase();
  if (f === "pptx" || f === "odp") {
    return <Presentation className={`${className} text-cyan-600 dark:text-cyan-400`} />;
  }
  if (f === "xlsx" || f === "csv" || f === "ods") {
    return <FileSpreadsheet className={`${className} text-emerald-600 dark:text-emerald-400`} />;
  }
  return <FileText className={`${className} text-[#1D4ED8] dark:text-sky-400`} />;
}

interface DocumentPreviewModalProps {
  doc: DocumentItem | null;
  onClose: () => void;
  onEdit?: (doc: DocumentItem) => void;
  onRegenerate?: (doc: DocumentItem) => void;
  onDelete?: (doc: DocumentItem) => void;
}

export function DocumentPreviewModal({
  doc,
  onClose,
  onEdit,
  onRegenerate,
  onDelete,
}: DocumentPreviewModalProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<DocumentPreviewPayload | null>(null);
  const [pdfPages, setPdfPages] = useState<Array<{ pageNumber: number; dataUrl: string }>>([]);
  const [pdfTotal, setPdfTotal] = useState(0);
  const [activeSlideIdx, setActiveSlideIdx] = useState(0);
  const [activeSheetIdx, setActiveSheetIdx] = useState(0);
  const [shareNote, setShareNote] = useState<string | null>(null);

  useEffect(() => {
    if (!doc) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    setPreview(null);
    setPdfPages([]);
    setPdfTotal(0);
    setActiveSlideIdx(0);
    setActiveSheetIdx(0);
    setShareNote(null);

    (async () => {
      try {
        const data = await fetchDocumentPreview(doc.id);
        if (cancelled) return;
        setPreview(data);

        if (data.previewKind === "pdf" && data.rawPdfUrl) {
          try {
            const rendered = await renderPdfPagesToImages(data.rawPdfUrl, {
              maxPages: 12,
              scale: 1.35,
            });
            if (!cancelled) {
              setPdfPages(rendered.images);
              setPdfTotal(rendered.pageCount);
            }
          } catch {
            // Fallback to extracted text already in data.text
          }
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Failed to load preview.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [doc?.id]);

  if (!doc) return null;

  const handleShare = async () => {
    const shareUrl = `${window.location.origin}${doc.downloadUrl}`;
    try {
      if (navigator.share) {
        await navigator.share({
          title: doc.name,
          text: doc.summary || `Shared from Metis Document Studio`,
          url: shareUrl,
        });
        setShareNote("Shared successfully.");
      } else {
        await navigator.clipboard.writeText(shareUrl);
        setShareNote("Download link copied to clipboard.");
      }
    } catch {
      try {
        await navigator.clipboard.writeText(shareUrl);
        setShareNote("Download link copied to clipboard.");
      } catch {
        setShareNote("Use the Download button to share this file.");
      }
    }
  };

  const slides = preview?.deckSpec?.slides || [];
  const rawSlides = preview?.slides || [];
  const activeSlide = slides[activeSlideIdx] as PresentationSlide | undefined;
  const activeSheet = preview?.sheets?.[activeSheetIdx];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 backdrop-blur-xs p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={`Preview ${doc.name}`}
    >
      <div className="w-full max-w-5xl max-h-[90vh] flex flex-col rounded-xl bg-white dark:bg-[#0E1422] border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="shrink-0 px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-[#1D4ED8]/10 dark:bg-[#1D4ED8]/20 flex items-center justify-center shrink-0">
              <FormatIcon format={doc.format} className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-semibold text-slate-900 dark:text-white truncate">
                {doc.name}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                {doc.format.toUpperCase()} · {formatFileSize(doc.sizeBytes)} · Updated{" "}
                {formatDocDate(doc.updatedAt)}
                {pdfTotal > 0 ? ` · ${pdfTotal} page${pdfTotal > 1 ? "s" : ""}` : ""}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => triggerDocumentDownload(doc)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download {doc.format.toUpperCase()}</span>
            </button>
            {onEdit && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onEdit(doc);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>Edit</span>
              </button>
            )}
            {onRegenerate && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onRegenerate(doc);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Regenerate</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleShare}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Share2 className="w-3.5 h-3.5" />
              <span>Share</span>
            </button>
            {onDelete && (
              <button
                type="button"
                onClick={() => {
                  onDelete(doc);
                  onClose();
                }}
                aria-label="Delete document"
                className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close preview"
              className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {shareNote && (
          <div className="px-5 py-2 bg-cyan-50 dark:bg-cyan-950/40 text-cyan-800 dark:text-cyan-200 text-xs border-b border-cyan-200/70 dark:border-cyan-900/50">
            {shareNote}
          </div>
        )}

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto bg-slate-50 dark:bg-[#090D16] p-4 sm:p-6">
          {loading && (
            <div className="py-20 flex flex-col items-center justify-center gap-3 text-slate-500 dark:text-slate-400">
              <Loader2 className="w-7 h-7 animate-spin text-[#1D4ED8] dark:text-cyan-400" />
              <p className="text-sm">Rendering document preview…</p>
            </div>
          )}

          {error && (
            <div className="p-4 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 text-sm text-red-700 dark:text-red-300">
              {error}
            </div>
          )}

          {!loading && !error && preview && (
            <>
              {/* PDF Rendered Pages Preview */}
              {preview.previewKind === "pdf" && pdfPages.length > 0 && (
                <div className="space-y-5 max-w-3xl mx-auto">
                  {pdfPages.map((pg) => (
                    <div
                      key={pg.pageNumber}
                      className="bg-white rounded-lg border border-slate-200 dark:border-slate-700 overflow-hidden shadow-sm"
                    >
                      <div className="px-3 py-1.5 border-b border-slate-100 text-[11px] font-mono text-slate-500 flex justify-between">
                        <span>Page {pg.pageNumber}</span>
                        <span>of {pdfTotal}</span>
                      </div>
                      <img
                        src={pg.dataUrl}
                        alt={`Page ${pg.pageNumber} of ${doc.name}`}
                        className="w-full h-auto block"
                      />
                    </div>
                  ))}
                  {pdfTotal > pdfPages.length && (
                    <p className="text-center text-xs text-slate-500">
                      Showing first {pdfPages.length} of {pdfTotal} pages. Download the PDF to view all pages.
                    </p>
                  )}
                </div>
              )}

              {/* Interactive Presentation Slides Preview */}
              {preview.previewKind === "slides" && (slides.length > 0 || rawSlides.length > 0) && (
                <div className="max-w-4xl mx-auto space-y-4">
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-xs font-mono text-slate-600 dark:text-slate-400 tabular-nums">
                      Slide {activeSlideIdx + 1} of {slides.length || rawSlides.length}
                    </p>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={activeSlideIdx === 0}
                        onClick={() => setActiveSlideIdx((i) => Math.max(0, i - 1))}
                        className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40 hover:bg-white dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        disabled={activeSlideIdx >= (slides.length || rawSlides.length) - 1}
                        onClick={() =>
                          setActiveSlideIdx((i) =>
                            Math.min((slides.length || rawSlides.length) - 1, i + 1)
                          )
                        }
                        className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40 hover:bg-white dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {activeSlide ? (
                    <div
                      className={`aspect-video rounded-xl border p-6 sm:p-10 flex flex-col justify-between overflow-y-auto ${
                        activeSlide.layout === "title" || activeSlide.layout === "conclusion"
                          ? "bg-[#0F2557] text-white border-[#1D4ED8]/40"
                          : "bg-white dark:bg-[#111827] text-slate-900 dark:text-slate-100 border-slate-200 dark:border-slate-700"
                      }`}
                    >
                      <div>
                        <p className="text-xs font-mono text-cyan-500 mb-2">
                          Slide {activeSlide.slideNumber} · {activeSlide.layout.replace("_", " ")}
                        </p>
                        <h4 className="text-xl sm:text-2xl font-bold mb-2">
                          {activeSlide.title}
                        </h4>
                        {activeSlide.subtitle && (
                          <p className="text-sm opacity-80 mb-4">{activeSlide.subtitle}</p>
                        )}
                        {activeSlide.diagramSteps && activeSlide.diagramSteps.length > 0 && (
                          <div className="flex flex-wrap items-center gap-2 my-4">
                            {activeSlide.diagramSteps.map((step, i) => (
                              <div key={i} className="flex items-center gap-2">
                                <span className="px-3 py-2 rounded-lg bg-[#1D4ED8]/10 dark:bg-cyan-500/15 border border-[#1D4ED8]/30 text-xs font-semibold">
                                  {i + 1}. {step}
                                </span>
                                {i < activeSlide.diagramSteps!.length - 1 && (
                                  <span className="text-cyan-500 font-bold">→</span>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                        {activeSlide.table && activeSlide.table.headers?.length > 0 && (
                          <div className="overflow-x-auto my-3">
                            <table className="w-full text-xs border-collapse">
                              <thead>
                                <tr className="bg-[#1D4ED8] text-white">
                                  {activeSlide.table.headers.map((h, i) => (
                                    <th key={i} className="text-left px-3 py-2 border border-slate-300/40">
                                      {h}
                                    </th>
                                  ))}
                                </tr>
                              </thead>
                              <tbody>
                                {activeSlide.table.rows.map((r, ri) => (
                                  <tr key={ri} className="border-b border-slate-200 dark:border-slate-700">
                                    {r.map((c, ci) => (
                                      <td key={ci} className="px-3 py-1.5">
                                        {c}
                                      </td>
                                    ))}
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}
                        {activeSlide.bullets && activeSlide.bullets.length > 0 && (
                          <ul className="space-y-2 mt-3 text-sm list-disc pl-5">
                            {activeSlide.bullets.map((b, i) => (
                              <li key={i}>{b}</li>
                            ))}
                          </ul>
                        )}
                      </div>
                      {activeSlide.speakerNotes && (
                        <div className="mt-5 pt-3 border-t border-slate-400/20 text-xs opacity-75">
                          <span className="font-semibold">Speaker Notes: </span>
                          {activeSlide.speakerNotes}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="aspect-video rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827] p-8 overflow-y-auto">
                      <h4 className="text-xl font-bold text-[#1D4ED8] dark:text-cyan-400 mb-3">
                        {(rawSlides[activeSlideIdx] as { title?: string })?.title}
                      </h4>
                      <pre className="whitespace-pre-wrap text-sm font-sans text-slate-700 dark:text-slate-200">
                        {(rawSlides[activeSlideIdx] as { text?: string })?.text}
                      </pre>
                    </div>
                  )}
                </div>
              )}

              {/* Spreadsheet Table Preview */}
              {preview.previewKind === "sheet" && preview.sheets && preview.sheets.length > 0 && (
                <div className="space-y-3">
                  {preview.sheets.length > 1 && (
                    <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                      {preview.sheets.map((sh, idx) => (
                        <button
                          key={sh.name}
                          type="button"
                          onClick={() => setActiveSheetIdx(idx)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap cursor-pointer ${
                            activeSheetIdx === idx
                              ? "bg-[#1D4ED8] text-white"
                              : "bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700"
                          }`}
                        >
                          {sh.name}
                        </button>
                      ))}
                    </div>
                  )}
                  {activeSheet && (
                    <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827]">
                      <table className="w-full text-xs font-mono tabular-nums border-collapse">
                        <thead>
                          <tr className="bg-[#1D4ED8] text-white">
                            {(activeSheet.rows[0] || []).map((cell, ci) => (
                              <th
                                key={ci}
                                className="px-3 py-2 text-left font-semibold whitespace-nowrap border-r border-white/15 last:border-r-0"
                              >
                                {cell}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {activeSheet.rows.slice(1, 80).map((row, ri) => (
                            <tr
                              key={ri}
                              className="border-t border-slate-200 dark:border-slate-800 even:bg-slate-50/70 dark:even:bg-slate-900/40"
                            >
                              {row.map((cell, ci) => (
                                <td
                                  key={ci}
                                  className="px-3 py-2 text-slate-700 dark:text-slate-200 whitespace-nowrap border-r border-slate-100 dark:border-slate-800 last:border-r-0"
                                >
                                  {cell}
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              {/* Sanitized HTML / DOCX Preview */}
              {preview.previewKind === "html" && preview.html && (
                <div
                  className="max-w-3xl mx-auto bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-700 rounded-xl p-6 sm:p-10 prose prose-sm dark:prose-invert max-w-none"
                  dangerouslySetInnerHTML={{
                    __html: DOMPurify.sanitize(preview.html, {
                      USE_PROFILES: { html: true },
                    }),
                  }}
                />
              )}

              {/* Plain Text / Markdown / JSON / XML / PDF Text Fallback Preview */}
              {(preview.previewKind === "text" ||
                (preview.previewKind === "pdf" && pdfPages.length === 0) ||
                (preview.previewKind === "html" && !preview.html)) && (
                <div className="max-w-3xl mx-auto bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-700 rounded-xl p-5 sm:p-7">
                  <pre className="whitespace-pre-wrap text-xs sm:text-sm font-mono text-slate-800 dark:text-slate-200 leading-relaxed overflow-x-auto">
                    {preview.text || "Preview content unavailable. Download the file to view it."}
                  </pre>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
