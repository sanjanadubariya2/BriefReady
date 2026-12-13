import { PageTransition, SiteFooter, SiteHeader } from "./SiteChrome";

/** Header + centred main + footer, for the account pages. */
export function PageShell({ children, wide = false }: { children: React.ReactNode; wide?: boolean }) {
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader tagline={false} />
      <PageTransition>
        <main className={`mx-auto w-full flex-1 px-4 py-6 sm:px-6 sm:py-10 ${wide ? "max-w-7xl" : "max-w-4xl"}`}>
          {children}
        </main>
      </PageTransition>
      <SiteFooter />
    </div>
  );
}

export function PageSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div aria-busy="true" aria-label="Loading" className="space-y-3">
      <div className="h-8 w-48 animate-pulse rounded-lg bg-stone-200" />
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="h-24 animate-pulse rounded-2xl border border-stone-200 bg-white" />
      ))}
    </div>
  );
}

export function ErrorState({ title, message, onRetry }: { title: string; message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-rose-900">
      <p className="font-semibold">{title}</p>
      <p className="mt-1 text-sm">{message}</p>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="mt-3 rounded-lg bg-white px-3 py-1.5 text-sm font-medium text-rose-900 ring-1 ring-rose-300 hover:bg-rose-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
        >
          Try again
        </button>
      )}
    </div>
  );
}
