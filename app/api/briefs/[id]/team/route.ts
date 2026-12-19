import type { SupabaseClient } from "@supabase/supabase-js";
import { errors, isUuid, json, logDbError, readJson, requireUser, requireUserForWrite } from "@/lib/api";
import { generateInviteToken, hashInviteToken, inviteSchema, MAX_MEMBERS, MAX_PENDING_INVITES, type TeamInvite, type TeamMember } from "@/lib/team";

type Ctx = { params: Promise<{ id: string }> };

/** The project's owner id, or null if the user can't see the project. */
async function ownerOf(supabase: SupabaseClient, id: string): Promise<string | null> {
  const { data, error } = await supabase.from("briefs").select("user_id").eq("id", id).maybeSingle();
  if (error) throw error;
  return (data?.user_id as string | undefined) ?? null;
}

function memberRows(supabase: SupabaseClient, id: string) {
  return supabase.from("project_members").select("user_id,email,created_at").eq("brief_id", id).order("created_at");
}

// GET /api/briefs/:id/team -> your role, the members and (for the owner) pending invites.
export async function GET(_req: Request, { params }: Ctx) {
  const { id } = await params;
  const auth = await requireUser();
  if ("response" in auth) return auth.response;
  if (!isUuid(id)) return errors.notFound();
  const { supabase, userId } = auth.ctx;
  try {
    const owner = await ownerOf(supabase, id);
    if (!owner) return errors.notFound();
    const isOwner = owner === userId;
    const [{ data: members, error: mErr }, invites] = await Promise.all([
      memberRows(supabase, id),
      isOwner
        ? supabase
            .from("project_invites")
            .select("id,email,created_at,expires_at,accepted_at")
            .eq("brief_id", id)
            .is("accepted_at", null)
            .order("created_at")
        : Promise.resolve({ data: [], error: null }),
    ]);
    if (mErr || invites.error) throw mErr ?? invites.error;
    return json({
      role: isOwner ? "owner" : "member",
      members: (members ?? []).map((m) => ({ userId: m.user_id, email: m.email, createdAt: m.created_at })) as TeamMember[],
      invites: (invites.data ?? []).map((i) => ({
        id: i.id,
        email: i.email,
        createdAt: i.created_at,
        expiresAt: i.expires_at,
        acceptedAt: i.accepted_at,
      })) as TeamInvite[],
    });
  } catch (err) {
    logDbError("get team", err as { code?: string });
    return errors.server();
  }
}

// POST /api/briefs/:id/team { email } -> invite someone. Returns the one-time token for the link.
export async function POST(req: Request, { params }: Ctx) {
  const { id } = await params;
  const auth = await requireUserForWrite();
  if ("response" in auth) return auth.response;
  if (!isUuid(id)) return errors.notFound();
  const body = await readJson(req, 2048);
  if (!body.ok) return body.response;
  const parsed = inviteSchema.safeParse(body.body);
  if (!parsed.success) return errors.invalid("Enter a valid email address.");
  const email = parsed.data.email;
  const { supabase, userId, email: myEmail } = auth.ctx;

  try {
    const owner = await ownerOf(supabase, id);
    if (!owner) return errors.notFound();
    if (owner !== userId) return json({ error: "forbidden", message: "Only the project owner can invite people." }, 403);
    if (myEmail && email === myEmail.toLowerCase()) return errors.invalid("That's you. Invite a teammate's email instead.");

    const [{ data: members }, { data: pending }] = await Promise.all([
      memberRows(supabase, id),
      supabase.from("project_invites").select("id,email").eq("brief_id", id).is("accepted_at", null),
    ]);
    if ((members ?? []).some((m) => m.email.toLowerCase() === email)) return errors.invalid("They're already on this project.");
    if ((members ?? []).length >= MAX_MEMBERS) return errors.invalid(`A project can have up to ${MAX_MEMBERS} teammates.`);
    const same = (pending ?? []).filter((p) => p.email.toLowerCase() === email);
    if ((pending ?? []).length - same.length >= MAX_PENDING_INVITES) return errors.invalid("Too many pending invites. Remove some first.");
    // A new invite to the same email replaces the old link.
    if (same.length) await supabase.from("project_invites").delete().in("id", same.map((p) => p.id));

    const token = generateInviteToken();
    const { data, error } = await supabase
      .from("project_invites")
      .insert({ brief_id: id, email, token_hash: hashInviteToken(token), invited_by: userId })
      .select("id,email,created_at,expires_at,accepted_at")
      .single();
    if (error || !data) throw error;
    return json(
      {
        token,
        invite: { id: data.id, email: data.email, createdAt: data.created_at, expiresAt: data.expires_at, acceptedAt: data.accepted_at } as TeamInvite,
      },
      201,
    );
  } catch (err) {
    logDbError("invite", err as { code?: string });
    return errors.server();
  }
}

// DELETE /api/briefs/:id/team?member=<userId> | ?invite=<inviteId>
// The owner removes members or cancels invites; a member can remove themselves (leave).
export async function DELETE(req: Request, { params }: Ctx) {
  const { id } = await params;
  const auth = await requireUserForWrite();
  if ("response" in auth) return auth.response;
  if (!isUuid(id)) return errors.notFound();
  const url = new URL(req.url);
  const member = url.searchParams.get("member");
  const invite = url.searchParams.get("invite");
  const { supabase } = auth.ctx;

  const q = member && isUuid(member)
    ? supabase.from("project_members").delete().eq("brief_id", id).eq("user_id", member).select("user_id")
    : invite && isUuid(invite)
      ? supabase.from("project_invites").delete().eq("brief_id", id).eq("id", invite).select("id")
      : null;
  if (!q) return errors.invalid();
  const { data, error } = await q;
  if (error) {
    logDbError("remove from team", error);
    return errors.server();
  }
  if (!data?.length) return errors.notFound();
  return json({ ok: true });
}
