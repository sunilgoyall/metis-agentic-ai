import React, { useEffect, useRef, useState } from "react";
import {
  Check,
  Copy,
  Download,
  Loader2,
  Mic,
  Music,
  Pause,
  Play,
  ShieldCheck,
  Sparkles,
  Square,
  Wand2,
} from "lucide-react";
import {
  generateLyricsApi,
  generateVocalsApi,
  resolveTrackAudioSrc,
  uploadAudioTrackApi,
} from "../../lib/musicApi";
import {
  formatDuration,
  MUSIC_MOODS,
  SONGWRITING_LANGUAGES,
  SONGWRITING_STYLES,
  VOCAL_VOICES,
  type MusicTrackItem,
} from "../../types/music";

export function LyricsStudioView({
  onConvertLyricsToSong,
  onSendLyricsToVocals,
}: {
  onConvertLyricsToSong: (lyrics: string, title: string) => void;
  onSendLyricsToVocals: (lyrics: string, title: string, language: string) => void;
}) {
  const [topic, setTopic] = useState("Walking through midnight rain toward a brighter tomorrow");
  const [language, setLanguage] = useState<string>("English");
  const [targetLanguage, setTargetLanguage] = useState<string>("Hindi");
  const [style, setStyle] = useState<string>("Emotional");
  const [mood, setMood] = useState<string>("Emotional");
  const [rewriteInstruction, setRewriteInstruction] = useState("");
  const [songTitle, setSongTitle] = useState("Midnight Horizon");
  const [lyricsText, setLyricsText] = useState("");
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");

  const runAction = async (
    action: "generate" | "improve" | "rewrite-verse" | "translate" | "multilingual" | "alternatives"
  ) => {
    setBusy(true);
    setError("");
    try {
      const res = await generateLyricsApi({
        action,
        topic,
        existingLyrics: lyricsText,
        language,
        targetLanguage,
        style,
        mood,
        instruction: rewriteInstruction,
      });
      if (res.title) setSongTitle(res.title);
      setLyricsText(res.lyrics);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Songwriting request failed.");
    } finally {
      setBusy(false);
    }
  };

  const handleCopy = () => {
    if (!lyricsText) return;
    navigator.clipboard?.writeText(lyricsText).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-cyan-400">
          AI Songwriter & Multilingual Lyricist
        </p>
        <h2 className="mt-1 text-xl font-bold text-white">Lyrics Studio</h2>
        <p className="mt-1 text-xs text-slate-400">
          Write, polish, translate, or craft multilingual songs across English, Hindi, Spanish, French, Punjabi, Sanskrit, and more.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-5">
          <div className="rounded-2xl border border-slate-800 bg-[#0B1221] p-5 space-y-4">
            <div>
              <label className="text-xs font-medium text-slate-300">Theme, Story, or Emotion</label>
              <textarea
                rows={3}
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="Describe the story, memory, or message of your song..."
                className="mt-1.5 w-full rounded-xl border border-slate-800 bg-[#070B14] p-3 text-xs text-white placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-slate-400">Primary Language</label>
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
              <div>
                <label className="text-xs text-slate-400">Second / Translate To</label>
                <select
                  value={targetLanguage}
                  onChange={(e) => setTargetLanguage(e.target.value)}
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
                <label className="text-xs text-slate-400">Songwriting Style</label>
                <select
                  value={style}
                  onChange={(e) => setStyle(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-800 bg-[#070B14] px-2.5 py-2 text-xs text-white"
                >
                  {SONGWRITING_STYLES.map((s) => (
                    <option key={s} value={s}>{s}</option>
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

            <div>
              <label className="text-xs text-slate-400">Verse Rewrite Note (Optional)</label>
              <input
                value={rewriteInstruction}
                onChange={(e) => setRewriteInstruction(e.target.value)}
                placeholder="e.g. Make the chorus punchier with stronger internal rhymes"
                className="mt-1 w-full rounded-lg border border-slate-800 bg-[#070B14] px-3 py-2 text-xs text-white placeholder:text-slate-500"
              />
            </div>

            {error && (
              <p className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-2.5 text-xs text-rose-200">
                {error}
              </p>
            )}

            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                disabled={busy}
                onClick={() => runAction("generate")}
                className="col-span-2 inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-50"
              >
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                Generate Original Lyrics
              </button>
              <button
                type="button"
                disabled={busy || !lyricsText.trim()}
                onClick={() => runAction("improve")}
                className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-200 hover:border-cyan-400 disabled:opacity-45"
              >
                Improve Lyrics
              </button>
              <button
                type="button"
                disabled={busy || !lyricsText.trim()}
                onClick={() => runAction("rewrite-verse")}
                className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-200 hover:border-cyan-400 disabled:opacity-45"
              >
                Rewrite Verse
              </button>
              <button
                type="button"
                disabled={busy || !lyricsText.trim()}
                onClick={() => runAction("translate")}
                className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-200 hover:border-cyan-400 disabled:opacity-45"
              >
                Translate to {targetLanguage}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => runAction("multilingual")}
                className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-200 hover:border-cyan-400 disabled:opacity-45"
              >
                Bilingual Song
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => runAction("alternatives")}
                className="col-span-2 rounded-lg border border-slate-800 bg-[#070B14] px-3 py-2 text-xs font-medium text-cyan-300 hover:border-cyan-500/50 disabled:opacity-45"
              >
                Suggest Alternative Hooks & Titles
              </button>
            </div>
          </div>
        </div>

        {/* Editable Lyrics Pad */}
        <div className="lg:col-span-7">
          <div className="flex h-full flex-col rounded-2xl border border-slate-800 bg-[#0B1221] p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
              <input
                value={songTitle}
                onChange={(e) => setSongTitle(e.target.value)}
                className="bg-transparent text-base font-semibold text-white focus:outline-none"
                placeholder="Song Title"
              />
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopy}
                  disabled={!lyricsText}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-700 px-2.5 py-1.5 text-xs text-slate-300 hover:text-white disabled:opacity-40"
                >
                  {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                  {copied ? "Copied" : "Copy"}
                </button>
                <button
                  type="button"
                  disabled={!lyricsText.trim()}
                  onClick={() => onSendLyricsToVocals(lyricsText, songTitle, language)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-3 py-1.5 text-xs font-semibold text-cyan-300 hover:bg-cyan-500/20 disabled:opacity-40"
                >
                  <Mic className="h-3.5 w-3.5" />
                  Produce Vocals
                </button>
                <button
                  type="button"
                  disabled={!lyricsText.trim()}
                  onClick={() => onConvertLyricsToSong(lyricsText, songTitle)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-40"
                >
                  <Music className="h-3.5 w-3.5" />
                  Convert Lyrics into Song
                </button>
              </div>
            </div>

            <textarea
              value={lyricsText}
              onChange={(e) => setLyricsText(e.target.value)}
              rows={17}
              placeholder="Your generated or manually edited song lyrics will appear here. Edit any line freely before converting into vocals or a full song..."
              className="mt-3 flex-1 resize-none rounded-xl border border-slate-800/80 bg-[#070B14] p-4 font-sans text-sm leading-relaxed text-slate-100 placeholder:text-slate-600 focus:border-cyan-500 focus:outline-none"
            />
          </div>
        </div>
      </div>
    </div>
  );
}

export function AiVocalStudioView({
  tracks,
  initialLyrics,
  initialTitle,
  initialLanguage,
  onClearInitial,
  onTrackCreated,
  onPlayTrack,
  onOpenExport,
  activeTrack,
  isPlaying,
}: {
  tracks: MusicTrackItem[];
  initialLyrics?: string;
  initialTitle?: string;
  initialLanguage?: string;
  onClearInitial?: () => void;
  onTrackCreated: (track: MusicTrackItem) => void;
  onPlayTrack: (track: MusicTrackItem) => void;
  onOpenExport: (track: MusicTrackItem) => void;
  activeTrack: MusicTrackItem | null;
  isPlaying: boolean;
}) {
  const [title, setTitle] = useState(initialTitle || "Studio Vocal Performance");
  const [lyrics, setLyrics] = useState(
    initialLyrics ||
      "[Verse 1]\nCity lights shimmer on the wet avenue,\nEvery quiet chord brings me closer to you.\n[Chorus]\nRise like the morning over royal blue skies,\nHear the music awaken when the shadows subside."
  );
  const [voiceName, setVoiceName] = useState<string>("Kore");
  const [emotion, setEmotion] = useState("Emotional & Expressive");
  const [singingStyle, setSingingStyle] = useState("Melodic Pop Ballad");
  const [language, setLanguage] = useState(initialLanguage || "English");
  const [pitchSemitones, setPitchSemitones] = useState(0);
  const [reverb, setReverb] = useState(0.35);
  const [addHarmony, setAddHarmony] = useState(true);
  const [addBackgroundLayer, setAddBackgroundLayer] = useState(false);
  const [eqTone, setEqTone] = useState<"warm" | "bright" | "studio" | "cinematic">("studio");
  const [backingTrackId, setBackingTrackId] = useState("");
  const [backingVolume, setBackingVolume] = useState(0.45);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [resultTrack, setResultTrack] = useState<MusicTrackItem | null>(null);

  // Live Microphone Recording State
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSec, setRecordingSec] = useState(0);
  const [micLevel, setMicLevel] = useState(0);
  const [uploadingMic, setUploadingMic] = useState(false);
  const [recTitle, setRecTitle] = useState("Live Mic Vocal Take");
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const recChunksRef = useRef<Blob[]>([]);
  const recIntervalRef = useRef<number | null>(null);
  const backingAudioRef = useRef<HTMLAudioElement | null>(null);
  const meterRafRef = useRef<number>(0);

  useEffect(() => {
    if (initialLyrics) {
      setLyrics(initialLyrics);
      if (initialTitle) setTitle(`${initialTitle} (Vocal)`);
      if (initialLanguage) setLanguage(initialLanguage);
      onClearInitial?.();
    }
  }, [initialLyrics, initialTitle, initialLanguage, onClearInitial]);

  useEffect(() => {
    return () => {
      if (recIntervalRef.current) window.clearInterval(recIntervalRef.current);
      if (meterRafRef.current) window.cancelAnimationFrame(meterRafRef.current);
      micStreamRef.current?.getTracks().forEach((t) => t.stop());
      backingAudioRef.current?.pause();
    };
  }, []);

  const selectedVoiceObj = VOCAL_VOICES.find((v) => v.id === voiceName) || VOCAL_VOICES[0];

  const handleGenerateVocals = async () => {
    if (!lyrics.trim()) return;
    setBusy(true);
    setError("");
    try {
      const res = await generateVocalsApi({
        lyrics,
        title,
        voiceName,
        vocalGender: selectedVoiceObj.gender,
        emotion,
        singingStyle,
        language,
        pitchSemitones,
        reverb,
        addHarmony,
        addBackgroundLayer,
        eqTone,
        backingTrackId: backingTrackId || undefined,
        backingVolume,
      });
      setResultTrack(res.track);
      onTrackCreated(res.track);
      onPlayTrack(res.track);
    } catch (err) {
      setError(err instanceof Error ? err.message : "AI vocal generation failed.");
    } finally {
      setBusy(false);
    }
  };

  const startMicRecording = async () => {
    setError("");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      micStreamRef.current = stream;
      recChunksRef.current = [];

      // Live input meter
      try {
        const ctx = new AudioContext();
        const src = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        src.connect(analyser);
        const buf = new Uint8Array(analyser.frequencyBinCount);
        const poll = () => {
          analyser.getByteFrequencyData(buf);
          const avg = buf.reduce((a, b) => a + b, 0) / buf.length;
          setMicLevel(Math.min(100, Math.round((avg / 140) * 100)));
          meterRafRef.current = window.requestAnimationFrame(poll);
        };
        poll();
      } catch {
        // meter optional
      }

      const recorder = new MediaRecorder(stream);
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) recChunksRef.current.push(e.data);
      };
      recorder.onstop = async () => {
        if (recIntervalRef.current) window.clearInterval(recIntervalRef.current);
        if (meterRafRef.current) window.cancelAnimationFrame(meterRafRef.current);
        backingAudioRef.current?.pause();
        stream.getTracks().forEach((t) => t.stop());
        setMicLevel(0);

        const blob = new Blob(recChunksRef.current, { type: recorder.mimeType || "audio/webm" });
        if (blob.size < 256) return;
        setUploadingMic(true);
        try {
          const uploaded = await uploadAudioTrackApi({
            file: blob,
            fileName: `${recTitle.replace(/[^a-z0-9]/gi, "_")}.webm`,
            title: recTitle.trim() || "Live Mic Vocal Take",
            sourceType: "recording",
            folderId: "mfolder_vocals",
            genre: "Vocal Recording",
          });
          setResultTrack(uploaded.track);
          onTrackCreated(uploaded.track);
          onPlayTrack(uploaded.track);
        } catch (err) {
          setError(err instanceof Error ? err.message : "Failed to save recording.");
        } finally {
          setUploadingMic(false);
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
      setRecordingSec(0);
      recIntervalRef.current = window.setInterval(() => setRecordingSec((s) => s + 1), 1000);

      // Optional backing track playalong
      if (backingTrackId) {
        const bg = tracks.find((t) => t.id === backingTrackId);
        const bgSrc = resolveTrackAudioSrc(bg);
        if (bgSrc) {
          const audio = new Audio(bgSrc);
          audio.volume = backingVolume;
          backingAudioRef.current = audio;
          audio.play().catch(() => {});
        }
      }
    } catch {
      setError("Microphone access was denied or unavailable in this browser.");
    }
  };

  const stopMicRecording = () => {
    setIsRecording(false);
    mediaRecorderRef.current?.stop();
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-cyan-400">
          Authorized Synthetic Vocalists & Live Mic Capture
        </p>
        <h2 className="mt-1 text-xl font-bold text-white">AI Vocal Studio</h2>
        <p className="mt-1 text-xs text-slate-400">
          Generate expressive singing/spoken vocals with studio harmonies, EQ, and reverb, or record your own live vocal take over an instrumental track.
        </p>
      </div>

      {/* Safeguard / Consent Banner */}
      <div className="flex items-start gap-3 rounded-xl border border-blue-500/25 bg-blue-950/25 p-3.5 text-xs text-slate-300">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-cyan-400" />
        <p>
          <span className="font-semibold text-white">Authorized Synthetic Voices Only:</span>{" "}
          Metis AI Vocal Studio exclusively uses licensed synthetic vocal models (Kore, Zephyr, Puck, Charon, Fenrir) and your own consented live microphone recordings. Unauthorized cloning of real artists or third-party voices is not supported.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* AI Vocal Generator */}
        <div className="space-y-4 lg:col-span-7">
          <div className="rounded-2xl border border-slate-800 bg-[#0B1221] p-5 space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="text-xs text-slate-400">Vocal Track Title</label>
                <input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-800 bg-[#070B14] px-3 py-2 text-xs text-white"
                />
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

            <div>
              <label className="text-xs text-slate-400">Select Synthetic Vocalist</label>
              <div className="mt-1.5 grid grid-cols-2 gap-2 sm:grid-cols-3">
                {VOCAL_VOICES.map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => setVoiceName(v.id)}
                    className={`rounded-xl border p-2.5 text-left transition ${
                      voiceName === v.id
                        ? "border-cyan-400 bg-blue-600/20 text-white"
                        : "border-slate-800 bg-[#070B14] text-slate-300 hover:border-slate-700"
                    }`}
                  >
                    <p className="text-xs font-semibold">{v.label} · {v.gender}</p>
                    <p className="mt-0.5 text-[10px] text-slate-400">{v.timbre}</p>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="text-xs text-slate-400">Lyrics / Vocal Lines</label>
              <textarea
                rows={5}
                value={lyrics}
                onChange={(e) => setLyrics(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-800 bg-[#070B14] p-3 text-xs leading-relaxed text-white focus:border-cyan-500 focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-slate-400">Vocal Style</label>
                <select
                  value={singingStyle}
                  onChange={(e) => setSingingStyle(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-800 bg-[#070B14] px-2.5 py-2 text-xs text-white"
                >
                  <option value="Melodic Pop Ballad">Melodic Pop Ballad</option>
                  <option value="Soulful Acoustic">Soulful Acoustic</option>
                  <option value="Rhythmic Rap / Spoken Flow">Rhythmic Rap / Spoken Flow</option>
                  <option value="Cinematic Ethereal Choir">Cinematic Ethereal Choir</option>
                  <option value="Devotional Classical Chant">Devotional Classical Chant</option>
                  <option value="Energetic EDM Hook">Energetic EDM Hook</option>
                </select>
              </div>
              <div>
                <label className="text-xs text-slate-400">Vocal Emotion</label>
                <input
                  value={emotion}
                  onChange={(e) => setEmotion(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-800 bg-[#070B14] px-3 py-2 text-xs text-white"
                />
              </div>
            </div>

            {error && (
              <p className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-2.5 text-xs text-rose-200">
                {error}
              </p>
            )}

            <button
              type="button"
              disabled={busy || !lyrics.trim()}
              onClick={handleGenerateVocals}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-50"
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Wand2 className="h-4 w-4" />}
              {busy ? "Synthesizing & Mixing Studio Vocals..." : "Generate AI Vocal Track"}
            </button>
          </div>
        </div>

        {/* Vocal FX Chain + Live Mic Recorder */}
        <div className="space-y-4 lg:col-span-5">
          <div className="rounded-2xl border border-slate-800 bg-[#0B1221] p-5 space-y-4">
            <h3 className="text-sm font-semibold text-white">Vocal Chain & Instrumental Mix</h3>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <div className="flex justify-between text-xs">
                  <span className="text-slate-400">Pitch Shift</span>
                  <span className="text-cyan-400 tabular-nums">{pitchSemitones > 0 ? `+${pitchSemitones}` : pitchSemitones} st</span>
                </div>
                <input
                  type="range"
                  min={-6}
                  max={6}
                  step={0.5}
                  value={pitchSemitones}
                  onChange={(e) => setPitchSemitones(Number(e.target.value))}
                  className="mt-1 w-full accent-cyan-400"
                />
              </div>
              <div>
                <div className="flex justify-between text-xs">
                  <span className="text-slate-400">Hall Reverb</span>
                  <span className="text-cyan-400 tabular-nums">{Math.round(reverb * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={0.85}
                  step={0.05}
                  value={reverb}
                  onChange={(e) => setReverb(Number(e.target.value))}
                  className="mt-1 w-full accent-blue-500"
                />
              </div>
            </div>

            <div>
              <label className="text-xs text-slate-400">Vocal EQ Tone</label>
              <div className="mt-1.5 grid grid-cols-4 gap-1.5">
                {(["studio", "warm", "bright", "cinematic"] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setEqTone(t)}
                    className={`rounded-lg border py-1.5 text-[11px] font-medium capitalize ${
                      eqTone === t
                        ? "border-cyan-400 bg-blue-600/20 text-white"
                        : "border-slate-800 bg-[#070B14] text-slate-400"
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap gap-4 text-xs text-slate-300">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={addHarmony}
                  onChange={(e) => setAddHarmony(e.target.checked)}
                  className="accent-cyan-400"
                />
                Add Vocal Harmony Layer
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={addBackgroundLayer}
                  onChange={(e) => setAddBackgroundLayer(e.target.checked)}
                  className="accent-cyan-400"
                />
                Add Spatial Backing Double
              </label>
            </div>

            <div className="border-t border-slate-800 pt-3">
              <label className="text-xs text-slate-400">
                Mix Over Instrumental Track (Optional)
              </label>
              <select
                value={backingTrackId}
                onChange={(e) => setBackingTrackId(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-800 bg-[#070B14] px-2.5 py-2 text-xs text-white"
              >
                <option value="">Solo Acapella Vocal</option>
                {tracks.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title} ({t.bpm} BPM)
                  </option>
                ))}
              </select>
              {backingTrackId && (
                <div className="mt-2">
                  <div className="flex justify-between text-[11px] text-slate-400">
                    <span>Instrumental Mix Level</span>
                    <span className="tabular-nums">{Math.round(backingVolume * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0.1}
                    max={0.95}
                    step={0.05}
                    value={backingVolume}
                    onChange={(e) => setBackingVolume(Number(e.target.value))}
                    className="mt-1 w-full accent-blue-500"
                  />
                </div>
              )}
            </div>
          </div>

          {/* Live Microphone Recorder */}
          <div className="rounded-2xl border border-slate-800 bg-[#0B1221] p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-white">Live Microphone Vocal Booth</h3>
              {isRecording && (
                <span className="text-xs font-semibold text-rose-400 tabular-nums">
                  REC {formatDuration(recordingSec)}
                </span>
              )}
            </div>
            <input
              value={recTitle}
              onChange={(e) => setRecTitle(e.target.value)}
              placeholder="Take name"
              className="w-full rounded-lg border border-slate-800 bg-[#070B14] px-3 py-1.5 text-xs text-white"
            />
            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-900">
              <div
                className="h-full bg-gradient-to-r from-blue-600 to-cyan-400 transition-all duration-75"
                style={{ width: `${micLevel}%` }}
              />
            </div>
            <button
              type="button"
              disabled={uploadingMic}
              onClick={isRecording ? stopMicRecording : startMicRecording}
              className={`w-full inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold text-white transition ${
                isRecording
                  ? "bg-rose-600 hover:bg-rose-500"
                  : "border border-cyan-500/40 bg-cyan-600/20 text-cyan-200 hover:bg-cyan-600/35"
              }`}
            >
              {uploadingMic ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : isRecording ? (
                <Square className="h-3.5 w-3.5 fill-current" />
              ) : (
                <Mic className="h-4 w-4" />
              )}
              {uploadingMic
                ? "Encoding Recording to MP3..."
                : isRecording
                  ? "Stop & Save Recording"
                  : backingTrackId
                    ? "Record Over Selected Instrumental"
                    : "Start Microphone Recording"}
            </button>
          </div>

          {resultTrack && (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-cyan-500/35 bg-[#0B1221] p-3.5">
              <div className="flex min-w-0 items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => onPlayTrack(resultTrack)}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue-600 text-white"
                >
                  {activeTrack?.id === resultTrack.id && isPlaying ? (
                    <Pause className="h-3.5 w-3.5" />
                  ) : (
                    <Play className="h-3.5 w-3.5 ml-0.5" />
                  )}
                </button>
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-white">{resultTrack.title}</p>
                  <p className="text-[11px] text-slate-400 tabular-nums">
                    {formatDuration(resultTrack.durationSec)} · {resultTrack.engineLabel}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onOpenExport(resultTrack)}
                className="rounded-lg bg-blue-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-500"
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
