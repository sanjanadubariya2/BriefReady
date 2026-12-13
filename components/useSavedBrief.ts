"use client";

import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type Dispatch } from "react";
import type { BriefEdits } from "@/lib/persist";
import type { AnalyzeResponse } from "@/lib/types";
import { useAuth } from "./AuthProvider";
import { storePending, takePending } from "./pending";
import { sameEdits, type Action } from "./state";

export const AUTOSAVE_MS = 1000;
const RETRY_MS = 5000;

export type SaveStatus = "unsaved" | "saving" | "saved" | "offline" | "error" | "too_large" | "gone";
type Net = "ok" | "offline" | "error" | "too_large" | "gone";

type Saved = { result: AnalyzeResponse; id: string; edits: BriefEdits };

/**
 * Save a result to the signed-in user's history, then autosave edits (debounced).
 * The UI is optimistic: edits apply instantly; this only reports Saving… / Saved / Offline.
 */
export function useSavedBrief({
  result,
  edits,
  dispatch,
  resumePending = false,
}: {
  result: AnalyzeResponse | null;
  edits: BriefEdits;
  dispatch: Dispatch<Action>;
  /** Home page only: after sign-in, save the brief a guest asked to save. */
  resumePending?: boolean;
}) {
  const { enabled, user, loading } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  const [saved, setSaved] = useState<Saved | null>(null);
  const [creating, setCreating] = useState(false);
  const [inflight, setInflight] = useState(false);
  const [net, setNet] = useState<Net>("ok");

  // A save belongs to one analysis: a new analysis (or Start over) is unsaved again.
  const current = saved && result && saved.result === result ? saved : null;
  const savedId = current?.id ?? null;
  const pendingEdits = current !== null && !sameEdits(edits, current.edits);

  // Latest values for async callbacks.
  const editsRef = useRef(edits);
  const savedRef = useRef<Saved | null>(current);
  useEffect(() => {
    editsRef.current = edits;
    savedRef.current = current;
  });
  const inflightRef = useRef(false);
  const queuedRef = useRef(false);
  const flushRef = useRef<(() => Promise<void>) | null>(null);

  const goSignIn = useCallback(
    (r: AnalyzeResponse, e: BriefEdits) => {
      storePending({ result: r, edits: e });
      router.push(`/signin?next=${encodeURIComponent(pathname || "/")}`);
    },
    [router, pathname],
  );

  /** First save: POST the result + current edits. */
  const create = useCallback(
    async (r: AnalyzeResponse, e: BriefEdits): Promise<string | null> => {
      setCreating(true);
      try {
        const res = await fetch("/api/briefs", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ result: r, edits: e }),
        });
        if (res.status === 401) {
          goSignIn(r, e);
          return null;
        }
        if (!res.ok) {
          setNet(res.status === 413 ? "too_large" : "error");
          return null;
        }
        const { id } = (await res.json()) as { id: string };
        setSaved({ result: r, id, edits: e });
        setNet("ok");
        dispatch({ type: "markClean", edits: e });
        return id;
      } catch {
        setNet(typeof navigator !== "undefined" && navigator.onLine === false ? "offline" : "error");
        return null;
      } finally {
        setCreating(false);
      }
    },
    [dispatch, goSignIn],
  );

  /** Autosave: PATCH the latest edits; one request at a time, the newest edits win. */
  const flush = useCallback(async () => {
    const s = savedRef.current;
    if (!s) return;
    if (inflightRef.current) {
      queuedRef.current = true;
      return;
    }
    const snap = editsRef.current;
    if (sameEdits(snap, s.edits)) return;
    inflightRef.current = true;
    setInflight(true);
    try {
      const res = await fetch(`/api/briefs/${s.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ edits: snap }),
      });
      if (res.ok) {
        setSaved((prev) => (prev && prev.id === s.id ? { ...prev, edits: snap } : prev));
        setNet("ok");
        dispatch({ type: "markClean", edits: snap });
      } else {
        setNet(res.status === 413 ? "too_large" : res.status === 404 ? "gone" : "error");
      }
    } catch {
      setNet("offline");
    } finally {
      inflightRef.current = false;
      setInflight(false);
      if (queuedRef.current) {
        queuedRef.current = false;
        setTimeout(() => void flushRef.current?.(), 0);
      }
    }
  }, [dispatch]);
  useEffect(() => {
    flushRef.current = flush;
  }, [flush]);

  // Debounced autosave, with a slower retry after an error or while offline.
  useEffect(() => {
    if (!savedId || !pendingEdits || net === "too_large" || net === "gone") return;
    const t = setTimeout(() => void flush(), net === "ok" ? AUTOSAVE_MS : RETRY_MS);
    return () => clearTimeout(t);
  }, [savedId, pendingEdits, edits, net, flush]);

  // Connection changes: show Offline at once, and save as soon as we're back.
  useEffect(() => {
    if (!savedId) return;
    const offline = () => setNet("offline");
    const online = () => {
      setNet("ok");
      void flush();
    };
    window.addEventListener("offline", offline);
    window.addEventListener("online", online);
    return () => {
      window.removeEventListener("offline", offline);
      window.removeEventListener("online", online);
    };
  }, [savedId, flush]);

  // After sign-in: save the brief the guest asked to save, once.
  const resumed = useRef(false);
  useEffect(() => {
    if (!resumePending || !enabled || loading || !user || resumed.current) return;
    resumed.current = true;
    // Deferred so the save runs after this render; sessionStorage is read once, inside the callback.
    setTimeout(() => {
      const pending = takePending();
      if (!pending) return;
      dispatch({ type: "load", result: pending.result, edits: pending.edits });
      void create(pending.result, pending.edits);
    }, 0);
  }, [resumePending, enabled, loading, user, dispatch, create]);

  const save = useCallback(async () => {
    if (!result || !enabled) return null;
    if (savedRef.current) {
      await flush();
      return savedRef.current.id;
    }
    if (!user) {
      goSignIn(result, editsRef.current);
      return null;
    }
    return create(result, editsRef.current);
  }, [result, enabled, user, flush, goSignIn, create]);

  /**
   * The client replied and the project was re-analysed: store the new analysis on the same
   * project. Optimistic, so the page keeps showing "Saved" for the new result.
   */
  const replace = useCallback(
    async (r: AnalyzeResponse, e: BriefEdits): Promise<boolean> => {
      const s = savedRef.current;
      if (!s) return false;
      setSaved({ result: r, id: s.id, edits: e });
      setInflight(true);
      try {
        const res = await fetch(`/api/briefs/${s.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ result: r, edits: e }),
        });
        setNet(res.ok ? "ok" : res.status === 413 ? "too_large" : res.status === 404 ? "gone" : "error");
        return res.ok;
      } catch {
        setNet("offline");
        return false;
      } finally {
        setInflight(false);
      }
    },
    [],
  );

  /** For pages that open an already-saved brief. */
  const adopt = useCallback((id: string, r: AnalyzeResponse, e: BriefEdits) => {
    setSaved({ result: r, id, edits: e });
    setNet("ok");
  }, []);

  let status: SaveStatus;
  if (!savedId) status = creating ? "saving" : net === "too_large" ? "too_large" : "unsaved";
  else if (net === "too_large" || net === "gone") status = net;
  else if (net === "offline") status = "offline";
  else if (net === "error" && !inflight) status = "error";
  else status = inflight || pendingEdits ? "saving" : "saved";

  return {
    enabled,
    signedIn: Boolean(user),
    savedId,
    status,
    /** Save failed before the first save (shown next to the Save button). */
    createFailed: !savedId && !creating && (net === "error" || net === "offline"),
    save,
    flush,
    adopt,
    replace,
  };
}
