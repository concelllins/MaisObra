-- ============================================================================
-- MaisObra SaaS — Assinaturas, Limites de Obras/Usuários, RLS & Soft Lock
-- ============================================================================
-- Execute este script no Supabase SQL Editor (New Query -> Run).
-- Regra de Preservação (Soft Lock): Nenhuma rotina apaga dados de assinaturas
-- vencidas, inadimplentes ou canceladas. Todas as obras, fotos e diários
-- permanecem armazenados indefinidamente com leitura preservada.
-- ============================================================================

-- 1. Tipos Enum para Planos e Status de Assinatura
do $$
begin
  if not exists (select 1 from pg_type where typname = 'plan_tier_enum') then
    create type public.plan_tier_enum as enum ('none', 'bronze', 'prata', 'ouro', 'platinum');
  end if;
  if not exists (select 1 from pg_type where typname = 'subscription_status_enum') then
    create type public.subscription_status_enum as enum ('active', 'past_due', 'canceled', 'unpaid');
  end if;
end $$;

-- 2. Tabela `profiles` vinculada a auth.users com limites SaaS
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

alter table public.profiles
  add column if not exists workspace_id text not null default 'default',
  add column if not exists full_name text not null default '',
  add column if not exists email text not null default '',
  add column if not exists plan_tier public.plan_tier_enum not null default 'bronze',
  add column if not exists subscription_status public.subscription_status_enum not null default 'active',
  add column if not exists max_active_projects integer not null default 1,
  add column if not exists max_archived_projects integer not null default 1,
  add column if not exists max_managers integer not null default 1,
  add column if not exists max_builders integer not null default 1,
  add column if not exists max_clients integer not null default 1,
  add column if not exists max_visitors integer not null default 1,
  add column if not exists current_period_end timestamptz not null default (now() + interval '30 days'),
  add column if not exists billing_provider text not null default 'manual',
  add column if not exists external_customer_id text,
  add column if not exists external_subscription_id text;

create index if not exists idx_profiles_workspace on public.profiles (workspace_id);
create index if not exists idx_profiles_external_sub on public.profiles (external_subscription_id);

-- 3. Tabela `subscriptions` dedicada ao histórico e estado de cobrança por workspace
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

-- 4. Campos espelhados em `workspace_state` para sincronização rápida e RPCs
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

-- 5. Tabela de Convites / Membros da Equipe (`gestor`, `construtor`, `cliente`, `visitante`)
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

-- 6. Log idempotente de eventos de Webhook de Pagamento
create table if not exists public.payment_webhook_events (
  id text primary key,
  provider text not null,
  event_type text not null,
  workspace_id text not null default 'default',
  plan_tier public.plan_tier_enum,
  payload jsonb not null default '{}'::jsonb,
  processed_at timestamptz not null default now()
);

-- 7. Função de matriz oficial de limites por plano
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
    case p_tier
      when 'bronze' then 1
      when 'prata' then 3
      when 'ouro' then 10
      when 'platinum' then 50
      else 0
    end as max_active,
    case p_tier
      when 'bronze' then 1
      when 'prata' then 3
      when 'ouro' then 10
      when 'platinum' then 50
      else 0
    end as max_archived,
    case p_tier
      when 'bronze' then 1
      when 'prata' then 1
      when 'ouro' then 2
      when 'platinum' then 2
      else 1
    end as max_managers,
    case p_tier
      when 'bronze' then 1
      when 'prata' then 2
      when 'ouro' then 5
      when 'platinum' then 10
      else 0
    end as max_builders,
    case p_tier
      when 'bronze' then 1
      when 'prata' then 3
      when 'ouro' then 10
      when 'platinum' then 50
      else 0
    end as max_clients,
    case p_tier
      when 'bronze' then 1
      when 'prata' then 1
      when 'ouro' then 1
      when 'platinum' then 1
      else 0
    end as max_visitors;
$$;

