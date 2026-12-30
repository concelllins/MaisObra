-- ============================================================================
-- MaisObra — CORREÇÃO COMPLETA: Login de Construtor, Cliente e Visitante
-- ============================================================================
-- O que este script corrige definitivamente no Supabase:
--   1. Garante extensão pgcrypto e colunas `cpf_cnpj_digits`, `workspace_id` e
--      `owner_id` em `public.obra_portal_acessos`.
--   2. Corrige `sync_child_tenant_partition()` para extrair CPF/CNPJ de
--      `projectAccounts.cpfCnpj`, `profile.cpf`, `projectProfiles.cpf` ou `username`.
--   3. Cria trigger dedicada `trg_obras_sync_portal_acessos` (executada APÓS
--      `trg_obras_sync_normalized`) para sempre criar/atualizar credenciais e
--      re-gerar `password_hash` quando a senha mudar ou estiver dessincronizada.
--   4. Atualiza `enforce_team_role_limits()` para deduplicar por CPF/CNPJ
--      (evitando bloqueio falso ao atualizar ou compartilhar construtor entre obras).
--   5. Faz backfill COMPLETO (INSERT + UPDATE) de TODAS as obras existentes em
--      `public.obra_portal_acessos`, corrigindo CPF/CNPJ e hashes desatualizados.
--   6. Atualiza `maisobra_resolve_actor()` para manter sessões válidas tanto de
--      `obra_portal_acessos` quanto de membros extras em `workspace_state.team_members`.
--   7. Atualiza `maisobra_portal_login()` para validar:
--        - `obra_portal_acessos` (com auto-reparo se `password_hash` estava desatualizado)
--        - `public.obras.data->'projectAccounts'` diretamente (mesmo sem linha em `obra_portal_acessos`)
--        - `public.workspace_state.team_members` (usuários extras cadastrados em Equipe)
--   8. Exibe um diagnóstico final (sem expor senhas/hashes) para conferência imediata.
--
-- Script 100% idempotente. Cole tudo e execute no SQL Editor do Supabase.
-- ============================================================================

create extension if not exists pgcrypto with schema extensions;

-- 1. Garante colunas e índices necessários em `obra_portal_acessos`
alter table public.obra_portal_acessos
  add column if not exists cpf_cnpj_digits text,
  add column if not exists workspace_id text,
  add column if not exists owner_id uuid references auth.users(id) on delete set null;

create index if not exists idx_obra_portal_acessos_obra_doc
  on public.obra_portal_acessos (obra_id, cpf_cnpj_digits, role);

-- 2. Trigger de partição corrigida (extrai CPF/CNPJ de todas as fontes)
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
    if old.workspace_id is not null and new.workspace_id is distinct from old.workspace_id then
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

-- 3. Trigger dedicada para sincronizar `obra_portal_acessos` a partir de `public.obras`
--    (Nome começa com `trg_obras_sync_p...` para rodar APÓS `trg_obras_sync_normalized`)
create or replace function public.sync_obra_portal_acessos_from_obra()
returns trigger
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_role text;
  v_acc jsonb;
  v_prof jsonb;
  v_data jsonb;
  v_doc_digits text;
  v_username text;
  v_raw_pass text;
  v_existing_hash text;
  v_pass_hash text;
