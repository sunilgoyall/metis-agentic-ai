import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  Brain,
  Calculator,
  Check,
  CheckCircle2,
  Circle,
  Copy,
  Download,
  Globe,
  ListChecks,
  Loader2,
  Play,
  Plus,
  Search,
  Square,
  ThumbsUp,
  Trash2,
  Wand2,
  Workflow,
} from "lucide-react";
import { useRef, useState } from "react";
import {
  downloadDataUrl,
  formatTimeAgo,
  runMetisAgent,
  teachMetisFeedback,
} from "../lib/api";
import type {
  AgentRunRecord,
  MemoryCategory,
  MemoryItem,
  StudioTab,
  TextModelId,
} from "../types/metis";
import { MarkdownRenderer } from "./MarkdownRenderer";

interface AgentStudioProps {
  memories: MemoryItem[];
  onAddMemory: (
    category: MemoryCategory,
    content: string,
    source: MemoryItem["source"]
  ) => void;
  onReinforceMemory: (id: string) => void;
  onDeleteMemory: (id: string) => void;
  onClearMemories: () => void;
  onJumpToStudio: (tab: StudioTab, prefillPrompt?: string) => void;
}

const MISSION_PRESETS = [
  {
    title: "Financial & Growth Scenario Model",
    goal: "Model a 3-year SaaS ARR projection starting from $420,000 ARR growing at 18% quarterly with 3.5% quarterly churn, verify every year's ending ARR and net growth multiple using calculations, and recommend 3 pricing levers.",
  },
  {
    title: "Live Competitive Strategy Brief",
    goal: "Research current open-source vs proprietary multimodal AI studio trends, plan a structured comparison matrix, and write an executive positioning strategy with concrete next steps.",
  },
  {
    title: "Multimodal Launch Campaign",
    goal: "Design a cohesive product launch campaign for a minimalist mechanical desk clock called 'Solstice'. Produce a strategic launch brief AND prepare ready-to-run Studio Handoffs for a hero editorial photograph, a 10-second cinema teaser, and an ambient audio score.",
  },
  {
    title: "Architecture & Reliability Audit",
    goal: "Plan and architect a resilient multi-region webhook delivery pipeline with idempotency, dead-letter queues, and exponential backoff. Calculate daily storage requirements for 2.4M events/day at 4.5 KB average payload over 30 days.",
  },
];

const CATEGORY_LABELS: Record<MemoryCategory, string> = {
  preference: "Preference",
  playbook: "Playbook",
  fact: "Fact",
  reflection: "Reflection",
};

