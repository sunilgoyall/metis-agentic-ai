export type MusicStudioTab =
  | "dashboard"
  | "generator"
  | "composer"
  | "lyrics"
  | "vocals"
  | "instruments"
  | "editor"
  | "beats"
  | "mastering"
  | "sfx"
  | "library"
  | "settings";

export type SupportedAudioFormat = "mp3" | "wav" | "flac" | "ogg" | "m4a" | "mid" | "mp4";

export type MusicSourceType =
  | "lyria"
  | "composition"
  | "vocals"
  | "instrument"
  | "beat"
  | "sfx"
  | "remix"
  | "mastered"
  | "edited"
  | "recording"
  | "uploaded"
  | "lyrics";

export type VisualizerMode = "waveform" | "spectrum" | "equalizer" | "circular" | "minimalist";

export type MasteringProfile = "streaming" | "podcast" | "cinematic" | "studio" | "radio" | "social";

export interface CompositionNote {
  pitch: string;
  time: number;
  duration: number;
  velocity?: number;
}

export interface SongSectionSpec {
  id: string;
  name: string;
  bars: number;
  energy: number;
  chords: string[];
  instruments: string[];
  description?: string;
}

export interface CompositionSpec {
  title: string;
  genre: string;
  mood: string;
  bpm: number;
  timeSignature: string;
  key: string;
  scale: string;
  instrument: string;
  sections: SongSectionSpec[];
  melodyNotes: CompositionNote[];
  chordNotes: CompositionNote[];
  bassNotes: CompositionNote[];
  drumSteps?: {
    kick: number[];
    snare: number[];
    hihat: number[];
    clap: number[];
  };
  chordProgression?: string[];
  theoryNotes?: string;
}

export interface BeatPatternSpec {
  title: string;
  genre: string;
  bpm: number;
  swing: number;
  steps: number;
  tracks: {
    kick: number[];
    snare: number[];
    clap: number[];
    hihat: number[];
    openHat: number[];
    perc: number[];
    bass808: Array<{ step: number; midi: number; velocity: number }>;
  };
}

export interface MusicTrackHistoryEntry {
  version: number;
  note: string;
  timestamp: string;
}

export interface MusicTrackItem {
  id: string;
  title: string;
  format: SupportedAudioFormat;
  mimeType: string;
  sizeBytes: number;
  durationSec: number;
  genre: string;
  mood: string;
  bpm: number;
  musicalKey: string;
  engineLabel: string;
  sourceType: MusicSourceType;
  folderId: string;
  lyrics?: string;
  notes?: string;
  compositionSpec?: CompositionSpec;
  beatPattern?: BeatPatternSpec;
  parentTrackId?: string;
  hasMidi: boolean;
  audioUrl: string;
  audioDataUrl?: string;
  downloadUrl: string;
  midiUrl?: string;
  midiDataUrl?: string;
  createdAt: string;
  updatedAt: string;
  history: MusicTrackHistoryEntry[];
}

export interface MusicFolderItem {
  id: string;
  name: string;
  color: string;
  createdAt: string;
}

export interface MusicSettings {
  defaultExportFormat: "mp3" | "wav" | "flac" | "ogg" | "m4a";
  defaultBitrate: 128 | 192 | 256 | 320;
  defaultSampleRate: 44100 | 48000;
  defaultVisualizerMode: VisualizerMode;
  preferredEngine: "metis-composer" | "lyria-clip" | "lyria-pro";
  autoCloudSync: boolean;
}

export interface MusicAssistantMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  generatedTrack?: MusicTrackItem;
  generatedLyrics?: string;
  timestamp: string;
}

export const DEFAULT_MUSIC_SETTINGS: MusicSettings = {
  defaultExportFormat: "mp3",
  defaultBitrate: 256,
  defaultSampleRate: 44100,
  defaultVisualizerMode: "spectrum",
  preferredEngine: "metis-composer",
  autoCloudSync: true,
};

export const MUSIC_GENRES = [
  "Pop",
  "Rock",
  "Hip-hop",
  "Rap",
  "Jazz",
  "Classical",
  "Electronic",
  "EDM",
  "Lo-fi",
  "Ambient",
  "Cinematic",
  "Orchestral",
  "Blues",
  "Country",
  "Folk",
  "Indian Classical",
  "Bollywood-Inspired Original",
  "Devotional",
  "Experimental",
] as const;

export const MUSIC_MOODS = [
  "Happy",
  "Sad",
  "Peaceful",
  "Emotional",
  "Romantic",
  "Energetic",
  "Motivational",
  "Mysterious",
  "Dark",
  "Dramatic",
  "Nostalgic",
  "Relaxing",
] as const;

