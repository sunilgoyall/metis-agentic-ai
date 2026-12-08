import { AlertTriangle, PhoneCall } from "lucide-react";
import { Component, type ErrorInfo, type ReactNode } from "react";
import type { UrgencyLevel } from "../../types/medical";

export function MedicalCrossPulseIcon({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6V3z" strokeOpacity="0.35" />
      <path d="M9 3h6v4" />
      <path d="M15 17v4H9v-4" />
      <path d="M3 12h4.2l1.8-3.6 2.6 7.2 2.1-4.8L15 12h6" />
    </svg>
  );
}

export function EmergencyEscalationBanner({
  guidance,
  compact = false,
}: {
  guidance?: string;
  compact?: boolean;
}) {
  return (
    <div
      role="alert"
      className={`rounded-xl border border-red-300 dark:border-red-500/40 bg-red-50 dark:bg-red-950/40 ${
        compact ? "p-3.5" : "p-4 sm:p-5"
      } space-y-2`}
    >
      <div className="flex items-start gap-3">
        <AlertTriangle className="w-5 h-5 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
        <div className="space-y-1.5 min-w-0 flex-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-sm font-semibold text-red-900 dark:text-red-200">
              Immediate Emergency Attention Recommended
            </h4>
            <a
              href="tel:112"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
            >
              <PhoneCall className="w-3.5 h-3.5" />
              <span>Call 112 (India Emergency)</span>
            </a>
          </div>
          <p className="text-xs leading-relaxed text-red-800 dark:text-red-200/90">
            {guidance?.trim() ||
              "Some reported symptoms or findings may indicate a medical emergency. Do not wait or delay care. Call 112 (India) or your local emergency number, or proceed to the nearest emergency hospital immediately."}
          </p>
        </div>
      </div>
    </div>
  );
}

export function UrgencyTextIndicator({ level }: { level: UrgencyLevel }) {
  const map: Record<
    UrgencyLevel,
    { label: string; colorClass: string }
  > = {
    routine: {
      label: "Routine · Monitor & discuss at regular visit",
      colorClass: "text-emerald-700 dark:text-emerald-400",
    },
    soon: {
      label: "Prompt Review · Schedule medical evaluation soon",
      colorClass: "text-blue-700 dark:text-cyan-400",
    },
    urgent: {
      label: "Urgent · Seek same-day clinical evaluation",
      colorClass: "text-amber-700 dark:text-amber-400",
    },
    emergency: {
      label: "Emergency · Seek immediate emergency care (Call 112)",
      colorClass: "text-red-700 dark:text-red-400",
    },
  };
  const info = map[level] || map.routine;
  return (
    <span className={`text-xs font-semibold ${info.colorClass}`}>
      {info.label}
    </span>
  );
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class MedicalErrorBoundary extends Component<
  { children: ReactNode; onReset?: () => void },
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { hasError: false, errorMessage: "" };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error.message || "Unexpected error in Medical Assistance.",
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("Metis Health ErrorBoundary caught:", error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="p-6 max-w-xl mx-auto my-8 rounded-xl border border-red-200 dark:border-red-500/30 bg-white dark:bg-[#111827] space-y-3">
          <div className="flex items-center gap-2 text-red-700 dark:text-red-400">
            <AlertTriangle className="w-5 h-5" />
            <h3 className="text-base font-semibold">
              Medical Assistance encountered a data or access error
            </h3>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed break-words">
            {this.state.errorMessage}
          </p>
          <button
            type="button"
            onClick={() => {
              this.setState({ hasError: false, errorMessage: "" });
              this.props.onReset?.();
            }}
            className="px-4 py-2 rounded-lg bg-[#1D4ED8] text-white text-xs font-semibold hover:bg-blue-700 transition-colors cursor-pointer"
          >
            Reload Medical Workspace
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
