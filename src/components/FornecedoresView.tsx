import React, { useEffect, useMemo, useState } from 'react';
import {
  BadgeCheck,
  Building2,
  Camera,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  Globe2,
  Lock,
  Mail,
  MapPin,
  MessageCircle,
  PauseCircle,
  Phone,
  PlayCircle,
  Plus,
  Search,
  Sparkles,
  Store,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import {
  AdSlotConfig,
  ClassificadoItem,
  ClassificadoRegiao,
  Fornecedor,
  GoogleDriveProjectConfig,
  ObraProject,
  UserProfile,
  UserRole,
  VisitantePremiumSubscription,
} from '../types';
import { NavSignal } from '../utils/navTopics';
import { PAYMENT_ENFORCEMENT_ENABLED } from '../config/plans';
import { useDrivePhotoUpload } from '../hooks/useDrivePhotoUpload';
import {
  deleteDriveFile,
  extractDriveFileId,
  getDriveAccessToken,
  isDrivePhotoRef,
} from '../lib/googleDrive';
import { ClassificadosDriveCard } from './ClassificadosDriveCard';
import { DriveImage } from './DriveImage';
import { DriveAuthPromptModal, DriveDeleteConfirmModal } from './DrivePhotoDialogs';
import { PropagandaSlot } from './PropagandaSlot';

export interface FornecedoresViewProps {
  project: ObraProject;
  activeRole: UserRole;
  userProfile: UserProfile;
  /** Fornecedores manuais (privados do gestor que cadastrou, visíveis em todas as suas obras) */
  fornecedoresManuais: Fornecedor[];
  /** Fornecedores anunciantes pagantes (globais, visíveis para TODOS os usuários de TODAS as obras) */
  fornecedorAnunciantes: Fornecedor[];
  /** Anúncios dos Classificados para exibir a tag "+ informações nos classificados" quando o mesmo anunciante também anuncia lá */
  classificados?: ClassificadoItem[];
  canPublishAnunciante: boolean;
  isAnunciantePortal?: boolean;
  activeAdvertiserKey?: string;
  supabaseUserId?: string | null;
  fornecedorDriveConfig?: GoogleDriveProjectConfig;
  fornecedorPremium?: VisitantePremiumSubscription;
  isFornecedorPremiumActive?: boolean;
  onUpdateFornecedorDriveConfig?: (config: GoogleDriveProjectConfig | undefined) => void;
  onActivateFornecedorPremium?: (provider?: VisitantePremiumSubscription['billingProvider']) => void;
  onCancelFornecedorPremium?: () => void;
  onOpenClassificados?: (searchHint?: string) => void;
  navSignal?: NavSignal | null;
  onTopicSync?: (topicId: string) => void;
  onAddManual: (item: Omit<Fornecedor, 'id'>) => Fornecedor;
  onUpdateManual: (id: string, patch: Partial<Fornecedor>) => void;
  onDeleteManual: (id: string) => void;
  onAddAnunciante: (item: Omit<Fornecedor, 'id'>) => Fornecedor;
  onUpdateAnunciante: (id: string, patch: Partial<Fornecedor>) => void;
  onDeleteAnunciante: (id: string) => void;
  onRequestUpgrade?: () => void;
  onOpenWhatsApp: (message?: string, phone?: string, label?: string) => void;
  fornecedorAd1?: AdSlotConfig;
  fornecedorAd2?: AdSlotConfig;
  onSaveFornecedorAd1?: (next: AdSlotConfig) => void;
  onSaveFornecedorAd2?: (next: AdSlotConfig) => void;
}

const CATEGORIAS_PRESET = [
  'Materiais de Construção',
  'Concretagem & Aço',
  'Elétrica & Hidráulica',
  'Acabamentos & Revestimentos',
  'Locação de Equipamentos',
  'Madeiras & Esquadrias',
  'Pintura & Impermeabilização',
  'Terraplenagem & Fundação',
  'Vidraçaria & Serralheria',
  'Engenharia & Projetos',
  'Mão de Obra Especializada',
  'Outros',
];

const ESTADOS_BR = [
  'AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MT', 'MS', 'MG',
  'PA', 'PB', 'PR', 'PE', 'PI', 'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO',
];

const REGIOES: ClassificadoRegiao[] = ['Norte', 'Nordeste', 'Centro-Oeste', 'Sudeste', 'Sul'];

function inferRegiaoFromUF(uf?: string): ClassificadoRegiao | undefined {
  if (!uf) return undefined;
  const clean = uf.trim().toUpperCase();
  if (['AC', 'AP', 'AM', 'PA', 'RO', 'RR', 'TO'].includes(clean)) return 'Norte';
  if (['AL', 'BA', 'CE', 'MA', 'PB', 'PE', 'PI', 'RN', 'SE'].includes(clean)) return 'Nordeste';
  if (['DF', 'GO', 'MT', 'MS'].includes(clean)) return 'Centro-Oeste';
  if (['ES', 'MG', 'RJ', 'SP'].includes(clean)) return 'Sudeste';
  if (['PR', 'RS', 'SC'].includes(clean)) return 'Sul';
  return undefined;
}

function sanitizeExternalUrl(raw?: string): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'FN';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function normalizePhoneDigits(raw?: string): string {
  return (raw || '').replace(/\D/g, '');
}

function normalizeMatchText(raw?: string): string {
  return (raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
}

const FOTO_TIPO_LABELS: Record<'logo' | 'empresa' | 'prestador', string> = {
  logo: 'Logo da empresa',
  empresa: 'Foto da empresa',
  prestador: 'Foto do prestador',
};

function findMatchingClassificado(
  fornecedor: Fornecedor,
  classificados: ClassificadoItem[]
): { count: number; searchHint: string } | null {
  if (!classificados.length) return null;
  const fAdvId = fornecedor.anuncianteId?.trim();
  const fWsId = fornecedor.ownerWorkspaceId?.trim();
  const fEmail = normalizeMatchText(fornecedor.email);
  const fPhone = normalizePhoneDigits(fornecedor.whatsapp);
  const fNome = normalizeMatchText(fornecedor.nome);

  const matched = classificados.filter((c) => {
    if (c.status === 'pausado') return false;
    if (fAdvId && c.anuncianteId && c.anuncianteId === fAdvId) return true;
    if (
      fWsId &&
      fWsId !== 'local' &&
      c.ownerWorkspaceId &&
      c.ownerWorkspaceId !== 'local' &&
      c.ownerWorkspaceId === fWsId
    ) {
      return true;
    }
    const cEmail = normalizeMatchText(c.anuncianteEmail);
    if (fEmail && cEmail && fEmail === cEmail) return true;
    const cPhone = normalizePhoneDigits(c.anuncianteTelefone);
    if (fPhone.length >= 10 && cPhone.length >= 10 && fPhone === cPhone) return true;
    const cEmpresa = normalizeMatchText(c.anuncianteEmpresa);
    const cNome = normalizeMatchText(c.anuncianteNome);
    if (fNome.length >= 4 && ((cEmpresa && cEmpresa === fNome) || (cNome && cNome === fNome))) {
      return true;
    }
    return false;
  });

  if (matched.length === 0) return null;
  const sample = matched[0];
  const searchHint = sample.anuncianteEmpresa || sample.anuncianteNome || fornecedor.nome;
  return { count: matched.length, searchHint };
}

type ViewFilter = 'todos' | 'anunciantes' | 'meus';

export const FornecedoresView: React.FC<FornecedoresViewProps> = ({
  project,
  activeRole,
  userProfile,
  fornecedoresManuais,
  fornecedorAnunciantes,
  classificados = [],
  canPublishAnunciante,
  isAnunciantePortal = false,
  activeAdvertiserKey,
  supabaseUserId,
  fornecedorDriveConfig,
  fornecedorPremium,
  isFornecedorPremiumActive = false,
  onUpdateFornecedorDriveConfig,
  onActivateFornecedorPremium,
  onCancelFornecedorPremium,
  onOpenClassificados,
  navSignal,
  onTopicSync,
  onAddManual,
  onUpdateManual,
  onDeleteManual,
  onAddAnunciante,
  onUpdateAnunciante,
  onDeleteAnunciante,
  onRequestUpgrade,
  onOpenWhatsApp,
  fornecedorAd1,
  fornecedorAd2,
  onSaveFornecedorAd1,
  onSaveFornecedorAd2,
}) => {
  // Manual suppliers are strictly private to the gestor who registered them (across all their obras).
  const isGestor = activeRole === 'gestor' && !isAnunciantePortal;
  const canCreateManual = isGestor;

  const [viewFilter, setViewFilter] = useState<ViewFilter>(isGestor ? 'todos' : 'anunciantes');
  const [searchTerm, setSearchTerm] = useState('');
  const [categoriaFilter, setCategoriaFilter] = useState('todas');
  const [estadoFilter, setEstadoFilter] = useState('todos');
  const [regiaoFilter, setRegiaoFilter] = useState<'todas' | ClassificadoRegiao>('todas');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<Fornecedor | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Fornecedor | null>(null);
  const [driveDeleteDraftOpen, setDriveDeleteDraftOpen] = useState(false);
  const [driveDeleteBusy, setDriveDeleteBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Form fields
  const [fMode, setFMode] = useState<'manual' | 'anunciante'>(isAnunciantePortal ? 'anunciante' : 'manual');
  const [fNome, setFNome] = useState('');
  const [fCategoria, setFCategoria] = useState('Materiais de Construção');
  const [fDocumento, setFDocumento] = useState('');
  const [fWhatsapp, setFWhatsapp] = useState('');
  const [fEmail, setFEmail] = useState('');
  const [fCidade, setFCidade] = useState('');
  const [fEstado, setFEstado] = useState('');
  const [fSiteUrl, setFSiteUrl] = useState('');
  const [fLogoUrl, setFLogoUrl] = useState('');
  const [fFotoTipo, setFFotoTipo] = useState<'logo' | 'empresa' | 'prestador'>('logo');
  const [fEspecialidades, setFEspecialidades] = useState('');
  const [fObservacoes, setFObservacoes] = useState('');
  const [fStatusAnuncio, setFStatusAnuncio] = useState<'ativo' | 'pausado'>('ativo');
  const [fFormError, setFFormError] = useState<string | null>(null);

  // Independent Google Drive for Fornecedor Anunciante (separate from Obras and separate from Classificados!)
  const driveUpload = useDrivePhotoUpload(project, {
    driveConfig: fornecedorDriveConfig,
    descriptionLabel: `MaisObra · Fornecedor Anunciante (${userProfile.empresa || userProfile.nome || activeRole})`,
    missingConfigMessage:
      'Vincule seu Google Drive de Fornecedor Anunciante na seção acima antes de enviar a foto.',
  });

  useEffect(() => {
    if (!isGestor && viewFilter !== 'anunciantes') {
      setViewFilter('anunciantes');
    }
  }, [isGestor, viewFilter]);

  useEffect(() => {
    if (!navSignal || navSignal.type !== 'view') return;
    if (navSignal.value === 'anunciantes') {
      setViewFilter('anunciantes');
    } else if (navSignal.value === 'meus' && isGestor) {
      setViewFilter('meus');
    } else if (navSignal.value === 'todos') {
      setViewFilter(isGestor ? 'todos' : 'anunciantes');
    }
  }, [navSignal?.seq, isGestor]);

  useEffect(() => {
    onTopicSync?.(`view:${viewFilter}`);
  }, [viewFilter, onTopicSync]);

  const showToast = (msg: string) => {
    setFeedback(msg);
    window.setTimeout(() => {
      setFeedback((curr) => (curr === msg ? null : curr));
    }, 3200);
  };

  const isOwnedAnunciante = (item: Fornecedor): boolean => {
    if (item.origem !== 'anunciante' && !item.isAnunciantePagante) return false;
    if (supabaseUserId && item.ownerId && item.ownerId === supabaseUserId) return true;
    if (activeAdvertiserKey && item.anuncianteId && item.anuncianteId === activeAdvertiserKey) {
      return true;
    }
    if (!supabaseUserId && !item.ownerId && isGestor) return true;
    return false;
  };

  // Paying advertisers visible to the active user (all active advertisers globally + own paused ones)
  const visibleAnunciantes = useMemo(
    () =>
      fornecedorAnunciantes
        .filter((item) => item.statusAnuncio !== 'pausado' || isOwnedAnunciante(item))
        .map((item) => ({
          ...item,
          origem: 'anunciante' as const,
          isAnunciantePagante: true,
        })),
    [fornecedorAnunciantes, supabaseUserId, activeAdvertiserKey, isGestor]
  );

  // Manual suppliers strictly visible only to the gestor who registered them
  const visibleManuais = useMemo(
    () =>
      isGestor
        ? fornecedoresManuais.map((item) => ({
            ...item,
            origem: 'manual' as const,
            isAnunciantePagante: false,
          }))
        : [],
    [isGestor, fornecedoresManuais]
  );

  const allCombined = useMemo(() => {
    if (viewFilter === 'anunciantes') return visibleAnunciantes;
    if (viewFilter === 'meus') return visibleManuais;
    return [...visibleAnunciantes, ...visibleManuais];
  }, [viewFilter, visibleAnunciantes, visibleManuais]);

  const availableCategories = useMemo(() => {
    const set = new Set<string>(CATEGORIAS_PRESET);
    allCombined.forEach((f) => {
      if (f.categoria?.trim()) set.add(f.categoria.trim());
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [allCombined]);

  const availableEstados = useMemo(() => {
    const set = new Set<string>();
    allCombined.forEach((f) => {
      if (f.estado?.trim()) set.add(f.estado.trim().toUpperCase());
    });
    return Array.from(set).sort();
  }, [allCombined]);

  const filteredList = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return allCombined.filter((item) => {
      if (categoriaFilter !== 'todas' && item.categoria !== categoriaFilter) return false;
      if (estadoFilter !== 'todos' && (item.estado || '').toUpperCase() !== estadoFilter) {
        return false;
      }
      if (regiaoFilter !== 'todas') {
        const reg = item.regiao || inferRegiaoFromUF(item.estado);
        if (reg !== regiaoFilter) return false;
      }
      if (!q) return true;
      const hay = [
        item.nome,
        item.categoria,
        item.documento,
        item.cidade,
        item.estado,
        item.email,
        item.observacoes,
        ...(item.especialidades || []),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [allCombined, searchTerm, categoriaFilter, estadoFilter, regiaoFilter]);

  const ativosCount = useMemo(
    () => visibleAnunciantes.filter((a) => a.statusAnuncio !== 'pausado').length,
    [visibleAnunciantes]
  );

  const uniqueCategoriesCount = useMemo(() => {
    const set = new Set<string>();
    [...visibleAnunciantes, ...visibleManuais].forEach((f) => {
      if (f.categoria?.trim()) set.add(f.categoria.trim());
    });
    return set.size;
  }, [visibleAnunciantes, visibleManuais]);

  const openCreateModal = (mode: 'manual' | 'anunciante') => {
    if (mode === 'anunciante' && !canPublishAnunciante) {
      onRequestUpgrade?.();
      return;
    }
    setEditingItem(null);
    setFMode(mode);
    setFNome(mode === 'anunciante' ? userProfile.empresa || '' : '');
    setFCategoria('Materiais de Construção');
    setFDocumento('');
    setFWhatsapp(mode === 'anunciante' ? userProfile.telefone || '' : '');
    setFEmail(mode === 'anunciante' ? userProfile.email || '' : '');
    setFCidade('');
    setFEstado('');
    setFSiteUrl('');
    setFLogoUrl('');
    setFFotoTipo('logo');
    setFEspecialidades('');
    setFObservacoes('');
    setFStatusAnuncio('ativo');
    setFFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (item: Fornecedor) => {
    const isAdv = item.origem === 'anunciante' || Boolean(item.isAnunciantePagante);
    setEditingItem(item);
    setFMode(isAdv ? 'anunciante' : 'manual');
    setFNome(item.nome || '');
    setFCategoria(item.categoria || 'Materiais de Construção');
    setFDocumento(item.documento || '');
    setFWhatsapp(item.whatsapp || '');
    setFEmail(item.email || '');
    setFCidade(item.cidade || '');
    setFEstado(item.estado || '');
    setFSiteUrl(item.siteUrl || '');
    setFLogoUrl(item.logoUrl || '');
    setFFotoTipo(item.fotoTipo || 'logo');
    setFEspecialidades((item.especialidades || []).join(', '));
    setFObservacoes(item.observacoes || '');
    setFStatusAnuncio(item.statusAnuncio === 'pausado' ? 'pausado' : 'ativo');
    setFFormError(null);
    setModalOpen(true);
  };

  const handleSinglePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    // Always upload exactly 1 photo (replaces previous slot)
    await driveUpload.uploadFiles([file], (results) => {
      const uploaded = results[0];
      if (uploaded?.refUrl) {
        setFLogoUrl(uploaded.refUrl);
      }
    });
  };

  const handleRequestRemoveDraftPhoto = () => {
    if (isDrivePhotoRef(fLogoUrl)) {
      setDriveDeleteDraftOpen(true);
      return;
    }
    setFLogoUrl('');
  };

  const handleConfirmRemoveDraftPhoto = async () => {
    setDriveDeleteBusy(true);
    try {
      if (getDriveAccessToken()) {
        const fid = extractDriveFileId(fLogoUrl);
        if (fid) {
          try {
            await deleteDriveFile(fid);
          } catch {
            // Still clear reference locally
          }
        }
      }
      setFLogoUrl('');
      setDriveDeleteDraftOpen(false);
    } finally {
      setDriveDeleteBusy(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const nome = fNome.trim();
    if (!nome) {
      setFFormError('Informe o nome ou razão social do fornecedor.');
      return;
    }
    if (fMode === 'anunciante' && !fWhatsapp.trim() && !fEmail.trim()) {
      setFFormError('Para anunciantes globais, informe pelo menos um WhatsApp ou e-mail de contato.');
      return;
    }

    const estadoClean = fEstado.trim().toUpperCase().slice(0, 2);
    const especialidadesClean = fEspecialidades
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const normalizedPhoto = fLogoUrl.trim()
      ? isDrivePhotoRef(fLogoUrl.trim())
        ? fLogoUrl.trim()
        : sanitizeExternalUrl(fLogoUrl) || undefined
      : undefined;

    const payload: Omit<Fornecedor, 'id'> = {
      nome,
      categoria: fCategoria.trim() || 'Materiais de Construção',
      documento: fDocumento.trim(),
      whatsapp: fWhatsapp.trim(),
      email: fEmail.trim(),
      cidade: fCidade.trim(),
      estado: estadoClean || undefined,
      regiao: inferRegiaoFromUF(estadoClean),
      siteUrl: sanitizeExternalUrl(fSiteUrl) || undefined,
      logoUrl: normalizedPhoto,
      fotoTipo: normalizedPhoto ? fFotoTipo : 'logo',
      googleDriveFolderUrl:
        fMode === 'anunciante'
          ? editingItem?.googleDriveFolderUrl || fornecedorDriveConfig?.folderUrl
          : undefined,
      especialidades: especialidadesClean.length > 0 ? especialidadesClean : undefined,
      observacoes: fObservacoes.trim(),
      origem: fMode,
      isAnunciantePagante: fMode === 'anunciante',
      statusAnuncio: fMode === 'anunciante' ? fStatusAnuncio : undefined,
    };

    if (editingItem) {
      const wasAdv = editingItem.origem === 'anunciante' || Boolean(editingItem.isAnunciantePagante);
      if (wasAdv) {
        onUpdateAnunciante(editingItem.id, payload);
        showToast('Anúncio de fornecedor atualizado em todas as obras.');
      } else {
        onUpdateManual(editingItem.id, payload);
        showToast('Fornecedor privado atualizado em todas as suas obras.');
      }
    } else if (fMode === 'anunciante') {
      onAddAnunciante(payload);
      showToast('Fornecedor anunciante publicado para todos os usuários e obras.');
    } else {
      onAddManual(payload);
      showToast('Fornecedor salvo apenas para você em todas as suas obras.');
    }

    setModalOpen(false);
    setEditingItem(null);
  };

  const handleToggleAnuncianteStatus = (item: Fornecedor) => {
    const nextStatus = item.statusAnuncio === 'pausado' ? 'ativo' : 'pausado';
    onUpdateAnunciante(item.id, { statusAnuncio: nextStatus });
    showToast(
      nextStatus === 'ativo'
        ? 'Anúncio reativado e visível em todas as obras.'
        : 'Anúncio pausado temporariamente.'
    );
  };

  const handleConfirmDelete = () => {
    if (!deleteTarget) return;
    const isAdv = deleteTarget.origem === 'anunciante' || Boolean(deleteTarget.isAnunciantePagante);
    if (isAdv) {
      onDeleteAnunciante(deleteTarget.id);
      showToast('Anúncio removido do diretório global.');
    } else {
      onDeleteManual(deleteTarget.id);
      showToast('Fornecedor privado removido das suas obras.');
    }
    setDeleteTarget(null);
  };

  const handleContactWhatsApp = (item: Fornecedor) => {
    const obraRef = !isAnunciantePortal && project?.nome ? ` para a obra "${project.nome}"` : '';
    const msg = `Olá *${item.nome}*, vi seu contato no diretório de Fornecedores do MaisObra e gostaria de solicitar um orçamento${obraRef}.`;
    onOpenWhatsApp(msg, item.whatsapp || '', item.nome);
  };

  const showFornecedorBanners =
    !isAnunciantePortal &&
    (activeRole === 'gestor' ||
      fornecedorAd1?.ativo !== false ||
      fornecedorAd2?.ativo !== false);

  return (
    <div className="space-y-5">
      {/* Two Advertising Banners before "Fornecedores & Anunciantes" */}
      {showFornecedorBanners && (
        <section
          aria-label="Banners de anúncio da aba Fornecedores"
          className="maisobra-rail border-b-accent no-print overflow-hidden rounded-2xl border border-slate-800 p-3 sm:p-4 shadow-sm"
        >
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            <PropagandaSlot
              variant="horizontal"
              project={project}
              slotLabel="Banner 3"
              ad={fornecedorAd1}
              canEdit={activeRole === 'gestor'}
              onSave={onSaveFornecedorAd1}
            />
            <PropagandaSlot
              variant="horizontal"
              project={project}
              slotLabel="Banner 4"
              ad={fornecedorAd2}
              canEdit={activeRole === 'gestor'}
              onSave={onSaveFornecedorAd2}
            />
          </div>
        </section>
      )}

      {/* Header */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 border border-blue-100 text-blue-700">
                <Store className="h-5 w-5" />
              </div>
              <h1 className="font-display text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900">
                Fornecedores &amp; Anunciantes
              </h1>
            </div>
            <p className="text-sm text-slate-600 max-w-3xl leading-relaxed">
              {isAnunciantePortal
                ? 'Plano independente dos Classificados e dos Banners: publique os dados da sua empresa com 1 foto (logo, empresa ou prestador) para todos os usuários de todas as obras.'
                : isGestor
                  ? 'Anunciantes pagantes (modalidade independente de Classificados e Banners) aparecem em todas as obras. Seus cadastros manuais ficam privados somente para você.'
                  : 'Diretório de fornecedores anunciantes pagantes (independente de Classificados e Banners) disponíveis para todas as obras do MaisObra.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {canCreateManual && (
              <button
                type="button"
                onClick={() => openCreateModal('manual')}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap"
              >
                <Lock className="h-3.5 w-3.5 text-emerald-600" />
                Cadastrar Fornecedor
              </button>
            )}
            {(isGestor || isAnunciantePortal) && (
              <button
                type="button"
                onClick={() => openCreateModal('anunciante')}
                className="inline-flex items-center gap-2 rounded-xl bg-blue-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-800 shadow-xs transition-colors whitespace-nowrap"
              >
                {canPublishAnunciante ? (
                  <Plus className="h-3.5 w-3.5" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5" />
                )}
                Publicar como Anunciante
              </button>
            )}
          </div>
        </div>

        {/* Inline feedback */}
        {feedback && (
          <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-800 flex items-center justify-between gap-2">
            <span>{feedback}</span>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="text-emerald-700 hover:text-emerald-900"
              aria-label="Fechar aviso"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Metrics Row */}
        <div
          className={`mt-5 grid grid-cols-2 ${
            isGestor ? 'sm:grid-cols-3' : 'sm:grid-cols-2'
          } gap-3`}
        >
          <div className="rounded-xl border border-blue-100 bg-blue-50/60 px-4 py-3">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-blue-700">
              <Globe2 className="h-3.5 w-3.5" />
              Anunciantes Globais
            </div>
            <p className="mt-1 font-display text-2xl font-extrabold text-slate-900 tabular-nums">
              {ativosCount}
            </p>
            <p className="text-[11px] text-slate-600">Visíveis em todas as obras</p>
          </div>

          {isGestor && (
            <div className="rounded-xl border border-emerald-100 bg-emerald-50/60 px-4 py-3">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-emerald-700">
                <Lock className="h-3.5 w-3.5" />
                Meus Cadastros (Privado)
              </div>
              <p className="mt-1 font-display text-2xl font-extrabold text-slate-900 tabular-nums">
                {visibleManuais.length}
              </p>
              <p className="text-[11px] text-slate-600">Todas as suas obras</p>
            </div>
          )}

          <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 col-span-2 sm:col-span-1">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-600">
              <Building2 className="h-3.5 w-3.5" />
              Segmentos / Categorias
            </div>
            <p className="mt-1 font-display text-2xl font-extrabold text-slate-900 tabular-nums">
              {uniqueCategoriesCount}
            </p>
            <p className="text-[11px] text-slate-600">Ramos cadastrados</p>
          </div>
        </div>
      </div>

      {/* Independent Plan Notice inside Advertiser Portal */}
      {PAYMENT_ENFORCEMENT_ENABLED && isAnunciantePortal && (
        <div
          className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs ${
            isFornecedorPremiumActive
              ? 'border-emerald-200 bg-emerald-50/70 text-emerald-900'
              : 'border-amber-200 bg-amber-50 text-amber-950'
          }`}
        >
          <div className="space-y-0.5">
            <p className="font-bold">
              {isFornecedorPremiumActive
                ? 'Plano Fornecedor Anunciante Ativo (independente de Classificados e Banners)'
                : 'Plano Fornecedor Anunciante (independente de Classificados e Banners)'}
            </p>
            <p className="text-[11px] opacity-85">
              {isFornecedorPremiumActive
                ? `Publique sua empresa com 1 foto (logo, fachada ou prestador) e vincule seu próprio Google Drive.${
                    fornecedorPremium?.currentPeriodEnd
                      ? ` Vigência até ${new Date(fornecedorPremium.currentPeriodEnd).toLocaleDateString('pt-BR')}.`
                      : ''
                  }`
                : 'Ative o espaço de Fornecedor Anunciante para aparecer em todas as obras de todos os gestores (R$ 49,90/mês). Classificados e Banners são contratados à parte.'}
            </p>
          </div>
          {isFornecedorPremiumActive ? (
            onCancelFornecedorPremium && (
              <button
                type="button"
                onClick={onCancelFornecedorPremium}
                className="rounded-lg border border-emerald-300 bg-white px-3 py-1.5 text-[11px] font-semibold text-emerald-900 hover:bg-emerald-100"
              >
                Cancelar Plano
              </button>
            )
          ) : (
            onActivateFornecedorPremium && (
              <button
                type="button"
                onClick={() => onActivateFornecedorPremium('manual')}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-800"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Ativar Plano Fornecedor
              </button>
            )
          )}
        </div>
      )}

      {/* Independent Google Drive for Fornecedor Anunciante */}
      {(isGestor || isAnunciantePortal) && onUpdateFornecedorDriveConfig && (
        <ClassificadosDriveCard
          sectionId="sec-forn-drive"
          title="Meu Google Drive de Fornecedor Anunciante (Independente)"
          subtitle="Pasta exclusiva para a foto única (logo, empresa ou prestador) — independente das obras e dos Classificados"
          defaultFolderPrefix="MaisObra Fornecedor"
          scopeLabel="cadastro de Fornecedor Anunciante"
          emptyHint="Ative a publicação de Fornecedor Anunciante (Gestor Prata+ ou Plano Fornecedor Anunciante) para vincular seu Google Drive e enviar sua foto."
          createFolderLabel="Criar nova pasta para Fornecedor"
          folderHintLabel="Entre com sua conta Google pessoal ou empresarial para escolher a pasta exclusiva da sua empresa fornecedora."
          activeRole={activeRole}
          advertiserLabel={userProfile.empresa || userProfile.nome || activeRole}
          driveConfig={fornecedorDriveConfig}
          canEdit={canPublishAnunciante}
          onUpdateDriveConfig={onUpdateFornecedorDriveConfig}
        />
      )}

      {/* Filters & Segmented Tabs */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-3.5">
        {isGestor && (
          <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-100 pb-3">
            <button
              type="button"
              onClick={() => setViewFilter('todos')}
              className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                viewFilter === 'todos'
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              Todos ({visibleAnunciantes.length + visibleManuais.length})
            </button>
            <button
              type="button"
              onClick={() => setViewFilter('anunciantes')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                viewFilter === 'anunciantes'
                  ? 'bg-blue-700 text-white'
                  : 'bg-blue-50 text-blue-800 hover:bg-blue-100'
              }`}
            >
              <Globe2 className="h-3.5 w-3.5" />
              Anunciantes Pagantes ({visibleAnunciantes.length})
            </button>
            <button
              type="button"
              onClick={() => setViewFilter('meus')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                viewFilter === 'meus'
                  ? 'bg-emerald-700 text-white'
                  : 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
              }`}
            >
              <Lock className="h-3.5 w-3.5" />
              Meus Cadastros ({visibleManuais.length})
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
          <div className="relative md:col-span-5">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Buscar por nome, CNPJ, cidade ou especialidade..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none"
            />
          </div>

          <select
            value={categoriaFilter}
            onChange={(e) => setCategoriaFilter(e.target.value)}
            className="md:col-span-3 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-800 focus:border-blue-500 focus:bg-white focus:outline-none"
            aria-label="Filtrar por categoria"
          >
            <option value="todas">Todas as categorias</option>
            {availableCategories.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>

          <select
            value={regiaoFilter}
            onChange={(e) => setRegiaoFilter(e.target.value as 'todas' | ClassificadoRegiao)}
            className="md:col-span-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-800 focus:border-blue-500 focus:bg-white focus:outline-none"
            aria-label="Filtrar por região"
          >
            <option value="todas">Todas regiões</option>
            {REGIOES.map((reg) => (
              <option key={reg} value={reg}>
                {reg}
              </option>
            ))}
          </select>

          <select
            value={estadoFilter}
            onChange={(e) => setEstadoFilter(e.target.value)}
            className="md:col-span-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-800 focus:border-blue-500 focus:bg-white focus:outline-none"
            aria-label="Filtrar por estado"
          >
            <option value="todos">Todos UF</option>
            {availableEstados.map((uf) => (
              <option key={uf} value={uf}>
                {uf}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Directory Grid */}
      {filteredList.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center space-y-3">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-500">
            <Store className="h-6 w-6" />
          </div>
          <h2 className="font-display text-lg font-bold text-slate-900">
            {searchTerm || categoriaFilter !== 'todas' || estadoFilter !== 'todos' || regiaoFilter !== 'todas'
              ? 'Nenhum fornecedor encontrado para estes filtros'
              : viewFilter === 'meus'
                ? 'Você ainda não cadastrou fornecedores privados'
                : 'Nenhum anunciante cadastrado ainda'}
          </h2>
          <p className="text-sm text-slate-600 max-w-md mx-auto">
            {viewFilter === 'meus'
              ? 'Cadastre fornecedores manuais aqui. Eles ficarão disponíveis apenas para você, em todas as suas obras.'
              : isGestor || isAnunciantePortal
                ? 'Publique como anunciante pagante para aparecer para todos os usuários em todas as obras do app.'
                : 'Assim que fornecedores anunciantes pagantes se cadastrarem no app, eles aparecerão automaticamente aqui.'}
          </p>
          {(isGestor || isAnunciantePortal) && (
            <div className="pt-2 flex flex-wrap items-center justify-center gap-2.5">
              {canCreateManual && (
                <button
                  type="button"
                  onClick={() => openCreateModal('manual')}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Cadastrar Fornecedor Privado
                </button>
              )}
              <button
                type="button"
                onClick={() => openCreateModal('anunciante')}
                className="inline-flex items-center gap-1.5 rounded-xl bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800"
              >
                <Globe2 className="h-3.5 w-3.5" />
                Publicar Anunciante Global
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredList.map((item) => {
            const isAdv = item.origem === 'anunciante' || Boolean(item.isAnunciantePagante);
            const isPaused = isAdv && item.statusAnuncio === 'pausado';
            const canEditThis = isAdv ? isOwnedAnunciante(item) : isGestor;
            const safeSite = sanitizeExternalUrl(item.siteUrl);
            const rawPhoto = item.logoUrl?.trim();
            const hasDrivePhoto = isDrivePhotoRef(rawPhoto);
            const safePhoto = hasDrivePhoto ? rawPhoto : sanitizeExternalUrl(rawPhoto);
            const matchedClassif = isAdv ? findMatchingClassificado(item, classificados) : null;

            return (
              <article
                key={`${isAdv ? 'adv' : 'man'}_${item.id}`}
                className={`flex flex-col rounded-2xl border bg-white p-5 shadow-xs transition-shadow hover:shadow-md ${
                  isAdv
                    ? isPaused
                      ? 'border-amber-200 bg-amber-50/20'
                      : 'border-blue-200/80'
                    : 'border-slate-200'
                }`}
              >
                {/* Top Visibility Indicator */}
                <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
                  {isAdv ? (
                    <span
                      className={`inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide ${
                        isPaused ? 'text-amber-700' : 'text-blue-700'
                      }`}
                    >
                      <BadgeCheck className="h-3.5 w-3.5 shrink-0" />
                      {isPaused ? 'Anunciante · Pausado' : 'Anunciante Pagante · Global'}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-emerald-700">
                      <Lock className="h-3.5 w-3.5 shrink-0" />
                      Manual · Privado
                    </span>
                  )}

                  {canEditThis && (
                    <div className="flex items-center gap-1 shrink-0">
                      {isAdv && (
                        <button
                          type="button"
                          onClick={() => handleToggleAnuncianteStatus(item)}
                          title={isPaused ? 'Reativar anúncio' : 'Pausar anúncio'}
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800 transition-colors"
                        >
                          {isPaused ? (
                            <PlayCircle className="h-4 w-4 text-emerald-600" />
                          ) : (
                            <PauseCircle className="h-4 w-4 text-amber-600" />
                          )}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => openEditModal(item)}
                        title="Editar fornecedor"
                        className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-blue-700 transition-colors"
                      >
                        <Edit3 className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(item)}
                        title="Excluir fornecedor"
                        className="rounded-lg p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-700 transition-colors"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  )}
                </div>

                {/* Identity */}
                <div className="mt-3.5 flex items-start gap-3">
                  <div
                    className={`h-14 w-14 shrink-0 overflow-hidden rounded-xl border flex items-center justify-center font-display text-sm font-extrabold ${
                      isAdv
                        ? 'border-blue-100 bg-blue-50 text-blue-700'
                        : 'border-emerald-100 bg-emerald-50 text-emerald-700'
                    }`}
                  >
                    {safePhoto ? (
                      <DriveImage
                        src={safePhoto}
                        alt={item.nome}
                        compactFallback
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      getInitials(item.nome)
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="font-display text-base font-bold text-slate-900 leading-snug truncate">
                      {item.nome}
                    </h3>
                    <p className="text-xs font-medium text-slate-600 truncate">
                      {item.categoria || 'Materiais de Construção'}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-500 flex items-center gap-1">
                      {isAdv ? (
                        <>
                          <Eye className="h-3 w-3 text-blue-500 shrink-0" />
                          <span>Visível em todas as obras de todos os gestores</span>
                        </>
                      ) : (
                        <>
                          <EyeOff className="h-3 w-3 text-emerald-600 shrink-0" />
                          <span>Visível só para você em todas as suas obras</span>
                        </>
                      )}
                    </p>
                    {matchedClassif && onOpenClassificados && (
                      <button
                        type="button"
                        onClick={() => onOpenClassificados(matchedClassif.searchHint)}
                        className="mt-2 inline-flex items-center gap-1.5 rounded-md border border-violet-200 bg-violet-50 px-2.5 py-1 text-[11px] font-bold text-violet-800 hover:bg-violet-100 transition-colors"
                        title={`Ver ${matchedClassif.count} anúncio(s) deste anunciante nos Classificados`}
                      >
                        <Tag className="h-3 w-3 shrink-0" />
                        + informações nos classificados
                      </button>
                    )}
                  </div>
                </div>

                {/* Contact Info */}
                <div className="mt-4 space-y-1.5 text-xs text-slate-700 flex-1">
                  {(item.cidade || item.estado) && (
                    <div className="flex items-center gap-2">
                      <MapPin className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                      <span className="truncate">
                        {[item.cidade, item.estado].filter(Boolean).join(' - ')}
                        {item.regiao ? ` · ${item.regiao}` : ''}
                      </span>
                    </div>
                  )}
                  {item.documento && (
                    <div className="flex items-center gap-2">
                      <Building2 className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                      <span className="font-mono text-[11px] text-slate-600 truncate">
                        {item.documento}
                      </span>
                    </div>
                  )}
                  {item.whatsapp && (
                    <div className="flex items-center gap-2">
                      <Phone className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                      <span className="truncate">{item.whatsapp}</span>
                    </div>
                  )}
                  {item.email && (
                    <div className="flex items-center gap-2">
                      <Mail className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                      <span className="truncate">{item.email}</span>
                    </div>
                  )}
                  {item.observacoes && (
                    <p className="pt-1.5 text-xs text-slate-600 line-clamp-3 leading-relaxed">
                      {item.observacoes}
                    </p>
                  )}
                  {item.especialidades && item.especialidades.length > 0 && (
                    <p className="pt-1 text-[11px] text-slate-500 line-clamp-2">
                      <span className="font-semibold text-slate-700">Especialidades:</span>{' '}
                      {item.especialidades.join(' · ')}
                    </p>
                  )}
                </div>

                {/* Card Actions */}
                <div className="mt-4 pt-3 border-t border-slate-100 flex items-center gap-2">
                  {item.whatsapp ? (
                    <button
                      type="button"
                      onClick={() => handleContactWhatsApp(item)}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700 transition-colors"
                    >
                      <MessageCircle className="h-3.5 w-3.5" />
                      WhatsApp
                    </button>
                  ) : item.email ? (
                    <a
                      href={`mailto:${encodeURIComponent(item.email.replace(/[\r\n]/g, '').trim())}`}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800 transition-colors"
                    >
                      <Mail className="h-3.5 w-3.5" />
                      Enviar E-mail
                    </a>
                  ) : (
                    <span className="flex-1 text-[11px] text-slate-400 italic">
                      Sem contato direto cadastrado
                    </span>
                  )}

                  {safeSite && (
                    <a
                      href={safeSite}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
                      title="Abrir site ou catálogo"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      Site
                    </a>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Create / Edit Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-label={editingItem ? 'Editar fornecedor' : 'Cadastrar fornecedor'}
        >
          <div className="w-full max-w-2xl max-h-[90dvh] overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-2xl">
            <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-200 bg-white px-5 py-4">
              <div>
                <h2 className="font-display text-lg font-extrabold text-slate-900">
                  {editingItem
                    ? fMode === 'anunciante'
                      ? 'Editar Fornecedor Anunciante'
                      : 'Editar Fornecedor Privado'
                    : fMode === 'anunciante'
                      ? 'Publicar Fornecedor Anunciante'
                      : 'Cadastrar Fornecedor Manual'}
                </h2>
                <p className="text-xs text-slate-500">
                  {fMode === 'anunciante'
                    ? 'Ficará visível para todos os usuários em todas as obras de todos os gestores.'
                    : 'Ficará visível apenas para você (gestor), em todas as suas obras.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
                aria-label="Fechar modal"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-5 space-y-4">
              {/* Visibility Mode Toggle (when creating as gestor) */}
              {!editingItem && isGestor && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setFMode('manual')}
                    className={`rounded-xl border p-3 text-left transition-colors ${
                      fMode === 'manual'
                        ? 'border-emerald-600 bg-emerald-50 text-emerald-950'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-white'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-xs font-bold">
                      <Lock className="h-3.5 w-3.5 text-emerald-600" />
                      Manual (Privado)
                    </div>
                    <p className="mt-1 text-[11px] leading-snug opacity-85">
                      Aparece somente para você, em todas as suas obras.
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      if (!canPublishAnunciante) {
                        setModalOpen(false);
                        onRequestUpgrade?.();
                        return;
                      }
                      setFMode('anunciante');
                    }}
                    className={`rounded-xl border p-3 text-left transition-colors ${
                      fMode === 'anunciante'
                        ? 'border-blue-600 bg-blue-50 text-blue-950'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-white'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-xs font-bold">
                      <Globe2 className="h-3.5 w-3.5 text-blue-600" />
                      Anunciante Pagante (Global)
                      {PAYMENT_ENFORCEMENT_ENABLED && !canPublishAnunciante && (
                        <Sparkles className="h-3 w-3 text-amber-500" />
                      )}
                    </div>
                    <p className="mt-1 text-[11px] leading-snug opacity-85">
                      Aparece para todos os usuários de todas as obras.
                    </p>
                  </button>
                </div>
              )}

              {fFormError && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-semibold text-red-700">
                  {fFormError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Nome / Razão Social *
                  </label>
                  <input
                    type="text"
                    required
                    value={fNome}
                    onChange={(e) => setFNome(e.target.value)}
                    placeholder="Ex.: Depósito Central de Materiais Ltda"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Categoria Principal
                  </label>
                  <select
                    value={fCategoria}
                    onChange={(e) => setFCategoria(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
                  >
                    {CATEGORIAS_PRESET.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    CNPJ / CPF
                  </label>
                  <input
                    type="text"
                    value={fDocumento}
                    onChange={(e) => setFDocumento(e.target.value)}
                    placeholder="00.000.000/0001-00"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    WhatsApp / Telefone {fMode === 'anunciante' ? '*' : ''}
                  </label>
                  <input
                    type="text"
                    value={fWhatsapp}
                    onChange={(e) => setFWhatsapp(e.target.value)}
                    placeholder="(11) 99999-9999"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    E-mail comercial
                  </label>
                  <input
                    type="email"
                    value={fEmail}
                    onChange={(e) => setFEmail(e.target.value)}
                    placeholder="contato@fornecedor.com.br"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Cidade
                  </label>
                  <input
                    type="text"
                    value={fCidade}
                    onChange={(e) => setFCidade(e.target.value)}
                    placeholder="Ex.: São Paulo"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Estado (UF)
                  </label>
                  <select
                    value={fEstado}
                    onChange={(e) => setFEstado(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
                  >
                    <option value="">Selecionar UF...</option>
                    {ESTADOS_BR.map((uf) => (
                      <option key={uf} value={uf}>
                        {uf}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Site / Instagram / Catálogo
                  </label>
                  <input
                    type="text"
                    value={fSiteUrl}
                    onChange={(e) => setFSiteUrl(e.target.value)}
                    placeholder="https://..."
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <label className="block text-xs font-semibold text-slate-800">
                        {fMode === 'anunciante'
                          ? 'Foto única do Fornecedor Anunciante (máx. 1 imagem)'
                          : 'Logo ou foto do Fornecedor (opcional · 1 imagem)'}
                      </label>
                      <p className="text-[11px] text-slate-500">
                        {fMode === 'anunciante'
                          ? 'Envie 1 foto pelo seu Google Drive (logo, foto da empresa ou foto do prestador). Para várias fotos e vídeos, anuncie também nos Classificados.'
                          : 'Informe um link ou envie uma imagem única pelo seu Google Drive.'}
                      </p>
                    </div>
                    <span className="font-mono text-[11px] font-semibold text-slate-500">
                      {fLogoUrl.trim() ? '1/1' : '0/1'}
                    </span>
                  </div>

                  {/* Photo Type Selector */}
                  <div className="flex flex-wrap gap-1.5">
                    {(['logo', 'empresa', 'prestador'] as const).map((tipo) => (
                      <button
                        key={tipo}
                        type="button"
                        onClick={() => setFFotoTipo(tipo)}
                        className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                          fFotoTipo === tipo
                            ? 'border-blue-600 bg-blue-50 text-blue-800'
                            : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                        }`}
                      >
                        {FOTO_TIPO_LABELS[tipo]}
                      </button>
                    ))}
                  </div>

                  {driveUpload.uploadError && (
                    <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                      {driveUpload.uploadError}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-3">
                    {fLogoUrl.trim() ? (
                      <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-white">
                        <DriveImage
                          src={fLogoUrl.trim()}
                          alt={FOTO_TIPO_LABELS[fFotoTipo]}
                          compactFallback
                          className="h-full w-full object-cover"
                        />
                        <button
                          type="button"
                          onClick={handleRequestRemoveDraftPhoto}
                          className="absolute right-1 top-1 rounded-full bg-slate-950/75 p-1 text-white hover:bg-red-600"
                          aria-label="Remover foto"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    ) : (
                      <label className="flex h-20 w-28 shrink-0 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-slate-300 bg-white text-[11px] font-semibold text-slate-600 hover:border-blue-600 hover:bg-blue-50/40 hover:text-blue-700">
                        <Camera className="h-4 w-4" />
                        <span>{driveUpload.uploading ? 'Enviando...' : 'Enviar 1 foto'}</span>
                        <input
                          type="file"
                          accept="image/*"
                          disabled={driveUpload.uploading}
                          onChange={handleSinglePhotoUpload}
                          className="hidden"
                        />
                      </label>
                    )}

                    <div className="min-w-[200px] flex-1 space-y-1.5">
                      <input
                        type="text"
                        value={fLogoUrl}
                        onChange={(e) => setFLogoUrl(e.target.value)}
                        placeholder="Ou cole o link da imagem (https://.../logo.png)"
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
                      />
                      {fLogoUrl.trim() && (
                        <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-semibold text-blue-700 hover:underline">
                          <Camera className="h-3 w-3" />
                          {driveUpload.uploading ? 'Substituindo...' : 'Substituir foto pelo Google Drive'}
                          <input
                            type="file"
                            accept="image/*"
                            disabled={driveUpload.uploading}
                            onChange={handleSinglePhotoUpload}
                            className="hidden"
                          />
                        </label>
                      )}
                    </div>
                  </div>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Especialidades / Produtos (separados por vírgula)
                  </label>
                  <input
                    type="text"
                    value={fEspecialidades}
                    onChange={(e) => setFEspecialidades(e.target.value)}
                    placeholder="Ex.: cimento, areia, brita, aço CA-50, entrega no mesmo dia"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Observações / Condições comerciais
                  </label>
                  <textarea
                    rows={3}
                    value={fObservacoes}
                    onChange={(e) => setFObservacoes(e.target.value)}
                    placeholder="Prazos de entrega, atendimento regional, condições de faturamento..."
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none resize-none"
                  />
                </div>

                {fMode === 'anunciante' && (
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Status do anúncio
                    </label>
                    <select
                      value={fStatusAnuncio}
                      onChange={(e) => setFStatusAnuncio(e.target.value as 'ativo' | 'pausado')}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
                    >
                      <option value="ativo">Ativo — Visível para todos os usuários e obras</option>
                      <option value="pausado">Pausado — Oculto temporariamente</option>
                    </select>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className={`rounded-xl px-5 py-2 text-xs font-semibold text-white transition-colors ${
                    fMode === 'anunciante'
                      ? 'bg-blue-700 hover:bg-blue-800'
                      : 'bg-emerald-700 hover:bg-emerald-800'
                  }`}
                >
                  {editingItem
                    ? 'Salvar Alterações'
                    : fMode === 'anunciante'
                      ? 'Publicar para Todas as Obras'
                      : 'Salvar nas Minhas Obras'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Confirmar exclusão"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl space-y-4">
            <h3 className="font-display text-base font-bold text-slate-900">
              Excluir fornecedor?
            </h3>
            <p className="text-sm text-slate-600">
              Deseja remover <strong>{deleteTarget.nome}</strong>?{' '}
              {deleteTarget.origem === 'anunciante' || deleteTarget.isAnunciantePagante
                ? 'Ele deixará de aparecer para todos os usuários e obras.'
                : 'Ele será removido da lista privada de todas as suas obras.'}
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="rounded-xl bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700"
              >
                Sim, Excluir
              </button>
            </div>
          </div>
        </div>
      )}

      <DriveAuthPromptModal
        isOpen={driveUpload.authPromptOpen}
        projectName="Fornecedor Anunciante"
        expectedAccountEmail={driveUpload.expectedAccountEmail}
        pendingFileCount={driveUpload.pendingFileCount}
        errorMsg={driveUpload.uploadError}
        onSignInAndUpload={driveUpload.handleSignInAndUpload}
        onCancel={driveUpload.cancelAuthPrompt}
      />

      <DriveDeleteConfirmModal
        isOpen={driveDeleteDraftOpen}
        itemLabel="a foto do fornecedor"
        isDriveStored={isDrivePhotoRef(fLogoUrl)}
        busy={driveDeleteBusy}
        onConfirm={handleConfirmRemoveDraftPhoto}
        onCancel={() => setDriveDeleteDraftOpen(false)}
      />
    </div>
  );
};
