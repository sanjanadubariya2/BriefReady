"use client";

// Onboarding: five short questions that personalise BriefReady.
// Left: one question at a time. Right: a live preview of what changes for this user
// (what BriefReady will always check, when it will flag, how replies read).
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { SLOTS } from "@/lib/checklists";
import { formatMoney } from "@/lib/flags";
import { buildReply } from "@/lib/reply";
import { safeNext } from "@/lib/safe-next";
import { PROJECT_TYPE_LABELS, PROJECT_TYPES, type Item, type ProjectType, type Question } from "@/lib/types";
import {
  coveredByTerms,
  CHANNEL_KEYS,
  CHANNELS,
  CURRENCIES,
  CURRENCY_SYMBOL,
  defaultProfile,
  personalChecklist,
  ROLE_KEYS,
  ROLES,
  SETUP_KEYS,
  SETUPS,
  termLines,
  wording,
  type RoleKey,
  type WorkProfile,
} from "@/lib/work-profile";
import { useWorkProfile } from "../useWorkProfile";
import { RoleIcon } from "./RoleIcon";

const STEPS = ["You", "Setup", "Work", "Rules", "Replies"] as const;

export function Onboarding() {
  const router = useRouter();
  const params = useSearchParams();
  const next = safeNext(params.get("next"), "/app");
  const { profile, ready, signedIn, save } = useWorkProfile();
  const [draft, setDraft] = useState<WorkProfile | null>(null);
  const [step, setStep] = useState(0);
  const [dir, setDir] = useState<1 | -1>(1);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const d = draft ?? profile ?? defaultProfile();
  const touched = draft !== null || profile !== null;
  const set = (patch: Partial<WorkProfile>) => setDraft({ ...d, ...patch });
  const go = (to: number) => {
    setDir(to > step ? 1 : -1);
    setStep(Math.max(0, Math.min(STEPS.length - 1, to)));
  };

  const finish = async () => {
    setSaving(true);
    setError(null);
    const ok = await save(d);
    setSaving(false);
    if (!ok) {
      setError("Saved on this device, but your account couldn't be reached. We'll try again next time.");
      return;
    }
    router.push(next);
  };

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:gap-12">
      <section aria-labelledby="ob-title" className="min-w-0">
        <p className="text-[13px] font-medium uppercase tracking-[0.14em] text-ink-3">Make it yours · 1 minute</p>
        <Progress step={step} onJump={go} />

        <div key={step} className={dir === 1 ? "animate-rise" : "animate-fade"}>
          {step === 0 && (
            <Step id="ob-title" title={<>What do you <em className="hl">do</em>?</>} sub="Your checklists and flags follow this.">
              <div role="radiogroup" aria-label="Your work" className="grid gap-2.5 sm:grid-cols-2">
                {ROLE_KEYS.map((k, i) => (
                  <RoleCard
                    key={k}
                    role={k}
                    on={touched && d.role === k}
                    delay={i * 35}
                    onPick={() =>
                      setDraft({
                        ...d,
                        role: k,
                        types: [...ROLES[k].types],
                        setup: k === "internal" ? "in_house" : d.setup === "in_house" ? "solo" : d.setup,
                      })
                    }
                  />
                ))}
              </div>
            </Step>
          )}

          {step === 1 && (
            <Step id="ob-title" title={<>How do you <em className="hl">work</em>?</>} sub="Changes how replies are written.">
              <div role="radiogroup" aria-label="Your setup" className="grid gap-2.5 sm:grid-cols-2">
                {SETUP_KEYS.map((k, i) => (
                  <Choice key={k} on={d.setup === k} onPick={() => set({ setup: k })} delay={i * 50} role="radio">
                    <span className="block font-medium">{SETUPS[k].label}</span>
                    <span className="block text-sm text-ink-3">{SETUPS[k].hint}</span>
                  </Choice>
                ))}
              </div>
              <h3 className="mt-8 text-sm font-medium text-ink-2">Where do requests arrive?</h3>
              <div className="mt-3 flex flex-wrap gap-2">
                {CHANNEL_KEYS.map((k) => {
                  const on = d.channels.includes(k);
                  return (
                    <Chip
                      key={k}
                      on={on}
                      onClick={() => set({ channels: on ? d.channels.filter((c) => c !== k) : [...d.channels, k] })}
                    >
                      {CHANNELS[k]}
                    </Chip>
                  );
                })}
              </div>
            </Step>
          )}

          {step === 2 && (
            <Step id="ob-title" title={<>What do you <em className="hl">take on</em>?</>} sub="The first one you pick is your default.">
              <div className="flex flex-wrap gap-2">
                {PROJECT_TYPES.map((t) => {
                  const idx = d.types.indexOf(t);
                  const on = idx >= 0;
                  return (
                    <Chip
                      key={t}
                      on={on}
                      onClick={() => {
                        const types = on ? d.types.filter((x) => x !== t) : [...d.types, t];
                        if (types.length) set({ types });
                      }}
                    >
                      {PROJECT_TYPE_LABELS[t]}
                      {idx === 0 && <span className="ml-1.5 rounded-full bg-paper/20 px-1.5 text-[10px] uppercase tracking-wide">default</span>}
                    </Chip>
                  );
                })}
              </div>
            </Step>
          )}

          {step === 3 && (
            <Step id="ob-title" title={<>Your <em className="hl">rules</em></>} sub="We flag requests that break them. Leave any blank.">
              <div className="grid gap-3 sm:grid-cols-2">
                {d.setup !== "in_house" && (
                  <Field label="Projects start from">
                    <div className="flex items-stretch overflow-hidden rounded-xl border border-line-2 bg-sheet focus-within:ring-2 focus-within:ring-indigo-500">
                      <select
                        aria-label="Currency"
                        value={d.currency}
                        onChange={(e) => set({ currency: e.target.value as WorkProfile["currency"] })}
                        className="border-r border-line bg-panel px-2 text-sm focus:outline-none"
                      >
                        {CURRENCIES.map((c) => (
                          <option key={c} value={c}>
                            {CURRENCY_SYMBOL[c].trim()} {c}
                          </option>
                        ))}
                      </select>
                      <input
                        inputMode="numeric"
                        aria-label="Minimum budget"
                        placeholder={d.currency === "INR" ? "25,000" : "500"}
                        value={d.rules.minBudget ?? ""}
                        onChange={(e) => {
                          const n = Number(e.target.value.replace(/[^\d]/g, ""));
                          set({ rules: { ...d.rules, minBudget: e.target.value.trim() && n > 0 ? Math.min(n, 1_000_000_000) : null } });
                        }}
                        className="w-full bg-transparent px-3 py-2.5 tabular-nums focus:outline-none"
                      />
                    </div>
                  </Field>
                )}
                <Field label="Notice you usually need">
                  <Stepper
                    value={d.rules.leadDays}
                    unit="days"
                    max={90}
                    onChange={(v) => set({ rules: { ...d.rules, leadDays: v } })}
                  />
                  <span className="mt-2 flex gap-1.5">
                    {[3, 7, 14, 30].map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => set({ rules: { ...d.rules, leadDays: n } })}
                        className={`rounded-full px-2.5 py-0.5 text-xs transition ${
                          d.rules.leadDays === n ? "bg-ink text-paper" : "bg-panel text-ink-2 hover:text-ink"
                        }`}
                      >
                        {n}d
                      </button>
                    ))}
                  </span>
                </Field>
                <Field label="Rounds of changes included">
                  <Stepper
                    value={d.rules.revisions}
                    unit="rounds"
                    max={10}
                    zero
                    onChange={(v) => set({ rules: { ...d.rules, revisions: v } })}
                  />
                </Field>
              </div>
            </Step>
          )}

          {step === 4 && (
            <Step id="ob-title" title={<>How do you <em className="hl">reply</em>?</>} sub="Every drafted reply uses this.">
              <div role="radiogroup" aria-label="Tone" className="inline-flex rounded-xl bg-panel p-1">
                {(["friendly", "formal"] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    role="radio"
                    aria-checked={d.tone === t}
                    onClick={() => set({ tone: t })}
                    className={`rounded-lg px-4 py-1.5 text-sm capitalize transition ${d.tone === t ? "bg-ink font-medium text-paper shadow-sm" : "text-ink-2 hover:text-ink"}`}
                  >
                    {t}
                  </button>
                ))}
              </div>
              <Field label="Sign replies as" className="mt-5 max-w-sm">
                <input
                  value={d.signOff}
                  maxLength={60}
                  placeholder={d.setup === "studio" ? "Asha, Pixel Studio" : "Asha"}
                  onChange={(e) => set({ signOff: e.target.value })}
                  className="w-full rounded-xl border border-line-2 bg-sheet px-3 py-2.5 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </Field>
            </Step>
          )}
        </div>

        {error && (
          <p role="alert" className="mt-5 rounded-2xl bg-rose-50 px-4 py-3 text-sm text-rose-800 ring-1 ring-rose-200">
            {error}
          </p>
        )}

        <div className="mt-8 flex flex-wrap items-center gap-3">
          {step > 0 && (
            <button type="button" onClick={() => go(step - 1)} className="rounded-xl px-4 py-2.5 text-sm font-medium text-ink-2 hover:text-ink">
              ← Back
            </button>
          )}
          {step < STEPS.length - 1 ? (
            <button
              type="button"
              onClick={() => go(step + 1)}
              disabled={step === 0 && !touched}
              className="group inline-flex items-center gap-2 rounded-xl bg-ink px-5 py-2.5 font-medium text-paper transition hover:-translate-y-px disabled:translate-y-0 disabled:bg-line-2 disabled:text-ink-3"
            >
              Next <span className="text-marigold transition-transform group-hover:translate-x-0.5">→</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={finish}
              disabled={saving || !ready}
              className="group inline-flex items-center gap-2 rounded-xl bg-ink px-5 py-2.5 font-medium text-paper transition hover:-translate-y-px disabled:bg-line-2"
            >
              {saving ? "Saving…" : signedIn ? "Save and start" : "Start"}
              <span className="text-marigold transition-transform group-hover:translate-x-0.5" aria-hidden="true">↗</span>
            </button>
          )}
          {profile && step < STEPS.length - 1 && (
            <button type="button" onClick={finish} className="text-sm text-ink-3 underline-offset-4 hover:text-ink hover:underline">
              Keep my answers
            </button>
          )}
          {!profile && (
            <button type="button" onClick={() => router.push(next)} className="ml-auto text-sm text-ink-3 underline-offset-4 hover:text-ink hover:underline">
              Skip for now
            </button>
          )}
        </div>
        <p className="mt-6 text-xs text-ink-3">
          {signedIn
            ? "Saved to your account. Change it any time from Account."
            : "Kept on this device only. Sign in to keep it with your projects."}
        </p>
      </section>

      <Preview profile={d} step={step} active={touched} />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Live preview
