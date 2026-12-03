import type { User } from '@supabase/supabase-js';
import { configuredSupabaseUrl, isSupabaseConfigured, supabase } from './supabase';
import {
  AppSettings,
  AuthAccount,
  Fornecedor,
  ObraProject,
  RolePermissions,
  UserProfile,
} from '../types';

export const SUPABASE_SCHEMA_SQL = `-- ============================================================================
-- MaisObra — Script SQL Completo e Detalhado para Supabase (PostgreSQL)
-- ============================================================================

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

create index if not exists idx_obras_owner_id on public.obras (owner_id);
create index if not exists idx_obras_owner_arquivada on public.obras (owner_id, arquivada);
create index if not exists idx_obras_data_gin on public.obras using gin (data);

drop trigger if exists trg_workspace_state_updated_at on public.workspace_state;
create trigger trg_workspace_state_updated_at
  before update on public.workspace_state
  for each row execute function public.set_updated_at();

drop trigger if exists trg_obras_updated_at on public.obras;
create trigger trg_obras_updated_at
  before update on public.obras
  for each row execute function public.set_updated_at();

alter table public.workspace_state enable row level security;
alter table public.obras enable row level security;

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

notify pgrst, 'reload schema';`;

export interface SupabaseHealthResult {
  configured: boolean;
  url: string;
  authReachable: boolean;
  tablesReady: boolean;
  missingTables: string[];
  error?: string;
}

export interface SupabaseSyncResult {
  ok: boolean;
  missingTables?: boolean;
  error?: string;
}

function isMissingTableError(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  return (
    error.code === 'PGRST205' ||
    error.code === '42P01' ||
    /schema cache/i.test(error.message || '') ||
    /does not exist/i.test(error.message || '')
  );
}

function isRlsProtectedError(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  return error.code === '42501' || /permission denied/i.test(error.message || '');
}

export async function checkSupabaseHealth(): Promise<SupabaseHealthResult> {
  if (!isSupabaseConfigured || !supabase) {
    return {
      configured: false,
      url: configuredSupabaseUrl,
      authReachable: false,
      tablesReady: false,
      missingTables: ['workspace_state', 'obras'],
      error: 'Variáveis VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY não configuradas.',
    };
  }

  try {
    const [sessionRes, wsRes, obrasRes] = await Promise.all([
      supabase.auth.getSession(),
      supabase.from('workspace_state').select('owner_id', { head: true, count: 'exact' }),
      supabase.from('obras').select('id', { head: true, count: 'exact' }),
    ]);

    const missingTables: string[] = [];
    if (isMissingTableError(wsRes.error)) missingTables.push('workspace_state');
    if (isMissingTableError(obrasRes.error)) missingTables.push('obras');

    const otherError =
      (!isMissingTableError(wsRes.error) && !isRlsProtectedError(wsRes.error) && wsRes.error?.message) ||
      (!isMissingTableError(obrasRes.error) && !isRlsProtectedError(obrasRes.error) && obrasRes.error?.message) ||
      sessionRes.error?.message;

    return {
      configured: true,
      url: configuredSupabaseUrl,
      authReachable: !sessionRes.error,
      tablesReady: missingTables.length === 0,
      missingTables,
      error:
        missingTables.length > 0
          ? `Tabelas pendentes no Supabase: ${missingTables.join(', ')}. Execute o SQL no Supabase SQL Editor.`
          : otherError || undefined,
    };
  } catch (err) {
    return {
      configured: true,
      url: configuredSupabaseUrl,
      authReachable: false,
      tablesReady: false,
      missingTables: [],
      error: err instanceof Error ? err.message : 'Erro ao conectar ao Supabase.',
    };
  }
}

export interface RemoteWorkspaceSnapshot {
  projects: ObraProject[];
  activeProjectId: string | null;
  permissions: Partial<RolePermissions> | null;
  fornecedores: Fornecedor[];
  readAlertIds: string[];
  gestorProfile: Partial<UserProfile> | null;
  gestorAccount: Partial<AuthAccount> | null;
  appSettings: Partial<AppSettings> | null;
}

export async function getCurrentSupabaseUser(): Promise<User | null> {
  if (!isSupabaseConfigured || !supabase) return null;
  const { data, error } = await supabase.auth.getSession();
  if (error) return null;
  return data.session?.user ?? null;
}

export async function signInSupabaseEmail(
  email: string,
  password: string
): Promise<{ user: User | null; error?: string }> {
  if (!isSupabaseConfigured || !supabase) {
    return { user: null, error: 'Supabase não configurado no .env.' };
  }
  const { data, error } = await supabase.auth.signInWithPassword({
    email: email.trim(),
    password,
  });
  if (error) {
    return { user: null, error: error.message };
  }
  return { user: data.user };
}

export async function signUpSupabaseEmail(
  email: string,
  password: string,
  fullName?: string
): Promise<{ user: User | null; needsEmailConfirm?: boolean; error?: string }> {
  if (!isSupabaseConfigured || !supabase) {
    return { user: null, error: 'Supabase não configurado no .env.' };
  }
  const { data, error } = await supabase.auth.signUp({
    email: email.trim(),
    password,
    options: fullName ? { data: { full_name: fullName.trim() } } : undefined,
  });
  if (error) {
    return { user: null, error: error.message };
  }
  const needsEmailConfirm = Boolean(data.user && !data.session);
  return { user: data.user, needsEmailConfirm };
}

