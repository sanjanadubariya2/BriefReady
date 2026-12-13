import Link from "next/link";
import { Suspense, ViewTransition } from "react";
import { AccountMenu } from "./AccountMenu";
import { ProjectsLink } from "./ProjectsLink";

export const PRIVACY_NOTE =
  "Guest briefs are never stored. If you sign in and save a project, it is kept in your account until you delete it.";

export function Logo({ size = "md" }: { size?: "sm" | "md" }) {
  const box = size === "sm" ? "h-6 w-6 rounded-md" : "h-8 w-8 rounded-lg";
  return (
    <span className="flex items-center gap-2">
      <span className={`flex ${box} items-center justify-center bg-marigold shadow-[inset_0_-2px_0_rgba(31,26,20,0.15)]`}>
        <svg viewBox="0 0 16 16" className="h-[55%] w-[55%]" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
          <path d="M3 8.5l3 3 7-7" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
      <span className={`font-serif ${size === "sm" ? "text-lg" : "text-[22px]"} leading-none tracking-tight text-ink`}>BriefReady</span>
    </span>
  );
}

const navLink =
  "rounded-lg px-2.5 py-2 text-[15px] text-ink-2 transition-colors hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500";

/** Shared header on every page. It keeps its place during route transitions. (`tagline` is accepted for older callers.) */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function SiteHeader(_props: { tagline?: boolean } = {}) {
  return (
    <header
      style={{ viewTransitionName: "site-header" }}
      className="sticky top-0 z-30 border-b border-line/70 bg-paper/85 backdrop-blur-md"
    >
      <div className="mx-auto flex max-w-7xl items-center gap-3 px-4 py-3 sm:px-6">
        <Link href="/" aria-label="BriefReady home" className="rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500">
          <Logo />
        </Link>
        <nav aria-label="Main" className="ml-4 hidden items-center gap-1 md:flex">
          <Link href="/#how" className={navLink}>
            How it works
          </Link>
          <Link href="/#features" className={navLink}>
            Features
          </Link>
          <Link href="/app/call" className={navLink}>
            Call assistant
          </Link>
          <ProjectsLink className={navLink} />
        </nav>
        <div className="ml-auto flex items-center gap-2.5">
          <Link
            href="/app"
            className="group inline-flex items-center gap-2 rounded-xl bg-ink px-3.5 py-2 text-sm font-medium text-paper transition hover:-translate-y-px hover:shadow-[0_6px_16px_-6px_rgba(31,26,20,0.5)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 focus-visible:ring-offset-paper"
          >
            New brief
            <span aria-hidden="true" className="text-marigold transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5">
              ↗
            </span>
          </Link>
          {/* AccountMenu reads the URL (usePathname), so it streams in behind a boundary. */}
          <Suspense fallback={<div className="h-9 w-9 shrink-0" aria-hidden="true" />}>
            <AccountMenu />
          </Suspense>
        </div>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="border-t border-line">
      <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-8 text-sm text-ink-3 sm:px-6 md:flex-row md:items-center md:justify-between">
        <div className="flex items-center gap-3">
          <Logo size="sm" />
          <span className="hidden text-line-2 sm:inline">·</span>
          <span>Built by Team BitCrew</span>
        </div>
        <p className="max-w-md text-xs leading-relaxed">{PRIVACY_NOTE} AI only suggests; you decide what reaches the client.</p>
        <nav aria-label="Footer" className="flex gap-4">
          <Link href="/#how" className="hover:text-ink">
            How it works
          </Link>
          <Link href="/privacy" className="hover:text-ink">
            Privacy
          </Link>
          <Link href="/app" className="hover:text-ink">
            Open app
          </Link>
        </nav>
      </div>
    </footer>
  );
}

/** Page content fades and rises in on navigation; wrap each page's main content. */
export function PageTransition({ children }: { children: React.ReactNode }) {
  return (
    <ViewTransition enter="page" exit="page" default="none">
      {children}
    </ViewTransition>
  );
}