// ---------------------------------------------------------------------------

function Preview({ profile: p, step, active }: { profile: WorkProfile; step: number; active: boolean }) {
  const role = ROLES[p.role];
  const w = wording(p);
  const type: ProjectType = p.types[0];
  const slots = personalChecklist(type, p);
  const terms = termLines(p, formatMoney);

  const reply = (() => {
    const items: Item[] = slots.map((slot, i) => ({
      id: `p${i}`,
      slot,
      status: "missing",
      label: SLOTS[slot].label,
      value: null,
      quote: null,
      span: null,
      reason: "",
      source: "checklist",
    }));
    const questions: Question[] = items
      .filter((it) => SLOTS[it.slot].priority === 1)
      .slice(0, 3)
      .map((it, i) => ({ id: `q${i}`, itemId: it.id, priority: 1, text: SLOTS[it.slot].question }));
    return buildReply({
      items,
      questions,
      tone: p.tone,
      channel: "copy",
      parts: { confirmed: false, unclear: false, missing: true, terms: true },
      voice: { we: w.we, inHouse: p.setup === "in_house", signOff: p.signOff, terms, covers: coveredByTerms(p) },
    });
  })();

  return (
    <aside aria-label="Preview" className={`lg:sticky lg:top-24 lg:self-start ${active ? "" : "opacity-60"} transition-opacity`}>
      <div className="relative overflow-hidden rounded-[28px] border border-line bg-sheet p-5 shadow-[0_30px_60px_-40px_rgba(23,24,31,0.45)]">
        <div className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-highlight blur-2xl" aria-hidden="true" />
        <div className="relative flex items-center gap-3">
          <span key={p.role} className="flex h-11 w-11 animate-pop items-center justify-center rounded-2xl bg-marigold text-ink">
            <RoleIcon role={p.role} className="h-6 w-6" />
          </span>
          <div className="min-w-0">
            <p className="truncate font-serif text-xl leading-tight">{role.label}</p>
            <p className="text-xs text-ink-3">
              {SETUPS[p.setup].label} · default {PROJECT_TYPE_LABELS[type]}
            </p>
          </div>
        </div>

        <p className="relative mt-5 text-[11px] font-medium uppercase tracking-[0.14em] text-ink-3">Always checks</p>
        <ul className="relative mt-2 flex flex-wrap gap-1.5">
          {slots.map((s, i) => (
            <li
              key={`${p.role}-${type}-${s}`}
              className={`animate-pop rounded-full px-2.5 py-1 text-xs ${
                SLOTS[s].priority === 1 ? "bg-ink text-paper" : "bg-panel text-ink-2"
              }`}
              style={{ animationDelay: `${i * 30}ms` }}
            >
              {SLOTS[s].label}
            </li>
          ))}
        </ul>
        <p className="relative mt-2 text-[11px] text-ink-3">
          <span className="mr-1 inline-block h-2 w-2 rounded-full bg-ink align-middle" /> must know before you {w.quote}
        </p>

        {(step >= 3 || terms.length > 0) && (
          <>
            <p className="relative mt-5 text-[11px] font-medium uppercase tracking-[0.14em] text-ink-3">Flags when</p>
            <ul className="relative mt-2 space-y-1.5 text-sm">
              {p.rules.minBudget && p.setup !== "in_house" ? (
                <Flag>Budget is under {formatMoney(p.rules.minBudget, p.currency)}</Flag>
              ) : null}
              {p.rules.leadDays ? <Flag>Deadline is closer than {p.rules.leadDays} days</Flag> : null}
              {p.rules.revisions !== null ? <Flag>More than {p.rules.revisions} rounds of changes</Flag> : null}
              {!p.rules.minBudget && !p.rules.leadDays && p.rules.revisions === null && (
                <li className="text-ink-3">Add your rules to get flags.</li>
              )}
            </ul>
          </>
        )}

        {step >= 4 && (
          <div className="relative mt-5 animate-rise">
            <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-ink-3">Your replies</p>
            <p className="mt-2 max-h-56 overflow-y-auto whitespace-pre-wrap rounded-2xl rounded-br-md bg-ink px-4 py-3 text-[13px] leading-relaxed text-paper">
              {reply}
            </p>
          </div>
        )}
      </div>
    </aside>
  );
}

