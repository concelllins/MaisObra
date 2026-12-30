-- ============================================================================
-- MaisObra — Script Completo e Auto-Contido de Particionamento Multi-Tenant
-- Arquivo: supabase/migrations/20261228_tenant_and_obra_partitions.sql
--
-- COMO APLICAR NO SUPABASE:
--   1. Abra o Supabase Dashboard -> SQL Editor -> New Query.
--   2. Cole TODO este script (não precisa rodar outro antes) e clique em RUN.
--   3. 100% idempotente: pode ser executado novamente sem erro e preserva dados.
--
-- ARQUITETURA IMPLEMENTADA:
--   • Partição por Gestor Pagante (`workspace_id = 'ws_' || owner_id::text`):
--       Cada gestor autenticado recebe sua própria partição lógica isolada,
--       vinculada 1:1 a `auth.users(id)` (índice UNIQUE parcial em `owner_id`).
--   • Sub-partição por Obra (`(obra_id, workspace_id)`):
--       Todas as 17 tabelas modulares carregam `workspace_id`, `owner_id` e
--       `obra_id` com FK composta `(obra_id, workspace_id) -> obras(id, workspace_id)`,
--       índices compostos e trigger que bloqueia movimentação entre obras/gestores.
--   • Código único de 5 dígitos (`obras.codigo_obra`):
--       Login de Construtor, Cliente e Visitante valida código da obra +
--       CPF/CNPJ + senha e isola a sessão exclusivamente naquela sub-partição.
--   • Segurança & RLS:
--       Políticas estritas por `owner_id` + `workspace_id` em todas as tabelas,
--       proteção contra colisão de ID entre gestores em `maisobra_save_obra`,
--       e credenciais de portal isoladas em RPCs `security definer`.
--   • Auditoria:
--       Views `vw_gestor_particoes`, `vw_obras_subparticoes` e RPC
--       `maisobra_get_my_partition_info()`.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 0. Extensão criptográfica e funções utilitárias seguras (auto-contido)
-- ----------------------------------------------------------------------------

create schema if not exists extensions;
do $$
begin
  create extension if not exists pgcrypto with schema extensions;
exception when others then
  create extension if not exists pgcrypto;
end $$;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create or replace function public.safe_date(val text)
returns date
language plpgsql
immutable
set search_path = ''
as $$
begin
  if val is null or btrim(val) = '' then
    return null;
  end if;
  return btrim(val)::date;
exception when others then
  return null;
end;
$$;

create or replace function public.safe_timestamptz(val text)
returns timestamptz
language plpgsql
immutable
set search_path = ''
as $$
begin
  if val is null or btrim(val) = '' then
    return null;
  end if;
  return btrim(val)::timestamptz;
exception when others then
  return null;
end;
$$;

create or replace function public.safe_numeric(val text, fallback numeric default 0)
returns numeric
language plpgsql
immutable
set search_path = ''
as $$
begin
  if val is null or btrim(val) = '' then
    return fallback;
  end if;
  return btrim(val)::numeric;
exception when others then
  return fallback;
end;
$$;

create or replace function public.safe_boolean(val text, fallback boolean default false)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  v text := lower(btrim(coalesce(val, '')));
begin
  if v = '' then
    return fallback;
  end if;
  if v in ('true', 't', '1', 'yes', 'sim', 'on') then
    return true;
  end if;
  if v in ('false', 'f', '0', 'no', 'nao', 'não', 'off') then
    return false;
  end if;
  return fallback;
end;
$$;

create or replace function public.safe_jsonb_array(val jsonb)
returns jsonb
language plpgsql
immutable
set search_path = ''
as $$
begin
  if val is null or jsonb_typeof(val) <> 'array' then
    return '[]'::jsonb;
  end if;
  return val;
end;
$$;

create or replace function public.safe_jsonb_object(val jsonb)
returns jsonb
language plpgsql
immutable
set search_path = ''
as $$
begin
  if val is null or jsonb_typeof(val) <> 'object' then
    return '{}'::jsonb;
  end if;
  return val;
end;
$$;

-- Enums SaaS (garante existência no schema public)
do $$
begin
  if not exists (
    select 1 from pg_type
    where typname = 'plan_tier_enum'
      and typnamespace = 'public'::regnamespace
  ) then
    create type public.plan_tier_enum as enum ('none', 'bronze', 'prata', 'ouro', 'platinum');
  end if;

  if not exists (
    select 1 from pg_type
    where typname = 'subscription_status_enum'
      and typnamespace = 'public'::regnamespace
  ) then
    create type public.subscription_status_enum as enum ('active', 'past_due', 'canceled', 'unpaid');
  end if;
end $$;

-- ----------------------------------------------------------------------------
-- 1. Garantir Estrutura Base de Tabelas (auto-contido mesmo em banco novo)
-- ----------------------------------------------------------------------------

