import type { Metadata } from "next";
import { BriefReadyApp } from "@/components/BriefReadyApp";

export const metadata: Metadata = { title: "New brief · BriefReady" };

export default function AppPage() {
  return <BriefReadyApp />;
}
