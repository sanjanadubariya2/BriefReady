import type { Metadata } from "next";
import Link from "next/link";
import { PageShell } from "@/components/PageShell";

export const metadata: Metadata = { title: "Privacy · BriefReady" };

const ROWS = [
  {
    title: "Guest briefs",
    stored: false,
    text: "Read once to build your brief, then dropped. Nothing is written to a database or to logs.",
  },
  {
    title: "Saved projects",
    stored: true,
    text: "Only when you sign in and press Save. Visible to you alone, until you delete them.",
  },
  {
    title: "Share links",
    stored: true,
    text: "Read-only, off until you turn them on, and revoked in one click. No email or account details are shown.",
  },
  {
    title: "Call audio",
    stored: false,
    text: "The call assistant is not live yet. When it is, the client will be told first and audio will never be kept.",
  },
];

export default function PrivacyPage() {
  return (
    <PageShell>
      <div className="animate-rise">
        <p className="text-[13px] font-medium uppercase tracking-[0.14em] text-ink-3">Privacy</p>
        <h1 className="mt-2 font-serif text-[clamp(36px,5vw,56px)] leading-[1.05] tracking-tight">
          Your clients&apos; words stay <em className="hl hl-draw">yours</em>.
        </h1>
      </div>
      <ul className="mt-10 grid gap-3 sm:grid-cols-2">
        {ROWS.map((r, i) => (
          <li
            key={r.title}
            className="animate-rise rounded-3xl border border-line bg-sheet p-6"
            style={{ animationDelay: `${120 + i * 80}ms` }}
          >
            <span
              className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${r.stored ? "bg-highlight text-ochre" : "bg-forest-soft text-forest"}`}
            >
              {r.stored ? "Stored, by your choice" : "Never stored"}
            </span>
            <h2 className="mt-3 font-serif text-2xl">{r.title}</h2>
            <p className="mt-1 text-ink-2">{r.text}</p>
          </li>
        ))}
      </ul>
      <div className="mt-8 rounded-3xl bg-panel p-6 text-sm text-ink-2">
        <p>
          <strong className="text-ink">The AI:</strong> briefs are read by Google Gemini through its API to build the
          review. If it&apos;s unavailable, a rules-only check runs instead and says so.
        </p>
        <p className="mt-2">
          <strong className="text-ink">Your work profile:</strong> the answers about what you do and your rules. As a guest
          they stay in this browser; signed in, they are kept with your account. They are sent with each analysis to
          personalise it and are not stored there.
        </p>
        <p className="mt-2">
          <strong className="text-ink">Calls:</strong> the call assistant only starts after you confirm everyone has been
          told. Audio is sent in 10-second pieces to the speech model and never stored. The transcript is kept only if you
          save the call to a project.
        </p>
        <p className="mt-2">
          <strong className="text-ink">Emails, Gmail and Notion:</strong> emails you forward to your private address are saved to
          your projects, and their changes wait for your approval. If you connect Gmail, BriefReady can only send the replies you
          approve; it can&apos;t read your inbox. Notion sees only the pages you share with it. Access tokens are stored on the
          server, never in your browser, and you can disconnect either at any time (disconnecting Gmail revokes access at Google).
        </p>
        <p className="mt-2">
          <strong className="text-ink">Teams:</strong> people you invite to a project see its brief, conversation and notes.
          Only you can share it publicly, invite people or delete it.
        </p>
        <p className="mt-2">
          <strong className="text-ink">Your account:</strong> export everything or delete your account at any time from{" "}
          <Link href="/account" className="font-medium text-forest underline-offset-4 hover:underline">
            Account
          </Link>
          .
        </p>
      </div>
    </PageShell>
  );
}
