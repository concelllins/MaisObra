import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  Briefcase,
  Building2,
  Camera,
  Check,
  Edit3,
  ExternalLink,
  Eye,
  Flame,
  Hammer,
  Home,
  LandPlot,
  Loader2,
  LocateFixed,
  MapPin,
  MessageCircle,
  Navigation,
  Phone,
  PlayCircle,
  Plus,
  Search,
  Send,
  ShoppingBag,
  Sparkles,
  Star,
  Trash2,
  UserCheck,
  Video,
  X,
} from 'lucide-react';
import {
  AdSlotConfig,
  AuthAccount,
  ClassificadoAvaliacao,
  ClassificadoCategoria,
  ClassificadoItem,
  ClassificadoRegiao,
  ClassificadosPlanTier,
  ClassificadoStatus,
  GoogleDriveProjectConfig,
  ObraProject,
  UserProfile,
  UserRole,
  VisitantePremiumSubscription,
} from '../types';
import {
  CLASSIFICADOS_PLAN_CONFIGS,
  PAYMENT_ENFORCEMENT_ENABLED,
} from '../config/plans';
import { getEmAltaTopAdvertisers } from '../utils/classificadosRanking';
import { formatCurrency, formatDateBR, formatNumber } from '../utils/format';
import { NavSignal } from '../utils/navTopics';
import { useDrivePhotoUpload } from '../hooks/useDrivePhotoUpload';
import {
  buildDriveFileViewUrl,
  deleteDriveFile,
  extractDriveFileId,
  getDriveAccessToken,
  isDrivePhotoRef,
  sanitizeDriveExternalUrl,
} from '../lib/googleDrive';
import { ClassificadosDriveCard } from './ClassificadosDriveCard';
import { DriveImage } from './DriveImage';
import { DriveAuthPromptModal, DriveDeleteConfirmModal } from './DrivePhotoDialogs';
import { PropagandaSlot } from './PropagandaSlot';

interface ClassificadosViewProps {
  project: ObraProject;
  activeRole: UserRole;
  userProfile: UserProfile;
  classificados: ClassificadoItem[];
  canPublish?: boolean;
  isAnunciantePortal?: boolean;
  activeAdvertiserKey?: string;
  classificadosDriveConfig?: GoogleDriveProjectConfig;
  visitantePremium?: VisitantePremiumSubscription;
  isVisitantePremiumActive?: boolean;
  onUpdateClassificadosDriveConfig?: (config: GoogleDriveProjectConfig | undefined) => void;
  onActivateVisitantePremium?: (
    provider?: VisitantePremiumSubscription['billingProvider'],
    planTier?: ClassificadosPlanTier
  ) => void;
  onCancelVisitantePremium?: () => void;
  onRequestPlanUpgrade?: () => void;
  navSignal?: NavSignal | null;
  onTopicSync?: (topicId: string) => void;
  onAddClassificado: (item: Omit<ClassificadoItem, 'id' | 'criadoEm'>) => ClassificadoItem;
  onUpdateClassificado: (id: string, patch: Partial<ClassificadoItem>) => void;
  onDeleteClassificado: (id: string) => void;
  currentReviewerId?: string;
  onSaveAvaliacao?: (
    classificadoId: string,
    input: {
      autorId: string;
      autorNome: string;
      autorPerfil: ClassificadoAvaliacao['autorPerfil'];
      estrelas: 1 | 2 | 3 | 4 | 5;
      comentario: string;
    }
  ) => ClassificadoAvaliacao;
  onDeleteAvaliacao?: (classificadoId: string, avaliacaoId: string) => void;
  onUpdateVisitanteAccount: (patch: Partial<AuthAccount>) => void;
  onOpenConfigVisitante: () => void;
  onOpenWhatsApp: (message?: string, phone?: string, label?: string) => void;
  visitorPortalLocked?: boolean;
  onRequestVisitorUpgrade?: () => void;
  initialSearchTerm?: string;
  bannerAd5?: AdSlotConfig;
  bannerAd6?: AdSlotConfig;
  bannerAd7?: AdSlotConfig;
  bannerAd8?: AdSlotConfig;
  onSaveBannerAd5?: (next: AdSlotConfig) => void;
  onSaveBannerAd6?: (next: AdSlotConfig) => void;
  onSaveBannerAd7?: (next: AdSlotConfig) => void;
  onSaveBannerAd8?: (next: AdSlotConfig) => void;
}

const STAR_LABELS: Record<1 | 2 | 3 | 4 | 5, string> = {
  1: '1 · Ruim',
  2: '2 · Regular',
  3: '3 · Bom',
  4: '4 · Muito bom',
  5: '5 · Excelente',
};

const REVIEW_ROLE_LABELS: Record<ClassificadoAvaliacao['autorPerfil'], string> = {
  gestor: 'Gestor',
  cliente: 'Cliente',
  construtor: 'Construtor',
  visitante: 'Visitante',
  anunciante: 'Anunciante',
};

function getAvaliacoesStats(avaliacoes?: ClassificadoAvaliacao[]) {
  const list = Array.isArray(avaliacoes) ? avaliacoes : [];
  const countsByStar: [number, number, number, number, number] = [0, 0, 0, 0, 0];
  if (list.length === 0) {
    return { avg: 0, count: 0, countsByStar };
  }
  let sum = 0;
  for (const av of list) {
    const s = Math.min(5, Math.max(1, Math.round(av.estrelas || 0)));
    sum += s;
    countsByStar[s - 1] += 1;
  }
  return {
    avg: sum / list.length,
    count: list.length,
    countsByStar,
  };
}

function formatStarAvg(value: number) {
  return value.toFixed(1).replace('.', ',');
}

function isCatalogAdvertiserAd(item: ClassificadoItem): boolean {
  return item.anunciantePerfil === 'anunciante';
}

function isDestaqueAd(item: ClassificadoItem): boolean {
  return isCatalogAdvertiserAd(item) && Boolean(item.destaque);
}

const REGIOES: ClassificadoRegiao[] = ['Norte', 'Nordeste', 'Centro-Oeste', 'Sudeste', 'Sul'];

const ESTADOS_BR = [
  'AC','AL','AP','AM','BA','CE','DF','ES','GO','MA','MT','MS','MG',
  'PA','PB','PR','PE','PI','RJ','RN','RS','RO','RR','SC','SP','SE','TO',
];