-- 8. Verificação central de Assinatura Ativa (Soft Lock)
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

  -- Se o workspace ainda não foi inicializado, permite criação inicial
  if not found then
    return true;
  end if;

  return v_tier <> 'none'
    and v_status = 'active'
    and (v_end is not null and v_end > now());
end;
$$;

-- 9. Triggers de Integridade SaaS (Soft Lock + Limite Ativas + Limite Arquivadas + Limite Usuários)

-- 9.1 Bloqueio de escrita em obras se assinatura inativa ou vencida (Soft Lock: leitura preservada)
create or replace function public.enforce_subscription_soft_lock()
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

  v_ws_id := coalesce(
    case when TG_OP = 'DELETE' then old.workspace_id else new.workspace_id end,
    'default'
  );

  if not public.is_workspace_subscription_active(v_ws_id) then
    raise exception 'ASSINATURA_INATIVA: Sua assinatura está pendente ou inativa. Seus dados, obras e fotos continuam salvos com segurança. Regularize seu pagamento para retomar as alterações.';
  end if;

  return coalesce(new, old);
end;
$$;

drop trigger if exists trg_obras_soft_lock_write on public.obras;
create trigger trg_obras_soft_lock_write
  before insert or update or delete on public.obras
  for each row execute function public.enforce_subscription_soft_lock();

-- 9.2 Bloqueio de escrita em tabelas filhas das obras quando assinatura inativa
create or replace function public.enforce_obra_child_soft_lock()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_obra_id text;
  v_ws_id text := 'default';
begin
  if current_setting('maisobra.bypass_sub_lock', true) = '1' then
    return coalesce(new, old);
  end if;

  v_obra_id := case when TG_OP = 'DELETE' then old.obra_id else new.obra_id end;
  if v_obra_id is not null then
    select o.workspace_id into v_ws_id from public.obras o where o.id = v_obra_id;
  end if;

  if not public.is_workspace_subscription_active(coalesce(v_ws_id, 'default')) then
    raise exception 'ASSINATURA_INATIVA: Assinatura pendente ou expirada. Leitura liberada; regularize o pagamento para gravar alterações.';
  end if;

  return coalesce(new, old);
end;
$$;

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
    execute format('drop trigger if exists "trg_%1$s_soft_lock" on public.%1$s;', v_tbl);
    execute format(
      'create trigger "trg_%1$s_soft_lock" before insert or update or delete on public.%1$s for each row execute function public.enforce_obra_child_soft_lock();',
      v_tbl
    );
  end loop;
end $$;

-- 9.3 Validação de limite de Obras Ativas e Obras Arquivadas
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
  if current_setting('maisobra.bypass_sub_lock', true) = '1' then
    return new;
  end if;

  select s.max_active_projects, s.max_archived_projects
  into v_max_active, v_max_archived
  from public.subscriptions s
  where s.workspace_id = v_ws_id;

  if not found then
    select ws.max_active_projects, ws.max_archived_projects
    into v_max_active, v_max_archived
    from public.workspace_state ws
    where ws.workspace_id = v_ws_id;
  end if;

  v_max_active := coalesce(v_max_active, 1);
  v_max_archived := coalesce(v_max_archived, 1);

  -- Impedir criação de nova obra ativa ou desarquivamento quando atingir max_active_projects
  if (not v_is_archived) and (TG_OP = 'INSERT' or (TG_OP = 'UPDATE' and v_was_archived = true)) then
    select count(*)::integer into v_active_count
    from public.obras o
    where o.workspace_id = v_ws_id
      and coalesce(o.arquivada, false) = false
      and o.id <> new.id;

    if v_active_count >= v_max_active then
      raise exception 'LIMITE_OBRAS_ATIVAS: Seu plano permite no máximo % obra(s) ativa(s) simultânea(s) (atual: %). Arquive uma obra concluída ou faça upgrade de plano.', v_max_active, v_active_count;
    end if;
  end if;

  -- Impedir arquivamento quando atingir max_archived_projects
  if v_is_archived and (TG_OP = 'INSERT' or (TG_OP = 'UPDATE' and v_was_archived = false)) then
    select count(*)::integer into v_archived_count
    from public.obras o
    where o.workspace_id = v_ws_id
      and coalesce(o.arquivada, false) = true
      and o.id <> new.id;

    if v_archived_count >= v_max_archived then
      raise exception 'LIMITE_OBRAS_ARQUIVADAS: Limite de % obra(s) arquivada(s) atingido. Faça upgrade do seu plano ou exclua uma obra arquivada antiga para continuar.', v_max_archived;
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_obras_quota_limits on public.obras;
create trigger trg_obras_quota_limits
  before insert or update on public.obras
  for each row execute function public.enforce_obra_quota_limits();

