import { errors, logDbError, requireUser } from "@/lib/api";
import { fromRow, type BriefRow } from "@/lib/persist";

// GET /api/account/export -> JSON download of the account and every saved brief.
export async function GET() {
  const auth = await requireUser();
  if ("response" in auth) return auth.response;
  const { supabase, userId, email } = auth.ctx;

  const [{ data: profile }, { data: rows, error }] = await Promise.all([
    supabase.from("profiles").select("default_project_type,work_profile,created_at").eq("id", userId).maybeSingle(),
    supabase
      .from("briefs")
      .select("id,title,project_type,engine,original_text,result,edits,share_slug,created_at,updated_at")
      .eq("user_id", userId) // only your own projects, not ones shared with you
      .order("created_at", { ascending: true }),
  ]);
  if (error) {
    logDbError("export", error);
    return errors.server();
  }

  const briefs = ((rows ?? []) as BriefRow[]).map((r) => {
    const { result, edits } = fromRow(r);
    return {
      id: r.id,
      title: r.title,
      projectType: r.project_type,
      engine: r.engine,
      sharedLink: Boolean(r.share_slug),
      createdAt: r.created_at,
      updatedAt: r.updated_at,
      originalText: r.original_text,
      analysis: result,
      edits,
    };
  });

  const body = JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      app: "BriefReady",
      account: {
        email,
        createdAt: profile?.created_at ?? null,
        defaultProjectType: profile?.default_project_type ?? null,
        workProfile: profile?.work_profile ?? null,
      },
      briefs,
    },
    null,
    2,
  );
  const date = new Date().toISOString().slice(0, 10);
  return new Response(body, {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="briefready-export-${date}.json"`,
      "Cache-Control": "no-store",
    },
  });
}
