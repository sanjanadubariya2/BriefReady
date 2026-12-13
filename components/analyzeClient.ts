// Browser call to POST /api/analyze, shared by the home page and Re-analyse.
import type { AnalyzeResponse, ProjectType } from "@/lib/types";
import type { WorkProfile } from "@/lib/work-profile";

const CLIENT_TIMEOUT_MS = 35_000;

export type AnalyzeOutcome = { ok: true; result: AnalyzeResponse } | { ok: false; error: string };

export async function requestAnalysis(
  text: string,
  projectType: ProjectType | "auto",
  profile: WorkProfile | null = null,
): Promise<AnalyzeOutcome> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), CLIENT_TIMEOUT_MS);
  try {
    const res = await fetch("/api/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text, projectType, profile }),
      signal: controller.signal,
    });
    const data = await res.json().catch(() => null);
    if (res.status === 429) {
      return { ok: false, error: "Too many requests. Please wait a minute and try again." };
    } else if (!res.ok || !data) {
      return {
        ok: false,
        error: data?.message ?? "Something went wrong on our side. Your text is still here; please try again.",
      };
    }
    return { ok: true, result: data as AnalyzeResponse };
  } catch {
    return {
      ok: false,
      error: "Couldn't reach the server. Check your connection and try again; your text is still here.",
    };
  } finally {
    clearTimeout(timer);
  }
}