begin
  v_data := public.safe_jsonb_object(new.data);
  if jsonb_typeof(v_data->'projectAccounts') <> 'object' then
    return new;
  end if;

  if TG_OP = 'UPDATE'
     and (v_data->'projectAccounts' is not distinct from public.safe_jsonb_object(old.data)->'projectAccounts')
     and (v_data->'projectProfiles' is not distinct from public.safe_jsonb_object(old.data)->'projectProfiles')
     and (new.workspace_id is not distinct from old.workspace_id)
     and (new.owner_id is not distinct from old.owner_id) then
    return new;
  end if;

  foreach v_role in array array['construtor', 'cliente', 'visitante'] loop
    v_acc := v_data->'projectAccounts'->v_role;
    if v_acc is null or jsonb_typeof(v_acc) <> 'object' then
      continue;
    end if;

    v_prof := public.safe_jsonb_object(v_data->'projectProfiles'->v_role);
    v_doc_digits := nullif(
      coalesce(
        nullif(regexp_replace(coalesce(v_acc->>'cpfCnpj', ''), '\D', '', 'g'), ''),
        nullif(regexp_replace(coalesce(v_prof->>'cpf', ''), '\D', '', 'g'), ''),
        nullif(regexp_replace(coalesce(v_acc->>'username', ''), '\D', '', 'g'), '')
      ),
      ''
    );
    v_username := coalesce(v_doc_digits, nullif(btrim(coalesce(v_acc->>'username', '')), ''), v_role);
    v_raw_pass := nullif(btrim(coalesce(v_acc->>'password', '')), '');

    select a.password_hash
    into v_existing_hash
    from public.obra_portal_acessos a
    where a.obra_id = new.id and a.role = v_role;

    if v_raw_pass is not null then
      if v_existing_hash is null
         or left(v_existing_hash, 4) not in ('$2a$', '$2b$', '$2y$')
         or crypt(v_raw_pass, v_existing_hash) <> v_existing_hash then
        v_pass_hash := crypt(v_raw_pass, gen_salt('bf'));
      else
        v_pass_hash := v_existing_hash;
      end if;
    else
      v_pass_hash := v_existing_hash;
    end if;

    insert into public.obra_portal_acessos (
      obra_id, workspace_id, owner_id, role, username, cpf_cnpj_digits,
      password_hash, ativo, expira_em, observacoes, profile, updated_at
    )
    values (
      new.id,
      new.workspace_id,
      new.owner_id,
      v_role,
      v_username,
      v_doc_digits,
      v_pass_hash,
      public.safe_boolean(v_acc->>'ativo', v_role <> 'visitante'),
      public.safe_date(v_acc->>'expiraEm'),
      coalesce(v_acc->>'observacoes', ''),
      v_prof,
      now()
    )
    on conflict (obra_id, role) do update set
      workspace_id = excluded.workspace_id,
      owner_id = coalesce(excluded.owner_id, public.obra_portal_acessos.owner_id),
      username = excluded.username,
      cpf_cnpj_digits = coalesce(excluded.cpf_cnpj_digits, public.obra_portal_acessos.cpf_cnpj_digits),
      password_hash = coalesce(excluded.password_hash, public.obra_portal_acessos.password_hash),
      ativo = excluded.ativo,
      expira_em = excluded.expira_em,
      observacoes = excluded.observacoes,
      profile = excluded.profile,
      updated_at = now();
  end loop;

  return new;
end;
$$;

drop trigger if exists trg_obras_sync_portal_acessos on public.obras;
create trigger trg_obras_sync_portal_acessos
  after insert or update on public.obras
  for each row execute function public.sync_obra_portal_acessos_from_obra();

-- 4. Deduplica cotas de equipe por CPF/CNPJ (caso a tabela `workspace_team_members` exista)
do $$
begin
  if exists (
    select 1 from information_schema.tables
    where table_schema = 'public' and table_name = 'workspace_team_members'
  ) then
    execute $fn$
      create or replace function public.enforce_team_role_limits()
      returns trigger
      language plpgsql
      security definer
      set search_path = public
      as $body$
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
          v_ident := coalesce(
            nullif(regexp_replace(coalesce(new.email_or_username, ''), '\D', '', 'g'), ''),
            lower(btrim(coalesce(new.email_or_username, new.id)))
          );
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
          v_ident := coalesce(
            nullif(btrim(coalesce(new.cpf_cnpj_digits, '')), ''),
            nullif(regexp_replace(coalesce(new.username, ''), '\D', '', 'g'), ''),
            lower(btrim(coalesce(new.username, new.obra_id || ':' || new.role)))
          );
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
            select coalesce(
              nullif(regexp_replace(coalesce(m.email_or_username, ''), '\D', '', 'g'), ''),
              lower(btrim(m.email_or_username))
            ) as ident
            from public.workspace_team_members m
            where m.workspace_id = v_ws_id and m.role = v_role and m.ativo = true
              and (TG_TABLE_NAME <> 'workspace_team_members' or m.id <> new.id)
            union
            select coalesce(
              nullif(btrim(coalesce(a.cpf_cnpj_digits, '')), ''),
              nullif(regexp_replace(coalesce(a.username, ''), '\D', '', 'g'), ''),
              lower(btrim(a.username))
            ) as ident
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
      $body$;
    $fn$;
  end if;
end $$;