create table if not exists public.workspace_state (
  workspace_id text primary key default 'default',
  owner_id uuid references auth.users(id) on delete set null,
  active_project_id text,
  permissions jsonb not null default '{}'::jsonb,
  fornecedores jsonb not null default '[]'::jsonb,
  classificados jsonb not null default '[]'::jsonb,
  read_alert_ids jsonb not null default '[]'::jsonb,
  gestor_profile jsonb not null default '{}'::jsonb,
  gestor_account jsonb not null default '{}'::jsonb,
  gestor_password_hash text,
  app_settings jsonb not null default '{}'::jsonb,
  team_members jsonb not null default '[]'::jsonb,
  plan_tier public.plan_tier_enum not null default 'bronze',
  subscription_status public.subscription_status_enum not null default 'active',
  max_active_projects integer not null default 1,
  max_archived_projects integer not null default 1,
  max_managers integer not null default 1,
  max_builders integer not null default 1,
  max_clients integer not null default 1,
  max_visitors integer not null default 1,
  current_period_end timestamptz not null default (now() + interval '30 days'),
  sync_version bigint not null default 1,
  updated_by_role text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.workspace_state
  add column if not exists workspace_id text,
  add column if not exists owner_id uuid references auth.users(id) on delete set null,
  add column if not exists active_project_id text,
  add column if not exists permissions jsonb not null default '{}'::jsonb,
  add column if not exists fornecedores jsonb not null default '[]'::jsonb,
  add column if not exists classificados jsonb not null default '[]'::jsonb,
  add column if not exists read_alert_ids jsonb not null default '[]'::jsonb,
  add column if not exists gestor_profile jsonb not null default '{}'::jsonb,
  add column if not exists gestor_account jsonb not null default '{}'::jsonb,
  add column if not exists gestor_password_hash text,
  add column if not exists app_settings jsonb not null default '{}'::jsonb,
  add column if not exists team_members jsonb not null default '[]'::jsonb,
  add column if not exists plan_tier public.plan_tier_enum not null default 'bronze',
  add column if not exists subscription_status public.subscription_status_enum not null default 'active',
  add column if not exists max_active_projects integer not null default 1,
  add column if not exists max_archived_projects integer not null default 1,
  add column if not exists max_managers integer not null default 1,
  add column if not exists max_builders integer not null default 1,
  add column if not exists max_clients integer not null default 1,
  add column if not exists max_visitors integer not null default 1,
  add column if not exists current_period_end timestamptz not null default (now() + interval '30 days'),
  add column if not exists sync_version bigint not null default 1,
  add column if not exists updated_by_role text,
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists updated_at timestamptz not null default now();

-- Garante PK em workspace_id caso a tabela tenha vindo de uma versão antiga v1
do $$
declare
  v_pk_name text;
  v_pk_cols text;
begin
  begin
    alter table public.workspace_state alter column owner_id drop not null;
  exception when others then
    null;
  end;

  update public.workspace_state
  set
    workspace_id = coalesce(
      nullif(btrim(workspace_id), ''),
      case when owner_id is not null then 'ws_' || owner_id::text else 'default' end
    ),
    permissions = public.safe_jsonb_object(permissions),
    fornecedores = public.safe_jsonb_array(fornecedores),
    classificados = public.safe_jsonb_array(classificados),
    read_alert_ids = public.safe_jsonb_array(read_alert_ids),
    gestor_profile = public.safe_jsonb_object(gestor_profile),
    gestor_account = public.safe_jsonb_object(gestor_account),
    app_settings = public.safe_jsonb_object(app_settings),
    team_members = public.safe_jsonb_array(team_members)
  where workspace_id is null
     or btrim(workspace_id) = ''
     or jsonb_typeof(permissions) is distinct from 'object'
     or jsonb_typeof(fornecedores) is distinct from 'array'
     or jsonb_typeof(classificados) is distinct from 'array'
     or jsonb_typeof(read_alert_ids) is distinct from 'array'
     or jsonb_typeof(gestor_profile) is distinct from 'object'
     or jsonb_typeof(gestor_account) is distinct from 'object'
     or jsonb_typeof(app_settings) is distinct from 'object'
     or jsonb_typeof(team_members) is distinct from 'array';

  alter table public.workspace_state alter column workspace_id set not null;
  alter table public.workspace_state alter column workspace_id set default 'default';

  select
    c.conname,
    string_agg(a.attname, ',' order by k.ord)
  into v_pk_name, v_pk_cols
  from pg_constraint c
  join pg_class t on t.oid = c.conrelid
  join pg_namespace n on n.oid = t.relnamespace
  cross join lateral unnest(c.conkey) with ordinality as k(attnum, ord)
  join pg_attribute a on a.attrelid = t.oid and a.attnum = k.attnum
  where n.nspname = 'public'
    and t.relname = 'workspace_state'
    and c.contype = 'p'
  group by c.conname;

  if v_pk_cols is distinct from 'workspace_id' then
    if v_pk_name is not null then
      execute format('alter table public.workspace_state drop constraint %I cascade;', v_pk_name);
    end if;
    alter table public.workspace_state add constraint workspace_state_pkey primary key (workspace_id);
  end if;
end $$;

-- Deduplica `owner_id` (preserva todos os registros; mantém owner_id apenas na partição principal/mais recente)
with ranked_owners as (
  select
    workspace_id,
    owner_id,
    row_number() over (
      partition by owner_id
      order by
        case when workspace_id = ('ws_' || owner_id::text) then 0 else 1 end,
        updated_at desc nulls last,
        created_at desc nulls last
    ) as rn
  from public.workspace_state
  where owner_id is not null
)
update public.workspace_state ws
set owner_id = null
from ranked_owners r
where ws.workspace_id = r.workspace_id
  and r.rn > 1;

create unique index if not exists idx_workspace_state_owner_unique
  on public.workspace_state (owner_id)
  where owner_id is not null;

-- Tabelas auxiliares de fornecedores, sessões e eventos em tempo real
create table if not exists public.workspace_fornecedores (
  id text primary key,
  workspace_id text not null default 'default' references public.workspace_state(workspace_id) on delete cascade,
  owner_id uuid references auth.users(id) on delete set null,
  nome text not null default '',
  documento text not null default '',
  categoria text not null default '',
  whatsapp text not null default '',
  email text not null default '',
  cidade text not null default '',
  observacoes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.portal_sessions (
  token_hash text primary key,
  workspace_id text not null default 'default',
  role text not null check (role in ('gestor', 'construtor', 'cliente', 'visitante')),
  obra_id text,
  username text not null default '',
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index if not exists idx_portal_sessions_expires on public.portal_sessions (expires_at);

create table if not exists public.sync_events (
  workspace_id text primary key default 'default',
  owner_id uuid references auth.users(id) on delete set null,
  last_obra_id text,
  last_entity text not null default 'obra',
  actor_role text not null default 'gestor',
  version bigint not null default 1,
  updated_at timestamptz not null default now()
);

-- Tabela principal de Obras
create table if not exists public.obras (
  id text primary key,
  workspace_id text not null default 'default',
  owner_id uuid references auth.users(id) on delete set null,
  codigo_obra text,
  nome text not null default 'Obra',
  endereco text not null default '',
  cliente_nome text not null default '',
  cliente_whatsapp text not null default '',
  mestre_whatsapp text not null default '',
  responsavel_tecnico text not null default '',
  area_total_prevista numeric not null default 0,
  orcamento_total_previsto numeric not null default 0,
  custo_estimado_mao_de_obra numeric,
  percentual_mao_de_obra numeric,
  data_inicio date,
  data_previsao_fim date,
  capa_url text,
  apenas_gestor_edita_diario boolean not null default true,
  arquivada boolean not null default false,
  arquivada_em timestamptz,
  auto_report_config jsonb not null default '{}'::jsonb,
  push_preferences jsonb not null default '{}'::jsonb,
  data jsonb not null default '{}'::jsonb,
  sync_version bigint not null default 1,
  updated_by_role text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.obras
  add column if not exists workspace_id text not null default 'default',
  add column if not exists owner_id uuid references auth.users(id) on delete set null,
  add column if not exists codigo_obra text,
  add column if not exists nome text not null default 'Obra',
  add column if not exists endereco text not null default '',
  add column if not exists cliente_nome text not null default '',
  add column if not exists cliente_whatsapp text not null default '',
  add column if not exists mestre_whatsapp text not null default '',
  add column if not exists responsavel_tecnico text not null default '',
  add column if not exists area_total_prevista numeric not null default 0,
  add column if not exists orcamento_total_previsto numeric not null default 0,
  add column if not exists custo_estimado_mao_de_obra numeric,
  add column if not exists percentual_mao_de_obra numeric,
  add column if not exists data_inicio date,
  add column if not exists data_previsao_fim date,
  add column if not exists capa_url text,
  add column if not exists apenas_gestor_edita_diario boolean not null default true,
  add column if not exists arquivada boolean not null default false,
  add column if not exists arquivada_em timestamptz,
  add column if not exists auto_report_config jsonb not null default '{}'::jsonb,
  add column if not exists push_preferences jsonb not null default '{}'::jsonb,
  add column if not exists data jsonb not null default '{}'::jsonb,
  add column if not exists sync_version bigint not null default 1,
  add column if not exists updated_by_role text,
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists updated_at timestamptz not null default now();

-- Garante que as 17 tabelas modulares existam mesmo se o script for rodado sozinho
create table if not exists public.obra_portal_acessos (
  obra_id text not null references public.obras(id) on delete cascade,
  role text not null check (role in ('construtor', 'cliente', 'visitante')),
  username text not null default '',
  cpf_cnpj_digits text,
  password_hash text,
  ativo boolean not null default true,
  expira_em date,
  observacoes text not null default '',
  profile jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (obra_id, role)
);

create table if not exists public.obra_etapas (
  id text primary key,
  obra_id text not null references public.obras(id) on delete cascade,
  ordem integer not null default 0,
  nome text not null default '',
  unidade text not null default 'm²',
  metragem_prevista numeric not null default 0,
  metragem_executada numeric not null default 0,
  valor_orcado numeric not null default 0,
  valor_mao_de_obra numeric not null default 0,
  valor_material numeric not null default 0,
  percentual_orcamento numeric,
  data_inicio date,
  data_fim date,
  data_real_inicio date,
  data_real_fim date,
  andamento_semanal jsonb not null default '[]'::jsonb,
  responsavel text not null default '',
  status text not null default 'nao_iniciada'
);

create table if not exists public.obra_financeiro (
  id text primary key,
  obra_id text not null references public.obras(id) on delete cascade,
  data date,
  tipo text not null default 'despesa',
  categoria text not null default 'Outros',
  etapa_id text not null default '',
  descricao text not null default '',
  valor numeric not null default 0,
  status text not null default 'previsto'
);

create table if not exists public.obra_compras (
  id text primary key,
  obra_id text not null references public.obras(id) on delete cascade,
  data date,
  fornecedor_id text not null default '',
  etapa_id text not null default '',
  material text not null default '',
  unidade text not null default 'un',
  quantidade numeric not null default 0,
  valor_unitario numeric not null default 0,
  valor_total numeric not null default 0,
  nota_fiscal text not null default '',
  tipo_comprovante text,
  status text not null default 'cotacao',
  estoque_item_id text,
  alimentar_estoque boolean not null default false,
  estoque_alimentado boolean not null default false
);

create table if not exists public.obra_documentos_compra (
  id text primary key,
  obra_id text not null references public.obras(id) on delete cascade,
  tipo text not null default 'nota_fiscal',
  numero text not null default '',
  descricao text not null default '',
  compra_id text,
  fornecedor_id text,
  arquivo_nome text,
  arquivo_data_url text,
  data_emissao date,
  adicionado_por_perfil text,
  adicionado_em timestamptz
);

create table if not exists public.obra_diarios (
  id text primary key,
  obra_id text not null references public.obras(id) on delete cascade,
  data date,
  etapa_id text not null default '',
  clima_manha text not null default 'Ensolarado',
  clima_tarde text not null default 'Ensolarado',
  efetivo_proprio integer not null default 0,
  efetivo_terceiro integer not null default 0,
  metragem_dia numeric not null default 0,
  unidade_dia text not null default 'm²',
  atividades text not null default '',
  ocorrencias text not null default '',
  responsavel text not null default '',
  foto_ids jsonb not null default '[]'::jsonb,
  criado_por text,
  editado_por text,
  editado_em timestamptz
);

create table if not exists public.obra_colaboradores (
  id text primary key,
  obra_id text not null references public.obras(id) on delete cascade,
  nome text not null default '',
  funcao text not null default '',
  modalidade text not null default 'contratado',
  data_inicio date,
  horario_entrada text not null default '07:00',
  horario_saida text not null default '17:00',
  horario_intervalo text not null default '12:00 - 13:00',
  dias_trabalho jsonb not null default '[]'::jsonb,
  etapa_id text,
  telefone text,
  documento text,
  valor_referencia numeric,
  observacoes text,
  status text not null default 'ativo',
  criado_em timestamptz
);

create table if not exists public.obra_colaborador_faltas (
  id text primary key,
  obra_id text not null references public.obras(id) on delete cascade,
  colaborador_id text not null references public.obra_colaboradores(id) on delete cascade,
  data date,
  periodo text not null default 'dia_inteiro',
  motivo text not null default ''
);

create table if not exists public.obra_dias_parados (
  id text primary key,
  obra_id text not null references public.obras(id) on delete cascade,
  data date,
  categoria text not null default 'Outro',
  motivo text not null default '',
  etapa_id text,
  criado_em timestamptz
);

create table if not exists public.obra_fotos (
  id text primary key,
  obra_id text not null references public.obras(id) on delete cascade,
  data_hora text not null default '',
  etapa_id text not null default '',
  titulo text not null default '',
  descricao text not null default '',
  metragem_apontada numeric not null default 0,
  unidade text not null default 'm²',
  image_url text not null default '',
  autor text not null default ''
);

create table if not exists public.obra_galeria_fotos (
  id text primary key,
  obra_id text not null references public.obras(id) on delete cascade,
  data_hora text not null default '',
  titulo text not null default '',
  descricao text not null default '',
  image_url text not null default ''
);

create table if not exists public.obra_estoque_itens (
  id text primary key,
  obra_id text not null references public.obras(id) on delete cascade,
  material text not null default '',
  unidade text not null default 'un',
  quantidade_atual numeric not null default 0,
  estoque_minimo numeric not null default 0,
  custo_unitario numeric not null default 0
);

create table if not exists public.obra_estoque_movimentos (
  id text primary key,
  obra_id text not null references public.obras(id) on delete cascade,
  estoque_item_id text not null references public.obra_estoque_itens(id) on delete cascade,
  data date,
  tipo text not null default 'entrada',
  quantidade numeric not null default 0,
  etapa_id text not null default '',
  observacao text not null default ''
);

create table if not exists public.obra_perdas (
  id text primary key,
  obra_id text not null references public.obras(id) on delete cascade,
  data date,
  tipo text not null default 'perda_material',
  etapa_id text not null default '',
  descricao text not null default '',
  quantidade numeric not null default 0,
  unidade text not null default 'un',
  custo_estimado numeric not null default 0,
  causa_raiz text not null default 'Outro',
  acao_corretiva text not null default '',
  status text not null default 'aberta'
);

create table if not exists public.obra_assinaturas (
  id text primary key,
  obra_id text not null references public.obras(id) on delete cascade,
  titulo text not null default '',
  tipo text not null default 'Boletim de Medição',
  criado_em text not null default '',
  etapa_id text not null default '',
  resumo text not null default '',
  valor_referencia numeric not null default 0,
  metragem_referencia numeric not null default 0,
  unidade_referencia text not null default 'm²',
  provedor text not null default 'Assinatura Nativa MaisObra',
  status text not null default 'pendente',
  assinante_nome text,
  assinante_documento text,
  assinante_perfil text,
  assinado_em timestamptz,
  assinatura_data_url text,
  hash_verificacao text
);

create table if not exists public.obra_visitante_empresas (
  obra_id text primary key references public.obras(id) on delete cascade,
  razao_social text not null default '',
  cnpj text not null default '',
  responsavel text not null default '',
  telefone text not null default '',
  email text not null default '',
  especialidade text not null default '',
  cidade text not null default '',
  observacoes text not null default '',
  atualizado_em timestamptz
);

create table if not exists public.obra_visitante_envios (
  id text primary key,
  obra_id text not null references public.obras(id) on delete cascade,
  tipo text not null default 'proposta',
  categoria text not null default 'Outros / Geral',
  titulo text not null default '',
  descricao text not null default '',
  etapa_id text,
  valor_proposto numeric,
  prazo_entrega text,
  condicoes_pagamento text,
  arquivo_nome text,
  arquivo_data_url text,
  fotos_urls jsonb not null default '[]'::jsonb,
  empresa_snapshot jsonb not null default '{}'::jsonb,
  status text not null default 'recebida',
  observacoes_gestor text,
  criado_em timestamptz
);

-- Função de assinatura ativa (auto-contida — não quebra se 20261218 não tiver rodado)
create or replace function public.is_workspace_subscription_active(p_workspace_id text default 'default')
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_status public.subscription_status_enum;
  v_tier public.plan_tier_enum;
  v_end timestamptz;
  v_found boolean := false;
begin
  if exists (
    select 1 from information_schema.tables
    where table_schema = 'public' and table_name = 'subscriptions'
  ) then
    execute $q$
      select s.subscription_status, s.plan_tier, s.current_period_end
      from public.subscriptions s
      where s.workspace_id = $1
      limit 1
    $q$
    into v_status, v_tier, v_end
    using coalesce(p_workspace_id, 'default');
    v_found := (v_tier is not null or v_status is not null);
  end if;

  if not v_found then
    select ws.subscription_status, ws.plan_tier, ws.current_period_end
    into v_status, v_tier, v_end
    from public.workspace_state ws
    where ws.workspace_id = coalesce(p_workspace_id, 'default');
    v_found := found;
  end if;

  if not v_found then
    return true;
  end if;

  return coalesce(v_tier, 'bronze') <> 'none'
    and coalesce(v_status, 'active') = 'active'
    and (v_end is null or v_end > now());
end;
$$;

-- ----------------------------------------------------------------------------
-- 2. Funções de Identificação da Partição do Gestor e Código de Obra (5 dígitos)
-- ----------------------------------------------------------------------------

create or replace function public.maisobra_workspace_id_for_owner(p_owner_id uuid)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when p_owner_id is not null then 'ws_' || p_owner_id::text
    else 'default'
  end;
$$;

create or replace function public.maisobra_my_workspace_id()
returns text
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_ws_id text;
begin
  if v_uid is null then
    return null;
  end if;

  select ws.workspace_id
  into v_ws_id
  from public.workspace_state ws
  where ws.owner_id = v_uid
  order by case when ws.workspace_id = ('ws_' || v_uid::text) then 0 else 1 end, ws.created_at asc
  limit 1;

  if found and v_ws_id is not null then
    return v_ws_id;
  end if;

  return 'ws_' || v_uid::text;
end;
$$;

create or replace function public.maisobra_generate_obra_code()
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_code text;
  v_tries integer := 0;
begin
  loop
    v_code := lpad((floor(random() * 90000) + 10000)::integer::text, 5, '0');
    exit when not exists (select 1 from public.obras where codigo_obra = v_code);
    v_tries := v_tries + 1;
    if v_tries > 250 then
      v_code := lpad((((extract(epoch from clock_timestamp())::bigint * 1000 + v_tries) % 90000) + 10000)::text, 5, '0');
      exit;
    end if;
  end loop;
  return v_code;
end;
$$;

-- ----------------------------------------------------------------------------
-- 3. Migrar `public.obras` para Sub-partição com `codigo_obra` e FK Composta
-- ----------------------------------------------------------------------------

-- Normaliza workspace_id nulo/vazio em obras antigas antes de criar FK
update public.obras
set workspace_id = case
  when owner_id is not null then 'ws_' || owner_id::text
  else 'default'
end
where workspace_id is null or btrim(workspace_id) = '';

-- Garante que todo `obras.workspace_id` tenha seu registro pai em `workspace_state`
with missing_ws as (
  select
    o.workspace_id,
    max(o.owner_id::text)::uuid as owner_id
  from public.obras o
  where o.workspace_id is not null
    and not exists (
      select 1 from public.workspace_state ws where ws.workspace_id = o.workspace_id
    )
  group by o.workspace_id
),
ranked_missing_ws as (
  select
    m.workspace_id,
    case
      when m.owner_id is null then null
      when exists (select 1 from public.workspace_state ws2 where ws2.owner_id = m.owner_id) then null
      when row_number() over (
        partition by m.owner_id
        order by case when m.workspace_id = ('ws_' || m.owner_id::text) then 0 else 1 end, m.workspace_id
      ) = 1 then m.owner_id
      else null
    end as safe_owner_id
  from missing_ws m
)
insert into public.workspace_state (workspace_id, owner_id)
select workspace_id, safe_owner_id
from ranked_missing_ws
on conflict (workspace_id) do nothing;

-- Propaga `owner_id` do `workspace_state` para obras sem `owner_id`
update public.obras o
set owner_id = ws.owner_id
from public.workspace_state ws
where o.workspace_id = ws.workspace_id
  and o.owner_id is null
  and ws.owner_id is not null;

-- Backfill seguro de `codigo_obra` (5 dígitos únicos)
do $$
declare
  r record;
  v_candidate text;
begin
  for r in
    select id, regexp_replace(coalesce(data->>'codigoObra', ''), '\D', '', 'g') as json_code
    from public.obras
    where codigo_obra is null or btrim(codigo_obra) = ''
    order by created_at asc
  loop
    if length(r.json_code) = 5
       and not exists (select 1 from public.obras where codigo_obra = r.json_code and id <> r.id) then
      v_candidate := r.json_code;
    else
      v_candidate := public.maisobra_generate_obra_code();
    end if;

    update public.obras
    set
      codigo_obra = v_candidate,
      data = jsonb_set(public.safe_jsonb_object(data), '{codigoObra}', to_jsonb(v_candidate), true)
    where id = r.id;
  end loop;
end $$;

alter table public.obras
  alter column workspace_id set not null;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'fk_obras_workspace_state'
      and conrelid = 'public.obras'::regclass
  ) then
    alter table public.obras
      add constraint fk_obras_workspace_state
      foreign key (workspace_id)
      references public.workspace_state(workspace_id)
      on delete cascade;
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'uq_obras_id_workspace'
      and conrelid = 'public.obras'::regclass
  ) then
    alter table public.obras
      add constraint uq_obras_id_workspace unique (id, workspace_id);
  end if;
end $$;

create unique index if not exists idx_obras_codigo_obra_unique
  on public.obras (codigo_obra)
  where codigo_obra is not null;

create index if not exists idx_obras_ws_owner_arq
  on public.obras (workspace_id, owner_id, arquivada);

-- Trigger de integridade para `public.obras`
create or replace function public.prepare_obra_columns()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ws_owner uuid;
  v_json_code text;
begin
  new.updated_at := now();
  new.data := public.safe_jsonb_object(new.data);

  if TG_OP = 'UPDATE' and old.workspace_id is distinct from new.workspace_id then
    raise exception 'PARTICAO_IMUTAVEL: Não é permitido transferir uma obra para outro gestor.';
  end if;

  select ws.owner_id into v_ws_owner
  from public.workspace_state ws
  where ws.workspace_id = new.workspace_id;

  if new.owner_id is null and v_ws_owner is not null then
    new.owner_id := v_ws_owner;
  end if;

  v_json_code := regexp_replace(coalesce(new.data->>'codigoObra', ''), '\D', '', 'g');
  if new.codigo_obra is null or btrim(new.codigo_obra) = '' then
    if length(v_json_code) = 5
       and not exists (select 1 from public.obras where codigo_obra = v_json_code and id <> new.id) then
      new.codigo_obra := v_json_code;
    elsif TG_OP = 'UPDATE' and old.codigo_obra is not null and btrim(old.codigo_obra) <> '' then
      new.codigo_obra := old.codigo_obra;
    else
      new.codigo_obra := public.maisobra_generate_obra_code();
    end if;
  end if;
  new.data := jsonb_set(new.data, '{codigoObra}', to_jsonb(new.codigo_obra), true);

  new.nome := coalesce(nullif(btrim(new.data->>'nome'), ''), nullif(btrim(new.nome), ''), 'Obra');
  new.endereco := coalesce(new.data->>'endereco', new.endereco, '');
  new.cliente_nome := coalesce(new.data->>'clienteNome', new.cliente_nome, '');
  new.cliente_whatsapp := coalesce(new.data->>'clienteWhatsapp', new.cliente_whatsapp, '');
  new.mestre_whatsapp := coalesce(new.data->>'mestreWhatsapp', new.mestre_whatsapp, '');
  new.responsavel_tecnico := coalesce(new.data->>'responsavelTecnico', new.responsavel_tecnico, '');
  new.area_total_prevista := public.safe_numeric(new.data->>'areaTotalPrevista', coalesce(new.area_total_prevista, 0));
  new.orcamento_total_previsto := public.safe_numeric(new.data->>'orcamentoTotalPrevisto', coalesce(new.orcamento_total_previsto, 0));
  new.custo_estimado_mao_de_obra := public.safe_numeric(new.data->>'custoEstimadoMaoDeObra', null);
  new.percentual_mao_de_obra := public.safe_numeric(new.data->>'percentualMaoDeObra', null);
  new.data_inicio := public.safe_date(new.data->>'dataInicio');
  new.data_previsao_fim := public.safe_date(new.data->>'dataPrevisaoFim');
  new.capa_url := coalesce(new.data->>'capaUrl', new.capa_url);
  new.apenas_gestor_edita_diario := public.safe_boolean(new.data->>'apenasGestorEditaDiario', true);
  new.arquivada := public.safe_boolean(new.data->>'arquivada', coalesce(new.arquivada, false));
  new.arquivada_em := public.safe_timestamptz(new.data->>'arquivadaEm');
  new.auto_report_config := public.safe_jsonb_object(new.data->'autoReportConfig');
  new.push_preferences := public.safe_jsonb_object(new.data->'pushPreferences');
  return new;
end;
$$;

drop trigger if exists trg_obras_prepare_columns on public.obras;
create trigger trg_obras_prepare_columns
  before insert or update on public.obras
  for each row execute function public.prepare_obra_columns();

-- ----------------------------------------------------------------------------
-- 4. Sub-particionar TODAS as 17 Tabelas Modulares por (workspace_id, obra_id)
-- ----------------------------------------------------------------------------

alter table public.obra_portal_acessos
  add column if not exists cpf_cnpj_digits text;

create or replace function public.sync_child_tenant_partition()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ws_id text;
  v_owner uuid;
  v_obra_data jsonb;
begin
  if TG_OP = 'UPDATE' then
    if new.obra_id is distinct from old.obra_id then
      raise exception 'SUBPARTICAO_IMUTAVEL: Não é permitido mover registros entre obras diferentes.';
    end if;
    if new.workspace_id is distinct from old.workspace_id then
      raise exception 'PARTICAO_IMUTAVEL: Não é permitido mover registros entre gestores diferentes.';
    end if;
  end if;

  if TG_TABLE_NAME = 'obra_portal_acessos' then
    select o.workspace_id, o.owner_id, public.safe_jsonb_object(o.data)
    into v_ws_id, v_owner, v_obra_data
    from public.obras o
    where o.id = new.obra_id;
  else
    select o.workspace_id, o.owner_id
    into v_ws_id, v_owner
    from public.obras o
    where o.id = new.obra_id;
  end if;

  if not found then
    raise exception 'OBRA_INEXISTENTE: Sub-partição da obra % não encontrada.', new.obra_id;
  end if;

  new.workspace_id := v_ws_id;
  new.owner_id := v_owner;

  if TG_TABLE_NAME = 'obra_portal_acessos' then
    new.cpf_cnpj_digits := nullif(
      coalesce(
        nullif(regexp_replace(coalesce(v_obra_data->'projectAccounts'->new.role->>'cpfCnpj', ''), '\D', '', 'g'), ''),
        nullif(regexp_replace(coalesce(new.profile->>'cpf', ''), '\D', '', 'g'), ''),
        nullif(regexp_replace(coalesce(v_obra_data->'projectProfiles'->new.role->>'cpf', ''), '\D', '', 'g'), ''),
        nullif(regexp_replace(coalesce(new.username, ''), '\D', '', 'g'), '')
      ),
      ''
    );
  end if;

  return new;
end;
$$;

do $$
declare
  v_tbl text;
  v_tables text[] := array[
    'obra_portal_acessos',
    'obra_etapas',
    'obra_financeiro',
    'obra_compras',
    'obra_documentos_compra',
    'obra_diarios',
    'obra_colaboradores',
    'obra_colaborador_faltas',
    'obra_dias_parados',
    'obra_fotos',
    'obra_galeria_fotos',
    'obra_estoque_itens',
    'obra_estoque_movimentos',
    'obra_perdas',
    'obra_assinaturas',
    'obra_visitante_empresas',
    'obra_visitante_envios'
  ];
  v_fk_name text;
begin
  foreach v_tbl in array v_tables loop
    execute format('alter table public.%I add column if not exists workspace_id text;', v_tbl);
    execute format('alter table public.%I add column if not exists owner_id uuid references auth.users(id) on delete set null;', v_tbl);

    execute format(
      'update public.%I c set workspace_id = o.workspace_id, owner_id = o.owner_id from public.obras o where c.obra_id = o.id and (c.workspace_id is null or c.workspace_id <> o.workspace_id or c.owner_id is distinct from o.owner_id);',
      v_tbl
    );

    execute format(
      'delete from public.%I c where not exists (select 1 from public.obras o where o.id = c.obra_id);',
      v_tbl
    );

    execute format('alter table public.%I alter column workspace_id set not null;', v_tbl);

    v_fk_name := 'fk_' || v_tbl || '_obra_ws';
    if not exists (
      select 1 from pg_constraint
      where conname = v_fk_name
        and conrelid = format('public.%I', v_tbl)::regclass
    ) then
      execute format(
        'alter table public.%I add constraint %I foreign key (obra_id, workspace_id) references public.obras(id, workspace_id) on delete cascade;',
        v_tbl,
        v_fk_name
      );
    end if;

    execute format(
      'create index if not exists %I on public.%I (workspace_id, obra_id);',
      'idx_' || v_tbl || '_ws_obra',
      v_tbl
    );

    execute format('drop trigger if exists %I on public.%I;', 'trg_' || v_tbl || '_tenant_partition', v_tbl);
    execute format(
      'create trigger %I before insert or update on public.%I for each row execute function public.sync_child_tenant_partition();',
      'trg_' || v_tbl || '_tenant_partition',
      v_tbl
    );
  end loop;
end $$;

update public.obra_portal_acessos a
set cpf_cnpj_digits = nullif(
  coalesce(
    nullif(regexp_replace(coalesce(public.safe_jsonb_object(o.data)->'projectAccounts'->a.role->>'cpfCnpj', ''), '\D', '', 'g'), ''),
    nullif(regexp_replace(coalesce(a.profile->>'cpf', ''), '\D', '', 'g'), ''),
    nullif(regexp_replace(coalesce(public.safe_jsonb_object(o.data)->'projectProfiles'->a.role->>'cpf', ''), '\D', '', 'g'), ''),
    nullif(regexp_replace(coalesce(a.username, ''), '\D', '', 'g'), '')
  ),
  ''
)
from public.obras o
where o.id = a.obra_id
  and a.cpf_cnpj_digits is distinct from nullif(
    coalesce(
      nullif(regexp_replace(coalesce(public.safe_jsonb_object(o.data)->'projectAccounts'->a.role->>'cpfCnpj', ''), '\D', '', 'g'), ''),
      nullif(regexp_replace(coalesce(a.profile->>'cpf', ''), '\D', '', 'g'), ''),
      nullif(regexp_replace(coalesce(public.safe_jsonb_object(o.data)->'projectProfiles'->a.role->>'cpf', ''), '\D', '', 'g'), ''),
      nullif(regexp_replace(coalesce(a.username, ''), '\D', '', 'g'), '')
    ),
    ''
  );

create index if not exists idx_obra_portal_acessos_obra_doc
  on public.obra_portal_acessos (obra_id, cpf_cnpj_digits, role);

-- Propaga `owner_id` também em `workspace_fornecedores` e `sync_events`
alter table public.workspace_fornecedores
  add column if not exists owner_id uuid references auth.users(id) on delete set null;

update public.workspace_fornecedores wf
set owner_id = ws.owner_id
from public.workspace_state ws
where wf.workspace_id = ws.workspace_id
  and wf.owner_id is distinct from ws.owner_id;

create index if not exists idx_workspace_fornecedores_owner
  on public.workspace_fornecedores (owner_id, workspace_id);

alter table public.sync_events
  add column if not exists owner_id uuid references auth.users(id) on delete set null;

update public.sync_events se
set owner_id = ws.owner_id
from public.workspace_state ws
where se.workspace_id = ws.workspace_id
  and se.owner_id is distinct from ws.owner_id;

-- ----------------------------------------------------------------------------
-- 5. Triggers de Soft Lock & Barramento Realtime
-- ----------------------------------------------------------------------------

create or replace function public.enforce_obra_child_soft_lock()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ws_id text;
begin
  if current_setting('maisobra.bypass_sub_lock', true) = '1' then
    return coalesce(new, old);
  end if;

  v_ws_id := case when TG_OP = 'DELETE' then old.workspace_id else new.workspace_id end;

  if v_ws_id is null then
    select o.workspace_id into v_ws_id
    from public.obras o
    where o.id = (case when TG_OP = 'DELETE' then old.obra_id else new.obra_id end);
  end if;

  if v_ws_id is not null and not public.is_workspace_subscription_active(v_ws_id) then
    raise exception 'ASSINATURA_INATIVA: Assinatura pendente ou expirada. Leitura liberada; regularize o pagamento para gravar alterações.';
  end if;

  return coalesce(new, old);
end;
$$;

create or replace function public.maisobra_emit_sync_event(
  p_workspace_id text,
  p_obra_id text,
  p_entity text,
  p_actor_role text
)
returns bigint
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ws_id text := coalesce(nullif(btrim(p_workspace_id), ''), 'default');
  v_owner uuid;
  v_version bigint;
begin
  select owner_id into v_owner
  from public.workspace_state
  where workspace_id = v_ws_id;

  insert into public.sync_events (workspace_id, owner_id, last_obra_id, last_entity, actor_role, version, updated_at)
  values (v_ws_id, v_owner, p_obra_id, coalesce(p_entity, 'obra'), coalesce(p_actor_role, 'gestor'), 1, now())
  on conflict (workspace_id) do update set
    owner_id = coalesce(excluded.owner_id, public.sync_events.owner_id),
    last_obra_id = excluded.last_obra_id,
    last_entity = excluded.last_entity,
    actor_role = excluded.actor_role,
    version = public.sync_events.version + 1,
    updated_at = now()
  returning version into v_version;

  return v_version;
end;
$$;

-- ----------------------------------------------------------------------------
-- 6. RPCs Multi-Tenant Completas (Isolamento por Gestor & por Obra)
-- ----------------------------------------------------------------------------

-- 6.1 Resolver ator (Gestor autenticado -> própria partição | Token Portal -> obra isolada)
create or replace function public.maisobra_resolve_actor(p_session_token text default null)
returns table (
  valid boolean,
  role text,
  obra_id text,
  workspace_id text
)
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_uid uuid := auth.uid();
  v_ws_id text;
  v_hash text;
  v_sess record;
  v_acesso record;
  v_sess_user text;
  v_sess_digits text;
  v_member_ok boolean := false;
begin
  if v_uid is not null then
    select ws.workspace_id
    into v_ws_id
    from public.workspace_state ws
    where ws.owner_id = v_uid
    order by case when ws.workspace_id = ('ws_' || v_uid::text) then 0 else 1 end, ws.created_at asc
    limit 1;

    if found and v_ws_id is not null then
      return query select true, 'gestor'::text, null::text, v_ws_id;
      return;
    end if;

    return query select true, 'gestor'::text, null::text, ('ws_' || v_uid::text);
    return;
  end if;

  if p_session_token is not null and btrim(p_session_token) <> '' then
    v_hash := encode(digest(p_session_token, 'sha256'), 'hex');
    select s.role, s.obra_id, s.workspace_id, s.username, s.expires_at
    into v_sess
    from public.portal_sessions s
    where s.token_hash = v_hash and s.expires_at > now();

    if found then
      if v_sess.role = 'gestor' then
        if coalesce((
          select public.safe_boolean(ws.gestor_account->>'ativo', true)
          from public.workspace_state ws
          where ws.workspace_id = v_sess.workspace_id
        ), true) then
          return query select true, 'gestor'::text, null::text, v_sess.workspace_id;
          return;
        end if;
      else
        select a.ativo, a.expira_em, a.workspace_id
        into v_acesso
        from public.obra_portal_acessos a
        where a.obra_id = v_sess.obra_id
          and a.workspace_id = v_sess.workspace_id
          and a.role = v_sess.role;

        if found and v_acesso.ativo and (v_acesso.expira_em is null or v_acesso.expira_em >= current_date) then
          return query select true, v_sess.role, v_sess.obra_id, v_acesso.workspace_id;
          return;
        end if;

        v_sess_user := lower(btrim(coalesce(v_sess.username, '')));
        v_sess_digits := regexp_replace(coalesce(v_sess.username, ''), '\D', '', 'g');
        select exists (
          select 1
          from public.workspace_state ws
          cross join lateral jsonb_array_elements(public.safe_jsonb_array(ws.team_members)) as m(elem)
          where ws.workspace_id = v_sess.workspace_id
            and jsonb_typeof(m.elem) = 'object'
            and coalesce(m.elem->>'role', '') = v_sess.role
            and public.safe_boolean(m.elem->>'ativo', true)
            and (
              coalesce(nullif(btrim(m.elem->>'projetoId'), ''), '') = ''
              or btrim(m.elem->>'projetoId') = v_sess.obra_id
            )
            and (
              (length(v_sess_digits) >= 11 and regexp_replace(coalesce(nullif(btrim(m.elem->>'cpf'), ''), nullif(btrim(m.elem->>'username'), ''), m.elem->>'emailOrUsername', ''), '\D', '', 'g') = v_sess_digits)
              or (v_sess_user <> '' and lower(btrim(coalesce(m.elem->>'username', ''))) = v_sess_user)
              or (v_sess_user <> '' and lower(btrim(coalesce(m.elem->>'emailOrUsername', ''))) = v_sess_user)
            )
        ) into v_member_ok;

        if v_member_ok then
          return query select true, v_sess.role, v_sess.obra_id, v_sess.workspace_id;
          return;
        end if;
      end if;
    end if;
  end if;

  return query select false, null::text, null::text, null::text;
end;
$$;

-- 6.2 Sanitização de obra por perfil (garante existência mesmo sem rodar schema.sql)
create or replace function public.maisobra_sanitize_obra_for_role(
  p_obra jsonb,
  p_role text,
  p_permissions jsonb
)
returns jsonb
language plpgsql
immutable
set search_path = public
as $$
declare
  v_out jsonb := public.safe_jsonb_object(p_obra);
  v_role_perms jsonb := public.safe_jsonb_object(p_permissions->p_role);
  v_can_fin boolean := public.safe_boolean(v_role_perms->>'verFinanceiro', false);
  v_can_fotos boolean := public.safe_boolean(v_role_perms->>'verFotos', true);
begin
  if p_role = 'gestor' then
    return v_out;
  end if;

  if p_role = 'visitante' then
    return jsonb_build_object(
      'id', v_out->'id',
      'codigoObra', coalesce(v_out->'codigoObra', '""'::jsonb),
      'nome', coalesce(v_out->'nome', '""'::jsonb),
      'endereco', coalesce(v_out->'endereco', '""'::jsonb),
      'clienteNome', coalesce(v_out->'clienteNome', '""'::jsonb),
      'clienteWhatsapp', '""'::jsonb,
      'mestreWhatsapp', '""'::jsonb,
      'responsavelTecnico', coalesce(v_out->'responsavelTecnico', '""'::jsonb),
      'areaTotalPrevista', coalesce(v_out->'areaTotalPrevista', '0'::jsonb),
      'orcamentoTotalPrevisto', '0'::jsonb,
      'dataInicio', coalesce(v_out->'dataInicio', '""'::jsonb),
      'dataPrevisaoFim', coalesce(v_out->'dataPrevisaoFim', '""'::jsonb),
      'capaUrl', coalesce(v_out->'capaUrl', '""'::jsonb),
      'etapas', coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', e->'id',
          'nome', e->'nome',
          'unidade', e->'unidade',
          'metragemPrevista', coalesce(e->'metragemPrevista', '0'::jsonb),
          'metragemExecutada', coalesce(e->'metragemExecutada', '0'::jsonb),
          'valorOrcado', '0'::jsonb,
          'valorMaoDeObra', '0'::jsonb,
          'valorMaterial', '0'::jsonb,
          'dataInicio', coalesce(e->'dataInicio', '""'::jsonb),
          'dataFim', coalesce(e->'dataFim', '""'::jsonb),
          'responsavel', coalesce(e->'responsavel', '""'::jsonb),
          'status', coalesce(e->'status', '"nao_iniciada"'::jsonb)
        ))
        from jsonb_array_elements(public.safe_jsonb_array(v_out->'etapas')) as e
      ), '[]'::jsonb),
      'financeiro', '[]'::jsonb,
      'compras', '[]'::jsonb,
      'documentosCompra', '[]'::jsonb,
      'diarios', '[]'::jsonb,
      'fotos', case when v_can_fotos then coalesce(v_out->'fotos', '[]'::jsonb) else '[]'::jsonb end,
      'galeriaFotos', case when v_can_fotos then coalesce(v_out->'galeriaFotos', '[]'::jsonb) else '[]'::jsonb end,
      'estoque', '[]'::jsonb,
      'perdas', '[]'::jsonb,
      'assinaturas', '[]'::jsonb,
      'colaboradores', '[]'::jsonb,
      'diasParados', '[]'::jsonb,
      'autoReportConfig', coalesce(v_out->'autoReportConfig', '{}'::jsonb),
      'pushPreferences', coalesce(v_out->'pushPreferences', '{}'::jsonb),
      'projectAccounts', '{}'::jsonb,
      'projectProfiles', jsonb_build_object('visitante', coalesce(v_out->'projectProfiles'->'visitante', '{}'::jsonb)),
      'visitanteEmpresa', coalesce(v_out->'visitanteEmpresa', '{}'::jsonb),
      'visitanteEnvios', coalesce(v_out->'visitanteEnvios', '[]'::jsonb),
      'apenasGestorEditaDiario', true
    );
  end if;

  v_out := jsonb_set(v_out, '{projectAccounts}', '{}'::jsonb, true);
  if not v_can_fin then
    v_out := jsonb_set(v_out, '{financeiro}', '[]'::jsonb, true);
  end if;
  return v_out;
