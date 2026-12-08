import React, { useRef, useState } from "react";
import {
  AlertCircle,
  AudioWaveform,
  Disc3,
  Download,
  Drum,
  FileText,
  ImagePlus,
  Loader2,
  Mic,
  Music,
  Pause,
  Play,
  Send,
  SlidersHorizontal,
  Sparkles,
  Wand2,
  X,
} from "lucide-react";
import {
  generateMusicApi,
  MusicApiError,
  sendMusicAssistantApi,
} from "../../lib/musicApi";
import {
  formatDuration,
  MUSIC_GENERATOR_PROMPTS,
  MUSIC_GENRES,
  MUSIC_MOODS,
  MUSICAL_KEYS,
  MUSICAL_SCALES,
  SONGWRITING_LANGUAGES,
  STUDIO_INSTRUMENTS,
  type MusicAssistantMessage,
  type MusicSettings,
  type MusicStudioTab,
  type MusicTrackItem,
  type VisualizerMode,
} from "../../types/music";
import { EmptyTrackPrompt, MusicVisualizerCanvas } from "./MusicIconAndPlayer";

export function MusicDashboardView({
  tracks,
  activeTrack,
  audioEl,
  isPlaying,
  visualizerMode,
  onChangeVisualizerMode,
  onNavigate,
  onPlayTrack,
  onOpenExport,
  onOpenInEditor,
}: {
  tracks: MusicTrackItem[];
  activeTrack: MusicTrackItem | null;
  audioEl: HTMLAudioElement | null;
  isPlaying: boolean;
  visualizerMode: VisualizerMode;
  onChangeVisualizerMode: (mode: VisualizerMode) => void;
  onNavigate: (tab: MusicStudioTab) => void;
  onPlayTrack: (track: MusicTrackItem) => void;
  onOpenExport: (track: MusicTrackItem) => void;
  onOpenInEditor: (track: MusicTrackItem) => void;
}) {
  const quickActions: Array<{
    title: string;
    desc: string;
    tab: MusicStudioTab;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { title: "Create New Music", desc: "Turn any idea into original stereo audio", tab: "generator", icon: Sparkles },
    { title: "Generate with AI", desc: "Customize genre, BPM, instruments & vocals", tab: "generator", icon: Wand2 },
    { title: "Compose a Song", desc: "Piano roll, melody builder & song structure", tab: "composer", icon: Music },
    { title: "Generate Lyrics", desc: "Multilingual songwriting & verse crafting", tab: "lyrics", icon: FileText },
    { title: "Create Beats", desc: "16-step drum & 808 sequencer + MIDI", tab: "beats", icon: Drum },
    { title: "Record Audio", desc: "Capture live microphone vocals & stems", tab: "vocals", icon: Mic },
    { title: "Edit Existing Music", desc: "Waveform DAW, multitrack mix & remix", tab: "editor", icon: SlidersHorizontal },
    { title: "Master a Track", desc: "EQ, loudness, stereo width & A/B compare", tab: "mastering", icon: Disc3 },
  ];

  const savedCompositions = tracks.filter(
    (t) => t.sourceType === "composition" || t.sourceType === "lyria" || t.sourceType === "beat"
  );

  return (
    <div className="space-y-6">
      {/* Studio Banner */}
      <section className="relative overflow-hidden rounded-2xl border border-blue-500/25 bg-gradient-to-br from-[#0A1530] via-[#0B1224] to-[#061826] p-6 md:p-8">
        <div className="grid gap-6 lg:grid-cols-12 lg:items-center">
          <div className="lg:col-span-7">
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-cyan-400">
              Imagine. Compose. Create. Experience.
            </p>
            <h1 className="mt-2 text-2xl font-bold tracking-tight text-white md:text-3xl">
              METIS MUSIC STUDIO
            </h1>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-slate-300">
              Turn your imagination into sound. Compose multi-track arrangements, craft original lyrics and vocals, sequence 808 beats, edit waveforms, and master studio-ready audio in one workspace.
            </p>
            <div className="mt-5 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => onNavigate("generator")}
                className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-xs font-semibold text-white shadow-lg shadow-blue-600/25 hover:bg-blue-500"
              >
                <Sparkles className="h-4 w-4" />
                Start Creating Music
              </button>
              <button
                type="button"
                onClick={() => onNavigate("composer")}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900/70 px-4 py-2.5 text-xs font-semibold text-slate-200 hover:border-cyan-400/50 hover:text-white"
              >
                <Music className="h-4 w-4 text-cyan-400" />
                Open Song Composer
              </button>
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="rounded-xl border border-slate-800/90 bg-[#070B14]/90 p-3.5">
              <div className="mb-2.5 flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-300">
                  Live Studio Visualizer
                </span>
                <div className="flex items-center gap-1">
                  {(["spectrum", "waveform", "equalizer", "circular", "minimalist"] as VisualizerMode[]).map(
                    (m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => onChangeVisualizerMode(m)}
                        className={`rounded px-1.5 py-0.5 text-[10px] font-medium capitalize ${
                          visualizerMode === m
                            ? "bg-blue-600 text-white"
                            : "text-slate-400 hover:text-white"
                        }`}
                      >
                        {m === "minimalist" ? "Pulse" : m === "equalizer" ? "EQ" : m}
                      </button>
                    )
                  )}
                </div>
              </div>
              <MusicVisualizerCanvas
                audioEl={audioEl}
                isPlaying={isPlaying}
                mode={visualizerMode}
                height={118}
              />
              <div className="mt-2.5 flex items-center justify-between text-[11px] text-slate-400 tabular-nums">
                <span className="truncate">
                  {activeTrack ? `Now Loaded: ${activeTrack.title}` : "Ready to audition any track"}
                </span>
                <span>{tracks.length} studio tracks</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 8 Quick Actions */}
      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-300">
            Studio Quick Actions
          </h2>
          <span className="text-xs text-slate-500">From Imagination to Sound</span>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {quickActions.map((qa) => {
            const Icon = qa.icon;
            return (
              <button
                key={qa.title}
                type="button"
                onClick={() => onNavigate(qa.tab)}
                className="group rounded-xl border border-slate-800/90 bg-[#0B1221] p-4 text-left transition hover:border-cyan-500/50 hover:bg-[#0E182D]"
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-600/15 text-cyan-400 group-hover:bg-blue-600 group-hover:text-white transition">
                    <Icon className="h-4 w-4" />
                  </div>
                  <span className="text-sm font-semibold text-white">{qa.title}</span>
                </div>
                <p className="mt-2.5 text-xs leading-relaxed text-slate-400">{qa.desc}</p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Recent Projects & Saved Compositions */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-slate-800/90 bg-[#0B1221] p-5">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-white">Recent Projects</h3>
            <button
              type="button"
              onClick={() => onNavigate("library")}
              className="text-xs font-medium text-cyan-400 hover:text-cyan-300"
            >
              View Library
            </button>
          </div>
          {tracks.length === 0 ? (
            <EmptyTrackPrompt
              title="No audio projects yet"
              subtitle="Generate original music, compose a melody, or upload audio to begin your session."
              actionLabel="Generate First Track"
              onAction={() => onNavigate("generator")}
            />
          ) : (
            <div className="divide-y divide-slate-800/70">
              {tracks.slice(0, 5).map((t) => {
                const playingThis = activeTrack?.id === t.id && isPlaying;
                return (
                  <div key={t.id} className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                    <div className="flex min-w-0 items-center gap-3">
                      <button
                        type="button"
                        onClick={() => onPlayTrack(t)}
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue-600/20 text-cyan-300 hover:bg-blue-600 hover:text-white"
                      >
                        {playingThis ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5 ml-0.5" />}
                      </button>
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-white">{t.title}</p>
                        <p className="truncate text-[11px] text-slate-400 tabular-nums">
                          {t.genre} · {t.bpm} BPM · {formatDuration(t.durationSec)} · {t.format.toUpperCase()}
                        </p>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onOpenInEditor(t)}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-cyan-300"
                        title="Open in Audio Editor"
                      >
                        <SlidersHorizontal className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenExport(t)}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
                        title="Export & Download"
                      >
                        <Download className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-slate-800/90 bg-[#0B1221] p-5">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-white">Saved Compositions & Beats</h3>
            <button
              type="button"
              onClick={() => onNavigate("composer")}
              className="text-xs font-medium text-cyan-400 hover:text-cyan-300"
            >
              Open Composer
            </button>
          </div>
          {savedCompositions.length === 0 ? (
            <EmptyTrackPrompt
              title="Your scorebook is ready"
              subtitle="Compositions and beats include real multi-track MIDI files you can reopen and rearrange anytime."
              actionLabel="Compose a Melody"
              onAction={() => onNavigate("composer")}
            />
          ) : (
            <div className="divide-y divide-slate-800/70">
              {savedCompositions.slice(0, 5).map((t) => (
                <div key={t.id} className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-white">{t.title}</p>
                    <p className="truncate text-[11px] text-slate-400 tabular-nums">
                      {t.musicalKey} · {t.bpm} BPM · {t.hasMidi ? "MP3 + MIDI" : t.format.toUpperCase()}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onPlayTrack(t)}
                      className="rounded-lg border border-slate-700 px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:border-cyan-400/60"
                    >
                      Play
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenExport(t)}
                      className="rounded-lg bg-blue-600/20 px-2.5 py-1 text-[11px] font-medium text-cyan-300 hover:bg-blue-600 hover:text-white"
                    >
                      Export
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

export function AiMusicGeneratorView({
  settings,
  initialLyrics,
  onClearInitialLyrics,
  onTracksCreated,
  onPlayTrack,
  onOpenExport,
  onOpenInComposer,
  onOpenInEditor,
  activeTrack,
  isPlaying,
}: {
  settings: MusicSettings;
  initialLyrics?: string;
  onClearInitialLyrics?: () => void;
  onTracksCreated: (tracks: MusicTrackItem[]) => void;
  onPlayTrack: (track: MusicTrackItem) => void;
  onOpenExport: (track: MusicTrackItem) => void;
  onOpenInComposer: (track: MusicTrackItem) => void;
  onOpenInEditor: (track: MusicTrackItem) => void;
  activeTrack: MusicTrackItem | null;
  isPlaying: boolean;
}) {
  const [engine, setEngine] = useState<"metis-composer" | "lyria-clip" | "lyria-pro">(
    settings.preferredEngine
  );
  const [title, setTitle] = useState("");
  const [prompt, setPrompt] = useState(
    "I want a cinematic soundtrack that begins with soft piano, gradually introduces warm strings, builds emotional tension, and resolves into a grand orchestral climax."
  );
  const [genre, setGenre] = useState<string>("Cinematic");
  const [mood, setMood] = useState<string>("Emotional");
  const [bpm, setBpm] = useState(104);
  const [timeSignature, setTimeSignature] = useState("4/4");
  const [musicalKey, setMusicalKey] = useState("C");
  const [scale, setScale] = useState("Minor");
  const [durationSec, setDurationSec] = useState(35);
  const [selectedInstruments, setSelectedInstruments] = useState<string[]>([
    "Piano",
    "Violin",
    "Cello",
  ]);
  const [energy, setEnergy] = useState("Dynamic Build");
  const [complexity, setComplexity] = useState("Rich Arrangement");
  const [vocalMode, setVocalMode] = useState("Instrumental");
  const [language, setLanguage] = useState("English");
  const [arrangement, setArrangement] = useState("Intro, Verse, Chorus, Bridge, Outro");
  const [lyrics, setLyrics] = useState(initialLyrics || "");
  const [variations, setVariations] = useState<1 | 2>(1);
  const [coverImage, setCoverImage] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [needsPaidNotice, setNeedsPaidNotice] = useState(false);
  const [generatedTracks, setGeneratedTracks] = useState<MusicTrackItem[]>([]);
  const imgRef = useRef<HTMLInputElement | null>(null);

  React.useEffect(() => {
    if (initialLyrics) {
      setLyrics(initialLyrics);
      setVocalMode("Vocals + Instrumental");
      onClearInitialLyrics?.();
    }
  }, [initialLyrics, onClearInitialLyrics]);

  const toggleInstrument = (inst: string) => {
    setSelectedInstruments((prev) =>
      prev.includes(inst)
        ? prev.length > 1
          ? prev.filter((x) => x !== inst)
          : prev
        : [...prev, inst]
    );
  };

  const handleGenerate = async (overrideEngine?: "metis-composer" | "lyria-clip" | "lyria-pro") => {
    const activeEngine = overrideEngine || engine;
    if (overrideEngine) setEngine(overrideEngine);
    setBusy(true);
    setError("");
    setNeedsPaidNotice(false);
    try {
      const res = await generateMusicApi({
        prompt,
        title: title.trim() || undefined,
        engine: activeEngine,
        genre,
        mood,
        bpm,
        timeSignature,
        musicalKey: `${musicalKey} ${scale}`,
        durationSec,
        instruments: selectedInstruments.join(", "),
        energy,
        complexity,
        vocalMode,
        language,
        arrangement,
        lyrics: lyrics.trim() || undefined,
        variations,
        coverImage: activeEngine !== "metis-composer" ? coverImage : null,
      });
      setGeneratedTracks(res.tracks);
      onTracksCreated(res.tracks);
      if (res.tracks[0]) onPlayTrack(res.tracks[0]);
    } catch (err) {
      if (err instanceof MusicApiError && err.requiresPaidKey) {
        setNeedsPaidNotice(true);
      }
      setError(err instanceof Error ? err.message : "Music generation failed.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-cyan-400">
            Text-to-Music & Idea-to-Music
          </p>
          <h2 className="mt-1 text-xl font-bold text-white">AI Music Generator</h2>
          <p className="mt-1 text-xs text-slate-400">
            Describe any musical scene, emotion, or full song structure to generate original stereo audio and editable MIDI.
          </p>
        </div>

        {/* Engine Selector */}
        <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-800 bg-[#0B1221] p-1">
          {[
            { id: "metis-composer" as const, label: "Metis Synth Engine (Free · MP3+MIDI)" },
            { id: "lyria-clip" as const, label: "Lyria 3 Clip (Paid Key)" },
            { id: "lyria-pro" as const, label: "Lyria 3 Pro (Paid Key)" },
          ].map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => {
                setEngine(opt.id);
                setNeedsPaidNotice(false);
                setError("");
              }}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                engine === opt.id
                  ? "bg-blue-600 text-white"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Main Prompt & Controls */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-7">
          <div className="rounded-2xl border border-slate-800/90 bg-[#0B1221] p-5 space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="text-xs font-medium text-slate-300">Track Title (Optional)</label>
                <input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Horizon Overture"
                  className="mt-1.5 w-full rounded-xl border border-slate-800 bg-[#070B14] px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-slate-300">Musical Structure</label>
                <input
                  value={arrangement}
                  onChange={(e) => setArrangement(e.target.value)}
                  placeholder="Intro, Verse, Chorus, Bridge, Drop, Outro"
                  className="mt-1.5 w-full rounded-xl border border-slate-800 bg-[#070B14] px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="text-xs font-medium text-slate-300">
                Describe Your Musical Idea
              </label>
              <textarea
                rows={4}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="Describe instruments, mood arc, tempo, groove, or story..."
                className="mt-1.5 w-full rounded-xl border border-slate-800 bg-[#070B14] p-3 text-sm text-white placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
              />
              <div className="mt-2 flex flex-wrap gap-1.5">
                {MUSIC_GENERATOR_PROMPTS.slice(0, 4).map((p, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setPrompt(p)}
                    className="rounded-lg border border-slate-800 bg-slate-900/70 px-2.5 py-1 text-[11px] text-slate-300 hover:border-cyan-500/50 hover:text-white text-left"
                  >
                    {p.slice(0, 48)}...
                  </button>
                ))}
              </div>
            </div>

            {vocalMode !== "Instrumental" && (
              <div>
                <label className="text-xs font-medium text-slate-300">
                  Original Lyrics (Optional — Synced with Generation)
                </label>
                <textarea
                  rows={3}
                  value={lyrics}
                  onChange={(e) => setLyrics(e.target.value)}
                  placeholder="[Verse 1] Paste or write original lyrics..."
                  className="mt-1.5 w-full rounded-xl border border-slate-800 bg-[#070B14] p-3 text-xs text-white placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
                />
              </div>
            )}

            {engine !== "metis-composer" && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-[#070B14] p-3">
                <div className="flex items-center gap-2.5">
                  <ImagePlus className="h-4 w-4 text-cyan-400" />
                  <div>
                    <p className="text-xs font-medium text-slate-200">
                      Visual Inspiration Image (Optional · Lyria 3)
                    </p>
                    <p className="text-[11px] text-slate-400">
                      {coverImage ? coverImage.name : "Upload artwork or a scene photo to inspire the soundtrack."}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    ref={imgRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => setCoverImage(e.target.files?.[0] || null)}
                  />
                  <button
                    type="button"
                    onClick={() => imgRef.current?.click()}
                    className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-200 hover:border-cyan-400"
                  >
                    Choose Image
                  </button>
                  {coverImage && (
                    <button
                      type="button"
                      onClick={() => setCoverImage(null)}
                      className="rounded-lg p-1 text-slate-400 hover:text-white"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>
            )}

            {error && (
              <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3.5 text-xs text-amber-100">
                <div className="flex items-start gap-2.5">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                  <div className="space-y-2">
                    <p>{error}</p>
                    {needsPaidNotice && (
                      <button
                        type="button"
                        onClick={() => handleGenerate("metis-composer")}
                        className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-500"
                      >
                        Compose Now with Metis Free-Tier Synth Engine (MP3 + MIDI)
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex items-center gap-2 text-xs text-slate-400">
                <span>Variations:</span>
                {([1, 2] as const).map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setVariations(n)}
                    className={`rounded-lg border px-2.5 py-1 text-xs font-semibold ${
                      variations === n
                        ? "border-cyan-400 bg-blue-600/20 text-white"
                        : "border-slate-800 text-slate-400"
                    }`}
                  >
                    {n} {n === 1 ? "Take" : "Takes"}
                  </button>
                ))}
              </div>

              <button
                type="button"
                disabled={busy || !prompt.trim()}
                onClick={() => handleGenerate()}
                className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-xs font-semibold text-white shadow-lg shadow-blue-600/30 hover:bg-blue-500 disabled:opacity-50"
              >
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <AudioWaveform className="h-4 w-4" />}
                {busy ? "Composing & Rendering Audio..." : "Generate Original Music"}
              </button>
            </div>
          </div>

          {/* Generated Variations Output */}
          {generatedTracks.length > 0 && (
            <div className="rounded-2xl border border-cyan-500/30 bg-[#0B1221] p-5 space-y-3">
              <h3 className="text-sm font-semibold text-white">
                Generated Tracks ({generatedTracks.length})
              </h3>
              {generatedTracks.map((t) => {
                const playingThis = activeTrack?.id === t.id && isPlaying;
                return (
                  <div
                    key={t.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-[#070B14] p-3.5"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <button
                        type="button"
                        onClick={() => onPlayTrack(t)}
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-blue-600 text-white hover:bg-blue-500"
                      >
                        {playingThis ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4 ml-0.5" />}
                      </button>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-white">{t.title}</p>
                        <p className="text-xs text-slate-400 tabular-nums">
                          {t.engineLabel} · {t.bpm} BPM · {t.musicalKey} · {formatDuration(t.durationSec)}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      {t.compositionSpec && (
                        <button
                          type="button"
                          onClick={() => onOpenInComposer(t)}
                          className="rounded-lg border border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:border-cyan-400"
                        >
                          Edit Score
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onOpenInEditor(t)}
                        className="rounded-lg border border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:border-cyan-400"
                      >
                        Open DAW
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenExport(t)}
                        className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-500"
                      >
                        <Download className="h-3.5 w-3.5" />
                        Export
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Musical Settings Panel */}
        <div className="space-y-4 lg:col-span-5">
          <div className="rounded-2xl border border-slate-800/90 bg-[#0B1221] p-5 space-y-4">
            <h3 className="text-sm font-semibold text-white">Musical Configuration</h3>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-slate-400">Genre</label>
                <select
                  value={genre}
                  onChange={(e) => setGenre(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-800 bg-[#070B14] px-2.5 py-2 text-xs text-white"
                >
                  {MUSIC_GENRES.map((g) => (
                    <option key={g} value={g}>{g}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs text-slate-400">Mood</label>
                <select
                  value={mood}
                  onChange={(e) => setMood(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-800 bg-[#070B14] px-2.5 py-2 text-xs text-white"
                >
                  {MUSIC_MOODS.map((m) => (
                    <option key={m} value={m}>{m}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className="text-xs text-slate-400">Key</label>
                <select
                  value={musicalKey}
                  onChange={(e) => setMusicalKey(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-800 bg-[#070B14] px-2 py-2 text-xs text-white"
                >
                  {MUSICAL_KEYS.map((k) => (
                    <option key={k} value={k}>{k}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs text-slate-400">Scale</label>
                <select
                  value={scale}
                  onChange={(e) => setScale(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-800 bg-[#070B14] px-2 py-2 text-xs text-white"
                >
                  {MUSICAL_SCALES.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs text-slate-400">Time Sig</label>
                <select
                  value={timeSignature}
                  onChange={(e) => setTimeSignature(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-800 bg-[#070B14] px-2 py-2 text-xs text-white"
                >
                  <option value="4/4">4/4</option>
                  <option value="3/4">3/4</option>
                  <option value="6/8">6/8</option>
                  <option value="5/4">5/4</option>
                  <option value="7/8">7/8</option>
                </select>
              </div>
            </div>

            <div>
              <div className="flex justify-between text-xs">
                <span className="text-slate-400">Tempo (BPM)</span>
                <span className="font-semibold text-cyan-400 tabular-nums">{bpm} BPM</span>
              </div>
              <input
                type="range"
                min={55}
                max={190}
                value={bpm}
                onChange={(e) => setBpm(Number(e.target.value))}
                className="mt-1.5 w-full accent-cyan-400"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs">
                <span className="text-slate-400">Target Duration</span>
                <span className="font-semibold text-cyan-400 tabular-nums">{durationSec}s</span>
              </div>
              <input
                type="range"
                min={15}
                max={180}
                step={5}
                value={durationSec}
                onChange={(e) => setDurationSec(Number(e.target.value))}
                className="mt-1.5 w-full accent-blue-500"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-slate-400">Vocal Mode</label>
                <select
                  value={vocalMode}
                  onChange={(e) => setVocalMode(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-800 bg-[#070B14] px-2.5 py-2 text-xs text-white"
                >
                  <option value="Instrumental">Instrumental</option>
                  <option value="Vocals + Instrumental">Vocals + Instrumental</option>
                  <option value="Choir / Ambient Vocals">Choir / Ambient Vocals</option>
                </select>
              </div>
              <div>
                <label className="text-xs text-slate-400">Language</label>
                <select
                  value={language}
                  onChange={(e) => setLanguage(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-800 bg-[#070B14] px-2.5 py-2 text-xs text-white"
                >
                  {SONGWRITING_LANGUAGES.map((l) => (
                    <option key={l} value={l}>{l}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-slate-400">Energy Level</label>
                <select
                  value={energy}
                  onChange={(e) => setEnergy(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-800 bg-[#070B14] px-2.5 py-2 text-xs text-white"
                >
                  <option value="Calm & Intimate">Calm & Intimate</option>
                  <option value="Medium Groove">Medium Groove</option>
                  <option value="Dynamic Build">Dynamic Build</option>
                  <option value="High Energy">High Energy</option>
                </select>
              </div>
              <div>
                <label className="text-xs text-slate-400">Complexity</label>
                <select
                  value={complexity}
                  onChange={(e) => setComplexity(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-800 bg-[#070B14] px-2.5 py-2 text-xs text-white"
                >
                  <option value="Minimalist">Minimalist</option>
                  <option value="Balanced">Balanced</option>
                  <option value="Rich Arrangement">Rich Arrangement</option>
                  <option value="Orchestral / Virtuoso">Orchestral / Virtuoso</option>
                </select>
              </div>
            </div>

            <div>
              <label className="text-xs text-slate-400">
                Instrument Selection ({selectedInstruments.length} active)
              </label>
              <div className="mt-2 grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                {STUDIO_INSTRUMENTS.map((inst) => {
                  const active = selectedInstruments.includes(inst);
                  return (
                    <button
                      key={inst}
                      type="button"
                      onClick={() => toggleInstrument(inst)}
                      className={`rounded-lg border px-2 py-1.5 text-[11px] font-medium transition text-left truncate ${
                        active
                          ? "border-cyan-400 bg-blue-600/25 text-white"
                          : "border-slate-800 bg-[#070B14] text-slate-400 hover:text-slate-200"
                      }`}
                    >
                      {inst}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function AiMusicAssistantPanel({
  activeTrack,
  onClose,
  onTrackCreated,
  onPlayTrack,
  onSendLyricsToVocals,
}: {
  activeTrack: MusicTrackItem | null;
  onClose: () => void;
  onTrackCreated: (track: MusicTrackItem) => void;
  onPlayTrack: (track: MusicTrackItem) => void;
  onSendLyricsToVocals: (lyrics: string) => void;
}) {
  const [messages, setMessages] = useState<MusicAssistantMessage[]>([
    {
      id: "welcome",
      role: "assistant",
      content:
        "Welcome to the AI Music Assistant. Ask me to compose a melody, create a beat, write lyrics, synthesize a sound effect, master your active track, or explain chords and music theory.",
      timestamp: new Date().toISOString(),
    },
  ]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);

  const quickPrompts = [
    "Compose an uplifting piano and strings progression in D Major at 102 BPM",
    "Create a chill lo-fi study beat at 86 BPM",
    "Master my active track for Spotify streaming",
    "Explain why the ii-V-I chord progression feels resolved",
  ];

  const handleSend = async (customText?: string) => {
    const text = (customText || input).trim();
    if (!text || busy) return;
    setInput("");
    const userMsg: MusicAssistantMessage = {
      id: `u_${Date.now()}`,
      role: "user",
      content: text,
      timestamp: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, userMsg]);
    setBusy(true);
    try {
      const res = await sendMusicAssistantApi({
        message: text,
        activeTrackId: activeTrack?.id,
        history: messages.slice(-6).map((m) => ({ role: m.role, content: m.content })),
      });
      if (res.generatedTrack) {
        onTrackCreated(res.generatedTrack);
      }
      setMessages((prev) => [
        ...prev,
        {
          id: `a_${Date.now()}`,
          role: "assistant",
          content: res.reply,
          generatedTrack: res.generatedTrack,
          generatedLyrics: res.generatedLyrics,
          timestamp: new Date().toISOString(),
        },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `e_${Date.now()}`,
          role: "assistant",
          content: err instanceof Error ? err.message : "Assistant request failed.",
          timestamp: new Date().toISOString(),
        },
      ]);
    } finally {
      setBusy(false);
    }
  };

  return (
    <aside className="flex h-full w-full flex-col border-l border-slate-800 bg-[#080E1C] md:w-96">
      <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
        <div>
          <p className="text-xs font-semibold text-white">AI Music Assistant</p>
          <p className="text-[11px] text-slate-400 truncate max-w-[230px]">
            {activeTrack ? `Context: ${activeTrack.title}` : "Project-aware music producer"}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="flex-1 space-y-3 overflow-y-auto p-4">
        {messages.map((m) => (
          <div
            key={m.id}
            className={`rounded-xl p-3 text-xs leading-relaxed ${
              m.role === "user"
                ? "ml-6 bg-blue-600/25 border border-blue-500/30 text-white"
                : "mr-4 bg-[#0D1629] border border-slate-800 text-slate-200"
            }`}
          >
            <div className="whitespace-pre-wrap">{m.content}</div>
            {m.generatedTrack && (
              <div className="mt-2.5 flex items-center justify-between gap-2 rounded-lg border border-cyan-500/30 bg-[#070B14] p-2.5">
                <div className="min-w-0">
                  <p className="truncate font-semibold text-white">{m.generatedTrack.title}</p>
                  <p className="text-[10px] text-slate-400 tabular-nums">
                    {m.generatedTrack.bpm} BPM · {formatDuration(m.generatedTrack.durationSec)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onPlayTrack(m.generatedTrack!)}
                  className="rounded-lg bg-blue-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-blue-500"
                >
                  Play
                </button>
              </div>
            )}
            {m.generatedLyrics && (
              <button
                type="button"
                onClick={() => onSendLyricsToVocals(m.generatedLyrics!)}
                className="mt-2 rounded-lg border border-cyan-500/40 px-2.5 py-1 text-[11px] font-medium text-cyan-300 hover:bg-cyan-500/10"
              >
                Sing in AI Vocal Studio
              </button>
            )}
          </div>
        ))}
        {busy && (
          <div className="flex items-center gap-2 text-xs text-cyan-400">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            Producing audio & response...
          </div>
        )}
      </div>

      <div className="border-t border-slate-800 p-3 space-y-2">
        <div className="flex flex-wrap gap-1">
          {quickPrompts.slice(0, 2).map((qp, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => handleSend(qp)}
              className="rounded-md border border-slate-800 bg-slate-900/80 px-2 py-1 text-[10px] text-slate-300 hover:border-cyan-500/40 hover:text-white truncate max-w-full"
            >
              {qp}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                handleSend();
              }
            }}
            placeholder="Compose, beat, master, or ask theory..."
            className="flex-1 rounded-xl border border-slate-800 bg-[#070B14] px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
          />
          <button
            type="button"
            disabled={busy || !input.trim()}
            onClick={() => handleSend()}
            className="rounded-xl bg-blue-600 p-2 text-white hover:bg-blue-500 disabled:opacity-50"
          >
            <Send className="h-4 w-4" />
          </button>
        </div>
      </div>
    </aside>
  );
}
