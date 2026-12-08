import {
  AlertCircle,
  Check,
  Copy,
  Download,
  FileAudio,
  Headphones,
  Loader2,
  Mic,
  Music,
  Plus,
  ScanSearch,
  Square,
  Trash2,
  Upload,
  Volume2,
  X,
} from "lucide-react";
import { useEffect, useRef, useState, type ChangeEvent } from "react";
import {
  downloadDataUrl,
  fileToBase64,
  generateMusic,
  generateSpeech,
  transcribeAudio,
} from "../lib/api";
import type { GeneratedAsset } from "../types/metis";
import { MarkdownRenderer } from "./MarkdownRenderer";

interface AudioStudioProps {
  prefillPrompt?: string;
  onSaveAsset: (asset: GeneratedAsset) => void;
  onSendToAnalyze: (dataUrl: string, mimeType: string, name: string) => void;
}

type AudioTab = "speech" | "music" | "transcribe";
type SpeechMode = "single" | "voice_design" | "dialogue";

const VOICES = [
  { id: "Kore", tone: "Clear, composed mezzo" },
  { id: "Puck", tone: "Bright, expressive tenor" },
  { id: "Charon", tone: "Warm, grounded baritone" },
  { id: "Fenrir", tone: "Deep, resonant narrator" },
  { id: "Zephyr", tone: "Crisp, airy studio host" },
];

const MUSIC_PRESETS = [
  "Atmospheric chamber acoustic piece with warm resonant brass swells, delicate plucked strings, and spacious reverb at 78 BPM.",
  "Minimalist late-night jazz quartet featuring muted trumpet, brushed snare, upright bass, and Rhodes chords.",
  "Cinematic orchestral overture building from solo cello into soaring strings and subtle timpani percussion.",
];

