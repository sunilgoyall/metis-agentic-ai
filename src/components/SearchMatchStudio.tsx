import {
  AlertCircle,
  AudioLines,
  FileText,
  Image as ImageIcon,
  Loader2,
  Network,
  Plus,
  ScanSearch,
  Search,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { useMemo, useRef, useState, type ChangeEvent } from "react";
import {
  fileToBase64,
  formatBytes,
  matchSemanticItems,
  type SemanticItemInput,
  type SemanticMatchResult,
} from "../lib/api";
import {
  CURATED_STUDIO_VISUALS,
  type GeneratedAsset,
  type MemoryItem,
} from "../types/metis";

interface SearchMatchStudioProps {
  memories: MemoryItem[];
  assets: GeneratedAsset[];
  onSendToAnalyze: (dataUrl: string, mimeType: string, name: string) => void;
}

interface IndexedEntry {
  id: string;
  title: string;
  kind: "text" | "image" | "audio";
  subtitle: string;
  text?: string;
  previewUrl?: string;
  mimeType?: string;
  fileData?: string;
  imageUrlToFetch?: string;
  removable?: boolean;
}

const DEFAULT_NOTES: IndexedEntry[] = [
  {
    id: "seed-note-1",
    title: "Brutalist Concrete & Warm Lighting Brief",
    kind: "text",
    subtitle: "Design note · Architecture",
    text: "Monolithic cast-in-place concrete interior carved by a razor-thin warm amber skylight beam, quiet acoustic geometry, shadow contrast, Leica 35mm architectural photography.",
  },
  {
    id: "seed-note-2",
    title: "Chamber Brass & Acoustic String Score",
    kind: "text",
    subtitle: "Audio brief · Composition",
    text: "Slow atmospheric chamber acoustics with resonant low brass swells, plucked metallic strings, spacious hall reverb, contemplative tempo around 78 BPM.",
  },
  {
    id: "seed-note-3",
    title: "Volcanic Coastline Aerial Shot List",
    kind: "text",
    subtitle: "Cinema brief · Location",
    text: "Aerial camera glide above dark coastal basalt cliffs at blue hour while dense sea mist drifts across a distant amber lighthouse beacon.",
  },
  {
    id: "seed-note-4",
    title: "Q3 Renewable Grid Storage Summary",
    kind: "text",
    subtitle: "Research memo · Energy",
    text: "Utility-scale iron-air and sodium-ion battery deployments accelerated across European and Asian grids, lowering evening peak curtailment by 28% year over year.",
  },
];

async function urlToBase64Image(
  url: string
): Promise<{ data: string; mimeType: string }> {
  const res = await fetch(url);
  const blob = await res.blob();
  const mimeType = blob.type || "image/jpeg";
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const str = String(reader.result || "");
      const idx = str.indexOf(",");
      resolve({ data: idx >= 0 ? str.slice(idx + 1) : str, mimeType });
    };
    reader.onerror = () => reject(new Error("Failed to read asset."));
    reader.readAsDataURL(blob);
  });
}

function splitDataUrl(dataUrl: string): { data: string; mimeType: string } | null {
  const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
  if (!match) return null;
  return { mimeType: match[1], data: match[2] };
}

