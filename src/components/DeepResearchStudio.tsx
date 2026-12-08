import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  Check,
  Code2,
  Copy,
  Download,
  ExternalLink,
  Globe,
  Loader2,
  Play,
  RefreshCw,
  Search,
  Send,
  Sparkles,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
  downloadDataUrl,
  streamFollowUpDeepResearch,
  pollDeepResearch,
  startDeepResearch,
  type DeepResearchProgressStep,
  type DeepResearchStatusResponse,
} from "../lib/api";
import type { GroundingSource } from "../types/metis";
import { MarkdownRenderer } from "./MarkdownRenderer";

type ToolScope = "all" | "google_search" | "url_context" | "code_execution";

const STARTER_TOPICS = [
  "Compare solid-state vs sodium-ion EV battery roadmaps across major automakers through 2028, with a comparison table.",
  "Analyze global grid-scale energy storage economics and key supply chain bottlenecks.",
  "Evaluate current open-weight multimodal AI architectures and benchmark trade-offs for edge devices.",
];

export function DeepResearchStudio() {
  const [topic, setTopic] = useState("");
  const [collaborativePlanning, setCollaborativePlanning] = useState(false);
  const [includeCharts, setIncludeCharts] = useState(true);
  const [toolScope, setToolScope] = useState<ToolScope>("all");

  const [interactionId, setInteractionId] = useState<string | null>(null);
  const [phase, setPhase] = useState<
    "idle" | "planning" | "plan_ready" | "researching" | "completed" | "error"
  >("idle");
  const [planFeedback, setPlanFeedback] = useState("");
  const [elapsedSec, setElapsedSec] = useState(0);

  const [report, setReport] = useState("");
  const [images, setImages] = useState<
    Array<{ dataUrl: string; mimeType: string }>
  >([]);
  const [steps, setSteps] = useState<DeepResearchProgressStep[]>([]);
  const [sources, setSources] = useState<GroundingSource[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const [followUpText, setFollowUpText] = useState("");
  const [isFollowingUp, setIsFollowingUp] = useState(false);
  const [followUps, setFollowUps] = useState<
    Array<{ question: string; answer: string }>
  >([]);

  const pollTimerRef = useRef<number | null>(null);
  const clockTimerRef = useRef<number | null>(null);

  const stopTimers = () => {
    if (pollTimerRef.current !== null) {
      window.clearTimeout(pollTimerRef.current);
      pollTimerRef.current = null;
    }
    if (clockTimerRef.current !== null) {
      window.clearInterval(clockTimerRef.current);
      clockTimerRef.current = null;
    }
  };

  useEffect(() => {
    return () => stopTimers();
  }, []);

  const applyPollResult = (
    data: DeepResearchStatusResponse,
    targetPhase: "planning" | "researching"
  ) => {
    setSteps(data.steps || []);
    setSources(data.sources || []);
    if (data.fullOutput) setReport(data.fullOutput);
    if (data.images?.length) setImages(data.images);

    if (data.status === "completed") {
      stopTimers();
      setPhase(targetPhase === "planning" ? "plan_ready" : "completed");
      return true;
    }
    if (data.status === "failed" || data.error) {
      stopTimers();
      setError(data.error || "Deep Research failed.");
      setPhase("error");
      return true;
    }
    return false;
  };

  const beginPolling = (
    activeId: string,
    targetPhase: "planning" | "researching"
  ) => {
    stopTimers();
    const startedAt = Date.now();
    setElapsedSec(0);
    clockTimerRef.current = window.setInterval(() => {
      setElapsedSec(Math.floor((Date.now() - startedAt) / 1000));
    }, 1000);

    const tick = async () => {
      try {
        const statusData = await pollDeepResearch(activeId);
        const done = applyPollResult(statusData, targetPhase);
        if (!done) {
          pollTimerRef.current = window.setTimeout(tick, 4500);
        }
      } catch (err) {
        stopTimers();
        setError(
          err instanceof Error
            ? err.message
            : "Lost connection while polling research."
        );
        setPhase("error");
      }
    };

    pollTimerRef.current = window.setTimeout(tick, 2500);
  };

  const launchResearch = async (opts: {
    prompt: string;
    isPlanning: boolean;
    prevId?: string;
  }) => {
    stopTimers();
    setError(null);
    if (!opts.prevId) {
      setReport("");
      setImages([]);
      setSteps([]);
      setSources([]);
      setFollowUps([]);
    }
    const nextPhase = opts.isPlanning ? "planning" : "researching";
    setPhase(nextPhase);

    try {
      const started = await startDeepResearch({
        prompt: opts.prompt,
        collaborativePlanning: opts.isPlanning,
        includeCharts,
        toolScope,
        previousInteractionId: opts.prevId,
        previousOutput: opts.prevId ? report || undefined : undefined,
      });
      setInteractionId(started.interactionId);
      if (
        started.status === "completed" ||
        started.status === "failed" ||
        typeof started.fullOutput === "string"
      ) {
        const done = applyPollResult(
          {
            id: started.interactionId,
            status: started.status,
            fullOutput: started.fullOutput || "",
            images: started.images || [],
            steps: started.steps || [],
            sources: started.sources || [],
            error: started.error,
          },
          nextPhase
        );
        if (!done) {
          beginPolling(started.interactionId, nextPhase);
        }
      } else {
        beginPolling(started.interactionId, nextPhase);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to launch Deep Research."
      );
      setPhase("error");
    }
  };

  const handleStart = () => {
    if (!topic.trim()) return;
    launchResearch({
      prompt: topic.trim(),
      isPlanning: collaborativePlanning,
    });
  };

  const handleRefinePlan = () => {
    if (!interactionId || !planFeedback.trim()) return;
    const feedback = planFeedback.trim();
    setPlanFeedback("");
    launchResearch({
      prompt: feedback,
      isPlanning: true,
      prevId: interactionId,
    });
  };

  const handleApprovePlan = () => {
    if (!interactionId) return;
    launchResearch({
      prompt: "Plan approved. Execute the complete research report now.",
      isPlanning: false,
      prevId: interactionId,
    });
  };

  const handleFollowUp = async () => {
    if (!interactionId || !followUpText.trim() || isFollowingUp) return;
    const q = followUpText.trim();
    setFollowUpText("");
    setIsFollowingUp(true);
    setError(null);
    setFollowUps((prev) => [...prev, { question: q, answer: "" }]);
    try {
      const data = await streamFollowUpDeepResearch(
        {
          prompt: q,
          previousInteractionId: interactionId,
          previousOutput: report || undefined,
        },
        {
          onChunk: (delta) => {
            setFollowUps((prev) => {
              if (prev.length === 0) return prev;
              const next = [...prev];
              const last = next[next.length - 1];
              next[next.length - 1] = {
                ...last,
                answer: last.answer + delta,
              };
              return next;
            });
          },
        }
      );
      setInteractionId(data.interactionId);
      setFollowUps((prev) => {
        if (prev.length === 0) return prev;
        const next = [...prev];
        next[next.length - 1] = { question: q, answer: data.answer };
        return next;
      });
    } catch (err) {
      setFollowUps((prev) => prev.slice(0, -1));
      setError(
        err instanceof Error ? err.message : "Follow-up request failed."
      );
    } finally {
      setIsFollowingUp(false);
    }
  };

  const handleExport = () => {
    if (!report) return;
    const blob = new Blob([report], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    downloadDataUrl(
      url,
      `metis-deep-research-${Date.now().toString().slice(-5)}.md`
    );
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const isRunning = phase === "planning" || phase === "researching";

  return (
    <div className="h-full overflow-y-auto px-4 sm:px-8 py-6">
      <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-[400px_1fr] gap-6 items-start">
        {/* Left Research Controls + Live Progress Rail */}
        <section className="rounded-xl border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#13161B] p-5 space-y-5">
          <div>
            <h2 className="font-editorial text-xl font-semibold text-neutral-900 dark:text-white">
              Deep Research
            </h2>
            <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
              Autonomous multi-step web research with{" "}
              <span className="font-mono">deep-research-preview-04-2026</span>
            </p>
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300">
              Research Objective
            </label>
            <textarea
              rows={4}
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              disabled={isRunning}
              placeholder="Ask a complex question requiring multi-source web synthesis, comparative tables, and cited findings..."
              className="w-full rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#0E1116] p-3 text-xs text-neutral-900 dark:text-white focus:outline-none focus:border-[#E5A93B] disabled:opacity-60"
            />
            <div className="space-y-1">
              {STARTER_TOPICS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  disabled={isRunning}
                  onClick={() => setTopic(prompt)}
                  className="w-full text-left text-[11px] px-2.5 py-1.5 rounded-md border border-neutral-200/80 dark:border-white/8 text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white hover:border-amber-600/40 dark:hover:border-[#E5A93B]/40 transition-colors cursor-pointer line-clamp-2"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>

          {/* Options */}
          <div className="space-y-2.5 text-xs">
            <label className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#0E1116] cursor-pointer">
              <span className="font-medium text-neutral-800 dark:text-neutral-200">
                Collaborative Planning
              </span>
              <input
                type="checkbox"
                checked={collaborativePlanning}
                onChange={(e) => setCollaborativePlanning(e.target.checked)}
                disabled={isRunning}
                className="accent-[#E5A93B]"
              />
            </label>

            <label className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#0E1116] cursor-pointer">
              <span className="font-medium text-neutral-800 dark:text-neutral-200">
                Auto Charts & Visuals
              </span>
              <input
                type="checkbox"
                checked={includeCharts}
                onChange={(e) => setIncludeCharts(e.target.checked)}
                disabled={isRunning}
                className="accent-[#E5A93B]"
              />
            </label>

            <div className="space-y-1">
              <label className="block font-medium text-neutral-700 dark:text-neutral-300">
                Tool Scope
              </label>
              <select
                value={toolScope}
                onChange={(e) => setToolScope(e.target.value as ToolScope)}
                disabled={isRunning}
                className="w-full rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#0E1116] px-3 py-2 text-neutral-900 dark:text-white focus:outline-none focus:border-[#E5A93B]"
              >
                <option value="all">
                  All Tools (Search + URL Context + Code)
                </option>
                <option value="google_search">Google Search Only</option>
                <option value="url_context">URL Context Only</option>
                <option value="code_execution">Code Execution Only</option>
              </select>
            </div>
          </div>

          {error && (
            <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 flex items-start gap-2.5 text-xs text-red-700 dark:text-red-300">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <p className="leading-relaxed">{error}</p>
            </div>
          )}

          <button
            type="button"
            onClick={handleStart}
            disabled={isRunning || !topic.trim()}
            className="w-full py-2.5 px-4 rounded-lg bg-[#D97706] dark:bg-[#E5A93B] text-white dark:text-[#101216] text-sm font-semibold hover:opacity-90 disabled:opacity-40 transition-opacity inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            {isRunning ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>
                  {phase === "planning" ? "Drafting Plan" : "Researching"} (
                  {elapsedSec}s)
                </span>
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                <span>
                  {collaborativePlanning
                    ? "Generate Research Plan"
                    : "Run Deep Research"}
                </span>
              </>
            )}
          </button>

          {/* Live Proof of Work Progress Timeline */}
          {(steps.length > 0 || isRunning) && (
            <div className="pt-4 border-t border-neutral-200 dark:border-white/10 space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-neutral-800 dark:text-neutral-200">
                  Live Research Progress
                </span>
                <span className="font-mono text-[11px] text-neutral-500 tabular-nums">
                  {steps.length} step{steps.length === 1 ? "" : "s"}
                </span>
              </div>
              <div className="max-h-64 overflow-y-auto space-y-2 pr-1">
                {steps.map((step) => (
                  <div
                    key={step.id}
                    className="rounded-lg border border-neutral-200/80 dark:border-white/8 bg-neutral-50 dark:bg-[#0D1014] p-2.5 text-xs space-y-1"
                  >
                    <div className="flex items-center gap-1.5 font-medium text-neutral-800 dark:text-neutral-200">
                      {step.type === "search" || step.type === "search_result" ? (
                        <Search className="w-3.5 h-3.5 text-amber-700 dark:text-[#E5A93B] shrink-0" />
                      ) : step.type === "url" ? (
                        <Globe className="w-3.5 h-3.5 text-amber-700 dark:text-[#E5A93B] shrink-0" />
                      ) : step.type === "code" || step.type === "code_result" ? (
                        <Code2 className="w-3.5 h-3.5 text-amber-700 dark:text-[#E5A93B] shrink-0" />
                      ) : (
                        <BookOpen className="w-3.5 h-3.5 text-neutral-500 shrink-0" />
                      )}
                      <span>{step.label}</span>
                    </div>
                    {step.detail && (
                      <p className="text-[11px] text-neutral-500 dark:text-neutral-400 leading-relaxed line-clamp-3">
                        {step.detail}
                      </p>
                    )}
                  </div>
                ))}
                {isRunning && (
                  <div className="flex items-center gap-2 px-2.5 py-2 text-[11px] text-neutral-500">
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[#E5A93B]" />
                    <span>Synthesizing live sources…</span>
                  </div>
                )}
              </div>
            </div>
          )}
        </section>

        {/* Right Research Report + Citations Pane */}
        <section className="rounded-xl border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#13161B] min-h-[580px] flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 border-b border-neutral-200 dark:border-white/10">
            <div className="text-xs text-neutral-500 dark:text-neutral-400">
              <span className="font-medium text-neutral-800 dark:text-neutral-200">
                {phase === "plan_ready"
                  ? "Proposed Research Plan"
                  : "Research Dossier"}
              </span>
              {sources.length > 0 && (
                <>
                  <span className="mx-1.5" aria-hidden="true">
                    ·
                  </span>
                  <span className="tabular-nums">
                    {sources.length} cited source
                    {sources.length === 1 ? "" : "s"}
                  </span>
                </>
              )}
            </div>

            {report && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={async () => {
                    await navigator.clipboard.writeText(report).catch(() => {});
                    setCopied(true);
                    setTimeout(() => setCopied(false), 1600);
                  }}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-white/10 cursor-pointer"
                >
                  {copied ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-500" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleExport}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-neutral-900 dark:bg-white text-white dark:text-neutral-950 hover:opacity-90 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export MD</span>
                </button>
              </div>
            )}
          </div>

          <div className="p-6 flex-1 space-y-6">
            {/* Collaborative Plan Approval Bar */}
            {phase === "plan_ready" && (
              <div className="rounded-xl border border-amber-600/30 dark:border-[#E5A93B]/35 bg-amber-500/5 dark:bg-[#E5A93B]/10 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-neutral-900 dark:text-white">
                    Review the plan below — refine it or approve to launch full research.
                  </p>
                  <button
                    type="button"
                    onClick={handleApprovePlan}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#D97706] dark:bg-[#E5A93B] text-white dark:text-[#101216] text-xs font-semibold hover:opacity-90 cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>Approve & Execute</span>
                  </button>
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={planFeedback}
                    onChange={(e) => setPlanFeedback(e.target.value)}
                    placeholder="Request changes to scope, depth, or sections..."
                    className="flex-1 rounded-lg border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#13161B] px-3 py-1.5 text-xs text-neutral-900 dark:text-white focus:outline-none focus:border-[#E5A93B]"
                  />
                  <button
                    type="button"
                    onClick={handleRefinePlan}
                    disabled={!planFeedback.trim()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-300 dark:border-white/15 text-xs font-medium text-neutral-800 dark:text-neutral-200 disabled:opacity-40 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Refine Plan</span>
                  </button>
                </div>
              </div>
            )}

            {isRunning && !report ? (
              <div className="py-24 text-center space-y-3">
                <Loader2 className="w-7 h-7 animate-spin text-[#E5A93B] mx-auto" />
                <p className="text-sm font-medium text-neutral-800 dark:text-neutral-200">
                  {phase === "planning"
                    ? "Structuring research plan…"
                    : "Conducting autonomous web research…"}
                </p>
                <p className="text-xs text-neutral-500 tabular-nums">
                  Elapsed {elapsedSec}s · Live steps appear in the left panel
                </p>
              </div>
            ) : report ? (
              <>
                <MarkdownRenderer content={report} />

                {images.length > 0 && (
                  <div className="space-y-3 pt-4 border-t border-neutral-200 dark:border-white/10">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-neutral-500">
                      Generated Visuals & Charts
                    </h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {images.map((img, idx) => (
                        <img
                          key={idx}
                          src={img.dataUrl}
                          alt={`Research visualization ${idx + 1}`}
                          className="w-full rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#0D1014]"
                        />
                      ))}
                    </div>
                  </div>
                )}

                {sources.length > 0 && (
                  <div className="space-y-2.5 pt-4 border-t border-neutral-200 dark:border-white/10">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-neutral-500">
                      Cited Sources ({sources.length})
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {sources.map((src) => (
                        <a
                          key={src.uri}
                          href={src.uri}
                          target="_blank"
                          rel="noreferrer"
                          className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#0D1014] hover:border-amber-600/40 dark:hover:border-[#E5A93B]/40 text-xs transition-colors"
                        >
                          <span className="truncate font-medium text-neutral-800 dark:text-neutral-200">
                            {src.title}
                          </span>
                          <ExternalLink className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
                        </a>
                      ))}
                    </div>
                  </div>
                )}

                {/* Follow-Up Q&A */}
                {phase === "completed" && interactionId && (
                  <div className="pt-4 border-t border-neutral-200 dark:border-white/10 space-y-3">
                    {followUps.map((item, idx) => (
                      <div
                        key={idx}
                        className="rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#0D1014] p-4 space-y-2"
                      >
                        <p className="text-xs font-semibold text-amber-800 dark:text-[#E5A93B] flex items-center gap-1.5">
                          <ArrowRight className="w-3.5 h-3.5" />
                          <span>{item.question}</span>
                        </p>
                        <MarkdownRenderer content={item.answer} />
                      </div>
                    ))}

                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={followUpText}
                        onChange={(e) => setFollowUpText(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") handleFollowUp();
                        }}
                        placeholder="Ask a follow-up question grounded in this research dossier..."
                        className="flex-1 rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#0E1116] px-3 py-2 text-xs text-neutral-900 dark:text-white focus:outline-none focus:border-[#E5A93B]"
                      />
                      <button
                        type="button"
                        onClick={handleFollowUp}
                        disabled={isFollowingUp || !followUpText.trim()}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-neutral-900 dark:bg-white text-white dark:text-neutral-950 text-xs font-semibold disabled:opacity-40 cursor-pointer"
                      >
                        {isFollowingUp ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Send className="w-3.5 h-3.5" />
                        )}
                        <span>Ask</span>
                      </button>
                    </div>
                  </div>
                )}
              </>
            ) : (
              <div className="py-24 max-w-md mx-auto text-center space-y-2.5">
                <Sparkles className="w-8 h-8 mx-auto text-neutral-400 dark:text-neutral-600" />
                <p className="font-editorial text-xl text-neutral-800 dark:text-neutral-200">
                  Launch autonomous web research
                </p>
                <p className="text-xs text-neutral-500 dark:text-neutral-400 leading-relaxed">
                  Enter a research brief to run multi-step searches, inspect live
                  reasoning progress, generate charts, and produce a cited
                  executive dossier.
                </p>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