export function AgentStudio({
  memories,
  onAddMemory,
  onReinforceMemory,
  onDeleteMemory,
  onClearMemories,
  onJumpToStudio,
}: AgentStudioProps) {
  const [view, setView] = useState<"runs" | "memory">("runs");
  const [goal, setGoal] = useState("");
  const [model, setModel] = useState<TextModelId>("gemini-3.1-flash-lite");
  const [useSearch, setUseSearch] = useState(false);
  const [autoLearn, setAutoLearn] = useState(true);

  const [runs, setRuns] = useState<AgentRunRecord[]>([]);
  const [activeRunId, setActiveRunId] = useState<string | null>(null);
  const [isRunning, setIsRunning] = useState(false);
  const [copiedDeliverable, setCopiedDeliverable] = useState(false);

  // Feedback / Teach Metis state
  const [feedbackInput, setFeedbackInput] = useState("");
  const [isTeaching, setIsTeaching] = useState(false);
  const [teachConfirmation, setTeachConfirmation] = useState<string | null>(
    null
  );

  // Memory Vault state
  const [memoryFilter, setMemoryFilter] = useState<"all" | MemoryCategory>(
    "all"
  );
  const [memoryQuery, setMemoryQuery] = useState("");
  const [newMemCategory, setNewMemCategory] =
    useState<MemoryCategory>("playbook");
  const [newMemContent, setNewMemContent] = useState("");

  const abortRef = useRef<AbortController | null>(null);

  const activeRun =
    runs.find((r) => r.id === activeRunId) || runs[0] || null;

  const updateRun = (
    runId: string,
    updater: (prev: AgentRunRecord) => AgentRunRecord
  ) => {
    setRuns((prev) => prev.map((r) => (r.id === runId ? updater(r) : r)));
  };

  const handleLaunchRun = async (overrideGoal?: string) => {
    const targetGoal = (overrideGoal ?? goal).trim();
    if (!targetGoal || isRunning) return;

    const runId = crypto.randomUUID();
    const initialRun: AgentRunRecord = {
      id: runId,
      goal: targetGoal,
      status: "running",
      createdAt: Date.now(),
      plan: [],
      steps: [],
      finalOutput: "",
      sources: [],
      handoffs: [],
      learnedMemories: [],
    };

    setRuns((prev) => [initialRun, ...prev]);
    setActiveRunId(runId);
    setTeachConfirmation(null);
    setFeedbackInput("");
    if (overrideGoal) setGoal(overrideGoal);
    setIsRunning(true);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      await runMetisAgent(
        {
          goal: targetGoal,
          memories,
          model,
          useSearch,
          autoLearn,
        },
        {
          onPlan: (tasks) => {
            updateRun(runId, (r) => ({ ...r, plan: tasks }));
          },
          onStep: (step) => {
            updateRun(runId, (r) => ({ ...r, steps: [...r.steps, step] }));
          },
          onMemorySaved: (mem) => {
            onAddMemory(mem.category, mem.content, mem.source);
          },
          onHandoff: (handoff) => {
            updateRun(runId, (r) => ({
              ...r,
              handoffs: [...r.handoffs, handoff],
            }));
          },
          onGrounding: (sources) => {
            updateRun(runId, (r) => ({ ...r, sources }));
          },
          onFinal: (text) => {
            updateRun(runId, (r) => ({
              ...r,
              finalOutput: text,
              plan: r.plan.map((t) => ({ ...t, status: "done" })),
            }));
          },
          onReflection: (reflectionSummary, learnedMemories) => {
            updateRun(runId, (r) => ({
              ...r,
              reflectionSummary,
              learnedMemories,
            }));
            for (const item of learnedMemories) {
              onAddMemory(item.category, item.content, "auto-learned");
            }
          },
          onDone: () => {
            updateRun(runId, (r) =>
              r.status === "error" ? r : { ...r, status: "completed" }
            );
            setIsRunning(false);
            abortRef.current = null;
          },
          onError: (err) => {
            updateRun(runId, (r) => ({
              ...r,
              status: "error",
              error: err.message,
            }));
            setIsRunning(false);
            abortRef.current = null;
          },
        },
        controller.signal
      );
    } catch (err) {
      if ((err as Error).name !== "AbortError") {
        updateRun(runId, (r) => ({
          ...r,
          status: "error",
          error: err instanceof Error ? err.message : "Agent execution stopped.",
        }));
      } else {
        updateRun(runId, (r) => ({ ...r, status: "completed" }));
      }
      setIsRunning(false);
      abortRef.current = null;
    }
  };

  const handleStopRun = () => {
    abortRef.current?.abort();
    setIsRunning(false);
  };

  const handleSubmitFeedback = async () => {
    if (!activeRun || !feedbackInput.trim() || isTeaching) return;
    setIsTeaching(true);
    setTeachConfirmation(null);
    try {
      const res = await teachMetisFeedback({
        goalOrPrompt: activeRun.goal,
        assistantOutput: activeRun.finalOutput,
        userFeedback: feedbackInput.trim(),
        existingMemories: memories,
      });
      for (const mem of res.memories) {
        onAddMemory(mem.category, mem.content, "user-taught");
      }
      setTeachConfirmation(res.acknowledgment);
      setFeedbackInput("");
    } catch (err) {
      setTeachConfirmation(
        err instanceof Error ? err.message : "Unable to save feedback."
      );
    } finally {
      setIsTeaching(false);
    }
  };

  const handleAddManualMemory = () => {
    if (!newMemContent.trim()) return;
    onAddMemory(newMemCategory, newMemContent.trim(), "user-taught");
    setNewMemContent("");
  };

  const filteredMemories = memories.filter((m) => {
    if (memoryFilter !== "all" && m.category !== memoryFilter) return false;
    if (
      memoryQuery.trim() &&
      !m.content.toLowerCase().includes(memoryQuery.trim().toLowerCase())
    ) {
      return false;
    }
    return true;
  });

  return (
    <div className="h-full overflow-y-auto px-4 sm:px-8 py-6">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Header & Segmented Sub-View Switch */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-4 border-b border-neutral-200 dark:border-white/10">
          <div>
            <h2 className="font-editorial text-2xl font-semibold text-neutral-900 dark:text-white">
              Autonomous Agent
            </h2>
            <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
              Multi-step planning, live tool execution, self-reflection, and
              persistent memory across sessions
            </p>
          </div>

          <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-neutral-200/70 dark:bg-white/[0.05] self-start">
            <button
              type="button"
              onClick={() => setView("runs")}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                view === "runs"
                  ? "bg-white dark:bg-[#1D222B] text-neutral-900 dark:text-white shadow-xs"
                  : "text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white"
              }`}
            >
              <Workflow className="w-3.5 h-3.5" />
              <span>Autonomous Runs</span>
            </button>
            <button
              type="button"
              onClick={() => setView("memory")}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                view === "memory"
                  ? "bg-white dark:bg-[#1D222B] text-neutral-900 dark:text-white shadow-xs"
                  : "text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white"
              }`}
            >
              <Brain className="w-3.5 h-3.5" />
              <span>Memory Vault</span>
              <span className="font-mono text-[11px] opacity-70 tabular-nums">
                {memories.length}
              </span>
            </button>
          </div>
        </div>

        {/* VIEW 1: AUTONOMOUS RUNS */}
        {view === "runs" && (
          <div className="grid grid-cols-1 lg:grid-cols-[380px_1fr] gap-6 items-start">
            {/* Left Mission Control */}
            <section className="space-y-4">
              <div className="rounded-xl border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#13161B] p-5 space-y-4">
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                    Mission Objective
                  </label>
                  <textarea
                    rows={4}
                    value={goal}
                    onChange={(e) => setGoal(e.target.value)}
                    placeholder="Assign a multi-step research, calculation, architecture, or multimodal campaign goal..."
                    className="w-full rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#0E1116] p-3 text-sm text-neutral-900 dark:text-white placeholder:text-neutral-400 focus:outline-none focus:border-[#E5A93B]"
                  />
                </div>

                <div className="space-y-1.5 text-xs">
                  <label className="block font-medium text-neutral-600 dark:text-neutral-400">
                    Reasoning Engine
                  </label>
                  <select
                    value={model}
                    onChange={(e) => setModel(e.target.value as TextModelId)}
                    className="w-full rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#0E1116] px-2.5 py-2 text-neutral-900 dark:text-white focus:outline-none focus:border-[#E5A93B]"
                  >
                    <option value="gemini-4-hydrogen">
                      Metis Core — Balanced Agent
                    </option>
                    <option value="gemini-3.1-flash-lite">
                      Metis Swift — Rapid Loops
                    </option>
                  </select>
                </div>

                <div className="flex flex-col gap-2.5 text-xs text-neutral-700 dark:text-neutral-300 pt-1">
                  <label className="flex items-center justify-between cursor-pointer">
                    <span className="inline-flex items-center gap-2">
                      <Globe className="w-3.5 h-3.5 text-neutral-500" />
                      <span>Live Web Search Grounding</span>
                    </span>
                    <input
                      type="checkbox"
                      checked={useSearch}
                      onChange={(e) => setUseSearch(e.target.checked)}
                      className="accent-[#E5A93B]"
                    />
                  </label>

                  <label className="flex items-center justify-between cursor-pointer">
                    <span className="inline-flex items-center gap-2">
                      <Brain className="w-3.5 h-3.5 text-neutral-500" />
                      <span>Auto-Reflect & Consolidate Memory</span>
                    </span>
                    <input
                      type="checkbox"
                      checked={autoLearn}
                      onChange={(e) => setAutoLearn(e.target.checked)}
                      className="accent-[#E5A93B]"
                    />
                  </label>
                </div>

                <p className="text-[11px] text-neutral-500 dark:text-neutral-400 tabular-nums">
                  Active context · {memories.length} learned{" "}
                  {memories.length === 1 ? "memory" : "memories"} · 5 executable
                  tools
                </p>

                {isRunning ? (
                  <button
                    type="button"
                    onClick={handleStopRun}
                    className="w-full py-2.5 px-4 rounded-lg bg-neutral-900 dark:bg-white text-white dark:text-neutral-950 text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Square className="w-3.5 h-3.5 fill-current" />
                    <span>Stop Execution</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleLaunchRun()}
                    disabled={!goal.trim()}
                    className="w-full py-2.5 px-4 rounded-lg bg-[#D97706] dark:bg-[#E5A93B] text-white dark:text-[#101216] text-sm font-semibold hover:opacity-90 disabled:opacity-40 transition-opacity inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    <span>Run Autonomous Agent</span>
                  </button>
                )}

                <div className="pt-3 border-t border-neutral-200 dark:border-white/10 space-y-2">
                  <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
                    Multi-step mission templates
                  </p>
                  <div className="space-y-1.5">
                    {MISSION_PRESETS.map((preset) => (
                      <button
                        key={preset.title}
                        type="button"
                        disabled={isRunning}
                        onClick={() => handleLaunchRun(preset.goal)}
                        className="w-full text-left px-3 py-2.5 rounded-lg border border-neutral-200/70 dark:border-white/8 hover:border-amber-600/40 dark:hover:border-[#E5A93B]/40 transition-colors cursor-pointer disabled:opacity-50"
                      >
                        <p className="text-xs font-semibold text-neutral-800 dark:text-neutral-200">
                          {preset.title}
                        </p>
                        <p className="text-[11px] text-neutral-500 dark:text-neutral-400 line-clamp-2 mt-0.5">
                          {preset.goal}
                        </p>
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {runs.length > 1 && (
                <div className="rounded-xl border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#13161B] p-4 space-y-2">
                  <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400 tabular-nums">
                    Session Runs ({runs.length})
                  </p>
                  <div className="space-y-1">
                    {runs.map((r) => (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => setActiveRunId(r.id)}
                        className={`w-full text-left px-3 py-2 rounded-lg text-xs transition-colors cursor-pointer ${
                          r.id === activeRun?.id
                            ? "bg-neutral-100 dark:bg-white/10 text-neutral-900 dark:text-white font-medium"
                            : "text-neutral-600 dark:text-neutral-400 hover:bg-neutral-50 dark:hover:bg-white/[0.04]"
                        }`}
                      >
                        <p className="truncate">{r.goal}</p>
                        <p className="text-[11px] text-neutral-500 tabular-nums mt-0.5">
                          {r.steps.length} tool actions ·{" "}
                          {formatTimeAgo(r.createdAt)}
                        </p>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </section>

            {/* Right Live Execution & Deliverable Viewport */}
            <section className="space-y-5 min-w-0">
              {!activeRun ? (
                <div className="rounded-xl border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#13161B] p-10 text-center space-y-4">
                  <Workflow className="w-8 h-8 mx-auto text-amber-700 dark:text-[#E5A93B]" />
                  <div className="space-y-1.5 max-w-md mx-auto">
                    <h3 className="font-editorial text-xl font-medium text-neutral-900 dark:text-white">
                      Plan, execute, reflect, and retain knowledge
                    </h3>
                    <p className="text-xs text-neutral-500 dark:text-neutral-400 leading-relaxed">
                      Assign any complex objective. Metis decomposes it into
                      subtasks, recalls relevant memories, runs live searches
                      and verified math calculations, prepares studio handoffs,
                      and distills durable lessons into its Memory Vault.
                    </p>
                  </div>
                </div>
              ) : (
                <>
                  {/* Execution Plan & Live Proof of Work */}
                  <div className="rounded-xl border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#13161B] overflow-hidden">
                    <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-neutral-200 dark:border-white/10">
                      <div className="flex items-center gap-2 text-xs text-neutral-600 dark:text-neutral-300 min-w-0">
                        {activeRun.status === "running" ? (
                          <Loader2 className="w-4 h-4 animate-spin text-[#E5A93B] shrink-0" />
                        ) : (
                          <ListChecks className="w-4 h-4 text-amber-700 dark:text-[#E5A93B] shrink-0" />
                        )}
                        <span className="font-semibold text-neutral-900 dark:text-white">
                          Execution Trace
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums text-neutral-500">
                          {activeRun.steps.length}{" "}
                          {activeRun.steps.length === 1 ? "action" : "actions"}
                        </span>
                      </div>
                      <span className="text-xs text-neutral-500 capitalize">
                        {activeRun.status}
                      </span>
                    </div>

                    <div className="p-5 space-y-5">
                      {/* Subtask Plan Checklist */}
                      {activeRun.plan.length > 0 && (
                        <div className="space-y-2">
                          <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
                            Task Checklist
                          </p>
                          <div className="space-y-1.5">
                            {activeRun.plan.map((task) => (
                              <div
                                key={task.id}
                                className="flex items-center gap-2.5 text-xs text-neutral-800 dark:text-neutral-200"
                              >
                                {task.status === "done" ? (
                                  <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                                ) : task.status === "in_progress" ? (
                                  <Loader2 className="w-4 h-4 animate-spin text-[#E5A93B] shrink-0" />
                                ) : (
                                  <Circle className="w-4 h-4 text-neutral-400 shrink-0" />
                                )}
                                <span
                                  className={
                                    task.status === "done"
                                      ? "line-through opacity-70"
                                      : ""
                                  }
                                >
                                  {task.title}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Tool Call Trace */}
                      {activeRun.steps.length > 0 ? (
                        <div className="space-y-2.5">
                          <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
                            Tool & Reasoning Log
                          </p>
                          <div className="space-y-2">
                            {activeRun.steps.map((step) => (
                              <div
                                key={step.id}
                                className="rounded-lg border border-neutral-200/80 dark:border-white/8 bg-neutral-50/70 dark:bg-[#0E1116] p-3 text-xs space-y-1"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="inline-flex items-center gap-1.5 font-medium text-neutral-900 dark:text-white">
                                    {step.toolName === "run_calculation" ? (
                                      <Calculator className="w-3.5 h-3.5 text-amber-700 dark:text-[#E5A93B]" />
                                    ) : step.kind === "memory" ? (
                                      <Brain className="w-3.5 h-3.5 text-amber-700 dark:text-[#E5A93B]" />
                                    ) : (
                                      <Wand2 className="w-3.5 h-3.5 text-amber-700 dark:text-[#E5A93B]" />
                                    )}
                                    <span>{step.title}</span>
                                  </span>
                                  {step.toolName && (
                                    <span className="font-mono text-[11px] text-neutral-500">
                                      {step.toolName}
                                    </span>
                                  )}
                                </div>
                                {step.detail && (
                                  <p className="text-neutral-600 dark:text-neutral-400 font-mono text-[11px] break-all">
                                    {step.detail}
                                  </p>
                                )}
                                {step.result && (
                                  <p className="text-neutral-800 dark:text-neutral-200 font-mono text-[11px] pt-1 border-t border-neutral-200/60 dark:border-white/6 whitespace-pre-wrap">
                                    Result: {step.result}
                                  </p>
                                )}
                              </div>
                            ))}
                          </div>
                        </div>
                      ) : activeRun.status === "running" ? (
                        <div className="py-4 inline-flex items-center gap-2 text-xs text-neutral-500">
                          <Loader2 className="w-4 h-4 animate-spin text-[#E5A93B]" />
                          <span>
                            Formulating plan, inspecting memories, and selecting
                            tools...
                          </span>
                        </div>
                      ) : null}

                      {activeRun.error && (
                        <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-3.5 flex items-start gap-2.5 text-xs text-red-700 dark:text-red-300">
                          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                          <p>{activeRun.error}</p>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Multimodal Studio Handoffs */}
                  {activeRun.handoffs.length > 0 && (
                    <div className="rounded-xl border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#13161B] p-5 space-y-3">
                      <p className="text-xs font-semibold text-neutral-900 dark:text-white">
                        Prepared Studio Handoffs
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {activeRun.handoffs.map((h, idx) => (
                          <div
                            key={`${h.studio}-${idx}`}
                            className="rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#0E1116] p-3.5 flex flex-col justify-between gap-3"
                          >
                            <div className="space-y-1">
                              <p className="text-[11px] text-neutral-500 capitalize">
                                {h.studio} Studio Brief
                              </p>
                              <p className="text-sm font-semibold text-neutral-900 dark:text-white">
                                {h.title}
                              </p>
                              <p className="text-xs text-neutral-600 dark:text-neutral-400 line-clamp-3">
                                {h.prompt}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                onJumpToStudio(h.studio, h.prompt)
                              }
                              className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700 dark:text-[#E5A93B] hover:underline self-start cursor-pointer"
                            >
                              <span>Open in {h.studio} Studio</span>
                              <ArrowRight className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Final Deliverable */}
                  {activeRun.finalOutput && (
                    <div className="rounded-xl border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#13161B] overflow-hidden">
                      <div className="flex items-center justify-between px-5 py-3.5 border-b border-neutral-200 dark:border-white/10">
                        <span className="text-xs font-semibold text-neutral-900 dark:text-white">
                          Agent Deliverable
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={async () => {
                              await navigator.clipboard
                                .writeText(activeRun.finalOutput)
                                .catch(() => {});
                              setCopiedDeliverable(true);
                              setTimeout(
                                () => setCopiedDeliverable(false),
                                1600
                              );
                            }}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-white/10 cursor-pointer"
                          >
                            {copiedDeliverable ? (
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
                            onClick={() => {
                              const blob = new Blob([activeRun.finalOutput], {
                                type: "text/markdown",
                              });
                              const url = URL.createObjectURL(blob);
                              downloadDataUrl(
                                url,
                                `metis-agent-${activeRun.id.slice(0, 6)}.md`
                              );
                              setTimeout(() => URL.revokeObjectURL(url), 1000);
                            }}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-neutral-900 dark:bg-white text-white dark:text-neutral-950 cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>Export MD</span>
                          </button>
                        </div>
                      </div>

                      <div className="p-6 space-y-5">
                        <MarkdownRenderer content={activeRun.finalOutput} />

                        {activeRun.sources.length > 0 && (
                          <div className="pt-4 border-t border-neutral-200 dark:border-white/10 space-y-1.5">
                            <p className="text-xs font-medium text-neutral-500">
                              Verified Web Sources
                            </p>
                            <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs">
                              {activeRun.sources.map((src, i) => (
                                <a
                                  key={src.uri}
                                  href={src.uri}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 text-amber-700 dark:text-[#E5A93B] hover:underline max-w-[300px] truncate"
                                >
                                  <span className="font-mono text-[11px] opacity-70 tabular-nums">
                                    [{i + 1}]
                                  </span>
                                  <span className="truncate">{src.title}</span>
                                </a>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Self-Reflection & Interactive Feedback Teaching */}
                  {activeRun.status === "completed" && activeRun.finalOutput && (
                    <div className="rounded-xl border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#13161B] p-5 space-y-4">
                      <div className="flex items-center gap-2">
                        <Brain className="w-4 h-4 text-amber-700 dark:text-[#E5A93B]" />
                        <h3 className="text-sm font-semibold text-neutral-900 dark:text-white">
                          Self-Learning & Feedback Loop
                        </h3>
                      </div>

                      {activeRun.reflectionSummary && (
                        <p className="text-xs text-neutral-600 dark:text-neutral-300 leading-relaxed">
                          {activeRun.reflectionSummary}
                        </p>
                      )}

                      {activeRun.learnedMemories.length > 0 && (
                        <div className="space-y-1.5">
                          <p className="text-[11px] font-medium text-neutral-500">
                            Automatically consolidated into Memory Vault
                          </p>
                          <div className="space-y-1.5">
                            {activeRun.learnedMemories.map((m, idx) => (
                              <div
                                key={idx}
                                className="text-xs text-neutral-800 dark:text-neutral-200 px-3 py-2 rounded-lg bg-neutral-100/80 dark:bg-white/[0.04]"
                              >
                                <span className="font-medium text-amber-700 dark:text-[#E5A93B] capitalize">
                                  {m.category}
                                </span>
                                <span className="mx-1.5 text-neutral-400">·</span>
                                <span>{m.content}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      <div className="pt-3 border-t border-neutral-200 dark:border-white/10 space-y-2.5">
                        <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                          Teach or correct Metis for all future runs
                        </label>
                        <div className="flex gap-2">
                          <input
                            type="text"
                            value={feedbackInput}
                            onChange={(e) => setFeedbackInput(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") handleSubmitFeedback();
                            }}
                            placeholder="e.g. Always keep executive summaries under 5 bullets and include risk tables..."
                            className="flex-1 rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#0E1116] px-3 py-2 text-xs text-neutral-900 dark:text-white focus:outline-none focus:border-[#E5A93B]"
                          />
                          <button
                            type="button"
                            onClick={handleSubmitFeedback}
                            disabled={isTeaching || !feedbackInput.trim()}
                            className="px-4 py-2 rounded-lg bg-neutral-900 dark:bg-white text-white dark:text-neutral-950 text-xs font-semibold hover:opacity-90 disabled:opacity-40 whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-1.5"
                          >
                            {isTeaching ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <BookOpen className="w-3.5 h-3.5" />
                            )}
                            <span>Teach Rule</span>
                          </button>
                        </div>
                        {teachConfirmation && (
                          <p className="text-xs text-emerald-600 dark:text-emerald-400">
                            {teachConfirmation}
                          </p>
                        )}
                      </div>
                    </div>
                  )}
                </>
              )}
            </section>
          </div>
        )}

        {/* VIEW 2: PERSISTENT MEMORY VAULT */}
        {view === "memory" && (
          <div className="grid grid-cols-1 lg:grid-cols-[360px_1fr] gap-6 items-start">
            {/* Manual Teach Form */}
            <section className="rounded-xl border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#13161B] p-5 space-y-4">
              <div>
                <h3 className="text-sm font-semibold text-neutral-900 dark:text-white">
                  Teach Metis Directly
                </h3>
                <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
                  Saved memories shape every future Dialogue and Autonomous Run
                </p>
              </div>

              <div className="space-y-1.5 text-xs">
                <label className="block font-medium text-neutral-700 dark:text-neutral-300">
                  Memory Category
                </label>
                <select
                  value={newMemCategory}
                  onChange={(e) =>
                    setNewMemCategory(e.target.value as MemoryCategory)
                  }
                  className="w-full rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#0E1116] px-3 py-2 text-neutral-900 dark:text-white focus:outline-none focus:border-[#E5A93B]"
                >
                  <option value="playbook">Procedural Playbook</option>
                  <option value="preference">User Preference</option>
                  <option value="fact">Verified Fact / Context</option>
                  <option value="reflection">Self-Reflection</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                  Rule, Fact, or Preference
                </label>
                <textarea
                  rows={4}
                  value={newMemContent}
                  onChange={(e) => setNewMemContent(e.target.value)}
                  placeholder="e.g. Prefer TypeScript examples using clean functional composition without unnecessary third-party libraries."
                  className="w-full rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#0E1116] p-3 text-xs leading-relaxed text-neutral-900 dark:text-white focus:outline-none focus:border-[#E5A93B]"
                />
              </div>

              <button
                type="button"
                onClick={handleAddManualMemory}
                disabled={!newMemContent.trim()}
                className="w-full py-2.5 px-4 rounded-lg bg-[#D97706] dark:bg-[#E5A93B] text-white dark:text-[#101216] text-xs font-semibold hover:opacity-90 disabled:opacity-40 inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Commit to Memory Vault</span>
              </button>

              {memories.length > 0 && (
                <div className="pt-3 border-t border-neutral-200 dark:border-white/10">
                  <button
                    type="button"
                    onClick={onClearMemories}
                    className="text-xs text-neutral-500 hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                  >
                    Clear all stored memories
                  </button>
                </div>
              )}
            </section>

            {/* Stored Memories List */}
            <section className="rounded-xl border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#13161B] overflow-hidden">
              <div className="p-4 border-b border-neutral-200 dark:border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-neutral-100 dark:bg-white/[0.05] overflow-x-auto">
                  {(
                    [
                      "all",
                      "playbook",
                      "preference",
                      "fact",
                      "reflection",
                    ] as const
                  ).map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setMemoryFilter(cat)}
                      className={`px-2.5 py-1 rounded-md text-xs font-medium capitalize whitespace-nowrap shrink-0 cursor-pointer ${
                        memoryFilter === cat
                          ? "bg-white dark:bg-[#1D222B] text-neutral-900 dark:text-white shadow-xs"
                          : "text-neutral-600 dark:text-neutral-400"
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>

                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={memoryQuery}
                    onChange={(e) => setMemoryQuery(e.target.value)}
                    placeholder="Filter memories..."
                    className="pl-8 pr-3 py-1.5 rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#0E1116] text-xs text-neutral-900 dark:text-white focus:outline-none focus:border-[#E5A93B] w-full sm:w-48"
                  />
                </div>
              </div>

              <div className="divide-y divide-neutral-200/70 dark:divide-white/8">
                {filteredMemories.length === 0 ? (
                  <div className="py-16 px-6 text-center space-y-2 text-xs text-neutral-500 dark:text-neutral-400">
                    <Brain className="w-7 h-7 mx-auto opacity-45" />
                    <p className="font-medium text-neutral-700 dark:text-neutral-300">
                      No learned memories yet
                    </p>
                    <p className="max-w-sm mx-auto">
                      Run an autonomous agent goal with Auto-Reflect enabled,
                      give feedback on a response, or teach a rule on the left.
                    </p>
                  </div>
                ) : (
                  filteredMemories.map((mem) => (
                    <div
                      key={mem.id}
                      className="p-4 flex items-start justify-between gap-4 hover:bg-neutral-50/70 dark:hover:bg-white/[0.02] transition-colors"
                    >
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex items-center gap-2 text-[11px] text-neutral-500 dark:text-neutral-400">
                          <span className="font-semibold text-amber-700 dark:text-[#E5A93B]">
                            {CATEGORY_LABELS[mem.category]}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>
                            {mem.source === "user-taught"
                              ? "Taught by you"
                              : mem.source === "agent-tool"
                                ? "Agent tool"
                                : "Self-reflected"}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">
                            Reinforced {mem.reinforcements}×
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">
                            {formatTimeAgo(mem.updatedAt)}
                          </span>
                        </div>
                        <p className="text-sm text-neutral-800 dark:text-neutral-200 leading-relaxed">
                          {mem.content}
                        </p>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => onReinforceMemory(mem.id)}
                          title="Reinforce memory priority"
                          className="p-1.5 rounded-lg text-neutral-400 hover:text-amber-700 dark:hover:text-[#E5A93B] hover:bg-neutral-100 dark:hover:bg-white/10 transition-colors cursor-pointer"
                        >
                          <ThumbsUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteMemory(mem.id)}
                          title="Forget memory"
                          className="p-1.5 rounded-lg text-neutral-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-500/10 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </section>
          </div>
        )}
      </div>
    </div>
  );
}
