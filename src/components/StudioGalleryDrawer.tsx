import {
  Download,
  Film,
  Image as ImageIcon,
  Music,
  Trash2,
  X,
} from "lucide-react";
import { useState } from "react";
import { downloadDataUrl, formatTimeAgo } from "../lib/api";
import type { GeneratedAsset } from "../types/metis";

interface StudioGalleryDrawerProps {
  open: boolean;
  assets: GeneratedAsset[];
  onClose: () => void;
  onDelete: (id: string) => void;
  onInspectInAnalyze: (asset: GeneratedAsset) => void;
  onOpenInEditor?: (asset: GeneratedAsset) => void;
}

export function StudioGalleryDrawer({
  open,
  assets,
  onClose,
  onDelete,
  onInspectInAnalyze,
  onOpenInEditor,
}: StudioGalleryDrawerProps) {
  const [filter, setFilter] = useState<"all" | "image" | "video" | "audio">(
    "all"
  );

  if (!open) return null;

  const filtered =
    filter === "all" ? assets : assets.filter((a) => a.kind === filter);

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Metis Asset Vault"
    >
      <div
        className="absolute inset-0"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside className="relative z-10 w-full max-w-lg h-full bg-[#F6F6F4] dark:bg-[#111419] border-l border-neutral-200 dark:border-white/10 flex flex-col">
        <div className="flex items-center justify-between px-6 py-4 border-b border-neutral-200 dark:border-white/10">
          <div>
            <h2 className="font-editorial text-xl font-semibold text-neutral-900 dark:text-white">
              Asset Vault
            </h2>
            <p className="text-xs text-neutral-500 dark:text-neutral-400 tabular-nums mt-0.5">
              {assets.length} saved{" "}
              {assets.length === 1 ? "creation" : "creations"}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Asset Vault"
            className="p-2 rounded-lg text-neutral-500 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-200/60 dark:hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-6 py-3 border-b border-neutral-200 dark:border-white/10">
          <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-neutral-200/70 dark:bg-white/[0.05]">
            {(["all", "image", "video", "audio"] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setFilter(tab)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer capitalize ${
                  filter === tab
                    ? "bg-white dark:bg-[#1D222B] text-neutral-900 dark:text-white shadow-xs"
                    : "text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white"
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {filtered.length === 0 ? (
            <div className="py-16 text-center space-y-2">
              <p className="text-sm font-medium text-neutral-700 dark:text-neutral-300">
                No {filter === "all" ? "generated media" : `${filter} assets`}{" "}
                saved yet
              </p>
              <p className="text-xs text-neutral-500 dark:text-neutral-400 max-w-xs mx-auto">
                Images, videos, speech clips, and music compositions created in
                Metis automatically appear here for replay and export.
              </p>
            </div>
          ) : (
            filtered.map((asset) => {
              const ext =
                asset.kind === "image"
                  ? "png"
                  : asset.kind === "video"
                    ? "mp4"
                    : "wav";
              return (
                <article
                  key={asset.id}
                  className="rounded-xl border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#161A21] overflow-hidden"
                >
                  {asset.kind === "image" && (
                    <div className="aspect-video bg-neutral-100 dark:bg-[#0D1014] overflow-hidden">
                      <img
                        src={asset.dataUrl}
                        alt={asset.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-contain"
                      />
                    </div>
                  )}
                  {asset.kind === "video" && (
                    <div className="aspect-video bg-black">
                      <video
                        src={asset.dataUrl}
                        controls
                        className="w-full h-full"
                      />
                    </div>
                  )}
                  {asset.kind === "audio" && (
                    <div className="p-4 bg-neutral-50 dark:bg-[#0E1116] border-b border-neutral-200 dark:border-white/10">
                      <audio
                        src={asset.dataUrl}
                        controls
                        className="w-full h-10"
                      />
                    </div>
                  )}

                  <div className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 text-xs text-neutral-500 dark:text-neutral-400">
                          {asset.kind === "image" && (
                            <ImageIcon className="w-3.5 h-3.5 shrink-0" />
                          )}
                          {asset.kind === "video" && (
                            <Film className="w-3.5 h-3.5 shrink-0" />
                          )}
                          {asset.kind === "audio" && (
                            <Music className="w-3.5 h-3.5 shrink-0" />
                          )}
                          <span className="truncate">{asset.meta}</span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums shrink-0">
                            {formatTimeAgo(asset.createdAt)}
                          </span>
                        </div>
                        <p className="text-sm font-medium text-neutral-900 dark:text-white line-clamp-2 mt-1">
                          {asset.prompt}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-neutral-200/70 dark:border-white/5">
                      <div className="flex items-center gap-2.5 text-xs">
                        {asset.kind === "image" && onOpenInEditor && (
                          <>
                            <button
                              type="button"
                              onClick={() => onOpenInEditor(asset)}
                              className="font-medium text-amber-700 dark:text-[#E5A93B] hover:underline cursor-pointer"
                            >
                              Edit Photo
                            </button>
                            <span
                              className="text-neutral-300 dark:text-neutral-600"
                              aria-hidden="true"
                            >
                              ·
                            </span>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => onInspectInAnalyze(asset)}
                          className="font-medium text-neutral-600 dark:text-neutral-300 hover:text-amber-700 dark:hover:text-[#E5A93B] hover:underline cursor-pointer"
                        >
                          Send to Analyze
                        </button>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            downloadDataUrl(
                              asset.dataUrl,
                              `metis-${asset.kind}-${asset.id.slice(0, 6)}.${ext}`
                            )
                          }
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-white/10 transition-colors cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>Save</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onDelete(asset.id)}
                          aria-label="Delete asset"
                          className="p-1.5 rounded-lg text-neutral-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-500/10 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })
          )}
        </div>
      </aside>
    </div>
  );
}
