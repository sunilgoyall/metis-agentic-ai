export function ResumeSparkleIcon({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M14 2H7a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V9z" />
      <path d="M14 2v7h5" />
      <circle cx="10" cy="11.5" r="1.5" />
      <path d="M8.5 16h7" />
      <path d="M8.5 18.5h4.5" />
      <path
        d="M19.2 2.4l.55 1.45 1.45.55-1.45.55-.55 1.45-.55-1.45-1.45-.55 1.45-.55.55-1.45z"
        fill="currentColor"
        stroke="none"
      />
    </svg>
  );
}
