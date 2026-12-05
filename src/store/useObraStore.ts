import { useEffect, useMemo, useState, useCallback, useRef } from 'react';
import {
  AppSettings,
  AuthAccount,
  AutoReportConfig,
  ColaboradorFalta,
  ColaboradorItem,
  CompraItem,
  CriticalAlert,
  DiaParadoItem,
  DiarioEntry,
  DocumentoAssinatura,
  DocumentoCompraAnexo,
  EstoqueItem,
  Etapa,
  Fornecedor,
  FotoRelatorio,
  GaleriaFotoItem,
  LancamentoFinanceiro,
  ObraProject,
  PerdaRetrabalho,
  PermissionKey,
  ProjectAccounts,
  ProjectProfiles,
  PushPreferences,
  RolePermissions,
  UserProfile,
  UserRole,
  VisitanteEmpresaCadastro,
  VisitanteEnvioItem,
} from '../types';
import { todayISO } from '../utils/format';
import { configuredSupabaseUrl, isSupabaseConfigured, supabase } from '../lib/supabase';
import {
  checkSupabaseHealth,
  deleteObraFromSupabase,
  fetchWorkspaceFromSupabase,
  RemoteWorkspaceSnapshot,
  signInSupabaseEmail,
  signOutSupabase,
  signUpSupabaseEmail,
  SupabaseHealthResult,
  syncWorkspaceToSupabase,
  updateSupabaseUserPassword,
} from '../lib/supabaseRepository';

export interface SupabaseCloudStatus {
  configured: boolean;
  url: string;
  userEmail: string | null;
  isAuthenticated: boolean;
  tablesReady: boolean | null;
  missingTables: string[];
  syncState: 'idle' | 'syncing' | 'synced' | 'error';
  lastSyncAt: string | null;
  lastError: string | null;
}

export const COVER_IMAGE_URL = '/src/assets/images/construction_site_cover_1796128864883.jpg';
export const FIELD_PHOTO_PRESETS = [
  {
    label: 'Laje e Armação (Inspeção)',
    url: '/src/assets/images/site_foundation_slab_1796128865019.jpg',
  },
  {
    label: 'Alvenaria e Instalações',
    url: '/src/assets/images/site_masonry_wall_1796128864887.jpg',
  },
  {
    label: 'Vista Geral do Canteiro',
    url: '/src/assets/images/construction_site_cover_1796128864883.jpg',
  },
];

export const DEFAULT_PERMISSIONS: RolePermissions = {
  gestor: {
    verDashboard: true,
    verCronograma: true,
    editarEtapas: true,
    verFinanceiro: true,
    lancarFinanceiro: true,
    verCompras: true,
    gerenciarFornecedores: true,
    gerenciarEstoque: true,
    registrarDiario: true,
    registrarPerdas: true,
    verFotos: true,
    enviarRelatorios: true,
    assinarDocumentos: true,
    gerenciarEquipe: true,
    gerenciarPermissoes: true,
  },
  construtor: {
    verDashboard: true,
    verCronograma: true,
    editarEtapas: true,
    verFinanceiro: false,
    lancarFinanceiro: false,
    verCompras: true,
    gerenciarFornecedores: true,
    gerenciarEstoque: true,
    registrarDiario: true,
    registrarPerdas: true,
    verFotos: true,
    enviarRelatorios: true,
    assinarDocumentos: true,
    gerenciarEquipe: true,
    gerenciarPermissoes: false,
  },
  cliente: {
    verDashboard: true,
    verCronograma: true,
    editarEtapas: false,
    verFinanceiro: true,
    lancarFinanceiro: false,
    verCompras: true,
    gerenciarFornecedores: false,
    gerenciarEstoque: false,
    registrarDiario: false,
    registrarPerdas: false,
    verFotos: true,
    enviarRelatorios: false,
    assinarDocumentos: true,
    gerenciarEquipe: false,
    gerenciarPermissoes: false,
  },
  visitante: {
    verDashboard: true,
    verCronograma: true,
    editarEtapas: false,
    verFinanceiro: false,
    lancarFinanceiro: false,
    verCompras: false,
    gerenciarFornecedores: false,
    gerenciarEstoque: false,
    registrarDiario: false,
    registrarPerdas: false,
    verFotos: true,
    enviarRelatorios: false,
    assinarDocumentos: false,
    gerenciarEquipe: false,
    gerenciarPermissoes: false,
  },
};

const HIGH_END_STAGE_TEMPLATES: {
  nome: string;
  unidade: Etapa['unidade'];
  startPct: number;
  endPct: number;
}[] = [
  { nome: '01. Projetos, Aprovações e Legalização', unidade: 'vb', startPct: 0, endPct: 0.12 },
  { nome: '02. Serviços Preliminares, Terraplanagem e Canteiro', unidade: 'm²', startPct: 0.05, endPct: 0.16 },
  { nome: '03. Infraestrutura e Fundações', unidade: 'm³', startPct: 0.12, endPct: 0.25 },
  { nome: '04. Supraestrutura (Concreto Armado / Metálica)', unidade: 'm³', startPct: 0.22, endPct: 0.42 },
  { nome: '05. Alvenaria e Vedações', unidade: 'm²', startPct: 0.35, endPct: 0.52 },
  { nome: '06. Cobertura e Estrutura do Telhado', unidade: 'm²', startPct: 0.46, endPct: 0.6 },
  { nome: '07. Impermeabilização e Isolamentos', unidade: 'm²', startPct: 0.52, endPct: 0.66 },
  { nome: '08. Instalações Hidrossanitárias e Gás', unidade: 'vb', startPct: 0.48, endPct: 0.72 },
  { nome: '09. Instalações Elétricas, Automação e Climatização', unidade: 'vb', startPct: 0.5, endPct: 0.78 },
  { nome: '10. Esquadrias, Vidros e Serralheria', unidade: 'm²', startPct: 0.62, endPct: 0.82 },
  { nome: '11. Revestimentos de Parede e Teto (Reboco e Gesso)', unidade: 'm²', startPct: 0.58, endPct: 0.78 },
  { nome: '12. Pisos, Porcelanatos e Pedras Naturais', unidade: 'm²', startPct: 0.7, endPct: 0.88 },
  { nome: '13. Louças, Metais, Bancadas e Marcenaria Fixa', unidade: 'un', startPct: 0.78, endPct: 0.94 },
  { nome: '14. Pintura Interna, Externa e Texturas', unidade: 'm²', startPct: 0.82, endPct: 0.95 },
  { nome: '15. Paisagismo, Área Externa e Piscina', unidade: 'm²', startPct: 0.84, endPct: 0.97 },
  { nome: '16. Limpeza Pós-Obra, Comissionamento e Entrega', unidade: 'vb', startPct: 0.94, endPct: 1 },
];

export function createHighEndStandardEtapas(startISO: string, endISO: string): Etapa[] {
  const startMs = new Date(startISO).getTime();
  const endMs = new Date(endISO).getTime();
  const baseStart = Number.isNaN(startMs) ? Date.now() : startMs;
  const baseEnd = Number.isNaN(endMs) || endMs <= baseStart ? baseStart + 180 * 86400000 : endMs;
  const span = baseEnd - baseStart;

  return HIGH_END_STAGE_TEMPLATES.map((tpl, idx) => {
    const s = new Date(baseStart + span * tpl.startPct).toISOString().split('T')[0];
    const e = new Date(baseStart + span * tpl.endPct).toISOString().split('T')[0];
    return {
      id: `etp_std_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 5)}`,
      nome: tpl.nome,
      unidade: tpl.unidade,
      metragemPrevista: 0,
      metragemExecutada: 0,
      valorOrcado: 0,
      dataInicio: s,
      dataFim: e,
      responsavel: '',
      status: 'nao_iniciada',
    };
  });
}

export function createDefaultProjectAccounts(suffix = ''): ProjectAccounts {
  return {
    construtor: {
      role: 'construtor',
      username: `construtor${suffix}`,
      password: '123',
      ativo: true,
    },
    cliente: {
      role: 'cliente',
      username: `cliente${suffix}`,
      password: '123',
      ativo: true,
    },
    visitante: {
      role: 'visitante',
      username: `visitante${suffix}`,
      password: '123',
      ativo: false,
      expiraEm: '',
      observacoes: 'Acesso panorâmico e envio de propostas/portfólio configurado pelo gestor',
    },
  };
}

export function createDefaultProjectProfiles(): ProjectProfiles {
  return {
    construtor: {
      nome: '',
      email: '',
      telefone: '',
      cargo: 'Construtor / Mestre de Obras',
      documentoProfissional: '',
      empresa: '',
      avatarUrl: '',
    },
    cliente: {
      nome: '',
      email: '',
      telefone: '',
      cargo: 'Cliente / Proprietário',
      documentoProfissional: '',
      empresa: '',
      avatarUrl: '',
    },
    visitante: {
      nome: 'Visitante',
      email: '',
      telefone: '',
      cargo: 'Empresa / Visitante Convidado',
      documentoProfissional: '',
      empresa: '',
      avatarUrl: '',
    },
  };
}

export function createEmptyVisitanteEmpresa(): VisitanteEmpresaCadastro {
  return {
    razaoSocial: '',
    cnpj: '',
    responsavel: '',
    telefone: '',
    email: '',
    especialidade: '',
    cidade: '',
    observacoes: '',
  };
}

