import { Check, Loader2, RotateCcw, Server, X } from "lucide-react";
import { useState } from "react";
import {
  getApiBaseUrl,
  getDefaultNativeApiBaseUrl,
  isNativeMobileRuntime,
  setNativeApiBaseUrl,
  testApiHealth,
} from "../lib/api";

/**
 * Shown ONLY inside the installed native Android APK so users can verify or update
 * the deployed Metis backend URL (Vercel / Cloud Run / custom server) at runtime
 * without recompiling the APK.
 */
export function AndroidServerConfigButton() {
  const [open, setOpen] = useState(false);
  const [urlInput, setUrlInput] = useState(() => getApiBaseUrl());
  const [testing, setTesting] = useState(false);
  const [status, setStatus] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  if (!isNativeMobileRuntime()) {
    return null;
  }

  const handleSaveAndTest = async () => {
    setTesting(true);
    setStatus(null);
    try {
      const saved = setNativeApiBaseUrl(urlInput);
      setUrlInput(saved);
      const res = await testApiHealth(saved);
      if (res.ok) {
        setStatus({
          ok: true,
          message: res.configured
            ? `Connected (${res.runtime || "cloud"}) — all Metis AI studios ready.`
            : "Server reachable, but GEMINI_API_KEY is not configured on that deployment yet.",
        });
      } else {
        setStatus({
          ok: false,
          message: res.error || "Could not reach /api/health on that server.",
        });
      }
    } catch (err) {
      setStatus({
        ok: false,
        message: err instanceof Error ? err.message : "Invalid server URL.",
      });
    } finally {
      setTesting(false);
    }
  };

  const handleReset = () => {
    const def = setNativeApiBaseUrl("");
    setUrlInput(def);
    setStatus({
      ok: true,
      message: `Reset to default backend: ${getDefaultNativeApiBaseUrl()}`,
    });
  };

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setUrlInput(getApiBaseUrl());
          setStatus(null);
          setOpen(true);
        }}
        title="Configure Metis Backend Server"
        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#13161B] hover:border-[#1D4ED8]/40 dark:hover:border-cyan-400/40 text-xs font-medium text-neutral-700 dark:text-neutral-200 transition-colors shrink-0 cursor-pointer"
      >
        <Server className="w-3.5 h-3.5 text-[#1D4ED8] dark:text-cyan-400" />
        <span className="hidden sm:inline">Server</span>
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-[#0D1424] border border-slate-200 dark:border-white/12 shadow-xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Server className="w-4 h-4 text-[#1D4ED8] dark:text-cyan-400" />
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Android Backend Server
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close server settings"
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Enter your deployed Metis backend URL (Vercel or Cloud Run). All AI modules —
              Dialogue, Resume Studio, Document Studio, Music Studio, Medical Assistance, and Live
              Voice — route through this endpoint.
            </p>

            <div className="space-y-1.5">
              <label
                htmlFor="metis-android-server-url"
                className="block text-xs font-medium text-slate-700 dark:text-slate-200"
              >
                Metis Backend URL
              </label>
              <input
                id="metis-android-server-url"
                type="url"
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                placeholder="https://your-metis-app.vercel.app"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#11192D] text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/40"
              />
            </div>

            {status && (
              <div
                className={`p-3 rounded-xl text-xs leading-relaxed ${
                  status.ok
                    ? "bg-emerald-50 dark:bg-emerald-500/10 text-emerald-800 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-500/25"
                    : "bg-red-50 dark:bg-red-500/10 text-red-800 dark:text-red-200 border border-red-200 dark:border-red-500/25"
                }`}
              >
                {status.message}
              </div>
            )}

            <div className="flex items-center justify-between gap-2 pt-1">
              <button
                type="button"
                onClick={handleReset}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-white/12 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-white/[0.05] cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Default</span>
              </button>

              <button
                type="button"
                onClick={handleSaveAndTest}
                disabled={testing}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-semibold disabled:opacity-60 cursor-pointer"
              >
                {testing ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Check className="w-3.5 h-3.5" />
                )}
                <span>Save &amp; Test</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
