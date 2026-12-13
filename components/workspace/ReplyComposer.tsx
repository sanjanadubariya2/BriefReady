"use client";

import { useMemo, useState } from "react";
import { copyText } from "@/lib/clipboard";
import { formatMoney } from "@/lib/flags";
import { buildReply, emailLink, type Channel, type ReplyParts, type Tone } from "@/lib/reply";
import { coveredByTerms, termLines, wording } from "@/lib/work-profile";
import { useWorkProfile } from "../useWorkProfile";
import type { Item, Question, Status } from "@/lib/types";
import { Soon } from "../Soon";

const PARTS: { key: Status; title: string; hint: string; cls: string; dot: string }[] = [
  { key: "confirmed", title: "Play it back", hint: "Show you understood", cls: "bg-forest-soft text-forest", dot: "accent-forest" },
  { key: "unclear", title: "Offer choices", hint: "Easy to answer", cls: "bg-highlight text-ochre", dot: "accent-ochre" },
  { key: "missing", title: "Ask directly", hint: "What blocks the quote", cls: "bg-brick-soft text-brick", dot: "accent-brick" },
];

const CHANNELS: { key: Channel; label: string }[] = [
  { key: "chat", label: "Chat" },
  { key: "email", label: "Email" },
  { key: "copy", label: "Copy only" },
];

