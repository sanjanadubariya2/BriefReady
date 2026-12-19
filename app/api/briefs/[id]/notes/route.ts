import { errors, isUuid, json, logDbError, readJson, requireUser, requireUserForWrite } from "@/lib/api";
import { createNoteSchema, NOTE_COLUMNS, type ProjectNote } from "@/lib/notes";

type Ctx = { params: Promise<{ id: string }> };

// GET /api/briefs/:id/notes -> the project's timeline (owner and members; RLS enforces it).
export async function GET(_req: Request, { params }: Ctx) {
  const { id } = await params;
  const auth = await requireUser();
  if ("response" in auth) return auth.response;
  if (!isUuid(id)) return errors.notFound();
  const { data, error } = await auth.ctx.supabase
    .from("project_notes")
    .select(NOTE_COLUMNS)
    .eq("brief_id", id)
    .order("created_at", { ascending: true })
    .limit(500);
  if (error) {
    logDbError("list notes", error);
    return errors.server();
  }
  return json({ notes: (data ?? []) as ProjectNote[] });
}

// POST /api/briefs/:id/notes { kind, body, meta? } -> add a team note, a call, or a timeline entry.
export async function POST(req: Request, { params }: Ctx) {
  const { id } = await params;
  const auth = await requireUserForWrite();
  if ("response" in auth) return auth.response;
  if (!isUuid(id)) return errors.notFound();
  const body = await readJson(req, 64 * 1024);
  if (!body.ok) return body.response;
  const parsed = createNoteSchema.safeParse(body.body);
  if (!parsed.success) return errors.invalid("Notes need some text (calls up to 40,000 characters, notes up to 4,000).");

  const { userId, email, supabase } = auth.ctx;
  const { data, error } = await supabase
    .from("project_notes")
    .insert({
      brief_id: id,
      author_id: userId,
      author_name: email,
      kind: parsed.data.kind,
      body: parsed.data.body,
      meta: "meta" in parsed.data && parsed.data.meta ? parsed.data.meta : {},
    })
    .select(NOTE_COLUMNS)
    .single();
  if (error || !data) {
    // RLS rejects notes on projects the user can't see: report that as not found.
    if (error?.code === "42501") return errors.notFound();
    logDbError("add note", error);
    return errors.server();
  }
  return json({ note: data as ProjectNote }, 201);
}
