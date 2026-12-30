import type { User } from '@supabase/supabase-js';
import schemaSql from '../../supabase/schema.sql?raw';
import tenantPartitionSql from '../../supabase/migrations/20261228_tenant_and_obra_partitions.sql?raw';
import fornecedoresAnunciantesSql from '../../supabase/migrations/20261229_fornecedores_anunciantes.sql?raw';
import {
  configuredSupabaseAnonKey,
  configuredSupabaseUrl,
  isSupabaseConfigured,
  supabase,
} from './supabase';
import {
  AppSettings,
  AuthAccount,
  ClassificadoAuthorRole,
  ClassificadoAvaliacao,
  ClassificadoItem,
  ClassificadosPlanTier,
  Fornecedor,
  GoogleDriveProjectConfig,
  ObraProject,
  RolePermissions,
  SubscriptionState,
  TeamMemberInvite,
  UserProfile,
  UserRole,
} from '../types';
import { rejectEmbeddedPhotoDataUri } from './googleDrive';

export const SUPABASE_SCHEMA_SQL = schemaSql;
export const SUPABASE_TENANT_PARTITION_SQL = tenantPartitionSql;
export const SUPABASE_FORNECEDORES_SQL = fornecedoresAnunciantesSql;

export type SupabaseSchemaVersion =
  | 'v3_tenant_partitioned'
  | 'v2_multiuser'
  | 'v1_legacy'
  | 'missing';

export interface SupabaseHealthResult {
  configured: boolean;
  url: string;
  authReachable: boolean;
  tablesReady: boolean;
  multiUserReady: boolean;
  schemaVersion: SupabaseSchemaVersion;
  workspaceId?: string | null;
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
  workspaceId?: string | null;
  projects: ObraProject[];
  activeProjectId: string | null;
  permissions: Partial<RolePermissions> | null;
  fornecedores: Fornecedor[];
  classificados?: ClassificadoItem[];
  readAlertIds: string[];
  gestorProfile: Partial<UserProfile> | null;
  gestorAccount: Partial<AuthAccount> | null;
  appSettings: Partial<AppSettings> | null;
  subscription?: Partial<SubscriptionState> | null;
  teamMembers?: TeamMemberInvite[];
  syncVersion?: number;
}

export interface PortalAuthResult {
  ok: boolean;
  role?: UserRole;
  projectId?: string | null;
  workspaceId?: string | null;
  sessionToken?: string;
  snapshot?: RemoteWorkspaceSnapshot;
  error?: string;
}

export interface TenantPartitionInfo {
  workspaceId: string | null;
  ownerId: string | null;
  planTier?: string | null;
  subscriptionStatus?: string | null;
  obrasCount: number;
  obras: Array<{
    id: string;
    nome: string;
    codigoObra?: string | null;
    arquivada?: boolean;
  }>;
}

function stripEmbeddedPhotosFromObra(obra: ObraProject): ObraProject {
  return {
    ...obra,
    capaUrl: rejectEmbeddedPhotoDataUri(obra.capaUrl) || './src/assets/images/construction_site_cover_1796128864883.jpg',
    fotos: (obra.fotos || []).map((f) => ({
      ...f,
      imageUrl: rejectEmbeddedPhotoDataUri(f.imageUrl),
    })),
    galeriaFotos: (obra.galeriaFotos || []).map((g) => ({
      ...g,
      imageUrl: rejectEmbeddedPhotoDataUri(g.imageUrl),
    })),
    documentosCompra: (obra.documentosCompra || []).map((d) => ({
      ...d,
      arquivoDataUrl: d.arquivoDataUrl ? rejectEmbeddedPhotoDataUri(d.arquivoDataUrl) || undefined : undefined,
    })),
    requisicoes: (obra.requisicoes || []).map((r) => ({
      ...r,
      anexosRecebimento: (r.anexosRecebimento || [])
        .map((a) => ({
          ...a,
          url: rejectEmbeddedPhotoDataUri(a.url) || '',
        }))
        .filter((a) => Boolean(a.url)),
    })),
    visitanteEnvios: (obra.visitanteEnvios || []).map((v) => ({
      ...v,
      arquivoDataUrl: v.arquivoDataUrl ? rejectEmbeddedPhotoDataUri(v.arquivoDataUrl) || undefined : undefined,
      fotosUrls: v.fotosUrls ? v.fotosUrls.map(rejectEmbeddedPhotoDataUri).filter(Boolean) : undefined,
    })),
    colaboradores: (obra.colaboradores || []).map((c) => ({
      ...c,
      fotoUrl: c.fotoUrl ? rejectEmbeddedPhotoDataUri(c.fotoUrl) || undefined : undefined,
    })),
    projectProfiles: {
      construtor: {
        ...obra.projectProfiles.construtor,
        avatarUrl: rejectEmbeddedPhotoDataUri(obra.projectProfiles.construtor?.avatarUrl),
      },
      cliente: {
        ...obra.projectProfiles.cliente,
        avatarUrl: rejectEmbeddedPhotoDataUri(obra.projectProfiles.cliente?.avatarUrl),
      },
      visitante: {
        ...obra.projectProfiles.visitante,
        avatarUrl: rejectEmbeddedPhotoDataUri(obra.projectProfiles.visitante?.avatarUrl),
      },
    },
  };
}

function stripEmbeddedPhotosFromWorkspacePayload<
  T extends {
    classificados?: ClassificadoItem[];
    gestorProfile?: UserProfile;
    appSettings?: AppSettings;
  },
