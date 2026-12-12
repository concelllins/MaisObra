import type { User } from '@supabase/supabase-js';
import schemaSql from '../../supabase/schema.sql?raw';
import {
  configuredSupabaseAnonKey,
  configuredSupabaseUrl,
  isSupabaseConfigured,
  supabase,
} from './supabase';
import {
  AppSettings,
  AuthAccount,
  ClassificadoItem,
  Fornecedor,
  ObraProject,
  RolePermissions,
  UserProfile,
  UserRole,
} from '../types';

export const SUPABASE_SCHEMA_SQL = schemaSql;

export type SupabaseSchemaVersion = 'v2_multiuser' | 'v1_legacy' | 'missing';

export interface SupabaseHealthResult {
  configured: boolean;
  url: string;
  authReachable: boolean;
  tablesReady: boolean;
  multiUserReady: boolean;
  schemaVersion: SupabaseSchemaVersion;
  workspaceInitialized: boolean;
  hasGestorPassword: boolean;
  obrasCount: number;
  syncVersion?: number;
  missingTables: string[];
  error?: string;
}

export interface SupabaseSyncResult {
  ok: boolean;
  missingTables?: boolean;
  syncVersion?: number;
  error?: string;
}

export interface RemoteWorkspaceSnapshot {
  projects: ObraProject[];
  activeProjectId: string | null;
  permissions: Partial<RolePermissions> | null;
  fornecedores: Fornecedor[];
  classificados?: ClassificadoItem[];
  readAlertIds: string[];
  gestorProfile: Partial<UserProfile> | null;
  gestorAccount: Partial<AuthAccount> | null;
  appSettings: Partial<AppSettings> | null;
  syncVersion?: number;
}

export interface PortalAuthResult {
  ok: boolean;
  role?: UserRole;
  projectId?: string | null;
  sessionToken?: string;
  snapshot?: RemoteWorkspaceSnapshot;
  error?: string;
}

function buildObraPayload(
  obra: ObraProject,
  changedKeys?: string[],
  allowPartialPayload = false
): Record<string, unknown> {
  if (!allowPartialPayload || !changedKeys || changedKeys.length === 0 || changedKeys.includes('__all__')) {
    return obra as unknown as Record<string, unknown>;
  }
  const payload: Record<string, unknown> = {
    id: obra.id,
    nome: obra.nome,
  };
  const source = obra as unknown as Record<string, unknown>;
  for (const key of changedKeys) {
    if (key === 'id' || key === 'nome') continue;
    payload[key] = source[key] === undefined ? null : source[key];
  }
  return payload;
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

function isMissingRpcError(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  return (
    error.code === 'PGRST202' ||
    error.code === '42883' ||
    /could not find the function/i.test(error.message || '') ||
    /does not exist/i.test(error.message || '')
  );
}

function isRlsProtectedError(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  return error.code === '42501' || /permission denied/i.test(error.message || '');
}

function normalizeSnapshot(raw: unknown): RemoteWorkspaceSnapshot | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const obj = raw as Record<string, unknown>;
  return {
    projects: Array.isArray(obj.projects) ? (obj.projects as ObraProject[]) : [],
    activeProjectId: typeof obj.activeProjectId === 'string' ? obj.activeProjectId : null,
    permissions:
      obj.permissions && typeof obj.permissions === 'object'
        ? (obj.permissions as Partial<RolePermissions>)
        : null,
    fornecedores: Array.isArray(obj.fornecedores) ? (obj.fornecedores as Fornecedor[]) : [],
    classificados: Array.isArray(obj.classificados) ? (obj.classificados as ClassificadoItem[]) : [],
    readAlertIds: Array.isArray(obj.readAlertIds) ? (obj.readAlertIds as string[]) : [],
    gestorProfile:
      obj.gestorProfile && typeof obj.gestorProfile === 'object'
        ? (obj.gestorProfile as Partial<UserProfile>)
        : null,
    gestorAccount:
      obj.gestorAccount && typeof obj.gestorAccount === 'object'
        ? (obj.gestorAccount as Partial<AuthAccount>)
        : null,
    appSettings:
      obj.appSettings && typeof obj.appSettings === 'object'
        ? (obj.appSettings as Partial<AppSettings>)
        : null,
    syncVersion: typeof obj.syncVersion === 'number' ? obj.syncVersion : undefined,
  };
}

