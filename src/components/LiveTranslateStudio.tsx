import {
  AlertCircle,
  Check,
  Copy,
  Languages,
  Loader2,
  Mic,
  MicOff,
  Square,
  Trash2,
  Volume2,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
  float32ChunksToWavBase64,
  getLiveTranslateWsUrl,
  streamLiveTranslateTurn,
} from "../lib/api";

const TARGET_LANGUAGES = [
  { code: "es", label: "Spanish (Español)" },
  { code: "fr", label: "French (Français)" },
  { code: "de", label: "German (Deutsch)" },
  { code: "ja", label: "Japanese (日本語)" },
  { code: "ko", label: "Korean (한국어)" },
  { code: "zh", label: "Mandarin Chinese (中文)" },
  { code: "hi", label: "Hindi (हिन्दी)" },
  { code: "ar", label: "Arabic (العربية)" },
  { code: "pt", label: "Portuguese (Português)" },
  { code: "it", label: "Italian (Italiano)" },
  { code: "ru", label: "Russian (Русский)" },
  { code: "nl", label: "Dutch (Nederlands)" },
  { code: "tr", label: "Turkish (Türkçe)" },
  { code: "vi", label: "Vietnamese (Tiếng Việt)" },
  { code: "th", label: "Thai (ไทย)" },
  { code: "id", label: "Indonesian (Bahasa Indonesia)" },
  { code: "pl", label: "Polish (Polski)" },
  { code: "sv", label: "Swedish (Svenska)" },
  { code: "en", label: "English" },
];

const VOICE_OPTIONS = [
  { id: "", label: "Mirror Speaker Voice (Default)" },
  { id: "Kore", label: "Kore (Warm, Clear)" },
  { id: "Puck", label: "Puck (Crisp, Upbeat)" },
  { id: "Zephyr", label: "Zephyr (Calm, Natural)" },
  { id: "Charon", label: "Charon (Deep, Measured)" },
  { id: "Fenrir", label: "Fenrir (Bold, Expressive)" },
  { id: "Aoede", label: "Aoede (Smooth, Articulate)" },
];

interface TranscriptTurn {
  id: string;
  input: string;
  output: string;
  timestamp: string;
}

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

