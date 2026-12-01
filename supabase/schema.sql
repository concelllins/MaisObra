-- MaisObra — Supabase PostgreSQL Schema & Row-Level Security
-- Execute this script in the Supabase SQL Editor to provision tables and RLS policies.

create table if not exists public.workspace_state (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  active_project_id text,
  permissions jsonb not null default '{}'::jsonb,
  fornecedores jsonb not null default '[]'::jsonb,
  read_alert_ids jsonb not null default '[]'::jsonb,
  gestor_profile jsonb not null default '{}'::jsonb,
  gestor_account jsonb not null default '{}'::jsonb,
  app_settings jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists public.obras (
  id text primary key,
  owner_id uuid not null references auth.users(id) on delete cascade,
  nome text not null,
  arquivada boolean not null default false,
  data jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_obras_owner_id on public.obras (owner_id);

alter table public.workspace_state enable row level security;
alter table public.obras enable row level security;

drop policy if exists "workspace_state_owner_select" on public.workspace_state;
create policy "workspace_state_owner_select"
  on public.workspace_state for select
  using (auth.uid() = owner_id);

drop policy if exists "workspace_state_owner_insert" on public.workspace_state;
create policy "workspace_state_owner_insert"
  on public.workspace_state for insert
  with check (auth.uid() = owner_id);

drop policy if exists "workspace_state_owner_update" on public.workspace_state;
create policy "workspace_state_owner_update"
  on public.workspace_state for update
  using (auth.uid() = owner_id)
  with check (auth.uid() = owner_id);

drop policy if exists "obras_owner_select" on public.obras;
create policy "obras_owner_select"
  on public.obras for select
  using (auth.uid() = owner_id);

drop policy if exists "obras_owner_insert" on public.obras;
create policy "obras_owner_insert"
  on public.obras for insert
  with check (auth.uid() = owner_id);

drop policy if exists "obras_owner_update" on public.obras;
create policy "obras_owner_update"
  on public.obras for update
  using (auth.uid() = owner_id)
  with check (auth.uid() = owner_id);

drop policy if exists "obras_owner_delete" on public.obras;
create policy "obras_owner_delete"
  on public.obras for delete
  using (auth.uid() = owner_id);
