// Team invites: tokens, hashing and email checks. Used by server routes and tests (node:crypto).
import { createHash, randomBytes } from "node:crypto";
import { z } from "zod";

/** 32 random bytes, base64url (43 chars). Shown to the owner once, stored only as a hash. */
export function generateInviteToken(): string {
  return randomBytes(32).toString("base64url");
}

/** Must match the database: encode(sha256(convert_to(token, 'UTF8')), 'hex'). */
export function hashInviteToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

export const INVITE_TOKEN = /^[A-Za-z0-9_-]{32,64}$/;

export const inviteSchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .max(320)
    .pipe(z.email()),
});

/** Most members a project can have (owner excluded), and most pending invites. */
export const MAX_MEMBERS = 15;
export const MAX_PENDING_INVITES = 15;

/** Map accept_project_invite() errors to messages people understand. */
export function inviteErrorMessage(code: string | undefined): { status: number; message: string } {
  switch (code) {
    case "P0002":
      return { status: 404, message: "This invite link isn't valid or has expired. Ask for a new one." };
    case "P0003":
      return { status: 409, message: "This invite has already been used by someone else." };
    case "P0004":
      return {
        status: 403,
        message: "This invite was sent to a different email address. Sign in with that address to join.",
      };
    case "28000":
      return { status: 401, message: "Sign in to join this project." };
    default:
      return { status: 500, message: "Couldn't join the project. Please try again." };
  }
}

export type TeamMember = { userId: string; email: string; createdAt: string };
export type TeamInvite = { id: string; email: string; createdAt: string; expiresAt: string; acceptedAt: string | null };
export type TeamState = { role: "owner" | "member"; members: TeamMember[]; invites: TeamInvite[] };
