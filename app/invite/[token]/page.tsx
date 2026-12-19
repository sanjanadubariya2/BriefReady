import type { Metadata } from "next";
import { Suspense } from "react";
import { InviteAccept } from "@/components/project/InviteAccept";
import { PageShell } from "@/components/PageShell";

export const metadata: Metadata = { title: "Join a project · BriefReady", robots: { index: false } };

export default function InvitePage() {
  return (
    <PageShell>
      <Suspense fallback={<div className="h-64" aria-busy="true" />}>
        <InviteAccept />
      </Suspense>
    </PageShell>
  );
}
