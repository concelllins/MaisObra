-- =============================================================================
-- MaisObra · Auditoria e Correções de Banco de Dados (Idempotente)
-- =============================================================================
-- Corrige:
-- 1. classificados_globais: garante videos_urls, categoria compra_contrato e
--    restringe publicação EXCLUSIVAMENTE a assinantes dos Classificados
--    (Portal do Anunciante), removendo publicação direta por Gestor/Visitante.
-- 2. classificados_avaliacoes: reforça proteção contra edição/exclusão por
--    terceiros via RPCs dedicadas + ativa Realtime global.
-- 3. maisobra_save_workspace: remove permissão legada que permitia ao
--    perfil Visitante sobrescrever classificados no workspace.
-- 4. maisobra_save_obra: corrige perda de dados de Requisições de Compra
--    (requisicoes) enviadas pelo Construtor e de faltasManuaisDiario quando
--    registrarDiario está habilitado.
-- =============================================================================

-- 1. Garante colunas e constraint atualizadas em classificados_globais
do $$
begin
  if to_regclass('public.classificados_globais') is not null then
    alter table public.classificados_globais
      add column if not exists videos_urls jsonb not null default '[]'::jsonb;
    alter table public.classificados_globais
      add column if not exists proposta_permuta text;
    alter table public.classificados_globais
      add column if not exists destaque boolean not null default false;
    alter table public.classificados_globais
      add column if not exists em_alta boolean not null default false;
    alter table public.classificados_globais
      drop constraint if exists classificados_globais_categoria_check;
    alter table public.classificados_globais
      add constraint classificados_globais_categoria_check
      check (categoria in ('terreno', 'casa_reforma', 'casa_construcao', 'servico', 'compra_contrato'));
  end if;
end;
$$;