-- 5. Backfill COMPLETO (INSERT + UPDATE) de todas as obras já cadastradas
do $$
declare
  v_obra record;
  v_role text;
  v_data jsonb;
  v_acc jsonb;
  v_prof jsonb;
  v_doc_digits text;
  v_username text;
  v_raw_pass text;
  v_existing_hash text;
  v_pass_hash text;
begin
  for v_obra in select id, workspace_id, owner_id, data from public.obras loop
    v_data := public.safe_jsonb_object(v_obra.data);
    foreach v_role in array array['construtor', 'cliente', 'visitante'] loop
      v_acc := public.safe_jsonb_object(v_data->'projectAccounts'->v_role);
      v_prof := public.safe_jsonb_object(v_data->'projectProfiles'->v_role);
      v_doc_digits := nullif(
        coalesce(
          nullif(regexp_replace(coalesce(v_acc->>'cpfCnpj', ''), '\D', '', 'g'), ''),
          nullif(regexp_replace(coalesce(v_prof->>'cpf', ''), '\D', '', 'g'), ''),
          nullif(regexp_replace(coalesce(v_acc->>'username', ''), '\D', '', 'g'), '')
        ),
        ''
      );
      v_username := coalesce(v_doc_digits, nullif(btrim(coalesce(v_acc->>'username', '')), ''), v_role);
      v_raw_pass := nullif(btrim(coalesce(v_acc->>'password', '')), '');

      select a.password_hash
      into v_existing_hash
      from public.obra_portal_acessos a
      where a.obra_id = v_obra.id and a.role = v_role;

      if v_raw_pass is not null then
        if v_existing_hash is null
           or left(v_existing_hash, 4) not in ('$2a$', '$2b$', '$2y$')
           or crypt(v_raw_pass, v_existing_hash) <> v_existing_hash then
          v_pass_hash := crypt(v_raw_pass, gen_salt('bf'));
        else
          v_pass_hash := v_existing_hash;
        end if;
      else
        v_pass_hash := v_existing_hash;
      end if;

      begin
        insert into public.obra_portal_acessos (
          obra_id, workspace_id, owner_id, role, username, cpf_cnpj_digits,
          password_hash, ativo, expira_em, observacoes, profile, updated_at
        )
        values (
          v_obra.id,
          v_obra.workspace_id,
          v_obra.owner_id,
          v_role,
          v_username,
          v_doc_digits,
          v_pass_hash,
          public.safe_boolean(v_acc->>'ativo', v_role <> 'visitante'),
          public.safe_date(v_acc->>'expiraEm'),
          coalesce(v_acc->>'observacoes', ''),
          v_prof,
          now()
        )
        on conflict (obra_id, role) do update set
          workspace_id = excluded.workspace_id,
          owner_id = coalesce(excluded.owner_id, public.obra_portal_acessos.owner_id),
          username = excluded.username,
          cpf_cnpj_digits = coalesce(excluded.cpf_cnpj_digits, public.obra_portal_acessos.cpf_cnpj_digits),
          password_hash = coalesce(excluded.password_hash, public.obra_portal_acessos.password_hash),
          ativo = case when v_data->'projectAccounts' ? v_role then excluded.ativo else public.obra_portal_acessos.ativo end,
          expira_em = case when v_data->'projectAccounts' ? v_role then excluded.expira_em else public.obra_portal_acessos.expira_em end,
          observacoes = case when v_data->'projectAccounts' ? v_role then excluded.observacoes else public.obra_portal_acessos.observacoes end,
          profile = case when v_data->'projectProfiles' ? v_role then excluded.profile else public.obra_portal_acessos.profile end,
          updated_at = now();
      exception when others then
        raise notice 'Aviso backfill obra % role %: %', v_obra.id, v_role, sqlerrm;
      end;
    end loop;
  end loop;
end $$;

-- 6. Atualiza `maisobra_resolve_actor` para suportar também sessões de `team_members`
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

        -- Fallback para membros extras ativos em `workspace_state.team_members`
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

