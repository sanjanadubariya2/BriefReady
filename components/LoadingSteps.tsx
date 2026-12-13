"use client";

import { useEffect, useState } from "react";

const STEPS = ["Reading the message", "Finding vague words", "Matching quotes to the text", "Writing the brief"];

export function LoadingSteps() {
  const [step, setStep] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setStep((s) => Math.min(s + 1, STEPS.length - 1)), 1400);
    return () => clearInterval(t);
  }, []);
  return (
    <div className="mx-auto mt-8 w-full max-w-md animate-rise" role="status" aria-live="polite">
      <div className="h-1.5 overflow-hidden rounded-full bg-panel">
        <div
          className="h-full rounded-full bg-marigold transition-[width] duration-[1400ms] ease-out"
          style={{ width: `${((step + 1) / STEPS.length) * 92}%` }}
        />
      </div>
      <ol className="mt-5 space-y-2.5">
        {STEPS.map((label, i) => (
          <li key={label} className={`flex items-center gap-3 text-sm transition-opacity duration-500 ${i <= step ? "opacity-100" : "opacity-40"}`}>
            <span
              aria-hidden="true"
              className={`flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-bold transition-colors duration-300 ${
                i < step ? "bg-forest text-paper" : i === step ? "bg-ink text-paper" : "bg-panel text-ink-3"
              }`}
            >
              {i < step ? (
                <svg viewBox="0 0 16 16" className="h-3.5 w-3.5 animate-pop" fill="none" stroke="currentColor" strokeWidth="2.6">
                  <path d="M3 8.5l3 3 7-7" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              ) : i === step ? (
                <span className="h-2 w-2 animate-ping rounded-full bg-marigold" />
              ) : (
                i + 1
              )}
            </span>
            <span className={i === step ? "font-medium text-ink" : "text-ink-2"}>{label}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
