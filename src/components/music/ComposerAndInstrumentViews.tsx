import React, { useEffect, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Download,
  Loader2,
  Music,
  Pause,
  Piano,
  Play,
  Plus,
  Save,
  Sparkles,
  Square,
  Trash2,
  Usb,
  Wand2,
} from "lucide-react";
import {
  composeMusicApi,
  generateInstrumentStemApi,
  renderCompositionApi,
} from "../../lib/musicApi";
import {
  playCompositionInBrowser,
  playVirtualInstrumentNote,
  stopAllBrowserSynth,
} from "../../lib/musicSynth";
import {
  formatDuration,
  MUSIC_GENRES,
  MUSICAL_KEYS,
  MUSICAL_SCALES,
  STUDIO_INSTRUMENTS,
  type CompositionSpec,
  type MusicTrackItem,
} from "../../types/music";

const PIANO_ROLL_PITCHES = [
  "C5",
  "B4",
  "A4",
  "G#4",
  "G4",
  "F#4",
  "F4",
  "E4",
  "D#4",
  "D4",
  "C#4",
  "C4",
  "B3",
  "A3",
];

const DEFAULT_COMPOSITION: CompositionSpec = {
  title: "Royal Blue Nocturne",
  genre: "Cinematic",
  mood: "Emotional",
  bpm: 104,
  timeSignature: "4/4",
  key: "C",
  scale: "Minor",
  instrument: "Piano",
  chordProgression: ["Cm", "Ab", "Eb", "Bb"],
  theoryNotes: "Classic i-VI-III-VII cinematic progression in C Natural Minor.",
  sections: [
    { id: "s1", name: "Intro", bars: 4, energy: 4, chords: ["Cm", "Ab"], instruments: ["Piano"] },
    { id: "s2", name: "Verse 1", bars: 4, energy: 6, chords: ["Cm", "Ab", "Eb", "Bb"], instruments: ["Piano", "Cello"] },
    { id: "s3", name: "Chorus", bars: 4, energy: 9, chords: ["Ab", "Bb", "Cm", "Eb"], instruments: ["Piano", "Violin", "Drums"] },
    { id: "s4", name: "Outro", bars: 4, energy: 3, chords: ["Ab", "Cm"], instruments: ["Piano"] },
  ],
  melodyNotes: [
    { pitch: "G4", time: 0, duration: 1, velocity: 0.8 },
    { pitch: "E4", time: 1, duration: 1, velocity: 0.78 },
    { pitch: "G4", time: 2, duration: 1, velocity: 0.82 },
    { pitch: "C5", time: 3, duration: 1, velocity: 0.9 },
    { pitch: "B4", time: 4, duration: 1, velocity: 0.84 },
    { pitch: "G4", time: 6, duration: 1, velocity: 0.8 },
    { pitch: "A4", time: 8, duration: 1, velocity: 0.85 },
    { pitch: "G4", time: 10, duration: 1, velocity: 0.82 },
    { pitch: "F4", time: 12, duration: 1, velocity: 0.78 },
    { pitch: "E4", time: 13, duration: 1, velocity: 0.75 },
    { pitch: "C4", time: 14, duration: 2, velocity: 0.84 },
  ],
  chordNotes: [
    { pitch: "C3", time: 0, duration: 4, velocity: 0.55 },
    { pitch: "G3", time: 0, duration: 4, velocity: 0.52 },
    { pitch: "A3", time: 4, duration: 4, velocity: 0.55 },
    { pitch: "F3", time: 8, duration: 4, velocity: 0.55 },
    { pitch: "G3", time: 12, duration: 4, velocity: 0.55 },
  ],
  bassNotes: [
    { pitch: "C2", time: 0, duration: 4, velocity: 0.8 },
    { pitch: "A2", time: 4, duration: 4, velocity: 0.78 },
    { pitch: "F2", time: 8, duration: 4, velocity: 0.8 },
    { pitch: "G2", time: 12, duration: 4, velocity: 0.82 },
  ],
  drumSteps: {
    kick: [0, 6, 8, 14],
    snare: [4, 12],
    hihat: [0, 2, 4, 6, 8, 10, 12, 14],
    clap: [4, 12],
  },
};