function Flag({ children }: { children: React.ReactNode }) {
  return (
    <li className="flex animate-pop items-center gap-2">
      <span className="flex h-5 w-5 items-center justify-center rounded-full bg-brick-soft text-[11px] font-bold text-brick" aria-hidden="true">
        !
      </span>
      {children}
    </li>
  );
}

// ---------------------------------------------------------------------------
// Pieces
// ---------------------------------------------------------------------------

function Progress({ step, onJump }: { step: number; onJump: (i: number) => void }) {
  return (
    <ol className="mt-3 flex items-center gap-1.5" aria-label="Steps">
      {STEPS.map((s, i) => (
        <li key={s} className="flex-1">
          <button
            type="button"
            onClick={() => i < step && onJump(i)}
            aria-current={i === step ? "step" : undefined}
            aria-label={`Step ${i + 1}: ${s}`}
            className="block w-full py-2"
          >
            <span className="block h-1.5 overflow-hidden rounded-full bg-line">
              <span
                className="block h-full origin-left rounded-full bg-marigold transition-transform duration-500 ease-out"
                style={{ transform: `scaleX(${i < step ? 1 : i === step ? 0.5 : 0})` }}
              />
            </span>
            <span className={`mt-1.5 block text-left text-[11px] ${i === step ? "font-medium text-ink" : "text-ink-3"}`}>{s}</span>
          </button>
        </li>
      ))}
    </ol>
  );
}

