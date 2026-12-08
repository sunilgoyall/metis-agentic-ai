import React, { useState } from "react";
import {
  Check,
  Cloud,
  CloudOff,
  Copy,
  Disc3,
  Download,
  Edit3,
  FolderPlus,
  History,
  Loader2,
  LogOut,
  Music,
  Pause,
  Play,
  Radio,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Trash2,
} from "lucide-react";
import type { User } from "firebase/auth";
import {
  createMusicFolderApi,
  deleteMusicFolderApi,
  deleteMusicTrackApi,
  duplicateMusicTrackApi,
  generateSfxApi,
  masterAudioApi,
  updateMusicTrackApi,
} from "../../lib/musicApi";
import {
  formatBytes,
  formatDuration,
  MASTERING_PROFILES,
  SFX_PRESET_PROMPTS,
  type MasteringProfile,
  type MusicFolderItem,
  type MusicSettings,
  type MusicTrackItem,
  type VisualizerMode,
} from "../../types/music";
import { EmptyTrackPrompt } from "./MusicIconAndPlayer";

export function MixingMasteringView({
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
  const [sourceTrackId, setSourceTrackId] = useState(initialTrack?.id || tracks[0]?.id || "");
  const [profile, setProfile] = useState<MasteringProfile>("streaming");
  const [bassDb, setBassDb] = useState(1.5);
  const [midDb, setMidDb] = useState(0);
  const [trebleDb, setTrebleDb] = useState(1.2);
  const [compression, setCompression] = useState(0.45);
  const [reverb, setReverb] = useState(0.12);
  const [delay, setDelay] = useState(0);
  const [stereoWidth, setStereoWidth] = useState(1.15);
  const [noiseReduction, setNoiseReduction] = useState(false);
  const [vocalEnhance, setVocalEnhance] = useState(false);
  const [limiter, setLimiter] = useState(true);
  const [outputFormat, setOutputFormat] = useState<"mp3" | "wav">("mp3");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<{
    original: MusicTrackItem;
    mastered: MusicTrackItem;
    chainSummary: string;
  } | null>(null);

  React.useEffect(() => {
    if (initialTrack) {
      setSourceTrackId(initialTrack.id);
      onClearInitial?.();
    } else if (!sourceTrackId && tracks[0]) {
      setSourceTrackId(tracks[0].id);
    }
  }, [initialTrack, tracks, sourceTrackId, onClearInitial]);

  const sourceTrack = tracks.find((t) => t.id === sourceTrackId) || null;

  const handleMaster = async () => {
    if (!sourceTrack) return;
    setBusy(true);
    setError("");
    try {
      const res = await masterAudioApi({
        trackId: sourceTrack.id,
        profile,
        bassDb,
        midDb,
        trebleDb,
        compression,
        reverb,
        delay,
        noiseReduction,
        stereoWidth,
        vocalEnhance,
        limiter,
        outputFormat,
      });
      onTrackCreated(res.track);
      setResult({
        original: sourceTrack,
        mastered: res.track,
        chainSummary: res.chainSummary,
      });
      onPlayTrack(res.track);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Mastering failed.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-cyan-400">
          EBU R128 Loudness, Multi-Band EQ & Stereo Imaging
        </p>
        <h2 className="mt-1 text-xl font-bold text-white">Mixing & Mastering</h2>
        <p className="mt-1 text-xs text-slate-400">
          Polish tracks with real FFmpeg DSP mastering chains tailored for Streaming, Podcast, Cinematic, Studio, Radio, or Social Media release—with instant A/B before/after comparison.
        </p>
      </div>

      {/* 6 Mastering Profiles */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {MASTERING_PROFILES.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => setProfile(p.id)}
            className={`rounded-xl border p-4 text-left transition ${
              profile === p.id
                ? "border-cyan-400 bg-blue-600/20 text-white"
                : "border-slate-800 bg-[#0B1221] text-slate-300 hover:border-slate-700"
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold">{p.label}</span>
              <span className="text-[11px] font-semibold text-cyan-400 tabular-nums">
                {p.targetLufs}
              </span>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-400">{p.summary}</p>
          </button>
        ))}
      </div>

      <div className="rounded-2xl border border-slate-800 bg-[#0B1221] p-5 space-y-5">
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="sm:col-span-2">
            <label className="text-xs text-slate-400">Source Audio Track</label>
            <select
              value={sourceTrackId}
              onChange={(e) => setSourceTrackId(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-800 bg-[#070B14] px-3 py-2 text-xs text-white"
            >
              <option value="">Choose track from library...</option>
              {tracks.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title} ({formatDuration(t.durationSec)} · {t.genre})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-xs text-slate-400">Master Format</label>
            <select
              value={outputFormat}
              onChange={(e) => setOutputFormat(e.target.value as "mp3" | "wav")}
              className="mt-1 w-full rounded-xl border border-slate-800 bg-[#070B14] px-3 py-2 text-xs text-white"
            >
              <option value="mp3">MP3 (320 kbps Master)</option>
              <option value="wav">WAV (Uncompressed PCM)</option>
            </select>
          </div>
        </div>

        {/* DSP Rack Sliders */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <div className="flex justify-between text-xs">
              <span className="text-slate-400">Low / Bass EQ</span>
              <span className="text-cyan-400 tabular-nums">{bassDb > 0 ? `+${bassDb}` : bassDb} dB</span>
            </div>
            <input type="range" min={-8} max={8} step={0.5} value={bassDb} onChange={(e) => setBassDb(Number(e.target.value))} className="mt-1.5 w-full accent-blue-500" />
          </div>
          <div>
            <div className="flex justify-between text-xs">
              <span className="text-slate-400">Midrange EQ</span>
              <span className="text-cyan-400 tabular-nums">{midDb > 0 ? `+${midDb}` : midDb} dB</span>
            </div>
            <input type="range" min={-8} max={8} step={0.5} value={midDb} onChange={(e) => setMidDb(Number(e.target.value))} className="mt-1.5 w-full accent-blue-500" />
          </div>
          <div>
            <div className="flex justify-between text-xs">
              <span className="text-slate-400">Air / Treble EQ</span>
              <span className="text-cyan-400 tabular-nums">{trebleDb > 0 ? `+${trebleDb}` : trebleDb} dB</span>
            </div>
            <input type="range" min={-8} max={8} step={0.5} value={trebleDb} onChange={(e) => setTrebleDb(Number(e.target.value))} className="mt-1.5 w-full accent-cyan-400" />
          </div>
          <div>
            <div className="flex justify-between text-xs">
              <span className="text-slate-400">Stereo Width</span>
              <span className="text-cyan-400 tabular-nums">{Math.round(stereoWidth * 100)}%</span>
            </div>
            <input type="range" min={0.6} max={1.6} step={0.05} value={stereoWidth} onChange={(e) => setStereoWidth(Number(e.target.value))} className="mt-1.5 w-full accent-cyan-400" />
          </div>
          <div>
            <div className="flex justify-between text-xs">
              <span className="text-slate-400">Bus Compression</span>
              <span className="text-cyan-400 tabular-nums">{Math.round(compression * 100)}%</span>
            </div>
            <input type="range" min={0} max={1} step={0.05} value={compression} onChange={(e) => setCompression(Number(e.target.value))} className="mt-1.5 w-full accent-blue-500" />
          </div>
          <div>
            <div className="flex justify-between text-xs">
              <span className="text-slate-400">Studio Reverb</span>
              <span className="text-cyan-400 tabular-nums">{Math.round(reverb * 100)}%</span>
            </div>
            <input type="range" min={0} max={0.6} step={0.04} value={reverb} onChange={(e) => setReverb(Number(e.target.value))} className="mt-1.5 w-full accent-cyan-400" />
          </div>
          <div>
            <div className="flex justify-between text-xs">
              <span className="text-slate-400">Spatial Delay</span>
              <span className="text-cyan-400 tabular-nums">{Math.round(delay * 100)}%</span>
            </div>
            <input type="range" min={0} max={0.5} step={0.05} value={delay} onChange={(e) => setDelay(Number(e.target.value))} className="mt-1.5 w-full accent-cyan-400" />
          </div>
          <div className="flex flex-col justify-center gap-2 text-xs text-slate-300">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={noiseReduction} onChange={(e) => setNoiseReduction(e.target.checked)} className="accent-cyan-400" />
              FFT Noise Reduction
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={vocalEnhance} onChange={(e) => setVocalEnhance(e.target.checked)} className="accent-cyan-400" />
              Vocal Clarity Presence
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={limiter} onChange={(e) => setLimiter(e.target.checked)} className="accent-cyan-400" />
              True-Peak Limiter
            </label>
          </div>
        </div>

        {error && (
          <p className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-2.5 text-xs text-rose-200">
            {error}
          </p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 pt-4">
          <button
            type="button"
            disabled={busy || !sourceTrack}
            onClick={handleMaster}
            className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-45"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Disc3 className="h-4 w-4" />}
            {busy ? "Mastering Audio Chain..." : `Master Track (${profile})`}
          </button>

          {result && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onPlayTrack(result.original)}
                className={`rounded-lg border px-3 py-1.5 text-xs font-medium ${
                  activeTrack?.id === result.original.id && isPlaying
                    ? "border-cyan-400 bg-cyan-500/20 text-white"
                    : "border-slate-700 text-slate-300"
                }`}
              >
                A: Original
              </button>
              <button
                type="button"
                onClick={() => onPlayTrack(result.mastered)}
                className={`rounded-lg border px-3 py-1.5 text-xs font-medium ${
                  activeTrack?.id === result.mastered.id && isPlaying
                    ? "border-cyan-400 bg-blue-600 text-white"
                    : "border-blue-500/50 bg-blue-600/20 text-cyan-200"
                }`}
              >
                B: Mastered
              </button>
              <button
                type="button"
                onClick={() => onOpenExport(result.mastered)}
                className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white"
              >
                <Download className="h-3.5 w-3.5" />
                Export Master
              </button>
            </div>
          )}
        </div>

        {result && (
          <p className="rounded-xl border border-cyan-500/25 bg-[#070B14] p-3 text-[11px] text-slate-300">
            <span className="font-semibold text-cyan-400">DSP Chain Applied: </span>
            {result.chainSummary}
          </p>
        )}
      </div>
    </div>
  );
}

export function SoundEffectsView({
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
  const [prompt, setPrompt] = useState(SFX_PRESET_PROMPTS[0]);
  const [durationSec, setDurationSec] = useState(6);
  const [intensity, setIntensity] = useState(0.75);
  const [atmosphere, setAtmosphere] = useState("Cinematic");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sfxList, setSfxList] = useState<MusicTrackItem[]>([]);

  const handleGenerate = async () => {
    if (!prompt.trim()) return;
    setBusy(true);
    setError("");
    try {
      const res = await generateSfxApi({ prompt, durationSec, intensity, atmosphere });
      setSfxList((prev) => [res.track, ...prev]);
      onTrackCreated(res.track);
      onPlayTrack(res.track);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sound effect synthesis failed.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-cyan-400">
          Acoustic Foley, Ambience & Cinematic Sound Design
        </p>
        <h2 className="mt-1 text-xl font-bold text-white">Sound Effects Generator</h2>
        <p className="mt-1 text-xs text-slate-400">
          Synthesize custom cinematic impacts, weather, environments, sci-fi engines, horror atmospheres, and game audio from natural descriptions.
        </p>
      </div>

      <div className="rounded-2xl border border-slate-800 bg-[#0B1221] p-5 space-y-4">
        <div>
          <label className="text-xs font-medium text-slate-300">Sound Effect Description</label>
          <textarea
            rows={2}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            className="mt-1.5 w-full rounded-xl border border-slate-800 bg-[#070B14] p-3 text-sm text-white focus:border-cyan-500 focus:outline-none"
          />
          <div className="mt-2.5 grid grid-cols-2 gap-1.5 sm:grid-cols-3 lg:grid-cols-4">
            {SFX_PRESET_PROMPTS.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPrompt(p)}
                className="rounded-lg border border-slate-800 bg-[#070B14] px-2.5 py-1.5 text-left text-[11px] text-slate-300 hover:border-cyan-400 hover:text-white truncate"
              >
                {p}
              </button>
            ))}
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <div className="flex justify-between text-xs">
              <span className="text-slate-400">Duration</span>
              <span className="text-cyan-400 tabular-nums">{durationSec}s</span>
            </div>
            <input type="range" min={2} max={20} step={1} value={durationSec} onChange={(e) => setDurationSec(Number(e.target.value))} className="mt-1.5 w-full accent-cyan-400" />
          </div>
          <div>
            <div className="flex justify-between text-xs">
              <span className="text-slate-400">Intensity</span>
              <span className="text-cyan-400 tabular-nums">{Math.round(intensity * 100)}%</span>
            </div>
            <input type="range" min={0.2} max={1} step={0.05} value={intensity} onChange={(e) => setIntensity(Number(e.target.value))} className="mt-1.5 w-full accent-blue-500" />
          </div>
          <div>
            <label className="text-xs text-slate-400">Atmosphere</label>
            <select
              value={atmosphere}
              onChange={(e) => setAtmosphere(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-800 bg-[#070B14] px-2.5 py-1.5 text-xs text-white"
            >
              <option value="Cinematic">Cinematic</option>
              <option value="Natural & Realistic">Natural & Realistic</option>
              <option value="Sci-Fi Futuristic">Sci-Fi Futuristic</option>
              <option value="Dark & Eerie">Dark & Eerie</option>
              <option value="Arcade / Game">Arcade / Game</option>
            </select>
          </div>
        </div>

        {error && (
          <p className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-2.5 text-xs text-rose-200">
            {error}
          </p>
        )}

        <button
          type="button"
          disabled={busy || !prompt.trim()}
          onClick={handleGenerate}
          className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-50"
        >
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Radio className="h-4 w-4" />}
          {busy ? "Synthesizing Sound Effect..." : "Generate Sound Effect"}
        </button>
      </div>

      {sfxList.length > 0 && (
        <div className="rounded-2xl border border-slate-800 bg-[#0B1221] p-5 space-y-2.5">
          <h3 className="text-sm font-semibold text-white">Generated Sound Effects</h3>
          {sfxList.map((t) => (
            <div
              key={t.id}
              className="flex items-center justify-between gap-3 rounded-xl border border-slate-800 bg-[#070B14] p-3"
            >
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={() => onPlayTrack(t)}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue-600 text-white"
                >
                  {activeTrack?.id === t.id && isPlaying ? (
                    <Pause className="h-3.5 w-3.5" />
                  ) : (
                    <Play className="h-3.5 w-3.5 ml-0.5" />
                  )}
                </button>
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-white">{t.title}</p>
                  <p className="text-[11px] text-slate-400 tabular-nums">
                    {formatDuration(t.durationSec)} · {t.mood} · MP3
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onOpenExport(t)}
                className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white"
              >
                <Download className="h-3.5 w-3.5" />
                Export
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function MyMusicLibraryView({
  tracks,
  folders,
  activeTrack,
  isPlaying,
  onPlayTrack,
  onOpenExport,
  onOpenInEditor,
  onOpenInComposer,
  onOpenInMastering,
  onLibraryChanged,
  onNavigateGenerate,
}: {
  tracks: MusicTrackItem[];
  folders: MusicFolderItem[];
  activeTrack: MusicTrackItem | null;
  isPlaying: boolean;
  onPlayTrack: (track: MusicTrackItem) => void;
  onOpenExport: (track: MusicTrackItem) => void;
  onOpenInEditor: (track: MusicTrackItem) => void;
  onOpenInComposer: (track: MusicTrackItem) => void;
  onOpenInMastering: (track: MusicTrackItem) => void;
  onLibraryChanged: () => void;
  onNavigateGenerate: () => void;
}) {
  const [selectedFolder, setSelectedFolder] = useState("mfolder_all");
  const [search, setSearch] = useState("");
  const [newFolderName, setNewFolderName] = useState("");
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [historyTrackId, setHistoryTrackId] = useState<string | null>(null);

  const filtered = tracks.filter((t) => {
    const matchFolder = selectedFolder === "mfolder_all" || t.folderId === selectedFolder;
    const q = search.trim().toLowerCase();
    const matchQuery =
      !q ||
      t.title.toLowerCase().includes(q) ||
      t.genre.toLowerCase().includes(q) ||
      t.mood.toLowerCase().includes(q) ||
      (t.notes || "").toLowerCase().includes(q);
    return matchFolder && matchQuery;
  });

  const handleAddFolder = async () => {
    if (!newFolderName.trim()) return;
    await createMusicFolderApi(newFolderName.trim());
    setNewFolderName("");
    onLibraryChanged();
  };

  const handleRenameSave = async (trackId: string) => {
    if (!renameValue.trim()) return;
    await updateMusicTrackApi(trackId, {
      title: renameValue.trim(),
      historyNote: `Renamed to "${renameValue.trim()}"`,
    });
    setRenamingId(null);
    onLibraryChanged();
  };

  const handleDuplicate = async (trackId: string) => {
    await duplicateMusicTrackApi(trackId);
    onLibraryChanged();
  };

  const handleDelete = async (trackId: string) => {
    await deleteMusicTrackApi(trackId);
    onLibraryChanged();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-cyan-400">
            Persistent Vault, Folders & Version History
          </p>
          <h2 className="mt-1 text-xl font-bold text-white">My Music Library</h2>
          <p className="mt-1 text-xs text-slate-400">
            Organize songs, stems, beats, vocals, and masters. Reopen any project in Composer, Audio Editor, or Mastering, or export in 7 formats including MP4 Visualizer Video.
          </p>
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-500" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search tracks, genres, moods..."
            className="w-full rounded-xl border border-slate-800 bg-[#0B1221] pl-8 pr-3 py-2 text-xs text-white placeholder:text-slate-500"
          />
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Folders Column */}
        <div className="space-y-3 lg:col-span-3">
          <div className="rounded-2xl border border-slate-800 bg-[#0B1221] p-4 space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Folders
            </p>
            <div className="space-y-1">
              {folders.map((f) => {
                const count =
                  f.id === "mfolder_all"
                    ? tracks.length
                    : tracks.filter((t) => t.folderId === f.id).length;
                return (
                  <div
                    key={f.id}
                    className={`flex items-center justify-between rounded-lg px-2.5 py-2 text-xs transition ${
                      selectedFolder === f.id
                        ? "bg-blue-600/25 text-white font-semibold"
                        : "text-slate-300 hover:bg-slate-800/70"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedFolder(f.id)}
                      className="flex-1 text-left truncate"
                    >
                      {f.name}
                    </button>
                    <div className="flex items-center gap-1.5">
                      <span className="text-[11px] text-slate-400 tabular-nums">{count}</span>
                      {!["mfolder_all", "mfolder_songs", "mfolder_beats", "mfolder_vocals"].includes(
                        f.id
                      ) && (
                        <button
                          type="button"
                          onClick={async () => {
                            await deleteMusicFolderApi(f.id);
                            if (selectedFolder === f.id) setSelectedFolder("mfolder_all");
                            onLibraryChanged();
                          }}
                          className="text-slate-500 hover:text-rose-400"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="flex items-center gap-1.5 pt-2 border-t border-slate-800">
              <input
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                placeholder="New folder..."
                className="flex-1 min-w-0 rounded-lg border border-slate-800 bg-[#070B14] px-2.5 py-1.5 text-xs text-white"
              />
              <button
                type="button"
                onClick={handleAddFolder}
                className="rounded-lg bg-blue-600 p-1.5 text-white hover:bg-blue-500"
                title="Create folder"
              >
                <FolderPlus className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Tracks List */}
        <div className="lg:col-span-9">
          {filtered.length === 0 ? (
            <EmptyTrackPrompt
              title="No matching music tracks"
              subtitle="Generate a track, bounce a beat, record vocals, or upload audio to populate this folder."
              actionLabel="Create New Music"
              onAction={onNavigateGenerate}
            />
          ) : (
            <div className="space-y-2.5">
              {filtered.map((t) => {
                const playingThis = activeTrack?.id === t.id && isPlaying;
                const showingHistory = historyTrackId === t.id;
                return (
                  <div
                    key={t.id}
                    className="rounded-xl border border-slate-800 bg-[#0B1221] p-4 transition hover:border-slate-700"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex min-w-0 flex-1 items-center gap-3">
                        <button
                          type="button"
                          onClick={() => onPlayTrack(t)}
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-blue-600 text-white hover:bg-blue-500"
                        >
                          {playingThis ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4 ml-0.5" />}
                        </button>
                        <div className="min-w-0 flex-1">
                          {renamingId === t.id ? (
                            <div className="flex items-center gap-1.5">
                              <input
                                value={renameValue}
                                onChange={(e) => setRenameValue(e.target.value)}
                                className="rounded border border-cyan-500 bg-[#070B14] px-2 py-1 text-xs text-white"
                              />
                              <button
                                type="button"
                                onClick={() => handleRenameSave(t.id)}
                                className="rounded bg-blue-600 p-1 text-white"
                              >
                                <Check className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          ) : (
                            <p className="truncate text-sm font-semibold text-white">{t.title}</p>
                          )}
                          <p className="mt-0.5 truncate text-[11px] text-slate-400 tabular-nums">
                            {t.genre} · {t.bpm} BPM · {t.musicalKey} · {formatDuration(t.durationSec)} ·{" "}
                            {formatBytes(t.sizeBytes)} · {t.format.toUpperCase()}
                            {t.hasMidi ? " + MIDI" : ""}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {t.compositionSpec && (
                          <button
                            type="button"
                            onClick={() => onOpenInComposer(t)}
                            className="rounded-lg border border-slate-800 px-2 py-1 text-[11px] text-slate-300 hover:border-cyan-400 hover:text-white"
                          >
                            Composer
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onOpenInEditor(t)}
                          className="rounded-lg border border-slate-800 px-2 py-1 text-[11px] text-slate-300 hover:border-cyan-400 hover:text-white"
                          title="Edit in DAW"
                        >
                          <SlidersHorizontal className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenInMastering(t)}
                          className="rounded-lg border border-slate-800 px-2 py-1 text-[11px] text-slate-300 hover:border-cyan-400 hover:text-white"
                          title="Master Track"
                        >
                          <Disc3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setRenamingId(t.id);
                            setRenameValue(t.title);
                          }}
                          className="rounded-lg border border-slate-800 p-1.5 text-slate-400 hover:text-white"
                          title="Rename"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDuplicate(t.id)}
                          className="rounded-lg border border-slate-800 p-1.5 text-slate-400 hover:text-white"
                          title="Duplicate"
                        >
                          <Copy className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setHistoryTrackId(showingHistory ? null : t.id)}
                          className="rounded-lg border border-slate-800 p-1.5 text-slate-400 hover:text-cyan-300"
                          title="Version History"
                        >
                          <History className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenExport(t)}
                          className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-blue-500"
                        >
                          <Download className="h-3.5 w-3.5" />
                          Export
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(t.id)}
                          className="rounded-lg border border-slate-800 p-1.5 text-slate-400 hover:border-rose-500/40 hover:text-rose-400"
                          title="Delete"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    {showingHistory && (
                      <div className="mt-3 border-t border-slate-800 pt-3 text-[11px] text-slate-400 space-y-1">
                        <p className="font-semibold text-cyan-400">
                          Engine: {t.engineLabel}
                        </p>
                        {t.notes && <p className="text-slate-300">{t.notes}</p>}
                        {(t.history || []).map((h) => (
                          <p key={h.version} className="tabular-nums">
                            v{h.version} · {h.note} ({new Date(h.timestamp).toLocaleString()})
                          </p>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function MusicSettingsView({
  settings,
  onChangeSettings,
  cloudUser,
  onSignInCloud,
  onSignOutCloud,
  cloudSyncStatus,
}: {
  settings: MusicSettings;
  onChangeSettings: (next: MusicSettings) => void;
  cloudUser: User | null;
  onSignInCloud: () => void;
  onSignOutCloud: () => void;
  cloudSyncStatus: string;
}) {
  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-cyan-400">
          Audio Quality, Cloud Sync & Creative Originality
        </p>
        <h2 className="mt-1 text-xl font-bold text-white">Music Settings</h2>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-800 bg-[#0B1221] p-5 space-y-4">
          <h3 className="text-sm font-semibold text-white">Default Export & Engine Preferences</h3>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs text-slate-400">Default Audio Format</label>
              <select
                value={settings.defaultExportFormat}
                onChange={(e) =>
                  onChangeSettings({
                    ...settings,
                    defaultExportFormat: e.target.value as MusicSettings["defaultExportFormat"],
                  })
                }
                className="mt-1 w-full rounded-lg border border-slate-800 bg-[#070B14] px-2.5 py-2 text-xs text-white"
              >
                <option value="mp3">MP3</option>
                <option value="wav">WAV (Lossless)</option>
                <option value="flac">FLAC (Lossless)</option>
                <option value="ogg">OGG Vorbis</option>
                <option value="m4a">M4A (AAC)</option>
              </select>
            </div>
            <div>
              <label className="text-xs text-slate-400">Default Bitrate</label>
              <select
                value={settings.defaultBitrate}
                onChange={(e) =>
                  onChangeSettings({
                    ...settings,
                    defaultBitrate: Number(e.target.value) as MusicSettings["defaultBitrate"],
                  })
                }
                className="mt-1 w-full rounded-lg border border-slate-800 bg-[#070B14] px-2.5 py-2 text-xs text-white"
              >
                <option value={128}>128 kbps</option>
                <option value={192}>192 kbps</option>
                <option value={256}>256 kbps</option>
                <option value={320}>320 kbps</option>
              </select>
            </div>
            <div>
              <label className="text-xs text-slate-400">Sample Rate</label>
              <select
                value={settings.defaultSampleRate}
                onChange={(e) =>
                  onChangeSettings({
                    ...settings,
                    defaultSampleRate: Number(e.target.value) as 44100 | 48000,
                  })
                }
                className="mt-1 w-full rounded-lg border border-slate-800 bg-[#070B14] px-2.5 py-2 text-xs text-white"
              >
                <option value={44100}>44.1 kHz</option>
                <option value={48000}>48 kHz</option>
              </select>
            </div>
            <div>
              <label className="text-xs text-slate-400">Default Visualizer</label>
              <select
                value={settings.defaultVisualizerMode}
                onChange={(e) =>
                  onChangeSettings({
                    ...settings,
                    defaultVisualizerMode: e.target.value as VisualizerMode,
                  })
                }
                className="mt-1 w-full rounded-lg border border-slate-800 bg-[#070B14] px-2.5 py-2 text-xs text-white"
              >
                <option value="spectrum">Frequency Spectrum</option>
                <option value="waveform">Waveform</option>
                <option value="equalizer">Equalizer Bars</option>
                <option value="circular">Circular Audio</option>
                <option value="minimalist">Minimalist Pulse</option>
              </select>
            </div>
          </div>

          <div>
            <label className="text-xs text-slate-400">Default Music Generator Engine</label>
            <select
              value={settings.preferredEngine}
              onChange={(e) =>
                onChangeSettings({
                  ...settings,
                  preferredEngine: e.target.value as MusicSettings["preferredEngine"],
                })
              }
              className="mt-1 w-full rounded-lg border border-slate-800 bg-[#070B14] px-2.5 py-2 text-xs text-white"
            >
              <option value="metis-composer">Metis AI Composition + Stereo Synth (Free Tier · MP3 + MIDI)</option>
              <option value="lyria-clip">Google Lyria 3 Clip (Requires Paid Gemini API Key)</option>
              <option value="lyria-pro">Google Lyria 3 Pro (Requires Paid Gemini API Key)</option>
            </select>
          </div>
        </div>

        <div className="space-y-4">
          {/* Optional Cloud Sync */}
          <div className="rounded-2xl border border-slate-800 bg-[#0B1221] p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-white">Firebase Cloud Project Sync</h3>
              {cloudUser ? (
                <Cloud className="h-4 w-4 text-cyan-400" />
              ) : (
                <CloudOff className="h-4 w-4 text-slate-500" />
              )}
            </div>
            <p className="text-xs text-slate-400">
              {cloudUser
                ? `Signed in as ${cloudUser.email || cloudUser.displayName}. Your music project metadata, lyrics, and folder organization sync privately under your account.`
                : "Optional: Sign in with Google to back up your Music Studio catalog, lyrics, and version history to Firebase Firestore."}
            </p>
            {cloudSyncStatus && <p className="text-[11px] text-cyan-300">{cloudSyncStatus}</p>}
            {cloudUser ? (
              <button
                type="button"
                onClick={onSignOutCloud}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-200 hover:border-rose-400"
              >
                <LogOut className="h-3.5 w-3.5" />
                Disconnect Cloud Sync
              </button>
            ) : (
              <button
                type="button"
                onClick={onSignInCloud}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Sign In with Google for Cloud Sync
              </button>
            )}
          </div>

          {/* Copyright, Originality & Responsible Audio Creation */}
          <div className="rounded-2xl border border-blue-500/25 bg-[#0B1221] p-5 space-y-2.5 text-xs text-slate-300">
            <div className="flex items-center gap-2 text-white font-semibold">
              <ShieldCheck className="h-4 w-4 text-cyan-400" />
              Copyright, Originality & Licensing Notice
            </div>
            <p className="leading-relaxed text-slate-400">
              All compositions, melodies, beats, sound effects, and lyrics generated in Metis Music Studio are synthesized as original works rather than copies of copyrighted recordings.
            </p>
            <p className="leading-relaxed text-slate-400">
              AI Vocal Studio uses authorized synthetic vocalists only and prohibits unauthorized voice cloning. When uploading third-party audio to the Audio Editor or Remixer, ensure you own or hold valid rights/licensing for the material.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