export function AudioStudio({
  prefillPrompt,
  onSaveAsset,
  onSendToAnalyze,
}: AudioStudioProps) {
  const [activeTab, setActiveTab] = useState<AudioTab>("speech");

  // Speech & Podcast state
  const [speechMode, setSpeechMode] = useState<SpeechMode>("single");
  const [speechText, setSpeechText] = useState(
    "Welcome to Metis. Where language, sound, image, and motion converge inside one studio."
  );
  const [voiceName, setVoiceName] = useState("Kore");
  const [voiceStyle, setVoiceStyle] = useState(
    "Warm, poised documentary narrator with measured pacing"
  );
  const [speaker1Name, setSpeaker1Name] = useState("Elena");
  const [speaker1Voice, setSpeaker1Voice] = useState("Kore");
  const [speaker1Style, setSpeaker1Style] = useState(
    "Curious, engaging podcast host"
  );
  const [speaker2Name, setSpeaker2Name] = useState("Marcus");
  const [speaker2Voice, setSpeaker2Voice] = useState("Puck");
  const [speaker2Style, setSpeaker2Style] = useState(
    "Thoughtful, enthusiastic sound designer"
  );
  const [dialogueLines, setDialogueLines] = useState<
    Array<{ id: string; speaker: "speaker1" | "speaker2"; text: string }>
  >([
    {
      id: "line-1",
      speaker: "speaker1",
      text: "Welcome back to the studio! <breath> Today we are exploring how expressive voice models capture real timing.",
    },
    {
      id: "line-2",
      speaker: "speaker2",
      text: "Exactly, |yeah| it is the subtle pauses and natural breaths that make a dialogue feel genuinely human.",
    },
  ]);
  const [speechAudio, setSpeechAudio] = useState<{
    dataUrl: string;
    mimeType: string;
    model: string;
  } | null>(null);
  const [isSpeechLoading, setIsSpeechLoading] = useState(false);
  const [speechError, setSpeechError] = useState<string | null>(null);

  // Music state
  const [musicPrompt, setMusicPrompt] = useState(prefillPrompt || "");
  const [musicModel, setMusicModel] = useState<
    "lyria-3-clip-preview" | "lyria-3-pro-preview"
  >("lyria-3-clip-preview");
  const [musicRefImage, setMusicRefImage] = useState<{
    data: string;
    mimeType: string;
    previewUrl: string;
    name: string;
  } | null>(null);
  const [musicResult, setMusicResult] = useState<{
    dataUrl: string;
    mimeType: string;
    lyrics: string;
    model: string;
  } | null>(null);
  const [isMusicLoading, setIsMusicLoading] = useState(false);
  const [musicError, setMusicError] = useState<string | null>(null);
  const musicImgRef = useRef<HTMLInputElement | null>(null);

  // Transcribe state
  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [recordedPreviewUrl, setRecordedPreviewUrl] = useState<string | null>(
    null
  );
  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [includeTimestamps, setIncludeTimestamps] = useState(true);
  const [includeSummary, setIncludeSummary] = useState(true);
  const [transcript, setTranscript] = useState("");
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [transcribeError, setTranscribeError] = useState<string | null>(null);
  const [copiedTranscript, setCopiedTranscript] = useState(false);

  const audioFileRef = useRef<HTMLInputElement | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    if (prefillPrompt) {
      setMusicPrompt(prefillPrompt);
      setActiveTab("music");
    }
  }, [prefillPrompt]);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
    };
  }, []);

  const handleSynthesizeSpeech = async () => {
    setIsSpeechLoading(true);
    setSpeechError(null);
    try {
      const payload =
        speechMode === "dialogue"
          ? {
              mode: "dialogue" as const,
              speaker1Name,
              speaker1Voice,
              speaker1Style,
              speaker2Name,
              speaker2Voice,
              speaker2Style,
              dialogue: dialogueLines.map((l) => ({
                speaker: l.speaker === "speaker1" ? speaker1Name : speaker2Name,
                text: l.text,
              })),
            }
          : {
              mode: speechMode,
              text: speechText,
              voiceName,
              style: voiceStyle,
            };

      const res = await generateSpeech(payload);
      const dataUrl = `data:${res.mimeType};base64,${res.audioBase64}`;
      setSpeechAudio({ dataUrl, mimeType: res.mimeType, model: res.model });

      onSaveAsset({
        id: crypto.randomUUID(),
        kind: "audio",
        title:
          speechMode === "dialogue"
            ? `${speaker1Name} & ${speaker2Name} Dialogue`
            : `Speech · ${voiceName}`,
        prompt:
          speechMode === "dialogue"
            ? dialogueLines.map((l) => l.text).join(" ").slice(0, 120)
            : speechText.slice(0, 120),
        dataUrl,
        mimeType: res.mimeType,
        model: res.model,
        createdAt: Date.now(),
        meta:
          speechMode === "dialogue"
            ? "Dual-Speaker · WAV"
            : `${voiceName} · WAV`,
      });
    } catch (err) {
      setSpeechError(
        err instanceof Error ? err.message : "Speech synthesis failed."
      );
    } finally {
      setIsSpeechLoading(false);
    }
  };

  const handleMusicRefImage = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const base64 = await fileToBase64(file);
    setMusicRefImage({
      data: base64,
      mimeType: file.type || "image/jpeg",
      previewUrl: `data:${file.type || "image/jpeg"};base64,${base64}`,
      name: file.name,
    });
    e.target.value = "";
  };

  const handleComposeMusic = async () => {
    if (!musicPrompt.trim() || isMusicLoading) return;
    setIsMusicLoading(true);
    setMusicError(null);
    try {
      const res = await generateMusic({
        prompt: musicPrompt.trim(),
        model: musicModel,
        referenceImage: musicRefImage
          ? { data: musicRefImage.data, mimeType: musicRefImage.mimeType }
          : undefined,
      });
      const dataUrl = `data:${res.mimeType};base64,${res.audioBase64}`;
      setMusicResult({
        dataUrl,
        mimeType: res.mimeType,
        lyrics: res.lyrics,
        model: res.model,
      });

      onSaveAsset({
        id: crypto.randomUUID(),
        kind: "audio",
        title: musicPrompt.trim().slice(0, 48),
        prompt: musicPrompt.trim(),
        dataUrl,
        mimeType: res.mimeType,
        model: res.model,
        createdAt: Date.now(),
        meta:
          musicModel === "lyria-3-pro-preview"
            ? "Full Composition"
            : "30s Musical Cue",
        lyrics: res.lyrics,
      });
    } catch (err) {
      setMusicError(
        err instanceof Error ? err.message : "Music generation failed."
      );
    } finally {
      setIsMusicLoading(false);
    }
  };

  const toggleRecording = async () => {
    if (isRecording) {
      recorderRef.current?.stop();
      setIsRecording(false);
      if (timerRef.current) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      }
      return;
    }

    try {
      setTranscribeError(null);
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, {
          type: recorder.mimeType || "audio/webm",
        });
        const file = new File([blob], `metis-recording-${Date.now()}.webm`, {
          type: blob.type,
        });
        setAudioFile(file);
        setRecordedPreviewUrl(URL.createObjectURL(blob));
      };
      recorderRef.current = recorder;
      setRecordSeconds(0);
      recorder.start();
      setIsRecording(true);
      timerRef.current = window.setInterval(() => {
        setRecordSeconds((s) => s + 1);
      }, 1000);
    } catch {
      setTranscribeError(
        "Microphone access was denied. Upload an audio file instead or enable mic permission."
      );
    }
  };

  const handleUploadAudio = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAudioFile(file);
    setRecordedPreviewUrl(URL.createObjectURL(file));
    setTranscribeError(null);
    e.target.value = "";
  };

  const handleTranscribe = async () => {
    if (!audioFile || isTranscribing) return;
    setIsTranscribing(true);
    setTranscribeError(null);
    try {
      const res = await transcribeAudio({
        file: audioFile,
        includeTimestamps,
        includeSummary,
      });
      setTranscript(res.transcript);
    } catch (err) {
      setTranscribeError(
        err instanceof Error ? err.message : "Audio transcription failed."
      );
    } finally {
      setIsTranscribing(false);
    }
  };

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60)
      .toString()
      .padStart(2, "0");
    const s = (sec % 60).toString().padStart(2, "0");
    return `${m}:${s}`;
  };

  return (
    <div className="h-full overflow-y-auto px-4 sm:px-8 py-6">
      <div className="max-w-5xl mx-auto space-y-6">
        {/* Studio Header & Mode Tabs */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-4 border-b border-neutral-200 dark:border-white/10">
          <div>
            <h2 className="font-editorial text-2xl font-semibold text-neutral-900 dark:text-white">
              Audio Studio
            </h2>
            <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
              Expressive speech synthesis, dual-speaker podcasts, music
              composition, and verbatim transcription
            </p>
          </div>

          <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-neutral-200/70 dark:bg-white/[0.05] self-start">
            {(
              [
                { id: "speech", label: "Speech & Podcast", icon: Volume2 },
                { id: "music", label: "Music Composer", icon: Music },
                { id: "transcribe", label: "Transcribe", icon: FileAudio },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    activeTab === tab.id
                      ? "bg-white dark:bg-[#1D222B] text-neutral-900 dark:text-white shadow-xs"
                      : "text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* TAB 1: SPEECH & PODCAST */}
        {activeTab === "speech" && (
          <div className="grid grid-cols-1 lg:grid-cols-[1fr_360px] gap-6 items-start">
            <section className="rounded-xl border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#13161B] p-5 space-y-5">
              <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-neutral-100 dark:bg-white/[0.05]">
                {(
                  [
                    { id: "single", label: "Narrator" },
                    { id: "voice_design", label: "Voice Design" },
                    { id: "dialogue", label: "Dual Podcast" },
                  ] as const
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setSpeechMode(m.id)}
                    className={`py-2 px-3 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      speechMode === m.id
                        ? "bg-white dark:bg-[#1D222B] text-neutral-900 dark:text-white shadow-xs"
                        : "text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white"
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              {speechMode !== "dialogue" ? (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div className="space-y-1.5">
                      <label className="block font-medium text-neutral-700 dark:text-neutral-300">
                        Voice Persona
                      </label>
                      <select
                        value={voiceName}
                        onChange={(e) => setVoiceName(e.target.value)}
                        className="w-full rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#0E1116] px-3 py-2 text-neutral-900 dark:text-white focus:outline-none focus:border-[#E5A93B]"
                      >
                        {VOICES.map((v) => (
                          <option key={v.id} value={v.id}>
                            {v.id} — {v.tone}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1.5">
                      <label className="block font-medium text-neutral-700 dark:text-neutral-300">
                        Delivery Direction
                      </label>
                      <input
                        type="text"
                        value={voiceStyle}
                        onChange={(e) => setVoiceStyle(e.target.value)}
                        placeholder="e.g. Calm, authoritative news anchor"
                        className="w-full rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#0E1116] px-3 py-2 text-neutral-900 dark:text-white focus:outline-none focus:border-[#E5A93B]"
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-medium text-neutral-700 dark:text-neutral-300">
                        Script
                      </label>
                      {speechMode === "voice_design" && (
                        <div className="flex items-center gap-1.5 text-[11px]">
                          {["<breath>", "<laugh>", "<gasp>"].map((cue) => (
                            <button
                              key={cue}
                              type="button"
                              onClick={() =>
                                setSpeechText((t) => `${t} ${cue} `)
                              }
                              className="px-2 py-0.5 rounded border border-neutral-200 dark:border-white/10 font-mono text-neutral-600 dark:text-neutral-300 hover:border-[#E5A93B] cursor-pointer"
                            >
                              {cue}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                    <textarea
                      rows={5}
                      value={speechText}
                      onChange={(e) => setSpeechText(e.target.value)}
                      placeholder="Write the lines you want Metis to speak..."
                      className="w-full rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#0E1116] p-3.5 text-sm leading-relaxed text-neutral-900 dark:text-white focus:outline-none focus:border-[#E5A93B]"
                    />
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-lg bg-neutral-50 dark:bg-[#0E1116] border border-neutral-200 dark:border-white/10 text-xs">
                    <div className="space-y-2">
                      <p className="font-semibold text-neutral-800 dark:text-neutral-200">
                        Speaker 1
                      </p>
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="text"
                          value={speaker1Name}
                          onChange={(e) => setSpeaker1Name(e.target.value)}
                          placeholder="Name"
                          className="rounded-md border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#151920] px-2.5 py-1.5 text-neutral-900 dark:text-white"
                        />
                        <select
                          value={speaker1Voice}
                          onChange={(e) => setSpeaker1Voice(e.target.value)}
                          className="rounded-md border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#151920] px-2 py-1.5 text-neutral-900 dark:text-white"
                        >
                          {VOICES.map((v) => (
                            <option key={v.id} value={v.id}>
                              {v.id}
                            </option>
                          ))}
                        </select>
                      </div>
                      <input
                        type="text"
                        value={speaker1Style}
                        onChange={(e) => setSpeaker1Style(e.target.value)}
                        placeholder="Tone & persona"
                        className="w-full rounded-md border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#151920] px-2.5 py-1.5 text-neutral-900 dark:text-white"
                      />
                    </div>

                    <div className="space-y-2">
                      <p className="font-semibold text-neutral-800 dark:text-neutral-200">
                        Speaker 2
                      </p>
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="text"
                          value={speaker2Name}
                          onChange={(e) => setSpeaker2Name(e.target.value)}
                          placeholder="Name"
                          className="rounded-md border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#151920] px-2.5 py-1.5 text-neutral-900 dark:text-white"
                        />
                        <select
                          value={speaker2Voice}
                          onChange={(e) => setSpeaker2Voice(e.target.value)}
                          className="rounded-md border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#151920] px-2 py-1.5 text-neutral-900 dark:text-white"
                        >
                          {VOICES.map((v) => (
                            <option key={v.id} value={v.id}>
                              {v.id}
                            </option>
                          ))}
                        </select>
                      </div>
                      <input
                        type="text"
                        value={speaker2Style}
                        onChange={(e) => setSpeaker2Style(e.target.value)}
                        placeholder="Tone & persona"
                        className="w-full rounded-md border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#151920] px-2.5 py-1.5 text-neutral-900 dark:text-white"
                      />
                    </div>
                  </div>

                  <div className="space-y-2.5">
                    {dialogueLines.map((line) => (
                      <div key={line.id} className="flex items-start gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setDialogueLines((prev) =>
                              prev.map((l) =>
                                l.id === line.id
                                  ? {
                                      ...l,
                                      speaker:
                                        l.speaker === "speaker1"
                                          ? "speaker2"
                                          : "speaker1",
                                    }
                                  : l
                              )
                            )
                          }
                          className="px-2.5 py-2 rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-100 dark:bg-white/[0.05] text-xs font-medium text-neutral-800 dark:text-neutral-200 w-24 shrink-0 truncate cursor-pointer"
                          title="Click to switch speaker"
                        >
                          {line.speaker === "speaker1"
                            ? speaker1Name
                            : speaker2Name}
                        </button>
                        <textarea
                          rows={2}
                          value={line.text}
                          onChange={(e) =>
                            setDialogueLines((prev) =>
                              prev.map((l) =>
                                l.id === line.id
                                  ? { ...l, text: e.target.value }
                                  : l
                              )
                            )
                          }
                          className="flex-1 rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#0E1116] px-3 py-2 text-xs leading-relaxed text-neutral-900 dark:text-white focus:outline-none focus:border-[#E5A93B]"
                        />
                        {dialogueLines.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              setDialogueLines((prev) =>
                                prev.filter((l) => l.id !== line.id)
                              )
                            }
                            aria-label="Remove dialogue line"
                            className="p-2 text-neutral-400 hover:text-red-500 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    ))}
                    <button
                      type="button"
                      onClick={() =>
                        setDialogueLines((prev) => [
                          ...prev,
                          {
                            id: crypto.randomUUID(),
                            speaker:
                              prev[prev.length - 1]?.speaker === "speaker1"
                                ? "speaker2"
                                : "speaker1",
                            text: "",
                          },
                        ])
                      }
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700 dark:text-[#E5A93B] hover:underline cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Dialogue Turn</span>
                    </button>
                  </div>
                </div>
              )}

              {speechError && (
                <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 flex items-start gap-2.5 text-xs text-red-700 dark:text-red-300">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <p>{speechError}</p>
                </div>
              )}

              <button
                type="button"
                onClick={handleSynthesizeSpeech}
                disabled={isSpeechLoading}
                className="w-full py-2.5 px-4 rounded-lg bg-[#D97706] dark:bg-[#E5A93B] text-white dark:text-[#101216] text-sm font-semibold hover:opacity-90 disabled:opacity-40 transition-opacity inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                {isSpeechLoading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Synthesizing 24kHz WAV...</span>
                  </>
                ) : (
                  <>
                    <Headphones className="w-4 h-4" />
                    <span>Generate Speech Audio</span>
                  </>
                )}
              </button>
            </section>

            {/* Speech Output Monitor */}
            <aside className="rounded-xl border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#13161B] p-5 space-y-4">
              <h3 className="text-sm font-semibold text-neutral-900 dark:text-white">
                Studio Monitor
              </h3>
              {speechAudio ? (
                <div className="space-y-4">
                  <div className="p-4 rounded-lg bg-neutral-100 dark:bg-[#0D1014] border border-neutral-200 dark:border-white/10 space-y-3">
                    <p className="text-xs font-mono text-neutral-500 dark:text-neutral-400">
                      Metis Speech · 24kHz Mono WAV
                    </p>
                    <audio
                      key={speechAudio.dataUrl}
                      src={speechAudio.dataUrl}
                      controls
                      autoPlay
                      className="w-full h-10"
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        downloadDataUrl(
                          speechAudio.dataUrl,
                          `metis-speech-${Date.now().toString().slice(-5)}.wav`
                        )
                      }
                      className="flex-1 py-2 px-3 rounded-lg bg-neutral-900 dark:bg-white text-white dark:text-neutral-950 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Download WAV</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onSendToAnalyze(
                          speechAudio.dataUrl,
                          speechAudio.mimeType,
                          "metis-speech.wav"
                        )
                      }
                      className="py-2 px-3 rounded-lg border border-neutral-200 dark:border-white/10 text-xs font-medium text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-white/5 inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <ScanSearch className="w-3.5 h-3.5" />
                      <span>Analyze</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="py-10 text-center space-y-2 text-xs text-neutral-500 dark:text-neutral-400">
                  <Volume2 className="w-6 h-6 mx-auto opacity-50" />
                  <p>
                    Your synthesized studio WAV recording will appear here ready
                    for immediate playback and export.
                  </p>
                </div>
              )}
            </aside>
          </div>
        )}

        {/* TAB 2: MUSIC COMPOSER (LYRIA) */}
        {activeTab === "music" && (
          <div className="grid grid-cols-1 lg:grid-cols-[1fr_360px] gap-6 items-start">
            <section className="rounded-xl border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#13161B] p-5 space-y-5">
              <div className="grid grid-cols-2 gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => setMusicModel("lyria-3-clip-preview")}
                  className={`p-3 rounded-lg border text-left transition-colors cursor-pointer ${
                    musicModel === "lyria-3-clip-preview"
                      ? "border-amber-600 dark:border-[#E5A93B] bg-amber-600/5 dark:bg-[#E5A93B]/10"
                      : "border-neutral-200 dark:border-white/10"
                  }`}
                >
                  <p className="font-semibold text-neutral-900 dark:text-white">
                    Short Cue (30s)
                  </p>
                  <p className="text-neutral-500 mt-0.5">
                    30-second musical cue & loops
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => setMusicModel("lyria-3-pro-preview")}
                  className={`p-3 rounded-lg border text-left transition-colors cursor-pointer ${
                    musicModel === "lyria-3-pro-preview"
                      ? "border-amber-600 dark:border-[#E5A93B] bg-amber-600/5 dark:bg-[#E5A93B]/10"
                      : "border-neutral-200 dark:border-white/10"
                  }`}
                >
                  <p className="font-semibold text-neutral-900 dark:text-white">
                    Full Composition
                  </p>
                  <p className="text-neutral-500 mt-0.5">
                    Full-length arrangement & vocals
                  </p>
                </button>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                  Musical Direction (Genre, Instrumentation, BPM, Mood)
                </label>
                <textarea
                  rows={4}
                  value={musicPrompt}
                  onChange={(e) => setMusicPrompt(e.target.value)}
                  placeholder="Describe tempo, instruments, vocal style or instrumental focus, dynamics, and sonic atmosphere..."
                  className="w-full rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#0E1116] p-3.5 text-sm text-neutral-900 dark:text-white focus:outline-none focus:border-[#E5A93B]"
                />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-neutral-700 dark:text-neutral-300">
                    Optional Visual Mood Reference
                  </span>
                  {musicRefImage && (
                    <button
                      type="button"
                      onClick={() => setMusicRefImage(null)}
                      className="text-neutral-500 hover:text-red-500 cursor-pointer"
                    >
                      Remove
                    </button>
                  )}
                </div>
                <input
                  ref={musicImgRef}
                  type="file"
                  accept="image/*"
                  onChange={handleMusicRefImage}
                  className="hidden"
                />
                {musicRefImage ? (
                  <div className="flex items-center gap-3 p-2 rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#0E1116]">
                    <img
                      src={musicRefImage.previewUrl}
                      alt={musicRefImage.name}
                      referrerPolicy="no-referrer"
                      className="w-14 h-10 rounded object-cover"
                    />
                    <span className="text-xs text-neutral-700 dark:text-neutral-300 truncate flex-1">
                      {musicRefImage.name}
                    </span>
                    <button
                      type="button"
                      onClick={() => setMusicRefImage(null)}
                      className="p-1 text-neutral-400 hover:text-red-500 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => musicImgRef.current?.click()}
                    className="w-full py-3 px-4 rounded-lg border border-dashed border-neutral-300 dark:border-white/15 hover:border-amber-600/60 dark:hover:border-[#E5A93B]/60 text-xs text-neutral-600 dark:text-neutral-400 inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Attach an image to score its mood</span>
                  </button>
                )}
              </div>

              {musicError && (
                <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 flex items-start gap-2.5 text-xs text-red-700 dark:text-red-300">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <p>{musicError}</p>
                </div>
              )}

              <button
                type="button"
                onClick={handleComposeMusic}
                disabled={isMusicLoading || !musicPrompt.trim()}
                className="w-full py-2.5 px-4 rounded-lg bg-[#D97706] dark:bg-[#E5A93B] text-white dark:text-[#101216] text-sm font-semibold hover:opacity-90 disabled:opacity-40 transition-opacity inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                {isMusicLoading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Composing Track...</span>
                  </>
                ) : (
                  <>
                    <Music className="w-4 h-4" />
                    <span>Compose Music</span>
                  </>
                )}
              </button>

              <div className="pt-3 border-t border-neutral-200 dark:border-white/10 space-y-1.5">
                <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
                  Score starters
                </p>
                {MUSIC_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setMusicPrompt(preset)}
                    className="w-full text-left px-3 py-2 rounded-lg text-xs text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-white/[0.04] transition-colors line-clamp-2 cursor-pointer"
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </section>

            <aside className="rounded-xl border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#13161B] p-5 space-y-4">
              <h3 className="text-sm font-semibold text-neutral-900 dark:text-white">
                Master Playback
              </h3>
              {musicResult ? (
                <div className="space-y-4">
                  <div className="p-4 rounded-lg bg-neutral-100 dark:bg-[#0D1014] border border-neutral-200 dark:border-white/10 space-y-3">
                    <p className="text-xs font-mono text-neutral-500">
                      Metis Composer · Master Audio
                    </p>
                    <audio
                      key={musicResult.dataUrl}
                      src={musicResult.dataUrl}
                      controls
                      autoPlay
                      className="w-full h-10"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      downloadDataUrl(
                        musicResult.dataUrl,
                        `metis-music-${Date.now().toString().slice(-5)}.wav`
                      )
                    }
                    className="w-full py-2 px-3 rounded-lg bg-neutral-900 dark:bg-white text-white dark:text-neutral-950 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download Track</span>
                  </button>
                  {musicResult.lyrics && (
                    <div className="pt-3 border-t border-neutral-200 dark:border-white/10 space-y-1.5">
                      <p className="text-xs font-medium text-neutral-500">
                        Lyrics & Score Notes
                      </p>
                      <p className="text-xs text-neutral-700 dark:text-neutral-300 whitespace-pre-wrap leading-relaxed max-h-60 overflow-y-auto">
                        {musicResult.lyrics}
                      </p>
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="relative aspect-[4/3] rounded-lg overflow-hidden border border-neutral-200 dark:border-white/10">
                    <img
                      src="/src/assets/images/metis_kinetic_sculpture_1796396108707.jpg"
                      alt="Obsidian acoustic sculpture"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent flex items-end p-3.5">
                      <p className="text-xs text-neutral-200">
                        Composed tracks appear here with lyrics and instant WAV
                        download.
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </aside>
          </div>
        )}

        {/* TAB 3: TRANSCRIBE */}
        {activeTab === "transcribe" && (
          <div className="grid grid-cols-1 lg:grid-cols-[360px_1fr] gap-6 items-start">
            <section className="rounded-xl border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#13161B] p-5 space-y-5">
              <div>
                <h3 className="text-sm font-semibold text-neutral-900 dark:text-white">
                  Audio Source
                </h3>
                <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
                  Record directly or upload MP3, WAV, M4A, or WebM
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={toggleRecording}
                  className={`py-3 px-3 rounded-lg border text-xs font-medium inline-flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                    isRecording
                      ? "border-red-500 bg-red-500/15 text-red-600 dark:text-red-400"
                      : "border-neutral-200 dark:border-white/10 hover:bg-neutral-50 dark:hover:bg-white/[0.04] text-neutral-800 dark:text-neutral-200"
                  }`}
                >
                  {isRecording ? (
                    <>
                      <Square className="w-3.5 h-3.5 fill-current" />
                      <span className="font-mono tabular-nums">
                        {formatTimer(recordSeconds)}
                      </span>
                    </>
                  ) : (
                    <>
                      <Mic className="w-3.5 h-3.5" />
                      <span>Record Mic</span>
                    </>
                  )}
                </button>

                <input
                  ref={audioFileRef}
                  type="file"
                  accept="audio/*"
                  onChange={handleUploadAudio}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => audioFileRef.current?.click()}
                  className="py-3 px-3 rounded-lg border border-neutral-200 dark:border-white/10 hover:bg-neutral-50 dark:hover:bg-white/[0.04] text-xs font-medium text-neutral-800 dark:text-neutral-200 inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Upload File</span>
                </button>
              </div>

              {recordedPreviewUrl && audioFile && (
                <div className="p-3 rounded-lg bg-neutral-50 dark:bg-[#0E1116] border border-neutral-200 dark:border-white/10 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="truncate font-medium text-neutral-800 dark:text-neutral-200">
                      {audioFile.name}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setAudioFile(null);
                        setRecordedPreviewUrl(null);
                      }}
                      className="text-neutral-400 hover:text-red-500 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <audio
                    src={recordedPreviewUrl}
                    controls
                    className="w-full h-9"
                  />
                </div>
              )}

              <div className="space-y-2.5 text-xs text-neutral-700 dark:text-neutral-300">
                <label className="flex items-center gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeTimestamps}
                    onChange={(e) => setIncludeTimestamps(e.target.checked)}
                    className="accent-[#E5A93B] rounded"
                  />
                  <span>Include timestamps & speaker labels</span>
                </label>
                <label className="flex items-center gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeSummary}
                    onChange={(e) => setIncludeSummary(e.target.checked)}
                    className="accent-[#E5A93B] rounded"
                  />
                  <span>Append 3-bullet summary</span>
                </label>
              </div>

              {transcribeError && (
                <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 flex items-start gap-2.5 text-xs text-red-700 dark:text-red-300">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <p>{transcribeError}</p>
                </div>
              )}

              <button
                type="button"
                onClick={handleTranscribe}
                disabled={!audioFile || isTranscribing || isRecording}
                className="w-full py-2.5 px-4 rounded-lg bg-[#D97706] dark:bg-[#E5A93B] text-white dark:text-[#101216] text-sm font-semibold hover:opacity-90 disabled:opacity-40 transition-opacity inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                {isTranscribing ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Transcribing Audio...</span>
                  </>
                ) : (
                  <>
                    <FileAudio className="w-4 h-4" />
                    <span>Transcribe Recording</span>
                  </>
                )}
              </button>
            </section>

            <section className="rounded-xl border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#13161B] min-h-[380px] flex flex-col">
              <div className="flex items-center justify-between px-5 py-3.5 border-b border-neutral-200 dark:border-white/10">
                <span className="text-xs font-medium text-neutral-600 dark:text-neutral-400">
                  Transcript · Verbatim
                </span>
                {transcript && (
                  <button
                    type="button"
                    onClick={async () => {
                      await navigator.clipboard.writeText(transcript).catch(() => {});
                      setCopiedTranscript(true);
                      setTimeout(() => setCopiedTranscript(false), 1600);
                    }}
                    className="inline-flex items-center gap-1.5 text-xs text-neutral-600 dark:text-neutral-300 hover:text-neutral-900 dark:hover:text-white cursor-pointer"
                  >
                    {copiedTranscript ? (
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
                )}
              </div>

              <div className="p-6 flex-1">
                {isTranscribing ? (
                  <div className="py-16 text-center space-y-2 text-xs text-neutral-500">
                    <Loader2 className="w-6 h-6 animate-spin text-[#E5A93B] mx-auto" />
                    <p>Listening and transcribing audio...</p>
                  </div>
                ) : transcript ? (
                  <MarkdownRenderer content={transcript} />
                ) : (
                  <div className="py-16 text-center space-y-1.5 text-xs text-neutral-500 dark:text-neutral-400">
                    <p className="font-medium text-neutral-700 dark:text-neutral-300">
                      Ready to transcribe
                    </p>
                    <p>
                      Record from your microphone or upload an audio file to
                      extract a verbatim transcript.
                    </p>
                  </div>
                )}
              </div>
            </section>
          </div>
        )}
      </div>
    </div>
  );
}