export function LiveTranslateStudio() {
  const [targetLanguage, setTargetLanguage] = useState("es");
  const [voiceName, setVoiceName] = useState("");
  const [echoTargetLanguage, setEchoTargetLanguage] = useState(false);
  const [glossary, setGlossary] = useState("");

  const [status, setStatus] = useState<
    "idle" | "connecting" | "live" | "error"
  >("idle");
  const [isMuted, setIsMuted] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const [turns, setTurns] = useState<TranscriptTurn[]>([]);
  const [liveInput, setLiveInput] = useState("");
  const [liveOutput, setLiveOutput] = useState("");

  const wsRef = useRef<WebSocket | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const outputCtxRef = useRef<AudioContext | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const activeSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const nextStartTimeRef = useRef<number>(0);

  const isMutedRef = useRef(false);
  const isReadyRef = useRef(false);
  const transportModeRef = useRef<"ws" | "serverless">("ws");
  const connectTimeoutRef = useRef<number | null>(null);
  const liveInputRef = useRef("");
  const liveOutputRef = useRef("");
  const vadChunksRef = useRef<Float32Array[]>([]);
  const vadSpeakingRef = useRef(false);
  const vadSilenceFramesRef = useRef(0);
  const vadSpeechFramesRef = useRef(0);
  const serverlessBusyRef = useRef(false);
  const targetLangRef = useRef(targetLanguage);
  const voiceNameRef = useRef(voiceName);
  const echoTargetRef = useRef(echoTargetLanguage);
  const glossaryRef = useRef(glossary);

  useEffect(() => {
    isMutedRef.current = isMuted;
  }, [isMuted]);

  useEffect(() => {
    targetLangRef.current = targetLanguage;
  }, [targetLanguage]);

  useEffect(() => {
    voiceNameRef.current = voiceName;
  }, [voiceName]);

  useEffect(() => {
    echoTargetRef.current = echoTargetLanguage;
  }, [echoTargetLanguage]);

  useEffect(() => {
    glossaryRef.current = glossary;
  }, [glossary]);

  const stopPlaybackQueue = () => {
    for (const src of activeSourcesRef.current) {
      try {
        src.stop();
      } catch {
        // Already stopped
      }
    }
    activeSourcesRef.current.clear();
    if (outputCtxRef.current) {
      nextStartTimeRef.current = outputCtxRef.current.currentTime;
    } else {
      nextStartTimeRef.current = 0;
    }
  };

  const play24kPcmChunk = (base64: string) => {
    const ctx = outputCtxRef.current;
    if (!ctx) return;
    if (ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }
    const samples = pcm24kBase64ToFloat32(base64);
    if (samples.length === 0) return;

    const buffer = ctx.createBuffer(1, samples.length, 24000);
    buffer.copyToChannel(samples, 0);

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);

    const now = ctx.currentTime;
    const startAt = Math.max(now + 0.015, nextStartTimeRef.current);
    source.start(startAt);
    nextStartTimeRef.current = startAt + buffer.duration;

    activeSourcesRef.current.add(source);
    source.onended = () => {
      activeSourcesRef.current.delete(source);
    };
  };

  const flushCurrentTurn = () => {
    const inText = liveInputRef.current.trim();
    const outText = liveOutputRef.current.trim();
    if (inText || outText) {
      setTurns((prev) => [
        ...prev,
        {
          id: crypto.randomUUID(),
          input: inText,
          output: outText,
          timestamp: new Date().toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit",
          }),
        },
      ]);
    }
    liveInputRef.current = "";
    liveOutputRef.current = "";
    setLiveInput("");
    setLiveOutput("");
  };

  const cleanupSession = (nextStatus: "idle" | "error" = "idle") => {
    if (connectTimeoutRef.current !== null) {
      window.clearTimeout(connectTimeoutRef.current);
      connectTimeoutRef.current = null;
    }
    isReadyRef.current = false;
    stopPlaybackQueue();

    if (processorRef.current) {
      processorRef.current.disconnect();
      processorRef.current.onaudioprocess = null;
      processorRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
    if (inputCtxRef.current) {
      inputCtxRef.current.close().catch(() => {});
      inputCtxRef.current = null;
    }
    if (outputCtxRef.current) {
      outputCtxRef.current.close().catch(() => {});
      outputCtxRef.current = null;
    }
    if (wsRef.current) {
      try {
        if (wsRef.current.readyState === WebSocket.OPEN) {
          wsRef.current.send(JSON.stringify({ type: "stop" }));
        }
        wsRef.current.close();
      } catch {
        // Ignore close errors
      }
      wsRef.current = null;
    }

    flushCurrentTurn();
    setMicLevel(0);
    setStatus(nextStatus);
  };

  useEffect(() => {
    return () => {
      cleanupSession("idle");
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const playWavBase64 = async (base64Wav: string) => {
    const ctx = outputCtxRef.current;
    if (!ctx || !base64Wav) return;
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
      source.connect(ctx.destination);
      const now = ctx.currentTime;
      const startAt = Math.max(now + 0.02, nextStartTimeRef.current);
      source.start(startAt);
      nextStartTimeRef.current = startAt + audioBuffer.duration;
      activeSourcesRef.current.add(source);
      source.onended = () => {
        activeSourcesRef.current.delete(source);
      };
    } catch {
      // Transcript still displays cleanly even if audio decode fails
    }
  };

  const submitServerlessTranslateTurn = async (audioBase64: string) => {
    if (serverlessBusyRef.current) return;
    serverlessBusyRef.current = true;
    setError(null);
    setLiveInput("Translating speech…");
    try {
      const langCode = targetLangRef.current;
      const langLabel =
        TARGET_LANGUAGES.find((l) => l.code === langCode)?.label || langCode;
      await streamLiveTranslateTurn(
        {
          audioBase64,
          mimeType: "audio/wav",
          targetLanguageCode: langCode,
          targetLanguageLabel: langLabel,
          echoTargetLanguage: echoTargetRef.current,
          voiceName: voiceNameRef.current || "Kore",
          glossary: glossaryRef.current.trim(),
        },
        {
          onTranslation: (res) => {
            setLiveInput("");
            setLiveOutput("");
            if (res.sourceTranscript || res.translatedText) {
              setTurns((prev) => [
                ...prev,
                {
                  id: crypto.randomUUID(),
                  input: res.sourceTranscript || "—",
                  output: res.translatedText || "—",
                  timestamp: new Date().toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                    second: "2-digit",
                  }),
                },
              ]);
            }
          },
          onAudio: (audio) => {
            void playWavBase64(audio);
          },
        }
      );
    } catch (err) {
      setLiveInput("");
      setError(
        err instanceof Error ? err.message : "Live translation turn failed."
      );
    } finally {
      serverlessBusyRef.current = false;
    }
  };

  const handleStart = async () => {
    if (status === "connecting" || status === "live") return;
    setError(null);
    setStatus("connecting");
    transportModeRef.current = "ws";
    vadChunksRef.current = [];
    vadSpeakingRef.current = false;
    vadSilenceFramesRef.current = 0;
    vadSpeechFramesRef.current = 0;
    serverlessBusyRef.current = false;

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      mediaStreamRef.current = stream;

      const inputCtx = new AudioContext({ sampleRate: 16000 });
      const outputCtx = new AudioContext({ sampleRate: 24000 });
      inputCtxRef.current = inputCtx;
      outputCtxRef.current = outputCtx;
      nextStartTimeRef.current = outputCtx.currentTime;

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
      };

      const wsUrl = getLiveTranslateWsUrl();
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
              targetLanguageCode: targetLanguage,
              echoTargetLanguage,
              voiceName,
              glossary: glossary.trim(),
            })
          );
        };

        ws.onmessage = (event) => {
          try {
            const msg = JSON.parse(String(event.data)) as {
              type?: string;
              text?: string;
              audio?: string;
              message?: string;
              reason?: string;
            };

            if (msg.type === "ready") {
              if (connectTimeoutRef.current !== null) {
                window.clearTimeout(connectTimeoutRef.current);
                connectTimeoutRef.current = null;
              }
              transportModeRef.current = "ws";
              isReadyRef.current = true;
              setStatus("live");
            } else if (msg.type === "inputTranscript" && msg.text) {
              liveInputRef.current += msg.text;
              setLiveInput(liveInputRef.current);
            } else if (msg.type === "outputTranscript" && msg.text) {
              liveOutputRef.current += msg.text;
              setLiveOutput(liveOutputRef.current);
            } else if (msg.type === "audio" && msg.audio) {
              play24kPcmChunk(msg.audio);
            } else if (msg.type === "interrupted") {
              stopPlaybackQueue();
            } else if (msg.type === "turnComplete") {
              flushCurrentTurn();
            } else if (msg.type === "error") {
              if (!isReadyRef.current) {
                activateServerlessFallback();
              } else {
                setError(msg.message || "Live translation failed.");
                cleanupSession("error");
              }
            } else if (msg.type === "closed") {
              if (isReadyRef.current) {
                cleanupSession("idle");
              }
            }
          } catch {
            // Ignore malformed WS message
          }
        };

        ws.onerror = () => {
          if (!isReadyRef.current) {
            activateServerlessFallback();
          }
        };

        ws.onclose = () => {
          if (connectTimeoutRef.current !== null) {
            window.clearTimeout(connectTimeoutRef.current);
            connectTimeoutRef.current = null;
          }
          if (wsRef.current === ws) {
            wsRef.current = null;
            if (isReadyRef.current) {
              cleanupSession("idle");
            } else {
              activateServerlessFallback();
            }
          }
        };
      }

      const source = inputCtx.createMediaStreamSource(stream);
      const processor = inputCtx.createScriptProcessor(2048, 1, 1);
      processorRef.current = processor;

      processor.onaudioprocess = (e) => {
        const channel = e.inputBuffer.getChannelData(0);
        let peak = 0;
        let sum = 0;
        for (let i = 0; i < channel.length; i += 1) {
          const v = Math.abs(channel[i]);
          if (v > peak) peak = v;
          sum += channel[i] * channel[i];
        }
        const rms = Math.sqrt(sum / channel.length);
        setMicLevel(isMutedRef.current ? 0 : Math.min(100, Math.round(peak * 220)));

        if (!isReadyRef.current || isMutedRef.current) {
          return;
        }

        if (transportModeRef.current === "ws") {
          if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
            return;
          }
          const base64Pcm = float32ToPcm16Base64(channel);
          wsRef.current.send(JSON.stringify({ audio: base64Pcm }));
          return;
        }

        if (serverlessBusyRef.current) return;
        const SPEECH_RMS = 0.018;
        if (rms > SPEECH_RMS) {
          if (!vadSpeakingRef.current && activeSourcesRef.current.size === 0) {
            vadSpeakingRef.current = true;
            vadChunksRef.current = [];
            vadSpeechFramesRef.current = 0;
            vadSilenceFramesRef.current = 0;
          }
          if (vadSpeakingRef.current) {
            vadChunksRef.current.push(new Float32Array(channel));
            vadSpeechFramesRef.current += 1;
            vadSilenceFramesRef.current = 0;
          }
        } else if (vadSpeakingRef.current) {
          vadChunksRef.current.push(new Float32Array(channel));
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
            void submitServerlessTranslateTurn(wavBase64);
          }
        }
      };

      const silentGain = inputCtx.createGain();
      silentGain.gain.value = 0;
      source.connect(processor);
      processor.connect(silentGain);
      silentGain.connect(inputCtx.destination);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Microphone access or audio initialization failed."
      );
      cleanupSession("error");
    }
  };

  const targetLangLabel =
    TARGET_LANGUAGES.find((l) => l.code === targetLanguage)?.label ||
    targetLanguage;

  const isActive = status === "connecting" || status === "live";

  return (
    <div className="h-full overflow-y-auto px-4 sm:px-8 py-6">
      <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-[380px_1fr] gap-6 items-start">
        {/* Left Interpreter Controls */}
        <section className="rounded-xl border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#13161B] p-5 space-y-5">
          <div>
            <h2 className="font-editorial text-xl font-semibold text-neutral-900 dark:text-white">
              Live Translation
            </h2>
            <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
              Real-time speech-to-speech interpreter powered by{" "}
              <span className="font-mono">gemini-4-live-translate</span>
            </p>
          </div>

          <div className="space-y-3 text-xs">
            <div className="space-y-1.5">
              <label className="block font-medium text-neutral-700 dark:text-neutral-300">
                Translate Spoken Audio Into
              </label>
              <select
                value={targetLanguage}
                onChange={(e) => setTargetLanguage(e.target.value)}
                disabled={isActive}
                className="w-full rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#0E1116] px-3 py-2 text-neutral-900 dark:text-white focus:outline-none focus:border-[#E5A93B] disabled:opacity-60"
              >
                {TARGET_LANGUAGES.map((lang) => (
                  <option key={lang.code} value={lang.code}>
                    {lang.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="block font-medium text-neutral-700 dark:text-neutral-300">
                Output Voice
              </label>
              <select
                value={voiceName}
                onChange={(e) => setVoiceName(e.target.value)}
                disabled={isActive}
                className="w-full rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#0E1116] px-3 py-2 text-neutral-900 dark:text-white focus:outline-none focus:border-[#E5A93B] disabled:opacity-60"
              >
                {VOICE_OPTIONS.map((v) => (
                  <option key={v.id || "mirror"} value={v.id}>
                    {v.label}
                  </option>
                ))}
              </select>
            </div>

            <label className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#0E1116] cursor-pointer">
              <span className="font-medium text-neutral-800 dark:text-neutral-200">
                Echo target-language speech
              </span>
              <input
                type="checkbox"
                checked={echoTargetLanguage}
                onChange={(e) => setEchoTargetLanguage(e.target.checked)}
                disabled={isActive}
                className="accent-[#E5A93B]"
              />
            </label>

            <div className="space-y-1.5">
              <label className="block font-medium text-neutral-700 dark:text-neutral-300">
                Optional Domain Glossary
              </label>
              <input
                type="text"
                value={glossary}
                onChange={(e) => setGlossary(e.target.value)}
                disabled={isActive}
                placeholder="e.g. Metis, Kubernetes, GAAP, brand names..."
                className="w-full rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#0E1116] px-3 py-2 text-neutral-900 dark:text-white focus:outline-none focus:border-[#E5A93B] disabled:opacity-60"
              />
            </div>
          </div>

          {error && (
            <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 flex items-start gap-2.5 text-xs text-red-700 dark:text-red-300">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <p className="leading-relaxed">{error}</p>
            </div>
          )}

          {/* Live Mic Meter */}
          <div className="rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#0D1014] p-3 space-y-2">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-medium text-neutral-700 dark:text-neutral-300 inline-flex items-center gap-1.5">
                <Volume2 className="w-3.5 h-3.5 text-amber-700 dark:text-[#E5A93B]" />
                <span>
                  {status === "live"
                    ? isMuted
                      ? "Microphone Muted"
                      : "Streaming 16kHz PCM → 24kHz Audio"
                    : status === "connecting"
                      ? "Connecting to Live Translate…"
                      : "Ready to interpret"}
                </span>
              </span>
              <span className="font-mono text-neutral-500 tabular-nums">
                {micLevel}%
              </span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-neutral-200 dark:bg-white/10 overflow-hidden">
              <div
                className="h-full rounded-full bg-amber-600 dark:bg-[#E5A93B] transition-all duration-75"
                style={{ width: `${micLevel}%` }}
              />
            </div>
          </div>

          {/* Primary Controls */}
          <div className="flex gap-2">
            {!isActive ? (
              <button
                type="button"
                onClick={handleStart}
                className="flex-1 py-2.5 px-4 rounded-lg bg-[#D97706] dark:bg-[#E5A93B] text-white dark:text-[#101216] text-sm font-semibold hover:opacity-90 transition-opacity inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Mic className="w-4 h-4" />
                <span>Start Live Translation</span>
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => setIsMuted((m) => !m)}
                  className="px-3.5 py-2.5 rounded-lg border border-neutral-300 dark:border-white/15 bg-white dark:bg-[#161A21] text-xs font-semibold text-neutral-800 dark:text-neutral-200 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  {isMuted ? (
                    <>
                      <MicOff className="w-4 h-4 text-red-500" />
                      <span>Unmute</span>
                    </>
                  ) : (
                    <>
                      <Mic className="w-4 h-4 text-amber-700 dark:text-[#E5A93B]" />
                      <span>Mute</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => cleanupSession("idle")}
                  className="flex-1 py-2.5 px-4 rounded-lg bg-red-600 hover:bg-red-700 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  {status === "connecting" ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Square className="w-3.5 h-3.5 fill-current" />
                  )}
                  <span>End Session</span>
                </button>
              </>
            )}
          </div>
        </section>

        {/* Right Dual-Pane Live Transcript */}
        <section className="rounded-xl border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#13161B] min-h-[560px] flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 border-b border-neutral-200 dark:border-white/10">
            <div className="text-xs text-neutral-500 dark:text-neutral-400">
              <span className="font-medium text-neutral-800 dark:text-neutral-200">
                Live Interpreter Feed
              </span>
              <span className="mx-1.5" aria-hidden="true">
                ·
              </span>
              <span>Auto-detect → {targetLangLabel}</span>
            </div>

            {(turns.length > 0 || liveInput || liveOutput) && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={async () => {
                    const text = turns
                      .map(
                        (t) =>
                          `[${t.timestamp}]\nOriginal: ${t.input}\nTranslation: ${t.output}`
                      )
                      .join("\n\n");
                    await navigator.clipboard.writeText(text).catch(() => {});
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
                  onClick={() => {
                    setTurns([]);
                    liveInputRef.current = "";
                    liveOutputRef.current = "";
                    setLiveInput("");
                    setLiveOutput("");
                  }}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs text-neutral-500 hover:text-red-500 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Clear</span>
                </button>
              </div>
            )}
          </div>

          <div className="p-5 flex-1 space-y-4 overflow-y-auto">
            {turns.length === 0 && !liveInput && !liveOutput ? (
              <div className="py-24 max-w-md mx-auto text-center space-y-2.5">
                <Languages className="w-8 h-8 mx-auto text-neutral-400 dark:text-neutral-600" />
                <p className="font-editorial text-xl text-neutral-800 dark:text-neutral-200">
                  Speak naturally for instant voice translation
                </p>
                <p className="text-xs text-neutral-500 dark:text-neutral-400 leading-relaxed">
                  Click <strong>Start Live Translation</strong>, speak into your
                  microphone in any language, and hear real-time translated
                  speech played back with synchronized transcripts.
                </p>
              </div>
            ) : (
              <>
                {turns.map((turn) => (
                  <div
                    key={turn.id}
                    className="grid grid-cols-1 md:grid-cols-2 gap-3 rounded-xl border border-neutral-200 dark:border-white/10 bg-neutral-50/70 dark:bg-[#0D1014] p-4"
                  >
                    <div className="space-y-1">
                      <p className="text-[11px] font-medium text-neutral-500 flex items-center justify-between">
                        <span>Spoken Input</span>
                        <span className="font-mono tabular-nums">
                          {turn.timestamp}
                        </span>
                      </p>
                      <p className="text-sm text-neutral-800 dark:text-neutral-200 leading-relaxed">
                        {turn.input || "—"}
                      </p>
                    </div>
                    <div className="space-y-1 md:border-l md:border-neutral-200 md:dark:border-white/10 md:pl-3">
                      <p className="text-[11px] font-medium text-amber-700 dark:text-[#E5A93B]">
                        {targetLangLabel}
                      </p>
                      <p className="text-sm font-medium text-neutral-900 dark:text-white leading-relaxed">
                        {turn.output || "—"}
                      </p>
                    </div>
                  </div>
                ))}

                {(liveInput || liveOutput) && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 rounded-xl border border-amber-600/40 dark:border-[#E5A93B]/45 bg-amber-500/5 dark:bg-[#E5A93B]/10 p-4">
                    <div className="space-y-1">
                      <p className="text-[11px] font-medium text-neutral-500">
                        Listening…
                      </p>
                      <p className="text-sm text-neutral-800 dark:text-neutral-200 leading-relaxed">
                        {liveInput || "…"}
                      </p>
                    </div>
                    <div className="space-y-1 md:border-l md:border-amber-600/20 md:dark:border-[#E5A93B]/20 md:pl-3">
                      <p className="text-[11px] font-medium text-amber-700 dark:text-[#E5A93B]">
                        Translating Live…
                      </p>
                      <p className="text-sm font-medium text-neutral-900 dark:text-white leading-relaxed">
                        {liveOutput || "…"}
                      </p>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
