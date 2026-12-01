import type { User } from '@supabase/supabase-js';
import { isSupabaseConfigured, supabase } from './supabase';
import {
  AppSettings,
  AuthAccount,
  Fornecedor,
  ObraProject,
  RolePermissions,
  UserProfile,
} from '../types';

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
): Promise<void> {
  if (!isSupabaseConfigured || !supabase || !ownerId) return;

  // Never store plaintext gestor password inside workspace_state JSON
  const sanitizedGestorAccount: AuthAccount = {
    ...payload.gestorAccount,
    password: '',
  };

  await supabase.from('workspace_state').upsert(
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

  if (payload.projects.length > 0) {
    const obraRows = payload.projects.map((proj) => ({
      id: proj.id,
      owner_id: ownerId,
      nome: proj.nome,
      arquivada: Boolean(proj.arquivada),
      data: proj,
      updated_at: new Date().toISOString(),
    }));
    await supabase.from('obras').upsert(obraRows, { onConflict: 'id' });
  }
}

export async function deleteObraFromSupabase(ownerId: string, obraId: string): Promise<void> {
  if (!isSupabaseConfigured || !supabase || !ownerId || !obraId) return;
  await supabase.from('obras').delete().eq('id', obraId).eq('owner_id', ownerId);
}
