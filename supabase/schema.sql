-- ============================================================================
-- MaisObra — Script SQL Completo, Relacional e Sincronizado (PostgreSQL / Supabase)
-- Execute este script inteiro no Supabase SQL Editor (New Query -> Run).
-- Seguro para reexecução (idempotente) e preserva dados existentes da versão anterior.
-- ============================================================================

-- 1. Extensão criptográfica para hash seguro de senhas e tokens de sessão
create schema if not exists extensions;
do $$
begin
  create extension if not exists pgcrypto with schema extensions;
exception when others then
  create extension if not exists pgcrypto;
end $$;

-- 2. Funções utilitárias de timestamp e conversão segura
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

create or replace function public.safe_integer(val text, fallback integer default 0)
returns integer
language plpgsql
immutable
set search_path = ''
as $$
begin
  if val is null or btrim(val) = '' then
    return fallback;
  end if;
  return floor(btrim(val)::numeric)::integer;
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

-- 3. Tabela Global do Workspace (Configurações, Permissões, Fornecedores e Gestor)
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
  sync_version bigint not null default 1,
  updated_by_role text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint workspace_state_permissions_is_obj check (jsonb_typeof(permissions) = 'object'),
  constraint workspace_state_fornecedores_is_arr check (jsonb_typeof(fornecedores) = 'array'),
  constraint workspace_state_alerts_is_arr check (jsonb_typeof(read_alert_ids) = 'array')
);

-- Garante todas as colunas antes da migração automática da v1 (se já existia tabela anterior)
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
  add column if not exists sync_version bigint not null default 1,
  add column if not exists updated_by_role text,
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists updated_at timestamptz not null default now();

do $$
declare
  v_pk_name text;
  v_pk_cols text;
begin
  -- Remove NOT NULL legado de owner_id se existir
  begin
    alter table public.workspace_state alter column owner_id drop not null;
  exception when others then
    null;
  end;

  -- Saneia campos JSON eventualmente nulos/escalares de versões anteriores
  update public.workspace_state
  set
    permissions = public.safe_jsonb_object(permissions),
    fornecedores = public.safe_jsonb_array(fornecedores),
    classificados = public.safe_jsonb_array(classificados),
    read_alert_ids = public.safe_jsonb_array(read_alert_ids),
    gestor_profile = public.safe_jsonb_object(gestor_profile),
    gestor_account = public.safe_jsonb_object(gestor_account),
    app_settings = public.safe_jsonb_object(app_settings)
  where jsonb_typeof(permissions) is distinct from 'object'
     or jsonb_typeof(fornecedores) is distinct from 'array'
     or jsonb_typeof(classificados) is distinct from 'array'
     or jsonb_typeof(read_alert_ids) is distinct from 'array'
     or jsonb_typeof(gestor_profile) is distinct from 'object'
     or jsonb_typeof(gestor_account) is distinct from 'object'
     or jsonb_typeof(app_settings) is distinct from 'object';

  -- Garante workspace_id preenchido mantendo o registro mais recente como 'default'
  if exists (select 1 from public.workspace_state where workspace_id is null or btrim(workspace_id) = '') then
    with ranked as (
      select
        ctid,
        row_number() over (
          order by
            case when workspace_id = 'default' then 0 else 1 end,
            updated_at desc nulls last,
            created_at desc nulls last
        ) as rn
      from public.workspace_state
    )
    update public.workspace_state w
    set workspace_id = case
      when r.rn = 1 and not exists (select 1 from public.workspace_state w2 where w2.workspace_id = 'default' and w2.ctid <> w.ctid) then 'default'
      else 'ws_' || coalesce(w.owner_id::text, substr(md5(random()::text || w.ctid::text), 1, 8))
    end
    from ranked r
    where w.ctid = r.ctid
      and (w.workspace_id is null or btrim(w.workspace_id) = '');
  end if;

  alter table public.workspace_state alter column workspace_id set not null;
  alter table public.workspace_state alter column workspace_id set default 'default';

  -- Garante que a chave primária esteja exatamente em (workspace_id) antes das FKs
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

comment on table public.workspace_state is
  'Estado global compartilhado do workspace MaisObra: permissões por perfil, fornecedores, gestor e preferências.';