>(payload: T): T {
  return {
    ...payload,
    ...(payload.classificados
      ? {
          classificados: payload.classificados.map((c) => ({
            ...c,
            fotosUrls: (c.fotosUrls || []).map(rejectEmbeddedPhotoDataUri).filter(Boolean),
            videosUrls: (c.videosUrls || []).map(rejectEmbeddedPhotoDataUri).filter(Boolean),
          })),
        }
      : {}),
    ...(payload.gestorProfile
      ? {
          gestorProfile: {
            ...payload.gestorProfile,
            avatarUrl: rejectEmbeddedPhotoDataUri(payload.gestorProfile.avatarUrl),
          },
        }
      : {}),
    ...(payload.appSettings
      ? {
          appSettings: {
            ...payload.appSettings,
            propagandaHorizontal: payload.appSettings.propagandaHorizontal
              ? {
                  ...payload.appSettings.propagandaHorizontal,
                  imageDataUrl: rejectEmbeddedPhotoDataUri(payload.appSettings.propagandaHorizontal.imageDataUrl),
                }
              : undefined,
            propagandaHorizontal2: payload.appSettings.propagandaHorizontal2
              ? {
                  ...payload.appSettings.propagandaHorizontal2,
                  imageDataUrl: rejectEmbeddedPhotoDataUri(payload.appSettings.propagandaHorizontal2.imageDataUrl),
                }
              : undefined,
            propagandaHorizontal3: payload.appSettings.propagandaHorizontal3
              ? {
                  ...payload.appSettings.propagandaHorizontal3,
                  imageDataUrl: rejectEmbeddedPhotoDataUri(payload.appSettings.propagandaHorizontal3.imageDataUrl),
                }
              : undefined,
            propagandaHorizontal4: payload.appSettings.propagandaHorizontal4
              ? {
                  ...payload.appSettings.propagandaHorizontal4,
                  imageDataUrl: rejectEmbeddedPhotoDataUri(payload.appSettings.propagandaHorizontal4.imageDataUrl),
                }
              : undefined,
            propagandaVertical: payload.appSettings.propagandaVertical
              ? {
                  ...payload.appSettings.propagandaVertical,
                  imageDataUrl: rejectEmbeddedPhotoDataUri(payload.appSettings.propagandaVertical.imageDataUrl),
                }
              : undefined,
            propagandaVertical2: payload.appSettings.propagandaVertical2
              ? {
                  ...payload.appSettings.propagandaVertical2,
                  imageDataUrl: rejectEmbeddedPhotoDataUri(payload.appSettings.propagandaVertical2.imageDataUrl),
                }
              : undefined,
            propagandaFornecedores1: payload.appSettings.propagandaFornecedores1
              ? {
                  ...payload.appSettings.propagandaFornecedores1,
                  imageDataUrl: rejectEmbeddedPhotoDataUri(payload.appSettings.propagandaFornecedores1.imageDataUrl),
                }
              : undefined,
            propagandaFornecedores2: payload.appSettings.propagandaFornecedores2
              ? {
                  ...payload.appSettings.propagandaFornecedores2,
                  imageDataUrl: rejectEmbeddedPhotoDataUri(payload.appSettings.propagandaFornecedores2.imageDataUrl),
                }
              : undefined,
            propagandaVertical3: payload.appSettings.propagandaVertical3
              ? {
                  ...payload.appSettings.propagandaVertical3,
                  imageDataUrl: rejectEmbeddedPhotoDataUri(payload.appSettings.propagandaVertical3.imageDataUrl),
                }
              : undefined,
            propagandaVertical4: payload.appSettings.propagandaVertical4
              ? {
                  ...payload.appSettings.propagandaVertical4,
                  imageDataUrl: rejectEmbeddedPhotoDataUri(payload.appSettings.propagandaVertical4.imageDataUrl),
                }
              : undefined,
            propagandaClassificados5: payload.appSettings.propagandaClassificados5
              ? {
                  ...payload.appSettings.propagandaClassificados5,
                  imageDataUrl: rejectEmbeddedPhotoDataUri(payload.appSettings.propagandaClassificados5.imageDataUrl),
                }
              : undefined,
            propagandaClassificados6: payload.appSettings.propagandaClassificados6
              ? {
                  ...payload.appSettings.propagandaClassificados6,
                  imageDataUrl: rejectEmbeddedPhotoDataUri(payload.appSettings.propagandaClassificados6.imageDataUrl),
                }
              : undefined,
            propagandaClassificados7: payload.appSettings.propagandaClassificados7
              ? {
                  ...payload.appSettings.propagandaClassificados7,
                  imageDataUrl: rejectEmbeddedPhotoDataUri(payload.appSettings.propagandaClassificados7.imageDataUrl),
                }
              : undefined,
            propagandaClassificados8: payload.appSettings.propagandaClassificados8
              ? {
                  ...payload.appSettings.propagandaClassificados8,
                  imageDataUrl: rejectEmbeddedPhotoDataUri(payload.appSettings.propagandaClassificados8.imageDataUrl),
                }
              : undefined,
          },
        }
      : {}),
  };
}

