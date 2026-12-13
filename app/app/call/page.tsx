import type { Metadata } from "next";
import { CallPreview } from "@/components/workspace/CallPreview";
import { PageTransition, SiteFooter, SiteHeader } from "@/components/SiteChrome";

export const metadata: Metadata = { title: "Call assistant · BriefReady" };

export default function CallPage() {
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <PageTransition>
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6 sm:py-10">
          <CallPreview />
        </main>
      </PageTransition>
      <SiteFooter />
    </div>
  );
}
