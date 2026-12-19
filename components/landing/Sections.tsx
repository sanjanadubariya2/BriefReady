import Link from "next/link";
import type { ReactNode } from "react";
import { Blobs } from "./Blobs";

/* ---------- small shared bits ---------- */

const New = () => (
  <span className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-marigold px-2.5 py-1 text-xs font-semibold text-ink">
    <span className="h-1.5 w-1.5 rounded-full bg-ink" aria-hidden="true" />
    New
  </span>
);

export function Eyebrow({ children }: { children: ReactNode }) {
  return <p className="text-[13px] font-medium uppercase tracking-[0.14em] text-ink-3">{children}</p>;
}

function Card({ className = "", delay = 0, children }: { className?: string; delay?: number; children: ReactNode }) {
  return (
    <div
      className={`reveal group relative overflow-hidden rounded-[28px] border border-line bg-sheet p-6 transition-shadow duration-300 hover:shadow-[0_24px_50px_-30px_rgba(31,26,20,0.4)] sm:p-7 ${className}`}
      style={{ ["--delay" as string]: `${delay}ms` }}
    >
      {children}
    </div>
  );
}

function CardText({ title, children }: { title: ReactNode; children: ReactNode }) {
  return (
    <div className="relative z-10">
      <h3 className="font-serif text-[26px] leading-tight tracking-tight">{title}</h3>
      <p className="mt-1.5 max-w-sm text-[15px] text-ink-2">{children}</p>
    </div>
  );
}

/* ---------- Problem ---------- */

