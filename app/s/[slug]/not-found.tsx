import Link from "next/link";

export default function SharedNotFound() {
  return (
    <main className="mx-auto flex min-h-full max-w-lg flex-col items-center justify-center px-4 py-16 text-center">
      <p className="text-xl font-bold tracking-tight text-stone-900">
        Brief<span className="text-indigo-600">Ready</span>
      </p>
      <h1 className="mt-6 text-lg font-semibold text-stone-900">This link isn&apos;t available</h1>
      <p className="mt-1 text-sm text-stone-600">The owner may have turned sharing off, or the link is incomplete.</p>
      <Link href="/" className="mt-5 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700">
        Try BriefReady
      </Link>
    </main>
  );
}
