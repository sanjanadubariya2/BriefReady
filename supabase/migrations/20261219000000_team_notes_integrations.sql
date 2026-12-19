-- Team projects, project notes, connected email and Notion.
-- Run after 20261211000000_accounts.sql and 20261213000000_work_profile.sql.

-- ---------------------------------------------------------------------------
-- Longer projects: the conversation (first message, client replies, emails and
-- call excerpts) lives in original_text, so allow up to 12,000 characters.
-- ---------------------------------------------------------------------------

alter table public.briefs drop constraint if exists briefs_original_text_check;
alter table public.briefs add constraint briefs_original_text_check
  check (char_length(original_text) between 1 and 12000);

-- ---------------------------------------------------------------------------
-- Team: members of a project and pending invites
-- ---------------------------------------------------------------------------

create table if not exists public.project_members (
  brief_id uuid not null references public.briefs (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  email text not null check (char_length(email) <= 320),
  added_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (brief_id, user_id)
);
create index if not exists project_members_user_idx on public.project_members (user_id);

create table if not exists public.project_invites (
  id uuid primary key default gen_random_uuid(),
  brief_id uuid not null references public.briefs (id) on delete cascade,
  email text not null check (char_length(email) between 3 and 320),
  -- sha256 of the invite token; the token itself is only ever shown to the owner once.
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  invited_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '14 days',
  accepted_at timestamptz,
  accepted_by uuid references auth.users (id) on delete set null
);
create index if not exists project_invites_brief_idx on public.project_invites (brief_id);

-- Helpers for policies. SECURITY DEFINER so a policy on briefs can look at
-- project_members (and the other way round) without recursive RLS checks.
create or replace function public.is_project_owner(p_brief uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.briefs b where b.id = p_brief and b.user_id = (select auth.uid()));
$$;

create or replace function public.is_project_member(p_brief uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.project_members m where m.brief_id = p_brief and m.user_id = (select auth.uid())
  );
$$;

revoke all on function public.is_project_owner(uuid) from public;
revoke all on function public.is_project_member(uuid) from public;
grant execute on function public.is_project_owner(uuid) to authenticated;
grant execute on function public.is_project_member(uuid) to authenticated;

-- Members can read and edit a project's content (brief, questions, client replies).
-- Only the owner can delete it, share it publicly or manage the team.
drop policy if exists "briefs_select_member" on public.briefs;
drop policy if exists "briefs_update_member" on public.briefs;
create policy "briefs_select_member" on public.briefs
  for select to authenticated using (public.is_project_member(id));
create policy "briefs_update_member" on public.briefs
  for update to authenticated using (public.is_project_member(id)) with check (public.is_project_member(id));

-- A member's update may not move the project to another owner or change its public link.
create or replace function public.briefs_guard_member_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (select auth.uid()) is not null
     and (select auth.uid()) is distinct from old.user_id
     and (new.user_id is distinct from old.user_id or new.share_slug is distinct from old.share_slug) then
    raise exception 'only the owner can change this' using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists briefs_guard_member_update on public.briefs;
create trigger briefs_guard_member_update
  before update on public.briefs
  for each row execute function public.briefs_guard_member_update();

alter table public.project_members enable row level security;
alter table public.project_invites enable row level security;

drop policy if exists "members_select" on public.project_members;
drop policy if exists "members_delete" on public.project_members;
-- The owner and every member see who is on the project.
create policy "members_select" on public.project_members
  for select to authenticated using (public.is_project_owner(brief_id) or public.is_project_member(brief_id));
-- The owner removes members; a member can leave.
create policy "members_delete" on public.project_members
  for delete to authenticated using (public.is_project_owner(brief_id) or user_id = (select auth.uid()));
-- No insert policy: members are added only by accept_project_invite().

drop policy if exists "invites_owner_select" on public.project_invites;
drop policy if exists "invites_owner_insert" on public.project_invites;
drop policy if exists "invites_owner_delete" on public.project_invites;
create policy "invites_owner_select" on public.project_invites
  for select to authenticated using (public.is_project_owner(brief_id));
create policy "invites_owner_insert" on public.project_invites
  for insert to authenticated with check (public.is_project_owner(brief_id) and invited_by = (select auth.uid()));
create policy "invites_owner_delete" on public.project_invites
  for delete to authenticated using (public.is_project_owner(brief_id));

revoke all on public.project_members from anon;
revoke all on public.project_invites from anon;

-- Accept an invite. The token must be valid, unused and unexpired, and the signed-in
-- user's email must match the invited email, so a forwarded link is useless to others.
create or replace function public.accept_project_invite(p_token text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_email text := lower(coalesce((select auth.jwt()) ->> 'email', ''));
  v_invite public.project_invites%rowtype;
  v_owner uuid;
begin
  if v_uid is null then
    raise exception 'not signed in' using errcode = '28000';
  end if;
  if p_token is null or p_token !~ '^[A-Za-z0-9_-]{32,64}$' then
    raise exception 'invalid invite' using errcode = 'P0002';
  end if;

  select * into v_invite from public.project_invites
  where token_hash = encode(sha256(convert_to(p_token, 'UTF8')), 'hex')
  for update;

  if not found or v_invite.expires_at < now() then
    raise exception 'invalid invite' using errcode = 'P0002';
  end if;

  select user_id into v_owner from public.briefs where id = v_invite.brief_id;
  if v_owner = v_uid then
    return v_invite.brief_id; -- the owner opened their own link
  end if;

  if v_invite.accepted_at is not null then
    if v_invite.accepted_by = v_uid then
      return v_invite.brief_id;
    end if;
    raise exception 'invite used' using errcode = 'P0003';
  end if;

  if lower(v_invite.email) <> v_email then
    raise exception 'wrong account' using errcode = 'P0004';
  end if;

  insert into public.project_members (brief_id, user_id, email, added_by)
  values (v_invite.brief_id, v_uid, v_email, v_invite.invited_by)
  on conflict (brief_id, user_id) do nothing;

  update public.project_invites set accepted_at = now(), accepted_by = v_uid where id = v_invite.id;
  return v_invite.brief_id;
end;
$$;

revoke all on function public.accept_project_invite(text) from public;
grant execute on function public.accept_project_invite(text) to authenticated;

-- ---------------------------------------------------------------------------
-- Project notes: the timeline everyone on the project sees, from the first message on.
-- kind: created (project started), reply (client reply added), email (client email
-- arrived), call (call transcript and summary), note (a team note), export (sent to Notion).
-- ---------------------------------------------------------------------------

create table if not exists public.project_notes (
  id uuid primary key default gen_random_uuid(),
  brief_id uuid not null references public.briefs (id) on delete cascade,
  author_id uuid default auth.uid() references auth.users (id) on delete set null,
  author_name text check (author_name is null or char_length(author_name) <= 320),
  kind text not null check (kind in ('created', 'reply', 'email', 'call', 'note', 'export')),
  body text not null check (char_length(body) between 1 and 40000),
  meta jsonb not null default '{}'::jsonb check (octet_length(meta::text) <= 4096),
  created_at timestamptz not null default now()
);
create index if not exists project_notes_brief_idx on public.project_notes (brief_id, created_at);
create index if not exists project_notes_email_idx on public.project_notes ((meta ->> 'messageId')) where kind = 'email';

alter table public.project_notes enable row level security;

drop policy if exists "notes_select" on public.project_notes;
drop policy if exists "notes_insert" on public.project_notes;
drop policy if exists "notes_delete" on public.project_notes;
create policy "notes_select" on public.project_notes
  for select to authenticated using (public.is_project_owner(brief_id) or public.is_project_member(brief_id));
create policy "notes_insert" on public.project_notes
  for insert to authenticated
  with check ((public.is_project_owner(brief_id) or public.is_project_member(brief_id)) and author_id = (select auth.uid()));
-- Authors delete their own notes; the owner can delete any note on their project.
create policy "notes_delete" on public.project_notes
  for delete to authenticated using (author_id = (select auth.uid()) or public.is_project_owner(brief_id));

revoke all on public.project_notes from anon;

-- ---------------------------------------------------------------------------
-- Connected email: a private forwarding address per user (…+<inbox_token>@…)
-- ---------------------------------------------------------------------------

alter table public.profiles
  add column if not exists inbox_token text unique check (inbox_token is null or inbox_token ~ '^[a-z0-9]{16}$');

-- ---------------------------------------------------------------------------
-- Integrations (Notion). Tokens are server-only: RLS is on with no policies,
-- so only the server's secret key can read or write this table.
-- ---------------------------------------------------------------------------

create table if not exists public.integrations (
  user_id uuid not null references auth.users (id) on delete cascade,
  provider text not null check (provider in ('notion')),
  access_token text not null check (char_length(access_token) <= 2000),
  workspace_name text check (workspace_name is null or char_length(workspace_name) <= 200),
  workspace_id text check (workspace_id is null or char_length(workspace_id) <= 100),
  default_parent_id text check (default_parent_id is null or default_parent_id ~ '^[0-9a-f-]{32,36}$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, provider)
);

alter table public.integrations enable row level security;
revoke all on public.integrations from anon, authenticated;