export function SearchMatchStudio({
  memories,
  assets,
  onSendToAnalyze,
}: SearchMatchStudioProps) {
  const [queryMode, setQueryMode] = useState<"text" | "image" | "audio">("text");
  const [queryText, setQueryText] = useState("");
  const [queryFile, setQueryFile] = useState<{
    name: string;
    size: number;
    mimeType: string;
    data: string;
    previewUrl: string;
  } | null>(null);

  const [customEntries, setCustomEntries] = useState<IndexedEntry[]>([]);
  const [newNoteTitle, setNewNoteTitle] = useState("");
  const [newNoteBody, setNewNoteBody] = useState("");
  const [showAddForm, setShowAddForm] = useState(false);

  const [isMatching, setIsMatching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [matchMeta, setMatchMeta] = useState<{
    model: string;
    dimensions: number;
  } | null>(null);
  const [results, setResults] = useState<SemanticMatchResult[] | null>(null);

  const queryFileInputRef = useRef<HTMLInputElement | null>(null);
  const indexFileInputRef = useRef<HTMLInputElement | null>(null);

  const allEntries = useMemo<IndexedEntry[]>(() => {
    const curatedImages: IndexedEntry[] = CURATED_STUDIO_VISUALS.map(
      (vis, idx) => ({
        id: `curated-img-${idx}`,
        title: vis.title,
        kind: "image",
        subtitle: vis.subtitle,
        previewUrl: vis.imageUrl,
        imageUrlToFetch: vis.imageUrl,
      })
    );

    const vaultEntries: IndexedEntry[] = assets
      .filter((a) => a.kind === "image" || a.kind === "audio")
      .slice(0, 10)
      .map((a) => {
        const parsed = splitDataUrl(a.dataUrl);
        return {
          id: `asset-${a.id}`,
          title: a.title,
          kind: a.kind === "audio" ? "audio" : "image",
          subtitle: `Asset Vault · ${a.meta}`,
          previewUrl: a.dataUrl,
          fileData: parsed?.data,
          mimeType: parsed?.mimeType || a.mimeType,
        };
      });

    const memoryEntries: IndexedEntry[] = memories.slice(0, 8).map((m) => ({
      id: `mem-${m.id}`,
      title: `Memory (${m.category})`,
      kind: "text",
      subtitle: `Memory Vault · ${m.source}`,
      text: m.content,
    }));

    return [
      ...customEntries,
      ...vaultEntries,
      ...curatedImages,
      ...memoryEntries,
      ...DEFAULT_NOTES,
    ];
  }, [assets, customEntries, memories]);

  const entryMap = useMemo(() => {
    const map = new Map<string, IndexedEntry>();
    for (const e of allEntries) map.set(e.id, e);
    return map;
  }, [allEntries]);

  const handleQueryFilePick = async (e: ChangeEvent<HTMLInputElement>) => {
    const picked = e.target.files?.[0];
    if (!picked) return;
    try {
      const data = await fileToBase64(picked);
      setQueryFile({
        name: picked.name,
        size: picked.size,
        mimeType:
          picked.type ||
          (queryMode === "audio" ? "audio/mpeg" : "image/png"),
        data,
        previewUrl: URL.createObjectURL(picked),
      });
      setError(null);
    } catch {
      setError("Failed to read query file.");
    }
    e.target.value = "";
  };

  const handleAddIndexFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const picked = e.target.files?.[0];
    if (!picked) return;
    try {
      const data = await fileToBase64(picked);
      const isAudio = picked.type.startsWith("audio/");
      const isImage = picked.type.startsWith("image/");
      if (!isAudio && !isImage) {
        const text = await picked.text();
        setCustomEntries((prev) => [
          {
            id: `custom-${crypto.randomUUID()}`,
            title: picked.name,
            kind: "text",
            subtitle: `Uploaded text · ${formatBytes(picked.size)}`,
            text: text.slice(0, 4000),
            removable: true,
          },
          ...prev,
        ]);
      } else {
        setCustomEntries((prev) => [
          {
            id: `custom-${crypto.randomUUID()}`,
            title: picked.name,
            kind: isAudio ? "audio" : "image",
            subtitle: `Uploaded ${isAudio ? "audio" : "image"} · ${formatBytes(picked.size)}`,
            fileData: data,
            mimeType: picked.type,
            previewUrl: URL.createObjectURL(picked),
            removable: true,
          },
          ...prev,
        ]);
      }
      setResults(null);
    } catch {
      setError("Could not add file to index.");
    }
    e.target.value = "";
  };

  const handleAddTextNote = () => {
    if (!newNoteBody.trim()) return;
    setCustomEntries((prev) => [
      {
        id: `custom-${crypto.randomUUID()}`,
        title: newNoteTitle.trim() || "Custom Note",
        kind: "text",
        subtitle: "Custom index item",
        text: newNoteBody.trim(),
        removable: true,
      },
      ...prev,
    ]);
    setNewNoteTitle("");
    setNewNoteBody("");
    setShowAddForm(false);
    setResults(null);
  };

  const handleRunMatch = async () => {
    if (isMatching) return;
    if (queryMode === "text" && !queryText.trim()) return;
    if (queryMode !== "text" && !queryFile) return;

    setIsMatching(true);
    setError(null);

    try {
      const preparedItems: SemanticItemInput[] = await Promise.all(
        allEntries.slice(0, 24).map(async (entry) => {
          if (entry.imageUrlToFetch && !entry.fileData) {
            const fetched = await urlToBase64Image(entry.imageUrlToFetch);
            return {
              id: entry.id,
              title: entry.title,
              kind: entry.kind,
              fileData: fetched.data,
              mimeType: fetched.mimeType,
            };
          }
          return {
            id: entry.id,
            title: entry.title,
            kind: entry.kind,
            text: entry.text,
            fileData: entry.fileData,
            mimeType: entry.mimeType,
          };
        })
      );

      const response = await matchSemanticItems({
        query:
          queryMode === "text"
            ? { text: queryText.trim() }
            : {
                fileData: queryFile?.data,
                mimeType: queryFile?.mimeType,
                text: queryText.trim() || undefined,
              },
        items: preparedItems,
      });

      setMatchMeta({
        model: response.model,
        dimensions: response.dimensions,
      });
      setResults(response.results);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Semantic matching failed."
      );
    } finally {
      setIsMatching(false);
    }
  };

  return (
    <div className="h-full overflow-y-auto px-4 sm:px-8 py-6">
      <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-[410px_1fr] gap-6 items-start">
        {/* Left Query & Collection Controls */}
        <section className="rounded-xl border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#13161B] p-5 space-y-5">
          <div>
            <h2 className="font-editorial text-xl font-semibold text-neutral-900 dark:text-white">
              Smart Search & Match
            </h2>
            <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
              Cross-modal semantic ranking across text, images & audio with{" "}
              <span className="font-mono">gemini-embedding-2</span>
            </p>
          </div>

          {/* Query Modality Switcher */}
          <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-neutral-100 dark:bg-white/[0.05]">
            {(
              [
                { id: "text", label: "Text", icon: FileText },
                { id: "image", label: "Image", icon: ImageIcon },
                { id: "audio", label: "Audio", icon: AudioLines },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const active = queryMode === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setQueryMode(tab.id);
                    setQueryFile(null);
                  }}
                  className={`py-2 px-2.5 rounded-md text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                    active
                      ? "bg-white dark:bg-[#1D222B] text-neutral-900 dark:text-white shadow-xs"
                      : "text-neutral-600 dark:text-neutral-400"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {queryMode === "text" ? (
            <div className="space-y-2">
              <textarea
                rows={4}
                value={queryText}
                onChange={(e) => setQueryText(e.target.value)}
                placeholder="Describe a visual scene, acoustic mood, concept, or research topic to match across all indexed text, images, and audio..."
                className="w-full rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#0E1116] p-3 text-xs text-neutral-900 dark:text-white focus:outline-none focus:border-[#E5A93B]"
              />
              <div className="flex flex-wrap gap-1.5">
                {[
                  "Warm golden light inside dark concrete architecture",
                  "Misty volcanic coastline at twilight",
                  "Acoustic brass and resonant strings",
                ].map((sample) => (
                  <button
                    key={sample}
                    type="button"
                    onClick={() => setQueryText(sample)}
                    className="text-[11px] px-2.5 py-1 rounded-md border border-neutral-200 dark:border-white/10 text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white hover:border-amber-600/40 dark:hover:border-[#E5A93B]/40 transition-colors cursor-pointer text-left"
                  >
                    {sample}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <input
                ref={queryFileInputRef}
                type="file"
                accept={queryMode === "image" ? "image/*" : "audio/*"}
                onChange={handleQueryFilePick}
                className="hidden"
              />
              {queryFile ? (
                <div className="rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#0D1014] p-3 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium truncate text-neutral-800 dark:text-neutral-200">
                      {queryFile.name}
                    </span>
                    <button
                      type="button"
                      onClick={() => setQueryFile(null)}
                      className="text-neutral-400 hover:text-red-500 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  {queryMode === "image" ? (
                    <img
                      src={queryFile.previewUrl}
                      alt={queryFile.name}
                      className="max-h-40 rounded object-contain mx-auto"
                    />
                  ) : (
                    <audio
                      src={queryFile.previewUrl}
                      controls
                      className="w-full h-9"
                    />
                  )}
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => queryFileInputRef.current?.click()}
                  className="w-full py-7 px-4 rounded-lg border border-dashed border-neutral-300 dark:border-white/15 hover:border-amber-600/60 dark:hover:border-[#E5A93B]/60 flex flex-col items-center gap-2 text-xs text-neutral-600 dark:text-neutral-400 transition-colors cursor-pointer"
                >
                  <Upload className="w-5 h-5" />
                  <span className="font-medium text-neutral-800 dark:text-neutral-200">
                    Upload {queryMode === "image" ? "reference image" : "audio clip"} as query
                  </span>
                </button>
              )}
              <input
                type="text"
                value={queryText}
                onChange={(e) => setQueryText(e.target.value)}
                placeholder="Optional text nuance to combine with media query..."
                className="w-full rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#0E1116] px-3 py-2 text-xs text-neutral-900 dark:text-white focus:outline-none focus:border-[#E5A93B]"
              />
            </div>
          )}

          {error && (
            <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 flex items-start gap-2.5 text-xs text-red-700 dark:text-red-300">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <p>{error}</p>
            </div>
          )}

          <button
            type="button"
            onClick={handleRunMatch}
            disabled={
              isMatching ||
              (queryMode === "text" ? !queryText.trim() : !queryFile)
            }
            className="w-full py-2.5 px-4 rounded-lg bg-[#D97706] dark:bg-[#E5A93B] text-white dark:text-[#101216] text-sm font-semibold hover:opacity-90 disabled:opacity-40 transition-opacity inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            {isMatching ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Computing Embeddings…</span>
              </>
            ) : (
              <>
                <Search className="w-4 h-4" />
                <span>Rank {allEntries.length} Indexed Items</span>
              </>
            )}
          </button>

          {/* Add to Index */}
          <div className="pt-4 border-t border-neutral-200 dark:border-white/10 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-neutral-700 dark:text-neutral-300">
                Indexed Collection ({allEntries.length})
              </span>
              <div className="flex items-center gap-1.5">
                <input
                  ref={indexFileInputRef}
                  type="file"
                  accept="image/*,audio/*,.txt,.md,.json,.csv"
                  onChange={handleAddIndexFile}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => indexFileInputRef.current?.click()}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-neutral-200 dark:border-white/10 text-[11px] font-medium text-neutral-700 dark:text-neutral-300 hover:border-amber-600/40 dark:hover:border-[#E5A93B]/40 cursor-pointer"
                >
                  <Upload className="w-3 h-3" />
                  <span>Add File</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowAddForm((v) => !v)}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-neutral-200 dark:border-white/10 text-[11px] font-medium text-neutral-700 dark:text-neutral-300 hover:border-amber-600/40 dark:hover:border-[#E5A93B]/40 cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                  <span>Add Note</span>
                </button>
              </div>
            </div>

            {showAddForm && (
              <div className="rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#0D1014] p-3 space-y-2">
                <input
                  type="text"
                  value={newNoteTitle}
                  onChange={(e) => setNewNoteTitle(e.target.value)}
                  placeholder="Item title"
                  className="w-full rounded-md border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#13161B] px-2.5 py-1.5 text-xs text-neutral-900 dark:text-white focus:outline-none focus:border-[#E5A93B]"
                />
                <textarea
                  rows={3}
                  value={newNoteBody}
                  onChange={(e) => setNewNoteBody(e.target.value)}
                  placeholder="Paste text passage, product description, or memory..."
                  className="w-full rounded-md border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#13161B] p-2.5 text-xs text-neutral-900 dark:text-white focus:outline-none focus:border-[#E5A93B]"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowAddForm(false)}
                    className="px-2.5 py-1 text-xs text-neutral-500 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleAddTextNote}
                    className="px-3 py-1 rounded-md bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 text-xs font-semibold cursor-pointer"
                  >
                    Save to Index
                  </button>
                </div>
              </div>
            )}

            <div className="max-h-56 overflow-y-auto space-y-1.5 pr-1">
              {allEntries.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg border border-neutral-200/70 dark:border-white/8 bg-neutral-50/80 dark:bg-[#0D1014] text-xs"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    {item.kind === "image" ? (
                      <ImageIcon className="w-3.5 h-3.5 text-amber-700 dark:text-[#E5A93B] shrink-0" />
                    ) : item.kind === "audio" ? (
                      <AudioLines className="w-3.5 h-3.5 text-amber-700 dark:text-[#E5A93B] shrink-0" />
                    ) : (
                      <FileText className="w-3.5 h-3.5 text-neutral-500 shrink-0" />
                    )}
                    <div className="min-w-0">
                      <p className="font-medium truncate text-neutral-800 dark:text-neutral-200">
                        {item.title}
                      </p>
                      <p className="text-[11px] text-neutral-500 truncate">
                        {item.subtitle}
                      </p>
                    </div>
                  </div>
                  {item.removable && (
                    <button
                      type="button"
                      onClick={() =>
                        setCustomEntries((prev) =>
                          prev.filter((c) => c.id !== item.id)
                        )
                      }
                      aria-label={`Remove ${item.title}`}
                      className="p-1 text-neutral-400 hover:text-red-500 cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Right Similarity Results Pane */}
        <section className="rounded-xl border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#13161B] min-h-[560px] flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 border-b border-neutral-200 dark:border-white/10">
            <div className="text-xs text-neutral-500 dark:text-neutral-400">
              <span className="font-medium text-neutral-800 dark:text-neutral-200">
                Ranked Semantic Matches
              </span>
              {matchMeta && (
                <>
                  <span className="mx-1.5" aria-hidden="true">
                    ·
                  </span>
                  <span className="font-mono">
                    {matchMeta.model} · {matchMeta.dimensions}d cosine
                  </span>
                </>
              )}
            </div>
          </div>

          <div className="p-5 flex-1">
            {isMatching ? (
              <div className="py-24 text-center space-y-3">
                <Loader2 className="w-7 h-7 animate-spin text-[#E5A93B] mx-auto" />
                <p className="text-sm font-medium text-neutral-800 dark:text-neutral-200">
                  Embedding query & scoring cosine similarity…
                </p>
                <p className="text-xs text-neutral-500">
                  Projecting text, images, and audio into a shared multimodal vector space
                </p>
              </div>
            ) : results ? (
              <div className="space-y-3">
                {results.map((match, rankIdx) => {
                  const entry = entryMap.get(match.id);
                  return (
                    <div
                      key={match.id}
                      className="rounded-xl border border-neutral-200 dark:border-white/10 bg-neutral-50/70 dark:bg-[#0E1116] p-4 flex flex-col sm:flex-row gap-4 items-start"
                    >
                      {entry?.kind === "image" && entry.previewUrl && (
                        <img
                          src={entry.previewUrl}
                          alt={entry.title}
                          className="w-full sm:w-28 h-24 rounded-lg object-cover shrink-0 border border-neutral-200 dark:border-white/10"
                        />
                      )}

                      <div className="flex-1 min-w-0 space-y-2 w-full">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-[11px] font-semibold text-amber-700 dark:text-[#E5A93B] tabular-nums">
                                #{rankIdx + 1}
                              </span>
                              <h3 className="text-sm font-semibold text-neutral-900 dark:text-white truncate">
                                {match.title}
                              </h3>
                            </div>
                            <p className="text-[11px] text-neutral-500 mt-0.5">
                              {entry?.subtitle || match.kind}
                            </p>
                          </div>

                          <div className="text-right shrink-0">
                            <p className="font-mono text-sm font-semibold text-neutral-900 dark:text-white tabular-nums">
                              {match.percent}%
                            </p>
                            <p className="font-mono text-[10px] text-neutral-500 tabular-nums">
                              cos {match.score.toFixed(4)}
                            </p>
                          </div>
                        </div>

                        {/* Cosine similarity bar */}
                        <div className="h-1.5 w-full rounded-full bg-neutral-200 dark:bg-white/10 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-amber-600 dark:bg-[#E5A93B] transition-all"
                            style={{ width: `${Math.max(4, match.percent)}%` }}
                          />
                        </div>

                        {entry?.text && (
                          <p className="text-xs text-neutral-600 dark:text-neutral-300 line-clamp-3 leading-relaxed">
                            {entry.text}
                          </p>
                        )}

                        {entry?.kind === "audio" && entry.previewUrl && (
                          <audio
                            src={entry.previewUrl}
                            controls
                            className="w-full h-9"
                          />
                        )}

                        {entry?.previewUrl &&
                          (entry.kind === "image" || entry.kind === "audio") && (
                            <div className="pt-1">
                              <button
                                type="button"
                                onClick={() =>
                                  onSendToAnalyze(
                                    entry.previewUrl!,
                                    entry.mimeType ||
                                      (entry.kind === "audio"
                                        ? "audio/mpeg"
                                        : "image/jpeg"),
                                    entry.title
                                  )
                                }
                                className="inline-flex items-center gap-1.5 text-[11px] font-medium text-amber-700 dark:text-[#E5A93B] hover:underline cursor-pointer"
                              >
                                <ScanSearch className="w-3.5 h-3.5" />
                                <span>Inspect in Analyze Studio</span>
                              </button>
                            </div>
                          )}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="py-24 max-w-md mx-auto text-center space-y-2.5">
                <Network className="w-8 h-8 mx-auto text-neutral-400 dark:text-neutral-600" />
                <p className="font-editorial text-xl text-neutral-800 dark:text-neutral-200">
                  Search across text, images & audio
                </p>
                <p className="text-xs text-neutral-500 dark:text-neutral-400 leading-relaxed">
                  Query with a sentence, reference photo, or audio clip. Metis
                  computes shared multimodal embeddings on the server and ranks
                  your studio assets, memories, and notes by cosine similarity.
                </p>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
