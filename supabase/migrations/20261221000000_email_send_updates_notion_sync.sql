-- Connected Gmail (send only), email updates that wait for approval, sent replies on the
-- timeline, and one Notion page per project so a re-sync never makes a duplicate.
-- Run after 20261220000000_api_grants.sql. Safe to run more than once.

-- ---------------------------------------------------------------------------
-- Timeline: "sent" = a reply the user approved and sent from BriefReady.
-- ---------------------------------------------------------------------------

alter table public.project_notes drop constraint if exists project_notes_kind_check;
alter table public.project_notes add constraint project_notes_kind_check
  check (kind in ('created', 'reply', 'email', 'call', 'note', 'export', 'sent'));

-- ---------------------------------------------------------------------------
-- Integrations: Gmail alongside Notion. Server-only (RLS on, no policies, no grants).
-- Gmail is connected with the gmail.send scope only: BriefReady can send the replies a
-- user approves and cannot read their inbox.
-- ---------------------------------------------------------------------------

alter table public.integrations drop constraint if exists integrations_provider_check;
alter table public.integrations add constraint integrations_provider_check check (provider in ('notion', 'gmail'));
alter table public.integrations add column if not exists refresh_token text
  check (refresh_token is null or char_length(refresh_token) <= 2000);
alter table public.integrations add column if not exists account_email text
  check (account_email is null or char_length(account_email) <= 320);
alter table public.integrations add column if not exists scope text
  check (scope is null or char_length(scope) <= 1000);
alter table public.integrations add column if not exists token_expires_at timestamptz;

-- ---------------------------------------------------------------------------
-- Proposed updates: an email that continues a project doesn't change it straight away.
-- The new analysis waits here until someone on the project applies or dismisses it.
-- ---------------------------------------------------------------------------

create table if not exists public.project_updates (
  id uuid primary key default gen_random_uuid(),
  brief_id uuid not null references public.briefs (id) on delete cascade,
  note_id uuid references public.project_notes (id) on delete set null,
  source text not null default 'email' check (source in ('email')),
  original_text text not null check (char_length(original_text) between 1 and 12000),
  result jsonb not null check (octet_length(result::text) <= 204800),
  status text not null default 'pending' check (status in ('pending', 'applied', 'dismissed', 'superseded')),
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  resolved_by uuid references auth.users (id) on delete set null
);
create index if not exists project_updates_brief_idx on public.project_updates (brief_id, status, created_at desc);

alter table public.project_updates enable row level security;

drop policy if exists "updates_select" on public.project_updates;
drop policy if exists "updates_resolve" on public.project_updates;
create policy "updates_select" on public.project_updates
  for select to authenticated using (public.is_project_owner(brief_id) or public.is_project_member(brief_id));
create policy "updates_resolve" on public.project_updates
  for update to authenticated
  using (public.is_project_owner(brief_id) or public.is_project_member(brief_id))
  with check (public.is_project_owner(brief_id) or public.is_project_member(brief_id));

-- Only the webhook (service role) creates proposals; people can only resolve them.
revoke all on public.project_updates from anon, authenticated;
grant select on public.project_updates to authenticated;
grant update (status, resolved_at, resolved_by) on public.project_updates to authenticated;
grant all on public.project_updates to service_role;

-- ---------------------------------------------------------------------------
-- Notion: which page holds each project, per user. Re-syncing updates that page.
-- Server-only, like the tokens.
-- ---------------------------------------------------------------------------

create table if not exists public.notion_pages (
  brief_id uuid not null references public.briefs (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  page_id text not null check (page_id ~ '^[0-9a-f-]{32,36}$'),
  parent_id text not null check (parent_id ~ '^[0-9a-f-]{32,36}$'),
  url text check (url is null or char_length(url) <= 500),
  synced_at timestamptz not null default now(),
  primary key (brief_id, user_id)
);

alter table public.notion_pages enable row level security;
revoke all on public.notion_pages from anon, authenticated;
grant all on public.notion_pages to service_role;