-- 4. Tabela de Fornecedores Normalizada
create table if not exists public.workspace_fornecedores (
  id text primary key,
  workspace_id text not null default 'default' references public.workspace_state(workspace_id) on delete cascade,
  nome text not null,
  documento text not null default '',
  categoria text not null default '',
  whatsapp text not null default '',
  email text not null default '',
  cidade text not null default '',
  observacoes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_workspace_fornecedores_ws on public.workspace_fornecedores (workspace_id);

-- 5. Tabela Principal de Obras (Empreendimentos)
create table if not exists public.obras (
  id text primary key,
  workspace_id text not null default 'default',
  owner_id uuid references auth.users(id) on delete set null,
  nome text not null,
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
  updated_at timestamptz not null default now(),
  constraint obras_nome_not_empty check (length(trim(nome)) > 0),
  constraint obras_data_is_obj check (jsonb_typeof(data) = 'object')
);

do $$
begin
  alter table public.obras alter column owner_id drop not null;
exception when others then
  null;
end $$;

alter table public.obras
  add column if not exists workspace_id text not null default 'default',
  add column if not exists owner_id uuid references auth.users(id) on delete set null,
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

create index if not exists idx_obras_owner_id on public.obras (owner_id);
create index if not exists idx_obras_workspace_id on public.obras (workspace_id);
create index if not exists idx_obras_workspace_arquivada on public.obras (workspace_id, arquivada);
create index if not exists idx_obras_data_gin on public.obras using gin (data);

-- 6. Tabelas Relacionais por Módulo da Obra (Populadas Atomicamente)

-- 6.1 Credenciais e Perfis Isolados por Obra (Construtor, Cliente, Visitante)
create table if not exists public.obra_portal_acessos (
  obra_id text not null references public.obras(id) on delete cascade,
  role text not null check (role in ('construtor', 'cliente', 'visitante')),
  username text not null,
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

alter table public.obra_portal_acessos
  add column if not exists cpf_cnpj_digits text;

create index if not exists idx_obra_portal_acessos_lookup on public.obra_portal_acessos (lower(username), role);
create index if not exists idx_obra_portal_acessos_obra_doc on public.obra_portal_acessos (obra_id, cpf_cnpj_digits, role);

-- 6.2 Etapas / Cronograma Físico-Financeiro
create table if not exists public.obra_etapas (
  id text primary key,
  obra_id text not null references public.obras(id) on delete cascade,
  ordem integer not null default 0,
  nome text not null,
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
alter table public.obra_etapas
  add column if not exists valor_mao_de_obra numeric not null default 0,
  add column if not exists valor_material numeric not null default 0;
create index if not exists idx_obra_etapas_obra on public.obra_etapas (obra_id, ordem);

-- 6.3 Lançamentos Financeiros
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
create index if not exists idx_obra_financeiro_obra on public.obra_financeiro (obra_id, data desc);

-- 6.4 Compras e Pedidos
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
create index if not exists idx_obra_compras_obra on public.obra_compras (obra_id, data desc);

-- 6.5 Documentos Anexos de Compra (NF, Recibo, Romaneio)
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
create index if not exists idx_obra_docs_compra_obra on public.obra_documentos_compra (obra_id);

-- 6.6 Diário de Obra (RDO)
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
create index if not exists idx_obra_diarios_obra on public.obra_diarios (obra_id, data desc);

-- 6.7 Funcionários e Prestadores de Serviço
create table if not exists public.obra_colaboradores (
  id text primary key,
  obra_id text not null references public.obras(id) on delete cascade,
  nome text not null,
  funcao text not null default '',
  modalidade text not null default 'contratado' check (modalidade in ('contratado', 'diarista', 'empreita')),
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
  status text not null default 'ativo' check (status in ('ativo', 'inativo')),
  criado_em timestamptz
);
create index if not exists idx_obra_colaboradores_obra on public.obra_colaboradores (obra_id, status);

-- 6.8 Registro de Faltas de Colaboradores
create table if not exists public.obra_colaborador_faltas (
  id text primary key,
  obra_id text not null references public.obras(id) on delete cascade,
  colaborador_id text not null references public.obra_colaboradores(id) on delete cascade,
  data date,
  periodo text not null default 'dia_inteiro' check (periodo in ('dia_inteiro', 'meio_periodo')),
  motivo text not null default ''
);
create index if not exists idx_obra_faltas_obra on public.obra_colaborador_faltas (obra_id, data desc);
create index if not exists idx_obra_faltas_colab on public.obra_colaborador_faltas (colaborador_id);

-- 6.9 Registro de Dias Parados da Obra
create table if not exists public.obra_dias_parados (
  id text primary key,
  obra_id text not null references public.obras(id) on delete cascade,
  data date,
  categoria text not null default 'Outro',
  motivo text not null default '',
  etapa_id text,
  criado_em timestamptz
);
create index if not exists idx_obra_dias_parados_obra on public.obra_dias_parados (obra_id, data desc);

-- 6.10 Relatórios Fotográficos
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
create index if not exists idx_obra_fotos_obra on public.obra_fotos (obra_id);

-- 6.11 Galeria Geral da Obra
create table if not exists public.obra_galeria_fotos (
  id text primary key,
  obra_id text not null references public.obras(id) on delete cascade,
  data_hora text not null default '',
  titulo text not null default '',
  descricao text not null default '',
  image_url text not null default ''
);
create index if not exists idx_obra_galeria_obra on public.obra_galeria_fotos (obra_id);

-- 6.12 Estoque de Materiais
create table if not exists public.obra_estoque_itens (
  id text primary key,
  obra_id text not null references public.obras(id) on delete cascade,
  material text not null default '',
  unidade text not null default 'un',
  quantidade_atual numeric not null default 0,
  estoque_minimo numeric not null default 0,
  custo_unitario numeric not null default 0
);
create index if not exists idx_obra_estoque_obra on public.obra_estoque_itens (obra_id);

-- 6.13 Movimentações de Estoque
create table if not exists public.obra_estoque_movimentos (
  id text primary key,
  obra_id text not null references public.obras(id) on delete cascade,
  estoque_item_id text not null references public.obra_estoque_itens(id) on delete cascade,
  data date,
  tipo text not null default 'entrada' check (tipo in ('entrada', 'saida')),
  quantidade numeric not null default 0,
  etapa_id text not null default '',
  observacao text not null default ''
);
create index if not exists idx_obra_estoque_mov_obra on public.obra_estoque_movimentos (obra_id, data desc);

-- 6.14 Perdas e Retrabalhos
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
create index if not exists idx_obra_perdas_obra on public.obra_perdas (obra_id, status);

-- 6.15 Assinaturas Digitais e Termos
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
create index if not exists idx_obra_assinaturas_obra on public.obra_assinaturas (obra_id, status);

-- 6.16 Cadastro da Empresa Visitante por Obra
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

-- 6.17 Propostas, Orçamentos e Portfólios Enviados pelo Visitante / Fornecedores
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
create index if not exists idx_obra_visitante_envios_obra on public.obra_visitante_envios (obra_id, status);

-- Garante colunas incrementais nas tabelas normalizadas caso já existissem de versões anteriores
alter table public.obra_portal_acessos
  add column if not exists expira_em date,
  add column if not exists observacoes text not null default '',
  add column if not exists profile jsonb not null default '{}'::jsonb;

alter table public.obra_etapas
  add column if not exists percentual_orcamento numeric,
  add column if not exists data_real_inicio date,
  add column if not exists data_real_fim date,
  add column if not exists andamento_semanal jsonb not null default '[]'::jsonb;

alter table public.obra_compras
  add column if not exists tipo_comprovante text,
  add column if not exists estoque_item_id text,
  add column if not exists alimentar_estoque boolean not null default false,
  add column if not exists estoque_alimentado boolean not null default false;

alter table public.obra_documentos_compra
  add column if not exists adicionado_por_perfil text,
  add column if not exists adicionado_em timestamptz;

alter table public.obra_diarios
  add column if not exists criado_por text,
  add column if not exists editado_por text,
  add column if not exists editado_em timestamptz;

alter table public.obra_colaboradores
  add column if not exists horario_entrada text not null default '07:00',
  add column if not exists horario_saida text not null default '17:00',
  add column if not exists horario_intervalo text not null default '12:00 - 13:00',
  add column if not exists dias_trabalho jsonb not null default '[]'::jsonb,
  add column if not exists etapa_id text,
  add column if not exists telefone text,
  add column if not exists documento text,
  add column if not exists valor_referencia numeric,
  add column if not exists observacoes text,
  add column if not exists criado_em timestamptz;

alter table public.obra_dias_parados
  add column if not exists etapa_id text,
  add column if not exists criado_em timestamptz;

alter table public.obra_assinaturas
  add column if not exists metragem_referencia numeric not null default 0,
  add column if not exists unidade_referencia text not null default 'm²',
  add column if not exists assinante_nome text,
  add column if not exists assinante_documento text,
  add column if not exists assinante_perfil text,
  add column if not exists assinado_em timestamptz,
  add column if not exists assinatura_data_url text,
  add column if not exists hash_verificacao text;

alter table public.obra_visitante_envios
  add column if not exists categoria text not null default 'Outros / Geral',
  add column if not exists observacoes_gestor text,
  add column if not exists fotos_urls jsonb not null default '[]'::jsonb,
  add column if not exists empresa_snapshot jsonb not null default '{}'::jsonb;

-- 7. Tabelas de Sessões de Portal e Barramento Realtime (Sem dados sensíveis)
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
  last_obra_id text,
  last_entity text not null default 'obra',
  actor_role text not null default 'gestor',
  version bigint not null default 1,
  updated_at timestamptz not null default now()
);

-- 8. Triggers de Sincronização Relacional Automática
create or replace function public.sync_workspace_fornecedores()
returns trigger
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  delete from public.workspace_fornecedores
  where workspace_id = new.workspace_id
    and id not in (
      select f->>'id'
      from jsonb_array_elements(public.safe_jsonb_array(new.fornecedores)) as f
      where coalesce(f->>'id', '') <> ''
    );

  insert into public.workspace_fornecedores (
    id, workspace_id, nome, documento, categoria, whatsapp, email, cidade, observacoes, updated_at
  )
  select distinct on (f->>'id')
    f->>'id',
    new.workspace_id,
    coalesce(f->>'nome', ''),
    coalesce(f->>'documento', ''),
    coalesce(f->>'categoria', ''),
    coalesce(f->>'whatsapp', ''),
    coalesce(f->>'email', ''),
    coalesce(f->>'cidade', ''),
    coalesce(f->>'observacoes', ''),
    now()
  from jsonb_array_elements(public.safe_jsonb_array(new.fornecedores)) as f
  where coalesce(f->>'id', '') <> ''
  order by f->>'id'
  on conflict (id) do update set
    workspace_id = excluded.workspace_id,
    nome = excluded.nome,
    documento = excluded.documento,
    categoria = excluded.categoria,
    whatsapp = excluded.whatsapp,
    email = excluded.email,
    cidade = excluded.cidade,
    observacoes = excluded.observacoes,
    updated_at = now();

  return new;
end;
$$;

drop trigger if exists trg_workspace_state_updated_at on public.workspace_state;
create trigger trg_workspace_state_updated_at
  before update on public.workspace_state
  for each row execute function public.set_updated_at();

drop trigger if exists trg_workspace_fornecedores_sync on public.workspace_state;
create trigger trg_workspace_fornecedores_sync
  after insert or update on public.workspace_state
  for each row execute function public.sync_workspace_fornecedores();

create or replace function public.prepare_obra_columns()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at := now();
  new.data := public.safe_jsonb_object(new.data);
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

drop trigger if exists trg_obras_updated_at on public.obras;
drop trigger if exists trg_obras_prepare_columns on public.obras;
create trigger trg_obras_prepare_columns
  before insert or update on public.obras
  for each row execute function public.prepare_obra_columns();

create or replace function public.sync_obra_normalized_tables()
returns trigger
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_role text;
  v_acc jsonb;
  v_prof jsonb;
  v_raw_pass text;
  v_old_raw_pass text;
  v_existing_hash text;
  v_pass_hash text;
  v_emp jsonb;
begin
  -- 1. Credenciais e Perfis por Portal (construtor, cliente, visitante)
  if (TG_OP = 'INSERT'
      or (new.data->'projectAccounts' is distinct from old.data->'projectAccounts')
      or (new.data->'projectProfiles' is distinct from old.data->'projectProfiles'))
     and jsonb_typeof(new.data->'projectAccounts') = 'object' then
    foreach v_role in array array['construtor', 'cliente', 'visitante'] loop
      v_acc := new.data->'projectAccounts'->v_role;
      v_prof := coalesce(new.data->'projectProfiles'->v_role, '{}'::jsonb);
      if v_acc is not null and jsonb_typeof(v_acc) = 'object' then
        v_raw_pass := nullif(btrim(coalesce(v_acc->>'password', '')), '');
        v_old_raw_pass := case
          when TG_OP = 'UPDATE' then nullif(btrim(coalesce(old.data->'projectAccounts'->v_role->>'password', '')), '')
          else null
        end;

        select password_hash into v_existing_hash
        from public.obra_portal_acessos
        where obra_id = new.id and role = v_role;

        if v_raw_pass is not null then
          if v_existing_hash is null or TG_OP = 'INSERT' or v_raw_pass is distinct from v_old_raw_pass then
            v_pass_hash := crypt(v_raw_pass, gen_salt('bf'));
          else
            v_pass_hash := v_existing_hash;
          end if;
        elsif v_existing_hash is not null then
          v_pass_hash := v_existing_hash;
        else
          -- Garante senha inicial padrão '123' se cache local enviou password vazio na migração inicial
          v_pass_hash := crypt('123', gen_salt('bf'));
        end if;

        insert into public.obra_portal_acessos (
          obra_id, role, username, cpf_cnpj_digits, password_hash, ativo, expira_em, observacoes, profile, updated_at
        )
        values (
          new.id,
          v_role,
          coalesce(nullif(btrim(v_acc->>'username'), ''), v_role),
          nullif(
            coalesce(
              nullif(regexp_replace(coalesce(v_acc->>'cpfCnpj', ''), '\D', '', 'g'), ''),
              nullif(regexp_replace(coalesce(v_prof->>'cpf', ''), '\D', '', 'g'), ''),
              nullif(regexp_replace(coalesce(v_acc->>'username', ''), '\D', '', 'g'), '')
            ),
            ''
          ),
          v_pass_hash,
          public.safe_boolean(v_acc->>'ativo', v_role <> 'visitante'),
          public.safe_date(v_acc->>'expiraEm'),
          coalesce(v_acc->>'observacoes', ''),
          public.safe_jsonb_object(v_prof),
          now()
        )
        on conflict (obra_id, role) do update set
          username = excluded.username,
          cpf_cnpj_digits = coalesce(excluded.cpf_cnpj_digits, public.obra_portal_acessos.cpf_cnpj_digits),
          password_hash = coalesce(excluded.password_hash, public.obra_portal_acessos.password_hash),
          ativo = excluded.ativo,
          expira_em = excluded.expira_em,
          observacoes = excluded.observacoes,
          profile = excluded.profile,
          updated_at = now();
      end if;
    end loop;
  end if;

  -- 2. Etapas
  if TG_OP = 'INSERT' or (new.data->'etapas' is distinct from old.data->'etapas') then
    delete from public.obra_etapas where obra_id = new.id;
    insert into public.obra_etapas (
      id, obra_id, ordem, nome, unidade, metragem_prevista, metragem_executada,
      valor_orcado, valor_mao_de_obra, valor_material, percentual_orcamento,
      data_inicio, data_fim, data_real_inicio, data_real_fim,
      andamento_semanal, responsavel, status
    )
    select distinct on (e.val->>'id')
      e.val->>'id',
      new.id,
      e.idx::integer,
      coalesce(e.val->>'nome', ''),
      coalesce(e.val->>'unidade', 'm²'),
      public.safe_numeric(e.val->>'metragemPrevista', 0),
      public.safe_numeric(e.val->>'metragemExecutada', 0),
      public.safe_numeric(e.val->>'valorOrcado', 0),
      public.safe_numeric(e.val->>'valorMaoDeObra', 0),
      public.safe_numeric(e.val->>'valorMaterial', 0),
      public.safe_numeric(e.val->>'percentualOrcamento', null),
      public.safe_date(e.val->>'dataInicio'),
      public.safe_date(e.val->>'dataFim'),
      public.safe_date(e.val->>'dataRealInicio'),
      public.safe_date(e.val->>'dataRealFim'),
      public.safe_jsonb_array(e.val->'andamentoSemanal'),
      coalesce(e.val->>'responsavel', ''),
      coalesce(e.val->>'status', 'nao_iniciada')
    from jsonb_array_elements(public.safe_jsonb_array(new.data->'etapas')) with ordinality as e(val, idx)
    where coalesce(e.val->>'id', '') <> ''
    order by e.val->>'id', e.idx desc
    on conflict (id) do update set
      obra_id = excluded.obra_id,
      ordem = excluded.ordem,
      nome = excluded.nome,
      unidade = excluded.unidade,
      metragem_prevista = excluded.metragem_prevista,
      metragem_executada = excluded.metragem_executada,
      valor_orcado = excluded.valor_orcado,
      valor_mao_de_obra = excluded.valor_mao_de_obra,
      valor_material = excluded.valor_material,
      percentual_orcamento = excluded.percentual_orcamento,
      data_inicio = excluded.data_inicio,
      data_fim = excluded.data_fim,
      data_real_inicio = excluded.data_real_inicio,
      data_real_fim = excluded.data_real_fim,
      andamento_semanal = excluded.andamento_semanal,
      responsavel = excluded.responsavel,
      status = excluded.status;
  end if;

  -- 3. Financeiro
  if TG_OP = 'INSERT' or (new.data->'financeiro' is distinct from old.data->'financeiro') then
    delete from public.obra_financeiro where obra_id = new.id;
    insert into public.obra_financeiro (
      id, obra_id, data, tipo, categoria, etapa_id, descricao, valor, status
    )
    select distinct on (f->>'id')
      f->>'id',
      new.id,
      public.safe_date(f->>'data'),
      coalesce(f->>'tipo', 'despesa'),
      coalesce(f->>'categoria', 'Outros'),
      coalesce(f->>'etapaId', ''),
      coalesce(f->>'descricao', ''),
      public.safe_numeric(f->>'valor', 0),
      coalesce(f->>'status', 'previsto')
    from jsonb_array_elements(public.safe_jsonb_array(new.data->'financeiro')) as f
    where coalesce(f->>'id', '') <> ''
    order by f->>'id'
    on conflict (id) do update set
      obra_id = excluded.obra_id,
      data = excluded.data,
      tipo = excluded.tipo,
      categoria = excluded.categoria,
      etapa_id = excluded.etapa_id,
      descricao = excluded.descricao,
      valor = excluded.valor,
      status = excluded.status;
  end if;

  -- 4. Compras
  if TG_OP = 'INSERT' or (new.data->'compras' is distinct from old.data->'compras') then
    delete from public.obra_compras where obra_id = new.id;
    insert into public.obra_compras (
      id, obra_id, data, fornecedor_id, etapa_id, material, unidade, quantidade,
      valor_unitario, valor_total, nota_fiscal, tipo_comprovante, status,
      estoque_item_id, alimentar_estoque, estoque_alimentado
    )
    select distinct on (c->>'id')
      c->>'id',
      new.id,
      public.safe_date(c->>'data'),
      coalesce(c->>'fornecedorId', ''),
      coalesce(c->>'etapaId', ''),
      coalesce(c->>'material', ''),
      coalesce(c->>'unidade', 'un'),
      public.safe_numeric(c->>'quantidade', 0),
      public.safe_numeric(c->>'valorUnitario', 0),
      public.safe_numeric(c->>'valorTotal', 0),
      coalesce(c->>'notaFiscal', ''),
      c->>'tipoComprovante',
      coalesce(c->>'status', 'cotacao'),
      c->>'estoqueItemId',
      public.safe_boolean(c->>'alimentarEstoque', false),
      public.safe_boolean(c->>'estoqueAlimentado', false)
    from jsonb_array_elements(public.safe_jsonb_array(new.data->'compras')) as c
    where coalesce(c->>'id', '') <> ''
    order by c->>'id'
    on conflict (id) do update set
      obra_id = excluded.obra_id,
      data = excluded.data,
      fornecedor_id = excluded.fornecedor_id,
      etapa_id = excluded.etapa_id,
      material = excluded.material,
      unidade = excluded.unidade,
      quantidade = excluded.quantidade,
      valor_unitario = excluded.valor_unitario,
      valor_total = excluded.valor_total,
      nota_fiscal = excluded.nota_fiscal,
      tipo_comprovante = excluded.tipo_comprovante,
      status = excluded.status,
      estoque_item_id = excluded.estoque_item_id,
      alimentar_estoque = excluded.alimentar_estoque,
      estoque_alimentado = excluded.estoque_alimentado;
  end if;

  -- 5. Documentos de Compra
  if TG_OP = 'INSERT' or (new.data->'documentosCompra' is distinct from old.data->'documentosCompra') then
    delete from public.obra_documentos_compra where obra_id = new.id;
    insert into public.obra_documentos_compra (
      id, obra_id, tipo, numero, descricao, compra_id, fornecedor_id,
      arquivo_nome, arquivo_data_url, data_emissao, adicionado_por_perfil, adicionado_em
    )
    select distinct on (dc->>'id')
      dc->>'id',
      new.id,
      coalesce(dc->>'tipo', 'nota_fiscal'),
      coalesce(dc->>'numero', ''),
      coalesce(dc->>'descricao', ''),
      dc->>'compraId',
      dc->>'fornecedorId',
      dc->>'arquivoNome',
      dc->>'arquivoDataUrl',
      public.safe_date(dc->>'dataEmissao'),
      dc->>'adicionadoPorPerfil',
      public.safe_timestamptz(dc->>'adicionadoEm')
    from jsonb_array_elements(public.safe_jsonb_array(new.data->'documentosCompra')) as dc
    where coalesce(dc->>'id', '') <> ''
    order by dc->>'id'
    on conflict (id) do update set
      obra_id = excluded.obra_id,
      tipo = excluded.tipo,
      numero = excluded.numero,
      descricao = excluded.descricao,
      compra_id = excluded.compra_id,
      fornecedor_id = excluded.fornecedor_id,
      arquivo_nome = excluded.arquivo_nome,
      arquivo_data_url = excluded.arquivo_data_url,
      data_emissao = excluded.data_emissao,
      adicionado_por_perfil = excluded.adicionado_por_perfil,
      adicionado_em = excluded.adicionado_em;
  end if;

  -- 6. Diário de Obra (RDO)
  if TG_OP = 'INSERT' or (new.data->'diarios' is distinct from old.data->'diarios') then
    delete from public.obra_diarios where obra_id = new.id;
    insert into public.obra_diarios (
      id, obra_id, data, etapa_id, clima_manha, clima_tarde, efetivo_proprio,
      efetivo_terceiro, metragem_dia, unidade_dia, atividades, ocorrencias,
      responsavel, foto_ids, criado_por, editado_por, editado_em
    )
    select distinct on (d->>'id')
      d->>'id',
      new.id,
      public.safe_date(d->>'data'),
      coalesce(d->>'etapaId', ''),
      coalesce(d->>'climaManha', 'Ensolarado'),
      coalesce(d->>'climaTarde', 'Ensolarado'),
      public.safe_integer(d->>'efetivoProprio', 0),
      public.safe_integer(d->>'efetivoTerceiro', 0),
      public.safe_numeric(d->>'metragemDia', 0),
      coalesce(d->>'unidadeDia', 'm²'),
      coalesce(d->>'atividades', ''),
      coalesce(d->>'ocorrencias', ''),
      coalesce(d->>'responsavel', ''),
      public.safe_jsonb_array(d->'fotoIds'),
      d->>'criadoPor',
      d->>'editadoPor',
      public.safe_timestamptz(d->>'editadoEm')
    from jsonb_array_elements(public.safe_jsonb_array(new.data->'diarios')) as d
    where coalesce(d->>'id', '') <> ''
    order by d->>'id'
    on conflict (id) do update set
      obra_id = excluded.obra_id,
      data = excluded.data,
      etapa_id = excluded.etapa_id,
      clima_manha = excluded.clima_manha,
      clima_tarde = excluded.clima_tarde,
      efetivo_proprio = excluded.efetivo_proprio,
      efetivo_terceiro = excluded.efetivo_terceiro,
      metragem_dia = excluded.metragem_dia,
      unidade_dia = excluded.unidade_dia,
      atividades = excluded.atividades,
      ocorrencias = excluded.ocorrencias,
      responsavel = excluded.responsavel,
      foto_ids = excluded.foto_ids,
      criado_por = excluded.criado_por,
      editado_por = excluded.editado_por,
      editado_em = excluded.editado_em;
  end if;

  -- 7. Funcionários, Prestadores e Faltas
  if TG_OP = 'INSERT' or (new.data->'colaboradores' is distinct from old.data->'colaboradores') then
    delete from public.obra_colaboradores where obra_id = new.id;
    insert into public.obra_colaboradores (
      id, obra_id, nome, funcao, modalidade, data_inicio, horario_entrada,
      horario_saida, horario_intervalo, dias_trabalho, etapa_id, telefone,
      documento, valor_referencia, observacoes, status, criado_em
    )
    select distinct on (col->>'id')
      col->>'id',
      new.id,
      coalesce(col->>'nome', ''),
      coalesce(col->>'funcao', ''),
      case
        when col->>'modalidade' in ('contratado', 'diarista', 'empreita') then col->>'modalidade'
        else 'contratado'
      end,
      public.safe_date(col->>'dataInicio'),
      coalesce(col->>'horarioEntrada', '07:00'),
      coalesce(col->>'horarioSaida', '17:00'),
      coalesce(col->>'horarioIntervalo', '12:00 - 13:00'),
      public.safe_jsonb_array(col->'diasTrabalho'),
      col->>'etapaId',
      col->>'telefone',
      col->>'documento',
      public.safe_numeric(col->>'valorReferencia', null),
      col->>'observacoes',
      case when col->>'status' in ('ativo', 'inativo') then col->>'status' else 'ativo' end,
      public.safe_timestamptz(col->>'criadoEm')
    from jsonb_array_elements(public.safe_jsonb_array(new.data->'colaboradores')) as col
    where coalesce(col->>'id', '') <> ''
    order by col->>'id'
    on conflict (id) do update set
      obra_id = excluded.obra_id,
      nome = excluded.nome,
      funcao = excluded.funcao,
      modalidade = excluded.modalidade,
      data_inicio = excluded.data_inicio,
      horario_entrada = excluded.horario_entrada,
      horario_saida = excluded.horario_saida,
      horario_intervalo = excluded.horario_intervalo,
      dias_trabalho = excluded.dias_trabalho,
      etapa_id = excluded.etapa_id,
      telefone = excluded.telefone,
      documento = excluded.documento,
      valor_referencia = excluded.valor_referencia,
      observacoes = excluded.observacoes,
      status = excluded.status,
      criado_em = excluded.criado_em;

    delete from public.obra_colaborador_faltas where obra_id = new.id;
    insert into public.obra_colaborador_faltas (
      id, obra_id, colaborador_id, data, periodo, motivo
    )
    select distinct on (flt->>'id')
      flt->>'id',
      new.id,
      col->>'id',
      public.safe_date(flt->>'data'),
      case when flt->>'periodo' in ('dia_inteiro', 'meio_periodo') then flt->>'periodo' else 'dia_inteiro' end,
      coalesce(flt->>'motivo', '')
    from jsonb_array_elements(public.safe_jsonb_array(new.data->'colaboradores')) as col
    cross join lateral jsonb_array_elements(public.safe_jsonb_array(col->'faltas')) as flt
    where coalesce(col->>'id', '') <> '' and coalesce(flt->>'id', '') <> ''
    order by flt->>'id'
    on conflict (id) do update set
      obra_id = excluded.obra_id,
      colaborador_id = excluded.colaborador_id,
      data = excluded.data,
      periodo = excluded.periodo,
      motivo = excluded.motivo;
  end if;

  -- 8. Dias Parados
  if TG_OP = 'INSERT' or (new.data->'diasParados' is distinct from old.data->'diasParados') then
    delete from public.obra_dias_parados where obra_id = new.id;
    insert into public.obra_dias_parados (
      id, obra_id, data, categoria, motivo, etapa_id, criado_em
    )
    select distinct on (dp->>'id')
      dp->>'id',
      new.id,
      public.safe_date(dp->>'data'),
      coalesce(dp->>'categoria', 'Outro'),
      coalesce(dp->>'motivo', ''),
      dp->>'etapaId',
      public.safe_timestamptz(dp->>'criadoEm')
    from jsonb_array_elements(public.safe_jsonb_array(new.data->'diasParados')) as dp
    where coalesce(dp->>'id', '') <> ''
    order by dp->>'id'
    on conflict (id) do update set
      obra_id = excluded.obra_id,
      data = excluded.data,
      categoria = excluded.categoria,
      motivo = excluded.motivo,
      etapa_id = excluded.etapa_id,
      criado_em = excluded.criado_em;
  end if;

  -- 9. Fotos de Relatório e Galeria
  if TG_OP = 'INSERT' or (new.data->'fotos' is distinct from old.data->'fotos') then
    delete from public.obra_fotos where obra_id = new.id;
    insert into public.obra_fotos (
      id, obra_id, data_hora, etapa_id, titulo, descricao, metragem_apontada, unidade, image_url, autor
    )
    select distinct on (ft->>'id')
      ft->>'id',
      new.id,
      coalesce(ft->>'dataHora', ''),
      coalesce(ft->>'etapaId', ''),
      coalesce(ft->>'titulo', ''),
      coalesce(ft->>'descricao', ''),
      public.safe_numeric(ft->>'metragemApontada', 0),
      coalesce(ft->>'unidade', 'm²'),
      coalesce(ft->>'imageUrl', ''),
      coalesce(ft->>'autor', '')
    from jsonb_array_elements(public.safe_jsonb_array(new.data->'fotos')) as ft
    where coalesce(ft->>'id', '') <> ''
    order by ft->>'id'
    on conflict (id) do update set
      obra_id = excluded.obra_id,
      data_hora = excluded.data_hora,
      etapa_id = excluded.etapa_id,
      titulo = excluded.titulo,
      descricao = excluded.descricao,
      metragem_apontada = excluded.metragem_apontada,
      unidade = excluded.unidade,
      image_url = excluded.image_url,
      autor = excluded.autor;
  end if;

  if TG_OP = 'INSERT' or (new.data->'galeriaFotos' is distinct from old.data->'galeriaFotos') then
    delete from public.obra_galeria_fotos where obra_id = new.id;
    insert into public.obra_galeria_fotos (
      id, obra_id, data_hora, titulo, descricao, image_url
    )
    select distinct on (gf->>'id')
      gf->>'id',
      new.id,
      coalesce(gf->>'dataHora', ''),
      coalesce(gf->>'titulo', ''),
      coalesce(gf->>'descricao', ''),
      coalesce(gf->>'imageUrl', '')
    from jsonb_array_elements(public.safe_jsonb_array(new.data->'galeriaFotos')) as gf
    where coalesce(gf->>'id', '') <> ''
    order by gf->>'id'
    on conflict (id) do update set
      obra_id = excluded.obra_id,
      data_hora = excluded.data_hora,
      titulo = excluded.titulo,
      descricao = excluded.descricao,
      image_url = excluded.image_url;
  end if;

  -- 10. Estoque e Movimentações
  if TG_OP = 'INSERT' or (new.data->'estoque' is distinct from old.data->'estoque') then
    delete from public.obra_estoque_itens where obra_id = new.id;
    insert into public.obra_estoque_itens (
      id, obra_id, material, unidade, quantidade_atual, estoque_minimo, custo_unitario
    )
    select distinct on (est->>'id')
      est->>'id',
      new.id,
      coalesce(est->>'material', ''),
      coalesce(est->>'unidade', 'un'),
      public.safe_numeric(est->>'quantidadeAtual', 0),
      public.safe_numeric(est->>'estoqueMinimo', 0),
      public.safe_numeric(est->>'custoUnitario', 0)
    from jsonb_array_elements(public.safe_jsonb_array(new.data->'estoque')) as est
    where coalesce(est->>'id', '') <> ''
    order by est->>'id'
    on conflict (id) do update set
      obra_id = excluded.obra_id,
      material = excluded.material,
      unidade = excluded.unidade,
      quantidade_atual = excluded.quantidade_atual,
      estoque_minimo = excluded.estoque_minimo,
      custo_unitario = excluded.custo_unitario;

    delete from public.obra_estoque_movimentos where obra_id = new.id;
    insert into public.obra_estoque_movimentos (
      id, obra_id, estoque_item_id, data, tipo, quantidade, etapa_id, observacao
    )
    select distinct on (mov->>'id')
      mov->>'id',
      new.id,
      est->>'id',
      public.safe_date(mov->>'data'),
      case when mov->>'tipo' in ('entrada', 'saida') then mov->>'tipo' else 'entrada' end,
      public.safe_numeric(mov->>'quantidade', 0),
      coalesce(mov->>'etapaId', ''),
      coalesce(mov->>'observacao', '')
    from jsonb_array_elements(public.safe_jsonb_array(new.data->'estoque')) as est
    cross join lateral jsonb_array_elements(public.safe_jsonb_array(est->'movimentos')) as mov
    where coalesce(est->>'id', '') <> '' and coalesce(mov->>'id', '') <> ''
    order by mov->>'id'
    on conflict (id) do update set
      obra_id = excluded.obra_id,
      estoque_item_id = excluded.estoque_item_id,
      data = excluded.data,
      tipo = excluded.tipo,
      quantidade = excluded.quantidade,
      etapa_id = excluded.etapa_id,
      observacao = excluded.observacao;
  end if;

  -- 11. Perdas e Retrabalhos
  if TG_OP = 'INSERT' or (new.data->'perdas' is distinct from old.data->'perdas') then
    delete from public.obra_perdas where obra_id = new.id;
    insert into public.obra_perdas (
      id, obra_id, data, tipo, etapa_id, descricao, quantidade, unidade,
      custo_estimado, causa_raiz, acao_corretiva, status
    )
    select distinct on (pr->>'id')
      pr->>'id',
      new.id,
      public.safe_date(pr->>'data'),
      coalesce(pr->>'tipo', 'perda_material'),
      coalesce(pr->>'etapaId', ''),
      coalesce(pr->>'descricao', ''),
      public.safe_numeric(pr->>'quantidade', 0),
      coalesce(pr->>'unidade', 'un'),
      public.safe_numeric(pr->>'custoEstimado', 0),
      coalesce(pr->>'causaRaiz', 'Outro'),
      coalesce(pr->>'acaoCorretiva', ''),
      coalesce(pr->>'status', 'aberta')
    from jsonb_array_elements(public.safe_jsonb_array(new.data->'perdas')) as pr
    where coalesce(pr->>'id', '') <> ''
    order by pr->>'id'
    on conflict (id) do update set
      obra_id = excluded.obra_id,
      data = excluded.data,
      tipo = excluded.tipo,
      etapa_id = excluded.etapa_id,
      descricao = excluded.descricao,
      quantidade = excluded.quantidade,
      unidade = excluded.unidade,
      custo_estimado = excluded.custo_estimado,
      causa_raiz = excluded.causa_raiz,
      acao_corretiva = excluded.acao_corretiva,
      status = excluded.status;
  end if;

  -- 12. Assinaturas Digitais
  if TG_OP = 'INSERT' or (new.data->'assinaturas' is distinct from old.data->'assinaturas') then
    delete from public.obra_assinaturas where obra_id = new.id;
    insert into public.obra_assinaturas (
      id, obra_id, titulo, tipo, criado_em, etapa_id, resumo, valor_referencia,
      metragem_referencia, unidade_referencia, provedor, status, assinante_nome,
      assinante_documento, assinante_perfil, assinado_em, assinatura_data_url, hash_verificacao
    )
    select distinct on (asg->>'id')
      asg->>'id',
      new.id,
      coalesce(asg->>'titulo', ''),
      coalesce(asg->>'tipo', 'Boletim de Medição'),
      coalesce(asg->>'criadoEm', ''),
      coalesce(asg->>'etapaId', ''),
      coalesce(asg->>'resumo', ''),
      public.safe_numeric(asg->>'valorReferencia', 0),
      public.safe_numeric(asg->>'metragemReferencia', 0),
      coalesce(asg->>'unidadeReferencia', 'm²'),
      coalesce(asg->>'provedor', 'Assinatura Nativa MaisObra'),
      coalesce(asg->>'status', 'pendente'),
      asg->>'assinanteNome',
      asg->>'assinanteDocumento',
      asg->>'assinantePerfil',
      public.safe_timestamptz(asg->>'assinadoEm'),
      asg->>'assinaturaDataUrl',
      asg->>'hashVerificacao'
    from jsonb_array_elements(public.safe_jsonb_array(new.data->'assinaturas')) as asg
    where coalesce(asg->>'id', '') <> ''
    order by asg->>'id'
    on conflict (id) do update set
      obra_id = excluded.obra_id,
      titulo = excluded.titulo,
      tipo = excluded.tipo,
      criado_em = excluded.criado_em,
      etapa_id = excluded.etapa_id,
      resumo = excluded.resumo,
      valor_referencia = excluded.valor_referencia,
      metragem_referencia = excluded.metragem_referencia,
      unidade_referencia = excluded.unidade_referencia,
      provedor = excluded.provedor,
      status = excluded.status,
      assinante_nome = excluded.assinante_nome,
      assinante_documento = excluded.assinante_documento,
      assinante_perfil = excluded.assinante_perfil,
      assinado_em = excluded.assinado_em,
      assinatura_data_url = excluded.assinatura_data_url,
      hash_verificacao = excluded.hash_verificacao;
  end if;

  -- 13. Empresa Visitante e Envios/Orçamentos
  if TG_OP = 'INSERT' or (new.data->'visitanteEmpresa' is distinct from old.data->'visitanteEmpresa') then
    v_emp := public.safe_jsonb_object(new.data->'visitanteEmpresa');
    insert into public.obra_visitante_empresas (
      obra_id, razao_social, cnpj, responsavel, telefone, email, especialidade, cidade, observacoes, atualizado_em
    )
    values (
      new.id,
      coalesce(v_emp->>'razaoSocial', ''),
      coalesce(v_emp->>'cnpj', ''),
      coalesce(v_emp->>'responsavel', ''),
      coalesce(v_emp->>'telefone', ''),
      coalesce(v_emp->>'email', ''),
      coalesce(v_emp->>'especialidade', ''),
      coalesce(v_emp->>'cidade', ''),
      coalesce(v_emp->>'observacoes', ''),
      public.safe_timestamptz(v_emp->>'atualizadoEm')
    )
    on conflict (obra_id) do update set
      razao_social = excluded.razao_social,
      cnpj = excluded.cnpj,
      responsavel = excluded.responsavel,
      telefone = excluded.telefone,
      email = excluded.email,
      especialidade = excluded.especialidade,
      cidade = excluded.cidade,
      observacoes = excluded.observacoes,
      atualizado_em = excluded.atualizado_em;
  end if;

  if TG_OP = 'INSERT' or (new.data->'visitanteEnvios' is distinct from old.data->'visitanteEnvios') then
    delete from public.obra_visitante_envios where obra_id = new.id;
    insert into public.obra_visitante_envios (
      id, obra_id, tipo, categoria, titulo, descricao, etapa_id, valor_proposto,
      prazo_entrega, condicoes_pagamento, arquivo_nome, arquivo_data_url,
      fotos_urls, empresa_snapshot, status, observacoes_gestor, criado_em
    )
    select distinct on (ve->>'id')
      ve->>'id',
      new.id,
      coalesce(ve->>'tipo', 'proposta'),
      coalesce(nullif(btrim(ve->>'categoria'), ''), 'Outros / Geral'),
      coalesce(ve->>'titulo', ''),
      coalesce(ve->>'descricao', ''),
      ve->>'etapaId',
      public.safe_numeric(ve->>'valorProposto', null),
      ve->>'prazoEntrega',
      ve->>'condicoesPagamento',
      ve->>'arquivoNome',
      ve->>'arquivoDataUrl',
      public.safe_jsonb_array(ve->'fotosUrls'),
      public.safe_jsonb_object(ve->'empresaSnapshot'),
      coalesce(ve->>'status', 'recebida'),
      ve->>'observacoesGestor',
      public.safe_timestamptz(ve->>'criadoEm')
    from jsonb_array_elements(public.safe_jsonb_array(new.data->'visitanteEnvios')) as ve
    where coalesce(ve->>'id', '') <> ''
    order by ve->>'id'
    on conflict (id) do update set
      obra_id = excluded.obra_id,
      tipo = excluded.tipo,
      categoria = excluded.categoria,
      titulo = excluded.titulo,
      descricao = excluded.descricao,
      etapa_id = excluded.etapa_id,
      valor_proposto = excluded.valor_proposto,
      prazo_entrega = excluded.prazo_entrega,
      condicoes_pagamento = excluded.condicoes_pagamento,
      arquivo_nome = excluded.arquivo_nome,
      arquivo_data_url = excluded.arquivo_data_url,
      fotos_urls = excluded.fotos_urls,
      empresa_snapshot = excluded.empresa_snapshot,
      status = excluded.status,
      observacoes_gestor = excluded.observacoes_gestor,
      criado_em = excluded.criado_em;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_obras_sync_normalized on public.obras;
create trigger trg_obras_sync_normalized
  after insert or update on public.obras
  for each row execute function public.sync_obra_normalized_tables();

-- Backfill automático caso já existam obras da versão anterior
do $$
declare
  v_obra record;
  v_role text;
  v_acc jsonb;
  v_prof jsonb;
  v_raw_pass text;
  v_existing_hash text;
  v_pass_hash text;
begin
  if exists (select 1 from public.obras limit 1) and not exists (select 1 from public.workspace_state where workspace_id = 'default') then
    insert into public.workspace_state (workspace_id) values ('default') on conflict (workspace_id) do nothing;
  end if;
  update public.obras set workspace_id = coalesce(workspace_id, 'default');
  update public.workspace_state set workspace_id = workspace_id;

  -- Garante credenciais sincronizadas em obra_portal_acessos para todas as obras existentes
  for v_obra in select id, data from public.obras loop
    foreach v_role in array array['construtor', 'cliente', 'visitante'] loop
      v_acc := public.safe_jsonb_object(v_obra.data->'projectAccounts'->v_role);
      v_prof := public.safe_jsonb_object(v_obra.data->'projectProfiles'->v_role);
      v_raw_pass := nullif(btrim(coalesce(v_acc->>'password', '')), '');

      select password_hash into v_existing_hash
      from public.obra_portal_acessos
      where obra_id = v_obra.id and role = v_role;

      if v_existing_hash is not null then
        v_pass_hash := v_existing_hash;
      elsif v_raw_pass is not null then
        v_pass_hash := crypt(v_raw_pass, gen_salt('bf'));
      else
        v_pass_hash := crypt('123', gen_salt('bf'));
      end if;

      insert into public.obra_portal_acessos (
        obra_id, role, username, cpf_cnpj_digits, password_hash, ativo, expira_em, observacoes, profile, updated_at
      )
      values (
        v_obra.id,
        v_role,
        coalesce(nullif(btrim(v_acc->>'username'), ''), v_role),
        nullif(
          coalesce(
            nullif(regexp_replace(coalesce(v_acc->>'cpfCnpj', ''), '\D', '', 'g'), ''),
            nullif(regexp_replace(coalesce(v_prof->>'cpf', ''), '\D', '', 'g'), ''),
            nullif(regexp_replace(coalesce(v_acc->>'username', ''), '\D', '', 'g'), '')
          ),
          ''
        ),
        v_pass_hash,
        public.safe_boolean(v_acc->>'ativo', v_role <> 'visitante'),
        public.safe_date(v_acc->>'expiraEm'),
        coalesce(v_acc->>'observacoes', ''),
        v_prof,
        now()
      )
      on conflict (obra_id, role) do update set
        password_hash = coalesce(public.obra_portal_acessos.password_hash, excluded.password_hash),
        username = coalesce(nullif(btrim(public.obra_portal_acessos.username), ''), excluded.username),
        cpf_cnpj_digits = coalesce(public.obra_portal_acessos.cpf_cnpj_digits, excluded.cpf_cnpj_digits),
        updated_at = now()
      where public.obra_portal_acessos.password_hash is null
         or btrim(public.obra_portal_acessos.username) = ''
         or public.obra_portal_acessos.cpf_cnpj_digits is null;
    end loop;
  end loop;
end $$;

-- 9. Funções Internas de Autorização & Escopo por Portal (Premissas do MaisObra)
-- Remove assinaturas antigas de RPCs maisobra_* para evitar erro 42P13 / 42725 em reexecuções
do $$
declare
  v_proc record;
begin
  for v_proc in
    select
      n.nspname as schema_name,
      p.proname as func_name,
      pg_get_function_identity_arguments(p.oid) as identity_args
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname like 'maisobra\_%' escape '\'
  loop
    execute format('drop function if exists %I.%I(%s) cascade;', v_proc.schema_name, v_proc.func_name, v_proc.identity_args);
  end loop;
end $$;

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
  v_version bigint;
begin
  insert into public.sync_events (workspace_id, last_obra_id, last_entity, actor_role, version, updated_at)
  values (coalesce(p_workspace_id, 'default'), p_obra_id, coalesce(p_entity, 'obra'), coalesce(p_actor_role, 'gestor'), 1, now())
  on conflict (workspace_id) do update set
    last_obra_id = excluded.last_obra_id,
    last_entity = excluded.last_entity,
    actor_role = excluded.actor_role,
    version = public.sync_events.version + 1,
    updated_at = now()
  returning version into v_version;

  return v_version;
end;
$$;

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
  v_ws_owner uuid;
  v_ws_hash text;
  v_hash text;
  v_sess record;
  v_acesso record;
begin
  select owner_id, gestor_password_hash
  into v_ws_owner, v_ws_hash
  from public.workspace_state
  where public.workspace_state.workspace_id = 'default';

  -- 1. Sessão Supabase Auth (Gestor autenticado por e-mail)
  if v_uid is not null then
    if v_ws_owner = v_uid or (v_ws_owner is null and v_ws_hash is null) then
      return query select true, 'gestor'::text, null::text, 'default'::text;
      return;
    end if;
  end if;

  -- 2. Sessão de Portal verificada por Token em Memória
  if p_session_token is not null and btrim(p_session_token) <> '' then
    v_hash := encode(digest(p_session_token, 'sha256'), 'hex');
    select s.role, s.obra_id, s.workspace_id, s.expires_at
    into v_sess
    from public.portal_sessions s
    where s.token_hash = v_hash and s.expires_at > now();

    if found then
      if v_sess.role = 'gestor' then
        if coalesce((select public.safe_boolean(gestor_account->>'ativo', true) from public.workspace_state ws where ws.workspace_id = v_sess.workspace_id), true) then
          return query select true, 'gestor'::text, null::text, v_sess.workspace_id;
          return;
        end if;
      else
        select a.ativo, a.expira_em
        into v_acesso
        from public.obra_portal_acessos a
        where a.obra_id = v_sess.obra_id and a.role = v_sess.role;

        if found and v_acesso.ativo and (v_acesso.expira_em is null or v_acesso.expira_em >= current_date) then
          return query select true, v_sess.role, v_sess.obra_id, v_sess.workspace_id;
          return;
        end if;
      end if;
    end if;
  end if;

  return query select false, null::text, null::text, null::text;
end;
$$;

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
    -- Visitante: visão panorâmica + cadastro empresa + propostas (sem financeiro, compras, RDO, equipe ou senhas)
    return jsonb_build_object(
      'id', v_out->'id',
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

  -- Construtor / Cliente: remove senhas dos outros portais e oculta financeiro se sem permissão
  v_out := jsonb_set(v_out, '{projectAccounts}', '{}'::jsonb, true);
  if not v_can_fin then
    v_out := jsonb_set(v_out, '{financeiro}', '[]'::jsonb, true);
  end if;
  return v_out;
end;
$$;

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
  where workspace_id = coalesce(p_workspace_id, 'default');

  select coalesce(max(version), coalesce(v_ws_sync_version, 1))
  into v_sync_ver
  from public.sync_events
  where workspace_id = coalesce(p_workspace_id, 'default');

  if p_role = 'gestor' then
    select coalesce(jsonb_agg(
      jsonb_set(o.data, '{_syncVersion}', to_jsonb(o.sync_version), true)
      order by o.created_at asc
    ), '[]'::jsonb)
    into v_projects
    from public.obras o
    where o.workspace_id = coalesce(p_workspace_id, 'default');

    v_gestor_acc := jsonb_build_object(
      'role', 'gestor',
      'username', coalesce(nullif(btrim(v_ws_gestor_account->>'username'), ''), 'gestor'),
      'password', '',
      'ativo', public.safe_boolean(v_ws_gestor_account->>'ativo', true)
    );
  else
    select coalesce(jsonb_agg(
      jsonb_set(
        public.maisobra_sanitize_obra_for_role(o.data, p_role, coalesce(v_ws_permissions, '{}'::jsonb)),
        '{_syncVersion}',
        to_jsonb(o.sync_version),
        true
      )
    ), '[]'::jsonb)
    into v_projects
    from public.obras o
    where o.workspace_id = coalesce(p_workspace_id, 'default')
      and o.id = p_obra_id;

    v_gestor_acc := '{}'::jsonb;
  end if;

  return jsonb_build_object(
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

-- 10. RPCs Públicas Seguras (Chamadas pelo App Web/Mobile)

create or replace function public.maisobra_health_check()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ws_found boolean := false;
  v_ws_owner uuid := null;
  v_ws_hash text := null;
  v_ws_sync_ver bigint := 1;
  v_obras_count integer := 0;
  v_sync_ver bigint := 1;
begin
  select owner_id, gestor_password_hash, coalesce(sync_version, 1)
  into v_ws_owner, v_ws_hash, v_ws_sync_ver
  from public.workspace_state
  where workspace_id = 'default';
  v_ws_found := found;

  select count(*)::integer into v_obras_count
  from public.obras
  where workspace_id = 'default';

  select coalesce(max(version), coalesce(v_ws_sync_ver, 1))
  into v_sync_ver
  from public.sync_events
  where workspace_id = 'default';

  return jsonb_build_object(
    'ok', true,
    'schema_version', 'v2_multiuser',
    'workspace_initialized', (v_ws_found and (v_ws_hash is not null or v_ws_owner is not null or v_obras_count > 0)),
    'has_gestor_password', (v_ws_found and v_ws_hash is not null),
    'obras_count', coalesce(v_obras_count, 0),
    'sync_version', coalesce(v_sync_ver, 1)
  );
end;
$$;

drop function if exists public.maisobra_claim_initial_workspace(text, text, jsonb, jsonb);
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
  v_ws_found boolean := false;
  v_ws_owner uuid := null;
  v_ws_hash text := null;
  v_token text;
  v_token_hash text;
  v_pass_hash text;
  v_obra_id text;
  v_item record;
  v_item_id text;
begin
  select owner_id, gestor_password_hash
  into v_ws_owner, v_ws_hash
  from public.workspace_state
  where workspace_id = 'default'
  for update;
  v_ws_found := found;

  if v_ws_found and (v_ws_hash is not null or (v_ws_owner is not null and v_ws_owner is distinct from v_uid)) then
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
    sync_version, updated_by_role
  )
  values (
    'default',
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

  if p_initial_obras is not null and jsonb_typeof(p_initial_obras) = 'array' then
    for v_item in select t.elem from jsonb_array_elements(p_initial_obras) as t(elem) loop
      if jsonb_typeof(v_item.elem) = 'object' then
        v_item_id := btrim(coalesce(v_item.elem->>'id', ''));
        if v_item_id <> '' then
          if v_obra_id is null then
            v_obra_id := v_item_id;
          end if;
          insert into public.obras (id, workspace_id, owner_id, nome, data, sync_version, updated_by_role)
          values (
            v_item_id,
            'default',
            v_uid,
            coalesce(nullif(btrim(v_item.elem->>'nome'), ''), 'Obra Principal'),
            v_item.elem,
            1,
            'gestor'
          )
          on conflict (id) do nothing;
        end if;
      end if;
    end loop;
  end if;

  if p_initial_obra is not null and jsonb_typeof(p_initial_obra) = 'object' and coalesce(p_initial_obra->>'id', '') <> '' then
    v_obra_id := coalesce(v_obra_id, p_initial_obra->>'id');
    insert into public.obras (id, workspace_id, owner_id, nome, data, sync_version, updated_by_role)
    values (
      p_initial_obra->>'id',
      'default',
      v_uid,
      coalesce(nullif(btrim(p_initial_obra->>'nome'), ''), 'Obra Principal'),
      p_initial_obra,
      1,
      'gestor'
    )
    on conflict (id) do nothing;
  end if;

  v_token := encode(gen_random_bytes(32), 'hex');
  v_token_hash := encode(digest(v_token, 'sha256'), 'hex');
  insert into public.portal_sessions (token_hash, workspace_id, role, obra_id, username, expires_at)
  values (v_token_hash, 'default', 'gestor', null, coalesce(nullif(btrim(p_username), ''), 'gestor'), now() + interval '24 hours');

  perform public.maisobra_emit_sync_event('default', v_obra_id, 'workspace', 'gestor');

  return jsonb_build_object(
    'ok', true,
    'role', 'gestor',
    'session_token', v_token,
    'snapshot', public.maisobra_build_snapshot('gestor', null, 'default')
  );
end;
$$;

create or replace function public.maisobra_portal_login(
  p_identifier text,
  p_password text,
  p_expected_role text default null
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
  v_pass text := coalesce(p_password, '');
  v_pass_trimmed text := btrim(coalesce(p_password, ''));
  v_ws_found boolean := false;
  v_ws_owner uuid := null;
  v_ws_hash text := null;
  v_ws_g_acc jsonb := '{}'::jsonb;
  v_ws_g_prof jsonb := '{}'::jsonb;
  v_g_user text;
  v_g_email text;
  v_g_phone text;
  v_g_cpf text;
  v_g_doc_digits text;
  v_g_ident_match boolean := false;
  v_g_ativo boolean;
  v_match_gestor boolean := false;
  v_roles text[];
  v_r text;
  v_acesso record;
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

  select owner_id, gestor_password_hash, coalesce(gestor_account, '{}'::jsonb), coalesce(gestor_profile, '{}'::jsonb)
  into v_ws_owner, v_ws_hash, v_ws_g_acc, v_ws_g_prof
  from public.workspace_state
  where workspace_id = 'default';
  v_ws_found := found;

  if v_ws_found then
    v_g_user := lower(btrim(coalesce(nullif(btrim(v_ws_g_acc->>'username'), ''), 'gestor')));
    v_g_email := lower(btrim(coalesce(v_ws_g_prof->>'email', '')));
    v_g_phone := regexp_replace(coalesce(v_ws_g_prof->>'telefone', ''), '\D', '', 'g');
    if length(v_g_phone) >= 12 and left(v_g_phone, 2) = '55' then
      v_g_phone := substr(v_g_phone, 3);
    end if;
    v_g_cpf := regexp_replace(coalesce(v_ws_g_prof->>'cpf', ''), '\D', '', 'g');
    if length(v_g_cpf) <> 11 then
      v_g_doc_digits := regexp_replace(coalesce(v_ws_g_prof->>'documentoProfissional', ''), '\D', '', 'g');
      if length(v_g_doc_digits) = 11 then
        v_g_cpf := v_g_doc_digits;
      else
        v_g_cpf := '';
      end if;
    end if;
    v_g_ativo := public.safe_boolean(v_ws_g_acc->>'ativo', true);

    v_g_ident_match := (
      v_ident = v_g_user
      or (v_g_email <> '' and v_ident = v_g_email)
      or (length(v_g_phone) >= 8 and v_ident_phone = v_g_phone)
      or (length(v_g_cpf) = 11 and v_ident_digits = v_g_cpf)
    );

    if v_ws_hash is not null then
      if v_g_ident_match
         and (
           crypt(v_pass, v_ws_hash) = v_ws_hash
           or (v_pass_trimmed <> v_pass and crypt(v_pass_trimmed, v_ws_hash) = v_ws_hash)
         ) then
        v_match_gestor := true;
      end if;

      if v_match_gestor then
        if p_expected_role is not null and p_expected_role <> '' and p_expected_role <> 'gestor' then
          return jsonb_build_object('ok', false, 'error', 'Estas credenciais pertencem ao portal Gestor. Selecione Gestor acima.');
        end if;
        if not v_g_ativo then
          return jsonb_build_object('ok', false, 'error', 'Conta do gestor desativada.');
        end if;

        v_token := encode(gen_random_bytes(32), 'hex');
        v_token_hash := encode(digest(v_token, 'sha256'), 'hex');
        insert into public.portal_sessions (token_hash, workspace_id, role, obra_id, username, expires_at)
        values (v_token_hash, 'default', 'gestor', null, v_g_user, now() + interval '24 hours');

        return jsonb_build_object(
          'ok', true,
          'role', 'gestor',
          'project_id', null,
          'session_token', v_token,
          'snapshot', public.maisobra_build_snapshot('gestor', null, 'default')
        );
      end if;
    elsif v_ws_owner is not null
       and v_g_ident_match
       and (p_expected_role is null or p_expected_role = '' or p_expected_role = 'gestor') then
      return jsonb_build_object(
        'ok', false,
        'error', 'Esta conta usa o e-mail e senha cadastrados no Supabase. Entre com seu e-mail de Gestor.'
      );
    end if;
  end if;

  if p_expected_role in ('construtor', 'cliente', 'visitante') then
    v_roles := array[p_expected_role] || array_remove(array['construtor', 'cliente', 'visitante'], p_expected_role);
  else
    v_roles := array['construtor', 'cliente', 'visitante'];
  end if;

  foreach v_r in array v_roles loop
    for v_acesso in
      select a.*
      from public.obra_portal_acessos a
      join public.obras o on o.id = a.obra_id
      where o.workspace_id = 'default'
        and a.role = v_r
        and a.password_hash is not null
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
        values (v_token_hash, 'default', v_r, v_acesso.obra_id, v_acesso.username, now() + interval '24 hours');

        return jsonb_build_object(
          'ok', true,
          'role', v_r,
          'project_id', v_acesso.obra_id,
          'session_token', v_token,
          'snapshot', public.maisobra_build_snapshot(v_r, v_acesso.obra_id, 'default')
        );
      end if;
    end loop;
  end loop;

  if v_mismatched_role is not null then
    return jsonb_build_object(
      'ok', false,
      'error', format(
        'Estas credenciais pertencem ao portal %s. Selecione %s acima.',
        case v_mismatched_role
          when 'construtor' then 'Construtor'
          when 'cliente' then 'Cliente'
          else 'Visitante'
        end,
        case v_mismatched_role
          when 'construtor' then 'Construtor'
          when 'cliente' then 'Cliente'
          else 'Visitante'
        end
      )
    );
  end if;

  return jsonb_build_object('ok', false, 'error', 'Usuário ou senha inválidos.');
end;
$$;

create or replace function public.maisobra_portal_logout(p_session_token text default null)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_hash text;
begin
  if p_session_token is not null and btrim(p_session_token) <> '' then
    v_hash := encode(digest(p_session_token, 'sha256'), 'hex');
    delete from public.portal_sessions where token_hash = v_hash;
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
    return jsonb_build_object('ok', false, 'error', 'Sessão não autorizada ou expirada.');
  end if;

  return jsonb_build_object(
    'ok', true,
    'role', v_actor.role,
    'project_id', v_actor.obra_id,
    'snapshot', public.maisobra_build_snapshot(v_actor.role, v_actor.obra_id, v_actor.workspace_id)
  );
end;
$$;

create or replace function public.maisobra_link_auth_owner(p_session_token text default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_actor record;
  v_ws_found boolean := false;
  v_ws_owner uuid := null;
  v_ws_hash text := null;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'Usuário Supabase Auth não autenticado.');
  end if;

  select owner_id, gestor_password_hash
  into v_ws_owner, v_ws_hash
  from public.workspace_state
  where workspace_id = 'default';
  v_ws_found := found;

  if v_ws_found and v_ws_owner is not null and v_ws_owner <> v_uid then
    return jsonb_build_object('ok', false, 'error', 'Este workspace já está vinculado a outro e-mail de gestor.');
  end if;

  if v_ws_found and v_ws_owner is null and v_ws_hash is not null then
    select * into v_actor from public.maisobra_resolve_actor(p_session_token);
    if not coalesce(v_actor.valid, false) or v_actor.role <> 'gestor' then
      return jsonb_build_object('ok', false, 'error', 'Entre primeiro como Gestor para vincular seu e-mail ao workspace existente.');
    end if;
  end if;

  insert into public.workspace_state (workspace_id, owner_id)
  values ('default', v_uid)
  on conflict (workspace_id) do update set
    owner_id = coalesce(public.workspace_state.owner_id, v_uid),
    updated_at = now();

  update public.obras set owner_id = v_uid where workspace_id = 'default' and owner_id is null;

  return jsonb_build_object('ok', true);
end;
$$;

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
        updated_by_role = v_actor.role
      where workspace_id = v_actor.workspace_id;
      v_ver := public.maisobra_emit_sync_event(v_actor.workspace_id, null, 'workspace', v_actor.role);
      return jsonb_build_object('ok', true, 'sync_version', v_ver);
    end if;
    if v_can_forn and jsonb_typeof(p_payload->'fornecedores') = 'array' then
      update public.workspace_state
      set
        fornecedores = p_payload->'fornecedores',
        sync_version = sync_version + 1,
        updated_by_role = v_actor.role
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
    updated_by_role = 'gestor';

  v_ver := public.maisobra_emit_sync_event(v_actor.workspace_id, null, 'workspace', 'gestor');
  return jsonb_build_object('ok', true, 'sync_version', v_ver);
end;
$$;

drop function if exists public.maisobra_save_obra(text, jsonb);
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
  v_ws_found boolean := false;
  v_ws_owner uuid := null;
  v_ws_perms jsonb := '{}'::jsonb;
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

  select owner_id, coalesce(permissions, '{}'::jsonb)
  into v_ws_owner, v_ws_perms
  from public.workspace_state
  where workspace_id = v_actor.workspace_id;
  v_ws_found := found;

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
    -- Preserva senhas de portal existentes se o cliente enviar password vazio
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
    returning sync_version into v_next_ver;

    perform public.maisobra_emit_sync_event(v_actor.workspace_id, v_obra_id, 'obra', 'gestor');
    return jsonb_build_object('ok', true, 'sync_version', v_next_ver);
  end if;

  -- Regras estritas de isolamento para Construtor, Cliente e Visitante
  if not v_existing_found then
    return jsonb_build_object('ok', false, 'error', 'Apenas o Gestor pode criar novas obras.');
  end if;

  v_merged := v_existing_data;

  if v_actor.role = 'visitante' then
    -- Visitante altera apenas cadastro CNPJ da empresa, perfil visitante e envios de proposta/portfólio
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
    -- Construtor / Cliente respeitam RolePermissions e trava de Diário de Obra (apenasGestorEditaDiario)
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
        -- Trava RDO: mantém todos os registros existentes intactos e apenas adiciona novos RDOs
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

    -- Atualiza apenas o próprio perfil do papel logado
    if (not v_partial or 'projectProfiles' = any(p_changed_keys)) and jsonb_typeof(v_clean_obra->'projectProfiles'->v_actor.role) = 'object' then
      v_merged := jsonb_set(v_merged, array['projectProfiles', v_actor.role], v_clean_obra->'projectProfiles'->v_actor.role, true);
    end if;
    -- Permite envio de mensagens no chat de suporte ao Gestor
    if (not v_partial or 'suporteMensagens' = any(p_changed_keys)) and jsonb_typeof(v_clean_obra->'suporteMensagens') = 'array' then
      v_merged := jsonb_set(v_merged, '{suporteMensagens}', v_clean_obra->'suporteMensagens', true);
    end if;

    -- Construtor pode atualizar metadados básicos da obra e preferências de relatório/push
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
  returning sync_version into v_next_ver;

  perform public.maisobra_emit_sync_event(v_actor.workspace_id, v_obra_id, 'obra', v_actor.role);
  return jsonb_build_object('ok', true, 'sync_version', v_next_ver);
end;
$$;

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

create or replace function public.maisobra_change_own_password(
  p_session_token text default null,
  p_current_password text default '',
  p_new_password text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_actor record;
  v_ws_hash text := null;
  v_acesso record;
  v_new_pass text := btrim(coalesce(p_new_password, ''));
begin
  if length(v_new_pass) < 3 then
    return jsonb_build_object('ok', false, 'error', 'A nova senha deve ter pelo menos 3 caracteres.');
  end if;

  select * into v_actor from public.maisobra_resolve_actor(p_session_token);
  if not coalesce(v_actor.valid, false) then
    return jsonb_build_object('ok', false, 'error', 'Usuário não autenticado.');
  end if;
  if v_actor.role <> 'gestor' then
    return jsonb_build_object('ok', false, 'error', 'Apenas o Gestor pode definir ou alterar o login e a senha deste perfil.');
  end if;

  if v_actor.role = 'gestor' then
    select gestor_password_hash into v_ws_hash from public.workspace_state where workspace_id = v_actor.workspace_id;
    if auth.uid() is null and found then
      if v_ws_hash is not null
         and crypt(p_current_password, v_ws_hash) <> v_ws_hash
         and (btrim(coalesce(p_current_password, '')) = '' or crypt(btrim(p_current_password), v_ws_hash) <> v_ws_hash) then
        return jsonb_build_object('ok', false, 'error', 'Senha atual incorreta.');
      end if;
    end if;
    update public.workspace_state
    set gestor_password_hash = crypt(v_new_pass, gen_salt('bf')),
        sync_version = sync_version + 1
    where workspace_id = v_actor.workspace_id;
    perform public.maisobra_emit_sync_event(v_actor.workspace_id, null, 'credentials', 'gestor');
    return jsonb_build_object('ok', true);
  end if;

  select * into v_acesso from public.obra_portal_acessos
  where obra_id = v_actor.obra_id and role = v_actor.role;

  if not found or (
    v_acesso.password_hash is not null
    and crypt(p_current_password, v_acesso.password_hash) <> v_acesso.password_hash
    and (btrim(coalesce(p_current_password, '')) = '' or crypt(btrim(p_current_password), v_acesso.password_hash) <> v_acesso.password_hash)
  ) then
    return jsonb_build_object('ok', false, 'error', 'Senha atual incorreta.');
  end if;

  update public.obra_portal_acessos
  set password_hash = crypt(v_new_pass, gen_salt('bf')),
      updated_at = now()
  where obra_id = v_actor.obra_id and role = v_actor.role;

  update public.obras
  set data = jsonb_set(data, array['projectAccounts', v_actor.role, 'password'], to_jsonb(v_new_pass), true),
      sync_version = sync_version + 1
  where id = v_actor.obra_id;

  perform public.maisobra_emit_sync_event(v_actor.workspace_id, v_actor.obra_id, 'credentials', v_actor.role);
  return jsonb_build_object('ok', true);
end;
$$;

-- 11. Row-Level Security (RLS) em Todas as Tabelas
alter table public.workspace_state enable row level security;
alter table public.workspace_fornecedores enable row level security;
alter table public.obras enable row level security;
alter table public.obra_portal_acessos enable row level security;
alter table public.obra_etapas enable row level security;
alter table public.obra_financeiro enable row level security;
alter table public.obra_compras enable row level security;
alter table public.obra_documentos_compra enable row level security;
alter table public.obra_diarios enable row level security;
alter table public.obra_colaboradores enable row level security;
alter table public.obra_colaborador_faltas enable row level security;
alter table public.obra_dias_parados enable row level security;
alter table public.obra_fotos enable row level security;
alter table public.obra_galeria_fotos enable row level security;
alter table public.obra_estoque_itens enable row level security;
alter table public.obra_estoque_movimentos enable row level security;
alter table public.obra_perdas enable row level security;
alter table public.obra_assinaturas enable row level security;
alter table public.obra_visitante_empresas enable row level security;
alter table public.obra_visitante_envios enable row level security;
alter table public.portal_sessions enable row level security;
alter table public.sync_events enable row level security;

-- Políticas de sync_events (apenas sinalização Realtime sem credenciais ou dados de obra)
drop policy if exists "sync_events_realtime_select" on public.sync_events;
create policy "sync_events_realtime_select"
  on public.sync_events for select
  to anon, authenticated
  using (true);

-- Políticas para Gestor autenticado via Supabase Auth (owner_id)
drop policy if exists "workspace_state_owner_select" on public.workspace_state;
create policy "workspace_state_owner_select"
  on public.workspace_state for select to authenticated
  using (auth.uid() = owner_id);

drop policy if exists "workspace_state_owner_insert" on public.workspace_state;
create policy "workspace_state_owner_insert"
  on public.workspace_state for insert to authenticated
  with check (auth.uid() = owner_id);

drop policy if exists "workspace_state_owner_update" on public.workspace_state;
create policy "workspace_state_owner_update"
  on public.workspace_state for update to authenticated
  using (auth.uid() = owner_id)
  with check (auth.uid() = owner_id);

drop policy if exists "workspace_state_owner_delete" on public.workspace_state;
create policy "workspace_state_owner_delete"
  on public.workspace_state for delete to authenticated
  using (auth.uid() = owner_id);

drop policy if exists "obras_owner_select" on public.obras;
create policy "obras_owner_select"
  on public.obras for select to authenticated
  using (auth.uid() = owner_id);

drop policy if exists "obras_owner_insert" on public.obras;
create policy "obras_owner_insert"
  on public.obras for insert to authenticated
  with check (auth.uid() = owner_id);

drop policy if exists "obras_owner_update" on public.obras;
create policy "obras_owner_update"
  on public.obras for update to authenticated
  using (auth.uid() = owner_id)
  with check (auth.uid() = owner_id);

drop policy if exists "obras_owner_delete" on public.obras;
create policy "obras_owner_delete"
  on public.obras for delete to authenticated
  using (auth.uid() = owner_id);

-- Políticas de leitura para tabelas normalizadas (Gestor autenticado)
do $$
declare
  v_tbl text;
begin
  foreach v_tbl in array array[
    'obra_etapas', 'obra_financeiro', 'obra_compras', 'obra_documentos_compra',
    'obra_diarios', 'obra_colaboradores', 'obra_colaborador_faltas', 'obra_dias_parados',
    'obra_fotos', 'obra_galeria_fotos', 'obra_estoque_itens', 'obra_estoque_movimentos',
    'obra_perdas', 'obra_assinaturas', 'obra_visitante_empresas', 'obra_visitante_envios'
  ] loop
    execute format('drop policy if exists "%1$s_owner_select" on public.%1$s;', v_tbl);
    execute format(
      'create policy "%1$s_owner_select" on public.%1$s for select to authenticated using (exists (select 1 from public.obras o where o.id = obra_id and o.owner_id = auth.uid()));',
      v_tbl
    );
  end loop;
end $$;

drop policy if exists "workspace_fornecedores_owner_select" on public.workspace_fornecedores;
create policy "workspace_fornecedores_owner_select"
  on public.workspace_fornecedores for select to authenticated
  using (exists (select 1 from public.workspace_state ws where ws.workspace_id = public.workspace_fornecedores.workspace_id and ws.owner_id = auth.uid()));

-- 12. Views Relacionais Completas (Dashboard & Auditoria no Supabase)
-- Compatível com PostgreSQL 14+ (aplica security_invoker = true automaticamente no PostgreSQL 15+)
drop view if exists public.vw_obras_resumo cascade;
create view public.vw_obras_resumo as
select
  o.id as obra_id,
  o.workspace_id,
  o.nome as obra_nome,
  o.arquivada,
  o.endereco,
  o.cliente_nome,
  o.responsavel_tecnico,
  o.area_total_prevista as area_total_prevista_m2,
  o.orcamento_total_previsto,
  coalesce(o.custo_estimado_mao_de_obra, 0) as custo_estimado_mao_de_obra,
  coalesce(o.percentual_mao_de_obra, 0) as percentual_mao_de_obra,
  o.data_inicio,
  o.data_previsao_fim,
  (select count(*) from public.obra_etapas e where e.obra_id = o.id) as total_etapas,
  (select count(*) from public.obra_colaboradores c where c.obra_id = o.id and c.status = 'ativo') as colaboradores_ativos,
  (select count(*) from public.obra_dias_parados dp where dp.obra_id = o.id) as total_dias_parados,
  o.sync_version,
  o.created_at,
  o.updated_at
from public.obras o;

drop view if exists public.vw_etapas_obra cascade;
create view public.vw_etapas_obra as
select
  e.obra_id,
  o.nome as obra_nome,
  e.id as etapa_id,
  e.ordem,
  e.nome as etapa_nome,
  e.unidade,
  e.metragem_prevista,
  e.metragem_executada,
  case when e.metragem_prevista > 0 then round((e.metragem_executada / e.metragem_prevista) * 100, 1) else 0 end as percentual_fisico,
  e.valor_orcado,
  e.valor_mao_de_obra,
  e.valor_material,
  e.percentual_orcamento,
  e.data_inicio as data_inicio_prevista,
  e.data_fim as data_fim_prevista,
  e.data_real_inicio,
  e.data_real_fim,
  e.responsavel,
  e.status
from public.obra_etapas e
join public.obras o on o.id = e.obra_id;

drop view if exists public.vw_lancamentos_financeiros cascade;
create view public.vw_lancamentos_financeiros as
select
  f.obra_id,
  o.nome as obra_nome,
  f.id as lancamento_id,
  f.data as data_lancamento,
  f.tipo,
  f.categoria,
  f.etapa_id,
  f.descricao,
  f.valor,
  f.status
from public.obra_financeiro f
join public.obras o on o.id = f.obra_id;

drop view if exists public.vw_compras_obra cascade;
create view public.vw_compras_obra as
select
  c.obra_id,
  o.nome as obra_nome,
  c.id as compra_id,
  c.data as data_compra,
  c.fornecedor_id,
  c.etapa_id,
  c.material,
  c.unidade,
  c.quantidade,
  c.valor_unitario,
  c.valor_total,
  c.nota_fiscal as documento_numero,
  c.tipo_comprovante,
  c.status
from public.obra_compras c
join public.obras o on o.id = c.obra_id;

drop view if exists public.vw_diarios_obra cascade;
create view public.vw_diarios_obra as
select
  d.obra_id,
  o.nome as obra_nome,
  d.id as diario_id,
  d.data as data_rdo,
  d.etapa_id,
  d.clima_manha,
  d.clima_tarde,
  d.efetivo_proprio,
  d.efetivo_terceiro,
  d.metragem_dia,
  d.unidade_dia,
  d.atividades,
  d.ocorrencias,
  d.responsavel,
  d.criado_por,
  d.editado_por
from public.obra_diarios d
join public.obras o on o.id = d.obra_id;

drop view if exists public.vw_colaboradores_obra cascade;
create view public.vw_colaboradores_obra as
select
  c.obra_id,
  o.nome as obra_nome,
  c.id as colaborador_id,
  c.nome,
  c.funcao,
  c.modalidade,
  c.status,
  c.data_inicio,
  c.horario_entrada,
  c.horario_saida,
  c.horario_intervalo,
  c.dias_trabalho,
  c.valor_referencia,
  (select count(*) from public.obra_colaborador_faltas fl where fl.colaborador_id = c.id) as total_faltas
from public.obra_colaboradores c
join public.obras o on o.id = c.obra_id;

drop view if exists public.vw_faltas_colaboradores cascade;
create view public.vw_faltas_colaboradores as
select
  fl.obra_id,
  o.nome as obra_nome,
  fl.colaborador_id,
  c.nome as colaborador_nome,
  c.modalidade,
  fl.id as falta_id,
  fl.data as data_falta,
  fl.periodo,
  fl.motivo
from public.obra_colaborador_faltas fl
join public.obra_colaboradores c on c.id = fl.colaborador_id
join public.obras o on o.id = fl.obra_id;

drop view if exists public.vw_dias_parados_obra cascade;
create view public.vw_dias_parados_obra as
select
  dp.obra_id,
  o.nome as obra_nome,
  dp.id as dia_parado_id,
  dp.data as data_parada,
  dp.categoria,
  dp.motivo,
  dp.etapa_id
from public.obra_dias_parados dp
join public.obras o on o.id = dp.obra_id;

drop view if exists public.vw_estoque_obra cascade;
create view public.vw_estoque_obra as
select
  es.obra_id,
  o.nome as obra_nome,
  es.id as item_id,
  es.material,
  es.unidade,
  es.quantidade_atual,
  es.estoque_minimo,
  es.custo_unitario,
  (es.quantidade_atual <= es.estoque_minimo) as estoque_critico
from public.obra_estoque_itens es
join public.obras o on o.id = es.obra_id;

drop view if exists public.vw_perdas_obra cascade;
create view public.vw_perdas_obra as
select
  p.obra_id,
  o.nome as obra_nome,
  p.id as perda_id,
  p.data as data_registro,
  p.tipo,
  p.etapa_id,
  p.descricao,
  p.quantidade,
  p.unidade,
  p.custo_estimado,
  p.causa_raiz,
  p.status
from public.obra_perdas p
join public.obras o on o.id = p.obra_id;

drop view if exists public.vw_assinaturas_obra cascade;
create view public.vw_assinaturas_obra as
select
  a.obra_id,
  o.nome as obra_nome,
  a.id as documento_id,
  a.titulo,
  a.tipo,
  a.provedor,
  a.status,
  a.valor_referencia,
  a.metragem_referencia,
  a.assinante_nome,
  a.assinante_perfil,
  a.assinado_em
from public.obra_assinaturas a
join public.obras o on o.id = a.obra_id;

drop view if exists public.vw_visitante_envios_obra cascade;
create view public.vw_visitante_envios_obra as
select
  v.obra_id,
  o.nome as obra_nome,
  v.id as envio_id,
  v.tipo,
  v.categoria,
  v.titulo,
  v.valor_proposto,
  v.prazo_entrega,
  v.status,
  v.empresa_snapshot->>'razaoSocial' as empresa_razao_social,
  v.empresa_snapshot->>'cnpj' as empresa_cnpj,
  v.criado_em
from public.obra_visitante_envios v
join public.obras o on o.id = v.obra_id;

do $$
declare
  v_view text;
begin
  if current_setting('server_version_num')::integer >= 150000 then
    foreach v_view in array array[
      'vw_obras_resumo',
      'vw_etapas_obra',
      'vw_lancamentos_financeiros',
      'vw_compras_obra',
      'vw_diarios_obra',
      'vw_colaboradores_obra',
      'vw_faltas_colaboradores',
      'vw_dias_parados_obra',
      'vw_estoque_obra',
      'vw_perdas_obra',
      'vw_assinaturas_obra',
      'vw_visitante_envios_obra'
    ] loop
      execute format('alter view public.%I set (security_invoker = true);', v_view);
    end loop;
  end if;
end $$;

-- 13. Permissões de Acesso & Publicação Realtime
grant usage on schema public to anon, authenticated;

grant select on public.sync_events to anon, authenticated;

grant select, insert, update, delete on public.workspace_state to authenticated;
grant select, insert, update, delete on public.obras to authenticated;
grant select on
  public.workspace_fornecedores,
  public.obra_etapas,
  public.obra_financeiro,
  public.obra_compras,
  public.obra_documentos_compra,
  public.obra_diarios,
  public.obra_colaboradores,
  public.obra_colaborador_faltas,
  public.obra_dias_parados,
  public.obra_fotos,
  public.obra_galeria_fotos,
  public.obra_estoque_itens,
  public.obra_estoque_movimentos,
  public.obra_perdas,
  public.obra_assinaturas,
  public.obra_visitante_empresas,
  public.obra_visitante_envios,
  public.vw_obras_resumo,
  public.vw_etapas_obra,
  public.vw_lancamentos_financeiros,
  public.vw_compras_obra,
  public.vw_diarios_obra,
  public.vw_colaboradores_obra,
  public.vw_faltas_colaboradores,
  public.vw_dias_parados_obra,
  public.vw_estoque_obra,
  public.vw_perdas_obra,
  public.vw_assinaturas_obra,
  public.vw_visitante_envios_obra
to authenticated;

revoke all on function public.maisobra_resolve_actor(text) from public, anon, authenticated;
revoke all on function public.maisobra_build_snapshot(text, text, text) from public, anon, authenticated;
revoke all on function public.maisobra_emit_sync_event(text, text, text, text) from public, anon, authenticated;

grant execute on function public.maisobra_health_check() to anon, authenticated;
grant execute on function public.maisobra_claim_initial_workspace(text, text, jsonb, jsonb, jsonb) to anon, authenticated;
grant execute on function public.maisobra_portal_login(text, text, text) to anon, authenticated;
grant execute on function public.maisobra_portal_logout(text) to anon, authenticated;
grant execute on function public.maisobra_fetch_portal_snapshot(text) to anon, authenticated;
grant execute on function public.maisobra_link_auth_owner(text) to authenticated;
grant execute on function public.maisobra_save_workspace(text, jsonb) to anon, authenticated;
grant execute on function public.maisobra_save_obra(text, jsonb, text[]) to anon, authenticated;
grant execute on function public.maisobra_delete_obra(text, text) to anon, authenticated;
grant execute on function public.maisobra_change_own_password(text, text, text) to anon, authenticated;

alter table public.sync_events replica identity full;

do $$
begin
  if exists (
       select 1
       from pg_publication
       where pubname = 'supabase_realtime'
         and not puballtables
     )
     and not exists (
       select 1
       from pg_publication_tables
       where pubname = 'supabase_realtime'
         and schemaname = 'public'
         and tablename = 'sync_events'
     ) then
    begin
      alter publication supabase_realtime add table public.sync_events;
    exception when others then
      null;
    end;
  end if;
end $$;

-- ============================================================================
-- 14. Sistema SaaS de Assinaturas, Limites, Soft Lock RLS & Webhooks
-- ============================================================================
do $$
begin
  if not exists (select 1 from pg_type where typname = 'plan_tier_enum') then
    create type public.plan_tier_enum as enum ('none', 'bronze', 'prata', 'ouro', 'platinum');
  end if;
  if not exists (select 1 from pg_type where typname = 'subscription_status_enum') then
    create type public.subscription_status_enum as enum ('active', 'past_due', 'canceled', 'unpaid');
  end if;
end $$;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  workspace_id text not null default 'default',
  full_name text not null default '',
  email text not null default '',
  plan_tier public.plan_tier_enum not null default 'bronze',
  subscription_status public.subscription_status_enum not null default 'active',
  max_active_projects integer not null default 1,
  max_archived_projects integer not null default 1,
  max_managers integer not null default 1,
  max_builders integer not null default 1,
  max_clients integer not null default 1,
  max_visitors integer not null default 1,
  current_period_end timestamptz not null default (now() + interval '30 days'),
  billing_provider text not null default 'manual',
  external_customer_id text,
  external_subscription_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.subscriptions (
  workspace_id text primary key default 'default' references public.workspace_state(workspace_id) on delete cascade,
  owner_id uuid references auth.users(id) on delete set null,
  plan_tier public.plan_tier_enum not null default 'bronze',
  subscription_status public.subscription_status_enum not null default 'active',
  max_active_projects integer not null default 1,
  max_archived_projects integer not null default 1,
  max_managers integer not null default 1,
  max_builders integer not null default 1,
  max_clients integer not null default 1,
  max_visitors integer not null default 1,
  current_period_end timestamptz not null default (now() + interval '30 days'),
  billing_provider text not null default 'manual',
  external_customer_id text,
  external_subscription_id text,
  last_payment_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.workspace_state
  add column if not exists plan_tier public.plan_tier_enum not null default 'bronze',
  add column if not exists subscription_status public.subscription_status_enum not null default 'active',
  add column if not exists max_active_projects integer not null default 1,
  add column if not exists max_archived_projects integer not null default 1,
  add column if not exists max_managers integer not null default 1,
  add column if not exists max_builders integer not null default 1,
  add column if not exists max_clients integer not null default 1,
  add column if not exists max_visitors integer not null default 1,
  add column if not exists current_period_end timestamptz not null default (now() + interval '30 days'),
  add column if not exists team_members jsonb not null default '[]'::jsonb;

create table if not exists public.workspace_team_members (
  id text primary key,
  workspace_id text not null default 'default' references public.workspace_state(workspace_id) on delete cascade,
  obra_id text references public.obras(id) on delete set null,
  nome text not null default '',
  email_or_username text not null,
  role text not null check (role in ('gestor', 'construtor', 'cliente', 'visitante')),
  ativo boolean not null default true,
  criado_em timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_workspace_team_ws_role on public.workspace_team_members (workspace_id, role, ativo);

create table if not exists public.payment_webhook_events (
  id text primary key,
  provider text not null,
  event_type text not null,
  workspace_id text not null default 'default',
  plan_tier public.plan_tier_enum,
  payload jsonb not null default '{}'::jsonb,
  processed_at timestamptz not null default now()
);

create or replace function public.maisobra_plan_limits(p_tier public.plan_tier_enum)
returns table (
  max_active integer,
  max_archived integer,
  max_managers integer,
  max_builders integer,
  max_clients integer,
  max_visitors integer
)
language sql
immutable
set search_path = public
as $$
  select
    case p_tier when 'bronze' then 1 when 'prata' then 3 when 'ouro' then 10 when 'platinum' then 50 else 0 end,
    case p_tier when 'bronze' then 1 when 'prata' then 3 when 'ouro' then 10 when 'platinum' then 50 else 0 end,
    case p_tier when 'bronze' then 1 when 'prata' then 1 when 'ouro' then 2 when 'platinum' then 2 else 1 end,
    case p_tier when 'bronze' then 1 when 'prata' then 2 when 'ouro' then 5 when 'platinum' then 10 else 0 end,
    case p_tier when 'bronze' then 1 when 'prata' then 3 when 'ouro' then 10 when 'platinum' then 50 else 0 end,
    case p_tier when 'bronze' then 1 when 'prata' then 1 when 'ouro' then 1 when 'platinum' then 1 else 0 end;
$$;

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
begin
  select s.subscription_status, s.plan_tier, s.current_period_end
  into v_status, v_tier, v_end
  from public.subscriptions s
  where s.workspace_id = coalesce(p_workspace_id, 'default');

  if not found then
    select ws.subscription_status, ws.plan_tier, ws.current_period_end
    into v_status, v_tier, v_end
    from public.workspace_state ws
    where ws.workspace_id = coalesce(p_workspace_id, 'default');
  end if;

  if not found then
    return true;
  end if;

  return v_tier <> 'none' and v_status = 'active' and (v_end is not null and v_end > now());
end;
$$;

create or replace function public.enforce_subscription_soft_lock()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ws_id text;
begin
  v_ws_id := coalesce(case when TG_OP = 'DELETE' then old.workspace_id else new.workspace_id end, 'default');
  if not public.is_workspace_subscription_active(v_ws_id) then
    raise exception 'ASSINATURA_INATIVA: Sua assinatura está pendente ou inativa. Seus dados, obras e fotos continuam salvos com segurança.';
  end if;
  return coalesce(new, old);
end;
$$;

drop trigger if exists trg_obras_soft_lock_write on public.obras;
create trigger trg_obras_soft_lock_write
  before insert or update or delete on public.obras
  for each row execute function public.enforce_subscription_soft_lock();

create or replace function public.enforce_obra_quota_limits()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ws_id text := coalesce(new.workspace_id, 'default');
  v_max_active integer := 1;
  v_max_archived integer := 1;
  v_active_count integer := 0;
  v_archived_count integer := 0;
  v_is_archived boolean := coalesce(new.arquivada, false);
  v_was_archived boolean := case when TG_OP = 'UPDATE' then coalesce(old.arquivada, false) else null end;
begin
  select ws.max_active_projects, ws.max_archived_projects
  into v_max_active, v_max_archived
  from public.workspace_state ws
  where ws.workspace_id = v_ws_id;

  v_max_active := coalesce(v_max_active, 1);
  v_max_archived := coalesce(v_max_archived, 1);

  if (not v_is_archived) and (TG_OP = 'INSERT' or (TG_OP = 'UPDATE' and v_was_archived = true)) then
    select count(*)::integer into v_active_count
    from public.obras o
    where o.workspace_id = v_ws_id and coalesce(o.arquivada, false) = false and o.id <> new.id;
    if v_active_count >= v_max_active then
      raise exception 'LIMITE_OBRAS_ATIVAS: Limite de % obra(s) ativa(s) atingido. Faça upgrade para cadastrar ou desarquivar obras.', v_max_active;
    end if;
  end if;

  if v_is_archived and (TG_OP = 'INSERT' or (TG_OP = 'UPDATE' and v_was_archived = false)) then
    select count(*)::integer into v_archived_count
    from public.obras o
    where o.workspace_id = v_ws_id and coalesce(o.arquivada, false) = true and o.id <> new.id;
    if v_archived_count >= v_max_archived then
      raise exception 'LIMITE_OBRAS_ARQUIVADAS: Limite de % obra(s) arquivada(s) atingido. Faça upgrade ou exclua uma obra arquivada antiga.', v_max_archived;
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_obras_quota_limits on public.obras;
create trigger trg_obras_quota_limits
  before insert or update on public.obras
  for each row execute function public.enforce_obra_quota_limits();

create or replace function public.enforce_team_role_limits()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ws_id text;
  v_role text;
  v_ident text;
  v_max_managers integer := 1;
  v_max_builders integer := 1;
  v_max_clients integer := 1;
  v_max_visitors integer := 1;
  v_count integer := 0;
begin
  if not coalesce(new.ativo, true) then
    return new;
  end if;

  if TG_TABLE_NAME = 'workspace_team_members' then
    v_ws_id := coalesce(new.workspace_id, 'default');
    v_role := new.role;
    v_ident := lower(btrim(coalesce(new.email_or_username, new.id)));
  else
    select o.workspace_id into v_ws_id from public.obras o where o.id = new.obra_id;
    v_ws_id := coalesce(v_ws_id, 'default');
    if new.role = 'visitante' then
      if exists (
        select 1 from public.workspace_state ws
        where ws.workspace_id = v_ws_id and ws.plan_tier in ('none', 'bronze')
      ) then
        raise exception 'RECURSO_BLOQUEADO: O Portal do Visitante é liberado a partir do Plano Prata.';
      end if;
    end if;
    v_role := new.role;
    v_ident := lower(btrim(coalesce(new.username, new.obra_id || ':' || new.role)));
  end if;

  select ws.max_managers, ws.max_builders, ws.max_clients, ws.max_visitors
  into v_max_managers, v_max_builders, v_max_clients, v_max_visitors
  from public.workspace_state ws
  where ws.workspace_id = v_ws_id;

  v_max_managers := coalesce(v_max_managers, 1);
  v_max_builders := coalesce(v_max_builders, 1);
  v_max_clients := coalesce(v_max_clients, 1);
  v_max_visitors := coalesce(v_max_visitors, 1);

  if v_role = 'gestor' then
    select (1 + count(*))::integer into v_count
    from public.workspace_team_members m
    where m.workspace_id = v_ws_id and m.role = 'gestor' and m.ativo = true and m.id <> new.id;
    if v_count > v_max_managers then
      raise exception 'LIMITE_USUARIOS_GESTOR: Seu plano permite no máximo % Gestor(es).', v_max_managers;
    end if;
  elsif v_role in ('construtor', 'cliente', 'visitante') then
    with combined as (
      select lower(btrim(m.email_or_username)) as ident
      from public.workspace_team_members m
      where m.workspace_id = v_ws_id and m.role = v_role and m.ativo = true
        and (TG_TABLE_NAME <> 'workspace_team_members' or m.id <> new.id)
      union
      select lower(btrim(a.username)) as ident
      from public.obra_portal_acessos a
      join public.obras o on o.id = a.obra_id
      where o.workspace_id = v_ws_id and a.role = v_role and a.ativo = true
        and (TG_TABLE_NAME <> 'obra_portal_acessos' or not (a.obra_id = new.obra_id and a.role = new.role))
    )
    select count(*)::integer into v_count from combined where ident <> v_ident;

    if v_role = 'construtor' and (v_count + 1) > v_max_builders then
      raise exception 'LIMITE_USUARIOS_CONSTRUTOR: Seu plano permite no máximo % Construtor(es).', v_max_builders;
    end if;
    if v_role = 'cliente' and (v_count + 1) > v_max_clients then
      raise exception 'LIMITE_USUARIOS_CLIENTE: Seu plano permite no máximo % Cliente(s).', v_max_clients;
    end if;
    if v_role = 'visitante' and (v_count + 1) > v_max_visitors then
      raise exception 'LIMITE_USUARIOS_VISITANTE: Seu plano permite no máximo % Visitante(s).', v_max_visitors;
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_workspace_team_role_limit on public.workspace_team_members;
create trigger trg_workspace_team_role_limit
  before insert or update on public.workspace_team_members
  for each row execute function public.enforce_team_role_limits();

drop trigger if exists trg_portal_acesso_role_limit on public.obra_portal_acessos;
create trigger trg_portal_acesso_role_limit
  before insert or update on public.obra_portal_acessos
  for each row execute function public.enforce_team_role_limits();

alter table public.profiles enable row level security;
alter table public.subscriptions enable row level security;
alter table public.workspace_team_members enable row level security;
alter table public.payment_webhook_events enable row level security;

drop policy if exists "profiles_owner_select" on public.profiles;
create policy "profiles_owner_select" on public.profiles for select to authenticated using (auth.uid() = id);
drop policy if exists "subscriptions_owner_select" on public.subscriptions;
create policy "subscriptions_owner_select" on public.subscriptions for select to authenticated using (
  auth.uid() = owner_id or exists (select 1 from public.workspace_state ws where ws.workspace_id = public.subscriptions.workspace_id and ws.owner_id = auth.uid())
);
drop policy if exists "workspace_team_owner_select" on public.workspace_team_members;
create policy "workspace_team_owner_select" on public.workspace_team_members for select to authenticated using (
  exists (select 1 from public.workspace_state ws where ws.workspace_id = public.workspace_team_members.workspace_id and ws.owner_id = auth.uid())
);

drop policy if exists "obras_owner_insert" on public.obras;
create policy "obras_owner_insert" on public.obras for insert to authenticated
  with check (auth.uid() = owner_id and public.is_workspace_subscription_active(workspace_id));
drop policy if exists "obras_owner_update" on public.obras;
create policy "obras_owner_update" on public.obras for update to authenticated
  using (auth.uid() = owner_id and public.is_workspace_subscription_active(workspace_id))
  with check (auth.uid() = owner_id and public.is_workspace_subscription_active(workspace_id));
drop policy if exists "obras_owner_delete" on public.obras;
create policy "obras_owner_delete" on public.obras for delete to authenticated
  using (auth.uid() = owner_id and public.is_workspace_subscription_active(workspace_id));

create or replace function public.maisobra_apply_payment_webhook(
  p_event_id text,
  p_provider text,
  p_event_type text,
  p_workspace_id text default 'default',
  p_plan_tier public.plan_tier_enum default null,
  p_status public.subscription_status_enum default 'active',
  p_external_customer_id text default null,
  p_external_subscription_id text default null,
  p_period_days integer default 30,
  p_payload jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ws_id text := coalesce(nullif(btrim(p_workspace_id), ''), 'default');
  v_tier public.plan_tier_enum;
  v_lim record;
  v_new_end timestamptz;
  v_owner uuid;
begin
  if exists (select 1 from public.payment_webhook_events where id = p_event_id) then
    return jsonb_build_object('ok', true, 'idempotent', true);
  end if;

  select owner_id, plan_tier into v_owner, v_tier
  from public.workspace_state where workspace_id = v_ws_id;
  v_tier := coalesce(p_plan_tier, v_tier, 'bronze');

  insert into public.payment_webhook_events (id, provider, event_type, workspace_id, plan_tier, payload)
  values (p_event_id, coalesce(p_provider, 'gateway'), p_event_type, v_ws_id, v_tier, coalesce(p_payload, '{}'::jsonb));

  if p_status = 'active' then
    select * into v_lim from public.maisobra_plan_limits(v_tier);
    v_new_end := now() + make_interval(days => greatest(1, coalesce(p_period_days, 30)));
    insert into public.workspace_state (
      workspace_id, plan_tier, subscription_status, max_active_projects, max_archived_projects,
      max_managers, max_builders, max_clients, max_visitors, current_period_end
    )
    values (
      v_ws_id, v_tier, 'active', v_lim.max_active, v_lim.max_archived,
      v_lim.max_managers, v_lim.max_builders, v_lim.max_clients, v_lim.max_visitors, v_new_end
    )
    on conflict (workspace_id) do update set
      plan_tier = v_tier, subscription_status = 'active',
      max_active_projects = v_lim.max_active, max_archived_projects = v_lim.max_archived,
      max_managers = v_lim.max_managers, max_builders = v_lim.max_builders,
      max_clients = v_lim.max_clients, max_visitors = v_lim.max_visitors,
      current_period_end = v_new_end, updated_at = now();

    insert into public.subscriptions (
      workspace_id, owner_id, plan_tier, subscription_status, max_active_projects, max_archived_projects,
      max_managers, max_builders, max_clients, max_visitors, current_period_end, billing_provider,
      external_customer_id, external_subscription_id, last_payment_at
    )
    values (
      v_ws_id, v_owner, v_tier, 'active', v_lim.max_active, v_lim.max_archived,
      v_lim.max_managers, v_lim.max_builders, v_lim.max_clients, v_lim.max_visitors, v_new_end,
      coalesce(p_provider, 'gateway'), p_external_customer_id, p_external_subscription_id, now()
    )
    on conflict (workspace_id) do update set
      plan_tier = v_tier, subscription_status = 'active',
      max_active_projects = v_lim.max_active, max_archived_projects = v_lim.max_archived,
      max_managers = v_lim.max_managers, max_builders = v_lim.max_builders,
      max_clients = v_lim.max_clients, max_visitors = v_lim.max_visitors,
      current_period_end = v_new_end, last_payment_at = now(), updated_at = now();
  else
    update public.workspace_state set subscription_status = p_status, updated_at = now() where workspace_id = v_ws_id;
    update public.subscriptions set subscription_status = p_status, updated_at = now() where workspace_id = v_ws_id;
  end if;

  perform public.maisobra_emit_sync_event(v_ws_id, null, 'subscription', 'webhook');
  return jsonb_build_object('ok', true, 'workspace_id', v_ws_id, 'plan_tier', v_tier, 'subscription_status', p_status);
end;
$$;

revoke all on function public.maisobra_apply_payment_webhook(text, text, text, text, public.plan_tier_enum, public.subscription_status_enum, text, text, integer, jsonb) from public, anon, authenticated;
grant execute on function public.maisobra_apply_payment_webhook(text, text, text, text, public.plan_tier_enum, public.subscription_status_enum, text, text, integer, jsonb) to service_role;

notify pgrst, 'reload schema';

-- =========================================================================
-- CLASSIFICADOS GLOBAIS + VISITANTE PREMIUM (R$ 39,90/mês) + MULTI-TENANT
-- =========================================================================
-- Regra de negócio:
-- 1. Cada Gestor pagante acessa APENAS suas próprias obras, construtores,
--    clientes e visitantes (isolamento estrito por owner_id / workspace_id).
-- 2. Classificados de TODOS os anunciantes são visíveis globalmente para
--    TODOS os gestores e usuários.
-- 3. Publicação nos Classificados: Gestor Prata/Ouro/Platinum ativo OU
--    Visitante Premium (R$ 39,90/mês). O Portal do Visitante segue gratuito.
-- 4. Cada anunciante (inclusive Visitante Premium) pode vincular seu próprio
--    Google Drive independente de qualquer obra.

create table if not exists public.visitante_premium_subscriptions (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references auth.users (id) on delete cascade,
  advertiser_key text not null unique,
  nome text not null default '',
  email text not null default '',
  telefone text not null default '',
  status public.subscription_status_enum not null default 'unpaid',
  preco_mensal numeric(10, 2) not null default 39.90,
  current_period_end timestamptz,
  billing_provider text not null default 'manual',
  external_customer_id text,
  external_subscription_id text,
  google_drive_config jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.classificados_globais (
  id text primary key,
  owner_id uuid references auth.users (id) on delete set null,
  owner_workspace_id text not null default 'default',
  anunciante_id text,
  anunciante_perfil text not null default 'visitante',
  anunciante_nome text not null default '',
  anunciante_empresa text,
  anunciante_telefone text not null default '',
  anunciante_email text,
  categoria text not null check (categoria in ('terreno', 'casa_reforma', 'casa_construcao', 'servico', 'compra_contrato')),
  titulo text not null,
  descricao text not null default '',
  preco numeric(14, 2) not null default 0,
  area_terreno_m2 numeric(12, 2) not null default 0,
  area_construida_m2 numeric(12, 2),
  cidade text not null default '',
  estado text,
  regiao text check (regiao is null or regiao in ('Norte', 'Nordeste', 'Centro-Oeste', 'Sudeste', 'Sul')),
  bairro text not null default '',
  endereco text,
  latitude double precision,
  longitude double precision,
  quartos integer,
  banheiros integer,
  vagas integer,
  percentual_obra numeric(5, 2),
  situacao_documental text,
  servico_especialidade text,
  portfolio_url text,
  aceita_permuta boolean not null default false,
  proposta_permuta text,
  aceita_financiamento boolean not null default false,
  fotos_urls jsonb not null default '[]'::jsonb,
  videos_urls jsonb not null default '[]'::jsonb,
  google_drive_folder_url text,
  status text not null default 'disponivel' check (status in ('disponivel', 'reservado', 'vendido', 'pausado')),
  destaque boolean not null default false,
  em_alta boolean not null default false,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

alter table public.classificados_globais
  add column if not exists proposta_permuta text;
alter table public.classificados_globais
  add column if not exists videos_urls jsonb not null default '[]'::jsonb;
alter table public.classificados_globais
  add column if not exists destaque boolean not null default false;
alter table public.classificados_globais
  add column if not exists em_alta boolean not null default false;
alter table public.classificados_globais
  drop constraint if exists classificados_globais_categoria_check;
alter table public.classificados_globais
  add constraint classificados_globais_categoria_check
  check (categoria in ('terreno', 'casa_reforma', 'casa_construcao', 'servico', 'compra_contrato'));

create index if not exists idx_classificados_globais_categoria on public.classificados_globais (categoria, status);
create index if not exists idx_classificados_globais_regiao_cidade on public.classificados_globais (regiao, estado, cidade);
create index if not exists idx_classificados_globais_criado_em on public.classificados_globais (criado_em desc);
create index if not exists idx_classificados_globais_owner on public.classificados_globais (owner_id, owner_workspace_id);

alter table public.visitante_premium_subscriptions enable row level security;
alter table public.classificados_globais enable row level security;

-- Helper: verifica se o usuário autenticado é assinante dos Classificados
create or replace function public.can_publish_classificados(p_uid uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if p_uid is null then
    return false;
  end if;

  -- Somente assinantes dos Classificados (Portal do Anunciante / Plano Anunciante R$ 39,90/mês)
  if exists (
    select 1
    from public.visitante_premium_subscriptions vp
    where vp.owner_id = p_uid
      and vp.status = 'active'
      and (vp.current_period_end is null or vp.current_period_end >= now())
  ) then
    return true;
  end if;

  return false;
end;
$$;

-- Políticas de isolamento estrito por Gestor (obras, workspace_state e equipe)
drop policy if exists "obras_owner_select" on public.obras;
create policy "obras_owner_select" on public.obras for select to authenticated
  using (auth.uid() = owner_id);

drop policy if exists "workspace_state_owner_select" on public.workspace_state;
create policy "workspace_state_owner_select" on public.workspace_state for select to authenticated
  using (auth.uid() = owner_id);

-- Políticas Visitante Premium (cada assinante vê/edita apenas o próprio cadastro e Drive)
drop policy if exists "visitante_premium_owner_select" on public.visitante_premium_subscriptions;
create policy "visitante_premium_owner_select" on public.visitante_premium_subscriptions
  for select to authenticated using (auth.uid() = owner_id);

drop policy if exists "visitante_premium_owner_update" on public.visitante_premium_subscriptions;
create policy "visitante_premium_owner_update" on public.visitante_premium_subscriptions
  for update to authenticated using (auth.uid() = owner_id) with check (auth.uid() = owner_id);

-- Políticas Classificados Globais:
-- LEITURA: todos os gestores e usuários veem os anúncios de todos os anunciantes
drop policy if exists "classificados_globais_read_all" on public.classificados_globais;
create policy "classificados_globais_read_all" on public.classificados_globais
  for select to anon, authenticated using (true);

-- ESCRITA: apenas o próprio autor com plano Prata+ ou Visitante Premium ativo
drop policy if exists "classificados_globais_insert_eligible" on public.classificados_globais;
create policy "classificados_globais_insert_eligible" on public.classificados_globais
  for insert to authenticated
  with check (auth.uid() = owner_id and public.can_publish_classificados(auth.uid()));

drop policy if exists "classificados_globais_update_owner" on public.classificados_globais;
create policy "classificados_globais_update_owner" on public.classificados_globais
  for update to authenticated
  using (auth.uid() = owner_id)
  with check (auth.uid() = owner_id and public.can_publish_classificados(auth.uid()));

drop policy if exists "classificados_globais_delete_owner" on public.classificados_globais;
create policy "classificados_globais_delete_owner" on public.classificados_globais
  for delete to authenticated
  using (auth.uid() = owner_id);

-- Armazenamento do Google Drive independente para classificados do gestor
alter table public.workspace_state
  add column if not exists classificados_drive_config jsonb not null default '{}'::jsonb;

-- Portal separado de Anunciantes dos Classificados (isolado de obras, construtores, clientes e visitantes)
create table if not exists public.anunciante_accounts (
  id uuid primary key references auth.users (id) on delete cascade,
  nome text not null,
  empresa text,
  email text not null unique,
  telefone text,
  plano_ativo boolean not null default false,
  status text not null default 'inactive',
  plan_tier text not null default 'basico' check (plan_tier in ('basico', 'destaque')),
  preco_mensal numeric(10, 2) not null default 29.90,
  max_anuncios integer not null default 2,
  max_destaques integer not null default 0,
  current_period_end timestamptz,
  google_drive_config jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.anunciante_accounts enable row level security;

drop policy if exists "anunciante_accounts_own_select" on public.anunciante_accounts;
create policy "anunciante_accounts_own_select" on public.anunciante_accounts
  for select to authenticated using (auth.uid() = id);

drop policy if exists "anunciante_accounts_own_insert" on public.anunciante_accounts;
create policy "anunciante_accounts_own_insert" on public.anunciante_accounts
  for insert to authenticated with check (auth.uid() = id);

drop policy if exists "anunciante_accounts_own_update" on public.anunciante_accounts;
create policy "anunciante_accounts_own_update" on public.anunciante_accounts
  for update to authenticated using (auth.uid() = id) with check (auth.uid() = id);

-- Somente assinantes dos Classificados (Portal do Anunciante) podem publicar nos Classificados globais
create or replace function public.can_publish_classificados(p_uid uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if p_uid is null then
    return false;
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
    where v.owner_id = p_uid
      and v.status = 'active'
      and (v.current_period_end is null or v.current_period_end >= now())
  ) then
    return true;
  end if;

  return false;
end;
$$;

notify pgrst, 'reload schema';


