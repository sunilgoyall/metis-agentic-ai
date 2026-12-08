import type {
  BeatPatternSpec,
  CompositionSpec,
  MasteringProfile,
  MusicFolderItem,
  MusicTrackItem,
  SupportedAudioFormat,
} from "../types/music";
import { apiUrl } from "./api";
import { saveOrDownloadBlob, saveOrDownloadDataUrl } from "./nativeBridge";

const trackInlineCache = new Map<
  string,
  { audioDataUrl?: string; midiDataUrl?: string; format?: SupportedAudioFormat }
>();

function cacheTrackInline(track: unknown): void {
  if (!track || typeof track !== "object") return;
  const t = track as Partial<MusicTrackItem>;
  if (!t.id) return;
  if (t.audioDataUrl || t.midiDataUrl) {
    trackInlineCache.set(t.id, {
      audioDataUrl: t.audioDataUrl || trackInlineCache.get(t.id)?.audioDataUrl,
      midiDataUrl: t.midiDataUrl || trackInlineCache.get(t.id)?.midiDataUrl,
      format: t.format || trackInlineCache.get(t.id)?.format,
    });
  }
}

export function resolveTrackAudioSrc(
  track: Pick<MusicTrackItem, "id" | "audioUrl" | "audioDataUrl"> | null | undefined
): string {
  if (!track) return "";
  const inline = track.audioDataUrl || trackInlineCache.get(track.id)?.audioDataUrl;
  if (inline) return inline;
  return track.audioUrl ? apiUrl(track.audioUrl) : "";
}

function getCachedTrackFile(trackId?: string, title?: string): File | null {
  if (!trackId) return null;
  const cached = trackInlineCache.get(trackId);
  if (!cached?.audioDataUrl) return null;
  try {
    const match = cached.audioDataUrl.match(/^data:([^;]+);base64,(.+)$/);
    if (!match) return null;
    const mime = match[1];
    const b64 = match[2];
    const binary = atob(b64);
    if (binary.length > 3_800_000) return null; // keep under Vercel 4.5MB payload limit
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    const ext = cached.format || (mime.includes("wav") ? "wav" : "mp3");
    const safeName = (title || `track_${trackId}`).replace(/[^a-zA-Z0-9 _()-]/g, "").trim() || "track";
    return new File([bytes], `${safeName}.${ext}`, { type: mime });
  } catch {
    return null;
  }
}

export class MusicApiError extends Error {
  status: number;
  requiresPaidKey?: boolean;
  modelUsed?: string;

  constructor(
    message: string,
    status = 500,
    extra?: { requiresPaidKey?: boolean; modelUsed?: string }
  ) {
    super(message);
    this.name = "MusicApiError";
    this.status = status;
    this.requiresPaidKey = extra?.requiresPaidKey;
    this.modelUsed = extra?.modelUsed;
  }
}

async function parseJson<T>(res: Response): Promise<T> {
  const text = await res.text();
  let data: Record<string, unknown> = {};
  try {
    data = text ? (JSON.parse(text) as Record<string, unknown>) : {};
  } catch {
    data = { error: text || `Request failed (${res.status})` };
  }
  if (!res.ok) {
    throw new MusicApiError(
      String(data.error || `Music Studio request failed (${res.status})`),
      res.status,
      {
        requiresPaidKey: Boolean(data.requiresPaidKey),
        modelUsed: typeof data.modelUsed === "string" ? data.modelUsed : undefined,
      }
    );
  }
  cacheTrackInline(data.track);
  cacheTrackInline(data.originalTrack);
  cacheTrackInline(data.remixTrack);
  cacheTrackInline(data.generatedTrack);
  if (Array.isArray(data.tracks)) {
    for (const item of data.tracks) cacheTrackInline(item);
  }
  return data as T;
}

export async function fetchMusicLibrary(): Promise<{
  folders: MusicFolderItem[];
  tracks: MusicTrackItem[];
}> {
  const res = await fetch(apiUrl("/api/music/library"));
  return parseJson(res);
}

export async function createMusicFolderApi(
  name: string,
  color = "#1D4ED8"
): Promise<{ folder: MusicFolderItem }> {
  const res = await fetch(apiUrl("/api/music/folders"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name, color }),
  });
  return parseJson(res);
}

