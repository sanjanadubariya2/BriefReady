// The user's work profile: who they are and how they work, asked once at sign-up
// (or kept on this device for guests). It personalises the analysis:
//   - which project types and checklist points apply (persona kits),
//   - the user's own rules (minimum budget, notice, revisions) that raise flags,
//   - how replies are written (I or we, quote or start, sign-off).
// Pure data and functions; safe on server and client.
import { z } from "zod";
import { CHECKLISTS } from "./checklists";
import { PROJECT_TYPES, type ProjectType, type SlotKey } from "./types";

// ---------------------------------------------------------------------------
// Personas
// ---------------------------------------------------------------------------

export const ROLE_KEYS = [
  "developer",
  "product_designer",
  "brand_designer",
  "writer",
  "video",
  "automation",
  "marketing",
  "internal",
  "events",
  "consultant",
] as const;
export type RoleKey = (typeof ROLE_KEYS)[number];

export type RoleInfo = {
  label: string;
  /** Who this covers, in a few words. */
  examples: string;
  /** Project types this persona usually takes on, most common first. */
  types: ProjectType[];
  /** Points this persona always checks, on top of the project type's checklist. */
  extra: SlotKey[];
  /** Traps this persona meets most, shown during onboarding. */
  traps: string[];
};

export const ROLES: Record<RoleKey, RoleInfo> = {
  developer: {
    label: "Web & app developer",
    examples: "Websites, stores, mobile apps, fixes",
    types: ["website", "online_store", "mobile_app", "bug_fix"],
    extra: ["integrations", "platform"],
    traps: ["Page count", "Tech stack", "Login and APIs", "Hosting"],
  },
  product_designer: {
    label: "UI/UX & product designer",
    examples: "App and web screens, design systems",
    types: ["ui_design", "mobile_app", "website"],
    extra: ["responsive", "brand_assets"],
    traps: ["Screen count", "Breakpoints", "Design system", "Revision limit"],
  },
  brand_designer: {
    label: "Graphic & brand designer",
    examples: "Logos, decks, social assets",
    types: ["logo_brand", "design_assets"],
    extra: ["rights", "file_formats"],
    traps: ["File formats", "Brand guidelines", "Usage rights"],
  },
  writer: {
    label: "Writer & content creator",
    examples: "Copy, articles, docs, scripts",
    types: ["content"],
    extra: ["length", "tone", "keywords", "sources"],
    traps: ["Word count", "Tone of voice", "SEO keywords", "Review deadline"],
  },
  video: {
    label: "Video editor & motion designer",
    examples: "Reels, ads, YouTube, motion graphics",
    types: ["video"],
    extra: [],
    traps: ["Aspect ratio", "Duration", "Music licensing", "Subtitles"],
  },
  automation: {
    label: "No-code & automation builder",
    examples: "Webflow, Framer, Bubble, Make, Zapier",
    types: ["automation", "website"],
    extra: ["access", "data_ownership"],
    traps: ["Credentials", "Edge cases", "Data ownership"],
  },
  marketing: {
    label: "Marketing, PR & social",
    examples: "Campaigns, ads, posting calendars",
    types: ["campaign", "design_assets", "content"],
    extra: ["approvals", "schedule"],
    traps: ["Ad spend", "Audience", "Posting schedule", "Sign-off"],
  },
  internal: {
    label: "In-house team",
    examples: "IT, data, design or ops requests",
    types: ["data_report", "other", "design_assets", "bug_fix"],
    extra: ["approvals"],
    traps: ["Exact metrics", "Date range", "Data source", "Who signs off"],
  },
  events: {
    label: "Events & production",
    examples: "Events, weddings, custom production",
    types: ["event"],
    extra: [],
    traps: ["Guest count", "Venue", "Vendor duties", "Hard date"],
  },
  consultant: {
    label: "Consultant or coach",
    examples: "Business, HR, legal, finance",
    types: ["consulting"],
    extra: ["goals"],
    traps: ["Goals", "Sessions", "Confidentiality"],
  },
};

export const SETUP_KEYS = ["solo", "studio", "in_house", "student"] as const;
export type SetupKey = (typeof SETUP_KEYS)[number];

export const SETUPS: Record<SetupKey, { label: string; hint: string }> = {
  solo: { label: "Solo freelancer", hint: "Just me" },
  studio: { label: "Agency or studio", hint: "2 to 15 people" },
  in_house: { label: "In-house team", hint: "Requests from colleagues" },
  student: { label: "Student or new freelancer", hint: "Show me why each point matters" },
};

export const CHANNEL_KEYS = ["email", "chat", "calls", "notion"] as const;
export type ChannelKey = (typeof CHANNEL_KEYS)[number];

export const CHANNELS: Record<ChannelKey, string> = {
  email: "Email",
  chat: "Chat messages",
  calls: "Calls and meetings",
  notion: "Notion or shared docs",
};

