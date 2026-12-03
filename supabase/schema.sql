-- ============================================================================
-- MaisObra — Script SQL Completo e Detalhado para Supabase (PostgreSQL)
-- Execute este comando inteiro no SQL Editor do Supabase (New Query -> Run)
-- ============================================================================

-- 1. Função automática para atualizar o campo updated_at em qualquer edição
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

-- 2. Tabela de Estado Global do Workspace do Gestor
create table if not exists public.workspace_state (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  active_project_id text,
  permissions jsonb not null default '{}'::jsonb,
  fornecedores jsonb not null default '[]'::jsonb,
  read_alert_ids jsonb not null default '[]'::jsonb,
  gestor_profile jsonb not null default '{}'::jsonb,
  gestor_account jsonb not null default '{}'::jsonb,
  app_settings jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint workspace_state_permissions_is_obj check (jsonb_typeof(permissions) = 'object'),
  constraint workspace_state_fornecedores_is_arr check (jsonb_typeof(fornecedores) = 'array'),
  constraint workspace_state_alerts_is_arr check (jsonb_typeof(read_alert_ids) = 'array')
);

alter table public.workspace_state
  add column if not exists created_at timestamptz not null default now();

comment on table public.workspace_state is
  'Configurações globais, permissões de perfis, fornecedores e preferências do gestor autenticado.';

-- 3. Tabela Principal de Obras (Empreendimentos)
create table if not exists public.obras (
  id text primary key,
  owner_id uuid not null references auth.users(id) on delete cascade,
  nome text not null,
  arquivada boolean not null default false,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint obras_nome_not_empty check (length(trim(nome)) > 0),
  constraint obras_data_is_obj check (jsonb_typeof(data) = 'object')
);

comment on table public.obras is
  'Obras cadastradas com etapas, financeiro, compras, RDO, fotos, estoque, perdas, assinaturas e acessos por portal.';

-- 4. Índices de Performance (Consultas por Gestor, Arquivamento e Busca JSONB)
create index if not exists idx_obras_owner_id
  on public.obras (owner_id);

create index if not exists idx_obras_owner_arquivada
  on public.obras (owner_id, arquivada);

create index if not exists idx_obras_data_gin
  on public.obras using gin (data);

-- 5. Triggers Automáticos de Atualização de Data/Hora
drop trigger if exists trg_workspace_state_updated_at on public.workspace_state;
create trigger trg_workspace_state_updated_at
  before update on public.workspace_state
  for each row execute function public.set_updated_at();

drop trigger if exists trg_obras_updated_at on public.obras;
create trigger trg_obras_updated_at
  before update on public.obras
  for each row execute function public.set_updated_at();

-- 6. Habilitar Row-Level Security (RLS) — Isolamento Total por Usuário
alter table public.workspace_state enable row level security;
alter table public.obras enable row level security;

-- Políticas RLS: workspace_state
drop policy if exists "workspace_state_owner_select" on public.workspace_state;
create policy "workspace_state_owner_select"
  on public.workspace_state for select
  to authenticated
  using (auth.uid() = owner_id);

drop policy if exists "workspace_state_owner_insert" on public.workspace_state;
create policy "workspace_state_owner_insert"
  on public.workspace_state for insert
  to authenticated
  with check (auth.uid() = owner_id);

drop policy if exists "workspace_state_owner_update" on public.workspace_state;
create policy "workspace_state_owner_update"
  on public.workspace_state for update
  to authenticated
  using (auth.uid() = owner_id)
  with check (auth.uid() = owner_id);

drop policy if exists "workspace_state_owner_delete" on public.workspace_state;
create policy "workspace_state_owner_delete"
  on public.workspace_state for delete
  to authenticated
  using (auth.uid() = owner_id);

-- Políticas RLS: obras
drop policy if exists "obras_owner_select" on public.obras;
create policy "obras_owner_select"
  on public.obras for select
  to authenticated
  using (auth.uid() = owner_id);

drop policy if exists "obras_owner_insert" on public.obras;
create policy "obras_owner_insert"
  on public.obras for insert
  to authenticated
  with check (auth.uid() = owner_id);

drop policy if exists "obras_owner_update" on public.obras;
create policy "obras_owner_update"
  on public.obras for update
  to authenticated
  using (auth.uid() = owner_id)
  with check (auth.uid() = owner_id);

drop policy if exists "obras_owner_delete" on public.obras;
create policy "obras_owner_delete"
  on public.obras for delete
  to authenticated
  using (auth.uid() = owner_id);

-- 7. Views Relacionais para Relatórios e Consultas no Painel Supabase
-- (Usam security_invoker = true para respeitar integralmente as políticas RLS)

