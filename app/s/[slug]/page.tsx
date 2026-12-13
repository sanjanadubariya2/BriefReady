import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/PageShell";
import { SharedBriefView } from "@/components/SharedBriefView";
import { getSharedBrief } from "@/lib/shared";

export const metadata: Metadata = {
  title: "Shared brief · BriefReady",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default function SharedPage({ params }: { params: Promise<{ slug: string }> }) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
          <PageSkeleton rows={3} />
        </div>
      }
    >
      <Shared params={params} />
    </Suspense>
  );
}

async function Shared({ params }: { params: Promise<{ slug: string }> }) {
  // Always read live: turning a link off must take effect immediately.
  await connection();
  const { slug } = await params;
  const brief = await getSharedBrief(slug);
  if (!brief) notFound();
  return <SharedBriefView brief={brief} />;
}
