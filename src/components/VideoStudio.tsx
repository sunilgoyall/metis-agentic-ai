import {
  AlertCircle,
  Clapperboard,
  Download,
  FastForward,
  Film,
  Info,
  Loader2,
  ScanSearch,
  Sparkles,
  Upload,
  Wand2,
  X,
} from "lucide-react";
import { useEffect, useRef, useState, type ChangeEvent } from "react";
import {
  downloadDataUrl,
  enhanceVideoPrompt,
  generateOrEditVideo,
} from "../lib/api";
import {
  extractKeyframesFromVideoSource,
  renderVideoBlueprintToWebm,
} from "../lib/mediaRenderer";
import type { GeneratedAsset } from "../types/metis";

interface VideoStudioProps {
  prefillPrompt?: string;
  onSaveAsset: (asset: GeneratedAsset) => void;
  onSendToAnalyze: (dataUrl: string, mimeType: string, name: string) => void;
}

type VideoMode = "text" | "animate" | "edit" | "extend";

interface VideoTake {
  id: string;
  prompt: string;
  dataUrl: string;
  mimeType: string;
  interactionId?: string;
  isNativeInteraction?: boolean;
  model: string;
  fallbackNotice?: string;
  aspectRatio: "16:9" | "9:16";
  duration: string;
  resolution: string;
  mode: VideoMode;
}

const CAMERA_MOTIONS = [
  "Auto",
  "Slow Dolly In",
  "Aerial Tracking Glide",
  "Smooth Orbit Pan",
  "Handheld Macro",
  "Static Tripod",
] as const;

const CINEMA_STYLES = [
  "Natural",
  "Photorealistic 35mm",
  "Architectural Film",
  "Noir Moody",
  "Golden Hour Nature",
  "Macro Product",
  "Sci-Fi Atmospheric",
] as const;

const CINEMA_PROMPTS = [
  "Slow aerial tracking shot gliding through golden coastal mist over dark basalt sea cliffs as waves break softly below, 35mm cinema film look.",
  "Close-up macro sequence of molten glass being shaped into a delicate amber vessel inside a dimly lit artisan studio, natural embers drifting.",
  "Steady architectural dolly move down a rain-washed Tokyo alleyway at dusk, reflections rippling softly on dark stone pavement.",
];

