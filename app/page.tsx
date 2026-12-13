import Link from "next/link";
import { HeroDemo } from "@/components/landing/HeroDemo";
import { RevealObserver } from "@/components/landing/RevealObserver";
import { ScrollStory } from "@/components/landing/ScrollStory";
import { ComingNext, Features, FinalCta, Principles, Problem } from "@/components/landing/Sections";
import { PageTransition, SiteFooter, SiteHeader } from "@/components/SiteChrome";

const SOURCES = ["Email", "Chat messages", "Call notes", "Google Meet", "Zoom", "Notion"];

export default function Home() {
  return (
    <div className="flex min-h-screen flex-col overflow-x-clip">
      <SiteHeader />
      <RevealObserver />
      <PageTransition>
        <main className="flex-1">
          {/* Hero */}
          <section className="mx-auto grid max-w-7xl items-center gap-10 px-4 pb-16 pt-14 sm:px-6 lg:grid-cols-[1.05fr_1fr] lg:pb-24 lg:pt-20">
            <div className="flex flex-col items-start">
              <span className="animate-rise inline-flex items-center gap-2 rounded-full border border-line bg-sheet px-3 py-1 text-[13px] text-ink-2">
                <span className="relative flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-marigold opacity-60" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-marigold" />
                </span>
                For freelancers and small studios
              </span>
              <h1 className="mt-6 animate-rise font-serif text-[clamp(44px,6.2vw,80px)] leading-[1.0] tracking-[-0.02em] [animation-delay:80ms]">
                Know what you&apos;re agreeing to <em className="hl hl-draw">before</em> you quote.
              </h1>
              <p className="mt-6 max-w-[520px] animate-rise text-lg text-ink-2 [animation-delay:160ms] sm:text-xl">
                Paste a client&apos;s message. See what&apos;s confirmed, unclear and missing, and exactly what to ask.
              </p>
              <div className="mt-8 flex animate-rise flex-wrap gap-3 [animation-delay:240ms]">
                <Link
                  href="/app"
                  className="group inline-flex items-center gap-2 rounded-xl bg-ink px-6 py-3.5 font-medium text-paper transition hover:-translate-y-0.5 hover:shadow-[0_10px_24px_-10px_rgba(31,26,20,0.6)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 focus-visible:ring-offset-paper"
                >
                  Paste a brief
                  <span className="text-marigold transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5">↗</span>
                </Link>
                <Link
                  href="#how"
                  className="inline-flex items-center rounded-xl border border-line-2 bg-sheet px-6 py-3.5 font-medium text-ink transition hover:border-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                >
                  See how it works
                </Link>
              </div>
              <div className="mt-6 flex items-center gap-2 pl-6">
                <svg viewBox="0 0 64 34" className="h-8 w-16 text-brick" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
                  <path className="draw" style={{ animationDelay: "1.1s" }} pathLength={1} d="M60 30C44 30 22 24 8 6" />
                  <path className="draw" style={{ animationDelay: "1.6s" }} pathLength={1} d="M8 6l1 11M8 6l10 4" />
                </svg>
                <p className="animate-fade font-hand text-2xl text-brick [animation-delay:1.3s]">free · no sign-up · nothing stored</p>
              </div>
            </div>
            <HeroDemo />
          </section>

          {/* Where briefs come from */}
          <section className="border-y border-line/80 py-5" aria-label="Where briefs come from">
            <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-center gap-x-8 gap-y-2 px-4 text-sm text-ink-3">
              <span className="font-hand text-xl text-ochre">briefs from</span>
              {SOURCES.map((s) => (
                <span key={s} className="font-medium tracking-wide">
                  {s}
                </span>
              ))}
            </div>
          </section>

          <Problem />
          <ScrollStory />
          <Features />
          <Principles />
          <ComingNext />
          <FinalCta />
        </main>
      </PageTransition>
      <SiteFooter />
    </div>
  );
}
