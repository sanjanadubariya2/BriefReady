import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BriefPageView } from "@/components/BriefPageView";
import { PageShell, PageSkeleton } from "@/components/PageShell";
import { accountsEnabled } from "@/lib/supabase/config";

export const metadata: Metadata = { title: "Brief · BriefReady", robots: { index: false } };

export default function BriefPage() {
  if (!accountsEnabled) notFound();
  return (
    <PageShell wide>
      <Suspense fallback={<PageSkeleton rows={3} />}>
        <BriefPageView />
      </Suspense>
    </PageShell>
  );
}