create or replace view public.vw_obras_resumo
with (security_invoker = true) as
select
  o.id as obra_id,
  o.owner_id,
  o.nome as obra_nome,
  o.arquivada,
  o.data->>'endereco' as endereco,
  o.data->>'clienteNome' as cliente_nome,
  o.data->>'responsavelTecnico' as responsavel_tecnico,
  coalesce(nullif(o.data->>'areaTotalPrevista', '')::numeric, 0) as area_total_prevista_m2,
  coalesce(nullif(o.data->>'orcamentoTotalPrevisto', '')::numeric, 0) as orcamento_total_previsto,
  coalesce(nullif(o.data->>'custoEstimadoMaoDeObra', '')::numeric, 0) as custo_estimado_mao_de_obra,
  coalesce(nullif(o.data->>'percentualMaoDeObra', '')::numeric, 0) as percentual_mao_de_obra,
  nullif(o.data->>'dataInicio', '')::date as data_inicio,
  nullif(o.data->>'dataPrevisaoFim', '')::date as data_previsao_fim,
  jsonb_array_length(coalesce(o.data->'etapas', '[]'::jsonb)) as total_etapas,
  o.created_at,
  o.updated_at
from public.obras o;

create or replace view public.vw_etapas_obra
with (security_invoker = true) as
select
  o.id as obra_id,
  o.owner_id,
  o.nome as obra_nome,
  e->>'id' as etapa_id,
  e->>'nome' as etapa_nome,
  e->>'unidade' as unidade,
  coalesce(nullif(e->>'metragemPrevista', '')::numeric, 0) as metragem_prevista,
  coalesce(nullif(e->>'metragemExecutada', '')::numeric, 0) as metragem_executada,
  coalesce(nullif(e->>'valorOrcado', '')::numeric, 0) as valor_orcado,
  coalesce(nullif(e->>'percentualOrcamento', '')::numeric, 0) as percentual_orcamento,
  nullif(e->>'dataInicio', '')::date as data_inicio_prevista,
  nullif(e->>'dataFim', '')::date as data_fim_prevista,
  nullif(e->>'dataRealInicio', '')::date as data_real_inicio,
  nullif(e->>'dataRealFim', '')::date as data_real_fim,
  e->>'responsavel' as responsavel,
  e->>'status' as status
from public.obras o
cross join lateral jsonb_array_elements(coalesce(o.data->'etapas', '[]'::jsonb)) as e;

create or replace view public.vw_lancamentos_financeiros
with (security_invoker = true) as
select
  o.id as obra_id,
  o.owner_id,
  o.nome as obra_nome,
  f->>'id' as lancamento_id,
  nullif(f->>'data', '')::date as data_lancamento,
  f->>'tipo' as tipo,
  f->>'categoria' as categoria,
  f->>'etapaId' as etapa_id,
  f->>'descricao' as descricao,
  coalesce(nullif(f->>'valor', '')::numeric, 0) as valor,
  f->>'status' as status
from public.obras o
cross join lateral jsonb_array_elements(coalesce(o.data->'financeiro', '[]'::jsonb)) as f;

create or replace view public.vw_compras_obra
with (security_invoker = true) as
select
  o.id as obra_id,
  o.owner_id,
  o.nome as obra_nome,
  c->>'id' as compra_id,
  nullif(c->>'data', '')::date as data_compra,
  c->>'fornecedorId' as fornecedor_id,
  c->>'etapaId' as etapa_id,
  c->>'material' as material,
  c->>'unidade' as unidade,
  coalesce(nullif(c->>'quantidade', '')::numeric, 0) as quantidade,
  coalesce(nullif(c->>'valorUnitario', '')::numeric, 0) as valor_unitario,
  coalesce(nullif(c->>'valorTotal', '')::numeric, 0) as valor_total,
  c->>'notaFiscal' as documento_numero,
  c->>'tipoComprovante' as tipo_comprovante,
  c->>'status' as status
from public.obras o
cross join lateral jsonb_array_elements(coalesce(o.data->'compras', '[]'::jsonb)) as c;

create or replace view public.vw_diarios_obra
with (security_invoker = true) as
select
  o.id as obra_id,
  o.owner_id,
  o.nome as obra_nome,
  d->>'id' as diario_id,
  nullif(d->>'data', '')::date as data_rdo,
  d->>'etapaId' as etapa_id,
  d->>'climaManha' as clima_manha,
  d->>'climaTarde' as clima_tarde,
  coalesce(nullif(d->>'efetivoProprio', '')::integer, 0) as efetivo_proprio,
  coalesce(nullif(d->>'efetivoTerceiro', '')::integer, 0) as efetivo_terceiro,
  coalesce(nullif(d->>'metragemDia', '')::numeric, 0) as metragem_dia,
  d->>'unidadeDia' as unidade_dia,
  d->>'atividades' as atividades,
  d->>'ocorrencias' as ocorrencias,
  d->>'responsavel' as responsavel
from public.obras o
cross join lateral jsonb_array_elements(coalesce(o.data->'diarios', '[]'::jsonb)) as d;

-- 8. Permissões de Acesso (Role authenticated) e Atualização do Cache PostgREST
grant usage on schema public to authenticated;
grant select, insert, update, delete on public.workspace_state to authenticated;
grant select, insert, update, delete on public.obras to authenticated;
grant select on
  public.vw_obras_resumo,
  public.vw_etapas_obra,
  public.vw_lancamentos_financeiros,
  public.vw_compras_obra,
  public.vw_diarios_obra
to authenticated;

notify pgrst, 'reload schema';
