import React, { useEffect, useRef, useState } from "react";
import WaveSurfer from "wavesurfer.js";
import {
  Copy,
  Download,
  Drum,
  Layers,
  Loader2,
  Pause,
  Play,
  Plus,
  Redo2,
  RefreshCw,
  Scissors,
  ShieldCheck,
  Sparkles,
  Square,
  Trash2,
  Undo2,
  Upload,
} from "lucide-react";
import {
  generateBeatApi,
  mixMultitrackApi,
  processAudioEditApi,
  remixAudioApi,
  renderBeatPatternApi,
  resolveTrackAudioSrc,
  uploadAudioTrackApi,
} from "../../lib/musicApi";
import {
  startBeatSequencerLoop,
  stopAllBrowserSynth,
} from "../../lib/musicSynth";
import {
  BEAT_GENRES,
  formatDuration,
  MUSIC_GENRES,
  MUSIC_MOODS,
  type BeatPatternSpec,
  type MusicTrackItem,
} from "../../types/music";

interface MultitrackSlot {
  slotId: string;
  trackId: string;
  volume: number;
  offsetSec: number;
}

export function AudioEditorView({
  tracks,
  initialTrack,
  onClearInitial,
  onTrackCreated,
  onPlayTrack,
  onOpenExport,
  activeTrack,
  isPlaying,
}: {
  tracks: MusicTrackItem[];
  initialTrack?: MusicTrackItem | null;
  onClearInitial?: () => void;
  onTrackCreated: (track: MusicTrackItem) => void;
  onPlayTrack: (track: MusicTrackItem) => void;
  onOpenExport: (track: MusicTrackItem) => void;
  activeTrack: MusicTrackItem | null;
  isPlaying: boolean;
}) {
  const [modeTab, setModeTab] = useState<"daw" | "multitrack" | "remix">("daw");
  const [selectedTrackId, setSelectedTrackId] = useState<string>(
    initialTrack?.id || tracks[0]?.id || ""
  );
  const [uploading, setUploading] = useState(false);

  // WaveSurfer ref
  const waveContainerRef = useRef<HTMLDivElement | null>(null);
  const waveSurferRef = useRef<WaveSurfer | null>(null);
  const [waveReady, setWaveReady] = useState(false);
  const [wavePlaying, setWavePlaying] = useState(false);
  const [waveCurrent, setWaveCurrent] = useState(0);
  const [waveDuration, setWaveDuration] = useState(0);

  // Single-track edit params
  const [editTitle, setEditTitle] = useState("");
  const [trimStartSec, setTrimStartSec] = useState(0);
  const [trimEndSec, setTrimEndSec] = useState<string>("");
  const [fadeInSec, setFadeInSec] = useState(0);
  const [fadeOutSec, setFadeOutSec] = useState(0);
  const [volumeDb, setVolumeDb] = useState(0);
  const [speed, setSpeed] = useState(1.0);
  const [pitchSemitones, setPitchSemitones] = useState(0);
  const [reverse, setReverse] = useState(false);
  const [removeSilence, setRemoveSilence] = useState(false);
  const [loopCount, setLoopCount] = useState(1);
  const [outputFormat, setOutputFormat] = useState<"mp3" | "wav" | "flac" | "ogg">("mp3");

  // Undo/Redo stack of track IDs
  const [undoStack, setUndoStack] = useState<string[]>([]);
  const [redoStack, setRedoStack] = useState<string[]>([]);

  // Multitrack slots
  const [mixTitle, setMixTitle] = useState("Studio Multitrack Mixdown");
  const [mixMode, setMixMode] = useState<"mix" | "concat">("mix");
  const [slots, setSlots] = useState<MultitrackSlot[]>([]);

  // Remixer state
  const [rightsConfirmed, setRightsConfirmed] = useState(false);
  const [remixMode, setRemixMode] = useState<"tempo_shift" | "genre_layer" | "instrumental" | "vocal_isolate">("genre_layer");
  const [remixGenre, setRemixGenre] = useState("Electronic");
  const [remixTempoFactor, setRemixTempoFactor] = useState(1.08);
  const [remixPitch, setRemixPitch] = useState(0);
  const [remixCompare, setRemixCompare] = useState<{
    original: MusicTrackItem;
    remixed: MusicTrackItem;
    summary: string;
  } | null>(null);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [statusMsg, setStatusMsg] = useState("");
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const selectedTrack = tracks.find((t) => t.id === selectedTrackId) || null;

  useEffect(() => {
    if (initialTrack) {
      setSelectedTrackId(initialTrack.id);
      onClearInitial?.();
    } else if (!selectedTrackId && tracks[0]) {
      setSelectedTrackId(tracks[0].id);
    }
  }, [initialTrack, tracks, selectedTrackId, onClearInitial]);

  // Mount WaveSurfer.js when selectedTrack changes
  useEffect(() => {
    const resolvedSrc = resolveTrackAudioSrc(selectedTrack);
    if (!waveContainerRef.current || !resolvedSrc) return;
    setWaveReady(false);
    setWavePlaying(false);
    setWaveCurrent(0);

    const ws = WaveSurfer.create({
      container: waveContainerRef.current,
      waveColor: "#2563EB",
      progressColor: "#06B6D4",
      cursorColor: "#FFFFFF",
      barWidth: 2,
      barGap: 2,
      barRadius: 2,
      height: 92,
      normalize: true,
    });
    waveSurferRef.current = ws;

    ws.on("ready", () => {
      setWaveReady(true);
      setWaveDuration(ws.getDuration());
    });
    ws.on("audioprocess", () => setWaveCurrent(ws.getCurrentTime()));
    ws.on("seeking", () => setWaveCurrent(ws.getCurrentTime()));
    ws.on("play", () => setWavePlaying(true));
    ws.on("pause", () => setWavePlaying(false));
    ws.on("finish", () => setWavePlaying(false));

    ws.load(resolvedSrc).catch(() => {});

    return () => {
      ws.destroy();
      waveSurferRef.current = null;
    };
  }, [selectedTrack?.id, selectedTrack?.audioUrl, selectedTrack?.audioDataUrl]);

  const handleUploadFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setUploading(true);
    setError("");
    try {
      const f = fileList[0];
      const res = await uploadAudioTrackApi({
        file: f,
        fileName: f.name,
        sourceType: "uploaded",
      });
      onTrackCreated(res.track);
      setSelectedTrackId(res.track.id);
      setStatusMsg(`Imported "${res.track.title}" (${formatDuration(res.track.durationSec)})`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Audio import failed.");
    } finally {
      setUploading(false);
    }
  };

  const handleApplyDawEdit = async () => {
    if (!selectedTrack) return;
    setBusy(true);
    setError("");
    setStatusMsg("");
    try {
      const res = await processAudioEditApi({
        trackId: selectedTrack.id,
        title: editTitle.trim() || `${selectedTrack.title} (Edited)`,
        trimStartSec,
        trimEndSec: trimEndSec ? Number(trimEndSec) : undefined,
        fadeInSec,
        fadeOutSec,
        volumeDb,
        speed,
        pitchSemitones,
        reverse,
        removeSilence,
        loopCount,
        outputFormat,
      });
      setUndoStack((prev) => [...prev, selectedTrack.id]);
      setRedoStack([]);
      onTrackCreated(res.track);
      setSelectedTrackId(res.track.id);
      setStatusMsg(res.summary);
      setEditTitle("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "DAW edit failed.");
    } finally {
      setBusy(false);
    }
  };

  const handleUndo = () => {
    if (undoStack.length === 0 || !selectedTrackId) return;
    const prevId = undoStack[undoStack.length - 1];
    setUndoStack((s) => s.slice(0, -1));
    setRedoStack((s) => [...s, selectedTrackId]);
    setSelectedTrackId(prevId);
  };

  const handleRedo = () => {
    if (redoStack.length === 0 || !selectedTrackId) return;
    const nextId = redoStack[redoStack.length - 1];
    setRedoStack((s) => s.slice(0, -1));
    setUndoStack((s) => [...s, selectedTrackId]);
    setSelectedTrackId(nextId);
  };

  const addMultitrackSlot = (trackId?: string) => {
    const id = trackId || selectedTrackId || tracks[0]?.id;
    if (!id) return;
    setSlots((prev) => [
      ...prev,
      { slotId: `slot_${Date.now()}_${Math.random()}`, trackId: id, volume: 0.9, offsetSec: 0 },
    ]);
  };

  const handleBounceMultitrack = async () => {
    if (slots.length === 0) return;
    setBusy(true);
    setError("");
    setStatusMsg("");
    try {
      const res = await mixMultitrackApi({
        title: mixTitle.trim() || "Multitrack Mixdown",
        mode: mixMode,
        outputFormat,
        tracks: slots.map((s) => ({
          trackId: s.trackId,
          volume: s.volume,
          offsetSec: s.offsetSec,
        })),
      });
      onTrackCreated(res.track);
      setSelectedTrackId(res.track.id);
      onPlayTrack(res.track);
      setStatusMsg(`Created "${res.track.title}" (${formatDuration(res.track.durationSec)})`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Multitrack bounce failed.");
    } finally {
      setBusy(false);
    }
  };

  const handleRemix = async () => {
    if (!selectedTrack) return;
    setBusy(true);
    setError("");
    try {
      const res = await remixAudioApi({
        trackId: selectedTrack.id,
        rightsConfirmed,
        mode: remixMode,
        targetGenre: remixGenre,
        tempoFactor: remixTempoFactor,
        pitchSemitones: remixPitch,
      });
      onTrackCreated(res.remixTrack);
      setRemixCompare({
        original: res.originalTrack,
        remixed: res.remixTrack,
        summary: res.summary,
      });
      onPlayTrack(res.remixTrack);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Remix failed.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-cyan-400">
            Waveform DAW, Multitrack Mixer & AI Remixer
          </p>
          <h2 className="mt-1 text-xl font-bold text-white">Audio Editor</h2>
          <p className="mt-1 text-xs text-slate-400">
            Inspect waveforms, trim, fade, shift pitch/tempo, reverse, strip silence, bounce multitrack stems, or remix tracks with A/B comparison.
          </p>
        </div>

        <div className="flex items-center gap-1.5 rounded-xl border border-slate-800 bg-[#0B1221] p-1">
          {[
            { id: "daw" as const, label: "Waveform Editor" },
            { id: "multitrack" as const, label: "Multitrack Mix & Merge" },
            { id: "remix" as const, label: "AI Music Remixer" },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setModeTab(t.id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
                modeTab === t.id ? "bg-blue-600 text-white" : "text-slate-400 hover:text-white"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Track Selector + Drag & Drop Import + WaveSurfer */}
      <div
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          handleUploadFiles(e.dataTransfer.files);
        }}
        className="rounded-2xl border border-slate-800 bg-[#0B1221] p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-1 min-w-[220px] items-center gap-2">
            <select
              value={selectedTrackId}
              onChange={(e) => setSelectedTrackId(e.target.value)}
              className="flex-1 rounded-xl border border-slate-800 bg-[#070B14] px-3 py-2 text-xs text-white"
            >
              <option value="">Select track from Music Library...</option>
              {tracks.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title} ({formatDuration(t.durationSec)} · {t.format.toUpperCase()})
                </option>
              ))}
            </select>
            <input
              ref={fileInputRef}
              type="file"
              accept=".mp3,.wav,.flac,.ogg,.m4a,audio/*"
              className="hidden"
              onChange={(e) => handleUploadFiles(e.target.files)}
            />
            <button
              type="button"
              disabled={uploading}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-200 hover:border-cyan-400"
            >
              {uploading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5 text-cyan-400" />}
              Import Audio
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleUndo}
              disabled={undoStack.length === 0}
              className="rounded-lg border border-slate-800 p-2 text-slate-300 hover:bg-slate-800 disabled:opacity-35"
              title="Undo Edit"
            >
              <Undo2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={handleRedo}
              disabled={redoStack.length === 0}
              className="rounded-lg border border-slate-800 p-2 text-slate-300 hover:bg-slate-800 disabled:opacity-35"
              title="Redo Edit"
            >
              <Redo2 className="h-3.5 w-3.5" />
            </button>
            {selectedTrack && (
              <button
                type="button"
                onClick={() => onOpenExport(selectedTrack)}
                className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-500"
              >
                <Download className="h-3.5 w-3.5" />
                Export
              </button>
            )}
          </div>
        </div>

        {/* Real WaveSurfer.js Waveform */}
        <div className="rounded-xl border border-slate-800 bg-[#060A14] p-3.5">
          {selectedTrack ? (
            <>
              <div ref={waveContainerRef} className="w-full" />
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={!waveReady}
                    onClick={() => waveSurferRef.current?.playPause()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-45"
                  >
                    {wavePlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                    {wavePlaying ? "Pause Waveform" : "Play Waveform"}
                  </button>
                  <button
                    type="button"
                    disabled={!waveReady}
                    onClick={() => setTrimStartSec(Number(waveCurrent.toFixed(1)))}
                    className="rounded-lg border border-slate-700 px-2.5 py-1.5 text-[11px] text-slate-300 hover:border-cyan-400"
                  >
                    Set Trim Start ({waveCurrent.toFixed(1)}s)
                  </button>
                  <button
                    type="button"
                    disabled={!waveReady}
                    onClick={() => setTrimEndSec(waveCurrent.toFixed(1))}
                    className="rounded-lg border border-slate-700 px-2.5 py-1.5 text-[11px] text-slate-300 hover:border-cyan-400"
                  >
                    Set Trim End
                  </button>
                </div>
                <span className="text-slate-400 tabular-nums">
                  {formatDuration(waveCurrent)} / {formatDuration(waveDuration || selectedTrack.durationSec)}
                </span>
              </div>
            </>
          ) : (
            <p className="py-6 text-center text-xs text-slate-500">
              Drag & drop an MP3, WAV, FLAC, OGG, or M4A file here, or select a library track above.
            </p>
          )}
        </div>

        {statusMsg && (
          <p className="rounded-lg border border-cyan-500/35 bg-cyan-500/10 px-3 py-2 text-xs text-cyan-200">
            {statusMsg}
          </p>
        )}
        {error && (
          <p className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
            {error}
          </p>
        )}
      </div>

      {/* Tab 1: Single-Track DAW Operations */}
      {modeTab === "daw" && (
        <div className="rounded-2xl border border-slate-800 bg-[#0B1221] p-5 space-y-4">
          <h3 className="text-sm font-semibold text-white">Precision Audio Operations</h3>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="text-xs text-slate-400">Output Track Name</label>
              <input
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                placeholder="Auto-named (Edited)"
                className="mt-1 w-full rounded-lg border border-slate-800 bg-[#070B14] px-2.5 py-1.5 text-xs text-white"
              />
            </div>
            <div>
              <label className="text-xs text-slate-400">Trim Start (sec)</label>
              <input
                type="number"
                min={0}
                step={0.1}
                value={trimStartSec}
                onChange={(e) => setTrimStartSec(Number(e.target.value) || 0)}
                className="mt-1 w-full rounded-lg border border-slate-800 bg-[#070B14] px-2.5 py-1.5 text-xs text-white tabular-nums"
              />
            </div>
            <div>
              <label className="text-xs text-slate-400">Trim End (sec · blank = full)</label>
              <input
                type="number"
                min={0}
                step={0.1}
                value={trimEndSec}
                onChange={(e) => setTrimEndSec(e.target.value)}
                placeholder="End of track"
                className="mt-1 w-full rounded-lg border border-slate-800 bg-[#070B14] px-2.5 py-1.5 text-xs text-white tabular-nums"
              />
            </div>
            <div>
              <label className="text-xs text-slate-400">Export Format</label>
              <select
                value={outputFormat}
                onChange={(e) => setOutputFormat(e.target.value as "mp3" | "wav" | "flac" | "ogg")}
                className="mt-1 w-full rounded-lg border border-slate-800 bg-[#070B14] px-2.5 py-1.5 text-xs text-white"
              >
                <option value="mp3">MP3</option>
                <option value="wav">WAV</option>
                <option value="flac">FLAC</option>
                <option value="ogg">OGG</option>
              </select>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <div>
              <div className="flex justify-between text-xs">
                <span className="text-slate-400">Fade In</span>
                <span className="text-cyan-400 tabular-nums">{fadeInSec}s</span>
              </div>
              <input type="range" min={0} max={8} step={0.5} value={fadeInSec} onChange={(e) => setFadeInSec(Number(e.target.value))} className="mt-1 w-full accent-cyan-400" />
            </div>
            <div>
              <div className="flex justify-between text-xs">
                <span className="text-slate-400">Fade Out</span>
                <span className="text-cyan-400 tabular-nums">{fadeOutSec}s</span>
              </div>
              <input type="range" min={0} max={8} step={0.5} value={fadeOutSec} onChange={(e) => setFadeOutSec(Number(e.target.value))} className="mt-1 w-full accent-cyan-400" />
            </div>
            <div>
              <div className="flex justify-between text-xs">
                <span className="text-slate-400">Volume Gain</span>
                <span className="text-cyan-400 tabular-nums">{volumeDb > 0 ? `+${volumeDb}` : volumeDb} dB</span>
              </div>
              <input type="range" min={-18} max={12} step={1} value={volumeDb} onChange={(e) => setVolumeDb(Number(e.target.value))} className="mt-1 w-full accent-blue-500" />
            </div>
            <div>
              <div className="flex justify-between text-xs">
                <span className="text-slate-400">Speed / Tempo</span>
                <span className="text-cyan-400 tabular-nums">{speed.toFixed(2)}x</span>
              </div>
              <input type="range" min={0.5} max={1.8} step={0.05} value={speed} onChange={(e) => setSpeed(Number(e.target.value))} className="mt-1 w-full accent-blue-500" />
            </div>
            <div>
              <div className="flex justify-between text-xs">
                <span className="text-slate-400">Pitch Shift</span>
                <span className="text-cyan-400 tabular-nums">{pitchSemitones > 0 ? `+${pitchSemitones}` : pitchSemitones} st</span>
              </div>
              <input type="range" min={-8} max={8} step={1} value={pitchSemitones} onChange={(e) => setPitchSemitones(Number(e.target.value))} className="mt-1 w-full accent-cyan-400" />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-800 pt-4">
            <div className="flex flex-wrap items-center gap-4 text-xs text-slate-300">
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input type="checkbox" checked={reverse} onChange={(e) => setReverse(e.target.checked)} className="accent-cyan-400" />
                Reverse Audio
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input type="checkbox" checked={removeSilence} onChange={(e) => setRemoveSilence(e.target.checked)} className="accent-cyan-400" />
                Auto Remove Silence
              </label>
              <label className="inline-flex items-center gap-2">
                <span>Loop Repeats:</span>
                <select
                  value={loopCount}
                  onChange={(e) => setLoopCount(Number(e.target.value))}
                  className="rounded border border-slate-700 bg-[#070B14] px-2 py-1 text-xs text-white"
                >
                  <option value={1}>1x (None)</option>
                  <option value={2}>2x</option>
                  <option value={3}>3x</option>
                  <option value={4}>4x</option>
                </select>
              </label>
            </div>

            <button
              type="button"
              disabled={busy || !selectedTrack}
              onClick={handleApplyDawEdit}
              className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-45"
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Scissors className="h-4 w-4" />}
              {busy ? "Processing Audio..." : "Apply Edit & Render New Version"}
            </button>
          </div>
        </div>
      )}

      {/* Tab 2: Multitrack Mixdown & Merge */}
      {modeTab === "multitrack" && (
        <div className="rounded-2xl border border-slate-800 bg-[#0B1221] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-white">Multitrack Timeline Workbench</h3>
              <p className="text-[11px] text-slate-400">
                Layer vocals over instrumentals (Mixdown) or stitch sections sequentially (Merge).
              </p>
            </div>
            <button
              type="button"
              onClick={() => addMultitrackSlot()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-500/40 bg-cyan-500/15 px-3.5 py-2 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/25"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Track Lane
            </button>
          </div>

          <div className="space-y-2.5">
            {slots.length === 0 ? (
              <p className="rounded-xl border border-dashed border-slate-800 py-6 text-center text-xs text-slate-500">
                Click "Add Track Lane" to layer 2 or more tracks from your Music Library.
              </p>
            ) : (
              slots.map((slot, idx) => (
                <div
                  key={slot.slotId}
                  className="grid gap-3 rounded-xl border border-slate-800 bg-[#070B14] p-3 md:grid-cols-12 items-center"
                >
                  <div className="md:col-span-5">
                    <label className="text-[10px] uppercase text-slate-500">Lane {idx + 1}</label>
                    <select
                      value={slot.trackId}
                      onChange={(e) =>
                        setSlots((prev) =>
                          prev.map((s) =>
                            s.slotId === slot.slotId ? { ...s, trackId: e.target.value } : s
                          )
                        )
                      }
                      className="mt-1 w-full rounded-lg border border-slate-800 bg-[#0B1221] px-2.5 py-1.5 text-xs text-white"
                    >
                      {tracks.map((t) => (
                        <option key={t.id} value={t.id}>{t.title}</option>
                      ))}
                    </select>
                  </div>
                  <div className="md:col-span-3">
                    <label className="text-[10px] uppercase text-slate-500">
                      Gain ({Math.round(slot.volume * 100)}%)
                    </label>
                    <input
                      type="range"
                      min={0.1}
                      max={1.5}
                      step={0.05}
                      value={slot.volume}
                      onChange={(e) =>
                        setSlots((prev) =>
                          prev.map((s) =>
                            s.slotId === slot.slotId ? { ...s, volume: Number(e.target.value) } : s
                          )
                        )
                      }
                      className="mt-1 w-full accent-cyan-400"
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className="text-[10px] uppercase text-slate-500">Offset (sec)</label>
                    <input
                      type="number"
                      min={0}
                      step={0.5}
                      value={slot.offsetSec}
                      onChange={(e) =>
                        setSlots((prev) =>
                          prev.map((s) =>
                            s.slotId === slot.slotId
                              ? { ...s, offsetSec: Math.max(0, Number(e.target.value) || 0) }
                              : s
                          )
                        )
                      }
                      className="mt-1 w-full rounded-lg border border-slate-800 bg-[#0B1221] px-2 py-1 text-xs text-white tabular-nums"
                    />
                  </div>
                  <div className="md:col-span-2 flex justify-end gap-1">
                    <button
                      type="button"
                      onClick={() => addMultitrackSlot(slot.trackId)}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
                      title="Duplicate lane"
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setSlots((prev) => prev.filter((s) => s.slotId !== slot.slotId))}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-500/20 hover:text-rose-300"
                      title="Remove lane"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 pt-4">
            <div className="flex flex-wrap items-center gap-2">
              <input
                value={mixTitle}
                onChange={(e) => setMixTitle(e.target.value)}
                className="rounded-xl border border-slate-800 bg-[#070B14] px-3 py-2 text-xs text-white"
              />
              <select
                value={mixMode}
                onChange={(e) => setMixMode(e.target.value as "mix" | "concat")}
                className="rounded-xl border border-slate-800 bg-[#070B14] px-3 py-2 text-xs text-white"
              >
                <option value="mix">Simultaneous Multitrack Mixdown</option>
                <option value="concat">Sequential Merge (Concatenate)</option>
              </select>
            </div>
            <button
              type="button"
              disabled={busy || slots.length === 0}
              onClick={handleBounceMultitrack}
              className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-45"
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Layers className="h-4 w-4" />}
              {busy ? "Rendering Mixdown..." : "Render Multitrack Audio"}
            </button>
          </div>
        </div>
      )}

      {/* Tab 3: AI Music Remixer */}
      {modeTab === "remix" && (
        <div className="rounded-2xl border border-slate-800 bg-[#0B1221] p-5 space-y-4">
          <div className="flex items-start gap-3 rounded-xl border border-blue-500/25 bg-blue-950/25 p-3.5 text-xs text-slate-300">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-cyan-400" />
            <div className="space-y-2">
              <p>
                Metis preserves your original file untouched and renders a separate remixed version for instant A/B comparison.
              </p>
              <label className="inline-flex items-center gap-2 font-medium text-white cursor-pointer">
                <input
                  type="checkbox"
                  checked={rightsConfirmed}
                  onChange={(e) => setRightsConfirmed(e.target.checked)}
                  className="accent-cyan-400"
                />
                I confirm that I own or hold valid rights/licensing to remix this audio track.
              </label>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="text-xs text-slate-400">Remix Transformation</label>
              <select
                value={remixMode}
                onChange={(e) =>
                  setRemixMode(
                    e.target.value as "tempo_shift" | "genre_layer" | "instrumental" | "vocal_isolate"
                  )
                }
                className="mt-1 w-full rounded-lg border border-slate-800 bg-[#070B14] px-2.5 py-2 text-xs text-white"
              >
                <option value="genre_layer">AI Genre Accompaniment Layer</option>
                <option value="tempo_shift">Tempo & Pitch Remix</option>
                <option value="instrumental">Instrumental (Center Vocal Reduce)</option>
                <option value="vocal_isolate">Vocal Focus / Isolation</option>
              </select>
            </div>
            <div>
              <label className="text-xs text-slate-400">Target Genre</label>
              <select
                value={remixGenre}
                onChange={(e) => setRemixGenre(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-800 bg-[#070B14] px-2.5 py-2 text-xs text-white"
              >
                {MUSIC_GENRES.map((g) => (
                  <option key={g} value={g}>{g}</option>
                ))}
              </select>
            </div>
            <div>
              <div className="flex justify-between text-xs">
                <span className="text-slate-400">Tempo Factor</span>
                <span className="text-cyan-400 tabular-nums">{remixTempoFactor.toFixed(2)}x</span>
              </div>
              <input
                type="range"
                min={0.7}
                max={1.4}
                step={0.02}
                value={remixTempoFactor}
                onChange={(e) => setRemixTempoFactor(Number(e.target.value))}
                className="mt-2 w-full accent-cyan-400"
              />
            </div>
            <div>
              <div className="flex justify-between text-xs">
                <span className="text-slate-400">Pitch Shift</span>
                <span className="text-cyan-400 tabular-nums">{remixPitch > 0 ? `+${remixPitch}` : remixPitch} st</span>
              </div>
              <input
                type="range"
                min={-6}
                max={6}
                step={1}
                value={remixPitch}
                onChange={(e) => setRemixPitch(Number(e.target.value))}
                className="mt-2 w-full accent-blue-500"
              />
            </div>
          </div>

          <button
            type="button"
            disabled={busy || !selectedTrack || !rightsConfirmed}
            onClick={handleRemix}
            className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-45"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
            {busy ? "Rendering AI Remix..." : "Generate Remix (Preserve Original)"}
          </button>

          {remixCompare && (
            <div className="rounded-xl border border-cyan-500/35 bg-[#070B14] p-4 space-y-3">
              <p className="text-xs font-semibold text-white">A/B Comparison Ready</p>
              <p className="text-[11px] text-slate-400">{remixCompare.summary}</p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => onPlayTrack(remixCompare.original)}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium ${
                    activeTrack?.id === remixCompare.original.id && isPlaying
                      ? "border-cyan-400 bg-cyan-500/20 text-white"
                      : "border-slate-700 text-slate-300"
                  }`}
                >
                  <Play className="h-3.5 w-3.5" />
                  Play A: Original
                </button>
                <button
                  type="button"
                  onClick={() => onPlayTrack(remixCompare.remixed)}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium ${
                    activeTrack?.id === remixCompare.remixed.id && isPlaying
                      ? "border-cyan-400 bg-blue-600 text-white"
                      : "border-blue-500/50 bg-blue-600/20 text-cyan-200"
                  }`}
                >
                  <Play className="h-3.5 w-3.5" />
                  Play B: Remixed
                </button>
                <button
                  type="button"
                  onClick={() => onOpenExport(remixCompare.remixed)}
                  className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white"
                >
                  <Download className="h-3.5 w-3.5" />
                  Download Remix
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

const DEFAULT_BEAT_A: BeatPatternSpec = {
  title: "Royal Trap 808",
  genre: "Trap",
  bpm: 136,
  swing: 0.08,
  steps: 16,
  tracks: {
    kick: [0, 3, 8, 10],
    snare: [4, 12],
    clap: [4, 12],
    hihat: [0, 2, 4, 6, 7, 8, 10, 12, 14, 15],
    openHat: [14],
    perc: [7, 15],
    bass808: [
      { step: 0, midi: 36, velocity: 0.95 },
      { step: 6, midi: 39, velocity: 0.88 },
      { step: 10, midi: 34, velocity: 0.9 },
    ],
  },
};

const DEFAULT_BEAT_B: BeatPatternSpec = {
  title: "Midnight Lo-Fi Groove",
  genre: "Lo-fi",
  bpm: 88,
  swing: 0.24,
  steps: 16,
  tracks: {
    kick: [0, 7, 10],
    snare: [4, 12],
    clap: [],
    hihat: [0, 2, 4, 6, 8, 10, 12, 14],
    openHat: [10],
    perc: [15],
    bass808: [
      { step: 0, midi: 36, velocity: 0.8 },
      { step: 8, midi: 41, velocity: 0.78 },
    ],
  },
};

export function BeatMakerView({
  onTrackCreated,
  onPlayTrack,
  onOpenExport,
}: {
  onTrackCreated: (track: MusicTrackItem) => void;
  onPlayTrack: (track: MusicTrackItem) => void;
  onOpenExport: (track: MusicTrackItem) => void;
}) {
  const [activeSlot, setActiveSlot] = useState<"A" | "B">("A");
  const [patternA, setPatternA] = useState<BeatPatternSpec>(DEFAULT_BEAT_A);
  const [patternB, setPatternB] = useState<BeatPatternSpec>(DEFAULT_BEAT_B);
  const [beatPrompt, setBeatPrompt] = useState("Hard-hitting modern trap beat with rolling hi-hats and deep 808 glides");
  const [mood, setMood] = useState("Energetic");
  const [loops, setLoops] = useState(4);
  const [playingLoop, setPlayingLoop] = useState(false);
  const [currentStep, setCurrentStep] = useState(-1);
  const [busyAi, setBusyAi] = useState(false);
  const [busyBounce, setBusyBounce] = useState(false);
  const [error, setError] = useState("");
  const [bouncedTrack, setBouncedTrack] = useState<MusicTrackItem | null>(null);

  const pattern = activeSlot === "A" ? patternA : patternB;
  const patternRef = useRef(pattern);
  patternRef.current = pattern;

  const updatePattern = (updater: (p: BeatPatternSpec) => BeatPatternSpec) => {
    if (activeSlot === "A") setPatternA(updater);
    else setPatternB(updater);
  };

  useEffect(() => {
    return () => stopAllBrowserSynth();
  }, []);

  const togglePlayLoop = async () => {
    if (playingLoop) {
      stopAllBrowserSynth();
      setPlayingLoop(false);
      setCurrentStep(-1);
      return;
    }
    setPlayingLoop(true);
    await startBeatSequencerLoop(
      () => patternRef.current,
      (s) => setCurrentStep(s)
    );
  };

  const toggleDrumStep = (
    lane: "kick" | "snare" | "clap" | "hihat" | "openHat" | "perc",
    step: number
  ) => {
    updatePattern((p) => {
      const cur = p.tracks[lane];
      const next = cur.includes(step)
        ? cur.filter((x) => x !== step)
        : [...cur, step].sort((a, b) => a - b);
      return { ...p, tracks: { ...p.tracks, [lane]: next } };
    });
  };

  const toggle808Step = (step: number) => {
    updatePattern((p) => {
      const exists = p.tracks.bass808.some((x) => x.step === step);
      const next = exists
        ? p.tracks.bass808.filter((x) => x.step !== step)
        : [...p.tracks.bass808, { step, midi: step % 4 === 0 ? 36 : 39, velocity: 0.9 }].sort(
            (a, b) => a.step - b.step
          );
      return { ...p, tracks: { ...p.tracks, bass808: next } };
    });
  };

  const handleAiBeat = async () => {
    setBusyAi(true);
    setError("");
    try {
      const res = await generateBeatApi({
        genre: pattern.genre,
        bpm: pattern.bpm,
        mood,
        prompt: beatPrompt,
      });
      updatePattern(() => res.beatPattern);
      setBouncedTrack(res.track);
      onTrackCreated(res.track);
      onPlayTrack(res.track);
    } catch (err) {
      setError(err instanceof Error ? err.message : "AI beat generation failed.");
    } finally {
      setBusyAi(false);
    }
  };

  const handleBounceBeat = async () => {
    setBusyBounce(true);
    setError("");
    try {
      const res = await renderBeatPatternApi(pattern, loops);
      setBouncedTrack(res.track);
      onTrackCreated(res.track);
      onPlayTrack(res.track);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Beat bounce failed.");
    } finally {
      setBusyBounce(false);
    }
  };

  const lanes: Array<{ key: "kick" | "snare" | "clap" | "hihat" | "openHat" | "perc"; label: string; color: string }> = [
    { key: "kick", label: "Kick", color: "bg-blue-600" },
    { key: "snare", label: "Snare", color: "bg-cyan-500" },
    { key: "clap", label: "Clap", color: "bg-sky-500" },
    { key: "hihat", label: "Closed Hat", color: "bg-indigo-500" },
    { key: "openHat", label: "Open Hat", color: "bg-teal-400" },
    { key: "perc", label: "Percussion", color: "bg-blue-400" },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-cyan-400">
            16-Step Drum Machine & 808 Bass Sequencer
          </p>
          <h2 className="mt-1 text-xl font-bold text-white">Beat Maker</h2>
          <p className="mt-1 text-xs text-slate-400">
            Program custom grooves with live Tone.js playback, toggle Pattern A/B variations, generate AI beats, and bounce real MP3 + MIDI loops.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={togglePlayLoop}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold text-white ${
              playingLoop ? "bg-rose-600 hover:bg-rose-500" : "bg-cyan-600 hover:bg-cyan-500"
            }`}
          >
            {playingLoop ? <Square className="h-3.5 w-3.5 fill-current" /> : <Play className="h-3.5 w-3.5" />}
            {playingLoop ? "Stop Loop" : "Play Live Loop"}
          </button>
          <button
            type="button"
            disabled={busyBounce}
            onClick={handleBounceBeat}
            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-50"
          >
            {busyBounce ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
            Bounce MP3 + MIDI
          </button>
        </div>
      </div>

      {/* AI Beat Generator Bar */}
      <div className="rounded-2xl border border-slate-800 bg-[#0B1221] p-5 space-y-4">
        <div className="grid gap-3 md:grid-cols-12">
          <div className="md:col-span-5">
            <label className="text-xs text-slate-400">AI Beat Prompt</label>
            <input
              value={beatPrompt}
              onChange={(e) => setBeatPrompt(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-800 bg-[#070B14] px-3 py-2 text-xs text-white"
            />
          </div>
          <div className="md:col-span-2">
            <label className="text-xs text-slate-400">Style</label>
            <select
              value={pattern.genre}
              onChange={(e) => updatePattern((p) => ({ ...p, genre: e.target.value }))}
              className="mt-1 w-full rounded-xl border border-slate-800 bg-[#070B14] px-2.5 py-2 text-xs text-white"
            >
              {BEAT_GENRES.map((g) => (
                <option key={g} value={g}>{g}</option>
              ))}
            </select>
          </div>
          <div className="md:col-span-2">
            <label className="text-xs text-slate-400">Mood</label>
            <select
              value={mood}
              onChange={(e) => setMood(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-800 bg-[#070B14] px-2.5 py-2 text-xs text-white"
            >
              {MUSIC_MOODS.map((m) => (
                <option key={m} value={m}>{m}</option>
              ))}
            </select>
          </div>
          <div className="md:col-span-3 flex items-end">
            <button
              type="button"
              disabled={busyAi}
              onClick={handleAiBeat}
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-50"
            >
              {busyAi ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
              {busyAi ? "Generating Beat..." : "AI Generate Beat"}
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-800 pt-3">
          <div className="flex flex-wrap items-center gap-4 text-xs">
            <div className="flex items-center gap-1 rounded-lg border border-slate-800 bg-[#070B14] p-0.5">
              {(["A", "B"] as const).map((slot) => (
                <button
                  key={slot}
                  type="button"
                  onClick={() => setActiveSlot(slot)}
                  className={`rounded-md px-3 py-1 text-xs font-semibold ${
                    activeSlot === slot ? "bg-blue-600 text-white" : "text-slate-400"
                  }`}
                >
                  Pattern {slot}
                </button>
              ))}
            </div>
            <label className="flex items-center gap-2 text-slate-300 tabular-nums">
              <span>BPM: {pattern.bpm}</span>
              <input
                type="range"
                min={65}
                max={180}
                value={pattern.bpm}
                onChange={(e) => updatePattern((p) => ({ ...p, bpm: Number(e.target.value) }))}
                className="w-24 accent-cyan-400"
              />
            </label>
            <label className="flex items-center gap-2 text-slate-300 tabular-nums">
              <span>Swing: {Math.round(pattern.swing * 100)}%</span>
              <input
                type="range"
                min={0}
                max={0.4}
                step={0.02}
                value={pattern.swing}
                onChange={(e) => updatePattern((p) => ({ ...p, swing: Number(e.target.value) }))}
                className="w-20 accent-blue-500"
              />
            </label>
            <label className="flex items-center gap-1.5 text-slate-300">
              <span>Bounce Bars:</span>
              <select
                value={loops}
                onChange={(e) => setLoops(Number(e.target.value))}
                className="rounded border border-slate-700 bg-[#070B14] px-2 py-1 text-xs text-white"
              >
                <option value={2}>2 Bars</option>
                <option value={4}>4 Bars</option>
                <option value={8}>8 Bars</option>
              </select>
            </label>
          </div>

          <button
            type="button"
            onClick={() =>
              updatePattern((p) => ({
                ...p,
                tracks: { kick: [], snare: [], clap: [], hihat: [], openHat: [], perc: [], bass808: [] },
              }))
            }
            className="text-xs text-slate-400 hover:text-rose-300"
          >
            Clear Grid
          </button>
        </div>

        {error && (
          <p className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-2.5 text-xs text-rose-200">
            {error}
          </p>
        )}
      </div>

      {/* 16-Step Sequencer Grid */}
      <div className="rounded-2xl border border-slate-800 bg-[#0B1221] p-5 overflow-x-auto">
        <div className="min-w-[680px] space-y-2">
          <div className="grid grid-cols-[96px_repeat(16,minmax(0,1fr))] gap-1.5 text-center text-[10px] text-slate-500 tabular-nums">
            <div className="text-left font-semibold text-slate-300">{pattern.title}</div>
            {Array.from({ length: 16 }).map((_, s) => (
              <div
                key={s}
                className={
                  currentStep === s
                    ? "font-bold text-cyan-400"
                    : s % 4 === 0
                      ? "text-slate-300"
                      : ""
                }
              >
                {s + 1}
              </div>
            ))}
          </div>

          {lanes.map((lane) => (
            <div
              key={lane.key}
              className="grid grid-cols-[96px_repeat(16,minmax(0,1fr))] gap-1.5 items-center"
            >
              <span className="text-xs font-medium text-slate-300">{lane.label}</span>
              {Array.from({ length: 16 }).map((_, step) => {
                const active = pattern.tracks[lane.key].includes(step);
                const isCur = currentStep === step;
                return (
                  <button
                    key={step}
                    type="button"
                    onClick={() => toggleDrumStep(lane.key, step)}
                    className={`h-8 rounded-lg border transition ${
                      active
                        ? `${lane.color} border-white/25 shadow-sm`
                        : step % 4 === 0
                          ? "border-slate-800 bg-[#0E182D] hover:bg-slate-800"
                          : "border-slate-800/70 bg-[#070B14] hover:bg-slate-800/70"
                    } ${isCur ? "ring-2 ring-cyan-400" : ""}`}
                    aria-label={`${lane.label} step ${step + 1}`}
                  />
                );
              })}
            </div>
          ))}

          {/* 808 Bass Lane */}
          <div className="grid grid-cols-[96px_repeat(16,minmax(0,1fr))] gap-1.5 items-center pt-1 border-t border-slate-800/70">
            <span className="text-xs font-semibold text-cyan-400">808 Bass</span>
            {Array.from({ length: 16 }).map((_, step) => {
              const hit = pattern.tracks.bass808.find((x) => x.step === step);
              const isCur = currentStep === step;
              return (
                <button
                  key={step}
                  type="button"
                  onClick={() => toggle808Step(step)}
                  className={`h-8 rounded-lg border text-[10px] font-semibold tabular-nums transition ${
                    hit
                      ? "border-cyan-300 bg-gradient-to-b from-cyan-500 to-blue-700 text-white"
                      : "border-slate-800 bg-[#070B14] text-slate-600 hover:bg-slate-800"
                  } ${isCur ? "ring-2 ring-cyan-400" : ""}`}
                >
                  {hit ? hit.midi : ""}
                </button>
              );
            })}
          </div>
        </div>

        {bouncedTrack && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-cyan-500/30 bg-[#070B14] p-3">
            <div className="flex items-center gap-2.5 text-xs">
              <Drum className="h-4 w-4 text-cyan-400" />
              <span className="font-semibold text-white">{bouncedTrack.title}</span>
              <span className="text-slate-400 tabular-nums">
                {formatDuration(bouncedTrack.durationSec)} · {bouncedTrack.bpm} BPM · MP3 + MIDI
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onPlayTrack(bouncedTrack)}
                className="rounded-lg border border-slate-700 px-3 py-1 text-xs text-slate-200 hover:border-cyan-400"
              >
                Play Bounce
              </button>
              <button
                type="button"
                onClick={() => onOpenExport(bouncedTrack)}
                className="rounded-lg bg-blue-600 px-3 py-1 text-xs font-semibold text-white hover:bg-blue-500"
              >
                Download MP3 / MIDI
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
