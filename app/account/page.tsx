import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AccountView } from "@/components/AccountView";
import { PageShell } from "@/components/PageShell";
import { accountsEnabled } from "@/lib/supabase/config";

export const metadata: Metadata = { title: "Account · BriefReady", robots: { index: false } };

export default function AccountPage() {
  if (!accountsEnabled) notFound();
  return (
    <PageShell>
      <AccountView />
    </PageShell>
  );
}