export async function deleteMusicFolderApi(folderId: string): Promise<{ deleted: boolean }> {
  const res = await fetch(apiUrl(`/api/music/folders/${encodeURIComponent(folderId)}`), {
    method: "DELETE",
  });
  return parseJson(res);
}

export async function uploadAudioTrackApi(params: {
  file: File | Blob;
  fileName: string;
  title?: string;
  sourceType?: "uploaded" | "recording";
  folderId?: string;
  genre?: string;
  bpm?: number;
  notes?: string;
}): Promise<{ track: MusicTrackItem }> {
  const fd = new FormData();
  fd.append("file", params.file, params.fileName);
  if (params.title) fd.append("title", params.title);
  if (params.sourceType) fd.append("sourceType", params.sourceType);
  if (params.folderId) fd.append("folderId", params.folderId);
  if (params.genre) fd.append("genre", params.genre);
  if (params.bpm) fd.append("bpm", String(params.bpm));
  if (params.notes) fd.append("notes", params.notes);
  const res = await fetch(apiUrl("/api/music/upload"), { method: "POST", body: fd });
  return parseJson(res);
}

export async function updateMusicTrackApi(
  trackId: string,
  patch: {
    title?: string;
    folderId?: string;
    lyrics?: string;
    notes?: string;
    genre?: string;
    mood?: string;
    historyNote?: string;
  }
): Promise<{ track: MusicTrackItem }> {
  const res = await fetch(apiUrl(`/api/music/tracks/${encodeURIComponent(trackId)}`), {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(patch),
  });
  return parseJson(res);
}

export async function duplicateMusicTrackApi(
  trackId: string
): Promise<{ track: MusicTrackItem }> {
  const res = await fetch(apiUrl(`/api/music/tracks/${encodeURIComponent(trackId)}/duplicate`), {
    method: "POST",
  });
  return parseJson(res);
}

export async function deleteMusicTrackApi(trackId: string): Promise<{ deleted: boolean }> {
  const res = await fetch(apiUrl(`/api/music/tracks/${encodeURIComponent(trackId)}`), {
    method: "DELETE",
  });
  return parseJson(res);
}

export async function generateMusicApi(params: {
  prompt: string;
  title?: string;
  engine: "metis-composer" | "lyria-clip" | "lyria-pro";
  genre: string;
  mood: string;
  bpm: number;
  timeSignature: string;
  musicalKey: string;
  durationSec: number;
  instruments: string;
  energy: string;
  complexity: string;
  vocalMode: string;
  language: string;
  arrangement: string;
  lyrics?: string;
  variations: number;
  coverImage?: File | null;
}): Promise<{ tracks: MusicTrackItem[]; engineUsed: string }> {
  if (params.coverImage) {
    const fd = new FormData();
    fd.append("coverImage", params.coverImage, params.coverImage.name);
    for (const [k, v] of Object.entries(params)) {
      if (k === "coverImage" || v === undefined || v === null) continue;
      fd.append(k, String(v));
    }
    const res = await fetch(apiUrl("/api/music/generate"), { method: "POST", body: fd });
    return parseJson(res);
  }
  const { coverImage: _unused, ...body } = params;
  const res = await fetch(apiUrl("/api/music/generate"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return parseJson(res);
}

export async function generateLyricsApi(params: {
  action: "generate" | "improve" | "rewrite-verse" | "translate" | "multilingual" | "alternatives";
  topic?: string;
  existingLyrics?: string;
  language: string;
  targetLanguage?: string;
  style: string;
  mood: string;
  instruction?: string;
}): Promise<{ title: string; lyrics: string; language: string; style: string }> {
  const res = await fetch(apiUrl("/api/music/lyrics"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
  });
  return parseJson(res);
}

export async function generateVocalsApi(params: {
  lyrics: string;
  title?: string;
  voiceName: string;
  vocalGender: string;
  emotion: string;
  singingStyle: string;
  language: string;
  pitchSemitones: number;
  reverb: number;
  addHarmony: boolean;
  addBackgroundLayer: boolean;
  eqTone: "warm" | "bright" | "studio" | "cinematic";
  backingTrackId?: string;
  backingVolume?: number;
  bpm?: number;
  musicalKey?: string;
}): Promise<{ track: MusicTrackItem }> {
  const res = await fetch(apiUrl("/api/music/vocals"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
  });
  return parseJson(res);
}

export async function composeMusicApi(params: {
  prompt: string;
  key: string;
  scale: string;
  bpm: number;
  timeSignature: string;
  chordProgression?: string;
  rhythm?: string;
  instrument: string;
  complexity: string;
  genre: string;
  existingSpec?: CompositionSpec;
  structureInstruction?: string;
}): Promise<{ track: MusicTrackItem; compositionSpec: CompositionSpec }> {
  const res = await fetch(apiUrl("/api/music/compose"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
  });
  return parseJson(res);
}

export async function renderCompositionApi(
  compositionSpec: CompositionSpec
): Promise<{ track: MusicTrackItem; compositionSpec: CompositionSpec }> {
  const res = await fetch(apiUrl("/api/music/compose/render"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ compositionSpec }),
  });
  return parseJson(res);
}

