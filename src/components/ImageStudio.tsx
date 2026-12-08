import {
  AlertCircle,
  Download,
  ExternalLink,
  Globe,
  Image as ImageIcon,
  Images,
  Loader2,
  Plus,
  ScanSearch,
  SlidersHorizontal,
  Sparkles,
  Wand2,
  X,
} from "lucide-react";
import { useEffect, useRef, useState, type ChangeEvent } from "react";
import {
  downloadDataUrl,
  enhanceImagePrompt,
  fileToBase64,
  generateOrEditImage,
} from "../lib/api";
import {
  CURATED_STUDIO_VISUALS,
  type GeneratedAsset,
  type GroundingSource,
} from "../types/metis";

interface ImageStudioProps {
  prefillPrompt?: string;
  onSaveAsset: (asset: GeneratedAsset) => void;
  onSendToAnalyze: (dataUrl: string, mimeType: string, name: string) => void;
  onOpenInEditor: (dataUrl: string, mimeType: string, name: string) => void;
}

interface GeneratedFrame {
  id: string;
  dataUrl: string;
  mimeType: string;
  caption?: string;
  model: string;
  resolution: string;
  aspectRatio: string;
  title: string;
  sources?: GroundingSource[];
  fallbackNotice?: string;
}

const STYLE_PRESETS = [
  { id: "", label: "Auto / Direct" },
  {
    id: "Ultra-detailed 4K photorealistic photography, natural optical physics, crisp micro-textures, subtle depth of field, medium format camera",
    label: "Photorealistic 4K",
  },
  {
    id: "High-fashion editorial magazine photography, dramatic directional studio lighting, Leica 50mm lens, refined tonal grade",
    label: "Editorial",
  },
  {
    id: "Commercial luxury product photography on honed stone surface, diffused softbox reflections, crisp studio shadows, 85mm macro",
    label: "Product Studio",
  },
  {
    id: "Architectural digest photography, warm natural sunlight casting geometric shadows, clean structural symmetry, tilt-shift lens",
    label: "Architecture",
  },
  {
    id: "Cinematic 70mm anamorphic film still, atmospheric haze, rich tungsten and twilight shadow contrast, storytelling framing",
    label: "Cinema Still",
  },
  {
    id: "Precision isometric 3D technical cutaway render, brushed titanium and glass materials, clean neutral studio rim lighting",
    label: "Isometric 3D",
  },
];

const ASPECT_RATIOS = [
  { id: "16:9", label: "16:9 Landscape", extended: false },
  { id: "1:1", label: "1:1 Square", extended: false },
  { id: "4:3", label: "4:3 Editorial", extended: false },
  { id: "3:4", label: "3:4 Portrait", extended: false },
  { id: "9:16", label: "9:16 Vertical", extended: false },
  { id: "4:1", label: "4:1 Panoramic Banner", extended: true },
  { id: "1:4", label: "1:4 Tall Strip", extended: true },
  { id: "8:1", label: "8:1 Ultra-Wide Header", extended: true },
  { id: "1:8", label: "1:8 Skyscraper", extended: true },
];

const IMAGE_PROMPTS = [
  "Editorial studio product photography of a matte obsidian espresso machine with brushed brass accents on honed travertine limestone, directional morning sunlight, 85mm medium format lens, ultra-crisp micro-textures.",
  "Architectural interior of a quiet Nordic cedar timber library overlooking mist-covered pines at blue hour, warm brass pendant lamps, wet slate reflection, calm atmospheric depth.",
  "Macro botanical study of silver eucalyptus leaves with crystal-clear morning dew drops against volcanic dark slate, soft rim light, razor-sharp shallow depth of field.",
  "Cinematic wide aerial view of an alpine glass observatory cantilevered over snow-dusted basalt cliffs at golden sunrise, drifting valley mist, 70mm film clarity.",
];