function buildObraPayload(
  obra: ObraProject,
  changedKeys?: string[],
  allowPartialPayload = false
): Record<string, unknown> {
  const safeObra = stripEmbeddedPhotosFromObra(obra);
  if (!allowPartialPayload || !changedKeys || changedKeys.length === 0 || changedKeys.includes('__all__')) {
    return safeObra as unknown as Record<string, unknown>;
  }
  const payload: Record<string, unknown> = {
    id: safeObra.id,
    nome: safeObra.nome,
  };
  const source = safeObra as unknown as Record<string, unknown>;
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
    workspaceId: typeof obj.workspaceId === 'string' ? obj.workspaceId : undefined,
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
    subscription:
      obj.subscription && typeof obj.subscription === 'object'
        ? (obj.subscription as Partial<SubscriptionState>)
        : null,
    teamMembers: Array.isArray(obj.teamMembers)
      ? (obj.teamMembers as TeamMemberInvite[])
      : undefined,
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
        workspace_id?: string | null;
        workspace_initialized?: boolean;
        has_gestor_password?: boolean;
        obras_count?: number;
        sync_version?: number;
      };
      const schemaVersion: SupabaseSchemaVersion =
        info.schema_version === 'v3_tenant_partitioned'
          ? 'v3_tenant_partitioned'
          : 'v2_multiuser';
      return {
        configured: true,
        url: configuredSupabaseUrl,
        authReachable: !sessionRes.error,
        tablesReady: true,
        multiUserReady: true,
        schemaVersion,
        workspaceId: typeof info.workspace_id === 'string' ? info.workspace_id : null,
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
  fullName?: string,
  extra?: { telefone?: string; cpf?: string }
): Promise<{ user: User | null; needsEmailConfirm?: boolean; error?: string }> {
  if (!isSupabaseConfigured || !supabase) {
    return { user: null, error: 'Supabase não configurado no .env.' };
  }
  const metadata: Record<string, string> = {};
  if (fullName?.trim()) metadata.full_name = fullName.trim();
  if (extra?.telefone?.trim()) metadata.telefone = extra.telefone.trim();
  if (extra?.cpf?.trim()) metadata.cpf = extra.cpf.trim();

  const { data, error } = await supabase.auth.signUp({
    email: email.trim(),
    password,
    options: Object.keys(metadata).length > 0 ? { data: metadata } : undefined,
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
    teamMembers?: TeamMemberInvite[];
  }
): Promise<PortalAuthResult> {
  if (!isSupabaseConfigured || !supabase) {
    return { ok: false, error: 'Supabase não configurado.' };
  }
  const safeObras = initialObras.map(stripEmbeddedPhotosFromObra);
  const safeWorkspacePatch = stripEmbeddedPhotosFromWorkspacePayload(workspacePatch);
  const { data, error } = await supabase.rpc('maisobra_claim_initial_workspace', {
    p_username: username,
    p_password: password,
    p_initial_obra: safeObras[0] ?? null,
    p_workspace_patch: safeWorkspacePatch,
    p_initial_obras: safeObras,
  });

  if (error) {
    return { ok: false, error: error.message };
  }
  const res = (data ?? {}) as Record<string, unknown>;
  if (!res.ok) {
    return { ok: false, error: (res.error as string) || 'Não foi possível inicializar o workspace.' };
  }
  const snapshot = normalizeSnapshot(res.snapshot);
  return {
    ok: true,
    role: (res.role as UserRole) || 'gestor',
    projectId: null,
    workspaceId:
      typeof res.workspace_id === 'string'
        ? res.workspace_id
        : snapshot?.workspaceId ?? undefined,
    sessionToken: typeof res.session_token === 'string' ? res.session_token : undefined,
    snapshot,
  };
}

export async function portalLoginInSupabase(
  identifier: string,
  password: string,
  expectedRole?: UserRole,
  obraCode?: string
): Promise<PortalAuthResult> {
  if (!isSupabaseConfigured || !supabase) {
    return { ok: false, error: 'Supabase não configurado.' };
  }
  const cleanObraCode = obraCode ? obraCode.replace(/\D/g, '') : '';
  let rpcRes = await supabase.rpc('maisobra_portal_login', {
    p_identifier: identifier,
    p_password: password,
    p_expected_role: expectedRole ?? null,
    p_obra_code: cleanObraCode || null,
  });

  // Backward compatibility if the database still has the 3-argument legacy RPC signature
  if (rpcRes.error && isMissingRpcError(rpcRes.error)) {
    rpcRes = await supabase.rpc('maisobra_portal_login', {
      p_identifier: identifier,
      p_password: password,
      p_expected_role: expectedRole ?? null,
    });
  }

  const { data, error } = rpcRes;
  if (error) {
    return { ok: false, error: error.message };
  }
  const res = (data ?? {}) as Record<string, unknown>;
  if (!res.ok) {
    return { ok: false, error: (res.error as string) || 'Usuário ou senha inválidos.' };
  }
  const snapshot = normalizeSnapshot(res.snapshot);
  return {
    ok: true,
    role: res.role as UserRole,
    projectId: typeof res.project_id === 'string' ? res.project_id : null,
    workspaceId:
      typeof res.workspace_id === 'string'
        ? res.workspace_id
        : snapshot?.workspaceId ?? undefined,
    sessionToken: typeof res.session_token === 'string' ? res.session_token : undefined,
    snapshot,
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
  const snapshot = normalizeSnapshot(res.snapshot);
  return {
    ok: true,
    role: res.role as UserRole,
    projectId: typeof res.project_id === 'string' ? res.project_id : null,
    workspaceId:
      typeof res.workspace_id === 'string'
        ? res.workspace_id
        : snapshot?.workspaceId ?? undefined,
    snapshot,
  };
}

export async function linkAuthOwnerInSupabase(
  sessionToken: string | null
): Promise<{ ok: boolean; workspaceId?: string; error?: string }> {
  if (!isSupabaseConfigured || !supabase) return { ok: false, error: 'Supabase não configurado.' };
  const { data, error } = await supabase.rpc('maisobra_link_auth_owner', {
    p_session_token: sessionToken ?? null,
  });
  if (error) return { ok: false, error: error.message };
  const res = (data ?? {}) as Record<string, unknown>;
  return {
    ok: Boolean(res.ok),
    workspaceId: typeof res.workspace_id === 'string' ? res.workspace_id : undefined,
    error: res.error as string | undefined,
  };
}

export async function getMyPartitionInfoFromSupabase(): Promise<{
  ok: boolean;
  info?: TenantPartitionInfo;
  error?: string;
}> {
  if (!isSupabaseConfigured || !supabase) {
    return { ok: false, error: 'Supabase não configurado.' };
  }
  const { data, error } = await supabase.rpc('maisobra_get_my_partition_info');
  if (error) {
    return { ok: false, error: error.message };
  }
  const res = (data ?? {}) as Record<string, unknown>;
  if (!res.ok) {
    return { ok: false, error: (res.error as string) || 'Partição não encontrada.' };
  }
  const obrasRaw = Array.isArray(res.obras) ? (res.obras as Array<Record<string, unknown>>) : [];
  return {
    ok: true,
    info: {
      workspaceId: typeof res.workspace_id === 'string' ? res.workspace_id : null,
      ownerId: typeof res.owner_id === 'string' ? res.owner_id : null,
      planTier: typeof res.plan_tier === 'string' ? res.plan_tier : null,
      subscriptionStatus:
        typeof res.subscription_status === 'string' ? res.subscription_status : null,
      obrasCount: Number(res.obras_count) || 0,
      obras: obrasRaw
        .map((row) => ({
          id: String(row.id || ''),
          nome: String(row.nome || ''),
          codigoObra: typeof row.codigo_obra === 'string' ? row.codigo_obra : null,
          arquivada: Boolean(row.arquivada),
        }))
        .filter((row) => Boolean(row.id)),
    },
  };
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
    teamMembers?: TeamMemberInvite[];
  }
): Promise<SupabaseSyncResult> {
  if (!isSupabaseConfigured || !supabase) {
    return { ok: false, error: 'Supabase não configurado.' };
  }
  const safePayload = stripEmbeddedPhotosFromWorkspacePayload(payload);
  const { data, error } = await supabase.rpc('maisobra_save_workspace', {
    p_session_token: sessionToken ?? null,
    p_payload: safePayload,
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
    teamMembers?: TeamMemberInvite[];
  }
): void {
  if (!isSupabaseConfigured || !configuredSupabaseUrl || !configuredSupabaseAnonKey) return;
  try {
    const safePayload = stripEmbeddedPhotosFromWorkspacePayload(payload);
    const bodyStr = JSON.stringify({
      p_session_token: sessionToken ?? null,
      p_payload: safePayload,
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
  onStatusChange?: (connected: boolean) => void,
  workspaceId?: string | null
): () => void {
  if (!isSupabaseConfigured || !supabase) {
    return () => {};
  }

  const candidate = (workspaceId || '').trim();
  const resolvedWorkspaceId =
    candidate && /^[a-zA-Z0-9_-]+$/.test(candidate) ? candidate : 'default';

  const client = supabase;
  const channel = client
    .channel(`maisobra_sync_events_${resolvedWorkspaceId}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'sync_events',
        filter: `workspace_id=eq.${resolvedWorkspaceId}`,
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
        'active_project_id, permissions, fornecedores, classificados, read_alert_ids, gestor_profile, gestor_account, app_settings, team_members, plan_tier, subscription_status, max_active_projects, max_archived_projects, max_managers, max_builders, max_clients, current_period_end'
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
    teamMembers: Array.isArray(ws?.team_members) ? (ws.team_members as TeamMemberInvite[]) : undefined,
    subscription: ws?.plan_tier
      ? {
          planTier: ws.plan_tier as SubscriptionState['planTier'],
          subscriptionStatus: (ws.subscription_status as SubscriptionState['subscriptionStatus']) ?? 'active',
          maxActiveProjects: Number(ws.max_active_projects ?? 1),
          maxArchivedProjects: Number(ws.max_archived_projects ?? 1),
          maxManagers: Number(ws.max_managers ?? 1),
          maxBuilders: Number(
            ws.plan_tier === 'bronze' ? Math.max(1, Number(ws.max_builders ?? 1)) : (ws.max_builders ?? 1)
          ),
          maxClients: Number(
            ws.plan_tier === 'bronze' ? Math.max(1, Number(ws.max_clients ?? 1)) : (ws.max_clients ?? 1)
          ),
          maxVisitors: Number((ws as Record<string, unknown>).max_visitors ?? 1),
          currentPeriodEnd: (ws.current_period_end as string) || new Date(Date.now() + 30 * 86400000).toISOString(),
          ...(Number(ws.max_active_projects ?? 0) >= 999 ? { developerFullAccess: true } : {}),
        }
      : null,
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
    teamMembers?: TeamMemberInvite[];
  }
): Promise<SupabaseSyncResult> {
  if (!isSupabaseConfigured || !supabase || !ownerId) {
    return { ok: false, error: 'Sessão Supabase não iniciada.' };
  }

  const sanitizedGestorAccount: AuthAccount = {
    ...payload.gestorAccount,
    password: '',
  };

  const safeWorkspace = stripEmbeddedPhotosFromWorkspacePayload({
    classificados: payload.classificados ?? [],
    gestorProfile: payload.gestorProfile,
    appSettings: payload.appSettings,
  });

  const wsRes = await supabase.from('workspace_state').upsert(
    {
      owner_id: ownerId,
      active_project_id: payload.activeProjectId,
      permissions: payload.permissions,
      fornecedores: payload.fornecedores,
      classificados: safeWorkspace.classificados ?? [],
      read_alert_ids: payload.readAlertIds,
      gestor_profile: safeWorkspace.gestorProfile ?? payload.gestorProfile,
      gestor_account: sanitizedGestorAccount,
      app_settings: safeWorkspace.appSettings ?? payload.appSettings,
      ...(payload.teamMembers ? { team_members: payload.teamMembers } : {}),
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
    const obraRows = payload.projects.map((proj) => {
      const safeProj = stripEmbeddedPhotosFromObra(proj);
      return {
        id: safeProj.id,
        owner_id: ownerId,
        nome: safeProj.nome,
        arquivada: Boolean(safeProj.arquivada),
        data: safeProj,
        updated_at: new Date().toISOString(),
      };
    });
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

interface GlobalClassificadoRow {
  id: string;
  owner_id?: string | null;
  owner_workspace_id?: string | null;
  anunciante_id?: string | null;
  anunciante_perfil?: string | null;
  anunciante_nome?: string | null;
  anunciante_empresa?: string | null;
  anunciante_telefone?: string | null;
  anunciante_email?: string | null;
  categoria: ClassificadoItem['categoria'];
  titulo: string;
  descricao?: string | null;
  preco?: number | string | null;
  area_terreno_m2?: number | string | null;
  area_construida_m2?: number | string | null;
  cidade?: string | null;
  estado?: string | null;
  regiao?: ClassificadoItem['regiao'] | null;
  bairro?: string | null;
  endereco?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  quartos?: number | null;
  banheiros?: number | null;
  vagas?: number | null;
  percentual_obra?: number | null;
  situacao_documental?: string | null;
  servico_especialidade?: string | null;
  portfolio_url?: string | null;
  aceita_permuta?: boolean | null;
  proposta_permuta?: string | null;
  aceita_financiamento?: boolean | null;
  fotos_urls?: unknown;
  videos_urls?: unknown;
  google_drive_folder_url?: string | null;
  status?: ClassificadoItem['status'] | null;
  destaque?: boolean | null;
  em_alta?: boolean | null;
  avaliacoes?: unknown;
  criado_em?: string | null;
  atualizado_em?: string | null;
}

export async function fetchGlobalClassificados(): Promise<ClassificadoItem[] | null> {
  if (!supabase || !isSupabaseConfigured) return null;
  try {
    const { data, error } = await supabase
      .from('classificados_globais')
      .select('*')
      .order('criado_em', { ascending: false })
      .limit(300);
    if (error || !Array.isArray(data)) return null;
    return (data as GlobalClassificadoRow[]).map((row) => ({
      id: row.id,
      categoria: row.categoria,
      titulo: row.titulo,
      descricao: row.descricao || '',
      preco: Number(row.preco) || 0,
      areaTerrenoM2: Number(row.area_terreno_m2) || 0,
      areaConstruidaM2: row.area_construida_m2 != null ? Number(row.area_construida_m2) : undefined,
      cidade: row.cidade || '',
      estado: row.estado || undefined,
      regiao: row.regiao || undefined,
      bairro: row.bairro || '',
      endereco: row.endereco || undefined,
      latitude: row.latitude ?? undefined,
      longitude: row.longitude ?? undefined,
      quartos: row.quartos ?? undefined,
      banheiros: row.banheiros ?? undefined,
      vagas: row.vagas ?? undefined,
      percentualObra: row.percentual_obra ?? undefined,
      situacaoDocumental: row.situacao_documental || undefined,
      servicoEspecialidade: row.servico_especialidade || undefined,
      portfolioUrl: row.portfolio_url || undefined,
      aceitaPermuta: Boolean(row.aceita_permuta),
      propostaPermuta: row.proposta_permuta || undefined,
      aceitaFinanciamento: Boolean(row.aceita_financiamento),
      fotosUrls: Array.isArray(row.fotos_urls)
        ? row.fotos_urls.map((u) => rejectEmbeddedPhotoDataUri(String(u))).filter(Boolean)
        : [],
      videosUrls: Array.isArray(row.videos_urls)
        ? row.videos_urls.map((u) => rejectEmbeddedPhotoDataUri(String(u))).filter(Boolean)
        : [],
      anuncianteNome: row.anunciante_nome || '',
      anuncianteEmpresa: row.anunciante_empresa || undefined,
      anuncianteTelefone: row.anunciante_telefone || '',
      anuncianteEmail: row.anunciante_email || undefined,
      anunciantePerfil: (row.anunciante_perfil as ClassificadoAuthorRole) || 'anunciante',
      anuncianteId: row.anunciante_id || row.owner_id || undefined,
      ownerWorkspaceId: row.owner_workspace_id || undefined,
      googleDriveFolderUrl: row.google_drive_folder_url || undefined,
      status: row.status || 'disponivel',
      destaque: Boolean(row.destaque),
      emAlta: Boolean(row.em_alta),
      avaliacoes: Array.isArray(row.avaliacoes)
        ? (row.avaliacoes as ClassificadoAvaliacao[])
        : undefined,
      criadoEm: row.criado_em || new Date().toISOString(),
      atualizadoEm: row.atualizado_em || undefined,
    }));
  } catch {
    return null;
  }
}

export async function upsertGlobalClassificado(
  item: ClassificadoItem,
  ownerId?: string | null
): Promise<boolean> {
  if (!supabase || !isSupabaseConfigured || !ownerId) return false;
  try {
    const safePhotos = (item.fotosUrls || []).map(rejectEmbeddedPhotoDataUri).filter(Boolean);
    const safeVideos = (item.videosUrls || []).map(rejectEmbeddedPhotoDataUri).filter(Boolean);
    const { error } = await supabase.from('classificados_globais').upsert(
      {
        id: item.id,
        owner_id: ownerId,
        owner_workspace_id: item.ownerWorkspaceId || ownerId,
        anunciante_id: item.anuncianteId || ownerId,
        anunciante_perfil: item.anunciantePerfil,
        anunciante_nome: item.anuncianteNome,
        anunciante_empresa: item.anuncianteEmpresa || null,
        anunciante_telefone: item.anuncianteTelefone,
        anunciante_email: item.anuncianteEmail || null,
        categoria: item.categoria,
        titulo: item.titulo,
        descricao: item.descricao,
        preco: item.preco,
        area_terreno_m2: item.areaTerrenoM2,
        area_construida_m2: item.areaConstruidaM2 ?? null,
        cidade: item.cidade,
        estado: item.estado || null,
        regiao: item.regiao || null,
        bairro: item.bairro,
        endereco: item.endereco || null,
        latitude: item.latitude ?? null,
        longitude: item.longitude ?? null,
        quartos: item.quartos ?? null,
        banheiros: item.banheiros ?? null,
        vagas: item.vagas ?? null,
        percentual_obra: item.percentualObra ?? null,
        situacao_documental: item.situacaoDocumental || null,
        servico_especialidade: item.servicoEspecialidade || null,
        portfolio_url: item.portfolioUrl || null,
        aceita_permuta: Boolean(item.aceitaPermuta),
        proposta_permuta: item.propostaPermuta || null,
        aceita_financiamento: Boolean(item.aceitaFinanciamento),
        fotos_urls: safePhotos,
        videos_urls: safeVideos,
        google_drive_folder_url: item.googleDriveFolderUrl || null,
        status: item.status,
        destaque: Boolean(item.destaque),
        em_alta: Boolean(item.emAlta),
        criado_em: item.criadoEm,
        atualizado_em: item.atualizadoEm || new Date().toISOString(),
      },
      { onConflict: 'id' }
    );
    return !error;
  } catch {
    return false;
  }
}

export async function deleteGlobalClassificado(id: string): Promise<boolean> {
  if (!supabase || !isSupabaseConfigured) return false;
  try {
    const { error } = await supabase.from('classificados_globais').delete().eq('id', id);
    return !error;
  } catch {
    return false;
  }
}

interface GlobalClassificadoAvaliacaoRow {
  id: string;
  classificado_id: string;
  autor_id: string;
  autor_nome: string;
  autor_perfil: string;
  estrelas: number;
  comentario?: string | null;
  criado_em?: string | null;
  atualizado_em?: string | null;
}

export async function fetchGlobalClassificadoAvaliacoes(): Promise<
  Record<string, ClassificadoAvaliacao[]> | null
> {
  if (!supabase || !isSupabaseConfigured) return null;
  try {
    const { data, error } = await supabase
      .from('classificados_avaliacoes')
      .select('*')
      .order('criado_em', { ascending: false })
      .limit(1000);
    if (error || !Array.isArray(data)) return null;
    const grouped: Record<string, ClassificadoAvaliacao[]> = {};
    (data as GlobalClassificadoAvaliacaoRow[]).forEach((row) => {
      const clamped = Math.min(5, Math.max(1, Math.round(Number(row.estrelas) || 5))) as
        | 1
        | 2
        | 3
        | 4
        | 5;
      const item: ClassificadoAvaliacao = {
        id: row.id,
        classificadoId: row.classificado_id,
        autorId: row.autor_id,
        autorNome: row.autor_nome || 'Usuário',
        autorPerfil: (row.autor_perfil as ClassificadoAvaliacao['autorPerfil']) || 'gestor',
        estrelas: clamped,
        comentario: row.comentario || '',
        criadoEm: row.criado_em || new Date().toISOString(),
        atualizadoEm: row.atualizado_em || undefined,
      };
      if (!grouped[item.classificadoId]) {
        grouped[item.classificadoId] = [];
      }
      grouped[item.classificadoId].push(item);
    });
    return grouped;
  } catch {
    return null;
  }
}

export async function upsertGlobalClassificadoAvaliacao(
  avaliacao: ClassificadoAvaliacao
): Promise<boolean> {
  if (!supabase || !isSupabaseConfigured) return false;
  try {
    const clamped = Math.min(5, Math.max(1, Math.round(avaliacao.estrelas))) as
      | 1
      | 2
      | 3
      | 4
      | 5;
    const rpcRes = await supabase.rpc('maisobra_save_classificado_avaliacao', {
      p_id: avaliacao.id,
      p_classificado_id: avaliacao.classificadoId,
      p_autor_id: avaliacao.autorId,
      p_autor_nome: avaliacao.autorNome,
      p_autor_perfil: avaliacao.autorPerfil,
      p_estrelas: clamped,
      p_comentario: avaliacao.comentario,
    });
    if (!rpcRes.error) {
      const resObj = (rpcRes.data ?? {}) as Record<string, unknown>;
      return Boolean(resObj.ok !== false);
    }
    if (!isMissingRpcError(rpcRes.error)) {
      return false;
    }
    const { error } = await supabase.from('classificados_avaliacoes').upsert(
      {
        id: avaliacao.id,
        classificado_id: avaliacao.classificadoId,
        autor_id: avaliacao.autorId,
        autor_nome: avaliacao.autorNome,
        autor_perfil: avaliacao.autorPerfil,
        estrelas: clamped,
        comentario: avaliacao.comentario,
        criado_em: avaliacao.criadoEm,
        atualizado_em: avaliacao.atualizadoEm || new Date().toISOString(),
      },
      { onConflict: 'classificado_id,autor_id' }
    );
    return !error;
  } catch {
    return false;
  }
}

export async function deleteGlobalClassificadoAvaliacao(
  id: string,
  autorId?: string
): Promise<boolean> {
  if (!supabase || !isSupabaseConfigured) return false;
  try {
    if (autorId) {
      const rpcRes = await supabase.rpc('maisobra_delete_classificado_avaliacao', {
        p_id: id,
        p_autor_id: autorId,
      });
      if (!rpcRes.error) {
        const resObj = (rpcRes.data ?? {}) as Record<string, unknown>;
        return Boolean(resObj.ok !== false);
      }
      if (!isMissingRpcError(rpcRes.error)) {
        return false;
      }
    }
    const { error } = await supabase.from('classificados_avaliacoes').delete().eq('id', id);
    return !error;
  } catch {
    return false;
  }
}

export function subscribeClassificadosRealtime(onChange: () => void): () => void {
  if (!supabase || !isSupabaseConfigured) return () => {};
  const client = supabase;
  const channel = client
    .channel('maisobra_classificados_global_realtime')
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'classificados_globais',
      },
      () => {
        onChange();
      }
    )
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'classificados_avaliacoes',
      },
      () => {
        onChange();
      }
    )
    .subscribe();
  return () => {
    void client.removeChannel(channel);
  };
}

interface GlobalFornecedorRow {
  id: string;
  owner_id?: string | null;
  owner_workspace_id?: string | null;
  anunciante_id?: string | null;
  anunciante_perfil?: string | null;
  nome: string;
  documento?: string | null;
  categoria?: string | null;
  whatsapp?: string | null;
  email?: string | null;
  cidade?: string | null;
  estado?: string | null;
  regiao?: Fornecedor['regiao'] | null;
  site_url?: string | null;
  logo_url?: string | null;
  foto_tipo?: 'empresa' | 'logo' | 'prestador' | null;
  google_drive_folder_url?: string | null;
  especialidades?: unknown;
  observacoes?: string | null;
  is_anunciante_pagante?: boolean | null;
  plano_anunciante?: string | null;
  destaque?: boolean | null;
  status_anuncio?: 'ativo' | 'pausado' | null;
  criado_em?: string | null;
  atualizado_em?: string | null;
}

export async function fetchGlobalFornecedorAnunciantes(): Promise<Fornecedor[] | null> {
  if (!supabase || !isSupabaseConfigured) return null;
  try {
    const { data, error } = await supabase
      .from('fornecedores_anunciantes_globais')
      .select('*')
      .order('destaque', { ascending: false })
      .order('criado_em', { ascending: false })
      .limit(500);
    if (error || !Array.isArray(data)) return null;
    return (data as GlobalFornecedorRow[]).map((row) => ({
      id: row.id,
      nome: row.nome || '',
      documento: row.documento || '',
      categoria: row.categoria || 'Materiais de Construção',
      whatsapp: row.whatsapp || '',
      email: row.email || '',
      cidade: row.cidade || '',
      estado: row.estado || undefined,
      regiao: row.regiao || undefined,
      siteUrl: row.site_url || undefined,
      logoUrl: row.logo_url ? rejectEmbeddedPhotoDataUri(String(row.logo_url)) || undefined : undefined,
      fotoTipo:
        row.foto_tipo === 'empresa' || row.foto_tipo === 'prestador' || row.foto_tipo === 'logo'
          ? row.foto_tipo
          : 'logo',
      googleDriveFolderUrl: row.google_drive_folder_url || undefined,
      especialidades: Array.isArray(row.especialidades)
        ? row.especialidades.map((e) => String(e).trim()).filter(Boolean)
        : [],
      observacoes: row.observacoes || '',
      origem: 'anunciante',
      isAnunciantePagante: row.is_anunciante_pagante !== false,
      ownerId: row.owner_id || undefined,
      ownerWorkspaceId: row.owner_workspace_id || undefined,
      anuncianteId: row.anunciante_id || row.owner_id || undefined,
      anunciantePerfil: (row.anunciante_perfil as ClassificadoAuthorRole) || 'anunciante',
      planoAnunciante: row.plano_anunciante || undefined,
      destaque: Boolean(row.destaque),
      statusAnuncio: row.status_anuncio === 'pausado' ? 'pausado' : 'ativo',
      criadoEm: row.criado_em || new Date().toISOString(),
      atualizadoEm: row.atualizado_em || undefined,
    }));
  } catch {
    return null;
  }
}

export async function upsertGlobalFornecedorAnunciante(
  item: Fornecedor,
  ownerId?: string | null
): Promise<boolean> {
  if (!supabase || !isSupabaseConfigured || !ownerId) return false;
  try {
    const safeLogo = item.logoUrl ? rejectEmbeddedPhotoDataUri(item.logoUrl) || null : null;
    const { error } = await supabase.from('fornecedores_anunciantes_globais').upsert(
      {
        id: item.id,
        owner_id: ownerId,
        owner_workspace_id: item.ownerWorkspaceId || ownerId,
        anunciante_id: item.anuncianteId || ownerId,
        anunciante_perfil: item.anunciantePerfil || 'anunciante',
        nome: item.nome,
        documento: item.documento || '',
        categoria: item.categoria || 'Materiais de Construção',
        whatsapp: item.whatsapp || '',
        email: item.email || '',
        cidade: item.cidade || '',
        estado: item.estado || null,
        regiao: item.regiao || null,
        site_url: item.siteUrl || null,
        logo_url: safeLogo,
        foto_tipo: item.fotoTipo || 'logo',
        google_drive_folder_url: item.googleDriveFolderUrl || null,
        especialidades: Array.isArray(item.especialidades) ? item.especialidades : [],
        observacoes: item.observacoes || '',
        is_anunciante_pagante: true,
        plano_anunciante: item.planoAnunciante || null,
        destaque: Boolean(item.destaque),
        status_anuncio: item.statusAnuncio === 'pausado' ? 'pausado' : 'ativo',
        criado_em: item.criadoEm || new Date().toISOString(),
        atualizado_em: item.atualizadoEm || new Date().toISOString(),
      },
      { onConflict: 'id' }
    );
    return !error;
  } catch {
    return false;
  }
}

export async function deleteGlobalFornecedorAnunciante(id: string): Promise<boolean> {
  if (!supabase || !isSupabaseConfigured) return false;
  try {
    const { error } = await supabase
      .from('fornecedores_anunciantes_globais')
      .delete()
      .eq('id', id);
    return !error;
  } catch {
    return false;
  }
}

export function subscribeFornecedorAnunciantesRealtime(onChange: () => void): () => void {
  if (!supabase || !isSupabaseConfigured) return () => {};
  const client = supabase;
  const channel = client
    .channel('maisobra_fornecedores_anunciantes_global')
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'fornecedores_anunciantes_globais',
      },
      () => {
        onChange();
      }
    )
    .subscribe();
  return () => {
    void client.removeChannel(channel);
  };
}

export interface CloudAnuncianteAccount {
  id: string;
  nome: string;
  empresa?: string;
  email: string;
  telefone: string;
  planoAtivo: boolean;
  status: string;
  planTier: ClassificadosPlanTier;
  precoMensal: number;
  maxAnuncios: number;
  maxDestaques: number;
  currentPeriodEnd?: string;
  googleDriveConfig?: GoogleDriveProjectConfig;
  criadoEm: string;
}

function mapCloudAnuncianteRow(row: Record<string, unknown>): CloudAnuncianteAccount {
  const driveRaw = row.google_drive_config ?? row.googleDriveConfig;
  const driveCfg =
    driveRaw && typeof driveRaw === 'object' && Object.keys(driveRaw as object).length > 0
      ? (driveRaw as GoogleDriveProjectConfig)
      : undefined;
  return {
    id: String(row.id || ''),
    nome: String(row.nome || ''),
    empresa: row.empresa ? String(row.empresa) : undefined,
    email: String(row.email || '').toLowerCase(),
    telefone: row.telefone ? String(row.telefone) : '',
    planoAtivo: Boolean(row.plano_ativo ?? row.planoAtivo),
    status: String(row.status || 'inactive'),
    planTier: (row.plan_tier ?? row.planTier) === 'destaque' ? 'destaque' : 'basico',
    precoMensal: Number(row.preco_mensal ?? row.precoMensal ?? 29.9) || 29.9,
    maxAnuncios: Number(row.max_anuncios ?? row.maxAnuncios ?? 2) || 2,
    maxDestaques: Number(row.max_destaques ?? row.maxDestaques ?? 0) || 0,
    currentPeriodEnd:
      row.current_period_end || row.currentPeriodEnd
        ? String(row.current_period_end ?? row.currentPeriodEnd)
        : undefined,
    googleDriveConfig: driveCfg,
    criadoEm: String(row.created_at ?? row.criadoEm ?? new Date().toISOString()),
  };
}

export async function fetchAnuncianteAccountFromSupabase(
  userId: string
): Promise<CloudAnuncianteAccount | null> {
  if (!supabase || !isSupabaseConfigured || !userId) return null;
  try {
    const { data, error } = await supabase
      .from('anunciante_accounts')
      .select('*')
      .eq('id', userId)
      .maybeSingle();
    if (error || !data) return null;
    return mapCloudAnuncianteRow(data as Record<string, unknown>);
  } catch {
    return null;
  }
}

export async function upsertAnuncianteProfileInSupabase(input: {
  nome: string;
  empresa?: string;
  telefone?: string;
  googleDriveConfig?: GoogleDriveProjectConfig;
}): Promise<CloudAnuncianteAccount | null> {
  if (!supabase || !isSupabaseConfigured) return null;
  try {
    const { data, error } = await supabase.rpc('maisobra_upsert_anunciante_profile', {
      p_nome: input.nome,
      p_empresa: input.empresa ?? null,
      p_telefone: input.telefone ?? null,
      p_google_drive_config: input.googleDriveConfig ?? null,
    });
    if (!error && data && typeof data === 'object' && (data as { ok?: boolean }).ok) {
      const acc = (data as { account?: Record<string, unknown> }).account;
      if (acc) return mapCloudAnuncianteRow(acc);
    }
    return null;
  } catch {
    return null;
  }
}

export async function signUpAnuncianteInSupabase(input: {
  nome: string;
  empresa?: string;
  email: string;
  telefone: string;
  password: string;
}): Promise<{
  ok: boolean;
  account?: CloudAnuncianteAccount;
  needsEmailConfirmation?: boolean;
  error?: string;
}> {
  if (!supabase || !isSupabaseConfigured) {
    return { ok: false, error: 'Supabase não configurado.' };
  }
  const cleanEmail = input.email.trim().toLowerCase();
  const { data, error } = await supabase.auth.signUp({
    email: cleanEmail,
    password: input.password,
    options: {
      data: {
        portal: 'anunciante',
        nome: input.nome.trim(),
        empresa: input.empresa?.trim() || '',
        telefone: input.telefone.trim(),
      },
    },
  });
  if (error) {
    return { ok: false, error: error.message };
  }
  const user = data.user;
  if (!user) {
    return { ok: false, error: 'Não foi possível criar a conta de anunciante.' };
  }
  if (!data.session) {
    return {
      ok: true,
      needsEmailConfirmation: true,
      error: 'Conta criada! Confirme o link enviado ao seu e-mail antes de entrar.',
    };
  }
  const rpcAccount = await upsertAnuncianteProfileInSupabase({
    nome: input.nome.trim(),
    empresa: input.empresa?.trim(),
    telefone: input.telefone.trim(),
  });
  return {
    ok: true,
    account: rpcAccount || {
      id: user.id,
      nome: input.nome.trim(),
      empresa: input.empresa?.trim() || undefined,
      email: cleanEmail,
      telefone: input.telefone.trim(),
      planoAtivo: false,
      status: 'inactive',
      planTier: 'basico',
      precoMensal: 29.9,
      maxAnuncios: 2,
      maxDestaques: 0,
      criadoEm: new Date().toISOString(),
    },
  };
}

export async function signInAnuncianteInSupabase(
  email: string,
  password: string
): Promise<{
  ok: boolean;
  account?: CloudAnuncianteAccount;
  error?: string;
}> {
  if (!supabase || !isSupabaseConfigured) {
    return { ok: false, error: 'Supabase não configurado.' };
  }
  const cleanEmail = email.trim().toLowerCase();
  const { data, error } = await supabase.auth.signInWithPassword({
    email: cleanEmail,
    password,
  });
  if (error || !data.user) {
    return {
      ok: false,
      error:
        error?.message ||
        'E-mail ou senha incorretos. Se for seu primeiro acesso, crie sua conta de Anunciante.',
    };
  }
  const existing = await fetchAnuncianteAccountFromSupabase(data.user.id);
  if (existing) {
    return { ok: true, account: existing };
  }
  const meta = (data.user.user_metadata || {}) as Record<string, unknown>;
  const created = await upsertAnuncianteProfileInSupabase({
    nome: String(meta.nome || data.user.email?.split('@')[0] || 'Anunciante'),
    empresa: meta.empresa ? String(meta.empresa) : undefined,
    telefone: meta.telefone ? String(meta.telefone) : '',
  });
  return {
    ok: true,
    account: created || {
      id: data.user.id,
      nome: String(meta.nome || data.user.email?.split('@')[0] || 'Anunciante'),
      empresa: meta.empresa ? String(meta.empresa) : undefined,
      email: cleanEmail,
      telefone: meta.telefone ? String(meta.telefone) : '',
      planoAtivo: false,
      status: 'inactive',
      planTier: 'basico',
      precoMensal: 29.9,
      maxAnuncios: 2,
      maxDestaques: 0,
      criadoEm: new Date().toISOString(),
    },
  };
}


