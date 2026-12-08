import React, { useEffect, useRef, useState } from "react";
import {
  Download,
  Film,
  Loader2,
  Music2,
  Pause,
  Play,
  SlidersHorizontal,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { triggerTrackDownload } from "../../lib/musicApi";
import {
  formatBytes,
  formatDuration,
  type MusicSettings,
  type MusicTrackItem,
  type SupportedAudioFormat,
  type VisualizerMode,
} from "../../types/music";

export function MusicWaveIcon({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M9 17.5V6.5l9-2.2v10.2" />
      <circle cx="6.5" cy="17.5" r="2.5" />
      <circle cx="15.5" cy="14.5" r="2.5" />
      <path d="M2 11.5v1M4.5 9.5v5M21.5 9.5v5M19 10.8v2.4" className="text-cyan-400" stroke="currentColor" />
    </svg>
  );
}

// WeakMap prevents calling createMediaElementSource twice on the same <audio> element
const audioAnalyserCache = new WeakMap<
  HTMLAudioElement,
  { ctx: AudioContext; analyser: AnalyserNode }
>();

function getOrCreateAnalyser(audioEl: HTMLAudioElement): {
  ctx: AudioContext;
  analyser: AnalyserNode;
} | null {
  try {
    const existing = audioAnalyserCache.get(audioEl);
    if (existing) {
      if (existing.ctx.state === "suspended") {
        existing.ctx.resume().catch(() => {});
      }
      return existing;
    }
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    const ctx = new AudioCtx();
    const source = ctx.createMediaElementSource(audioEl);
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 256;
    analyser.smoothingTimeConstant = 0.82;
    source.connect(analyser);
    analyser.connect(ctx.destination);
    const pair = { ctx, analyser };
    audioAnalyserCache.set(audioEl, pair);
    return pair;
  } catch {
    return null;
  }
}

export function MusicVisualizerCanvas({
  audioEl,
  isPlaying,
  mode,
  height = 110,
}: {
  audioEl: HTMLAudioElement | null;
  isPlaying: boolean;
  mode: VisualizerMode;
  height?: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx2d = canvas.getContext("2d");
    if (!ctx2d) return;

    let rafId = 0;
    let phase = 0;
    const pair = isPlaying && audioEl ? getOrCreateAnalyser(audioEl) : null;
    const freqData = new Uint8Array(pair ? pair.analyser.frequencyBinCount : 128);
    const timeData = new Uint8Array(pair ? pair.analyser.fftSize : 256);

    const draw = () => {
      const dpr = window.devicePixelRatio || 1;
      const w = canvas.clientWidth || 480;
      const h = canvas.clientHeight || height;
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }
      ctx2d.save();
      ctx2d.scale(dpr, dpr);
      ctx2d.clearRect(0, 0, w, h);

      phase += isPlaying ? 0.065 : 0.018;

      if (pair && isPlaying) {
        pair.analyser.getByteFrequencyData(freqData);
        pair.analyser.getByteTimeDomainData(timeData);
      } else {
        for (let i = 0; i < freqData.length; i++) {
          const wave = Math.sin(phase + i * 0.22) * 0.5 + 0.5;
          freqData[i] = Math.round(14 + wave * (isPlaying ? 95 : 22));
        }
        for (let i = 0; i < timeData.length; i++) {
          timeData[i] = Math.round(
            128 + Math.sin(phase * 1.4 + i * 0.1) * (isPlaying ? 28 : 8)
          );
        }
      }

      const grad = ctx2d.createLinearGradient(0, 0, w, 0);
      grad.addColorStop(0, "#1D4ED8");
      grad.addColorStop(0.5, "#06B6D4");
      grad.addColorStop(1, "#38BDF8");

      if (mode === "waveform") {
        ctx2d.lineWidth = 2.2;
        ctx2d.strokeStyle = grad;
        ctx2d.beginPath();
        const slice = w / timeData.length;
        for (let i = 0; i < timeData.length; i++) {
          const v = timeData[i] / 128.0;
          const y = (v * h) / 2;
          if (i === 0) ctx2d.moveTo(0, y);
          else ctx2d.lineTo(i * slice, y);
        }
        ctx2d.stroke();
      } else if (mode === "spectrum") {
        const bars = 48;
        const barW = w / bars;
        for (let i = 0; i < bars; i++) {
          const val = freqData[Math.floor((i / bars) * (freqData.length * 0.72))] / 255;
          const barH = Math.max(4, val * (h - 14));
          const vGrad = ctx2d.createLinearGradient(0, h - barH, 0, h);
          vGrad.addColorStop(0, "#06B6D4");
          vGrad.addColorStop(1, "#1D4ED8");
          ctx2d.fillStyle = vGrad;
          ctx2d.fillRect(i * barW + 2, h - barH, Math.max(2, barW - 4), barH);
        }
      } else if (mode === "equalizer") {
        const cols = 28;
        const colW = w / cols;
        const segments = 10;
        const segH = (h - 14) / segments;
        for (let i = 0; i < cols; i++) {
          const val = freqData[Math.floor((i / cols) * (freqData.length * 0.65))] / 255;
          const lit = Math.max(1, Math.round(val * segments));
          for (let s = 0; s < lit; s++) {
            ctx2d.fillStyle = s > 7 ? "#22D3EE" : s > 4 ? "#3B82F6" : "#1D4ED8";
            ctx2d.fillRect(
              i * colW + 2,
              h - (s + 1) * segH,
              Math.max(3, colW - 5),
              Math.max(2, segH - 3)
            );
          }
        }
      } else if (mode === "circular") {
        const cx = w / 2;
        const cy = h / 2;
        const baseR = Math.min(w, h) * 0.27;
        ctx2d.strokeStyle = "rgba(6, 182, 212, 0.25)";
        ctx2d.lineWidth = 1.5;
        ctx2d.beginPath();
        ctx2d.arc(cx, cy, baseR, 0, Math.PI * 2);
        ctx2d.stroke();

        const rays = 60;
        for (let i = 0; i < rays; i++) {
          const angle = (i / rays) * Math.PI * 2 - Math.PI / 2;
          const mag = (freqData[i % freqData.length] / 255) * (Math.min(w, h) * 0.2);
          ctx2d.strokeStyle = i % 2 === 0 ? "#06B6D4" : "#3B82F6";
          ctx2d.lineWidth = 2;
          ctx2d.beginPath();
          ctx2d.moveTo(cx + Math.cos(angle) * baseR, cy + Math.sin(angle) * baseR);
          ctx2d.lineTo(
            cx + Math.cos(angle) * (baseR + mag + 3),
            cy + Math.sin(angle) * (baseR + mag + 3)
          );
          ctx2d.stroke();
        }
      } else {
        // minimalist centered harmonic line
        const avg =
          freqData.slice(0, 32).reduce((a, b) => a + b, 0) / (32 * 255);
        const cy = h / 2;
        ctx2d.lineWidth = 2.4;
        ctx2d.strokeStyle = grad;
        ctx2d.beginPath();
        for (let x = 0; x <= w; x += 6) {
          const env = Math.sin((x / w) * Math.PI);
          const y =
            cy + Math.sin(x * 0.032 + phase * 1.8) * env * (10 + avg * (h * 0.38));
          if (x === 0) ctx2d.moveTo(x, y);
          else ctx2d.lineTo(x, y);
        }
        ctx2d.stroke();
      }

      ctx2d.restore();
      rafId = window.requestAnimationFrame(draw);
    };

    rafId = window.requestAnimationFrame(draw);
    return () => window.cancelAnimationFrame(rafId);
  }, [audioEl, isPlaying, mode, height]);

  return (
    <canvas
      ref={canvasRef}
      style={{ height }}
      className="w-full block rounded-lg bg-[#060A14]/90 border border-slate-800/80"
    />
  );
}

