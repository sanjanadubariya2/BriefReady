import type { Metadata } from "next";
import { Suspense } from "react";
import { Onboarding } from "@/components/onboarding/Onboarding";
import { PageShell } from "@/components/PageShell";

export const metadata: Metadata = { title: "Make it yours · BriefReady" };

export default function WelcomePage() {
  return (
    <PageShell wide>
      {/* Onboarding reads ?next= from the URL, so it renders behind a boundary. */}
      <Suspense fallback={<div className="h-96" aria-busy="true" />}>
        <Onboarding />
      </Suspense>
    </PageShell>
  );
}
