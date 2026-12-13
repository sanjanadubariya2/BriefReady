"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";

/*
 * "The message gets sorted": one scroll-driven scene.
 *   1. A client's chat message is read; its phrases get highlighted.
 *   2. The phrases lift off as chips and fly into three trays: confirmed, unclear, missing.
 *   3. The gaps turn into numbered questions that stack into one reply.
 *   4. The client answers; the answered chips flip green and the readiness meter fills.
 * Everything is placed on a fixed 600 x 560 stage that is scaled to fit, so every
 * position can be interpolated directly from scroll progress (transforms and opacity only).
 */

const STAGE_W = 600;
const STAGE_H = 560;

const STEPS = [
  { pre: "It ", em: "reads", post: " the message.", sub: "Paste what the client sent. Every phrase gets checked.", hand: "just paste it" },
  { pre: "Then ", em: "sorts", post: " every point.", sub: "Confirmed, unclear or missing, each tied to the client's own words.", hand: "no guessing" },
  { pre: "Gaps become ", em: "questions", post: ".", sub: "One reply, most important first. You press send.", hand: "ready to send" },
  { pre: "Answers ", em: "settle", post: " it.", sub: "Paste their reply. Points turn green until you can quote.", hand: "2/5 → 5/5" },
];
const STEP_AT = [0, 0.18, 0.48, 0.7];

type Status = "c" | "u";
type ChipDef = { id: string; text: string; status: Status; slot: number; answer?: { text: string; slot: number; n: number } };

// In message order, which is also the order they fly.
const CHIPS: ChipDef[] = [
  { id: "modern", text: "modern", status: "u", slot: 0 },
  { id: "website", text: "website", status: "c", slot: 0 },
  { id: "simple", text: "Simple", status: "u", slot: 1 },
  { id: "pages", text: "4-5 pages", status: "c", slot: 1 },
  { id: "orders", text: "online orders maybe", status: "u", slot: 2, answer: { text: "Order requests", slot: 2, n: 0 } },
  { id: "budget", text: "Budget flexible", status: "u", slot: 3, answer: { text: "Around ₹30k", slot: 4, n: 2 } },
  { id: "asap", text: "ASAP", status: "u", slot: 4, answer: { text: "Before 20 Jan", slot: 3, n: 1 } },
];
const CHIP_BY_ID = Object.fromEntries(CHIPS.map((c) => [c.id, c]));

const MESSAGE: (string | { id: string })[] = [
  "Hi! Need a ",
  { id: "modern" },
  " ",
  { id: "website" },
  " for my bakery. ",
  { id: "simple" },
  ", ",
  { id: "pages" },
  ", ",
  { id: "orders" },
  ". ",
  { id: "budget" },
  " but need it ",
  { id: "asap" },
  ". Will send photos later.",
];

const MISSING = ["Photos & text: who?", "Definition of done", "Rounds of changes"];

type Tray = "c" | "u" | "m";
const QUESTIONS: { text: string; from: { tray: Tray; slot: number } }[] = [
  { text: "Payments online, or order requests?", from: { tray: "u", slot: 2 } },
  { text: "Which date must it be live?", from: { tray: "u", slot: 4 } },
  { text: "What budget range works?", from: { tray: "u", slot: 3 } },
  { text: "2 or 3 sites you like the look of?", from: { tray: "u", slot: 0 } },
  { text: "Who sends the photos and text?", from: { tray: "m", slot: 0 } },
];

const METER = ["Deliverable", "Pages", "Features", "Deadline", "Budget"];

// ---- layout on the stage ----
const TRAY_X: Record<Tray, number> = { c: 0, u: 206, m: 412 };
const TRAY_W = 188;
const MSG = { x: 70, y: 110, w: 460 };
const BUBBLE = { x: 140, y: 258, w: 460 };
const CLIENT = { x: 0, y: 262, w: 330 };
const METER_BOX = { x: 350, y: 262, w: 250 };
const MSG_FONT = 20;
const CHIP_FONT = 15;

