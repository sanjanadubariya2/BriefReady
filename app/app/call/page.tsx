import type { Metadata } from "next";
import { Suspense } from "react";
import { LiveCall } from "@/components/call/LiveCall";
import { PageTransition, SiteFooter, SiteHeader } from "@/components/SiteChrome";

export const metadata: Metadata = { title: "Call assistant · BriefReady" };

export default function CallPage() {
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <PageTransition>
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6 sm:py-10">
          {/* LiveCall reads ?project= from the URL, so it renders behind a boundary. */}
          <Suspense fallback={<div className="h-96" aria-busy="true" />}>
            <LiveCall />
          </Suspense>
        </main>
      </PageTransition>
      <SiteFooter />
    </div>
  );
}