export async function generateInstrumentStemApi(params: {
  instrument: string;
  prompt: string;
  key: string;
  scale: string;
  bpm: number;
}): Promise<{ track: MusicTrackItem; compositionSpec: CompositionSpec }> {
  const res = await fetch(apiUrl("/api/music/instrument"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
  });
  return parseJson(res);
}

export async function generateBeatApi(params: {
  genre: string;
  bpm: number;
  mood: string;
  prompt: string;
}): Promise<{ track: MusicTrackItem; beatPattern: BeatPatternSpec }> {
  const res = await fetch(apiUrl("/api/music/beat"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
  });
  return parseJson(res);
}

export async function renderBeatPatternApi(
  beatPattern: BeatPatternSpec,
  loops = 4
): Promise<{ track: MusicTrackItem; beatPattern: BeatPatternSpec }> {
  const res = await fetch(apiUrl("/api/music/beat/render"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ beatPattern, loops }),
  });
  return parseJson(res);
}

export async function generateSfxApi(params: {
  prompt: string;
  durationSec: number;
  intensity: number;
  atmosphere: string;
}): Promise<{ track: MusicTrackItem; sfxSpec: Record<string, unknown> }> {
  const res = await fetch(apiUrl("/api/music/sfx"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
  });
  return parseJson(res);
}

export async function processAudioEditApi(params: {
  trackId?: string;
  file?: File;
  title?: string;
  trimStartSec: number;
  trimEndSec?: number;
  fadeInSec: number;
  fadeOutSec: number;
  volumeDb: number;
  speed: number;
  pitchSemitones: number;
  reverse: boolean;
  removeSilence: boolean;
  loopCount: number;
  outputFormat: "mp3" | "wav" | "flac" | "ogg";
}): Promise<{ track: MusicTrackItem; summary: string }> {
  const uploadFile = params.file || getCachedTrackFile(params.trackId, params.title);
  if (uploadFile) {
    const fd = new FormData();
    fd.append("file", uploadFile, uploadFile.name);
    for (const [k, v] of Object.entries(params)) {
      if (k === "file" || v === undefined) continue;
      fd.append(k, String(v));
    }
    const res = await fetch(apiUrl("/api/music/editor/process"), { method: "POST", body: fd });
    return parseJson(res);
  }
  const res = await fetch(apiUrl("/api/music/editor/process"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
  });
  return parseJson(res);
}

export async function mixMultitrackApi(params: {
  title: string;
  mode: "mix" | "concat";
  outputFormat: "mp3" | "wav" | "flac" | "ogg";
  tracks: Array<{
    trackId: string;
    volume: number;
    offsetSec: number;
    trimStartSec?: number;
    trimEndSec?: number;
  }>;
}): Promise<{ track: MusicTrackItem }> {
  const res = await fetch(apiUrl("/api/music/editor/mix"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
  });
  return parseJson(res);
}