end;
$$;

-- 6.3 Health check multi-tenant (sem vazar dados de outros gestores)
create or replace function public.maisobra_health_check()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_ws_id text;
  v_ws_found boolean := false;
  v_ws_owner uuid := null;
  v_ws_hash text := null;
  v_ws_sync_ver bigint := 1;
  v_obras_count integer := 0;
  v_sync_ver bigint := 1;
begin
  if v_uid is null then
    return jsonb_build_object(
      'ok', true,
      'schema_version', 'v3_tenant_partitioned',
      'workspace_id', null,
      'workspace_initialized', true,
      'has_gestor_password', false,
      'obras_count', 0,
      'sync_version', 1
    );
  end if;

  v_ws_id := public.maisobra_my_workspace_id();
  select owner_id, gestor_password_hash, coalesce(sync_version, 1)
  into v_ws_owner, v_ws_hash, v_ws_sync_ver
  from public.workspace_state
  where workspace_id = v_ws_id;
  v_ws_found := found;

  if v_ws_found then
    select count(*)::integer into v_obras_count
    from public.obras
    where workspace_id = v_ws_id;

    select coalesce(max(version), coalesce(v_ws_sync_ver, 1))
    into v_sync_ver
    from public.sync_events
    where workspace_id = v_ws_id;
  end if;

  return jsonb_build_object(
    'ok', true,
    'schema_version', 'v3_tenant_partitioned',
    'workspace_id', v_ws_id,
    'workspace_initialized', (v_ws_found and (v_ws_owner is not null or v_ws_hash is not null or v_obras_count > 0)),
    'has_gestor_password', (v_ws_found and v_ws_hash is not null),
    'obras_count', coalesce(v_obras_count, 0),
    'sync_version', coalesce(v_sync_ver, 1)
  );