-- 2. Restringe can_publish_classificados exclusivamente a assinantes dos Classificados
create or replace function public.can_publish_classificados(p_uid uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_ok boolean := false;
begin
  if p_uid is null then
    return false;
  end if;

  if to_regclass('public.anunciante_accounts') is not null then
    begin
      select exists (
        select 1
        from public.anunciante_accounts a
        where a.id = p_uid
          and a.plano_ativo = true
          and a.status = 'active'
          and (a.current_period_end is null or a.current_period_end >= now())
      ) into v_ok;
    exception when others then
      v_ok := false;
    end;
    if v_ok then
      return true;
    end if;
  end if;

  if to_regclass('public.visitante_premium_subscriptions') is not null then
    begin
      execute $q$
        select exists (
          select 1
          from public.visitante_premium_subscriptions v
          where v.owner_id = $1
            and v.status = 'active'
            and (v.current_period_end is null or v.current_period_end >= now())
        )
      $q$ into v_ok using p_uid;
    exception when others then
      v_ok := false;
    end;
    if v_ok then
      return true;
    end if;
  end if;

  return false;
end;
$$;

-- 3. Tabela de avaliações (1 a 5 estrelas) e comentários com escrita protegida por autor via RPC
create table if not exists public.classificados_avaliacoes (
  id text primary key,
  classificado_id text not null,
  autor_id text not null,
  autor_nome text not null,
  autor_perfil text not null default 'gestor',
  estrelas integer not null check (estrelas >= 1 and estrelas <= 5),
  comentario text not null default '',
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

create index if not exists idx_classificados_avaliacoes_classificado_id
  on public.classificados_avaliacoes (classificado_id);

create unique index if not exists idx_classificados_avaliacoes_unique_autor
  on public.classificados_avaliacoes (classificado_id, autor_id);

alter table public.classificados_avaliacoes enable row level security;

drop policy if exists "classificados_avaliacoes_select_all" on public.classificados_avaliacoes;
create policy "classificados_avaliacoes_select_all"
  on public.classificados_avaliacoes
  for select
  to anon, authenticated
  using (true);

-- Bloqueia UPDATE/DELETE irrestrito direto; mutações passam pelas RPCs com checagem de autor
drop policy if exists "classificados_avaliacoes_insert_auth" on public.classificados_avaliacoes;
drop policy if exists "classificados_avaliacoes_update_own" on public.classificados_avaliacoes;
drop policy if exists "classificados_avaliacoes_delete_own" on public.classificados_avaliacoes;

create policy "classificados_avaliacoes_no_direct_insert"
  on public.classificados_avaliacoes
  for insert
  to anon, authenticated
  with check (false);

create policy "classificados_avaliacoes_no_direct_update"
  on public.classificados_avaliacoes
  for update
  to anon, authenticated
  using (false)
  with check (false);

create policy "classificados_avaliacoes_no_direct_delete"
  on public.classificados_avaliacoes
  for delete
  to anon, authenticated
  using (false);

create or replace function public.maisobra_save_classificado_avaliacao(
  p_id text,
  p_classificado_id text,
  p_autor_id text,
  p_autor_nome text,
  p_autor_perfil text,
  p_estrelas integer,
  p_comentario text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_stars integer := least(5, greatest(1, coalesce(p_estrelas, 0)));
  v_classif_id text := btrim(coalesce(p_classificado_id, ''));
  v_autor_id text := btrim(coalesce(p_autor_id, ''));
  v_autor_nome text := left(btrim(coalesce(p_autor_nome, 'Usuário')), 120);
  v_perfil text := coalesce(nullif(btrim(p_autor_perfil), ''), 'gestor');
  v_comment text := left(btrim(coalesce(p_comentario, '')), 1000);
  v_id text := coalesce(nullif(btrim(p_id), ''), 'av_' || extract(epoch from now())::bigint::text);
begin
  if v_classif_id = '' or v_autor_id = '' then
    return jsonb_build_object('ok', false, 'error', 'Identificação do anúncio ou autor inválida.');
  end if;

  if v_perfil not in ('gestor', 'cliente', 'construtor', 'visitante', 'anunciante') then
    v_perfil := 'gestor';
  end if;

  insert into public.classificados_avaliacoes (
    id, classificado_id, autor_id, autor_nome, autor_perfil, estrelas, comentario, criado_em, atualizado_em
  )
  values (
    v_id, v_classif_id, v_autor_id, v_autor_nome, v_perfil, v_stars, v_comment, now(), now()
  )
  on conflict (classificado_id, autor_id) do update set
    autor_nome = excluded.autor_nome,
    autor_perfil = excluded.autor_perfil,
    estrelas = excluded.estrelas,
    comentario = excluded.comentario,
    atualizado_em = now();

  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.maisobra_delete_classificado_avaliacao(
  p_id text,
  p_autor_id text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_deleted integer := 0;
begin
  if btrim(coalesce(p_id, '')) = '' or btrim(coalesce(p_autor_id, '')) = '' then
    return jsonb_build_object('ok', false, 'error', 'Parâmetros inválidos.');
  end if;

  delete from public.classificados_avaliacoes
  where id = btrim(p_id)
    and autor_id = btrim(p_autor_id);
  get diagnostics v_deleted = row_count;

  if v_deleted = 0 then
    return jsonb_build_object('ok', false, 'error', 'Avaliação não encontrada ou não pertence a este autor.');
  end if;

  return jsonb_build_object('ok', true);
end;
$$;

grant execute on function public.maisobra_save_classificado_avaliacao(text, text, text, text, text, integer, text) to anon, authenticated;
grant execute on function public.maisobra_delete_classificado_avaliacao(text, text) to anon, authenticated;

-- 4. Remove permissão legada do Visitante em maisobra_save_workspace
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

  -- Somente o Gestor atualiza workspace_state; Visitante é exclusivo da própria obra
  -- e não altera classificados.
  if v_actor.role <> 'gestor' then
    v_can_forn := v_ws_found and public.safe_boolean(v_ws_perms->v_actor.role->>'gerenciarFornecedores', false);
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

-- 5. Corrige maisobra_save_obra para persistir requisicoes (Construtor/Compras) e faltasManuaisDiario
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

    -- Requisições de Compra: Construtor pode criar/editar/receber mesmo quando verCompras está desabilitado
    if (not v_partial or 'requisicoes' = any(p_changed_keys))
       and (v_actor.role = 'construtor' or public.safe_boolean(v_perms->>'verCompras', false))
       and jsonb_typeof(v_clean_obra->'requisicoes') = 'array' then
      v_merged := jsonb_set(v_merged, '{requisicoes}', v_clean_obra->'requisicoes', true);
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

    if (not v_partial or 'faltasManuaisDiario' = any(p_changed_keys))
       and (public.safe_boolean(v_perms->>'registrarDiario', false) or public.safe_boolean(v_perms->>'gerenciarEquipe', false))
       and jsonb_typeof(v_clean_obra->'faltasManuaisDiario') = 'array' then
      v_merged := jsonb_set(v_merged, '{faltasManuaisDiario}', v_clean_obra->'faltasManuaisDiario', true);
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

-- 6. Ativa Realtime para classificados_globais e classificados_avaliacoes (idempotente)
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if to_regclass('public.classificados_globais') is not null
       and not exists (
         select 1
         from pg_publication_tables
         where pubname = 'supabase_realtime'
           and schemaname = 'public'
           and tablename = 'classificados_globais'
       ) then
      alter publication supabase_realtime add table public.classificados_globais;
    end if;

    if to_regclass('public.classificados_avaliacoes') is not null
       and not exists (
         select 1
         from pg_publication_tables
         where pubname = 'supabase_realtime'
           and schemaname = 'public'
           and tablename = 'classificados_avaliacoes'
       ) then
      alter publication supabase_realtime add table public.classificados_avaliacoes;
    end if;
  end if;
end;
$$;

notify pgrst, 'reload schema';
