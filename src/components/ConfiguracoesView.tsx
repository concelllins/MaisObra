import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  ArchiveRestore,
  Building2,
  Camera,
  Check,
  CheckCircle2,
  Copy,
  Crown,
  Database,
  Download,
  Eye,
  EyeOff,
  Globe,
  KeyRound,
  Layout,
  Lock,
  MessageCircle,
  Monitor,
  Moon,
  Palette,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Smartphone,
  Sun,
  Tablet,
  Trash2,
  Type,
  Unlock,
  User,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  AccentColor,
  AppLanguage,
  AppSettings,
  AuthAccount,
  FontOption,
  GoogleDriveProjectConfig,
  LayoutMode,
  ObraProject,
  PermissionKey,
  PushPreferences,
  RolePermissions,
  SubscriptionState,
  TeamInviteRole,
  TeamMemberInvite,
  UserProfile,
  UserRole,
} from '../types';
import {
  getNextHigherPlan,
  getPlanDisplayName,
  hasPlanFeature,
  isSubscriptionActive,
  PaidPlanTier,
  PLAN_CONFIGS,
  PLAN_ORDER,
  SUBSCRIPTION_STATUS_LABELS,
  UsageCounts,
} from '../config/plans';
import { ROLE_LABELS_I18N, UI_COPY } from '../utils/i18n';
import {
  formatCpfCnpjBR,
  formatCurrency,
  formatNumber,
  isValidCpfCnpjLength,
} from '../utils/format';
import {
  DeviceProfile,
  getDeviceLabel,
  getRecommendedScreenProfile,
} from '../hooks/useDeviceProfile';
import { SupabaseCloudStatus } from '../store/useObraStore';
import { SUPABASE_SCHEMA_SQL, SupabaseHealthResult, SupabaseSyncResult } from '../lib/supabaseRepository';
import { computeProjectLaborSummary } from '../utils/viability';
import { PWAInstallButton } from './PWAInstallBanner';
import { PermissoesView } from './PermissoesView';
import { GoogleDriveLinkCard } from './GoogleDriveLinkCard';
import { DriveImage } from './DriveImage';
import { DriveAuthPromptModal } from './DrivePhotoDialogs';
import { useDrivePhotoUpload } from '../hooks/useDrivePhotoUpload';

interface ConfiguracoesViewProps {
  project: ObraProject;
  projects: ObraProject[];
  activeRole: UserRole;
  loggedInRole: UserRole;
  userProfile: UserProfile;
  activeAuthAccount: AuthAccount;
  gestorAccount: AuthAccount;
  appSettings: AppSettings;
  deviceProfile: DeviceProfile;
  supabaseStatus: SupabaseCloudStatus;
  onTestSupabase: () => Promise<SupabaseHealthResult>;
  onSyncSupabaseNow: () => Promise<SupabaseSyncResult>;
  onSupabaseLogin: (
    identifier: string,
    password: string,
    expectedRole?: UserRole
  ) => Promise<{ ok: boolean; error?: string; role?: UserRole; projectId?: string }>;
  onSupabaseRegister: (
    fullName: string,
    email: string,
    password: string,
    extra?: { telefone?: string; cpf?: string }
  ) => Promise<{ ok: boolean; needsEmailConfirm?: boolean; error?: string }>;
  onUpdateUserProfile: (patch: Partial<UserProfile>) => void;
  onChangeOwnPassword: (
    currentPassword: string,
    newPassword: string
  ) => Promise<{ ok: boolean; error?: string }> | { ok: boolean; error?: string };
  onUpdateGestorAccount: (patch: Partial<AuthAccount>) => void;
  onUpdateProjectAuthAccount: (
    role: 'construtor' | 'cliente' | 'visitante',
    patch: Partial<AuthAccount>
  ) => { ok: boolean } | void;
  onUpdateProjectRoleProfile: (
    role: 'construtor' | 'cliente' | 'visitante',
    patch: Partial<UserProfile>
  ) => void;
  onUpdateProjectDetails: (patch: Partial<ObraProject>) => void;
  onToggleArchiveProject: (id: string) => void;
  onDeleteProject: (id: string) => void;
  onSelectProject: (id: string) => void;
  onUpdateAppSettings: (patch: Partial<AppSettings>) => void;
  onResetAppSettings: () => void;
  onUpdateGoogleDrive?: (config: GoogleDriveProjectConfig | undefined) => void;
  onOpenFullProjectEdit: () => void;
  onOpenWhatsApp: (message: string, phone?: string, label?: string) => void;
  onOpenSuporte?: () => void;
  permissions: RolePermissions;
  canManagePermissions: boolean;
  onTogglePermission: (role: UserRole, perm: PermissionKey) => void;
  onToggleGestorOnlyDiario: (enabled: boolean) => void;
  onResetPermissions: () => void;
  onUpdatePushPrefs: (patch: Partial<PushPreferences>) => void;
  onTestPush: (title: string, body: string) => void;
  subscription?: SubscriptionState;
  usageCounts?: UsageCounts;
  teamMembers?: TeamMemberInvite[];
  visitorPortalLocked?: boolean;
  onRequestVisitorUpgrade?: () => void;
  onOpenPricing?: () => void;
  onEnableFullAccess?: () => void;
  onDisableFullAccess?: (tier?: PaidPlanTier) => void;
  onActivatePlanTier?: (tier: PaidPlanTier) => void;
  onAddTeamMemberInvite?: (input: {
    nome: string;
    emailOrUsername: string;
    username?: string;
    password?: string;
    telefone?: string;
    cpf?: string;
    projetoId?: string;
    role: TeamInviteRole;
  }) => { ok: boolean; error?: string };
  onToggleTeamMemberActive?: (id: string) => { ok: boolean } | void;
  onRemoveTeamMemberInvite?: (id: string) => void;
}

const LANGUAGE_OPTIONS: { id: AppLanguage; label: string; native: string }[] = [
  { id: 'pt', label: 'Português (Brasil)', native: 'PT-BR' },
  { id: 'en', label: 'English', native: 'EN-US' },
  { id: 'es', label: 'Español', native: 'ES' },
];

const COLOR_OPTIONS: { id: AccentColor; label: string; hex: string }[] = [
  { id: 'blue', label: 'Azul Engenharia', hex: '#1d4ed8' },
  { id: 'emerald', label: 'Verde Esmeralda', hex: '#059669' },
  { id: 'amber', label: 'Âmbar Canteiro', hex: '#d97706' },
  { id: 'violet', label: 'Violeta Executivo', hex: '#6d28d9' },
  { id: 'rose', label: 'Carmim Técnico', hex: '#be123c' },
];

const FONT_OPTIONS: { id: FontOption; label: string; sample: string; familyCss: string }[] = [
  {
    id: 'jakarta',
    label: 'Bricolage + Jakarta',
    sample: 'Padrão Dinâmico · Arquitetura e alto contraste',
    familyCss: '"Bricolage Grotesque", "Plus Jakarta Sans", sans-serif',
  },
  {
    id: 'inter',
    label: 'Inter',
    sample: 'Corporativo · Leitura precisa',
    familyCss: '"Inter", sans-serif',
  },
  {
    id: 'outfit',
    label: 'Outfit',
    sample: 'Arquitetura · Alto padrão',
    familyCss: '"Outfit", sans-serif',
  },
  {
    id: 'space',
    label: 'Space Grotesk',
    sample: 'Técnico · Linhas geométricas',
    familyCss: '"Space Grotesk", sans-serif',
  },
  {
    id: 'lora',
    label: 'Lora Serif',
    sample: 'Editorial · Clássico refinado',
    familyCss: '"Lora", Georgia, serif',
  },
];

const LAYOUT_OPTIONS: { id: LayoutMode; label: string; desc: string }[] = [
  {
    id: 'auto',
    label: 'Automático (PC, Tablet e Celular)',
    desc: 'Identifica o dispositivo e adapta menu, barra e largura para 100% de aproveitamento',
  },
  {
    id: 'sidebar',
    label: 'Barra Lateral Completa',
    desc: 'Menu lateral esquerdo com nomes completos e acesso rápido aos portais',
  },
  {
    id: 'compact',
    label: 'Barra Lateral Compacta',
    desc: 'Menu lateral estreito em ícones para ampliar a área útil de cronogramas e tabelas',
  },
  {
    id: 'topbar',
    label: 'Navegação Superior',
    desc: 'Barra horizontal no topo sem menu lateral, aproveitando 100% da largura da tela',
  },
];

const CREATOR_HASH_STORAGE_KEY = 'maisobra_creator_access_hash_v1';
const ENV_CREATOR_HASH = (import.meta.env.VITE_CREATOR_ACCESS_HASH || '').trim().toLowerCase();

