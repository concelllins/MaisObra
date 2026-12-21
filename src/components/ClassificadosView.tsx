import React, { useEffect, useMemo, useState } from 'react';
import {
  Building2,
  Camera,
  Check,
  Copy,
  Edit3,
  Eye,
  EyeOff,
  Hammer,
  Home,
  KeyRound,
  LandPlot,
  Lock,
  MapPin,
  MessageCircle,
  Phone,
  Plus,
  Search,
  Settings,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import {
  AuthAccount,
  ClassificadoCategoria,
  ClassificadoItem,
  ClassificadoStatus,
  ObraProject,
  UserProfile,
  UserRole,
} from '../types';
import { formatCurrency, formatDateBR, formatNumber } from '../utils/format';
import { NavSignal } from '../utils/navTopics';
import { useDrivePhotoUpload } from '../hooks/useDrivePhotoUpload';
import {
  deleteDriveFile,
  extractDriveFileId,
  getDriveAccessToken,
  isDrivePhotoRef,
} from '../lib/googleDrive';
import { DriveImage } from './DriveImage';
import { DriveAuthPromptModal, DriveDeleteConfirmModal } from './DrivePhotoDialogs';

interface ClassificadosViewProps {
  project: ObraProject;
  activeRole: UserRole;
  userProfile: UserProfile;
  classificados: ClassificadoItem[];
  navSignal?: NavSignal | null;
  onTopicSync?: (topicId: string) => void;
  onAddClassificado: (item: Omit<ClassificadoItem, 'id' | 'criadoEm'>) => ClassificadoItem;
  onUpdateClassificado: (id: string, patch: Partial<ClassificadoItem>) => void;
  onDeleteClassificado: (id: string) => void;
  onUpdateVisitanteAccount: (patch: Partial<AuthAccount>) => void;
  onOpenConfigVisitante: () => void;
  onOpenWhatsApp: (message?: string, phone?: string, label?: string) => void;
  visitorPortalLocked?: boolean;
  onRequestVisitorUpgrade?: () => void;
}

const CATEGORIA_META: Record<
  ClassificadoCategoria,
  {
    label: string;
    shortLabel: string;
    dotClass: string;
    textClass: string;
    icon: React.ComponentType<{ className?: string }>;
  }
> = {
  terreno: {
    label: 'Terreno',
    shortLabel: 'Terrenos',
    dotClass: 'bg-emerald-600',
    textClass: 'text-emerald-700',
    icon: LandPlot,
  },
  casa_reforma: {
    label: 'Casa para Reforma',
    shortLabel: 'Casas p/ Reforma',
    dotClass: 'bg-amber-600',
    textClass: 'text-amber-700',
    icon: Hammer,
  },
  casa_construcao: {
    label: 'Casa em Construção',
    shortLabel: 'Em Construção',
    dotClass: 'bg-blue-700',
    textClass: 'text-blue-700',
    icon: Building2,
  },
};

const STATUS_META: Record<
  ClassificadoStatus,
  { label: string; badgeClass: string }
> = {
  disponivel: {
    label: 'Disponível',
    badgeClass: 'text-emerald-700 bg-emerald-50 border-emerald-200',
  },
  reservado: {
    label: 'Reservado',
    badgeClass: 'text-amber-700 bg-amber-50 border-amber-200',
  },
  vendido: {
    label: 'Vendido',
    badgeClass: 'text-slate-600 bg-slate-100 border-slate-200',
  },
  pausado: {
    label: 'Pausado',
    badgeClass: 'text-slate-500 bg-slate-50 border-slate-200',
  },
};

interface ClassificadoFormState {
  categoria: ClassificadoCategoria;
  titulo: string;
  descricao: string;
  preco: string;
  areaTerrenoM2: string;
  areaConstruidaM2: string;
  cidade: string;
  bairro: string;
  endereco: string;
  quartos: string;
  banheiros: string;
  vagas: string;
  percentualObra: string;
  situacaoDocumental: string;
  aceitaPermuta: boolean;
  aceitaFinanciamento: boolean;
  fotosUrls: string[];
  anuncianteNome: string;
  anuncianteTelefone: string;
  anuncianteEmail: string;
  status: ClassificadoStatus;
}

function BlueprintPlaceholder({ categoria }: { categoria: ClassificadoCategoria }) {
  const label = CATEGORIA_META[categoria].label;
  return (
    <div className="relative flex h-full w-full flex-col items-center justify-center bg-slate-900 text-slate-300 overflow-hidden select-none">
      <svg
        className="absolute inset-0 h-full w-full opacity-20"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <defs>
          <pattern id={`grid-${categoria}`} width="24" height="24" patternUnits="userSpaceOnUse">
            <path d="M 24 0 L 0 0 0 24" fill="none" stroke="currentColor" strokeWidth="0.6" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill={`url(#grid-${categoria})`} />
      </svg>
      <div className="relative z-10 flex flex-col items-center gap-2 px-4 text-center">
        {categoria === 'terreno' ? (
          <LandPlot className="h-9 w-9 text-emerald-400" />
        ) : categoria === 'casa_reforma' ? (
          <Hammer className="h-9 w-9 text-amber-400" />
        ) : (
          <Home className="h-9 w-9 text-blue-400" />
        )}
        <span className="font-mono text-[11px] uppercase tracking-widest text-slate-300">
          {label} · Sem foto anexada
        </span>
      </div>
    </div>
  );
}

export const ClassificadosView: React.FC<ClassificadosViewProps> = ({
  project,
  activeRole,
  userProfile,
  classificados,
  navSignal,
  onTopicSync,
  onAddClassificado,
  onUpdateClassificado,
  onDeleteClassificado,
  onUpdateVisitanteAccount,
  onOpenConfigVisitante,
  onOpenWhatsApp,
  visitorPortalLocked = false,
  onRequestVisitorUpgrade,
}) => {
  const canPublish = activeRole === 'gestor' || activeRole === 'visitante';
  const isGestor = activeRole === 'gestor';

  const [categoriaFilter, setCategoriaFilter] = useState<'todos' | ClassificadoCategoria>('todos');
  const [statusFilter, setStatusFilter] = useState<'todos' | ClassificadoStatus>('todos');
  const [searchTerm, setSearchTerm] = useState('');
  const [sortBy, setSortBy] = useState<'recentes' | 'menor_preco' | 'maior_preco' | 'maior_area'>('recentes');

  const [showVisitorPass, setShowVisitorPass] = useState(false);
  const [copiedInvite, setCopiedInvite] = useState(false);

  const [formOpen, setFormOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<ClassificadoItem | null>(null);
  const [detailItem, setDetailItem] = useState<ClassificadoItem | null>(null);
  const [detailPhotoIdx, setDetailPhotoIdx] = useState(0);
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});
  const [deleteTarget, setDeleteTarget] = useState<
    | { kind: 'draftPhoto'; index: number; url: string }
    | { kind: 'listing'; item: ClassificadoItem }
    | null
  >(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const driveUpload = useDrivePhotoUpload(project);

  const defaultAdvertiserName =
    userProfile.nome ||
    (activeRole === 'visitante' ? project.visitanteEmpresa?.responsavel || project.visitanteEmpresa?.razaoSocial : '') ||
    '';
  const defaultAdvertiserPhone =
    userProfile.telefone ||
    (activeRole === 'visitante' ? project.visitanteEmpresa?.telefone : '') ||
    '';
  const defaultAdvertiserEmail =
    userProfile.email ||
    (activeRole === 'visitante' ? project.visitanteEmpresa?.email : '') ||
    '';

  const createEmptyForm = (cat: ClassificadoCategoria = 'terreno'): ClassificadoFormState => ({
    categoria: cat,
    titulo: '',
    descricao: '',
    preco: '',
    areaTerrenoM2: '',
    areaConstruidaM2: '',
    cidade: activeRole === 'visitante' ? project.visitanteEmpresa?.cidade || '' : '',
    bairro: '',
    endereco: '',
    quartos: '',
    banheiros: '',
    vagas: '',
    percentualObra: cat === 'casa_construcao' ? '45' : '',
    situacaoDocumental: 'Escritura / Matrícula regularizada',
    aceitaPermuta: false,
    aceitaFinanciamento: false,
    fotosUrls: [],
    anuncianteNome: defaultAdvertiserName,
    anuncianteTelefone: defaultAdvertiserPhone,
    anuncianteEmail: defaultAdvertiserEmail,
    status: 'disponivel',
  });

  const [form, setForm] = useState<ClassificadoFormState>(() => createEmptyForm('terreno'));

  useEffect(() => {
    if (!navSignal) return;
    if (navSignal.type === 'view') {
      const val = navSignal.value;
      if (val === 'todos' || val === 'terreno' || val === 'casa_reforma' || val === 'casa_construcao') {
        setCategoriaFilter(val);
      }
    }
  }, [navSignal]);

  const handleSelectCategoria = (cat: 'todos' | ClassificadoCategoria) => {
    setCategoriaFilter(cat);
    onTopicSync?.(`view:${cat}`);
  };

  const canManageItem = (item: ClassificadoItem) => {
    if (activeRole === 'gestor') return true;
    if (activeRole === 'visitante') {
      return (
        item.anunciantePerfil === 'visitante' &&
        (!item.obraOrigemId || item.obraOrigemId === project.id)
      );
    }
    return false;
  };

  const stats = useMemo(() => {
    const ativos = classificados.filter((c) => c.status === 'disponivel').length;
    const terrenos = classificados.filter((c) => c.categoria === 'terreno').length;
    const reformas = classificados.filter((c) => c.categoria === 'casa_reforma').length;
    const construcoes = classificados.filter((c) => c.categoria === 'casa_construcao').length;
    return { ativos, terrenos, reformas, construcoes };
  }, [classificados]);

  const filteredItems = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const list = classificados.filter((item) => {
      if (categoriaFilter !== 'todos' && item.categoria !== categoriaFilter) return false;
      if (statusFilter !== 'todos' && item.status !== statusFilter) return false;
      if (q) {
        const hay = [
          item.titulo,
          item.descricao,
          item.cidade,
          item.bairro,
          item.endereco || '',
          item.anuncianteNome,
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'menor_preco') return (a.preco || 0) - (b.preco || 0);
      if (sortBy === 'maior_preco') return (b.preco || 0) - (a.preco || 0);
      if (sortBy === 'maior_area') return (b.areaTerrenoM2 || 0) - (a.areaTerrenoM2 || 0);
      return (b.criadoEm || '').localeCompare(a.criadoEm || '');
    });
  }, [classificados, categoriaFilter, statusFilter, searchTerm, sortBy]);

  const visitanteAcc = project.projectAccounts?.visitante ?? {
    role: 'visitante' as const,
    username: 'visitante',
    password: '',
    ativo: false,
  };

  const buildInviteText = () => {
    const passText = visitanteAcc.password.trim() || '(defina a senha em Configurações)';
    return (
      `Convite para publicar nos *Classificados MaisObra* (Obra: ${project.nome})\n` +
      `• Perfil de login: *Visitante*\n` +
      `• Usuário: *${visitanteAcc.username}*\n` +
      `• Senha: *${passText}*\n\n` +
      `Ao entrar, acesse a aba *Classificados* para publicar Terrenos, Casas para Reforma ou Casas em Construção.`
    );
  };

  const handleCopyInvite = async () => {
    try {
      await navigator.clipboard.writeText(buildInviteText());
      setCopiedInvite(true);
      window.setTimeout(() => setCopiedInvite(false), 2200);
    } catch {
      // Fallback ignored if clipboard blocked
    }
  };

  const openCreateModal = (initialCat?: ClassificadoCategoria) => {
    const fallbackCat =
      initialCat ??
      (categoriaFilter !== 'todos' ? categoriaFilter : 'terreno');
    setEditingItem(null);
    setForm(createEmptyForm(fallbackCat));
    setFormOpen(true);
  };

  const openEditModal = (item: ClassificadoItem) => {
    setEditingItem(item);
    setForm({
      categoria: item.categoria,
      titulo: item.titulo,
      descricao: item.descricao,
      preco: item.preco > 0 ? String(item.preco) : '',
      areaTerrenoM2: item.areaTerrenoM2 > 0 ? String(item.areaTerrenoM2) : '',
      areaConstruidaM2: item.areaConstruidaM2 ? String(item.areaConstruidaM2) : '',
      cidade: item.cidade,
      bairro: item.bairro,
      endereco: item.endereco || '',
      quartos: item.quartos ? String(item.quartos) : '',
      banheiros: item.banheiros ? String(item.banheiros) : '',
      vagas: item.vagas ? String(item.vagas) : '',
      percentualObra:
        typeof item.percentualObra === 'number' ? String(item.percentualObra) : '',
      situacaoDocumental: item.situacaoDocumental || '',
      aceitaPermuta: Boolean(item.aceitaPermuta),
      aceitaFinanciamento: Boolean(item.aceitaFinanciamento),
      fotosUrls: item.fotosUrls || [],
      anuncianteNome: item.anuncianteNome,
      anuncianteTelefone: item.anuncianteTelefone,
      anuncianteEmail: item.anuncianteEmail || '',
      status: item.status,
    });
    setFormOpen(true);
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (files.length === 0) return;
    const remainingSlots = Math.max(0, 6 - form.fotosUrls.length);
    if (remainingSlots === 0) return;

    const selected = files.slice(0, remainingSlots);
    await driveUpload.uploadFiles(selected, (results) => {
      setForm((prev) => ({
        ...prev,
        fotosUrls: [...prev.fotosUrls, ...results.map((r) => r.refUrl)].slice(0, 6),
      }));
    });
  };

  const handleRequestRemoveFormPhoto = (idx: number, url: string) => {
    if (isDrivePhotoRef(url)) {
      setDeleteTarget({ kind: 'draftPhoto', index: idx, url });
      return;
    }
    setForm((f) => ({
      ...f,
      fotosUrls: f.fotosUrls.filter((_, i) => i !== idx),
    }));
  };

  const handleRequestDeleteListing = (item: ClassificadoItem) => {
    const hasDrivePhotos = Boolean(item.fotosUrls?.some((u) => isDrivePhotoRef(u)));
    if (hasDrivePhotos) {
      setDeleteTarget({ kind: 'listing', item });
      return;
    }
    onDeleteClassificado(item.id);
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleteBusy(true);
    try {
      const refs =
        deleteTarget.kind === 'draftPhoto'
          ? [deleteTarget.url]
          : deleteTarget.item.fotosUrls || [];
      if (getDriveAccessToken()) {
        for (const ref of refs) {
          const fid = extractDriveFileId(ref);
          if (fid) {
            try {
              await deleteDriveFile(fid);
            } catch {
              // Proceed removing app reference
            }
          }
        }
      }
      if (deleteTarget.kind === 'draftPhoto') {
        setForm((f) => ({
          ...f,
          fotosUrls: f.fotosUrls.filter((_, i) => i !== deleteTarget.index),
        }));
      } else {
        onDeleteClassificado(deleteTarget.item.id);
      }
      setDeleteTarget(null);
    } finally {
      setDeleteBusy(false);
    }
  };

  const handleSaveForm = (e: React.FormEvent) => {
    e.preventDefault();
    const parseNum = (v: string) => {
      const n = Number(v.replace(',', '.'));
      return Number.isFinite(n) && n >= 0 ? n : 0;
    };
    const parseOptionalInt = (v: string) => {
      const n = parseInt(v, 10);
      return Number.isFinite(n) && n > 0 ? n : undefined;
    };

    const payload: Omit<ClassificadoItem, 'id' | 'criadoEm'> = {
      categoria: form.categoria,
      titulo: form.titulo.trim(),
      descricao: form.descricao.trim(),
      preco: parseNum(form.preco),
      areaTerrenoM2: parseNum(form.areaTerrenoM2),
      areaConstruidaM2:
        form.categoria !== 'terreno' && parseNum(form.areaConstruidaM2) > 0
          ? parseNum(form.areaConstruidaM2)
          : undefined,
      cidade: form.cidade.trim(),
      bairro: form.bairro.trim(),
      endereco: form.endereco.trim() || undefined,
      quartos: form.categoria !== 'terreno' ? parseOptionalInt(form.quartos) : undefined,
      banheiros: form.categoria !== 'terreno' ? parseOptionalInt(form.banheiros) : undefined,
      vagas: form.categoria !== 'terreno' ? parseOptionalInt(form.vagas) : undefined,
      percentualObra:
        form.categoria === 'casa_construcao' && form.percentualObra !== ''
          ? Math.min(100, Math.max(0, Math.round(parseNum(form.percentualObra))))
          : undefined,
      situacaoDocumental: form.situacaoDocumental.trim() || undefined,
      aceitaPermuta: form.aceitaPermuta,
      aceitaFinanciamento: form.aceitaFinanciamento,
      fotosUrls: form.fotosUrls,
      anuncianteNome: form.anuncianteNome.trim() || 'Anunciante Visitante',
      anuncianteTelefone: form.anuncianteTelefone.trim(),
      anuncianteEmail: form.anuncianteEmail.trim() || undefined,
      anunciantePerfil: editingItem ? editingItem.anunciantePerfil : activeRole,
      obraOrigemId: editingItem ? editingItem.obraOrigemId : project.id,
      obraOrigemNome: editingItem ? editingItem.obraOrigemNome : project.nome,
      status: form.status,
    };

    if (editingItem) {
      onUpdateClassificado(editingItem.id, payload);
    } else {
      onAddClassificado(payload);
    }
    setFormOpen(false);
    setEditingItem(null);
  };

  return (
    <div className="space-y-6">
      {/* Header Strip */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-wider text-blue-700">
            Mural Imobiliário &amp; Oportunidades
          </p>
          <h1 className="font-display text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
            Classificados de Imóveis &amp; Terrenos
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-slate-600 max-w-2xl">
            Espaço dedicado para o Gestor e Visitantes autorizados anunciarem terrenos, casas para reforma e casas em construção.
          </p>
        </div>

        {canPublish && (
          <button
            type="button"
            onClick={() => openCreateModal()}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-800 shadow-xs whitespace-nowrap shrink-0 transition-colors"
          >
            <Plus className="h-4 w-4" />
            Publicar Anúncio
          </button>
        )}
      </div>

      {/* Gestor Onboarding Strip: Visitor Login Management */}
      {isGestor && (
        <section
          id="sec-classif-acesso"
          className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 space-y-4 scroll-mt-20"
        >
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-700 border border-blue-100">
                <KeyRound className="h-5 w-5" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-sm font-bold text-slate-900">
                    Login de Visitante para Anunciantes
                  </h2>
                  <span
                    className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold ${
                      visitanteAcc.ativo
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                        : 'border-amber-200 bg-amber-50 text-amber-800'
                    }`}
                  >
                    {visitanteAcc.ativo ? 'Portal Visitante Ativo' : 'Portal Visitante Desativado'}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-slate-600">
                  Habilite e compartilhe o acesso de Visitante desta obra ({project.nome}) para que parceiros ou proprietários postem terrenos e imóveis aqui.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <label
                onClick={(e) => {
                  if (visitorPortalLocked) {
                    e.preventDefault();
                    onRequestVisitorUpgrade?.();
                  }
                }}
                className={`inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold cursor-pointer ${
                  visitorPortalLocked
                    ? 'border-amber-300 bg-amber-50 text-amber-800'
                    : 'border-slate-200 bg-slate-50 text-slate-800'
                }`}
              >
                {visitorPortalLocked ? (
                  <Lock className="h-3.5 w-3.5 text-amber-600" />
                ) : (
                  <input
                    type="checkbox"
                    checked={Boolean(visitanteAcc.ativo)}
                    onChange={(e) => onUpdateVisitanteAccount({ ativo: e.target.checked })}
                    className="h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                  />
                )}
                {visitorPortalLocked
                  ? 'Plano Prata+'
                  : visitanteAcc.ativo
                    ? 'Acesso Liberado'
                    : 'Liberar Acesso'}
              </label>

              <button
                type="button"
                onClick={handleCopyInvite}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                {copiedInvite ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                {copiedInvite ? 'Convite copiado' : 'Copiar Convite'}
              </button>

              <button
                type="button"
                onClick={() =>
                  onOpenWhatsApp(buildInviteText(), '', 'Convidado Visitante')
                }
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-800 whitespace-nowrap"
              >
                <MessageCircle className="h-3.5 w-3.5" />
                Enviar Convite
              </button>

              <button
                type="button"
                onClick={onOpenConfigVisitante}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 whitespace-nowrap"
              >
                <Settings className="h-3.5 w-3.5" />
                Editar Usuário/Senha
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 border-t border-slate-100 pt-3 text-xs">
            <div className="rounded-lg border border-slate-100 bg-slate-50/70 px-3 py-2">
              <span className="text-[11px] font-medium text-slate-500 block">Perfil na tela inicial</span>
              <span className="font-semibold text-slate-900">Visitante</span>
            </div>
            <div className="rounded-lg border border-slate-100 bg-slate-50/70 px-3 py-2">
              <span className="text-[11px] font-medium text-slate-500 block">Usuário de Acesso</span>
              <span className="font-mono font-semibold text-slate-900">{visitanteAcc.username}</span>
            </div>
            <div className="rounded-lg border border-slate-100 bg-slate-50/70 px-3 py-2 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <span className="text-[11px] font-medium text-slate-500 block">Senha Atual</span>
                <span className="font-mono font-semibold text-slate-900">
                  {showVisitorPass
                    ? visitanteAcc.password.trim() || 'Não definida'
                    : visitanteAcc.password.trim()
                      ? '••••••'
                      : 'Não definida'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setShowVisitorPass((v) => !v)}
                className="rounded-md p-1.5 text-slate-500 hover:bg-slate-200/70 hover:text-slate-900"
                title={showVisitorPass ? 'Ocultar senha' : 'Mostrar senha'}
              >
                {showVisitorPass ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Visitante Notice Banner */}
      {activeRole === 'visitante' && (
        <div className="rounded-xl border border-blue-200 bg-blue-50/70 px-4 py-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2.5 text-xs text-blue-950">
            <UserCheck className="h-4 w-4 text-blue-700 mt-0.5 shrink-0" />
            <div>
              <span className="font-bold">Acesso de Visitante autorizado:</span> você pode publicar terrenos, casas para reforma ou casas em construção e gerenciar seus próprios anúncios.
            </div>
          </div>
          <button
            type="button"
            onClick={() => openCreateModal()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-800 whitespace-nowrap shrink-0 self-start sm:self-auto"
          >
            <Plus className="h-3.5 w-3.5" />
            Novo Imóvel
          </button>
        </div>
      )}

      {/* 4-Card KPI Strip */}
      <div className="grid grid-cols-1 min-[420px]:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Anúncios Disponíveis
          </span>
          <p className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {stats.ativos}
          </p>
          <span className="text-[11px] text-slate-500">Total no mural: {classificados.length}</span>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700">
            Terrenos
          </span>
          <p className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {stats.terrenos}
          </p>
          <span className="text-[11px] text-slate-500">Lotes e áreas</span>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-amber-700">
            Casas para Reforma
          </span>
          <p className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {stats.reformas}
          </p>
          <span className="text-[11px] text-slate-500">Oportunidades de retrofit</span>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-blue-700">
            Casas em Construção
          </span>
          <p className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {stats.construcoes}
          </p>
          <span className="text-[11px] text-slate-500">Obras em andamento</span>
        </div>
      </div>

      {/* Category Tabs + Filters */}
      <div className="rounded-xl border border-slate-200 bg-white p-3 sm:p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'todos', label: 'Todos', count: classificados.length },
              { id: 'terreno', label: 'Terrenos', count: stats.terrenos },
              { id: 'casa_reforma', label: 'Casas para Reforma', count: stats.reformas },
              { id: 'casa_construcao', label: 'Casas em Construção', count: stats.construcoes },
            ] as const
          ).map((tab) => {
            const active = categoriaFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleSelectCategoria(tab.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-blue-700 text-white shadow-xs'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200/80'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`font-mono text-[11px] tabular-nums ${
                    active ? 'text-blue-100' : 'text-slate-500'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
          <div className="relative sm:col-span-6">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Buscar por cidade, bairro, título ou anunciante..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50/70 pl-9 pr-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div className="sm:col-span-3">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'todos' | ClassificadoStatus)}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none"
            >
              <option value="todos">Todos os status</option>
              <option value="disponivel">Somente Disponíveis</option>
              <option value="reservado">Reservados</option>
              <option value="vendido">Vendidos</option>
              <option value="pausado">Pausados</option>
            </select>
          </div>

          <div className="sm:col-span-3">
            <select
              value={sortBy}
              onChange={(e) =>
                setSortBy(
                  e.target.value as 'recentes' | 'menor_preco' | 'maior_preco' | 'maior_area'
                )
              }
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none"
            >
              <option value="recentes">Mais recentes</option>
              <option value="menor_preco">Menor preço</option>
              <option value="maior_preco">Maior preço</option>
              <option value="maior_area">Maior área do terreno</option>
            </select>
          </div>
        </div>
      </div>

      {/* Listings Grid or Empty State */}
      {filteredItems.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center space-y-3">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-slate-100 text-slate-500">
            <LandPlot className="h-6 w-6" />
          </div>
          <div className="space-y-1">
            <h3 className="text-sm font-bold text-slate-900">
              {classificados.length === 0
                ? 'Nenhum imóvel publicado nos Classificados ainda'
                : 'Nenhum anúncio encontrado para os filtros aplicados'}
            </h3>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              {canPublish
                ? 'Publique terrenos, casas para reforma ou casas em construção com fotos, metragem e contato direto via WhatsApp.'
                : 'Aguarde o Gestor ou Visitantes autorizados publicarem oportunidades imobiliárias nesta obra.'}
            </p>
          </div>
          {canPublish && (
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => openCreateModal('terreno')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
              >
                <LandPlot className="h-3.5 w-3.5 text-emerald-700" />
                Anunciar Terreno
              </button>
              <button
                type="button"
                onClick={() => openCreateModal('casa_reforma')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
              >
                <Hammer className="h-3.5 w-3.5 text-amber-700" />
                Casa para Reforma
              </button>
              <button
                type="button"
                onClick={() => openCreateModal('casa_construcao')}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-800"
              >
                <Building2 className="h-3.5 w-3.5" />
                Casa em Construção
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {filteredItems.map((item) => {
            const catMeta = CATEGORIA_META[item.categoria];
            const statusMeta = STATUS_META[item.status];
            const mainPhoto = item.fotosUrls?.[0];
            const imgFailed = brokenImages[item.id];
            const pricePerM2 =
              item.preco > 0 && item.areaTerrenoM2 > 0
                ? item.preco / item.areaTerrenoM2
                : 0;
            const editable = canManageItem(item);

            return (
              <article
                key={item.id}
                className="group flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white transition-shadow hover:shadow-md"
              >
                {/* Media Frame */}
                <button
                  type="button"
                  onClick={() => {
                    setDetailItem(item);
                    setDetailPhotoIdx(0);
                  }}
                  className="relative aspect-[4/3] w-full overflow-hidden bg-slate-100 text-left focus:outline-none"
                >
                  {mainPhoto && !imgFailed ? (
                    <DriveImage
                      src={mainPhoto}
                      alt={item.titulo}
                      onError={() =>
                        setBrokenImages((prev) => ({ ...prev, [item.id]: true }))
                      }
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                    />
                  ) : (
                    <BlueprintPlaceholder categoria={item.categoria} />
                  )}

                  {item.fotosUrls.length > 1 && (
                    <span className="absolute bottom-2.5 right-2.5 rounded-md bg-slate-950/75 px-2 py-0.5 font-mono text-[11px] font-semibold text-white">
                      1/{item.fotosUrls.length} fotos
                    </span>
                  )}
                </button>

                {/* Card Body */}
                <div className="flex flex-1 flex-col justify-between p-4 space-y-3.5">
                  <div className="space-y-2">
                    {/* Single unboxed metadata kicker + status */}
                    <div className="flex items-center justify-between gap-2">
                      <span className={`inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide ${catMeta.textClass}`}>
                        <span className={`h-1.5 w-1.5 rounded-full ${catMeta.dotClass}`} />
                        {catMeta.label}
                        {item.categoria === 'casa_construcao' &&
                          typeof item.percentualObra === 'number' && (
                            <span className="font-mono text-slate-500 font-semibold">
                              · {item.percentualObra}% obra
                            </span>
                          )}
                      </span>
                      <span
                        className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold ${statusMeta.badgeClass}`}
                      >
                        {statusMeta.label}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setDetailItem(item);
                        setDetailPhotoIdx(0);
                      }}
                      className="block text-left"
                    >
                      <h3 className="font-display text-base font-bold text-slate-900 leading-snug line-clamp-2 hover:text-blue-700 transition-colors">
                        {item.titulo}
                      </h3>
                    </button>

                    <p className="inline-flex items-center gap-1 text-xs text-slate-500">
                      <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                      <span className="truncate">
                        {[item.bairro, item.cidade].filter(Boolean).join(' · ') ||
                          'Localização sob consulta'}
                      </span>
                    </p>

                    {/* Price + Price/m2 */}
                    <div className="flex items-baseline justify-between gap-2 pt-1">
                      <span className="font-mono text-xl font-bold text-slate-900 tabular-nums">
                        {item.preco > 0 ? formatCurrency(item.preco) : 'Sob consulta'}
                      </span>
                      {pricePerM2 > 0 && (
                        <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                          {formatCurrency(pricePerM2)}/m²
                        </span>
                      )}
                    </div>

                    {/* Numeric Technical Specs */}
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-slate-100 pt-2.5 text-xs text-slate-600">
                      <span className="font-mono tabular-nums">
                        Terreno: <strong className="text-slate-900">{formatNumber(item.areaTerrenoM2, 0)} m²</strong>
                      </span>
                      {item.areaConstruidaM2 && item.areaConstruidaM2 > 0 && (
                        <span className="font-mono tabular-nums">
                          Área constr.: <strong className="text-slate-900">{formatNumber(item.areaConstruidaM2, 0)} m²</strong>
                        </span>
                      )}
                      {item.quartos && (
                        <span className="font-mono tabular-nums">
                          {item.quartos} qts
                        </span>
                      )}
                      {item.vagas && (
                        <span className="font-mono tabular-nums">
                          {item.vagas} vg
                        </span>
                      )}
                    </div>

                    {item.categoria === 'casa_construcao' &&
                      typeof item.percentualObra === 'number' && (
                        <div className="space-y-1 pt-0.5">
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                            <div
                              className="h-full rounded-full bg-blue-700"
                              style={{ width: `${Math.min(100, Math.max(0, item.percentualObra))}%` }}
                            />
                          </div>
                        </div>
                      )}
                  </div>

                  {/* Footer Advertiser + Actions */}
                  <div className="border-t border-slate-100 pt-3 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-800 truncate">
                        {item.anuncianteNome}
                      </p>
                      <p className="text-[11px] text-slate-500 truncate">
                        {item.anunciantePerfil === 'visitante' ? 'Visitante' : 'Gestor'} ·{' '}
                        {formatDateBR(item.criadoEm)}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          const msg = `Olá *${item.anuncianteNome}*, vi o anúncio *${item.titulo}* (${catMeta.label}) nos Classificados MaisObra e gostaria de mais detalhes.`;
                          onOpenWhatsApp(msg, item.anuncianteTelefone, item.anuncianteNome);
                        }}
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-emerald-800 whitespace-nowrap"
                        title="Falar via WhatsApp"
                      >
                        <MessageCircle className="h-3.5 w-3.5" />
                        Contato
                      </button>

                      {editable && (
                        <>
                          <button
                            type="button"
                            onClick={() => openEditModal(item)}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                            title="Editar anúncio"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRequestDeleteListing(item)}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-red-600 hover:bg-red-50"
                            title="Excluir anúncio"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Detail Inspection Modal */}
      {detailItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-3 sm:p-5 backdrop-blur-[2px]">
          <div className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
              <div className="min-w-0">
                <span
                  className={`text-[11px] font-bold uppercase tracking-wide ${
                    CATEGORIA_META[detailItem.categoria].textClass
                  }`}
                >
                  {CATEGORIA_META[detailItem.categoria].label}
                </span>
                <h2 className="font-display text-lg font-bold text-slate-900 truncate">
                  {detailItem.titulo}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setDetailItem(null)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                aria-label="Fechar detalhes"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-5">
              {/* Photo Gallery */}
              <div className="space-y-2.5">
                <div className="relative aspect-[16/9] w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
                  {detailItem.fotosUrls[detailPhotoIdx] ? (
                    <DriveImage
                      src={detailItem.fotosUrls[detailPhotoIdx]}
                      alt={detailItem.titulo}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <BlueprintPlaceholder categoria={detailItem.categoria} />
                  )}
                </div>

                {detailItem.fotosUrls.length > 1 && (
                  <div className="flex items-center gap-2 overflow-x-auto pb-1">
                    {detailItem.fotosUrls.map((url, idx) => (
                      <button
                        key={`${detailItem.id}-thumb-${idx}`}
                        type="button"
                        onClick={() => setDetailPhotoIdx(idx)}
                        className={`h-14 w-20 shrink-0 overflow-hidden rounded-lg border-2 transition-all ${
                          detailPhotoIdx === idx
                            ? 'border-blue-700 ring-1 ring-blue-700'
                            : 'border-slate-200 opacity-70 hover:opacity-100'
                        }`}
                      >
                        <DriveImage
                          src={url}
                          alt=""
                          compactFallback
                          className="h-full w-full object-cover"
                        />
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Price & Specs */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                  <span className="text-[11px] font-medium text-slate-500 block">Valor Pedido</span>
                  <span className="font-mono text-base font-bold text-slate-900 tabular-nums">
                    {detailItem.preco > 0 ? formatCurrency(detailItem.preco) : 'Sob consulta'}
                  </span>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                  <span className="text-[11px] font-medium text-slate-500 block">Área do Terreno</span>
                  <span className="font-mono text-base font-bold text-slate-900 tabular-nums">
                    {formatNumber(detailItem.areaTerrenoM2, 0)} m²
                  </span>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                  <span className="text-[11px] font-medium text-slate-500 block">Área Construída</span>
                  <span className="font-mono text-base font-bold text-slate-900 tabular-nums">
                    {detailItem.areaConstruidaM2
                      ? `${formatNumber(detailItem.areaConstruidaM2, 0)} m²`
                      : '—'}
                  </span>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                  <span className="text-[11px] font-medium text-slate-500 block">Situação</span>
                  <span className="text-sm font-bold text-slate-900">
                    {STATUS_META[detailItem.status].label}
                  </span>
                </div>
              </div>

              {/* Description & Address */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
                  <span className="inline-flex items-center gap-1 font-medium text-slate-800">
                    <MapPin className="h-3.5 w-3.5 text-blue-700" />
                    {[detailItem.endereco, detailItem.bairro, detailItem.cidade]
                      .filter(Boolean)
                      .join(', ') || 'Endereço sob consulta'}
                  </span>
                  {detailItem.situacaoDocumental && (
                    <span>· Doc: {detailItem.situacaoDocumental}</span>
                  )}
                  {detailItem.aceitaPermuta && <span>· Aceita permuta</span>}
                  {detailItem.aceitaFinanciamento && <span>· Aceita financiamento</span>}
                </div>

                {detailItem.categoria === 'casa_construcao' &&
                  typeof detailItem.percentualObra === 'number' && (
                    <div className="rounded-xl border border-blue-100 bg-blue-50/60 p-3 space-y-1.5">
                      <div className="flex items-center justify-between text-xs font-semibold text-blue-950">
                        <span>Avanço atual da construção</span>
                        <span className="font-mono tabular-nums">{detailItem.percentualObra}%</span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-white border border-blue-200">
                        <div
                          className="h-full rounded-full bg-blue-700"
                          style={{ width: `${detailItem.percentualObra}%` }}
                        />
                      </div>
                    </div>
                  )}

                <div className="rounded-xl border border-slate-200 bg-white p-4">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                    Descrição do Imóvel / Terreno
                  </h4>
                  <p className="whitespace-pre-line text-sm text-slate-700 leading-relaxed">
                    {detailItem.descricao || 'Sem descrição complementar informada.'}
                  </p>
                </div>
              </div>

              {/* Advertiser Contact */}
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-0.5 text-xs">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Anunciante ({detailItem.anunciantePerfil === 'visitante' ? 'Visitante' : 'Gestor'})
                  </span>
                  <p className="text-sm font-bold text-slate-900">{detailItem.anuncianteNome}</p>
                  <div className="flex flex-wrap items-center gap-3 text-slate-600">
                    {detailItem.anuncianteTelefone && (
                      <span className="inline-flex items-center gap-1 font-mono">
                        <Phone className="h-3 w-3" />
                        {detailItem.anuncianteTelefone}
                      </span>
                    )}
                    {detailItem.anuncianteEmail && <span>{detailItem.anuncianteEmail}</span>}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    const msg = `Olá *${detailItem.anuncianteNome}*, tenho interesse no anúncio *${detailItem.titulo}* (${CATEGORIA_META[detailItem.categoria].label}) publicado no MaisObra.`;
                    onOpenWhatsApp(msg, detailItem.anuncianteTelefone, detailItem.anuncianteNome);
                  }}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-800 whitespace-nowrap shrink-0"
                >
                  <MessageCircle className="h-4 w-4" />
                  Chamar no WhatsApp
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Create / Edit Modal */}
      {formOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-3 sm:p-5 backdrop-blur-[2px]">
          <form
            onSubmit={handleSaveForm}
            className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
          >
            <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
              <div>
                <h2 className="font-display text-lg font-bold text-slate-900">
                  {editingItem ? 'Editar Anúncio nos Classificados' : 'Publicar nos Classificados'}
                </h2>
                <p className="text-xs text-slate-500">
                  Anuncie Terrenos, Casas para Reforma ou Casas em Construção com contato direto.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-5">
              {/* Category Selector */}
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-slate-700">
                  Tipo de Imóvel *
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {(['terreno', 'casa_reforma', 'casa_construcao'] as ClassificadoCategoria[]).map(
                    (cat) => {
                      const meta = CATEGORIA_META[cat];
                      const Icon = meta.icon;
                      const active = form.categoria === cat;
                      return (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => setForm((f) => ({ ...f, categoria: cat }))}
                          className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 text-left text-xs font-semibold transition-colors ${
                            active
                              ? 'border-blue-700 bg-blue-50 text-blue-900 ring-1 ring-blue-700'
                              : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-white'
                          }`}
                        >
                          <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-blue-700' : 'text-slate-500'}`} />
                          <span>{meta.label}</span>
                        </button>
                      );
                    }
                  )}
                </div>
              </div>

              {/* Title & Description */}
              <div className="space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Título do Anúncio *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.titulo}
                    onChange={(e) => setForm((f) => ({ ...f, titulo: e.target.value }))}
                    placeholder={
                      form.categoria === 'terreno'
                        ? 'Ex: Terreno plano 12x30m em condomínio fechado'
                        : form.categoria === 'casa_reforma'
                          ? 'Ex: Casa térrea estruturada ideal para retrofit'
                          : 'Ex: Sobrado em alvenaria estrutural — fase de acabamento'
                    }
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Descrição / Diferenciais *
                  </label>
                  <textarea
                    required
                    rows={3}
                    value={form.descricao}
                    onChange={(e) => setForm((f) => ({ ...f, descricao: e.target.value }))}
                    placeholder="Detalhe topografia, padrão construtivo, pontos de interesse, estado da reforma ou etapa da obra..."
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>
              </div>

              {/* Numeric Values */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Valor Pedido (R$) *
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    value={form.preco}
                    onChange={(e) => setForm((f) => ({ ...f, preco: e.target.value }))}
                    placeholder="450000"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Área do Terreno (m²) *
                  </label>
                  <input
                    type="number"
                    min="1"
                    step="0.01"
                    required
                    value={form.areaTerrenoM2}
                    onChange={(e) => setForm((f) => ({ ...f, areaTerrenoM2: e.target.value }))}
                    placeholder="360"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono focus:border-blue-600 focus:outline-none"
                  />
                </div>

                {form.categoria !== 'terreno' ? (
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Área Construída (m²)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={form.areaConstruidaM2}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, areaConstruidaM2: e.target.value }))
                      }
                      placeholder="185"
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono focus:border-blue-600 focus:outline-none"
                    />
                  </div>
                ) : (
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Status do Anúncio
                    </label>
                    <select
                      value={form.status}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, status: e.target.value as ClassificadoStatus }))
                      }
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                    >
                      <option value="disponivel">Disponível</option>
                      <option value="reservado">Reservado</option>
                      <option value="vendido">Vendido</option>
                      <option value="pausado">Pausado</option>
                    </select>
                  </div>
                )}
              </div>

              {form.categoria !== 'terreno' && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Quartos
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={form.quartos}
                      onChange={(e) => setForm((f) => ({ ...f, quartos: e.target.value }))}
                      placeholder="3"
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono focus:border-blue-600 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Banheiros
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={form.banheiros}
                      onChange={(e) => setForm((f) => ({ ...f, banheiros: e.target.value }))}
                      placeholder="2"
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono focus:border-blue-600 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Vagas
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={form.vagas}
                      onChange={(e) => setForm((f) => ({ ...f, vagas: e.target.value }))}
                      placeholder="2"
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono focus:border-blue-600 focus:outline-none"
                    />
                  </div>
                  {form.categoria === 'casa_construcao' ? (
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">
                        % da Obra Concluída
                      </label>
                      <input
                        type="number"
                        min="0"
                        max="100"
                        value={form.percentualObra}
                        onChange={(e) =>
                          setForm((f) => ({ ...f, percentualObra: e.target.value }))
                        }
                        placeholder="45"
                        className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono focus:border-blue-600 focus:outline-none"
                      />
                    </div>
                  ) : (
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">
                        Status
                      </label>
                      <select
                        value={form.status}
                        onChange={(e) =>
                          setForm((f) => ({
                            ...f,
                            status: e.target.value as ClassificadoStatus,
                          }))
                        }
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                      >
                        <option value="disponivel">Disponível</option>
                        <option value="reservado">Reservado</option>
                        <option value="vendido">Vendido</option>
                        <option value="pausado">Pausado</option>
                      </select>
                    </div>
                  )}
                </div>
              )}

              {/* Location & Documentation */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Cidade *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.cidade}
                    onChange={(e) => setForm((f) => ({ ...f, cidade: e.target.value }))}
                    placeholder="Ex: Campinas / SP"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Bairro / Condomínio *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.bairro}
                    onChange={(e) => setForm((f) => ({ ...f, bairro: e.target.value }))}
                    placeholder="Ex: Alphaville"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Documentação
                  </label>
                  <input
                    type="text"
                    value={form.situacaoDocumental}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, situacaoDocumental: e.target.value }))
                    }
                    placeholder="Escritura / Matrícula"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-4">
                <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.aceitaPermuta}
                    onChange={(e) => setForm((f) => ({ ...f, aceitaPermuta: e.target.checked }))}
                    className="h-4 w-4 rounded border-slate-300 text-blue-700"
                  />
                  Aceita permuta
                </label>
                <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.aceitaFinanciamento}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, aceitaFinanciamento: e.target.checked }))
                    }
                    className="h-4 w-4 rounded border-slate-300 text-blue-700"
                  />
                  Aceita financiamento
                </label>
              </div>

              {/* Photos */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-slate-700">
                    Fotos do Imóvel / Terreno (até 6 imagens · Google Drive da Obra)
                  </label>
                  <span className="font-mono text-[11px] text-slate-500">
                    {form.fotosUrls.length}/6
                  </span>
                </div>
                {driveUpload.uploadError && (
                  <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                    {driveUpload.uploadError}
                  </div>
                )}
                <div className="flex flex-wrap items-center gap-2.5">
                  {form.fotosUrls.map((url, idx) => (
                    <div
                      key={`upload-${idx}`}
                      className="relative h-20 w-24 overflow-hidden rounded-lg border border-slate-200 bg-slate-100"
                    >
                      <DriveImage
                        src={url}
                        alt=""
                        compactFallback
                        className="h-full w-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={() => handleRequestRemoveFormPhoto(idx, url)}
                        className="absolute right-1 top-1 rounded-full bg-slate-950/75 p-1 text-white hover:bg-red-600"
                        aria-label="Remover foto"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                  {form.fotosUrls.length < 6 && (
                    <label className="flex h-20 w-28 cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-slate-300 bg-slate-50 text-[11px] font-semibold text-slate-600 hover:border-blue-600 hover:bg-blue-50/40 hover:text-blue-700">
                      <Camera className="h-4 w-4" />
                      <span>{driveUpload.uploading ? 'Enviando...' : 'Adicionar'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        multiple
                        disabled={driveUpload.uploading}
                        onChange={handlePhotoUpload}
                        className="hidden"
                      />
                    </label>
                  )}
                </div>
              </div>

              {/* Advertiser Contact */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 border-t border-slate-100 pt-4">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Nome do Anunciante *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.anuncianteNome}
                    onChange={(e) => setForm((f) => ({ ...f, anuncianteNome: e.target.value }))}
                    placeholder="Seu nome ou imobiliária"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    WhatsApp / Telefone *
                  </label>
                  <input
                    type="tel"
                    required
                    value={form.anuncianteTelefone}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, anuncianteTelefone: e.target.value }))
                    }
                    placeholder="(11) 99999-9999"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    E-mail (opcional)
                  </label>
                  <input
                    type="email"
                    value={form.anuncianteEmail}
                    onChange={(e) => setForm((f) => ({ ...f, anuncianteEmail: e.target.value }))}
                    placeholder="contato@exemplo.com"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-slate-100 px-5 py-3.5 bg-slate-50/70">
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800"
              >
                <Check className="h-3.5 w-3.5" />
                {editingItem ? 'Salvar Alterações' : 'Publicar Anúncio'}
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

      <DriveDeleteConfirmModal
        isOpen={Boolean(deleteTarget)}
        itemLabel={
          deleteTarget?.kind === 'draftPhoto'
            ? `a foto ${deleteTarget.index + 1}`
            : `o anúncio "${deleteTarget?.item.titulo || ''}" e suas fotos`
        }
        isDriveStored={Boolean(deleteTarget)}
        busy={deleteBusy}
        onConfirm={handleConfirmDelete}
        onCancel={() => !deleteBusy && setDeleteTarget(null)}
      />
    </div>
  );
};
