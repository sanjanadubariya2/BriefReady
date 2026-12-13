-- BriefReady accounts and saved history.
-- Run once in the Supabase SQL editor (or `supabase db push`).
-- Guest analyses never reach this database; only briefs a signed-in user saves.

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  default_project_type text
    check (default_project_type is null or default_project_type in
      ('website', 'online_store', 'mobile_app', 'logo_brand', 'bug_fix', 'content', 'other')),
  created_at timestamptz not null default now()
);

create table if not exists public.briefs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null default 'Untitled project' check (char_length(title) <= 200),
  project_type text not null,
  engine text not null check (engine in ('ai', 'basic')),
  original_text text not null check (char_length(original_text) between 1 and 4000),
  result jsonb not null check (octet_length(result::text) <= 204800),
  edits jsonb not null check (octet_length(edits::text) <= 204800),
  confirmed_count int not null default 0,
  unclear_count int not null default 0,
  missing_count int not null default 0,
  share_slug text unique check (share_slug is null or share_slug ~ '^[A-Za-z0-9_-]{22}$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists briefs_user_updated_idx on public.briefs (user_id, updated_at desc);

-- ---------------------------------------------------------------------------
-- Triggers
-- ---------------------------------------------------------------------------

-- Keep updated_at current when the brief's content changes.
-- Toggling a share link alone does not move a brief to the top of the history.
create or replace function public.briefs_touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (new.title, new.project_type, new.engine, new.original_text, new.result, new.edits)
     is distinct from
     (old.title, old.project_type, old.engine, old.original_text, old.result, old.edits) then
    new.updated_at := now();
  end if;
  return new;
end;
$$;

drop trigger if exists briefs_touch_updated_at on public.briefs;
create trigger briefs_touch_updated_at
  before update on public.briefs
  for each row execute function public.briefs_touch_updated_at();

-- Create a profile row for every new auth user.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id) values (new.id) on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Backfill profiles for users who signed up before this migration.
insert into public.profiles (id) select id from auth.users on conflict (id) do nothing;

-- ---------------------------------------------------------------------------
-- Row Level Security: users can only touch their own rows
-- ---------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.briefs enable row level security;

drop policy if exists "profiles_select_own" on public.profiles;
drop policy if exists "profiles_insert_own" on public.profiles;
drop policy if exists "profiles_update_own" on public.profiles;
drop policy if exists "profiles_delete_own" on public.profiles;

create policy "profiles_select_own" on public.profiles
  for select to authenticated using ((select auth.uid()) = id);
create policy "profiles_insert_own" on public.profiles
  for insert to authenticated with check ((select auth.uid()) = id);
create policy "profiles_update_own" on public.profiles
  for update to authenticated using ((select auth.uid()) = id) with check ((select auth.uid()) = id);
create policy "profiles_delete_own" on public.profiles
  for delete to authenticated using ((select auth.uid()) = id);

drop policy if exists "briefs_select_own" on public.briefs;
drop policy if exists "briefs_insert_own" on public.briefs;
drop policy if exists "briefs_update_own" on public.briefs;
drop policy if exists "briefs_delete_own" on public.briefs;

create policy "briefs_select_own" on public.briefs
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "briefs_insert_own" on public.briefs
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "briefs_update_own" on public.briefs
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "briefs_delete_own" on public.briefs
  for delete to authenticated using ((select auth.uid()) = user_id);

-- No grants to anon on the tables: signed-out visitors cannot read or write them.
revoke all on public.briefs from anon;
revoke all on public.profiles from anon;

-- ---------------------------------------------------------------------------
-- Read-only share links
-- Returns only the brief's content for a valid slug: never user_id or email.
-- ---------------------------------------------------------------------------

create or replace function public.get_shared_brief(p_slug text)
returns table (
  title text,
  project_type text,
  engine text,
  original_text text,
  result jsonb,
  edits jsonb,
  updated_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select b.title, b.project_type, b.engine, b.original_text, b.result, b.edits, b.updated_at
  from public.briefs b
  where p_slug ~ '^[A-Za-z0-9_-]{22}$'
    and b.share_slug = p_slug
  limit 1;
$$;

revoke all on function public.get_shared_brief(text) from public;
grant execute on function public.get_shared_brief(text) to anon, authenticated;