-- 7. RPC `maisobra_portal_login` completa e resiliente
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
  v_obra record;
  v_acc jsonb;
  v_prof jsonb;
  v_acesso record;
  v_has_acesso boolean := false;
  v_doc_match boolean := false;
  v_raw_pass text;
  v_pass_ok boolean := false;
  v_ativo boolean;
  v_expira date;
  v_sess_user text;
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
  v_obra_exists boolean := false;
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
         and left(v_ws.gestor_password_hash, 4) in ('$2a$', '$2b$', '$2y$')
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

  if length(v_obra_code) = 5 then
    select exists (
      select 1 from public.obras o
      where regexp_replace(coalesce(nullif(btrim(o.codigo_obra), ''), o.data->>'codigoObra', ''), '\D', '', 'g') = v_obra_code
    ) into v_obra_exists;

    if not v_obra_exists and p_expected_role in ('construtor', 'cliente', 'visitante') then
      return jsonb_build_object(
        'ok', false,
        'error', 'Código da obra não encontrado. Confira os 5 dígitos exibidos em Configurações → Acesso da Obra.'
      );
    end if;

    -- 2a. Valida contra `obras` + `obra_portal_acessos` (e `obras.data->'projectAccounts'` diretamente como fallback)
    foreach v_r in array v_roles loop
      for v_obra in
        select o.id, o.workspace_id, o.owner_id, public.safe_jsonb_object(o.data) as data
        from public.obras o
        where regexp_replace(coalesce(nullif(btrim(o.codigo_obra), ''), o.data->>'codigoObra', ''), '\D', '', 'g') = v_obra_code
        order by o.created_at asc
      loop
        v_acc := public.safe_jsonb_object(v_obra.data->'projectAccounts'->v_r);
        v_prof := public.safe_jsonb_object(v_obra.data->'projectProfiles'->v_r);
        v_raw_pass := nullif(btrim(coalesce(v_acc->>'password', '')), '');

        select a.*
        into v_acesso
        from public.obra_portal_acessos a
        where a.obra_id = v_obra.id and a.role = v_r
        limit 1;
        v_has_acesso := found;

        v_doc_match := (
          (v_has_acesso and lower(btrim(coalesce(v_acesso.username, ''))) = v_ident)
          or (lower(btrim(coalesce(v_acc->>'username', ''))) = v_ident)
          or (
            length(v_ident_digits) >= 11
            and (
              (v_has_acesso and v_acesso.cpf_cnpj_digits = v_ident_digits)
              or (v_has_acesso and regexp_replace(coalesce(v_acesso.username, ''), '\D', '', 'g') = v_ident_digits)
              or (v_has_acesso and regexp_replace(coalesce(v_acesso.profile->>'cpf', ''), '\D', '', 'g') = v_ident_digits)
              or regexp_replace(coalesce(v_acc->>'cpfCnpj', ''), '\D', '', 'g') = v_ident_digits
              or regexp_replace(coalesce(v_acc->>'username', ''), '\D', '', 'g') = v_ident_digits
              or regexp_replace(coalesce(v_prof->>'cpf', ''), '\D', '', 'g') = v_ident_digits
            )
          )
        );

        if not v_doc_match then
          continue;
        end if;

        v_pass_ok := false;
        if v_has_acesso
           and v_acesso.password_hash is not null
           and left(v_acesso.password_hash, 4) in ('$2a$', '$2b$', '$2y$') then
          if crypt(v_pass, v_acesso.password_hash) = v_acesso.password_hash
             or (v_pass_trimmed <> v_pass and crypt(v_pass_trimmed, v_acesso.password_hash) = v_acesso.password_hash) then
            v_pass_ok := true;
          end if;
        end if;

        if not v_pass_ok and v_raw_pass is not null then
          if v_raw_pass = v_pass or v_raw_pass = v_pass_trimmed then
            v_pass_ok := true;
            -- Auto-repara `obra_portal_acessos` se o hash estava ausente ou desatualizado
            begin
              insert into public.obra_portal_acessos (
                obra_id, workspace_id, owner_id, role, username, cpf_cnpj_digits,
                password_hash, ativo, expira_em, observacoes, profile, updated_at
              )
              values (
                v_obra.id,
                v_obra.workspace_id,
                v_obra.owner_id,
                v_r,
                coalesce(nullif(v_ident_digits, ''), nullif(btrim(coalesce(v_acc->>'username', '')), ''), v_r),
                nullif(v_ident_digits, ''),
                crypt(v_raw_pass, gen_salt('bf')),
                public.safe_boolean(v_acc->>'ativo', v_r <> 'visitante'),
                public.safe_date(v_acc->>'expiraEm'),
                coalesce(v_acc->>'observacoes', ''),
                v_prof,
                now()
              )
              on conflict (obra_id, role) do update set
                workspace_id = excluded.workspace_id,
                username = excluded.username,
                cpf_cnpj_digits = coalesce(excluded.cpf_cnpj_digits, public.obra_portal_acessos.cpf_cnpj_digits),
                password_hash = excluded.password_hash,
                ativo = excluded.ativo,
                expira_em = excluded.expira_em,
                observacoes = excluded.observacoes,
                profile = excluded.profile,
                updated_at = now();
            exception when others then
              null;
            end;
          end if;
        end if;

        if v_pass_ok then
          if p_expected_role is not null and p_expected_role <> '' and p_expected_role <> v_r then
            v_mismatched_role := v_r;
            continue;
          end if;

          v_ativo := case
            when v_obra.data->'projectAccounts' ? v_r then public.safe_boolean(v_acc->>'ativo', coalesce(case when v_has_acesso then v_acesso.ativo else null end, v_r <> 'visitante'))
            when v_has_acesso then coalesce(v_acesso.ativo, true)
            else false
          end;
          v_expira := case
            when v_has_acesso then coalesce(v_acesso.expira_em, public.safe_date(v_acc->>'expiraEm'))
            else public.safe_date(v_acc->>'expiraEm')
          end;

          if not v_ativo then
            return jsonb_build_object(
              'ok', false,
              'error', case
                when v_r = 'visitante' then 'O portal de visitante desta obra não está habilitado pelo gestor.'
                else 'Este acesso está desativado pelo gestor da obra.'
              end
            );
          end if;

          if v_expira is not null and v_expira < current_date then
            return jsonb_build_object('ok', false, 'error', 'O acesso temporário expirou. Solicite renovação ao gestor.');
          end if;

          v_sess_user := coalesce(
            nullif(v_ident_digits, ''),
            case when v_has_acesso then nullif(btrim(v_acesso.username), '') else null end,
            v_r
          );

          v_token := encode(gen_random_bytes(32), 'hex');
          v_token_hash := encode(digest(v_token, 'sha256'), 'hex');
          insert into public.portal_sessions (token_hash, workspace_id, role, obra_id, username, expires_at)
          values (v_token_hash, v_obra.workspace_id, v_r, v_obra.id, v_sess_user, now() + interval '24 hours');

          return jsonb_build_object(
            'ok', true,
            'role', v_r,
            'workspace_id', v_obra.workspace_id,
            'project_id', v_obra.id,
            'session_token', v_token,
            'snapshot', public.maisobra_build_snapshot(v_r, v_obra.id, v_obra.workspace_id)
          );
        end if;
      end loop;
    end loop;

    -- 2b. Membros extras cadastrados pelo Gestor em `workspace_state.team_members`
    for v_member in
      select
        o.id as obra_id,
        o.workspace_id as obra_ws_id,
        m.elem as member_data
      from public.obras o
      join public.workspace_state ws on ws.workspace_id = o.workspace_id
      cross join lateral jsonb_array_elements(public.safe_jsonb_array(ws.team_members)) as m(elem)
      where regexp_replace(coalesce(nullif(btrim(o.codigo_obra), ''), o.data->>'codigoObra', ''), '\D', '', 'g') = v_obra_code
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

grant execute on function public.maisobra_portal_login(text, text, text, text) to anon, authenticated;
grant execute on function public.maisobra_resolve_actor(text) to anon, authenticated;

notify pgrst, 'reload schema';

-- 8. Diagnóstico seguro (NÃO expõe senhas ou hashes)
select
  o.codigo_obra,
  o.nome as obra_nome,
  coalesce(a.role, 'construtor') as role,
  a.username,
  a.cpf_cnpj_digits,
  a.ativo as tabela_ativo,
  (a.password_hash is not null) as tem_hash,
  (public.safe_jsonb_object(o.data)->'projectAccounts'->'construtor'->>'cpfCnpj') as json_cpf_cnpj,
  (public.safe_jsonb_object(o.data)->'projectAccounts'->'construtor'->>'ativo') as json_ativo,
  (coalesce(btrim(public.safe_jsonb_object(o.data)->'projectAccounts'->'construtor'->>'password'), '') <> '') as json_tem_senha
from public.obras o
left join public.obra_portal_acessos a
  on a.obra_id = o.id and a.role = 'construtor'
order by o.created_at desc;
