-- =============================================================================
-- MaisObra · Autenticação em Nuvem do Portal do Anunciante (Supabase Auth)
-- =============================================================================
-- Vincula contas externas do Portal do Anunciante (Classificados) ao
-- Supabase Auth (auth.users), permitindo login entre dispositivos, persistência
-- de perfil/Drive e publicação compartilhada em classificados_globais.
--
-- Regras de cobrança salvas (ainda sem bloqueio no app enquanto
-- PAYMENT_ENFORCEMENT_ENABLED = false):
--   - basico   : R$ 29,90/mês · até 2 anúncios comuns (0 Destaque)
--   - destaque : R$ 69,90/mês · até 3 anúncios comuns + 1 anúncio Destaque
-- =============================================================================

-- 1. Garante tabela public.anunciante_accounts vinculada a auth.users
create table if not exists public.anunciante_accounts (
  id uuid primary key references auth.users (id) on delete cascade,
  nome text not null,
  empresa text,
  email text not null unique,
  telefone text,
  plano_ativo boolean not null default false,
  status text not null default 'inactive'
    check (status in ('inactive', 'active', 'past_due', 'canceled', 'unpaid')),
  plan_tier text not null default 'basico'
    check (plan_tier in ('basico', 'destaque')),
  preco_mensal numeric(10, 2) not null default 29.90,
  max_anuncios integer not null default 2,
  max_destaques integer not null default 0,
  current_period_end timestamptz,
  google_drive_config jsonb not null default '{}'::jsonb,
  fornecedor_plano_ativo boolean not null default false,
  fornecedor_status text not null default 'inactive',
  fornecedor_google_drive_config jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Atualiza colunas de tabelas já existentes (idempotente)
alter table public.anunciante_accounts
  add column if not exists plan_tier text not null default 'basico';
alter table public.anunciante_accounts
  add column if not exists max_anuncios integer not null default 2;
alter table public.anunciante_accounts
  add column if not exists max_destaques integer not null default 0;
alter table public.anunciante_accounts
  add column if not exists fornecedor_plano_ativo boolean not null default false;
alter table public.anunciante_accounts
  add column if not exists fornecedor_status text not null default 'inactive';
alter table public.anunciante_accounts
  add column if not exists fornecedor_google_drive_config jsonb not null default '{}'::jsonb;

alter table public.anunciante_accounts
  drop constraint if exists anunciante_accounts_plan_tier_check;
alter table public.anunciante_accounts
  add constraint anunciante_accounts_plan_tier_check
  check (plan_tier in ('basico', 'destaque'));

alter table public.anunciante_accounts
  drop constraint if exists anunciante_accounts_status_check;
alter table public.anunciante_accounts
  add constraint anunciante_accounts_status_check
  check (status in ('inactive', 'active', 'past_due', 'canceled', 'unpaid'));

-- 2. Protege campos de cobrança e cotas contra alteração direta pelo navegador
create or replace function public.protect_anunciante_billing_fields()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Apenas service_role / postgres (webhooks de pagamento) pode alterar cobrança/cotas
  if coalesce(current_setting('request.jwt.claim.role', true), '') in ('anon', 'authenticated') then
    if tg_op = 'INSERT' then
      new.plano_ativo := false;
      new.status := 'inactive';
      new.plan_tier := 'basico';
      new.preco_mensal := 29.90;
      new.max_anuncios := 2;
      new.max_destaques := 0;
      new.current_period_end := null;
      new.fornecedor_plano_ativo := false;
      new.fornecedor_status := 'inactive';
    elsif tg_op = 'UPDATE' then
      new.plano_ativo := old.plano_ativo;
      new.status := old.status;
      new.plan_tier := old.plan_tier;
      new.preco_mensal := old.preco_mensal;
      new.max_anuncios := old.max_anuncios;
      new.max_destaques := old.max_destaques;
      new.current_period_end := old.current_period_end;
      new.fornecedor_plano_ativo := old.fornecedor_plano_ativo;
      new.fornecedor_status := old.fornecedor_status;
    end if;
  end if;

  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_protect_anunciante_billing_fields on public.anunciante_accounts;
create trigger trg_protect_anunciante_billing_fields
  before insert or update on public.anunciante_accounts
  for each row execute function public.protect_anunciante_billing_fields();

-- 3. RLS estrita: cada anunciante vê/edita apenas a própria conta
alter table public.anunciante_accounts enable row level security;

drop policy if exists "anunciante_accounts_own_select" on public.anunciante_accounts;
create policy "anunciante_accounts_own_select" on public.anunciante_accounts
  for select to authenticated
  using (auth.uid() = id);

drop policy if exists "anunciante_accounts_own_insert" on public.anunciante_accounts;
create policy "anunciante_accounts_own_insert" on public.anunciante_accounts
  for insert to authenticated
  with check (auth.uid() = id);

drop policy if exists "anunciante_accounts_own_update" on public.anunciante_accounts;
create policy "anunciante_accounts_own_update" on public.anunciante_accounts
  for update to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- 4. RPC segura para criar/atualizar perfil e Google Drive do anunciante logado
create or replace function public.maisobra_upsert_anunciante_profile(
  p_nome text,
  p_empresa text default null,
  p_telefone text default null,
  p_google_drive_config jsonb default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_email text;
  v_row public.anunciante_accounts;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'Sessão Supabase Auth necessária.');
  end if;

  select email into v_email from auth.users where id = v_uid;
  if coalesce(btrim(v_email), '') = '' then
    return jsonb_build_object('ok', false, 'error', 'E-mail não localizado na conta autenticada.');
  end if;

  insert into public.anunciante_accounts (
    id, nome, empresa, email, telefone, google_drive_config
  )
  values (
    v_uid,
    coalesce(nullif(left(btrim(p_nome), 120), ''), split_part(v_email, '@', 1)),
    nullif(left(btrim(coalesce(p_empresa, '')), 160), ''),
    lower(btrim(v_email)),
    nullif(left(btrim(coalesce(p_telefone, '')), 40), ''),
    coalesce(p_google_drive_config, '{}'::jsonb)
  )
  on conflict (id) do update set
    nome = coalesce(nullif(left(btrim(p_nome), 120), ''), public.anunciante_accounts.nome),
    empresa = case when p_empresa is not null then nullif(left(btrim(p_empresa), 160), '') else public.anunciante_accounts.empresa end,
    telefone = case when p_telefone is not null then nullif(left(btrim(p_telefone), 40), '') else public.anunciante_accounts.telefone end,
    google_drive_config = case when p_google_drive_config is not null then p_google_drive_config else public.anunciante_accounts.google_drive_config end,
    updated_at = now()
  returning * into v_row;

  return jsonb_build_object(
    'ok', true,
    'account', jsonb_build_object(
      'id', v_row.id,
      'nome', v_row.nome,
      'empresa', v_row.empresa,
      'email', v_row.email,
      'telefone', v_row.telefone,
      'planoAtivo', v_row.plano_ativo,
      'status', v_row.status,
      'planTier', v_row.plan_tier,
      'precoMensal', v_row.preco_mensal,
      'maxAnuncios', v_row.max_anuncios,
      'maxDestaques', v_row.max_destaques,
      'currentPeriodEnd', v_row.current_period_end,
      'googleDriveConfig', v_row.google_drive_config,
      'criadoEm', v_row.created_at
    )
  );
end;
$$;

grant execute on function public.maisobra_upsert_anunciante_profile(text, text, text, jsonb) to authenticated;

-- 5. Políticas de classificados_globais: leitura pública; escrita pelo próprio assinante autenticado
do $$
begin
  if to_regclass('public.classificados_globais') is not null then
    alter table public.classificados_globais enable row level security;

    drop policy if exists "classificados_globais_read_all" on public.classificados_globais;
    create policy "classificados_globais_read_all"
      on public.classificados_globais
      for select to anon, authenticated
      using (true);

    drop policy if exists "classificados_globais_insert_subscriber" on public.classificados_globais;
    create policy "classificados_globais_insert_subscriber"
      on public.classificados_globais
      for insert to authenticated
      with check (
        auth.uid() = owner_id
        and public.can_publish_classificados(auth.uid())
      );

    drop policy if exists "classificados_globais_update_own" on public.classificados_globais;
    create policy "classificados_globais_update_own"
      on public.classificados_globais
      for update to authenticated
      using (auth.uid() = owner_id)
      with check (
        auth.uid() = owner_id
        and public.can_publish_classificados(auth.uid())
      );

    drop policy if exists "classificados_globais_delete_own" on public.classificados_globais;
    create policy "classificados_globais_delete_own"
      on public.classificados_globais
      for delete to authenticated
      using (auth.uid() = owner_id);
  end if;
end;
$$;

-- 6. (Opcional / Webhook server-side) Trigger de auto-criação da conta de anunciante
-- quando um usuário se cadastra com metadata role = 'anunciante' no Supabase Auth.
create or replace function public.handle_new_anunciante_signup()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if coalesce(new.raw_user_meta_data->>'portal', '') = 'anunciante' then
    insert into public.anunciante_accounts (
      id, nome, empresa, email, telefone
    )
    values (
      new.id,
      coalesce(nullif(left(btrim(new.raw_user_meta_data->>'nome'), 120), ''), split_part(new.email, '@', 1)),
      nullif(left(btrim(coalesce(new.raw_user_meta_data->>'empresa', '')), 160), ''),
      lower(btrim(new.email)),
      nullif(left(btrim(coalesce(new.raw_user_meta_data->>'telefone', '')), 40), '')
    )
    on conflict (id) do nothing;
  end if;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created_anunciante on auth.users;
create trigger on_auth_user_created_anunciante
  after insert on auth.users
  for each row execute function public.handle_new_anunciante_signup();

notify pgrst, 'reload schema';