export function createEmptyProject(overrides?: Partial<ObraProject>, suffix = ''): ObraProject {
  const start = todayISO();
  const endDate = new Date();
  endDate.setMonth(endDate.getMonth() + 6);
  const end = endDate.toISOString().split('T')[0];

  return {
    id: `obra_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    nome: 'Obra Principal',
    endereco: '',
    clienteNome: '',
    clienteWhatsapp: '',
    mestreWhatsapp: '',
    responsavelTecnico: '',
    areaTotalPrevista: 0,
    orcamentoTotalPrevisto: 0,
    dataInicio: start,
    dataPrevisaoFim: end,
    capaUrl: COVER_IMAGE_URL,
    etapas: overrides?.etapas ?? createHighEndStandardEtapas(start, end),
    financeiro: [],
    compras: [],
    documentosCompra: [],
    diarios: [],
    fotos: [],
    galeriaFotos: [],
    estoque: [],
    perdas: [],
    assinaturas: [],
    colaboradores: [],
    diasParados: [],
    autoReportConfig: {
      ativo: true,
      frequencia: 'semanal',
      diaEnvio: 'Sexta-feira às 17:00',
      enviarWhatsApp: true,
      enviarPortalCliente: true,
      exigirAssinaturaDigital: true,
    },
    pushPreferences: {
      browserEnabled: false,
      alertaEtapaAtrasada: true,
      alertaEstoqueMinimo: true,
      alertaDesvioFinanceiro: true,
      alertaPerdaRetrabalho: true,
      alertaAssinaturaPendente: true,
    },
    projectAccounts: createDefaultProjectAccounts(suffix),
    projectProfiles: createDefaultProjectProfiles(),
    visitanteEmpresa: createEmptyVisitanteEmpresa(),
    visitanteEnvios: [],
    apenasGestorEditaDiario: true,
    ...overrides,
  };
}

export const DEFAULT_APP_SETTINGS: AppSettings = {
  language: 'pt',
  themeMode: 'light',
  accentColor: 'blue',
  fontFamily: 'jakarta',
  layoutMode: 'auto',
};

export const DEFAULT_GESTOR_PROFILE: UserProfile = {
  nome: '',
  email: '',
  telefone: '',
  cargo: 'Gestor de Obras',
  documentoProfissional: '',
  empresa: '',
  avatarUrl: '',
};

export const DEFAULT_GESTOR_ACCOUNT: AuthAccount = {
  role: 'gestor',
  username: 'gestor',
  password: '123',
  ativo: true,
};

interface PersistedState {
  projects: ObraProject[];
  activeProjectId: string;
  activeRole: UserRole;
  loggedInRole?: UserRole | null;
  loggedInProjectId?: string | null;
  permissions: RolePermissions;
  fornecedores: Fornecedor[];
  readAlertIds: string[];
  comprasClienteEnabledV2?: boolean;
  gestorProfile?: UserProfile;
  gestorAccount?: AuthAccount;
  // Legacy fields kept optional for clean localStorage migration
  userProfiles?: Record<UserRole, UserProfile>;
  authAccounts?: Record<UserRole, AuthAccount>;
  appSettings?: AppSettings;
}

const STORAGE_KEY = 'maisobra_saas_v1';
const LEGACY_STORAGE_KEY = 'vertice_obra_saas_v1';

function loadInitialState(): PersistedState {
  if (typeof window !== 'undefined') {
    try {
      const raw =
        window.localStorage.getItem(STORAGE_KEY) ||
        window.localStorage.getItem(LEGACY_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as PersistedState;
        if (parsed && Array.isArray(parsed.projects) && parsed.projects.length > 0) {
          const clienteCompras = parsed.comprasClienteEnabledV2
            ? parsed.permissions?.cliente?.verCompras ?? true
            : true;

          const legacyAccounts = parsed.authAccounts;
          const legacyProfiles = parsed.userProfiles;

          return {
            ...parsed,
            loggedInRole: parsed.loggedInRole ?? null,
            loggedInProjectId: parsed.loggedInProjectId ?? null,
            comprasClienteEnabledV2: true,
            projects: parsed.projects.map((proj, idx) => {
              const suffix = idx === 0 ? '' : String(idx + 1);
              const defAcc = createDefaultProjectAccounts(suffix);
              const defProf = createDefaultProjectProfiles();
              return {
                ...proj,
                documentosCompra: Array.isArray(proj.documentosCompra) ? proj.documentosCompra : [],
                galeriaFotos: Array.isArray(proj.galeriaFotos) ? proj.galeriaFotos : [],
                colaboradores: Array.isArray(proj.colaboradores) ? proj.colaboradores : [],
                diasParados: Array.isArray(proj.diasParados) ? proj.diasParados : [],
                visitanteEmpresa: {
                  ...createEmptyVisitanteEmpresa(),
                  ...(proj.visitanteEmpresa || {}),
                },
                visitanteEnvios: Array.isArray(proj.visitanteEnvios) ? proj.visitanteEnvios : [],
                apenasGestorEditaDiario: proj.apenasGestorEditaDiario ?? true,
                projectAccounts: {
                  construtor: {
                    ...defAcc.construtor,
                    ...(idx === 0 && legacyAccounts?.construtor ? legacyAccounts.construtor : {}),
                    ...(proj.projectAccounts?.construtor || {}),
                    role: 'construtor',
                  },
                  cliente: {
                    ...defAcc.cliente,
                    ...(idx === 0 && legacyAccounts?.cliente ? legacyAccounts.cliente : {}),
                    ...(proj.projectAccounts?.cliente || {}),
                    role: 'cliente',
                  },
                  visitante: {
                    ...defAcc.visitante,
                    ...(idx === 0 && legacyAccounts?.visitante ? legacyAccounts.visitante : {}),
                    ...(proj.projectAccounts?.visitante || {}),
                    role: 'visitante',
                  },
                },
                projectProfiles: {
                  construtor: {
                    ...defProf.construtor,
                    ...(idx === 0 && legacyProfiles?.construtor ? legacyProfiles.construtor : {}),
                    ...(proj.projectProfiles?.construtor || {}),
                  },
                  cliente: {
                    ...defProf.cliente,
                    ...(idx === 0 && legacyProfiles?.cliente ? legacyProfiles.cliente : {}),
                    ...(proj.projectProfiles?.cliente || {}),
                  },
                  visitante: {
                    ...defProf.visitante,
                    ...(idx === 0 && legacyProfiles?.visitante ? legacyProfiles.visitante : {}),
                    ...(proj.projectProfiles?.visitante || {}),
                  },
                },
              };
            }),
            permissions: {
              gestor: { ...DEFAULT_PERMISSIONS.gestor, ...parsed.permissions?.gestor, gerenciarPermissoes: true },
              construtor: { ...DEFAULT_PERMISSIONS.construtor, ...parsed.permissions?.construtor },
              cliente: {
                ...DEFAULT_PERMISSIONS.cliente,
                ...parsed.permissions?.cliente,
                verCompras: clienteCompras,
              },
              visitante: { ...DEFAULT_PERMISSIONS.visitante, ...parsed.permissions?.visitante },
            },
            fornecedores: Array.isArray(parsed.fornecedores) ? parsed.fornecedores : [],
            readAlertIds: Array.isArray(parsed.readAlertIds) ? parsed.readAlertIds : [],
            gestorProfile: {
              ...DEFAULT_GESTOR_PROFILE,
              ...(legacyProfiles?.gestor || {}),
              ...(parsed.gestorProfile || {}),
            },
            gestorAccount: {
              ...DEFAULT_GESTOR_ACCOUNT,
              ...(legacyAccounts?.gestor || {}),
              ...(parsed.gestorAccount || {}),
              role: 'gestor',
            },
            appSettings: { ...DEFAULT_APP_SETTINGS, ...parsed.appSettings },
          };
        }
      }
    } catch {
      // Fallback to clean initial state
    }
  }
  const initialProject = createEmptyProject();
  return {
    projects: [initialProject],
    activeProjectId: initialProject.id,
    activeRole: 'gestor',
    loggedInRole: null,
    loggedInProjectId: null,
    permissions: DEFAULT_PERMISSIONS,
    fornecedores: [],
    readAlertIds: [],
    comprasClienteEnabledV2: true,
    gestorProfile: DEFAULT_GESTOR_PROFILE,
    gestorAccount: DEFAULT_GESTOR_ACCOUNT,
    appSettings: DEFAULT_APP_SETTINGS,
  };
}

function mergeRemoteSnapshot(
  prev: PersistedState,
  remote: RemoteWorkspaceSnapshot,
  userEmail?: string,
  userName?: string
): PersistedState {
  const projects =
    remote.projects.length > 0
      ? remote.projects.map((proj, idx) => {
          const suffix = idx === 0 ? '' : String(idx + 1);
          const defAcc = createDefaultProjectAccounts(suffix);
          const defProf = createDefaultProjectProfiles();
          return {
            ...proj,
            documentosCompra: Array.isArray(proj.documentosCompra) ? proj.documentosCompra : [],
            galeriaFotos: Array.isArray(proj.galeriaFotos) ? proj.galeriaFotos : [],
            colaboradores: Array.isArray(proj.colaboradores) ? proj.colaboradores : [],
            diasParados: Array.isArray(proj.diasParados) ? proj.diasParados : [],
            visitanteEmpresa: {
              ...createEmptyVisitanteEmpresa(),
              ...(proj.visitanteEmpresa || {}),
            },
            visitanteEnvios: Array.isArray(proj.visitanteEnvios) ? proj.visitanteEnvios : [],
            apenasGestorEditaDiario: proj.apenasGestorEditaDiario ?? true,
            projectAccounts: {
              construtor: { ...defAcc.construtor, ...(proj.projectAccounts?.construtor || {}), role: 'construtor' as const },
              cliente: { ...defAcc.cliente, ...(proj.projectAccounts?.cliente || {}), role: 'cliente' as const },
              visitante: { ...defAcc.visitante, ...(proj.projectAccounts?.visitante || {}), role: 'visitante' as const },
            },
            projectProfiles: {
              construtor: { ...defProf.construtor, ...(proj.projectProfiles?.construtor || {}) },
              cliente: { ...defProf.cliente, ...(proj.projectProfiles?.cliente || {}) },
              visitante: { ...defProf.visitante, ...(proj.projectProfiles?.visitante || {}) },
            },
          };
        })
      : prev.projects;

  const activeProjectId =
    remote.activeProjectId && projects.some((p) => p.id === remote.activeProjectId)
      ? remote.activeProjectId
      : projects[0]?.id ?? prev.activeProjectId;

  return {
    ...prev,
    projects,
    activeProjectId,
    permissions: remote.permissions
      ? {
          gestor: { ...DEFAULT_PERMISSIONS.gestor, ...remote.permissions.gestor, gerenciarPermissoes: true },
          construtor: { ...DEFAULT_PERMISSIONS.construtor, ...remote.permissions.construtor },
          cliente: { ...DEFAULT_PERMISSIONS.cliente, ...remote.permissions.cliente },
          visitante: { ...DEFAULT_PERMISSIONS.visitante, ...remote.permissions.visitante },
        }
      : prev.permissions,
    fornecedores: remote.fornecedores.length > 0 ? remote.fornecedores : prev.fornecedores,
    readAlertIds: remote.readAlertIds.length > 0 ? remote.readAlertIds : prev.readAlertIds,
    gestorProfile: {
      ...DEFAULT_GESTOR_PROFILE,
      ...(prev.gestorProfile || {}),
      ...(remote.gestorProfile || {}),
      email: remote.gestorProfile?.email || userEmail || prev.gestorProfile?.email || '',
      nome: remote.gestorProfile?.nome || userName || prev.gestorProfile?.nome || '',
    },
    gestorAccount: {
      ...DEFAULT_GESTOR_ACCOUNT,
      ...(prev.gestorAccount || {}),
      ...(remote.gestorAccount || {}),
      role: 'gestor',
    },
    appSettings: {
      ...DEFAULT_APP_SETTINGS,
      ...(prev.appSettings || {}),
      ...(remote.appSettings || {}),
    },
  };
}

export function useObraStore() {
  const [state, setState] = useState<PersistedState>(loadInitialState);
  const [supabaseUserId, setSupabaseUserId] = useState<string | null>(null);
  const [supabaseUserEmail, setSupabaseUserEmail] = useState<string | null>(null);
  const [supabaseHealth, setSupabaseHealth] = useState<SupabaseHealthResult | null>(null);
  const [supabaseSyncState, setSupabaseSyncState] = useState<'idle' | 'syncing' | 'synced' | 'error'>('idle');
  const [supabaseLastSyncAt, setSupabaseLastSyncAt] = useState<string | null>(null);
  const [supabaseLastError, setSupabaseLastError] = useState<string | null>(null);
  const remoteHydratedRef = useRef<boolean>(false);

  const refreshSupabaseHealth = useCallback(async () => {
    const res = await checkSupabaseHealth();
    setSupabaseHealth(res);
    if (res.error) {
      setSupabaseLastError(res.error);
    } else {
      setSupabaseLastError(null);
    }
    return res;
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota errors cleanly
    }
  }, [state]);

  // Hydrate existing Supabase Auth session, check schema health, and load workspace on mount
  useEffect(() => {
    let active = true;
    void refreshSupabaseHealth();

    const client = supabase;
    if (!isSupabaseConfigured || !client) {
      remoteHydratedRef.current = true;
      return () => {
        active = false;
      };
    }

    const hydrateSession = async () => {
      const { data } = await client.auth.getSession();
      const user = data.session?.user;
      if (!active || !user) {
        remoteHydratedRef.current = true;
        return;
      }

      setSupabaseUserId(user.id);
      setSupabaseUserEmail(user.email ?? null);
      const remote = await fetchWorkspaceFromSupabase(user.id);
      if (!active) return;

      const metaName = typeof user.user_metadata?.full_name === 'string' ? user.user_metadata.full_name : '';
      setState((prev) => {
        const merged = remote ? mergeRemoteSnapshot(prev, remote, user.email, metaName) : prev;
        return {
          ...merged,
          loggedInRole: prev.loggedInRole ?? 'gestor',
          activeRole: prev.loggedInRole ?? 'gestor',
        };
      });
      remoteHydratedRef.current = true;
    };

    void hydrateSession();

    const { data: subscription } = client.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      if (event === 'SIGNED_OUT' || !session?.user) {
        setSupabaseUserId(null);
        setSupabaseUserEmail(null);
      } else if (session?.user) {
        setSupabaseUserId(session.user.id);
        setSupabaseUserEmail(session.user.email ?? null);
      }
    });

    return () => {
      active = false;
      subscription.subscription.unsubscribe();
    };
  }, [refreshSupabaseHealth]);

  const performSyncToSupabase = useCallback(
    async (userId: string, snapshot: PersistedState) => {
      setSupabaseSyncState('syncing');
      const res = await syncWorkspaceToSupabase(userId, {
        projects: snapshot.projects,
        activeProjectId: snapshot.activeProjectId,
        permissions: snapshot.permissions,
        fornecedores: snapshot.fornecedores,
        readAlertIds: snapshot.readAlertIds,
        gestorProfile: snapshot.gestorProfile ?? DEFAULT_GESTOR_PROFILE,
        gestorAccount: snapshot.gestorAccount ?? DEFAULT_GESTOR_ACCOUNT,
        appSettings: snapshot.appSettings ?? DEFAULT_APP_SETTINGS,
      });
      if (res.ok) {
        setSupabaseSyncState('synced');
        setSupabaseLastSyncAt(new Date().toISOString());
        setSupabaseLastError(null);
        setSupabaseHealth((prev) =>
          prev ? { ...prev, tablesReady: true, missingTables: [], error: undefined } : prev
        );
      } else {
        setSupabaseSyncState('error');
        setSupabaseLastError(res.error || 'Erro ao sincronizar com Supabase.');
        if (res.missingTables) {
          setSupabaseHealth((prev) =>
            prev ? { ...prev, tablesReady: false } : prev
          );
        }
      }
      return res;
    },
    []
  );

  // Sync state changes to Supabase PostgreSQL when authenticated via Supabase
  useEffect(() => {
    if (!isSupabaseConfigured || !supabaseUserId || !remoteHydratedRef.current) return;

    const timer = window.setTimeout(() => {
      void performSyncToSupabase(supabaseUserId, state);
    }, 500);

    return () => window.clearTimeout(timer);
  }, [
    supabaseUserId,
    state,
    performSyncToSupabase,
  ]);

  const syncNowToSupabase = useCallback(async () => {
    const health = await refreshSupabaseHealth();
    if (!health.configured || !health.tablesReady) {
      return { ok: false, error: health.error || 'Tabelas pendentes no Supabase.' };
    }
    if (!supabaseUserId) {
      return {
        ok: false,
        error: 'Entre com sua conta de Gestor por e-mail para sincronizar os dados na nuvem.',
      };
    }
    return performSyncToSupabase(supabaseUserId, state);
  }, [refreshSupabaseHealth, supabaseUserId, performSyncToSupabase, state]);

  const loggedInRole = state.loggedInRole ?? null;
  const loggedInProjectId = state.loggedInProjectId ?? null;
  const currentRole: UserRole = loggedInRole ?? state.activeRole;

  const activeProject = useMemo(() => {
    if (loggedInRole && loggedInRole !== 'gestor' && loggedInProjectId) {
      return state.projects.find((p) => p.id === loggedInProjectId) ?? state.projects[0];
    }
    return state.projects.find((p) => p.id === state.activeProjectId) ?? state.projects[0];
  }, [state.projects, state.activeProjectId, loggedInRole, loggedInProjectId]);

  const visibleProjects = useMemo(() => {
    if (loggedInRole && loggedInRole !== 'gestor' && loggedInProjectId) {
      return [activeProject];
    }
    return state.projects;
  }, [state.projects, loggedInRole, loggedInProjectId, activeProject]);

  const rolePermissions = state.permissions[currentRole];

  const hasPermission = useCallback(
    (perm: PermissionKey) => Boolean(state.permissions[currentRole]?.[perm]),
    [state.permissions, currentRole]
  );

  const triggerBrowserPush = useCallback(
    (title: string, body: string) => {
      if (
        typeof window !== 'undefined' &&
        'Notification' in window &&
        activeProject.pushPreferences.browserEnabled &&
        Notification.permission === 'granted'
      ) {
        try {
          new Notification(title, { body });
        } catch {
          // Ignore if browser blocks background notification
        }
      }
    },
    [activeProject.pushPreferences.browserEnabled]
  );

  const updateActiveProject = useCallback(
    (updater: (proj: ObraProject) => ObraProject) => {
      setState((prev) => ({
        ...prev,
        projects: prev.projects.map((p) => (p.id === prev.activeProjectId ? updater(p) : p)),
      }));
    },
    []
  );

  const setActiveProjectId = useCallback((id: string) => {
    setState((prev) => {
      if (prev.loggedInRole && prev.loggedInRole !== 'gestor') {
        return prev;
      }
      return { ...prev, activeProjectId: id };
    });
  }, []);

  const createProject = useCallback((data: Partial<ObraProject>) => {
    let createdRef: ObraProject | null = null;
    setState((prev) => {
      const suffix = String(prev.projects.length + 1);
      const newProj = createEmptyProject(data, suffix);
      createdRef = newProj;
      return {
        ...prev,
        projects: [...prev.projects, newProj],
        activeProjectId: newProj.id,
      };
    });
    return createdRef!;
  }, []);

  const updateProjectDetails = useCallback(
    (patch: Partial<ObraProject>) => {
      updateActiveProject((p) => {
        const nextTotal =
          typeof patch.orcamentoTotalPrevisto === 'number'
            ? patch.orcamentoTotalPrevisto
            : p.orcamentoTotalPrevisto;

        const nextEtapas =
          patch.etapas ??
          (typeof patch.orcamentoTotalPrevisto === 'number'
            ? p.etapas.map((e) =>
                typeof e.percentualOrcamento === 'number' && e.percentualOrcamento > 0
                  ? {
                      ...e,
                      valorOrcado: Math.round(((nextTotal * e.percentualOrcamento) / 100) * 100) / 100,
                    }
                  : e
              )
            : p.etapas);

        const nextLaborCost =
          patch.custoEstimadoMaoDeObra !== undefined
            ? patch.custoEstimadoMaoDeObra
            : typeof patch.orcamentoTotalPrevisto === 'number' &&
                typeof p.percentualMaoDeObra === 'number' &&
                p.percentualMaoDeObra > 0
              ? Math.round(((nextTotal * p.percentualMaoDeObra) / 100) * 100) / 100
              : p.custoEstimadoMaoDeObra;

        return {
          ...p,
          ...patch,
          etapas: nextEtapas,
          custoEstimadoMaoDeObra: nextLaborCost,
        };
      });
    },
    [updateActiveProject]
  );

  const toggleArchiveProject = useCallback((id: string) => {
    setState((prev) => {
      const target = prev.projects.find((p) => p.id === id);
      if (!target) return prev;
      const nextArchived = !target.arquivada;
      const updatedProjects = prev.projects.map((p) =>
        p.id === id
          ? {
              ...p,
              arquivada: nextArchived,
              arquivadaEm: nextArchived ? new Date().toISOString() : undefined,
            }
          : p
      );
      let nextActiveId = prev.activeProjectId;
      if (nextArchived && prev.activeProjectId === id) {
        const anotherActive = updatedProjects.find((p) => !p.arquivada && p.id !== id);
        if (anotherActive) {
          nextActiveId = anotherActive.id;
        }
      }
      return {
        ...prev,
        projects: updatedProjects,
        activeProjectId: nextActiveId,
      };
    });
  }, []);

  const deleteProject = useCallback(
    (id: string) => {
      if (supabaseUserId) {
        void deleteObraFromSupabase(supabaseUserId, id);
      }
      setState((prev) => {
        const remaining = prev.projects.filter((p) => p.id !== id);
        if (remaining.length === 0) {
          const fresh = createEmptyProject();
          return {
            ...prev,
            projects: [fresh],
            activeProjectId: fresh.id,
          };
        }
        const nextActive =
          prev.activeProjectId === id
            ? remaining.find((p) => !p.arquivada) ?? remaining[0]
            : remaining.find((p) => p.id === prev.activeProjectId) ?? remaining[0];
        return {
          ...prev,
          projects: remaining,
          activeProjectId: nextActive.id,
        };
      });
    },
    [supabaseUserId]
  );

  const togglePermission = useCallback((role: UserRole, perm: PermissionKey) => {
    if (role === 'gestor' && perm === 'gerenciarPermissoes') return;
    setState((prev) => ({
      ...prev,
      permissions: {
        ...prev.permissions,
        [role]: {
          ...prev.permissions[role],
          [perm]: !prev.permissions[role][perm],
        },
      },
    }));
  }, []);

  const resetPermissions = useCallback(() => {
    setState((prev) => ({ ...prev, permissions: DEFAULT_PERMISSIONS }));
  }, []);

  const gestorProfile = state.gestorProfile ?? DEFAULT_GESTOR_PROFILE;
  const gestorAccount = state.gestorAccount ?? DEFAULT_GESTOR_ACCOUNT;
  const activeUserProfile: UserProfile =
    currentRole === 'gestor'
      ? gestorProfile
      : activeProject.projectProfiles?.[currentRole] ?? createDefaultProjectProfiles()[currentRole];

  const activeAuthAccount: AuthAccount =
    currentRole === 'gestor'
      ? gestorAccount
      : activeProject.projectAccounts?.[currentRole] ?? createDefaultProjectAccounts()[currentRole];

  const appSettings = state.appSettings ?? DEFAULT_APP_SETTINGS;

  const login = useCallback(
    async (
      identifier: string,
      password: string,
      expectedRole?: UserRole
    ): Promise<{ ok: boolean; error?: string; role?: UserRole; projectId?: string }> => {
      const normalized = identifier.trim().toLowerCase();
      if (!normalized || !password) {
        return { ok: false, error: 'Informe usuário/e-mail e senha.' };
      }

      // 0. If Supabase is configured and identifier is an email, try Supabase Auth for Gestor
      if (isSupabaseConfigured && normalized.includes('@') && (!expectedRole || expectedRole === 'gestor')) {
        const sbRes = await signInSupabaseEmail(identifier, password);
        if (sbRes.user) {
          const user = sbRes.user;
          setSupabaseUserId(user.id);
          setSupabaseUserEmail(user.email ?? identifier.trim());
          const remote = await fetchWorkspaceFromSupabase(user.id);
          const metaName =
            typeof user.user_metadata?.full_name === 'string' ? user.user_metadata.full_name : '';

          setState((prev) => {
            const merged = remote ? mergeRemoteSnapshot(prev, remote, user.email, metaName) : prev;
            const nextState: PersistedState = {
              ...merged,
              gestorProfile: {
                ...(merged.gestorProfile ?? DEFAULT_GESTOR_PROFILE),
                email: merged.gestorProfile?.email || user.email || identifier.trim(),
                nome: merged.gestorProfile?.nome || metaName,
              },
              loggedInRole: 'gestor',
              loggedInProjectId: null,
              activeRole: 'gestor',
            };
            if (!remote) {
              void performSyncToSupabase(user.id, nextState);
            }
            return nextState;
          });
          remoteHydratedRef.current = true;
          return { ok: true, role: 'gestor' };
        }
        if (sbRes.error && /email not confirmed/i.test(sbRes.error)) {
          return {
            ok: false,
            error: 'Confirme seu e-mail no link enviado pelo Supabase antes de entrar.',
          };
        }
      }

      // 1. Check Gestor login
      const gAcc = state.gestorAccount ?? DEFAULT_GESTOR_ACCOUNT;
      const gProf = state.gestorProfile ?? DEFAULT_GESTOR_PROFILE;
      const matchGestor =
        (gAcc.username.trim().toLowerCase() === normalized ||
          (gProf.email && gProf.email.trim().toLowerCase() === normalized)) &&
        gAcc.password === password;

      if (matchGestor) {
        if (expectedRole && expectedRole !== 'gestor') {
          return {
            ok: false,
            error: 'Estas credenciais pertencem ao portal Gestor. Selecione Gestor acima.',
          };
        }
        if (!gAcc.ativo) {
          return { ok: false, error: 'Conta do gestor desativada.' };
        }
        setState((prev) => ({
          ...prev,
          loggedInRole: 'gestor',
          loggedInProjectId: null,
          activeRole: 'gestor',
        }));
        return { ok: true, role: 'gestor' };
      }

      // 2. Check per-project linked accounts (construtor, cliente, visitante), prioritizing expectedRole first
      const allProjectRoles: ('construtor' | 'cliente' | 'visitante')[] = [
        'construtor',
        'cliente',
        'visitante',
      ];
      const orderedRoles =
        expectedRole && expectedRole !== 'gestor'
          ? [expectedRole, ...allProjectRoles.filter((r) => r !== expectedRole)]
          : allProjectRoles;

      let mismatchedRole: ('construtor' | 'cliente' | 'visitante') | null = null;

      for (const role of orderedRoles) {
        for (const proj of state.projects) {
          const pAccounts = proj.projectAccounts ?? createDefaultProjectAccounts();
          const pProfiles = proj.projectProfiles ?? createDefaultProjectProfiles();
          const acc = pAccounts[role];
          const prof = pProfiles[role];
          const matchUser =
            acc.username.trim().toLowerCase() === normalized ||
            (prof.email && prof.email.trim().toLowerCase() === normalized);

          if (matchUser && acc.password === password) {
            if (expectedRole && expectedRole !== role) {
              mismatchedRole = role;
              continue;
            }
            if (!acc.ativo) {
              return {
                ok: false,
                error:
                  role === 'visitante'
                    ? 'O portal de visitante desta obra não está habilitado pelo gestor.'
                    : 'Este acesso está desativado pelo gestor da obra.',
              };
            }
            if (acc.expiraEm && acc.expiraEm < todayISO()) {
              return {
                ok: false,
                error: 'O acesso temporário expirou. Solicite renovação ao gestor.',
              };
            }

            setState((prev) => ({
              ...prev,
              loggedInRole: role,
              loggedInProjectId: proj.id,
              activeProjectId: proj.id,
              activeRole: role,
            }));
            return { ok: true, role, projectId: proj.id };
          }
        }
      }

      if (mismatchedRole) {
        const labelMap: Record<'construtor' | 'cliente' | 'visitante', string> = {
          construtor: 'Construtor',
          cliente: 'Cliente',
          visitante: 'Visitante',
        };
        return {
          ok: false,
          error: `Estas credenciais pertencem ao portal ${labelMap[mismatchedRole]}. Selecione ${labelMap[mismatchedRole]} acima.`,
        };
      }

      return { ok: false, error: 'Usuário ou senha inválidos.' };
    },
    [state.gestorAccount, state.gestorProfile, state.projects]
  );

  const registerSupabaseAccount = useCallback(
    async (
      fullName: string,
      email: string,
      password: string
    ): Promise<{ ok: boolean; needsEmailConfirm?: boolean; error?: string }> => {
      if (!isSupabaseConfigured) {
        return {
          ok: false,
          error: 'Configure VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY no arquivo .env para criar contas.',
        };
      }
      if (!email.trim() || password.length < 6) {
        return {
          ok: false,
          error: 'Informe um e-mail válido e senha com pelo menos 6 caracteres.',
        };
      }
      const res = await signUpSupabaseEmail(email, password, fullName);
      if (res.error) {
        return { ok: false, error: res.error };
      }
      if (res.needsEmailConfirm) {
        return { ok: true, needsEmailConfirm: true };
      }
      if (res.user) {
        const user = res.user;
        setSupabaseUserId(user.id);
        setSupabaseUserEmail(user.email ?? email.trim());
        setState((prev) => {
          const nextState: PersistedState = {
            ...prev,
            gestorProfile: {
              ...(prev.gestorProfile ?? DEFAULT_GESTOR_PROFILE),
              nome: fullName.trim() || prev.gestorProfile?.nome || '',
              email: email.trim(),
            },
            loggedInRole: 'gestor',
            loggedInProjectId: null,
            activeRole: 'gestor',
          };
          void performSyncToSupabase(user.id, nextState);
          return nextState;
        });
        remoteHydratedRef.current = true;
      }
      return { ok: true };
    },
    [performSyncToSupabase]
  );

  const logout = useCallback(() => {
    setSupabaseUserId(null);
    setSupabaseUserEmail(null);
    void signOutSupabase();
    setState((prev) => ({
      ...prev,
      loggedInRole: null,
      loggedInProjectId: null,
    }));
  }, []);

  const changeOwnPassword = useCallback(
    (currentPassword: string, newPassword: string): { ok: boolean; error?: string } => {
      if (!newPassword.trim() || newPassword.trim().length < 3) {
        return { ok: false, error: 'A nova senha deve ter pelo menos 3 caracteres.' };
      }

      const role = state.loggedInRole;
      if (!role) return { ok: false, error: 'Usuário não autenticado.' };
      if (role === 'visitante') {
        return { ok: false, error: 'O usuário visitante não tem permissão para alterar a senha.' };
      }

      if (role === 'gestor') {
        const gAcc = state.gestorAccount ?? DEFAULT_GESTOR_ACCOUNT;
        if (!supabaseUserId && gAcc.password !== currentPassword) {
          return { ok: false, error: 'Senha atual incorreta.' };
        }
        if (supabaseUserId) {
          void updateSupabaseUserPassword(newPassword.trim());
        }
        setState((prev) => ({
          ...prev,
          gestorAccount: { ...(prev.gestorAccount ?? DEFAULT_GESTOR_ACCOUNT), password: newPassword.trim() },
        }));
        return { ok: true };
      }

      const targetProjId = state.loggedInProjectId ?? state.activeProjectId;
      const targetProj = state.projects.find((p) => p.id === targetProjId);
      if (!targetProj) return { ok: false, error: 'Obra não encontrada.' };

      const acc = targetProj.projectAccounts?.[role];
      if (!acc || acc.password !== currentPassword) {
        return { ok: false, error: 'Senha atual incorreta.' };
      }

      setState((prev) => ({
        ...prev,
        projects: prev.projects.map((p) =>
          p.id === targetProjId
            ? {
                ...p,
                projectAccounts: {
                  ...p.projectAccounts,
                  [role]: { ...p.projectAccounts[role], password: newPassword.trim() },
                },
              }
            : p
        ),
      }));
      return { ok: true };
    },
    [state.loggedInRole, state.loggedInProjectId, state.activeProjectId, state.gestorAccount, state.projects, supabaseUserId]
  );

  const updateProjectAuthAccount = useCallback(
    (role: 'construtor' | 'cliente' | 'visitante', patch: Partial<AuthAccount>) => {
      updateActiveProject((p) => ({
        ...p,
        projectAccounts: {
          ...p.projectAccounts,
          [role]: { ...p.projectAccounts[role], ...patch, role },
        },
      }));
    },
    [updateActiveProject]
  );

  const updateProjectRoleProfile = useCallback(
    (role: 'construtor' | 'cliente' | 'visitante', patch: Partial<UserProfile>) => {
      updateActiveProject((p) => ({
        ...p,
        projectProfiles: {
          ...p.projectProfiles,
          [role]: { ...p.projectProfiles[role], ...patch },
        },
      }));
    },
    [updateActiveProject]
  );

  const updateGestorAccount = useCallback((patch: Partial<AuthAccount>) => {
    setState((prev) => ({
      ...prev,
      gestorAccount: { ...(prev.gestorAccount ?? DEFAULT_GESTOR_ACCOUNT), ...patch, role: 'gestor' },
    }));
  }, []);

  const updateUserProfile = useCallback(
    (patch: Partial<UserProfile>) => {
      setState((prev) => {
        const role = prev.loggedInRole ?? prev.activeRole;
        if (role === 'gestor') {
          return {
            ...prev,
            gestorProfile: { ...(prev.gestorProfile ?? DEFAULT_GESTOR_PROFILE), ...patch },
          };
        }
        const targetProjId = prev.loggedInProjectId ?? prev.activeProjectId;
        return {
          ...prev,
          projects: prev.projects.map((p) =>
            p.id === targetProjId
              ? {
                  ...p,
                  projectProfiles: {
                    ...p.projectProfiles,
                    [role]: { ...p.projectProfiles[role], ...patch },
                  },
                }
              : p
          ),
        };
      });
    },
    []
  );

  const updateVisitanteEmpresa = useCallback(
    (data: VisitanteEmpresaCadastro) => {
      updateActiveProject((p) => ({
        ...p,
        visitanteEmpresa: {
          ...data,
          atualizadoEm: new Date().toISOString(),
        },
        projectProfiles: {
          ...p.projectProfiles,
          visitante: {
            ...p.projectProfiles.visitante,
            nome: data.responsavel || data.razaoSocial || p.projectProfiles.visitante.nome,
            empresa: data.razaoSocial,
            documentoProfissional: data.cnpj,
            telefone: data.telefone,
            email: data.email,
          },
        },
      }));
    },
    [updateActiveProject]
  );

  const addVisitanteEnvio = useCallback(
    (item: Omit<VisitanteEnvioItem, 'id' | 'criadoEm'>) => {
      const created: VisitanteEnvioItem = {
        ...item,
        categoria:
          item.categoria?.trim() ||
          item.empresaSnapshot?.especialidade?.trim() ||
          'Outros / Geral',
        status: item.status ?? 'recebida',
        id: `venv_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        criadoEm: new Date().toISOString(),
      };
      updateActiveProject((p) => ({
        ...p,
        visitanteEnvios: [created, ...(p.visitanteEnvios || [])],
      }));
      return created;
    },
    [updateActiveProject]
  );

  const updateVisitanteEnvio = useCallback(
    (id: string, patch: Partial<VisitanteEnvioItem>) => {
      updateActiveProject((p) => ({
        ...p,
        visitanteEnvios: (p.visitanteEnvios || []).map((v) =>
          v.id === id ? { ...v, ...patch } : v
        ),
      }));
    },
    [updateActiveProject]
  );

  const deleteVisitanteEnvio = useCallback(
    (id: string) => {
      updateActiveProject((p) => ({
        ...p,
        visitanteEnvios: (p.visitanteEnvios || []).filter((v) => v.id !== id),
      }));
    },
    [updateActiveProject]
  );

  const updateAppSettings = useCallback((patch: Partial<AppSettings>) => {
    setState((prev) => ({
      ...prev,
      appSettings: { ...(prev.appSettings ?? DEFAULT_APP_SETTINGS), ...patch },
    }));
  }, []);

  const resetAppSettings = useCallback(() => {
    setState((prev) => ({ ...prev, appSettings: DEFAULT_APP_SETTINGS }));
  }, []);

  // Etapas
  const addEtapa = useCallback(
    (etapa: Omit<Etapa, 'id'>) => {
      const created: Etapa = { ...etapa, id: `etp_${Date.now()}_${Math.random().toString(36).slice(2, 5)}` };
      updateActiveProject((p) => ({ ...p, etapas: [...p.etapas, created] }));
      return created;
    },
    [updateActiveProject]
  );

  const updateEtapa = useCallback(
    (id: string, patch: Partial<Etapa>) => {
      updateActiveProject((p) => ({
        ...p,
        etapas: p.etapas.map((e) => (e.id === id ? { ...e, ...patch } : e)),
      }));
    },
    [updateActiveProject]
  );

  const deleteEtapa = useCallback(
    (id: string) => {
      updateActiveProject((p) => ({
        ...p,
        etapas: p.etapas.filter((e) => e.id !== id),
      }));
    },
    [updateActiveProject]
  );

  const moveEtapa = useCallback(
    (id: string, direction: 'up' | 'down') => {
      updateActiveProject((p) => {
        const idx = p.etapas.findIndex((e) => e.id === id);
        if (idx < 0) return p;
        const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
        if (targetIdx < 0 || targetIdx >= p.etapas.length) return p;
        const copy = [...p.etapas];
        const [moved] = copy.splice(idx, 1);
        copy.splice(targetIdx, 0, moved);
        return { ...p, etapas: copy };
      });
    },
    [updateActiveProject]
  );

  const loadStandardHighEndEtapas = useCallback(() => {
    updateActiveProject((p) => {
      const start = p.dataInicio || todayISO();
      const end = p.dataPrevisaoFim || todayISO();
      const standard = createHighEndStandardEtapas(start, end);
      const existingNames = new Set(p.etapas.map((e) => e.nome.trim().toLowerCase()));
      const toAdd = standard.filter((s) => !existingNames.has(s.nome.trim().toLowerCase()));
      return { ...p, etapas: [...p.etapas, ...toAdd] };
    });
  }, [updateActiveProject]);

  // Financeiro
  const addLancamento = useCallback(
    (item: Omit<LancamentoFinanceiro, 'id'>) => {
      const created: LancamentoFinanceiro = {
        ...item,
        id: `fin_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      };
      updateActiveProject((p) => ({ ...p, financeiro: [created, ...p.financeiro] }));
      return created;
    },
    [updateActiveProject]
  );

  const updateLancamento = useCallback(
    (id: string, patch: Partial<LancamentoFinanceiro>) => {
      updateActiveProject((p) => ({
        ...p,
        financeiro: p.financeiro.map((f) => (f.id === id ? { ...f, ...patch } : f)),
      }));
    },
    [updateActiveProject]
  );

  const deleteLancamento = useCallback(
    (id: string) => {
      updateActiveProject((p) => ({
        ...p,
        financeiro: p.financeiro.filter((f) => f.id !== id),
      }));
    },
    [updateActiveProject]
  );

  // Fornecedores (global across projects)
  const addFornecedor = useCallback((fornecedor: Omit<Fornecedor, 'id'>) => {
    const created: Fornecedor = {
      ...fornecedor,
      id: `forn_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
    };
    setState((prev) => ({ ...prev, fornecedores: [created, ...prev.fornecedores] }));
    return created;
  }, []);

  const updateFornecedor = useCallback((id: string, patch: Partial<Fornecedor>) => {
    setState((prev) => ({
      ...prev,
      fornecedores: prev.fornecedores.map((f) => (f.id === id ? { ...f, ...patch } : f)),
    }));
  }, []);

  const deleteFornecedor = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      fornecedores: prev.fornecedores.filter((f) => f.id !== id),
    }));
  }, []);

  // Compras -> Alimenta Estoque automaticamente
  const applyCompraToEstoque = (
    estoqueAtual: EstoqueItem[],
    compra: CompraItem
  ): { estoque: EstoqueItem[]; estoqueItemId: string } => {
    const normalizedName = compra.material.trim().toLowerCase();
    const existingIndex = estoqueAtual.findIndex(
      (i) =>
        (compra.estoqueItemId && i.id === compra.estoqueItemId) ||
        i.material.trim().toLowerCase() === normalizedName
    );

    const movement = {
      id: `mov_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      data: compra.data || todayISO(),
      tipo: 'entrada' as const,
      quantidade: compra.quantidade,
      etapaId: compra.etapaId,
      observacao: compra.notaFiscal
        ? `Compra NF ${compra.notaFiscal}`
        : 'Entrada automática via Compras',
    };

    if (existingIndex >= 0) {
      const target = estoqueAtual[existingIndex];
      const totalQty = target.quantidadeAtual + compra.quantidade;
      const weightedCost =
        totalQty > 0
          ? (target.quantidadeAtual * target.custoUnitario +
              compra.quantidade * compra.valorUnitario) /
            totalQty
          : compra.valorUnitario;

      const updatedEstoque = estoqueAtual.map((item, idx) =>
        idx === existingIndex
          ? {
              ...item,
              quantidadeAtual: totalQty,
              custoUnitario: compra.valorUnitario > 0 ? weightedCost : item.custoUnitario,
              movimentos: [movement, ...item.movimentos],
            }
          : item
      );
      return { estoque: updatedEstoque, estoqueItemId: target.id };
    }

    const newItemId = `est_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
    const newItem: EstoqueItem = {
      id: newItemId,
      material: compra.material.trim(),
      unidade: compra.unidade,
      quantidadeAtual: compra.quantidade,
      estoqueMinimo: 0,
      custoUnitario: compra.valorUnitario,
      movimentos: [movement],
    };
    return { estoque: [newItem, ...estoqueAtual], estoqueItemId: newItemId };
  };

  const addCompra = useCallback(
    (compra: Omit<CompraItem, 'id'>) => {
      const shouldFeed =
        compra.alimentarEstoque !== false &&
        compra.status !== 'cotacao' &&
        compra.quantidade > 0;

      const created: CompraItem = {
        ...compra,
        id: `cmp_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        alimentarEstoque: compra.alimentarEstoque !== false,
        estoqueAlimentado: shouldFeed,
      };

      updateActiveProject((p) => {
        if (!shouldFeed) {
          return { ...p, compras: [created, ...p.compras] };
        }
        const { estoque, estoqueItemId } = applyCompraToEstoque(p.estoque, created);
        return {
          ...p,
          compras: [{ ...created, estoqueItemId }, ...p.compras],
          estoque,
        };
      });
      return created;
    },
    [updateActiveProject]
  );

  const updateCompra = useCallback(
    (id: string, patch: Partial<CompraItem>) => {
      updateActiveProject((p) => {
        const current = p.compras.find((c) => c.id === id);
        if (!current) return p;

        const nextCompra: CompraItem = { ...current, ...patch };
        const shouldFeedNow =
          !current.estoqueAlimentado &&
          nextCompra.alimentarEstoque !== false &&
          nextCompra.status !== 'cotacao' &&
          nextCompra.quantidade > 0;

        if (!shouldFeedNow) {
          return {
            ...p,
            compras: p.compras.map((c) => (c.id === id ? nextCompra : c)),
          };
        }

        const { estoque, estoqueItemId } = applyCompraToEstoque(p.estoque, nextCompra);
        return {
          ...p,
          compras: p.compras.map((c) =>
            c.id === id ? { ...nextCompra, estoqueAlimentado: true, estoqueItemId } : c
          ),
          estoque,
        };
      });
    },
    [updateActiveProject]
  );

  const deleteCompra = useCallback(
    (id: string) => {
      updateActiveProject((p) => {
        const target = p.compras.find((c) => c.id === id);
        let nextEstoque = p.estoque;
        if (target?.estoqueAlimentado && target.quantidade > 0) {
          nextEstoque = p.estoque.map((item) => {
            const matches =
              (target.estoqueItemId && item.id === target.estoqueItemId) ||
              item.material.trim().toLowerCase() === target.material.trim().toLowerCase();
            if (!matches) return item;
            return {
              ...item,
              quantidadeAtual: Math.max(0, item.quantidadeAtual - target.quantidade),
              movimentos: [
                {
                  id: `mov_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
                  data: todayISO(),
                  tipo: 'saida',
                  quantidade: Math.min(item.quantidadeAtual, target.quantidade),
                  etapaId: target.etapaId,
                  observacao: `Estorno por exclusão da compra (${target.material})`,
                },
                ...item.movimentos,
              ],
            };
          });
        }
        return {
          ...p,
          compras: p.compras.filter((c) => c.id !== id),
          documentosCompra: (p.documentosCompra || []).map((d) =>
            d.compraId === id ? { ...d, compraId: undefined } : d
          ),
          estoque: nextEstoque,
        };
      });
    },
    [updateActiveProject]
  );

  // Documentos de Compra (Notas Fiscais, Recibos e Romaneios)
  const addDocumentoCompra = useCallback(
    (doc: Omit<DocumentoCompraAnexo, 'id' | 'adicionadoEm'>) => {
      const created: DocumentoCompraAnexo = {
        ...doc,
        id: `doccmp_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        adicionadoEm: new Date().toISOString(),
      };
      updateActiveProject((p) => {
        const nextCompras = doc.compraId
          ? p.compras.map((c) => {
              if (c.id !== doc.compraId) return c;
              const updatedNF =
                !c.notaFiscal && doc.numero ? doc.numero : c.notaFiscal;
              const updatedTipo = c.tipoComprovante ?? doc.tipo;
              return { ...c, notaFiscal: updatedNF, tipoComprovante: updatedTipo };
            })
          : p.compras;

        return {
          ...p,
          compras: nextCompras,
          documentosCompra: [created, ...(p.documentosCompra || [])],
        };
      });
      return created;
    },
    [updateActiveProject]
  );

  const deleteDocumentoCompra = useCallback(
    (id: string) => {
      updateActiveProject((p) => ({
        ...p,
        documentosCompra: (p.documentosCompra || []).filter((d) => d.id !== id),
      }));
    },
    [updateActiveProject]
  );

  // Diario de Obra
  const addDiario = useCallback(
    (entry: Omit<DiarioEntry, 'id'>) => {
      const created: DiarioEntry = {
        ...entry,
        criadoPor: entry.criadoPor ?? currentRole,
        id: `rdo_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      };
      updateActiveProject((p) => ({ ...p, diarios: [created, ...p.diarios] }));
      return created;
    },
    [updateActiveProject, currentRole]
  );

  const updateDiario = useCallback(
    (id: string, patch: Partial<DiarioEntry>): boolean => {
      if (activeProject.apenasGestorEditaDiario !== false && currentRole !== 'gestor') {
        return false;
      }
      updateActiveProject((p) => ({
        ...p,
        diarios: p.diarios.map((d) =>
          d.id === id
            ? {
                ...d,
                ...patch,
                id: d.id,
                editadoPor: currentRole,
                editadoEm: new Date().toISOString(),
              }
            : d
        ),
      }));
      return true;
    },
    [updateActiveProject, activeProject.apenasGestorEditaDiario, currentRole]
  );

  const deleteDiario = useCallback(
    (id: string) => {
      if (activeProject.apenasGestorEditaDiario !== false && currentRole !== 'gestor') {
        return;
      }
      updateActiveProject((p) => ({
        ...p,
        diarios: p.diarios.filter((d) => d.id !== id),
      }));
    },
    [updateActiveProject, activeProject.apenasGestorEditaDiario, currentRole]
  );

  // Fotos
  const addFoto = useCallback(
    (foto: Omit<FotoRelatorio, 'id'>) => {
      const created: FotoRelatorio = {
        ...foto,
        id: `fot_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      };
      updateActiveProject((p) => ({ ...p, fotos: [created, ...p.fotos] }));
      return created;
    },
    [updateActiveProject]
  );

  const deleteFoto = useCallback(
    (id: string) => {
      updateActiveProject((p) => ({
        ...p,
        fotos: p.fotos.filter((f) => f.id !== id),
      }));
    },
    [updateActiveProject]
  );

  // Galeria de Fotos da Obra (separada dos Relatórios Fotográficos)
  const addGaleriaFoto = useCallback(
    (foto: Omit<GaleriaFotoItem, 'id'>) => {
      const created: GaleriaFotoItem = {
        ...foto,
        id: `gal_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      };
      updateActiveProject((p) => ({
        ...p,
        galeriaFotos: [created, ...(p.galeriaFotos || [])],
      }));
      return created;
    },
    [updateActiveProject]
  );

  const deleteGaleriaFoto = useCallback(
    (id: string) => {
      updateActiveProject((p) => ({
        ...p,
        galeriaFotos: (p.galeriaFotos || []).filter((g) => g.id !== id),
      }));
    },
    [updateActiveProject]
  );

  // Estoque
  const addEstoqueItem = useCallback(
    (item: Omit<EstoqueItem, 'id' | 'movimentos'>) => {
      const created: EstoqueItem = {
        ...item,
        id: `est_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        movimentos: item.quantidadeAtual > 0
          ? [
              {
                id: `mov_${Date.now()}`,
                data: todayISO(),
                tipo: 'entrada',
                quantidade: item.quantidadeAtual,
                etapaId: '',
                observacao: 'Saldo inicial cadastrado',
              },
            ]
          : [],
      };
      updateActiveProject((p) => ({ ...p, estoque: [created, ...p.estoque] }));
      if (created.quantidadeAtual <= created.estoqueMinimo) {
        triggerBrowserPush(
          `Estoque mínimo atingido: ${created.material}`,
          `Saldo atual (${created.quantidadeAtual} ${created.unidade}) está no limite mínimo.`
        );
      }
      return created;
    },
    [updateActiveProject, triggerBrowserPush]
  );

  const moveEstoque = useCallback(
    (itemId: string, tipo: 'entrada' | 'saida', quantidade: number, etapaId: string, observacao: string) => {
      updateActiveProject((p) => ({
        ...p,
        estoque: p.estoque.map((item) => {
          if (item.id !== itemId) return item;
          const nextQty = tipo === 'entrada' ? item.quantidadeAtual + quantidade : Math.max(0, item.quantidadeAtual - quantidade);
          if (nextQty <= item.estoqueMinimo) {
            triggerBrowserPush(
              `Alerta de estoque: ${item.material}`,
              `Restam ${nextQty} ${item.unidade} (mínimo: ${item.estoqueMinimo} ${item.unidade}).`
            );
          }
          return {
            ...item,
            quantidadeAtual: nextQty,
            movimentos: [
              {
                id: `mov_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
                data: todayISO(),
                tipo,
                quantidade,
                etapaId,
                observacao,
              },
              ...item.movimentos,
            ],
          };
        }),
      }));
    },
    [updateActiveProject, triggerBrowserPush]
  );

  const deleteEstoqueItem = useCallback(
    (id: string) => {
      updateActiveProject((p) => ({
        ...p,
        estoque: p.estoque.filter((e) => e.id !== id),
      }));
    },
    [updateActiveProject]
  );

  // Perdas e Retrabalhos
  const addPerda = useCallback(
    (perda: Omit<PerdaRetrabalho, 'id'>) => {
      const created: PerdaRetrabalho = {
        ...perda,
        id: `prd_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      };
      updateActiveProject((p) => ({ ...p, perdas: [created, ...p.perdas] }));
      triggerBrowserPush(
        `Nova ocorrência de ${created.tipo === 'retrabalho' ? 'Retrabalho' : 'Perda'}`,
        `${created.descricao} — impacto estimado de R$ ${created.custoEstimado.toFixed(2)}`
      );
      return created;
    },
    [updateActiveProject, triggerBrowserPush]
  );

  const togglePerdaStatus = useCallback(
    (id: string) => {
      updateActiveProject((p) => ({
        ...p,
        perdas: p.perdas.map((pr) =>
          pr.id === id ? { ...pr, status: pr.status === 'aberta' ? 'resolvida' : 'aberta' } : pr
        ),
      }));
    },
    [updateActiveProject]
  );

  const deletePerda = useCallback(
    (id: string) => {
      updateActiveProject((p) => ({
        ...p,
        perdas: p.perdas.filter((pr) => pr.id !== id),
      }));
    },
    [updateActiveProject]
  );

  // Assinaturas
  const addAssinaturaDoc = useCallback(
    (doc: Omit<DocumentoAssinatura, 'id'>) => {
      const created: DocumentoAssinatura = {
        ...doc,
        id: `doc_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      };
      updateActiveProject((p) => ({ ...p, assinaturas: [created, ...p.assinaturas] }));
      triggerBrowserPush('Documento aguardando assinatura', created.titulo);
      return created;
    },
    [updateActiveProject, triggerBrowserPush]
  );

  const signDocumento = useCallback(
    (
      id: string,
      payload: {
        assinanteNome: string;
        assinanteDocumento: string;
        assinantePerfil: UserRole;
        assinaturaDataUrl: string;
        hashVerificacao: string;
      }
    ) => {
      updateActiveProject((p) => ({
        ...p,
        assinaturas: p.assinaturas.map((d) =>
          d.id === id
            ? {
                ...d,
                status: 'assinado',
                assinadoEm: new Date().toISOString(),
                ...payload,
              }
            : d
        ),
      }));
    },
    [updateActiveProject]
  );

  const deleteAssinaturaDoc = useCallback(
    (id: string) => {
      updateActiveProject((p) => ({
        ...p,
        assinaturas: p.assinaturas.filter((d) => d.id !== id),
      }));
    },
    [updateActiveProject]
  );

  // Funcionarios & Prestadores de Servico
  const addColaborador = useCallback(
    (
      item: Omit<ColaboradorItem, 'id' | 'criadoEm' | 'faltas'> & {
        faltas?: ColaboradorFalta[];
      }
    ) => {
      const created: ColaboradorItem = {
        ...item,
        id: `col_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        faltas: Array.isArray(item.faltas) ? item.faltas : [],
        criadoEm: new Date().toISOString(),
      };
      updateActiveProject((p) => ({
        ...p,
        colaboradores: [created, ...(p.colaboradores || [])],
      }));
      return created;
    },
    [updateActiveProject]
  );

  const updateColaborador = useCallback(
    (id: string, patch: Partial<ColaboradorItem>) => {
      updateActiveProject((p) => ({
        ...p,
        colaboradores: (p.colaboradores || []).map((c) =>
          c.id === id ? { ...c, ...patch, id: c.id } : c
        ),
      }));
    },
    [updateActiveProject]
  );

  const deleteColaborador = useCallback(
    (id: string) => {
      updateActiveProject((p) => ({
        ...p,
        colaboradores: (p.colaboradores || []).filter((c) => c.id !== id),
      }));
    },
    [updateActiveProject]
  );

  const addColaboradorFalta = useCallback(
    (colaboradorId: string, falta: Omit<ColaboradorFalta, 'id'>) => {
      const createdFalta: ColaboradorFalta = {
        ...falta,
        id: `flt_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      };
      updateActiveProject((p) => ({
        ...p,
        colaboradores: (p.colaboradores || []).map((c) =>
          c.id === colaboradorId
            ? {
                ...c,
                faltas: [createdFalta, ...(c.faltas || [])].sort((a, b) =>
                  b.data.localeCompare(a.data)
                ),
              }
            : c
        ),
      }));
      return createdFalta;
    },
    [updateActiveProject]
  );

  const deleteColaboradorFalta = useCallback(
    (colaboradorId: string, faltaId: string) => {
      updateActiveProject((p) => ({
        ...p,
        colaboradores: (p.colaboradores || []).map((c) =>
          c.id === colaboradorId
            ? {
                ...c,
                faltas: (c.faltas || []).filter((f) => f.id !== faltaId),
              }
            : c
        ),
      }));
    },
    [updateActiveProject]
  );

  // Dias Parados
  const addDiaParado = useCallback(
    (item: Omit<DiaParadoItem, 'id' | 'criadoEm'>) => {
      const created: DiaParadoItem = {
        ...item,
        id: `dpar_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        criadoEm: new Date().toISOString(),
      };
      updateActiveProject((p) => ({
        ...p,
        diasParados: [created, ...(p.diasParados || [])].sort((a, b) =>
          b.data.localeCompare(a.data)
        ),
      }));
      return created;
    },
    [updateActiveProject]
  );

  const deleteDiaParado = useCallback(
    (id: string) => {
      updateActiveProject((p) => ({
        ...p,
        diasParados: (p.diasParados || []).filter((d) => d.id !== id),
      }));
    },
    [updateActiveProject]
  );

  const updateAutoReportConfig = useCallback(
    (patch: Partial<AutoReportConfig>) => {
      updateActiveProject((p) => ({
        ...p,
        autoReportConfig: { ...p.autoReportConfig, ...patch },
      }));
    },
    [updateActiveProject]
  );

  const updatePushPreferences = useCallback(
    (patch: Partial<PushPreferences>) => {
      updateActiveProject((p) => ({
        ...p,
        pushPreferences: { ...p.pushPreferences, ...patch },
      }));
    },
    [updateActiveProject]
  );

  const markAlertRead = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      readAlertIds: prev.readAlertIds.includes(id) ? prev.readAlertIds : [...prev.readAlertIds, id],
    }));
  }, []);

  const markAllAlertsRead = useCallback((ids: string[]) => {
    setState((prev) => ({
      ...prev,
      readAlertIds: Array.from(new Set([...prev.readAlertIds, ...ids])),
    }));
  }, []);

  // Computed Critical Alerts for the active project
  const criticalAlerts: CriticalAlert[] = useMemo(() => {
    const alerts: CriticalAlert[] = [];
    const today = todayISO();
    const prefs = activeProject.pushPreferences;

    if (prefs.alertaEtapaAtrasada) {
      activeProject.etapas.forEach((etp) => {
        const isOverdue = etp.status === 'atrasada' || (etp.dataFim && etp.dataFim < today && etp.status !== 'concluida');
        if (isOverdue) {
          const id = `alert_stage_${etp.id}`;
          alerts.push({
            id,
            titulo: `Etapa atrasada: ${etp.nome}`,
            mensagem: `Prazo previsto em ${etp.dataFim.split('-').reverse().join('/')}. Executado: ${etp.metragemExecutada} de ${etp.metragemPrevista} ${etp.unidade}.`,
            severidade: 'critico',
            modulo: 'cronograma',
            timestamp: etp.dataFim,
            lida: state.readAlertIds.includes(id),
          });
        }
      });
    }

    if (prefs.alertaEstoqueMinimo) {
      activeProject.estoque.forEach((item) => {
        if (item.quantidadeAtual <= item.estoqueMinimo) {
          const id = `alert_stock_${item.id}_${item.quantidadeAtual}`;
          alerts.push({
            id,
            titulo: `Estoque crítico: ${item.material}`,
            mensagem: `Saldo de ${item.quantidadeAtual} ${item.unidade} atingiu o mínimo configurado (${item.estoqueMinimo} ${item.unidade}).`,
            severidade: 'atencao',
            modulo: 'estoque',
            timestamp: today,
            lida: state.readAlertIds.includes(id),
          });
        }
      });
    }

    if (prefs.alertaDesvioFinanceiro) {
      const totalDespesas = activeProject.financeiro
        .filter((f) => f.tipo !== 'aporte')
        .reduce((acc, f) => acc + f.valor, 0);
      const orcamentoBase =
        activeProject.orcamentoTotalPrevisto > 0
          ? activeProject.orcamentoTotalPrevisto
          : activeProject.etapas.reduce((acc, e) => acc + e.valorOrcado, 0);
      if (orcamentoBase > 0 && totalDespesas > orcamentoBase) {
        const id = `alert_budget_${activeProject.id}_${Math.round(totalDespesas)}`;
        alerts.push({
          id,
          titulo: 'Orçamento previsto ultrapassado',
          mensagem: `O total lançado (${totalDespesas.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}) superou o teto previsto.`,
          severidade: 'critico',
          modulo: 'financeiro',
          timestamp: today,
          lida: state.readAlertIds.includes(id),
        });
      }
    }

    if (prefs.alertaPerdaRetrabalho) {
      activeProject.perdas
        .filter((p) => p.status === 'aberta')
        .forEach((perda) => {
          const id = `alert_loss_${perda.id}`;
          alerts.push({
            id,
            titulo: `${perda.tipo === 'retrabalho' ? 'Retrabalho pendente' : 'Perda registrada'}: ${perda.descricao}`,
            mensagem: `Custo estimado: ${perda.custoEstimado.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })} · Causa: ${perda.causaRaiz}`,
            severidade: 'atencao',
            modulo: 'perdas',
            timestamp: perda.data,
            lida: state.readAlertIds.includes(id),
          });
        });
    }

    if (prefs.alertaAssinaturaPendente) {
      activeProject.assinaturas
        .filter((a) => a.status === 'pendente')
        .forEach((doc) => {
          const id = `alert_sign_${doc.id}`;
          alerts.push({
            id,
            titulo: `Assinatura pendente: ${doc.titulo}`,
            mensagem: `${doc.tipo} aguardando validação digital (${doc.provedor}).`,
            severidade: 'info',
            modulo: 'assinaturas',
            timestamp: doc.criadoEm,
            lida: state.readAlertIds.includes(id),
          });
        });
    }

    return alerts;
  }, [activeProject, state.readAlertIds]);

  const supabaseStatus: SupabaseCloudStatus = useMemo(
    () => ({
      configured: isSupabaseConfigured,
      url: configuredSupabaseUrl,
      userEmail: supabaseUserEmail,
      isAuthenticated: Boolean(supabaseUserId),
      tablesReady: supabaseHealth ? supabaseHealth.tablesReady : null,
      missingTables: supabaseHealth?.missingTables ?? [],
      syncState: supabaseSyncState,
      lastSyncAt: supabaseLastSyncAt,
      lastError: supabaseLastError,
    }),
    [
      supabaseUserEmail,
      supabaseUserId,
      supabaseHealth,
      supabaseSyncState,
      supabaseLastSyncAt,
      supabaseLastError,
    ]
  );

  return {
    projects: visibleProjects,
    allProjects: state.projects,
    activeProject,
    activeProjectId: activeProject.id,
    activeRole: currentRole,
    loggedInRole,
    loggedInProjectId,
    gestorAccount,
    gestorProfile,
    activeUserProfile,
    activeAuthAccount,
    appSettings,
    permissions: state.permissions,
    rolePermissions,
    fornecedores: state.fornecedores,
    criticalAlerts,
    supabaseStatus,
    refreshSupabaseHealth,
    syncNowToSupabase,
    hasPermission,
    login,
    registerSupabaseAccount,
    logout,
    changeOwnPassword,
    setActiveProjectId,
    createProject,
    updateProjectDetails,
    toggleArchiveProject,
    deleteProject,
    updateGestorAccount,
    updateProjectAuthAccount,
    updateProjectRoleProfile,
    updateUserProfile,
    updateVisitanteEmpresa,
    addVisitanteEnvio,
    updateVisitanteEnvio,
    deleteVisitanteEnvio,
    updateAppSettings,
    resetAppSettings,
    togglePermission,
    resetPermissions,
    addEtapa,
    updateEtapa,
    deleteEtapa,
    moveEtapa,
    loadStandardHighEndEtapas,
    addLancamento,
    updateLancamento,
    deleteLancamento,
    addFornecedor,
    updateFornecedor,
    deleteFornecedor,
    addCompra,
    updateCompra,
    deleteCompra,
    addDocumentoCompra,
    deleteDocumentoCompra,
    addDiario,
    updateDiario,
    deleteDiario,
    addFoto,
    deleteFoto,
    addGaleriaFoto,
    deleteGaleriaFoto,
    addEstoqueItem,
    moveEstoque,
    deleteEstoqueItem,
    addPerda,
    togglePerdaStatus,
    deletePerda,
    addAssinaturaDoc,
    signDocumento,
    deleteAssinaturaDoc,
    addColaborador,
    updateColaborador,
    deleteColaborador,
    addColaboradorFalta,
    deleteColaboradorFalta,
    addDiaParado,
    deleteDiaParado,
    updateAutoReportConfig,
    updatePushPreferences,
    markAlertRead,
    markAllAlertsRead,
    triggerBrowserPush,
  };
}
