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
