import {
  AlertCircle,
  ArrowUpRight,
  BookmarkCheck,
  Brain,
  Camera,
  CameraOff,
  Check,
  Clock,
  Copy,
  Eye,
  Loader2,
  MessageSquare,
  Mic,
  MicOff,
  Monitor,
  MonitorOff,
  PhoneOff,
  Radio,
  Search,
  Send,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Volume2,
  VolumeX,
  Wrench,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  fetchLiveVoices,
  float32ChunksToWavBase64,
  getClientTimeZone,
  getLiveVoiceWsUrl,
  streamLiveVoiceTurn,
  type LiveVoicePreset,
} from "../lib/api";
import type { MemoryCategory, MemoryItem, StudioTab } from "../types/metis";

interface LiveVoiceStudioProps {
  memories: MemoryItem[];
  onAddMemory: (
    category: MemoryCategory,
    content: string,
    source: MemoryItem["source"]
  ) => void;
  onJumpToStudio: (tab: StudioTab, prefillPrompt?: string) => void;
  dialogueContext?: string;
  defaultCustomInstruction?: string;
  onCommitTurn?: (role: "user" | "model", text: string) => void;
  onBackToText?: () => void;
}

interface VoicePersona {
  id: string;
  label: string;
  subtitle: string;
  instruction: string;
}

const VOICE_PERSONAS: VoicePersona[] = [
  {
    id: "concierge",
    label: "Metis Concierge",
    subtitle: "Warm, agile multimodal partner",
    instruction:
      "You are Metis, an articulate, warm, natural-sounding multimodal voice partner. Keep spoken answers crisp, perceptive, and conversational unless asked to explore in depth. Use your tools seamlessly when the user asks you to remember something or create media.",
  },
  {
    id: "strategist",
    label: "Executive Strategist",
    subtitle: "Sharp analysis & structured thinking",
    instruction:
      "You are Metis acting as an executive strategist and decision partner. Speak with clarity, precision, and calm authority. Challenge assumptions constructively, summarize trade-offs cleanly, and highlight highest-leverage next steps.",
  },
  {
    id: "director",
    label: "Creative Director",
    subtitle: "Visual & sonic ideation partner",
    instruction:
      "You are Metis acting as a senior creative director for film, photography, design, and sound. Brainstorm vivid concepts aloud, refine aesthetics, and proactively use handoff_to_studio when the user wants to generate an image, video, or audio piece.",
  },
  {
    id: "tutor",
    label: "Socratic Tutor",
    subtitle: "Guided discovery & patient mastery",
    instruction:
      "You are Metis acting as an encouraging Socratic tutor. Explain complex concepts with memorable analogies, check understanding with short targeted questions, and adapt pace to the learner.",
  },
  {
    id: "architect",
    label: "Technical Architect",
    subtitle: "Systems design & engineering partner",
    instruction:
      "You are Metis acting as a principal software and systems architect. Discuss architecture, debugging, APIs, and performance trade-offs crisply in natural spoken language without reading raw syntax aloud unnecessarily.",
  },
];

const REASONING_OPTIONS: Array<{
  id: "minimal" | "low" | "medium" | "high";
  label: string;
  hint: string;
}> = [
  { id: "minimal", label: "Fast", hint: "Lowest latency" },
  { id: "low", label: "Low", hint: "Light reasoning" },
  { id: "medium", label: "Medium", hint: "Balanced depth" },
  { id: "high", label: "Deep", hint: "Complex synthesis" },
];

const FALLBACK_VOICES: LiveVoicePreset[] = [
  {
    id: "Zephyr",
    display_name: "Zephyr",
    description: "Bright, crisp, natural",
    gender: "female",
  },
  {
    id: "Kore",
    display_name: "Kore",
    description: "Warm, firm, balanced",
    gender: "female",
  },
  {
    id: "Puck",
    display_name: "Puck",
    description: "Upbeat, lively, agile",
    gender: "male",
  },
  {
    id: "Charon",
    display_name: "Charon",
    description: "Deep, calm, measured",
    gender: "male",
  },
  {
    id: "Fenrir",
    display_name: "Fenrir",
    description: "Bold, dynamic, resonant",
    gender: "male",
  },
  {
    id: "Aoede",
    display_name: "Aoede",
    description: "Smooth, articulate, editorial",
    gender: "female",
  },
];

type TimelineEntry =
  | {
      id: string;
      kind: "message";
      role: "user" | "model";
      text: string;
      timestamp: string;
    }
  | {
      id: string;
      kind: "memory";
      category: MemoryCategory;
      content: string;
      timestamp: string;
    }
  | {
      id: string;
      kind: "handoff";
      studio: "image" | "video" | "audio";
      title: string;
      prompt: string;
      timestamp: string;
    }
  | {
      id: string;
      kind: "datetime";
      result: string;
      timestamp: string;
    };

