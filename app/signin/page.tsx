import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { SignInForm } from "@/components/SignInForm";
import { SiteFooter, SiteHeader } from "@/components/SiteChrome";
import { accountsEnabled } from "@/lib/supabase/config";

export const metadata: Metadata = { title: "Sign in · BriefReady" };

export default function SignInPage() {
  if (!accountsEnabled) notFound();
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader tagline={false} />
      <main className="mx-auto w-full max-w-md flex-1 px-4 py-10 sm:px-6">
        <Suspense fallback={<div className="h-80 animate-pulse rounded-2xl border border-stone-200 bg-white" />}>
          <SignInForm />
        </Suspense>
      </main>
      <SiteFooter />
    </div>
  );
}