function Step({ id, title, sub, children }: { id: string; title: React.ReactNode; sub: string; children: React.ReactNode }) {
  return (
    <div className="mt-6">
      <h1 id={id} className="font-serif text-[clamp(32px,4.5vw,48px)] leading-[1.05] tracking-tight">
        {title}
      </h1>
      <p className="mt-2 text-ink-2">{sub}</p>
      <div className="mt-6">{children}</div>
    </div>
  );
}

function RoleCard({ role, on, delay, onPick }: { role: RoleKey; on: boolean; delay: number; onPick: () => void }) {
  const r = ROLES[role];
  return (
    <button
      type="button"
      role="radio"
      aria-checked={on}
      onClick={onPick}
      style={{ animationDelay: `${delay}ms` }}
      className={`group relative flex animate-rise items-center gap-3 rounded-2xl border p-3 pr-9 text-left transition hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
        on ? "border-ink bg-highlight/60 shadow-[0_12px_24px_-16px_rgba(31,26,20,0.45)]" : "border-line bg-sheet hover:border-line-2"
      }`}
    >
      <span
        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-colors ${on ? "bg-ink text-paper" : "bg-panel text-ink-2 group-hover:text-ink"}`}
      >
        <RoleIcon role={role} className="h-5 w-5" />
      </span>
      <span className="min-w-0">
        <span className="block text-sm font-medium leading-snug">{r.label}</span>
        <span className="mt-0.5 block text-xs leading-snug text-ink-3">{r.examples}</span>
      </span>
      {on && (
        <span className="absolute right-3 top-1/2 flex h-5 w-5 -translate-y-1/2 animate-pop items-center justify-center rounded-full bg-ink text-paper" aria-hidden="true">
          <svg viewBox="0 0 16 16" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="2.4">
            <path d="M3 8.5l3 3 7-7" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
      )}
    </button>
  );
}

function Choice({
  on,
  onPick,
  delay,
  role,
  children,
}: {
  on: boolean;
  onPick: () => void;
  delay: number;
  role: "radio";
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      role={role}
      aria-checked={on}
      onClick={onPick}
      style={{ animationDelay: `${delay}ms` }}
      className={`animate-rise rounded-2xl border p-4 text-left transition hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
        on ? "border-ink bg-highlight/60" : "border-line bg-sheet hover:border-line-2"
      }`}
    >
      {children}
    </button>
  );
}

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={`inline-flex items-center rounded-full border px-3.5 py-1.5 text-sm transition active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
        on ? "border-ink bg-ink text-paper" : "border-line-2 bg-sheet text-ink-2 hover:border-ink hover:text-ink"
      }`}
    >
      {children}
    </button>
  );
}

function Field({ label, children, className = "" }: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1.5 block text-sm font-medium text-ink-2">{label}</span>
      {children}
    </label>
  );
}

function Stepper({
  value,
  unit,
  max,
  zero = false,
  onChange,
}: {
  value: number | null;
  unit: string;
  max: number;
  zero?: boolean;
  onChange: (v: number | null) => void;
}) {
  const min = zero ? 0 : 1;
  const dec = () => onChange(value === null ? null : value <= min ? null : value - 1);
  const inc = () => onChange(value === null ? min : Math.min(max, value + 1));
  return (
    <div className="flex items-center gap-1 rounded-xl border border-line-2 bg-sheet p-1">
      <button type="button" onClick={dec} aria-label={`Fewer ${unit}`} className="h-9 w-9 rounded-lg text-lg text-ink-2 hover:bg-panel">
        −
      </button>
      <span key={String(value)} className="flex-1 animate-pop text-center tabular-nums" aria-live="polite">
        {value === null ? <span className="text-ink-3">Not set</span> : `${value} ${value === 1 ? unit.replace(/s$/, "") : unit}`}
      </span>
      <button type="button" onClick={inc} aria-label={`More ${unit}`} className="h-9 w-9 rounded-lg text-lg text-ink-2 hover:bg-panel">
        +
      </button>
    </div>
  );
}
