import {
  AlertCircle,
  ArrowUp,
  Brain,
  Check,
  Copy,
  Download,
  FileText,
  Globe,
  Link2,
  Loader2,
  Mic,
  Paperclip,
  Radio,
  RefreshCw,
  SlidersHorizontal,
  Square,
  Volume2,
  X,
} from "lucide-react";
import { useEffect, useRef, useState, type ChangeEvent, type KeyboardEvent } from "react";
import {
  fileToBase64,
  formatBytes,
  streamMetisChat,
  streamSpeechTts,
  teachMetisFeedback,
  transcribeAudio,
} from "../lib/api";
import {
  CURATED_STUDIO_VISUALS,
  type ChatMessage,
  type ChatSession,
  type GeneratedAsset,
  type MediaAttachment,
  type MemoryCategory,
  type MemoryItem,
  type StudioTab,
  type TextModelId,
  type ThinkingDepth,
} from "../types/metis";
import { ChatExportModal } from "./documents/ChatExportModal";
import { LiveVoiceStudio } from "./LiveVoiceStudio";
import { MarkdownRenderer } from "./MarkdownRenderer";
import { MetisMark } from "./MetisMark";

interface DialogueStudioProps {
  session: ChatSession;
  memories: MemoryItem[];
  onUpdateSession: (updater: (prev: ChatSession) => ChatSession) => void;
  onAddMemory: (
    category: MemoryCategory,
    content: string,
    source: MemoryItem["source"]
  ) => void;
  onJumpToStudio: (tab: StudioTab, prefillPrompt?: string) => void;
  onSaveAsset: (asset: GeneratedAsset) => void;
}

const MODEL_OPTIONS: Array<{ id: TextModelId; label: string; note: string }> = [
  { id: "gemini-4-hydrogen", label: "Metis Core", note: "Balanced multimodal" },
  { id: "gemini-3.1-flash-lite", label: "Metis Swift", note: "Fastest responses" },
];

const QUICK_STARTERS = [
  {
    title: "Architecture & Code Review",
    prompt:
      "Design a clean, fault-tolerant event-driven architecture for a collaborative document editor and compare CRDTs vs Operational Transformation in a concise table.",
  },
  {
    title: "Research with Web Grounding",
    prompt:
      "Summarize the most significant breakthroughs in solid-state battery energy density and commercial pilot timelines.",
    enableSearch: true,
  },
  {
    title: "Multimodal Creative Brief",
    prompt:
      "Draft a 30-second commercial film storyboard for an artisan mechanical watchmaker, including visual framing, sound design cues, and narration script.",
  },
  {
    title: "Explain Simply",
    prompt:
      "Explain how diffusion transformers generate coherent video across time, starting with an intuitive analogy and ending with the key architectural pieces.",
  },
];