export async function signOutSupabase(): Promise<void> {
  if (!isSupabaseConfigured || !supabase) return;
  await supabase.auth.signOut();
}

export async function updateSupabaseUserPassword(
  newPassword: string
): Promise<{ ok: boolean; error?: string }> {
  if (!isSupabaseConfigured || !supabase) return { ok: true };
  const user = await getCurrentSupabaseUser();
  if (!user) return { ok: true };
  const { error } = await supabase.auth.updateUser({ password: newPassword });
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

export async function fetchWorkspaceFromSupabase(
  ownerId: string
): Promise<RemoteWorkspaceSnapshot | null> {
  if (!isSupabaseConfigured || !supabase || !ownerId) return null;

  const [wsRes, obrasRes] = await Promise.all([
    supabase
      .from('workspace_state')
      .select(
        'active_project_id, permissions, fornecedores, read_alert_ids, gestor_profile, gestor_account, app_settings'
      )
      .eq('owner_id', ownerId)
      .maybeSingle(),
    supabase
      .from('obras')
      .select('id, nome, arquivada, data')
      .eq('owner_id', ownerId)
      .order('created_at', { ascending: true }),
  ]);

  if (wsRes.error && obrasRes.error) {
    return null;
  }

  const projects: ObraProject[] = Array.isArray(obrasRes.data)
    ? obrasRes.data
        .map((row) => row.data as ObraProject | null)
        .filter((item): item is ObraProject => Boolean(item && item.id))
    : [];

  const ws = wsRes.data;
  if (!ws && projects.length === 0) {
    return null;
  }

  return {
    projects,
    activeProjectId: (ws?.active_project_id as string | null) ?? null,
    permissions: (ws?.permissions as Partial<RolePermissions> | null) ?? null,
    fornecedores: Array.isArray(ws?.fornecedores) ? (ws.fornecedores as Fornecedor[]) : [],
    readAlertIds: Array.isArray(ws?.read_alert_ids) ? (ws.read_alert_ids as string[]) : [],
    gestorProfile: (ws?.gestor_profile as Partial<UserProfile> | null) ?? null,
    gestorAccount: (ws?.gestor_account as Partial<AuthAccount> | null) ?? null,
    appSettings: (ws?.app_settings as Partial<AppSettings> | null) ?? null,
  };
}

export async function syncWorkspaceToSupabase(
  ownerId: string,
  payload: {
    projects: ObraProject[];
    activeProjectId: string;
    permissions: RolePermissions;
    fornecedores: Fornecedor[];
    readAlertIds: string[];
    gestorProfile: UserProfile;
    gestorAccount: AuthAccount;
    appSettings: AppSettings;
  }
): Promise<SupabaseSyncResult> {
  if (!isSupabaseConfigured || !supabase || !ownerId) {
    return { ok: false, error: 'Sessão Supabase não iniciada.' };
  }

  // Never store plaintext gestor password inside workspace_state JSON
  const sanitizedGestorAccount: AuthAccount = {
    ...payload.gestorAccount,
    password: '',
  };

  const wsRes = await supabase.from('workspace_state').upsert(
    {
      owner_id: ownerId,
      active_project_id: payload.activeProjectId,
      permissions: payload.permissions,
      fornecedores: payload.fornecedores,
      read_alert_ids: payload.readAlertIds,
      gestor_profile: payload.gestorProfile,
      gestor_account: sanitizedGestorAccount,
      app_settings: payload.appSettings,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'owner_id' }
  );

  if (wsRes.error) {
    const missing = isMissingTableError(wsRes.error);
    return {
      ok: false,
      missingTables: missing,
      error: missing
        ? 'Tabela workspace_state não encontrada no Supabase. Execute o SQL de criação das tabelas.'
        : wsRes.error.message,
    };
  }

  if (payload.projects.length > 0) {
    const obraRows = payload.projects.map((proj) => ({
      id: proj.id,
      owner_id: ownerId,
      nome: proj.nome,
      arquivada: Boolean(proj.arquivada),
      data: proj,
      updated_at: new Date().toISOString(),
    }));
    const obrasRes = await supabase.from('obras').upsert(obraRows, { onConflict: 'id' });
    if (obrasRes.error) {
      const missing = isMissingTableError(obrasRes.error);
      return {
        ok: false,
        missingTables: missing,
        error: missing
          ? 'Tabela obras não encontrada no Supabase. Execute o SQL de criação das tabelas.'
          : obrasRes.error.message,
      };
    }
  }

  return { ok: true };
}

export async function deleteObraFromSupabase(ownerId: string, obraId: string): Promise<void> {
  if (!isSupabaseConfigured || !supabase || !ownerId || !obraId) return;
  await supabase.from('obras').delete().eq('id', obraId).eq('owner_id', ownerId);
}
