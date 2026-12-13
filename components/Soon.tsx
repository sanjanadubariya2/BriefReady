/** "Coming soon" tag for features that are designed but not connected yet. */
export function Soon({ className = "" }: { className?: string }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-line-2 bg-paper px-2.5 py-0.5 text-[11px] font-medium text-ink-2 ${className}`}
    >
      <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-marigold" aria-hidden="true" />
      Coming soon
    </span>
  );
}