-- 9.4 Validação de limite de Usuários por Cargo (Gestor, Construtor, Cliente)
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
  v_ativo boolean := coalesce(new.ativo, true);
  v_max_managers integer := 1;
  v_max_builders integer := 1;
  v_max_clients integer := 1;
  v_max_visitors integer := 1;
  v_count integer := 0;
begin
  if current_setting('maisobra.bypass_sub_lock', true) = '1' then
    return new;
  end if;

  if not v_ativo then
    return new;
  end if;

  if TG_TABLE_NAME = 'workspace_team_members' then
    v_ws_id := coalesce(new.workspace_id, 'default');
    v_role := new.role;
    v_ident := lower(btrim(coalesce(new.email_or_username, new.id)));
  else
    -- obra_portal_acessos
    select o.workspace_id into v_ws_id from public.obras o where o.id = new.obra_id;
    v_ws_id := coalesce(v_ws_id, 'default');
    if new.role = 'visitante' then
      -- Portal do Visitante é bloqueado no Bronze e liberado a partir do Prata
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

  select s.max_managers, s.max_builders, s.max_clients, s.max_visitors
  into v_max_managers, v_max_builders, v_max_clients, v_max_visitors
  from public.subscriptions s
  where s.workspace_id = v_ws_id;

  if not found then
    select ws.max_managers, ws.max_builders, ws.max_clients, ws.max_visitors
    into v_max_managers, v_max_builders, v_max_clients, v_max_visitors
    from public.workspace_state ws
    where ws.workspace_id = v_ws_id;
  end if;

  v_max_managers := coalesce(v_max_managers, 1);
  v_max_builders := coalesce(v_max_builders, 1);
  v_max_clients := coalesce(v_max_clients, 1);
  v_max_visitors := coalesce(v_max_visitors, 1);

  if v_role = 'gestor' then
    select (1 + count(*))::integer into v_count
    from public.workspace_team_members m
    where m.workspace_id = v_ws_id
      and m.role = 'gestor'
      and m.ativo = true
      and m.id <> new.id;
    if v_count > v_max_managers then
      raise exception 'LIMITE_USUARIOS_GESTOR: Seu plano permite no máximo % Gestor(es). Faça upgrade para adicionar mais gestores.', v_max_managers;
    end if;
  elsif v_role in ('construtor', 'cliente', 'visitante') then
    with combined as (
      select lower(btrim(m.email_or_username)) as ident
      from public.workspace_team_members m
      where m.workspace_id = v_ws_id
        and m.role = v_role
        and m.ativo = true
        and (TG_TABLE_NAME <> 'workspace_team_members' or m.id <> new.id)
      union
      select lower(btrim(a.username)) as ident
      from public.obra_portal_acessos a
      join public.obras o on o.id = a.obra_id
      where o.workspace_id = v_ws_id
        and a.role = v_role
        and a.ativo = true
        and (TG_TABLE_NAME <> 'obra_portal_acessos' or not (a.obra_id = new.obra_id and a.role = new.role))
    )
    select count(*)::integer into v_count
    from combined
    where ident <> v_ident;

    if v_role = 'construtor' and (v_count + 1) > v_max_builders then
      raise exception 'LIMITE_USUARIOS_CONSTRUTOR: Seu plano permite no máximo % Construtor(es). Faça upgrade para convidar construtores.', v_max_builders;
    end if;
    if v_role = 'cliente' and (v_count + 1) > v_max_clients then
      raise exception 'LIMITE_USUARIOS_CLIENTE: Seu plano permite no máximo % Cliente(s). Faça upgrade para convidar clientes.', v_max_clients;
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