export function VideoStudio({
  prefillPrompt,
  onSaveAsset,
  onSendToAnalyze,
}: VideoStudioProps) {
  const [mode, setMode] = useState<VideoMode>("text");
  const [prompt, setPrompt] = useState(prefillPrompt || "");
  const [aspectRatio, setAspectRatio] = useState<"16:9" | "9:16">("16:9");
  const [durationSec, setDurationSec] = useState(6);
  const [resolution, setResolution] = useState<"360p" | "720p" | "1080p" | "4k">(
    "720p"
  );
  const [cameraMotion, setCameraMotion] =
    useState<(typeof CAMERA_MOTIONS)[number]>("Auto");
  const [stylePreset, setStylePreset] =
    useState<(typeof CINEMA_STYLES)[number]>("Photorealistic 35mm");
  const [referenceImages, setReferenceImages] = useState<
    Array<{ file: File; previewUrl: string }>
  >([]);
  const [uploadedVideo, setUploadedVideo] = useState<{
    file: File;
    previewUrl: string;
  } | null>(null);
  const [takes, setTakes] = useState<VideoTake[]>([]);
  const [activeTakeId, setActiveTakeId] = useState<string | null>(null);
  const [chainFromActive, setChainFromActive] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isEnhancing, setIsEnhancing] = useState(false);
  const [renderStatus, setRenderStatus] = useState<string>("queued");
  const [elapsedSec, setElapsedSec] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const videoInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (prefillPrompt) setPrompt(prefillPrompt);
  }, [prefillPrompt]);

  const activeTake = takes.find((t) => t.id === activeTakeId) || takes[0] || null;
  const maxDuration = mode === "extend" ? 10 : 15;
  const effectiveDuration = Math.min(durationSec, maxDuration);

  const handleAddImages = (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    const mapped = files.slice(0, 6 - referenceImages.length).map((file) => ({
      file,
      previewUrl: URL.createObjectURL(file),
    }));
    setReferenceImages((prev) => [...prev, ...mapped]);
    e.target.value = "";
  };

  const handleUploadVideo = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadedVideo({ file, previewUrl: URL.createObjectURL(file) });
    setChainFromActive(false);
    e.target.value = "";
  };

  const handleEnhancePrompt = async () => {
    if (!prompt.trim() || isEnhancing || isLoading) return;
    setIsEnhancing(true);
    setError(null);
    try {
      const { enhancedPrompt } = await enhanceVideoPrompt({
        prompt: prompt.trim(),
        aspectRatio,
        style: stylePreset,
        cameraMotion,
      });
      if (enhancedPrompt) {
        setPrompt(enhancedPrompt);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not enhance prompt."
      );
    } finally {
      setIsEnhancing(false);
    }
  };

  const handleGenerate = async () => {
    if (!prompt.trim() || isLoading) return;
    setIsLoading(true);
    setRenderStatus("Preparing video direction");
    setElapsedSec(0);
    setError(null);

    try {
      const useChain =
        (mode === "edit" || mode === "extend") &&
        chainFromActive &&
        Boolean(activeTake?.dataUrl);

      let refsToSend: File[] =
        mode === "animate" || (mode === "edit" && referenceImages.length > 0)
          ? referenceImages.map((r) => r.file)
          : [];

      const shouldExtractFallbackFrames =
        (mode === "edit" || mode === "extend") &&
        refsToSend.length === 0 &&
        !(useChain && activeTake?.isNativeInteraction);

      if (shouldExtractFallbackFrames) {
        const videoSrc = useChain
          ? activeTake?.dataUrl
          : uploadedVideo?.previewUrl;
        if (videoSrc) {
          setRenderStatus("Extracting clip keyframes");
          refsToSend = await extractKeyframesFromVideoSource(videoSrc, 3);
        }
      }

      setRenderStatus("Synthesizing motion sequence");
      const result = await generateOrEditVideo({
        prompt:
          mode === "extend" &&
          !prompt.toLowerCase().includes("extend") &&
          !prompt.toLowerCase().includes("continue")
            ? `Continue the scene seamlessly: ${prompt.trim()}`
            : prompt.trim(),
        mode,
        aspectRatio,
        duration: `${effectiveDuration}s`,
        resolution,
        stylePreset,
        cameraMotion,
        referenceImages: refsToSend.length > 0 ? refsToSend : undefined,
        videoFile:
          (mode === "edit" || mode === "extend") && !useChain
            ? uploadedVideo?.file
            : undefined,
        previousInteractionId: useChain ? activeTake?.interactionId : undefined,
        isNativeInteraction: useChain
          ? Boolean(activeTake?.isNativeInteraction)
          : false,
      });

      let dataUrl = "";
      let finalMime = result.mimeType || "video/mp4";

      if (result.blueprint) {
        setRenderStatus("Encoding 30fps video");
        const rendered = await renderVideoBlueprintToWebm(
          result.blueprint,
          (percent, sceneIdx, totalScenes) => {
            setRenderStatus(`Encoding scene ${sceneIdx}/${totalScenes}`);
            setElapsedSec(percent);
          }
        );
        dataUrl = rendered.dataUrl;
        finalMime = rendered.mimeType;
      } else if (result.videoBase64) {
        dataUrl = `data:${finalMime};base64,${result.videoBase64}`;
      } else {
        throw new Error("Video renderer did not return media output.");
      }

      const newTake: VideoTake = {
        id: crypto.randomUUID(),
        prompt: prompt.trim(),
        dataUrl,
        mimeType: finalMime,
        interactionId: result.interactionId,
        isNativeInteraction: result.isNativeInteraction,
        model: result.model,
        fallbackNotice: result.fallbackNotice,
        aspectRatio,
        duration: `${effectiveDuration}s`,
        resolution,
        mode,
      };

      setTakes((prev) => [newTake, ...prev]);
      setActiveTakeId(newTake.id);

      onSaveAsset({
        id: newTake.id,
        kind: "video",
        title: prompt.trim().slice(0, 48),
        prompt: prompt.trim(),
        dataUrl,
        mimeType: finalMime,
        model: result.model,
        createdAt: Date.now(),
        meta: `${aspectRatio} · ${effectiveDuration}s · ${resolution}`,
        interactionId: result.interactionId,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Video generation failed.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="h-full overflow-y-auto px-4 sm:px-8 py-6">
      <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-[400px_1fr] gap-6 items-start">
        {/* Director Panel */}
        <section className="rounded-xl border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#13161B] p-5 space-y-5">
          <div>
            <h2 className="font-editorial text-xl font-semibold text-neutral-900 dark:text-white">
              Video Studio
            </h2>
            <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
              Text-to-video, storyboard animation, editing, and extension
            </p>
          </div>

          <div className="grid grid-cols-4 gap-1 p-1 rounded-lg bg-neutral-100 dark:bg-white/[0.05]">
            {(
              [
                { id: "text", label: "Generate" },
                { id: "animate", label: "Animate" },
                { id: "edit", label: "Edit" },
                { id: "extend", label: "Extend" },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setMode(item.id);
                  if (
                    (item.id === "edit" || item.id === "extend") &&
                    activeTake?.interactionId &&
                    !uploadedVideo
                  ) {
                    setChainFromActive(true);
                  }
                }}
                className={`py-1.5 px-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  mode === item.id
                    ? "bg-white dark:bg-[#1D222B] text-neutral-900 dark:text-white shadow-xs"
                    : "text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {/* Reference Images (Animate / Storyboard) */}
          {(mode === "animate" || mode === "edit") && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-neutral-700 dark:text-neutral-300">
                  {mode === "animate"
                    ? "Keyframe / Storyboard Images (up to 6)"
                    : "Optional Style/Subject Reference Images"}
                </span>
                <span className="text-neutral-500 tabular-nums">
                  {referenceImages.length}/6
                </span>
              </div>
              <input
                ref={imageInputRef}
                type="file"
                accept="image/*"
                multiple
                onChange={handleAddImages}
                className="hidden"
              />
              {referenceImages.length > 0 && (
                <div className="grid grid-cols-3 gap-2">
                  {referenceImages.map((img, i) => (
                    <div
                      key={img.previewUrl}
                      className="relative aspect-video rounded-lg overflow-hidden border border-neutral-200 dark:border-white/10"
                    >
                      <img
                        src={img.previewUrl}
                        alt={`Reference ${i + 1}`}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setReferenceImages((prev) =>
                            prev.filter((_, idx) => idx !== i)
                          )
                        }
                        aria-label="Remove reference image"
                        className="absolute top-1 right-1 p-0.5 rounded bg-black/75 text-white cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
              {referenceImages.length < 6 && (
                <button
                  type="button"
                  onClick={() => imageInputRef.current?.click()}
                  className="w-full py-3 px-3 rounded-lg border border-dashed border-neutral-300 dark:border-white/15 hover:border-amber-600/60 dark:hover:border-[#E5A93B]/60 text-xs text-neutral-600 dark:text-neutral-400 inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Add Reference Image</span>
                </button>
              )}
            </div>
          )}

          {/* Source Video for Edit / Extend */}
          {(mode === "edit" || mode === "extend") && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-neutral-700 dark:text-neutral-300">
                  Source Clip
                </span>
                {activeTake?.interactionId && (
                  <button
                    type="button"
                    onClick={() => {
                      setChainFromActive((v) => !v);
                      if (!chainFromActive) setUploadedVideo(null);
                    }}
                    className="text-amber-700 dark:text-[#E5A93B] hover:underline cursor-pointer"
                  >
                    {chainFromActive
                      ? "Upload file instead"
                      : "Use active generated clip"}
                  </button>
                )}
              </div>

              <input
                ref={videoInputRef}
                type="file"
                accept="video/mp4,video/webm,video/quicktime"
                onChange={handleUploadVideo}
                className="hidden"
              />

              {chainFromActive && activeTake ? (
                <div className="rounded-lg border border-amber-600/30 dark:border-[#E5A93B]/30 bg-amber-600/5 dark:bg-[#E5A93B]/10 p-3 text-xs text-neutral-800 dark:text-neutral-200">
                  Chaining multi-turn from current clip ({activeTake.duration} ·{" "}
                  {activeTake.aspectRatio})
                </div>
              ) : uploadedVideo ? (
                <div className="relative rounded-lg overflow-hidden border border-neutral-200 dark:border-white/10">
                  <video
                    src={uploadedVideo.previewUrl}
                    controls
                    className="w-full max-h-36 bg-black"
                  />
                  <button
                    type="button"
                    onClick={() => setUploadedVideo(null)}
                    aria-label="Remove video"
                    className="absolute top-2 right-2 p-1 rounded bg-black/75 text-white cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => videoInputRef.current?.click()}
                  className="w-full py-5 px-3 rounded-lg border border-dashed border-neutral-300 dark:border-white/15 hover:border-amber-600/60 dark:hover:border-[#E5A93B]/60 text-xs text-neutral-600 dark:text-neutral-400 inline-flex flex-col items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Film className="w-4 h-4" />
                  <span>Upload MP4 / WebM clip to {mode}</span>
                </button>
              )}
            </div>
          )}

          {/* Prompt + AI Prompt Enhancer */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                {mode === "extend"
                  ? "Continuation Direction"
                  : mode === "edit"
                    ? "Video Edit Prompt"
                    : "Scene & Camera Direction"}
              </label>
              <button
                type="button"
                onClick={handleEnhancePrompt}
                disabled={!prompt.trim() || isEnhancing || isLoading}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-700 dark:text-[#E5A93B] hover:underline disabled:opacity-40 cursor-pointer whitespace-nowrap shrink-0"
              >
                {isEnhancing ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : (
                  <Sparkles className="w-3 h-3" />
                )}
                <span>{isEnhancing ? "Enhancing..." : "Enhance Prompt"}</span>
              </button>
            </div>
            <textarea
              rows={4}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder={
                mode === "extend"
                  ? "Describe how the camera moves and the scene continues..."
                  : mode === "edit"
                    ? "Describe what to change (e.g. transform daylight into snowy twilight)..."
                    : "Describe subject action, camera motion, lighting, and atmosphere..."
              }
              className="w-full rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#0E1116] p-3 text-sm text-neutral-900 dark:text-white placeholder:text-neutral-400 focus:outline-none focus:border-[#E5A93B]"
            />
          </div>

          {/* Aspect Ratio (16:9 Landscape / 9:16 Portrait) & Resolution */}
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="space-y-1.5">
              <label className="block font-medium text-neutral-600 dark:text-neutral-400">
                Aspect Ratio
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    { value: "16:9", label: "16:9", sub: "Wide" },
                    { value: "9:16", label: "9:16", sub: "Reel" },
                  ] as const
                ).map((ratio) => (
                  <button
                    key={ratio.value}
                    type="button"
                    onClick={() => setAspectRatio(ratio.value)}
                    className={`py-1.5 px-2 rounded-lg border transition-colors cursor-pointer flex flex-col items-center leading-tight ${
                      aspectRatio === ratio.value
                        ? "border-amber-600 dark:border-[#E5A93B] bg-amber-600/10 dark:bg-[#E5A93B]/15 text-amber-800 dark:text-[#E5A93B]"
                        : "border-neutral-200 dark:border-white/10 text-neutral-600 dark:text-neutral-400"
                    }`}
                  >
                    <span className="font-mono font-medium">{ratio.label}</span>
                    <span className="text-[10px] opacity-75">{ratio.sub}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block font-medium text-neutral-600 dark:text-neutral-400">
                Resolution
              </label>
              <select
                value={resolution}
                onChange={(e) =>
                  setResolution(
                    e.target.value as "360p" | "720p" | "1080p" | "4k"
                  )
                }
                className="w-full rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#0E1116] px-2.5 py-2.5 text-neutral-900 dark:text-white focus:outline-none focus:border-[#E5A93B]"
              >
                <option value="360p">360p Draft</option>
                <option value="720p">720p Standard</option>
                <option value="1080p">1080p Full HD</option>
                <option value="4k">4K Master</option>
              </select>
            </div>
          </div>

          {/* Camera Motion & Visual Style */}
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="space-y-1.5">
              <label className="block font-medium text-neutral-600 dark:text-neutral-400">
                Camera Motion
              </label>
              <select
                value={cameraMotion}
                onChange={(e) =>
                  setCameraMotion(
                    e.target.value as (typeof CAMERA_MOTIONS)[number]
                  )
                }
                className="w-full rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#0E1116] px-2.5 py-2 text-neutral-900 dark:text-white focus:outline-none focus:border-[#E5A93B]"
              >
                {CAMERA_MOTIONS.map((motion) => (
                  <option key={motion} value={motion}>
                    {motion}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="block font-medium text-neutral-600 dark:text-neutral-400">
                Visual Style
              </label>
              <select
                value={stylePreset}
                onChange={(e) =>
                  setStylePreset(
                    e.target.value as (typeof CINEMA_STYLES)[number]
                  )
                }
                className="w-full rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#0E1116] px-2.5 py-2 text-neutral-900 dark:text-white focus:outline-none focus:border-[#E5A93B]"
              >
                {CINEMA_STYLES.map((style) => (
                  <option key={style} value={style}>
                    {style}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Clip Duration */}
          <div className="space-y-1.5 text-xs">
            <div className="flex items-center justify-between text-neutral-600 dark:text-neutral-400">
              <span>Clip Duration</span>
              <span className="font-mono tabular-nums text-neutral-900 dark:text-white">
                {effectiveDuration}s
              </span>
            </div>
            <input
              type="range"
              min={3}
              max={maxDuration}
              step={1}
              value={effectiveDuration}
              onChange={(e) => setDurationSec(Number(e.target.value))}
              className="w-full accent-[#E5A93B]"
            />
          </div>

          {error && (
            <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 space-y-2 text-xs text-red-700 dark:text-red-300">
              <div className="flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <p className="leading-relaxed">{error}</p>
              </div>
              <button
                type="button"
                onClick={handleGenerate}
                disabled={isLoading || !prompt.trim()}
                className="text-xs font-semibold text-red-700 dark:text-red-200 underline hover:opacity-80 cursor-pointer"
              >
                Try Again
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={handleGenerate}
            disabled={isLoading || !prompt.trim()}
            className="w-full py-2.5 px-4 rounded-lg bg-[#D97706] dark:bg-[#E5A93B] text-white dark:text-[#101216] text-sm font-semibold hover:opacity-90 disabled:opacity-40 transition-opacity inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            {isLoading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Synthesizing Video...</span>
              </>
            ) : (
              <>
                <Clapperboard className="w-4 h-4" />
                <span>
                  {mode === "text"
                    ? "Generate Video"
                    : mode === "animate"
                      ? "Animate Storyboard"
                      : mode === "edit"
                        ? "Render Video Edit"
                        : "Extend Sequence"}
                </span>
              </>
            )}
          </button>

          <div className="pt-3 border-t border-neutral-200 dark:border-white/10 space-y-2">
            <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
              Cinematic prompts
            </p>
            {CINEMA_PROMPTS.map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => setPrompt(item)}
                className="w-full text-left px-3 py-2 rounded-lg text-xs text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-white/[0.04] transition-colors line-clamp-2 cursor-pointer"
              >
                {item}
              </button>
            ))}
          </div>
        </section>

        {/* Screening Room */}
        <section className="space-y-4">
          <div className="rounded-xl border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#13161B] overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 border-b border-neutral-200 dark:border-white/10">
              <div className="flex items-center gap-2 text-xs text-neutral-500 dark:text-neutral-400">
                <Film className="w-4 h-4" />
                <span className="font-medium text-neutral-800 dark:text-neutral-200">
                  Screening Room
                </span>
                {activeTake && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      {activeTake.aspectRatio} · {activeTake.duration} ·{" "}
                      {activeTake.resolution}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono text-[11px]">
                      {activeTake.model === "gemini-omni-1.2-flash"
                        ? "Omni Flash"
                        : "Metis Cinema"}
                    </span>
                  </>
                )}
              </div>

              {activeTake && (
                <div className="flex items-center gap-1.5 flex-wrap">
                  <button
                    type="button"
                    onClick={() => {
                      setMode("edit");
                      setChainFromActive(true);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-white/10 transition-colors cursor-pointer"
                  >
                    <Wand2 className="w-3.5 h-3.5" />
                    <span>Edit Clip</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMode("extend");
                      setChainFromActive(true);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-white/10 transition-colors cursor-pointer"
                  >
                    <FastForward className="w-3.5 h-3.5" />
                    <span>Extend</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onSendToAnalyze(
                        activeTake.dataUrl,
                        activeTake.mimeType,
                        `metis-take-${activeTake.id.slice(0, 5)}.${activeTake.mimeType.includes("mp4") ? "mp4" : "webm"}`
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-white/10 transition-colors cursor-pointer"
                  >
                    <ScanSearch className="w-3.5 h-3.5" />
                    <span>Analyze</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      downloadDataUrl(
                        activeTake.dataUrl,
                        `metis-video-${activeTake.id.slice(0, 6)}.${activeTake.mimeType.includes("mp4") ? "mp4" : "webm"}`
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-neutral-900 dark:bg-white text-white dark:text-neutral-950 hover:opacity-90 transition-opacity cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Export Video</span>
                  </button>
                </div>
              )}
            </div>

            <div className="min-h-[420px] sm:min-h-[480px] bg-neutral-100/70 dark:bg-[#0A0C0F] flex items-center justify-center p-6">
              {isLoading ? (
                <div className="text-center space-y-3 max-w-sm">
                  <Loader2 className="w-8 h-8 animate-spin text-[#E5A93B] mx-auto" />
                  <p className="text-sm font-medium text-neutral-800 dark:text-neutral-200">
                    Generating {aspectRatio} video...
                  </p>
                  <p className="text-xs text-neutral-500 leading-relaxed">
                    Directing and synthesizing motion at {resolution} (
                    {effectiveDuration}s).
                  </p>
                  <p className="text-[11px] font-mono tabular-nums text-neutral-500">
                    {renderStatus}
                    {elapsedSec > 0 ? ` · ${elapsedSec}%` : ""}
                  </p>
                </div>
              ) : activeTake ? (
                <div className="w-full space-y-3">
                  <div className="flex justify-center">
                    <video
                      key={activeTake.id}
                      src={activeTake.dataUrl}
                      controls
                      autoPlay
                      loop
                      className={`rounded-lg bg-black ${
                        activeTake.aspectRatio === "9:16"
                          ? "h-[460px] w-auto max-w-full"
                          : "w-full max-h-[460px]"
                      }`}
                    />
                  </div>
                  <p className="text-xs text-neutral-500 dark:text-neutral-400">
                    {activeTake.prompt}
                  </p>
                  {activeTake.fallbackNotice && (
                    <div className="flex items-start gap-2 rounded-lg border border-neutral-200 dark:border-white/10 bg-white/80 dark:bg-white/[0.03] px-3 py-2 text-[11px] text-neutral-600 dark:text-neutral-400">
                      <Info className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-600 dark:text-[#E5A93B]" />
                      <span>{activeTake.fallbackNotice}</span>
                    </div>
                  )}
                </div>
              ) : (
                <div className="max-w-lg w-full space-y-5 text-center">
                  <div className="relative aspect-video rounded-xl overflow-hidden border border-neutral-200 dark:border-white/10">
                    <img
                      src="/src/assets/images/metis_cinema_still_1796396106625.jpg"
                      alt="Cinema studio reference frame"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent flex flex-col justify-end p-5 text-left">
                      <p className="text-[11px] text-neutral-300">
                        16:9 Widescreen & 9:16 Vertical · Up to 15s Motion
                      </p>
                      <p className="font-editorial text-lg text-white mt-0.5">
                        Direct scenes from text, animate storyboard frames, or
                        extend clips seamlessly
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Takes Reel */}
          {takes.length > 1 && (
            <div className="rounded-xl border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#13161B] p-4 space-y-3">
              <p className="text-xs font-medium text-neutral-600 dark:text-neutral-400 tabular-nums">
                Session Takes ({takes.length})
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {takes.map((take, idx) => (
                  <button
                    key={take.id}
                    type="button"
                    onClick={() => setActiveTakeId(take.id)}
                    className={`p-2.5 rounded-lg border text-left transition-colors cursor-pointer ${
                      take.id === activeTake?.id
                        ? "border-amber-600 dark:border-[#E5A93B] bg-amber-600/5 dark:bg-[#E5A93B]/10"
                        : "border-neutral-200 dark:border-white/10 hover:bg-neutral-50 dark:hover:bg-white/[0.03]"
                    }`}
                  >
                    <p className="text-xs font-mono text-neutral-500 tabular-nums">
                      Take {takes.length - idx} · {take.aspectRatio} ·{" "}
                      {take.duration}
                    </p>
                    <p className="text-xs font-medium text-neutral-800 dark:text-neutral-200 line-clamp-2 mt-1">
                      {take.prompt}
                    </p>
                  </button>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
