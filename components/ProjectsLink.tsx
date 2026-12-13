"use client";

import Link from "next/link";
import { useAuth } from "./AuthProvider";

/** "Projects" in the main nav, only for signed-in users (guests have nothing saved). */
export function ProjectsLink({ className }: { className: string }) {
  const { enabled, user } = useAuth();
  if (!enabled || !user) return null;
  return (
    <Link href="/history" className={className}>
      Projects
    </Link>
  );
}