function Squiggle({ delay }: { delay: number }) {
  return (
    <svg className="absolute -bottom-1.5 left-0 h-3 w-full text-brick" viewBox="0 0 100 12" preserveAspectRatio="none" fill="none" aria-hidden="true">
      <path
        className="draw"
        style={{ animationDelay: `${delay}ms` }}
        pathLength={1}
        d="M1 7 Q 7 1, 13 7 T 25 7 T 37 7 T 49 7 T 61 7 T 73 7 T 85 7 T 99 7"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

const Vague = ({ children, delay }: { children: ReactNode; delay: number }) => (
  <span className="relative inline-block">
    {children}
    <Squiggle delay={delay} />
  </span>
);

export function Problem() {
  const costs = [
    { t: "Unpaid rework", d: "“Online orders” meant payments all along." },
    { t: "Scope arguments", d: "Nobody wrote down what was included." },
    { t: "Missed dates", d: "“ASAP” was really a festival launch." },
  ];
  return (
    <section className="mx-auto max-w-7xl px-4 py-24 sm:px-6 sm:py-32">
      <div className="grid items-center gap-14 lg:grid-cols-[1.1fr_1fr]">
        <div className="reveal">
          <Eyebrow>The problem</Eyebrow>
          <h2 className="mt-3 font-serif text-[clamp(36px,4.6vw,58px)] leading-[1.05] tracking-tight">
            Vague words get <em className="hl">expensive</em>.
          </h2>
          <div className="mt-10 max-w-lg rounded-[26px] rounded-bl-md bg-chat p-6 font-serif text-[clamp(20px,2.2vw,26px)] leading-relaxed shadow-[0_24px_50px_-30px_rgba(31,26,20,0.45)]">
            Need a <Vague delay={300}>modern</Vague> website. Online orders <Vague delay={700}>maybe</Vague>. Need it{" "}
            <Vague delay={1100}>ASAP</Vague>.
          </div>
        </div>
        <ul className="flex flex-col gap-4">
          {costs.map((c, i) => (
            <li
              key={c.t}
              className="reveal flex items-center gap-4 rounded-2xl border border-line bg-sheet p-5"
              style={{ ["--delay" as string]: `${200 + i * 160}ms` }}
            >
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-brick-soft font-serif text-xl text-brick">
                {i + 1}
              </span>
              <div>
                <p className="font-medium">{c.t}</p>
                <p className="text-sm text-ink-3">{c.d}</p>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/* ---------- Features (bento) ---------- */

export function Features() {
  return (
    <section id="features" className="mx-auto max-w-7xl scroll-mt-20 px-4 py-24 sm:px-6 sm:py-32">
      <div className="reveal max-w-2xl">
        <Eyebrow>Features</Eyebrow>
        <h2 className="mt-3 font-serif text-[clamp(36px,4.6vw,58px)] leading-[1.05] tracking-tight">
          Everything a brief needs. <em className="italic text-ink-3">Nothing</em> it doesn&apos;t.
        </h2>
      </div>

      <div className="mt-12 grid gap-4 lg:grid-cols-6">
        {/* Project timeline */}
        <Card className="lg:col-span-4">
          <CardText title="Every client, one project.">Messages, replies, calls and notes in one timeline.</CardText>
          <div className="relative mx-2 mt-10 mb-4 h-16" aria-hidden="true">
            <div className="absolute left-0 right-0 top-3 h-0.5 rounded bg-line" />
            <div className="absolute top-1 h-5 w-5 -translate-x-1/2 animate-[travel_7s_ease-in-out_infinite] rounded-full bg-marigold shadow-[0_0_0_6px_rgba(242,178,48,0.25)]" />
            {["Message", "Reply", "Call", "Quote"].map((t, i) => (
              <div key={t} className="absolute top-0 flex -translate-x-1/2 flex-col items-center gap-2" style={{ left: `${(i / 3) * 100}%` }}>
                <span className="h-7 w-7 rounded-full border-2 border-ink bg-sheet" />
                <span className="text-xs font-medium text-ink-2">{t}</span>
              </div>
            ))}
          </div>
        </Card>

        {/* Meter */}
        <Card className="lg:col-span-2" delay={120}>
          <CardText title="Know when to quote.">Six decisions. One meter.</CardText>
          <div className="mt-6 flex justify-center" aria-hidden="true">
            <div className="relative h-36 w-36">
              <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90">
                <circle cx="50" cy="50" r="42" fill="none" stroke="#ebe5d7" strokeWidth="9" />
                <circle
                  cx="50"
                  cy="50"
                  r="42"
                  fill="none"
                  stroke="#2f6b55"
                  strokeWidth="9"
                  strokeLinecap="round"
                  pathLength={1}
                  strokeDasharray="1"
                  className="animate-[ring_5s_ease-in-out_infinite]"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="font-serif text-3xl">6/6</span>
                <span className="text-[11px] font-medium uppercase tracking-wider text-forest">Ready</span>
              </div>
            </div>
          </div>
        </Card>

        {/* Replies */}
        <Card className="lg:col-span-2" delay={60}>
          <CardText title="Replies, sorted.">Confirm, clarify, ask. In that order.</CardText>
          <div className="mt-6 flex flex-col items-end gap-2" aria-hidden="true">
            {[
              ["bg-forest-soft text-forest", "✓ Got it: 4–5 pages"],
              ["bg-highlight text-ochre", "? Payments, or order requests?"],
              ["bg-brick-soft text-brick", "! When do you need it live?"],
            ].map(([c, t], i) => (
              <span
                key={t}
                className={`rounded-2xl rounded-br-md px-3 py-2 text-sm font-medium ${c} animate-[stack_6s_ease-in-out_infinite]`}
                style={{ animationDelay: `${i * 350}ms` }}
              >
                {t}
              </span>
            ))}
          </div>
        </Card>

        {/* Scope sheet */}
        <Card className="lg:col-span-4" delay={180}>
          <div className="grid items-center gap-6 sm:grid-cols-[1fr_auto]">
            <CardText title="A scope sheet you can stand behind.">
              What&apos;s agreed, with the client&apos;s words. And what isn&apos;t, yet. PDF or Markdown.
            </CardText>
            <div className="relative mx-auto h-44 w-36 rotate-2 rounded-lg border border-line bg-white p-3 shadow-[0_18px_40px_-24px_rgba(31,26,20,0.5)] transition-transform duration-500 group-hover:rotate-0" aria-hidden="true">
              <div className="h-2 w-2/3 rounded bg-ink" />
              <div className="mt-3 space-y-1.5">
                {[100, 85, 92, 70, 88, 60].map((w, i) => (
                  <div key={i} className="h-1.5 rounded bg-panel" style={{ width: `${w}%` }} />
                ))}
              </div>
              <span className="absolute bottom-4 left-1/2 -ml-14 w-28 animate-[thump_5s_ease-out_infinite] rounded border-2 border-brick py-1 text-center text-[9px] font-bold uppercase leading-tight tracking-wide text-brick">
                Not included until confirmed
              </span>
            </div>
          </div>
        </Card>
      </div>
    </section>
  );
}

/* ---------- Where your work happens: calls, email and Notion, team ---------- */

export function ComingNext() {
  return (
    <section className="mx-auto max-w-7xl px-4 pb-8 pt-20 sm:px-6 sm:pt-28">
      <div className="reveal flex flex-wrap items-end justify-between gap-4">
        <div>
          <Eyebrow>New</Eyebrow>
          <h2 className="mt-3 font-serif text-[clamp(32px,3.8vw,48px)] leading-[1.05] tracking-tight">
            Where your work <em className="hl">already</em> happens.
          </h2>
        </div>
      </div>

      <div className="mt-10 grid gap-4 md:grid-cols-3">
        {/* Live in Google Meet and Zoom */}
        <Card>
          <div className="flex items-start justify-between gap-3">
            <h3 className="font-serif text-2xl leading-tight">Live in Google Meet and Zoom</h3>
            <New />
          </div>
          <p className="mt-1.5 text-[15px] text-ink-2">Follows the call in your browser, suggests the next question and writes the notes into the project.</p>
          <div className="mt-5 flex gap-2" aria-hidden="true">
            {["Google Meet", "Zoom"].map((m) => (
              <span key={m} className="rounded-full border border-line-2 bg-white px-2.5 py-0.5 text-xs text-ink-2">
                {m}
              </span>
            ))}
          </div>
          <div className="mt-4 flex h-12 items-center justify-center gap-1" aria-hidden="true">
            {Array.from({ length: 18 }, (_, i) => (
              <span
                key={i}
                className="w-1.5 origin-center animate-wave rounded-full bg-ink"
                style={{ height: `${30 + ((i * 37) % 70)}%`, animationDelay: `${(i % 6) * 0.12}s` }}
              />
            ))}
          </div>
          <p className="mt-4 rounded-xl bg-highlight px-3 py-2 text-sm text-amber-900">Ask next: “What budget range works?”</p>
          <Link href="/app/call" className="mt-4 inline-block text-sm font-medium text-forest underline-offset-4 hover:underline">
            Try it →
          </Link>
        </Card>

        {/* Email and Notion */}
        <Card delay={120}>
          <div className="flex items-start justify-between gap-3">
            <h3 className="font-serif text-2xl leading-tight">Email and Notion, connected</h3>
            <New />
          </div>
          <p className="mt-1.5 text-[15px] text-ink-2">Forward client emails to your private address: they land in the right project. Send any project to Notion.</p>
          <div className="relative mt-6 h-24" aria-hidden="true">
            <svg viewBox="0 0 240 96" className="absolute inset-0 h-full w-full" fill="none">
              <path d="M30 48 L 210 48" stroke="#cbc2b0" strokeDasharray="4 5" />
            </svg>
            {[
              ["M30 48 L 120 48", "0s"],
              ["M120 48 L 210 48", "1.2s"],
            ].map(([d, delay]) => (
              <span
                key={d}
                className="absolute left-0 top-0 h-2.5 w-2.5 rounded-full bg-marigold"
                style={{ offsetPath: `path('${d}')`, animation: `flow 2.4s ease-in-out ${delay} infinite` }}
              />
            ))}
            <span className="absolute left-[2%] top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-xl bg-panel">
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="#1f1a14" strokeWidth="1.8">
                <rect x="3.5" y="5.5" width="17" height="13" rx="2" />
                <path d="M4 7l8 6 8-6" />
              </svg>
            </span>
            <span className="absolute left-1/2 top-1/2 flex h-11 w-11 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-xl bg-marigold">
              <svg viewBox="0 0 16 16" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.2">
                <path d="M3 8.5l3 3 7-7" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </span>
            <span className="absolute right-[2%] top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-xl border border-ink bg-white font-serif text-lg font-semibold">
              N
            </span>
          </div>
          <div className="mt-2 flex justify-between text-[11px] text-ink-3" aria-hidden="true">
            <span>Email in</span>
            <span>Notes out</span>
          </div>
        </Card>

        {/* Team */}
        <Card delay={240}>
          <div className="flex items-start justify-between gap-3">
            <h3 className="font-serif text-2xl leading-tight">Bring your team in</h3>
            <New />
          </div>
          <p className="mt-1.5 text-[15px] text-ink-2">Invite teammates by email. They see the brief and every note from the first message on.</p>
          <div className="mt-5 flex items-center" aria-hidden="true">
            {[
              ["SD", "bg-ink text-paper"],
              ["AK", "bg-marigold text-ink"],
              ["RM", "bg-forest text-paper"],
            ].map(([n, cls], i) => (
              <span
                key={n}
                className={`flex h-8 w-8 items-center justify-center rounded-full border-2 border-sheet text-[10px] font-semibold ${cls} ${i ? "-ml-1.5" : ""}`}
              >
                {n}
              </span>
            ))}
            <span className="-ml-1.5 flex h-8 w-8 items-center justify-center rounded-full border-2 border-dashed border-line-2 bg-sheet text-sm text-ink-3">+</span>
          </div>
          <ol className="mt-4 space-y-1.5 border-l border-line-2 pl-3 text-sm" aria-hidden="true">
            {[
              ["First message", "4–5 pages, ASAP"],
              ["Call notes", "Budget around ₹30k"],
              ["Client reply", "Launch on 20 Jan"],
            ].map(([t, d], i) => (
              <li key={t} className="relative animate-rise" style={{ animationDelay: `${i * 160}ms` }}>
                <span className="absolute -left-[17px] top-1.5 h-2 w-2 rounded-full bg-marigold" />
                <span className="font-medium">{t}</span> <span className="text-ink-3">· {d}</span>
              </li>
            ))}
          </ol>
        </Card>
      </div>
    </section>
  );
}

/* ---------- Principles ---------- */

export function Principles() {
  const items = [
    {
      t: "Never guesses",
      d: "Confirmed means the client said it.",
      icon: <path d="M7 7h4v4c0 3-1.5 5-4 6M14 7h4v4c0 3-1.5 5-4 6" strokeLinecap="round" strokeLinejoin="round" />,
    },
    {
      t: "Private by default",
      d: "Guest briefs are never stored.",
      icon: (
        <>
          <rect x="5" y="10.5" width="14" height="9" rx="2" />
          <path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" />
        </>
      ),
    },
    {
      t: "You press send",
      d: "Nothing reaches a client unseen.",
      icon: <path d="M4 12l16-7-6 16-2.5-6.5L4 12z" strokeLinejoin="round" />,
    },
  ];
  return (
    <section className="border-y border-line bg-sheet/60">
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-14 sm:px-6 md:grid-cols-3">
        {items.map((it, i) => (
          <div key={it.t} className="reveal flex items-center gap-4" style={{ ["--delay" as string]: `${i * 120}ms` }}>
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-paper ring-1 ring-line">
              <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
                {it.icon}
              </svg>
            </span>
            <div>
              <p className="font-serif text-xl">{it.t}</p>
              <p className="text-sm text-ink-3">{it.d}</p>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

/* ---------- Final CTA ---------- */

export function FinalCta() {
  return (
    <section className="mx-auto max-w-7xl px-4 pb-24 pt-12 sm:px-6">
      <div className="reveal relative isolate overflow-hidden rounded-[40px] bg-ink px-6 py-20 text-center text-paper sm:px-12">
        <Blobs className="opacity-40" />
        <h2 className="relative z-10 mx-auto max-w-3xl font-serif text-[clamp(36px,5vw,64px)] leading-[1.04] tracking-tight">
          Your next brief is <em className="italic text-marigold">one paste</em> away.
        </h2>
        <div className="relative z-10 mt-9 flex flex-wrap justify-center gap-3">
          <Link
            href="/app"
            className="group inline-flex items-center gap-2 rounded-xl bg-marigold px-6 py-3.5 font-medium text-ink transition hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-paper"
          >
            Paste a brief <span className="transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5">↗</span>
          </Link>
          <Link
            href="/app?sample=1"
            className="inline-flex items-center rounded-xl border border-paper/25 px-6 py-3.5 font-medium text-paper transition hover:bg-paper/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-paper"
          >
            Try a sample
          </Link>
        </div>
        <p className="relative z-10 mt-5 font-hand text-2xl text-marigold/90">free · no sign-up · nothing stored</p>
      </div>
    </section>
  );
}