// ---- math helpers ----
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const seg = (t: number, a: number, b: number) => clamp01((t - a) / (b - a));
const ease = (v: number) => (v < 0.5 ? 4 * v * v * v : 1 - Math.pow(-2 * v + 2, 3) / 2);
const lerp = (a: number, b: number, f: number) => a + (b - a) * f;

const slotPos = (tray: Tray, slot: number, trayY: number) => ({ x: TRAY_X[tray] + 12, y: trayY + 46 + slot * 38 });

type Offsets = Record<string, { x: number; y: number }>;

const REDUCED_QUERY = "(prefers-reduced-motion: reduce)";
function subscribeReduced(cb: () => void) {
  const mq = window.matchMedia(REDUCED_QUERY);
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
}

export function ScrollStory() {
  const ref = useRef<HTMLElement>(null);
  const stickyRef = useRef<HTMLDivElement>(null);
  const colRef = useRef<HTMLDivElement>(null);
  const msgRef = useRef<HTMLDivElement>(null);
  const [view, setView] = useState({ t: 0, k: 1 });
  const [offsets, setOffsets] = useState<Offsets | null>(null);
  const reduced = useSyncExternalStore(
    subscribeReduced,
    () => window.matchMedia(REDUCED_QUERY).matches,
    () => false,
  );

  useEffect(() => {
    let raf = 0;
    const update = () => {
      raf = 0;
      const el = ref.current;
      const col = colRef.current;
      const sticky = stickyRef.current;
      if (!el || !col || !sticky) return;
      const r = el.getBoundingClientRect();
      const total = r.height - window.innerHeight;
      const t = total > 0 ? clamp01(-r.top / total) : 1;
      const availH = sticky.getBoundingClientRect().bottom - col.getBoundingClientRect().top - 16;
      const k = Math.min(1, col.clientWidth / STAGE_W, Math.max(0.4, availH / STAGE_H));
      setView((v) => (Math.abs(v.t - t) < 0.0005 && Math.abs(v.k - k) < 0.002 ? v : { t, k }));
    };
    // Where each phrase sits inside the message card (layout px, unaffected by transforms).
    const measure = () => {
      const box = msgRef.current;
      if (!box) return;
      const next: Offsets = {};
      box.querySelectorAll<HTMLElement>("[data-phrase]").forEach((s) => {
        next[s.dataset.phrase!] = { x: s.offsetLeft, y: s.offsetTop };
      });
      setOffsets(next);
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    const onResize = () => {
      onScroll();
      requestAnimationFrame(measure);
    };
    onResize();
    document.fonts?.ready.then(() => requestAnimationFrame(measure)).catch(() => {});
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onResize);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onResize);
    };
  }, []);

  const t = reduced ? 1 : view.t;
  const k = view.k;
  const active = STEP_AT.reduce((acc, at, i) => (t >= at ? i : acc), 0);

  // ---- timeline ----
  const msgUp = ease(seg(t, 0.18, 0.26));
  const up3 = ease(seg(t, 0.48, 0.55));
  const msgY = lerp(MSG.y, 0, msgUp) - 40 * up3;
  const msgOpacity = (1 - 0.45 * seg(t, 0.3, 0.46)) * (1 - up3);
  const traysIn = ease(seg(t, 0.19, 0.26));
  const trayY = lerp(200, 0, up3);
  const bubbleIn = ease(seg(t, 0.52, 0.58));
  const bubbleOut = ease(seg(t, 0.7, 0.75));
  const sendIn = seg(t, 0.66, 0.69);
  const clientIn = ease(seg(t, 0.73, 0.79));
  const meterIn = ease(seg(t, 0.75, 0.8));
  const readyIn = seg(t, 0.92, 0.95);

  const fly = (i: number) => ease(seg(t, 0.26 + i * 0.022, 0.33 + i * 0.022));
  const answerF = (n: number) => ease(seg(t, 0.8 + n * 0.04, 0.86 + n * 0.04));
  const highlight = (i: number) => seg(t, 0.02 + i * 0.018, 0.05 + i * 0.018);
  const missingIn = (j: number) => ease(seg(t, 0.4 + j * 0.02, 0.44 + j * 0.02));
  const questionF = (q: number) => ease(seg(t, 0.54 + q * 0.022, 0.6 + q * 0.022));

  const landed = (id: string) => fly(CHIPS.findIndex((c) => c.id === id)) >= 1;
  const answered = (n: number) => answerF(n) >= 0.5;
  const settled = [landed("website"), landed("pages"), answered(0), answered(1), answered(2)];
  const settledCount = settled.filter(Boolean).length;
  const answeredCount = [0, 1, 2].filter(answered).length;
  const counts: Record<Tray, number> = {
    c: CHIPS.filter((c) => c.status === "c" && landed(c.id)).length + answeredCount,
    u: CHIPS.filter((c) => c.status === "u" && landed(c.id)).length - answeredCount,
    m: MISSING.filter((_, j) => missingIn(j) >= 1).length,
  };

  return (
    <section ref={ref} id="how" className="relative scroll-mt-0" style={reduced ? undefined : { height: "520vh" }}>
      <h2 className="sr-only">How BriefReady works</h2>
      <ol className="sr-only">
        {STEPS.map((s) => (
          <li key={s.em}>
            {s.pre}
            {s.em}
            {s.post} {s.sub}
          </li>
        ))}
      </ol>

      <div
        ref={stickyRef}
        className={`${reduced ? "py-24" : "sticky top-0 h-[100svh]"} flex items-center overflow-hidden`}
        aria-hidden="true"
      >
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-5 px-4 pt-16 sm:px-6 lg:grid lg:grid-cols-[minmax(0,340px)_minmax(0,1fr)] lg:items-center lg:gap-12 lg:pt-14">
          {/* Caption */}
          {reduced ? (
            <ol className="space-y-5">
              {STEPS.map((s, i) => (
                <li key={s.em}>
                  <Caption step={s} index={i} />
                </li>
              ))}
            </ol>
          ) : (
            <div className="text-center lg:text-left">
              <Caption key={active} step={STEPS[active]} index={active} animate />
              <div className="mt-4 flex justify-center gap-1.5 lg:mt-6 lg:justify-start">
                {STEPS.map((s, i) => (
                  <span
                    key={s.em}
                    className={`h-1.5 rounded-full transition-all duration-500 ${
                      i === active ? "w-8 bg-ink" : i < active ? "w-1.5 bg-marigold" : "w-1.5 bg-line-2"
                    }`}
                  />
                ))}
              </div>
            </div>
          )}

          {/* Stage */}
          <div ref={colRef} className="w-full min-w-0">
            <div className="relative mx-auto" style={{ width: STAGE_W * k, height: STAGE_H * k }}>
              <div
                className="absolute left-0 top-0 [perspective:900px]"
                style={{ width: STAGE_W, height: STAGE_H, transform: `scale(${k})`, transformOrigin: "0 0" }}
              >
                {/* Client message */}
                <div
                  ref={msgRef}
                  className="absolute rounded-[22px] rounded-bl-md bg-chat p-5 shadow-[0_24px_50px_-30px_rgba(23,24,31,0.45)] will-change-transform"
                  style={{ left: MSG.x, top: 0, width: MSG.w, transform: `translate3d(0, ${msgY}px, 0)`, opacity: msgOpacity }}
                >
                  <div className="mb-2 flex items-center gap-2 text-[12px] text-ink-3">
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-forest text-[10px] font-semibold text-paper">
                      SC
                    </span>
                    Sweet Crumbs Bakery · Message
                  </div>
                  <p className="font-serif text-ink" style={{ fontSize: MSG_FONT, lineHeight: 1.55 }}>
                    {MESSAGE.map((part, i) => {
                      if (typeof part === "string") return <span key={i}>{part}</span>;
                      const chip = CHIP_BY_ID[part.id];
                      const order = CHIPS.indexOf(chip);
                      const color = chip.status === "c" ? "var(--color-forest-soft)" : "var(--color-highlight)";
                      return (
                        <span
                          key={i}
                          data-phrase={part.id}
                          className="whitespace-nowrap rounded-[4px]"
                          style={{
                            backgroundImage: `linear-gradient(${color}, ${color})`,
                            backgroundRepeat: "no-repeat",
                            backgroundSize: `${highlight(order) * 100}% 100%`,
                            opacity: 1 - 0.6 * Math.min(1, fly(order) * 3),
                          }}
                        >
                          {chip.text}
                        </span>
                      );
                    })}
                  </p>
                </div>

                {/* Trays */}
                {(["c", "u", "m"] as Tray[]).map((tray, i) => (
                  <TrayBox
                    key={tray}
                    tray={tray}
                    count={counts[tray]}
                    style={{
                      left: TRAY_X[tray],
                      top: 0,
                      width: TRAY_W,
                      opacity: traysIn,
                      transform: `translate3d(0, ${trayY + (1 - traysIn) * (16 + i * 8)}px, 0)`,
                    }}
                  />
                ))}

                {/* Missing: dashed placeholders that appear on their own */}
                {MISSING.map((label, j) => {
                  const f = missingIn(j);
                  const p = slotPos("m", j, trayY);
                  return (
                    <div
                      key={label}
                      className="absolute left-0 top-0 will-change-transform"
                      style={{
                        transform: `translate3d(${p.x}px, ${p.y}px, 0) scale(${lerp(0.85, 1, f)})`,
                        opacity: f,
                        transformOrigin: "0 50%",
                      }}
                    >
                      <span className="inline-flex h-[30px] items-center whitespace-nowrap rounded-lg border border-dashed border-brick/50 px-2.5 text-[13px] text-brick">
                        {label}
                      </span>
                    </div>
                  );
                })}

                {/* Chips: fly from the message into a tray; answered ones flip into Confirmed */}
                {CHIPS.map((chip, i) => {
                  const f = fly(i);
                  if (f <= 0) return null;
                  const src = offsets?.[chip.id] ?? { x: 20, y: 40 };
                  const from = { x: MSG.x + src.x, y: msgY + src.y };
                  const inTray = slotPos(chip.status, chip.slot, trayY);
                  const a = chip.answer ? answerF(chip.answer.n) : 0;
                  const to = chip.answer ? slotPos("c", chip.answer.slot, trayY) : inTray;
                  const x = a > 0 ? lerp(inTray.x, to.x, a) : lerp(from.x, inTray.x, f);
                  const y =
                    a > 0
                      ? lerp(inTray.y, to.y, a) - Math.sin(Math.PI * a) * 30
                      : lerp(from.y, inTray.y, f) - Math.sin(Math.PI * f) * 46;
                  const s = lerp(MSG_FONT / CHIP_FONT, 1, f);
                  const rot = a <= 0 ? 0 : a < 0.5 ? a * 180 : (a - 1) * 180;
                  const flipped = chip.answer !== undefined && a >= 0.5;
                  const green = chip.status === "c" || flipped;
                  return (
                    <div
                      key={chip.id}
                      className="absolute left-0 top-0 z-20 will-change-transform"
                      style={{ transform: `translate3d(${x}px, ${y}px, 0) scale(${s}) rotateX(${rot}deg)`, transformOrigin: "0 50%" }}
                    >
                      <span
                        className={`inline-flex h-[30px] max-w-[164px] items-center truncate whitespace-nowrap rounded-lg px-2.5 font-serif shadow-sm ${
                          green ? "bg-forest-soft text-forest" : "bg-highlight text-ochre"
                        }`}
                        style={{ fontSize: CHIP_FONT }}
                      >
                        {flipped && <Tick />}
                        {flipped ? chip.answer!.text : chip.text}
                      </span>
                    </div>
                  );
                })}

                {/* Reply bubble */}
                <div
                  className="absolute rounded-[22px] rounded-br-md bg-ink p-4 text-paper shadow-[0_24px_50px_-24px_rgba(31,26,20,0.6)] will-change-transform"
                  style={{
                    left: BUBBLE.x,
                    top: BUBBLE.y,
                    width: BUBBLE.w,
                    height: 286,
                    opacity: bubbleIn * (1 - bubbleOut),
                    transform: `translate3d(${bubbleOut * 40}px, ${(1 - bubbleIn) * 40}px, 0)`,
                  }}
                >
                  <p className="text-[11px] font-medium uppercase tracking-wider text-marigold">Your reply · drafted</p>
                  <span
                    className="absolute bottom-4 right-4 inline-flex items-center gap-1.5 rounded-full bg-marigold px-3.5 py-1.5 text-[13px] font-medium text-ink"
                    style={{ opacity: sendIn, transform: `scale(${lerp(0.8, 1, sendIn)})` }}
                  >
                    {bubbleOut > 0 ? "Sent ✓" : "Send reply ↗"}
                  </span>
                </div>

                {/* Questions: lift out of the trays into the reply */}
                {QUESTIONS.map((q, i) => {
                  const f = questionF(i);
                  if (f <= 0) return null;
                  const from = slotPos(q.from.tray, q.from.slot, trayY);
                  const to = { x: BUBBLE.x + 14 + bubbleOut * 40, y: BUBBLE.y + 38 + i * 40 };
                  const x = lerp(from.x, to.x, f);
                  const y = lerp(from.y, to.y, f) - Math.sin(Math.PI * f) * 24;
                  return (
                    <div
                      key={q.text}
                      className="absolute left-0 top-0 z-30 will-change-transform"
                      style={{ transform: `translate3d(${x}px, ${y}px, 0)`, opacity: Math.min(1, f * 4) * (1 - bubbleOut) }}
                    >
                      <span className="flex h-[32px] w-[432px] items-center gap-2.5 rounded-lg bg-white/10 px-2.5 text-[14px] text-paper">
                        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-marigold text-[11px] font-semibold text-ink">
                          {i + 1}
                        </span>
                        {q.text}
                      </span>
                    </div>
                  );
                })}

                {/* The client's answer */}
                <div
                  className="absolute rounded-[20px] rounded-bl-md bg-chat p-4 shadow-[0_24px_50px_-30px_rgba(23,24,31,0.45)] will-change-transform"
                  style={{
                    left: CLIENT.x,
                    top: CLIENT.y,
                    width: CLIENT.w,
                    opacity: clientIn,
                    transform: `translate3d(0, ${(1 - clientIn) * 50}px, 0)`,
                  }}
                >
                  <p className="mb-1.5 text-[12px] text-ink-3">Client replied</p>
                  <p className="font-serif text-[17px] leading-[1.5] text-ink">
                    Just <Ans on={answered(0)}>order requests</Ans>, I&apos;ll call them back.{" "}
                    <Ans on={answered(1)}>Before 20 Jan</Ans>. <Ans on={answered(2)}>Around 30k</Ans>.
                  </p>
                </div>

                {/* Readiness meter */}
                <div
                  className="absolute rounded-2xl border border-line bg-sheet p-4 will-change-transform"
                  style={{
                    left: METER_BOX.x,
                    top: METER_BOX.y,
                    width: METER_BOX.w,
                    opacity: meterIn,
                    transform: `translate3d(0, ${(1 - meterIn) * 30}px, 0)`,
                  }}
                >
                  <div className="flex items-baseline justify-between">
                    <span className="font-serif text-[28px] leading-none tabular-nums text-ink">
                      {settledCount}
                      <span className="text-[18px] text-ink-3">/5</span>
                    </span>
                    <span className="text-[11px] uppercase tracking-wider text-ink-3">must-knows</span>
                  </div>
                  <div className="mt-3 flex gap-1">
                    {METER.map((m, i) => (
                      <span key={m} className="h-2 flex-1 overflow-hidden rounded-full bg-panel">
                        <span
                          className={`block h-full origin-left rounded-full transition-transform duration-500 ${
                            settledCount === 5 ? "bg-marigold" : "bg-forest"
                          }`}
                          style={{ transform: `scaleX(${settled[i] ? 1 : 0})` }}
                        />
                      </span>
                    ))}
                  </div>
                  <div className="mt-3 h-7">
                    <span
                      className="inline-flex items-center gap-1 rounded-full bg-marigold px-3 py-1 text-[13px] font-medium text-ink"
                      style={{ opacity: readyIn, transform: `scale(${lerp(0.7, 1, readyIn)})`, transformOrigin: "0 50%" }}
                    >
                      <Tick light /> Ready to quote
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function Caption({ step, index, animate = false }: { step: (typeof STEPS)[number]; index: number; animate?: boolean }) {
  const a = animate ? "animate-rise" : "";
  return (
    <div>
      <p className={`text-sm tabular-nums text-ink-3 ${a}`}>
        0{index + 1} <span className="text-line-2">/ 0{STEPS.length}</span>
      </p>
      <h3 className={`mt-1 font-serif text-[clamp(30px,4vw,48px)] leading-[1.05] tracking-tight text-ink ${a}`}>
        {step.pre}
        <em className="hl">{step.em}</em>
        {step.post}
      </h3>
      <p className={`mx-auto mt-2 max-w-[340px] text-[15px] text-ink-2 lg:mx-0 ${a} [animation-delay:100ms]`}>{step.sub}</p>
      <p className={`mt-1 hidden font-hand text-[26px] text-ochre lg:block ${a} [animation-delay:220ms]`}>{step.hand}</p>
    </div>
  );
}

const TRAY_META: Record<Tray, { label: string; dot: string; text: string }> = {
  c: { label: "Confirmed", dot: "bg-forest", text: "text-forest" },
  u: { label: "Unclear", dot: "bg-amber-400", text: "text-ochre" },
  m: { label: "Missing", dot: "bg-brick", text: "text-brick" },
};

function TrayBox({ tray, count, style }: { tray: Tray; count: number; style: CSSProperties }) {
  const m = TRAY_META[tray];
  return (
    <div className="absolute h-[244px] rounded-2xl border border-line bg-sheet/80 will-change-transform" style={style}>
      <div className="flex items-center justify-between border-b border-line px-3 py-2.5">
        <span className={`flex items-center gap-1.5 text-[12px] font-semibold uppercase tracking-wider ${m.text}`}>
          <span className={`h-2 w-2 rounded-full ${m.dot}`} />
          {m.label}
        </span>
        <span className="text-[12px] tabular-nums text-ink-3">{count}</span>
      </div>
    </div>
  );
}

function Ans({ on, children }: { on: boolean; children: string }) {
  return (
    <span
      className={`rounded-[4px] px-0.5 transition-colors duration-300 ${on ? "bg-forest text-paper" : "bg-transparent"}`}
    >
      {children}
    </span>
  );
}

function Tick({ light = false }: { light?: boolean }) {
  return (
    <svg
      viewBox="0 0 16 16"
      className={`mr-1 h-3.5 w-3.5 shrink-0 ${light ? "text-paper" : "text-forest"}`}
      fill="none"
      stroke="currentColor"
      strokeWidth="2.4"
      aria-hidden="true"
    >
      <path d="M3 8.5l3 3 7-7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
