/** Shared empty / loading / error states. */

export function LoadingNote({ label }: { label: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex items-center gap-3 py-8 text-ink-2"
    >
      <span
        aria-hidden
        className="inline-block h-3 w-3 animate-pulse rounded-full bg-accent"
      />
      {label}
    </div>
  );
}

export function ErrorNote({
  title,
  message,
  action,
}: {
  title: string;
  message: string;
  action?: React.ReactNode;
}) {
  return (
    <div role="alert" className="border-l-4 border-bad bg-bad-wash px-4 py-3">
      <p className="font-semibold text-bad">{title}</p>
      <p className="mt-1 text-sm text-ink">{message}</p>
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

export function EmptyNote({
  title,
  children,
}: {
  title: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="border border-dashed border-rule px-4 py-6 text-center">
      <p className="font-semibold text-ink-2">{title}</p>
      {children && <div className="mt-1 text-sm text-ink-3">{children}</div>}
    </div>
  );
}

/** Grey placeholder blocks in the shape of what is loading; hidden from screen readers. */
function Bar({ className }: { className: string }) {
  return (
    <div className={`animate-pulse rounded-[2px] bg-paper-3 ${className}`} />
  );
}

export function ReviewSkeleton() {
  return (
    <div aria-hidden data-testid="review-skeleton" className="space-y-3">
      <div className="flex gap-2">
        {["w-28", "w-24", "w-20", "w-24"].map((w, i) => (
          <Bar key={i} className={`h-8 ${w}`} />
        ))}
      </div>
      <div className="border-t border-rule">
        {Array.from({ length: 8 }, (_, i) => (
          <div
            key={i}
            className="grid grid-cols-[3rem_minmax(0,1fr)_5rem_10rem] gap-4 border-b border-rule py-3"
          >
            <Bar className="h-4" />
            <Bar className={i % 3 ? "h-4 w-3/4" : "h-4 w-1/2"} />
            <Bar className="h-4" />
            <Bar className="h-4" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function ResultsSkeleton() {
  return (
    <div aria-hidden data-testid="results-skeleton" className="space-y-8">
      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="space-y-2">
            <Bar className="h-3 w-24" />
            <Bar className="h-9 w-32" />
            <Bar className="h-2 w-full" />
          </div>
        ))}
      </div>
      <Bar className="h-72 w-full" />
      <Bar className="h-48 w-full" />
    </div>
  );
}
