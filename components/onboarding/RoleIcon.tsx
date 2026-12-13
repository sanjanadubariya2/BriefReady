import type { RoleKey } from "@/lib/work-profile";

// One simple line icon per persona (24x24, currentColor).
const PATHS: Record<RoleKey, React.ReactNode> = {
  developer: <path d="M8 8l-4 4 4 4M16 8l4 4-4 4M13.5 5l-3 14" />,
  product_designer: (
    <>
      <rect x="6.5" y="3" width="11" height="18" rx="2.5" />
      <path d="M9.5 7.5h5M9.5 11h5M9.5 14.5h3" />
    </>
  ),
  brand_designer: (
    <>
      <path d="M4 20l4.5-1 10-10a2.1 2.1 0 0 0-3-3l-10 10L4 20z" />
      <path d="M13.5 7.5l3 3" />
    </>
  ),
  writer: <path d="M5 6h14M5 10h14M5 14h9M5 18h6" />,
  video: (
    <>
      <rect x="3" y="6" width="13" height="12" rx="2" />
      <path d="M16 10.5l5-3v9l-5-3" />
    </>
  ),
  automation: (
    <>
      <circle cx="6" cy="6" r="2.5" />
      <circle cx="18" cy="18" r="2.5" />
      <path d="M8.5 6H14a3 3 0 0 1 3 3v6.5M6 8.5V15a3 3 0 0 0 3 3h6.5" />
    </>
  ),
  marketing: <path d="M4 10v4l3 .5L9 20h2l-1-5.2L19 18V6L7 9.5 4 10zM19 10h2" />,
  internal: (
    <>
      <rect x="4" y="4" width="16" height="16" rx="2.5" />
      <path d="M4 10h16M10 10v10" />
    </>
  ),
  events: (
    <>
      <rect x="4" y="5.5" width="16" height="14.5" rx="2" />
      <path d="M4 10h16M8.5 3.5v4M15.5 3.5v4M12 13.5l1 2 2 .3-1.5 1.4.4 2-1.9-1-1.9 1 .4-2-1.5-1.4 2-.3z" />
    </>
  ),
  consultant: (
    <>
      <path d="M5 18.5V17a4 4 0 0 1 4-4h0a4 4 0 0 1 4 4v1.5" />
      <circle cx="9" cy="8" r="3" />
      <path d="M15 6.5h5v4h-2.5L15 12.5z" />
    </>
  ),
};

export function RoleIcon({ role, className = "" }: { role: RoleKey; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {PATHS[role]}
    </svg>
  );
}
