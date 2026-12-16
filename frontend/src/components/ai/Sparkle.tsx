/** The small mark used for AI assist panels. */
export function Sparkle({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 16 16"
      aria-hidden
      className={className}
      fill="currentColor"
    >
      <path d="M8 0.8 9.4 5.6 14.2 7 9.4 8.4 8 13.2 6.6 8.4 1.8 7 6.6 5.6Z" />
      <path d="M13 10.6l.6 1.8 1.8.6-1.8.6-.6 1.8-.6-1.8-1.8-.6 1.8-.6Z" />
    </svg>
  );
}