-- 10. Atualização das políticas RLS com Soft Lock (leitura preservada, escrita exige assinatura ativa)
alter table public.profiles enable row level security;
alter table public.subscriptions enable row level security;
alter table public.workspace_team_members enable row level security;
alter table public.payment_webhook_events enable row level security;

drop policy if exists "profiles_owner_select" on public.profiles;
create policy "profiles_owner_select"
  on public.profiles for select to authenticated
  using (auth.uid() = id);

drop policy if exists "profiles_owner_update" on public.profiles;
create policy "profiles_owner_update"
  on public.profiles for update to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

drop policy if exists "subscriptions_owner_select" on public.subscriptions;
create policy "subscriptions_owner_select"
  on public.subscriptions for select to authenticated
  using (
    auth.uid() = owner_id
    or exists (
      select 1 from public.workspace_state ws
      where ws.workspace_id = public.subscriptions.workspace_id and ws.owner_id = auth.uid()
    )
  );

drop policy if exists "workspace_team_owner_all" on public.workspace_team_members;
create policy "workspace_team_owner_select"
  on public.workspace_team_members for select to authenticated
  using (
    exists (
      select 1 from public.workspace_state ws
      where ws.workspace_id = public.workspace_team_members.workspace_id and ws.owner_id = auth.uid()
    )
  );

create policy "workspace_team_owner_write"
  on public.workspace_team_members for all to authenticated
  using (
    public.is_workspace_subscription_active(workspace_id)
    and exists (
      select 1 from public.workspace_state ws
      where ws.workspace_id = public.workspace_team_members.workspace_id and ws.owner_id = auth.uid()
    )
  )
  with check (
    public.is_workspace_subscription_active(workspace_id)
    and exists (
      select 1 from public.workspace_state ws
      where ws.workspace_id = public.workspace_team_members.workspace_id and ws.owner_id = auth.uid()
    )
  );

-- Atualiza políticas de escrita de `obras` para exigir assinatura ativa (leitura SELECT permanece liberada)
drop policy if exists "obras_owner_insert" on public.obras;
create policy "obras_owner_insert"
  on public.obras for insert to authenticated
  with check (auth.uid() = owner_id and public.is_workspace_subscription_active(workspace_id));

drop policy if exists "obras_owner_update" on public.obras;
create policy "obras_owner_update"
  on public.obras for update to authenticated
  using (auth.uid() = owner_id and public.is_workspace_subscription_active(workspace_id))
  with check (auth.uid() = owner_id and public.is_workspace_subscription_active(workspace_id));

drop policy if exists "obras_owner_delete" on public.obras;
create policy "obras_owner_delete"
  on public.obras for delete to authenticated
  using (auth.uid() = owner_id and public.is_workspace_subscription_active(workspace_id));

