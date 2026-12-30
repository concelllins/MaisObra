-- =============================================================================
-- MaisObra · Fornecedores & Anunciantes Pagantes (Diretório Global)
-- =============================================================================
-- Regras de visibilidade:
-- 1. Anunciantes pagantes (tabela public.fornecedores_anunciantes_globais)
--    ficam visíveis para TODOS os usuários de TODAS as obras de TODOS os gestores.
-- 2. Fornecedores cadastrados manualmente (workspace_state.fornecedores)
--    ficam isolados por gestor (workspace_id / owner_id) e compartilhados
--    entre todas as obras desse mesmo gestor.
--
-- Script idempotente: pode ser executado mais de uma vez com segurança.
-- =============================================================================

create table if not exists public.fornecedores_anunciantes_globais (
  id text primary key,
  owner_id uuid references auth.users(id) on delete set null,
  owner_workspace_id text,
  anunciante_id text,
  anunciante_perfil text not null default 'anunciante',
  nome text not null,
  documento text not null default '',
  categoria text not null default 'Materiais de Construção',
  whatsapp text not null default '',
  email text not null default '',
  cidade text not null default '',
  estado text,
  regiao text,
  site_url text,
  logo_url text,
  foto_tipo text default 'logo'
    check (foto_tipo in ('empresa', 'logo', 'prestador')),
  google_drive_folder_url text,
  especialidades jsonb not null default '[]'::jsonb,
  observacoes text not null default '',
  is_anunciante_pagante boolean not null default true,
  plano_anunciante text,
  destaque boolean not null default false,
  status_anuncio text not null default 'ativo'
    check (status_anuncio in ('ativo', 'pausado')),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

create index if not exists idx_forn_anunc_status_criado
  on public.fornecedores_anunciantes_globais (status_anuncio, criado_em desc);

create index if not exists idx_forn_anunc_categoria
  on public.fornecedores_anunciantes_globais (categoria, status_anuncio);

create index if not exists idx_forn_anunc_regiao_estado
  on public.fornecedores_anunciantes_globais (regiao, estado, cidade);

create index if not exists idx_forn_anunc_owner
  on public.fornecedores_anunciantes_globais (owner_id, owner_workspace_id);

alter table public.fornecedores_anunciantes_globais enable row level security;

-- Helper seguro e idempotente para verificar se o usuário pode publicar como anunciante pagante
create or replace function public.can_publish_fornecedor_anunciante(p_uid uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_allowed boolean := false;
begin
  if p_uid is null then
    return false;
  end if;

  -- 1. Gestor com plano pago ativo (Prata, Ouro ou Platinum)
  if to_regclass('public.workspace_state') is not null then
    begin
      select exists (
        select 1
        from public.workspace_state w
        where w.owner_id = p_uid
          and coalesce(w.plan_tier::text, 'bronze') in ('prata', 'ouro', 'platinum')
          and coalesce(w.subscription_status::text, 'active') = 'active'
      ) into v_allowed;
    exception when others then
      v_allowed := false;
    end;
    if v_allowed then
      return true;
    end if;
  end if;

  -- 2. Conta dedicada do Portal do Anunciante (se tabela existir)
  if to_regclass('public.anunciante_accounts') is not null then
    begin
      execute 'select exists (select 1 from public.anunciante_accounts a where a.id = $1 and a.plano_ativo = true and a.status = ''active'')'
        into v_allowed
        using p_uid;
    exception when others then
      v_allowed := false;
    end;
    if v_allowed then
      return true;
    end if;
  end if;

  return false;
end;
$$;

-- LEITURA GLOBAL: todos os usuários (de todas as obras e gestores) veem anunciantes ativos;
-- o próprio anunciante também vê seus registros pausados.
drop policy if exists "forn_anunc_read_all" on public.fornecedores_anunciantes_globais;
create policy "forn_anunc_read_all"
  on public.fornecedores_anunciantes_globais
  for select
  to anon, authenticated
  using (status_anuncio = 'ativo' or auth.uid() = owner_id);

-- INSERÇÃO: apenas usuário autenticado elegível e dono do registro
drop policy if exists "forn_anunc_insert_eligible" on public.fornecedores_anunciantes_globais;
create policy "forn_anunc_insert_eligible"
  on public.fornecedores_anunciantes_globais
  for insert
  to authenticated
  with check (
    auth.uid() = owner_id
    and public.can_publish_fornecedor_anunciante(auth.uid())
  );

-- ATUALIZAÇÃO: apenas o próprio anunciante
drop policy if exists "forn_anunc_update_owner" on public.fornecedores_anunciantes_globais;
create policy "forn_anunc_update_owner"
  on public.fornecedores_anunciantes_globais
  for update
  to authenticated
  using (auth.uid() = owner_id)
  with check (auth.uid() = owner_id);

-- EXCLUSÃO: apenas o próprio anunciante
drop policy if exists "forn_anunc_delete_owner" on public.fornecedores_anunciantes_globais;
create policy "forn_anunc_delete_owner"
  on public.fornecedores_anunciantes_globais
  for delete
  to authenticated
  using (auth.uid() = owner_id);

-- Atualizações idempotentes caso a tabela já exista de versão anterior
alter table public.fornecedores_anunciantes_globais
  add column if not exists foto_tipo text default 'logo';
alter table public.fornecedores_anunciantes_globais
  add column if not exists google_drive_folder_url text;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'fornecedores_anunciantes_globais_foto_tipo_check'
  ) then
    alter table public.fornecedores_anunciantes_globais
      add constraint fornecedores_anunciantes_globais_foto_tipo_check
      check (foto_tipo is null or foto_tipo in ('empresa', 'logo', 'prestador'));
  end if;
exception when others then
  null;
end;
$$;

-- Suporte a múltiplos vídeos nos Classificados (independente de Fornecedores e Banners)
do $$
begin
  if to_regclass('public.classificados_globais') is not null then
    alter table public.classificados_globais
      add column if not exists videos_urls jsonb not null default '[]'::jsonb;
  end if;
end;
$$;

-- Google Drive independente para Fornecedor Anunciante em workspace_state e anunciante_accounts
do $$
begin
  if to_regclass('public.workspace_state') is not null then
    alter table public.workspace_state
      add column if not exists fornecedor_drive_config jsonb not null default '{}'::jsonb;
  end if;
  if to_regclass('public.anunciante_accounts') is not null then
    alter table public.anunciante_accounts
      add column if not exists fornecedor_drive_config jsonb not null default '{}'::jsonb;
  end if;
end;
$$;

-- Realtime idempotente
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1
       from pg_publication_tables
       where pubname = 'supabase_realtime'
         and schemaname = 'public'
         and tablename = 'fornecedores_anunciantes_globais'
     ) then
    alter publication supabase_realtime add table public.fornecedores_anunciantes_globais;
  end if;
end;
$$;
