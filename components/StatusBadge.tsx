import type { Status } from "@/lib/types";

const STYLES: Record<Status, { label: string; icon: string; cls: string }> = {
  confirmed: {
    label: "Confirmed",
    icon: "✓",
    cls: "bg-forest-soft text-forest ring-forest/20",
  },
  unclear: {
    label: "Unclear",
    icon: "?",
    cls: "bg-highlight text-ochre ring-ochre/20",
  },
  missing: {
    label: "Missing",
    icon: "!",
    cls: "bg-brick-soft text-brick ring-brick/20",
  },
};

export function StatusBadge({ status, count }: { status: Status; count?: number }) {
  const s = STYLES[status];
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${s.cls}`}
    >
      <span aria-hidden="true">{s.icon}</span>
      {s.label}
      {count !== undefined && <span className="tabular-nums">· {count}</span>}
    </span>
  );
}