/** Channel keys from older saved profiles, folded into the current list. */
function foldChannels(value: unknown): unknown {
  if (!Array.isArray(value)) return value;
  const known = new Set<string>(CHANNEL_KEYS);
  const out = value.map((c) => (typeof c === "string" && !known.has(c) ? "chat" : c));
  return [...new Set(out)];
}

export const CURRENCIES = ["INR", "USD", "EUR", "GBP", "AED"] as const;
export type Currency = (typeof CURRENCIES)[number];
export const CURRENCY_SYMBOL: Record<Currency, string> = { INR: "₹", USD: "$", EUR: "€", GBP: "£", AED: "AED " };

// ---------------------------------------------------------------------------
// Schema
// ---------------------------------------------------------------------------

export const workProfileSchema = z.object({
  v: z.literal(1),
  role: z.enum(ROLE_KEYS),
  setup: z.enum(SETUP_KEYS),
  /** Project types they take on; the first is the default. */
  types: z.array(z.enum(PROJECT_TYPES)).min(1).max(PROJECT_TYPES.length),
  channels: z.preprocess(foldChannels, z.array(z.enum(CHANNEL_KEYS)).max(CHANNEL_KEYS.length)),
  currency: z.enum(CURRENCIES),
  rules: z.object({
    minBudget: z.number().int().min(0).max(1_000_000_000).nullable(),
    leadDays: z.number().int().min(0).max(365).nullable(),
    revisions: z.number().int().min(0).max(20).nullable(),
  }),
  tone: z.enum(["friendly", "formal"]),
  signOff: z.string().trim().max(60),
});

export type WorkProfile = z.infer<typeof workProfileSchema>;

export function parseWorkProfile(value: unknown): WorkProfile | null {
  const r = workProfileSchema.safeParse(value);
  return r.success ? r.data : null;
}

export function defaultProfile(role: RoleKey = "developer"): WorkProfile {
  return {
    v: 1,
    role,
    setup: "solo",
    types: [...ROLES[role].types],
    channels: ["email", "chat"],
    currency: "INR",
    rules: { minBudget: null, leadDays: null, revisions: 2 },
    tone: "friendly",
    signOff: "",
  };
}

// ---------------------------------------------------------------------------
// What the profile changes
// ---------------------------------------------------------------------------

/** "client" or "requester"; "quote" or "start". */
export function wording(p: WorkProfile | null) {
  const inHouse = p?.setup === "in_house";
  return {
    client: inHouse ? "requester" : "client",
    quote: inHouse ? "start" : "quote",
    readyLabel: inHouse ? "Ready to start" : "Ready to quote",
    notReadyLabel: inHouse ? "Not ready to start yet" : "Not ready to quote yet",
    we: p?.setup === "studio",
    learning: p?.setup === "student",
  };
}

/**
 * The checklist for one project, personalised: the project type's points, the
 * persona's extra points, and setup changes (in-house teams don't quote a budget,
 * they need sign-off; new freelancers always check revisions and "done").
 */
export function personalChecklist(type: ProjectType, p: WorkProfile | null): SlotKey[] {
  const base = CHECKLISTS[type];
  if (!p) return base;
  const out = [...base];
  const add = (s: SlotKey) => {
    if (!out.includes(s)) out.push(s);
  };
  for (const s of ROLES[p.role].extra) add(s);
  if (p.setup === "in_house") {
    const i = out.indexOf("budget");
    if (i >= 0) out.splice(i, 1);
    add("approvals");
  }
  if (p.setup === "student") {
    add("revisions");
    add("done");
  }
  if (p.rules.revisions !== null) add("revisions");
  return out;
}

/** One line for the AI prompt; describes the user, never the client. */
export function personaLine(p: WorkProfile): string {
  const role = ROLES[p.role];
  const setup = SETUPS[p.setup].label.toLowerCase();
  const extra = role.extra.length ? ` They always check: ${role.extra.join(", ")}; write questions for these too when unsettled.` : "";
  return `The person reading this request is a ${role.label} (${setup}). They usually take on: ${p.types.join(", ")}. Still classify the project by what the client asks for, even when it is outside their usual work.${extra}`;
}

/** The user's usual terms as reply lines, e.g. "Up to 2 rounds of changes are included." */
export function termLines(p: WorkProfile | null, formatMoney: (n: number, c: Currency) => string): string[] {
  if (!p) return [];
  const { minBudget, leadDays, revisions } = p.rules;
  const lines: string[] = [];
  if (revisions !== null)
    lines.push(revisions === 0 ? "Changes after delivery are charged separately." : `Up to ${revisions} round${revisions === 1 ? "" : "s"} of changes ${revisions === 1 ? "is" : "are"} included.`);
  if (leadDays) lines.push(`Work usually needs about ${leadDays} days from a confirmed brief.`);
  if (minBudget && p.setup !== "in_house") lines.push(`Projects start from ${formatMoney(minBudget, p.currency)}.`);
  return lines;
}

/** Points the user's terms already answer in a reply. */
export function coveredByTerms(p: WorkProfile | null): SlotKey[] {
  return p && p.rules.revisions !== null ? ["revisions"] : [];
}