function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { key: T; label: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex rounded-xl bg-panel p-1">
      {options.map((o) => (
        <button
          key={o.key}
          type="button"
          role="radio"
          aria-checked={value === o.key}
          onClick={() => onChange(o.key)}
          className={`rounded-lg px-3 py-1.5 text-sm transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
            value === o.key ? "bg-ink font-medium text-paper shadow-sm" : "text-ink-2 hover:text-ink"
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** The reply to the client, sorted by Confirmed / Unclear / Missing, ready for their channel. */
export function ReplyComposer({
  items,
  questions,
  title,
  defaultChannel = "chat",
  showToast,
  onSent,
}: {
  items: Item[];
  questions: Question[];
  title: string;
  defaultChannel?: Channel;
  showToast: (msg: string) => void;
  onSent?: () => void;
}) {
  const [channel, setChannel] = useState<Channel>(defaultChannel);
  const { profile: work } = useWorkProfile();
  const [tonePick, setTone] = useState<Tone | null>(null);
  const tone: Tone = tonePick ?? work?.tone ?? "friendly";
  const [parts, setParts] = useState<ReplyParts>({ confirmed: true, unclear: true, missing: true, terms: true });
  const [draft, setDraft] = useState<string | null>(null);

  // The user's voice from onboarding: we/I, quote/start, their terms, their sign-off.
  const voice = useMemo(() => {
    const w = wording(work);
    return { we: w.we, inHouse: work?.setup === "in_house", signOff: work?.signOff, terms: termLines(work, formatMoney), covers: coveredByTerms(work) };
  }, [work]);
  const suggested = useMemo(
    () => buildReply({ items, questions, tone, channel, parts, voice }),
    [items, questions, tone, channel, parts, voice],
  );
  const text = draft ?? suggested;
  const counts = useMemo(
    () => ({
      confirmed: items.filter((i) => i.status === "confirmed").length,
      unclear: items.filter((i) => i.status === "unclear").length,
      missing: items.filter((i) => i.status === "missing").length,
    }),
    [items],
  );
  const subject = `Questions about ${title.trim() || "your project"}`;

  const sent = (msg: string) => {
    showToast(msg);
    onSent?.();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <Segmented label="Reply on" value={channel} options={CHANNELS} onChange={setChannel} />
        <Segmented
          label="Tone"
          value={tone}
          options={[
            { key: "friendly", label: "Friendly" },
            { key: "formal", label: "Formal" },
          ]}
          onChange={setTone}
        />
      </div>

      <div className={`grid gap-2.5 ${voice.terms.length ? "sm:grid-cols-2 xl:grid-cols-4" : "sm:grid-cols-3"}`}>
        {PARTS.map((p, i) => (
          <label
            key={p.key}
            className={`flex animate-rise cursor-pointer items-start gap-3 rounded-2xl border p-3.5 transition-all duration-200 ${
              parts[p.key] ? "border-ink/20 bg-sheet shadow-sm" : "border-line bg-paper opacity-70"
            }`}
            style={{ animationDelay: `${i * 70}ms` }}
          >
            <input
              type="checkbox"
              checked={parts[p.key]}
              onChange={() => setParts((s) => ({ ...s, [p.key]: !s[p.key] }))}
              className={`mt-1 h-4 w-4 ${p.dot}`}
            />
            <span>
              <span className={`inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold ${p.cls}`}>
                {p.key === "confirmed" ? "Confirmed" : p.key === "unclear" ? "Unclear" : "Missing"} · {counts[p.key]}
              </span>
              <span className="mt-1 block text-sm font-medium">{p.title}</span>
              <span className="block text-xs text-ink-3">{p.hint}</span>
            </span>
          </label>
        ))}
        {voice.terms.length > 0 && (
          <label
            className={`flex animate-rise cursor-pointer items-start gap-3 rounded-2xl border p-3.5 transition-all duration-200 [animation-delay:210ms] ${
              parts.terms ? "border-ink/20 bg-sheet shadow-sm" : "border-line bg-paper opacity-70"
            }`}
          >
            <input
              type="checkbox"
              checked={!!parts.terms}
              onChange={() => setParts((s) => ({ ...s, terms: !s.terms }))}
              className="mt-1 h-4 w-4 accent-ochre"
            />
            <span>
              <span className="inline-block rounded-full bg-ink px-2 py-0.5 text-[11px] font-semibold text-paper">
                Your terms · {voice.terms.length}
              </span>
              <span className="mt-1 block text-sm font-medium">Set expectations</span>
              <span className="block text-xs text-ink-3">From your rules</span>
            </span>
          </label>
        )}
      </div>

      <div className={`rounded-3xl p-4 transition-colors duration-300 ${channel === "chat" ? "bg-[#efe9dc]" : "border border-line bg-sheet"}`}>
        {channel === "email" && (
          <p className="mb-2 border-b border-line pb-2 text-sm text-ink-2">
            <span className="text-ink-3">Subject:</span> {subject}
          </p>
        )}
        <label htmlFor="reply-text" className="sr-only">
          Reply text
        </label>
        <textarea
          id="reply-text"
          value={text}
          onChange={(e) => setDraft(e.target.value)}
          className={`block min-h-[260px] w-full resize-y text-[15px] leading-relaxed text-ink focus:outline-none [field-sizing:content] ${
            channel === "chat"
              ? "ml-auto max-w-[560px] rounded-2xl rounded-br-md bg-chat p-4 shadow-sm focus:ring-2 focus:ring-forest/30"
              : "bg-transparent"
          }`}
        />
        <div className="mt-2 flex items-center justify-between text-xs text-ink-3">
          <span>{draft === null ? "Suggested from the review. Edit freely." : "Edited by you."}</span>
          {draft !== null && (
            <button type="button" onClick={() => setDraft(null)} className="font-medium text-forest hover:underline">
              Reset to suggestion
            </button>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        {channel === "email" && (
          <a
            href={emailLink(subject, text)}
            onClick={() => sent("Email draft opened.")}
            className="group inline-flex items-center gap-2 rounded-xl bg-ink px-4 py-2.5 text-sm font-medium text-paper transition hover:-translate-y-px"
          >
            Open in email <span className="text-marigold transition-transform group-hover:translate-x-0.5">↗</span>
          </a>
        )}
        <button
          type="button"
          onClick={async () => ((await copyText(text)) ? sent("Reply copied") : showToast("Copy failed. Select the text and copy it."))}
          className={`rounded-xl px-4 py-2.5 text-sm font-medium transition ${
            channel !== "email" ? "bg-ink text-paper hover:-translate-y-px" : "border border-line-2 bg-sheet text-ink hover:border-ink"
          }`}
        >
          Copy reply
        </button>
        <p className="text-xs text-ink-3">Nothing is sent without you.</p>
      </div>

      <div className="rounded-2xl border border-dashed border-line-2 p-4">
        <p className="text-sm font-medium">Connected to your tools</p>
        <ul className="mt-2 space-y-2 text-sm text-ink-2">
          <li className="flex flex-wrap items-center justify-between gap-2">
            Send this reply from your connected email, in the same thread <Soon />
          </li>
          <li className="flex flex-wrap items-center justify-between gap-2">
            Save the brief and call notes to a Notion page <Soon />
          </li>
        </ul>
      </div>
    </div>
  );
}
