// Feature flag for accounts. With no Supabase env vars, every account feature
// is hidden and BriefReady runs exactly as the guest-only app.
// NEXT_PUBLIC_* values are inlined at build time, so this works in the browser too.

export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
export const SUPABASE_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";

export const accountsEnabled = Boolean(SUPABASE_URL && SUPABASE_KEY);
