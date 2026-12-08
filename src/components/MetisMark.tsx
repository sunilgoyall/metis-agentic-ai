interface MetisMarkProps {
  className?: string;
}

export function MetisMark({ className = "w-6 h-6" }: MetisMarkProps) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect
        x="2"
        y="2"
        width="28"
        height="28"
        rx="7"
        className="stroke-current"
        strokeWidth="1.5"
        strokeOpacity="0.24"
      />
      <path
        d="M8.5 22.5V10.5L16 17.5L23.5 10.5V22.5"
        className="stroke-current"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="16" cy="9.5" r="2" fill="#E5A93B" />
    </svg>
  );
}