export async function masterAudioApi(params: {
  trackId?: string;
  file?: File;
  profile: MasteringProfile;
  bassDb: number;
  midDb: number;
  trebleDb: number;
  compression: number;
  reverb: number;
  delay: number;
  noiseReduction: boolean;
  stereoWidth: number;
  vocalEnhance: boolean;
  limiter: boolean;
  outputFormat: "mp3" | "wav";
}): Promise<{ track: MusicTrackItem; chainSummary: string }> {
  const uploadFile = params.file || getCachedTrackFile(params.trackId);
  if (uploadFile) {
    const fd = new FormData();
    fd.append("file", uploadFile, uploadFile.name);
    for (const [k, v] of Object.entries(params)) {
      if (k === "file" || v === undefined) continue;
      fd.append(k, String(v));
    }
    const res = await fetch(apiUrl("/api/music/master"), { method: "POST", body: fd });
    return parseJson(res);
  }
  const res = await fetch(apiUrl("/api/music/master"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
  });
  return parseJson(res);
}

export async function remixAudioApi(params: {
  trackId?: string;
  file?: File;
  rightsConfirmed: boolean;
  mode: "instrumental" | "vocal_isolate" | "tempo_shift" | "genre_layer";
  targetGenre: string;
  tempoFactor: number;
  pitchSemitones: number;
}): Promise<{
  originalTrack: MusicTrackItem;
  remixTrack: MusicTrackItem;
  summary: string;
}> {
  const uploadFile = params.file || getCachedTrackFile(params.trackId);
  if (uploadFile) {
    const fd = new FormData();
    fd.append("file", uploadFile, uploadFile.name);
    for (const [k, v] of Object.entries(params)) {
      if (k === "file" || v === undefined) continue;
      fd.append(k, String(v));
    }
    const res = await fetch(apiUrl("/api/music/remix"), { method: "POST", body: fd });
    return parseJson(res);
  }
  const res = await fetch(apiUrl("/api/music/remix"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
  });
  return parseJson(res);
}

export async function sendMusicAssistantApi(params: {
  message: string;
  activeTrackId?: string;
  history: Array<{ role: string; content: string }>;
}): Promise<{
  reply: string;
  generatedTrack?: MusicTrackItem;
  generatedLyrics?: string;
}> {
  const res = await fetch(apiUrl("/api/music/assistant"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
  });
  return parseJson(res);
}

export function buildTrackDownloadUrl(
  trackId: string,
  format: SupportedAudioFormat,
  options?: {
    bitrate?: number;
    sampleRate?: number;
    visStyle?: "waveform" | "spectrum" | "circular";
  }
): string {
  const params = new URLSearchParams({ format });
  if (options?.bitrate) params.set("bitrate", String(options.bitrate));
  if (options?.sampleRate) params.set("sampleRate", String(options.sampleRate));
  if (options?.visStyle) params.set("visStyle", options.visStyle);
  return apiUrl(`/api/music/tracks/${encodeURIComponent(trackId)}/download?${params.toString()}`);
}

export async function triggerTrackDownload(
  trackId: string,
  title: string,
  format: SupportedAudioFormat,
  options?: {
    bitrate?: number;
    sampleRate?: number;
    visStyle?: "waveform" | "spectrum" | "circular";
  }
): Promise<void> {
  const safeBase = title.replace(/[^a-zA-Z0-9_\-. ]+/g, "_").trim() || "Metis_Music";
  const url = buildTrackDownloadUrl(trackId, format, options);
  const res = await fetch(url);
  if (!res.ok) {
    // Fallback to cached inline audio/MIDI data URL if Vercel serverless instance cold-started
    const cached = trackInlineCache.get(trackId);
    const fallbackDataUrl =
      format === "mid" ? cached?.midiDataUrl : cached?.audioDataUrl;
    if (fallbackDataUrl && format !== "mp4") {
      const ext =
        format === "mid"
          ? "mid"
          : cached?.format || (fallbackDataUrl.includes("audio/wav") ? "wav" : format);
      await saveOrDownloadDataUrl(fallbackDataUrl, `${safeBase}.${ext}`);
      return;
    }

    const errText = await res.text();
    let msg = `Download failed (${res.status})`;
    try {
      const parsed = JSON.parse(errText) as { error?: string };
      if (parsed.error) msg = parsed.error;
    } catch {
      // ignore
    }
    throw new Error(msg);
  }
  const blob = await res.blob();
  const ct = (res.headers.get("content-type") || "").toLowerCase();
  const outExt =
    ct.includes("audio/wav") && format !== "mid" && format !== "mp4"
      ? "wav"
      : format;
  await saveOrDownloadBlob(blob, `${safeBase}.${outExt}`, blob.type || ct || "application/octet-stream");
}