export const STUDIO_INSTRUMENTS = [
  "Piano",
  "Acoustic Guitar",
  "Electric Guitar",
  "Bass Guitar",
  "Violin",
  "Cello",
  "Flute",
  "Saxophone",
  "Drums",
  "Tabla",
  "Sitar",
  "Synthesizers",
  "Percussion",
] as const;

export const MUSICAL_KEYS = [
  "C",
  "C#",
  "D",
  "Eb",
  "E",
  "F",
  "F#",
  "G",
  "Ab",
  "A",
  "Bb",
  "B",
] as const;

export const MUSICAL_SCALES = [
  "Major",
  "Minor",
  "Dorian",
  "Phrygian",
  "Lydian",
  "Mixolydian",
  "Pentatonic",
  "Raga Bhairav",
  "Raga Yaman",
] as const;

export const SONGWRITING_LANGUAGES = [
  "English",
  "Hindi",
  "Spanish",
  "French",
  "Punjabi",
  "Sanskrit",
  "Japanese",
  "Korean",
  "Arabic",
] as const;

export const SONGWRITING_STYLES = [
  "Romantic",
  "Emotional",
  "Rap",
  "Pop",
  "Devotional",
  "Motivational",
  "Storytelling",
  "Poetic",
  "Cinematic",
] as const;

export const VOCAL_VOICES = [
  { id: "Kore", label: "Kore", gender: "Female", timbre: "Warm & Clear Soprano" },
  { id: "Zephyr", label: "Zephyr", gender: "Female", timbre: "Airy & Modern Pop" },
  { id: "Puck", label: "Puck", gender: "Male", timbre: "Bright & Expressive Tenor" },
  { id: "Charon", label: "Charon", gender: "Male", timbre: "Deep & Resonant Baritone" },
  { id: "Fenrir", label: "Fenrir", gender: "Male", timbre: "Rich & Dramatic Cinematic" },
] as const;

export const BEAT_GENRES = [
  "Rap",
  "Hip-hop",
  "Trap",
  "Drill",
  "EDM",
  "Lo-fi",
  "Pop",
  "Cinematic",
] as const;

export const MASTERING_PROFILES: Array<{
  id: MasteringProfile;
  label: string;
  targetLufs: string;
  summary: string;
}> = [
  { id: "streaming", label: "Streaming", targetLufs: "-14 LUFS", summary: "Balanced warmth and headroom for Spotify, Apple Music, and YouTube." },
  { id: "podcast", label: "Podcast", targetLufs: "-16 LUFS", summary: "Vocal clarity, gentle noise reduction, and consistent spoken dynamics." },
  { id: "cinematic", label: "Cinematic", targetLufs: "-16 LUFS", summary: "Wide stereo field, deep low-end weight, and preserved dynamic range." },
  { id: "studio", label: "Studio", targetLufs: "-13 LUFS", summary: "Clean reference punch, crisp transients, and transparent limiting." },
  { id: "radio", label: "Radio", targetLufs: "-11 LUFS", summary: "Forward midrange presence and tight broadcast compression." },
  { id: "social", label: "Social Media", targetLufs: "-12 LUFS", summary: "Immediate punch and clarity optimized for mobile speakers and reels." },
];

export const MUSIC_GENERATOR_PROMPTS = [
  "Create a peaceful cinematic instrumental with piano and violin that swells gently.",
  "Generate an energetic electronic dance track with bright synths and a euphoric drop.",
  "Create a relaxing lo-fi beat for studying with warm Rhodes chords and dusty percussion.",
  "Compose an emotional orchestral soundtrack that starts softly and builds to a grand finale.",
  "Create an Indian classical fusion composition blending sitar, tabla, and ambient pads.",
  "Produce a futuristic science-fiction soundtrack with pulsing bass and shimmering arpeggios.",
  "Generate a motivational background track with uplifting acoustic guitar and driving drums.",
  "Generate a dark atmospheric horror soundtrack with deep cello drones and eerie tension.",
];

export const SFX_PRESET_PROMPTS = [
  "Spaceship engine hum and bridge ambience",
  "Heavy rainstorm with distant rolling thunder",
  "Peaceful forest ambience with morning wind and birds",
  "Deep rolling ocean waves along a rocky coast",
  "Sci-fi machine power-up and telemetry pulse",
  "Dark horror drone with sub-bass rumble",
  "Cinematic trailer sub-impact boom",
  "Shimmering magical chimes and crystalline sparkle",
  "Footsteps echoing on stone corridor",
  "Slow wooden door creak in an old hall",
  "Precision mechanical clockwork and gears",
  "Retro sci-fi game power-up and laser sweep",
];

export function formatDuration(seconds: number): string {
  const safe = Math.max(0, Math.round(seconds || 0));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

export function formatBytes(bytes: number): string {
  if (!bytes || bytes < 1024) return `${bytes || 0} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