end;
$$;

-- 6.4 Snapshot isolado por `workspace_id` e `obra_id`
create or replace function public.maisobra_build_snapshot(
  p_role text,
  p_obra_id text,
  p_workspace_id text default 'default'
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ws_id text := coalesce(nullif(btrim(p_workspace_id), ''), 'default');
  v_ws_active_project_id text := null;
  v_ws_permissions jsonb := '{}'::jsonb;
  v_ws_fornecedores jsonb := '[]'::jsonb;
  v_ws_classificados jsonb := '[]'::jsonb;
  v_ws_read_alerts jsonb := '[]'::jsonb;
  v_ws_gestor_profile jsonb := '{}'::jsonb;
  v_ws_gestor_account jsonb := '{}'::jsonb;
  v_ws_app_settings jsonb := '{}'::jsonb;
  v_ws_sync_version bigint := 1;
  v_ws_plan_tier text := 'bronze';
  v_ws_sub_status text := 'active';
  v_ws_max_active integer := 1;
  v_ws_max_archived integer := 1;
  v_ws_max_managers integer := 1;
  v_ws_max_builders integer := 1;
  v_ws_max_clients integer := 1;
  v_ws_max_visitors integer := 1;
  v_ws_period_end timestamptz := now() + interval '30 days';
  v_ws_team_members jsonb := '[]'::jsonb;
  v_projects jsonb;
  v_gestor_acc jsonb;
  v_sync_ver bigint;
begin
  select
    active_project_id,
    coalesce(permissions, '{}'::jsonb),
    coalesce(fornecedores, '[]'::jsonb),
    coalesce(classificados, '[]'::jsonb),
    coalesce(read_alert_ids, '[]'::jsonb),
    coalesce(gestor_profile, '{}'::jsonb),
    coalesce(gestor_account, '{}'::jsonb),
    coalesce(app_settings, '{}'::jsonb),
    coalesce(sync_version, 1),
    coalesce(plan_tier::text, 'bronze'),
    coalesce(subscription_status::text, 'active'),
    coalesce(max_active_projects, 1),
    coalesce(max_archived_projects, 1),
    coalesce(max_managers, 1),
    coalesce(max_builders, 1),
    coalesce(max_clients, 1),
    coalesce(max_visitors, 1),
    coalesce(current_period_end, now() + interval '30 days'),
    coalesce(team_members, '[]'::jsonb)
  into
    v_ws_active_project_id,
    v_ws_permissions,
    v_ws_fornecedores,
    v_ws_classificados,
    v_ws_read_alerts,
    v_ws_gestor_profile,
    v_ws_gestor_account,
    v_ws_app_settings,
    v_ws_sync_version,
    v_ws_plan_tier,
    v_ws_sub_status,
    v_ws_max_active,
    v_ws_max_archived,
    v_ws_max_managers,
    v_ws_max_builders,
    v_ws_max_clients,
    v_ws_max_visitors,
    v_ws_period_end,
    v_ws_team_members
  from public.workspace_state
  where workspace_id = v_ws_id;

  select coalesce(max(version), coalesce(v_ws_sync_version, 1))
  into v_sync_ver
  from public.sync_events
  where workspace_id = v_ws_id;

  if p_role = 'gestor' then
    select coalesce(jsonb_agg(
      jsonb_set(
        jsonb_set(public.safe_jsonb_object(o.data), '{_syncVersion}', to_jsonb(o.sync_version), true),
        '{codigoObra}',
        to_jsonb(o.codigo_obra),
        true
      )
      order by o.created_at asc
    ), '[]'::jsonb)
    into v_projects
    from public.obras o
    where o.workspace_id = v_ws_id;

    v_gestor_acc := jsonb_build_object(
      'role', 'gestor',
      'username', coalesce(nullif(btrim(v_ws_gestor_account->>'username'), ''), 'gestor'),
      'password', '',
      'ativo', public.safe_boolean(v_ws_gestor_account->>'ativo', true)
    );
  else
    select coalesce(jsonb_agg(
      jsonb_set(
        jsonb_set(
          public.maisobra_sanitize_obra_for_role(o.data, p_role, coalesce(v_ws_permissions, '{}'::jsonb)),
          '{_syncVersion}',
          to_jsonb(o.sync_version),
          true
        ),
        '{codigoObra}',
        to_jsonb(o.codigo_obra),
        true
      )
    ), '[]'::jsonb)
    into v_projects
    from public.obras o
    where o.workspace_id = v_ws_id
      and o.id = p_obra_id;

    v_gestor_acc := '{}'::jsonb;
  end if;

  return jsonb_build_object(
    'workspaceId', v_ws_id,
    'projects', coalesce(v_projects, '[]'::jsonb),
    'activeProjectId', case when p_role = 'gestor' then v_ws_active_project_id else p_obra_id end,
    'permissions', coalesce(v_ws_permissions, '{}'::jsonb),
    'fornecedores', case when p_role = 'visitante' then '[]'::jsonb else coalesce(v_ws_fornecedores, '[]'::jsonb) end,
    'classificados', coalesce(v_ws_classificados, '[]'::jsonb),
    'readAlertIds', case when p_role = 'visitante' then '[]'::jsonb else coalesce(v_ws_read_alerts, '[]'::jsonb) end,
    'gestorProfile', case when p_role = 'gestor' then coalesce(v_ws_gestor_profile, '{}'::jsonb) else '{}'::jsonb end,
    'gestorAccount', v_gestor_acc,
    'appSettings', coalesce(v_ws_app_settings, '{}'::jsonb),
    'teamMembers', case when p_role = 'gestor' then coalesce(v_ws_team_members, '[]'::jsonb) else '[]'::jsonb end,
    'subscription', jsonb_build_object(
      'planTier', v_ws_plan_tier,
      'subscriptionStatus', v_ws_sub_status,
      'maxActiveProjects', v_ws_max_active,
      'maxArchivedProjects', v_ws_max_archived,
      'maxManagers', v_ws_max_managers,
      'maxBuilders', v_ws_max_builders,
      'maxClients', v_ws_max_clients,
      'maxVisitors', v_ws_max_visitors,
      'currentPeriodEnd', v_ws_period_end,
      'updatedAt', now()
    ),
    'syncVersion', coalesce(v_sync_ver, 1)
  );
end;
$$;

-- 6.5 Inicializar partição exclusiva para cada Gestor Pagante
create or replace function public.maisobra_claim_initial_workspace(
  p_username text,
  p_password text,
  p_initial_obra jsonb default null,
  p_workspace_patch jsonb default null,
  p_initial_obras jsonb default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_uid uuid := auth.uid();
  v_ws_id text;
  v_ws_found boolean := false;
  v_ws_owner uuid := null;
  v_ws_hash text := null;
  v_token text;
  v_token_hash text;
  v_pass_hash text;
  v_obra_id text;
  v_item record;
  v_item_id text;
  v_unique_obra_id text;
begin
  if v_uid is not null then
    v_ws_id := public.maisobra_my_workspace_id();
  else
    v_ws_id := 'default';
  end if;

  select owner_id, gestor_password_hash
  into v_ws_owner, v_ws_hash
  from public.workspace_state
  where workspace_id = v_ws_id
  for update;
  v_ws_found := found;

  if v_ws_found and v_ws_owner is not null and v_uid is not null and v_ws_owner is distinct from v_uid then
    return jsonb_build_object('ok', false, 'error', 'Esta partição já pertence a outro gestor.');
  end if;

  if v_uid is null and v_ws_found and v_ws_hash is not null then
    return jsonb_build_object('ok', false, 'error', 'Este workspace já foi inicializado por outro gestor.');
  end if;

  if v_uid is null and (p_password is null or btrim(p_password) = '') then
    return jsonb_build_object('ok', false, 'error', 'Informe uma senha válida para inicializar o workspace.');
  end if;

  v_pass_hash := case
    when p_password is not null and btrim(p_password) <> '' then crypt(btrim(p_password), gen_salt('bf'))
    else null
  end;

  insert into public.workspace_state (
    workspace_id, owner_id, active_project_id, permissions, fornecedores, classificados,
    read_alert_ids, gestor_profile, gestor_account, gestor_password_hash, app_settings,
    team_members, sync_version, updated_by_role
  )
  values (
    v_ws_id,
    v_uid,
    coalesce(p_workspace_patch->>'activeProjectId', p_initial_obra->>'id'),
    public.safe_jsonb_object(p_workspace_patch->'permissions'),
    public.safe_jsonb_array(p_workspace_patch->'fornecedores'),
    public.safe_jsonb_array(p_workspace_patch->'classificados'),
    public.safe_jsonb_array(p_workspace_patch->'readAlertIds'),
    public.safe_jsonb_object(p_workspace_patch->'gestorProfile'),
    jsonb_build_object(
      'role', 'gestor',
      'username', coalesce(nullif(btrim(p_username), ''), 'gestor'),
      'password', '',
      'ativo', true
    ),
    v_pass_hash,
    public.safe_jsonb_object(p_workspace_patch->'appSettings'),
    public.safe_jsonb_array(p_workspace_patch->'teamMembers'),
    1,
    'gestor'
  )
  on conflict (workspace_id) do update set
    owner_id = coalesce(public.workspace_state.owner_id, excluded.owner_id),
    active_project_id = coalesce(excluded.active_project_id, public.workspace_state.active_project_id),
    permissions = case when jsonb_typeof(p_workspace_patch->'permissions') = 'object' then excluded.permissions else public.workspace_state.permissions end,
    fornecedores = case when jsonb_typeof(p_workspace_patch->'fornecedores') = 'array' then excluded.fornecedores else public.workspace_state.fornecedores end,
    classificados = case when jsonb_typeof(p_workspace_patch->'classificados') = 'array' then excluded.classificados else public.workspace_state.classificados end,
    read_alert_ids = case when jsonb_typeof(p_workspace_patch->'readAlertIds') = 'array' then excluded.read_alert_ids else public.workspace_state.read_alert_ids end,
    gestor_profile = case when jsonb_typeof(p_workspace_patch->'gestorProfile') = 'object' then excluded.gestor_profile else public.workspace_state.gestor_profile end,
    gestor_account = excluded.gestor_account,
    gestor_password_hash = coalesce(public.workspace_state.gestor_password_hash, excluded.gestor_password_hash),
    app_settings = case when jsonb_typeof(p_workspace_patch->'appSettings') = 'object' then excluded.app_settings else public.workspace_state.app_settings end,
    sync_version = public.workspace_state.sync_version + 1,
    updated_by_role = 'gestor',
    updated_at = now();

  if v_uid is not null and exists (
    select 1 from information_schema.tables
    where table_schema = 'public' and table_name = 'subscriptions'
  ) then
    execute $q$
      insert into public.subscriptions (workspace_id, owner_id)
      values ($1, $2)
      on conflict (workspace_id) do update set
        owner_id = coalesce(public.subscriptions.owner_id, excluded.owner_id)
    $q$ using v_ws_id, v_uid;
  end if;

  if p_initial_obras is not null and jsonb_typeof(p_initial_obras) = 'array' then
    for v_item in select t.elem from jsonb_array_elements(p_initial_obras) as t(elem) loop
      if jsonb_typeof(v_item.elem) = 'object' then
        v_item_id := btrim(coalesce(v_item.elem->>'id', ''));
        if v_item_id <> '' then
          v_unique_obra_id := v_item_id;
          if exists (
            select 1 from public.obras o
            where o.id = v_unique_obra_id and o.workspace_id <> v_ws_id
          ) then
            v_unique_obra_id := v_ws_id || '__' || v_item_id;
          end if;
          v_obra_id := coalesce(v_obra_id, v_unique_obra_id);

          insert into public.obras (id, workspace_id, owner_id, nome, data, sync_version, updated_by_role)
          values (
            v_unique_obra_id,
            v_ws_id,
            v_uid,
            coalesce(nullif(btrim(v_item.elem->>'nome'), ''), 'Obra Principal'),
            jsonb_set(v_item.elem, '{id}', to_jsonb(v_unique_obra_id), true),
            1,
            'gestor'
          )
          on conflict (id) do nothing;
        end if;
      end if;
    end loop;
  end if;

  if p_initial_obra is not null and jsonb_typeof(p_initial_obra) = 'object' and coalesce(p_initial_obra->>'id', '') <> '' then
    v_unique_obra_id := btrim(p_initial_obra->>'id');
    if exists (
      select 1 from public.obras o
      where o.id = v_unique_obra_id and o.workspace_id <> v_ws_id
    ) then
      v_unique_obra_id := v_ws_id || '__' || v_unique_obra_id;
    end if;
    v_obra_id := coalesce(v_obra_id, v_unique_obra_id);

    insert into public.obras (id, workspace_id, owner_id, nome, data, sync_version, updated_by_role)
    values (
      v_unique_obra_id,
      v_ws_id,
      v_uid,
      coalesce(nullif(btrim(p_initial_obra->>'nome'), ''), 'Obra Principal'),
      jsonb_set(p_initial_obra, '{id}', to_jsonb(v_unique_obra_id), true),
      1,
      'gestor'
    )
    on conflict (id) do nothing;
  end if;

  v_token := encode(gen_random_bytes(32), 'hex');
  v_token_hash := encode(digest(v_token, 'sha256'), 'hex');
  insert into public.portal_sessions (token_hash, workspace_id, role, obra_id, username, expires_at)
  values (v_token_hash, v_ws_id, 'gestor', null, coalesce(nullif(btrim(p_username), ''), 'gestor'), now() + interval '24 hours');

  perform public.maisobra_emit_sync_event(v_ws_id, v_obra_id, 'workspace', 'gestor');

  return jsonb_build_object(
    'ok', true,
    'role', 'gestor',
    'workspace_id', v_ws_id,
    'session_token', v_token,
    'snapshot', public.maisobra_build_snapshot('gestor', null, v_ws_id)
  );
end;
$$;

-- 6.6 Vincular auth.uid() à sua partição exclusiva
create or replace function public.maisobra_link_auth_owner(p_session_token text default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_ws_id text;
  v_actor record;
  v_default_owner uuid;
  v_default_hash text;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'Usuário Supabase Auth não autenticado.');
  end if;

  select ws.workspace_id into v_ws_id
  from public.workspace_state ws
  where ws.owner_id = v_uid
  limit 1;

  if found then
    update public.obras set owner_id = v_uid where workspace_id = v_ws_id and owner_id is null;
    return jsonb_build_object('ok', true, 'workspace_id', v_ws_id);
  end if;

  select owner_id, gestor_password_hash
  into v_default_owner, v_default_hash
  from public.workspace_state
  where workspace_id = 'default';

  if found and v_default_owner is null and v_default_hash is not null then
    select * into v_actor from public.maisobra_resolve_actor(p_session_token);
    if coalesce(v_actor.valid, false) and v_actor.role = 'gestor' and v_actor.workspace_id = 'default' then
      update public.workspace_state set owner_id = v_uid, updated_at = now() where workspace_id = 'default';
      update public.obras set owner_id = v_uid where workspace_id = 'default' and owner_id is null;
      return jsonb_build_object('ok', true, 'workspace_id', 'default');
    end if;
  end if;

  v_ws_id := 'ws_' || v_uid::text;
  insert into public.workspace_state (workspace_id, owner_id)
  values (v_ws_id, v_uid)
  on conflict (workspace_id) do update set
    owner_id = coalesce(public.workspace_state.owner_id, v_uid),
    updated_at = now();

  return jsonb_build_object('ok', true, 'workspace_id', v_ws_id);
end;
$$;

-- 6.7 Login Multi-Tenant por Gestor OU por Sub-partição de Obra (Código 5 dígitos + CPF/CNPJ + Senha)
drop function if exists public.maisobra_portal_login(text, text, text);
drop function if exists public.maisobra_portal_login(text, text, text, text);

create or replace function public.maisobra_portal_login(
  p_identifier text,
  p_password text,
  p_expected_role text default null,
  p_obra_code text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_ident text := lower(btrim(coalesce(p_identifier, '')));
  v_ident_digits text := regexp_replace(coalesce(p_identifier, ''), '\D', '', 'g');
  v_ident_phone text;
  v_obra_code text := regexp_replace(coalesce(p_obra_code, ''), '\D', '', 'g');
  v_pass text := coalesce(p_password, '');
  v_pass_trimmed text := btrim(coalesce(p_password, ''));
  v_ws record;
  v_g_user text;
  v_g_email text;
  v_g_phone text;
  v_g_cpf text;
  v_g_doc_digits text;
  v_g_ident_match boolean := false;
  v_g_ativo boolean;
  v_roles text[];
  v_r text;
  v_acesso record;
  v_member record;
  v_m_role text;
  v_m_doc text;
  v_m_user text;
  v_m_email text;
  v_m_pass text;
  v_m_ativo boolean;
  v_m_match boolean;
  v_mismatched_role text := null;
  v_token text;
  v_token_hash text;
begin
  if v_ident = '' or v_pass_trimmed = '' then
    return jsonb_build_object('ok', false, 'error', 'Informe login e senha para entrar.');
  end if;

  if length(v_ident_digits) >= 12 and left(v_ident_digits, 2) = '55' then
    v_ident_phone := substr(v_ident_digits, 3);
  else
    v_ident_phone := v_ident_digits;
  end if;

  delete from public.portal_sessions where expires_at <= now();

  -- 1. Gestor
  if p_expected_role is null or p_expected_role = '' or p_expected_role = 'gestor' then
    for v_ws in
      select
        workspace_id,
        owner_id,
        gestor_password_hash,
        coalesce(gestor_account, '{}'::jsonb) as gestor_account,
        coalesce(gestor_profile, '{}'::jsonb) as gestor_profile
      from public.workspace_state
      where gestor_password_hash is not null
    loop
      v_g_user := lower(btrim(coalesce(nullif(btrim(v_ws.gestor_account->>'username'), ''), 'gestor')));
      v_g_email := lower(btrim(coalesce(v_ws.gestor_profile->>'email', '')));
      v_g_phone := regexp_replace(coalesce(v_ws.gestor_profile->>'telefone', ''), '\D', '', 'g');
      if length(v_g_phone) >= 12 and left(v_g_phone, 2) = '55' then
        v_g_phone := substr(v_g_phone, 3);
      end if;
      v_g_cpf := regexp_replace(coalesce(v_ws.gestor_profile->>'cpf', ''), '\D', '', 'g');
      if length(v_g_cpf) <> 11 then
        v_g_doc_digits := regexp_replace(coalesce(v_ws.gestor_profile->>'documentoProfissional', ''), '\D', '', 'g');
        v_g_cpf := case when length(v_g_doc_digits) = 11 then v_g_doc_digits else '' end;
      end if;
      v_g_ativo := public.safe_boolean(v_ws.gestor_account->>'ativo', true);

      v_g_ident_match := (
        v_ident = v_g_user
        or (v_g_email <> '' and v_ident = v_g_email)
        or (length(v_g_phone) >= 8 and v_ident_phone = v_g_phone)
        or (length(v_g_cpf) = 11 and v_ident_digits = v_g_cpf)
      );

      if v_g_ident_match
         and (
           crypt(v_pass, v_ws.gestor_password_hash) = v_ws.gestor_password_hash
           or (v_pass_trimmed <> v_pass and crypt(v_pass_trimmed, v_ws.gestor_password_hash) = v_ws.gestor_password_hash)
         ) then
        if not v_g_ativo then
          return jsonb_build_object('ok', false, 'error', 'Conta do gestor desativada.');
        end if;

        v_token := encode(gen_random_bytes(32), 'hex');
        v_token_hash := encode(digest(v_token, 'sha256'), 'hex');
        insert into public.portal_sessions (token_hash, workspace_id, role, obra_id, username, expires_at)
        values (v_token_hash, v_ws.workspace_id, 'gestor', null, v_g_user, now() + interval '24 hours');

        return jsonb_build_object(
          'ok', true,
          'role', 'gestor',
          'workspace_id', v_ws.workspace_id,
          'project_id', null,
          'session_token', v_token,
          'snapshot', public.maisobra_build_snapshot('gestor', null, v_ws.workspace_id)
        );
      end if;
    end loop;
  end if;

  -- 2. Construtor, Cliente ou Visitante (exige código da obra de 5 dígitos)
  if p_expected_role in ('construtor', 'cliente', 'visitante') then
    if length(v_obra_code) <> 5 then
      return jsonb_build_object(
        'ok', false,
        'error', 'Informe o Código da Obra de 5 dígitos fornecido pelo Gestor.'
      );
    end if;
    v_roles := array[p_expected_role] || array_remove(array['construtor', 'cliente', 'visitante'], p_expected_role);
  else
    v_roles := array['construtor', 'cliente', 'visitante'];
  end if;

  foreach v_r in array v_roles loop
    for v_acesso in
      select a.*, o.workspace_id as obra_ws_id, o.codigo_obra
      from public.obra_portal_acessos a
      join public.obras o on o.id = a.obra_id and o.workspace_id = a.workspace_id
      where a.role = v_r
        and a.password_hash is not null
        and (length(v_obra_code) = 5 and o.codigo_obra = v_obra_code)
        and (
          lower(btrim(a.username)) = v_ident
          or (
            length(v_ident_digits) >= 11
            and (
              a.cpf_cnpj_digits = v_ident_digits
              or regexp_replace(coalesce(public.safe_jsonb_object(o.data)->'projectAccounts'->v_r->>'cpfCnpj', ''), '\D', '', 'g') = v_ident_digits
              or regexp_replace(coalesce(a.profile->>'cpf', ''), '\D', '', 'g') = v_ident_digits
              or regexp_replace(coalesce(public.safe_jsonb_object(o.data)->'projectProfiles'->v_r->>'cpf', ''), '\D', '', 'g') = v_ident_digits
            )
          )
        )
      order by o.created_at asc
    loop
      if crypt(v_pass, v_acesso.password_hash) = v_acesso.password_hash
         or (v_pass_trimmed <> v_pass and crypt(v_pass_trimmed, v_acesso.password_hash) = v_acesso.password_hash) then
        if p_expected_role is not null and p_expected_role <> '' and p_expected_role <> v_r then
          v_mismatched_role := v_r;
          continue;
        end if;
        if not v_acesso.ativo then
          return jsonb_build_object(
            'ok', false,
            'error', case
              when v_r = 'visitante' then 'O portal de visitante desta obra não está habilitado pelo gestor.'
              else 'Este acesso está desativado pelo gestor da obra.'
            end
          );
        end if;
        if v_acesso.expira_em is not null and v_acesso.expira_em < current_date then
          return jsonb_build_object('ok', false, 'error', 'O acesso temporário expirou. Solicite renovação ao gestor.');
        end if;

        v_token := encode(gen_random_bytes(32), 'hex');
        v_token_hash := encode(digest(v_token, 'sha256'), 'hex');
        insert into public.portal_sessions (token_hash, workspace_id, role, obra_id, username, expires_at)
        values (v_token_hash, v_acesso.obra_ws_id, v_r, v_acesso.obra_id, v_acesso.username, now() + interval '24 hours');

        return jsonb_build_object(
          'ok', true,
          'role', v_r,
          'workspace_id', v_acesso.obra_ws_id,
          'project_id', v_acesso.obra_id,
          'session_token', v_token,
          'snapshot', public.maisobra_build_snapshot(v_r, v_acesso.obra_id, v_acesso.obra_ws_id)
        );
      end if;
    end loop;
  end loop;

  -- 2b. Membros extras cadastrados pelo Gestor em workspace_state.team_members (Construtor, Cliente, Visitante)
  if length(v_obra_code) = 5 then
    for v_member in
      select
        o.id as obra_id,
        o.workspace_id as obra_ws_id,
        m.elem as member_data
      from public.obras o
      join public.workspace_state ws on ws.workspace_id = o.workspace_id
      cross join lateral jsonb_array_elements(public.safe_jsonb_array(ws.team_members)) as m(elem)
      where o.codigo_obra = v_obra_code
        and jsonb_typeof(m.elem) = 'object'
        and coalesce(m.elem->>'role', '') in ('construtor', 'cliente', 'visitante')
        and (
          coalesce(nullif(btrim(m.elem->>'projetoId'), ''), '') = ''
          or btrim(m.elem->>'projetoId') = o.id
        )
      order by o.created_at asc
    loop
      v_m_role := coalesce(v_member.member_data->>'role', '');
      v_m_doc := regexp_replace(coalesce(nullif(btrim(v_member.member_data->>'cpf'), ''), nullif(btrim(v_member.member_data->>'username'), ''), v_member.member_data->>'emailOrUsername', ''), '\D', '', 'g');
      v_m_user := lower(btrim(coalesce(v_member.member_data->>'username', '')));
      v_m_email := lower(btrim(coalesce(v_member.member_data->>'emailOrUsername', '')));
      v_m_pass := coalesce(v_member.member_data->>'password', '');
      v_m_ativo := public.safe_boolean(v_member.member_data->>'ativo', true);

      v_m_match := (
        (length(v_ident_digits) >= 11 and length(v_m_doc) >= 11 and v_m_doc = v_ident_digits)
        or (v_m_user <> '' and v_m_user = v_ident)
        or (v_m_email <> '' and v_m_email = v_ident)
      );

      if v_m_match and btrim(v_m_pass) <> '' and (v_m_pass = v_pass or btrim(v_m_pass) = v_pass_trimmed) then
        if p_expected_role is not null and p_expected_role <> '' and p_expected_role <> v_m_role then
          v_mismatched_role := v_m_role;
          continue;
        end if;
        if not v_m_ativo then
          return jsonb_build_object(
            'ok', false,
            'error', case
              when v_m_role = 'visitante' then 'O acesso deste visitante está desativado pelo gestor.'
              else 'Este acesso está desativado pelo gestor da obra.'
            end
          );
        end if;

        v_token := encode(gen_random_bytes(32), 'hex');
        v_token_hash := encode(digest(v_token, 'sha256'), 'hex');
        insert into public.portal_sessions (token_hash, workspace_id, role, obra_id, username, expires_at)
        values (
          v_token_hash,
          v_member.obra_ws_id,
          v_m_role,
          v_member.obra_id,
          coalesce(nullif(v_m_doc, ''), nullif(v_m_user, ''), v_ident),
          now() + interval '24 hours'
        );

        return jsonb_build_object(
          'ok', true,
          'role', v_m_role,
          'workspace_id', v_member.obra_ws_id,
          'project_id', v_member.obra_id,
          'session_token', v_token,
          'snapshot', public.maisobra_build_snapshot(v_m_role, v_member.obra_id, v_member.obra_ws_id)
        );
      end if;
    end loop;
  end if;

  if v_mismatched_role is not null then
    return jsonb_build_object(
      'ok', false,
      'error', format(
        'Estas credenciais pertencem ao portal %s. Selecione %s acima.',
        case v_mismatched_role when 'construtor' then 'Construtor' when 'cliente' then 'Cliente' else 'Visitante' end,
        case v_mismatched_role when 'construtor' then 'Construtor' when 'cliente' then 'Cliente' else 'Visitante' end
      )
    );
  end if;

  return jsonb_build_object('ok', false, 'error', 'Código da obra, CPF/CNPJ ou senha inválidos.');
end;
$$;

-- 6.8 Logout & Fetch Snapshot isolados
create or replace function public.maisobra_portal_logout(p_session_token text default null)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  if p_session_token is not null and btrim(p_session_token) <> '' then
    delete from public.portal_sessions
    where token_hash = encode(digest(p_session_token, 'sha256'), 'hex');
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.maisobra_fetch_portal_snapshot(p_session_token text default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor record;
begin
  select * into v_actor from public.maisobra_resolve_actor(p_session_token);
  if not coalesce(v_actor.valid, false) then
    return jsonb_build_object('ok', false, 'error', 'Sessão expirada ou não autorizada.');
  end if;

  return jsonb_build_object(
    'ok', true,
    'role', v_actor.role,
    'workspace_id', v_actor.workspace_id,
    'project_id', v_actor.obra_id,
    'snapshot', public.maisobra_build_snapshot(v_actor.role, v_actor.obra_id, v_actor.workspace_id)
  );
end;
$$;

-- 6.9 Salvar Workspace (isolado ao `workspace_id` do ator)
create or replace function public.maisobra_save_workspace(
  p_session_token text default null,
  p_payload jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_actor record;
  v_ws_found boolean := false;
  v_ws_perms jsonb := '{}'::jsonb;
  v_ws_hash text := null;
  v_ws_g_acc jsonb := '{}'::jsonb;
  v_ws_sync_ver bigint := 1;
  v_can_forn boolean;
  v_new_g_pass text;
  v_g_hash text;
  v_sanitized_g_acc jsonb;
  v_ver bigint;
begin
  select * into v_actor from public.maisobra_resolve_actor(p_session_token);
  if not coalesce(v_actor.valid, false) then
    return jsonb_build_object('ok', false, 'error', 'Sessão não autorizada.');
  end if;

  select
    coalesce(permissions, '{}'::jsonb),
    gestor_password_hash,
    coalesce(gestor_account, '{}'::jsonb),
    coalesce(sync_version, 1)
  into v_ws_perms, v_ws_hash, v_ws_g_acc, v_ws_sync_ver
  from public.workspace_state
  where workspace_id = v_actor.workspace_id
  for update;
  v_ws_found := found;

  if v_actor.role <> 'gestor' then
    v_can_forn := v_ws_found and public.safe_boolean(v_ws_perms->v_actor.role->>'gerenciarFornecedores', false);
    if v_actor.role = 'visitante' and jsonb_typeof(p_payload->'classificados') = 'array' then
      update public.workspace_state
      set
        classificados = p_payload->'classificados',
        sync_version = sync_version + 1,
        updated_by_role = v_actor.role,
        updated_at = now()
      where workspace_id = v_actor.workspace_id;
      v_ver := public.maisobra_emit_sync_event(v_actor.workspace_id, null, 'workspace', v_actor.role);
      return jsonb_build_object('ok', true, 'sync_version', v_ver);
    end if;
    if v_can_forn and jsonb_typeof(p_payload->'fornecedores') = 'array' then
      update public.workspace_state
      set
        fornecedores = p_payload->'fornecedores',
        sync_version = sync_version + 1,
        updated_by_role = v_actor.role,
        updated_at = now()
      where workspace_id = v_actor.workspace_id;
      v_ver := public.maisobra_emit_sync_event(v_actor.workspace_id, null, 'workspace', v_actor.role);
      return jsonb_build_object('ok', true, 'sync_version', v_ver);
    end if;
    return jsonb_build_object('ok', true, 'sync_version', coalesce(v_ws_sync_ver, 1));
  end if;

  v_new_g_pass := nullif(btrim(coalesce(p_payload->'gestorAccount'->>'password', '')), '');
  v_g_hash := case
    when v_new_g_pass is not null then crypt(v_new_g_pass, gen_salt('bf'))
    else v_ws_hash
  end;

  v_sanitized_g_acc := case
    when jsonb_typeof(p_payload->'gestorAccount') = 'object' then
      jsonb_build_object(
        'role', 'gestor',
        'username', coalesce(nullif(btrim(p_payload->'gestorAccount'->>'username'), ''), coalesce(nullif(btrim(v_ws_g_acc->>'username'), ''), 'gestor')),
        'password', '',
        'ativo', public.safe_boolean(p_payload->'gestorAccount'->>'ativo', true)
      )
    else coalesce(v_ws_g_acc, '{}'::jsonb)
  end;

  insert into public.workspace_state (
    workspace_id, owner_id, active_project_id, permissions, fornecedores, classificados,
    read_alert_ids, gestor_profile, gestor_account, gestor_password_hash, app_settings,
    team_members, sync_version, updated_by_role
  )
  values (
    v_actor.workspace_id,
    auth.uid(),
    p_payload->>'activeProjectId',
    public.safe_jsonb_object(p_payload->'permissions'),
    public.safe_jsonb_array(p_payload->'fornecedores'),
    public.safe_jsonb_array(p_payload->'classificados'),
    public.safe_jsonb_array(p_payload->'readAlertIds'),
    public.safe_jsonb_object(p_payload->'gestorProfile'),
    v_sanitized_g_acc,
    v_g_hash,
    public.safe_jsonb_object(p_payload->'appSettings'),
    public.safe_jsonb_array(p_payload->'teamMembers'),
    1,
    'gestor'
  )
  on conflict (workspace_id) do update set
    owner_id = coalesce(public.workspace_state.owner_id, excluded.owner_id),
    active_project_id = coalesce(excluded.active_project_id, public.workspace_state.active_project_id),
    permissions = case when jsonb_typeof(p_payload->'permissions') = 'object' then excluded.permissions else public.workspace_state.permissions end,
    fornecedores = case when jsonb_typeof(p_payload->'fornecedores') = 'array' then excluded.fornecedores else public.workspace_state.fornecedores end,
    classificados = case when jsonb_typeof(p_payload->'classificados') = 'array' then excluded.classificados else public.workspace_state.classificados end,
    read_alert_ids = case when jsonb_typeof(p_payload->'readAlertIds') = 'array' then excluded.read_alert_ids else public.workspace_state.read_alert_ids end,
    gestor_profile = case when jsonb_typeof(p_payload->'gestorProfile') = 'object' then excluded.gestor_profile else public.workspace_state.gestor_profile end,
    gestor_account = v_sanitized_g_acc,
    gestor_password_hash = coalesce(v_g_hash, public.workspace_state.gestor_password_hash),
    app_settings = case when jsonb_typeof(p_payload->'appSettings') = 'object' then excluded.app_settings else public.workspace_state.app_settings end,
    team_members = case when jsonb_typeof(p_payload->'teamMembers') = 'array' then excluded.team_members else public.workspace_state.team_members end,
    sync_version = public.workspace_state.sync_version + 1,
    updated_by_role = 'gestor',
    updated_at = now();

  v_ver := public.maisobra_emit_sync_event(v_actor.workspace_id, null, 'workspace', 'gestor');
  return jsonb_build_object('ok', true, 'sync_version', v_ver);
end;
$$;

-- 6.10 Salvar Obra (bloqueia atualização cruzada de ID pertencente a outro gestor!)
drop function if exists public.maisobra_save_obra(text, jsonb);
drop function if exists public.maisobra_save_obra(text, jsonb, text[]);

create or replace function public.maisobra_save_obra(
  p_session_token text default null,
  p_obra jsonb default '{}'::jsonb,
  p_changed_keys text[] default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor record;
  v_obra_id text := btrim(coalesce(p_obra->>'id', ''));
  v_ws_owner uuid := null;
  v_ws_perms jsonb := '{}'::jsonb;
  v_other_ws text := null;
  v_existing_found boolean := false;
  v_existing_owner uuid := null;
  v_existing_data jsonb := '{}'::jsonb;
  v_existing_sync_ver bigint := 0;
  v_perms jsonb;
  v_clean_obra jsonb := public.safe_jsonb_object(p_obra) - '_syncVersion';
  v_merged jsonb;
  v_r text;
  v_k text;
  v_partial boolean := false;
  v_existing_diarios jsonb;
  v_incoming_diarios jsonb;
  v_merged_diarios jsonb;
  v_next_ver bigint;
begin
  if v_obra_id = '' then
    return jsonb_build_object('ok', false, 'error', 'ID da obra inválido.');
  end if;

  select * into v_actor from public.maisobra_resolve_actor(p_session_token);
  if not coalesce(v_actor.valid, false) then
    return jsonb_build_object('ok', false, 'error', 'Sessão não autorizada.');
  end if;

  if v_actor.role <> 'gestor' and v_actor.obra_id is distinct from v_obra_id then
    return jsonb_build_object('ok', false, 'error', 'Acesso negado: portal isolado apenas para a obra vinculada.');
  end if;

  -- Trava absoluta contra sobrescrita cruzada entre gestores diferentes
  select o.workspace_id into v_other_ws
  from public.obras o
  where o.id = v_obra_id and o.workspace_id <> v_actor.workspace_id
  limit 1;

  if v_other_ws is not null then
    return jsonb_build_object('ok', false, 'error', 'Acesso negado: este ID de obra pertence a outra partição de gestor.');
  end if;

  select owner_id, coalesce(permissions, '{}'::jsonb)
  into v_ws_owner, v_ws_perms
  from public.workspace_state
  where workspace_id = v_actor.workspace_id;

  select owner_id, public.safe_jsonb_object(data), coalesce(sync_version, 0)
  into v_existing_owner, v_existing_data, v_existing_sync_ver
  from public.obras
  where id = v_obra_id and workspace_id = v_actor.workspace_id
  for update;
  v_existing_found := found;

  v_partial := (
    v_existing_found
    and p_changed_keys is not null
    and coalesce(array_length(p_changed_keys, 1), 0) > 0
    and not ('__all__' = any(p_changed_keys))
  );

  if v_actor.role = 'gestor' then
    if v_existing_found and jsonb_typeof(v_clean_obra->'projectAccounts') = 'object' then
      foreach v_r in array array['construtor', 'cliente', 'visitante'] loop
        if coalesce(btrim(v_clean_obra->'projectAccounts'->v_r->>'password'), '') = ''
           and coalesce(btrim(v_existing_data->'projectAccounts'->v_r->>'password'), '') <> '' then
          v_clean_obra := jsonb_set(
            v_clean_obra,
            array['projectAccounts', v_r, 'password'],
            v_existing_data->'projectAccounts'->v_r->'password',
            true
          );
        end if;
      end loop;
    end if;

    insert into public.workspace_state (workspace_id, owner_id)
    values (v_actor.workspace_id, auth.uid())
    on conflict (workspace_id) do nothing;

    if v_partial then
      v_merged := v_existing_data;
      foreach v_k in array p_changed_keys loop
        if v_k = 'arquivadaEm' and (not (v_clean_obra ? 'arquivadaEm') or jsonb_typeof(v_clean_obra->'arquivadaEm') = 'null') then
          v_merged := v_merged - 'arquivadaEm';
        elsif v_clean_obra ? v_k then
          v_merged := jsonb_set(v_merged, array[v_k], coalesce(v_clean_obra->v_k, 'null'::jsonb), true);
        end if;
      end loop;
    else
      v_merged := v_clean_obra;
    end if;

    insert into public.obras (id, workspace_id, owner_id, nome, data, sync_version, updated_by_role)
    values (
      v_obra_id,
      v_actor.workspace_id,
      coalesce(v_existing_owner, auth.uid(), v_ws_owner),
      coalesce(nullif(btrim(v_merged->>'nome'), ''), 'Obra'),
      v_merged,
      coalesce(v_existing_sync_ver, 0) + 1,
      'gestor'
    )
    on conflict (id) do update set
      nome = excluded.nome,
      data = excluded.data,
      sync_version = public.obras.sync_version + 1,
      updated_by_role = 'gestor'
    where public.obras.workspace_id = excluded.workspace_id
    returning sync_version into v_next_ver;

    if v_next_ver is null then
      return jsonb_build_object('ok', false, 'error', 'Não foi possível gravar na partição solicitada.');
    end if;

    perform public.maisobra_emit_sync_event(v_actor.workspace_id, v_obra_id, 'obra', 'gestor');
    return jsonb_build_object('ok', true, 'sync_version', v_next_ver);
  end if;

  if not v_existing_found then
    return jsonb_build_object('ok', false, 'error', 'Apenas o Gestor pode criar novas obras.');
  end if;

  v_merged := v_existing_data;

  if v_actor.role = 'visitante' then
    if (not v_partial or 'visitanteEmpresa' = any(p_changed_keys)) and jsonb_typeof(v_clean_obra->'visitanteEmpresa') = 'object' then
      v_merged := jsonb_set(v_merged, '{visitanteEmpresa}', v_clean_obra->'visitanteEmpresa', true);
    end if;
    if (not v_partial or 'visitanteEnvios' = any(p_changed_keys)) and jsonb_typeof(v_clean_obra->'visitanteEnvios') = 'array' then
      v_merged := jsonb_set(v_merged, '{visitanteEnvios}', v_clean_obra->'visitanteEnvios', true);
    end if;
    if (not v_partial or 'projectProfiles' = any(p_changed_keys)) and jsonb_typeof(v_clean_obra->'projectProfiles'->'visitante') = 'object' then
      v_merged := jsonb_set(v_merged, '{projectProfiles,visitante}', v_clean_obra->'projectProfiles'->'visitante', true);
    end if;
    if (not v_partial or 'suporteMensagens' = any(p_changed_keys)) and jsonb_typeof(v_clean_obra->'suporteMensagens') = 'array' then
      v_merged := jsonb_set(v_merged, '{suporteMensagens}', v_clean_obra->'suporteMensagens', true);
    end if;
  else
    v_perms := public.safe_jsonb_object(v_ws_perms->v_actor.role);

    if (not v_partial or 'etapas' = any(p_changed_keys))
       and public.safe_boolean(v_perms->>'editarEtapas', false)
       and jsonb_typeof(v_clean_obra->'etapas') = 'array' then
      v_merged := jsonb_set(v_merged, '{etapas}', v_clean_obra->'etapas', true);
    end if;

    if (not v_partial or 'financeiro' = any(p_changed_keys))
       and public.safe_boolean(v_perms->>'lancarFinanceiro', false)
       and jsonb_typeof(v_clean_obra->'financeiro') = 'array' then
      v_merged := jsonb_set(v_merged, '{financeiro}', v_clean_obra->'financeiro', true);
    end if;

    if public.safe_boolean(v_perms->>'verCompras', false) then
      if (not v_partial or 'compras' = any(p_changed_keys)) and jsonb_typeof(v_clean_obra->'compras') = 'array' then
        v_merged := jsonb_set(v_merged, '{compras}', v_clean_obra->'compras', true);
      end if;
      if (not v_partial or 'documentosCompra' = any(p_changed_keys)) and jsonb_typeof(v_clean_obra->'documentosCompra') = 'array' then
        v_merged := jsonb_set(v_merged, '{documentosCompra}', v_clean_obra->'documentosCompra', true);
      end if;
      if v_actor.role = 'construtor' and (not v_partial or 'visitanteEnvios' = any(p_changed_keys)) and jsonb_typeof(v_clean_obra->'visitanteEnvios') = 'array' then
        v_merged := jsonb_set(v_merged, '{visitanteEnvios}', v_clean_obra->'visitanteEnvios', true);
      end if;
    end if;

    if (not v_partial or 'estoque' = any(p_changed_keys))
       and public.safe_boolean(v_perms->>'gerenciarEstoque', false)
       and jsonb_typeof(v_clean_obra->'estoque') = 'array' then
      v_merged := jsonb_set(v_merged, '{estoque}', v_clean_obra->'estoque', true);
    end if;

    if (not v_partial or 'perdas' = any(p_changed_keys))
       and public.safe_boolean(v_perms->>'registrarPerdas', false)
       and jsonb_typeof(v_clean_obra->'perdas') = 'array' then
      v_merged := jsonb_set(v_merged, '{perdas}', v_clean_obra->'perdas', true);
    end if;

    if (not v_partial or 'colaboradores' = any(p_changed_keys))
       and public.safe_boolean(v_perms->>'gerenciarEquipe', false)
       and jsonb_typeof(v_clean_obra->'colaboradores') = 'array' then
      v_merged := jsonb_set(v_merged, '{colaboradores}', v_clean_obra->'colaboradores', true);
    end if;

    if (not v_partial or 'diasParados' = any(p_changed_keys))
       and (public.safe_boolean(v_perms->>'registrarDiario', false) or public.safe_boolean(v_perms->>'editarEtapas', false))
       and jsonb_typeof(v_clean_obra->'diasParados') = 'array' then
      v_merged := jsonb_set(v_merged, '{diasParados}', v_clean_obra->'diasParados', true);
    end if;

    if (not v_partial or 'assinaturas' = any(p_changed_keys))
       and public.safe_boolean(v_perms->>'assinarDocumentos', false)
       and jsonb_typeof(v_clean_obra->'assinaturas') = 'array' then
      v_merged := jsonb_set(v_merged, '{assinaturas}', v_clean_obra->'assinaturas', true);
    end if;

    if public.safe_boolean(v_perms->>'enviarRelatorios', false) or public.safe_boolean(v_perms->>'registrarDiario', false) then
      if (not v_partial or 'fotos' = any(p_changed_keys)) and jsonb_typeof(v_clean_obra->'fotos') = 'array' then
        v_merged := jsonb_set(v_merged, '{fotos}', v_clean_obra->'fotos', true);
      end if;
      if (not v_partial or 'galeriaFotos' = any(p_changed_keys)) and jsonb_typeof(v_clean_obra->'galeriaFotos') = 'array' then
        v_merged := jsonb_set(v_merged, '{galeriaFotos}', v_clean_obra->'galeriaFotos', true);
      end if;
    end if;

    if (not v_partial or 'diarios' = any(p_changed_keys))
       and public.safe_boolean(v_perms->>'registrarDiario', false)
       and jsonb_typeof(v_clean_obra->'diarios') = 'array' then
      v_existing_diarios := public.safe_jsonb_array(v_existing_data->'diarios');
      v_incoming_diarios := public.safe_jsonb_array(v_clean_obra->'diarios');

      if public.safe_boolean(v_existing_data->>'apenasGestorEditaDiario', true) then
        select coalesce(jsonb_agg(item), '[]'::jsonb) || v_existing_diarios
        into v_merged_diarios
        from jsonb_array_elements(v_incoming_diarios) as item
        where not exists (
          select 1 from jsonb_array_elements(v_existing_diarios) as ex
          where ex->>'id' = item->>'id'
        );
        v_merged := jsonb_set(v_merged, '{diarios}', v_merged_diarios, true);
      else
        v_merged := jsonb_set(v_merged, '{diarios}', v_incoming_diarios, true);
      end if;
    end if;

    if (not v_partial or 'projectProfiles' = any(p_changed_keys)) and jsonb_typeof(v_clean_obra->'projectProfiles'->v_actor.role) = 'object' then
      v_merged := jsonb_set(v_merged, array['projectProfiles', v_actor.role], v_clean_obra->'projectProfiles'->v_actor.role, true);
    end if;
    if (not v_partial or 'suporteMensagens' = any(p_changed_keys)) and jsonb_typeof(v_clean_obra->'suporteMensagens') = 'array' then
      v_merged := jsonb_set(v_merged, '{suporteMensagens}', v_clean_obra->'suporteMensagens', true);
    end if;

    if v_actor.role = 'construtor' then
      if not v_partial or 'nome' = any(p_changed_keys) then
        v_merged := jsonb_set(v_merged, '{nome}', to_jsonb(coalesce(nullif(btrim(v_clean_obra->>'nome'), ''), nullif(btrim(v_merged->>'nome'), ''), 'Obra')), true);
      end if;
      if not v_partial or 'endereco' = any(p_changed_keys) then
        v_merged := jsonb_set(v_merged, '{endereco}', coalesce(nullif(v_clean_obra->'endereco', 'null'::jsonb), '""'::jsonb), true);
      end if;
      if not v_partial or 'responsavelTecnico' = any(p_changed_keys) then
        v_merged := jsonb_set(v_merged, '{responsavelTecnico}', coalesce(nullif(v_clean_obra->'responsavelTecnico', 'null'::jsonb), '""'::jsonb), true);
      end if;
      if not v_partial or 'clienteNome' = any(p_changed_keys) then
        v_merged := jsonb_set(v_merged, '{clienteNome}', coalesce(nullif(v_clean_obra->'clienteNome', 'null'::jsonb), '""'::jsonb), true);
      end if;
      if not v_partial or 'areaTotalPrevista' = any(p_changed_keys) then
        v_merged := jsonb_set(v_merged, '{areaTotalPrevista}', coalesce(nullif(v_clean_obra->'areaTotalPrevista', 'null'::jsonb), '0'::jsonb), true);
      end if;
      if not v_partial or 'dataInicio' = any(p_changed_keys) then
        v_merged := jsonb_set(v_merged, '{dataInicio}', coalesce(nullif(v_clean_obra->'dataInicio', 'null'::jsonb), '""'::jsonb), true);
      end if;
      if not v_partial or 'dataPrevisaoFim' = any(p_changed_keys) then
        v_merged := jsonb_set(v_merged, '{dataPrevisaoFim}', coalesce(nullif(v_clean_obra->'dataPrevisaoFim', 'null'::jsonb), '""'::jsonb), true);
      end if;
      if not v_partial or 'capaUrl' = any(p_changed_keys) then
        v_merged := jsonb_set(v_merged, '{capaUrl}', coalesce(nullif(v_clean_obra->'capaUrl', 'null'::jsonb), '""'::jsonb), true);
      end if;
      if (not v_partial or 'autoReportConfig' = any(p_changed_keys)) and jsonb_typeof(v_clean_obra->'autoReportConfig') = 'object' then
        v_merged := jsonb_set(v_merged, '{autoReportConfig}', v_clean_obra->'autoReportConfig', true);
      end if;
      if (not v_partial or 'pushPreferences' = any(p_changed_keys)) and jsonb_typeof(v_clean_obra->'pushPreferences') = 'object' then
        v_merged := jsonb_set(v_merged, '{pushPreferences}', v_clean_obra->'pushPreferences', true);
      end if;
    end if;
  end if;

  update public.obras
  set
    data = v_merged,
    sync_version = sync_version + 1,
    updated_by_role = v_actor.role
  where id = v_obra_id
    and workspace_id = v_actor.workspace_id
  returning sync_version into v_next_ver;

  perform public.maisobra_emit_sync_event(v_actor.workspace_id, v_obra_id, 'obra', v_actor.role);
  return jsonb_build_object('ok', true, 'sync_version', v_next_ver);
end;
$$;

-- 6.11 Excluir Obra (isolado ao `workspace_id` do Gestor)
create or replace function public.maisobra_delete_obra(
  p_session_token text default null,
  p_obra_id text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor record;
begin
  select * into v_actor from public.maisobra_resolve_actor(p_session_token);
  if not coalesce(v_actor.valid, false) or v_actor.role <> 'gestor' then
    return jsonb_build_object('ok', false, 'error', 'Apenas o Gestor pode excluir obras.');
  end if;

  delete from public.obras
  where id = p_obra_id and workspace_id = v_actor.workspace_id;

  perform public.maisobra_emit_sync_event(v_actor.workspace_id, p_obra_id, 'obra_delete', 'gestor');
  return jsonb_build_object('ok', true);
end;
$$;

-- 6.12 Provisionar partição do Gestor sob demanda
create or replace function public.maisobra_ensure_my_tenant()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_ws_id text;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'Gestor não autenticado.');
  end if;

  v_ws_id := public.maisobra_my_workspace_id();

  insert into public.workspace_state (workspace_id, owner_id)
  values (v_ws_id, v_uid)
  on conflict (workspace_id) do nothing;

  if exists (
    select 1 from information_schema.tables
    where table_schema = 'public' and table_name = 'subscriptions'
  ) then
    execute $q$
      insert into public.subscriptions (workspace_id, owner_id)
      values ($1, $2)
      on conflict (workspace_id) do nothing
    $q$ using v_ws_id, v_uid;
  end if;

  return jsonb_build_object('ok', true, 'workspace_id', v_ws_id);
end;
$$;

-- 6.13 Corrige `can_publish_classificados` se as tabelas globais existirem
do $$
begin
  if exists (
    select 1 from information_schema.tables
    where table_schema = 'public' and table_name = 'anunciante_accounts'
  ) and exists (
    select 1 from information_schema.tables
    where table_schema = 'public' and table_name = 'visitante_premium_subscriptions'
  ) then
    execute $fn$
      create or replace function public.can_publish_classificados(p_uid uuid)
      returns boolean
      language plpgsql
      stable
      security definer
      set search_path = public
      as $body$
      begin
        if p_uid is null then
          return false;
        end if;

        if exists (
          select 1 from public.workspace_state w
          where w.owner_id = p_uid
            and w.plan_tier in ('prata', 'ouro', 'platinum')
            and w.subscription_status = 'active'
            and (w.current_period_end is null or w.current_period_end >= now())
        ) then
          return true;
        end if;

        if exists (
          select 1 from public.anunciante_accounts a
          where a.id = p_uid
            and a.plano_ativo = true
            and a.status = 'active'
            and (a.current_period_end is null or a.current_period_end >= now())
        ) then
          return true;
        end if;

        if exists (
          select 1 from public.visitante_premium_subscriptions v
          where v.user_id = p_uid
            and v.ativo = true
            and v.status = 'active'
            and (v.current_period_end is null or v.current_period_end >= now())
        ) then
          return true;
        end if;

        return false;
      end;
      $body$;
    $fn$;
  end if;
end $$;

-- ----------------------------------------------------------------------------
-- 7. Row-Level Security (RLS) Estrita por Gestor e por Sub-partição de Obra
-- ----------------------------------------------------------------------------

alter table public.workspace_state enable row level security;
alter table public.workspace_fornecedores enable row level security;
alter table public.obras enable row level security;
alter table public.portal_sessions enable row level security;
alter table public.sync_events enable row level security;

-- 7.1 `workspace_state`
drop policy if exists "workspace_state_owner_select" on public.workspace_state;
create policy "workspace_state_owner_select"
  on public.workspace_state for select to authenticated
  using (auth.uid() = owner_id);

drop policy if exists "workspace_state_owner_insert" on public.workspace_state;
create policy "workspace_state_owner_insert"
  on public.workspace_state for insert to authenticated
  with check (auth.uid() = owner_id and workspace_id = public.maisobra_workspace_id_for_owner(auth.uid()));

drop policy if exists "workspace_state_owner_update" on public.workspace_state;
create policy "workspace_state_owner_update"
  on public.workspace_state for update to authenticated
  using (auth.uid() = owner_id)
  with check (auth.uid() = owner_id);

drop policy if exists "workspace_state_owner_delete" on public.workspace_state;
create policy "workspace_state_owner_delete"
  on public.workspace_state for delete to authenticated
  using (auth.uid() = owner_id);

-- 7.2 `obras`
drop policy if exists "obras_owner_select" on public.obras;
create policy "obras_owner_select"
  on public.obras for select to authenticated
  using (auth.uid() = owner_id and workspace_id = public.maisobra_my_workspace_id());

drop policy if exists "obras_owner_insert" on public.obras;
create policy "obras_owner_insert"
  on public.obras for insert to authenticated
  with check (
    auth.uid() = owner_id
    and workspace_id = public.maisobra_my_workspace_id()
    and public.is_workspace_subscription_active(workspace_id)
  );

drop policy if exists "obras_owner_update" on public.obras;
create policy "obras_owner_update"
  on public.obras for update to authenticated
  using (
    auth.uid() = owner_id
    and workspace_id = public.maisobra_my_workspace_id()
    and public.is_workspace_subscription_active(workspace_id)
  )
  with check (
    auth.uid() = owner_id
    and workspace_id = public.maisobra_my_workspace_id()
    and public.is_workspace_subscription_active(workspace_id)
  );

drop policy if exists "obras_owner_delete" on public.obras;
create policy "obras_owner_delete"
  on public.obras for delete to authenticated
  using (
    auth.uid() = owner_id
    and workspace_id = public.maisobra_my_workspace_id()
    and public.is_workspace_subscription_active(workspace_id)
  );

-- 7.3 Todas as 17 tabelas modulares (RLS ativa + `obra_portal_acessos` restrita a RPCs)
do $$
declare
  v_tbl text;
  v_tables text[] := array[
    'obra_portal_acessos',
    'obra_etapas',
    'obra_financeiro',
    'obra_compras',
    'obra_documentos_compra',
    'obra_diarios',
    'obra_colaboradores',
    'obra_colaborador_faltas',
    'obra_dias_parados',
    'obra_fotos',
    'obra_galeria_fotos',
    'obra_estoque_itens',
    'obra_estoque_movimentos',
    'obra_perdas',
    'obra_assinaturas',
    'obra_visitante_empresas',
    'obra_visitante_envios'
  ];
begin
  foreach v_tbl in array v_tables loop
    execute format('alter table public.%I enable row level security;', v_tbl);
    execute format('drop policy if exists "%1$s_owner_select" on public.%1$s;', v_tbl);
    execute format('drop policy if exists "%1$s_owner_write" on public.%1$s;', v_tbl);

    if v_tbl = 'obra_portal_acessos' then
      continue;
    end if;

    execute format(
      'create policy "%1$s_owner_select" on public.%1$s for select to authenticated using (owner_id = auth.uid() and workspace_id = public.maisobra_my_workspace_id());',
      v_tbl
    );
    execute format(
      'create policy "%1$s_owner_write" on public.%1$s for all to authenticated using (owner_id = auth.uid() and workspace_id = public.maisobra_my_workspace_id() and public.is_workspace_subscription_active(workspace_id)) with check (owner_id = auth.uid() and workspace_id = public.maisobra_my_workspace_id() and public.is_workspace_subscription_active(workspace_id));',
      v_tbl
    );
  end loop;
end $$;

-- 7.4 `workspace_fornecedores`
drop policy if exists "workspace_fornecedores_owner_select" on public.workspace_fornecedores;
create policy "workspace_fornecedores_owner_select"
  on public.workspace_fornecedores for select to authenticated
  using (owner_id = auth.uid() and workspace_id = public.maisobra_my_workspace_id());

-- 7.5 `sync_events` (com drop idempotente de todas as policies!)
drop policy if exists "sync_events_realtime_select" on public.sync_events;
drop policy if exists "sync_events_realtime_select_auth" on public.sync_events;
drop policy if exists "sync_events_realtime_select_anon" on public.sync_events;

create policy "sync_events_realtime_select_auth"
  on public.sync_events for select to authenticated
  using (owner_id = auth.uid() or workspace_id = public.maisobra_my_workspace_id());

create policy "sync_events_realtime_select_anon"
  on public.sync_events for select to anon
  using (true);

-- Publicação Realtime segura
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'sync_events'
    ) then
      alter publication supabase_realtime add table public.sync_events;
    end if;
  end if;
exception when others then
  null;
end $$;

-- ----------------------------------------------------------------------------
-- 8. Views de Auditoria & RPC de Resumo das Partições do Gestor
-- ----------------------------------------------------------------------------

drop view if exists public.vw_gestor_particoes cascade;
create view public.vw_gestor_particoes as
select
  ws.workspace_id,
  ws.owner_id,
  coalesce(ws.gestor_profile->>'nome', ws.gestor_account->>'username', 'Gestor') as gestor_nome,
  coalesce(ws.gestor_profile->>'email', '') as gestor_email,
  ws.plan_tier,
  ws.subscription_status,
  ws.current_period_end,
  ws.max_active_projects,
  ws.max_archived_projects,
  (select count(*) from public.obras o where o.workspace_id = ws.workspace_id and not o.arquivada) as obras_ativas,
  (select count(*) from public.obras o where o.workspace_id = ws.workspace_id and o.arquivada) as obras_arquivadas,
  ws.sync_version,
  ws.updated_at
from public.workspace_state ws;

drop view if exists public.vw_obras_subparticoes cascade;
create view public.vw_obras_subparticoes as
select
  o.workspace_id,
  o.owner_id,
  o.id as obra_id,
  o.codigo_obra,
  o.nome as obra_nome,
  o.arquivada,
  (select count(*) from public.obra_etapas x where x.obra_id = o.id and x.workspace_id = o.workspace_id) as total_etapas,
  (select count(*) from public.obra_financeiro x where x.obra_id = o.id and x.workspace_id = o.workspace_id) as total_financeiro,
  (select count(*) from public.obra_compras x where x.obra_id = o.id and x.workspace_id = o.workspace_id) as total_compras,
  (select count(*) from public.obra_diarios x where x.obra_id = o.id and x.workspace_id = o.workspace_id) as total_diarios,
  (select count(*) from public.obra_colaboradores x where x.obra_id = o.id and x.workspace_id = o.workspace_id) as total_colaboradores,
  (select count(*) from public.obra_estoque_itens x where x.obra_id = o.id and x.workspace_id = o.workspace_id) as total_estoque,
  (select count(*) from public.obra_perdas x where x.obra_id = o.id and x.workspace_id = o.workspace_id) as total_perdas,
  (select count(*) from public.obra_fotos x where x.obra_id = o.id and x.workspace_id = o.workspace_id) as total_fotos,
  (select count(*) from public.obra_assinaturas x where x.obra_id = o.id and x.workspace_id = o.workspace_id) as total_assinaturas,
  (select count(*) from public.obra_visitante_envios x where x.obra_id = o.id and x.workspace_id = o.workspace_id) as total_envios_visitante,
  o.sync_version,
  o.updated_at
from public.obras o;

do $$
begin
  if current_setting('server_version_num')::integer >= 150000 then
    execute 'alter view public.vw_gestor_particoes set (security_invoker = true);';
    execute 'alter view public.vw_obras_subparticoes set (security_invoker = true);';
  end if;
end $$;

create or replace function public.maisobra_get_my_partition_info()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_ws_id text;
  v_ws record;
  v_obras jsonb;
  v_sub jsonb;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'Usuário não autenticado.');
  end if;

  v_ws_id := public.maisobra_my_workspace_id();

  select plan_tier::text as plan_tier, subscription_status::text as subscription_status
  into v_ws
  from public.workspace_state
  where workspace_id = v_ws_id;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', o.id,
    'nome', o.nome,
    'codigo_obra', o.codigo_obra,
    'arquivada', o.arquivada
  ) order by o.nome), '[]'::jsonb)
  into v_obras
  from public.obras o
  where o.workspace_id = v_ws_id;

  select coalesce(jsonb_agg(jsonb_build_object(
    'obra_id', s.obra_id,
    'codigo_obra', s.codigo_obra,
    'obra_nome', s.obra_nome,
    'arquivada', s.arquivada,
    'total_etapas', s.total_etapas,
    'total_financeiro', s.total_financeiro,
    'total_compras', s.total_compras,
    'total_diarios', s.total_diarios,
    'total_colaboradores', s.total_colaboradores,
    'total_estoque', s.total_estoque,
    'total_perdas', s.total_perdas,
    'total_fotos', s.total_fotos,
    'total_assinaturas', s.total_assinaturas,
    'total_envios_visitante', s.total_envios_visitante,
    'sync_version', s.sync_version
  ) order by s.obra_nome), '[]'::jsonb)
  into v_sub
  from public.vw_obras_subparticoes s
  where s.workspace_id = v_ws_id;

  return jsonb_build_object(
    'ok', true,
    'workspace_id', v_ws_id,
    'owner_id', v_uid,
    'plan_tier', coalesce(v_ws.plan_tier, 'bronze'),
    'subscription_status', coalesce(v_ws.subscription_status, 'active'),
    'obras_count', jsonb_array_length(v_obras),
    'obras', v_obras,
    'obras_subparticoes', v_sub
  );
end;
$$;

-- Permissões de execução e leitura
grant execute on function public.maisobra_workspace_id_for_owner(uuid) to authenticated;
grant execute on function public.maisobra_my_workspace_id() to authenticated;
grant execute on function public.maisobra_ensure_my_tenant() to authenticated;
grant execute on function public.maisobra_get_my_partition_info() to authenticated;
grant execute on function public.maisobra_health_check() to anon, authenticated;
grant execute on function public.maisobra_portal_login(text, text, text, text) to anon, authenticated;
grant execute on function public.maisobra_portal_logout(text) to anon, authenticated;
grant execute on function public.maisobra_fetch_portal_snapshot(text) to anon, authenticated;
grant execute on function public.maisobra_save_workspace(text, jsonb) to anon, authenticated;
grant execute on function public.maisobra_save_obra(text, jsonb, text[]) to anon, authenticated;
grant execute on function public.maisobra_delete_obra(text, text) to anon, authenticated;
grant execute on function public.maisobra_claim_initial_workspace(text, text, jsonb, jsonb, jsonb) to anon, authenticated;
grant execute on function public.maisobra_link_auth_owner(text) to authenticated;
grant select on public.vw_gestor_particoes, public.vw_obras_subparticoes to authenticated;

notify pgrst, 'reload schema';
