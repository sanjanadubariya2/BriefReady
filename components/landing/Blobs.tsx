/** Soft marigold watercolour washes that drift slowly behind an illustration. */
export function Blobs({ className = "" }: { className?: string }) {
  return (
    <div className={`pointer-events-none absolute inset-0 -z-0 ${className}`} aria-hidden="true">
      <div
        className="absolute left-[8%] top-[6%] h-[70%] w-[70%] animate-blob rounded-full opacity-60 blur-3xl"
        style={{ background: "radial-gradient(circle at 40% 40%, #f2b230 0%, rgba(242,178,48,0.35) 45%, transparent 70%)" }}
      />
      <div
        className="absolute bottom-[2%] right-[4%] h-[62%] w-[62%] animate-blob rounded-full opacity-50 blur-3xl [animation-delay:-6s]"
        style={{ background: "radial-gradient(circle at 60% 60%, #e08a1e 0%, rgba(224,138,30,0.3) 45%, transparent 70%)" }}
      />
      <div
        className="absolute left-[30%] top-[35%] h-[45%] w-[45%] animate-blob rounded-full opacity-40 blur-2xl [animation-delay:-11s]"
        style={{ background: "radial-gradient(circle, #fce7b0 0%, transparent 70%)" }}
      />
    </div>
  );
}
