// Project notes: the timeline everyone on a project sees, from the first message on.
// Pure (no Supabase), so client components and tests can import it.
import { z } from "zod";

export const NOTE_KINDS = ["created", "reply", "email", "call", "note", "export", "sent"] as const;
export type NoteKind = (typeof NOTE_KINDS)[number];

export const MAX_NOTE_CHARS = 40_000;
/** A team note typed in the app is much shorter than a call transcript. */
export const MAX_TEAM_NOTE_CHARS = 4_000;

export type ProjectNote = {
  id: string;
  brief_id: string;
  author_id: string | null;
  author_name: string | null;
  kind: NoteKind;
  body: string;
  meta: Record<string, unknown>;
  created_at: string;
};

export const NOTE_COLUMNS = "id,brief_id,author_id,author_name,kind,body,meta,created_at";

/** What a signed-in user may add from the app. Emails are only added by the inbound webhook. */
export const createNoteSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("note"), body: z.string().trim().min(1).max(MAX_TEAM_NOTE_CHARS) }),
  z.object({ kind: z.literal("reply"), body: z.string().trim().min(1).max(MAX_TEAM_NOTE_CHARS) }),
  z.object({ kind: z.literal("created"), body: z.string().trim().min(1).max(MAX_TEAM_NOTE_CHARS) }),
  z.object({
    kind: z.literal("call"),
    body: z.string().trim().min(1).max(MAX_NOTE_CHARS),
    meta: z
      .object({
        minutes: z.number().int().min(0).max(600),
        settled: z.array(z.string().max(200)).max(60),
        open: z.array(z.string().max(300)).max(60),
      })
      .partial()
      .optional(),
  }),
]);
export type CreateNote = z.infer<typeof createNoteSchema>;

export const NOTE_LABEL: Record<NoteKind, string> = {
  created: "Project started",
  reply: "Client replied",
  email: "Client emailed",
  call: "Call",
  note: "Note",
  export: "Notion",
  sent: "Reply sent",
};

/** A readable name from an email address ("ravi.k@x.com" -> "ravi.k"). */
export function displayName(email: string | null | undefined): string {
  if (!email) return "Someone";
  return email.split("@")[0] || email;
}

/** First lines of a long body, for collapsed timeline entries. */
export function preview(body: string, max = 280): { text: string; truncated: boolean } {
  const t = body.trim();
  if (t.length <= max) return { text: t, truncated: false };
  const cut = t.slice(0, max);
  const at = cut.lastIndexOf(" ");
  return { text: `${cut.slice(0, at > max * 0.6 ? at : max).trimEnd()}…`, truncated: true };
}