function inferRegiaoFromUF(uf?: string): ClassificadoRegiao | undefined {
  if (!uf) return undefined;
  const clean = uf.trim().toUpperCase();
  if (['AC','AP','AM','PA','RO','RR','TO'].includes(clean)) return 'Norte';
  if (['AL','BA','CE','MA','PB','PE','PI','RN','SE'].includes(clean)) return 'Nordeste';
  if (['DF','GO','MT','MS'].includes(clean)) return 'Centro-Oeste';
  if (['ES','MG','RJ','SP'].includes(clean)) return 'Sudeste';
  if (['PR','RS','SC'].includes(clean)) return 'Sul';
  return undefined;
}

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (v: number) => (v * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * (2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

function sanitizePortfolioUrl(raw?: string): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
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
    label: 'Reforma',
    shortLabel: 'Reformas',
    dotClass: 'bg-amber-600',
    textClass: 'text-amber-700',
    icon: Hammer,
  },
  casa_construcao: {
    label: 'Construção',
    shortLabel: 'Construções',
    dotClass: 'bg-blue-700',
    textClass: 'text-blue-700',
    icon: Building2,
  },
  servico: {
    label: 'Serviços',
    shortLabel: 'Serviços',
    dotClass: 'bg-violet-600',
    textClass: 'text-violet-700',
    icon: Briefcase,
  },
  compra_contrato: {
    label: 'Compra / Contrato',
    shortLabel: 'Compra / Contrato',
    dotClass: 'bg-rose-600',
    textClass: 'text-rose-700',
    icon: ShoppingBag,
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
    label: 'Vendido / Encerrado',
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
  estado: string;
  regiao: '' | ClassificadoRegiao;
  bairro: string;
  endereco: string;
  latitude?: number;
  longitude?: number;
  quartos: string;
  banheiros: string;
  vagas: string;
  percentualObra: string;
  situacaoDocumental: string;
  servicoEspecialidade: string;
  portfolioUrl: string;
  aceitaPermuta: boolean;
  propostaPermuta: string;
  aceitaFinanciamento: boolean;
  fotosUrls: string[];
  videosUrls: string[];
  anuncianteNome: string;
  anuncianteEmpresa: string;
  anuncianteTelefone: string;
  anuncianteEmail: string;
  status: ClassificadoStatus;
  destaque: boolean;
  emAlta: boolean;
}

type ParsedVideoSource =
  | { kind: 'drive'; viewUrl: string; label: string }
  | { kind: 'embed'; embedUrl: string; viewUrl: string; label: string }
  | { kind: 'direct'; srcUrl: string; label: string }
  | { kind: 'link'; viewUrl: string; label: string };

function parseVideoSource(raw: string): ParsedVideoSource | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  if (isDrivePhotoRef(trimmed)) {
    const fid = extractDriveFileId(trimmed);
    if (!fid) return null;
    return {
      kind: 'drive',
      viewUrl: buildDriveFileViewUrl(fid),
      label: 'Vídeo no Google Drive',
    };
  }

  const safeUrl = sanitizeDriveExternalUrl(trimmed);
  if (!safeUrl) return null;

  try {
    const parsed = new URL(safeUrl);
    const host = parsed.hostname.toLowerCase();

    // Google Drive file URL
    if (host.includes('drive.google.com')) {
      const m = parsed.pathname.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
      const fid = m?.[1] || parsed.searchParams.get('id');
      return {
        kind: 'drive',
        viewUrl: fid ? buildDriveFileViewUrl(fid) : safeUrl,
        label: 'Vídeo no Google Drive',
      };
    }

    // YouTube
    if (host === 'youtu.be') {
      const id = parsed.pathname.replace(/^\/+/, '').split('/')[0];
      if (id && /^[a-zA-Z0-9_-]{6,20}$/.test(id)) {
        return {
          kind: 'embed',
          embedUrl: `https://www.youtube-nocookie.com/embed/${id}`,
          viewUrl: safeUrl,
          label: 'YouTube',
        };
      }
    }
    if (host.includes('youtube.com')) {
      let id = parsed.searchParams.get('v') || '';
      if (!id) {
        const m = parsed.pathname.match(/^\/(embed|shorts|live)\/([a-zA-Z0-9_-]{6,20})/);
        if (m) id = m[2];
      }
      if (id && /^[a-zA-Z0-9_-]{6,20}$/.test(id)) {
        return {
          kind: 'embed',
          embedUrl: `https://www.youtube-nocookie.com/embed/${id}`,
          viewUrl: safeUrl,
          label: 'YouTube',
        };
      }
    }

    // Vimeo
    if (host.includes('vimeo.com')) {
      const m = parsed.pathname.match(/\/(\d{6,14})/);
      if (m) {
        return {
          kind: 'embed',
          embedUrl: `https://player.vimeo.com/video/${m[1]}`,
          viewUrl: safeUrl,
          label: 'Vimeo',
        };
      }
    }

    // Direct video files
    if (/\.(mp4|webm|ogg|mov)(\?.*)?$/i.test(parsed.pathname)) {
      return {
        kind: 'direct',
        srcUrl: safeUrl,
        label: 'Vídeo',
      };
    }

    return {
      kind: 'link',
      viewUrl: safeUrl,
      label: 'Link de vídeo',
    };
  } catch {
    return null;
  }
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
        ) : categoria === 'servico' ? (
          <Briefcase className="h-9 w-9 text-violet-400" />
        ) : categoria === 'compra_contrato' ? (
          <ShoppingBag className="h-9 w-9 text-rose-400" />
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
  canPublish = false,
  isAnunciantePortal = false,
  activeAdvertiserKey = '',
  classificadosDriveConfig,
  visitantePremium,
  isVisitantePremiumActive = false,
  onUpdateClassificadosDriveConfig,
  onActivateVisitantePremium,
  onCancelVisitantePremium,
  onRequestPlanUpgrade,
  navSignal,
  onTopicSync,
  onAddClassificado,
  onUpdateClassificado,
  onDeleteClassificado,
  currentReviewerId,
  onSaveAvaliacao,
  onDeleteAvaliacao,
  onUpdateVisitanteAccount,
  onOpenConfigVisitante,
  onOpenWhatsApp,
  visitorPortalLocked = false,
  onRequestVisitorUpgrade,
  initialSearchTerm,
  bannerAd5,
  bannerAd6,
  bannerAd7,
  bannerAd8,
  onSaveBannerAd5,
  onSaveBannerAd6,
  onSaveBannerAd7,
  onSaveBannerAd8,
}) => {
  const canEditBanners = activeRole === 'gestor' && !isAnunciantePortal;
  const [categoriaFilter, setCategoriaFilter] = useState<
    'todos' | 'destaques' | 'em_alta' | ClassificadoCategoria
  >('todos');
  const [statusFilter, setStatusFilter] = useState<'todos' | ClassificadoStatus>('todos');
  const [regiaoFilter, setRegiaoFilter] = useState<'todas' | ClassificadoRegiao>('todas');
  const [cidadeFilter, setCidadeFilter] = useState('todas');
  const [searchTerm, setSearchTerm] = useState(initialSearchTerm || '');
  const [videoUrlInput, setVideoUrlInput] = useState('');
  const [videoError, setVideoError] = useState<string | null>(null);
  const [sortBy, setSortBy] = useState<
    'recentes' | 'melhor_avaliado' | 'proximos' | 'menor_preco' | 'maior_preco' | 'maior_area'
  >('recentes');
  const [userCoords, setUserCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [geoBusy, setGeoBusy] = useState(false);
  const [geoNotice, setGeoNotice] = useState<string | null>(null);

  const [checkoutBusy, setCheckoutBusy] = useState(false);
  const [checkoutNotice, setCheckoutNotice] = useState<string | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<ClassificadoItem | null>(null);
  const [detailItemId, setDetailItemId] = useState<string | null>(null);
  const [detailPhotoIdx, setDetailPhotoIdx] = useState(0);
  const [reviewStars, setReviewStars] = useState<number>(0);
  const [hoverStars, setHoverStars] = useState<number>(0);
  const [reviewComment, setReviewComment] = useState('');
  const [reviewNotice, setReviewNotice] = useState<string | null>(null);
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});
  const [deleteTarget, setDeleteTarget] = useState<
    | { kind: 'draftPhoto'; index: number; url: string }
    | { kind: 'draftVideo'; index: number; url: string }
    | { kind: 'listing'; item: ClassificadoItem }
    | null
  >(null);

  const detailItem = useMemo(
    () => (detailItemId ? classificados.find((c) => c.id === detailItemId) ?? null : null),
    [classificados, detailItemId]
  );

  const effectiveReviewerId = useMemo(() => {
    if (currentReviewerId) return currentReviewerId;
    if (activeAdvertiserKey) return activeAdvertiserKey;
    return `${project.id}:${activeRole}:${(userProfile.email || userProfile.nome || activeRole).toLowerCase().trim()}`;
  }, [activeAdvertiserKey, activeRole, currentReviewerId, project.id, userProfile.email, userProfile.nome]);

  const effectiveReviewerRole: ClassificadoAvaliacao['autorPerfil'] = isAnunciantePortal
    ? 'anunciante'
    : activeRole;

  const effectiveReviewerName =
    userProfile.nome?.trim() ||
    (isAnunciantePortal ? 'Anunciante' : REVIEW_ROLE_LABELS[activeRole]);

  const existingUserReview = useMemo(() => {
    if (!detailItem?.avaliacoes) return undefined;
    return detailItem.avaliacoes.find((av) => av.autorId === effectiveReviewerId);
  }, [detailItem, effectiveReviewerId]);

  useEffect(() => {
    if (!detailItemId) {
      setReviewStars(0);
      setHoverStars(0);
      setReviewComment('');
      setReviewNotice(null);
      setReviewError(null);
      return;
    }
    if (existingUserReview) {
      setReviewStars(existingUserReview.estrelas);
      setReviewComment(existingUserReview.comentario || '');
    } else {
      setReviewStars(0);
      setReviewComment('');
    }
    setHoverStars(0);
    setReviewError(null);
  }, [detailItemId, existingUserReview?.id, existingUserReview?.estrelas, existingUserReview?.comentario]);

  const handleOpenDetail = (item: ClassificadoItem, scrollToReviews = false) => {
    setDetailItemId(item.id);
    setDetailPhotoIdx(0);
    setReviewNotice(null);
    setReviewError(null);
    if (scrollToReviews) {
      window.setTimeout(() => {
        document
          .getElementById('sec-classif-avaliacoes')
          ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 120);
    }
  };

  const handleSubmitReview = (e: React.FormEvent) => {
    e.preventDefault();
    if (!detailItem || !onSaveAvaliacao) return;
    if (reviewStars < 1 || reviewStars > 5) {
      setReviewError('Selecione uma nota de 1 a 5 estrelas para enviar sua avaliação.');
      return;
    }
    setReviewError(null);
    const isUpdate = Boolean(existingUserReview);
    onSaveAvaliacao(detailItem.id, {
      autorId: effectiveReviewerId,
      autorNome: effectiveReviewerName,
      autorPerfil: effectiveReviewerRole,
      estrelas: reviewStars as 1 | 2 | 3 | 4 | 5,
      comentario: reviewComment,
    });
    setReviewNotice(
      isUpdate ? 'Sua avaliação foi atualizada!' : 'Avaliação publicada com sucesso!'
    );
    window.setTimeout(() => setReviewNotice(null), 3500);
  };
  const [deleteBusy, setDeleteBusy] = useState(false);

  // Independent Google Drive for Classificados (NOT tied to any ObraProject!)
  const driveUpload = useDrivePhotoUpload(project, {
    driveConfig: classificadosDriveConfig,
    descriptionLabel: `MaisObra · Classificados (${userProfile.nome || activeRole})`,
    missingConfigMessage:
      'Vincule seu próprio Google Drive na seção "Meu Google Drive dos Classificados" acima antes de enviar fotos do anúncio.',
  });

  const defaultAdvertiserName =
    userProfile.nome ||
    (activeRole === 'visitante' ? project.visitanteEmpresa?.responsavel || project.visitanteEmpresa?.razaoSocial : '') ||
    '';
  const defaultAdvertiserEmpresa =
    activeRole === 'visitante' ? project.visitanteEmpresa?.razaoSocial || '' : '';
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
    estado: '',
    regiao: '',
    bairro: '',
    endereco: '',
    latitude: undefined,
    longitude: undefined,
    quartos: '',
    banheiros: '',
    vagas: '',
    percentualObra: cat === 'casa_construcao' ? '45' : '',
    situacaoDocumental:
      cat === 'servico' || cat === 'compra_contrato' ? '' : 'Escritura / Matrícula regularizada',
    servicoEspecialidade:
      activeRole === 'visitante' ? project.visitanteEmpresa?.especialidade || '' : '',
    portfolioUrl: '',
    aceitaPermuta: false,
    propostaPermuta: '',
    aceitaFinanciamento: false,
    fotosUrls: [],
    videosUrls: [],
    anuncianteNome: defaultAdvertiserName,
    anuncianteEmpresa: defaultAdvertiserEmpresa,
    anuncianteTelefone: defaultAdvertiserPhone,
    anuncianteEmail: defaultAdvertiserEmail,
    status: 'disponivel',
    destaque: false,
    emAlta: false,
  });

  const [form, setForm] = useState<ClassificadoFormState>(() => createEmptyForm('terreno'));

  useEffect(() => {
    if (initialSearchTerm !== undefined && initialSearchTerm !== '') {
      setSearchTerm(initialSearchTerm);
    }
  }, [initialSearchTerm]);

  useEffect(() => {
    if (!navSignal) return;
    if (navSignal.type === 'view') {
      const val = navSignal.value;
      if (
        val === 'todos' ||
        val === 'destaques' ||
        val === 'em_alta' ||
        val === 'terreno' ||
        val === 'casa_reforma' ||
        val === 'casa_construcao' ||
        val === 'servico' ||
        val === 'compra_contrato'
      ) {
        setCategoriaFilter(val);
      }
    }
  }, [navSignal]);

  const handleSelectCategoria = (
    cat: 'todos' | 'destaques' | 'em_alta' | ClassificadoCategoria
  ) => {
    setCategoriaFilter(cat);
    onTopicSync?.(`view:${cat}`);
  };

  const canManageItem = (item: ClassificadoItem) => {
    if (!isAnunciantePortal || !canPublish) return false;
    return Boolean(activeAdvertiserKey && item.anuncianteId === activeAdvertiserKey);
  };

  const requestUserLocation = (onSuccess?: (coords: { lat: number; lng: number }) => void) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGeoNotice('Geolocalização não disponível neste navegador. Use os filtros de Cidade e Região.');
      return;
    }
    setGeoBusy(true);
    setGeoNotice(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords = {
          lat: Math.round(pos.coords.latitude * 100000) / 100000,
          lng: Math.round(pos.coords.longitude * 100000) / 100000,
        };
        setUserCoords(coords);
        setGeoBusy(false);
        setGeoNotice(null);
        onSuccess?.(coords);
      },
      () => {
        setGeoBusy(false);
        setGeoNotice('Permissão de localização negada. Filtre por Cidade ou Região manualmente.');
      },
      { enableHighAccuracy: false, timeout: 8000 }
    );
  };

  const handleSortChange = (
    nextSort:
      | 'recentes'
      | 'melhor_avaliado'
      | 'proximos'
      | 'menor_preco'
      | 'maior_preco'
      | 'maior_area'
  ) => {
    setSortBy(nextSort);
    if (nextSort === 'proximos' && !userCoords) {
      requestUserLocation();
    }
  };

  const handleSubscribeVisitantePremium = async (
    tier: ClassificadosPlanTier = 'basico'
  ) => {
    const planRule = CLASSIFICADOS_PLAN_CONFIGS[tier];
    setCheckoutBusy(true);
    setCheckoutNotice(null);
    try {
      const resp = await fetch('/api/billing/create-checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          planTier: planRule.checkoutId,
          workspaceId: activeAdvertiserKey || project.id,
          customerEmail: userProfile.email || project.visitanteEmpresa?.email || '',
        }),
      });
      const data = (await resp.json()) as {
        ok?: boolean;
        checkoutUrl?: string | null;
        mode?: string;
        message?: string;
      };
      if (data?.checkoutUrl) {
        try {
          const parsedUrl = new URL(data.checkoutUrl);
          if (parsedUrl.protocol === 'https:' || parsedUrl.protocol === 'http:') {
            window.location.href = parsedUrl.toString();
            return;
          }
        } catch {
          // Invalid checkout URL; fall through to safe notice
        }
      }
      // Gateway keys pending: activate cleanly for testing/local usage
      onActivateVisitantePremium?.('manual', tier);
      setCheckoutNotice(
        `${planRule.name} (${planRule.priceFormatted}/mês) ativado para esta sessão! Agora você já pode vincular seu Google Drive e publicar.`
      );
    } catch {
      onActivateVisitantePremium?.('manual', tier);
      setCheckoutNotice(
        `${planRule.name} (${planRule.priceFormatted}/mês) ativado localmente. Configure as chaves de pagamento no servidor para cobrança real.`
      );
    } finally {
      setCheckoutBusy(false);
    }
  };

  const availableCities = useMemo(() => {
    const set = new Set<string>();
    classificados.forEach((c) => {
      if (c.cidade?.trim()) set.add(c.cidade.trim());
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [classificados]);

  const destaquesItems = useMemo(
    () =>
      classificados
        .filter(isDestaqueAd)
        .sort((a, b) => (b.criadoEm || '').localeCompare(a.criadoEm || '')),
    [classificados]
  );

  const emAltaRanking = useMemo(
    () => getEmAltaTopAdvertisers(classificados, 5),
    [classificados]
  );

  const emAltaRankByItemId = useMemo(() => {
    const map = new Map<string, { rank: number; positiveVotes: number; avg: number }>();
    for (const entry of emAltaRanking) {
      map.set(entry.bestItem.id, {
        rank: entry.rank,
        positiveVotes: entry.positiveVotes,
        avg: entry.avg,
      });
    }
    return map;
  }, [emAltaRanking]);

  const emAltaItems = useMemo(
    () => emAltaRanking.map((entry) => entry.bestItem),
    [emAltaRanking]
  );

  const activePlanRule = useMemo(
    () =>
      CLASSIFICADOS_PLAN_CONFIGS[
        visitantePremium?.planTier === 'destaque' ? 'destaque' : 'basico'
      ],
    [visitantePremium?.planTier]
  );

  const myAdsCount = useMemo(() => {
    if (!isAnunciantePortal || !activeAdvertiserKey) return 0;
    return classificados.filter(
      (c) => c.anunciantePerfil === 'anunciante' && c.anuncianteId === activeAdvertiserKey
    ).length;
  }, [activeAdvertiserKey, classificados, isAnunciantePortal]);

  const myOtherDestaquesCount = useMemo(() => {
    if (!isAnunciantePortal || !activeAdvertiserKey) return 0;
    return classificados.filter(
      (c) =>
        c.id !== editingItem?.id &&
        c.anunciantePerfil === 'anunciante' &&
        c.anuncianteId === activeAdvertiserKey &&
        Boolean(c.destaque)
    ).length;
  }, [activeAdvertiserKey, classificados, editingItem?.id, isAnunciantePortal]);

  const canSelectDestaque =
    !PAYMENT_ENFORCEMENT_ENABLED ||
    (activePlanRule.maxDestaques > 0 && myOtherDestaquesCount < activePlanRule.maxDestaques);

  const canCreateMoreAds =
    !PAYMENT_ENFORCEMENT_ENABLED ||
    myAdsCount < activePlanRule.maxAnuncios + activePlanRule.maxDestaques;

  const stats = useMemo(() => {
    const ativos = classificados.filter((c) => c.status === 'disponivel').length;
    const terrenos = classificados.filter((c) => c.categoria === 'terreno').length;
    const reformas = classificados.filter((c) => c.categoria === 'casa_reforma').length;
    const construcoes = classificados.filter((c) => c.categoria === 'casa_construcao').length;
    const servicos = classificados.filter((c) => c.categoria === 'servico').length;
    const compraContrato = classificados.filter((c) => c.categoria === 'compra_contrato').length;
    return {
      ativos,
      terrenos,
      reformas,
      construcoes,
      servicos,
      compraContrato,
      destaques: destaquesItems.length,
      emAlta: emAltaItems.length,
    };
  }, [classificados, destaquesItems.length, emAltaItems.length]);

  const distanceById = useMemo(() => {
    const map = new Map<string, number>();
    if (!userCoords) return map;
    classificados.forEach((item) => {
      if (typeof item.latitude === 'number' && typeof item.longitude === 'number') {
        map.set(item.id, haversineKm(userCoords.lat, userCoords.lng, item.latitude, item.longitude));
      }
    });
    return map;
  }, [classificados, userCoords]);

  const filteredItems = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const list = classificados.filter((item) => {
      if (categoriaFilter === 'destaques') {
        if (!isDestaqueAd(item)) return false;
      } else if (categoriaFilter === 'em_alta') {
        if (!emAltaRankByItemId.has(item.id)) return false;
      } else if (categoriaFilter !== 'todos' && item.categoria !== categoriaFilter) {
        return false;
      }
      if (statusFilter !== 'todos' && item.status !== statusFilter) return false;
      if (regiaoFilter !== 'todas') {
        const effReg = item.regiao || inferRegiaoFromUF(item.estado);
        if (effReg !== regiaoFilter) return false;
      }
      if (
        cidadeFilter !== 'todas' &&
        item.cidade.trim().toLowerCase() !== cidadeFilter.toLowerCase()
      ) {
        return false;
      }
      if (q) {
        const hay = [
          item.titulo,
          item.descricao,
          item.cidade,
          item.estado || '',
          item.regiao || '',
          item.bairro,
          item.endereco || '',
          item.servicoEspecialidade || '',
          item.propostaPermuta || '',
          item.anuncianteNome,
          item.anuncianteEmpresa || '',
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'melhor_avaliado') {
        const sa = getAvaliacoesStats(a.avaliacoes);
        const sb = getAvaliacoesStats(b.avaliacoes);
        if (sb.avg !== sa.avg) return sb.avg - sa.avg;
        if (sb.count !== sa.count) return sb.count - sa.count;
        return (b.criadoEm || '').localeCompare(a.criadoEm || '');
      }
      if (sortBy === 'proximos') {
        const da = distanceById.get(a.id);
        const db = distanceById.get(b.id);
        if (typeof da === 'number' && typeof db === 'number') return da - db;
        if (typeof da === 'number') return -1;
        if (typeof db === 'number') return 1;
        return (b.criadoEm || '').localeCompare(a.criadoEm || '');
      }
      if (sortBy === 'menor_preco') return (a.preco || 0) - (b.preco || 0);
      if (sortBy === 'maior_preco') return (b.preco || 0) - (a.preco || 0);
      if (sortBy === 'maior_area') return (b.areaTerrenoM2 || 0) - (a.areaTerrenoM2 || 0);
      if (categoriaFilter === 'em_alta' && sortBy === 'recentes') {
        const ra = emAltaRankByItemId.get(a.id)?.rank ?? 99;
        const rb = emAltaRankByItemId.get(b.id)?.rank ?? 99;
        if (ra !== rb) return ra - rb;
      }
      return (b.criadoEm || '').localeCompare(a.criadoEm || '');
    });
  }, [
    classificados,
    categoriaFilter,
    statusFilter,
    regiaoFilter,
    cidadeFilter,
    searchTerm,
    sortBy,
    distanceById,
    emAltaRankByItemId,
  ]);

  const openCreateModal = (initialCat?: ClassificadoCategoria) => {
    if (!isAnunciantePortal || !canPublish || !canCreateMoreAds) return;
    const fallbackCat =
      initialCat ??
      (categoriaFilter !== 'todos' &&
      categoriaFilter !== 'destaques' &&
      categoriaFilter !== 'em_alta'
        ? categoriaFilter
        : 'terreno');
    setEditingItem(null);
    setForm(createEmptyForm(fallbackCat));
    setVideoUrlInput('');
    setVideoError(null);
    setFormOpen(true);
  };

  const openEditModal = (item: ClassificadoItem) => {
    if (!isAnunciantePortal || !canPublish) return;
    setEditingItem(item);
    setForm({
      categoria: item.categoria,
      titulo: item.titulo,
      descricao: item.descricao,
      preco: item.preco > 0 ? String(item.preco) : '',
      areaTerrenoM2: item.areaTerrenoM2 > 0 ? String(item.areaTerrenoM2) : '',
      areaConstruidaM2: item.areaConstruidaM2 ? String(item.areaConstruidaM2) : '',
      cidade: item.cidade,
      estado: item.estado || '',
      regiao: item.regiao || inferRegiaoFromUF(item.estado) || '',
      bairro: item.bairro,
      endereco: item.endereco || '',
      latitude: item.latitude,
      longitude: item.longitude,
      quartos: item.quartos ? String(item.quartos) : '',
      banheiros: item.banheiros ? String(item.banheiros) : '',
      vagas: item.vagas ? String(item.vagas) : '',
      percentualObra:
        typeof item.percentualObra === 'number' ? String(item.percentualObra) : '',
      situacaoDocumental: item.situacaoDocumental || '',
      servicoEspecialidade: item.servicoEspecialidade || '',
      portfolioUrl: item.portfolioUrl || '',
      aceitaPermuta: Boolean(item.aceitaPermuta),
      propostaPermuta: item.propostaPermuta || '',
      aceitaFinanciamento: Boolean(item.aceitaFinanciamento),
      fotosUrls: item.fotosUrls || [],
      videosUrls: item.videosUrls || [],
      anuncianteNome: item.anuncianteNome,
      anuncianteEmpresa: item.anuncianteEmpresa || '',
      anuncianteTelefone: item.anuncianteTelefone,
      anuncianteEmail: item.anuncianteEmail || '',
      status: item.status,
      destaque: Boolean(item.destaque),
      emAlta: Boolean(item.emAlta),
    });
    setVideoUrlInput('');
    setVideoError(null);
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

  const handleVideoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (files.length === 0) return;
    setVideoError(null);
    const remainingSlots = Math.max(0, 4 - form.videosUrls.length);
    if (remainingSlots === 0) return;

    const selected = files.slice(0, remainingSlots);
    await driveUpload.uploadFiles(selected, (results) => {
      setForm((prev) => ({
        ...prev,
        videosUrls: [...prev.videosUrls, ...results.map((r) => r.refUrl)].slice(0, 4),
      }));
    });
  };

  const handleAddVideoLink = () => {
    const raw = videoUrlInput.trim();
    if (!raw) return;
    if (form.videosUrls.length >= 4) {
      setVideoError('Limite máximo de 4 vídeos por anúncio.');
      return;
    }
    const parsed = parseVideoSource(raw);
    if (!parsed) {
      setVideoError('Informe um link válido (YouTube, Vimeo, Google Drive ou URL direta de vídeo https://).');
      return;
    }
    setVideoError(null);
    setForm((prev) => ({
      ...prev,
      videosUrls: prev.videosUrls.includes(raw) ? prev.videosUrls : [...prev.videosUrls, raw].slice(0, 4),
    }));
    setVideoUrlInput('');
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

  const handleRequestRemoveFormVideo = (idx: number, url: string) => {
    if (isDrivePhotoRef(url)) {
      setDeleteTarget({ kind: 'draftVideo', index: idx, url });
      return;
    }
    setForm((f) => ({
      ...f,
      videosUrls: f.videosUrls.filter((_, i) => i !== idx),
    }));
  };

  const handleRequestDeleteListing = (item: ClassificadoItem) => {
    const hasDriveMedia =
      Boolean(item.fotosUrls?.some((u) => isDrivePhotoRef(u))) ||
      Boolean(item.videosUrls?.some((u) => isDrivePhotoRef(u)));
    if (hasDriveMedia) {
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
        deleteTarget.kind === 'draftPhoto' || deleteTarget.kind === 'draftVideo'
          ? [deleteTarget.url]
          : [...(deleteTarget.item.fotosUrls || []), ...(deleteTarget.item.videosUrls || [])];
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
      } else if (deleteTarget.kind === 'draftVideo') {
        setForm((f) => ({
          ...f,
          videosUrls: f.videosUrls.filter((_, i) => i !== deleteTarget.index),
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
    if (!isAnunciantePortal || !canPublish) return;
    const parseNum = (v: string) => {
      const n = Number(v.replace(',', '.'));
      return Number.isFinite(n) && n >= 0 ? n : 0;
    };
    const parseOptionalInt = (v: string) => {
      const n = parseInt(v, 10);
      return Number.isFinite(n) && n > 0 ? n : undefined;
    };

    const isServico = form.categoria === 'servico';
    const isCompraContrato = form.categoria === 'compra_contrato';
    const isNonProperty = isServico || isCompraContrato;
    const effectiveEstado = form.estado.trim().toUpperCase() || undefined;
    const effectiveRegiao =
      (form.regiao || inferRegiaoFromUF(effectiveEstado)) || undefined;

    const payload: Omit<ClassificadoItem, 'id' | 'criadoEm'> = {
      categoria: form.categoria,
      titulo: form.titulo.trim(),
      descricao: form.descricao.trim(),
      preco: parseNum(form.preco),
      areaTerrenoM2: isNonProperty ? 0 : parseNum(form.areaTerrenoM2),
      areaConstruidaM2:
        !isNonProperty && form.categoria !== 'terreno' && parseNum(form.areaConstruidaM2) > 0
          ? parseNum(form.areaConstruidaM2)
          : undefined,
      cidade: form.cidade.trim(),
      estado: effectiveEstado,
      regiao: effectiveRegiao,
      bairro: form.bairro.trim(),
      endereco: form.endereco.trim() || undefined,
      latitude: form.latitude,
      longitude: form.longitude,
      quartos: !isNonProperty && form.categoria !== 'terreno' ? parseOptionalInt(form.quartos) : undefined,
      banheiros: !isNonProperty && form.categoria !== 'terreno' ? parseOptionalInt(form.banheiros) : undefined,
      vagas: !isNonProperty && form.categoria !== 'terreno' ? parseOptionalInt(form.vagas) : undefined,
      percentualObra:
        form.categoria === 'casa_construcao' && form.percentualObra !== ''
          ? Math.min(100, Math.max(0, Math.round(parseNum(form.percentualObra))))
          : undefined,
      situacaoDocumental: !isNonProperty ? form.situacaoDocumental.trim() || undefined : undefined,
      servicoEspecialidade: isNonProperty ? form.servicoEspecialidade.trim() || undefined : undefined,
      portfolioUrl: form.portfolioUrl.trim() || undefined,
      aceitaPermuta: isServico ? false : form.aceitaPermuta,
      propostaPermuta:
        !isServico && form.aceitaPermuta ? form.propostaPermuta.trim() || undefined : undefined,
      aceitaFinanciamento: isNonProperty ? false : form.aceitaFinanciamento,
      fotosUrls: form.fotosUrls,
      videosUrls: form.videosUrls,
      anuncianteNome: form.anuncianteNome.trim() || 'Anunciante',
      anuncianteEmpresa: form.anuncianteEmpresa.trim() || undefined,
      anuncianteTelefone: form.anuncianteTelefone.trim(),
      anuncianteEmail: form.anuncianteEmail.trim() || undefined,
      anunciantePerfil: editingItem ? editingItem.anunciantePerfil : 'anunciante',
      anuncianteId: editingItem ? editingItem.anuncianteId : activeAdvertiserKey,
      googleDriveFolderUrl: editingItem
        ? editingItem.googleDriveFolderUrl || classificadosDriveConfig?.folderUrl
        : classificadosDriveConfig?.folderUrl,
      obraOrigemId: editingItem ? editingItem.obraOrigemId : project.id,
      obraOrigemNome: editingItem ? editingItem.obraOrigemNome : project.nome,
      status: form.status,
      destaque: isAnunciantePortal && canSelectDestaque ? Boolean(form.destaque) : false,
      emAlta: false,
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
            Vitrine Global · Imóveis, Terrenos &amp; Serviços
          </p>
          <h1 className="font-display text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
            Classificados de Obras, Terrenos &amp; Serviços
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-slate-600 max-w-2xl">
            {isAnunciantePortal
              ? 'Portal independente do acesso de Visitante da obra. Publique terrenos, reformas, construções ou serviços usando seu próprio Google Drive — seus anúncios ficam visíveis para todos os Gestores e Portais de Clientes.'
              : 'Vitrine compartilhada entre todos os Gestores, Portais de Clientes e o Portal do Anunciante (independente do Portal do Visitante da obra). Apenas assinantes dos Classificados podem publicar, editar ou excluir anúncios.'}
          </p>
        </div>

        {isAnunciantePortal && canPublish && canCreateMoreAds ? (
          <button
            type="button"
            onClick={() => openCreateModal()}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-800 shadow-xs whitespace-nowrap shrink-0 transition-colors"
          >
            <Plus className="h-4 w-4" />
            Publicar Anúncio
          </button>
        ) : isAnunciantePortal && PAYMENT_ENFORCEMENT_ENABLED && !canPublish ? (
          <button
            type="button"
            onClick={() => handleSubscribeVisitantePremium('basico')}
            disabled={checkoutBusy}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-violet-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-violet-800 shadow-xs whitespace-nowrap shrink-0 transition-colors disabled:opacity-60"
          >
            {checkoutBusy ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Sparkles className="h-4 w-4" />
            )}
            Planos a partir de {CLASSIFICADOS_PLAN_CONFIGS.basico.priceFormatted}/mês
          </button>
        ) : null}
      </div>

      {/* Banners 5, 6, 7 e 8 — Exclusivos dos Classificados (7 e 8 abaixo de 5 e 6) */}
      {(canEditBanners ||
        bannerAd5?.ativo !== false ||
        bannerAd6?.ativo !== false ||
        bannerAd7?.ativo !== false ||
        bannerAd8?.ativo !== false) && (
        <section
          aria-label="Banners 5, 6, 7 e 8 dos Classificados"
          className="maisobra-rail border-b-accent no-print overflow-hidden rounded-2xl border border-slate-800 p-3 sm:p-4 shadow-sm"
        >
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            <PropagandaSlot
              variant="horizontal"
              project={project}
              slotLabel="Banner 5"
              ad={bannerAd5}
              canEdit={canEditBanners}
              onSave={onSaveBannerAd5}
            />
            <PropagandaSlot
              variant="horizontal"
              project={project}
              slotLabel="Banner 6"
              ad={bannerAd6}
              canEdit={canEditBanners}
              onSave={onSaveBannerAd6}
            />
            <PropagandaSlot
              variant="horizontal"
              project={project}
              slotLabel="Banner 7"
              ad={bannerAd7}
              canEdit={canEditBanners}
              onSave={onSaveBannerAd7}
            />
            <PropagandaSlot
              variant="horizontal"
              project={project}
              slotLabel="Banner 8"
              ad={bannerAd8}
              canEdit={canEditBanners}
              onSave={onSaveBannerAd8}
            />
          </div>
        </section>
      )}

      {/* View-only notice for Gestor, Cliente and Construtor (publishing is exclusive to Classificados subscribers) */}
      {!isAnunciantePortal && (
        <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 flex items-start gap-2.5 text-xs text-slate-700">
          <Eye className="h-4 w-4 text-slate-500 shrink-0 mt-0.5" />
          <span>
            <strong className="text-slate-900">Modo visualização:</strong> os Classificados são um portal independente do Portal do Visitante da obra e são compartilhados entre todos os Gestores, Portais de Clientes e Anunciantes. Somente assinantes dos Classificados (via <strong className="text-slate-900">Portal do Anunciante</strong>) podem publicar, editar ou excluir anúncios.
          </span>
        </div>
      )}

      {/* Temporary unrestricted access notice for Portal do Anunciante */}
      {isAnunciantePortal && !PAYMENT_ENFORCEMENT_ENABLED && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2.5 text-xs text-emerald-950">
            <Sparkles className="h-4 w-4 text-emerald-700 mt-0.5 shrink-0" />
            <div>
              <span className="font-bold">Cobrança ainda desativada:</span> você pode vincular seu Google Drive e publicar gratuitamente por enquanto. Regras salvas para ativação futura: <strong>Comum {CLASSIFICADOS_PLAN_CONFIGS.basico.priceFormatted}/mês</strong> (2 anúncios sem Destaque) e <strong>Pacote Destaque {CLASSIFICADOS_PLAN_CONFIGS.destaque.priceFormatted}/mês</strong> (3 anúncios + 1 anúncio Destaque).
            </div>
          </div>
          <button
            type="button"
            onClick={() => openCreateModal()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 whitespace-nowrap shrink-0 self-start sm:self-auto"
          >
            <Plus className="h-3.5 w-3.5" />
            Publicar Anúncio
          </button>
        </div>
      )}

      {/* Paid Plan Cards strictly inside the separate Portal do Anunciante (shown when billing is enabled) */}
      {PAYMENT_ENFORCEMENT_ENABLED && isAnunciantePortal && !isVisitantePremiumActive && (
        <section className="rounded-xl border border-violet-200 bg-violet-50/60 p-4 sm:p-5 space-y-4">
          <div className="space-y-0.5">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-bold text-slate-900">
                Escolha seu plano de Anunciante dos Classificados
              </h2>
              <span className="rounded-md border border-violet-200 bg-white px-2 py-0.5 text-[10px] font-bold uppercase text-violet-700">
                Portal do Anunciante
              </span>
            </div>
            <p className="text-xs text-slate-600">
              O ranking <strong>Em Alta</strong> é automático e gratuito para os 5 anunciantes com maior votação positiva em estrelas.
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {(['basico', 'destaque'] as const).map((tierKey) => {
              const plan = CLASSIFICADOS_PLAN_CONFIGS[tierKey];
              const isDestaqueTier = tierKey === 'destaque';
              return (
                <div
                  key={tierKey}
                  className={`flex flex-col justify-between gap-4 rounded-xl border p-4 bg-white ${
                    isDestaqueTier ? 'border-amber-300 shadow-xs' : 'border-slate-200'
                  }`}
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                        {isDestaqueTier && <Award className="h-4 w-4 text-amber-600" />}
                        {plan.name}
                      </h3>
                      <span className="font-mono text-base font-extrabold text-slate-900 tabular-nums">
                        {plan.priceFormatted}
                        <span className="text-[11px] font-normal text-slate-500">/mês</span>
                      </span>
                    </div>
                    <p className="text-xs text-slate-600">{plan.description}</p>
                    <ul className="space-y-1 text-[11px] text-slate-700 pt-1">
                      {plan.highlights.map((h) => (
                        <li key={h} className="inline-flex items-center gap-1.5 w-full">
                          <Check
                            className={`h-3 w-3 shrink-0 ${
                              isDestaqueTier ? 'text-amber-600' : 'text-violet-700'
                            }`}
                          />
                          <span>{h}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleSubscribeVisitantePremium(tierKey)}
                    disabled={checkoutBusy}
                    className={`inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold text-white whitespace-nowrap disabled:opacity-60 ${
                      isDestaqueTier
                        ? 'bg-amber-600 hover:bg-amber-700'
                        : 'bg-violet-700 hover:bg-violet-800'
                    }`}
                  >
                    {checkoutBusy ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : isDestaqueTier ? (
                      <Award className="h-4 w-4" />
                    ) : (
                      <Sparkles className="h-4 w-4" />
                    )}
                    Assinar {plan.shortName} · {plan.priceFormatted}/mês
                  </button>
                </div>
              );
            })}
          </div>
          {checkoutNotice && (
            <div className="rounded-lg border border-violet-200 bg-white px-3 py-2 text-xs font-medium text-violet-900">
              {checkoutNotice}
            </div>
          )}
        </section>
      )}

      {PAYMENT_ENFORCEMENT_ENABLED && isAnunciantePortal && isVisitantePremiumActive && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2.5 text-xs text-emerald-950">
            <UserCheck className="h-4 w-4 text-emerald-700 mt-0.5 shrink-0" />
            <div>
              <span className="font-bold">
                {activePlanRule.name} ({activePlanRule.priceFormatted}/mês) ativo:
              </span>{' '}
              {activePlanRule.maxDestaques > 0
                ? 'até 3 anúncios comuns + 1 anúncio na vitrine Destaques.'
                : 'até 2 anúncios nos Classificados (sem Destaque).'}
              {visitantePremium?.currentPeriodEnd && (
                <span className="ml-1 text-emerald-800">
                  (Renovação até {formatDateBR(visitantePremium.currentPeriodEnd)})
                </span>
              )}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0 self-start sm:self-auto">
            {activePlanRule.id === 'basico' && (
              <button
                type="button"
                onClick={() => handleSubscribeVisitantePremium('destaque')}
                disabled={checkoutBusy}
                className="inline-flex items-center gap-1 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700 whitespace-nowrap"
              >
                <Award className="h-3.5 w-3.5" />
                Upgrade Destaque ({CLASSIFICADOS_PLAN_CONFIGS.destaque.priceFormatted}/mês)
              </button>
            )}
            {onCancelVisitantePremium && (
              <button
                type="button"
                onClick={onCancelVisitantePremium}
                className="rounded-lg border border-emerald-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                Gerenciar / Cancelar
              </button>
            )}
            {canCreateMoreAds && (
              <button
                type="button"
                onClick={() => openCreateModal()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5" />
                Publicar Anúncio
              </button>
            )}
          </div>
        </div>
      )}

      {PAYMENT_ENFORCEMENT_ENABLED && checkoutNotice && isAnunciantePortal && isVisitantePremiumActive && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-900">
          {checkoutNotice}
        </div>
      )}

      {/* Independent Google Drive for Classificados (Anunciante Portal only) */}
      {isAnunciantePortal && (
        <ClassificadosDriveCard
          activeRole={activeRole}
          advertiserLabel={defaultAdvertiserName || 'Anunciante'}
          driveConfig={classificadosDriveConfig}
          canEdit={canPublish}
          onUpdateDriveConfig={onUpdateClassificadosDriveConfig || (() => {})}
        />
      )}

      {/* 6-Card KPI Strip */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 sm:gap-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Disponíveis
          </span>
          <p className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {stats.ativos}
          </p>
          <span className="text-[11px] text-slate-500">Total global: {classificados.length}</span>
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
            Reformas
          </span>
          <p className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {stats.reformas}
          </p>
          <span className="text-[11px] text-slate-500">Oportunidades de retrofit</span>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-blue-700">
            Construções
          </span>
          <p className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {stats.construcoes}
          </p>
          <span className="text-[11px] text-slate-500">Obras em andamento</span>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-violet-700">
            Serviços
          </span>
          <p className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {stats.servicos}
          </p>
          <span className="text-[11px] text-slate-500">Profissionais e portfólios</span>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-rose-700">
            Compra / Contrato
          </span>
          <p className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {stats.compraContrato}
          </p>
          <span className="text-[11px] text-slate-500">Demandas e contratações</span>
        </div>
      </div>

      {/* Category Tabs + Filters */}
      <div className="rounded-xl border border-slate-200 bg-white p-3 sm:p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'todos', label: 'Todos', count: classificados.length, accent: 'default' },
              { id: 'destaques', label: 'Destaques', count: stats.destaques, accent: 'amber' },
              { id: 'em_alta', label: 'Em Alta', count: stats.emAlta, accent: 'rose' },
              { id: 'terreno', label: 'Terrenos', count: stats.terrenos, accent: 'default' },
              { id: 'casa_reforma', label: 'Reformas', count: stats.reformas, accent: 'default' },
              { id: 'casa_construcao', label: 'Construções', count: stats.construcoes, accent: 'default' },
              { id: 'servico', label: 'Serviços', count: stats.servicos, accent: 'default' },
              { id: 'compra_contrato', label: 'Compra / Contrato', count: stats.compraContrato, accent: 'default' },
            ] as const
          ).map((tab) => {
            const active = categoriaFilter === tab.id;
            const activeClass =
              tab.accent === 'amber'
                ? 'bg-amber-600 text-white shadow-xs'
                : tab.accent === 'rose'
                  ? 'bg-rose-600 text-white shadow-xs'
                  : 'bg-blue-700 text-white shadow-xs';
            const idleClass =
              tab.accent === 'amber'
                ? 'bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100'
                : tab.accent === 'rose'
                  ? 'bg-rose-50 text-rose-800 border border-rose-200 hover:bg-rose-100'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200/80';
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleSelectCategoria(tab.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  active ? activeClass : idleClass
                }`}
              >
                {tab.id === 'destaques' && <Award className="h-3.5 w-3.5 shrink-0" />}
                {tab.id === 'em_alta' && <Flame className="h-3.5 w-3.5 shrink-0" />}
                <span>{tab.label}</span>
                <span
                  className={`font-mono text-[11px] tabular-nums ${
                    active ? 'text-white/85' : 'text-slate-500'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-12">
          <div className="relative sm:col-span-2 lg:col-span-4">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Buscar título, serviço, cidade, bairro ou anunciante..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50/70 pl-9 pr-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div className="lg:col-span-2">
            <select
              value={regiaoFilter}
              onChange={(e) => setRegiaoFilter(e.target.value as 'todas' | ClassificadoRegiao)}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none"
              aria-label="Filtrar por região"
            >
              <option value="todas">Todas regiões</option>
              {REGIOES.map((reg) => (
                <option key={reg} value={reg}>
                  {reg}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-2">
            <select
              value={cidadeFilter}
              onChange={(e) => setCidadeFilter(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none"
              aria-label="Filtrar por cidade"
            >
              <option value="todas">Todas cidades</option>
              {availableCities.map((city) => (
                <option key={city} value={city}>
                  {city}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-2">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'todos' | ClassificadoStatus)}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none"
              aria-label="Filtrar por status"
            >
              <option value="todos">Todos os status</option>
              <option value="disponivel">Disponíveis</option>
              <option value="reservado">Reservados</option>
              <option value="vendido">Vendidos / Encerrados</option>
              <option value="pausado">Pausados</option>
            </select>
          </div>

          <div className="lg:col-span-2">
            <select
              value={sortBy}
              onChange={(e) =>
                handleSortChange(
                  e.target.value as
                    | 'recentes'
                    | 'melhor_avaliado'
                    | 'proximos'
                    | 'menor_preco'
                    | 'maior_preco'
                    | 'maior_area'
                )
              }
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none"
              aria-label="Ordenar anúncios"
            >
              <option value="recentes">Mais recentes</option>
              <option value="melhor_avaliado">Melhor avaliados</option>
              <option value="proximos">Mais próximos</option>
              <option value="menor_preco">Menor preço</option>
              <option value="maior_preco">Maior preço</option>
              <option value="maior_area">Maior área</option>
            </select>
          </div>
        </div>

        {(geoBusy || geoNotice || (sortBy === 'proximos' && userCoords)) && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 text-[11px]">
            {geoBusy ? (
              <span className="inline-flex items-center gap-1.5 text-slate-600">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-700" />
                Obtendo sua localização para ordenar pelos anúncios mais próximos...
              </span>
            ) : geoNotice ? (
              <span className="text-amber-800">{geoNotice}</span>
            ) : userCoords ? (
              <span className="inline-flex items-center gap-1.5 text-emerald-700 font-medium">
                <Navigation className="h-3 w-3" />
                Ordenando pela distância a partir da sua localização atual.
              </span>
            ) : null}
            {sortBy === 'proximos' && !geoBusy && (
              <button
                type="button"
                onClick={() => requestUserLocation()}
                className="font-semibold text-blue-700 hover:text-blue-800 whitespace-nowrap"
              >
                Atualizar GPS
              </button>
            )}
          </div>
        )}
      </div>

      {/* Destaques & Em Alta Showcases (exclusivos de anunciantes dos catálogos) */}
      {categoriaFilter === 'todos' && (destaquesItems.length > 0 || emAltaItems.length > 0) && (
        <div className="space-y-4">
          {destaquesItems.length > 0 && (
            <section
              aria-label="Destaques dos Anunciantes"
              className="rounded-2xl border border-amber-200 bg-gradient-to-br from-amber-50/80 via-white to-white p-4 sm:p-5 space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-100 text-amber-700">
                    <Award className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="font-display text-sm sm:text-base font-bold text-slate-900 truncate">
                      Destaques dos Anunciantes
                    </h2>
                    <p className="text-[11px] text-slate-600 truncate">
                      Exclusivo para anúncios de assinantes dos catálogos
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleSelectCategoria('destaques')}
                  className="text-xs font-semibold text-amber-800 hover:text-amber-900 whitespace-nowrap shrink-0"
                >
                  Ver todos ({destaquesItems.length})
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {destaquesItems.slice(0, 3).map((item) => {
                  const mainPhoto = item.fotosUrls?.[0];
                  const rev = getAvaliacoesStats(item.avaliacoes);
                  return (
                    <button
                      key={`destaque-${item.id}`}
                      type="button"
                      onClick={() => handleOpenDetail(item)}
                      className="flex items-center gap-3 rounded-xl border border-amber-200/80 bg-white p-2.5 text-left transition-shadow hover:shadow-sm min-w-0"
                    >
                      <div className="h-16 w-20 shrink-0 overflow-hidden rounded-lg bg-slate-100">
                        {mainPhoto && !brokenImages[item.id] ? (
                          <DriveImage
                            src={mainPhoto}
                            alt={item.titulo}
                            onError={() =>
                              setBrokenImages((prev) => ({ ...prev, [item.id]: true }))
                            }
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center bg-slate-900 text-amber-400">
                            <Award className="h-5 w-5" />
                          </div>
                        )}
                      </div>
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide text-amber-700">
                          <Award className="h-3 w-3" />
                          Destaque
                        </span>
                        <p className="text-xs font-bold text-slate-900 truncate">{item.titulo}</p>
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-xs font-bold text-slate-800 tabular-nums">
                            {item.preco > 0 ? formatCurrency(item.preco) : 'Sob consulta'}
                          </span>
                          {rev.count > 0 && (
                            <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-amber-700">
                              <Star className="h-3 w-3 fill-amber-400 text-amber-500" />
                              {formatStarAvg(rev.avg)}
                            </span>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {emAltaRanking.length > 0 && (
            <section
              aria-label="Em Alta nos Classificados"
              className="rounded-2xl border border-rose-200 bg-gradient-to-br from-rose-50/80 via-white to-white p-4 sm:p-5 space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-rose-100 text-rose-700">
                    <Flame className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="font-display text-sm sm:text-base font-bold text-slate-900 truncate">
                      Em Alta · Top 5 Anunciantes
                    </h2>
                    <p className="text-[11px] text-slate-600 truncate">
                      Os 5 anunciantes com maior votação positiva em avaliações de estrelas (4★ e 5★)
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleSelectCategoria('em_alta')}
                  className="text-xs font-semibold text-rose-800 hover:text-rose-900 whitespace-nowrap shrink-0"
                >
                  Ver ranking ({emAltaRanking.length})
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {emAltaRanking.map((entry) => {
                  const item = entry.bestItem;
                  const mainPhoto = item.fotosUrls?.[0];
                  return (
                    <button
                      key={`emalta-${entry.advertiserKey}`}
                      type="button"
                      onClick={() => handleOpenDetail(item)}
                      className="flex items-center gap-3 rounded-xl border border-rose-200/80 bg-white p-2.5 text-left transition-shadow hover:shadow-sm min-w-0"
                    >
                      <div className="relative h-16 w-20 shrink-0 overflow-hidden rounded-lg bg-slate-100">
                        {mainPhoto && !brokenImages[item.id] ? (
                          <DriveImage
                            src={mainPhoto}
                            alt={item.titulo}
                            onError={() =>
                              setBrokenImages((prev) => ({ ...prev, [item.id]: true }))
                            }
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center bg-slate-900 text-rose-400">
                            <Flame className="h-5 w-5" />
                          </div>
                        )}
                        <span className="absolute left-1 top-1 rounded bg-rose-600 px-1.5 py-0.5 font-mono text-[10px] font-bold text-white">
                          #{entry.rank}
                        </span>
                      </div>
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide text-rose-700">
                          <Flame className="h-3 w-3" />
                          Em Alta · {entry.positiveVotes}{' '}
                          {entry.positiveVotes === 1 ? 'positiva' : 'positivas'}
                        </span>
                        <p className="text-xs font-bold text-slate-900 truncate">{item.titulo}</p>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] text-slate-600 truncate">
                            {entry.advertiserName}
                          </span>
                          <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-amber-700 shrink-0">
                            <Star className="h-3 w-3 fill-amber-400 text-amber-500" />
                            {formatStarAvg(entry.avg)}
                          </span>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          )}
        </div>
      )}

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
              {isAnunciantePortal && canPublish
                ? 'Publique terrenos, reformas, construções ou serviços com portfólio, fotos no seu Google Drive e contato direto via WhatsApp.'
                : 'Aguarde assinantes dos Classificados publicarem oportunidades nesta vitrine compartilhada.'}
            </p>
          </div>
          {isAnunciantePortal && canPublish && (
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
                Reforma
              </button>
              <button
                type="button"
                onClick={() => openCreateModal('casa_construcao')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
              >
                <Building2 className="h-3.5 w-3.5 text-blue-700" />
                Construção
              </button>
              <button
                type="button"
                onClick={() => openCreateModal('servico')}
                className="inline-flex items-center gap-1.5 rounded-lg bg-violet-700 px-3 py-2 text-xs font-semibold text-white hover:bg-violet-800"
              >
                <Briefcase className="h-3.5 w-3.5" />
                Anunciar Serviço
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
              item.categoria !== 'servico' &&
              item.categoria !== 'compra_contrato' &&
              item.preco > 0 &&
              item.areaTerrenoM2 > 0
                ? item.preco / item.areaTerrenoM2
                : 0;
            const editable = canManageItem(item);
            const distKm = distanceById.get(item.id);
            const effRegiao = item.regiao || inferRegiaoFromUF(item.estado);
            const safePortfolioUrl = sanitizePortfolioUrl(item.portfolioUrl);

            return (
              <article
                key={item.id}
                className="group flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white transition-shadow hover:shadow-md"
              >
                {/* Media Frame */}
                <button
                  type="button"
                  onClick={() => handleOpenDetail(item)}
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

                  {typeof distKm === 'number' && (
                    <span className="absolute left-2.5 top-2.5 inline-flex items-center gap-1 rounded-md bg-slate-950/80 px-2 py-0.5 font-mono text-[11px] font-semibold text-white">
                      <Navigation className="h-3 w-3 text-emerald-400" />
                      {distKm < 1 ? `${Math.round(distKm * 1000)} m` : `${distKm.toFixed(1)} km`}
                    </span>
                  )}

                  {(item.fotosUrls.length > 1 || (item.videosUrls?.length || 0) > 0) && (
                    <div className="absolute bottom-2.5 right-2.5 flex items-center gap-1.5">
                      {(item.videosUrls?.length || 0) > 0 && (
                        <span className="inline-flex items-center gap-1 rounded-md bg-violet-900/85 px-2 py-0.5 font-mono text-[11px] font-semibold text-white">
                          <Video className="h-3 w-3" />
                          {item.videosUrls?.length} vídeo{(item.videosUrls?.length || 0) > 1 ? 's' : ''}
                        </span>
                      )}
                      {item.fotosUrls.length > 1 && (
                        <span className="rounded-md bg-slate-950/75 px-2 py-0.5 font-mono text-[11px] font-semibold text-white">
                          1/{item.fotosUrls.length} fotos
                        </span>
                      )}
                    </div>
                  )}
                </button>

                {/* Card Body */}
                <div className="flex flex-1 flex-col justify-between p-4 space-y-3.5">
                  <div className="space-y-2">
                    {/* Single unboxed metadata kicker + status */}
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <span className={`inline-flex flex-wrap items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide ${catMeta.textClass}`}>
                        <span className={`h-1.5 w-1.5 rounded-full ${catMeta.dotClass}`} />
                        {catMeta.label}
                        {item.categoria === 'casa_construcao' &&
                          typeof item.percentualObra === 'number' && (
                            <span className="font-mono text-slate-500 font-semibold">
                              · {item.percentualObra}% obra
                            </span>
                          )}
                        {isDestaqueAd(item) && (
                          <span className="inline-flex items-center gap-0.5 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                            <Award className="h-2.5 w-2.5" />
                            Destaque
                          </span>
                        )}
                        {emAltaRankByItemId.has(item.id) && (
                          <span className="inline-flex items-center gap-0.5 rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-bold text-rose-800">
                            <Flame className="h-2.5 w-2.5" />
                            #{emAltaRankByItemId.get(item.id)?.rank} Em Alta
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
                      onClick={() => handleOpenDetail(item)}
                      className="block text-left"
                    >
                      <h3 className="font-display text-base font-bold text-slate-900 leading-snug line-clamp-2 hover:text-blue-700 transition-colors">
                        {item.titulo}
                      </h3>
                    </button>

                    <p className="inline-flex items-center gap-1 text-xs text-slate-500 max-w-full">
                      <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                      <span className="truncate">
                        {[
                          item.bairro,
                          item.cidade && item.estado
                            ? `${item.cidade}/${item.estado}`
                            : item.cidade || item.estado,
                          effRegiao,
                        ]
                          .filter(Boolean)
                          .join(' · ') || 'Localização sob consulta'}
                      </span>
                    </p>

                    {/* Price + Price/m2 */}
                    <div className="space-y-0.5 pt-1">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="font-mono text-xl font-bold text-slate-900 tabular-nums">
                          {item.categoria === 'compra_contrato'
                            ? item.preco > 0
                              ? formatCurrency(item.preco)
                              : item.aceitaPermuta
                                ? 'Permuta'
                                : 'A combinar'
                            : item.preco > 0
                              ? formatCurrency(item.preco)
                              : 'Sob consulta'}
                        </span>
                        {pricePerM2 > 0 && (
                          <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                            {formatCurrency(pricePerM2)}/m²
                          </span>
                        )}
                      </div>
                      {item.aceitaPermuta && (
                        <p className="text-[11px] font-medium text-rose-700 truncate">
                          {item.categoria === 'compra_contrato'
                            ? item.propostaPermuta
                              ? `Permuta: ${item.propostaPermuta}`
                              : 'Propõe / aceita permuta'
                            : item.propostaPermuta
                              ? `Aceita permuta: ${item.propostaPermuta}`
                              : 'Aceita permuta'}
                        </p>
                      )}
                    </div>

                    {/* Numeric Technical Specs / Service / Compra-Contrato Details */}
                    {item.categoria === 'servico' ? (
                      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-xs text-slate-600">
                        <span className="truncate font-medium text-violet-800">
                          {item.servicoEspecialidade || 'Serviço especializado para obras'}
                        </span>
                        {safePortfolioUrl && (
                          <a
                            href={safePortfolioUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-700 hover:underline whitespace-nowrap"
                          >
                            Portfólio
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        )}
                      </div>
                    ) : item.categoria === 'compra_contrato' ? (
                      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-xs text-slate-600">
                        <span className="truncate font-medium text-rose-800">
                          {item.servicoEspecialidade || 'Demanda de compra ou contratação'}
                        </span>
                        {safePortfolioUrl && (
                          <a
                            href={safePortfolioUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-700 hover:underline whitespace-nowrap"
                          >
                            Referência
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        )}
                      </div>
                    ) : (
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
                    )}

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

                    {/* Star Rating Summary Strip */}
                    {(() => {
                      const stats = getAvaliacoesStats(item.avaliacoes);
                      return (
                        <button
                          type="button"
                          onClick={() => handleOpenDetail(item, true)}
                          className="flex w-full items-center justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50/80 px-2.5 py-1.5 text-left text-[11px] hover:border-amber-200 hover:bg-amber-50/60 transition-colors"
                          title="Ver avaliações e comentar neste anúncio"
                        >
                          <span className="inline-flex items-center gap-1.5 min-w-0">
                            <span className="inline-flex items-center gap-0.5 shrink-0">
                              {[1, 2, 3, 4, 5].map((n) => (
                                <Star
                                  key={n}
                                  className={`h-3 w-3 ${
                                    stats.count > 0 && n <= Math.round(stats.avg)
                                      ? 'fill-amber-400 text-amber-400'
                                      : 'text-slate-300'
                                  }`}
                                />
                              ))}
                            </span>
                            {stats.count > 0 ? (
                              <span className="font-mono font-bold text-slate-800 tabular-nums">
                                {formatStarAvg(stats.avg)}
                              </span>
                            ) : (
                              <span className="font-medium text-slate-500">Sem avaliações</span>
                            )}
                          </span>
                          <span className="font-semibold text-blue-700 whitespace-nowrap shrink-0">
                            {stats.count > 0
                              ? `${stats.count} ${stats.count === 1 ? 'avaliação' : 'avaliações'}`
                              : 'Avaliar'}
                          </span>
                        </button>
                      );
                    })()}
                  </div>

                  {/* Footer Advertiser + Actions */}
                  <div className="border-t border-slate-100 pt-3 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-800 truncate">
                        {item.anuncianteEmpresa || item.anuncianteNome}
                      </p>
                      <p className="text-[11px] text-slate-500 truncate">
                        {item.anuncianteEmpresa ? `${item.anuncianteNome} · ` : ''}
                        {item.anunciantePerfil === 'anunciante' || item.anunciantePerfil === 'visitante'
                          ? 'Anunciante'
                          : 'Gestor'}{' '}
                        · {formatDateBR(item.criadoEm)}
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
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`text-[11px] font-bold uppercase tracking-wide ${
                      CATEGORIA_META[detailItem.categoria].textClass
                    }`}
                  >
                    {CATEGORIA_META[detailItem.categoria].label}
                  </span>
                  {isDestaqueAd(detailItem) && (
                    <span className="inline-flex items-center gap-1 rounded-md border border-amber-200 bg-amber-100 px-2 py-0.5 text-[10px] font-bold uppercase text-amber-800">
                      <Award className="h-3 w-3" />
                      Destaque
                    </span>
                  )}
                  {emAltaRankByItemId.has(detailItem.id) && (
                    <span className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-rose-100 px-2 py-0.5 text-[10px] font-bold uppercase text-rose-800">
                      <Flame className="h-3 w-3" />
                      #{emAltaRankByItemId.get(detailItem.id)?.rank} Em Alta
                    </span>
                  )}
                  {(() => {
                    const stats = getAvaliacoesStats(detailItem.avaliacoes);
                    return (
                      <button
                        type="button"
                        onClick={() =>
                          document
                            .getElementById('sec-classif-avaliacoes')
                            ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                        }
                        className="inline-flex items-center gap-1 rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-900 hover:bg-amber-100"
                      >
                        <Star className="h-3 w-3 fill-amber-400 text-amber-500" />
                        {stats.count > 0
                          ? `${formatStarAvg(stats.avg)} (${stats.count})`
                          : 'Avaliar'}
                      </button>
                    );
                  })()}
                </div>
                <h2 className="font-display text-lg font-bold text-slate-900 truncate">
                  {detailItem.titulo}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setDetailItemId(null)}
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

              {/* Videos Gallery (Independent Classificados Media) */}
              {detailItem.videosUrls && detailItem.videosUrls.length > 0 && (
                <div className="space-y-2.5">
                  <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-700">
                    <Video className="h-3.5 w-3.5 text-violet-700" />
                    Vídeos ({detailItem.videosUrls.length})
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {detailItem.videosUrls.map((vUrl, idx) => {
                      const parsed = parseVideoSource(vUrl);
                      if (!parsed) return null;
                      if (parsed.kind === 'embed') {
                        return (
                          <div
                            key={`${detailItem.id}-vid-${idx}`}
                            className="overflow-hidden rounded-xl border border-slate-200 bg-slate-950"
                          >
                            <div className="aspect-video w-full">
                              <iframe
                                src={parsed.embedUrl}
                                title={`Vídeo ${idx + 1} - ${detailItem.titulo}`}
                                className="h-full w-full"
                                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                                allowFullScreen
                              />
                            </div>
                          </div>
                        );
                      }
                      if (parsed.kind === 'direct') {
                        return (
                          <div
                            key={`${detailItem.id}-vid-${idx}`}
                            className="overflow-hidden rounded-xl border border-slate-200 bg-slate-950"
                          >
                            <video
                              src={parsed.srcUrl}
                              controls
                              playsInline
                              preload="metadata"
                              className="aspect-video w-full object-contain"
                            />
                          </div>
                        );
                      }
                      return (
                        <a
                          key={`${detailItem.id}-vid-${idx}`}
                          href={parsed.viewUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center justify-between gap-3 rounded-xl border border-violet-200 bg-violet-50/70 px-4 py-3 text-xs font-semibold text-violet-900 hover:bg-violet-100 transition-colors"
                        >
                          <span className="inline-flex items-center gap-2 min-w-0">
                            <PlayCircle className="h-5 w-5 shrink-0 text-violet-700" />
                            <span className="truncate">
                              {parsed.label} #{idx + 1}
                            </span>
                          </span>
                          <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                        </a>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Price & Specs */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                  <span className="text-[11px] font-medium text-slate-500 block">
                    {detailItem.categoria === 'compra_contrato'
                      ? 'Proposta de Valor'
                      : detailItem.categoria === 'servico'
                        ? 'Valor / Orçamento'
                        : 'Valor Pedido'}
                  </span>
                  <span className="font-mono text-base font-bold text-slate-900 tabular-nums">
                    {detailItem.categoria === 'compra_contrato'
                      ? detailItem.preco > 0
                        ? formatCurrency(detailItem.preco)
                        : detailItem.aceitaPermuta
                          ? 'Permuta'
                          : 'A combinar'
                      : detailItem.preco > 0
                        ? formatCurrency(detailItem.preco)
                        : 'Sob consulta'}
                  </span>
                </div>
                {detailItem.categoria === 'servico' || detailItem.categoria === 'compra_contrato' ? (
                  <>
                    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                      <span className="text-[11px] font-medium text-slate-500 block">
                        {detailItem.categoria === 'compra_contrato'
                          ? 'O que procura'
                          : 'Especialidade'}
                      </span>
                      <span
                        className={`text-sm font-bold ${
                          detailItem.categoria === 'compra_contrato'
                            ? 'text-rose-800'
                            : 'text-violet-800'
                        }`}
                      >
                        {detailItem.servicoEspecialidade ||
                          (detailItem.categoria === 'compra_contrato'
                            ? 'Compra ou contratação'
                            : 'Serviços de obra')}
                      </span>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                      <span className="text-[11px] font-medium text-slate-500 block">
                        {detailItem.categoria === 'compra_contrato'
                          ? 'Referência / Link'
                          : 'Portfólio / Link'}
                      </span>
                      {sanitizePortfolioUrl(detailItem.portfolioUrl) ? (
                        <a
                          href={sanitizePortfolioUrl(detailItem.portfolioUrl)!}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-bold text-blue-700 hover:underline break-all"
                        >
                          {detailItem.categoria === 'compra_contrato'
                            ? 'Abrir referência'
                            : 'Abrir portfólio'}
                          <ExternalLink className="h-3 w-3 shrink-0" />
                        </a>
                      ) : (
                        <span className="text-sm text-slate-400">—</span>
                      )}
                    </div>
                  </>
                ) : (
                  <>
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
                  </>
                )}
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
                    {[
                      detailItem.endereco,
                      detailItem.bairro,
                      detailItem.cidade && detailItem.estado
                        ? `${detailItem.cidade}/${detailItem.estado}`
                        : detailItem.cidade || detailItem.estado,
                      detailItem.regiao || inferRegiaoFromUF(detailItem.estado),
                    ]
                      .filter(Boolean)
                      .join(', ') || 'Endereço sob consulta'}
                  </span>
                  {typeof distanceById.get(detailItem.id) === 'number' && (
                    <span className="inline-flex items-center gap-1 font-mono text-emerald-700 font-semibold">
                      <Navigation className="h-3 w-3" />
                      {distanceById.get(detailItem.id)!.toFixed(1)} km de você
                    </span>
                  )}
                  {detailItem.situacaoDocumental && (
                    <span>· Doc: {detailItem.situacaoDocumental}</span>
                  )}
                  {detailItem.aceitaPermuta && (
                    <span className="font-medium text-rose-700">
                      · {detailItem.categoria === 'compra_contrato' ? 'Propõe / aceita permuta' : 'Aceita permuta'}
                      {detailItem.propostaPermuta ? `: ${detailItem.propostaPermuta}` : ''}
                    </span>
                  )}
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
                    {detailItem.categoria === 'servico'
                      ? 'Descrição dos Serviços & Portfólio'
                      : detailItem.categoria === 'compra_contrato'
                        ? 'Detalhes do que deseja comprar ou contratar'
                        : 'Descrição do Imóvel / Terreno'}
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
                    Anunciante (
                    {detailItem.anunciantePerfil === 'anunciante' || detailItem.anunciantePerfil === 'visitante'
                      ? 'Anunciante Classificados'
                      : 'Gestor'}
                    )
                  </span>
                  <p className="text-sm font-bold text-slate-900">
                    {detailItem.anuncianteEmpresa
                      ? `${detailItem.anuncianteEmpresa} — ${detailItem.anuncianteNome}`
                      : detailItem.anuncianteNome}
                  </p>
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

              {/* Ratings (1-5 Stars) & Comments Section */}
              {(() => {
                const reviews = [...(detailItem.avaliacoes || [])].sort((a, b) =>
                  (b.atualizadoEm || b.criadoEm || '').localeCompare(
                    a.atualizadoEm || a.criadoEm || ''
                  )
                );
                const stats = getAvaliacoesStats(reviews);
                const isOwnListing = canManageItem(detailItem);
                const activeStarPreview = hoverStars || reviewStars;

                return (
                  <section
                    id="sec-classif-avaliacoes"
                    className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 space-y-4 scroll-mt-4"
                  >
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-slate-100 pb-3">
                      <div>
                        <h3 className="font-display text-sm font-bold text-slate-900">
                          Avaliações e Comentários
                        </h3>
                        <p className="text-xs text-slate-500">
                          Opinião dos usuários que visualizaram ou contrataram este anúncio.
                        </p>
                      </div>
                      <span className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-900 self-start sm:self-auto">
                        <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-500" />
                        {stats.count > 0
                          ? `${formatStarAvg(stats.avg)} de 5 · ${stats.count} ${stats.count === 1 ? 'avaliação' : 'avaliações'}`
                          : 'Sem avaliações ainda'}
                      </span>
                    </div>

                    {/* Score Summary + Distribution Bars */}
                    <div className="grid grid-cols-1 sm:grid-cols-[160px_1fr] gap-4 rounded-xl border border-slate-100 bg-slate-50/70 p-4">
                      <div className="flex flex-col items-center justify-center text-center sm:border-r sm:border-slate-200 sm:pr-4">
                        <span className="font-mono text-3xl font-bold text-slate-900 tabular-nums leading-none">
                          {stats.count > 0 ? formatStarAvg(stats.avg) : '—'}
                        </span>
                        <div className="mt-1.5 flex items-center gap-0.5">
                          {[1, 2, 3, 4, 5].map((n) => (
                            <Star
                              key={n}
                              className={`h-4 w-4 ${
                                stats.count > 0 && n <= Math.round(stats.avg)
                                  ? 'fill-amber-400 text-amber-400'
                                  : 'text-slate-300'
                              }`}
                            />
                          ))}
                        </div>
                        <span className="mt-1 text-[11px] font-medium text-slate-500">
                          {stats.count} {stats.count === 1 ? 'opinião' : 'opiniões'}
                        </span>
                      </div>

                      <div className="space-y-1.5 justify-center flex flex-col">
                        {[5, 4, 3, 2, 1].map((star) => {
                          const qty = stats.countsByStar[star - 1];
                          const pct = stats.count > 0 ? Math.round((qty / stats.count) * 100) : 0;
                          return (
                            <div key={star} className="flex items-center gap-2 text-[11px]">
                              <span className="inline-flex w-8 items-center justify-end gap-0.5 font-mono font-semibold text-slate-700 shrink-0">
                                {star}
                                <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                              </span>
                              <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-200">
                                <div
                                  className="h-full rounded-full bg-amber-400 transition-all"
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                              <span className="w-8 font-mono text-slate-500 text-right tabular-nums shrink-0">
                                {qty}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* Interactive Rating & Comment Form */}
                    {isOwnListing ? (
                      <div className="rounded-lg border border-blue-100 bg-blue-50/60 px-3.5 py-2.5 text-xs text-blue-900">
                        Você é o anunciante responsável por este anúncio. Acompanhe aqui as notas e comentários enviados pelos usuários.
                      </div>
                    ) : onSaveAvaliacao ? (
                      <form
                        onSubmit={handleSubmitReview}
                        className="rounded-xl border border-slate-200 bg-slate-50/50 p-4 space-y-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-bold text-slate-800">
                            {existingUserReview
                              ? 'Atualizar sua avaliação'
                              : 'Avalie este anúncio'}
                          </span>
                          <span className="text-[11px] text-slate-500">
                            Avaliando como <strong className="text-slate-700">{effectiveReviewerName}</strong> ({REVIEW_ROLE_LABELS[effectiveReviewerRole]})
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-3">
                          <div
                            className="inline-flex items-center gap-1"
                            onMouseLeave={() => setHoverStars(0)}
                          >
                            {[1, 2, 3, 4, 5].map((star) => {
                              const filled = star <= activeStarPreview;
                              return (
                                <button
                                  key={star}
                                  type="button"
                                  onMouseEnter={() => setHoverStars(star)}
                                  onClick={() => {
                                    setReviewStars(star);
                                    setReviewError(null);
                                  }}
                                  className="rounded-md p-1 transition-transform hover:scale-110 focus:outline-none focus:ring-2 focus:ring-amber-400"
                                  aria-label={`Dar nota ${star} de 5 estrelas`}
                                >
                                  <Star
                                    className={`h-6 w-6 transition-colors ${
                                      filled
                                        ? 'fill-amber-400 text-amber-500'
                                        : 'text-slate-300 hover:text-amber-300'
                                    }`}
                                  />
                                </button>
                              );
                            })}
                          </div>
                          <span className="text-xs font-semibold text-amber-800">
                            {activeStarPreview >= 1 && activeStarPreview <= 5
                              ? STAR_LABELS[activeStarPreview as 1 | 2 | 3 | 4 | 5]
                              : 'Toque em uma estrela (1 a 5)'}
                          </span>
                        </div>

                        <div>
                          <label className="mb-1 block text-xs font-semibold text-slate-700">
                            Comentário sobre o anúncio
                          </label>
                          <textarea
                            rows={3}
                            maxLength={1000}
                            value={reviewComment}
                            onChange={(e) => setReviewComment(e.target.value)}
                            placeholder={
                              detailItem.categoria === 'servico'
                                ? 'Conte como foi a qualidade do serviço, prazo e atendimento...'
                                : 'Deixe sua opinião sobre este terreno, obra ou casa...'
                            }
                            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
                          />
                        </div>

                        {reviewError && (
                          <p className="text-xs font-medium text-red-700">{reviewError}</p>
                        )}
                        {reviewNotice && (
                          <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                            <Check className="h-3.5 w-3.5" />
                            {reviewNotice}
                          </p>
                        )}

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                          <span className="text-[11px] text-slate-400">
                            {reviewComment.length}/1000 caracteres
                          </span>
                          <div className="flex items-center gap-2">
                            {existingUserReview && onDeleteAvaliacao && (
                              <button
                                type="button"
                                onClick={() => {
                                  onDeleteAvaliacao(detailItem.id, existingUserReview.id);
                                  setReviewStars(0);
                                  setReviewComment('');
                                  setReviewNotice('Sua avaliação foi removida.');
                                  window.setTimeout(() => setReviewNotice(null), 3000);
                                }}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-50"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                Excluir minha avaliação
                              </button>
                            )}
                            <button
                              type="submit"
                              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800"
                            >
                              <Send className="h-3.5 w-3.5" />
                              {existingUserReview ? 'Atualizar Avaliação' : 'Publicar Avaliação'}
                            </button>
                          </div>
                        </div>
                      </form>
                    ) : null}

                    {/* Reviews List */}
                    <div className="space-y-3">
                      {reviews.length === 0 ? (
                        <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50/50 py-6 px-4 text-center text-xs text-slate-500">
                          Ainda não há avaliações para este anúncio. Seja o primeiro a avaliar com estrelas e deixar um comentário!
                        </div>
                      ) : (
                        reviews.map((av) => {
                          const canDeleteReview =
                            Boolean(onDeleteAvaliacao) && av.autorId === effectiveReviewerId;
                          return (
                            <article
                              key={av.id}
                              className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-2"
                            >
                              <div className="flex flex-wrap items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span className="text-xs font-bold text-slate-900">
                                      {av.autorNome}
                                    </span>
                                    <span className="rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                                      {REVIEW_ROLE_LABELS[av.autorPerfil] || 'Usuário'}
                                    </span>
                                    <span className="text-[11px] text-slate-400">
                                      {formatDateBR(av.atualizadoEm || av.criadoEm)}
                                    </span>
                                  </div>
                                  <div className="mt-1 flex items-center gap-0.5">
                                    {[1, 2, 3, 4, 5].map((n) => (
                                      <Star
                                        key={n}
                                        className={`h-3.5 w-3.5 ${
                                          n <= av.estrelas
                                            ? 'fill-amber-400 text-amber-400'
                                            : 'text-slate-300'
                                        }`}
                                      />
                                    ))}
                                    <span className="ml-1.5 text-[11px] font-semibold text-amber-800">
                                      {STAR_LABELS[av.estrelas]}
                                    </span>
                                  </div>
                                </div>

                                {canDeleteReview && (
                                  <button
                                    type="button"
                                    onClick={() => onDeleteAvaliacao?.(detailItem.id, av.id)}
                                    className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 text-red-600 hover:bg-red-50"
                                    title="Excluir meu comentário"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                )}
                              </div>

                              {av.comentario?.trim() && (
                                <p className="whitespace-pre-line text-xs text-slate-700 leading-relaxed">
                                  {av.comentario}
                                </p>
                              )}
                            </article>
                          );
                        })
                      )}
                    </div>
                  </section>
                );
              })()}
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
                  Anuncie Terrenos, Reformas, Construções ou Serviços com portfólio e contato direto.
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
                  Categoria do Anúncio *
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
                  {(
                    [
                      'terreno',
                      'casa_reforma',
                      'casa_construcao',
                      'servico',
                      'compra_contrato',
                    ] as ClassificadoCategoria[]
                  ).map((cat) => {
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
                        <span className="leading-tight">{meta.shortLabel}</span>
                      </button>
                    );
                  })}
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
                          : form.categoria === 'servico'
                            ? 'Ex: Execução de elétrica predial, hidráulica e acabamento fino'
                            : form.categoria === 'compra_contrato'
                              ? 'Ex: Procuro terreno até 400m² ou contratação de equipe de pintura'
                              : 'Ex: Sobrado em alvenaria estrutural — fase de acabamento'
                    }
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    {form.categoria === 'servico'
                      ? 'Descrição dos Serviços / Diferenciais *'
                      : form.categoria === 'compra_contrato'
                        ? 'O que você quer comprar ou contratar? (Detalhes) *'
                        : 'Descrição / Diferenciais *'}
                  </label>
                  <textarea
                    required
                    rows={3}
                    value={form.descricao}
                    onChange={(e) => setForm((f) => ({ ...f, descricao: e.target.value }))}
                    placeholder={
                      form.categoria === 'servico'
                        ? 'Descreva sua experiência, regiões atendidas, garantias e obras já executadas...'
                        : form.categoria === 'compra_contrato'
                          ? 'Informe especificações desejadas, prazo, quantidade, localização preferencial e condições da proposta (valor ou permuta)...'
                          : 'Detalhe topografia, padrão construtivo, pontos de interesse, estado da reforma ou etapa da obra...'
                    }
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>
              </div>

              {/* Service-specific Fields */}
              {form.categoria === 'servico' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl border border-violet-200 bg-violet-50/50 p-3.5">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-violet-950">
                      Especialidade do Serviço *
                    </label>
                    <input
                      type="text"
                      required
                      value={form.servicoEspecialidade}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, servicoEspecialidade: e.target.value }))
                      }
                      placeholder="Ex: Engenheiro Civil, Pintura, Elétrica, Terraplanagem..."
                      className="w-full rounded-lg border border-violet-200 bg-white px-3 py-2 text-sm focus:border-violet-600 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-violet-950">
                      Link do Portfólio / Site / Instagram
                    </label>
                    <input
                      type="text"
                      value={form.portfolioUrl}
                      onChange={(e) => setForm((f) => ({ ...f, portfolioUrl: e.target.value }))}
                      placeholder="https://instagram.com/suaempresa"
                      className="w-full rounded-lg border border-violet-200 bg-white px-3 py-2 text-sm focus:border-violet-600 focus:outline-none"
                    />
                  </div>
                </div>
              )}

              {/* Compra / Contrato specific Fields */}
              {form.categoria === 'compra_contrato' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl border border-rose-200 bg-rose-50/50 p-3.5">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-rose-950">
                      Item ou Serviço Desejado
                    </label>
                    <input
                      type="text"
                      value={form.servicoEspecialidade}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, servicoEspecialidade: e.target.value }))
                      }
                      placeholder="Ex: Terreno, Cimento, Pedreiro, Pintura..."
                      className="w-full rounded-lg border border-rose-200 bg-white px-3 py-2 text-sm focus:border-rose-600 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-rose-950">
                      Link de Referência / Projeto (opcional)
                    </label>
                    <input
                      type="text"
                      value={form.portfolioUrl}
                      onChange={(e) => setForm((f) => ({ ...f, portfolioUrl: e.target.value }))}
                      placeholder="https://drive.google.com/..."
                      className="w-full rounded-lg border border-rose-200 bg-white px-3 py-2 text-sm focus:border-rose-600 focus:outline-none"
                    />
                  </div>
                </div>
              )}

              {/* Numeric Values */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    {form.categoria === 'servico'
                      ? 'Valor Base (R$, 0 = Sob consulta)'
                      : form.categoria === 'compra_contrato'
                        ? 'Proposta em Valor (R$, opcional)'
                        : 'Valor Pedido (R$) *'}
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    required={form.categoria !== 'servico' && form.categoria !== 'compra_contrato'}
                    value={form.preco}
                    onChange={(e) => setForm((f) => ({ ...f, preco: e.target.value }))}
                    placeholder={
                      form.categoria === 'servico'
                        ? '0'
                        : form.categoria === 'compra_contrato'
                          ? 'Opcional (ou a combinar)'
                          : '450000'
                    }
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono focus:border-blue-600 focus:outline-none"
                  />
                </div>

                {form.categoria !== 'servico' && form.categoria !== 'compra_contrato' && (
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
                )}

                {form.categoria !== 'terreno' &&
                form.categoria !== 'servico' &&
                form.categoria !== 'compra_contrato' ? (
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
                      <option value="vendido">Vendido / Encerrado</option>
                      <option value="pausado">Pausado</option>
                    </select>
                  </div>
                )}
              </div>

              {form.categoria !== 'terreno' &&
                form.categoria !== 'servico' &&
                form.categoria !== 'compra_contrato' && (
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

              {/* Location, Region & GPS */}
              <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/50 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-800">
                    Localização &amp; Proximidade (GPS)
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={geoBusy}
                      onClick={() =>
                        requestUserLocation((coords) => {
                          setForm((f) => ({
                            ...f,
                            latitude: coords.lat,
                            longitude: coords.lng,
                          }));
                        })
                      }
                      className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-blue-700 hover:bg-blue-50 disabled:opacity-60"
                    >
                      {geoBusy ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <LocateFixed className="h-3.5 w-3.5" />
                      )}
                      Usar minha localização (GPS)
                    </button>
                    {typeof form.latitude === 'number' && typeof form.longitude === 'number' && (
                      <button
                        type="button"
                        onClick={() =>
                          setForm((f) => ({ ...f, latitude: undefined, longitude: undefined }))
                        }
                        className="text-[11px] font-medium text-slate-500 hover:text-red-600"
                      >
                        Limpar GPS
                      </button>
                    )}
                  </div>
                </div>

                {typeof form.latitude === 'number' && typeof form.longitude === 'number' && (
                  <p className="inline-flex items-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 font-mono text-[11px] text-emerald-800">
                    <Navigation className="h-3 w-3" />
                    Coordenadas salvas: {form.latitude.toFixed(4)}, {form.longitude.toFixed(4)}
                  </p>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Cidade *
                    </label>
                    <input
                      type="text"
                      required
                      value={form.cidade}
                      onChange={(e) => setForm((f) => ({ ...f, cidade: e.target.value }))}
                      placeholder="Ex: Campinas"
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Estado (UF)
                    </label>
                    <select
                      value={form.estado}
                      onChange={(e) => {
                        const uf = e.target.value;
                        const inferred = inferRegiaoFromUF(uf);
                        setForm((f) => ({
                          ...f,
                          estado: uf,
                          regiao: inferred || f.regiao,
                        }));
                      }}
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                    >
                      <option value="">UF</option>
                      {ESTADOS_BR.map((uf) => (
                        <option key={uf} value={uf}>
                          {uf}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Região
                    </label>
                    <select
                      value={form.regiao}
                      onChange={(e) =>
                        setForm((f) => ({
                          ...f,
                          regiao: e.target.value as '' | ClassificadoRegiao,
                        }))
                      }
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                    >
                      <option value="">Auto</option>
                      {REGIOES.map((reg) => (
                        <option key={reg} value={reg}>
                          {reg}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Bairro / Área de Atendimento *
                    </label>
                    <input
                      type="text"
                      required
                      value={form.bairro}
                      onChange={(e) => setForm((f) => ({ ...f, bairro: e.target.value }))}
                      placeholder={
                        form.categoria === 'servico' || form.categoria === 'compra_contrato'
                          ? 'Ex: Toda a região'
                          : 'Ex: Alphaville'
                      }
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                    />
                  </div>
                  {form.categoria !== 'servico' && form.categoria !== 'compra_contrato' && (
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
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                      />
                    </div>
                  )}
                </div>
              </div>

              {form.categoria !== 'servico' && (
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center gap-4">
                    <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={form.aceitaPermuta}
                        onChange={(e) =>
                          setForm((f) => ({ ...f, aceitaPermuta: e.target.checked }))
                        }
                        className="h-4 w-4 rounded border-slate-300 text-blue-700"
                      />
                      {form.categoria === 'compra_contrato'
                        ? 'Propor / aceitar permuta'
                        : 'Aceita permuta'}
                    </label>
                    {form.categoria !== 'compra_contrato' && (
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
                    )}
                  </div>
                  {form.aceitaPermuta && (
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">
                        Descrição da permuta (opcional)
                      </label>
                      <input
                        type="text"
                        value={form.propostaPermuta}
                        onChange={(e) =>
                          setForm((f) => ({ ...f, propostaPermuta: e.target.value }))
                        }
                        placeholder="Ex: Ofereço terreno, veículo, apartamento ou parte em materiais de construção"
                        className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                      />
                    </div>
                  )}
                </div>
              )}

              {/* Destaque (Pacote Destaque R$ 69,90/mês — cobrança ainda inativa) */}
              {isAnunciantePortal && (
                <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-3.5 space-y-2.5">
                  <div className="space-y-0.5">
                    <span className="text-xs font-bold text-slate-900">
                      Visibilidade no Catálogo de Anunciantes
                    </span>
                    <p className="text-[11px] text-slate-600">
                      Regras salvas (cobrança ainda desativada): <strong>Comum ({CLASSIFICADOS_PLAN_CONFIGS.basico.priceFormatted}/mês)</strong> = até 2 anúncios sem Destaque · <strong>Pacote Destaque ({CLASSIFICADOS_PLAN_CONFIGS.destaque.priceFormatted}/mês)</strong> = até 3 anúncios + 1 anúncio Destaque.
                    </p>
                  </div>
                  <div className="flex flex-col gap-2">
                    <label
                      className={`inline-flex items-center gap-2 text-xs font-semibold ${
                        canSelectDestaque
                          ? 'text-amber-900 cursor-pointer'
                          : 'text-slate-400 cursor-not-allowed'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={canSelectDestaque ? form.destaque : false}
                        disabled={!canSelectDestaque}
                        onChange={(e) =>
                          setForm((f) => ({ ...f, destaque: e.target.checked }))
                        }
                        className="h-4 w-4 rounded border-amber-300 text-amber-600 disabled:opacity-50"
                      />
                      <Award className="h-3.5 w-3.5 text-amber-600" />
                      <span>
                        Incluir na vitrine <strong>Destaque</strong>
                        {!PAYMENT_ENFORCEMENT_ENABLED
                          ? ' (liberado enquanto a cobrança estiver desativada)'
                          : !canSelectDestaque
                            ? ` (disponível no Pacote Destaque ${CLASSIFICADOS_PLAN_CONFIGS.destaque.priceFormatted}/mês)`
                            : ''}
                      </span>
                    </label>
                    <p className="inline-flex items-start gap-1.5 text-[11px] text-rose-800">
                      <Flame className="h-3.5 w-3.5 shrink-0 mt-0.5 text-rose-600" />
                      <span>
                        <strong>Em Alta automático:</strong> os 5 anunciantes com maior votação positiva em avaliações de estrelas (4★ e 5★) entram automaticamente no Top 5.
                      </span>
                    </p>
                  </div>
                </div>
              )}

              {/* Photos */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-slate-700">
                    {form.categoria === 'servico'
                      ? 'Fotos de Serviços / Portfólio (até 6 · Seu Google Drive dos Classificados)'
                      : form.categoria === 'compra_contrato'
                        ? 'Fotos / Referências da Compra ou Contrato (até 6 · opcional)'
                        : 'Fotos do Imóvel / Terreno (até 6 · Seu Google Drive dos Classificados)'}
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

              {/* Videos (multiple — upload to Classificados Google Drive or add link) */}
              <div className="space-y-2.5 border-t border-slate-100 pt-4">
                <div className="flex items-center justify-between">
                  <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                    <Video className="h-3.5 w-3.5 text-violet-700" />
                    Vídeos do Serviço / Imóvel (até 4 · Google Drive ou link YouTube/Vimeo)
                  </label>
                  <span className="font-mono text-[11px] text-slate-500">
                    {form.videosUrls.length}/4
                  </span>
                </div>

                {videoError && (
                  <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                    {videoError}
                  </div>
                )}

                {form.videosUrls.length > 0 && (
                  <div className="space-y-1.5">
                    {form.videosUrls.map((vUrl, idx) => {
                      const parsed = parseVideoSource(vUrl);
                      return (
                        <div
                          key={`vid-draft-${idx}`}
                          className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <PlayCircle className="h-4 w-4 shrink-0 text-violet-700" />
                            <span className="truncate font-medium text-slate-800">
                              {parsed ? `${parsed.label} #${idx + 1}` : `Vídeo #${idx + 1}`}
                            </span>
                            {!isDrivePhotoRef(vUrl) && (
                              <span className="hidden sm:inline truncate text-[11px] text-slate-400 max-w-[220px]">
                                {vUrl}
                              </span>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => handleRequestRemoveFormVideo(idx, vUrl)}
                            className="rounded-md p-1 text-slate-500 hover:bg-red-50 hover:text-red-700"
                            aria-label="Remover vídeo"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}

                {form.videosUrls.length < 4 && (
                  <div className="flex flex-col sm:flex-row gap-2">
                    <label className="inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-dashed border-violet-300 bg-violet-50/50 px-3.5 py-2 text-xs font-semibold text-violet-800 hover:bg-violet-100/70">
                      <Video className="h-3.5 w-3.5" />
                      {driveUpload.uploading ? 'Enviando...' : 'Enviar vídeo p/ Drive'}
                      <input
                        type="file"
                        accept="video/*"
                        multiple
                        disabled={driveUpload.uploading}
                        onChange={handleVideoUpload}
                        className="hidden"
                      />
                    </label>
                    <div className="flex flex-1 gap-2 min-w-0">
                      <input
                        type="text"
                        value={videoUrlInput}
                        onChange={(e) => setVideoUrlInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleAddVideoLink();
                          }
                        }}
                        placeholder="Ou cole link (YouTube, Vimeo, Drive ou .mp4)"
                        className="min-w-0 flex-1 rounded-lg border border-slate-200 px-3 py-2 text-xs focus:border-blue-600 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={handleAddVideoLink}
                        className="shrink-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                      >
                        Adicionar
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Advertiser Contact */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 border-t border-slate-100 pt-4">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Nome do Anunciante *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.anuncianteNome}
                    onChange={(e) => setForm((f) => ({ ...f, anuncianteNome: e.target.value }))}
                    placeholder="Seu nome completo"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Empresa / Razão Social (opcional)
                  </label>
                  <input
                    type="text"
                    value={form.anuncianteEmpresa}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, anuncianteEmpresa: e.target.value }))
                    }
                    placeholder="Nome da empresa ou escritório"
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
        projectName="Catálogo Classificados"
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
            : deleteTarget?.kind === 'draftVideo'
              ? `o vídeo ${deleteTarget.index + 1}`
              : `o anúncio "${deleteTarget?.item.titulo || ''}" e suas mídias`
        }
        isDriveStored={Boolean(deleteTarget)}
        busy={deleteBusy}
        onConfirm={handleConfirmDelete}
        onCancel={() => !deleteBusy && setDeleteTarget(null)}
      />
    </div>
  );
};