export function ImageStudio({
  prefillPrompt,
  onSaveAsset,
  onSendToAnalyze,
  onOpenInEditor,
}: ImageStudioProps) {
  const [prompt, setPrompt] = useState(prefillPrompt || "");
  const [negativePrompt, setNegativePrompt] = useState("");
  const [model, setModel] = useState<
    "gemini-nano-banana-2.1" | "gemini-3.1-flash-lite-image"
  >("gemini-nano-banana-2.1");
  const [aspectRatio, setAspectRatio] = useState("16:9");
  const [imageSize, setImageSize] = useState<"1K" | "2K" | "4K">("4K");
  const [stylePreset, setStylePreset] = useState(STYLE_PRESETS[1].id);
  const [useWebSearch, setUseWebSearch] = useState(false);
  const [useImageSearch, setUseImageSearch] = useState(false);
  const [referenceImages, setReferenceImages] = useState<
    Array<{ id: string; data: string; mimeType: string; dataUrl: string; name: string }>
  >([]);

  const [frames, setFrames] = useState<GeneratedFrame[]>([]);
  const [activeFrameId, setActiveFrameId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isEnhancingPrompt, setIsEnhancingPrompt] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refUploadInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (prefillPrompt) setPrompt(prefillPrompt);
  }, [prefillPrompt]);

  const activeFrame =
    frames.find((f) => f.id === activeFrameId) || frames[0] || null;

  const handleAddReferences = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []).slice(
      0,
      Math.max(0, 3 - referenceImages.length)
    );
    if (files.length === 0) return;

    const added: typeof referenceImages = [];
    for (const file of files) {
      const base64 = await fileToBase64(file);
      const mimeType = file.type || "image/png";
      added.push({
        id: crypto.randomUUID(),
        data: base64,
        mimeType,
        dataUrl: `data:${mimeType};base64,${base64}`,
        name: file.name,
      });
    }
    setReferenceImages((prev) => [...prev, ...added].slice(0, 3));
    e.target.value = "";
  };

  const handleEnhancePrompt = async () => {
    if (!prompt.trim() || isEnhancingPrompt) return;
    setIsEnhancingPrompt(true);
    setError(null);
    try {
      const selectedStyleLabel =
        STYLE_PRESETS.find((s) => s.id === stylePreset)?.label || "";
      const res = await enhanceImagePrompt({
        prompt: prompt.trim(),
        style: selectedStyleLabel !== "Auto / Direct" ? selectedStyleLabel : "",
        aspectRatio,
      });
      if (res.enhancedPrompt) {
        setPrompt(res.enhancedPrompt);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not enhance prompt."
      );
    } finally {
      setIsEnhancingPrompt(false);
    }
  };

  const handleGenerate = async () => {
    if (!prompt.trim() || isLoading) return;
    setIsLoading(true);
    setError(null);

    try {
      const result = await generateOrEditImage({
        prompt: prompt.trim(),
        model,
        aspectRatio,
        imageSize: model === "gemini-nano-banana-2.1" ? imageSize : "1K",
        negativePrompt: negativePrompt.trim() || undefined,
        stylePreset: stylePreset || undefined,
        useWebSearch:
          model === "gemini-nano-banana-2.1" ? useWebSearch : false,
        useImageSearch:
          model === "gemini-nano-banana-2.1" ? useImageSearch : false,
        referenceImages: referenceImages.map((r) => ({
          data: r.data,
          mimeType: r.mimeType,
        })),
      });

      if (!result.imageBase64) {
        throw new Error("No image data returned.");
      }

      const finalMime = result.mimeType || "image/png";
      const finalDataUrl = `data:${finalMime};base64,${result.imageBase64}`;
      const newFrame: GeneratedFrame = {
        id: crypto.randomUUID(),
        dataUrl: finalDataUrl,
        mimeType: finalMime,
        caption: result.caption,
        model: result.model,
        resolution: result.resolution || imageSize,
        aspectRatio,
        title: prompt.trim().slice(0, 56),
        sources: result.sources,
        fallbackNotice: result.fallbackNotice,
      };

      setFrames((prev) => [newFrame, ...prev]);
      setActiveFrameId(newFrame.id);

      onSaveAsset({
        id: newFrame.id,
        kind: "image",
        title: newFrame.title,
        prompt: prompt.trim(),
        dataUrl: finalDataUrl,
        mimeType: finalMime,
        model: result.model,
        createdAt: Date.now(),
        meta: `${newFrame.resolution} · ${aspectRatio} · ${result.model}`,
        interactionId: result.interactionId,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Image generation failed.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleDownloadActive = () => {
    if (!activeFrame) return;
    const ext = activeFrame.mimeType.includes("svg")
      ? "svg"
      : activeFrame.mimeType.includes("jpeg")
        ? "jpg"
        : "png";
    downloadDataUrl(
      activeFrame.dataUrl,
      `metis-${activeFrame.resolution.toLowerCase()}-${Date.now().toString().slice(-5)}.${ext}`
    );
  };

  const loadSampleToEditor = async (url: string, title: string) => {
    try {
      const resp = await fetch(url);
      const blob = await resp.blob();
      const file = new File([blob], `${title}.jpg`, {
        type: blob.type || "image/jpeg",
      });
      const base64 = await fileToBase64(file);
      onOpenInEditor(
        `data:${file.type};base64,${base64}`,
        file.type,
        title
      );
    } catch {
      onOpenInEditor(url, "image/jpeg", title);
    }
  };

  const isNanoBanana = model === "gemini-nano-banana-2.1";

  return (
    <div className="h-full overflow-y-auto px-4 sm:px-8 py-6">
      <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-[400px_1fr] gap-6 items-start">
        {/* Left Creation Control Panel */}
        <section className="rounded-xl border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#13161B] p-5 space-y-5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="font-editorial text-xl font-semibold text-neutral-900 dark:text-white">
                4K Image Studio
              </h2>
              <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
                Ultra-detailed generation powered by Nano Banana 2.1
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                activeFrame
                  ? onOpenInEditor(
                      activeFrame.dataUrl,
                      activeFrame.mimeType,
                      activeFrame.title
                    )
                  : onOpenInEditor("", "image/png", "")
              }
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-neutral-200 dark:border-white/10 text-xs font-medium text-neutral-700 dark:text-neutral-200 hover:border-amber-600/50 dark:hover:border-[#E5A93B]/50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-amber-700 dark:text-[#E5A93B]" />
              <span>Pro Editor</span>
            </button>
          </div>

          {/* Prompt + Enhance Prompt Button */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium text-neutral-700 dark:text-neutral-300">
                Visual Direction
              </label>
              <button
                type="button"
                disabled={!prompt.trim() || isEnhancingPrompt}
                onClick={handleEnhancePrompt}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-700 dark:text-[#E5A93B] hover:underline disabled:opacity-40 cursor-pointer"
              >
                {isEnhancingPrompt ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : (
                  <Sparkles className="w-3 h-3" />
                )}
                <span>Enhance Prompt</span>
              </button>
            </div>
            <textarea
              rows={4}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Describe subject, material textures, lighting direction, optical camera lens, and mood..."
              className="w-full rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#0E1116] p-3 text-sm text-neutral-900 dark:text-white placeholder:text-neutral-400 focus:outline-none focus:border-[#E5A93B]"
            />
          </div>

          {/* Style Direction Presets */}
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-neutral-600 dark:text-neutral-400">
              Art Direction & Lens Style
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-2 gap-1.5">
              {STYLE_PRESETS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => setStylePreset(preset.id)}
                  className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium text-left truncate transition-colors cursor-pointer ${
                    stylePreset === preset.id
                      ? "border-amber-600 dark:border-[#E5A93B] bg-amber-600/10 dark:bg-[#E5A93B]/15 text-amber-800 dark:text-[#E5A93B]"
                      : "border-neutral-200 dark:border-white/10 text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white"
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          {/* Model & Aspect Ratio */}
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="space-y-1.5">
              <label className="block font-medium text-neutral-600 dark:text-neutral-400">
                Engine
              </label>
              <select
                value={model}
                onChange={(e) => {
                  const next = e.target.value as
                    | "gemini-nano-banana-2.1"
                    | "gemini-3.1-flash-lite-image";
                  setModel(next);
                  if (
                    next === "gemini-3.1-flash-lite-image" &&
                    ASPECT_RATIOS.find((r) => r.id === aspectRatio)?.extended
                  ) {
                    setAspectRatio("16:9");
                  }
                }}
                className="w-full rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#0E1116] px-2.5 py-2 text-neutral-900 dark:text-white focus:outline-none focus:border-[#E5A93B]"
              >
                <option value="gemini-nano-banana-2.1">
                  Nano Banana 2.1 (4K)
                </option>
                <option value="gemini-3.1-flash-lite-image">
                  Flash Lite Image (Fast)
                </option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="block font-medium text-neutral-600 dark:text-neutral-400">
                Aspect Ratio
              </label>
              <select
                value={aspectRatio}
                onChange={(e) => setAspectRatio(e.target.value)}
                className="w-full rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#0E1116] px-2.5 py-2 text-neutral-900 dark:text-white focus:outline-none focus:border-[#E5A93B]"
              >
                {ASPECT_RATIOS.filter((r) => isNanoBanana || !r.extended).map(
                  (r) => (
                    <option key={r.id} value={r.id}>
                      {r.label}
                    </option>
                  )
                )}
              </select>
            </div>
          </div>

          {/* 1K / 2K / 4K Output Resolution */}
          {isNanoBanana && (
            <div className="space-y-1.5 text-xs">
              <div className="flex items-center justify-between">
                <label className="font-medium text-neutral-600 dark:text-neutral-400">
                  Output Resolution
                </label>
                <span className="font-mono text-[11px] text-neutral-500">
                  {imageSize === "4K"
                    ? "Ultra-HD 4K"
                    : imageSize === "2K"
                      ? "Studio 2K"
                      : "Standard 1K"}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {(["1K", "2K", "4K"] as const).map((res) => (
                  <button
                    key={res}
                    type="button"
                    onClick={() => setImageSize(res)}
                    className={`py-2 rounded-lg border text-xs font-mono transition-colors cursor-pointer ${
                      imageSize === res
                        ? "border-amber-600 dark:border-[#E5A93B] bg-amber-600/10 dark:bg-[#E5A93B]/15 text-amber-800 dark:text-[#E5A93B] font-semibold"
                        : "border-neutral-200 dark:border-white/10 text-neutral-600 dark:text-neutral-400"
                    }`}
                  >
                    {res}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Grounding Toggles (Nano Banana 2.1 exclusive) */}
          {isNanoBanana && (
            <div className="flex flex-col gap-2 text-xs text-neutral-700 dark:text-neutral-300 pt-1">
              <label className="flex items-center justify-between cursor-pointer">
                <span className="inline-flex items-center gap-2">
                  <Globe className="w-3.5 h-3.5 text-neutral-500" />
                  <span>Google Web Search Grounding</span>
                </span>
                <input
                  type="checkbox"
                  checked={useWebSearch}
                  onChange={(e) => setUseWebSearch(e.target.checked)}
                  className="accent-[#E5A93B]"
                />
              </label>
              <label className="flex items-center justify-between cursor-pointer">
                <span className="inline-flex items-center gap-2">
                  <Images className="w-3.5 h-3.5 text-neutral-500" />
                  <span>Google Image Search Context</span>
                </span>
                <input
                  type="checkbox"
                  checked={useImageSearch}
                  onChange={(e) => setUseImageSearch(e.target.checked)}
                  className="accent-[#E5A93B]"
                />
              </label>
            </div>
          )}

          {/* Optional Reference Images (up to 3) */}
          <div className="space-y-1.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-medium text-neutral-600 dark:text-neutral-400">
                Reference Images (Optional · {referenceImages.length}/3)
              </span>
              {referenceImages.length < 3 && (
                <button
                  type="button"
                  onClick={() => refUploadInputRef.current?.click()}
                  className="inline-flex items-center gap-1 text-amber-700 dark:text-[#E5A93B] hover:underline cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                  <span>Add</span>
                </button>
              )}
            </div>
            <input
              ref={refUploadInputRef}
              type="file"
              accept="image/*"
              multiple
              onChange={handleAddReferences}
              className="hidden"
            />
            {referenceImages.length > 0 && (
              <div className="grid grid-cols-3 gap-2">
                {referenceImages.map((ref) => (
                  <div
                    key={ref.id}
                    className="relative aspect-square rounded-lg overflow-hidden border border-neutral-200 dark:border-white/10 bg-neutral-100 dark:bg-black"
                  >
                    <img
                      src={ref.dataUrl}
                      alt={ref.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setReferenceImages((prev) =>
                          prev.filter((item) => item.id !== ref.id)
                        )
                      }
                      aria-label={`Remove ${ref.name}`}
                      className="absolute top-1 right-1 p-0.5 rounded bg-black/75 text-white hover:bg-black cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Negative Prompt */}
          <div className="space-y-1">
            <label className="block text-xs font-medium text-neutral-600 dark:text-neutral-400">
              Avoid / Exclude (Optional)
            </label>
            <input
              type="text"
              value={negativePrompt}
              onChange={(e) => setNegativePrompt(e.target.value)}
              placeholder="e.g. blurry, glare, lens flare, text watermark, distortion"
              className="w-full rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#0E1116] px-3 py-2 text-xs text-neutral-900 dark:text-white placeholder:text-neutral-400 focus:outline-none focus:border-[#E5A93B]"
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
                <span>Rendering {isNanoBanana ? imageSize : "1K"} Visual...</span>
              </>
            ) : (
              <>
                <Wand2 className="w-4 h-4" />
                <span>
                  Generate {isNanoBanana ? imageSize : "Fast"} Image
                </span>
              </>
            )}
          </button>

          <div className="pt-3 border-t border-neutral-200 dark:border-white/10 space-y-2">
            <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
              4K Craft Recipes
            </p>
            <div className="space-y-1.5">
              {IMAGE_PROMPTS.map((recipe) => (
                <button
                  key={recipe}
                  type="button"
                  onClick={() => setPrompt(recipe)}
                  className="w-full text-left px-3 py-2 rounded-lg text-xs text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-white/[0.04] transition-colors line-clamp-2 cursor-pointer"
                >
                  {recipe}
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* Right Light-Table Viewport */}
        <section className="space-y-4">
          <div className="rounded-xl border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#13161B] overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 border-b border-neutral-200 dark:border-white/10">
              <div className="flex items-center gap-2 text-xs text-neutral-500 dark:text-neutral-400 min-w-0">
                <ImageIcon className="w-4 h-4 shrink-0" />
                <span className="font-medium text-neutral-800 dark:text-neutral-200 truncate">
                  {activeFrame ? activeFrame.title : "4K Studio Light-Table"}
                </span>
                {activeFrame && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums whitespace-nowrap">
                      {activeFrame.resolution} · {activeFrame.aspectRatio}
                    </span>
                  </>
                )}
              </div>

              {activeFrame && (
                <div className="flex items-center gap-1.5 flex-wrap">
                  <button
                    type="button"
                    onClick={() =>
                      onOpenInEditor(
                        activeFrame.dataUrl,
                        activeFrame.mimeType,
                        activeFrame.title
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-amber-600/15 text-amber-800 dark:bg-[#E5A93B]/20 dark:text-[#E5A93B] hover:opacity-90 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                    <span>Open in Image Editor</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onSendToAnalyze(
                        activeFrame.dataUrl,
                        activeFrame.mimeType,
                        `${activeFrame.title}.png`
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-white/10 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <ScanSearch className="w-3.5 h-3.5" />
                    <span>Analyze</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadActive}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-neutral-900 dark:bg-white text-white dark:text-neutral-950 hover:opacity-90 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download</span>
                  </button>
                </div>
              )}
            </div>

            <div className="min-h-[440px] sm:min-h-[540px] bg-neutral-100/70 dark:bg-[#0A0C0F] flex items-center justify-center p-6">
              {isLoading ? (
                <div className="text-center space-y-3">
                  <Loader2 className="w-8 h-8 animate-spin text-[#E5A93B] mx-auto" />
                  <p className="text-sm font-medium text-neutral-700 dark:text-neutral-300">
                    Synthesizing high-detail {isNanoBanana ? imageSize : "1K"} visual...
                  </p>
                  <p className="text-xs text-neutral-500">
                    {model} · Aspect {aspectRatio}
                  </p>
                </div>
              ) : activeFrame ? (
                <div className="flex flex-col items-center gap-4 w-full">
                  <img
                    src={activeFrame.dataUrl}
                    alt={activeFrame.title}
                    referrerPolicy="no-referrer"
                    className="max-h-[520px] max-w-full rounded-lg object-contain shadow-xl"
                  />
                  {activeFrame.caption && (
                    <p className="text-xs text-neutral-600 dark:text-neutral-400 max-w-2xl text-center">
                      {activeFrame.caption}
                    </p>
                  )}
                  {activeFrame.fallbackNotice && (
                    <p className="text-[11px] text-amber-800 dark:text-amber-300/90 max-w-2xl text-center">
                      {activeFrame.fallbackNotice}
                    </p>
                  )}
                  {activeFrame.sources && activeFrame.sources.length > 0 && (
                    <div className="flex flex-wrap items-center justify-center gap-3 text-[11px] text-neutral-500">
                      <span>Grounded sources:</span>
                      {activeFrame.sources.map((src) => (
                        <a
                          key={src.uri}
                          href={src.uri}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-amber-700 dark:text-[#E5A93B] hover:underline"
                        >
                          <span className="truncate max-w-[180px]">
                            {src.title}
                          </span>
                          <ExternalLink className="w-3 h-3 shrink-0" />
                        </a>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <div className="max-w-xl w-full space-y-6 text-center">
                  <div className="space-y-1.5">
                    <p className="font-editorial text-xl text-neutral-800 dark:text-neutral-200 text-balance">
                      Generate 4K studio visuals or launch the Pro Image Editor
                    </p>
                    <p className="text-xs text-neutral-500 dark:text-neutral-400">
                      Create high-resolution photography and artwork here, then
                      send any frame straight into the dedicated Image Editor
                      for AI glare removal, reflection removal, 4K upscaling,
                      and color grading.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-left">
                    {CURATED_STUDIO_VISUALS.map((vis) => (
                      <div
                        key={vis.title}
                        className="rounded-lg overflow-hidden border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#14181F] flex flex-col"
                      >
                        <div className="aspect-[4/3] overflow-hidden">
                          <img
                            src={vis.imageUrl}
                            alt={vis.title}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <div className="p-2.5 flex-1 flex flex-col justify-between gap-2">
                          <div>
                            <p className="text-xs font-medium text-neutral-800 dark:text-neutral-200 truncate">
                              {vis.title}
                            </p>
                            <p className="text-[11px] text-neutral-500 truncate">
                              {vis.subtitle}
                            </p>
                          </div>
                          <div className="flex items-center gap-2 text-[11px]">
                            <button
                              type="button"
                              onClick={() => setPrompt(vis.prompt)}
                              className="text-amber-700 dark:text-[#E5A93B] font-medium hover:underline cursor-pointer"
                            >
                              Use Prompt
                            </button>
                            <span className="text-neutral-400" aria-hidden="true">
                              ·
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                loadSampleToEditor(vis.imageUrl, vis.title)
                              }
                              className="text-neutral-600 dark:text-neutral-300 hover:underline cursor-pointer"
                            >
                              Edit Photo
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Session Filmstrip */}
            {frames.length > 1 && (
              <div className="px-5 py-3 border-t border-neutral-200 dark:border-white/10 bg-neutral-50/70 dark:bg-[#0F1217] flex items-center gap-2.5 overflow-x-auto">
                <span className="text-[11px] font-medium text-neutral-500 shrink-0">
                  Session Frames
                </span>
                {frames.map((frame) => (
                  <button
                    key={frame.id}
                    type="button"
                    onClick={() => setActiveFrameId(frame.id)}
                    className={`relative w-16 h-12 rounded-md overflow-hidden border-2 shrink-0 transition-colors cursor-pointer ${
                      frame.id === activeFrame?.id
                        ? "border-amber-600 dark:border-[#E5A93B]"
                        : "border-transparent opacity-70 hover:opacity-100"
                    }`}
                  >
                    <img
                      src={frame.dataUrl}
                      alt={frame.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </button>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