function float32ToPcm16Base64(float32: Float32Array): string {
  const int16 = new Int16Array(float32.length);
  for (let i = 0; i < float32.length; i += 1) {
    const clamped = Math.max(-1, Math.min(1, float32[i]));
    int16[i] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
  }
  const bytes = new Uint8Array(int16.buffer);
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function pcm24kBase64ToFloat32(base64: string): Float32Array<ArrayBuffer> {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  const view = new DataView(bytes.buffer);
  const sampleCount = Math.floor(bytes.byteLength / 2);
  const float32 = new Float32Array(new ArrayBuffer(sampleCount * 4));
  for (let i = 0; i < sampleCount; i += 1) {
    float32[i] = view.getInt16(i * 2, true) / 32768;
  }
  return float32;
}

function formatClock(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function nowTimeLabel(): string {
  return new Date().toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function LiveVoiceStudio({
  memories,
  onAddMemory,
  onJumpToStudio,
  dialogueContext,
  defaultCustomInstruction,
  onCommitTurn,
  onBackToText,
}: LiveVoiceStudioProps) {
  // Configuration state
  const [voices, setVoices] = useState<LiveVoicePreset[]>(FALLBACK_VOICES);
  const [loadingVoices, setLoadingVoices] = useState(false);
  const [voiceSearch, setVoiceSearch] = useState("");
  const [voiceGender, setVoiceGender] = useState<"" | "female" | "male">("");
  const [selectedVoice, setSelectedVoice] = useState("Zephyr");

  const [personaId, setPersonaId] = useState<string>("concierge");
  const [customInstruction, setCustomInstruction] = useState(
    defaultCustomInstruction || ""
  );
  const [thinkingLevel, setThinkingLevel] = useState<
    "minimal" | "low" | "medium" | "high"
  >("minimal");
  const [enableTools, setEnableTools] = useState(true);
  const [proactiveVision, setProactiveVision] = useState(false);
  const [showMobileConfig, setShowMobileConfig] = useState(false);

  // Live session state
  const [status, setStatus] = useState<
    "idle" | "connecting" | "live" | "error"
  >("idle");
  const [interactionState, setInteractionState] = useState<
    "IDLE" | "IN_PROGRESS"
  >("IDLE");
  const [isMuted, setIsMuted] = useState(false);
  const [isModelSpeaking, setIsModelSpeaking] = useState(false);
  const [videoMode, setVideoMode] = useState<"none" | "camera" | "screen">(
    "none"
  );
  const [elapsedSec, setElapsedSec] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [contextNotice, setContextNotice] = useState<string | null>(null);

  // Conversation & live transcripts
  const [timeline, setTimeline] = useState<TimelineEntry[]>([]);
  const [liveUserText, setLiveUserText] = useState("");
  const [liveModelText, setLiveModelText] = useState("");
  const [textInput, setTextInput] = useState("");
  const [copied, setCopied] = useState(false);

  // Refs for real-time audio/video/WS pipelines (avoids stale closures)
  const wsRef = useRef<WebSocket | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const outputCtxRef = useRef<AudioContext | null>(null);
  const outputGainRef = useRef<GainNode | null>(null);
  const outputAnalyserRef = useRef<AnalyserNode | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const activeSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const nextStartTimeRef = useRef<number>(0);

  const videoStreamRef = useRef<MediaStream | null>(null);
  const videoElRef = useRef<HTMLVideoElement | null>(null);
  const captureCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const videoIntervalRef = useRef<number | null>(null);

  const orbCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const transcriptEndRef = useRef<HTMLDivElement | null>(null);
  const connectTimeoutRef = useRef<number | null>(null);

  const isMutedRef = useRef(false);
  const isReadyRef = useRef(false);
  const transportModeRef = useRef<"ws" | "serverless">("ws");
  const statusRef = useRef<"idle" | "connecting" | "live" | "error">("idle");
  const interactionRef = useRef<"IDLE" | "IN_PROGRESS">("IDLE");
  const micLevelRef = useRef(0);
  const liveUserTextRef = useRef("");
  const liveModelTextRef = useRef("");
  const timelineRef = useRef<TimelineEntry[]>([]);
  const selectedVoiceRef = useRef(selectedVoice);
  const personaIdRef = useRef(personaId);
  const customInstructionRef = useRef(customInstruction);
  const enableToolsRef = useRef(enableTools);
  const vadChunksRef = useRef<Float32Array[]>([]);
  const vadSpeakingRef = useRef(false);
  const vadSilenceFramesRef = useRef(0);
  const vadSpeechFramesRef = useRef(0);
  const serverlessBusyRef = useRef(false);
  const serverlessAbortRef = useRef<AbortController | null>(null);
  const onAddMemoryRef = useRef(onAddMemory);
  const onCommitTurnRef = useRef(onCommitTurn);

  useEffect(() => {
    isMutedRef.current = isMuted;
  }, [isMuted]);

  useEffect(() => {
    statusRef.current = status;
  }, [status]);

  useEffect(() => {
    interactionRef.current = interactionState;
  }, [interactionState]);

  useEffect(() => {
    timelineRef.current = timeline;
  }, [timeline]);

  useEffect(() => {
    selectedVoiceRef.current = selectedVoice;
  }, [selectedVoice]);

  useEffect(() => {
    personaIdRef.current = personaId;
  }, [personaId]);

  useEffect(() => {
    customInstructionRef.current = customInstruction;
  }, [customInstruction]);

  useEffect(() => {
    enableToolsRef.current = enableTools;
  }, [enableTools]);

  useEffect(() => {
    onAddMemoryRef.current = onAddMemory;
  }, [onAddMemory]);

  useEffect(() => {
    onCommitTurnRef.current = onCommitTurn;
  }, [onCommitTurn]);

  // Load dynamic voice catalog from /api/live/voices
  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(async () => {
      setLoadingVoices(true);
      try {
        const res = await fetchLiveVoices({
          search: voiceSearch,
          gender: voiceGender,
        });
        if (active && Array.isArray(res.voices) && res.voices.length > 0) {
          setVoices(res.voices);
        }
      } catch {
        // Keep current voice list gracefully
      } finally {
        if (active) setLoadingVoices(false);
      }
    }, 220);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [voiceSearch, voiceGender]);

  // Session duration clock
  useEffect(() => {
    if (status !== "live") {
      setElapsedSec(0);
      return;
    }
    const id = window.setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [status]);

  // Auto-scroll conversation feed
  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [timeline, liveUserText, liveModelText]);

  // Build composite system instruction including Persona + Custom Direction + Memory Vault
  const buildSystemInstruction = useCallback(
    (targetPersonaId: string, customDir: string) => {
      const persona =
        VOICE_PERSONAS.find((p) => p.id === targetPersonaId) ||
        VOICE_PERSONAS[0];
      const parts = [persona.instruction];
      if (customDir.trim()) {
        parts.push(`Additional user direction:\n${customDir.trim()}`);
      }
      if (memories.length > 0) {
        const memLines = memories
          .slice(0, 12)
          .map((m) => `- [${m.category}] ${m.content}`)
          .join("\n");
        parts.push(
          `Remembered context from the user's Metis Memory Vault (apply subtly without announcing unless relevant):\n${memLines}`
        );
      }
      if (dialogueContext && dialogueContext.trim()) {
        parts.push(
          `Recent conversation from the active Dialogue thread (continue seamlessly from this context):\n${dialogueContext.trim()}`
        );
      }
      return parts.join("\n\n");
    },
    [memories, dialogueContext]
  );

  // Stop all queued 24kHz audio playback immediately (barge-in / interrupt / teardown)
  const stopPlaybackQueue = useCallback(() => {
    for (const source of activeSourcesRef.current) {
      try {
        source.stop();
        source.disconnect();
      } catch {
        // Ignore already stopped sources
      }
    }
    activeSourcesRef.current.clear();
    if (outputCtxRef.current) {
      nextStartTimeRef.current = outputCtxRef.current.currentTime;
    } else {
      nextStartTimeRef.current = 0;
    }
    setIsModelSpeaking(false);
  }, []);

  // Stop camera or screen share streaming
  const stopVideoStream = useCallback(() => {
    if (videoIntervalRef.current !== null) {
      window.clearInterval(videoIntervalRef.current);
      videoIntervalRef.current = null;
    }
    if (videoStreamRef.current) {
      for (const track of videoStreamRef.current.getTracks()) {
        track.stop();
      }
      videoStreamRef.current = null;
    }
    if (videoElRef.current) {
      videoElRef.current.srcObject = null;
    }
    setVideoMode("none");
  }, []);

  // Commit in-flight live transcripts to permanent timeline
  const flushDrafts = useCallback((which: "user" | "model" | "both") => {
    const stamp = nowTimeLabel();
    const newEntries: TimelineEntry[] = [];

    if ((which === "user" || which === "both") && liveUserTextRef.current.trim()) {
      const committed = liveUserTextRef.current.trim();
      newEntries.push({
        id: crypto.randomUUID(),
        kind: "message",
        role: "user",
        text: committed,
        timestamp: stamp,
      });
      onCommitTurnRef.current?.("user", committed);
      liveUserTextRef.current = "";
      setLiveUserText("");
    }

    if ((which === "model" || which === "both") && liveModelTextRef.current.trim()) {
      const committed = liveModelTextRef.current.trim();
      newEntries.push({
        id: crypto.randomUUID(),
        kind: "message",
        role: "model",
        text: committed,
        timestamp: stamp,
      });
      onCommitTurnRef.current?.("model", committed);
      liveModelTextRef.current = "";
      setLiveModelText("");
    }

    if (newEntries.length > 0) {
      setTimeline((prev) => [...prev, ...newEntries]);
    }
  }, []);

  // Full cleanup for mic, playback, video, and WebSocket
  const cleanupSession = useCallback(
    (preserveError = false) => {
      if (connectTimeoutRef.current !== null) {
        window.clearTimeout(connectTimeoutRef.current);
        connectTimeoutRef.current = null;
      }
      isReadyRef.current = false;
      stopVideoStream();
      stopPlaybackQueue();
      flushDrafts("both");

      if (processorRef.current) {
        try {
          processorRef.current.disconnect();
        } catch {
          // Ignore
        }
        processorRef.current.onaudioprocess = null;
        processorRef.current = null;
      }

      if (micStreamRef.current) {
        for (const track of micStreamRef.current.getTracks()) {
          track.stop();
        }
        micStreamRef.current = null;
      }

      if (inputCtxRef.current) {
        inputCtxRef.current.close().catch(() => {});
        inputCtxRef.current = null;
      }

      if (outputCtxRef.current) {
        outputCtxRef.current.close().catch(() => {});
        outputCtxRef.current = null;
        outputGainRef.current = null;
        outputAnalyserRef.current = null;
      }

      if (wsRef.current) {
        try {
          if (wsRef.current.readyState === WebSocket.OPEN) {
            wsRef.current.send(JSON.stringify({ type: "stop" }));
          }
          wsRef.current.close();
        } catch {
          // Ignore
        }
        wsRef.current = null;
      }

      micLevelRef.current = 0;
      transportModeRef.current = "ws";
      vadChunksRef.current = [];
      vadSpeakingRef.current = false;
      vadSilenceFramesRef.current = 0;
      vadSpeechFramesRef.current = 0;
      serverlessAbortRef.current?.abort();
      serverlessAbortRef.current = null;
      serverlessBusyRef.current = false;
      setInteractionState("IDLE");
      setIsModelSpeaking(false);
      if (!preserveError) {
        setStatus("idle");
      }
    },
    [flushDrafts, stopPlaybackQueue, stopVideoStream]
  );

  useEffect(() => {
    return () => {
      cleanupSession(true);
    };
  }, [cleanupSession]);

  // Schedule incoming 24kHz PCM chunks gaplessly via AudioContext
  const enqueuePcm24kAudio = useCallback((base64Audio: string) => {
    const ctx = outputCtxRef.current;
    const gainNode = outputGainRef.current;
    if (!ctx || !gainNode) return;
    if (ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }

    const float32 = pcm24kBase64ToFloat32(base64Audio);
    if (float32.length === 0) return;

    const audioBuffer = ctx.createBuffer(1, float32.length, 24000);
    audioBuffer.copyToChannel(float32, 0);

    const source = ctx.createBufferSource();
    source.buffer = audioBuffer;
    source.connect(gainNode);

    const now = ctx.currentTime;
    const startAt = Math.max(now + 0.015, nextStartTimeRef.current);
    source.start(startAt);
    nextStartTimeRef.current = startAt + audioBuffer.duration;

    activeSourcesRef.current.add(source);
    setIsModelSpeaking(true);

    source.onended = () => {
      activeSourcesRef.current.delete(source);
      if (activeSourcesRef.current.size === 0) {
        setIsModelSpeaking(false);
      }
    };
  }, []);

  // Play decoded WAV reply through outputGainRef (feeds the 60fps acoustic orb)
  const playWavBase64 = useCallback(async (base64Wav: string) => {
    const ctx = outputCtxRef.current;
    const gainNode = outputGainRef.current;
    if (!ctx || !gainNode || !base64Wav) return;
    if (ctx.state === "suspended") {
      await ctx.resume().catch(() => {});
    }
    try {
      const binary = atob(base64Wav);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i += 1) {
        bytes[i] = binary.charCodeAt(i);
      }
      const audioBuffer = await ctx.decodeAudioData(bytes.buffer.slice(0));
      const source = ctx.createBufferSource();
      source.buffer = audioBuffer;
      source.connect(gainNode);

      const now = ctx.currentTime;
      const startAt = Math.max(now + 0.02, nextStartTimeRef.current);
      source.start(startAt);
      nextStartTimeRef.current = startAt + audioBuffer.duration;

      activeSourcesRef.current.add(source);
      setIsModelSpeaking(true);
      source.onended = () => {
        activeSourcesRef.current.delete(source);
        if (activeSourcesRef.current.size === 0) {
          setIsModelSpeaking(false);
        }
      };
    } catch {
      // Ignore audio decode issues; transcript is already displayed
    }
  }, []);

  const captureCurrentVideoFrameBase64 = useCallback((): string | undefined => {
    const video = videoElRef.current;
    if (!video || video.videoWidth === 0 || video.videoHeight === 0) {
      return undefined;
    }
    if (!captureCanvasRef.current) {
      captureCanvasRef.current = document.createElement("canvas");
    }
    const canvas = captureCanvasRef.current;
    const scale = Math.min(1, 640 / video.videoWidth);
    canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
    canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
    const ctx2d = canvas.getContext("2d");
    if (!ctx2d) return undefined;
    ctx2d.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL("image/jpeg", 0.72);
    return dataUrl.split(",")[1] || undefined;
  }, []);

  const submitServerlessVoiceTurn = useCallback(
    async (opts: { audioBase64?: string; text?: string }) => {
      if (serverlessBusyRef.current) return;
      serverlessBusyRef.current = true;
      serverlessAbortRef.current?.abort();
      const controller = new AbortController();
      serverlessAbortRef.current = controller;
      setInteractionState("IN_PROGRESS");
      setError(null);
      if (opts.audioBase64 && !opts.text) {
        setLiveUserText("Transcribing…");
      }

      try {
        const recentHistory = timelineRef.current
          .filter(
            (e): e is Extract<TimelineEntry, { kind: "message" }> =>
              e.kind === "message"
          )
          .slice(-8)
          .map((e) => ({ role: e.role, text: e.text }));

        const videoBase64 = captureCurrentVideoFrameBase64();
        await streamLiveVoiceTurn(
          {
            audioBase64: opts.audioBase64,
            mimeType: "audio/wav",
            text: opts.text,
            videoBase64,
            videoMimeType: videoBase64 ? "image/jpeg" : undefined,
            history: recentHistory,
            voiceName: selectedVoiceRef.current,
            systemInstruction: buildSystemInstruction(
              personaIdRef.current,
              customInstructionRef.current
            ),
            enableTools: enableToolsRef.current,
          },
          {
            onTranscript: (transcriptText) => {
              if (!opts.text && transcriptText.trim()) {
                liveUserTextRef.current = transcriptText.trim();
                setLiveUserText(liveUserTextRef.current);
              }
            },
            onTextDelta: (delta) => {
              if (liveUserTextRef.current.trim()) {
                flushDrafts("user");
              } else {
                setLiveUserText("");
              }
              liveModelTextRef.current += delta;
              setLiveModelText(liveModelTextRef.current);
            },
            onTools: (toolEvents) => {
              const stamp = nowTimeLabel();
              const toolEntries: TimelineEntry[] = [];
              for (const ev of toolEvents) {
                if (ev.name === "save_memory" && ev.args?.fact) {
                  const fact = String(ev.args.fact);
                  onAddMemoryRef.current("fact", fact, "agent-tool");
                  toolEntries.push({
                    id: crypto.randomUUID(),
                    kind: "memory",
                    category: "fact",
                    content: fact,
                    timestamp: stamp,
                  });
                } else if (ev.name === "handoff_to_studio" && ev.args?.studio) {
                  const rawStudio = String(ev.args.studio);
                  const prompt = String(ev.args.prompt || "");
                  if (["image", "video", "audio"].includes(rawStudio)) {
                    toolEntries.push({
                      id: crypto.randomUUID(),
                      kind: "handoff",
                      studio: rawStudio as "image" | "video" | "audio",
                      title: `Open ${rawStudio} Studio`,
                      prompt,
                      timestamp: stamp,
                    });
                  }
                }
              }
              if (toolEntries.length > 0) {
                setTimeline((prev) => [...prev, ...toolEntries]);
              }
            },
            onAudio: (audioBase64) => {
              void playWavBase64(audioBase64);
            },
            onDone: () => {
              flushDrafts("both");
            },
          },
          controller.signal
        );
      } catch (err) {
        if ((err as Error).name !== "AbortError") {
          setLiveUserText("");
          setError(
            err instanceof Error
              ? err.message
              : "Unable to complete live voice turn."
          );
        }
      } finally {
        if (serverlessAbortRef.current === controller) {
          serverlessAbortRef.current = null;
        }
        serverlessBusyRef.current = false;
        setInteractionState("IDLE");
      }
    },
    [
      buildSystemInstruction,
      captureCurrentVideoFrameBase64,
      flushDrafts,
      playWavBase64,
    ]
  );

  // Start Live Voice Session (WebSocket primary with automatic Serverless HTTP Voice fallback)
  const handleStartSession = async () => {
    setError(null);
    setContextNotice(null);
    setStatus("connecting");
    setInteractionState("IDLE");
    transportModeRef.current = "ws";

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          sampleRate: 16000,
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      micStreamRef.current = stream;

      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;

      const inputCtx = new AudioCtx({ sampleRate: 16000 });
      const outputCtx = new AudioCtx({ sampleRate: 24000 });
      inputCtxRef.current = inputCtx;
      outputCtxRef.current = outputCtx;
      nextStartTimeRef.current = outputCtx.currentTime;

      const gainNode = outputCtx.createGain();
      gainNode.gain.value = 1;
      const analyser = outputCtx.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.78;
      gainNode.connect(analyser);
      analyser.connect(outputCtx.destination);
      outputGainRef.current = gainNode;
      outputAnalyserRef.current = analyser;

      const activateServerlessFallback = () => {
        if (transportModeRef.current === "serverless" && isReadyRef.current) {
          return;
        }
        if (connectTimeoutRef.current !== null) {
          window.clearTimeout(connectTimeoutRef.current);
          connectTimeoutRef.current = null;
        }
        if (wsRef.current) {
          const oldWs = wsRef.current;
          wsRef.current = null;
          try {
            oldWs.onopen = null;
            oldWs.onmessage = null;
            oldWs.onerror = null;
            oldWs.onclose = null;
            oldWs.close();
          } catch {
            // Ignore
          }
        }
        transportModeRef.current = "serverless";
        isReadyRef.current = true;
        setError(null);
        setStatus("live");
        setContextNotice("Cloud Voice Mode active — speak naturally and pause to send");
        window.setTimeout(() => setContextNotice(null), 5000);
      };

      const wsUrl = getLiveVoiceWsUrl();
      if (/\.vercel\.app\b/i.test(wsUrl)) {
        activateServerlessFallback();
      } else {
        const ws = new WebSocket(wsUrl);
        wsRef.current = ws;

        connectTimeoutRef.current = window.setTimeout(() => {
          if (!isReadyRef.current && wsRef.current === ws) {
            activateServerlessFallback();
          }
        }, 4500);

        ws.onopen = () => {
          if (connectTimeoutRef.current !== null) {
            window.clearTimeout(connectTimeoutRef.current);
            connectTimeoutRef.current = window.setTimeout(() => {
              if (!isReadyRef.current && wsRef.current === ws) {
                activateServerlessFallback();
              }
            }, 8000);
          }
          ws.send(
            JSON.stringify({
              type: "start",
              voiceName: selectedVoice,
              thinkingLevel,
              enableTools,
              proactiveVision,
              clientTimeZone: getClientTimeZone(),
              systemInstruction: buildSystemInstruction(
                personaId,
                customInstruction
              ),
            })
          );
        };

        ws.onmessage = (event) => {
          try {
            const msg = JSON.parse(String(event.data));
            if (msg.type === "ready") {
              if (connectTimeoutRef.current !== null) {
                window.clearTimeout(connectTimeoutRef.current);
                connectTimeoutRef.current = null;
              }
              transportModeRef.current = "ws";
              isReadyRef.current = true;
              setStatus("live");
            } else if (msg.type === "audio" && typeof msg.audio === "string") {
              enqueuePcm24kAudio(msg.audio);
            } else if (
              msg.type === "inputTranscript" &&
              typeof msg.text === "string"
            ) {
              if (liveModelTextRef.current.trim()) {
                flushDrafts("model");
              }
              liveUserTextRef.current += msg.text;
              setLiveUserText(liveUserTextRef.current);
            } else if (
              msg.type === "outputTranscript" &&
              typeof msg.text === "string"
            ) {
              if (liveUserTextRef.current.trim()) {
                flushDrafts("user");
              }
              liveModelTextRef.current += msg.text;
              setLiveModelText(liveModelTextRef.current);
            } else if (msg.type === "interrupted") {
              stopPlaybackQueue();
              flushDrafts("model");
            } else if (msg.type === "turnComplete") {
              flushDrafts("both");
            } else if (msg.type === "interactionStatus") {
              if (msg.status === "IN_PROGRESS" || msg.status === "IDLE") {
                setInteractionState(msg.status);
              }
            } else if (msg.type === "contextUpdated") {
              setContextNotice("Persona updated live");
              window.setTimeout(() => setContextNotice(null), 2600);
            } else if (msg.type === "toolEvent") {
              const stamp = nowTimeLabel();
              if (msg.tool === "save_memory" && msg.content) {
                const cat = (msg.category || "fact") as MemoryCategory;
                onAddMemoryRef.current(cat, String(msg.content), "agent-tool");
                setTimeline((prev) => [
                  ...prev,
                  {
                    id: crypto.randomUUID(),
                    kind: "memory",
                    category: cat,
                    content: String(msg.content),
                    timestamp: stamp,
                  },
                ]);
              } else if (msg.tool === "handoff_to_studio") {
                const studio = (
                  ["image", "video", "audio"].includes(msg.studio)
                    ? msg.studio
                    : "image"
                ) as "image" | "video" | "audio";
                setTimeline((prev) => [
                  ...prev,
                  {
                    id: crypto.randomUUID(),
                    kind: "handoff",
                    studio,
                    title: String(msg.title || "Creative Concept"),
                    prompt: String(msg.prompt || ""),
                    timestamp: stamp,
                  },
                ]);
              } else if (msg.tool === "get_current_datetime" && msg.result) {
                setTimeline((prev) => [
                  ...prev,
                  {
                    id: crypto.randomUUID(),
                    kind: "datetime",
                    result: String(msg.result),
                    timestamp: stamp,
                  },
                ]);
              }
            } else if (msg.type === "error") {
              if (!isReadyRef.current) {
                activateServerlessFallback();
              } else {
                setError(msg.message || "Live voice session error.");
                setStatus("error");
                cleanupSession(true);
              }
            } else if (msg.type === "closed") {
              if (isReadyRef.current) {
                cleanupSession(false);
              }
            }
          } catch {
            // Ignore malformed WS payloads
          }
        };

        ws.onerror = () => {
          if (!isReadyRef.current) {
            activateServerlessFallback();
          }
        };

        ws.onclose = () => {
          if (wsRef.current !== ws) return;
          if (isReadyRef.current) {
            cleanupSession(false);
          } else if (statusRef.current === "connecting") {
            activateServerlessFallback();
          }
        };
      }

      // Wire 16kHz PCM microphone capture (supports both WS streaming & fast Serverless VAD capture)
      const micSource = inputCtx.createMediaStreamSource(stream);
      const processor = inputCtx.createScriptProcessor(2048, 1, 1);
      processorRef.current = processor;

      processor.onaudioprocess = (e) => {
        if (!isReadyRef.current || isMutedRef.current) {
          micLevelRef.current = 0;
          return;
        }

        const inputData = e.inputBuffer.getChannelData(0);
        let sum = 0;
        for (let i = 0; i < inputData.length; i += 1) {
          sum += inputData[i] * inputData[i];
        }
        const rms = Math.sqrt(sum / inputData.length);
        micLevelRef.current = Math.min(1, rms * 5.2);

        if (transportModeRef.current === "ws") {
          const socket = wsRef.current;
          if (!socket || socket.readyState !== WebSocket.OPEN) return;
          const base64Pcm = float32ToPcm16Base64(inputData);
          socket.send(JSON.stringify({ audio: base64Pcm }));
          return;
        }

        // Serverless Voice Activity Detection (2048 samples @ 16kHz ≈ 0.128s per frame)
        if (serverlessBusyRef.current) return;

        const SPEECH_RMS = 0.018;
        const BARGE_IN_RMS = 0.055;
        if (rms > SPEECH_RMS) {
          if (activeSourcesRef.current.size > 0 && rms > BARGE_IN_RMS) {
            stopPlaybackQueue();
          }
          if (!vadSpeakingRef.current && activeSourcesRef.current.size === 0) {
            vadSpeakingRef.current = true;
            vadChunksRef.current = [];
            vadSpeechFramesRef.current = 0;
            vadSilenceFramesRef.current = 0;
          }
          if (vadSpeakingRef.current) {
            vadChunksRef.current.push(new Float32Array(inputData));
            vadSpeechFramesRef.current += 1;
            vadSilenceFramesRef.current = 0;
          }
        } else if (vadSpeakingRef.current) {
          vadChunksRef.current.push(new Float32Array(inputData));
          vadSilenceFramesRef.current += 1;
        }

        const shouldFlush =
          vadSpeakingRef.current &&
          ((vadSilenceFramesRef.current >= 4 && vadSpeechFramesRef.current >= 3) ||
            vadChunksRef.current.length >= 88);

        if (shouldFlush) {
          const captured = vadChunksRef.current;
          vadChunksRef.current = [];
          vadSpeakingRef.current = false;
          vadSilenceFramesRef.current = 0;
          vadSpeechFramesRef.current = 0;
          const wavBase64 = float32ChunksToWavBase64(
            captured,
            inputCtx.sampleRate || 16000
          );
          if (wavBase64) {
            void submitServerlessVoiceTurn({ audioBase64: wavBase64 });
          }
        }
      };

      const silentGain = inputCtx.createGain();
      silentGain.gain.value = 0;
      micSource.connect(processor);
      processor.connect(silentGain);
      silentGain.connect(inputCtx.destination);
    } catch (err) {
      const detail =
        err instanceof Error
          ? err.message
          : "Microphone access was denied or unavailable.";
      setError(detail);
      setStatus("error");
      cleanupSession(true);
    }
  };

  // Switch persona mid-session via sendContextUpdate without disconnecting
  const handleSelectPersona = (nextPersonaId: string) => {
    setPersonaId(nextPersonaId);
    if (status === "live") {
      if (
        transportModeRef.current === "ws" &&
        wsRef.current &&
        wsRef.current.readyState === WebSocket.OPEN
      ) {
        wsRef.current.send(
          JSON.stringify({
            type: "context_update",
            clientTimeZone: getClientTimeZone(),
            systemInstruction: buildSystemInstruction(
              nextPersonaId,
              customInstruction
            ),
          })
        );
      } else if (transportModeRef.current === "serverless") {
        setContextNotice("Persona updated live");
        window.setTimeout(() => setContextNotice(null), 2400);
      }
    }
  };

  const handleApplyCustomInstructionLive = () => {
    if (status === "live") {
      if (
        transportModeRef.current === "ws" &&
        wsRef.current &&
        wsRef.current.readyState === WebSocket.OPEN
      ) {
        wsRef.current.send(
          JSON.stringify({
            type: "context_update",
            clientTimeZone: getClientTimeZone(),
            systemInstruction: buildSystemInstruction(
              personaId,
              customInstruction
            ),
          })
        );
      } else if (transportModeRef.current === "serverless") {
        setContextNotice("Custom direction applied live");
        window.setTimeout(() => setContextNotice(null), 2400);
      }
    }
  };

  // Toggle Camera or Screen Share streaming at <= 1 FPS (640px max JPEG)
  const handleToggleVideo = async (mode: "camera" | "screen") => {
    if (videoMode === mode) {
      stopVideoStream();
      return;
    }

    stopVideoStream();

    try {
      const stream =
        mode === "camera"
          ? await navigator.mediaDevices.getUserMedia({
              video: {
                width: { ideal: 640 },
                height: { ideal: 480 },
                facingMode: "user",
              },
              audio: false,
            })
          : await navigator.mediaDevices.getDisplayMedia({
              video: {
                width: { ideal: 1280 },
                height: { ideal: 720 },
              },
              audio: false,
            });

      videoStreamRef.current = stream;
      setVideoMode(mode);

      const [track] = stream.getVideoTracks();
      if (track) {
        track.onended = () => {
          stopVideoStream();
        };
      }

      // Attach stream once video element mounts
      window.setTimeout(() => {
        if (videoElRef.current && videoStreamRef.current) {
          videoElRef.current.srcObject = videoStreamRef.current;
          videoElRef.current.play().catch(() => {});
        }
      }, 40);

      // Stream 1 FPS JPEG frames over WebSocket
      videoIntervalRef.current = window.setInterval(() => {
        if (!isReadyRef.current) return;
        const socket = wsRef.current;
        const video = videoElRef.current;
        if (
          !socket ||
          socket.readyState !== WebSocket.OPEN ||
          !video ||
          video.videoWidth === 0 ||
          video.videoHeight === 0
        ) {
          return;
        }

        if (!captureCanvasRef.current) {
          captureCanvasRef.current = document.createElement("canvas");
        }
        const canvas = captureCanvasRef.current;
        const maxWidth = 640;
        const scale = Math.min(1, maxWidth / video.videoWidth);
        canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
        canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
        const ctx2d = canvas.getContext("2d");
        if (!ctx2d) return;

        ctx2d.drawImage(video, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL("image/jpeg", 0.72);
        const base64 = dataUrl.split(",")[1];
        if (base64) {
          socket.send(JSON.stringify({ video: base64 }));
        }
      }, 1000);
    } catch (err) {
      if (err instanceof Error && err.name !== "AbortError") {
        setError(
          mode === "camera"
            ? "Camera access was denied or unavailable."
            : "Screen sharing permission was canceled or unavailable."
        );
      }
      stopVideoStream();
    }
  };

  // Send mid-call text prompt over Live API (supports WS and Serverless mode)
  const handleSendText = (e?: React.FormEvent) => {
    e?.preventDefault();
    const clean = textInput.trim();
    if (!clean || status !== "live") return;

    if (transportModeRef.current === "serverless") {
      onCommitTurnRef.current?.("user", clean);
      setTimeline((prev) => [
        ...prev,
        {
          id: crypto.randomUUID(),
          kind: "message",
          role: "user",
          text: clean,
          timestamp: nowTimeLabel(),
        },
      ]);
      setTextInput("");
      void submitServerlessVoiceTurn({ text: clean });
      return;
    }

    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
      return;
    }

    wsRef.current.send(JSON.stringify({ text: clean }));
    onCommitTurnRef.current?.("user", clean);
    setTimeline((prev) => [
      ...prev,
      {
        id: crypto.randomUUID(),
        kind: "message",
        role: "user",
        text: clean,
        timestamp: nowTimeLabel(),
      },
    ]);
    setTextInput("");
  };

  // Copy transcript to clipboard
  const handleCopyTranscript = async () => {
    const lines = timeline
      .map((item) => {
        if (item.kind === "message") {
          return `[${item.timestamp}] ${
            item.role === "user" ? "You" : "Metis"
          }: ${item.text}`;
        }
        if (item.kind === "memory") {
          return `[${item.timestamp}] Saved Memory (${item.category}): ${item.content}`;
        }
        if (item.kind === "handoff") {
          return `[${item.timestamp}] Studio Handoff (${item.studio}): ${item.title} — ${item.prompt}`;
        }
        return `[${item.timestamp}] Time: ${item.result}`;
      })
      .join("\n\n");

    if (!lines) return;
    try {
      await navigator.clipboard.writeText(lines);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  // Real-time 60fps HTML5 Canvas Acoustic Orb visualizer
  useEffect(() => {
    const canvas = orbCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let rafId = 0;
    let phase = 0;
    let smoothOutput = 0;
    let smoothInput = 0;
    const freqData = new Uint8Array(128);

    const draw = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      const targetW = Math.max(1, Math.floor(rect.width * dpr));
      const targetH = Math.max(1, Math.floor(rect.height * dpr));
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      ctx.save();
      ctx.scale(dpr, dpr);
      const w = rect.width;
      const h = rect.height;
      const cx = w / 2;
      const cy = h / 2;

      ctx.clearRect(0, 0, w, h);

      // Sample live output analyser energy
      let rawOut = 0;
      const analyser = outputAnalyserRef.current;
      if (analyser && activeSourcesRef.current.size > 0) {
        analyser.getByteFrequencyData(freqData);
        let total = 0;
        const bins = 48;
        for (let i = 0; i < bins; i += 1) {
          total += freqData[i];
        }
        rawOut = Math.min(1, total / (bins * 135));
      }

      const rawIn = isMutedRef.current ? 0 : micLevelRef.current;
      smoothOutput += (rawOut - smoothOutput) * 0.22;
      smoothInput += (rawIn - smoothInput) * 0.24;

      const isLive = statusRef.current === "live";
      const isThinking = interactionRef.current === "IN_PROGRESS";
      const energy = Math.max(smoothOutput, smoothInput * 0.85);
      phase += isLive ? 0.028 + energy * 0.065 : 0.014;

      const isDark = document.documentElement.classList.contains("dark");
      const baseRadius = Math.min(w, h) * 0.23;

      // Ambient radial aura
      const auraRadius = baseRadius * (1.85 + energy * 0.85);
      const aura = ctx.createRadialGradient(cx, cy, baseRadius * 0.2, cx, cy, auraRadius);
      if (isLive) {
        aura.addColorStop(
          0,
          smoothOutput > 0.06
            ? "rgba(229, 169, 59, 0.34)"
            : isThinking
              ? "rgba(245, 158, 11, 0.28)"
              : "rgba(229, 169, 59, 0.18)"
        );
        aura.addColorStop(0.55, "rgba(229, 169, 59, 0.07)");
        aura.addColorStop(1, "rgba(229, 169, 59, 0)");
      } else {
        aura.addColorStop(
          0,
          isDark ? "rgba(229, 169, 59, 0.14)" : "rgba(217, 119, 6, 0.12)"
        );
        aura.addColorStop(1, "rgba(229, 169, 59, 0)");
      }
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(cx, cy, auraRadius, 0, Math.PI * 2);
      ctx.fill();

      // Organic harmonic rings
      const ringCount = 3;
      for (let r = 0; r < ringCount; r += 1) {
        const ringBase = baseRadius * (1.06 + r * 0.22) + energy * (12 + r * 9);
        const points = 96;
        ctx.beginPath();
        for (let i = 0; i <= points; i += 1) {
          const angle = (i / points) * Math.PI * 2;
          const wave1 = Math.sin(angle * (3 + r) + phase * (1.2 + r * 0.35));
          const wave2 = Math.cos(angle * (5 - r) - phase * 0.9);
          const amp = isLive
            ? 2.2 + energy * (13 - r * 2) + (isThinking ? 3.5 : 0)
            : 1.5;
          const rad = ringBase + (wave1 * 0.65 + wave2 * 0.35) * amp;
          const x = cx + Math.cos(angle) * rad;
          const y = cy + Math.sin(angle) * rad;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();
        const alpha = isLive
          ? Math.max(0.12, 0.45 - r * 0.12 + energy * 0.35)
          : Math.max(0.08, 0.22 - r * 0.06);
        ctx.strokeStyle = isDark
          ? `rgba(229, 169, 59, ${alpha.toFixed(3)})`
          : `rgba(180, 110, 14, ${alpha.toFixed(3)})`;
        ctx.lineWidth = r === 0 ? 1.8 : 1.1;
        ctx.stroke();
      }

      // Core acoustic sphere
      const coreRadius = baseRadius * (0.94 + energy * 0.14);
      const coreGrad = ctx.createRadialGradient(
        cx - coreRadius * 0.28,
        cy - coreRadius * 0.28,
        coreRadius * 0.1,
        cx,
        cy,
        coreRadius
      );
      if (isLive) {
        coreGrad.addColorStop(0, "#F5CB76");
        coreGrad.addColorStop(0.55, "#E5A93B");
        coreGrad.addColorStop(1, isDark ? "#7C5214" : "#B46E0E");
      } else {
        coreGrad.addColorStop(0, isDark ? "#262C36" : "#E6E4DE");
        coreGrad.addColorStop(1, isDark ? "#13171E" : "#D4D1C8");
      }

      ctx.fillStyle = coreGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, coreRadius, 0, Math.PI * 2);
      ctx.fill();

      // Subtle inner specular rim
      ctx.strokeStyle = isLive
        ? "rgba(255, 245, 220, 0.45)"
        : isDark
          ? "rgba(255, 255, 255, 0.1)"
          : "rgba(20, 23, 29, 0.12)";
      ctx.lineWidth = 1;
      ctx.stroke();

      // Inner equalizer bars when live
      if (isLive) {
        const barCount = 9;
        const barWidth = 3;
        const gap = 4.5;
        const totalW = barCount * barWidth + (barCount - 1) * gap;
        const startX = cx - totalW / 2;
        ctx.fillStyle = "rgba(11, 13, 16, 0.72)";
        for (let i = 0; i < barCount; i += 1) {
          const distCenter = Math.abs(i - (barCount - 1) / 2) / ((barCount - 1) / 2);
          const falloff = 1 - distCenter * 0.55;
          const dynamicH =
            6 +
            falloff *
              (12 +
                energy * 34 * (0.65 + 0.35 * Math.sin(phase * 2.4 + i * 0.85)));
          const bx = startX + i * (barWidth + gap);
          const by = cy - dynamicH / 2;
          ctx.beginPath();
          ctx.roundRect(bx, by, barWidth, dynamicH, 2);
          ctx.fill();
        }
      }

      ctx.restore();
      rafId = window.requestAnimationFrame(draw);
    };

    rafId = window.requestAnimationFrame(draw);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  const activePersona = useMemo(
    () => VOICE_PERSONAS.find((p) => p.id === personaId) || VOICE_PERSONAS[0],
    [personaId]
  );

  const stageStatusLabel = useMemo(() => {
    if (status === "connecting") return "Connecting live audio channel...";
    if (status === "error") return "Connection interrupted";
    if (status !== "live") return "Ready for natural bidirectional voice";
    if (isMuted) return "Microphone muted";
    if (isModelSpeaking) return "Metis is speaking — speak anytime to interrupt";
    if (interactionState === "IN_PROGRESS") return "Reasoning...";
    return "Listening naturally";
  }, [status, isMuted, isModelSpeaking, interactionState]);

  const configPanel = (
    <div className="flex flex-col h-full bg-[#EFEFEC]/60 dark:bg-[#0E1116] border-r border-neutral-200 dark:border-white/8 overflow-y-auto">
      <div className="p-5 space-y-6">
        {/* Header */}
        <div>
          <div className="flex items-center gap-2 text-amber-700 dark:text-[#E5A93B] text-xs font-semibold uppercase tracking-wider">
            <Radio className="w-3.5 h-3.5" />
            <span>Live Voice Studio</span>
          </div>
          <h1 className="font-editorial text-2xl font-semibold text-neutral-900 dark:text-white mt-1">
            Voice Partner
          </h1>
          <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-1 leading-relaxed">
            Real-time speech-to-speech dialogue with live vision, memory vault recall, and instant studio handoffs.
          </p>
        </div>

        {/* Persona Selection (hot-swappable live!) */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <label className="text-xs font-semibold text-neutral-800 dark:text-neutral-200">
              Persona
            </label>
            {status === "live" && (
              <span className="text-[11px] text-amber-700 dark:text-[#E5A93B] font-medium">
                Live-switchable
              </span>
            )}
          </div>
          <div className="space-y-1.5">
            {VOICE_PERSONAS.map((p) => {
              const selected = p.id === personaId;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => handleSelectPersona(p.id)}
                  className={`w-full text-left px-3 py-2 rounded-lg border transition-colors cursor-pointer ${
                    selected
                      ? "bg-white dark:bg-[#171C24] border-amber-600/60 dark:border-[#E5A93B]/60 text-neutral-900 dark:text-white"
                      : "bg-white/50 dark:bg-[#12161D] border-neutral-200 dark:border-white/8 text-neutral-700 dark:text-neutral-300 hover:border-neutral-300 dark:hover:border-white/16"
                  }`}
                >
                  <p className="text-xs font-semibold">{p.label}</p>
                  <p className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5">
                    {p.subtitle}
                  </p>
                </button>
              );
            })}
          </div>

          <div className="pt-1">
            <div className="flex items-center justify-between mb-1">
              <label
                htmlFor="voice-custom-instruction"
                className="text-[11px] font-medium text-neutral-600 dark:text-neutral-400"
              >
                Custom direction (optional)
              </label>
              {status === "live" && customInstruction.trim() && (
                <button
                  type="button"
                  onClick={handleApplyCustomInstructionLive}
                  className="text-[11px] font-semibold text-amber-700 dark:text-[#E5A93B] hover:underline cursor-pointer"
                >
                  Apply live
                </button>
              )}
            </div>
            <textarea
              id="voice-custom-instruction"
              rows={2}
              value={customInstruction}
              onChange={(e) => setCustomInstruction(e.target.value)}
              placeholder="e.g. Speak in brief bullet points or respond in French..."
              className="w-full rounded-lg border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#13171F] px-3 py-2 text-xs text-neutral-900 dark:text-neutral-100 placeholder:text-neutral-400 dark:placeholder:text-neutral-500 focus:outline-none focus:border-amber-600/60 dark:focus:border-[#E5A93B]/60 resize-none"
            />
          </div>
        </div>

        {/* Dynamic Voice Catalog */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <label className="text-xs font-semibold text-neutral-800 dark:text-neutral-200">
              Voice
            </label>
            <span className="font-mono text-[11px] text-amber-700 dark:text-[#E5A93B]">
              {selectedVoice}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={voiceSearch}
                onChange={(e) => setVoiceSearch(e.target.value)}
                disabled={status === "live"}
                placeholder="Filter voices..."
                className="w-full pl-8 pr-2.5 py-1.5 rounded-lg border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#13171F] text-xs text-neutral-900 dark:text-neutral-100 placeholder:text-neutral-400 focus:outline-none focus:border-amber-600/60 dark:focus:border-[#E5A93B]/60 disabled:opacity-50"
              />
            </div>
            <select
              aria-label="Filter voice gender"
              value={voiceGender}
              disabled={status === "live"}
              onChange={(e) =>
                setVoiceGender(e.target.value as "" | "female" | "male")
              }
              className="px-2 py-1.5 rounded-lg border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#13171F] text-xs text-neutral-800 dark:text-neutral-200 focus:outline-none disabled:opacity-50"
            >
              <option value="">All</option>
              <option value="female">Female</option>
              <option value="male">Male</option>
            </select>
          </div>

          <div className="max-h-40 overflow-y-auto space-y-1 pr-0.5">
            {loadingVoices ? (
              <div className="flex items-center justify-center py-4 text-xs text-neutral-500 gap-2">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Loading voices...</span>
              </div>
            ) : (
              voices.slice(0, 24).map((voice) => {
                const isSelected = voice.id === selectedVoice;
                return (
                  <button
                    key={voice.id}
                    type="button"
                    disabled={status === "live"}
                    onClick={() => setSelectedVoice(voice.id)}
                    className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border text-left transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${
                      isSelected
                        ? "bg-white dark:bg-[#171C24] border-amber-600/60 dark:border-[#E5A93B]/60 text-neutral-900 dark:text-white"
                        : "bg-white/40 dark:bg-[#12161D]/80 border-transparent hover:border-neutral-200 dark:hover:border-white/10 text-neutral-700 dark:text-neutral-300"
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-medium truncate">
                        {voice.display_name}
                      </p>
                      {voice.description && (
                        <p className="text-[11px] text-neutral-500 dark:text-neutral-400 truncate">
                          {voice.description}
                        </p>
                      )}
                    </div>
                    {isSelected && (
                      <Volume2 className="w-3.5 h-3.5 shrink-0 text-amber-700 dark:text-[#E5A93B]" />
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Reasoning Depth */}
        <div className="space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-neutral-800 dark:text-neutral-200">
            <Brain className="w-3.5 h-3.5 text-amber-700 dark:text-[#E5A93B]" />
            <span>Reasoning Depth</span>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {REASONING_OPTIONS.map((opt) => {
              const selected = thinkingLevel === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  disabled={status === "live"}
                  onClick={() => setThinkingLevel(opt.id)}
                  className={`px-2.5 py-2 rounded-lg border text-left transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${
                    selected
                      ? "bg-white dark:bg-[#171C24] border-amber-600/60 dark:border-[#E5A93B]/60 text-neutral-900 dark:text-white"
                      : "bg-white/40 dark:bg-[#12161D] border-neutral-200 dark:border-white/8 text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white"
                  }`}
                >
                  <p className="text-xs font-semibold">{opt.label}</p>
                  <p className="text-[10px] text-neutral-500 mt-0.5">
                    {opt.hint}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Live Capabilities Toggles */}
        <div className="space-y-2.5 pt-2 border-t border-neutral-200 dark:border-white/8">
          <label className="flex items-start justify-between gap-3 cursor-pointer">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-neutral-800 dark:text-neutral-200 flex items-center gap-1.5">
                <Wrench className="w-3.5 h-3.5 text-amber-700 dark:text-[#E5A93B]" />
                <span>Live Agent Tools</span>
              </p>
              <p className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5">
                Save memories, launch studios, and check time mid-conversation.
              </p>
            </div>
            <input
              type="checkbox"
              checked={enableTools}
              disabled={status === "live"}
              onChange={(e) => setEnableTools(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded accent-[#E5A93B] cursor-pointer disabled:opacity-50"
            />
          </label>

          <label className="flex items-start justify-between gap-3 cursor-pointer">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-neutral-800 dark:text-neutral-200 flex items-center gap-1.5">
                <Eye className="w-3.5 h-3.5 text-amber-700 dark:text-[#E5A93B]" />
                <span>Proactive Vision</span>
              </p>
              <p className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5">
                Allow Metis to respond proactively to changes on camera or screen.
              </p>
            </div>
            <input
              type="checkbox"
              checked={proactiveVision}
              disabled={status === "live"}
              onChange={(e) => setProactiveVision(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded accent-[#E5A93B] cursor-pointer disabled:opacity-50"
            />
          </label>
        </div>

        {memories.length > 0 && (
          <div className="rounded-lg border border-neutral-200 dark:border-white/8 bg-white/60 dark:bg-[#12161D] px-3 py-2.5 text-[11px] text-neutral-600 dark:text-neutral-400">
            <span className="font-semibold text-neutral-800 dark:text-neutral-200">
              Memory Vault Active:
            </span>{" "}
            {memories.length} saved{" "}
            {memories.length === 1 ? "insight" : "insights"} automatically
            shared with your voice partner.
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="h-full w-full flex flex-col xl:flex-row overflow-hidden bg-[#F6F6F4] dark:bg-[#0B0D10]">
      {/* Desktop Left Config Rail */}
      <aside className="hidden xl:block w-[340px] shrink-0 h-full">
        {configPanel}
      </aside>

      {/* Mobile/Tablet Slide-Over Config Drawer */}
      {showMobileConfig && (
        <div className="fixed inset-0 z-40 xl:hidden flex">
          <div
            className="fixed inset-0 bg-black/50"
            onClick={() => setShowMobileConfig(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 w-[320px] max-w-[86vw] h-full bg-[#F6F6F4] dark:bg-[#0E1116]">
            {configPanel}
          </div>
        </div>
      )}

      {/* Main Live Acoustic Stage + Conversation Feed */}
      <div className="flex-1 min-w-0 flex flex-col h-full overflow-hidden">
        {/* Acoustic Orb Stage */}
        <section className="relative shrink-0 border-b border-neutral-200 dark:border-white/8 bg-gradient-to-b from-white/70 to-[#F6F6F4] dark:from-[#10141B] dark:to-[#0B0D10] px-4 sm:px-6 py-4 sm:py-5">
          {/* Top bar inside stage */}
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={() => setShowMobileConfig(true)}
                className="xl:hidden inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#151A22] text-xs font-medium text-neutral-700 dark:text-neutral-200 cursor-pointer"
              >
                <SlidersHorizontal className="w-3.5 h-3.5 text-amber-700 dark:text-[#E5A93B]" />
                <span>Voice & Persona</span>
              </button>

              <div className="min-w-0">
                <p className="text-xs font-semibold text-neutral-900 dark:text-white truncate">
                  {activePersona.label}{" "}
                  <span className="font-normal text-neutral-500">
                    · {selectedVoice}
                  </span>
                </p>
                <p className="text-[11px] text-neutral-500 dark:text-neutral-400 truncate">
                  {stageStatusLabel}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              {contextNotice && (
                <span className="text-[11px] font-medium text-amber-700 dark:text-[#E5A93B] bg-amber-500/10 px-2.5 py-1 rounded-md">
                  {contextNotice}
                </span>
              )}
              {status === "live" && (
                <span className="font-mono text-xs font-medium text-neutral-700 dark:text-neutral-300 tabular-nums px-2.5 py-1 rounded-md bg-white dark:bg-[#161B23] border border-neutral-200 dark:border-white/10">
                  {formatClock(elapsedSec)}
                </span>
              )}
              {onBackToText && (
                <button
                  type="button"
                  onClick={() => {
                    cleanupSession(false);
                    onBackToText();
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-200 dark:border-white/12 bg-white dark:bg-[#161B23] hover:border-amber-600/50 dark:hover:border-[#E5A93B]/50 text-xs font-semibold text-neutral-800 dark:text-neutral-200 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <MessageSquare className="w-3.5 h-3.5 text-amber-700 dark:text-[#E5A93B]" />
                  <span>Back to Text</span>
                </button>
              )}
            </div>
          </div>

          {/* Visualizer Canvas + Optional Live Video Preview */}
          <div className="relative flex flex-col items-center justify-center my-2">
            <div className="w-full max-w-[320px] h-[168px] sm:h-[192px] relative">
              <canvas
                ref={orbCanvasRef}
                className="w-full h-full block"
                aria-label="Live voice acoustic waveform visualizer"
              />
            </div>

            {/* Live Camera / Screen PiP Preview */}
            {videoMode !== "none" && (
              <div className="sm:absolute sm:right-2 sm:bottom-2 mt-2 sm:mt-0 w-44 aspect-video rounded-lg overflow-hidden border border-neutral-300 dark:border-white/15 bg-black shadow-lg">
                <video
                  ref={videoElRef}
                  muted
                  playsInline
                  autoPlay
                  className="w-full h-full object-cover"
                />
                <div className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-black/65 text-[10px] font-medium text-white flex items-center gap-1">
                  {videoMode === "camera" ? (
                    <>
                      <Camera className="w-2.5 h-2.5 text-[#E5A93B]" />
                      <span>Camera · 1 FPS</span>
                    </>
                  ) : (
                    <>
                      <Monitor className="w-2.5 h-2.5 text-[#E5A93B]" />
                      <span>Screen · 1 FPS</span>
                    </>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Primary Voice Control Dock */}
          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
            {status !== "live" ? (
              <button
                type="button"
                disabled={status === "connecting"}
                onClick={handleStartSession}
                className="inline-flex items-center gap-2.5 px-6 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 dark:bg-[#E5A93B] dark:hover:bg-[#efb951] text-white dark:text-[#0B0D10] text-sm font-semibold shadow-sm transition-colors cursor-pointer disabled:opacity-70"
              >
                {status === "connecting" ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Connecting...</span>
                  </>
                ) : (
                  <>
                    <Mic className="w-4 h-4" />
                    <span>Start Live Voice</span>
                  </>
                )}
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => setIsMuted((m) => !m)}
                  className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                    isMuted
                      ? "bg-red-500/10 border-red-500/40 text-red-600 dark:text-red-400"
                      : "bg-white dark:bg-[#161B24] border-neutral-200 dark:border-white/12 text-neutral-800 dark:text-neutral-100 hover:border-amber-600/50 dark:hover:border-[#E5A93B]/50"
                  }`}
                >
                  {isMuted ? (
                    <>
                      <MicOff className="w-4 h-4" />
                      <span>Muted</span>
                    </>
                  ) : (
                    <>
                      <Mic className="w-4 h-4 text-amber-700 dark:text-[#E5A93B]" />
                      <span>Mic On</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => handleToggleVideo("camera")}
                  className={`inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                    videoMode === "camera"
                      ? "bg-amber-500/15 border-amber-600/60 dark:border-[#E5A93B]/60 text-amber-800 dark:text-[#E5A93B]"
                      : "bg-white dark:bg-[#161B24] border-neutral-200 dark:border-white/12 text-neutral-700 dark:text-neutral-200 hover:border-neutral-300 dark:hover:border-white/20"
                  }`}
                >
                  {videoMode === "camera" ? (
                    <>
                      <CameraOff className="w-4 h-4" />
                      <span>Stop Camera</span>
                    </>
                  ) : (
                    <>
                      <Camera className="w-4 h-4" />
                      <span>Camera</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => handleToggleVideo("screen")}
                  className={`inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                    videoMode === "screen"
                      ? "bg-amber-500/15 border-amber-600/60 dark:border-[#E5A93B]/60 text-amber-800 dark:text-[#E5A93B]"
                      : "bg-white dark:bg-[#161B24] border-neutral-200 dark:border-white/12 text-neutral-700 dark:text-neutral-200 hover:border-neutral-300 dark:hover:border-white/20"
                  }`}
                >
                  {videoMode === "screen" ? (
                    <>
                      <MonitorOff className="w-4 h-4" />
                      <span>Stop Share</span>
                    </>
                  ) : (
                    <>
                      <Monitor className="w-4 h-4" />
                      <span>Share Screen</span>
                    </>
                  )}
                </button>

                {isModelSpeaking && (
                  <button
                    type="button"
                    onClick={stopPlaybackQueue}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-neutral-200 dark:border-white/12 bg-white dark:bg-[#161B24] text-xs font-semibold text-neutral-700 dark:text-neutral-200 hover:border-amber-600/50 transition-colors cursor-pointer"
                  >
                    <VolumeX className="w-4 h-4" />
                    <span>Interrupt</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => cleanupSession(false)}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold transition-colors cursor-pointer"
                >
                  <PhoneOff className="w-4 h-4" />
                  <span>End</span>
                </button>
              </>
            )}
          </div>

          {/* Error banner */}
          {error && (
            <div className="mt-3 max-w-2xl mx-auto flex items-start gap-2.5 rounded-lg border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span className="leading-relaxed">{error}</span>
            </div>
          )}
        </section>

        {/* Live Synchronized Transcript & Tool Feed */}
        <section className="flex-1 min-h-0 flex flex-col overflow-hidden">
          <div className="shrink-0 px-4 sm:px-6 py-2.5 border-b border-neutral-200/80 dark:border-white/6 flex items-center justify-between">
            <p className="text-xs font-semibold text-neutral-700 dark:text-neutral-300">
              Live Conversation
            </p>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={timeline.length === 0}
                onClick={handleCopyTranscript}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-200/60 dark:hover:bg-white/8 transition-colors cursor-pointer disabled:opacity-40"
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
                disabled={timeline.length === 0}
                onClick={() => setTimeline([])}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium text-neutral-600 dark:text-neutral-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-neutral-200/60 dark:hover:bg-white/8 transition-colors cursor-pointer disabled:opacity-40"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Clear</span>
              </button>
            </div>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 py-4 space-y-3">
            {timeline.length === 0 && !liveUserText && !liveModelText ? (
              <div className="h-full flex flex-col items-center justify-center text-center max-w-lg mx-auto py-6">
                <p className="font-editorial text-lg font-medium text-neutral-800 dark:text-neutral-200">
                  Speak naturally — interrupt anytime
                </p>
                <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1.5 leading-relaxed">
                  Start a live session to brainstorm aloud, share your camera or screen for real-time visual feedback, save memories by voice, or hand off creative briefs straight to Image, Video, or Audio Studio.
                </p>
                <div className="grid sm:grid-cols-3 gap-2.5 w-full mt-5 text-left">
                  <div className="rounded-lg border border-neutral-200 dark:border-white/8 bg-white dark:bg-[#13161C] p-3">
                    <p className="text-[11px] font-semibold text-amber-700 dark:text-[#E5A93B]">
                      Voice Memory
                    </p>
                    <p className="text-[11px] text-neutral-600 dark:text-neutral-400 mt-1">
                      “Remember that I prefer minimalist editorial aesthetics.”
                    </p>
                  </div>
                  <div className="rounded-lg border border-neutral-200 dark:border-white/8 bg-white dark:bg-[#13161C] p-3">
                    <p className="text-[11px] font-semibold text-amber-700 dark:text-[#E5A93B]">
                      Studio Handoff
                    </p>
                    <p className="text-[11px] text-neutral-600 dark:text-neutral-400 mt-1">
                      “Prepare a cinematic image prompt of a rainlit Kyoto alley.”
                    </p>
                  </div>
                  <div className="rounded-lg border border-neutral-200 dark:border-white/8 bg-white dark:bg-[#13161C] p-3">
                    <p className="text-[11px] font-semibold text-amber-700 dark:text-[#E5A93B]">
                      Live Vision
                    </p>
                    <p className="text-[11px] text-neutral-600 dark:text-neutral-400 mt-1">
                      Share your screen or camera and ask for instant critique.
                    </p>
                  </div>
                </div>
              </div>
            ) : (
              <>
                {timeline.map((entry) => {
                  if (entry.kind === "message") {
                    const isUser = entry.role === "user";
                    return (
                      <div
                        key={entry.id}
                        className={`flex ${
                          isUser ? "justify-end" : "justify-start"
                        }`}
                      >
                        <div
                          className={`max-w-[82%] sm:max-w-[74%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                            isUser
                              ? "bg-neutral-900 text-white dark:bg-[#1E242E] dark:text-neutral-100 rounded-br-sm"
                              : "bg-white dark:bg-[#13171F] border border-neutral-200 dark:border-white/10 text-neutral-800 dark:text-neutral-200 rounded-bl-sm"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-3 mb-1">
                            <span className="text-[10px] font-semibold uppercase tracking-wider opacity-65">
                              {isUser ? "You" : "Metis"}
                            </span>
                            <span className="text-[10px] font-mono opacity-50 tabular-nums">
                              {entry.timestamp}
                            </span>
                          </div>
                          <p className="whitespace-pre-wrap">{entry.text}</p>
                        </div>
                      </div>
                    );
                  }

                  if (entry.kind === "memory") {
                    return (
                      <div
                        key={entry.id}
                        className="max-w-xl rounded-xl border border-emerald-500/25 bg-emerald-500/8 px-3.5 py-2.5 flex items-start gap-2.5"
                      >
                        <BookmarkCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                            Saved to Memory Vault · {entry.category}
                          </p>
                          <p className="text-xs text-neutral-700 dark:text-neutral-300 mt-0.5">
                            {entry.content}
                          </p>
                        </div>
                      </div>
                    );
                  }

                  if (entry.kind === "handoff") {
                    const studioLabel =
                      entry.studio === "image"
                        ? "Image Studio"
                        : entry.studio === "video"
                          ? "Video Studio"
                          : "Audio Studio";
                    return (
                      <div
                        key={entry.id}
                        className="max-w-xl rounded-xl border border-amber-500/35 bg-amber-500/10 px-4 py-3 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 text-xs font-semibold text-amber-800 dark:text-[#E5A93B]">
                            <Sparkles className="w-3.5 h-3.5" />
                            <span>{entry.title}</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              cleanupSession(false);
                              onJumpToStudio(entry.studio, entry.prompt);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-amber-600 hover:bg-amber-700 dark:bg-[#E5A93B] dark:hover:bg-[#efb951] text-white dark:text-[#0B0D10] text-[11px] font-semibold transition-colors cursor-pointer"
                          >
                            <span>Open in {studioLabel}</span>
                            <ArrowUpRight className="w-3 h-3" />
                          </button>
                        </div>
                        <p className="text-xs text-neutral-700 dark:text-neutral-300 leading-relaxed">
                          {entry.prompt}
                        </p>
                      </div>
                    );
                  }

                  return (
                    <div
                      key={entry.id}
                      className="max-w-md rounded-xl border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#13171F] px-3.5 py-2 flex items-center gap-2 text-xs text-neutral-600 dark:text-neutral-300"
                    >
                      <Clock className="w-3.5 h-3.5 text-amber-700 dark:text-[#E5A93B] shrink-0" />
                      <span>{entry.result}</span>
                    </div>
                  );
                })}

                {/* Live streaming draft bubbles */}
                {liveUserText && (
                  <div className="flex justify-end">
                    <div className="max-w-[82%] sm:max-w-[74%] rounded-2xl rounded-br-sm px-4 py-2.5 text-sm leading-relaxed bg-neutral-900/80 dark:bg-[#1E242E]/80 text-white border border-dashed border-amber-500/40">
                      <p className="text-[10px] font-semibold uppercase tracking-wider opacity-65 mb-1">
                        You · Speaking
                      </p>
                      <p className="whitespace-pre-wrap">{liveUserText}</p>
                    </div>
                  </div>
                )}

                {liveModelText && (
                  <div className="flex justify-start">
                    <div className="max-w-[82%] sm:max-w-[74%] rounded-2xl rounded-bl-sm px-4 py-2.5 text-sm leading-relaxed bg-white dark:bg-[#13171F] border border-amber-500/40 text-neutral-800 dark:text-neutral-100">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-amber-700 dark:text-[#E5A93B] mb-1">
                        Metis · Speaking
                      </p>
                      <p className="whitespace-pre-wrap">{liveModelText}</p>
                    </div>
                  </div>
                )}
              </>
            )}
            <div ref={transcriptEndRef} />
          </div>

          {/* Mid-Call Text Prompt Input */}
          <form
            onSubmit={handleSendText}
            className="shrink-0 px-4 sm:px-6 py-3 border-t border-neutral-200 dark:border-white/8 bg-white/80 dark:bg-[#0E1116]"
          >
            <div className="flex items-center gap-2 max-w-3xl mx-auto">
              <input
                type="text"
                value={textInput}
                disabled={status !== "live"}
                onChange={(e) => setTextInput(e.target.value)}
                placeholder={
                  status === "live"
                    ? "Send a silent text note or paste context mid-call..."
                    : "Start a live voice session to talk or send mid-call text..."
                }
                className="flex-1 rounded-xl border border-neutral-200 dark:border-white/10 bg-[#F6F6F4] dark:bg-[#141820] px-3.5 py-2.5 text-xs sm:text-sm text-neutral-900 dark:text-neutral-100 placeholder:text-neutral-400 dark:placeholder:text-neutral-500 focus:outline-none focus:border-amber-600/60 dark:focus:border-[#E5A93B]/60 disabled:opacity-50"
              />
              <button
                type="submit"
                disabled={status !== "live" || !textInput.trim()}
                aria-label="Send message to live voice session"
                className="p-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 dark:bg-[#E5A93B] dark:hover:bg-[#efb951] text-white dark:text-[#0B0D10] transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <Send className="w-4 h-4" />
              </button>
            </div>
          </form>
        </section>
      </div>
    </div>
  );
}