async function sha256Hex(raw: string): Promise<string> {
  if (typeof window !== 'undefined' && window.crypto?.subtle) {
    const encoded = new TextEncoder().encode(raw);
    const digest = await window.crypto.subtle.digest('SHA-256', encoded);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < raw.length; i++) {
    const ch = raw.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return ((h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0')).toLowerCase();
}

export const ConfiguracoesView: React.FC<ConfiguracoesViewProps> = ({
  project,
  projects,
  activeRole,
  loggedInRole,
  userProfile,
  activeAuthAccount,
  gestorAccount,
  appSettings,
  deviceProfile,
  supabaseStatus,
  onTestSupabase,
  onSyncSupabaseNow,
  onSupabaseLogin,
  onSupabaseRegister,
  onUpdateUserProfile,
  onChangeOwnPassword,
  onUpdateProjectAuthAccount,
  onUpdateProjectRoleProfile,
  onUpdateProjectDetails,
  onToggleArchiveProject,
  onDeleteProject,
  onSelectProject,
  onUpdateAppSettings,
  onResetAppSettings,
  onUpdateGoogleDrive,
  onOpenFullProjectEdit,
  onOpenWhatsApp,
  onOpenSuporte,
  permissions,
  canManagePermissions,
  onTogglePermission,
  onToggleGestorOnlyDiario,
  onResetPermissions,
  onUpdatePushPrefs,
  onTestPush,
  subscription,
  usageCounts,
  teamMembers = [],
  visitorPortalLocked = false,
  onRequestVisitorUpgrade,
  onOpenPricing,
  onEnableFullAccess,
  onDisableFullAccess,
  onActivatePlanTier,
  onAddTeamMemberInvite,
  onToggleTeamMemberActive,
  onRemoveTeamMemberInvite,
}) => {
  const driveUpload = useDrivePhotoUpload(project);
  const lang = appSettings.language;
  const copy = UI_COPY[lang];
  const recommendedScreen = getRecommendedScreenProfile(deviceProfile, lang);
  const [confirmDeleteTarget, setConfirmDeleteTarget] = useState<ObraProject | null>(null);
  const archivedProjects = projects.filter((p) => p.arquivada);
  const isGestor = loggedInRole === 'gestor';
  const canEditProjectSummary = isGestor || loggedInRole === 'construtor';
  const [activeAddRole, setActiveAddRole] = useState<TeamInviteRole | null>(null);
  const [inviteNome, setInviteNome] = useState('');
  const [inviteIdent, setInviteIdent] = useState('');
  const [inviteUsername, setInviteUsername] = useState('');
  const [invitePassword, setInvitePassword] = useState('');
  const [inviteShowPass, setInviteShowPass] = useState(false);
  const [inviteTelefone, setInviteTelefone] = useState('');
  const [inviteCpf, setInviteCpf] = useState('');
  const [inviteProjectId, setInviteProjectId] = useState(project.id);
  const [revealedMemberPass, setRevealedMemberPass] = useState<Record<string, boolean>>({});
  const [copiedMemberId, setCopiedMemberId] = useState<string | null>(null);
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [inviteSaved, setInviteSaved] = useState<string | null>(null);

  useEffect(() => {
    setInviteProjectId(project.id);
  }, [project.id]);

  const resetInviteForm = () => {
    setInviteNome('');
    setInviteIdent('');
    setInviteUsername('');
    setInvitePassword('');
    setInviteShowPass(false);
    setInviteTelefone('');
    setInviteCpf('');
    setInviteProjectId(project.id);
    setInviteError(null);
  };

  const generateInvitePassword = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = '';
    for (let i = 0; i < 8; i++) {
      code += chars[Math.floor(Math.random() * chars.length)];
    }
    setInvitePassword(code);
    setInviteShowPass(true);
    setInviteError(null);
  };

  const formatPhoneInput = (raw: string) => {
    const digits = raw.replace(/\D/g, '').slice(0, 11);
    if (digits.length <= 2) return digits;
    if (digits.length <= 6) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
    if (digits.length <= 10) return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
  };

  const formatCpfInput = (raw: string) => {
    const digits = raw.replace(/\D/g, '').slice(0, 11);
    if (digits.length <= 3) return digits;
    if (digits.length <= 6) return `${digits.slice(0, 3)}.${digits.slice(3)}`;
    if (digits.length <= 9) return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6)}`;
    return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6, 9)}-${digits.slice(9)}`;
  };

  // Supabase cloud setup & manual sync controls (hidden behind creator password)
  const [devUnlocked, setDevUnlocked] = useState(false);
  const [devModalOpen, setDevModalOpen] = useState(false);
  const [devModalMode, setDevModalMode] = useState<'unlock' | 'setup' | 'change'>('unlock');
  const [devPasswordInput, setDevPasswordInput] = useState('');
  const [devPasswordConfirm, setDevPasswordConfirm] = useState('');
  const [devShowPass, setDevShowPass] = useState(false);
  const [devError, setDevError] = useState<string | null>(null);
  const [devBusy, setDevBusy] = useState(false);
  const [storedCreatorHash, setStoredCreatorHash] = useState<string>(() => {
    if (ENV_CREATOR_HASH) return ENV_CREATOR_HASH;
    try {
      return (localStorage.getItem(CREATOR_HASH_STORAGE_KEY) || '').trim().toLowerCase();
    } catch {
      return '';
    }
  });

  const openDeveloperGate = () => {
    setDevError(null);
    setDevPasswordInput('');
    setDevPasswordConfirm('');
    setDevShowPass(false);
    setDevModalMode(storedCreatorHash ? 'unlock' : 'setup');
    setDevModalOpen(true);
  };

  const handleSubmitDeveloperGate = async (e: React.FormEvent) => {
    e.preventDefault();
    setDevError(null);
    const pwd = devPasswordInput.trim();
    if (!pwd) {
      setDevError('Digite a senha do programador.');
      return;
    }

    setDevBusy(true);
    try {
      if (devModalMode === 'setup' || devModalMode === 'change') {
        if (pwd.length < 6) {
          setDevError('A senha deve ter pelo menos 6 caracteres.');
          return;
        }
        if (pwd !== devPasswordConfirm.trim()) {
          setDevError('As senhas digitadas não coincidem.');
          return;
        }
        const hash = await sha256Hex(pwd);
        try {
          localStorage.setItem(CREATOR_HASH_STORAGE_KEY, hash);
        } catch {
          // Ignore storage write restriction
        }
        setStoredCreatorHash(hash);
        setDevUnlocked(true);
        setDevModalOpen(false);
        setDevPasswordInput('');
        setDevPasswordConfirm('');
        if (typeof window !== 'undefined') {
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }
        return;
      }

      const candidateHash = await sha256Hex(pwd);
      const targetHash = ENV_CREATOR_HASH || storedCreatorHash;
      if (!targetHash || candidateHash !== targetHash) {
        setDevError('Senha incorreta. Acesso exclusivo do criador do aplicativo.');
        return;
      }

      setDevUnlocked(true);
      setDevModalOpen(false);
      setDevPasswordInput('');
      if (typeof window !== 'undefined') {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    } finally {
      setDevBusy(false);
    }
  };

  const [sbBusy, setSbBusy] = useState(false);
  const [sbFeedback, setSbFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [copiedSql, setCopiedSql] = useState(false);
  const [showSqlPreview, setShowSqlPreview] = useState(false);
  const [sbAuthMode, setSbAuthMode] = useState<'login' | 'register'>('login');
  const [sbName, setSbName] = useState(userProfile.nome || '');
  const [sbEmail, setSbEmail] = useState(userProfile.email || '');
  const [sbPassword, setSbPassword] = useState('');

  const handleTestSupabaseConnection = async () => {
    setSbBusy(true);
    setSbFeedback(null);
    try {
      const res = await onTestSupabase();
      if (!res.configured) {
        setSbFeedback({ type: 'err', text: res.error || 'Supabase não configurado.' });
      } else if (!res.tablesReady) {
        setSbFeedback({
          type: 'err',
          text:
            res.error ||
            'Conectado ao projeto Supabase, mas as tabelas ainda precisam ser criadas via SQL.',
        });
      } else if (!res.multiUserReady) {
        setSbFeedback({
          type: 'err',
          text:
            'Banco conectado em modo básico. Execute o Script SQL atualizado abaixo para ativar a sincronização multi-usuário em tempo real entre todos os portais.',
        });
      } else {
        setSbFeedback({
          type: 'ok',
          text: 'Conexão confirmada! Banco multi-usuário, tabelas relacionais e sincronização em tempo real prontos.',
        });
      }
    } finally {
      setSbBusy(false);
    }
  };

  const handleManualSupabaseSync = async () => {
    setSbBusy(true);
    setSbFeedback(null);
    try {
      const res = await onSyncSupabaseNow();
      if (res.ok) {
        setSbFeedback({
          type: 'ok',
          text: 'Obras e configurações sincronizadas com o Supabase!',
        });
      } else {
        setSbFeedback({
          type: 'err',
          text: res.error || 'Não foi possível sincronizar agora.',
        });
      }
    } finally {
      setSbBusy(false);
    }
  };

  const copyTextWithFallback = async (text: string): Promise<boolean> => {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch {
        // Fallback below for iframe Permissions-Policy restrictions
      }
    }
    if (typeof document !== 'undefined') {
      try {
        const textarea = document.createElement('textarea');
        textarea.value = text;
        textarea.setAttribute('readonly', '');
        textarea.style.position = 'fixed';
        textarea.style.top = '-9999px';
        textarea.style.left = '-9999px';
        document.body.appendChild(textarea);
        textarea.select();
        textarea.setSelectionRange(0, text.length);
        const ok = document.execCommand('copy');
        document.body.removeChild(textarea);
        return ok;
      } catch {
        return false;
      }
    }
    return false;
  };

  const handleCopySchemaSql = async () => {
    const ok = await copyTextWithFallback(SUPABASE_SCHEMA_SQL);
    if (ok) {
      setCopiedSql(true);
      setSbFeedback({
        type: 'ok',
        text: 'Script SQL copiado! Cole no SQL Editor do Supabase, clique em Run e depois em Testar Conexão.',
      });
      setTimeout(() => setCopiedSql(false), 3000);
    } else {
      setShowSqlPreview(true);
      setSbFeedback({
        type: 'err',
        text: 'O navegador bloqueou a cópia automática. Use o botão "Baixar SQL (.sql)" ou copie manualmente abaixo.',
      });
    }
  };

  const handleDownloadSchemaSql = () => {
    const blob = new Blob([SUPABASE_SCHEMA_SQL], { type: 'application/sql;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'maisobra_schema.sql';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleSupabaseConnectAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setSbBusy(true);
    setSbFeedback(null);
    try {
      if (sbAuthMode === 'register') {
        const res = await onSupabaseRegister(sbName.trim() || 'Gestor', sbEmail, sbPassword);
        if (!res.ok) {
          setSbFeedback({ type: 'err', text: res.error || 'Erro ao criar conta no Supabase.' });
        } else if (res.needsEmailConfirm) {
          setSbFeedback({
            type: 'ok',
            text: 'Conta criada! Confirme o e-mail enviado pelo Supabase e depois entre por aqui.',
          });
          setSbAuthMode('login');
        } else {
          setSbFeedback({
            type: 'ok',
            text: 'Conta conectada ao Supabase e dados sincronizados!',
          });
          setSbPassword('');
        }
      } else {
        const res = await onSupabaseLogin(sbEmail, sbPassword, 'gestor');
        if (!res.ok) {
          setSbFeedback({ type: 'err', text: res.error || 'Falha ao entrar no Supabase.' });
        } else {
          setSbFeedback({ type: 'ok', text: 'Conectado ao Supabase com sucesso!' });
          setSbPassword('');
        }
      }
    } finally {
      setSbBusy(false);
    }
  };

  // Self password change state (for all logged-in portals)
  const [currPass, setCurrPass] = useState('');
  const [newPass, setNewPass] = useState('');
  const [confirmPass, setConfirmPass] = useState('');
  const [showOwnPassFields, setShowOwnPassFields] = useState(false);
  const [ownPassError, setOwnPassError] = useState('');
  const [ownPassSuccess, setOwnPassSuccess] = useState(false);

  const handleOwnPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setOwnPassError('');
    setOwnPassSuccess(false);

    if (newPass.trim() !== confirmPass.trim()) {
      setOwnPassError('A nova senha e a confirmação não coincidem.');
      return;
    }
    const res = await onChangeOwnPassword(currPass, newPass);
    if (!res.ok) {
      setOwnPassError(res.error || 'Não foi possível alterar a senha.');
      return;
    }
    setCurrPass('');
    setNewPass('');
    setConfirmPass('');
    setOwnPassSuccess(true);
    setTimeout(() => setOwnPassSuccess(false), 3000);
  };

  type ProjectAccessRole = 'construtor' | 'cliente' | 'visitante';
  interface RoleAccessDraft {
    cpfCnpj: string;
    password: string;
    displayName: string;
    ativo: boolean;
    expiraEm: string;
    obs: string;
  }

  const buildRoleAccessDrafts = (proj: ObraProject): Record<ProjectAccessRole, RoleAccessDraft> => ({
    construtor: {
      cpfCnpj: proj.projectAccounts.construtor.cpfCnpj || proj.projectProfiles.construtor.cpf || '',
      password: proj.projectAccounts.construtor.password || '',
      displayName: proj.projectProfiles.construtor.nome || 'Construtor',
      ativo: proj.projectAccounts.construtor.ativo,
      expiraEm: proj.projectAccounts.construtor.expiraEm || '',
      obs: proj.projectAccounts.construtor.observacoes || '',
    },
    cliente: {
      cpfCnpj: proj.projectAccounts.cliente.cpfCnpj || proj.projectProfiles.cliente.cpf || '',
      password: proj.projectAccounts.cliente.password || '',
      displayName: proj.projectProfiles.cliente.nome || 'Cliente',
      ativo: proj.projectAccounts.cliente.ativo,
      expiraEm: proj.projectAccounts.cliente.expiraEm || '',
      obs: proj.projectAccounts.cliente.observacoes || '',
    },
    visitante: {
      cpfCnpj: proj.projectAccounts.visitante.cpfCnpj || proj.projectProfiles.visitante.cpf || '',
      password: proj.projectAccounts.visitante.password || '',
      displayName: proj.projectProfiles.visitante.nome || 'Visitante',
      ativo: proj.projectAccounts.visitante.ativo,
      expiraEm: proj.projectAccounts.visitante.expiraEm || '',
      obs: proj.projectAccounts.visitante.observacoes || '',
    },
  });

  const [selectedAccessRole, setSelectedAccessRole] = useState<ProjectAccessRole>('construtor');
  const [accessDrafts, setAccessDrafts] = useState<Record<ProjectAccessRole, RoleAccessDraft>>(() =>
    buildRoleAccessDrafts(project)
  );
  const [showAccessPass, setShowAccessPass] = useState(false);
  const [accessSaved, setAccessSaved] = useState(false);
  const [accessError, setAccessError] = useState('');
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [copiedObraCode, setCopiedObraCode] = useState(false);

  useEffect(() => {
    setAccessDrafts(buildRoleAccessDrafts(project));
    setAccessError('');
    setAccessSaved(false);
  }, [project.id, project.projectAccounts, project.projectProfiles]);

  const currentDraft = accessDrafts[selectedAccessRole];
  const currentRoleLabel = ROLE_LABELS_I18N[lang][selectedAccessRole];
  const updateCurrentDraft = (patch: Partial<RoleAccessDraft>) => {
    setAccessDrafts((prev) => ({
      ...prev,
      [selectedAccessRole]: { ...prev[selectedAccessRole], ...patch },
    }));
  };

  const activeObraCode = project.codigoObra || '-----';
  const isUnlimitedPlan = Boolean(subscription?.developerFullAccess);
  const effectivePlanTier: PaidPlanTier =
    subscription && subscription.planTier !== 'none' ? subscription.planTier : 'bronze';
  const effectivePlanCfg = PLAN_CONFIGS[effectivePlanTier];

  const getRolePlanMeta = (role: ProjectAccessRole) => {
    const used =
      role === 'construtor'
        ? (usageCounts?.builders ?? 0)
        : role === 'cliente'
          ? (usageCounts?.clients ?? 0)
          : (usageCounts?.visitors ?? 0);
    const max =
      role === 'construtor'
        ? (subscription?.maxBuilders ?? effectivePlanCfg.maxBuilders)
        : role === 'cliente'
          ? (subscription?.maxClients ?? effectivePlanCfg.maxClients)
          : (subscription?.maxVisitors ?? effectivePlanCfg.maxVisitors);
    const featureLocked = role === 'visitante' && visitorPortalLocked;
    const isCurrentlyActive = Boolean(project.projectAccounts[role].ativo);
    const limitReachedForEnable =
      !isUnlimitedPlan && !featureLocked && !isCurrentlyActive && used >= max;
    const recommendedTier: PaidPlanTier = featureLocked
      ? 'prata'
      : (getNextHigherPlan(subscription?.planTier ?? 'bronze') ?? 'platinum');
    const recommendedCfg = PLAN_CONFIGS[recommendedTier];
    return {
      used,
      max,
      featureLocked,
      isCurrentlyActive,
      limitReachedForEnable,
      recommendedTier,
      recommendedCfg,
    };
  };

  const selectedRoleMeta = getRolePlanMeta(selectedAccessRole);
  const selectedRoleLocked = selectedRoleMeta.featureLocked;

  const handleSaveUnifiedAccess = (e: React.FormEvent) => {
    e.preventDefault();
    setAccessError('');
    setAccessSaved(false);

    if (selectedRoleLocked) {
      onRequestVisitorUpgrade?.();
      return;
    }

    const nextDoc = currentDraft.cpfCnpj.trim();
    const nextPass = currentDraft.password.trim();
    const existingPass = project.projectAccounts[selectedAccessRole].password.trim();

    if (!nextDoc || !isValidCpfCnpjLength(nextDoc)) {
      setAccessError(
        `Informe um CPF (11 dígitos) ou CNPJ (14 dígitos) válido para o ${currentRoleLabel}.`
      );
      return;
    }
    if (currentDraft.ativo && !nextPass && !existingPass && !supabaseStatus.multiUserReady) {
      setAccessError(`Defina uma senha para o ${currentRoleLabel} antes de ativar o acesso.`);
      return;
    }

    const formattedDoc = formatCpfCnpjBR(nextDoc);
    const res = onUpdateProjectAuthAccount(selectedAccessRole, {
      username: project.projectAccounts[selectedAccessRole].username || selectedAccessRole,
      cpfCnpj: formattedDoc,
      ...(nextPass ? { password: nextPass } : {}),
      ativo: currentDraft.ativo,
      expiraEm: currentDraft.expiraEm,
      observacoes: currentDraft.obs.trim(),
    });
    if (res && res.ok === false) {
      updateCurrentDraft({ ativo: project.projectAccounts[selectedAccessRole].ativo });
      return;
    }
    onUpdateProjectRoleProfile(selectedAccessRole, {
      nome: currentDraft.displayName.trim() || currentRoleLabel,
      cpf: formattedDoc,
    });
    setAccessSaved(true);
    setTimeout(() => setAccessSaved(false), 2500);
  };

  const handleGenerateAccessPassword = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = '';
    for (let i = 0; i < 6; i++) {
      code += chars[Math.floor(Math.random() * chars.length)];
    }
    updateCurrentDraft({ password: code });
    setShowAccessPass(true);
    setAccessError('');
  };

  const unifiedInviteText = `Acesso ao Portal do ${currentRoleLabel} — *MaisObra* (${project.nome}):\nCódigo da Obra: ${activeObraCode}\nCPF / CNPJ: ${currentDraft.cpfCnpj.trim() || '(informe o CPF/CNPJ)'}\nSenha: ${currentDraft.password.trim() || '(defina a senha)'}${
    currentDraft.expiraEm ? `\nVálido até: ${currentDraft.expiraEm.split('-').reverse().join('/')}` : ''
  }`;

  const handleCopyUnifiedInvite = async () => {
    const ok = await copyTextWithFallback(unifiedInviteText);
    if (ok) {
      setCopiedInvite(true);
      setTimeout(() => setCopiedInvite(false), 2000);
    }
  };

  const handleCopyObraCode = async () => {
    const ok = await copyTextWithFallback(activeObraCode);
    if (ok) {
      setCopiedObraCode(true);
      setTimeout(() => setCopiedObraCode(false), 2000);
    }
  };

  // Editable user profile state synced when role changes
  const [uNome, setUNome] = useState(userProfile.nome);
  const [uEmail, setUEmail] = useState(userProfile.email);
  const [uTelefone, setUTelefone] = useState(userProfile.telefone);
  const [uCpf, setUCpf] = useState(userProfile.cpf || '');
  const [uCargo, setUCargo] = useState(userProfile.cargo);
  const [uDoc, setUDoc] = useState(userProfile.documentoProfissional);
  const [uEmpresa, setUEmpresa] = useState(userProfile.empresa);
  const [uAvatar, setUAvatar] = useState(userProfile.avatarUrl || '');
  const [userSaved, setUserSaved] = useState(false);

  // Editable summarized project parameters state synced with active project
  const [pNome, setPNome] = useState(project.nome);
  const [pEndereco, setPEndereco] = useState(project.endereco);
  const [pResp, setPResp] = useState(project.responsavelTecnico);
  const [pCliente, setPCliente] = useState(project.clienteNome);
  const [pArea, setPArea] = useState(project.areaTotalPrevista ? String(project.areaTotalPrevista) : '');
  const [pOrcamento, setPOrcamento] = useState(
    project.orcamentoTotalPrevisto ? String(project.orcamentoTotalPrevisto) : ''
  );
  const [pAdicionais, setPAdicionais] = useState(
    project.custosAdicionais ? String(project.custosAdicionais) : ''
  );
  const [pMaoDeObra, setPMaoDeObra] = useState(
    project.custoEstimadoMaoDeObra ? String(project.custoEstimadoMaoDeObra) : ''
  );
  const [pMaoDeObraPct, setPMaoDeObraPct] = useState(
    project.percentualMaoDeObra ? String(project.percentualMaoDeObra) : ''
  );
  const [pMateriais, setPMateriais] = useState(
    project.custoEstimadoMateriais ? String(project.custoEstimadoMateriais) : ''
  );
  const [pMateriaisPct, setPMateriaisPct] = useState(
    project.percentualMateriais ? String(project.percentualMateriais) : ''
  );
  const [pOutrosCustos, setPOutrosCustos] = useState(
    project.outrosCustosPrevistos ? String(project.outrosCustosPrevistos) : ''
  );
  const [pInicio, setPInicio] = useState(project.dataInicio);
  const [pFim, setPFim] = useState(project.dataPrevisaoFim);
  const [projSaved, setProjSaved] = useState(false);

  useEffect(() => {
    setUNome(userProfile.nome);
    setUEmail(userProfile.email);
    setUTelefone(userProfile.telefone);
    setUCpf(userProfile.cpf || '');
    setUCargo(userProfile.cargo);
    setUDoc(userProfile.documentoProfissional);
    setUEmpresa(userProfile.empresa);
    setUAvatar(userProfile.avatarUrl || '');
  }, [activeRole, userProfile]);

  useEffect(() => {
    const costSummary = computeProjectLaborSummary(project);
    const totalPrevisto =
      project.orcamentoTotalPrevisto > 0
        ? project.orcamentoTotalPrevisto
        : costSummary.custoTotalPrevisto;
    const derivedLaborCost = costSummary.custoTotalMaoDeObra;
    const derivedLaborPct =
      totalPrevisto > 0 && derivedLaborCost > 0
        ? Math.round(((derivedLaborCost / totalPrevisto) * 100) * 100) / 100
        : project.percentualMaoDeObra || 0;
    const derivedMatCost = costSummary.custoTotalMateriais;
    const derivedMatPct =
      totalPrevisto > 0 && derivedMatCost > 0
        ? Math.round(((derivedMatCost / totalPrevisto) * 100) * 100) / 100
        : project.percentualMateriais || 0;
    const derivedOutros = Math.max(0, project.outrosCustosPrevistos || 0);
    const derivedAdicionais = Math.max(0, project.custosAdicionais || 0);

    setPNome(project.nome);
    setPEndereco(project.endereco);
    setPResp(project.responsavelTecnico);
    setPCliente(project.clienteNome);
    setPArea(project.areaTotalPrevista ? String(project.areaTotalPrevista) : '');
    setPOrcamento(totalPrevisto ? String(totalPrevisto) : '');
    setPAdicionais(derivedAdicionais ? String(derivedAdicionais) : '');
    setPMaoDeObra(derivedLaborCost ? String(derivedLaborCost) : '');
    setPMaoDeObraPct(derivedLaborPct ? String(derivedLaborPct) : '');
    setPMateriais(derivedMatCost ? String(derivedMatCost) : '');
    setPMateriaisPct(derivedMatPct ? String(derivedMatPct) : '');
    setPOutrosCustos(derivedOutros ? String(derivedOutros) : '');
    setPInicio(project.dataInicio);
    setPFim(project.dataPrevisaoFim);
  }, [project]);

  const handleAvatarUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    void driveUpload.uploadFiles([file], (results) => {
      const first = results[0];
      if (first) {
        setUAvatar(first.refUrl);
        onUpdateUserProfile({ avatarUrl: first.refUrl });
      }
    });
  };

  const handleSaveUser = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateUserProfile({
      nome: uNome.trim(),
      email: uEmail.trim(),
      telefone: uTelefone.trim(),
      ...(isGestor ? { cpf: uCpf.trim() } : {}),
      cargo: uCargo.trim(),
      documentoProfissional: uDoc.trim(),
      empresa: uEmpresa.trim(),
      avatarUrl: uAvatar,
    });
    setUserSaved(true);
    setTimeout(() => setUserSaved(false), 2500);
  };

  const handleSaveProjectSummary = (e: React.FormEvent) => {
    e.preventDefault();
    const laborVal = Math.max(0, Number(pMaoDeObra) || 0);
    const matVal = Math.max(0, Number(pMateriais) || 0);
    const outrosVal = Math.max(0, Number(pOutrosCustos) || 0);
    const adicionaisVal = Math.max(0, Number(pAdicionais) || 0);
    const rawOrc = Math.max(0, Number(pOrcamento) || 0);
    const totalOrc =
      rawOrc > 0 ? rawOrc : Math.round((laborVal + matVal + outrosVal) * 100) / 100;
    const laborPct =
      totalOrc > 0 && laborVal > 0
        ? Math.round(((laborVal / totalOrc) * 100) * 100) / 100
        : Math.max(0, Number(pMaoDeObraPct) || 0);
    const matPct =
      totalOrc > 0 && matVal > 0
        ? Math.round(((matVal / totalOrc) * 100) * 100) / 100
        : Math.max(0, Number(pMateriaisPct) || 0);

    onUpdateProjectDetails({
      nome: pNome.trim() || project.nome,
      endereco: pEndereco.trim(),
      responsavelTecnico: pResp.trim(),
      clienteNome: pCliente.trim(),
      areaTotalPrevista: Math.max(0, Number(pArea) || 0),
      orcamentoTotalPrevisto: totalOrc,
      custosAdicionais: Math.round(adicionaisVal * 100) / 100,
      custoEstimadoMaoDeObra: laborVal,
      percentualMaoDeObra: laborPct,
      custoEstimadoMateriais: matVal,
      percentualMateriais: matPct,
      outrosCustosPrevistos: outrosVal,
      dataInicio: pInicio,
      dataPrevisaoFim: pFim,
    });
    setProjSaved(true);
    setTimeout(() => setProjSaved(false), 2500);
  };

  if (activeRole === 'construtor') {
    return (
      <div className="space-y-6">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-xl font-bold text-slate-900">Configurações</h1>
            <p className="text-xs text-slate-500">
              Personalize cor, fonte, idioma e tema do aplicativo ou acesse o chat/suporte.
            </p>
          </div>
          <button
            type="button"
            onClick={onResetAppSettings}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 self-start sm:self-auto"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            {copy.resetDefaults}
          </button>
        </div>

        {/* Idioma + Template Claro / Escuro */}
        <div id="sec-cfg-aparencia" className="grid grid-cols-1 gap-6 lg:grid-cols-2 scroll-mt-20">
          <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
            <div className="flex items-center gap-2.5">
              <Globe className="h-5 w-5 text-blue-700" />
              <div>
                <h2 className="text-sm font-semibold text-slate-900">{copy.languageTitle}</h2>
                <p className="text-xs text-slate-500">{copy.languageSubtitle}</p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              {LANGUAGE_OPTIONS.map((opt) => {
                const active = appSettings.language === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onUpdateAppSettings({ language: opt.id })}
                    className={`rounded-xl border p-3.5 text-left transition-all ${
                      active
                        ? 'border-blue-700 bg-blue-50/60 ring-1 ring-blue-700'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-[11px] font-bold text-slate-500">
                        {opt.native}
                      </span>
                      {active && <Check className="h-3.5 w-3.5 text-blue-700" />}
                    </div>
                    <p className="mt-1.5 text-xs font-semibold text-slate-900">{opt.label}</p>
                  </button>
                );
              })}
            </div>
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
            <div className="flex items-center gap-2.5">
              {appSettings.themeMode === 'dark' ? (
                <Moon className="h-5 w-5 text-blue-700" />
              ) : (
                <Sun className="h-5 w-5 text-blue-700" />
              )}
              <div>
                <h2 className="text-sm font-semibold text-slate-900">{copy.themeTitle}</h2>
                <p className="text-xs text-slate-500">{copy.themeSubtitle}</p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => onUpdateAppSettings({ themeMode: 'light' })}
                className={`rounded-xl border p-4 text-left transition-all ${
                  appSettings.themeMode === 'light'
                    ? 'border-blue-700 bg-blue-50/60 ring-1 ring-blue-700'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                    <Sun className="h-4 w-4 text-amber-500" />
                    {copy.themeLight}
                  </span>
                  {appSettings.themeMode === 'light' && <Check className="h-4 w-4 text-blue-700" />}
                </div>
                <p className="mt-1.5 text-[11px] text-slate-500">{copy.themeLightDesc}</p>
              </button>

              <button
                type="button"
                onClick={() => onUpdateAppSettings({ themeMode: 'dark' })}
                className={`rounded-xl border p-4 text-left transition-all ${
                  appSettings.themeMode === 'dark'
                    ? 'border-blue-700 bg-blue-50/60 ring-1 ring-blue-700'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                    <Moon className="h-4 w-4 text-indigo-400" />
                    {copy.themeDark}
                  </span>
                  {appSettings.themeMode === 'dark' && <Check className="h-4 w-4 text-blue-700" />}
                </div>
                <p className="mt-1.5 text-[11px] text-slate-500">{copy.themeDarkDesc}</p>
              </button>
            </div>
          </section>
        </div>

        {/* 5 Opções de Cor */}
        <section
          id="sec-cfg-cores"
          className="rounded-xl border border-slate-200 bg-white p-6 space-y-4 scroll-mt-20"
        >
          <div className="flex items-center gap-2.5">
            <Palette className="h-5 w-5 text-blue-700" />
            <div>
              <h2 className="text-sm font-semibold text-slate-900">{copy.colorTitle}</h2>
              <p className="text-xs text-slate-500">{copy.colorSubtitle}</p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {COLOR_OPTIONS.map((color) => {
              const active = appSettings.accentColor === color.id;
              return (
                <button
                  key={color.id}
                  type="button"
                  onClick={() => onUpdateAppSettings({ accentColor: color.id })}
                  className={`flex items-center gap-3 rounded-xl border p-3.5 text-left transition-all ${
                    active
                      ? 'border-blue-700 bg-blue-50/60 ring-1 ring-blue-700'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <span
                    className="h-7 w-7 shrink-0 rounded-lg border border-black/10 flex items-center justify-center text-white"
                    style={{ backgroundColor: color.hex }}
                  >
                    {active && <Check className="h-4 w-4" />}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-slate-900">{color.label}</p>
                    <p className="font-mono text-[10px] text-slate-500 uppercase">{color.hex}</p>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* 5 Opções de Fonte */}
        <section
          id="sec-cfg-fontes"
          className="rounded-xl border border-slate-200 bg-white p-6 space-y-4 scroll-mt-20"
        >
          <div className="flex items-center gap-2.5">
            <Type className="h-5 w-5 text-blue-700" />
            <div>
              <h2 className="text-sm font-semibold text-slate-900">{copy.fontTitle}</h2>
              <p className="text-xs text-slate-500">{copy.fontSubtitle}</p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {FONT_OPTIONS.map((font) => {
              const active = appSettings.fontFamily === font.id;
              return (
                <button
                  key={font.id}
                  type="button"
                  onClick={() => onUpdateAppSettings({ fontFamily: font.id })}
                  className={`rounded-xl border p-4 text-left transition-all ${
                    active
                      ? 'border-blue-700 bg-blue-50/60 ring-1 ring-blue-700'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span
                      className="text-sm font-bold text-slate-900"
                      style={{ fontFamily: font.familyCss }}
                    >
                      {font.label}
                    </span>
                    {active && <Check className="h-4 w-4 text-blue-700 shrink-0" />}
                  </div>
                  <p
                    className="mt-1.5 text-xs text-slate-500"
                    style={{ fontFamily: font.familyCss }}
                  >
                    {font.sample}
                  </p>
                </button>
              );
            })}
          </div>
        </section>

        {/* Chat / Suporte */}
        {onOpenSuporte && (
          <section
            id="sec-cfg-suporte"
            className="rounded-xl border border-slate-200 bg-white p-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between scroll-mt-20"
          >
            <div className="flex items-start gap-2.5">
              <MessageCircle className="mt-0.5 h-5 w-5 text-blue-700 shrink-0" />
              <div>
                <h2 className="text-sm font-semibold text-slate-900">Chat / Suporte</h2>
                <p className="text-xs text-slate-500">
                  Fale diretamente com o Gestor da obra ou envie um relato pelo canal de suporte.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onOpenSuporte}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 whitespace-nowrap shrink-0"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              Abrir Chat / Suporte
            </button>
          </section>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {devUnlocked && (
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-xl font-bold text-slate-900">{copy.settingsTitle}</h1>
            <p className="text-xs text-slate-500">{copy.settingsSubtitle}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {onOpenPricing && (
              <button
                type="button"
                onClick={onOpenPricing}
                className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3.5 py-2 text-xs font-semibold text-blue-800 hover:bg-blue-100 whitespace-nowrap shrink-0"
              >
                <Crown className="h-3.5 w-3.5" />
                Planos & Limites
              </button>
            )}
            <button
              type="button"
              disabled={sbBusy}
              onClick={() => void handleTestSupabaseConnection()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3.5 py-2 text-xs font-semibold text-blue-800 hover:bg-blue-100 disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${sbBusy ? 'animate-spin' : ''}`} />
              Testar Conexão Supabase
            </button>
            <button
              type="button"
              onClick={onResetAppSettings}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              {copy.resetDefaults}
            </button>
            {!ENV_CREATOR_HASH && (
              <button
                type="button"
                onClick={() => {
                  setDevError(null);
                  setDevPasswordInput('');
                  setDevPasswordConfirm('');
                  setDevShowPass(false);
                  setDevModalMode('change');
                  setDevModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                <KeyRound className="h-3.5 w-3.5" />
                Alterar Senha
              </button>
            )}
            <button
              type="button"
              onClick={() => setDevUnlocked(false)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              <Lock className="h-3.5 w-3.5" />
              Ocultar Área
            </button>
          </div>
        </div>
      )}

      {/* Controle Total do Programador — Habilita 100% das funções */}
      {devUnlocked && subscription && (
        <section
          id="sec-cfg-dev-full"
          className={`rounded-xl border p-6 space-y-5 scroll-mt-20 ${
            subscription.developerFullAccess
              ? 'border-emerald-300 bg-emerald-50/40'
              : 'border-blue-200 bg-white'
          }`}
        >
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <div
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${
                  subscription.developerFullAccess
                    ? 'border-emerald-300 bg-emerald-100 text-emerald-800'
                    : 'border-blue-200 bg-blue-50 text-blue-700'
                }`}
              >
                {subscription.developerFullAccess ? (
                  <Unlock className="h-5 w-5" />
                ) : (
                  <ShieldCheck className="h-5 w-5" />
                )}
              </div>
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  {subscription.developerFullAccess
                    ? 'Modo Programador Ativo — 100% das Funções Habilitadas'
                    : 'Habilitar 100% das Funções (Modo Programador)'}
                </h2>
                <p className="mt-0.5 text-xs text-slate-600">
                  {subscription.developerFullAccess
                    ? 'Todos os módulos, obras e limites de usuários estão liberados sem restrições ou bloqueios de pagamento.'
                    : 'Libera instantaneamente Portal do Visitante, Assinatura Digital, Classificados, obras e usuários ilimitados, removendo qualquer bloqueio de plano.'}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {subscription.developerFullAccess ? (
                <button
                  type="button"
                  onClick={() => onDisableFullAccess?.('bronze')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap"
                >
                  <Lock className="h-3.5 w-3.5" />
                  Voltar aos Limites do Plano
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onEnableFullAccess?.()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-800 whitespace-nowrap"
                >
                  <Unlock className="h-3.5 w-3.5" />
                  Habilitar 100% das Funções
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {[
              { label: 'Portal do Visitante', active: hasPlanFeature(subscription, 'visitante_portal') },
              { label: 'Assinatura Digital', active: hasPlanFeature(subscription, 'assinatura_digital') },
              { label: 'Classificados', active: hasPlanFeature(subscription, 'classificados') },
              {
                label: subscription.developerFullAccess
                  ? 'Obras Ativas & Arquivadas (Ilimitadas)'
                  : `Obras (${subscription.maxActiveProjects} ativas / ${subscription.maxArchivedProjects} arq.)`,
                active: Boolean(subscription.developerFullAccess),
              },
              {
                label: subscription.developerFullAccess
                  ? 'Equipe & Visitantes (Ilimitados)'
                  : `Usuários (${subscription.maxManagers}G / ${subscription.maxBuilders}C / ${subscription.maxClients}Cl / ${subscription.maxVisitors ?? 1}V)`,
                active: Boolean(subscription.developerFullAccess),
              },
              {
                label: subscription.developerFullAccess
                  ? 'Bloqueio / Paywall Desativado'
                  : isSubscriptionActive(subscription)
                    ? 'Assinatura Ativa'
                    : 'Assinatura Bloqueada',
                active: isSubscriptionActive(subscription),
              },
            ].map((item) => (
              <div
                key={item.label}
                className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs ${
                  item.active
                    ? 'border-emerald-200 bg-white text-emerald-900'
                    : 'border-slate-200 bg-slate-50 text-slate-600'
                }`}
              >
                <span className="font-medium truncate">{item.label}</span>
                {item.active ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                ) : (
                  <Lock className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                )}
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2 border-t border-slate-200/70 pt-4">
            <span className="text-[11px] font-semibold text-slate-600 mr-1">
              Alternar rápido:
            </span>
            <button
              type="button"
              onClick={() => onEnableFullAccess?.()}
              className={`rounded-lg border px-3 py-1.5 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                subscription.developerFullAccess
                  ? 'border-emerald-700 bg-emerald-700 text-white'
                  : 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
              }`}
            >
              100% Total (Ilimitado)
            </button>
            {PLAN_ORDER.map((tierId) => {
              const isCurrent = !subscription.developerFullAccess && subscription.planTier === tierId;
              return (
                <button
                  key={tierId}
                  type="button"
                  onClick={() => onActivatePlanTier?.(tierId)}
                  className={`rounded-lg border px-3 py-1.5 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                    isCurrent
                      ? 'border-blue-700 bg-blue-700 text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {PLAN_CONFIGS[tierId].name}
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Banco de Dados na Nuvem (Supabase) — Visível apenas ao programador autenticado */}
      {devUnlocked && (
        <section id="sec-cfg-cloud" className="rounded-xl border border-slate-200 bg-white p-6 space-y-5 scroll-mt-20">
          <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <Database className="mt-0.5 h-5 w-5 text-blue-700 shrink-0" />
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  Banco de Dados na Nuvem (Supabase)
                </h2>
                <p className="text-xs text-slate-500">
                  Sincronização automática das obras, cronogramas, finanças e configurações em PostgreSQL
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={sbBusy}
                onClick={() => void handleTestSupabaseConnection()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${sbBusy ? 'animate-spin' : ''}`} />
                Testar Conexão
              </button>
              <button
                type="button"
                disabled={sbBusy || !supabaseStatus.configured}
                onClick={() => void handleManualSupabaseSync()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-60 whitespace-nowrap"
              >
                <Database className="h-3.5 w-3.5" />
                Sincronizar Agora
              </button>
            </div>
          </div>

          {/* Connection Summary Grid */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 space-y-1">
              <span className="block text-[11px] font-medium text-slate-500">Projeto Conectado</span>
              <p className="font-mono text-xs font-semibold text-slate-900 break-all">
                {supabaseStatus.url || 'Não configurado'}
              </p>
              {supabaseStatus.lastSyncAt && (
                <p className="text-[11px] text-slate-500 tabular-nums">
                  Última sincronização:{' '}
                  {new Date(supabaseStatus.lastSyncAt).toLocaleTimeString('pt-BR', {
                    hour: '2-digit',
                    minute: '2-digit',
                    second: '2-digit',
                  })}
                </p>
              )}
            </div>

            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 space-y-1">
              <span className="block text-[11px] font-medium text-slate-500">Tabelas & Esquema SQL</span>
              {supabaseStatus.multiUserReady ? (
                <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  Prontas · Multi-Usuário &amp; Tempo Real
                </p>
              ) : supabaseStatus.tablesReady === true ? (
                <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-800">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  Modo básico (SQL de atualização disponível)
                </p>
              ) : supabaseStatus.tablesReady === false ? (
                <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-800">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  Pendentes ({supabaseStatus.missingTables.join(', ') || 'SQL não executado'})
                </p>
              ) : (
                <p className="text-xs font-medium text-slate-600">Verificando conexão...</p>
              )}
            </div>

            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 space-y-1">
              <span className="block text-[11px] font-medium text-slate-500">Sincronização &amp; Conta</span>
              {supabaseStatus.isAuthenticated ? (
                <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 truncate max-w-full">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span className="truncate">{supabaseStatus.userEmail || 'Autenticada'}</span>
                </p>
              ) : supabaseStatus.portalCloudConnected ? (
                <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  Portal Conectado {supabaseStatus.realtimeConnected ? 'em Tempo Real' : 'na Nuvem'}
                </p>
              ) : (
                <p className="text-xs font-medium text-slate-700">
                  Sessão local (execute o SQL ou conecte abaixo)
                </p>
              )}
              {supabaseStatus.realtimeConnected && (
                <p className="text-[11px] font-medium text-emerald-700">
                  Realtime ativo entre todos os usuários
                </p>
              )}
            </div>
          </div>

          {sbFeedback && (
            <div
              className={`rounded-lg border px-4 py-3 text-xs font-medium ${
                sbFeedback.type === 'ok'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  : 'border-red-200 bg-red-50 text-red-700'
              }`}
            >
              {sbFeedback.text}
            </div>
          )}

          {/* SQL Table Creation / Upgrade / Reference Box */}
          {supabaseStatus.configured && (
            <div
              className={`rounded-xl border p-4 space-y-3 ${
                !supabaseStatus.tablesReady || !supabaseStatus.multiUserReady
                  ? 'border-amber-200 bg-amber-50'
                  : 'border-slate-200 bg-slate-50'
              }`}
            >
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                  <p
                    className={`text-xs font-semibold ${
                      !supabaseStatus.tablesReady || !supabaseStatus.multiUserReady
                        ? 'text-amber-900'
                        : 'text-slate-900'
                    }`}
                  >
                    {supabaseStatus.tablesReady === false
                      ? 'Crie as tabelas no seu painel Supabase para gravar os dados'
                      : !supabaseStatus.multiUserReady
                        ? 'Atualização do Banco de Dados disponível (Multi-Usuário & Tempo Real)'
                        : 'Script SQL Completo do Banco Relacional (19 tabelas + 12 views + Realtime)'}
                  </p>
                  <p
                    className={`text-xs ${
                      !supabaseStatus.tablesReady || !supabaseStatus.multiUserReady
                        ? 'text-amber-800'
                        : 'text-slate-600'
                    }`}
                  >
                    {!supabaseStatus.tablesReady || !supabaseStatus.multiUserReady ? (
                      <>
                        No painel do Supabase, acesse <strong>SQL Editor &rarr; New query</strong>, cole o script e clique em <strong>Run</strong>. Depois clique em <strong>Testar Conexão</strong>.
                      </>
                    ) : (
                      <>
                        Sincronizando automaticamente: etapas, colaboradores, faltas, dias parados, RDOs, financeiro, compras, estoque, perdas, assinaturas e propostas.
                      </>
                    )}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setShowSqlPreview((s) => !s)}
                    className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap"
                  >
                    {showSqlPreview ? 'Ocultar SQL' : 'Ver SQL Completo'}
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadSchemaSql}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Baixar SQL (.sql)
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCopySchemaSql()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap"
                  >
                    {copiedSql ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                    {copiedSql ? 'SQL Copiado!' : 'Copiar SQL Completo'}
                  </button>
                </div>
              </div>

              {showSqlPreview && (
                <pre className="max-h-72 overflow-auto rounded-lg border border-slate-200 bg-white p-3 font-mono text-[11px] text-slate-800">
                  {SUPABASE_SCHEMA_SQL}
                </pre>
              )}
            </div>
          )}

          {/* Inline Supabase Account Link Form (when logged in locally without Supabase Auth) */}
          {supabaseStatus.configured && !supabaseStatus.isAuthenticated && (
            <form
              onSubmit={handleSupabaseConnectAccount}
              className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs font-semibold text-slate-900">
                    Vincular Conta de Gestor ao Supabase
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Entre ou crie sua conta por e-mail para sincronizar suas obras atuais na nuvem.
                  </p>
                </div>
                <div className="inline-flex items-center rounded-lg border border-slate-200 bg-white p-0.5">
                  <button
                    type="button"
                    onClick={() => setSbAuthMode('login')}
                    className={`rounded-md px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap ${
                      sbAuthMode === 'login' ? 'bg-blue-700 text-white' : 'text-slate-600'
                    }`}
                  >
                    Entrar
                  </button>
                  <button
                    type="button"
                    onClick={() => setSbAuthMode('register')}
                    className={`rounded-md px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap ${
                      sbAuthMode === 'register' ? 'bg-blue-700 text-white' : 'text-slate-600'
                    }`}
                  >
                    Criar Conta
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                {sbAuthMode === 'register' && (
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-slate-600">
                      Nome Completo
                    </label>
                    <input
                      type="text"
                      required
                      value={sbName}
                      onChange={(e) => setSbName(e.target.value)}
                      placeholder="Seu nome"
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs focus:border-blue-600 focus:outline-none"
                    />
                  </div>
                )}
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-slate-600">
                    E-mail Supabase
                  </label>
                  <input
                    type="email"
                    required
                    value={sbEmail}
                    onChange={(e) => setSbEmail(e.target.value)}
                    placeholder="seu@email.com"
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-slate-600">
                    Senha (mín. 6 caracteres)
                  </label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={sbPassword}
                    onChange={(e) => setSbPassword(e.target.value)}
                    placeholder="••••••"
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs focus:border-blue-600 focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={sbBusy}
                  className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-60 whitespace-nowrap"
                >
                  {sbAuthMode === 'register' ? 'Criar Conta e Conectar' : 'Conectar Conta'}
                </button>
              </div>
            </form>
          )}
        </section>
      )}

      {/* Plano, Assinatura, Limites & Convites de Equipe — Oculto na Área do Programador */}
      {devUnlocked && subscription && usageCounts && (
        <section
          id="sec-cfg-plano"
          className="rounded-xl border border-slate-200 bg-white p-6 space-y-5 scroll-mt-20"
        >
          <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-2.5">
              <Crown className="mt-0.5 h-5 w-5 text-blue-700 shrink-0" />
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  {subscription.developerFullAccess
                    ? 'Acesso Total (Programador) — 100% Liberado'
                    : `Plano Atual: ${getPlanDisplayName(subscription.planTier)}`}
                </h2>
                <p className="text-xs text-slate-500">
                  Status:{' '}
                  <strong
                    className={
                      isSubscriptionActive(subscription) ? 'text-emerald-700' : 'text-red-600'
                    }
                  >
                    {subscription.developerFullAccess
                      ? 'Ativo · Ilimitado'
                      : SUBSCRIPTION_STATUS_LABELS[subscription.subscriptionStatus]}
                  </strong>{' '}
                  · Gerencie limites de obras e convites da sua equipe. Seus dados nunca são
                  apagados em caso de atraso ou cancelamento.
                </p>
              </div>
            </div>

            {onOpenPricing && (
              <button
                type="button"
                onClick={onOpenPricing}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                <Crown className="h-3.5 w-3.5" />
                Gerenciar Plano
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5">
              <p className="text-[11px] font-medium text-slate-500">Obras Ativas</p>
              <p className="mt-0.5 font-mono text-sm font-bold tabular-nums text-slate-900">
                {usageCounts.activeProjects}/{subscription.developerFullAccess ? '∞' : subscription.maxActiveProjects}
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5">
              <p className="text-[11px] font-medium text-slate-500">Obras Arquivadas</p>
              <p className="mt-0.5 font-mono text-sm font-bold tabular-nums text-slate-900">
                {usageCounts.archivedProjects}/{subscription.developerFullAccess ? '∞' : subscription.maxArchivedProjects}
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5">
              <p className="text-[11px] font-medium text-slate-500">Gestores</p>
              <p className="mt-0.5 font-mono text-sm font-bold tabular-nums text-slate-900">
                {usageCounts.managers}/{subscription.developerFullAccess ? '∞' : subscription.maxManagers}
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5">
              <p className="text-[11px] font-medium text-slate-500">Construtores</p>
              <p className="mt-0.5 font-mono text-sm font-bold tabular-nums text-slate-900">
                {usageCounts.builders}/{subscription.developerFullAccess ? '∞' : subscription.maxBuilders}
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5">
              <p className="text-[11px] font-medium text-slate-500">Clientes</p>
              <p className="mt-0.5 font-mono text-sm font-bold tabular-nums text-slate-900">
                {usageCounts.clients}/{subscription.developerFullAccess ? '∞' : subscription.maxClients}
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5">
              <p className="text-[11px] font-medium text-slate-500">Visitantes</p>
              <p className="mt-0.5 font-mono text-sm font-bold tabular-nums text-slate-900">
                {usageCounts.visitors}/{subscription.developerFullAccess ? '∞' : (subscription.maxVisitors ?? 1)}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4">
            <p className="text-[11px] text-slate-500">
              Os botões de adicionar Gestor, Construtor, Cliente e Visitante seguem automaticamente os limites acima na seção{' '}
              <strong>Equipe &amp; Usuários do Plano</strong>.
            </p>
            <button
              type="button"
              onClick={() => {
                document.getElementById('sec-cfg-equipe')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap"
            >
              <Users className="h-3.5 w-3.5 text-blue-700" />
              Gerenciar Usuários
            </button>
          </div>
        </section>
      )}

      {/* Google Drive Exclusivo do Usuário / Obra */}
      <GoogleDriveLinkCard
        project={project}
        activeRole={activeRole}
        gestorUsername={gestorAccount.username}
        sectionId="sec-cfg-drive"
        onUpdateDriveConfig={(cfg) => onUpdateGoogleDrive?.(cfg)}
      />

      {/* Top Grid: Editable User Data + Summarized Project Parameters */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Dados do Usuário Editáveis */}
        <section
          id="sec-cfg-usuario"
          className={`rounded-xl border border-slate-200 bg-white p-6 scroll-mt-20 ${
            canEditProjectSummary ? 'xl:col-span-6' : 'xl:col-span-12'
          }`}
        >
          <div className="flex items-center justify-between border-b border-slate-100 pb-4">
            <div className="flex items-center gap-2.5">
              <User className="h-5 w-5 text-blue-700" />
              <div>
                <h2 className="text-sm font-semibold text-slate-900">{copy.userProfileTitle}</h2>
                <p className="text-xs text-slate-500">
                  {copy.userProfileSubtitle} ({ROLE_LABELS_I18N[lang][activeRole]})
                </p>
              </div>
            </div>
          </div>

          <form onSubmit={handleSaveUser} className="mt-4 space-y-4">
            <div className="flex items-center gap-4">
              <div className="h-14 w-14 shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-slate-100 flex items-center justify-center">
                {uAvatar ? (
                  <DriveImage
                    src={uAvatar}
                    alt={uNome || 'Perfil'}
                    className="h-full w-full object-cover"
                    compactFallback
                  />
                ) : (
                  <User className="h-6 w-6 text-slate-400" />
                )}
              </div>
              <div className="space-y-1">
                <p className="text-xs font-medium text-slate-700">{copy.userPhoto}</p>
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50">
                  <Camera className="h-3.5 w-3.5" />
                  {driveUpload.uploading ? 'Enviando...' : copy.changePhoto}
                  <input
                    type="file"
                    accept="image/*"
                    disabled={driveUpload.uploading}
                    className="sr-only"
                    onChange={handleAvatarUpload}
                  />
                </label>
                {driveUpload.uploadError && (
                  <p className="text-[11px] font-medium text-red-600">{driveUpload.uploadError}</p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  {copy.userName}
                </label>
                <input
                  type="text"
                  value={uNome}
                  onChange={(e) => setUNome(e.target.value)}
                  placeholder="Ex: Eng. Ricardo Almeida"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  {copy.userRoleTitle}
                </label>
                <input
                  type="text"
                  value={uCargo}
                  onChange={(e) => setUCargo(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  {copy.userEmail}
                </label>
                <input
                  type="email"
                  value={uEmail}
                  onChange={(e) => setUEmail(e.target.value)}
                  placeholder="nome@empresa.com.br"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  {copy.userPhone}
                </label>
                <input
                  type="tel"
                  value={uTelefone}
                  onChange={(e) => setUTelefone(e.target.value)}
                  placeholder="(00) 00000-0000"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums focus:border-blue-600 focus:outline-none"
                />
              </div>
            </div>

            {isGestor && (
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  CPF (usado para login do Gestor)
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={uCpf}
                  onChange={(e) => {
                    const digits = e.target.value.replace(/\D/g, '').slice(0, 11);
                    const formatted =
                      digits.length <= 3
                        ? digits
                        : digits.length <= 6
                          ? `${digits.slice(0, 3)}.${digits.slice(3)}`
                          : digits.length <= 9
                            ? `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6)}`
                            : `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6, 9)}-${digits.slice(9)}`;
                    setUCpf(formatted);
                  }}
                  placeholder="000.000.000-00"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums focus:border-blue-600 focus:outline-none"
                />
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  {activeRole === 'visitante' ? 'CNPJ / CPF' : copy.userDoc}
                </label>
                <input
                  type="text"
                  value={uDoc}
                  onChange={(e) => setUDoc(e.target.value)}
                  placeholder={activeRole === 'visitante' ? 'CNPJ / CPF' : 'CREA / CAU'}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  {copy.userCompany}
                </label>
                <input
                  type="text"
                  value={uEmpresa}
                  onChange={(e) => setUEmpresa(e.target.value)}
                  placeholder="Construtora / Escritório"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>
            </div>

            <div className="flex items-center justify-between pt-2">
              {userSaved ? (
                <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                  <Check className="h-3.5 w-3.5" /> {copy.savedFeedback}
                </span>
              ) : (
                <span />
              )}
              <button
                type="submit"
                className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 whitespace-nowrap"
              >
                {copy.saveUserBtn}
              </button>
            </div>
          </form>
        </section>

        {/* Parâmetros da Obra (Resumido - somente Gestor ou Construtor) */}
        {canEditProjectSummary && (
          <section id="sec-cfg-obra" className="rounded-xl border border-slate-200 bg-white p-6 xl:col-span-6 scroll-mt-20">
          <div className="flex items-center justify-between border-b border-slate-100 pb-4">
            <div className="flex items-center gap-2.5">
              <Building2 className="h-5 w-5 text-blue-700" />
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  {copy.projectSummaryTitle}
                </h2>
                <p className="text-xs text-slate-500">{copy.projectSummarySubtitle}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={onOpenFullProjectEdit}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              {copy.openFullProjectEdit}
            </button>
          </div>

          {/* Quick Project Metrics Strip */}
          <div className="mt-4 grid grid-cols-2 min-[340px]:grid-cols-3 gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-center sm:grid-cols-5">
            <div>
              <span className="block font-mono text-sm font-bold text-slate-900 tabular-nums">
                {project.etapas.length}
              </span>
              <span className="text-[10px] text-slate-500">{copy.stagesCount}</span>
            </div>
            <div>
              <span className="block font-mono text-sm font-bold text-slate-900 tabular-nums">
                {project.compras.length}
              </span>
              <span className="text-[10px] text-slate-500">{copy.purchasesCount}</span>
            </div>
            <div>
              <span className="block font-mono text-sm font-bold text-slate-900 tabular-nums">
                {project.diarios.length}
              </span>
              <span className="text-[10px] text-slate-500">{copy.diariesCount}</span>
            </div>
            <div>
              <span className="block font-mono text-sm font-bold text-slate-900 tabular-nums">
                {project.fotos.length + (project.galeriaFotos?.length || 0)}
              </span>
              <span className="text-[10px] text-slate-500">{copy.photosCount}</span>
            </div>
            <div>
              <span className="block font-mono text-sm font-bold text-slate-900 tabular-nums">
                {project.estoque.length}
              </span>
              <span className="text-[10px] text-slate-500">{copy.stockCount}</span>
            </div>
          </div>

          <form onSubmit={handleSaveProjectSummary} className="mt-4 space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  {copy.projectName}
                </label>
                <input
                  type="text"
                  required
                  value={pNome}
                  onChange={(e) => setPNome(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  {copy.projectAddress}
                </label>
                <input
                  type="text"
                  value={pEndereco}
                  onChange={(e) => setPEndereco(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  {copy.projectTechLead}
                </label>
                <input
                  type="text"
                  value={pResp}
                  onChange={(e) => setPResp(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  {copy.projectClient}
                </label>
                <input
                  type="text"
                  value={pCliente}
                  onChange={(e) => setPCliente(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  {copy.projectArea}
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={pArea}
                  onChange={(e) => setPArea(e.target.value)}
                  placeholder="0"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  {copy.projectBudget}
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={pOrcamento}
                  onChange={(e) => {
                    const nextRaw = e.target.value;
                    setPOrcamento(nextRaw);
                    const nextTotal = Math.max(0, Number(nextRaw) || 0);
                    const pctMo = Math.max(0, Number(pMaoDeObraPct) || 0);
                    const mo = Math.max(0, Number(pMaoDeObra) || 0);
                    if (pctMo > 0 && nextTotal > 0) {
                      setPMaoDeObra(String(Math.round(((nextTotal * pctMo) / 100) * 100) / 100));
                    } else if (mo > 0 && nextTotal > 0) {
                      setPMaoDeObraPct(String(Math.round(((mo / nextTotal) * 100) * 100) / 100));
                    }
                    const pctMat = Math.max(0, Number(pMateriaisPct) || 0);
                    const mat = Math.max(0, Number(pMateriais) || 0);
                    if (pctMat > 0 && nextTotal > 0) {
                      setPMateriais(String(Math.round(((nextTotal * pctMat) / 100) * 100) / 100));
                    } else if (mat > 0 && nextTotal > 0) {
                      setPMateriaisPct(String(Math.round(((mat / nextTotal) * 100) * 100) / 100));
                    }
                  }}
                  placeholder="0,00"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  {copy.projectStart}
                </label>
                <input
                  type="date"
                  value={pInicio}
                  onChange={(e) => setPInicio(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-2.5 py-2 text-xs tabular-nums focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  {copy.projectEnd}
                </label>
                <input
                  type="date"
                  value={pFim}
                  onChange={(e) => setPFim(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-2.5 py-2 text-xs tabular-nums focus:border-blue-600 focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  {copy.projectLaborCost}
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={pMaoDeObra}
                  onChange={(e) => {
                    const nextRaw = e.target.value;
                    setPMaoDeObra(nextRaw);
                    const mo = Math.max(0, Number(nextRaw) || 0);
                    const mat = Math.max(0, Number(pMateriais) || 0);
                    const outros = Math.max(0, Number(pOutrosCustos) || 0);
                    const currentOrc = Math.max(0, Number(pOrcamento) || 0);
                    const nextTotal =
                      currentOrc > 0
                        ? currentOrc
                        : Math.round((mo + mat + outros) * 100) / 100;
                    if (currentOrc <= 0 && nextTotal > 0) {
                      setPOrcamento(String(nextTotal));
                    }
                    if (nextTotal > 0) {
                      setPMaoDeObraPct(
                        mo > 0 ? String(Math.round(((mo / nextTotal) * 100) * 100) / 100) : '0'
                      );
                      if (mat > 0) {
                        setPMateriaisPct(
                          String(Math.round(((mat / nextTotal) * 100) * 100) / 100)
                        );
                      }
                    }
                  }}
                  placeholder="0,00"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  {copy.projectLaborPct}
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  max="100"
                  value={pMaoDeObraPct}
                  onChange={(e) => {
                    const nextRaw = e.target.value;
                    setPMaoDeObraPct(nextRaw);
                    const totalOrc = Math.max(0, Number(pOrcamento) || 0);
                    const pct = Math.max(0, Number(nextRaw) || 0);
                    if (totalOrc > 0) {
                      setPMaoDeObra(
                        pct > 0 ? String(Math.round(((totalOrc * pct) / 100) * 100) / 100) : '0'
                      );
                    }
                  }}
                  placeholder="0"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  {copy.projectMaterialCost}
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={pMateriais}
                  onChange={(e) => {
                    const nextRaw = e.target.value;
                    setPMateriais(nextRaw);
                    const mat = Math.max(0, Number(nextRaw) || 0);
                    const mo = Math.max(0, Number(pMaoDeObra) || 0);
                    const outros = Math.max(0, Number(pOutrosCustos) || 0);
                    const currentOrc = Math.max(0, Number(pOrcamento) || 0);
                    const nextTotal =
                      currentOrc > 0
                        ? currentOrc
                        : Math.round((mo + mat + outros) * 100) / 100;
                    if (currentOrc <= 0 && nextTotal > 0) {
                      setPOrcamento(String(nextTotal));
                    }
                    if (nextTotal > 0) {
                      setPMateriaisPct(
                        mat > 0 ? String(Math.round(((mat / nextTotal) * 100) * 100) / 100) : '0'
                      );
                      if (mo > 0) {
                        setPMaoDeObraPct(
                          String(Math.round(((mo / nextTotal) * 100) * 100) / 100)
                        );
                      }
                    }
                  }}
                  placeholder="0,00"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  {copy.projectMaterialPct}
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  max="100"
                  value={pMateriaisPct}
                  onChange={(e) => {
                    const nextRaw = e.target.value;
                    setPMateriaisPct(nextRaw);
                    const totalOrc = Math.max(0, Number(pOrcamento) || 0);
                    const pct = Math.max(0, Number(nextRaw) || 0);
                    if (totalOrc > 0) {
                      setPMateriais(
                        pct > 0 ? String(Math.round(((totalOrc * pct) / 100) * 100) / 100) : '0'
                      );
                    }
                  }}
                  placeholder="0"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  {copy.projectOtherCosts}
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={pOutrosCustos}
                  onChange={(e) => {
                    const nextRaw = e.target.value;
                    setPOutrosCustos(nextRaw);
                    const outros = Math.max(0, Number(nextRaw) || 0);
                    const mo = Math.max(0, Number(pMaoDeObra) || 0);
                    const mat = Math.max(0, Number(pMateriais) || 0);
                    const currentOrc = Math.max(0, Number(pOrcamento) || 0);
                    const nextTotal =
                      currentOrc > 0
                        ? currentOrc
                        : Math.round((mo + mat + outros) * 100) / 100;
                    if (currentOrc <= 0 && nextTotal > 0) {
                      setPOrcamento(String(nextTotal));
                      if (mo > 0) {
                        setPMaoDeObraPct(
                          String(Math.round(((mo / nextTotal) * 100) * 100) / 100)
                        );
                      }
                      if (mat > 0) {
                        setPMateriaisPct(
                          String(Math.round(((mat / nextTotal) * 100) * 100) / 100)
                        );
                      }
                    }
                  }}
                  placeholder="0,00"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Imposto/INSS (+ Ajuste R$)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={pAdicionais}
                  onChange={(e) => setPAdicionais(e.target.value)}
                  placeholder="0,00"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums focus:border-blue-600 focus:outline-none"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
              <div className="text-[11px] font-mono text-slate-500 tabular-nums">
                {(() => {
                  const cs = computeProjectLaborSummary(project);
                  return (
                    <>
                      {project.areaTotalPrevista > 0 && `${formatNumber(project.areaTotalPrevista)} m²`}
                      {project.areaTotalPrevista > 0 && cs.custoTotalDaObra > 0 && ' · '}
                      {cs.custoTotalDaObra > 0 && `Total: ${formatCurrency(cs.custoTotalDaObra)}`}
                      {cs.custoTotalEfetivo > 0 && ` · Efetivo: ${formatCurrency(cs.custoTotalEfetivo)}`}
                      {cs.custoTotalMaoDeObra > 0 && ` · MO: ${formatCurrency(cs.custoTotalMaoDeObra)}`}
                      {cs.custoTotalMateriais > 0 && ` · Mat: ${formatCurrency(cs.custoTotalMateriais)}`}
                    </>
                  );
                })()}
                {projSaved && (
                  <span className="ml-2 font-sans font-medium text-emerald-700">
                    · {copy.savedFeedback}
                  </span>
                )}
              </div>
              <button
                type="submit"
                className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 whitespace-nowrap"
              >
                {copy.saveProjectSummary}
              </button>
            </div>
          </form>
        </section>
        )}
      </div>

      {/* Alterar Minha Senha (Disponível para Gestor, Construtor e Cliente; Visitante não altera senha) */}
      {loggedInRole !== 'visitante' && (
      <section id="sec-cfg-senha" className="rounded-xl border border-slate-200 bg-white p-6 space-y-4 scroll-mt-20">
        <div className="flex flex-col gap-2 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2.5">
            <KeyRound className="h-5 w-5 text-blue-700 shrink-0" />
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Alterar Minha Senha
              </h2>
              <p className="text-xs text-slate-500">
                Login atual:{' '}
                <span className="font-mono font-semibold text-slate-700">
                  {activeAuthAccount.username}
                </span>{' '}
                · {ROLE_LABELS_I18N[lang][loggedInRole]}
                {loggedInRole !== 'gestor' ? ` · Obra: ${project.nome}` : ''}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowOwnPassFields((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 self-start sm:self-auto"
          >
            {showOwnPassFields ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
            {showOwnPassFields ? 'Ocultar senhas' : 'Mostrar senhas'}
          </button>
        </div>

        <form onSubmit={handleOwnPasswordSubmit} className="space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Senha Atual *
              </label>
              <input
                type={showOwnPassFields ? 'text' : 'password'}
                required
                value={currPass}
                onChange={(e) => setCurrPass(e.target.value)}
                placeholder="Digite sua senha atual"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Nova Senha *
              </label>
              <input
                type={showOwnPassFields ? 'text' : 'password'}
                required
                minLength={3}
                value={newPass}
                onChange={(e) => setNewPass(e.target.value)}
                placeholder="Mínimo 3 caracteres"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Confirmar Nova Senha *
              </label>
              <input
                type={showOwnPassFields ? 'text' : 'password'}
                required
                minLength={3}
                value={confirmPass}
                onChange={(e) => setConfirmPass(e.target.value)}
                placeholder="Repita a nova senha"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums focus:border-blue-600 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div>
              {ownPassError && (
                <span className="text-xs font-medium text-red-600">{ownPassError}</span>
              )}
              {ownPassSuccess && (
                <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                  <Check className="h-3.5 w-3.5" /> Senha alterada com sucesso!
                </span>
              )}
            </div>
            <button
              type="submit"
              className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 whitespace-nowrap"
            >
              Atualizar Minha Senha
            </button>
          </div>
        </form>
      </section>
      )}

      {/* Idioma + Template Claro / Escuro */}
      <div id="sec-cfg-aparencia" className="grid grid-cols-1 gap-6 lg:grid-cols-2 scroll-mt-20">
        {/* Idioma */}
        <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
          <div className="flex items-center gap-2.5">
            <Globe className="h-5 w-5 text-blue-700" />
            <div>
              <h2 className="text-sm font-semibold text-slate-900">{copy.languageTitle}</h2>
              <p className="text-xs text-slate-500">{copy.languageSubtitle}</p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {LANGUAGE_OPTIONS.map((opt) => {
              const active = appSettings.language === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onUpdateAppSettings({ language: opt.id })}
                  className={`rounded-xl border p-3.5 text-left transition-all ${
                    active
                      ? 'border-blue-700 bg-blue-50/60 ring-1 ring-blue-700'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[11px] font-bold text-slate-500">
                      {opt.native}
                    </span>
                    {active && <Check className="h-3.5 w-3.5 text-blue-700" />}
                  </div>
                  <p className="mt-1.5 text-xs font-semibold text-slate-900">{opt.label}</p>
                </button>
              );
            })}
          </div>
        </section>

        {/* Template Claro ou Escuro */}
        <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
          <div className="flex items-center gap-2.5">
            {appSettings.themeMode === 'dark' ? (
              <Moon className="h-5 w-5 text-blue-700" />
            ) : (
              <Sun className="h-5 w-5 text-blue-700" />
            )}
            <div>
              <h2 className="text-sm font-semibold text-slate-900">{copy.themeTitle}</h2>
              <p className="text-xs text-slate-500">{copy.themeSubtitle}</p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => onUpdateAppSettings({ themeMode: 'light' })}
              className={`rounded-xl border p-4 text-left transition-all ${
                appSettings.themeMode === 'light'
                  ? 'border-blue-700 bg-blue-50/60 ring-1 ring-blue-700'
                  : 'border-slate-200 bg-white hover:border-slate-300'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                  <Sun className="h-4 w-4 text-amber-500" />
                  {copy.themeLight}
                </span>
                {appSettings.themeMode === 'light' && <Check className="h-4 w-4 text-blue-700" />}
              </div>
              <p className="mt-1.5 text-[11px] text-slate-500">{copy.themeLightDesc}</p>
            </button>

            <button
              type="button"
              onClick={() => onUpdateAppSettings({ themeMode: 'dark' })}
              className={`rounded-xl border p-4 text-left transition-all ${
                appSettings.themeMode === 'dark'
                  ? 'border-blue-700 bg-blue-50/60 ring-1 ring-blue-700'
                  : 'border-slate-200 bg-white hover:border-slate-300'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                  <Moon className="h-4 w-4 text-indigo-400" />
                  {copy.themeDark}
                </span>
                {appSettings.themeMode === 'dark' && <Check className="h-4 w-4 text-blue-700" />}
              </div>
              <p className="mt-1.5 text-[11px] text-slate-500">{copy.themeDarkDesc}</p>
            </button>
          </div>
        </section>
      </div>

      {/* 5 Opções de Cor */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
        <div className="flex items-center gap-2.5">
          <Palette className="h-5 w-5 text-blue-700" />
          <div>
            <h2 className="text-sm font-semibold text-slate-900">{copy.colorTitle}</h2>
            <p className="text-xs text-slate-500">{copy.colorSubtitle}</p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {COLOR_OPTIONS.map((color) => {
            const active = appSettings.accentColor === color.id;
            return (
              <button
                key={color.id}
                type="button"
                onClick={() => onUpdateAppSettings({ accentColor: color.id })}
                className={`flex items-center gap-3 rounded-xl border p-3.5 text-left transition-all ${
                  active
                    ? 'border-blue-700 bg-blue-50/60 ring-1 ring-blue-700'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <span
                  className="h-7 w-7 shrink-0 rounded-lg border border-black/10 flex items-center justify-center text-white"
                  style={{ backgroundColor: color.hex }}
                >
                  {active && <Check className="h-4 w-4" />}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-slate-900">{color.label}</p>
                  <p className="font-mono text-[10px] text-slate-500 uppercase">{color.hex}</p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* 5 Opções de Fonte */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
        <div className="flex items-center gap-2.5">
          <Type className="h-5 w-5 text-blue-700" />
          <div>
            <h2 className="text-sm font-semibold text-slate-900">{copy.fontTitle}</h2>
            <p className="text-xs text-slate-500">{copy.fontSubtitle}</p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {FONT_OPTIONS.map((font) => {
            const active = appSettings.fontFamily === font.id;
            return (
              <button
                key={font.id}
                type="button"
                onClick={() => onUpdateAppSettings({ fontFamily: font.id })}
                className={`rounded-xl border p-4 text-left transition-all ${
                  active
                    ? 'border-blue-700 bg-blue-50/60 ring-1 ring-blue-700'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span
                    className="text-sm font-bold text-slate-900"
                    style={{ fontFamily: font.familyCss }}
                  >
                    {font.label}
                  </span>
                  {active && <Check className="h-4 w-4 text-blue-700 shrink-0" />}
                </div>
                <p
                  className="mt-1.5 text-xs text-slate-500"
                  style={{ fontFamily: font.familyCss }}
                >
                  {font.sample}
                </p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Enquadramento por Dispositivo + 4 Opções de Layout */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2.5">
            <Layout className="h-5 w-5 text-blue-700" />
            <div>
              <h2 className="text-sm font-semibold text-slate-900">{copy.layoutTitle}</h2>
              <p className="text-xs text-slate-500">{copy.layoutSubtitle}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
            <div className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-700">
              {deviceProfile.deviceType === 'mobile' ? (
                <Smartphone className="h-3.5 w-3.5 text-blue-700 shrink-0" />
              ) : deviceProfile.deviceType === 'tablet' ? (
                <Tablet className="h-3.5 w-3.5 text-blue-700 shrink-0" />
              ) : (
                <Monitor className="h-3.5 w-3.5 text-blue-700 shrink-0" />
              )}
              <span>
                Detectado:{' '}
                <strong className="font-semibold text-slate-900">
                  {recommendedScreen.deviceClassification}
                </strong>
                <span className="font-mono text-[11px] text-slate-500 ml-1.5 tabular-nums">
                  ({deviceProfile.width}×{deviceProfile.height})
                </span>
              </span>
            </div>
            <PWAInstallButton variant="card" />
          </div>
        </div>

        {/* Diagnóstico de Dispositivo, Resolução & Enquadramento Adequado */}
        <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 md:grid-cols-3">
          <div className="space-y-1">
            <span className="block text-[11px] font-medium text-slate-500">
              Dispositivo Identificado
            </span>
            <p className="text-xs font-semibold text-slate-900">
              {recommendedScreen.deviceClassification}
            </p>
            <p className="text-[11px] text-slate-600">
              {getDeviceLabel(deviceProfile.deviceType, lang)} ·{' '}
              {deviceProfile.orientation === 'landscape' ? 'Paisagem' : 'Retrato'} ·{' '}
              {deviceProfile.isTouch ? 'Toque (Touch)' : 'Mouse / Teclado'}
            </p>
          </div>

          <div className="space-y-1">
            <span className="block text-[11px] font-medium text-slate-500">
              Resolução Atual &amp; Tela Física
            </span>
            <p className="font-mono text-xs font-semibold text-slate-900 tabular-nums">
              Janela: {deviceProfile.width} × {deviceProfile.height} px ({deviceProfile.aspectRatioLabel})
            </p>
            <p className="font-mono text-[11px] text-slate-600 tabular-nums">
              Tela: {deviceProfile.screenWidth} × {deviceProfile.screenHeight} px · Escala{' '}
              {Math.round(deviceProfile.dpr * 100)}%
            </p>
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="block text-[11px] font-medium text-slate-500">
                Resolução Adequada Recomendada
              </span>
              <span
                className={`text-[11px] font-semibold whitespace-nowrap ${
                  recommendedScreen.adequacyStatus === 'ideal'
                    ? 'text-emerald-700'
                    : recommendedScreen.adequacyStatus === 'janela_reduzida'
                      ? 'text-amber-700'
                      : 'text-blue-700'
                }`}
              >
                {recommendedScreen.adequacyLabel}
              </span>
            </div>
            <p className="font-mono text-xs font-semibold text-slate-900 tabular-nums">
              {recommendedScreen.recommendedResolution}
            </p>
            <p className="text-[11px] text-slate-600">
              {recommendedScreen.recommendedLayoutLabel} — {recommendedScreen.adequacyMessage}
            </p>
            {appSettings.layoutMode !== 'auto' && (
              <button
                type="button"
                onClick={() => onUpdateAppSettings({ layoutMode: 'auto' })}
                className="mt-1 inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-blue-700 hover:bg-blue-100 whitespace-nowrap"
              >
                Aplicar Enquadramento Automático
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {LAYOUT_OPTIONS.map((layout) => {
            const active = appSettings.layoutMode === layout.id;
            return (
              <button
                key={layout.id}
                type="button"
                onClick={() => onUpdateAppSettings({ layoutMode: layout.id })}
                className={`rounded-xl border p-4 text-left transition-all space-y-3 ${
                  active
                    ? 'border-blue-700 bg-blue-50/60 ring-1 ring-blue-700'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                {/* Mini Wireframe Preview */}
                <div className="h-16 w-full rounded-lg border border-slate-200 bg-slate-50 p-1.5 flex gap-1.5 overflow-hidden">
                  {layout.id === 'auto' && (
                    <div className="flex flex-1 items-center gap-1.5">
                      <div className="flex-1 h-full rounded border border-slate-200 bg-white p-1 flex gap-1">
                        <div className="w-2.5 rounded-sm bg-blue-700/70 h-full" />
                        <div className="flex-1 rounded-sm bg-slate-100" />
                      </div>
                      <div className="w-7 h-full rounded border border-slate-200 bg-white p-0.5 flex flex-col justify-between">
                        <div className="h-1 rounded-sm bg-blue-700/70" />
                        <div className="flex-1 my-0.5 rounded-sm bg-slate-100" />
                        <div className="h-1.5 rounded-sm bg-blue-700/70" />
                      </div>
                    </div>
                  )}
                  {layout.id === 'sidebar' && (
                    <>
                      <div className="w-1/4 rounded bg-slate-300/80 h-full" />
                      <div className="flex-1 flex flex-col gap-1">
                        <div className="h-2.5 w-full rounded bg-slate-200" />
                        <div className="flex-1 rounded bg-white border border-slate-200" />
                      </div>
                    </>
                  )}
                  {layout.id === 'compact' && (
                    <>
                      <div className="w-4 rounded bg-slate-300/80 h-full" />
                      <div className="flex-1 flex flex-col gap-1">
                        <div className="h-2.5 w-full rounded bg-slate-200" />
                        <div className="flex-1 rounded bg-white border border-slate-200" />
                      </div>
                    </>
                  )}
                  {layout.id === 'topbar' && (
                    <div className="flex-1 flex flex-col gap-1">
                      <div className="h-3.5 w-full rounded bg-slate-300/80" />
                      <div className="flex-1 rounded bg-white border border-slate-200" />
                    </div>
                  )}
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-900">{layout.label}</span>
                    {active && <Check className="h-4 w-4 text-blue-700 shrink-0" />}
                  </div>
                  <p className="mt-1 text-[11px] text-slate-500">{layout.desc}</p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Equipe & Usuários do Plano — Adicionar Gestor, Construtor, Cliente e Visitante */}
      {isGestor && subscription && usageCounts && onAddTeamMemberInvite && (
        <section
          id="sec-cfg-equipe"
          className="rounded-xl border border-slate-200 bg-white p-6 space-y-5 scroll-mt-20"
        >
          <div className="flex flex-col gap-2 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-2.5">
              <Users className="mt-0.5 h-5 w-5 text-blue-700 shrink-0" />
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  Equipe &amp; Usuários do Plano ({subscription.developerFullAccess ? 'Acesso Total' : getPlanDisplayName(subscription.planTier)})
                </h2>
                <p className="text-xs text-slate-500">
                  Adicione Gestores, Construtores, Clientes e Visitantes respeitando automaticamente o limite do plano contratado.
                </p>
              </div>
            </div>
          </div>

          {/* Cards com cotas e botões individuais de Adicionar */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {(
              [
                {
                  role: 'gestor' as TeamInviteRole,
                  title: 'Gestores',
                  singular: 'Gestor',
                  used: usageCounts.managers,
                  max: subscription.maxManagers,
                  desc: 'E-mail, celular, CPF e senha',
                  lockedFeature: false,
                },
                {
                  role: 'construtor' as TeamInviteRole,
                  title: 'Construtores',
                  singular: 'Construtor',
                  used: usageCounts.builders,
                  max: subscription.maxBuilders,
                  desc: 'Login e senha definidos por você',
                  lockedFeature: false,
                },
                {
                  role: 'cliente' as TeamInviteRole,
                  title: 'Clientes',
                  singular: 'Cliente',
                  used: usageCounts.clients,
                  max: subscription.maxClients,
                  desc: 'Login e senha definidos por você',
                  lockedFeature: false,
                },
                {
                  role: 'visitante' as TeamInviteRole,
                  title: 'Visitantes',
                  singular: 'Visitante',
                  used: usageCounts.visitors,
                  max: subscription.maxVisitors ?? 1,
                  desc: 'Acesso panorâmico e propostas',
                  lockedFeature: visitorPortalLocked,
                },
              ] as const
            ).map((card) => {
              const isUnlimited = Boolean(subscription.developerFullAccess);
              const atLimit = !isUnlimited && card.used >= card.max;
              const remaining = isUnlimited ? null : Math.max(0, card.max - card.used);
              const pct = isUnlimited
                ? 100
                : card.max > 0
                  ? Math.min(100, Math.round((card.used / card.max) * 100))
                  : 100;
              const isSelected = activeAddRole === card.role;

              return (
                <div
                  key={card.role}
                  className={`rounded-xl border p-4 flex flex-col justify-between gap-3 transition-colors ${
                    isSelected
                      ? 'border-blue-600 bg-blue-50/40'
                      : 'border-slate-200 bg-slate-50/70'
                  }`}
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-900">{card.title}</span>
                      <span
                        className={`font-mono text-xs font-bold tabular-nums ${
                          card.lockedFeature
                            ? 'text-amber-700'
                            : atLimit
                              ? 'text-red-600'
                              : 'text-emerald-700'
                        }`}
                      >
                        {card.used}/{isUnlimited ? '∞' : card.max}
                      </span>
                    </div>

                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                      <div
                        className={`h-full transition-all ${
                          card.lockedFeature
                            ? 'bg-amber-500'
                            : atLimit
                              ? 'bg-red-500'
                              : 'bg-blue-700'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>

                    <div className="space-y-0.5">
                      <p className="text-[11px] font-medium text-slate-700">
                        {card.lockedFeature
                          ? 'Indisponível neste plano'
                          : isUnlimited
                            ? 'Vagas ilimitadas'
                            : atLimit
                              ? 'Limite do plano atingido'
                              : remaining === 1
                                ? 'Resta 1 vaga disponível'
                                : `Restam ${remaining} vagas disponíveis`}
                      </p>
                      <p className="text-[11px] text-slate-500">{card.desc}</p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setInviteError(null);
                      setInviteSaved(null);
                      if (card.lockedFeature) {
                        onRequestVisitorUpgrade?.();
                        return;
                      }
                      if (atLimit) {
                        setInviteError(
                          `Limite de ${card.title.toLowerCase()} do ${getPlanDisplayName(subscription.planTier)} atingido (${card.used}/${card.max}). Desative ou remova um usuário ativo para liberar vaga.`
                        );
                        setActiveAddRole(null);
                        return;
                      }
                      if (activeAddRole === card.role) {
                        setActiveAddRole(null);
                        resetInviteForm();
                      } else {
                        resetInviteForm();
                        setActiveAddRole(card.role);
                      }
                    }}
                    className={`inline-flex w-full items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold whitespace-nowrap transition-colors ${
                      card.lockedFeature
                        ? 'border border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100'
                        : atLimit
                          ? 'border border-slate-200 bg-slate-100 text-slate-500 hover:bg-slate-200'
                          : isSelected
                            ? 'bg-slate-900 text-white hover:bg-slate-800'
                            : 'bg-blue-700 text-white hover:bg-blue-800'
                    }`}
                  >
                    {card.lockedFeature || atLimit ? (
                      <Lock className="h-3.5 w-3.5 shrink-0" />
                    ) : (
                      <UserPlus className="h-3.5 w-3.5 shrink-0" />
                    )}
                    {card.lockedFeature
                      ? 'Bloqueado'
                      : atLimit
                        ? `Limite (${card.used}/${card.max})`
                        : isSelected
                          ? 'Fechar Formulário'
                          : `Adicionar ${card.singular}`}
                  </button>
                </div>
              );
            })}
          </div>

          {inviteError && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-900">
              {inviteError}
            </div>
          )}

          {inviteSaved && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-800 inline-flex items-center gap-1.5">
              <Check className="h-3.5 w-3.5 shrink-0" />
              {inviteSaved}
            </div>
          )}

          {/* Formulário contextual para o perfil escolhido */}
          {activeAddRole && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setInviteError(null);
                setInviteSaved(null);
                const roleLabel =
                  activeAddRole === 'gestor'
                    ? 'Gestor'
                    : activeAddRole === 'construtor'
                      ? 'Construtor'
                      : activeAddRole === 'visitante'
                        ? 'Visitante'
                        : 'Cliente';
                const res = onAddTeamMemberInvite({
                  nome: inviteNome,
                  emailOrUsername: activeAddRole === 'gestor' ? inviteIdent : inviteCpf || inviteIdent,
                  username: activeAddRole === 'gestor' ? inviteUsername : inviteIdent || inviteCpf,
                  password: invitePassword,
                  telefone: activeAddRole === 'gestor' ? inviteTelefone : undefined,
                  cpf: activeAddRole === 'gestor' ? inviteCpf : formatCpfCnpjBR(inviteCpf),
                  projetoId: activeAddRole === 'gestor' ? undefined : inviteProjectId,
                  role: activeAddRole,
                });
                if (!res.ok) {
                  setInviteError(res.error ?? 'Não foi possível adicionar o usuário.');
                  return;
                }
                resetInviteForm();
                setActiveAddRole(null);
                setInviteSaved(`${roleLabel} adicionado com sucesso dentro da cota do plano.`);
                setTimeout(() => setInviteSaved(null), 3500);
              }}
              className="rounded-xl border border-blue-200 bg-blue-50/30 p-4 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs font-bold text-slate-900">
                    Novo{' '}
                    {activeAddRole === 'gestor'
                      ? 'Gestor (E-mail, Celular, CPF e Senha)'
                      : activeAddRole === 'construtor'
                        ? 'Construtor (Login e Senha definidos por você)'
                        : activeAddRole === 'visitante'
                          ? 'Visitante (Login e Senha definidos por você)'
                          : 'Cliente (Login e Senha definidos por você)'}
                  </h3>
                  <p className="text-[11px] text-slate-600">
                    {activeAddRole === 'gestor'
                      ? 'O Gestor adicional pode entrar com e-mail, celular, CPF ou usuário e a senha definida abaixo.'
                      : 'Este usuário acessará exclusivamente com o login e a senha escolhidos aqui.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setActiveAddRole(null);
                    resetInviteForm();
                  }}
                  className="text-xs font-medium text-slate-500 hover:text-slate-800"
                >
                  Cancelar
                </button>
              </div>

              {activeAddRole === 'gestor' ? (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-slate-700">
                      Nome Completo *
                    </label>
                    <input
                      type="text"
                      required
                      value={inviteNome}
                      onChange={(e) => setInviteNome(e.target.value)}
                      placeholder="Ex: Carlos Mendes"
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs focus:border-blue-600 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-slate-700">
                      E-mail *
                    </label>
                    <input
                      type="email"
                      required
                      value={inviteIdent}
                      onChange={(e) => setInviteIdent(e.target.value)}
                      placeholder="gestor@empresa.com.br"
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs focus:border-blue-600 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-slate-700">
                      Celular (WhatsApp)
                    </label>
                    <input
                      type="tel"
                      value={inviteTelefone}
                      onChange={(e) => setInviteTelefone(formatPhoneInput(e.target.value))}
                      placeholder="(11) 99999-9999"
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs tabular-nums focus:border-blue-600 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-slate-700">
                      CPF
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={inviteCpf}
                      onChange={(e) => setInviteCpf(formatCpfInput(e.target.value))}
                      placeholder="000.000.000-00"
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs tabular-nums focus:border-blue-600 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-slate-700">
                      Usuário (opcional)
                    </label>
                    <input
                      type="text"
                      value={inviteUsername}
                      onChange={(e) => setInviteUsername(e.target.value)}
                      placeholder="Ex: carlos.gestor"
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs focus:border-blue-600 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-slate-700">
                      Senha * (mín. 6)
                    </label>
                    <div className="relative">
                      <input
                        type={inviteShowPass ? 'text' : 'password'}
                        required
                        minLength={6}
                        value={invitePassword}
                        onChange={(e) => setInvitePassword(e.target.value)}
                        placeholder="Defina a senha"
                        className="w-full rounded-lg border border-slate-200 bg-white pl-3 pr-16 py-2 text-xs focus:border-blue-600 focus:outline-none"
                      />
                      <div className="absolute right-1.5 top-1/2 -translate-y-1/2 flex items-center gap-0.5">
                        <button
                          type="button"
                          onClick={() => setInviteShowPass((v) => !v)}
                          className="rounded p-1 text-slate-400 hover:text-slate-700"
                        >
                          {inviteShowPass ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                        </button>
                        <button
                          type="button"
                          onClick={generateInvitePassword}
                          className="rounded p-1 text-blue-700 hover:bg-blue-50"
                          title="Gerar senha aleatória"
                        >
                          <RefreshCw className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-slate-700">
                      Nome Completo *
                    </label>
                    <input
                      type="text"
                      required
                      value={inviteNome}
                      onChange={(e) => setInviteNome(e.target.value)}
                      placeholder="Ex: João Silva"
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs focus:border-blue-600 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-slate-700">
                      CPF / CNPJ *
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      required
                      value={inviteCpf}
                      onChange={(e) => setInviteCpf(formatCpfCnpjBR(e.target.value))}
                      placeholder="000.000.000-00 ou CNPJ"
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs tabular-nums focus:border-blue-600 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-slate-700">
                      Senha de Acesso *
                    </label>
                    <div className="relative">
                      <input
                        type={inviteShowPass ? 'text' : 'password'}
                        required
                        minLength={3}
                        value={invitePassword}
                        onChange={(e) => setInvitePassword(e.target.value)}
                        placeholder="Defina a senha"
                        className="w-full rounded-lg border border-slate-200 bg-white pl-3 pr-16 py-2 text-xs focus:border-blue-600 focus:outline-none"
                      />
                      <div className="absolute right-1.5 top-1/2 -translate-y-1/2 flex items-center gap-0.5">
                        <button
                          type="button"
                          onClick={() => setInviteShowPass((v) => !v)}
                          className="rounded p-1 text-slate-400 hover:text-slate-700"
                        >
                          {inviteShowPass ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                        </button>
                        <button
                          type="button"
                          onClick={generateInvitePassword}
                          className="rounded p-1 text-blue-700 hover:bg-blue-50"
                          title="Gerar senha aleatória"
                        >
                          <RefreshCw className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-slate-700">
                      Obra Vinculada *
                    </label>
                    <select
                      value={inviteProjectId}
                      onChange={(e) => setInviteProjectId(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs focus:border-blue-600 focus:outline-none"
                    >
                      {projects.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.nome} {p.codigoObra ? `(Cód. ${p.codigoObra})` : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}

              <div className="flex justify-end">
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 whitespace-nowrap"
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  Salvar{' '}
                  {activeAddRole === 'gestor'
                    ? 'Gestor'
                    : activeAddRole === 'construtor'
                      ? 'Construtor'
                      : activeAddRole === 'visitante'
                        ? 'Visitante'
                        : 'Cliente'}
                </button>
              </div>
            </form>
          )}

          {/* Lista de usuários adicionados */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-slate-900">
                Usuários Cadastrados ({teamMembers.length})
              </h3>
              <span className="text-[11px] text-slate-500">
                Titular ({gestorAccount.username}) contabilizado como Gestor 1
              </span>
            </div>

            {teamMembers.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50/70 px-4 py-5 text-center text-xs text-slate-500">
                Nenhum usuário extra adicionado ainda. Clique em{' '}
                <strong>Adicionar Gestor</strong>, <strong>Adicionar Construtor</strong> ou{' '}
                <strong>Adicionar Cliente</strong> acima para cadastrar dentro do seu plano.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white overflow-hidden">
                {teamMembers.map((member) => {
                  const roleLabel =
                    member.role === 'gestor'
                      ? 'Gestor'
                      : member.role === 'construtor'
                        ? 'Construtor'
                        : member.role === 'visitante'
                          ? 'Visitante'
                          : 'Cliente';
                  const roleBadgeTone =
                    member.role === 'gestor'
                      ? 'border-blue-200 bg-blue-50 text-blue-800'
                      : member.role === 'construtor'
                        ? 'border-amber-200 bg-amber-50 text-amber-800'
                        : member.role === 'visitante'
                          ? 'border-slate-200 bg-slate-100 text-slate-700'
                          : 'border-emerald-200 bg-emerald-50 text-emerald-800';
                  const linkedProjectObj = member.projetoId
                    ? projects.find((p) => p.id === member.projetoId)
                    : undefined;
                  const linkedProject = linkedProjectObj?.nome ?? null;
                  const linkedObraCode = linkedProjectObj?.codigoObra ?? null;
                  const passRevealed = Boolean(revealedMemberPass[member.id]);
                  const loginDisplay = member.role === 'gestor'
                    ? (member.username || member.emailOrUsername)
                    : (member.cpf || member.username || member.emailOrUsername);
                  return (
                    <div
                      key={member.id}
                      className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between text-xs"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-slate-900 truncate">{member.nome}</span>
                          <span className={`rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${roleBadgeTone}`}>
                            {roleLabel}
                          </span>
                          {linkedProject && (
                            <span className="text-[11px] text-slate-500 truncate">
                              · Obra: {linkedProject}
                              {linkedObraCode ? ` (Cód. ${linkedObraCode})` : ''}
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-slate-600">
                          <span>
                            {member.role === 'gestor' ? 'Login:' : 'CPF/CNPJ:'}{' '}
                            <strong className="font-mono text-slate-800">{loginDisplay}</strong>
                          </span>
                          {member.role === 'gestor' && member.emailOrUsername !== loginDisplay && (
                            <span>E-mail: {member.emailOrUsername}</span>
                          )}
                          {member.telefone && <span>Tel: {member.telefone}</span>}
                          {member.role === 'gestor' && member.cpf && <span>CPF: {member.cpf}</span>}
                          {member.password && (
                            <span className="inline-flex items-center gap-1">
                              Senha:{' '}
                              <strong className="font-mono text-slate-800">
                                {passRevealed ? member.password : '••••••'}
                              </strong>
                              <button
                                type="button"
                                onClick={() =>
                                  setRevealedMemberPass((prev) => ({
                                    ...prev,
                                    [member.id]: !prev[member.id],
                                  }))
                                }
                                className="text-slate-400 hover:text-slate-700"
                                title="Mostrar ou ocultar senha"
                              >
                                {passRevealed ? (
                                  <EyeOff className="h-3 w-3" />
                                ) : (
                                  <Eye className="h-3 w-3" />
                                )}
                              </button>
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {member.password && (
                          <button
                            type="button"
                            onClick={() => {
                              const shareText =
                                member.role === 'gestor'
                                  ? `Acesso MaisObra — ${roleLabel}\nNome: ${member.nome}\nLogin: ${loginDisplay}\nSenha: ${member.password}`
                                  : `Acesso MaisObra — ${roleLabel}\nNome: ${member.nome}\nObra: ${linkedProject || ''}\nCódigo da Obra: ${linkedObraCode || ''}\nCPF / CNPJ: ${loginDisplay}\nSenha: ${member.password}`;
                              void copyTextWithFallback(shareText).then((ok) => {
                                if (ok) {
                                  setCopiedMemberId(member.id);
                                  setTimeout(() => setCopiedMemberId(null), 2000);
                                }
                              });
                            }}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                          >
                            {copiedMemberId === member.id ? (
                              <Check className="h-3 w-3 text-emerald-600" />
                            ) : (
                              <Copy className="h-3 w-3" />
                            )}
                            {copiedMemberId === member.id ? 'Copiado' : 'Copiar'}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            const res = onToggleTeamMemberActive?.(member.id);
                            if (res && res.ok === false) {
                              setInviteError(
                                `Limite de ${roleLabel.toLowerCase()}s ativos do plano atingido.`
                              );
                            }
                          }}
                          className={`rounded-md border px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap ${
                            member.ativo
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                              : 'border-slate-200 bg-slate-100 text-slate-600 hover:bg-slate-200'
                          }`}
                        >
                          {member.ativo ? 'Ativo' : 'Inativo'}
                        </button>
                        <button
                          type="button"
                          onClick={() => onRemoveTeamMemberInvite?.(member.id)}
                          className="rounded-md border border-red-200 bg-white p-1.5 text-red-600 hover:bg-red-50"
                          title="Remover usuário"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      )}

      {/* Acesso Unificado da Obra: Construtor, Cliente e Visitante (Configurável pelo Gestor) */}
      {isGestor && (
        <section id="sec-cfg-visitante" className="rounded-xl border border-slate-200 bg-white p-6 space-y-6 scroll-mt-20">
          <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-2.5">
              <UserCheck className="mt-0.5 h-5 w-5 text-blue-700 shrink-0" />
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  Acesso da Obra (Construtor, Cliente e Visitante) · {project.nome}
                </h2>
                <p className="text-xs text-slate-500">
                  Selecione o perfil abaixo para configurar CPF / CNPJ, senha e validade desta obra respeitando as cotas e recursos do seu plano.
                </p>
              </div>
            </div>

            {selectedRoleLocked ? (
              <button
                type="button"
                onClick={() => onRequestVisitorUpgrade?.()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100 whitespace-nowrap shrink-0"
              >
                <Lock className="h-3.5 w-3.5 text-amber-600" />
                Liberar no Plano Prata ({PLAN_CONFIGS.prata.priceFormatted}/mês)
              </button>
            ) : (
              <label className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800 cursor-pointer shrink-0">
                <input
                  type="checkbox"
                  checked={currentDraft.ativo}
                  onChange={(e) => {
                    const next = e.target.checked;
                    const res = onUpdateProjectAuthAccount(selectedAccessRole, { ativo: next });
                    if (res && res.ok === false) return;
                    updateCurrentDraft({ ativo: next });
                  }}
                  className="h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                />
                {currentDraft.ativo
                  ? `Acesso ${currentRoleLabel} Habilitado`
                  : `Acesso ${currentRoleLabel} Desabilitado`}
              </label>
            )}
          </div>

          {/* Highlighted 5-digit Obra Code generated by the app */}
          <div className="flex flex-col gap-3 rounded-xl border border-blue-200 bg-blue-50/60 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <span className="block text-[11px] font-semibold uppercase tracking-wide text-blue-800">
                Código Único da Obra (gerado automaticamente pelo app)
              </span>
              <p className="mt-0.5 text-xs text-slate-600">
                Construtor, Cliente e Visitante devem informar este código de 5 dígitos junto ao CPF/CNPJ cadastrado e à senha criada por você.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span className="rounded-lg border border-blue-200 bg-white px-4 py-2 font-mono text-lg font-bold tracking-[0.25em] text-blue-900 tabular-nums">
                {activeObraCode}
              </span>
              <button
                type="button"
                onClick={handleCopyObraCode}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-800 whitespace-nowrap"
              >
                {copiedObraCode ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copiedObraCode ? 'Copiado' : 'Copiar'}
              </button>
            </div>
          </div>

          {/* Quick Role Status & Plan Quota Overview */}
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            {(['construtor', 'cliente', 'visitante'] as const).map((role) => {
              const meta = getRolePlanMeta(role);
              const draft = accessDrafts[role];
              const isSelected = selectedAccessRole === role;
              return (
                <button
                  key={role}
                  type="button"
                  onClick={() => {
                    setSelectedAccessRole(role);
                    setAccessError('');
                    setAccessSaved(false);
                  }}
                  className={`rounded-lg border p-3 text-left transition-colors ${
                    isSelected
                      ? 'border-blue-600 bg-blue-50/50'
                      : 'border-slate-200 bg-slate-50/60 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-900">
                      {ROLE_LABELS_I18N[lang][role]}
                    </span>
                    <span
                      className={`font-mono text-[11px] font-bold tabular-nums ${
                        meta.featureLocked
                          ? 'text-amber-700'
                          : meta.limitReachedForEnable
                            ? 'text-red-600'
                            : 'text-emerald-700'
                      }`}
                    >
                      {meta.used}/{isUnlimitedPlan ? '∞' : meta.max}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-slate-600 truncate">
                    {meta.featureLocked
                      ? `Bloqueado · Plano Prata (${PLAN_CONFIGS.prata.priceFormatted}/mês)`
                      : meta.isCurrentlyActive
                        ? draft.cpfCnpj
                          ? `Ativo · ${draft.cpfCnpj}`
                          : 'Ativo nesta obra'
                        : meta.limitReachedForEnable
                          ? `Limite atingido (${meta.used}/${meta.max})`
                          : 'Inativo nesta obra'}
                  </p>
                </button>
              );
            })}
          </div>

          {selectedRoleMeta.limitReachedForEnable && (
            <div className="flex flex-col gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900 sm:flex-row sm:items-center sm:justify-between">
              <span>
                Limite de <strong>{currentRoleLabel}s</strong> do{' '}
                <strong>{getPlanDisplayName(effectivePlanTier)}</strong> atingido ({selectedRoleMeta.used}/{selectedRoleMeta.max}). Desative outro acesso ou faça upgrade para o{' '}
                <strong>{selectedRoleMeta.recommendedCfg.name}</strong> ({selectedRoleMeta.recommendedCfg.priceFormatted}/mês).
              </span>
              {onOpenPricing && (
                <button
                  type="button"
                  onClick={onOpenPricing}
                  className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-amber-900 hover:bg-amber-100 whitespace-nowrap shrink-0"
                >
                  Ver Planos
                </button>
              )}
            </div>
          )}

          {/* Single Unified Form */}
          <form onSubmit={handleSaveUnifiedAccess} className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Tipo de Usuário *
                </label>
                <select
                  value={selectedAccessRole}
                  onChange={(e) => {
                    setSelectedAccessRole(e.target.value as ProjectAccessRole);
                    setAccessError('');
                    setAccessSaved(false);
                  }}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-900 focus:border-blue-600 focus:outline-none"
                >
                  <option value="construtor">
                    Construtor ({usageCounts?.builders ?? 0}/{isUnlimitedPlan ? '∞' : (subscription?.maxBuilders ?? effectivePlanCfg.maxBuilders)})
                  </option>
                  <option value="cliente">
                    Cliente ({usageCounts?.clients ?? 0}/{isUnlimitedPlan ? '∞' : (subscription?.maxClients ?? effectivePlanCfg.maxClients)})
                  </option>
                  <option value="visitante">
                    Visitante{visitorPortalLocked ? ' (Plano Prata)' : ` (${usageCounts?.visitors ?? 0}/${isUnlimitedPlan ? '∞' : (subscription?.maxVisitors ?? effectivePlanCfg.maxVisitors)})`}
                  </option>
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  CPF / CNPJ do {currentRoleLabel} *
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  required
                  value={currentDraft.cpfCnpj}
                  onChange={(e) => updateCurrentDraft({ cpfCnpj: formatCpfCnpjBR(e.target.value) })}
                  placeholder="000.000.000-00 ou CNPJ"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Senha do {currentRoleLabel} *
                </label>
                <div className="relative">
                  <input
                    type={showAccessPass ? 'text' : 'password'}
                    required={!supabaseStatus.multiUserReady}
                    value={currentDraft.password}
                    onChange={(e) => updateCurrentDraft({ password: e.target.value })}
                    placeholder={supabaseStatus.multiUserReady ? 'Deixe vazio para manter' : 'Defina a senha'}
                    className="w-full rounded-lg border border-slate-200 pl-3 pr-16 py-2 text-sm tabular-nums focus:border-blue-600 focus:outline-none"
                  />
                  <div className="absolute right-1.5 top-1/2 -translate-y-1/2 flex items-center gap-0.5">
                    <button
                      type="button"
                      onClick={() => setShowAccessPass((s) => !s)}
                      className="rounded p-1 text-slate-400 hover:text-slate-700"
                      title="Mostrar ou ocultar senha"
                    >
                      {showAccessPass ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                    </button>
                    <button
                      type="button"
                      onClick={handleGenerateAccessPassword}
                      className="rounded p-1 text-blue-700 hover:bg-blue-50"
                      title="Gerar senha aleatória"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Nome de Exibição
                </label>
                <input
                  type="text"
                  value={currentDraft.displayName}
                  onChange={(e) => updateCurrentDraft({ displayName: e.target.value })}
                  placeholder={
                    selectedAccessRole === 'construtor'
                      ? 'Ex: Eng. / Mestre da Obra'
                      : selectedAccessRole === 'cliente'
                        ? 'Ex: Proprietário da Obra'
                        : 'Ex: Fornecedor / Parceiro'
                  }
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Validade do Acesso (opcional)
                </label>
                <input
                  type="date"
                  value={currentDraft.expiraEm}
                  onChange={(e) => updateCurrentDraft({ expiraEm: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Observações do Acesso ({currentRoleLabel})
                </label>
                <input
                  type="text"
                  value={currentDraft.obs}
                  onChange={(e) => updateCurrentDraft({ obs: e.target.value })}
                  placeholder={
                    selectedAccessRole === 'visitante'
                      ? 'Ex: Acesso liberado para envio de propostas de esquadrias e marmoraria'
                      : selectedAccessRole === 'construtor'
                        ? 'Ex: Acesso operacional para acompanhamento da execução da obra'
                        : 'Ex: Acesso do proprietário para acompanhamento da obra'
                  }
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopyUnifiedInvite}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  {copiedInvite ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                  {copiedInvite ? 'Convite Copiado' : `Copiar Acesso (${currentRoleLabel})`}
                </button>
                <button
                  type="button"
                  onClick={() => onOpenWhatsApp(unifiedInviteText, '', currentDraft.displayName || currentRoleLabel)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  Enviar Convite via WhatsApp
                </button>
                {accessSaved && (
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                    <Check className="h-3.5 w-3.5" /> {copy.savedFeedback}
                  </span>
                )}
                {accessError && (
                  <span className="text-xs font-medium text-red-600">{accessError}</span>
                )}
              </div>

              <button
                type={selectedRoleLocked ? 'button' : 'submit'}
                onClick={selectedRoleLocked ? () => onRequestVisitorUpgrade?.() : undefined}
                className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold whitespace-nowrap ${
                  selectedRoleLocked
                    ? 'border border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100'
                    : 'bg-blue-700 text-white hover:bg-blue-800'
                }`}
              >
                {selectedRoleLocked && <Lock className="h-3.5 w-3.5 text-amber-600" />}
                {selectedRoleLocked
                  ? `Liberar no Plano Prata (${PLAN_CONFIGS.prata.priceFormatted}/mês)`
                  : `Salvar Acesso do ${currentRoleLabel}`}
              </button>
            </div>
          </form>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-[11px] text-slate-500">
            <span>
              Plano atual:{' '}
              <strong className="text-slate-700">
                {subscription?.developerFullAccess
                  ? 'Acesso Total (sem limites)'
                  : `${getPlanDisplayName(effectivePlanTier)} (${effectivePlanCfg.priceFormatted}/mês)`}
              </strong>
              {!isUnlimitedPlan && (
                <>
                  {' · '}Cotas: {subscription?.maxBuilders ?? effectivePlanCfg.maxBuilders} Construtor(es),{' '}
                  {subscription?.maxClients ?? effectivePlanCfg.maxClients} Cliente(s),{' '}
                  {subscription?.maxVisitors ?? effectivePlanCfg.maxVisitors} Visitante(s)
                </>
              )}
            </span>
            <button
              type="button"
              onClick={() => document.getElementById('sec-cfg-senha')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
              className="inline-flex items-center gap-1 font-medium text-blue-700 hover:underline"
            >
              <KeyRound className="h-3 w-3" />
              Alterar minha senha de Gestor
            </button>
          </div>
        </section>
      )}

      {/* Portais de Acesso, Matriz de Permissões & Push (Integrado em Configurações) */}
      {(canManagePermissions || isGestor) && (
        <section id="sec-cfg-permissoes" className="scroll-mt-20">
          <PermissoesView
            embedded
            project={project}
            activeRole={activeRole}
            permissions={permissions}
            onTogglePermission={onTogglePermission}
            onToggleGestorOnlyDiario={onToggleGestorOnlyDiario}
            onResetPermissions={onResetPermissions}
            onUpdatePushPrefs={onUpdatePushPrefs}
            onTestPush={onTestPush}
          />
        </section>
      )}

      {/* Arquivar ou Excluir Obra (Somente Gestor) */}
      {isGestor && (
      <section id="sec-cfg-ciclo" className="rounded-xl border border-slate-200 bg-white p-6 space-y-5 scroll-mt-20">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <Archive className="mt-0.5 h-5 w-5 text-amber-600 shrink-0" />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-semibold text-slate-900">
                  {copy.projectLifecycleTitle}
                </h2>
                {project.arquivada && (
                  <span className="text-xs font-semibold text-amber-700">
                    · {copy.archivedBadge}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500">{copy.projectLifecycleSubtitle}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onToggleArchiveProject(project.id)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100 whitespace-nowrap"
            >
              {project.arquivada ? (
                <>
                  <ArchiveRestore className="h-3.5 w-3.5" />
                  {copy.unarchiveProjectBtn}
                </>
              ) : (
                <>
                  <Archive className="h-3.5 w-3.5" />
                  {copy.archiveProjectBtn}
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => setConfirmDeleteTarget(project)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-semibold text-red-700 hover:bg-red-100 whitespace-nowrap"
            >
              <Trash2 className="h-3.5 w-3.5" />
              {copy.deleteProjectBtn}
            </button>
          </div>
        </div>

        {archivedProjects.length > 0 && (
          <div className="border-t border-slate-100 pt-4 space-y-2.5">
            <h3 className="text-xs font-semibold text-slate-700">
              {copy.archivedListTitle} ({archivedProjects.length})
            </h3>
            <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
              {archivedProjects.map((arch) => (
                <div
                  key={arch.id}
                  className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-slate-900">{arch.nome}</p>
                    <p className="text-[11px] text-slate-500 truncate">
                      {arch.endereco || arch.clienteNome || copy.archivedBadge}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onSelectProject(arch.id)}
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                    >
                      {copy.openProjectBtn}
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleArchiveProject(arch.id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <ArchiveRestore className="h-3 w-3" />
                      {copy.unarchiveProjectBtn}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteTarget(arch)}
                      className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 text-[11px] font-medium text-red-700 hover:bg-red-100"
                    >
                      <Trash2 className="h-3 w-3" />
                      {copy.deleteProjectBtn}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>
      )}

      {/* Modal de Confirmação de Exclusão da Obra */}
      {confirmDeleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl space-y-4">
            <div className="flex items-start gap-3">
              <div className="rounded-lg bg-red-50 p-2 text-red-600 shrink-0">
                <Trash2 className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  {copy.deleteConfirmTitle}
                </h3>
                <p className="mt-1 text-xs font-medium text-slate-800">
                  {confirmDeleteTarget.nome}
                </p>
                <p className="mt-1 text-xs text-slate-500">{copy.deleteConfirmDesc}</p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={() => setConfirmDeleteTarget(null)}
                className="rounded-lg px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100"
              >
                {copy.cancelBtn}
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeleteProject(confirmDeleteTarget.id);
                  setConfirmDeleteTarget(null);
                }}
                className="rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700"
              >
                {copy.deleteConfirmBtn}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Discreto acesso exclusivo do programador / criador do aplicativo */}
      <div className="flex items-center justify-end border-t border-slate-200/70 pt-4">
        <button
          type="button"
          onClick={() => (devUnlocked ? setDevUnlocked(false) : openDeveloperGate())}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-medium text-slate-500 transition-colors hover:border-slate-300 hover:text-slate-800 whitespace-nowrap shrink-0"
        >
          {devUnlocked ? <Unlock className="h-3.5 w-3.5 text-emerald-600" /> : <Lock className="h-3.5 w-3.5" />}
          {devUnlocked ? 'Bloquear Área do Programador' : 'Área do Programador'}
        </button>
      </div>

      {/* Modal de Senha Exclusiva do Criador / Programador */}
      {devModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSubmitDeveloperGate}
            className="w-full max-w-sm rounded-xl border border-slate-200 bg-white p-6 shadow-xl space-y-4"
          >
            <div className="flex items-start gap-3">
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-2 text-slate-700 shrink-0">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  {devModalMode === 'setup'
                    ? 'Definir Senha do Programador'
                    : devModalMode === 'change'
                      ? 'Alterar Senha do Programador'
                      : 'Acesso do Programador'}
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  {devModalMode === 'setup'
                    ? 'Crie uma senha exclusiva do criador do app para liberar as configurações técnicas e o banco na nuvem.'
                    : devModalMode === 'change'
                      ? 'Defina a nova senha de acesso à área técnica do aplicativo.'
                      : 'Área restrita ao criador do aplicativo. Digite sua senha para visualizar o painel técnico.'}
                </p>
              </div>
            </div>

            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-[11px] font-medium text-slate-600">
                  {devModalMode === 'unlock' ? 'Senha do Programador' : 'Nova Senha (mín. 6 caracteres)'}
                </label>
                <div className="relative">
                  <input
                    type={devShowPass ? 'text' : 'password'}
                    autoFocus
                    required
                    value={devPasswordInput}
                    onChange={(e) => setDevPasswordInput(e.target.value)}
                    placeholder="••••••"
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 pr-9 text-xs focus:border-blue-600 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setDevShowPass((s) => !s)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                    tabIndex={-1}
                  >
                    {devShowPass ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                  </button>
                </div>
              </div>

              {devModalMode !== 'unlock' && (
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-slate-600">
                    Confirmar Senha
                  </label>
                  <input
                    type={devShowPass ? 'text' : 'password'}
                    required
                    value={devPasswordConfirm}
                    onChange={(e) => setDevPasswordConfirm(e.target.value)}
                    placeholder="••••••"
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs focus:border-blue-600 focus:outline-none"
                  />
                </div>
              )}

              {devError && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                  {devError}
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={() => {
                  setDevModalOpen(false);
                  setDevError(null);
                }}
                className="rounded-lg px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={devBusy}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap"
              >
                <KeyRound className="h-3.5 w-3.5" />
                {devModalMode === 'unlock' ? 'Desbloquear' : 'Salvar e Liberar'}
              </button>
            </div>
          </form>
        </div>
      )}
      <DriveAuthPromptModal
        isOpen={driveUpload.authPromptOpen}
        projectName={project.nome}
        expectedAccountEmail={driveUpload.expectedAccountEmail}
        pendingFileCount={driveUpload.pendingFileCount}
        errorMsg={driveUpload.uploadError}
        onSignInAndUpload={driveUpload.handleSignInAndUpload}
        onCancel={driveUpload.cancelAuthPrompt}
      />
    </div>
  );
};
