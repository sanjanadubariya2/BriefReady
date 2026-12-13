// Shared types for the BriefReady analysis pipeline and UI.
// This file has no runtime dependencies so it can be imported anywhere.

export const PROJECT_TYPES = [
  "website",
  "online_store",
  "mobile_app",
  "logo_brand",
  "bug_fix",
  "content",
  "ui_design",
  "design_assets",
  "video",
  "automation",
  "campaign",
  "data_report",
  "event",
  "consulting",
  "other",
] as const;
export type ProjectType = (typeof PROJECT_TYPES)[number];

export const SLOT_KEYS = [
  "deliverable",
  "pages",
  "features",
  "product_count",
  "problem",
  "deadline",
  "budget",
  "content_owner",
  "design_refs",
  "platform",
  "access",
  "payments",
  "shipping",
  "audience",
  "usage",
  "done",
  "revisions",
  "file_formats",
  "hosting",
  "maintenance",
  // Added for the personas beyond web work (design, video, writing, automation,
  // marketing, internal teams, events, consulting).
  "responsive",
  "brand_assets",
  "integrations",
  "dimensions",
  "length",
  "tone",
  "keywords",
  "sources",
  "rights",
  "subtitles",
  "edge_cases",
  "data_ownership",
  "media_budget",
  "schedule",
  "approvals",
  "metrics",
  "date_range",
  "refresh",
  "headcount",
  "venue",
  "vendors",
  "goals",
] as const;
export type SlotKey = (typeof SLOT_KEYS)[number];

export type Status = "confirmed" | "unclear" | "missing";
export type Priority = 1 | 2 | 3;

export const BRIEF_SECTION_KEYS = [
  "summary",
  "deliverables",
  "scope",
  "timeline",
  "budget",
  "responsibilities",
  "design",
  "constraints",
  "done",
] as const;
export type BriefSectionKey = (typeof BRIEF_SECTION_KEYS)[number];

export type Item = {
  id: string;
  slot: SlotKey;
  status: Status;
  label: string;
  value: string | null;
  quote: string | null;
  span: [number, number] | null;
  reason: string;
  source: "ai" | "rules" | "checklist";
};

export type ChecklistEntry = {
  id: string;
  text: string;
  itemId: string | null;
  done: boolean;
};

export type Question = {
  id: string;
  itemId: string | null;
  priority: Priority;
  text: string;
};

export type BriefSection = {
  key: BriefSectionKey;
  title: string;
  content: string;
  itemIds: string[];
};

/** A warning from the user's own rules (minimum budget, notice, revisions). */
export type Flag = {
  id: string;
  itemId: string | null;
  title: string;
  detail: string;
};

export type AnalyzeResponse = {
  engine: "ai" | "basic";
  projectType: ProjectType;
  projectTitle: string;
  originalText: string;
  items: Item[];
  checklist: ChecklistEntry[];
  questions: Question[];
  brief: BriefSection[];
  notes: string[];
  /** Present when the analysis was personalised with the user's rules. */
  flags?: Flag[];
};

export const PROJECT_TYPE_LABELS: Record<ProjectType, string> = {
  website: "Website",
  online_store: "Online store",
  mobile_app: "Mobile app",
  logo_brand: "Logo or brand",
  bug_fix: "Bug fix",
  content: "Content",
  ui_design: "UI/UX design",
  design_assets: "Graphics and decks",
  video: "Video",
  automation: "Automation",
  campaign: "Marketing campaign",
  data_report: "Data and reports",
  event: "Event",
  consulting: "Consulting",
  other: "Other",
};

export const TO_BE_CONFIRMED = "To be confirmed";
