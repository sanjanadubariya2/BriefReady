import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { HistoryView } from "@/components/HistoryView";
import { PageShell } from "@/components/PageShell";
import { accountsEnabled } from "@/lib/supabase/config";

export const metadata: Metadata = { title: "History · BriefReady", robots: { index: false } };

export default function HistoryPage() {
  if (!accountsEnabled) notFound();
  return (
    <PageShell>
      <HistoryView />
    </PageShell>
  );
}