export function DialogueStudio({
  session,
  memories,
  onUpdateSession,
  onAddMemory,
  onJumpToStudio,
  onSaveAsset,
}: DialogueStudioProps) {
  const [input, setInput] = useState("");
  const [attachments, setAttachments] = useState<MediaAttachment[]>([]);
  const [isStreaming, setIsStreaming] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [audioUrls, setAudioUrls] = useState<Record<string, string>>({});
  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [failedVisuals, setFailedVisuals] = useState<Record<string, boolean>>({});
  const [teachingMsgId, setTeachingMsgId] = useState<string | null>(null);
  const [exportOpen, setExportOpen] = useState(false);
  const [teachText, setTeachText] = useState("");
  const [isTeaching, setIsTeaching] = useState(false);
  const [teachSavedNote, setTeachSavedNote] = useState<Record<string, string>>({});
  const [teachError, setTeachError] = useState<string | null>(null);
  const [voiceMode, setVoiceMode] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const scrollAnchorRef = useRef<HTMLDivElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);

  useEffect(() => {
    scrollAnchorRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [session.messages.length, isStreaming]);

  useEffect(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setIsStreaming(false);
    setVoiceMode(false);
  }, [session.id]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      abortRef.current = null;
    };
  }, []);

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    const next: MediaAttachment[] = [];
    for (const file of files.slice(0, 4)) {
      if (file.size > 20 * 1024 * 1024) continue;
      const base64 = await fileToBase64(file);
      const isImage = file.type.startsWith("image/");
      next.push({
        id: crypto.randomUUID(),
        name: file.name,
        mimeType: file.type || "application/octet-stream",
        data: base64,
        previewUrl: isImage ? `data:${file.type};base64,${base64}` : undefined,
        size: file.size,
      });
    }
    setAttachments((prev) => [...prev, ...next]);
    e.target.value = "";
  };

  const toggleVoiceDictation = async () => {
    if (isRecording) {
      mediaRecorderRef.current?.stop();
      setIsRecording(false);
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      recordedChunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) recordedChunksRef.current.push(ev.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(recordedChunksRef.current, {
          type: recorder.mimeType || "audio/webm",
        });
        if (blob.size === 0) return;
        setIsTranscribing(true);
        try {
          const file = new File([blob], "dictation.webm", { type: blob.type });
          const res = await transcribeAudio({
            file,
            includeTimestamps: false,
            includeSummary: false,
          });
          if (res.transcript) {
            setInput((prev) =>
              prev ? `${prev.trim()} ${res.transcript.trim()}` : res.transcript.trim()
            );
          }
        } catch {
          // Ignore silent dictation failures
        } finally {
          setIsTranscribing(false);
        }
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
    } catch {
      setIsRecording(false);
    }
  };

  const sendMessage = async (
    overrideText?: string,
    overrideOptions?: { enableSearch?: boolean }
  ) => {
    const promptText = (overrideText ?? input).trim();
    const currentAttachments = overrideText ? [] : attachments;
    if ((!promptText && currentAttachments.length === 0) || isStreaming) return;

    const useSearch = overrideOptions?.enableSearch ?? session.useSearch;
    if (overrideOptions?.enableSearch && !session.useSearch) {
      onUpdateSession((prev) => ({ ...prev, useSearch: true }));
    }

    const userMsg: ChatMessage = {
      id: crypto.randomUUID(),
      role: "user",
      text: promptText,
      createdAt: Date.now(),
      attachments: currentAttachments.length > 0 ? currentAttachments : undefined,
    };

    const assistantMsgId = crypto.randomUUID();
    const assistantPlaceholder: ChatMessage = {
      id: assistantMsgId,
      role: "model",
      text: "",
      createdAt: Date.now(),
      model: session.model,
    };

    const validPriorMessages = session.messages.filter(
      (m) =>
        !m.error &&
        (m.text.trim().length > 0 ||
          (Array.isArray(m.attachments) && m.attachments.length > 0))
    );
    const nextHistory = [...validPriorMessages, userMsg];
    const derivedTitle =
      session.messages.length === 0
        ? (promptText || currentAttachments[0]?.name || "New dialogue").slice(
            0,
            46
          )
        : session.title;

    onUpdateSession((prev) => ({
      ...prev,
      title: derivedTitle,
      updatedAt: Date.now(),
      messages: [...prev.messages, userMsg, assistantPlaceholder],
    }));

    if (!overrideText) {
      setInput("");
      setAttachments([]);
    }

    setIsStreaming(true);
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      await streamMetisChat(
        {
          messages: nextHistory.slice(-24).map((m, idx, arr) => ({
            role: m.role,
            text: m.text,
            attachments: idx >= arr.length - 2 ? m.attachments : undefined,
          })),
          model: session.model,
          thinkingLevel: session.thinkingLevel,
          useSearch,
          useUrlContext: session.useUrlContext,
          systemInstruction: session.systemInstruction,
          memories,
        },
        {
          onChunk: (chunkText) => {
            onUpdateSession((prev) => ({
              ...prev,
              messages: prev.messages.map((m) =>
                m.id === assistantMsgId ? { ...m, text: m.text + chunkText } : m
              ),
            }));
          },
          onGrounding: (sources) => {
            onUpdateSession((prev) => ({
              ...prev,
              messages: prev.messages.map((m) =>
                m.id === assistantMsgId ? { ...m, sources } : m
              ),
            }));
          },
          onDone: () => {
            setIsStreaming(false);
            abortRef.current = null;
          },
          onError: (err) => {
            onUpdateSession((prev) => ({
              ...prev,
              messages: prev.messages.map((m) =>
                m.id === assistantMsgId
                  ? { ...m, error: err.message, needsPaidKey: err.needsPaidKey }
                  : m
              ),
            }));
            setIsStreaming(false);
            abortRef.current = null;
          },
        },
        controller.signal
      );
    } catch (err) {
      if ((err as Error).name !== "AbortError") {
        onUpdateSession((prev) => ({
          ...prev,
          messages: prev.messages.map((m) =>
            m.id === assistantMsgId
              ? {
                  ...m,
                  error:
                    err instanceof Error ? err.message : "Connection interrupted.",
                }
              : m
          ),
        }));
      }
      setIsStreaming(false);
      abortRef.current = null;
    }
  };

  const handleStop = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setIsStreaming(false);
    onUpdateSession((prev) => {
      const last = prev.messages[prev.messages.length - 1];
      if (last && last.role === "model" && !last.text.trim() && !last.error) {
        return {
          ...prev,
          messages: prev.messages.map((m) =>
            m.id === last.id
              ? { ...m, error: "Generation stopped before a reply was received." }
              : m
          ),
        };
      }
      return prev;
    });
  };

  const handleRegenerate = (assistantIdx: number) => {
    if (isStreaming) return;
    const precedingUser = [...session.messages.slice(0, assistantIdx)]
      .reverse()
      .find((m) => m.role === "user");
    if (!precedingUser) return;

    const trimmed = session.messages.slice(0, assistantIdx);
    const validTrimmed = trimmed.filter(
      (m) =>
        !m.error &&
        (m.text.trim().length > 0 ||
          (Array.isArray(m.attachments) && m.attachments.length > 0))
    );
    const assistantMsgId = crypto.randomUUID();
    const assistantPlaceholder: ChatMessage = {
      id: assistantMsgId,
      role: "model",
      text: "",
      createdAt: Date.now(),
      model: session.model,
    };

    onUpdateSession((prev) => ({
      ...prev,
      updatedAt: Date.now(),
      messages: [...trimmed, assistantPlaceholder],
    }));

    setIsStreaming(true);
    const controller = new AbortController();
    abortRef.current = controller;

    streamMetisChat(
      {
        messages: validTrimmed.slice(-24).map((m, idx, arr) => ({
          role: m.role,
          text: m.text,
          attachments: idx >= arr.length - 2 ? m.attachments : undefined,
        })),
        model: session.model,
        thinkingLevel: session.thinkingLevel,
        useSearch: session.useSearch,
        useUrlContext: session.useUrlContext,
        systemInstruction: session.systemInstruction,
        memories,
      },
      {
        onChunk: (chunkText) => {
          onUpdateSession((prev) => ({
            ...prev,
            messages: prev.messages.map((m) =>
              m.id === assistantMsgId ? { ...m, text: m.text + chunkText } : m
            ),
          }));
        },
        onGrounding: (sources) => {
          onUpdateSession((prev) => ({
            ...prev,
            messages: prev.messages.map((m) =>
              m.id === assistantMsgId ? { ...m, sources } : m
            ),
          }));
        },
        onDone: () => {
          setIsStreaming(false);
          abortRef.current = null;
        },
        onError: (err) => {
          onUpdateSession((prev) => ({
            ...prev,
            messages: prev.messages.map((m) =>
              m.id === assistantMsgId
                ? { ...m, error: err.message, needsPaidKey: err.needsPaidKey }
                : m
            ),
          }));
          setIsStreaming(false);
          abortRef.current = null;
        },
      },
      controller.signal
    ).catch((err) => {
      if ((err as Error).name !== "AbortError") {
        onUpdateSession((prev) => ({
          ...prev,
          messages: prev.messages.map((m) =>
            m.id === assistantMsgId
              ? {
                  ...m,
                  error:
                    err instanceof Error
                      ? err.message
                      : "Connection interrupted.",
                }
              : m
          ),
        }));
      }
      setIsStreaming(false);
      abortRef.current = null;
    });
  };

  const handleCopyMessage = async (msg: ChatMessage) => {
    try {
      await navigator.clipboard.writeText(msg.text);
      setCopiedId(msg.id);
      setTimeout(() => setCopiedId(null), 1600);
    } catch {
      // Ignore clipboard rejection
    }
  };

  const handleReadAloud = async (msg: ChatMessage) => {
    if (audioUrls[msg.id]) return;
    setSpeakingId(msg.id);
    try {
      const plain = msg.text.replace(/[#*`_~>-]/g, " ").slice(0, 1400).trim();
      if (!plain) return;

      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      const playCtx = AudioCtx ? new AudioCtx() : null;
      if (playCtx && playCtx.state === "suspended") {
        void playCtx.resume().catch(() => {});
      }
      let nextPlayAt = playCtx ? playCtx.currentTime : 0;
      const wavBuffers: Uint8Array[] = [];
      let streamErr: string | null = null;

      await streamSpeechTts(
        {
          text: plain,
          voiceName: "Kore",
          style: "Calm, clear, articulate narrator",
        },
        {
          onAudioChunk: (audioBase64) => {
            try {
              const binary = atob(audioBase64);
              const bytes = new Uint8Array(binary.length);
              for (let i = 0; i < binary.length; i += 1) {
                bytes[i] = binary.charCodeAt(i);
              }
              wavBuffers.push(bytes);
              if (playCtx) {
                void playCtx.decodeAudioData(bytes.buffer.slice(0)).then((buf) => {
                  const src = playCtx.createBufferSource();
                  src.buffer = buf;
                  src.connect(playCtx.destination);
                  const startAt = Math.max(playCtx.currentTime + 0.02, nextPlayAt);
                  src.start(startAt);
                  nextPlayAt = startAt + buf.duration;
                }).catch(() => {});
              }
            } catch {
              // Ignore chunk decode issues
            }
          },
          onDone: () => {},
          onError: (errMsg) => {
            streamErr = errMsg;
          },
        }
      );

      if (streamErr || wavBuffers.length === 0) return;

      // Combine streamed WAV chunks into a single replayable WAV data URL
      let combinedWav: Uint8Array;
      if (wavBuffers.length === 1) {
        combinedWav = wavBuffers[0];
      } else {
        const header = wavBuffers[0].slice(0, 44);
        const pcmParts = wavBuffers.map((b) => (b.length > 44 ? b.slice(44) : b));
        const totalPcmBytes = pcmParts.reduce((sum, p) => sum + p.length, 0);
        combinedWav = new Uint8Array(44 + totalPcmBytes);
        combinedWav.set(header, 0);
        const view = new DataView(combinedWav.buffer);
        view.setUint32(4, 36 + totalPcmBytes, true);
        view.setUint32(40, totalPcmBytes, true);
        let offset = 44;
        for (const p of pcmParts) {
          combinedWav.set(p, offset);
          offset += p.length;
        }
      }

      let binStr = "";
      for (let i = 0; i < combinedWav.length; i += 8192) {
        binStr += String.fromCharCode(...combinedWav.subarray(i, i + 8192));
      }
      const dataUrl = `data:audio/wav;base64,${btoa(binStr)}`;
      setAudioUrls((prev) => ({ ...prev, [msg.id]: dataUrl }));
      onSaveAsset({
        id: crypto.randomUUID(),
        kind: "audio",
        title: "Dialogue Readout",
        prompt: plain.slice(0, 120),
        dataUrl,
        mimeType: "audio/wav",
        model: "metis-voice-studio",
        createdAt: Date.now(),
        meta: "Speech · Kore · WAV",
      });
    } catch {
      // Errors stay silent on secondary inline readout button
    } finally {
      setSpeakingId(null);
    }
  };

  const handleTeachSubmit = async (msg: ChatMessage, idx: number) => {
    const feedback = teachText.trim();
    if (!feedback || isTeaching) return;
    setIsTeaching(true);
    setTeachError(null);
    try {
      const precedingUser = [...session.messages.slice(0, idx)]
        .reverse()
        .find((m) => m.role === "user");
      const res = await teachMetisFeedback({
        goalOrPrompt: precedingUser?.text || session.title,
        assistantOutput: msg.text,
        userFeedback: feedback,
        existingMemories: memories,
      });
      if (res.memories.length > 0) {
        res.memories.forEach((item) =>
          onAddMemory(item.category, item.content, "user-taught")
        );
      } else {
        onAddMemory("preference", feedback, "user-taught");
      }
      setTeachSavedNote((prev) => ({
        ...prev,
        [msg.id]:
          res.acknowledgment ||
          "Saved to Metis's long-term memory for future replies.",
      }));
      setTeachText("");
      setTeachingMsgId(null);
    } catch (err) {
      setTeachError(
        err instanceof Error ? err.message : "Could not save lesson right now."
      );
    } finally {
      setIsTeaching(false);
    }
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  const isEmpty = session.messages.length === 0;

  const dialogueVoiceContext = session.messages
    .filter((m) => !m.error && m.text.trim())
    .slice(-10)
    .map((m) => `${m.role === "user" ? "User" : "Metis"}: ${m.text.slice(0, 600)}`)
    .join("\n");

  const handleVoiceTurnCommit = (role: "user" | "model", text: string) => {
    const clean = text.trim();
    if (!clean) return;
    onUpdateSession((prev) => {
      const nextMsg: ChatMessage = {
        id: crypto.randomUUID(),
        role,
        text: clean,
        createdAt: Date.now(),
        model: role === "model" ? "gemini-4-live" : undefined,
      };
      const derivedTitle =
        prev.messages.length === 0 && role === "user"
          ? clean.slice(0, 46)
          : prev.title;
      return {
        ...prev,
        title: derivedTitle,
        updatedAt: Date.now(),
        messages: [...prev.messages, nextMsg],
      };
    });
  };

  if (voiceMode) {
    return (
      <LiveVoiceStudio
        memories={memories}
        onAddMemory={onAddMemory}
        onJumpToStudio={onJumpToStudio}
        dialogueContext={dialogueVoiceContext}
        defaultCustomInstruction={session.systemInstruction}
        onCommitTurn={handleVoiceTurnCommit}
        onBackToText={() => setVoiceMode(false)}
      />
    );
  }

  return (
    <div className="flex flex-col h-full min-h-0">
      {/* Scrollable viewport */}
      <div className="flex-1 overflow-y-auto px-4 sm:px-8 pt-6 pb-8">
        {isEmpty ? (
          <div className="max-w-4xl mx-auto pt-4 sm:pt-8 space-y-10">
            <div className="space-y-3 max-w-2xl">
              <div className="inline-flex items-center gap-2 text-xs text-neutral-500 dark:text-neutral-400">
                <MetisMark className="w-5 h-5 text-neutral-900 dark:text-white" />
                <span>Multimodal Intelligence</span>
                <span aria-hidden="true">·</span>
                <span>Text, Speech, Image, Video & Analysis</span>
              </div>
              <h1 className="font-editorial text-3xl sm:text-5xl font-medium tracking-tight text-neutral-900 dark:text-white leading-[1.12]">
                What shall we create or examine today?
              </h1>
              <p className="text-[15px] text-neutral-600 dark:text-neutral-400 leading-relaxed">
                Converse with streaming reasoning and live web grounding, attach
                files for instant inspection, or switch into live voice chat at
                any moment.
              </p>
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => setVoiceMode(true)}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-amber-600/40 dark:border-[#E5A93B]/40 bg-amber-500/10 hover:bg-amber-500/18 text-xs font-semibold text-amber-800 dark:text-[#E5A93B] transition-colors cursor-pointer"
                >
                  <Radio className="w-3.5 h-3.5" />
                  <span>Start Live Voice Chat</span>
                </button>
              </div>
            </div>

            {/* Curated Studio Entry Visuals */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {CURATED_STUDIO_VISUALS.map((card) => (
                <button
                  key={card.title}
                  type="button"
                  onClick={() => onJumpToStudio(card.targetTab, card.prompt)}
                  className="group relative aspect-[16/10] rounded-xl overflow-hidden border border-neutral-200 dark:border-white/10 text-left focus-visible:outline-2 focus-visible:outline-[#E5A93B] cursor-pointer"
                >
                  {!failedVisuals[card.title] ? (
                    <img
                      src={card.imageUrl}
                      alt={card.title}
                      referrerPolicy="no-referrer"
                      onError={() =>
                        setFailedVisuals((prev) => ({
                          ...prev,
                          [card.title]: true,
                        }))
                      }
                      className="w-full h-full object-cover transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.03]"
                    />
                  ) : (
                    <div className="w-full h-full bg-gradient-to-br from-neutral-800 to-neutral-950" />
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/35 to-transparent" />
                  <div className="absolute inset-x-0 bottom-0 p-4 space-y-1">
                    <p className="text-[11px] text-neutral-300">
                      {card.subtitle}
                    </p>
                    <p className="font-editorial text-base font-medium text-white">
                      {card.title}
                    </p>
                  </div>
                </button>
              ))}
            </div>

            {/* Quick Dialogue Starters */}
            <div className="space-y-3">
              <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
                Quick prompts
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {QUICK_STARTERS.map((starter) => (
                  <button
                    key={starter.title}
                    type="button"
                    onClick={() =>
                      sendMessage(starter.prompt, {
                        enableSearch: starter.enableSearch,
                      })
                    }
                    className="p-4 rounded-xl border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#13161B] hover:border-amber-600/40 dark:hover:border-[#E5A93B]/40 text-left transition-colors cursor-pointer space-y-1.5"
                  >
                    <p className="text-sm font-semibold text-neutral-900 dark:text-white">
                      {starter.title}
                    </p>
                    <p className="text-xs text-neutral-600 dark:text-neutral-400 line-clamp-2 leading-relaxed">
                      {starter.prompt}
                    </p>
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div className="max-w-3xl mx-auto space-y-8">
            {/* Conversation Header with Export Conversation Action */}
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-neutral-200 dark:border-white/8">
              <div className="min-w-0">
                <h2 className="text-sm font-semibold text-neutral-900 dark:text-white truncate">
                  {session.title}
                </h2>
                <p className="text-[11px] text-neutral-500 dark:text-neutral-400 tabular-nums">
                  {session.messages.length} message
                  {session.messages.length === 1 ? "" : "s"} in conversation
                </p>
              </div>
              <button
                type="button"
                onClick={() => setExportOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-blue-200 dark:border-blue-500/30 bg-blue-50/70 dark:bg-blue-950/35 hover:bg-blue-100/80 dark:hover:bg-blue-950/55 text-xs font-semibold text-[#1D4ED8] dark:text-cyan-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export Conversation</span>
              </button>
            </div>
            {session.messages.map((msg, idx) => {
              const isUser = msg.role === "user";
              return (
                <div key={msg.id} className="space-y-2.5">
                  <div className="flex items-center gap-2 text-xs text-neutral-500 dark:text-neutral-400">
                    {isUser ? (
                      <span className="font-semibold text-neutral-800 dark:text-neutral-200">
                        You
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 font-semibold text-neutral-900 dark:text-white">
                        <MetisMark className="w-4 h-4" />
                        Metis
                      </span>
                    )}
                  </div>

                  {msg.attachments && msg.attachments.length > 0 && (
                    <div className="flex flex-wrap gap-2.5">
                      {msg.attachments.map((att) =>
                        att.previewUrl ? (
                          <img
                            key={att.id}
                            src={att.previewUrl}
                            alt={att.name}
                            referrerPolicy="no-referrer"
                            className="h-28 w-auto rounded-lg border border-neutral-200 dark:border-white/10 object-cover"
                          />
                        ) : (
                          <div
                            key={att.id}
                            className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-100 dark:bg-white/[0.04] text-xs text-neutral-700 dark:text-neutral-300"
                          >
                            <FileText className="w-4 h-4 shrink-0" />
                            <span className="max-w-[180px] truncate">
                              {att.name}
                            </span>
                            <span className="text-neutral-400 tabular-nums">
                              {formatBytes(att.size)}
                            </span>
                          </div>
                        )
                      )}
                    </div>
                  )}

                  {isUser ? (
                    <div className="rounded-xl bg-neutral-200/60 dark:bg-white/[0.06] px-4 py-3 text-[15px] leading-relaxed text-neutral-900 dark:text-neutral-100 whitespace-pre-wrap">
                      {msg.text}
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {msg.error ? (
                        <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 flex items-start justify-between gap-4 text-sm text-red-700 dark:text-red-300">
                          <div className="flex items-start gap-3">
                            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                            <div className="space-y-1">
                              <p className="font-medium">Unable to generate response</p>
                              <p className="text-xs leading-relaxed opacity-90">
                                {msg.error}
                              </p>
                            </div>
                          </div>
                          {!isStreaming && (
                            <button
                              type="button"
                              onClick={() => handleRegenerate(idx)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-500/15 hover:bg-red-500/25 text-xs font-semibold text-red-700 dark:text-red-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              <RefreshCw className="w-3.5 h-3.5" />
                              <span>Try Again</span>
                            </button>
                          )}
                        </div>
                      ) : msg.text ? (
                        <MarkdownRenderer content={msg.text} />
                      ) : isStreaming && idx === session.messages.length - 1 ? (
                        <div className="inline-flex items-center gap-2 text-xs text-neutral-500 dark:text-neutral-400 py-2">
                          <Loader2 className="w-4 h-4 animate-spin text-[#E5A93B]" />
                          <span>Synthesizing response...</span>
                        </div>
                      ) : (
                        <div className="rounded-xl border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#13161B] p-3.5 flex items-center justify-between gap-3 text-xs text-neutral-600 dark:text-neutral-400">
                          <span>No response received for this turn.</span>
                          <button
                            type="button"
                            onClick={() => handleRegenerate(idx)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 text-amber-800 dark:text-[#E5A93B] font-semibold transition-colors cursor-pointer whitespace-nowrap"
                          >
                            <RefreshCw className="w-3.5 h-3.5" />
                            <span>Try Again</span>
                          </button>
                        </div>
                      )}

                      {msg.sources && msg.sources.length > 0 && (
                        <div className="pt-2 border-t border-neutral-200/80 dark:border-white/10 space-y-1.5">
                          <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
                            Grounded web sources
                          </p>
                          <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs">
                            {msg.sources.map((src, sIdx) => (
                              <a
                                key={src.uri}
                                href={src.uri}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-amber-700 dark:text-[#E5A93B] hover:underline max-w-[280px] truncate"
                              >
                                <span className="font-mono text-[11px] opacity-70 tabular-nums">
                                  [{sIdx + 1}]
                                </span>
                                <span className="truncate">{src.title}</span>
                              </a>
                            ))}
                          </div>
                        </div>
                      )}

                      {audioUrls[msg.id] && (
                        <div className="pt-1">
                          <audio
                            src={audioUrls[msg.id]}
                            controls
                            className="h-9 w-full max-w-md"
                          />
                        </div>
                      )}

                      {!msg.error && msg.text && !isStreaming && (
                        <div className="space-y-2 pt-1">
                          <div className="flex items-center gap-1 flex-wrap">
                            <button
                              type="button"
                              onClick={() => handleCopyMessage(msg)}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs text-neutral-500 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-200/60 dark:hover:bg-white/10 transition-colors cursor-pointer"
                            >
                              {copiedId === msg.id ? (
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
                              onClick={() => handleReadAloud(msg)}
                              disabled={speakingId === msg.id}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs text-neutral-500 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-200/60 dark:hover:bg-white/10 transition-colors cursor-pointer disabled:opacity-50"
                            >
                              {speakingId === msg.id ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Volume2 className="w-3.5 h-3.5" />
                              )}
                              <span>Listen</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRegenerate(idx)}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs text-neutral-500 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-200/60 dark:hover:bg-white/10 transition-colors cursor-pointer"
                            >
                              <RefreshCw className="w-3.5 h-3.5" />
                              <span>Regenerate</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setTeachError(null);
                                setTeachText("");
                                setTeachingMsgId((prev) =>
                                  prev === msg.id ? null : msg.id
                                );
                              }}
                              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs transition-colors cursor-pointer ${
                                teachingMsgId === msg.id
                                  ? "bg-amber-600/15 text-amber-800 dark:bg-[#E5A93B]/15 dark:text-[#E5A93B]"
                                  : "text-neutral-500 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-200/60 dark:hover:bg-white/10"
                              }`}
                            >
                              <Brain className="w-3.5 h-3.5" />
                              <span>Teach</span>
                            </button>
                          </div>

                          {teachingMsgId === msg.id && (
                            <div className="rounded-xl border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#13161B] p-3 space-y-2">
                              <div className="flex items-center justify-between text-xs text-neutral-500 dark:text-neutral-400">
                                <span>
                                  Teach Metis a lasting preference or correction
                                </span>
                                <button
                                  type="button"
                                  onClick={() => setTeachingMsgId(null)}
                                  className="text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 cursor-pointer"
                                  aria-label="Close teach panel"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>
                              <div className="flex items-center gap-2">
                                <input
                                  type="text"
                                  value={teachText}
                                  onChange={(e) => setTeachText(e.target.value)}
                                  onKeyDown={(e) => {
                                    if (e.key === "Enter") {
                                      e.preventDefault();
                                      handleTeachSubmit(msg, idx);
                                    }
                                  }}
                                  placeholder="e.g. Keep code examples in TypeScript with concise bullet summaries..."
                                  className="flex-1 rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#1A1E26] px-3 py-1.5 text-xs text-neutral-900 dark:text-white placeholder:text-neutral-400 focus:outline-none focus:border-[#E5A93B]"
                                />
                                <button
                                  type="button"
                                  onClick={() => handleTeachSubmit(msg, idx)}
                                  disabled={isTeaching || !teachText.trim()}
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#D97706] dark:bg-[#E5A93B] text-white dark:text-[#101216] hover:opacity-90 disabled:opacity-40 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
                                >
                                  {isTeaching ? (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                  ) : (
                                    <Check className="w-3.5 h-3.5" />
                                  )}
                                  <span>Save Rule</span>
                                </button>
                              </div>
                              {teachError && (
                                <p className="text-xs text-red-600 dark:text-red-400">
                                  {teachError}
                                </p>
                              )}
                            </div>
                          )}

                          {teachSavedNote[msg.id] && (
                            <p className="text-xs text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5 pl-1">
                              <Check className="w-3.5 h-3.5 shrink-0" />
                              <span>{teachSavedNote[msg.id]}</span>
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
            <div ref={scrollAnchorRef} />
          </div>
        )}
      </div>

      {/* Bottom Composer Dock */}
      <div className="shrink-0 border-t border-neutral-200 dark:border-white/10 bg-[#F6F6F4] dark:bg-[#0B0D10] px-4 sm:px-8 py-4">
        <div className="max-w-3xl mx-auto space-y-2.5">
          {/* Collapsible Model & Grounding Controls */}
          {showSettings && (
            <div className="rounded-xl border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#13161B] p-4 grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
              <div className="space-y-1.5">
                <label className="block font-medium text-neutral-600 dark:text-neutral-400">
                  Intelligence Engine
                </label>
                <select
                  value={
                    MODEL_OPTIONS.some((opt) => opt.id === session.model)
                      ? session.model
                      : "gemini-4-hydrogen"
                  }
                  onChange={(e) =>
                    onUpdateSession((prev) => ({
                      ...prev,
                      model: e.target.value as TextModelId,
                    }))
                  }
                  className="w-full rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#1A1E26] px-2.5 py-2 text-neutral-900 dark:text-white focus:outline-none focus:border-[#E5A93B]"
                >
                  {MODEL_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label} — {opt.note}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="block font-medium text-neutral-600 dark:text-neutral-400">
                  Reasoning Depth
                </label>
                <select
                  value={session.thinkingLevel}
                  onChange={(e) =>
                    onUpdateSession((prev) => ({
                      ...prev,
                      thinkingLevel: e.target.value as ThinkingDepth,
                    }))
                  }
                  className="w-full rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#1A1E26] px-2.5 py-2 text-neutral-900 dark:text-white focus:outline-none focus:border-[#E5A93B]"
                >
                  <option value="auto">Adaptive (Default)</option>
                  <option value="low">Low (Fastest)</option>
                  <option value="medium">Medium (Balanced)</option>
                  <option value="high">High (Deep)</option>
                  <option value="xhigh">Maximum (XHigh)</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="block font-medium text-neutral-600 dark:text-neutral-400">
                  Custom Persona
                </label>
                <input
                  type="text"
                  value={session.systemInstruction}
                  onChange={(e) =>
                    onUpdateSession((prev) => ({
                      ...prev,
                      systemInstruction: e.target.value,
                    }))
                  }
                  placeholder="e.g. Concise staff engineer..."
                  className="w-full rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#1A1E26] px-2.5 py-2 text-neutral-900 dark:text-white placeholder:text-neutral-400 focus:outline-none focus:border-[#E5A93B]"
                />
              </div>
            </div>
          )}

          {/* Attachments Preview */}
          {attachments.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {attachments.map((att) => (
                <div
                  key={att.id}
                  className="inline-flex items-center gap-2 pl-2 pr-1.5 py-1.5 rounded-lg border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#161A21] text-xs"
                >
                  {att.previewUrl ? (
                    <img
                      src={att.previewUrl}
                      alt={att.name}
                      referrerPolicy="no-referrer"
                      className="w-6 h-6 rounded object-cover"
                    />
                  ) : (
                    <FileText className="w-4 h-4 text-neutral-500" />
                  )}
                  <span className="max-w-[140px] truncate text-neutral-800 dark:text-neutral-200">
                    {att.name}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setAttachments((prev) =>
                        prev.filter((item) => item.id !== att.id)
                      )
                    }
                    aria-label={`Remove ${att.name}`}
                    className="p-0.5 rounded hover:bg-neutral-200 dark:hover:bg-white/10 text-neutral-500 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Main Input Surface */}
          <div className="rounded-xl border border-neutral-300 dark:border-white/12 bg-white dark:bg-[#13161B] focus-within:border-amber-600/60 dark:focus-within:border-[#E5A93B]/60 transition-colors">
            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              rows={2}
              placeholder="Ask Metis anything, paste a URL, or attach images, audio, video, or documents..."
              className="w-full resize-none bg-transparent px-4 pt-3.5 pb-2 text-[15px] text-neutral-900 dark:text-white placeholder:text-neutral-400 dark:placeholder:text-neutral-500 focus:outline-none"
            />

            <div className="flex items-center justify-between gap-2 px-3 pb-2.5 pt-1">
              <div className="flex items-center gap-1 flex-wrap">
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  accept="image/*,audio/*,video/*,.pdf,.txt,.md,.json,.csv,.ts,.tsx,.js,.py"
                  onChange={handleFileChange}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  title="Attach image, audio, video, or document"
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-white/[0.06] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Paperclip className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Attach</span>
                </button>

                <button
                  type="button"
                  onClick={toggleVoiceDictation}
                  disabled={isTranscribing}
                  title="Voice dictation"
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isRecording
                      ? "bg-red-500/15 text-red-600 dark:text-red-400"
                      : "text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-white/[0.06]"
                  }`}
                >
                  {isTranscribing ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Mic className="w-3.5 h-3.5" />
                  )}
                  <span className="hidden sm:inline">
                    {isRecording
                      ? "Stop"
                      : isTranscribing
                        ? "Transcribing"
                        : "Dictate"}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    onUpdateSession((prev) => ({
                      ...prev,
                      useSearch: !prev.useSearch,
                    }))
                  }
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    session.useSearch
                      ? "bg-amber-600/15 text-amber-800 dark:bg-[#E5A93B]/15 dark:text-[#E5A93B]"
                      : "text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-white/[0.06]"
                  }`}
                >
                  <Globe className="w-3.5 h-3.5" />
                  <span>Web Search</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    onUpdateSession((prev) => ({
                      ...prev,
                      useUrlContext: !prev.useUrlContext,
                    }))
                  }
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    session.useUrlContext
                      ? "bg-amber-600/15 text-amber-800 dark:bg-[#E5A93B]/15 dark:text-[#E5A93B]"
                      : "text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-white/[0.06]"
                  }`}
                >
                  <Link2 className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">URL Reader</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowSettings((v) => !v)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    showSettings
                      ? "bg-neutral-200 dark:bg-white/10 text-neutral-900 dark:text-white"
                      : "text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-white/[0.06]"
                  }`}
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Engine</span>
                </button>

                {session.messages.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setExportOpen(true)}
                    title="Export entire conversation as PDF, DOCX, TXT, Markdown, or HTML"
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-[#1D4ED8] dark:text-cyan-300 hover:bg-blue-50 dark:hover:bg-blue-950/35 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span className="hidden md:inline">Export</span>
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {!isStreaming && (
                  <button
                    type="button"
                    onClick={() => setVoiceMode(true)}
                    title="Switch to real-time Live Voice chat in this dialogue"
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-amber-600/40 dark:border-[#E5A93B]/40 bg-amber-500/10 hover:bg-amber-500/18 text-xs font-semibold text-amber-800 dark:text-[#E5A93B] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Radio className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Live Voice</span>
                  </button>
                )}

                {isStreaming ? (
                  <button
                    type="button"
                    onClick={handleStop}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-neutral-900 dark:bg-white text-white dark:text-neutral-950 hover:opacity-90 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Square className="w-3 h-3 fill-current" />
                    <span>Stop</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => sendMessage()}
                    disabled={!input.trim() && attachments.length === 0}
                    aria-label="Send message"
                    className="inline-flex items-center justify-center w-9 h-9 rounded-lg bg-[#D97706] dark:bg-[#E5A93B] text-white dark:text-[#101216] hover:opacity-90 disabled:opacity-35 transition-opacity shrink-0 cursor-pointer"
                  >
                    <ArrowUp className="w-4 h-4 stroke-[2.25]" />
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 text-[11px] text-neutral-500 dark:text-neutral-500 px-1 flex-wrap">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span>
                {(
                  MODEL_OPTIONS.find((m) => m.id === session.model) ??
                  MODEL_OPTIONS[0]
                ).label}{" "}
                ·{" "}
                {session.thinkingLevel === "auto"
                  ? "Adaptive reasoning"
                  : `${session.thinkingLevel} reasoning`}
              </span>
              {memories.length > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <button
                    type="button"
                    onClick={() => onJumpToStudio("agent")}
                    className="text-amber-700 dark:text-[#E5A93B] hover:underline cursor-pointer"
                  >
                    {memories.length} learned{" "}
                    {memories.length === 1 ? "memory" : "memories"} active
                  </button>
                </>
              )}
            </div>
            <span>Enter to send · Shift+Enter for new line</span>
          </div>
        </div>
      </div>

      <ChatExportModal
        open={exportOpen}
        session={session}
        onClose={() => setExportOpen(false)}
      />
    </div>
  );
}
