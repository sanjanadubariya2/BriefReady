import { errors, json, logDbError, readJson, requireUser, requireUserForWrite } from "@/lib/api";
import { escapeLike, LIST_COLUMNS, PAGE_SIZE, toInsertRow, type BriefListItem } from "@/lib/persist";
import { createBriefSchema, withinSizeLimit } from "@/lib/persist-schemas";



// GET /api/briefs?q=&sort=updated_desc|updated_asc&page=1 -> the signed-in user's briefs (RLS-scoped).
export async function GET(req: Request) {
  const auth = await requireUser();
  if ("response" in auth) return auth.response;
  const { supabase } = auth.ctx;

  const url = new URL(req.url);
  const q = (url.searchParams.get("q") ?? "").trim().slice(0, 100);
  const ascending = url.searchParams.get("sort") === "updated_asc";
  const page = Math.max(1, Math.min(10_000, Number.parseInt(url.searchParams.get("page") ?? "1", 10) || 1));
  const from = (page - 1) * PAGE_SIZE;

  let query = supabase.from("briefs").select(LIST_COLUMNS, { count: "exact" });
  if (q) query = query.ilike("title", `%${escapeLike(q)}%`);
  const { data, count, error } = await query
    .order("updated_at", { ascending })
    .order("id", { ascending })
    .range(from, from + PAGE_SIZE - 1);

  if (error) {
    logDbError("list briefs", error);
    return errors.server();
  }
  const total = count ?? 0;
  return json({
    items: (data ?? []) as BriefListItem[],
    total,
    page,
    pageSize: PAGE_SIZE,
    pageCount: Math.max(1, Math.ceil(total / PAGE_SIZE)),
  });
}

// POST /api/briefs { result, edits } -> save a new brief.
export async function POST(req: Request) {
  const auth = await requireUserForWrite();
  if ("response" in auth) return auth.response;
  const { supabase } = auth.ctx;

  const body = await readJson(req);
  if (!body.ok) return body.response;
  const parsed = createBriefSchema.safeParse(body.body);
  if (!parsed.success) return errors.invalid("This brief couldn't be saved: some of its data is invalid.");

  const row = toInsertRow(parsed.data.result, parsed.data.edits);
  if (!withinSizeLimit(row.result, row.edits)) return errors.tooLarge();

  const { data, error } = await supabase.from("briefs").insert(row).select("id,updated_at").single();
  if (error || !data) {
    logDbError("create brief", error);
    return errors.server();
  }
  // Start the project timeline (best effort: the brief is already saved).
  const { error: noteErr } = await supabase.from("project_notes").insert({
    brief_id: data.id,
    author_id: auth.ctx.userId,
    author_name: auth.ctx.email,
    kind: "created",
    body: "Started the project.",
  });
  if (noteErr) logDbError("timeline start", noteErr);
  return json({ id: data.id, updatedAt: data.updated_at }, 201);
}
