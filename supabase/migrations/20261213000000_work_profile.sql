-- Work profile: the answers from onboarding (role, setup, own rules, reply style).
-- It personalises checklists, flags and replies. Owned by the user like the rest of
-- the profile row (same RLS policies), included in the account export, and deleted
-- with the account.

alter table public.profiles
  add column if not exists work_profile jsonb
    check (work_profile is null or octet_length(work_profile::text) <= 4096);

-- New project types for the personas beyond web work.
alter table public.profiles drop constraint if exists profiles_default_project_type_check;
alter table public.profiles add constraint profiles_default_project_type_check
  check (default_project_type is null or default_project_type in (
    'website', 'online_store', 'mobile_app', 'logo_brand', 'bug_fix', 'content',
    'ui_design', 'design_assets', 'video', 'automation', 'campaign', 'data_report',
    'event', 'consulting', 'other'));
