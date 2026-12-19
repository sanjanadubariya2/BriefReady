-- Explicit table privileges for the API roles.
-- Run after the three earlier migrations. Safe to run more than once.
--
-- Older Supabase projects granted every new public table to anon, authenticated and
-- service_role automatically. Newer projects don't, so without these grants every
-- signed-in request fails with "permission denied" (42501) before Row Level Security
-- is even checked. The grants only open the door: RLS policies still decide which rows
-- each user can see or change, and tables without a matching policy stay closed.

grant usage on schema public to anon, authenticated, service_role;

-- Signed-in users: their own profile and projects, plus shared projects, notes and
-- invites, as the RLS policies allow.
grant select, insert, update, delete on public.profiles to authenticated;
grant select, insert, update, delete on public.briefs to authenticated;
grant select, insert, update, delete on public.project_notes to authenticated;
grant select, insert, delete on public.project_invites to authenticated;
-- Members are only added by accept_project_invite(); there is no insert policy either.
grant select, delete on public.project_members to authenticated;

-- The server's secret key: account deletion, the inbound email webhook and Notion tokens.
grant all on public.profiles, public.briefs, public.project_notes, public.project_invites,
  public.project_members, public.integrations to service_role;

-- Signed-out visitors and signed-in users never touch these directly.
revoke all on public.profiles, public.briefs, public.project_notes, public.project_invites,
  public.project_members, public.integrations from anon;
revoke all on public.integrations from authenticated;
-- Same result on projects that still grant everything by default.
revoke insert, update, truncate, references, trigger on public.project_members from authenticated;
revoke update, truncate, references, trigger on public.project_invites from authenticated;
