import { Capacitor } from "@capacitor/core";
import { Check, Download, Smartphone } from "lucide-react";
import { useEffect, useState } from "react";
import { formatBytes } from "../lib/api";

const APK_DOWNLOAD_PATH = "/downloads/metis-android.apk";
const APK_FILENAME = "Metis-v2.1.apk";

export function DownloadApkSection() {
  const [apkSize, setApkSize] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    if (Capacitor.isNativePlatform()) return;
    let cancelled = false;

    fetch(APK_DOWNLOAD_PATH, { method: "HEAD" })
      .then((res) => {
        if (!res.ok || cancelled) return;
        const lengthHeader = res.headers.get("content-length");
        const bytes = lengthHeader ? Number(lengthHeader) : 0;
        if (bytes > 0) {
          setApkSize(formatBytes(bytes));
        }
      })
      .catch(() => {
        // Ignore size probe errors
      });

    return () => {
      cancelled = true;
    };
  }, []);

  // Hide inside the installed native Android APK
  if (Capacitor.isNativePlatform()) {
    return null;
  }

  const handleDownloadClick = () => {
    setDownloading(true);
    window.setTimeout(() => setDownloading(false), 2600);
  };

  return (
    <section
      aria-label="Download Android APK"
      className="shrink-0 px-3 py-3 border-t border-neutral-200/80 dark:border-white/8"
    >
      <p className="px-2 pb-2 text-[11px] font-medium text-neutral-500 dark:text-neutral-500">
        Download APK
      </p>

      <div className="rounded-xl border border-neutral-200/90 dark:border-white/10 bg-white dark:bg-[#141820] p-3 space-y-2.5">
        <div className="flex items-start gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-amber-500/12 dark:bg-[#E5A93B]/15 border border-amber-600/20 dark:border-[#E5A93B]/25 flex items-center justify-center shrink-0">
            <Smartphone className="w-4 h-4 text-amber-700 dark:text-[#E5A93B]" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-neutral-900 dark:text-white leading-tight">
              Metis for Android
            </p>
            <p className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5 tabular-nums">
              v2.1 • Android 7.0+{apkSize ? ` • ${apkSize}` : ""}
            </p>
          </div>
        </div>

        <a
          href={APK_DOWNLOAD_PATH}
          download={APK_FILENAME}
          onClick={handleDownloadClick}
          className="w-full py-2 px-3 rounded-lg bg-neutral-900 dark:bg-[#E5A93B] hover:bg-neutral-800 dark:hover:bg-[#edb852] text-white dark:text-[#0B0D10] text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
        >
          {downloading ? (
            <>
              <Check className="w-3.5 h-3.5 shrink-0" />
              <span>Downloading APK…</span>
            </>
          ) : (
            <>
              <Download className="w-3.5 h-3.5 shrink-0" />
              <span>Download Android APK</span>
            </>
          )}
        </a>
      </div>
    </section>
  );
}
