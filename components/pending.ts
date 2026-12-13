// A guest who clicks Save is sent to sign in; the brief waits here (this tab only)
// and is saved automatically once they are back and signed in.
import type { BriefEdits } from "@/lib/persist";
import type { AnalyzeResponse } from "@/lib/types";

export const PENDING_KEY = "briefready:pending-save";

export type PendingSave = { result: AnalyzeResponse; edits: BriefEdits };

export function storePending(p: PendingSave): boolean {
  try {
    sessionStorage.setItem(PENDING_KEY, JSON.stringify(p));
    return true;
  } catch {
    return false;
  }
}

export function takePending(): PendingSave | null {
  try {
    const raw = sessionStorage.getItem(PENDING_KEY);
    if (!raw) return null;
    sessionStorage.removeItem(PENDING_KEY);
    const p = JSON.parse(raw) as PendingSave;
    return p?.result && p?.edits ? p : null;
  } catch {
    return null;
  }
}