export function SongComposerView({
  initialTrack,
  onClearInitial,
  onTrackCreated,
  onPlayTrack,
  onOpenExport,
  activeTrack,
  isPlaying,
}: {
  initialTrack?: MusicTrackItem | null;
  onClearInitial?: () => void;
  onTrackCreated: (track: MusicTrackItem) => void;
  onPlayTrack: (track: MusicTrackItem) => void;
  onOpenExport: (track: MusicTrackItem) => void;
  activeTrack: MusicTrackItem | null;
  isPlaying: boolean;
}) {
  const [spec, setSpec] = useState<CompositionSpec>(DEFAULT_COMPOSITION);
  const [prompt, setPrompt] = useState(
    "Compose an expressive piano and violin melody with soaring harmonies and warm cinematic chords."
  );
  const [chordProgression, setChordProgression] = useState("Cm - Ab - Eb - Bb");
  const [complexity, setComplexity] = useState("Rich Harmony");
  const [structureInstruction, setStructureInstruction] = useState("");
  const [busy, setBusy] = useState(false);
  const [rendering, setRendering] = useState(false);
  const [previewPlaying, setPreviewPlaying] = useState(false);
  const [playheadBeat, setPlayheadBeat] = useState(-1);
  const [error, setError] = useState("");
  const [renderedTrack, setRenderedTrack] = useState<MusicTrackItem | null>(null);

  useEffect(() => {
    if (initialTrack?.compositionSpec) {
      setSpec(initialTrack.compositionSpec);
      setRenderedTrack(initialTrack);
      onClearInitial?.();
    }
  }, [initialTrack, onClearInitial]);

  useEffect(() => {
    return () => stopAllBrowserSynth();
  }, []);

  const handleCompose = async (withModification = false) => {
    setBusy(true);
    setError("");
    stopAllBrowserSynth();
    setPreviewPlaying(false);
    try {
      const res = await composeMusicApi({
        prompt,
        key: spec.key,
        scale: spec.scale,
        bpm: spec.bpm,
        timeSignature: spec.timeSignature,
        chordProgression,
        instrument: spec.instrument,
        complexity,
        genre: spec.genre,
        existingSpec: withModification ? spec : undefined,
        structureInstruction: withModification ? structureInstruction : undefined,
      });
      setSpec(res.compositionSpec);
      setRenderedTrack(res.track);
      onTrackCreated(res.track);
      onPlayTrack(res.track);
      if (withModification) setStructureInstruction("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Composition failed.");
    } finally {
      setBusy(false);
    }
  };

  const handleRenderEdited = async () => {
    setRendering(true);
    setError("");
    try {
      const res = await renderCompositionApi(spec);
      setRenderedTrack(res.track);
      onTrackCreated(res.track);
      onPlayTrack(res.track);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to render edited score.");
    } finally {
      setRendering(false);
    }
  };

  const togglePianoCell = (pitch: string, beat: number) => {
    setSpec((prev) => {
      const exists = prev.melodyNotes.some(
        (n) => n.pitch === pitch && Math.round(n.time) === beat
      );
      if (exists) {
        return {
          ...prev,
          melodyNotes: prev.melodyNotes.filter(
            (n) => !(n.pitch === pitch && Math.round(n.time) === beat)
          ),
        };
      }
      playVirtualInstrumentNote(prev.instrument || "Piano", pitch, 0.35, 0.82).catch(() => {});
      return {
        ...prev,
        melodyNotes: [
          ...prev.melodyNotes,
          { pitch, time: beat, duration: 1, velocity: 0.85 },
        ].sort((a, b) => a.time - b.time),
      };
    });
  };

  const toggleLiveAudition = async () => {
    if (previewPlaying) {
      stopAllBrowserSynth();
      setPreviewPlaying(false);
      setPlayheadBeat(-1);
      return;
    }
    setPreviewPlaying(true);
    await playCompositionInBrowser(
      spec,
      (b) => setPlayheadBeat(b),
      () => {
        setPreviewPlaying(false);
        setPlayheadBeat(-1);
      }
    );
  };

  const moveSection = (index: number, dir: -1 | 1) => {
    setSpec((prev) => {
      const next = [...prev.sections];
      const target = index + dir;
      if (target < 0 || target >= next.length) return prev;
      [next[index], next[target]] = [next[target], next[index]];
      return { ...prev, sections: next };
    });
  };

  const addSection = (name: string) => {
    setSpec((prev) => ({
      ...prev,
      sections: [
        ...prev.sections,
        {
          id: `sec_${Date.now()}`,
          name,
          bars: 4,
          energy: name === "Chorus" || name === "Drop" ? 9 : 6,
          chords: prev.chordProgression?.slice(0, 4) || ["Cm", "Ab", "Eb", "Bb"],
          instruments: [prev.instrument || "Piano", "Strings"],
        },
      ],
    }));
  };

  const removeSection = (id: string) => {
    setSpec((prev) => ({
      ...prev,
      sections: prev.sections.length > 1 ? prev.sections.filter((s) => s.id !== id) : prev.sections,
    }));
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-cyan-400">
            AI Composer, Piano Roll & Song Structure
          </p>
          <h2 className="mt-1 text-xl font-bold text-white">Song Composer</h2>
          <p className="mt-1 text-xs text-slate-400">
            Compose original melodies, edit individual notes directly on the Piano Roll, arrange sections, and export real MP3 + multi-track MIDI.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleLiveAudition}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition ${
              previewPlaying
                ? "bg-rose-600 text-white"
                : "border border-cyan-500/40 bg-cyan-500/15 text-cyan-200 hover:bg-cyan-500/25"
            }`}
          >
            {previewPlaying ? <Square className="h-3.5 w-3.5 fill-current" /> : <Play className="h-3.5 w-3.5" />}
            {previewPlaying ? "Stop Synth Preview" : "Audition Piano Roll"}
          </button>
          <button
            type="button"
            disabled={rendering}
            onClick={handleRenderEdited}
            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-50"
          >
            {rendering ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
            Render MP3 & MIDI
          </button>
        </div>
      </div>

      {/* Composer Controls */}
      <div className="rounded-2xl border border-slate-800 bg-[#0B1221] p-5 space-y-4">
        <div className="grid gap-3 md:grid-cols-12">
          <div className="md:col-span-6">
            <label className="text-xs text-slate-400">Composition Brief</label>
            <input
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-800 bg-[#070B14] px-3 py-2 text-xs text-white focus:border-cyan-500 focus:outline-none"
            />
          </div>
          <div className="md:col-span-3">
            <label className="text-xs text-slate-400">Chord Progression</label>
            <input
              value={chordProgression}
              onChange={(e) => setChordProgression(e.target.value)}
              placeholder="e.g. Am - F - C - G"
              className="mt-1 w-full rounded-xl border border-slate-800 bg-[#070B14] px-3 py-2 text-xs text-white"
            />
          </div>
          <div className="md:col-span-3 flex items-end">
            <button
              type="button"
              disabled={busy}
              onClick={() => handleCompose(false)}
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-50"
            >
              {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
              {busy ? "Composing..." : "AI Compose"}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <div>
            <label className="text-[11px] text-slate-400">Key</label>
            <select
              value={spec.key}
              onChange={(e) => setSpec((p) => ({ ...p, key: e.target.value }))}
              className="mt-1 w-full rounded-lg border border-slate-800 bg-[#070B14] px-2 py-1.5 text-xs text-white"
            >
              {MUSICAL_KEYS.map((k) => (
                <option key={k} value={k}>{k}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-[11px] text-slate-400">Scale</label>
            <select
              value={spec.scale}
              onChange={(e) => setSpec((p) => ({ ...p, scale: e.target.value }))}
              className="mt-1 w-full rounded-lg border border-slate-800 bg-[#070B14] px-2 py-1.5 text-xs text-white"
            >
              {MUSICAL_SCALES.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-[11px] text-slate-400">BPM</label>
            <input
              type="number"
              min={50}
              max={200}
              value={spec.bpm}
              onChange={(e) => setSpec((p) => ({ ...p, bpm: Number(e.target.value) || 108 }))}
              className="mt-1 w-full rounded-lg border border-slate-800 bg-[#070B14] px-2 py-1.5 text-xs text-white tabular-nums"
            />
          </div>
          <div>
            <label className="text-[11px] text-slate-400">Lead Instrument</label>
            <select
              value={spec.instrument}
              onChange={(e) => setSpec((p) => ({ ...p, instrument: e.target.value }))}
              className="mt-1 w-full rounded-lg border border-slate-800 bg-[#070B14] px-2 py-1.5 text-xs text-white"
            >
              {STUDIO_INSTRUMENTS.map((i) => (
                <option key={i} value={i}>{i}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-[11px] text-slate-400">Genre</label>
            <select
              value={spec.genre}
              onChange={(e) => setSpec((p) => ({ ...p, genre: e.target.value }))}
              className="mt-1 w-full rounded-lg border border-slate-800 bg-[#070B14] px-2 py-1.5 text-xs text-white"
            >
              {MUSIC_GENRES.map((g) => (
                <option key={g} value={g}>{g}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-[11px] text-slate-400">Complexity</label>
            <select
              value={complexity}
              onChange={(e) => setComplexity(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-800 bg-[#070B14] px-2 py-1.5 text-xs text-white"
            >
              <option value="Minimalist">Minimalist</option>
              <option value="Balanced">Balanced</option>
              <option value="Rich Harmony">Rich Harmony</option>
              <option value="Virtuoso">Virtuoso</option>
            </select>
          </div>
        </div>
        {error && (
          <p className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-2.5 text-xs text-rose-200">
            {error}
          </p>
        )}
      </div>

      {/* Interactive Piano Roll */}
      <div className="rounded-2xl border border-slate-800 bg-[#0B1221] p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-white">
              Interactive Piano Roll — {spec.title}
            </h3>
            <p className="text-[11px] text-slate-400">
              Click any cell to place or remove a melody note · {spec.melodyNotes.length} notes · {spec.key} {spec.scale} · {spec.bpm} BPM
            </p>
          </div>
          {spec.theoryNotes && (
            <p className="max-w-md text-[11px] text-cyan-300/90">{spec.theoryNotes}</p>
          )}
        </div>

        <div className="overflow-x-auto pb-1">
          <div className="min-w-[680px]">
            <div className="mb-1 grid grid-cols-[54px_repeat(16,minmax(0,1fr))] gap-1 text-center text-[10px] text-slate-500 tabular-nums">
              <div />
              {Array.from({ length: 16 }).map((_, beat) => (
                <div
                  key={beat}
                  className={
                    playheadBeat === beat
                      ? "font-bold text-cyan-400"
                      : beat % 4 === 0
                        ? "text-slate-300"
                        : ""
                  }
                >
                  {beat + 1}
                </div>
              ))}
            </div>
            <div className="space-y-1">
              {PIANO_ROLL_PITCHES.map((pitch) => {
                const isSharp = pitch.includes("#");
                return (
                  <div
                    key={pitch}
                    className="grid grid-cols-[54px_repeat(16,minmax(0,1fr))] gap-1 items-center"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        playVirtualInstrumentNote(spec.instrument || "Piano", pitch, 0.4, 0.85)
                      }
                      className={`h-6 rounded text-left px-2 text-[10px] font-medium tabular-nums ${
                        isSharp
                          ? "bg-slate-950 text-slate-400 border border-slate-800"
                          : "bg-slate-900 text-slate-200 border border-slate-800/80"
                      }`}
                    >
                      {pitch}
                    </button>
                    {Array.from({ length: 16 }).map((_, beat) => {
                      const active = spec.melodyNotes.some(
                        (n) => n.pitch === pitch && Math.round(n.time) === beat
                      );
                      const isPlayhead = playheadBeat === beat;
                      return (
                        <button
                          key={beat}
                          type="button"
                          onClick={() => togglePianoCell(pitch, beat)}
                          className={`h-6 rounded transition ${
                            active
                              ? "bg-gradient-to-r from-blue-600 to-cyan-400 shadow-sm shadow-cyan-500/30"
                              : isPlayhead
                                ? "bg-cyan-500/20 border border-cyan-500/40"
                                : beat % 4 === 0
                                  ? "bg-[#0D1629] hover:bg-slate-800"
                                  : "bg-[#070C17] hover:bg-slate-800/80"
                          }`}
                          aria-label={`${pitch} beat ${beat + 1}`}
                        />
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Music Structure Editor */}
      <div className="rounded-2xl border border-slate-800 bg-[#0B1221] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-white">Song Structure Timeline</h3>
            <p className="text-[11px] text-slate-400">
              Reorder, add, or remove sections, or ask AI to reshape the arrangement naturally.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {["Intro", "Verse", "Pre-Chorus", "Chorus", "Bridge", "Drop", "Outro"].map((name) => (
              <button
                key={name}
                type="button"
                onClick={() => addSection(name)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-[#070B14] px-2 py-1 text-[11px] text-slate-300 hover:border-cyan-400 hover:text-white"
              >
                <Plus className="h-3 w-3 text-cyan-400" />
                {name}
              </button>
            ))}
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {spec.sections.map((sec, idx) => (
            <div
              key={sec.id}
              className="rounded-xl border border-slate-800 bg-[#070B14] p-3.5 space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-white">{sec.name}</span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => moveSection(idx, -1)}
                    disabled={idx === 0}
                    className="rounded p-1 text-slate-400 hover:bg-slate-800 disabled:opacity-30"
                  >
                    <ArrowLeft className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => moveSection(idx, 1)}
                    disabled={idx === spec.sections.length - 1}
                    className="rounded p-1 text-slate-400 hover:bg-slate-800 disabled:opacity-30"
                  >
                    <ArrowRight className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => removeSection(sec.id)}
                    className="rounded p-1 text-slate-400 hover:bg-rose-500/20 hover:text-rose-300"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              </div>
              <p className="text-[11px] text-slate-400 tabular-nums">
                {sec.bars} bars · Energy {sec.energy}/10
              </p>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-900">
                <div
                  className="h-full bg-gradient-to-r from-blue-600 to-cyan-400"
                  style={{ width: `${sec.energy * 10}%` }}
                />
              </div>
              <p className="text-[11px] text-cyan-300/90 truncate">
                {sec.chords.join(" · ")}
              </p>
              <p className="text-[10px] text-slate-500 truncate">
                {sec.instruments.join(", ")}
              </p>
            </div>
          ))}
        </div>

        {/* Natural-Language Structure Modification */}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <input
            value={structureInstruction}
            onChange={(e) => setStructureInstruction(e.target.value)}
            placeholder='Natural-language edit: e.g. "Make the chorus more dramatic" or "Add a gentle violin bridge"'
            className="flex-1 min-w-[240px] rounded-xl border border-slate-800 bg-[#070B14] px-3 py-2 text-xs text-white placeholder:text-slate-500"
          />
          <button
            type="button"
            disabled={busy || !structureInstruction.trim()}
            onClick={() => handleCompose(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-500/40 bg-cyan-500/15 px-4 py-2 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/25 disabled:opacity-45"
          >
            <Wand2 className="h-3.5 w-3.5" />
            Apply AI Rearrangement
          </button>
        </div>

        {renderedTrack && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-blue-500/30 bg-[#070B14] p-3.5">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => onPlayTrack(renderedTrack)}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue-600 text-white"
              >
                {activeTrack?.id === renderedTrack.id && isPlaying ? (
                  <Pause className="h-3.5 w-3.5" />
                ) : (
                  <Play className="h-3.5 w-3.5 ml-0.5" />
                )}
              </button>
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-white">{renderedTrack.title}</p>
                <p className="text-[11px] text-slate-400 tabular-nums">
                  {formatDuration(renderedTrack.durationSec)} · {renderedTrack.bpm} BPM · MP3 + MIDI ready
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onOpenExport(renderedTrack)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-500"
            >
              <Download className="h-3.5 w-3.5" />
              Export MP3 / MIDI
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

const KEYBOARD_NOTES = [
  { note: "C4", label: "C4", sharp: false },
  { note: "C#4", label: "C#", sharp: true },
  { note: "D4", label: "D4", sharp: false },
  { note: "D#4", label: "D#", sharp: true },
  { note: "E4", label: "E4", sharp: false },
  { note: "F4", label: "F4", sharp: false },
  { note: "F#4", label: "F#", sharp: true },
  { note: "G4", label: "G4", sharp: false },
  { note: "G#4", label: "G#", sharp: true },
  { note: "A4", label: "A4", sharp: false },
  { note: "A#4", label: "A#", sharp: true },
  { note: "B4", label: "B4", sharp: false },
  { note: "C5", label: "C5", sharp: false },
  { note: "D5", label: "D5", sharp: false },
  { note: "E5", label: "E5", sharp: false },
];

const PERCUSSION_PADS = [
  { id: "kick", label: "Kick / Bayan" },
  { id: "snare", label: "Snare / Naa" },
  { id: "hat", label: "Hi-Hat / Tin" },
  { id: "clap", label: "Clap / Taa" },
  { id: "G3", label: "Mid Tom / Ge" },
  { id: "C4", label: "High Rim / Tun" },
];

export function InstrumentStudioView({
  onTrackCreated,
  onPlayTrack,
  onOpenExport,
  activeTrack,
  isPlaying,
}: {
  onTrackCreated: (track: MusicTrackItem) => void;
  onPlayTrack: (track: MusicTrackItem) => void;
  onOpenExport: (track: MusicTrackItem) => void;
  activeTrack: MusicTrackItem | null;
  isPlaying: boolean;
}) {
  const [selectedInstrument, setSelectedInstrument] = useState<string>("Piano");
  const [prompt, setPrompt] = useState("Soulful melodic solo riff with expressive phrasing");
  const [key, setKey] = useState("C");
  const [scale, setScale] = useState("Minor");
  const [bpm, setBpm] = useState(102);
  const [activeNote, setActiveNote] = useState<string | null>(null);
  const [midiStatus, setMidiStatus] = useState<"idle" | "connected" | "unsupported">("idle");
  const [midiDeviceName, setMidiDeviceName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [stemTrack, setStemTrack] = useState<MusicTrackItem | null>(null);

  const isPercussion = /drum|tabla|percussion/i.test(selectedInstrument);

  const triggerNote = (note: string) => {
    setActiveNote(note);
    playVirtualInstrumentNote(selectedInstrument, note, 0.55, 0.88).catch(() => {});
    window.setTimeout(() => setActiveNote((cur) => (cur === note ? null : cur)), 180);
  };

  const connectMidiKeyboard = async () => {
    const nav = navigator as Navigator & {
      requestMIDIAccess?: () => Promise<{
        inputs: Map<
          string,
          { name?: string; onmidimessage: ((ev: { data: Uint8Array }) => void) | null }
        >;
      }>;
    };
    if (!nav.requestMIDIAccess) {
      setMidiStatus("unsupported");
      return;
    }
    try {
      const access = await nav.requestMIDIAccess();
      let firstName = "";
      access.inputs.forEach((input) => {
        if (!firstName) firstName = input.name || "USB MIDI Controller";
        input.onmidimessage = (ev: { data?: Uint8Array | null }) => {
          if (!ev.data || ev.data.length < 3) return;
          const status = ev.data[0];
          const midiNote = ev.data[1];
          const velocity = ev.data[2];
          if ((status & 0xf0) === 0x90 && velocity > 0) {
            const names = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
            const pitch = `${names[midiNote % 12]}${Math.floor(midiNote / 12) - 1}`;
            triggerNote(pitch);
          }
        };
      });
      setMidiStatus("connected");
      setMidiDeviceName(firstName || "MIDI Ready (Plug in controller)");
    } catch {
      setMidiStatus("unsupported");
    }
  };

  const handleGenerateStem = async () => {
    setBusy(true);
    setError("");
    try {
      const res = await generateInstrumentStemApi({
        instrument: selectedInstrument,
        prompt,
        key,
        scale,
        bpm,
      });
      setStemTrack(res.track);
      onTrackCreated(res.track);
      onPlayTrack(res.track);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Instrument stem generation failed.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-cyan-400">
            Playable Virtual Instruments & Isolated AI Stems
          </p>
          <h2 className="mt-1 text-xl font-bold text-white">Instrument Studio</h2>
          <p className="mt-1 text-xs text-slate-400">
            Audition 13 global and studio instruments live—with optional USB MIDI keyboard support—or generate isolated MP3 + MIDI instrument tracks.
          </p>
        </div>

        <button
          type="button"
          onClick={connectMidiKeyboard}
          className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-medium transition ${
            midiStatus === "connected"
              ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
              : "border-slate-700 bg-[#0B1221] text-slate-200 hover:border-cyan-400"
          }`}
        >
          <Usb className="h-3.5 w-3.5 text-cyan-400" />
          {midiStatus === "connected"
            ? `MIDI: ${midiDeviceName}`
            : midiStatus === "unsupported"
              ? "Web MIDI Unavailable"
              : "Connect MIDI Keyboard"}
        </button>
      </div>

      {/* 13 Instrument Selector */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
        {STUDIO_INSTRUMENTS.map((inst) => (
          <button
            key={inst}
            type="button"
            onClick={() => setSelectedInstrument(inst)}
            className={`rounded-xl border px-3 py-2.5 text-left text-xs font-semibold transition ${
              selectedInstrument === inst
                ? "border-cyan-400 bg-blue-600/25 text-white shadow-sm shadow-blue-600/20"
                : "border-slate-800 bg-[#0B1221] text-slate-300 hover:border-slate-700"
            }`}
          >
            {inst}
          </button>
        ))}
      </div>

      {/* Interactive Virtual Play Deck */}
      <div className="rounded-2xl border border-slate-800 bg-[#0B1221] p-5 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Piano className="h-4 w-4 text-cyan-400" />
            <h3 className="text-sm font-semibold text-white">
              Live {selectedInstrument} Play Deck
            </h3>
          </div>
          <span className="text-[11px] text-slate-400">
            Click keys or pads to audition real-time Tone.js audio
          </span>
        </div>

        {isPercussion ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {PERCUSSION_PADS.map((pad) => (
              <button
                key={pad.id}
                type="button"
                onMouseDown={() => triggerNote(pad.id)}
                className={`h-24 rounded-xl border text-xs font-semibold transition ${
                  activeNote === pad.id
                    ? "border-cyan-300 bg-cyan-500/30 text-white scale-[0.98]"
                    : "border-slate-700 bg-gradient-to-b from-[#0E182E] to-[#070B14] text-slate-200 hover:border-cyan-500/50"
                }`}
              >
                {pad.label}
              </button>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-5 gap-1.5 sm:grid-cols-8 lg:grid-cols-15">
            {KEYBOARD_NOTES.map((k) => (
              <button
                key={k.note}
                type="button"
                onMouseDown={() => triggerNote(k.note)}
                className={`h-24 rounded-b-xl border text-xs font-semibold flex flex-col justify-end items-center pb-2.5 transition ${
                  activeNote === k.note
                    ? "border-cyan-300 bg-cyan-500 text-slate-950"
                    : k.sharp
                      ? "border-slate-700 bg-[#050811] text-slate-400 hover:bg-slate-900"
                      : "border-slate-700 bg-slate-100 text-slate-900 hover:bg-cyan-100"
                }`}
              >
                {k.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* AI Isolated Stem Generator */}
      <div className="rounded-2xl border border-slate-800 bg-[#0B1221] p-5 space-y-4">
        <h3 className="text-sm font-semibold text-white">
          Generate Isolated {selectedInstrument} Track (MP3 + MIDI)
        </h3>
        <div className="grid gap-3 md:grid-cols-12">
          <div className="md:col-span-6">
            <label className="text-xs text-slate-400">Performance Direction</label>
            <input
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-800 bg-[#070B14] px-3 py-2 text-xs text-white"
            />
          </div>
          <div className="md:col-span-2">
            <label className="text-xs text-slate-400">Key</label>
            <select
              value={key}
              onChange={(e) => setKey(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-800 bg-[#070B14] px-2.5 py-2 text-xs text-white"
            >
              {MUSICAL_KEYS.map((k) => (
                <option key={k} value={k}>{k}</option>
              ))}
            </select>
          </div>
          <div className="md:col-span-2">
            <label className="text-xs text-slate-400">Scale</label>
            <select
              value={scale}
              onChange={(e) => setScale(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-800 bg-[#070B14] px-2.5 py-2 text-xs text-white"
            >
              {MUSICAL_SCALES.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>
          <div className="md:col-span-2">
            <label className="text-xs text-slate-400">BPM</label>
            <input
              type="number"
              min={50}
              max={190}
              value={bpm}
              onChange={(e) => setBpm(Number(e.target.value) || 100)}
              className="mt-1 w-full rounded-xl border border-slate-800 bg-[#070B14] px-2.5 py-2 text-xs text-white tabular-nums"
            />
          </div>
        </div>

        {error && (
          <p className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-2.5 text-xs text-rose-200">
            {error}
          </p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            disabled={busy}
            onClick={handleGenerateStem}
            className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-50"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Music className="h-4 w-4" />}
            {busy ? `Generating ${selectedInstrument} Stem...` : `Generate ${selectedInstrument} Stem`}
          </button>

          {stemTrack && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onPlayTrack(stemTrack)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/40 px-3 py-1.5 text-xs font-medium text-cyan-300 hover:bg-cyan-500/10"
              >
                {activeTrack?.id === stemTrack.id && isPlaying ? (
                  <Pause className="h-3.5 w-3.5" />
                ) : (
                  <Play className="h-3.5 w-3.5" />
                )}
                {stemTrack.title} ({formatDuration(stemTrack.durationSec)})
              </button>
              <button
                type="button"
                onClick={() => onOpenExport(stemTrack)}
                className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-500"
              >
                <Download className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