-- 11. RPC segura para Webhook de Pagamento (executada via Service Role no /api/webhooks/payment)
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
  from public.workspace_state
  where workspace_id = v_ws_id;

  v_tier := coalesce(p_plan_tier, v_tier, 'bronze');

  insert into public.payment_webhook_events (id, provider, event_type, workspace_id, plan_tier, payload)
  values (p_event_id, coalesce(p_provider, 'gateway'), p_event_type, v_ws_id, v_tier, coalesce(p_payload, '{}'::jsonb));

  if p_status = 'active' then
    select * into v_lim from public.maisobra_plan_limits(v_tier);
    v_new_end := now() + make_interval(days => greatest(1, coalesce(p_period_days, 30)));

    insert into public.workspace_state (
      workspace_id, plan_tier, subscription_status,
      max_active_projects, max_archived_projects,
      max_managers, max_builders, max_clients, max_visitors, current_period_end
    )
    values (
      v_ws_id, v_tier, 'active',
      v_lim.max_active, v_lim.max_archived,
      v_lim.max_managers, v_lim.max_builders, v_lim.max_clients, v_lim.max_visitors, v_new_end
    )
    on conflict (workspace_id) do update set
      plan_tier = v_tier,
      subscription_status = 'active',
      max_active_projects = v_lim.max_active,
      max_archived_projects = v_lim.max_archived,
      max_managers = v_lim.max_managers,
      max_builders = v_lim.max_builders,
      max_clients = v_lim.max_clients,
      max_visitors = v_lim.max_visitors,
      current_period_end = v_new_end,
      updated_at = now();

    insert into public.subscriptions (
      workspace_id, owner_id, plan_tier, subscription_status,
      max_active_projects, max_archived_projects,
      max_managers, max_builders, max_clients, max_visitors,
      current_period_end, billing_provider,
      external_customer_id, external_subscription_id, last_payment_at
    )
    values (
      v_ws_id, v_owner, v_tier, 'active',
      v_lim.max_active, v_lim.max_archived,
      v_lim.max_managers, v_lim.max_builders, v_lim.max_clients, v_lim.max_visitors,
      v_new_end, coalesce(p_provider, 'gateway'),
      p_external_customer_id, p_external_subscription_id, now()
    )
    on conflict (workspace_id) do update set
      plan_tier = v_tier,
      subscription_status = 'active',
      max_active_projects = v_lim.max_active,
      max_archived_projects = v_lim.max_archived,
      max_managers = v_lim.max_managers,
      max_builders = v_lim.max_builders,
      max_clients = v_lim.max_clients,
      max_visitors = v_lim.max_visitors,
      current_period_end = v_new_end,
      billing_provider = coalesce(p_provider, public.subscriptions.billing_provider),
      external_customer_id = coalesce(p_external_customer_id, public.subscriptions.external_customer_id),
      external_subscription_id = coalesce(p_external_subscription_id, public.subscriptions.external_subscription_id),
      last_payment_at = now(),
      updated_at = now();

    if v_owner is not null then
      update public.profiles set
        plan_tier = v_tier,
        subscription_status = 'active',
        max_active_projects = v_lim.max_active,
        max_archived_projects = v_lim.max_archived,
        max_managers = v_lim.max_managers,
        max_builders = v_lim.max_builders,
        max_clients = v_lim.max_clients,
        max_visitors = v_lim.max_visitors,
        current_period_end = v_new_end,
        billing_provider = coalesce(p_provider, public.profiles.billing_provider),
        external_customer_id = coalesce(p_external_customer_id, public.profiles.external_customer_id),
        external_subscription_id = coalesce(p_external_subscription_id, public.profiles.external_subscription_id),
        updated_at = now()
      where id = v_owner;
    end if;
  else
    -- Pagamento atrasado, cancelado ou inadimplente: aciona Soft Lock sem apagar nenhum dado!
    update public.workspace_state
    set subscription_status = p_status, updated_at = now()
    where workspace_id = v_ws_id;

    update public.subscriptions
    set subscription_status = p_status, updated_at = now()
    where workspace_id = v_ws_id;

    if v_owner is not null then
      update public.profiles
      set subscription_status = p_status, updated_at = now()
      where id = v_owner;
    end if;
  end if;

  perform public.maisobra_emit_sync_event(v_ws_id, null, 'subscription', 'webhook');

  return jsonb_build_object(
    'ok', true,
    'workspace_id', v_ws_id,
    'plan_tier', v_tier,
    'subscription_status', p_status
  );
end;
$$;

revoke all on function public.maisobra_apply_payment_webhook(text, text, text, text, public.plan_tier_enum, public.subscription_status_enum, text, text, integer, jsonb) from public, anon, authenticated;
grant execute on function public.maisobra_apply_payment_webhook(text, text, text, text, public.plan_tier_enum, public.subscription_status_enum, text, text, integer, jsonb) to service_role;

grant select on public.profiles, public.subscriptions, public.workspace_team_members to authenticated;
grant insert, update, delete on public.workspace_team_members to authenticated;

notify pgrst, 'reload schema';