export function ExportFormatModal({
  track,
  settings,
  onClose,
}: {
  track: MusicTrackItem;
  settings: MusicSettings;
  onClose: () => void;
}) {
  const [format, setFormat] = useState<SupportedAudioFormat>(settings.defaultExportFormat);
  const [bitrate, setBitrate] = useState<number>(settings.defaultBitrate);
  const [sampleRate, setSampleRate] = useState<number>(settings.defaultSampleRate);
  const [visStyle, setVisStyle] = useState<"waveform" | "spectrum" | "circular">("waveform");
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState("");

  const formats: Array<{ id: SupportedAudioFormat; label: string; desc: string; disabled?: boolean }> = [
    { id: "mp3", label: "MP3", desc: "Universal compressed stereo audio" },
    { id: "wav", label: "WAV", desc: "Uncompressed PCM studio master" },
    { id: "flac", label: "FLAC", desc: "Lossless archival audio" },
    { id: "ogg", label: "OGG", desc: "Open Vorbis web/game audio" },
    { id: "m4a", label: "M4A", desc: "AAC audio for Apple & mobile" },
    {
      id: "mid",
      label: "MIDI (.mid)",
      desc: track.hasMidi ? "Editable multi-track DAW notation" : "Only available for composed/beat tracks",
      disabled: !track.hasMidi,
    },
    { id: "mp4", label: "MP4 Video", desc: "H.264 visualizer video with audio" },
  ];

  const handleDownload = async () => {
    setDownloading(true);
    setError("");
    try {
      await triggerTrackDownload(track.id, track.title, format, {
        bitrate,
        sampleRate,
        visStyle,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Export failed.");
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="w-full max-w-lg rounded-2xl border border-slate-700/80 bg-[#0B1221] p-6 text-slate-100 shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-slate-800 pb-4">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-cyan-400">
              Export & Download
            </p>
            <h3 className="mt-1 text-lg font-semibold text-white">{track.title}</h3>
            <p className="mt-0.5 text-xs text-slate-400 tabular-nums">
              {formatDuration(track.durationSec)} · {track.bpm} BPM · {track.musicalKey} · {formatBytes(track.sizeBytes)}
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

        <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-3">
          {formats.map((f) => {
            const active = format === f.id;
            return (
              <button
                key={f.id}
                type="button"
                disabled={f.disabled}
                onClick={() => setFormat(f.id)}
                className={`rounded-xl border p-3 text-left transition ${
                  f.disabled
                    ? "cursor-not-allowed border-slate-800/60 bg-slate-900/30 opacity-45"
                    : active
                      ? "border-cyan-400 bg-blue-600/20 text-white"
                      : "border-slate-800 bg-slate-900/60 text-slate-300 hover:border-slate-700"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold">{f.label}</span>
                  {f.id === "mp4" && <Film className="h-3.5 w-3.5 text-cyan-400" />}
                </div>
                <p className="mt-1 text-[11px] leading-snug text-slate-400">{f.desc}</p>
              </button>
            );
          })}
        </div>

        {format !== "mid" && format !== "mp4" && (
          <div className="mt-4 grid grid-cols-2 gap-3 rounded-xl border border-slate-800 bg-slate-900/50 p-3.5">
            <div>
              <label className="text-xs text-slate-400">Bitrate</label>
              <select
                value={bitrate}
                onChange={(e) => setBitrate(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
              >
                <option value={128}>128 kbps</option>
                <option value={192}>192 kbps</option>
                <option value={256}>256 kbps (Studio)</option>
                <option value={320}>320 kbps (Max)</option>
              </select>
            </div>
            <div>
              <label className="text-xs text-slate-400">Sample Rate</label>
              <select
                value={sampleRate}
                onChange={(e) => setSampleRate(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
              >
                <option value={44100}>44.1 kHz (CD / Streaming)</option>
                <option value={48000}>48 kHz (Video / Pro)</option>
              </select>
            </div>
          </div>
        )}

        {format === "mp4" && (
          <div className="mt-4 rounded-xl border border-slate-800 bg-slate-900/50 p-3.5">
            <label className="text-xs text-slate-400">MP4 Visualizer Style</label>
            <div className="mt-2 grid grid-cols-3 gap-2">
              {(["waveform", "spectrum", "circular"] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setVisStyle(st)}
                  className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium capitalize ${
                    visStyle === st
                      ? "border-cyan-400 bg-blue-600/25 text-white"
                      : "border-slate-700 bg-slate-950 text-slate-300"
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>
        )}

        {error && (
          <p className="mt-3 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
            {error}
          </p>
        )}

        <div className="mt-5 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-700 px-4 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={downloading}
            onClick={handleDownload}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-50"
          >
            {downloading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
            {downloading ? `Rendering ${format.toUpperCase()}...` : `Download ${format.toUpperCase()}`}
          </button>
        </div>
      </div>
    </div>
  );
}

export function PersistentTransportBar({
  track,
  audioRef,
  isPlaying,
  currentTime,
  duration,
  volume,
  muted,
  visualizerMode,
  onTogglePlay,
  onSeek,
  onVolumeChange,
  onToggleMute,
  onChangeVisualizerMode,
  onOpenExport,
  onOpenInEditor,
}: {
  track: MusicTrackItem | null;
  audioRef: React.RefObject<HTMLAudioElement | null>;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  muted: boolean;
  visualizerMode: VisualizerMode;
  onTogglePlay: () => void;
  onSeek: (sec: number) => void;
  onVolumeChange: (val: number) => void;
  onToggleMute: () => void;
  onChangeVisualizerMode: (mode: VisualizerMode) => void;
  onOpenExport: (track: MusicTrackItem) => void;
  onOpenInEditor: (track: MusicTrackItem) => void;
}) {
  if (!track) return null;
  const maxDur = duration || track.durationSec || 1;

  return (
    <div className="border-t border-slate-800/90 bg-[#070C18]/95 px-4 py-2.5 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-3 md:flex-nowrap">
        <div className="flex min-w-0 items-center gap-3 md:w-64">
          <button
            type="button"
            onClick={onTogglePlay}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-blue-600 text-white shadow-lg shadow-blue-600/30 hover:bg-blue-500"
            aria-label={isPlaying ? "Pause" : "Play"}
          >
            {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4 ml-0.5" />}
          </button>
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold text-white">{track.title}</p>
            <p className="truncate text-[11px] text-slate-400 tabular-nums">
              {track.genre} · {track.bpm} BPM · {track.musicalKey}
            </p>
          </div>
        </div>

        <div className="flex flex-1 items-center gap-2.5">
          <span className="w-10 text-right text-[11px] text-slate-400 tabular-nums">
            {formatDuration(currentTime)}
          </span>
          <input
            type="range"
            min={0}
            max={maxDur}
            step={0.1}
            value={Math.min(currentTime, maxDur)}
            onChange={(e) => onSeek(Number(e.target.value))}
            className="h-1.5 flex-1 cursor-pointer accent-cyan-400"
          />
          <span className="w-10 text-[11px] text-slate-400 tabular-nums">
            {formatDuration(maxDur)}
          </span>
        </div>

        <div className="hidden w-40 lg:block">
          <MusicVisualizerCanvas
            audioEl={audioRef.current}
            isPlaying={isPlaying}
            mode={visualizerMode}
            height={36}
          />
        </div>

        <div className="flex items-center gap-1.5">
          <select
            value={visualizerMode}
            onChange={(e) => onChangeVisualizerMode(e.target.value as VisualizerMode)}
            title="Visualizer Mode"
            className="hidden rounded-lg border border-slate-800 bg-slate-900 px-2 py-1 text-[11px] text-slate-300 xl:block"
          >
            <option value="spectrum">Spectrum</option>
            <option value="waveform">Waveform</option>
            <option value="equalizer">EQ Bars</option>
            <option value="circular">Circular</option>
            <option value="minimalist">Minimalist</option>
          </select>

          <button
            type="button"
            onClick={onToggleMute}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
            title={muted ? "Unmute" : "Mute"}
          >
            {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>
          <input
            type="range"
            min={0}
            max={1}
            step={0.02}
            value={muted ? 0 : volume}
            onChange={(e) => onVolumeChange(Number(e.target.value))}
            className="hidden w-16 accent-blue-500 sm:block"
          />

          <button
            type="button"
            onClick={() => onOpenInEditor(track)}
            className="rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1.5 text-[11px] font-medium text-slate-200 hover:border-cyan-500/50 hover:text-cyan-300"
            title="Open in Audio Editor"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onOpenExport(track)}
            className="inline-flex items-center gap-1 rounded-lg bg-blue-600/90 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-blue-500"
          >
            <Download className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Export</span>
          </button>
        </div>
      </div>
    </div>
  );
}

export function EmptyTrackPrompt({
  title,
  subtitle,
  actionLabel,
  onAction,
}: {
  title: string;
  subtitle: string;
  actionLabel: string;
  onAction: () => void;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-800 bg-[#0A101E]/60 px-6 py-10 text-center">
      <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-600/15 text-cyan-400">
        <Music2 className="h-5 w-5" />
      </div>
      <h4 className="mt-3 text-sm font-semibold text-white">{title}</h4>
      <p className="mt-1 max-w-md text-xs text-slate-400">{subtitle}</p>
      <button
        type="button"
        onClick={onAction}
        className="mt-4 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500"
      >
        {actionLabel}
      </button>
    </div>
  );
}