export async function checkSupabaseHealth(): Promise<SupabaseHealthResult> {
  if (!isSupabaseConfigured || !supabase) {
    return {
      configured: false,
      url: configuredSupabaseUrl,
      authReachable: false,
      tablesReady: false,
      multiUserReady: false,
      schemaVersion: 'missing',
      workspaceInitialized: false,
      hasGestorPassword: false,
      obrasCount: 0,
      missingTables: ['workspace_state', 'obras'],
      error: 'Variáveis VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY não configuradas.',
    };
  }

  try {
    const [sessionRes, rpcRes] = await Promise.all([
      supabase.auth.getSession(),
      supabase.rpc('maisobra_health_check'),
    ]);

    if (!rpcRes.error && rpcRes.data && typeof rpcRes.data === 'object') {
      const info = rpcRes.data as {
        ok?: boolean;
        schema_version?: string;
        workspace_initialized?: boolean;
        has_gestor_password?: boolean;
        obras_count?: number;
        sync_version?: number;
      };
      return {
        configured: true,
        url: configuredSupabaseUrl,
        authReachable: !sessionRes.error,
        tablesReady: true,
        multiUserReady: true,
        schemaVersion: 'v2_multiuser',
        workspaceInitialized: Boolean(info.workspace_initialized),
        hasGestorPassword: Boolean(info.has_gestor_password),
        obrasCount: Number(info.obras_count) || 0,
        syncVersion: typeof info.sync_version === 'number' ? info.sync_version : undefined,
        missingTables: [],
      };
    }

    // Fallback check for v1 legacy tables
    const [wsRes, obrasRes] = await Promise.all([
      supabase.from('workspace_state').select('owner_id', { head: true, count: 'exact' }),
      supabase.from('obras').select('id', { head: true, count: 'exact' }),
    ]);

    const missingTables: string[] = [];
    if (isMissingTableError(wsRes.error)) missingTables.push('workspace_state');
    if (isMissingTableError(obrasRes.error)) missingTables.push('obras');

    const schemaVersion: SupabaseSchemaVersion =
      missingTables.length === 0 ? 'v1_legacy' : 'missing';

    const otherError =
      (!isMissingTableError(wsRes.error) && !isRlsProtectedError(wsRes.error) && wsRes.error?.message) ||
      (!isMissingTableError(obrasRes.error) && !isRlsProtectedError(obrasRes.error) && obrasRes.error?.message) ||
      (!isMissingRpcError(rpcRes.error) && rpcRes.error?.message) ||
      sessionRes.error?.message;

    return {
      configured: true,
      url: configuredSupabaseUrl,
      authReachable: !sessionRes.error,
      tablesReady: missingTables.length === 0,
      multiUserReady: false,
      schemaVersion,
      workspaceInitialized: false,
      hasGestorPassword: false,
      obrasCount: 0,
      missingTables,
      error:
        missingTables.length > 0
          ? `Tabelas pendentes no Supabase: ${missingTables.join(', ')}. Execute o SQL no Supabase SQL Editor.`
          : schemaVersion === 'v1_legacy'
            ? 'Banco em versão anterior. Execute o novo Script SQL completo para ativar sincronização multi-usuário em tempo real.'
            : otherError || undefined,
    };
  } catch (err) {
    return {
      configured: true,
      url: configuredSupabaseUrl,
      authReachable: false,
      tablesReady: false,
      multiUserReady: false,
      schemaVersion: 'missing',
      workspaceInitialized: false,
      hasGestorPassword: false,
      obrasCount: 0,
      missingTables: [],
      error: err instanceof Error ? err.message : 'Erro ao conectar ao Supabase.',
    };
  }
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

// ============================================================================
// Multi-User & Portal Synchronized RPCs (v2_multiuser)
// ============================================================================

export async function claimInitialWorkspaceInSupabase(
  username: string,
  password: string,
  initialObras: ObraProject[],
  workspacePatch: {
    activeProjectId?: string;
    permissions: RolePermissions;
    fornecedores: Fornecedor[];
    classificados?: ClassificadoItem[];
    readAlertIds: string[];
    gestorProfile: UserProfile;
    appSettings: AppSettings;
  }
): Promise<PortalAuthResult> {
  if (!isSupabaseConfigured || !supabase) {
    return { ok: false, error: 'Supabase não configurado.' };
  }
  const { data, error } = await supabase.rpc('maisobra_claim_initial_workspace', {
    p_username: username,
    p_password: password,
    p_initial_obra: initialObras[0] ?? null,
    p_workspace_patch: workspacePatch,
    p_initial_obras: initialObras,
  });

  if (error) {
    return { ok: false, error: error.message };
  }
  const res = (data ?? {}) as Record<string, unknown>;
  if (!res.ok) {
    return { ok: false, error: (res.error as string) || 'Não foi possível inicializar o workspace.' };
  }
  return {
    ok: true,
    role: (res.role as UserRole) || 'gestor',
    projectId: null,
    sessionToken: typeof res.session_token === 'string' ? res.session_token : undefined,
    snapshot: normalizeSnapshot(res.snapshot),
  };
}

export async function portalLoginInSupabase(
  identifier: string,
  password: string,
  expectedRole?: UserRole
): Promise<PortalAuthResult> {
  if (!isSupabaseConfigured || !supabase) {
    return { ok: false, error: 'Supabase não configurado.' };
  }
  const { data, error } = await supabase.rpc('maisobra_portal_login', {
    p_identifier: identifier,
    p_password: password,
    p_expected_role: expectedRole ?? null,
  });

  if (error) {
    return { ok: false, error: error.message };
  }
  const res = (data ?? {}) as Record<string, unknown>;
  if (!res.ok) {
    return { ok: false, error: (res.error as string) || 'Usuário ou senha inválidos.' };
  }
  return {
    ok: true,
    role: res.role as UserRole,
    projectId: typeof res.project_id === 'string' ? res.project_id : null,
    sessionToken: typeof res.session_token === 'string' ? res.session_token : undefined,
    snapshot: normalizeSnapshot(res.snapshot),
  };
}

export async function portalLogoutInSupabase(sessionToken: string | null): Promise<void> {
  if (!isSupabaseConfigured || !supabase || !sessionToken) return;
  await supabase.rpc('maisobra_portal_logout', { p_session_token: sessionToken });
}

export async function fetchPortalSnapshotFromSupabase(
  sessionToken: string | null
): Promise<PortalAuthResult> {
  if (!isSupabaseConfigured || !supabase) {
    return { ok: false, error: 'Supabase não configurado.' };
  }
  const { data, error } = await supabase.rpc('maisobra_fetch_portal_snapshot', {
    p_session_token: sessionToken ?? null,
  });
  if (error) {
    return { ok: false, error: error.message };
  }
  const res = (data ?? {}) as Record<string, unknown>;
  if (!res.ok) {
    return { ok: false, error: (res.error as string) || 'Sessão inválida.' };
  }
  return {
    ok: true,
    role: res.role as UserRole,
    projectId: typeof res.project_id === 'string' ? res.project_id : null,
    snapshot: normalizeSnapshot(res.snapshot),
  };
}

export async function linkAuthOwnerInSupabase(
  sessionToken: string | null
): Promise<{ ok: boolean; error?: string }> {
  if (!isSupabaseConfigured || !supabase) return { ok: false, error: 'Supabase não configurado.' };
  const { data, error } = await supabase.rpc('maisobra_link_auth_owner', {
    p_session_token: sessionToken ?? null,
  });
  if (error) return { ok: false, error: error.message };
  const res = (data ?? {}) as Record<string, unknown>;
  return { ok: Boolean(res.ok), error: res.error as string | undefined };
}

export async function saveWorkspaceToSupabase(
  sessionToken: string | null,
  payload: {
    activeProjectId?: string;
    permissions?: RolePermissions;
    fornecedores?: Fornecedor[];
    classificados?: ClassificadoItem[];
    readAlertIds?: string[];
    gestorProfile?: UserProfile;
    gestorAccount?: AuthAccount;
    appSettings?: AppSettings;
  }
): Promise<SupabaseSyncResult> {
  if (!isSupabaseConfigured || !supabase) {
    return { ok: false, error: 'Supabase não configurado.' };
  }
  const { data, error } = await supabase.rpc('maisobra_save_workspace', {
    p_session_token: sessionToken ?? null,
    p_payload: payload,
  });
  if (error) {
    return { ok: false, missingTables: isMissingRpcError(error), error: error.message };
  }
  const res = (data ?? {}) as Record<string, unknown>;
  if (!res.ok) {
    return { ok: false, error: (res.error as string) || 'Erro ao salvar workspace.' };
  }
  return {
    ok: true,
    syncVersion: typeof res.sync_version === 'number' ? res.sync_version : undefined,
  };
}

export async function saveObraToSupabase(
  sessionToken: string | null,
  obra: ObraProject,
  changedKeys?: string[],
  allowPartialPayload = false
): Promise<SupabaseSyncResult> {
  if (!isSupabaseConfigured || !supabase) {
    return { ok: false, error: 'Supabase não configurado.' };
  }
  const usePartial =
    allowPartialPayload &&
    Boolean(changedKeys && changedKeys.length > 0 && !changedKeys.includes('__all__'));
  const obraPayload = buildObraPayload(obra, changedKeys, usePartial);
  const { data, error } = await supabase.rpc('maisobra_save_obra', {
    p_session_token: sessionToken ?? null,
    p_obra: obraPayload,
    p_changed_keys: usePartial && changedKeys ? changedKeys : null,
  });
  if (error) {
    return { ok: false, missingTables: isMissingRpcError(error), error: error.message };
  }
  const res = (data ?? {}) as Record<string, unknown>;
  if (!res.ok) {
    return { ok: false, error: (res.error as string) || 'Erro ao salvar obra.' };
  }
  return {
    ok: true,
    syncVersion: typeof res.sync_version === 'number' ? res.sync_version : undefined,
  };
}

export async function deleteObraViaRpcFromSupabase(
  sessionToken: string | null,
  obraId: string
): Promise<SupabaseSyncResult> {
  if (!isSupabaseConfigured || !supabase || !obraId) {
    return { ok: false, error: 'Supabase não configurado.' };
  }
  const { data, error } = await supabase.rpc('maisobra_delete_obra', {
    p_session_token: sessionToken ?? null,
    p_obra_id: obraId,
  });
  if (error) {
    return { ok: false, error: error.message };
  }
  const res = (data ?? {}) as Record<string, unknown>;
  return { ok: Boolean(res.ok), error: res.error as string | undefined };
}

export async function changeOwnPasswordInSupabase(
  sessionToken: string | null,
  currentPassword: string,
  newPassword: string
): Promise<{ ok: boolean; error?: string }> {
  if (!isSupabaseConfigured || !supabase) return { ok: true };
  const { data, error } = await supabase.rpc('maisobra_change_own_password', {
    p_session_token: sessionToken ?? null,
    p_current_password: currentPassword,
    p_new_password: newPassword,
  });
  if (error) return { ok: false, error: error.message };
  const res = (data ?? {}) as Record<string, unknown>;
  return { ok: Boolean(res.ok), error: res.error as string | undefined };
}

export function flushObraKeepaliveToSupabase(
  sessionToken: string | null,
  authAccessToken: string | null,
  obra: ObraProject,
  changedKeys?: string[],
  allowPartialPayload = false
): void {
  if (!isSupabaseConfigured || !configuredSupabaseUrl || !configuredSupabaseAnonKey) return;
  try {
    const usePartial =
      allowPartialPayload &&
      Boolean(changedKeys && changedKeys.length > 0 && !changedKeys.includes('__all__'));
    const obraPayload = buildObraPayload(obra, changedKeys, usePartial);
    const bodyStr = JSON.stringify({
      p_session_token: sessionToken ?? null,
      p_obra: obraPayload,
      p_changed_keys: usePartial && changedKeys ? changedKeys : null,
    });
    void fetch(`${configuredSupabaseUrl}/rest/v1/rpc/maisobra_save_obra`, {
      method: 'POST',
      keepalive: bodyStr.length <= 60000,
      headers: {
        'Content-Type': 'application/json',
        apikey: configuredSupabaseAnonKey,
        Authorization: `Bearer ${authAccessToken || configuredSupabaseAnonKey}`,
      },
      body: bodyStr,
    }).catch(() => {});
  } catch {
    // Ignore keepalive unload errors
  }
}

export function flushWorkspaceKeepaliveToSupabase(
  sessionToken: string | null,
  authAccessToken: string | null,
  payload: {
    activeProjectId?: string;
    permissions?: RolePermissions;
    fornecedores?: Fornecedor[];
    classificados?: ClassificadoItem[];
    readAlertIds?: string[];
    gestorProfile?: UserProfile;
    gestorAccount?: AuthAccount;
    appSettings?: AppSettings;
  }
): void {
  if (!isSupabaseConfigured || !configuredSupabaseUrl || !configuredSupabaseAnonKey) return;
  try {
    const bodyStr = JSON.stringify({
      p_session_token: sessionToken ?? null,
      p_payload: payload,
    });
    void fetch(`${configuredSupabaseUrl}/rest/v1/rpc/maisobra_save_workspace`, {
      method: 'POST',
      keepalive: bodyStr.length <= 60000,
      headers: {
        'Content-Type': 'application/json',
        apikey: configuredSupabaseAnonKey,
        Authorization: `Bearer ${authAccessToken || configuredSupabaseAnonKey}`,
      },
      body: bodyStr,
    }).catch(() => {});
  } catch {
    // Ignore keepalive unload errors
  }
}

export function subscribeWorkspaceRealtime(
  onSyncEvent: (payload: {
    version: number;
    actorRole: string;
    lastObraId: string | null;
    lastEntity: string;
  }) => void,
  onStatusChange?: (connected: boolean) => void
): () => void {
  if (!isSupabaseConfigured || !supabase) {
    return () => {};
  }

  const client = supabase;
  const channel = client
    .channel('maisobra_sync_events_channel')
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'sync_events',
        filter: 'workspace_id=eq.default',
      },
      (payload) => {
        const row = (payload.new || {}) as {
          version?: number;
          actor_role?: string;
          last_obra_id?: string | null;
          last_entity?: string;
        };
        onSyncEvent({
          version: Number(row.version) || 0,
          actorRole: row.actor_role || 'gestor',
          lastObraId: row.last_obra_id ?? null,
          lastEntity: row.last_entity || 'obra',
        });
      }
    )
    .subscribe((status) => {
      onStatusChange?.(status === 'SUBSCRIBED');
    });

  return () => {
    void client.removeChannel(channel);
  };
}

// ============================================================================
// Legacy v1 Compat Helpers (when user has not executed v2 SQL yet)
// ============================================================================

export async function fetchWorkspaceFromSupabase(
  ownerId: string
): Promise<RemoteWorkspaceSnapshot | null> {
  if (!isSupabaseConfigured || !supabase || !ownerId) return null;

  const [wsRes, obrasRes] = await Promise.all([
    supabase
      .from('workspace_state')
      .select(
        'active_project_id, permissions, fornecedores, classificados, read_alert_ids, gestor_profile, gestor_account, app_settings'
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
    classificados: Array.isArray(ws?.classificados) ? (ws.classificados as ClassificadoItem[]) : [],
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
    classificados?: ClassificadoItem[];
    readAlertIds: string[];
    gestorProfile: UserProfile;
    gestorAccount: AuthAccount;
    appSettings: AppSettings;
  }
): Promise<SupabaseSyncResult> {
  if (!isSupabaseConfigured || !supabase || !ownerId) {
    return { ok: false, error: 'Sessão Supabase não iniciada.' };
  }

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
      classificados: payload.classificados ?? [],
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
