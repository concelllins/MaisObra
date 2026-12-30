import { useEffect, useMemo, useState, useCallback, useRef } from 'react';
import {
  AnuncianteAccount,
  AnuncianteSession,
  AppSettings,
  AuthAccount,
  AutoReportConfig,
  BugReportItem,
  ClassificadoAvaliacao,
  ClassificadoItem,
  ClassificadosPlanTier,
  ColaboradorFalta,
  ColaboradorItem,
  ColaboradorPagamento,
  CompraItem,
  CriticalAlert,
  DiaParadoItem,
  DiarioEntry,
  DiarioFaltaManual,
  DocumentoAssinatura,
  DocumentoCompraAnexo,
  EstoqueItem,
  Etapa,
  Fornecedor,
  FotoRelatorio,
  GaleriaFotoItem,
  GoogleDriveProjectConfig,
  LancamentoFinanceiro,
  ObraProject,
  OfflineChatMensagemItem,
  PerdaRetrabalho,
  PerdaStatus,
  PermissionKey,
  PlanTier,
  ProjectAccounts,
  ProjectProfiles,
  PushPreferences,
  RequisicaoAnexo,
  RequisicaoAssinatura,
  RequisicaoItem,
  RolePermissions,
  SubscriptionFeatureKey,
  SubscriptionState,
  SubscriptionStatus,
  SuporteMensagemItem,
  TeamInviteRole,
  TeamMemberInvite,
  UnitMeasure,
  UserProfile,
  UserRole,
  ViabilidadeConfig,
  VisitanteEmpresaCadastro,
  VisitanteEnvioItem,
  VisitantePremiumSubscription,
} from '../types';
import {
  addDaysISO,
  buildDeveloperFullAccessSubscription,
  buildSubscriptionFromTier,
  checkCanAddUserRole,
  checkCanArchiveProject,
  checkCanCreateOrActivateProject,
  CLASSIFICADOS_PLAN_CONFIGS,
  computeUsageCounts,
  createDefaultSubscription,
  getMinimumPlanForFeature,
  getPlanDisplayName,
  hasPlanFeature,
  isSubscriptionActive,
  PaidPlanTier,
  PAYMENT_ENFORCEMENT_ENABLED,
  PLAN_CONFIGS,
  FEATURE_META,
  UpgradeModalPayload,
} from '../config/plans';
import { generateObraCode, normalizeObraCode, todayISO } from '../utils/format';
import { computeProjectFinancialSummary, roundTwo } from '../utils/viability';
import { configuredSupabaseUrl, isSupabaseConfigured, supabase } from '../lib/supabase';
import { rejectEmbeddedPhotoDataUri } from '../lib/googleDrive';
import {
  changeOwnPasswordInSupabase,
  checkSupabaseHealth,
  claimInitialWorkspaceInSupabase,
  deleteGlobalClassificado,
  deleteGlobalClassificadoAvaliacao,
  deleteGlobalFornecedorAnunciante,
  deleteObraFromSupabase,
  deleteObraViaRpcFromSupabase,
  fetchGlobalClassificadoAvaliacoes,
  fetchGlobalClassificados,
  fetchGlobalFornecedorAnunciantes,
  fetchPortalSnapshotFromSupabase,
  fetchWorkspaceFromSupabase,
  subscribeClassificadosRealtime,
  subscribeFornecedorAnunciantesRealtime,
  upsertGlobalClassificado,
  upsertGlobalClassificadoAvaliacao,
  upsertGlobalFornecedorAnunciante,
  flushObraKeepaliveToSupabase,
  flushWorkspaceKeepaliveToSupabase,
  linkAuthOwnerInSupabase,
  portalLoginInSupabase,
  portalLogoutInSupabase,
  RemoteWorkspaceSnapshot,
  saveObraToSupabase,
  saveWorkspaceToSupabase,
  signInAnuncianteInSupabase,
  signInSupabaseEmail,
  signOutSupabase,
  signUpAnuncianteInSupabase,
  signUpSupabaseEmail,
  subscribeWorkspaceRealtime,
  SupabaseHealthResult,
  SupabaseSyncResult,
  syncWorkspaceToSupabase,
  updateSupabaseUserPassword,
  upsertAnuncianteProfileInSupabase,
} from '../lib/supabaseRepository';

export interface SupabaseCloudStatus {
  configured: boolean;
  url: string;
  userEmail: string | null;
  isAuthenticated: boolean;
  portalCloudConnected: boolean;
  tablesReady: boolean | null;
  multiUserReady: boolean | null;
  realtimeConnected: boolean;
  missingTables: string[];
  syncState: 'idle' | 'syncing' | 'synced' | 'error';
  lastSyncAt: string | null;
  lastError: string | null;
}

export const COVER_IMAGE_URL = './src/assets/images/construction_site_cover_1796128864883.jpg';
export const FIELD_PHOTO_PRESETS = [
  {
    label: 'Laje e Armação (Inspeção)',
    url: './src/assets/images/site_foundation_slab_1796128865019.jpg',
  },
  {
    label: 'Alvenaria e Instalações',
    url: './src/assets/images/site_masonry_wall_1796128864887.jpg',
  },
  {
    label: 'Vista Geral do Canteiro',
    url: './src/assets/images/construction_site_cover_1796128864883.jpg',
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
    verClassificados: true,
    editarOrcamentos: true,
    gerenciarPermissoes: true,
  },
  construtor: {
    verDashboard: false,
    verCronograma: false,
    editarEtapas: false,
    verFinanceiro: false,
    lancarFinanceiro: false,
    verCompras: false,
    gerenciarFornecedores: true,
    gerenciarEstoque: true,
    registrarDiario: false,
    registrarPerdas: false,
    verFotos: true,
    enviarRelatorios: true,
    assinarDocumentos: true,
    gerenciarEquipe: false,
    verClassificados: false,
    editarOrcamentos: false,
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
    verClassificados: true,
    editarOrcamentos: false,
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
    verClassificados: false,
    editarOrcamentos: false,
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

function onlyDigits(value: string): string {
  return value.replace(/\D/g, '');
}

function normalizePhoneDigitsBR(value: string): string {
  const digits = onlyDigits(value);
  if (digits.length >= 12 && digits.startsWith('55')) {
    return digits.slice(2);
  }
  return digits;
}

function isValidCpfDigits(digits: string): boolean {
  if (digits.length !== 11 || /^(\d)\1{10}$/.test(digits)) return false;
  let sum = 0;
  for (let i = 0; i < 9; i++) sum += Number(digits[i]) * (10 - i);
  let check = (sum * 10) % 11;
  if (check === 10) check = 0;
  if (check !== Number(digits[9])) return false;
  sum = 0;
  for (let i = 0; i < 10; i++) sum += Number(digits[i]) * (11 - i);
  check = (sum * 10) % 11;
  if (check === 10) check = 0;
  return check === Number(digits[10]);
}

function matchesGestorIdentifier(
  rawIdentifier: string,
  username: string,
  profile: UserProfile
): boolean {
  const normalized = rawIdentifier.trim().toLowerCase();
  if (!normalized) return false;
  if (username.trim().toLowerCase() === normalized) return true;
  if (profile.email && profile.email.trim().toLowerCase() === normalized) return true;

  const identDigits = onlyDigits(rawIdentifier);
  if (!identDigits) return false;

  const identPhone = normalizePhoneDigitsBR(rawIdentifier);
  const profilePhone = normalizePhoneDigitsBR(profile.telefone || '');
  if (profilePhone.length >= 8 && identPhone === profilePhone) return true;

  const rawCpfDigits = onlyDigits(profile.cpf || '');
  const docDigits = onlyDigits(profile.documentoProfissional || '');
  const profileCpf =
    rawCpfDigits.length === 11 ? rawCpfDigits : docDigits.length === 11 ? docDigits : '';
  if (profileCpf.length === 11 && identDigits === profileCpf) return true;

  return false;
}

export function createDefaultProjectAccounts(suffix = ''): ProjectAccounts {
  return {
    construtor: {
      role: 'construtor',
      username: `construtor${suffix}`,
      password: '',
      ativo: false,
    },
    cliente: {
      role: 'cliente',
      username: `cliente${suffix}`,
      password: '',
      ativo: false,
    },
    visitante: {
      role: 'visitante',
      username: `visitante${suffix}`,
      password: '',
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

export function createDefaultViabilidadeConfig(): ViabilidadeConfig {
  return {
    metaModo: 'percentual',
    escopoAtivo: 'total',
    lucroTotalMetaValor: 0,
    lucroTotalMetaPct: 20,
    lucroMensalMetaValor: 0,
    lucroMensalMetaPct: 20,
    lucroEtapaMetaValor: {},
    lucroEtapaMetaPct: {},
    maoDeObraEtapaOrcada: {},
    maoDeObraEtapaPrevista: {},
    maoDeObraEtapaPaga: {},
    materialEtapaEfetivo: {},
    outrosCustosEtapaPrevisto: {},
    margemMinimaViavelPct: 15,
  };
}

function syncProjectTotalsFromStages(
  prevProject: ObraProject,
  nextEtapas: Etapa[],
  nextViabilidadeConfig?: ViabilidadeConfig
): ObraProject {
  const cfg = nextViabilidadeConfig ?? prevProject.viabilidadeConfig ?? createDefaultViabilidadeConfig();
  const explicitMoMap = cfg.maoDeObraEtapaOrcada || {};

  const getStageValues = (e: Etapa, useExplicitMap: boolean) => {
    const mo =
      typeof e.valorMaoDeObra === 'number'
        ? Math.max(0, roundTwo(e.valorMaoDeObra))
        : useExplicitMap && typeof explicitMoMap[e.id] === 'number'
          ? Math.max(0, roundTwo(explicitMoMap[e.id]))
          : 0;
    const mat =
      typeof e.valorMaterial === 'number'
        ? Math.max(0, roundTwo(e.valorMaterial))
        : 0;
    const outros =
      typeof e.valorOutrosCustos === 'number'
        ? Math.max(0, roundTwo(e.valorOutrosCustos))
        : typeof e.valorMaoDeObra === 'number' || typeof e.valorMaterial === 'number'
          ? Math.max(0, roundTwo((e.valorOrcado || 0) - mo - mat))
          : 0;
    const total = roundTwo(Math.max(0, e.valorOrcado || 0, mo + mat + outros));
    return { mo, mat, outros, total };
  };

  let prevSumStageTotals = 0;
  (prevProject.etapas || []).forEach((e) => {
    const v = getStageValues(e, false);
    prevSumStageTotals += v.total;
  });

  let sumMo = 0;
  let sumMat = 0;
  let sumStageOutros = 0;
  let sumStageTotals = 0;
  nextEtapas.forEach((e) => {
    const v = getStageValues(e, true);
    sumMo += v.mo;
    sumMat += v.mat;
    sumStageOutros += v.outros;
    sumStageTotals += v.total;
  });

  sumMo = roundTwo(sumMo);
  sumMat = roundTwo(sumMat);
  sumStageOutros = roundTwo(sumStageOutros);
  sumStageTotals = roundTwo(sumStageTotals);

  const hasAnyStageMo = nextEtapas.some(
    (e) =>
      typeof explicitMoMap[e.id] === 'number' ||
      (typeof e.valorMaoDeObra === 'number' && e.valorMaoDeObra > 0)
  );
  const hasAnyStageMat = nextEtapas.some(
    (e) => typeof e.valorMaterial === 'number' && e.valorMaterial > 0
  );
  const hasAnyStageOutros = nextEtapas.some(
    (e) => typeof e.valorOutrosCustos === 'number'
  );

  const nextMoCost = hasAnyStageMo ? sumMo : prevProject.custoEstimadoMaoDeObra;
  const nextMatCost = hasAnyStageMat ? sumMat : prevProject.custoEstimadoMateriais;
  const nextOutrosCost =
    hasAnyStageOutros || sumStageOutros > 0
      ? sumStageOutros
      : prevProject.outrosCustosPrevistos;

  const prevAlignedWithStages =
    prevSumStageTotals > 0 &&
    Math.abs((prevProject.orcamentoTotalPrevisto || 0) - prevSumStageTotals) < 1;

  const stagesBudgetSum = roundTwo(Math.max(sumStageTotals, sumMo + sumMat + sumStageOutros));

  const nextTotalBudget =
    (prevProject.orcamentoTotalPrevisto || 0) <= 0
      ? stagesBudgetSum
      : prevAlignedWithStages && stagesBudgetSum > 0
        ? stagesBudgetSum
        : roundTwo(prevProject.orcamentoTotalPrevisto || 0);

  const syncedEtapas =
    nextTotalBudget > 0 && sumStageTotals > 0
      ? nextEtapas.map((e) => {
          const v = getStageValues(e, true);
          return {
            ...e,
            percentualOrcamento: v.total > 0 ? roundTwo((v.total / nextTotalBudget) * 100) : 0,
          };
        })
      : nextEtapas;

  const nextMoPct =
    nextTotalBudget > 0 && typeof nextMoCost === 'number'
      ? roundTwo((nextMoCost / nextTotalBudget) * 100)
      : prevProject.percentualMaoDeObra;
  const nextMatPct =
    nextTotalBudget > 0 && typeof nextMatCost === 'number'
      ? roundTwo((nextMatCost / nextTotalBudget) * 100)
      : prevProject.percentualMateriais;
  const area = Math.max(0, prevProject.areaTotalPrevista || 0);
  const nextValorPorM2Previsto =
    area > 0 && nextTotalBudget > 0
      ? roundTwo(nextTotalBudget / area)
      : prevProject.valorPorM2Previsto;
  const nextValorM2MaoDeObraContrato =
    area > 0 && typeof nextMoCost === 'number'
      ? roundTwo(nextMoCost / area)
      : prevProject.valorM2MaoDeObraContrato;

  return {
    ...prevProject,
    etapas: syncedEtapas,
    orcamentoTotalPrevisto: nextTotalBudget,
    valorPorM2Previsto: nextValorPorM2Previsto,
    custoEstimadoMaoDeObra: nextMoCost,
    percentualMaoDeObra: nextMoPct,
    valorM2MaoDeObraContrato: nextValorM2MaoDeObraContrato,
    custoEstimadoMateriais: nextMatCost,
    percentualMateriais: nextMatPct,
    outrosCustosPrevistos: nextOutrosCost,
    viabilidadeConfig: {
      ...cfg,
      ...(typeof nextMoCost === 'number' ? { maoDeObraTotalOrcada: nextMoCost } : {}),
    },
  };
}

export function createEmptyProject(
  overrides?: Partial<ObraProject>,
  suffix = '',
  existingCodes?: Iterable<string>
): ObraProject {
  const start = todayISO();
  const endDate = new Date();
  endDate.setMonth(endDate.getMonth() + 6);
  const end = endDate.toISOString().split('T')[0];
  const resolvedCode =
    overrides?.codigoObra && normalizeObraCode(overrides.codigoObra).length === 5
      ? normalizeObraCode(overrides.codigoObra)
      : generateObraCode(existingCodes);

  return {
    id: `obra_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    codigoObra: resolvedCode,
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
    requisicoes: [],
    perdas: [],
    assinaturas: [],
    colaboradores: [],
    faltasManuaisDiario: [],
    diasParados: [],
    viabilidadeConfig: createDefaultViabilidadeConfig(),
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
    suporteMensagens: [],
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
  propagandaHorizontal: {
    ativo: true,
    badgeLabel: 'Publicidade',
    titulo: 'Banner 1 — Espaço Horizontal',
    descricao:
      'Divulgue parceiros, fornecedores da construção ou avisos estratégicos (recomendado: 728×90 px).',
    ctaLabel: 'Saiba mais',
    linkUrl: '',
    imageDataUrl: '',
  },
  propagandaHorizontal2: {
    ativo: true,
    badgeLabel: 'Publicidade',
    titulo: 'Banner 2 — Espaço Horizontal',
    descricao:
      'Segundo espaço promocional para parceiros, marcas ou avisos da obra (recomendado: 728×90 px).',
    ctaLabel: 'Saiba mais',
    linkUrl: '',
    imageDataUrl: '',
  },
  propagandaHorizontal3: {
    ativo: true,
    badgeLabel: 'Publicidade',
    titulo: 'Banner Rodapé 1 — Espaço Horizontal',
    descricao:
      'Espaço de publicidade exibido no rodapé dos portais Cliente, Construtor e Visitante (recomendado: 728×90 px).',
    ctaLabel: 'Saiba mais',
    linkUrl: '',
    imageDataUrl: '',
  },
  propagandaHorizontal4: {
    ativo: true,
    badgeLabel: 'Publicidade',
    titulo: 'Banner Rodapé 2 — Espaço Horizontal',
    descricao:
      'Segundo espaço promocional exibido no rodapé dos portais Cliente, Construtor e Visitante (recomendado: 728×90 px).',
    ctaLabel: 'Saiba mais',
    linkUrl: '',
    imageDataUrl: '',
  },
  propagandaVertical: {
    ativo: true,
    badgeLabel: 'Publicidade',
    titulo: 'Espaço Vertical 1',
    descricao: 'Anúncio lateral para parceiros e serviços (recomendado: 240×320 px).',
    ctaLabel: 'Ver detalhes',
    linkUrl: '',
    imageDataUrl: '',
  },
  propagandaVertical2: {
    ativo: true,
    badgeLabel: 'Publicidade',
    titulo: 'Espaço Vertical 2',
    descricao: 'Segundo anúncio lateral para parceiros e fornecedores (recomendado: 240×320 px).',
    ctaLabel: 'Ver detalhes',
    linkUrl: '',
    imageDataUrl: '',
  },
  propagandaFornecedores1: {
    ativo: true,
    badgeLabel: 'Publicidade',
    titulo: 'Banner 3 — Espaço Horizontal (Fornecedores)',
    descricao:
      'Espaço promocional exclusivo da aba Fornecedores & Anunciantes (recomendado: 728×90 px).',
    ctaLabel: 'Saiba mais',
    linkUrl: '',
    imageDataUrl: '',
  },
  propagandaFornecedores2: {
    ativo: true,
    badgeLabel: 'Publicidade',
    titulo: 'Banner 4 — Espaço Horizontal (Fornecedores)',
    descricao:
      'Segundo espaço promocional exclusivo da aba Fornecedores & Anunciantes (recomendado: 728×90 px).',
    ctaLabel: 'Saiba mais',
    linkUrl: '',
    imageDataUrl: '',
  },
  propagandaVertical3: {
    ativo: true,
    badgeLabel: 'Publicidade',
    titulo: 'Banner Vertical 3 (Fornecedores)',
    descricao: 'Anúncio lateral exclusivo da aba Fornecedores (recomendado: 240×320 px).',
    ctaLabel: 'Ver detalhes',
    linkUrl: '',
    imageDataUrl: '',
  },
  propagandaVertical4: {
    ativo: true,
    badgeLabel: 'Publicidade',
    titulo: 'Banner Vertical 4 (Fornecedores)',
    descricao: 'Segundo anúncio lateral exclusivo da aba Fornecedores (recomendado: 240×320 px).',
    ctaLabel: 'Ver detalhes',
    linkUrl: '',
    imageDataUrl: '',
  },
  propagandaClassificados5: {
    ativo: true,
    badgeLabel: 'Publicidade',
    titulo: 'Banner 5 — Espaço Horizontal (Classificados)',
    descricao:
      'Espaço promocional exclusivo da aba Classificados (recomendado: 728×90 px).',
    ctaLabel: 'Saiba mais',
    linkUrl: '',
    imageDataUrl: '',
  },
  propagandaClassificados6: {
    ativo: true,
    badgeLabel: 'Publicidade',
    titulo: 'Banner 6 — Espaço Horizontal (Classificados)',
    descricao:
      'Segundo espaço promocional exclusivo da aba Classificados (recomendado: 728×90 px).',
    ctaLabel: 'Saiba mais',
    linkUrl: '',
    imageDataUrl: '',
  },
  propagandaClassificados7: {
    ativo: true,
    badgeLabel: 'Publicidade',
    titulo: 'Banner 7 — Espaço Horizontal (Classificados)',
    descricao:
      'Terceiro espaço promocional exclusivo da aba Classificados (abaixo do Banner 5, recomendado: 728×90 px).',
    ctaLabel: 'Saiba mais',
    linkUrl: '',
    imageDataUrl: '',
  },
  propagandaClassificados8: {
    ativo: true,
    badgeLabel: 'Publicidade',
    titulo: 'Banner 8 — Espaço Horizontal (Classificados)',
    descricao:
      'Quarto espaço promocional exclusivo da aba Classificados (abaixo do Banner 6, recomendado: 728×90 px).',
    ctaLabel: 'Saiba mais',
    linkUrl: '',
    imageDataUrl: '',
  },
};

export const DEFAULT_GESTOR_PROFILE: UserProfile = {
  nome: '',
  email: '',
  telefone: '',
  cpf: '',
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
  fornecedorAnunciantes?: Fornecedor[];
  classificados: ClassificadoItem[];
  bugReports: BugReportItem[];
  offlineChatMessages: OfflineChatMensagemItem[];
  readAlertIds: string[];
  comprasClienteEnabledV2?: boolean;
  construtorRbacV2?: boolean;
  construtorRbacV3?: boolean;
  construtorRbacV4?: boolean;
  gestorProfile?: UserProfile;
  gestorAccount?: AuthAccount;
  // Legacy fields kept optional for clean localStorage migration
  userProfiles?: Record<UserRole, UserProfile>;
  authAccounts?: Record<UserRole, AuthAccount>;
  appSettings?: AppSettings;
  subscription?: SubscriptionState;
  visitantePremiumByKey?: Record<string, VisitantePremiumSubscription>;
  classificadosDriveConfigs?: Record<string, GoogleDriveProjectConfig>;
  fornecedorPremiumByKey?: Record<string, VisitantePremiumSubscription>;
  fornecedorDriveConfigs?: Record<string, GoogleDriveProjectConfig>;
  anuncianteAccounts?: AnuncianteAccount[];
  anuncianteSession?: AnuncianteSession | null;
  teamMembers?: TeamMemberInvite[];
  pendingSyncObraFields?: Record<string, string[]>;
  pendingSyncWorkspace?: boolean;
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
            construtorRbacV2: true,
            construtorRbacV3: true,
            construtorRbacV4: true,
            projects: (() => {
              const usedCodes = new Set<string>();
              return parsed.projects.map((proj, idx) => {
                const existingCode = normalizeObraCode(proj.codigoObra || '');
                const codigoObra =
                  existingCode.length === 5 && !usedCodes.has(existingCode)
                    ? existingCode
                    : generateObraCode(usedCodes);
                usedCodes.add(codigoObra);
                const suffix = idx === 0 ? '' : String(idx + 1);
                const defAcc = createDefaultProjectAccounts(suffix);
                const defProf = createDefaultProjectProfiles();
                return {
                  ...proj,
                  codigoObra,
                  documentosCompra: Array.isArray(proj.documentosCompra) ? proj.documentosCompra : [],
                requisicoes: Array.isArray(proj.requisicoes) ? proj.requisicoes : [],
                galeriaFotos: Array.isArray(proj.galeriaFotos) ? proj.galeriaFotos : [],
                colaboradores: Array.isArray(proj.colaboradores) ? proj.colaboradores : [],
                faltasManuaisDiario: Array.isArray(proj.faltasManuaisDiario)
                  ? proj.faltasManuaisDiario
                  : [],
                diasParados: Array.isArray(proj.diasParados) ? proj.diasParados : [],
                viabilidadeConfig: {
                  ...createDefaultViabilidadeConfig(),
                  ...(proj.viabilidadeConfig || {}),
                  lucroEtapaMetaValor: { ...(proj.viabilidadeConfig?.lucroEtapaMetaValor || {}) },
                  lucroEtapaMetaPct: { ...(proj.viabilidadeConfig?.lucroEtapaMetaPct || {}) },
                  maoDeObraEtapaOrcada: { ...(proj.viabilidadeConfig?.maoDeObraEtapaOrcada || {}) },
                  maoDeObraEtapaPrevista: { ...(proj.viabilidadeConfig?.maoDeObraEtapaPrevista || {}) },
                  maoDeObraEtapaPaga: { ...(proj.viabilidadeConfig?.maoDeObraEtapaPaga || {}) },
                  materialEtapaEfetivo: { ...(proj.viabilidadeConfig?.materialEtapaEfetivo || {}) },
                  outrosCustosEtapaPrevisto: { ...(proj.viabilidadeConfig?.outrosCustosEtapaPrevisto || {}) },
                },
                visitanteEmpresa: {
                  ...createEmptyVisitanteEmpresa(),
                  ...(proj.visitanteEmpresa || {}),
                },
                visitanteEnvios: Array.isArray(proj.visitanteEnvios) ? proj.visitanteEnvios : [],
                suporteMensagens: Array.isArray(proj.suporteMensagens) ? proj.suporteMensagens : [],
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
              });
            })(),
            permissions: {
              gestor: { ...DEFAULT_PERMISSIONS.gestor, ...parsed.permissions?.gestor, gerenciarPermissoes: true },
              construtor: parsed.construtorRbacV4
                ? { ...DEFAULT_PERMISSIONS.construtor, ...parsed.permissions?.construtor }
                : parsed.construtorRbacV3
                  ? {
                      ...DEFAULT_PERMISSIONS.construtor,
                      ...parsed.permissions?.construtor,
                      verCompras: false,
                    }
                  : parsed.construtorRbacV2
                    ? {
                        ...DEFAULT_PERMISSIONS.construtor,
                        ...parsed.permissions?.construtor,
                        verCronograma: false,
                        verCompras: false,
                        gerenciarEquipe: false,
                        verClassificados: false,
                      }
                    : {
                        ...DEFAULT_PERMISSIONS.construtor,
                        ...parsed.permissions?.construtor,
                        verDashboard: false,
                        verCronograma: false,
                        verFinanceiro: false,
                        lancarFinanceiro: false,
                        editarEtapas: false,
                        verCompras: false,
                        registrarDiario: false,
                        registrarPerdas: false,
                        gerenciarEquipe: false,
                        verClassificados: false,
                        editarOrcamentos: false,
                        gerenciarPermissoes: false,
                      },
              cliente: {
                ...DEFAULT_PERMISSIONS.cliente,
                ...parsed.permissions?.cliente,
                verCompras: clienteCompras,
              },
              visitante: { ...DEFAULT_PERMISSIONS.visitante, ...parsed.permissions?.visitante },
            },
            fornecedores: Array.isArray(parsed.fornecedores) ? parsed.fornecedores : [],
            fornecedorAnunciantes: Array.isArray(parsed.fornecedorAnunciantes)
              ? parsed.fornecedorAnunciantes
              : [],
            classificados: Array.isArray(parsed.classificados) ? parsed.classificados : [],
            bugReports: Array.isArray(parsed.bugReports) ? parsed.bugReports : [],
            offlineChatMessages: Array.isArray(parsed.offlineChatMessages)
              ? parsed.offlineChatMessages
              : [],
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
            subscription: parsed.subscription
              ? buildSubscriptionFromTier(parsed.subscription.planTier ?? 'bronze', parsed.subscription.subscriptionStatus ?? 'active', {
                  ...parsed.subscription,
                  maxBuilders:
                    parsed.subscription.planTier === 'bronze'
                      ? Math.max(1, parsed.subscription.maxBuilders ?? 1)
                      : (parsed.subscription.maxBuilders ?? 1),
                  maxClients:
                    parsed.subscription.planTier === 'bronze'
                      ? Math.max(1, parsed.subscription.maxClients ?? 1)
                      : (parsed.subscription.maxClients ?? 1),
                  maxVisitors: parsed.subscription.maxVisitors ?? 1,
                })
              : createDefaultSubscription(),
            teamMembers: Array.isArray(parsed.teamMembers) ? parsed.teamMembers : [],
            fornecedorPremiumByKey:
              parsed.fornecedorPremiumByKey && typeof parsed.fornecedorPremiumByKey === 'object'
                ? parsed.fornecedorPremiumByKey
                : {},
            fornecedorDriveConfigs:
              parsed.fornecedorDriveConfigs && typeof parsed.fornecedorDriveConfigs === 'object'
                ? parsed.fornecedorDriveConfigs
                : {},
            pendingSyncObraFields:
              parsed.pendingSyncObraFields && typeof parsed.pendingSyncObraFields === 'object'
                ? parsed.pendingSyncObraFields
                : {},
            pendingSyncWorkspace: Boolean(parsed.pendingSyncWorkspace),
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
    fornecedorAnunciantes: [],
    classificados: [],
    bugReports: [],
    offlineChatMessages: [],
    readAlertIds: [],
    comprasClienteEnabledV2: true,
    construtorRbacV2: true,
    construtorRbacV3: true,
    construtorRbacV4: true,
    gestorProfile: DEFAULT_GESTOR_PROFILE,
    gestorAccount: DEFAULT_GESTOR_ACCOUNT,
    appSettings: DEFAULT_APP_SETTINGS,
    subscription: createDefaultSubscription(),
    teamMembers: [],
    classificadosDriveConfigs: {},
    visitantePremiumByKey: {},
    fornecedorPremiumByKey: {},
    fornecedorDriveConfigs: {},
    pendingSyncObraFields: {},
    pendingSyncWorkspace: false,
  };
}

function mergeRemoteSnapshot(
  prev: PersistedState,
  remote: RemoteWorkspaceSnapshot,
  userEmail?: string,
  userName?: string,
  authoritative = false,
  dirtyObraFields?: Map<string, Set<string>>,
  dirtyWorkspace = false
): PersistedState {
  const mappedRemoteProjects = remote.projects.map((proj, idx) => {
    const suffix = idx === 0 ? '' : String(idx + 1);
    const defAcc = createDefaultProjectAccounts(suffix);
    const defProf = createDefaultProjectProfiles();
    const localMatch = prev.projects.find((p) => p.id === proj.id);
    const candidateCode = normalizeObraCode(proj.codigoObra || localMatch?.codigoObra || '');
    const normalizedRemote: ObraProject = {
      ...proj,
      codigoObra: candidateCode.length === 5 ? candidateCode : generateObraCode(prev.projects.map((p) => p.codigoObra || '')),
      documentosCompra: Array.isArray(proj.documentosCompra) ? proj.documentosCompra : [],
      requisicoes: Array.isArray(proj.requisicoes) ? proj.requisicoes : [],
      galeriaFotos: Array.isArray(proj.galeriaFotos) ? proj.galeriaFotos : [],
      colaboradores: Array.isArray(proj.colaboradores) ? proj.colaboradores : [],
      faltasManuaisDiario: Array.isArray(proj.faltasManuaisDiario)
        ? proj.faltasManuaisDiario
        : [],
      diasParados: Array.isArray(proj.diasParados) ? proj.diasParados : [],
      viabilidadeConfig: {
        ...createDefaultViabilidadeConfig(),
        ...(proj.viabilidadeConfig || {}),
        lucroEtapaMetaValor: { ...(proj.viabilidadeConfig?.lucroEtapaMetaValor || {}) },
        lucroEtapaMetaPct: { ...(proj.viabilidadeConfig?.lucroEtapaMetaPct || {}) },
        maoDeObraEtapaOrcada: { ...(proj.viabilidadeConfig?.maoDeObraEtapaOrcada || {}) },
        maoDeObraEtapaPrevista: { ...(proj.viabilidadeConfig?.maoDeObraEtapaPrevista || {}) },
        maoDeObraEtapaPaga: { ...(proj.viabilidadeConfig?.maoDeObraEtapaPaga || {}) },
        materialEtapaEfetivo: { ...(proj.viabilidadeConfig?.materialEtapaEfetivo || {}) },
        outrosCustosEtapaPrevisto: { ...(proj.viabilidadeConfig?.outrosCustosEtapaPrevisto || {}) },
      },
      visitanteEmpresa: {
        ...createEmptyVisitanteEmpresa(),
        ...(proj.visitanteEmpresa || {}),
      },
      visitanteEnvios: Array.isArray(proj.visitanteEnvios) ? proj.visitanteEnvios : [],
      suporteMensagens: Array.isArray(proj.suporteMensagens) ? proj.suporteMensagens : [],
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

    const dirtyKeys = dirtyObraFields?.get(proj.id);
    if (!dirtyKeys || dirtyKeys.size === 0) return normalizedRemote;
    const localProj = prev.projects.find((p) => p.id === proj.id);
    if (!localProj) return normalizedRemote;
    if (dirtyKeys.has('__all__')) return localProj;

    const mergedProj = { ...normalizedRemote } as Record<string, unknown>;
    const localRecord = localProj as unknown as Record<string, unknown>;
    dirtyKeys.forEach((key) => {
      if (key in localRecord) {
        mergedProj[key] = localRecord[key];
      }
    });
    return mergedProj as unknown as ObraProject;
  });

  // Preserve locally created dirty obras not yet saved remotely
  const remoteIds = new Set(mappedRemoteProjects.map((p) => p.id));
  const extraLocalDirty = dirtyObraFields
    ? prev.projects.filter((p) => !remoteIds.has(p.id) && dirtyObraFields.has(p.id))
    : [];

  const projects =
    mappedRemoteProjects.length > 0
      ? [...mappedRemoteProjects, ...extraLocalDirty]
      : prev.projects;

  const activeProjectId =
    remote.activeProjectId && projects.some((p) => p.id === remote.activeProjectId)
      ? remote.activeProjectId
      : projects[0]?.id ?? prev.activeProjectId;

  if (dirtyWorkspace) {
    return {
      ...prev,
      projects,
    };
  }

  return {
    ...prev,
    projects,
    activeProjectId,
    permissions: remote.permissions
      ? {
          gestor: { ...DEFAULT_PERMISSIONS.gestor, ...remote.permissions.gestor, gerenciarPermissoes: true },
          construtor:
            typeof remote.permissions.construtor?.verClassificados === 'boolean'
              ? { ...DEFAULT_PERMISSIONS.construtor, ...remote.permissions.construtor }
                : {
                  ...DEFAULT_PERMISSIONS.construtor,
                  ...remote.permissions.construtor,
                  verCronograma: false,
                  verCompras: false,
                  gerenciarEquipe: false,
                  verClassificados: false,
                },
          cliente: { ...DEFAULT_PERMISSIONS.cliente, ...remote.permissions.cliente },
          visitante: { ...DEFAULT_PERMISSIONS.visitante, ...remote.permissions.visitante },
        }
      : prev.permissions,
    fornecedores: authoritative
      ? remote.fornecedores
      : remote.fornecedores.length > 0
        ? remote.fornecedores
        : prev.fornecedores,
    classificados: authoritative
      ? remote.classificados ?? prev.classificados
      : remote.classificados && remote.classificados.length > 0
        ? remote.classificados
        : prev.classificados,
    readAlertIds: authoritative
      ? remote.readAlertIds
      : remote.readAlertIds.length > 0
        ? remote.readAlertIds
        : prev.readAlertIds,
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
      password:
        remote.gestorAccount?.password ||
        prev.gestorAccount?.password ||
        '',
      role: 'gestor',
    },
    appSettings: {
      ...DEFAULT_APP_SETTINGS,
      ...(prev.appSettings || {}),
      ...(remote.appSettings || {}),
    },
    subscription: remote.subscription
      ? {
          ...(prev.subscription ?? createDefaultSubscription()),
          ...remote.subscription,
        }
      : prev.subscription ?? createDefaultSubscription(),
    teamMembers: Array.isArray(remote.teamMembers)
      ? remote.teamMembers
      : prev.teamMembers ?? [],
  };
}

function stripHeavyDataUri(val?: string): string {
  if (!val) return '';
  return val.startsWith('data:') && val.length > 8192 ? '' : val;
}

function sanitizeImageField(val?: string, stripHeavyMedia = false): string {
  const noPhotoData = rejectEmbeddedPhotoDataUri(val);
  if (!noPhotoData) return '';
  return stripHeavyMedia ? stripHeavyDataUri(noPhotoData) : noPhotoData;
}

function sanitizeStateForLocalStorage(
  state: PersistedState,
  stripHeavyMedia = false,
  stripPasswords = isSupabaseConfigured
): PersistedState {
  return {
    ...state,
    classificados: (state.classificados || []).map((c) => ({
      ...c,
      fotosUrls: (c.fotosUrls || []).map((u) => sanitizeImageField(u, stripHeavyMedia)).filter(Boolean),
    })),
    gestorProfile: state.gestorProfile
      ? { ...state.gestorProfile, avatarUrl: sanitizeImageField(state.gestorProfile.avatarUrl, stripHeavyMedia) }
      : state.gestorProfile,
    gestorAccount: state.gestorAccount
      ? { ...state.gestorAccount, password: stripPasswords ? '' : state.gestorAccount.password }
      : undefined,
    appSettings: state.appSettings
      ? {
          ...state.appSettings,
          propagandaHorizontal: state.appSettings.propagandaHorizontal
            ? {
                ...state.appSettings.propagandaHorizontal,
                imageDataUrl: sanitizeImageField(state.appSettings.propagandaHorizontal.imageDataUrl, stripHeavyMedia),
              }
            : undefined,
          propagandaHorizontal2: state.appSettings.propagandaHorizontal2
            ? {
                ...state.appSettings.propagandaHorizontal2,
                imageDataUrl: sanitizeImageField(state.appSettings.propagandaHorizontal2.imageDataUrl, stripHeavyMedia),
              }
            : undefined,
          propagandaHorizontal3: state.appSettings.propagandaHorizontal3
            ? {
                ...state.appSettings.propagandaHorizontal3,
                imageDataUrl: sanitizeImageField(state.appSettings.propagandaHorizontal3.imageDataUrl, stripHeavyMedia),
              }
            : undefined,
          propagandaHorizontal4: state.appSettings.propagandaHorizontal4
            ? {
                ...state.appSettings.propagandaHorizontal4,
                imageDataUrl: sanitizeImageField(state.appSettings.propagandaHorizontal4.imageDataUrl, stripHeavyMedia),
              }
            : undefined,
          propagandaVertical: state.appSettings.propagandaVertical
            ? {
                ...state.appSettings.propagandaVertical,
                imageDataUrl: sanitizeImageField(state.appSettings.propagandaVertical.imageDataUrl, stripHeavyMedia),
              }
            : undefined,
          propagandaVertical2: state.appSettings.propagandaVertical2
            ? {
                ...state.appSettings.propagandaVertical2,
                imageDataUrl: sanitizeImageField(state.appSettings.propagandaVertical2.imageDataUrl, stripHeavyMedia),
              }
            : undefined,
          propagandaFornecedores1: state.appSettings.propagandaFornecedores1
            ? {
                ...state.appSettings.propagandaFornecedores1,
                imageDataUrl: sanitizeImageField(state.appSettings.propagandaFornecedores1.imageDataUrl, stripHeavyMedia),
              }
            : undefined,
          propagandaFornecedores2: state.appSettings.propagandaFornecedores2
            ? {
                ...state.appSettings.propagandaFornecedores2,
                imageDataUrl: sanitizeImageField(state.appSettings.propagandaFornecedores2.imageDataUrl, stripHeavyMedia),
              }
            : undefined,
          propagandaVertical3: state.appSettings.propagandaVertical3
            ? {
                ...state.appSettings.propagandaVertical3,
                imageDataUrl: sanitizeImageField(state.appSettings.propagandaVertical3.imageDataUrl, stripHeavyMedia),
              }
            : undefined,
          propagandaVertical4: state.appSettings.propagandaVertical4
            ? {
                ...state.appSettings.propagandaVertical4,
                imageDataUrl: sanitizeImageField(state.appSettings.propagandaVertical4.imageDataUrl, stripHeavyMedia),
              }
            : undefined,
          propagandaClassificados5: state.appSettings.propagandaClassificados5
            ? {
                ...state.appSettings.propagandaClassificados5,
                imageDataUrl: sanitizeImageField(state.appSettings.propagandaClassificados5.imageDataUrl, stripHeavyMedia),
              }
            : undefined,
          propagandaClassificados6: state.appSettings.propagandaClassificados6
            ? {
                ...state.appSettings.propagandaClassificados6,
                imageDataUrl: sanitizeImageField(state.appSettings.propagandaClassificados6.imageDataUrl, stripHeavyMedia),
              }
            : undefined,
          propagandaClassificados7: state.appSettings.propagandaClassificados7
            ? {
                ...state.appSettings.propagandaClassificados7,
                imageDataUrl: sanitizeImageField(state.appSettings.propagandaClassificados7.imageDataUrl, stripHeavyMedia),
              }
            : undefined,
          propagandaClassificados8: state.appSettings.propagandaClassificados8
            ? {
                ...state.appSettings.propagandaClassificados8,
                imageDataUrl: sanitizeImageField(state.appSettings.propagandaClassificados8.imageDataUrl, stripHeavyMedia),
              }
            : undefined,
        }
      : state.appSettings,
    projects: state.projects.map((p) => ({
      ...p,
      capaUrl: sanitizeImageField(p.capaUrl, stripHeavyMedia) || COVER_IMAGE_URL,
      fotos: p.fotos.map((f) => ({ ...f, imageUrl: sanitizeImageField(f.imageUrl, stripHeavyMedia) })),
      galeriaFotos: (p.galeriaFotos || []).map((g) => ({
        ...g,
        imageUrl: sanitizeImageField(g.imageUrl, stripHeavyMedia),
      })),
      documentosCompra: (p.documentosCompra || []).map((d) => ({
        ...d,
        arquivoDataUrl: d.arquivoDataUrl
          ? sanitizeImageField(d.arquivoDataUrl, stripHeavyMedia) || undefined
          : undefined,
      })),
      requisicoes: (p.requisicoes || []).map((r) => ({
        ...r,
        assinaturaRequisitor:
          stripHeavyMedia && r.assinaturaRequisitor
            ? {
                ...r.assinaturaRequisitor,
                assinaturaDataUrl: stripHeavyDataUri(r.assinaturaRequisitor.assinaturaDataUrl),
              }
            : r.assinaturaRequisitor,
        anexosRecebimento: (r.anexosRecebimento || [])
          .map((a) => ({
            ...a,
            url: sanitizeImageField(a.url, stripHeavyMedia) || '',
          }))
          .filter((a) => Boolean(a.url)),
      })),
      assinaturas: stripHeavyMedia
        ? p.assinaturas.map((a) => ({ ...a, assinaturaDataUrl: stripHeavyDataUri(a.assinaturaDataUrl) }))
        : p.assinaturas,
      colaboradores: (p.colaboradores || []).map((c) => ({
        ...c,
        fotoUrl: c.fotoUrl ? sanitizeImageField(c.fotoUrl, stripHeavyMedia) || undefined : undefined,
      })),
      visitanteEnvios: (p.visitanteEnvios || []).map((v) => ({
        ...v,
        arquivoDataUrl: v.arquivoDataUrl
          ? sanitizeImageField(v.arquivoDataUrl, stripHeavyMedia) || undefined
          : undefined,
        fotosUrls: (v.fotosUrls || []).map((u) => sanitizeImageField(u, stripHeavyMedia)).filter(Boolean),
        assinaturaDigital:
          stripHeavyMedia && v.assinaturaDigital
            ? {
                ...v.assinaturaDigital,
                assinaturaDataUrl: stripHeavyDataUri(v.assinaturaDigital.assinaturaDataUrl),
              }
            : v.assinaturaDigital,
      })),
      projectProfiles: {
        construtor: {
          ...p.projectProfiles.construtor,
          avatarUrl: sanitizeImageField(p.projectProfiles.construtor?.avatarUrl, stripHeavyMedia),
        },
        cliente: {
          ...p.projectProfiles.cliente,
          avatarUrl: sanitizeImageField(p.projectProfiles.cliente?.avatarUrl, stripHeavyMedia),
        },
        visitante: {
          ...p.projectProfiles.visitante,
          avatarUrl: sanitizeImageField(p.projectProfiles.visitante?.avatarUrl, stripHeavyMedia),
        },
      },
      projectAccounts: {
        construtor: { ...p.projectAccounts.construtor, password: stripPasswords ? '' : p.projectAccounts.construtor.password },
        cliente: { ...p.projectAccounts.cliente, password: stripPasswords ? '' : p.projectAccounts.cliente.password },
        visitante: { ...p.projectAccounts.visitante, password: stripPasswords ? '' : p.projectAccounts.visitante.password },
      },
    })),
  };
}

function serializeDirtyObraFields(map: Map<string, Set<string>>): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  map.forEach((keys, obraId) => {
    if (keys.size > 0) {
      out[obraId] = Array.from(keys);
    }
  });
  return out;
}

function filterScopedDirtyObraFields(
  map: Map<string, Set<string>>,
  role: UserRole,
  projectId: string | null
): Map<string, Set<string>> {
  if (role === 'gestor') {
    const copy = new Map<string, Set<string>>();
    map.forEach((v, k) => copy.set(k, new Set(v)));
    return copy;
  }
  const scoped = new Map<string, Set<string>>();
  if (projectId && map.has(projectId)) {
    scoped.set(projectId, new Set(map.get(projectId)!));
  }
  return scoped;
}

export function useObraStore() {
  const [state, setState] = useState<PersistedState>(loadInitialState);
  const stateRef = useRef<PersistedState>(state);
  stateRef.current = state;

  const [supabaseUserId, setSupabaseUserId] = useState<string | null>(null);
  const [supabaseUserEmail, setSupabaseUserEmail] = useState<string | null>(null);
  const [activeWorkspaceId, setActiveWorkspaceId] = useState<string | null>(null);
  const [portalCloudActive, setPortalCloudActive] = useState<boolean>(false);
  const [realtimeConnected, setRealtimeConnected] = useState<boolean>(false);
  const [supabaseHealth, setSupabaseHealth] = useState<SupabaseHealthResult | null>(null);
  const [supabaseSyncState, setSupabaseSyncState] = useState<'idle' | 'syncing' | 'synced' | 'error'>('idle');
  const [supabaseLastSyncAt, setSupabaseLastSyncAt] = useState<string | null>(null);
  const [supabaseLastError, setSupabaseLastError] = useState<string | null>(null);
  const [upgradePrompt, setUpgradePrompt] = useState<UpgradeModalPayload | null>(null);
  const [localMutationSeq, setLocalMutationSeq] = useState<number>(() =>
    state.pendingSyncWorkspace ||
    (state.pendingSyncObraFields && Object.keys(state.pendingSyncObraFields).length > 0)
      ? 1
      : 0
  );
  const localMutationSeqRef = useRef<number>(localMutationSeq);

  const remoteHydratedRef = useRef<boolean>(false);
  const portalSessionTokenRef = useRef<string | null>(null);
  const authAccessTokenRef = useRef<string | null>(null);
  const dirtyObraIdsRef = useRef<Set<string>>(new Set());
  const dirtyObraFieldsRef = useRef<Map<string, Set<string>>>(new Map());
  const dirtyWorkspaceRef = useRef<boolean>(false);
  const knownRemoteObraIdsRef = useRef<Set<string>>(new Set());
  const dirtyInitializedRef = useRef<boolean>(false);
  const isSyncingRef = useRef<boolean>(false);
  const lastLocalSyncVersionRef = useRef<number>(0);
  const healthRef = useRef<SupabaseHealthResult | null>(null);
  healthRef.current = supabaseHealth;

  if (!dirtyInitializedRef.current) {
    dirtyInitializedRef.current = true;
    if (state.pendingSyncWorkspace) {
      dirtyWorkspaceRef.current = true;
    }
    if (state.pendingSyncObraFields) {
      Object.entries(state.pendingSyncObraFields).forEach(([obraId, keys]) => {
        if (Array.isArray(keys) && keys.length > 0) {
          dirtyObraIdsRef.current.add(obraId);
          dirtyObraFieldsRef.current.set(obraId, new Set(keys));
        }
      });
    }
  }

  const refreshSupabaseHealth = useCallback(async () => {
    const res = await checkSupabaseHealth();
    setSupabaseHealth(res);
    healthRef.current = res;
    if (res.workspaceId) {
      setActiveWorkspaceId(res.workspaceId);
    }
    if (res.error && !res.tablesReady) {
      setSupabaseLastError(res.error);
    } else if (!res.error) {
      setSupabaseLastError(null);
    }
    return res;
  }, []);

  const commitLocalState = useCallback(
    (
      updater: (prev: PersistedState) => PersistedState,
      dirty?: { obraId?: string | null; obraKeys?: string[]; workspace?: boolean }
    ) => {
      if (dirty?.obraId) {
        dirtyObraIdsRef.current.add(dirty.obraId);
        let keySet = dirtyObraFieldsRef.current.get(dirty.obraId);
        if (!keySet) {
          keySet = new Set<string>();
          dirtyObraFieldsRef.current.set(dirty.obraId, keySet);
        }
        if (dirty.obraKeys && dirty.obraKeys.length > 0) {
          dirty.obraKeys.forEach((k) => keySet!.add(k));
        } else {
          keySet.add('__all__');
        }
      }
      if (dirty?.workspace) {
        dirtyWorkspaceRef.current = true;
      }
      localMutationSeqRef.current += 1;

      const nextPendingWs = dirtyWorkspaceRef.current;
      const nextPendingObras = serializeDirtyObraFields(dirtyObraFieldsRef.current);

      setState((prev) => {
        const next: PersistedState = {
          ...updater(prev),
          pendingSyncWorkspace: nextPendingWs,
          pendingSyncObraFields: nextPendingObras,
        };
        stateRef.current = next;
        return next;
      });
      setLocalMutationSeq((n) => n + 1);
    },
    []
  );

  useEffect(() => {
    const stripPasswords = Boolean(
      isSupabaseConfigured && (portalCloudActive || supabaseHealth?.multiUserReady)
    );
    try {
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify(sanitizeStateForLocalStorage(state, false, stripPasswords))
      );
    } catch {
      try {
        window.localStorage.setItem(
          STORAGE_KEY,
          JSON.stringify(sanitizeStateForLocalStorage(state, true, stripPasswords))
        );
      } catch {
        // Ignore if browser completely blocks storage
      }
    }
  }, [state, portalCloudActive, supabaseHealth?.multiUserReady]);

  // Hydrate existing Supabase Auth session, check schema health, and load workspace on mount
  useEffect(() => {
    let active = true;
    const client = supabase;

    const boot = async () => {
      const health = await refreshSupabaseHealth();
      if (!active) return;

      if (!isSupabaseConfigured || !client) {
        remoteHydratedRef.current = true;
        return;
      }

      const { data } = await client.auth.getSession();
      const session = data.session;
      const user = session?.user;
      authAccessTokenRef.current = session?.access_token ?? null;

      if (!active) return;

      if (user) {
        setSupabaseUserId(user.id);
        setSupabaseUserEmail(user.email ?? null);
        const metaName =
          typeof user.user_metadata?.full_name === 'string' ? user.user_metadata.full_name : '';

        if (health.multiUserReady) {
          const snapRes = await fetchPortalSnapshotFromSupabase(null);
          if (!active) return;

          if (snapRes.ok && snapRes.snapshot) {
            if (snapRes.workspaceId || snapRes.snapshot.workspaceId) {
              setActiveWorkspaceId(snapRes.workspaceId || snapRes.snapshot.workspaceId || null);
            }
            if (typeof snapRes.snapshot.syncVersion === 'number') {
              lastLocalSyncVersionRef.current = snapRes.snapshot.syncVersion;
            }
            snapRes.snapshot.projects.forEach((p) => knownRemoteObraIdsRef.current.add(p.id));

            if (snapRes.snapshot.projects.length > 0) {
              setState((prev) => ({
                ...mergeRemoteSnapshot(
                  prev,
                  snapRes.snapshot!,
                  user.email,
                  metaName,
                  true,
                  dirtyObraFieldsRef.current,
                  dirtyWorkspaceRef.current
                ),
                loggedInRole: 'gestor',
                loggedInProjectId: null,
                activeRole: 'gestor',
              }));
              setSupabaseSyncState('synced');
              setSupabaseLastSyncAt(new Date().toISOString());
              if (dirtyObraIdsRef.current.size > 0 || dirtyWorkspaceRef.current) {
                localMutationSeqRef.current += 1;
                setLocalMutationSeq((n) => n + 1);
              }
            } else {
              // Empty remote for this owner: push all initial projects cleanly
              const curr = stateRef.current;
              if (curr.projects.length > 0) {
                curr.projects.forEach((p) => {
                  dirtyObraIdsRef.current.add(p.id);
                  dirtyObraFieldsRef.current.set(p.id, new Set(['__all__']));
                });
                dirtyWorkspaceRef.current = true;
                localMutationSeqRef.current += 1;
                setLocalMutationSeq((n) => n + 1);
              }
            }
            setPortalCloudActive(true);
          } else if (!health.workspaceInitialized) {
            const curr = stateRef.current;
            const claimRes = await claimInitialWorkspaceInSupabase(
              curr.gestorAccount?.username?.trim() || 'gestor',
              curr.gestorAccount?.password || '',
              curr.projects,
              {
                activeProjectId: curr.activeProjectId,
                permissions: curr.permissions,
                fornecedores: curr.fornecedores,
                classificados: curr.classificados,
                readAlertIds: curr.readAlertIds,
                gestorProfile: {
                  ...(curr.gestorProfile ?? DEFAULT_GESTOR_PROFILE),
                  email: curr.gestorProfile?.email || user.email || '',
                  nome: curr.gestorProfile?.nome || metaName,
                },
                appSettings: curr.appSettings ?? DEFAULT_APP_SETTINGS,
                teamMembers: curr.teamMembers ?? [],
              }
            );
            if (active && claimRes.ok && claimRes.snapshot) {
              if (claimRes.sessionToken) portalSessionTokenRef.current = claimRes.sessionToken;
              if (claimRes.workspaceId || claimRes.snapshot.workspaceId) {
                setActiveWorkspaceId(claimRes.workspaceId || claimRes.snapshot.workspaceId || null);
              }
              if (typeof claimRes.snapshot.syncVersion === 'number') {
                lastLocalSyncVersionRef.current = claimRes.snapshot.syncVersion;
              }
              claimRes.snapshot.projects.forEach((p) => knownRemoteObraIdsRef.current.add(p.id));
              dirtyObraIdsRef.current.clear();
              dirtyObraFieldsRef.current.clear();
              dirtyWorkspaceRef.current = false;
              setState((prev) => ({
                ...mergeRemoteSnapshot(prev, claimRes.snapshot!, user.email, metaName, true),
                pendingSyncWorkspace: false,
                pendingSyncObraFields: {},
                loggedInRole: 'gestor',
                loggedInProjectId: null,
                activeRole: 'gestor',
              }));
              setPortalCloudActive(true);
              setSupabaseSyncState('synced');
              setSupabaseLastSyncAt(new Date().toISOString());
            }
          }
        } else {
          const remote = await fetchWorkspaceFromSupabase(user.id);
          if (!active) return;
          if (remote) {
            remote.projects.forEach((p) => knownRemoteObraIdsRef.current.add(p.id));
          }
          setState((prev) => {
            const merged = remote
              ? mergeRemoteSnapshot(
                  prev,
                  remote,
                  user.email,
                  metaName,
                  false,
                  dirtyObraFieldsRef.current,
                  dirtyWorkspaceRef.current
                )
              : prev;
            return {
              ...merged,
              loggedInRole: prev.loggedInRole ?? 'gestor',
              activeRole: prev.loggedInRole ?? 'gestor',
            };
          });
        }
        remoteHydratedRef.current = true;
        return;
      }

      // No Supabase Auth user on reload: if v2_multiuser is active and no in-memory portal token exists,
      // require fresh verified sign-in so edits never sit disconnected after reload/update.
      if (health.multiUserReady && !portalSessionTokenRef.current) {
        setState((prev) =>
          prev.loggedInRole
            ? { ...prev, loggedInRole: null, loggedInProjectId: null }
            : prev
        );
      }
      remoteHydratedRef.current = true;
    };

    void boot();

    if (!client) {
      return () => {
        active = false;
      };
    }

    const { data: subscription } = client.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      authAccessTokenRef.current = session?.access_token ?? null;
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

  const flushDirtyToSupabase = useCallback(
    async (forceAll = false): Promise<SupabaseSyncResult> => {
      const health = healthRef.current ?? (await refreshSupabaseHealth());
      if (!health.configured) {
        return { ok: false, error: 'Supabase não configurado.' };
      }
      if (!health.tablesReady) {
        return { ok: false, missingTables: true, error: health.error || 'Tabelas pendentes no Supabase.' };
      }

      const snapshot = stateRef.current;

      // Legacy v1 path
      if (!health.multiUserReady) {
        if (!supabaseUserId) {
          return {
            ok: false,
            error: 'Execute o novo Script SQL no Supabase ou conecte sua conta de Gestor por e-mail.',
          };
        }
        isSyncingRef.current = true;
        setSupabaseSyncState('syncing');
        try {
          const res = await syncWorkspaceToSupabase(supabaseUserId, {
            projects: snapshot.projects,
            activeProjectId: snapshot.activeProjectId,
            permissions: snapshot.permissions,
            fornecedores: snapshot.fornecedores,
            classificados: snapshot.classificados,
            readAlertIds: snapshot.readAlertIds,
            gestorProfile: snapshot.gestorProfile ?? DEFAULT_GESTOR_PROFILE,
            gestorAccount: snapshot.gestorAccount ?? DEFAULT_GESTOR_ACCOUNT,
            appSettings: snapshot.appSettings ?? DEFAULT_APP_SETTINGS,
            teamMembers: snapshot.teamMembers ?? [],
          });
          if (res.ok) {
            snapshot.projects.forEach((p) => knownRemoteObraIdsRef.current.add(p.id));
            dirtyObraIdsRef.current.clear();
            dirtyObraFieldsRef.current.clear();
            dirtyWorkspaceRef.current = false;
            setState((prev) => ({
              ...prev,
              pendingSyncWorkspace: false,
              pendingSyncObraFields: {},
            }));
            setSupabaseSyncState('synced');
            setSupabaseLastSyncAt(new Date().toISOString());
            setSupabaseLastError(null);
          } else {
            setSupabaseSyncState('error');
            setSupabaseLastError(res.error || 'Erro ao sincronizar com Supabase.');
          }
          return res;
        } finally {
          isSyncingRef.current = false;
        }
      }

      // v2 Multi-User Synchronized Path (Gestor, Construtor, Cliente, Visitante)
      let token = portalSessionTokenRef.current;
      if (!supabaseUserId && !token) {
        if (!health.workspaceInitialized && snapshot.loggedInRole === 'gestor') {
          isSyncingRef.current = true;
          setSupabaseSyncState('syncing');
          try {
            const gAcc = snapshot.gestorAccount ?? DEFAULT_GESTOR_ACCOUNT;
            const gProf = snapshot.gestorProfile ?? DEFAULT_GESTOR_PROFILE;
            const claimRes = await claimInitialWorkspaceInSupabase(
              gAcc.username?.trim() || 'gestor',
              gAcc.password || '123',
              snapshot.projects,
              {
                activeProjectId: snapshot.activeProjectId,
                permissions: snapshot.permissions,
                fornecedores: snapshot.fornecedores,
                classificados: snapshot.classificados,
                readAlertIds: snapshot.readAlertIds,
                gestorProfile: gProf,
                appSettings: snapshot.appSettings ?? DEFAULT_APP_SETTINGS,
                teamMembers: snapshot.teamMembers ?? [],
              }
            );
            if (!claimRes.ok || !claimRes.snapshot) {
              const errMsg = claimRes.error || 'Não foi possível inicializar o workspace na nuvem.';
              setSupabaseSyncState('error');
              setSupabaseLastError(errMsg);
              return { ok: false, error: errMsg };
            }
            if (claimRes.sessionToken) {
              portalSessionTokenRef.current = claimRes.sessionToken;
              token = claimRes.sessionToken;
            }
            if (claimRes.workspaceId || claimRes.snapshot.workspaceId) {
              setActiveWorkspaceId(claimRes.workspaceId || claimRes.snapshot.workspaceId || null);
            }
            if (typeof claimRes.snapshot.syncVersion === 'number') {
              lastLocalSyncVersionRef.current = claimRes.snapshot.syncVersion;
            }
            claimRes.snapshot.projects.forEach((p) => knownRemoteObraIdsRef.current.add(p.id));
            dirtyObraIdsRef.current.clear();
            dirtyObraFieldsRef.current.clear();
            dirtyWorkspaceRef.current = false;
            setPortalCloudActive(true);
            setState((prev) => ({
              ...mergeRemoteSnapshot(prev, claimRes.snapshot!, undefined, undefined, true),
              pendingSyncWorkspace: false,
              pendingSyncObraFields: {},
            }));
            setSupabaseSyncState('synced');
            setSupabaseLastSyncAt(new Date().toISOString());
            setSupabaseLastError(null);
            await refreshSupabaseHealth();
            return { ok: true, syncVersion: lastLocalSyncVersionRef.current };
          } finally {
            isSyncingRef.current = false;
          }
        }
        return {
          ok: false,
          error:
            'Sessão local sem token da nuvem. Saia e entre novamente com seu usuário e senha para conectar e sincronizar em tempo real.',
        };
      }

      const obraIdsToSave = forceAll
        ? snapshot.loggedInRole && snapshot.loggedInRole !== 'gestor' && snapshot.loggedInProjectId
          ? [snapshot.loggedInProjectId]
          : snapshot.projects.map((p) => p.id)
        : Array.from(dirtyObraIdsRef.current);

      const shouldSaveWs = forceAll || dirtyWorkspaceRef.current;
      if (obraIdsToSave.length === 0 && !shouldSaveWs) {
        return { ok: true };
      }

      let waitTries = 0;
      while (isSyncingRef.current && waitTries < 25) {
        await new Promise((resolve) => window.setTimeout(resolve, 100));
        waitTries += 1;
      }

      isSyncingRef.current = true;
      setSupabaseSyncState('syncing');

      try {
        let highestVersion = lastLocalSyncVersionRef.current;

        if (shouldSaveWs) {
          const wsSeqBefore = localMutationSeqRef.current;
          const wsRes = await saveWorkspaceToSupabase(token, {
            activeProjectId: snapshot.activeProjectId,
            permissions: snapshot.permissions,
            fornecedores: snapshot.fornecedores,
            classificados: snapshot.classificados,
            readAlertIds: snapshot.readAlertIds,
            gestorProfile: snapshot.gestorProfile ?? DEFAULT_GESTOR_PROFILE,
            gestorAccount: snapshot.gestorAccount ?? DEFAULT_GESTOR_ACCOUNT,
            appSettings: snapshot.appSettings ?? DEFAULT_APP_SETTINGS,
            teamMembers: snapshot.teamMembers ?? [],
          });
          if (!wsRes.ok) {
            setSupabaseSyncState('error');
            setSupabaseLastError(wsRes.error || 'Erro ao salvar configurações no Supabase.');
            return wsRes;
          }
          if (localMutationSeqRef.current === wsSeqBefore) {
            dirtyWorkspaceRef.current = false;
          }
          if (wsRes.syncVersion && wsRes.syncVersion > highestVersion) {
            highestVersion = wsRes.syncVersion;
          }
        }

        for (const obraId of obraIdsToSave) {
          const proj = snapshot.projects.find((p) => p.id === obraId);
          if (!proj) {
            dirtyObraIdsRef.current.delete(obraId);
            dirtyObraFieldsRef.current.delete(obraId);
            continue;
          }
          const obSeqBefore = localMutationSeqRef.current;
          const changedKeys = forceAll
            ? undefined
            : Array.from(dirtyObraFieldsRef.current.get(obraId) ?? []);
          const allowPartial = !forceAll && knownRemoteObraIdsRef.current.has(obraId);

          const obRes = await saveObraToSupabase(token, proj, changedKeys, allowPartial);
          if (!obRes.ok) {
            setSupabaseSyncState('error');
            setSupabaseLastError(obRes.error || 'Erro ao salvar obra no Supabase.');
            return obRes;
          }
          knownRemoteObraIdsRef.current.add(obraId);
          if (localMutationSeqRef.current === obSeqBefore) {
            dirtyObraIdsRef.current.delete(obraId);
            dirtyObraFieldsRef.current.delete(obraId);
          }
          if (obRes.syncVersion && obRes.syncVersion > highestVersion) {
            highestVersion = obRes.syncVersion;
          }
        }

        const nextPendingWs = dirtyWorkspaceRef.current;
        const nextPendingObras = serializeDirtyObraFields(dirtyObraFieldsRef.current);
        setState((prev) => ({
          ...prev,
          pendingSyncWorkspace: nextPendingWs,
          pendingSyncObraFields: nextPendingObras,
        }));

        lastLocalSyncVersionRef.current = highestVersion;
        setSupabaseSyncState('synced');
        setSupabaseLastSyncAt(new Date().toISOString());
        setSupabaseLastError(null);
        return { ok: true, syncVersion: highestVersion };
      } finally {
        isSyncingRef.current = false;
      }
    },
    [refreshSupabaseHealth, supabaseUserId]
  );

  // Sync dirty mutations rapidly (250ms debounce)
  useEffect(() => {
    if (!isSupabaseConfigured || !remoteHydratedRef.current || localMutationSeq === 0) return;
    if (!supabaseUserId && !portalSessionTokenRef.current) return;

    const timer = window.setTimeout(() => {
      void flushDirtyToSupabase(false);
    }, 250);

    return () => window.clearTimeout(timer);
  }, [localMutationSeq, supabaseUserId, portalCloudActive, flushDirtyToSupabase]);

  // Keepalive flush on tab hide / page refresh / unload so recent edits are never lost
  useEffect(() => {
    const handleFlushUnload = () => {
      if (!isSupabaseConfigured || !healthRef.current?.multiUserReady) return;
      if (!supabaseUserId && !portalSessionTokenRef.current) return;

      const snapshot = stateRef.current;
      if (dirtyWorkspaceRef.current) {
        flushWorkspaceKeepaliveToSupabase(
          portalSessionTokenRef.current,
          authAccessTokenRef.current,
          {
            activeProjectId: snapshot.activeProjectId,
            permissions: snapshot.permissions,
            fornecedores: snapshot.fornecedores,
            classificados: snapshot.classificados,
            readAlertIds: snapshot.readAlertIds,
            gestorProfile: snapshot.gestorProfile ?? DEFAULT_GESTOR_PROFILE,
            gestorAccount: snapshot.gestorAccount ?? DEFAULT_GESTOR_ACCOUNT,
            appSettings: snapshot.appSettings ?? DEFAULT_APP_SETTINGS,
            teamMembers: snapshot.teamMembers ?? [],
          }
        );
      }
      for (const obraId of Array.from(dirtyObraIdsRef.current)) {
        const proj = snapshot.projects.find((p) => p.id === obraId);
        if (proj) {
          const changedKeys = Array.from(dirtyObraFieldsRef.current.get(obraId) ?? []);
          const allowPartial = knownRemoteObraIdsRef.current.has(obraId);
          flushObraKeepaliveToSupabase(
            portalSessionTokenRef.current,
            authAccessTokenRef.current,
            proj,
            changedKeys,
            allowPartial
          );
        }
      }
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        handleFlushUnload();
      }
    };

    window.addEventListener('pagehide', handleFlushUnload);
    window.addEventListener('beforeunload', handleFlushUnload);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('pagehide', handleFlushUnload);
      window.removeEventListener('beforeunload', handleFlushUnload);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [supabaseUserId]);

  // Real-time multi-user sync subscription (sync_events) + focus/20s lightweight fallback
  useEffect(() => {
    if (!isSupabaseConfigured || !supabaseHealth?.multiUserReady) {
      setRealtimeConnected(false);
      return;
    }
    if (!supabaseUserId && !portalCloudActive) {
      setRealtimeConnected(false);
      return;
    }

    let active = true;
    let pullTimer: number | null = null;
    const pullLatest = async () => {
      if (!active) return;
      if (isSyncingRef.current) {
        pullTimer = window.setTimeout(() => void pullLatest(), 250);
        return;
      }
      const res = await fetchPortalSnapshotFromSupabase(portalSessionTokenRef.current);
      if (!active) return;
      if (res.ok && res.snapshot) {
        if (res.workspaceId || res.snapshot.workspaceId) {
          setActiveWorkspaceId(res.workspaceId || res.snapshot.workspaceId || null);
        }
        if (typeof res.snapshot.syncVersion === 'number') {
          lastLocalSyncVersionRef.current = res.snapshot.syncVersion;
        }
        res.snapshot.projects.forEach((p) => knownRemoteObraIdsRef.current.add(p.id));
        setState((prev) =>
          mergeRemoteSnapshot(
            prev,
            res.snapshot!,
            undefined,
            undefined,
            true,
            dirtyObraFieldsRef.current,
            dirtyWorkspaceRef.current
          )
        );
        setSupabaseSyncState('synced');
        setSupabaseLastSyncAt(new Date().toISOString());
      }
    };

    const checkForRemoteUpdates = async () => {
      if (!active || isSyncingRef.current) return;
      if (dirtyObraIdsRef.current.size > 0 || dirtyWorkspaceRef.current) {
        await flushDirtyToSupabase(false);
      }
      const h = await checkSupabaseHealth();
      if (!active) return;
      if (
        typeof h.syncVersion === 'number' &&
        h.syncVersion > lastLocalSyncVersionRef.current &&
        !isSyncingRef.current
      ) {
        await pullLatest();
      }
    };

    const handleFocusOrVisible = () => {
      if (document.visibilityState === 'visible') {
        void checkForRemoteUpdates();
      }
    };

    window.addEventListener('focus', handleFocusOrVisible);
    document.addEventListener('visibilitychange', handleFocusOrVisible);
    const pollId = window.setInterval(() => void checkForRemoteUpdates(), 20000);

    const unsubscribe = subscribeWorkspaceRealtime(
      (evt) => {
        if (evt.version > lastLocalSyncVersionRef.current) {
          if (pullTimer) window.clearTimeout(pullTimer);
          pullTimer = window.setTimeout(() => void pullLatest(), 120);
        }
      },
      (connected) => setRealtimeConnected(connected),
      activeWorkspaceId || supabaseHealth?.workspaceId || 'default'
    );

    return () => {
      active = false;
      if (pullTimer) window.clearTimeout(pullTimer);
      window.clearInterval(pollId);
      window.removeEventListener('focus', handleFocusOrVisible);
      document.removeEventListener('visibilitychange', handleFocusOrVisible);
      unsubscribe();
      setRealtimeConnected(false);
    };
  }, [
    supabaseHealth?.multiUserReady,
    supabaseHealth?.workspaceId,
    activeWorkspaceId,
    supabaseUserId,
    portalCloudActive,
    flushDirtyToSupabase,
  ]);

  const syncNowToSupabase = useCallback(async () => {
    const res = await flushDirtyToSupabase(true);
    if (res.ok) {
      const health = healthRef.current;
      if (health?.multiUserReady && (supabaseUserId || portalSessionTokenRef.current)) {
        const snapRes = await fetchPortalSnapshotFromSupabase(portalSessionTokenRef.current);
        if (snapRes.ok && snapRes.snapshot) {
          if (snapRes.workspaceId || snapRes.snapshot.workspaceId) {
            setActiveWorkspaceId(snapRes.workspaceId || snapRes.snapshot.workspaceId || null);
          }
          if (typeof snapRes.snapshot.syncVersion === 'number') {
            lastLocalSyncVersionRef.current = snapRes.snapshot.syncVersion;
          }
          snapRes.snapshot.projects.forEach((p) => knownRemoteObraIdsRef.current.add(p.id));
          setState((prev) =>
            mergeRemoteSnapshot(
              prev,
              snapRes.snapshot!,
              undefined,
              undefined,
              true,
              dirtyObraFieldsRef.current,
              dirtyWorkspaceRef.current
            )
          );
        }
      }
    }
    return res;
  }, [flushDirtyToSupabase, supabaseUserId]);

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

  const subscription: SubscriptionState = useMemo(
    () => state.subscription ?? createDefaultSubscription(),
    [state.subscription]
  );

  const teamMembers: TeamMemberInvite[] = useMemo(
    () => state.teamMembers ?? [],
    [state.teamMembers]
  );

  const subscriptionActive = useMemo(
    () => isSubscriptionActive(subscription),
    [subscription]
  );

  const usageCounts = useMemo(
    () => computeUsageCounts(state.projects, teamMembers),
    [state.projects, teamMembers]
  );

  const hasFeature = useCallback(
    (feature: SubscriptionFeatureKey) => hasPlanFeature(subscription, feature),
    [subscription]
  );

  const openUpgradeModal = useCallback((payload: UpgradeModalPayload) => {
    setUpgradePrompt(payload);
  }, []);

  const openFeatureUpgradeModal = useCallback(
    (feature: SubscriptionFeatureKey) => {
      const meta = FEATURE_META[feature];
      const minPlan = getMinimumPlanForFeature(feature);
      setUpgradePrompt({
        reason: 'feature_locked',
        feature,
        title: `${meta.label} bloqueado no ${getPlanDisplayName(subscription.planTier)}`,
        description: `${meta.description} Disponível a partir do ${PLAN_CONFIGS[minPlan].name} (${PLAN_CONFIGS[minPlan].priceFormatted}/mês).`,
        recommendedPlan: minPlan,
      });
    },
    [subscription.planTier]
  );

  const closeUpgradeModal = useCallback(() => {
    setUpgradePrompt(null);
  }, []);

  const updateActiveProject = useCallback(
    (updater: (proj: ObraProject) => ObraProject, obraKeys?: string[]) => {
      const curr = stateRef.current;
      const currSub = curr.subscription ?? createDefaultSubscription();
      if (!isSubscriptionActive(currSub)) {
        setUpgradePrompt({
          reason: 'inactive_subscription',
          title: 'Assinatura Inativa ou Pendente',
          description:
            'Regularize sua assinatura para editar dados da obra. Seus registros e fotos permanecem salvos com segurança.',
          recommendedPlan: currSub.planTier === 'none' ? 'bronze' : currSub.planTier,
        });
        return;
      }

      const targetId =
        curr.loggedInRole && curr.loggedInRole !== 'gestor' && curr.loggedInProjectId
          ? curr.loggedInProjectId
          : curr.activeProjectId;

      commitLocalState(
        (prev) => {
          const prevTargetId =
            prev.loggedInRole && prev.loggedInRole !== 'gestor' && prev.loggedInProjectId
              ? prev.loggedInProjectId
              : prev.activeProjectId;
          return {
            ...prev,
            projects: prev.projects.map((p) => (p.id === prevTargetId ? updater(p) : p)),
          };
        },
        { obraId: targetId, obraKeys }
      );
    },
    [commitLocalState]
  );

  const setActiveProjectId = useCallback(
    (id: string) => {
      commitLocalState(
        (prev) => {
          if (prev.loggedInRole && prev.loggedInRole !== 'gestor') {
            return prev;
          }
          return { ...prev, activeProjectId: id };
        },
        { workspace: true }
      );
    },
    [commitLocalState]
  );

  const createProject = useCallback(
    (data: Partial<ObraProject>): ObraProject | null => {
      const curr = stateRef.current;
      const currSub = curr.subscription ?? createDefaultSubscription();
      const gate = checkCanCreateOrActivateProject(currSub, curr.projects, 'create');
      if (!gate.allowed) {
        setUpgradePrompt(gate.upgrade);
        return null;
      }

      const suffix = String(curr.projects.length + 1);
      const safeData: Partial<ObraProject> = {
        ...data,
        ...(data.capaUrl !== undefined
          ? { capaUrl: rejectEmbeddedPhotoDataUri(data.capaUrl) || COVER_IMAGE_URL }
          : {}),
      };
      const existingCodes = curr.projects.map((p) => p.codigoObra || '');
      const newProj = createEmptyProject(safeData, suffix, existingCodes);
      commitLocalState(
        (prev) => ({
          ...prev,
          projects: [...prev.projects, newProj],
          activeProjectId: newProj.id,
        }),
        { obraId: newProj.id, obraKeys: ['__all__'], workspace: true }
      );
      return newProj;
    },
    [commitLocalState]
  );

  const updateProjectDetails = useCallback(
    (patch: Partial<ObraProject>) => {
      const changedKeys = Object.keys(patch);
      const shouldSyncLaborBudget =
        patch.custoEstimadoMaoDeObra !== undefined ||
        typeof patch.orcamentoTotalPrevisto === 'number' ||
        typeof patch.areaTotalPrevista === 'number' ||
        patch.etapas !== undefined;
      [
        'etapas',
        'orcamentoTotalPrevisto',
        'valorPorM2Previsto',
        'valorM2MaoDeObraContrato',
        'custosAdicionais',
        'custoEstimadoMaoDeObra',
        'percentualMaoDeObra',
        'custoEstimadoMateriais',
        'percentualMateriais',
        'outrosCustosPrevistos',
        'viabilidadeConfig',
      ].forEach((k) => {
        if (!changedKeys.includes(k)) changedKeys.push(k);
      });

      updateActiveProject((p) => {
        const nextTotal =
          typeof patch.orcamentoTotalPrevisto === 'number'
            ? roundTwo(Math.max(0, patch.orcamentoTotalPrevisto))
            : p.orcamentoTotalPrevisto;
        const nextArea =
          typeof patch.areaTotalPrevista === 'number'
            ? roundTwo(Math.max(0, patch.areaTotalPrevista))
            : p.areaTotalPrevista || 0;

        let nextEtapas = patch.etapas ?? p.etapas;

        if (!patch.etapas && typeof patch.orcamentoTotalPrevisto === 'number') {
          const hasExplicitStageBreakdown = p.etapas.some(
            (e) =>
              typeof e.valorMaoDeObra === 'number' ||
              typeof e.valorMaterial === 'number' ||
              typeof e.valorOutrosCustos === 'number'
          );
          const prevSumOrcado = roundTwo(
            p.etapas.reduce((acc, e) => acc + Math.max(0, e.valorOrcado || 0), 0)
          );
          const prevAlignedWithTotal =
            prevSumOrcado <= 0 ||
            (p.orcamentoTotalPrevisto > 0 &&
              Math.abs(prevSumOrcado - p.orcamentoTotalPrevisto) < 1);

          if (!hasExplicitStageBreakdown && prevAlignedWithTotal) {
            nextEtapas = p.etapas.map((e) =>
              typeof e.percentualOrcamento === 'number' && e.percentualOrcamento > 0
                ? {
                    ...e,
                    valorOrcado: roundTwo((nextTotal * e.percentualOrcamento) / 100),
                  }
                : e
            );
          } else if (nextTotal > 0) {
            nextEtapas = p.etapas.map((e) => ({
              ...e,
              percentualOrcamento:
                (e.valorOrcado || 0) > 0
                  ? roundTwo(((e.valorOrcado || 0) / nextTotal) * 100)
                  : e.percentualOrcamento,
            }));
          }
        }

        const hasExistingStageMo = nextEtapas.some(
          (e) => typeof e.valorMaoDeObra === 'number' && e.valorMaoDeObra > 0
        );
        const hasExistingStageMat = nextEtapas.some(
          (e) => typeof e.valorMaterial === 'number' && e.valorMaterial > 0
        );

        const nextLaborCost =
          patch.custoEstimadoMaoDeObra !== undefined
            ? roundTwo(Math.max(0, patch.custoEstimadoMaoDeObra))
            : typeof patch.orcamentoTotalPrevisto === 'number' &&
                !(typeof p.custoEstimadoMaoDeObra === 'number' && p.custoEstimadoMaoDeObra > 0) &&
                !hasExistingStageMo &&
                typeof p.percentualMaoDeObra === 'number' &&
                p.percentualMaoDeObra > 0
              ? roundTwo((nextTotal * p.percentualMaoDeObra) / 100)
              : p.custoEstimadoMaoDeObra;

        const nextMaterialCost =
          patch.custoEstimadoMateriais !== undefined
            ? roundTwo(Math.max(0, patch.custoEstimadoMateriais))
            : typeof patch.orcamentoTotalPrevisto === 'number' &&
                !(typeof p.custoEstimadoMateriais === 'number' && p.custoEstimadoMateriais > 0) &&
                !hasExistingStageMat &&
                typeof p.percentualMateriais === 'number' &&
                p.percentualMateriais > 0
              ? roundTwo((nextTotal * p.percentualMateriais) / 100)
              : p.custoEstimadoMateriais;

        if (!patch.etapas && patch.custoEstimadoMaoDeObra !== undefined && hasExistingStageMo && nextEtapas.length > 0) {
          const sumStageMo = nextEtapas.reduce(
            (s, e) => s + Math.max(0, e.valorMaoDeObra || 0),
            0
          );
          const targetMo = Math.max(0, nextLaborCost ?? 0);
          nextEtapas = nextEtapas.map((etp) => {
            const weight =
              sumStageMo > 0 ? Math.max(0, etp.valorMaoDeObra || 0) / sumStageMo : 1 / nextEtapas.length;
            const stageMo = targetMo > 0 ? roundTwo(targetMo * weight) : 0;
            const stageMat = Math.max(0, etp.valorMaterial ?? 0);
            const stageOutros = Math.max(0, etp.valorOutrosCustos ?? 0);
            const nextStageTotal = roundTwo(stageMo + stageMat + stageOutros);
            return {
              ...etp,
              valorMaoDeObra: targetMo > 0 ? stageMo : undefined,
              valorOrcado:
                nextStageTotal > 0 || targetMo === 0 ? nextStageTotal : etp.valorOrcado,
            };
          });
        }

        if (!patch.etapas && patch.custoEstimadoMateriais !== undefined && hasExistingStageMat && nextEtapas.length > 0) {
          const sumStageMat = nextEtapas.reduce(
            (s, e) => s + Math.max(0, e.valorMaterial || 0),
            0
          );
          const targetMat = Math.max(0, nextMaterialCost ?? 0);
          nextEtapas = nextEtapas.map((etp) => {
            const weight =
              sumStageMat > 0 ? Math.max(0, etp.valorMaterial || 0) / sumStageMat : 1 / nextEtapas.length;
            const stageMat = targetMat > 0 ? roundTwo(targetMat * weight) : 0;
            const stageMo = Math.max(0, etp.valorMaoDeObra ?? 0);
            const stageOutros = Math.max(0, etp.valorOutrosCustos ?? 0);
            const nextStageTotal = roundTwo(stageMo + stageMat + stageOutros);
            return {
              ...etp,
              valorMaterial: targetMat > 0 ? stageMat : undefined,
              valorOrcado:
                nextStageTotal > 0 || targetMat === 0 ? nextStageTotal : etp.valorOrcado,
            };
          });
        }

        const nextLaborPct =
          patch.percentualMaoDeObra !== undefined
            ? patch.percentualMaoDeObra
            : nextTotal > 0 && typeof nextLaborCost === 'number'
              ? roundTwo((nextLaborCost / nextTotal) * 100)
              : p.percentualMaoDeObra;

        const nextMaterialPct =
          patch.percentualMateriais !== undefined
            ? patch.percentualMateriais
            : nextTotal > 0 && typeof nextMaterialCost === 'number'
              ? roundTwo((nextMaterialCost / nextTotal) * 100)
              : p.percentualMateriais;

        const nextValorPorM2Previsto =
          patch.valorPorM2Previsto !== undefined
            ? patch.valorPorM2Previsto
            : nextArea > 0 && nextTotal > 0
              ? roundTwo(nextTotal / nextArea)
              : p.valorPorM2Previsto;

        const nextValorM2MaoDeObraContrato =
          patch.valorM2MaoDeObraContrato !== undefined
            ? patch.valorM2MaoDeObraContrato
            : nextArea > 0 && typeof nextLaborCost === 'number'
              ? roundTwo(nextLaborCost / nextArea)
              : p.valorM2MaoDeObraContrato;

        const baseCfg = {
          ...createDefaultViabilidadeConfig(),
          ...(p.viabilidadeConfig ?? {}),
          ...(patch.viabilidadeConfig ?? {}),
        };

        let nextStageMoMap = { ...(baseCfg.maoDeObraEtapaOrcada || {}) };
        if (patch.etapas || (!patch.etapas && patch.custoEstimadoMaoDeObra !== undefined)) {
          const updatedMap: Record<string, number> = {};
          nextEtapas.forEach((etp) => {
            if (typeof etp.valorMaoDeObra === 'number' && etp.valorMaoDeObra > 0) {
              updatedMap[etp.id] = roundTwo(etp.valorMaoDeObra);
            }
          });
          nextStageMoMap = updatedMap;
        }

        const nextViabilidadeConfig: ViabilidadeConfig | undefined =
          shouldSyncLaborBudget || patch.viabilidadeConfig !== undefined
            ? {
                ...baseCfg,
                ...(typeof nextLaborCost === 'number' ? { maoDeObraTotalOrcada: nextLaborCost } : {}),
                maoDeObraEtapaOrcada: nextStageMoMap,
              }
            : p.viabilidadeConfig;

        const nextAportesRecebidosManual =
          'aportesRecebidosManual' in patch
            ? patch.aportesRecebidosManual === null
              ? undefined
              : typeof patch.aportesRecebidosManual === 'number' &&
                  Number.isFinite(patch.aportesRecebidosManual)
                ? roundTwo(Math.max(0, patch.aportesRecebidosManual))
                : p.aportesRecebidosManual
            : p.aportesRecebidosManual;

        const nextCapaUrl =
          patch.capaUrl !== undefined
            ? rejectEmbeddedPhotoDataUri(patch.capaUrl) || p.capaUrl
            : p.capaUrl;

        return {
          ...p,
          ...patch,
          capaUrl: nextCapaUrl,
          aportesRecebidosManual: nextAportesRecebidosManual,
          etapas: nextEtapas,
          orcamentoTotalPrevisto: nextTotal,
          valorPorM2Previsto: nextValorPorM2Previsto,
          valorM2MaoDeObraContrato: nextValorM2MaoDeObraContrato,
          custoEstimadoMaoDeObra: nextLaborCost,
          percentualMaoDeObra: nextLaborPct,
          custoEstimadoMateriais: nextMaterialCost,
          percentualMateriais: nextMaterialPct,
          ...(nextViabilidadeConfig ? { viabilidadeConfig: nextViabilidadeConfig } : {}),
        };
      }, changedKeys);
    },
    [updateActiveProject]
  );

  const updateProjectGoogleDrive = useCallback(
    (config: GoogleDriveProjectConfig | undefined) => {
      if (currentRole !== 'gestor') return;
      updateActiveProject(
        (p) => ({
          ...p,
          googleDriveConfig: config,
        }),
        ['googleDriveConfig']
      );
    },
    [currentRole, updateActiveProject]
  );

  const toggleArchiveProject = useCallback(
    (id: string): { ok: boolean } => {
      const curr = stateRef.current;
      const currSub = curr.subscription ?? createDefaultSubscription();
      const target = curr.projects.find((p) => p.id === id);
      if (!target) return { ok: false };

      const nextArchived = !target.arquivada;
      const gate = nextArchived
        ? checkCanArchiveProject(currSub, curr.projects)
        : checkCanCreateOrActivateProject(currSub, curr.projects, 'unarchive');
      if (!gate.allowed) {
        setUpgradePrompt(gate.upgrade);
        return { ok: false };
      }

      commitLocalState(
        (prev) => {
          const prevTarget = prev.projects.find((p) => p.id === id);
          if (!prevTarget) return prev;
          const prevNextArchived = !prevTarget.arquivada;
          const updatedProjects = prev.projects.map((p) =>
            p.id === id
              ? {
                  ...p,
                  arquivada: prevNextArchived,
                  arquivadaEm: prevNextArchived ? new Date().toISOString() : undefined,
                }
              : p
          );
          let nextActiveId = prev.activeProjectId;
          if (prevNextArchived && prev.activeProjectId === id) {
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
        },
        { obraId: id, obraKeys: ['arquivada', 'arquivadaEm'], workspace: true }
      );
      return { ok: true };
    },
    [commitLocalState]
  );

  const deleteProject = useCallback(
    (id: string) => {
      dirtyObraIdsRef.current.delete(id);
      dirtyObraFieldsRef.current.delete(id);
      knownRemoteObraIdsRef.current.delete(id);
      if (healthRef.current?.multiUserReady && (supabaseUserId || portalSessionTokenRef.current)) {
        void deleteObraViaRpcFromSupabase(portalSessionTokenRef.current, id);
      } else if (supabaseUserId) {
        void deleteObraFromSupabase(supabaseUserId, id);
      }

      const remainingNow = stateRef.current.projects.filter((p) => p.id !== id);
      if (remainingNow.length === 0) {
        const fresh = createEmptyProject();
        commitLocalState(
          (prev) => ({
            ...prev,
            projects: [fresh],
            activeProjectId: fresh.id,
          }),
          { obraId: fresh.id, obraKeys: ['__all__'], workspace: true }
        );
        return;
      }

      commitLocalState(
        (prev) => {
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
        },
        { workspace: true }
      );
    },
    [supabaseUserId, commitLocalState]
  );

  const togglePermission = useCallback(
    (role: UserRole, perm: PermissionKey) => {
      if (role === 'gestor' && perm === 'gerenciarPermissoes') return;
      commitLocalState(
        (prev) => ({
          ...prev,
          permissions: {
            ...prev.permissions,
            [role]: {
              ...prev.permissions[role],
              [perm]: !prev.permissions[role][perm],
            },
          },
        }),
        { workspace: true }
      );
    },
    [commitLocalState]
  );

  const resetPermissions = useCallback(() => {
    commitLocalState(
      (prev) => ({ ...prev, permissions: DEFAULT_PERMISSIONS }),
      { workspace: true }
    );
  }, [commitLocalState]);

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
      expectedRole?: UserRole,
      obraCode?: string
    ): Promise<{ ok: boolean; error?: string; role?: UserRole; projectId?: string }> => {
      const normalized = identifier.trim().toLowerCase();
      const identDigits = onlyDigits(identifier);
      const cleanObraCode = normalizeObraCode(obraCode || '');
      const isProjectRole = Boolean(expectedRole && expectedRole !== 'gestor');

      if (isProjectRole && cleanObraCode.length !== 5) {
        return {
          ok: false,
          error: 'Informe o código da obra com 5 dígitos fornecido pelo gestor.',
        };
      }
      if (!normalized || !password) {
        return {
          ok: false,
          error:
            expectedRole === 'gestor'
              ? 'Informe e-mail, celular, CPF ou usuário e sua senha.'
              : 'Informe o CPF/CNPJ cadastrado e a senha criada pelo gestor.',
        };
      }
      if (isProjectRole && identDigits.length !== 11 && identDigits.length !== 14) {
        return {
          ok: false,
          error: 'Informe um CPF (11 dígitos) ou CNPJ (14 dígitos) válido.',
        };
      }

      const health = healthRef.current ?? (await refreshSupabaseHealth());

      // 0. If Supabase is configured and identifier is an email, try Supabase Auth for Gestor
      if (isSupabaseConfigured && normalized.includes('@') && (!expectedRole || expectedRole === 'gestor')) {
        const sbRes = await signInSupabaseEmail(identifier, password);
        if (sbRes.user) {
          const user = sbRes.user;
          setSupabaseUserId(user.id);
          setSupabaseUserEmail(user.email ?? identifier.trim());
          const metaName =
            typeof user.user_metadata?.full_name === 'string' ? user.user_metadata.full_name : '';

          // If already logged in as Gestor locally/portal and linking email in Settings, attach auth.uid() cleanly
          if (health.multiUserReady && portalSessionTokenRef.current) {
            await linkAuthOwnerInSupabase(portalSessionTokenRef.current);
          }

          if (health.multiUserReady) {
            const snapRes = await fetchPortalSnapshotFromSupabase(portalSessionTokenRef.current);
            if (snapRes.ok && snapRes.snapshot) {
              if (snapRes.workspaceId || snapRes.snapshot.workspaceId) {
                setActiveWorkspaceId(snapRes.workspaceId || snapRes.snapshot.workspaceId || null);
              }
              if (!health.hasGestorPassword && password.trim().length >= 3) {
                void changeOwnPasswordInSupabase(null, '', password.trim());
              }
              if (typeof snapRes.snapshot.syncVersion === 'number') {
                lastLocalSyncVersionRef.current = snapRes.snapshot.syncVersion;
              }
              snapRes.snapshot.projects.forEach((p) => knownRemoteObraIdsRef.current.add(p.id));
              setState((prev) => ({
                ...mergeRemoteSnapshot(
                  prev,
                  snapRes.snapshot!,
                  user.email,
                  metaName,
                  true,
                  dirtyObraFieldsRef.current,
                  dirtyWorkspaceRef.current
                ),
                gestorProfile: {
                  ...DEFAULT_GESTOR_PROFILE,
                  ...(prev.gestorProfile ?? {}),
                  ...(snapRes.snapshot!.gestorProfile ?? {}),
                  email: snapRes.snapshot!.gestorProfile?.email || user.email || identifier.trim(),
                  nome: snapRes.snapshot!.gestorProfile?.nome || metaName,
                },
                loggedInRole: 'gestor',
                loggedInProjectId: null,
                activeRole: 'gestor',
              }));
              setPortalCloudActive(true);
              setSupabaseSyncState('synced');
              setSupabaseLastSyncAt(new Date().toISOString());
              remoteHydratedRef.current = true;
              if (dirtyObraIdsRef.current.size > 0 || dirtyWorkspaceRef.current) {
                localMutationSeqRef.current += 1;
                setLocalMutationSeq((n) => n + 1);
              }
              return { ok: true, role: 'gestor' };
            }

            if (!health.workspaceInitialized || !health.hasGestorPassword) {
              const curr = stateRef.current;
              const claimRes = await claimInitialWorkspaceInSupabase(
                curr.gestorAccount?.username?.trim() || 'gestor',
                password,
                curr.projects,
                {
                  activeProjectId: curr.activeProjectId,
                  permissions: curr.permissions,
                  fornecedores: curr.fornecedores,
                  readAlertIds: curr.readAlertIds,
                  gestorProfile: {
                    ...(curr.gestorProfile ?? DEFAULT_GESTOR_PROFILE),
                    email: curr.gestorProfile?.email || user.email || identifier.trim(),
                    nome: curr.gestorProfile?.nome || metaName,
                  },
                  appSettings: curr.appSettings ?? DEFAULT_APP_SETTINGS,
                }
              );
              if (claimRes.ok && claimRes.snapshot) {
                if (claimRes.sessionToken) portalSessionTokenRef.current = claimRes.sessionToken;
                if (claimRes.workspaceId || claimRes.snapshot.workspaceId) {
                  setActiveWorkspaceId(claimRes.workspaceId || claimRes.snapshot.workspaceId || null);
                }
                if (typeof claimRes.snapshot.syncVersion === 'number') {
                  lastLocalSyncVersionRef.current = claimRes.snapshot.syncVersion;
                }
                claimRes.snapshot.projects.forEach((p) => knownRemoteObraIdsRef.current.add(p.id));
                dirtyObraIdsRef.current.clear();
                dirtyObraFieldsRef.current.clear();
                dirtyWorkspaceRef.current = false;
                setState((prev) => ({
                  ...mergeRemoteSnapshot(prev, claimRes.snapshot!, user.email, metaName, true),
                  pendingSyncWorkspace: false,
                  pendingSyncObraFields: {},
                  loggedInRole: 'gestor',
                  loggedInProjectId: null,
                  activeRole: 'gestor',
                }));
                setPortalCloudActive(true);
                setSupabaseSyncState('synced');
                setSupabaseLastSyncAt(new Date().toISOString());
                remoteHydratedRef.current = true;
                void refreshSupabaseHealth();
                return { ok: true, role: 'gestor' };
              }
            }

            // If workspace already exists with Gestor password, verify portal credentials and link auth.uid()
            const portalLinkRes = await portalLoginInSupabase(
              identifier,
              password,
              expectedRole,
              cleanObraCode || undefined
            );
            if (portalLinkRes.ok && portalLinkRes.role === 'gestor' && portalLinkRes.snapshot) {
              await linkAuthOwnerInSupabase(portalLinkRes.sessionToken ?? null);
              portalSessionTokenRef.current = portalLinkRes.sessionToken ?? null;
              if (portalLinkRes.workspaceId || portalLinkRes.snapshot.workspaceId) {
                setActiveWorkspaceId(
                  portalLinkRes.workspaceId || portalLinkRes.snapshot.workspaceId || null
                );
              }
              if (typeof portalLinkRes.snapshot.syncVersion === 'number') {
                lastLocalSyncVersionRef.current = portalLinkRes.snapshot.syncVersion;
              }
              portalLinkRes.snapshot.projects.forEach((p) => knownRemoteObraIdsRef.current.add(p.id));
              setState((prev) => ({
                ...mergeRemoteSnapshot(
                  prev,
                  portalLinkRes.snapshot!,
                  user.email,
                  metaName,
                  true,
                  dirtyObraFieldsRef.current,
                  dirtyWorkspaceRef.current
                ),
                loggedInRole: 'gestor',
                loggedInProjectId: null,
                activeRole: 'gestor',
              }));
              setPortalCloudActive(true);
              setSupabaseSyncState('synced');
              setSupabaseLastSyncAt(new Date().toISOString());
              remoteHydratedRef.current = true;
              return { ok: true, role: 'gestor' };
            }

            await signOutSupabase();
            setSupabaseUserId(null);
            setSupabaseUserEmail(null);
            return {
              ok: false,
              error: 'Este e-mail não está vinculado como Gestor deste workspace.',
            };
          }

          // Legacy v1 path
          const remote = await fetchWorkspaceFromSupabase(user.id);
          if (remote) {
            remote.projects.forEach((p) => knownRemoteObraIdsRef.current.add(p.id));
          }
          setState((prev) => {
            const merged = remote
              ? mergeRemoteSnapshot(
                  prev,
                  remote,
                  user.email,
                  metaName,
                  false,
                  dirtyObraFieldsRef.current,
                  dirtyWorkspaceRef.current
                )
              : prev;
            return {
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
          });
          if (!remote) {
            dirtyWorkspaceRef.current = true;
            stateRef.current.projects.forEach((p) => {
              dirtyObraIdsRef.current.add(p.id);
              dirtyObraFieldsRef.current.set(p.id, new Set(['__all__']));
            });
            localMutationSeqRef.current += 1;
            setLocalMutationSeq((n) => n + 1);
          }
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

      // 1. Multi-user synchronized portal authentication via Supabase RPC (v2_multiuser)
      if (isSupabaseConfigured && health.multiUserReady) {
        const needsGestorClaim = !health.workspaceInitialized || !health.hasGestorPassword;
        const curr = stateRef.current;
        const gAcc = curr.gestorAccount ?? DEFAULT_GESTOR_ACCOUNT;
        const gProf = curr.gestorProfile ?? DEFAULT_GESTOR_PROFILE;

        if (needsGestorClaim && (!expectedRole || expectedRole === 'gestor')) {
          const effectiveLocalPass = gAcc.password || '123';
          const passMatchesConfigured =
            effectiveLocalPass === password || effectiveLocalPass.trim() === password.trim();
          const matchConfiguredLocal =
            matchesGestorIdentifier(identifier, gAcc.username, gProf) &&
            passMatchesConfigured;
          const matchFactoryDefault =
            !health.workspaceInitialized &&
            health.obrasCount === 0 &&
            normalized === 'gestor' &&
            password.trim() === '123' &&
            !gAcc.password;

          if (matchConfiguredLocal || matchFactoryDefault) {
            const claimUsername = matchConfiguredLocal
              ? gAcc.username.trim() || 'gestor'
              : 'gestor';
            const claimRes = await claimInitialWorkspaceInSupabase(
              claimUsername,
              password.trim(),
              curr.projects,
              {
                activeProjectId: curr.activeProjectId,
                permissions: curr.permissions,
                fornecedores: curr.fornecedores,
                readAlertIds: curr.readAlertIds,
                gestorProfile: gProf,
                appSettings: curr.appSettings ?? DEFAULT_APP_SETTINGS,
              }
            );
            if (claimRes.ok && claimRes.snapshot) {
              portalSessionTokenRef.current = claimRes.sessionToken ?? null;
              if (claimRes.workspaceId || claimRes.snapshot.workspaceId) {
                setActiveWorkspaceId(claimRes.workspaceId || claimRes.snapshot.workspaceId || null);
              }
              if (typeof claimRes.snapshot.syncVersion === 'number') {
                lastLocalSyncVersionRef.current = claimRes.snapshot.syncVersion;
              }
              claimRes.snapshot.projects.forEach((p) => knownRemoteObraIdsRef.current.add(p.id));
              dirtyObraIdsRef.current.clear();
              dirtyObraFieldsRef.current.clear();
              dirtyWorkspaceRef.current = false;
              setState((prev) => ({
                ...mergeRemoteSnapshot(prev, claimRes.snapshot!, undefined, undefined, true),
                pendingSyncWorkspace: false,
                pendingSyncObraFields: {},
                gestorAccount: {
                  ...(prev.gestorAccount ?? DEFAULT_GESTOR_ACCOUNT),
                  username: claimUsername,
                  password: '',
                  role: 'gestor',
                },
                loggedInRole: 'gestor',
                loggedInProjectId: null,
                activeRole: 'gestor',
              }));
              setPortalCloudActive(true);
              setSupabaseSyncState('synced');
              setSupabaseLastSyncAt(new Date().toISOString());
              remoteHydratedRef.current = true;
              void refreshSupabaseHealth();
              return { ok: true, role: 'gestor' };
            }
          }
        }

        // Only Gestor initializes the workspace in Supabase.
        // Construtor, Cliente and Visitante depend strictly on credentials configured by the Gestor.

        const portalRes = await portalLoginInSupabase(
          identifier,
          password,
          expectedRole,
          cleanObraCode || undefined
        );
        if (portalRes.ok && portalRes.role && portalRes.snapshot) {
          portalSessionTokenRef.current = portalRes.sessionToken ?? null;
          if (portalRes.workspaceId || portalRes.snapshot.workspaceId) {
            setActiveWorkspaceId(portalRes.workspaceId || portalRes.snapshot.workspaceId || null);
          }
          if (typeof portalRes.snapshot.syncVersion === 'number') {
            lastLocalSyncVersionRef.current = portalRes.snapshot.syncVersion;
          }
          portalRes.snapshot.projects.forEach((p) => knownRemoteObraIdsRef.current.add(p.id));
          const scopedDirtyFields = filterScopedDirtyObraFields(
            dirtyObraFieldsRef.current,
            portalRes.role,
            portalRes.projectId ?? null
          );
          const scopedWsDirty = portalRes.role === 'gestor' ? dirtyWorkspaceRef.current : false;

          dirtyObraFieldsRef.current = scopedDirtyFields;
          dirtyObraIdsRef.current = new Set(scopedDirtyFields.keys());
          dirtyWorkspaceRef.current = scopedWsDirty;

          setState((prev) => ({
            ...mergeRemoteSnapshot(
              prev,
              portalRes.snapshot!,
              undefined,
              undefined,
              true,
              scopedDirtyFields,
              scopedWsDirty
            ),
            pendingSyncWorkspace: scopedWsDirty,
            pendingSyncObraFields: serializeDirtyObraFields(scopedDirtyFields),
            loggedInRole: portalRes.role!,
            loggedInProjectId: portalRes.projectId ?? null,
            activeProjectId: portalRes.projectId || portalRes.snapshot!.activeProjectId || prev.activeProjectId,
            activeRole: portalRes.role!,
          }));
          setPortalCloudActive(true);
          setSupabaseSyncState('synced');
          setSupabaseLastSyncAt(new Date().toISOString());
          remoteHydratedRef.current = true;
          if (scopedDirtyFields.size > 0 || scopedWsDirty) {
            localMutationSeqRef.current += 1;
            setLocalMutationSeq((n) => n + 1);
          }
          return {
            ok: true,
            role: portalRes.role,
            projectId: portalRes.projectId ?? undefined,
          };
        }

        return { ok: false, error: portalRes.error || 'Usuário ou senha inválidos.' };
      }

      // 2. Fallback local verification ONLY when Supabase is offline or tables aren't installed yet
      const curr = stateRef.current;
      const gAcc = curr.gestorAccount ?? DEFAULT_GESTOR_ACCOUNT;
      const gProf = curr.gestorProfile ?? DEFAULT_GESTOR_PROFILE;
      const expectedGestorPass = gAcc.password || '123';
      const matchGestor =
        matchesGestorIdentifier(identifier, gAcc.username, gProf) &&
        (expectedGestorPass === password || expectedGestorPass.trim() === password.trim());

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

      // If non-gestor portal requested, restrict strictly to the project matching the 5-digit codigoObra
      const candidateProjects =
        cleanObraCode.length === 5
          ? curr.projects.filter((p) => normalizeObraCode(p.codigoObra || '') === cleanObraCode)
          : curr.projects;

      if (isProjectRole && candidateProjects.length === 0) {
        return {
          ok: false,
          error: 'Código da obra não encontrado. Confira os 5 dígitos informados pelo gestor.',
        };
      }

      for (const role of orderedRoles) {
        for (const proj of candidateProjects) {
          const pAccounts = proj.projectAccounts ?? createDefaultProjectAccounts();
          const acc = pAccounts[role];
          // Construtor, Cliente e Visitante acessam com CPF/CNPJ cadastrado, senha do Gestor e código de 5 dígitos da obra
          const accCpfCnpjDigits = onlyDigits(acc.cpfCnpj || '');
          const configuredUser = (acc.username || '').trim().toLowerCase();
          const expectedProjPass = (acc.password || '').trim();
          if (!expectedProjPass || (!accCpfCnpjDigits && !configuredUser)) {
            continue;
          }
          const matchCpfCnpj =
            accCpfCnpjDigits.length > 0 &&
            (identDigits.length === 11 || identDigits.length === 14) &&
            accCpfCnpjDigits === identDigits;
          const matchLegacyUser =
            accCpfCnpjDigits.length === 0 && configuredUser.length > 0 && configuredUser === normalized;
          const matchUser = matchCpfCnpj || matchLegacyUser;

          if (
            matchUser &&
            (acc.password === password || expectedProjPass === password.trim())
          ) {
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

      // Check extra Gestores added within plan quota
      const extraMembers = curr.teamMembers ?? [];
      for (const m of extraMembers) {
        if (m.role !== 'gestor') continue;
        const memberPass = (m.password || '').trim();
        if (!memberPass) continue;
        const memberProf: UserProfile = {
          nome: m.nome,
          email: m.emailOrUsername,
          telefone: m.telefone || '',
          cpf: m.cpf || '',
          cargo: 'Gestor de Obras',
          documentoProfissional: '',
          empresa: '',
        };
        const memberUser = (m.username || '').trim();
        if (
          matchesGestorIdentifier(identifier, memberUser, memberProf) &&
          (m.password === password || memberPass === password.trim())
        ) {
          if (expectedRole && expectedRole !== 'gestor') {
            return {
              ok: false,
              error: 'Estas credenciais pertencem ao portal Gestor. Selecione Gestor acima.',
            };
          }
          if (!m.ativo) {
            return { ok: false, error: 'Esta conta de Gestor está desativada.' };
          }
          setState((prev) => ({
            ...prev,
            loggedInRole: 'gestor',
            loggedInProjectId: null,
            activeRole: 'gestor',
          }));
          return { ok: true, role: 'gestor' };
        }
      }

      // Check extra Construtores, Clientes e Visitantes added by Gestor within plan quota
      for (const m of extraMembers) {
        if (m.role === 'gestor') continue;
        const memberProj =
          m.projetoId ? curr.projects.find((p) => p.id === m.projetoId) : undefined;
        if (cleanObraCode.length === 5) {
          if (!memberProj || normalizeObraCode(memberProj.codigoObra || '') !== cleanObraCode) {
            continue;
          }
        }
        const memberDocDigits = onlyDigits(m.cpf || m.username || m.emailOrUsername || '');
        const configuredUser = (m.username || m.emailOrUsername || '').trim().toLowerCase();
        const memberPass = (m.password || '').trim();
        if (!memberPass || (!memberDocDigits && !configuredUser)) continue;
        const matchDoc =
          memberDocDigits.length >= 11 &&
          (identDigits.length === 11 || identDigits.length === 14) &&
          memberDocDigits === identDigits;
        const matchLegacy =
          memberDocDigits.length < 11 && configuredUser === normalized;
        if ((matchDoc || matchLegacy) && (m.password === password || memberPass === password.trim())) {
          if (expectedRole && expectedRole !== m.role) {
            mismatchedRole = m.role;
            continue;
          }
          if (!m.ativo) {
            return {
              ok: false,
              error:
                m.role === 'visitante'
                  ? 'O acesso deste visitante está desativado pelo gestor.'
                  : 'Este acesso está desativado pelo gestor da obra.',
            };
          }
          const targetProjId = memberProj ? memberProj.id : curr.activeProjectId;
          setState((prev) => ({
            ...prev,
            loggedInRole: m.role,
            loggedInProjectId: targetProjId,
            activeProjectId: targetProjId,
            activeRole: m.role,
          }));
          return { ok: true, role: m.role, projectId: targetProjId };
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

      return {
        ok: false,
        error: isProjectRole
          ? 'CPF/CNPJ, senha ou código da obra inválidos.'
          : 'Usuário ou senha inválidos.',
      };
    },
    [refreshSupabaseHealth]
  );

  const registerSupabaseAccount = useCallback(
    async (
      fullName: string,
      email: string,
      password: string,
      extra?: { telefone?: string; cpf?: string }
    ): Promise<{ ok: boolean; needsEmailConfirm?: boolean; error?: string }> => {
      if (!isSupabaseConfigured) {
        return {
          ok: false,
          error: 'Configure VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY no arquivo .env para criar contas.',
        };
      }
      const trimmedEmail = email.trim();
      const trimmedName = fullName.trim();
      const trimmedPhone = (extra?.telefone ?? '').trim();
      const trimmedCpf = (extra?.cpf ?? '').trim();
      const phoneDigits = normalizePhoneDigitsBR(trimmedPhone);
      const cpfDigits = onlyDigits(trimmedCpf);

      if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail) || password.length < 6) {
        return {
          ok: false,
          error: 'Informe um e-mail válido e senha com pelo menos 6 caracteres.',
        };
      }
      if (trimmedPhone && phoneDigits.length < 10) {
        return {
          ok: false,
          error: 'Informe um número de celular válido com DDD.',
        };
      }
      if (trimmedCpf && !isValidCpfDigits(cpfDigits)) {
        return {
          ok: false,
          error: 'Informe um CPF válido.',
        };
      }

      const health = await refreshSupabaseHealth();
      const linkingFromGestorSession = Boolean(portalSessionTokenRef.current && stateRef.current.loggedInRole === 'gestor');

      if (health.multiUserReady && health.workspaceInitialized && !linkingFromGestorSession) {
        return {
          ok: false,
          error: 'Este workspace já possui um Gestor vinculado. Entre com o login do Gestor.',
        };
      }

      const res = await signUpSupabaseEmail(trimmedEmail, password, trimmedName, {
        telefone: trimmedPhone || undefined,
        cpf: trimmedCpf || undefined,
      });
      if (res.error) {
        return { ok: false, error: res.error };
      }
      if (res.needsEmailConfirm) {
        return { ok: true, needsEmailConfirm: true };
      }
      if (res.user) {
        const user = res.user;
        setSupabaseUserId(user.id);
        setSupabaseUserEmail(user.email ?? trimmedEmail);

        if (health.multiUserReady) {
          if (linkingFromGestorSession) {
            await linkAuthOwnerInSupabase(portalSessionTokenRef.current);
            commitLocalState(
              (prev) => ({
                ...prev,
                gestorProfile: {
                  ...(prev.gestorProfile ?? DEFAULT_GESTOR_PROFILE),
                  nome: trimmedName || prev.gestorProfile?.nome || '',
                  email: trimmedEmail,
                  telefone: trimmedPhone || prev.gestorProfile?.telefone || '',
                  cpf: trimmedCpf || prev.gestorProfile?.cpf || '',
                },
              }),
              { workspace: true }
            );
          } else {
            const curr = stateRef.current;
            const claimRes = await claimInitialWorkspaceInSupabase(
              curr.gestorAccount?.username?.trim() || 'gestor',
              password,
              curr.projects,
              {
                activeProjectId: curr.activeProjectId,
                permissions: curr.permissions,
                fornecedores: curr.fornecedores,
                readAlertIds: curr.readAlertIds,
                gestorProfile: {
                  ...(curr.gestorProfile ?? DEFAULT_GESTOR_PROFILE),
                  nome: trimmedName || curr.gestorProfile?.nome || '',
                  email: trimmedEmail,
                  telefone: trimmedPhone || curr.gestorProfile?.telefone || '',
                  cpf: trimmedCpf || curr.gestorProfile?.cpf || '',
                },
                appSettings: curr.appSettings ?? DEFAULT_APP_SETTINGS,
              }
            );
            if (claimRes.ok && claimRes.snapshot) {
              if (claimRes.sessionToken) portalSessionTokenRef.current = claimRes.sessionToken;
              if (claimRes.workspaceId || claimRes.snapshot.workspaceId) {
                setActiveWorkspaceId(claimRes.workspaceId || claimRes.snapshot.workspaceId || null);
              }
              if (typeof claimRes.snapshot.syncVersion === 'number') {
                lastLocalSyncVersionRef.current = claimRes.snapshot.syncVersion;
              }
              claimRes.snapshot.projects.forEach((p) => knownRemoteObraIdsRef.current.add(p.id));
              dirtyObraIdsRef.current.clear();
              dirtyObraFieldsRef.current.clear();
              dirtyWorkspaceRef.current = false;
              setState((prev) => ({
                ...mergeRemoteSnapshot(prev, claimRes.snapshot!, trimmedEmail, trimmedName, true),
                pendingSyncWorkspace: false,
                pendingSyncObraFields: {},
                gestorProfile: {
                  ...(prev.gestorProfile ?? DEFAULT_GESTOR_PROFILE),
                  ...(claimRes.snapshot!.gestorProfile ?? {}),
                  nome: trimmedName || claimRes.snapshot!.gestorProfile?.nome || prev.gestorProfile?.nome || '',
                  email: trimmedEmail,
                  telefone: trimmedPhone || claimRes.snapshot!.gestorProfile?.telefone || prev.gestorProfile?.telefone || '',
                  cpf: trimmedCpf || claimRes.snapshot!.gestorProfile?.cpf || prev.gestorProfile?.cpf || '',
                },
                loggedInRole: 'gestor',
                loggedInProjectId: null,
                activeRole: 'gestor',
              }));
              setPortalCloudActive(true);
            }
          }
        } else {
          commitLocalState(
            (prev) => ({
              ...prev,
              gestorProfile: {
                ...(prev.gestorProfile ?? DEFAULT_GESTOR_PROFILE),
                nome: trimmedName || prev.gestorProfile?.nome || '',
                email: trimmedEmail,
                telefone: trimmedPhone || prev.gestorProfile?.telefone || '',
                cpf: trimmedCpf || prev.gestorProfile?.cpf || '',
              },
              loggedInRole: 'gestor',
              loggedInProjectId: null,
              activeRole: 'gestor',
            }),
            { workspace: true }
          );
        }
        remoteHydratedRef.current = true;
      }
      return { ok: true };
    },
    [refreshSupabaseHealth, commitLocalState]
  );

  const logout = useCallback(async () => {
    if (
      isSupabaseConfigured &&
      (dirtyWorkspaceRef.current || dirtyObraIdsRef.current.size > 0) &&
      (supabaseUserId || portalSessionTokenRef.current)
    ) {
      try {
        await flushDirtyToSupabase(false);
      } catch {
        // Proceed with local logout even if network flush fails
      }
    }

    const token = portalSessionTokenRef.current;
    portalSessionTokenRef.current = null;
    setPortalCloudActive(false);
    setRealtimeConnected(false);
    setActiveWorkspaceId(null);
    setSupabaseUserId(null);
    setSupabaseUserEmail(null);
    dirtyObraIdsRef.current.clear();
    dirtyObraFieldsRef.current.clear();
    dirtyWorkspaceRef.current = false;
    knownRemoteObraIdsRef.current.clear();
    void portalLogoutInSupabase(token);
    void signOutSupabase();
    setState((prev) => ({
      ...prev,
      pendingSyncWorkspace: false,
      pendingSyncObraFields: {},
      loggedInRole: null,
      loggedInProjectId: null,
      anuncianteSession: null,
    }));
  }, [flushDirtyToSupabase, supabaseUserId]);

  const changeOwnPassword = useCallback(
    async (
      currentPassword: string,
      newPassword: string
    ): Promise<{ ok: boolean; error?: string }> => {
      const trimmedNew = newPassword.trim();
      if (!trimmedNew || trimmedNew.length < 3) {
        return { ok: false, error: 'A nova senha deve ter pelo menos 3 caracteres.' };
      }

      const curr = stateRef.current;
      const role = curr.loggedInRole;
      if (!role) return { ok: false, error: 'Usuário não autenticado.' };
      if (role !== 'gestor') {
        return {
          ok: false,
          error: 'Apenas o Gestor pode definir ou alterar o login e a senha deste perfil.',
        };
      }

      if (healthRef.current?.multiUserReady) {
        const rpcRes = await changeOwnPasswordInSupabase(
          portalSessionTokenRef.current,
          currentPassword,
          trimmedNew
        );
        if (!rpcRes.ok) {
          return { ok: false, error: rpcRes.error || 'Senha atual incorreta.' };
        }
        if (supabaseUserId) {
          await updateSupabaseUserPassword(trimmedNew);
        }
        return { ok: true };
      }

      const gAcc = curr.gestorAccount ?? DEFAULT_GESTOR_ACCOUNT;
      const expectedPass = gAcc.password || '123';
      if (
        !supabaseUserId &&
        expectedPass !== currentPassword &&
        expectedPass.trim() !== currentPassword.trim()
      ) {
        return { ok: false, error: 'Senha atual incorreta.' };
      }
      if (supabaseUserId) {
        void updateSupabaseUserPassword(trimmedNew);
      }
      commitLocalState(
        (prev) => ({
          ...prev,
          gestorAccount: { ...(prev.gestorAccount ?? DEFAULT_GESTOR_ACCOUNT), password: trimmedNew },
        }),
        { workspace: true }
      );
      return { ok: true };
    },
    [supabaseUserId, commitLocalState]
  );

  const updateProjectAuthAccount = useCallback(
    (role: 'construtor' | 'cliente' | 'visitante', patch: Partial<AuthAccount>): { ok: boolean } => {
      const curr = stateRef.current;
      const currSub = curr.subscription ?? createDefaultSubscription();
      const targetProj = curr.projects.find((p) => p.id === curr.activeProjectId) ?? curr.projects[0];
      const existingAcc = targetProj?.projectAccounts?.[role];
      const willBeActive = patch.ativo !== undefined ? patch.ativo : Boolean(existingAcc?.ativo);

      if (willBeActive) {
        if (role === 'visitante') {
          if (!hasPlanFeature(currSub, 'visitante_portal')) {
            openFeatureUpgradeModal('visitante_portal');
            return { ok: false };
          }
          const candidateIdent =
            patch.cpfCnpj || existingAcc?.cpfCnpj || patch.username || existingAcc?.username;
          const vGate = checkCanAddUserRole(
            currSub,
            curr.projects,
            curr.teamMembers ?? [],
            'visitante',
            candidateIdent
          );
          if (!vGate.allowed) {
            setUpgradePrompt(vGate.upgrade);
            return { ok: false };
          }
        } else {
          const candidateIdent =
            patch.cpfCnpj || existingAcc?.cpfCnpj || patch.username || existingAcc?.username;
          const gate = checkCanAddUserRole(
            currSub,
            curr.projects,
            curr.teamMembers ?? [],
            role,
            candidateIdent
          );
          if (!gate.allowed) {
            setUpgradePrompt(gate.upgrade);
            return { ok: false };
          }
        }
      }

      updateActiveProject(
        (p) => ({
          ...p,
          projectAccounts: {
            ...p.projectAccounts,
            [role]: { ...p.projectAccounts[role], ...patch, role },
          },
        }),
        ['projectAccounts']
      );
      return { ok: true };
    },
    [openFeatureUpgradeModal, updateActiveProject]
  );

  const addTeamMemberInvite = useCallback(
    (input: {
      nome: string;
      emailOrUsername: string;
      username?: string;
      password?: string;
      telefone?: string;
      cpf?: string;
      projetoId?: string;
      role: TeamInviteRole;
    }): { ok: boolean; error?: string } => {
      const curr = stateRef.current;
      const currSub = curr.subscription ?? createDefaultSubscription();
      const cleanName = input.nome.trim();
      const cleanIdent = input.emailOrUsername.trim();
      const cleanUser = (input.username ?? '').trim();
      const cleanPass = (input.password ?? '').trim();
      const cleanPhone = (input.telefone ?? '').trim();
      const cleanCpf = (input.cpf ?? '').trim();

      if (!cleanName) {
        return {
          ok: false,
          error:
            input.role === 'gestor'
              ? 'Informe o nome completo e o e-mail do Gestor.'
              : 'Informe o nome completo do usuário.',
        };
      }

      if (input.role === 'gestor') {
        if (!cleanIdent) {
          return { ok: false, error: 'Informe o nome completo e o e-mail do Gestor.' };
        }
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanIdent)) {
          return { ok: false, error: 'Informe um e-mail válido para o Gestor.' };
        }
        if (cleanPhone && normalizePhoneDigitsBR(cleanPhone).length < 10) {
          return { ok: false, error: 'Informe um celular válido com DDD.' };
        }
        if (cleanCpf && !isValidCpfDigits(onlyDigits(cleanCpf))) {
          return { ok: false, error: 'Informe um CPF válido.' };
        }
        if (cleanPass && cleanPass.length < 6) {
          return { ok: false, error: 'A senha do Gestor deve ter pelo menos 6 caracteres.' };
        }
      } else {
        const docDigits = onlyDigits(cleanCpf || cleanIdent);
        if (docDigits.length !== 11 && docDigits.length !== 14) {
          return { ok: false, error: 'Informe um CPF (11 dígitos) ou CNPJ (14 dígitos) válido.' };
        }
        if (!cleanPass || cleanPass.length < 3) {
          return { ok: false, error: 'Defina uma senha com pelo menos 3 caracteres.' };
        }
      }

      if (input.role === 'visitante' && !hasPlanFeature(currSub, 'visitante_portal')) {
        openFeatureUpgradeModal('visitante_portal');
        return { ok: false, error: 'Portal do Visitante não está disponível no plano atual.' };
      }

      const normalizedKey = (cleanUser || cleanIdent).toLowerCase();
      const normalizedIdent = cleanIdent.toLowerCase();
      const existingDup = (curr.teamMembers ?? []).some((m) => {
        const mIdent = (m.emailOrUsername || '').trim().toLowerCase();
        const mUser = (m.username || '').trim().toLowerCase();
        return (
          (normalizedIdent && (mIdent === normalizedIdent || mUser === normalizedIdent)) ||
          (normalizedKey && (mIdent === normalizedKey || mUser === normalizedKey))
        );
      });
      if (existingDup) {
        return { ok: false, error: 'Já existe um usuário cadastrado com este login ou e-mail.' };
      }

      const gate = checkCanAddUserRole(
        currSub,
        curr.projects,
        curr.teamMembers ?? [],
        input.role,
        cleanUser || cleanIdent
      );
      if (!gate.allowed) {
        setUpgradePrompt(gate.upgrade);
        return { ok: false, error: gate.upgrade.title };
      }

      const nonGestorDocRaw = cleanCpf || cleanIdent;
      const nonGestorDocDigits = input.role !== 'gestor' ? onlyDigits(nonGestorDocRaw) : '';
      const nextMember: TeamMemberInvite = {
        id: `mbr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        nome: cleanName,
        emailOrUsername: cleanIdent,
        ...(input.role !== 'gestor'
          ? { username: nonGestorDocDigits || cleanUser || cleanIdent }
          : cleanUser
            ? { username: cleanUser }
            : {}),
        ...(cleanPass ? { password: cleanPass } : {}),
        ...(cleanPhone ? { telefone: cleanPhone } : {}),
        ...(cleanCpf
          ? { cpf: cleanCpf }
          : input.role !== 'gestor' && nonGestorDocRaw
            ? { cpf: nonGestorDocRaw }
            : {}),
        ...(input.projetoId ? { projetoId: input.projetoId } : {}),
        role: input.role,
        ativo: true,
        criadoEm: new Date().toISOString(),
      };

      commitLocalState(
        (prev) => ({
          ...prev,
          teamMembers: [nextMember, ...(prev.teamMembers ?? [])],
        }),
        { workspace: true }
      );
      return { ok: true };
    },
    [commitLocalState, openFeatureUpgradeModal]
  );

  const toggleTeamMemberActive = useCallback(
    (id: string): { ok: boolean } => {
      const curr = stateRef.current;
      const currSub = curr.subscription ?? createDefaultSubscription();
      const target = (curr.teamMembers ?? []).find((m) => m.id === id);
      if (!target) return { ok: false };

      if (!target.ativo) {
        const gate = checkCanAddUserRole(
          currSub,
          curr.projects,
          curr.teamMembers ?? [],
          target.role,
          target.emailOrUsername
        );
        if (!gate.allowed) {
          setUpgradePrompt(gate.upgrade);
          return { ok: false };
        }
      }

      commitLocalState(
        (prev) => ({
          ...prev,
          teamMembers: (prev.teamMembers ?? []).map((m) =>
            m.id === id ? { ...m, ativo: !m.ativo } : m
          ),
        }),
        { workspace: true }
      );
      return { ok: true };
    },
    [commitLocalState]
  );

  const removeTeamMemberInvite = useCallback(
    (id: string) => {
      commitLocalState(
        (prev) => ({
          ...prev,
          teamMembers: (prev.teamMembers ?? []).filter((m) => m.id !== id),
        }),
        { workspace: true }
      );
    },
    [commitLocalState]
  );

  const activatePlanTier = useCallback(
    (
      tier: PaidPlanTier,
      options?: {
        provider?: SubscriptionState['billingProvider'];
        periodDays?: number;
      }
    ) => {
      const nextSub = buildSubscriptionFromTier(tier, 'active', {
        currentPeriodEnd: addDaysISO(options?.periodDays ?? 30),
        billingProvider: options?.provider ?? 'manual',
        lastPaymentAt: new Date().toISOString(),
        developerFullAccess: false,
      });
      commitLocalState(
        (prev) => ({
          ...prev,
          subscription: nextSub,
        }),
        { workspace: true }
      );
      setUpgradePrompt(null);
      return nextSub;
    },
    [commitLocalState]
  );

  const enableDeveloperFullAccess = useCallback(() => {
    const nextSub = buildDeveloperFullAccessSubscription();
    commitLocalState(
      (prev) => ({
        ...prev,
        subscription: nextSub,
      }),
      { workspace: true }
    );
    setUpgradePrompt(null);
    return nextSub;
  }, [commitLocalState]);

  const disableDeveloperFullAccess = useCallback(
    (tier: PaidPlanTier = 'bronze') => {
      const nextSub = buildSubscriptionFromTier(tier, 'active', {
        currentPeriodEnd: addDaysISO(30),
        billingProvider: 'manual',
        developerFullAccess: false,
      });
      commitLocalState(
        (prev) => ({
          ...prev,
          subscription: nextSub,
        }),
        { workspace: true }
      );
      return nextSub;
    },
    [commitLocalState]
  );

  const updateSubscriptionStatus = useCallback(
    (status: SubscriptionStatus, options?: { periodEndIso?: string; tier?: PlanTier }) => {
      commitLocalState(
        (prev) => {
          const current = prev.subscription ?? createDefaultSubscription();
          const nextTier = options?.tier ?? current.planTier;
          const base =
            options?.tier !== undefined
              ? buildSubscriptionFromTier(nextTier, status, {
                  currentPeriodEnd: options?.periodEndIso ?? current.currentPeriodEnd,
                  developerFullAccess: false,
                })
              : {
                  ...current,
                  subscriptionStatus: status,
                  developerFullAccess: false,
                  currentPeriodEnd: options?.periodEndIso ?? current.currentPeriodEnd,
                  updatedAt: new Date().toISOString(),
                };
          return {
            ...prev,
            subscription: base,
          };
        },
        { workspace: true }
      );
    },
    [commitLocalState]
  );

  const updateProjectRoleProfile = useCallback(
    (role: 'construtor' | 'cliente' | 'visitante', patch: Partial<UserProfile>) => {
      const safePatch: Partial<UserProfile> = {
        ...patch,
        ...(patch.avatarUrl !== undefined
          ? { avatarUrl: rejectEmbeddedPhotoDataUri(patch.avatarUrl) }
          : {}),
      };
      updateActiveProject(
        (p) => ({
          ...p,
          projectProfiles: {
            ...p.projectProfiles,
            [role]: { ...p.projectProfiles[role], ...safePatch },
          },
        }),
        ['projectProfiles']
      );
    },
    [updateActiveProject]
  );

  const updateGestorAccount = useCallback(
    (patch: Partial<AuthAccount>) => {
      commitLocalState(
        (prev) => ({
          ...prev,
          gestorAccount: { ...(prev.gestorAccount ?? DEFAULT_GESTOR_ACCOUNT), ...patch, role: 'gestor' },
        }),
        { workspace: true }
      );
    },
    [commitLocalState]
  );

  const updateUserProfile = useCallback(
    (patch: Partial<UserProfile>) => {
      const safePatch: Partial<UserProfile> = {
        ...patch,
        ...(patch.avatarUrl !== undefined
          ? { avatarUrl: rejectEmbeddedPhotoDataUri(patch.avatarUrl) }
          : {}),
      };
      const curr = stateRef.current;
      const role = curr.loggedInRole ?? curr.activeRole;
      if (role === 'gestor') {
        commitLocalState(
          (prev) => ({
            ...prev,
            gestorProfile: { ...(prev.gestorProfile ?? DEFAULT_GESTOR_PROFILE), ...safePatch },
          }),
          { workspace: true }
        );
        return;
      }
      const targetProjId = curr.loggedInProjectId ?? curr.activeProjectId;
      commitLocalState(
        (prev) => ({
          ...prev,
          projects: prev.projects.map((p) =>
            p.id === targetProjId
              ? {
                  ...p,
                  projectProfiles: {
                    ...p.projectProfiles,
                    [role]: { ...p.projectProfiles[role], ...safePatch },
                  },
                }
              : p
          ),
        }),
        { obraId: targetProjId, obraKeys: ['projectProfiles'] }
      );
    },
    [commitLocalState]
  );

  const updateVisitanteEmpresa = useCallback(
    (data: VisitanteEmpresaCadastro) => {
      updateActiveProject(
        (p) => ({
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
        }),
        ['visitanteEmpresa', 'projectProfiles']
      );
    },
    [updateActiveProject]
  );

  const addVisitanteEnvio = useCallback(
    (item: Omit<VisitanteEnvioItem, 'id' | 'criadoEm'>) => {
      const created: VisitanteEnvioItem = {
        ...item,
        arquivoDataUrl: item.arquivoDataUrl ? rejectEmbeddedPhotoDataUri(item.arquivoDataUrl) || undefined : undefined,
        fotosUrls: item.fotosUrls ? item.fotosUrls.map(rejectEmbeddedPhotoDataUri).filter(Boolean) : undefined,
        categoria:
          item.categoria?.trim() ||
          item.empresaSnapshot?.especialidade?.trim() ||
          'Outros / Geral',
        status: item.status ?? 'recebida',
        id: `venv_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        criadoEm: new Date().toISOString(),
      };
      updateActiveProject(
        (p) => ({
          ...p,
          visitanteEnvios: [created, ...(p.visitanteEnvios || [])],
        }),
        ['visitanteEnvios']
      );
      return created;
    },
    [updateActiveProject]
  );

  const updateVisitanteEnvio = useCallback(
    (id: string, patch: Partial<VisitanteEnvioItem>) => {
      const safePatch: Partial<VisitanteEnvioItem> = {
        ...patch,
        ...(patch.arquivoDataUrl !== undefined
          ? { arquivoDataUrl: rejectEmbeddedPhotoDataUri(patch.arquivoDataUrl) || undefined }
          : {}),
        ...(patch.fotosUrls !== undefined
          ? { fotosUrls: patch.fotosUrls.map(rejectEmbeddedPhotoDataUri).filter(Boolean) }
          : {}),
      };
      updateActiveProject(
        (p) => ({
          ...p,
          visitanteEnvios: (p.visitanteEnvios || []).map((v) =>
            v.id === id ? { ...v, ...safePatch } : v
          ),
        }),
        ['visitanteEnvios']
      );
    },
    [updateActiveProject]
  );

  const deleteVisitanteEnvio = useCallback(
    (id: string) => {
      updateActiveProject(
        (p) => ({
          ...p,
          visitanteEnvios: (p.visitanteEnvios || []).filter((v) => v.id !== id),
        }),
        ['visitanteEnvios']
      );
    },
    [updateActiveProject]
  );

  const activeAnuncianteAccount: AnuncianteAccount | null = useMemo(() => {
    const sess = state.anuncianteSession;
    if (!sess?.accountId) return null;
    return (state.anuncianteAccounts || []).find((a) => a.id === sess.accountId) || null;
  }, [state.anuncianteSession, state.anuncianteAccounts]);

  const isAnunciantePortal = Boolean(state.anuncianteSession && activeAnuncianteAccount);

  const registerAnunciante = useCallback(
    async (input: {
      nome: string;
      empresa?: string;
      email: string;
      telefone: string;
      password: string;
    }): Promise<{ ok: boolean; error?: string }> => {
      const cleanNome = input.nome.trim();
      const cleanEmail = input.email.trim().toLowerCase();
      const cleanPhone = input.telefone.trim();
      const cleanPass = input.password;

      if (cleanNome.length < 2) {
        return { ok: false, error: 'Informe seu nome completo ou razão social.' };
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        return { ok: false, error: 'Informe um e-mail válido.' };
      }
      if (cleanPhone.replace(/\D/g, '').length < 10) {
        return { ok: false, error: 'Informe um WhatsApp/celular válido com DDD.' };
      }
      if (cleanPass.length < 6) {
        return { ok: false, error: 'A senha deve ter pelo menos 6 caracteres.' };
      }

      if (isSupabaseConfigured) {
        const res = await signUpAnuncianteInSupabase({
          nome: cleanNome,
          empresa: input.empresa?.trim() || undefined,
          email: cleanEmail,
          telefone: cleanPhone,
          password: cleanPass,
        });
        if (!res.ok) {
          return { ok: false, error: res.error || 'Não foi possível criar a conta na nuvem.' };
        }
        if (res.needsEmailConfirmation || !res.account) {
          return {
            ok: false,
            error:
              res.error ||
              'Conta criada! Confirme o link enviado ao seu e-mail para entrar no Portal do Anunciante.',
          };
        }
        const nowIso = new Date().toISOString();
        const cloudAcc = res.account;
        const localMirror: AnuncianteAccount = {
          id: cloudAcc.id,
          nome: cloudAcc.nome,
          empresa: cloudAcc.empresa,
          email: cloudAcc.email,
          telefone: cloudAcc.telefone,
          password: '',
          criadoEm: cloudAcc.criadoEm,
        };
        const advKey = `anunciante:${cloudAcc.id}`;
        setSupabaseUserId(cloudAcc.id);
        commitLocalState(
          (prev) => ({
            ...prev,
            loggedInRole: null,
            loggedInProjectId: null,
            anuncianteAccounts: [
              ...(prev.anuncianteAccounts || []).filter((a) => a.id !== cloudAcc.id && a.email.toLowerCase() !== cloudAcc.email),
              localMirror,
            ],
            anuncianteSession: { accountId: cloudAcc.id, loggedInAt: nowIso },
            visitantePremiumByKey: {
              ...(prev.visitantePremiumByKey || {}),
              [advKey]: {
                ativo: cloudAcc.planoAtivo,
                status: cloudAcc.planoAtivo ? 'active' : 'canceled',
                planTier: cloudAcc.planTier,
                precoMensal: cloudAcc.precoMensal,
                maxAnuncios: cloudAcc.maxAnuncios,
                maxDestaques: cloudAcc.maxDestaques,
                currentPeriodEnd: cloudAcc.currentPeriodEnd,
                updatedAt: nowIso,
              },
            },
            ...(cloudAcc.googleDriveConfig
              ? {
                  classificadosDriveConfigs: {
                    ...(prev.classificadosDriveConfigs || {}),
                    [advKey]: cloudAcc.googleDriveConfig,
                  },
                }
              : {}),
          }),
          { workspace: false }
        );
        return { ok: true };
      }

      const existing = (stateRef.current.anuncianteAccounts || []).find(
        (a) => a.email.trim().toLowerCase() === cleanEmail
      );
      if (existing) {
        return {
          ok: false,
          error: 'Já existe uma conta de anunciante cadastrada com este e-mail. Use a aba Entrar.',
        };
      }

      const nowIso = new Date().toISOString();
      const created: AnuncianteAccount = {
        id: `anunc_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        nome: cleanNome,
        empresa: input.empresa?.trim() || undefined,
        email: cleanEmail,
        telefone: cleanPhone,
        password: cleanPass,
        criadoEm: nowIso,
      };

      commitLocalState(
        (prev) => ({
          ...prev,
          loggedInRole: null,
          loggedInProjectId: null,
          anuncianteAccounts: [...(prev.anuncianteAccounts || []), created],
          anuncianteSession: { accountId: created.id, loggedInAt: nowIso },
        }),
        { workspace: false }
      );
      return { ok: true };
    },
    [commitLocalState]
  );

  const loginAnunciante = useCallback(
    async (identifier: string, password: string): Promise<{ ok: boolean; error?: string }> => {
      const cleanId = identifier.trim().toLowerCase();
      const digitsId = identifier.replace(/\D/g, '');

      if (isSupabaseConfigured && cleanId.includes('@')) {
        const res = await signInAnuncianteInSupabase(cleanId, password);
        if (!res.ok || !res.account) {
          return {
            ok: false,
            error:
              res.error ||
              'E-mail ou senha incorretos. Se for seu primeiro acesso, crie sua conta de Anunciante.',
          };
        }
        const nowIso = new Date().toISOString();
        const cloudAcc = res.account;
        const localMirror: AnuncianteAccount = {
          id: cloudAcc.id,
          nome: cloudAcc.nome,
          empresa: cloudAcc.empresa,
          email: cloudAcc.email,
          telefone: cloudAcc.telefone,
          password: '',
          criadoEm: cloudAcc.criadoEm,
        };
        const advKey = `anunciante:${cloudAcc.id}`;
        setSupabaseUserId(cloudAcc.id);
        commitLocalState(
          (prev) => ({
            ...prev,
            loggedInRole: null,
            loggedInProjectId: null,
            anuncianteAccounts: [
              ...(prev.anuncianteAccounts || []).filter((a) => a.id !== cloudAcc.id && a.email.toLowerCase() !== cloudAcc.email),
              localMirror,
            ],
            anuncianteSession: { accountId: cloudAcc.id, loggedInAt: nowIso },
            visitantePremiumByKey: {
              ...(prev.visitantePremiumByKey || {}),
              [advKey]: {
                ativo: cloudAcc.planoAtivo,
                status: cloudAcc.planoAtivo ? 'active' : 'canceled',
                planTier: cloudAcc.planTier,
                precoMensal: cloudAcc.precoMensal,
                maxAnuncios: cloudAcc.maxAnuncios,
                maxDestaques: cloudAcc.maxDestaques,
                currentPeriodEnd: cloudAcc.currentPeriodEnd,
                updatedAt: nowIso,
              },
            },
            ...(cloudAcc.googleDriveConfig
              ? {
                  classificadosDriveConfigs: {
                    ...(prev.classificadosDriveConfigs || {}),
                    [advKey]: cloudAcc.googleDriveConfig,
                  },
                }
              : {}),
          }),
          { workspace: false }
        );
        return { ok: true };
      }

      const list = stateRef.current.anuncianteAccounts || [];
      const match = list.find((a) => {
        if (a.email.trim().toLowerCase() === cleanId) return true;
        const phoneDigits = a.telefone.replace(/\D/g, '');
        return digitsId.length >= 10 && phoneDigits === digitsId;
      });
      if (!match || !match.password || match.password !== password) {
        return {
          ok: false,
          error: isSupabaseConfigured
            ? 'Para entrar na conta em nuvem, informe seu e-mail cadastrado e senha.'
            : 'E-mail/celular ou senha incorretos. Se for seu primeiro acesso, crie sua conta de Anunciante.',
        };
      }
      const nowIso = new Date().toISOString();
      commitLocalState(
        (prev) => ({
          ...prev,
          loggedInRole: null,
          loggedInProjectId: null,
          anuncianteSession: { accountId: match.id, loggedInAt: nowIso },
        }),
        { workspace: false }
      );
      return { ok: true };
    },
    [commitLocalState]
  );

  const logoutAnunciante = useCallback(() => {
    const activeId = stateRef.current.anuncianteSession?.accountId;
    commitLocalState(
      (prev) => ({
        ...prev,
        anuncianteSession: null,
      }),
      { workspace: false }
    );
    if (isSupabaseConfigured && activeId && supabaseUserId === activeId) {
      setSupabaseUserId(null);
      void signOutSupabase();
    }
  }, [commitLocalState, supabaseUserId]);

  const activeAdvertiserKey = useMemo(() => {
    if (isAnunciantePortal && activeAnuncianteAccount) {
      return `anunciante:${activeAnuncianteAccount.id}`;
    }
    if (currentRole === 'gestor') {
      return `gestor:${(gestorAccount.username || 'gestor').trim().toLowerCase()}`;
    }
    if (currentRole === 'visitante') {
      const vUser = (activeProject.projectAccounts?.visitante?.username || 'visitante')
        .trim()
        .toLowerCase();
      return `visitante:${activeProject.id}:${vUser}`;
    }
    return `${currentRole}:${activeProject.id}`;
  }, [
    isAnunciantePortal,
    activeAnuncianteAccount,
    currentRole,
    gestorAccount.username,
    activeProject.id,
    activeProject.projectAccounts?.visitante?.username,
  ]);

  const classificadosDriveConfig = state.classificadosDriveConfigs?.[activeAdvertiserKey];

  const fornecedorDriveConfig = state.fornecedorDriveConfigs?.[activeAdvertiserKey];

  const visitantePremium: VisitantePremiumSubscription | undefined =
    state.visitantePremiumByKey?.[activeAdvertiserKey];

  const fornecedorPremium: VisitantePremiumSubscription | undefined =
    state.fornecedorPremiumByKey?.[activeAdvertiserKey];

  const isVisitantePremiumActive = useMemo(() => {
    if (!PAYMENT_ENFORCEMENT_ENABLED) return true;
    if (!isAnunciantePortal && subscription.developerFullAccess) return true;
    if (!visitantePremium || !visitantePremium.ativo || visitantePremium.status !== 'active') {
      return false;
    }
    if (!visitantePremium.currentPeriodEnd) return true;
    const endTs = Date.parse(visitantePremium.currentPeriodEnd);
    return Number.isFinite(endTs) ? endTs >= Date.now() : true;
  }, [isAnunciantePortal, subscription.developerFullAccess, visitantePremium]);

  const canPublishClassificados = useMemo(() => {
    // Classificados are independent from obra roles (Gestor, Cliente, Construtor, Visitante).
    // Only Classificados subscribers inside the Portal do Anunciante can publish/edit/delete ads.
    return isAnunciantePortal ? isVisitantePremiumActive : false;
  }, [isAnunciantePortal, isVisitantePremiumActive]);

  // Fetch global classificados and their ratings/comments shared across all tenants + Realtime
  useEffect(() => {
    if (!isSupabaseConfigured) return;
    let active = true;
    const loadGlobalClassificadosAndReviews = () => {
      Promise.all([
        fetchGlobalClassificados(),
        fetchGlobalClassificadoAvaliacoes(),
      ]).then(([remoteAds, remoteReviews]) => {
        if (!active) return;
        if ((!remoteAds || remoteAds.length === 0) && !remoteReviews) return;
        setState((prev) => {
          const mergedMap = new Map<string, ClassificadoItem>();
          if (remoteAds && remoteAds.length > 0) {
            remoteAds.forEach((ad) => mergedMap.set(ad.id, ad));
          }
          (prev.classificados || []).forEach((localAd) => {
            const existing = mergedMap.get(localAd.id);
            if (!existing) {
              mergedMap.set(localAd.id, localAd);
            } else if (
              Array.isArray(localAd.avaliacoes) &&
              localAd.avaliacoes.length > 0 &&
              (!existing.avaliacoes || existing.avaliacoes.length === 0)
            ) {
              mergedMap.set(localAd.id, { ...existing, avaliacoes: localAd.avaliacoes });
            }
          });
          const merged = Array.from(mergedMap.values())
            .map((ad) => {
              const fetchedForAd = remoteReviews?.[ad.id];
              if (!fetchedForAd || fetchedForAd.length === 0) return ad;
              const revMap = new Map<string, ClassificadoAvaliacao>();
              fetchedForAd.forEach((r) => revMap.set(`${r.classificadoId}:${r.autorId}`, r));
              (ad.avaliacoes || []).forEach((localRev) => {
                const key = `${localRev.classificadoId}:${localRev.autorId}`;
                if (!revMap.has(key)) {
                  revMap.set(key, localRev);
                }
              });
              const mergedRevs = Array.from(revMap.values()).sort((a, b) =>
                (b.atualizadoEm || b.criadoEm || '').localeCompare(
                  a.atualizadoEm || a.criadoEm || ''
                )
              );
              return { ...ad, avaliacoes: mergedRevs };
            })
            .sort((a, b) => (b.criadoEm || '').localeCompare(a.criadoEm || ''));
          return { ...prev, classificados: merged };
        });
      });
    };

    loadGlobalClassificadosAndReviews();
    const unsubscribe = subscribeClassificadosRealtime(loadGlobalClassificadosAndReviews);
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  // Fetch global paying supplier advertisers shared across ALL users and ALL obras
  useEffect(() => {
    if (!isSupabaseConfigured) return;
    let active = true;
    const loadRemoteAnunciantes = () => {
      fetchGlobalFornecedorAnunciantes().then((remoteList) => {
        if (!active || !remoteList) return;
        setState((prev) => {
          const mergedMap = new Map<string, Fornecedor>();
          remoteList.forEach((item) => mergedMap.set(item.id, item));
          // Keep locally created advertisers not yet confirmed remotely
          (prev.fornecedorAnunciantes || []).forEach((localItem) => {
            if (!mergedMap.has(localItem.id)) {
              mergedMap.set(localItem.id, localItem);
            }
          });
          const merged = Array.from(mergedMap.values()).sort((a, b) => {
            if (Boolean(b.destaque) !== Boolean(a.destaque)) {
              return Number(Boolean(b.destaque)) - Number(Boolean(a.destaque));
            }
            return (b.criadoEm || '').localeCompare(a.criadoEm || '');
          });
          return { ...prev, fornecedorAnunciantes: merged };
        });
      });
    };
    loadRemoteAnunciantes();
    const unsubscribe = subscribeFornecedorAnunciantesRealtime(loadRemoteAnunciantes);
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const isFornecedorPremiumActive = useMemo(() => {
    if (!PAYMENT_ENFORCEMENT_ENABLED) return true;
    if (!isAnunciantePortal && subscription.developerFullAccess) return true;
    if (!fornecedorPremium || !fornecedorPremium.ativo || fornecedorPremium.status !== 'active') {
      return false;
    }
    if (!fornecedorPremium.currentPeriodEnd) return true;
    const endTs = Date.parse(fornecedorPremium.currentPeriodEnd);
    return Number.isFinite(endTs) ? endTs >= Date.now() : true;
  }, [isAnunciantePortal, subscription.developerFullAccess, fornecedorPremium]);

  // Independente de Classificados e independente de Banners
  const canPublishFornecedorAnunciante = useMemo(() => {
    if (!PAYMENT_ENFORCEMENT_ENABLED) return true;
    if (isAnunciantePortal) return isFornecedorPremiumActive;
    if (subscription.developerFullAccess) return true;
    if (isFornecedorPremiumActive) return true;
    if (currentRole === 'gestor') return hasPlanFeature(subscription, 'classificados');
    return false;
  }, [isAnunciantePortal, currentRole, isFornecedorPremiumActive, subscription]);

  const updateFornecedorDriveConfig = useCallback(
    (config: GoogleDriveProjectConfig | undefined) => {
      commitLocalState(
        (prev) => {
          const nextMap = { ...(prev.fornecedorDriveConfigs || {}) };
          if (config) {
            nextMap[activeAdvertiserKey] = config;
          } else {
            delete nextMap[activeAdvertiserKey];
          }
          return {
            ...prev,
            fornecedorDriveConfigs: nextMap,
          };
        },
        { workspace: true }
      );
    },
    [activeAdvertiserKey, commitLocalState]
  );

  const activateFornecedorPremium = useCallback(
    (provider: VisitantePremiumSubscription['billingProvider'] = 'manual') => {
      const nowIso = new Date().toISOString();
      const nextSub: VisitantePremiumSubscription = {
        ativo: true,
        status: 'active',
        precoMensal: 49.9,
        currentPeriodEnd: addDaysISO(30),
        billingProvider: provider,
        lastPaymentAt: nowIso,
        updatedAt: nowIso,
      };
      commitLocalState(
        (prev) => ({
          ...prev,
          fornecedorPremiumByKey: {
            ...(prev.fornecedorPremiumByKey || {}),
            [activeAdvertiserKey]: nextSub,
          },
        }),
        { workspace: true }
      );
    },
    [activeAdvertiserKey, commitLocalState]
  );

  const cancelFornecedorPremium = useCallback(() => {
    const nowIso = new Date().toISOString();
    commitLocalState(
      (prev) => {
        const current = prev.fornecedorPremiumByKey?.[activeAdvertiserKey];
        if (!current) return prev;
        return {
          ...prev,
          fornecedorPremiumByKey: {
            ...(prev.fornecedorPremiumByKey || {}),
            [activeAdvertiserKey]: {
              ...current,
              ativo: false,
              status: 'canceled',
              updatedAt: nowIso,
            },
          },
        };
      },
      { workspace: true }
    );
  }, [activeAdvertiserKey, commitLocalState]);

  const updateClassificadosDriveConfig = useCallback(
    (config: GoogleDriveProjectConfig | undefined) => {
      commitLocalState(
        (prev) => {
          const nextMap = { ...(prev.classificadosDriveConfigs || {}) };
          if (config) {
            nextMap[activeAdvertiserKey] = config;
          } else {
            delete nextMap[activeAdvertiserKey];
          }
          return {
            ...prev,
            classificadosDriveConfigs: nextMap,
          };
        },
        { workspace: true }
      );
      if (
        isSupabaseConfigured &&
        isAnunciantePortal &&
        activeAnuncianteAccount &&
        supabaseUserId === activeAnuncianteAccount.id
      ) {
        void upsertAnuncianteProfileInSupabase({
          nome: activeAnuncianteAccount.nome,
          empresa: activeAnuncianteAccount.empresa,
          telefone: activeAnuncianteAccount.telefone,
          googleDriveConfig: config ?? ({} as GoogleDriveProjectConfig),
        });
      }
    },
    [
      activeAdvertiserKey,
      activeAnuncianteAccount,
      commitLocalState,
      isAnunciantePortal,
      supabaseUserId,
    ]
  );

  const activateVisitantePremium = useCallback(
    (
      provider: VisitantePremiumSubscription['billingProvider'] = 'manual',
      planTier: ClassificadosPlanTier = 'basico'
    ) => {
      const rule = CLASSIFICADOS_PLAN_CONFIGS[planTier] || CLASSIFICADOS_PLAN_CONFIGS.basico;
      const nowIso = new Date().toISOString();
      const nextSub: VisitantePremiumSubscription = {
        ativo: true,
        status: 'active',
        planTier: rule.id,
        precoMensal: rule.priceMonthly,
        maxAnuncios: rule.maxAnuncios,
        maxDestaques: rule.maxDestaques,
        currentPeriodEnd: addDaysISO(30),
        billingProvider: provider,
        lastPaymentAt: nowIso,
        updatedAt: nowIso,
      };
      commitLocalState(
        (prev) => ({
          ...prev,
          visitantePremiumByKey: {
            ...(prev.visitantePremiumByKey || {}),
            [activeAdvertiserKey]: nextSub,
          },
        }),
        { workspace: true }
      );
    },
    [activeAdvertiserKey, commitLocalState]
  );

  const cancelVisitantePremium = useCallback(() => {
    const nowIso = new Date().toISOString();
    commitLocalState(
      (prev) => {
        const current = prev.visitantePremiumByKey?.[activeAdvertiserKey];
        if (!current) return prev;
        return {
          ...prev,
          visitantePremiumByKey: {
            ...(prev.visitantePremiumByKey || {}),
            [activeAdvertiserKey]: {
              ...current,
              ativo: false,
              status: 'canceled',
              updatedAt: nowIso,
            },
          },
        };
      },
      { workspace: true }
    );
  }, [activeAdvertiserKey, commitLocalState]);

  // Classificados (Terrenos, Reformas, Construções e Serviços — vitrine global)
  const addClassificado = useCallback(
    (item: Omit<ClassificadoItem, 'id' | 'criadoEm'>) => {
      const advertiserId = item.anuncianteId || activeAdvertiserKey;
      const rule =
        CLASSIFICADOS_PLAN_CONFIGS[visitantePremium?.planTier === 'destaque' ? 'destaque' : 'basico'];
      const effectiveDestaque = PAYMENT_ENFORCEMENT_ENABLED
        ? Boolean(item.destaque) && rule.maxDestaques > 0
        : Boolean(item.destaque);

      const created: ClassificadoItem = {
        ...item,
        anunciantePerfil: 'anunciante',
        anuncianteId: advertiserId,
        ownerWorkspaceId: item.ownerWorkspaceId || supabaseUserId || 'local',
        googleDriveFolderUrl: item.googleDriveFolderUrl || classificadosDriveConfig?.folderUrl,
        destaque: effectiveDestaque,
        emAlta: false,
        fotosUrls: (item.fotosUrls || []).map(rejectEmbeddedPhotoDataUri).filter(Boolean),
        videosUrls: (item.videosUrls || []).map(rejectEmbeddedPhotoDataUri).filter(Boolean),
        id: `cls_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        criadoEm: new Date().toISOString(),
      };
      if (!canPublishClassificados) {
        return created;
      }
      if (PAYMENT_ENFORCEMENT_ENABLED) {
        const myAds = (state.classificados || []).filter(
          (c) => c.anunciantePerfil === 'anunciante' && c.anuncianteId === advertiserId
        );
        const myRegularAds = myAds.filter((c) => !c.destaque).length;
        const myDestaques = myAds.filter((c) => Boolean(c.destaque)).length;
        if (created.destaque) {
          if (myDestaques >= rule.maxDestaques) {
            if (myRegularAds >= rule.maxAnuncios) return created;
            created.destaque = false;
          }
        } else if (myRegularAds >= rule.maxAnuncios) {
          return created;
        }
      }
      commitLocalState(
        (prev) => ({
          ...prev,
          classificados: [created, ...(prev.classificados || [])],
        }),
        { workspace: true }
      );
      if (isSupabaseConfigured && supabaseUserId) {
        void upsertGlobalClassificado(created, supabaseUserId);
      }
      return created;
    },
    [
      activeAdvertiserKey,
      canPublishClassificados,
      classificadosDriveConfig?.folderUrl,
      commitLocalState,
      state.classificados,
      supabaseUserId,
      visitantePremium?.planTier,
    ]
  );

  const updateClassificado = useCallback(
    (id: string, patch: Partial<ClassificadoItem>) => {
      if (!canPublishClassificados) return;
      const rule =
        CLASSIFICADOS_PLAN_CONFIGS[visitantePremium?.planTier === 'destaque' ? 'destaque' : 'basico'];
      const safePatch: Partial<ClassificadoItem> = {
        ...patch,
        emAlta: false,
        ...(patch.fotosUrls !== undefined
          ? { fotosUrls: patch.fotosUrls.map(rejectEmbeddedPhotoDataUri).filter(Boolean) }
          : {}),
        ...(patch.videosUrls !== undefined
          ? { videosUrls: patch.videosUrls.map(rejectEmbeddedPhotoDataUri).filter(Boolean) }
          : {}),
      };
      if (PAYMENT_ENFORCEMENT_ENABLED && safePatch.destaque) {
        const existingTarget = (state.classificados || []).find((c) => c.id === id);
        const ownerKey = existingTarget?.anuncianteId || activeAdvertiserKey;
        const otherDestaques = (state.classificados || []).filter(
          (c) =>
            c.id !== id &&
            c.anunciantePerfil === 'anunciante' &&
            c.anuncianteId === ownerKey &&
            Boolean(c.destaque)
        ).length;
        if (rule.maxDestaques === 0 || otherDestaques >= rule.maxDestaques) {
          safePatch.destaque = false;
        }
      }
      let updatedForSync: ClassificadoItem | null = null;
      commitLocalState(
        (prev) => ({
          ...prev,
          classificados: (prev.classificados || []).map((c) => {
            if (c.id !== id) return c;
            updatedForSync = { ...c, ...safePatch, atualizadoEm: new Date().toISOString() };
            return updatedForSync;
          }),
        }),
        { workspace: true }
      );
      if (isSupabaseConfigured && supabaseUserId && updatedForSync) {
        void upsertGlobalClassificado(updatedForSync, supabaseUserId);
      }
    },
    [
      activeAdvertiserKey,
      canPublishClassificados,
      commitLocalState,
      state.classificados,
      supabaseUserId,
      visitantePremium?.planTier,
    ]
  );

  const deleteClassificado = useCallback(
    (id: string) => {
      if (!canPublishClassificados) return;
      commitLocalState(
        (prev) => ({
          ...prev,
          classificados: (prev.classificados || []).filter((c) => c.id !== id),
        }),
        { workspace: true }
      );
      if (isSupabaseConfigured) {
        void deleteGlobalClassificado(id);
      }
    },
    [canPublishClassificados, commitLocalState]
  );

  const saveClassificadoAvaliacao = useCallback(
    (
      classificadoId: string,
      input: {
        autorId: string;
        autorNome: string;
        autorPerfil: ClassificadoAvaliacao['autorPerfil'];
        estrelas: 1 | 2 | 3 | 4 | 5;
        comentario: string;
      }
    ): ClassificadoAvaliacao => {
      const nowIso = new Date().toISOString();
      const clampedStars = Math.min(5, Math.max(1, Math.round(input.estrelas))) as
        | 1
        | 2
        | 3
        | 4
        | 5;
      const cleanComment = input.comentario.trim().slice(0, 1000);
      let savedRecord: ClassificadoAvaliacao = {
        id: `av_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        classificadoId,
        autorId: input.autorId,
        autorNome: input.autorNome.trim() || 'Usuário',
        autorPerfil: input.autorPerfil,
        estrelas: clampedStars,
        comentario: cleanComment,
        criadoEm: nowIso,
        atualizadoEm: nowIso,
      };
      commitLocalState(
        (prev) => ({
          ...prev,
          classificados: (prev.classificados || []).map((c) => {
            if (c.id !== classificadoId) return c;
            const currentList = c.avaliacoes || [];
            const existingIdx = currentList.findIndex(
              (av) => av.autorId === input.autorId
            );
            let nextList: ClassificadoAvaliacao[];
            if (existingIdx >= 0) {
              const existing = currentList[existingIdx];
              savedRecord = {
                ...existing,
                autorNome: input.autorNome.trim() || existing.autorNome,
                autorPerfil: input.autorPerfil,
                estrelas: clampedStars,
                comentario: cleanComment,
                atualizadoEm: nowIso,
              };
              nextList = [
                savedRecord,
                ...currentList.filter((_, idx) => idx !== existingIdx),
              ];
            } else {
              nextList = [savedRecord, ...currentList];
            }
            return { ...c, avaliacoes: nextList };
          }),
        }),
        { workspace: false }
      );
      if (isSupabaseConfigured) {
        void upsertGlobalClassificadoAvaliacao(savedRecord);
      }
      return savedRecord;
    },
    [commitLocalState]
  );

  const deleteClassificadoAvaliacao = useCallback(
    (classificadoId: string, avaliacaoId: string) => {
      let autorId: string | undefined;
      commitLocalState(
        (prev) => ({
          ...prev,
          classificados: (prev.classificados || []).map((c) => {
            if (c.id !== classificadoId) return c;
            const target = (c.avaliacoes || []).find((av) => av.id === avaliacaoId);
            if (target) autorId = target.autorId;
            return {
              ...c,
              avaliacoes: (c.avaliacoes || []).filter((av) => av.id !== avaliacaoId),
            };
          }),
        }),
        { workspace: false }
      );
      if (isSupabaseConfigured) {
        void deleteGlobalClassificadoAvaliacao(avaliacaoId, autorId);
      }
    },
    [commitLocalState]
  );

  // Relatos de Bugs / Erros do App
  const addBugReport = useCallback(
    (report: Omit<BugReportItem, 'id' | 'criadoEm'>) => {
      const created: BugReportItem = {
        ...report,
        id: `bug_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        criadoEm: new Date().toISOString(),
      };
      commitLocalState((prev) => ({
        ...prev,
        bugReports: [created, ...(prev.bugReports || [])],
      }));
      return created;
    },
    [commitLocalState]
  );

  const deleteBugReport = useCallback(
    (id: string) => {
      commitLocalState((prev) => ({
        ...prev,
        bugReports: (prev.bugReports || []).filter((b) => b.id !== id),
      }));
    },
    [commitLocalState]
  );

  // Suporte: Chat direto com o Gestor (por obra) + Chat Offline local no app
  const addSuporteMensagem = useCallback(
    (msg: Omit<SuporteMensagemItem, 'id' | 'criadoEm'>) => {
      const created: SuporteMensagemItem = {
        ...msg,
        id: `sup_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        criadoEm: new Date().toISOString(),
      };
      updateActiveProject(
        (p) => ({
          ...p,
          suporteMensagens: [...(p.suporteMensagens || []), created],
        }),
        ['suporteMensagens']
      );
      return created;
    },
    [updateActiveProject]
  );

  const deleteSuporteMensagem = useCallback(
    (id: string) => {
      updateActiveProject(
        (p) => ({
          ...p,
          suporteMensagens: (p.suporteMensagens || []).filter((m) => m.id !== id),
        }),
        ['suporteMensagens']
      );
    },
    [updateActiveProject]
  );

  const addOfflineChatMensagem = useCallback(
    (msg: Omit<OfflineChatMensagemItem, 'id' | 'criadoEm'>) => {
      const created: OfflineChatMensagemItem = {
        ...msg,
        id: `offchat_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        criadoEm: new Date().toISOString(),
      };
      commitLocalState((prev) => ({
        ...prev,
        offlineChatMessages: [...(prev.offlineChatMessages || []), created],
      }));
      return created;
    },
    [commitLocalState]
  );

  const deleteOfflineChatMensagem = useCallback(
    (id: string) => {
      commitLocalState((prev) => ({
        ...prev,
        offlineChatMessages: (prev.offlineChatMessages || []).filter((m) => m.id !== id),
      }));
    },
    [commitLocalState]
  );

  const clearOfflineChatMensagens = useCallback(() => {
    commitLocalState((prev) => ({
      ...prev,
      offlineChatMessages: [],
    }));
  }, [commitLocalState]);

  const updateGestorProfilePhone = useCallback(
    (telefone: string) => {
      commitLocalState(
        (prev) => ({
          ...prev,
          gestorProfile: {
            ...(prev.gestorProfile ?? DEFAULT_GESTOR_PROFILE),
            telefone: telefone.trim(),
          },
        }),
        { workspace: true }
      );
    },
    [commitLocalState]
  );

  const updateAppSettings = useCallback(
    (patch: Partial<AppSettings>) => {
      const safePatch: Partial<AppSettings> = {
        ...patch,
        ...(patch.propagandaHorizontal
          ? {
              propagandaHorizontal: {
                ...patch.propagandaHorizontal,
                imageDataUrl: rejectEmbeddedPhotoDataUri(patch.propagandaHorizontal.imageDataUrl),
              },
            }
          : {}),
        ...(patch.propagandaHorizontal2
          ? {
              propagandaHorizontal2: {
                ...patch.propagandaHorizontal2,
                imageDataUrl: rejectEmbeddedPhotoDataUri(patch.propagandaHorizontal2.imageDataUrl),
              },
            }
          : {}),
        ...(patch.propagandaHorizontal3
          ? {
              propagandaHorizontal3: {
                ...patch.propagandaHorizontal3,
                imageDataUrl: rejectEmbeddedPhotoDataUri(patch.propagandaHorizontal3.imageDataUrl),
              },
            }
          : {}),
        ...(patch.propagandaHorizontal4
          ? {
              propagandaHorizontal4: {
                ...patch.propagandaHorizontal4,
                imageDataUrl: rejectEmbeddedPhotoDataUri(patch.propagandaHorizontal4.imageDataUrl),
              },
            }
          : {}),
        ...(patch.propagandaVertical
          ? {
              propagandaVertical: {
                ...patch.propagandaVertical,
                imageDataUrl: rejectEmbeddedPhotoDataUri(patch.propagandaVertical.imageDataUrl),
              },
            }
          : {}),
        ...(patch.propagandaVertical2
          ? {
              propagandaVertical2: {
                ...patch.propagandaVertical2,
                imageDataUrl: rejectEmbeddedPhotoDataUri(patch.propagandaVertical2.imageDataUrl),
              },
            }
          : {}),
        ...(patch.propagandaFornecedores1
          ? {
              propagandaFornecedores1: {
                ...patch.propagandaFornecedores1,
                imageDataUrl: rejectEmbeddedPhotoDataUri(patch.propagandaFornecedores1.imageDataUrl),
              },
            }
          : {}),
        ...(patch.propagandaFornecedores2
          ? {
              propagandaFornecedores2: {
                ...patch.propagandaFornecedores2,
                imageDataUrl: rejectEmbeddedPhotoDataUri(patch.propagandaFornecedores2.imageDataUrl),
              },
            }
          : {}),
        ...(patch.propagandaVertical3
          ? {
              propagandaVertical3: {
                ...patch.propagandaVertical3,
                imageDataUrl: rejectEmbeddedPhotoDataUri(patch.propagandaVertical3.imageDataUrl),
              },
            }
          : {}),
        ...(patch.propagandaVertical4
          ? {
              propagandaVertical4: {
                ...patch.propagandaVertical4,
                imageDataUrl: rejectEmbeddedPhotoDataUri(patch.propagandaVertical4.imageDataUrl),
              },
            }
          : {}),
        ...(patch.propagandaClassificados5
          ? {
              propagandaClassificados5: {
                ...patch.propagandaClassificados5,
                imageDataUrl: rejectEmbeddedPhotoDataUri(patch.propagandaClassificados5.imageDataUrl),
              },
            }
          : {}),
        ...(patch.propagandaClassificados6
          ? {
              propagandaClassificados6: {
                ...patch.propagandaClassificados6,
                imageDataUrl: rejectEmbeddedPhotoDataUri(patch.propagandaClassificados6.imageDataUrl),
              },
            }
          : {}),
        ...(patch.propagandaClassificados7
          ? {
              propagandaClassificados7: {
                ...patch.propagandaClassificados7,
                imageDataUrl: rejectEmbeddedPhotoDataUri(patch.propagandaClassificados7.imageDataUrl),
              },
            }
          : {}),
        ...(patch.propagandaClassificados8
          ? {
              propagandaClassificados8: {
                ...patch.propagandaClassificados8,
                imageDataUrl: rejectEmbeddedPhotoDataUri(patch.propagandaClassificados8.imageDataUrl),
              },
            }
          : {}),
      };
      commitLocalState(
        (prev) => ({
          ...prev,
          appSettings: {
            ...(prev.appSettings ?? DEFAULT_APP_SETTINGS),
            ...safePatch,
            layoutMode: 'auto',
          },
        }),
        { workspace: true }
      );
    },
    [commitLocalState]
  );

  const resetAppSettings = useCallback(() => {
    commitLocalState(
      (prev) => ({ ...prev, appSettings: DEFAULT_APP_SETTINGS }),
      { workspace: true }
    );
  }, [commitLocalState]);

  // Etapas
  const addEtapa = useCallback(
    (etapa: Omit<Etapa, 'id'>) => {
      const created: Etapa = { ...etapa, id: `etp_${Date.now()}_${Math.random().toString(36).slice(2, 5)}` };
      const hasLabor = typeof created.valorMaoDeObra === 'number' && created.valorMaoDeObra > 0;
      updateActiveProject(
        (p) => {
          const baseCfg = {
            ...createDefaultViabilidadeConfig(),
            ...(p.viabilidadeConfig || {}),
          };
          const nextCfg: ViabilidadeConfig = hasLabor
            ? {
                ...baseCfg,
                maoDeObraEtapaOrcada: {
                  ...(baseCfg.maoDeObraEtapaOrcada || {}),
                  [created.id]: created.valorMaoDeObra as number,
                },
              }
            : baseCfg;
          return syncProjectTotalsFromStages(p, [...p.etapas, created], nextCfg);
        },
        [
          'etapas',
          'viabilidadeConfig',
          'orcamentoTotalPrevisto',
          'valorPorM2Previsto',
          'valorM2MaoDeObraContrato',
          'custoEstimadoMaoDeObra',
          'percentualMaoDeObra',
          'custoEstimadoMateriais',
          'percentualMateriais',
          'outrosCustosPrevistos',
        ]
      );
      return created;
    },
    [updateActiveProject]
  );

  const updateEtapa = useCallback(
    (id: string, patch: Partial<Etapa>) => {
      const hasLaborPatch = 'valorMaoDeObra' in patch && typeof patch.valorMaoDeObra === 'number';
      const hasFinancePatch =
        hasLaborPatch ||
        'valorMaterial' in patch ||
        'valorOutrosCustos' in patch ||
        'valorOrcado' in patch;
      updateActiveProject(
        (p) => {
          const nextEtapas = p.etapas.map((e) => (e.id === id ? { ...e, ...patch } : e));
          if (!hasFinancePatch) {
            return { ...p, etapas: nextEtapas };
          }
          const baseCfg = {
            ...createDefaultViabilidadeConfig(),
            ...(p.viabilidadeConfig || {}),
          };
          const nextCfg: ViabilidadeConfig = hasLaborPatch
            ? {
                ...baseCfg,
                maoDeObraEtapaOrcada: {
                  ...(baseCfg.maoDeObraEtapaOrcada || {}),
                  [id]: Math.max(0, patch.valorMaoDeObra ?? 0),
                },
              }
            : baseCfg;
          return syncProjectTotalsFromStages(p, nextEtapas, nextCfg);
        },
        hasFinancePatch
          ? [
              'etapas',
              'viabilidadeConfig',
              'orcamentoTotalPrevisto',
              'valorPorM2Previsto',
              'valorM2MaoDeObraContrato',
              'custoEstimadoMaoDeObra',
              'percentualMaoDeObra',
              'custoEstimadoMateriais',
              'percentualMateriais',
              'outrosCustosPrevistos',
            ]
          : ['etapas']
      );
    },
    [updateActiveProject]
  );

  const deleteEtapa = useCallback(
    (id: string) => {
      updateActiveProject(
        (p) => {
          const nextEtapas = p.etapas.filter((e) => e.id !== id);
          const baseCfg = {
            ...createDefaultViabilidadeConfig(),
            ...(p.viabilidadeConfig || {}),
          };
          const nextMoOrcada = { ...(baseCfg.maoDeObraEtapaOrcada || {}) };
          delete nextMoOrcada[id];
          const nextMoPrevista = { ...(baseCfg.maoDeObraEtapaPrevista || {}) };
          delete nextMoPrevista[id];
          const nextMoPaga = { ...(baseCfg.maoDeObraEtapaPaga || {}) };
          delete nextMoPaga[id];
          const nextMatEfetivo = { ...(baseCfg.materialEtapaEfetivo || {}) };
          delete nextMatEfetivo[id];

          const nextCfg: ViabilidadeConfig = {
            ...baseCfg,
            maoDeObraEtapaOrcada: nextMoOrcada,
            maoDeObraEtapaPrevista: nextMoPrevista,
            maoDeObraEtapaPaga: nextMoPaga,
            materialEtapaEfetivo: nextMatEfetivo,
          };
          return syncProjectTotalsFromStages(p, nextEtapas, nextCfg);
        },
        [
          'etapas',
          'viabilidadeConfig',
          'orcamentoTotalPrevisto',
          'valorPorM2Previsto',
          'valorM2MaoDeObraContrato',
          'custoEstimadoMaoDeObra',
          'percentualMaoDeObra',
          'custoEstimadoMateriais',
          'percentualMateriais',
          'outrosCustosPrevistos',
        ]
      );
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
      }, ['etapas']);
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
    }, ['etapas']);
  }, [updateActiveProject]);

  // Financeiro
  const addLancamento = useCallback(
    (item: Omit<LancamentoFinanceiro, 'id'>) => {
      const created: LancamentoFinanceiro = {
        ...item,
        id: `fin_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      };
      const deltaPaidAporte =
        created.tipo === 'aporte' && created.status === 'pago'
          ? roundTwo(Math.max(0, Number(created.valor) || 0))
          : 0;
      updateActiveProject(
        (p) => ({
          ...p,
          financeiro: [created, ...p.financeiro],
          ...(typeof p.aportesRecebidosManual === 'number' &&
          Number.isFinite(p.aportesRecebidosManual) &&
          deltaPaidAporte !== 0
            ? {
                aportesRecebidosManual: roundTwo(
                  Math.max(0, p.aportesRecebidosManual + deltaPaidAporte)
                ),
              }
            : {}),
        }),
        deltaPaidAporte !== 0 ? ['financeiro', 'aportesRecebidosManual'] : ['financeiro']
      );
      return created;
    },
    [updateActiveProject]
  );

  const updateLancamento = useCallback(
    (id: string, patch: Partial<LancamentoFinanceiro>) => {
      updateActiveProject(
        (p) => {
          const prevPaidAportes = p.financeiro.reduce(
            (s, f) =>
              f.tipo === 'aporte' && f.status === 'pago'
                ? s + Math.max(0, Number(f.valor) || 0)
                : s,
            0
          );
          const nextFinanceiro = p.financeiro.map((f) => (f.id === id ? { ...f, ...patch } : f));
          const nextPaidAportes = nextFinanceiro.reduce(
            (s, f) =>
              f.tipo === 'aporte' && f.status === 'pago'
                ? s + Math.max(0, Number(f.valor) || 0)
                : s,
            0
          );
          const delta = roundTwo(nextPaidAportes - prevPaidAportes);
          return {
            ...p,
            financeiro: nextFinanceiro,
            ...(typeof p.aportesRecebidosManual === 'number' &&
            Number.isFinite(p.aportesRecebidosManual) &&
            delta !== 0
              ? {
                  aportesRecebidosManual: roundTwo(
                    Math.max(0, p.aportesRecebidosManual + delta)
                  ),
                }
              : {}),
          };
        },
        ['financeiro', 'aportesRecebidosManual']
      );
    },
    [updateActiveProject]
  );

  const deleteLancamento = useCallback(
    (id: string) => {
      updateActiveProject(
        (p) => {
          const target = p.financeiro.find((f) => f.id === id);
          const removedPaidAporte =
            target && target.tipo === 'aporte' && target.status === 'pago'
              ? roundTwo(Math.max(0, Number(target.valor) || 0))
              : 0;
          return {
            ...p,
            financeiro: p.financeiro.filter((f) => f.id !== id),
            ...(typeof p.aportesRecebidosManual === 'number' &&
            Number.isFinite(p.aportesRecebidosManual) &&
            removedPaidAporte !== 0
              ? {
                  aportesRecebidosManual: roundTwo(
                    Math.max(0, p.aportesRecebidosManual - removedPaidAporte)
                  ),
                }
              : {}),
          };
        },
        ['financeiro', 'aportesRecebidosManual']
      );
    },
    [updateActiveProject]
  );

  // Fornecedores manuais (privados do gestor que cadastrou, compartilhados entre todas as obras desse mesmo gestor)
  const addFornecedor = useCallback(
    (fornecedor: Omit<Fornecedor, 'id'>) => {
      const created: Fornecedor = {
        ...fornecedor,
        origem: 'manual',
        isAnunciantePagante: false,
        ownerId: fornecedor.ownerId || supabaseUserId || undefined,
        ownerWorkspaceId: fornecedor.ownerWorkspaceId || activeWorkspaceId || supabaseUserId || 'local',
        criadoEm: fornecedor.criadoEm || new Date().toISOString(),
        atualizadoEm: new Date().toISOString(),
        id: `forn_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      };
      commitLocalState(
        (prev) => ({ ...prev, fornecedores: [created, ...prev.fornecedores] }),
        { workspace: true }
      );
      return created;
    },
    [commitLocalState, supabaseUserId, activeWorkspaceId]
  );

  const updateFornecedor = useCallback(
    (id: string, patch: Partial<Fornecedor>) => {
      commitLocalState(
        (prev) => ({
          ...prev,
          fornecedores: prev.fornecedores.map((f) =>
            f.id === id ? { ...f, ...patch, origem: 'manual', isAnunciantePagante: false, atualizadoEm: new Date().toISOString() } : f
          ),
        }),
        { workspace: true }
      );
    },
    [commitLocalState]
  );

  const deleteFornecedor = useCallback(
    (id: string) => {
      commitLocalState(
        (prev) => ({
          ...prev,
          fornecedores: prev.fornecedores.filter((f) => f.id !== id),
        }),
        { workspace: true }
      );
    },
    [commitLocalState]
  );

  // Fornecedores Anunciantes Pagantes (globais: aparecem para TODOS os usuários de TODAS as obras de TODOS os gestores)
  const addFornecedorAnunciante = useCallback(
    (fornecedor: Omit<Fornecedor, 'id'>) => {
      const nowIso = new Date().toISOString();
      const created: Fornecedor = {
        ...fornecedor,
        origem: 'anunciante',
        isAnunciantePagante: true,
        statusAnuncio: fornecedor.statusAnuncio === 'pausado' ? 'pausado' : 'ativo',
        ownerId: fornecedor.ownerId || supabaseUserId || undefined,
        ownerWorkspaceId: fornecedor.ownerWorkspaceId || activeWorkspaceId || supabaseUserId || 'local',
        anuncianteId: fornecedor.anuncianteId || activeAdvertiserKey,
        anunciantePerfil:
          fornecedor.anunciantePerfil || (isAnunciantePortal ? 'anunciante' : currentRole),
        googleDriveFolderUrl: fornecedor.googleDriveFolderUrl || fornecedorDriveConfig?.folderUrl,
        fotoTipo: fornecedor.fotoTipo || 'logo',
        logoUrl: fornecedor.logoUrl ? rejectEmbeddedPhotoDataUri(fornecedor.logoUrl) || undefined : undefined,
        planoAnunciante:
          fornecedor.planoAnunciante ||
          (isAnunciantePortal ? 'Anunciante Fornecedor' : getPlanDisplayName(subscription.planTier)),
        criadoEm: fornecedor.criadoEm || nowIso,
        atualizadoEm: nowIso,
        id: `forn_adv_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      };
      commitLocalState((prev) => ({
        ...prev,
        fornecedorAnunciantes: [created, ...(prev.fornecedorAnunciantes || [])],
      }));
      if (isSupabaseConfigured && supabaseUserId) {
        void upsertGlobalFornecedorAnunciante(created, supabaseUserId);
      }
      return created;
    },
    [
      activeAdvertiserKey,
      activeWorkspaceId,
      commitLocalState,
      currentRole,
      fornecedorDriveConfig?.folderUrl,
      isAnunciantePortal,
      subscription.planTier,
      supabaseUserId,
    ]
  );

  const updateFornecedorAnunciante = useCallback(
    (id: string, patch: Partial<Fornecedor>) => {
      const safePatch: Partial<Fornecedor> = {
        ...patch,
        ...(patch.logoUrl !== undefined
          ? { logoUrl: patch.logoUrl ? rejectEmbeddedPhotoDataUri(patch.logoUrl) || undefined : undefined }
          : {}),
      };
      let updatedForSync: Fornecedor | null = null;
      commitLocalState((prev) => ({
        ...prev,
        fornecedorAnunciantes: (prev.fornecedorAnunciantes || []).map((f) => {
          if (f.id !== id) return f;
          updatedForSync = {
            ...f,
            ...safePatch,
            origem: 'anunciante',
            isAnunciantePagante: true,
            atualizadoEm: new Date().toISOString(),
          };
          return updatedForSync;
        }),
      }));
      if (isSupabaseConfigured && supabaseUserId && updatedForSync) {
        void upsertGlobalFornecedorAnunciante(updatedForSync, supabaseUserId);
      }
    },
    [commitLocalState, supabaseUserId]
  );

  const deleteFornecedorAnunciante = useCallback(
    (id: string) => {
      commitLocalState((prev) => ({
        ...prev,
        fornecedorAnunciantes: (prev.fornecedorAnunciantes || []).filter((f) => f.id !== id),
      }));
      if (isSupabaseConfigured) {
        void deleteGlobalFornecedorAnunciante(id);
      }
    },
    [commitLocalState]
  );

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

      updateActiveProject(
        (p) => {
          if (!shouldFeed) {
            return { ...p, compras: [created, ...p.compras] };
          }
          const { estoque, estoqueItemId } = applyCompraToEstoque(p.estoque, created);
          return {
            ...p,
            compras: [{ ...created, estoqueItemId }, ...p.compras],
            estoque,
          };
        },
        shouldFeed ? ['compras', 'estoque'] : ['compras']
      );
      return created;
    },
    [updateActiveProject]
  );

  const updateCompra = useCallback(
    (id: string, patch: Partial<CompraItem>) => {
      updateActiveProject(
        (p) => {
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
        },
        ['compras', 'estoque']
      );
    },
    [updateActiveProject]
  );

  const deleteCompra = useCallback(
    (id: string) => {
      updateActiveProject(
        (p) => {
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
        },
        ['compras', 'documentosCompra', 'estoque']
      );
    },
    [updateActiveProject]
  );

  // Documentos de Compra (Notas Fiscais, Recibos e Romaneios)
  const addDocumentoCompra = useCallback(
    (doc: Omit<DocumentoCompraAnexo, 'id' | 'adicionadoEm'>) => {
      const created: DocumentoCompraAnexo = {
        ...doc,
        arquivoDataUrl: doc.arquivoDataUrl
          ? rejectEmbeddedPhotoDataUri(doc.arquivoDataUrl) || undefined
          : undefined,
        id: `doccmp_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        adicionadoEm: new Date().toISOString(),
      };
      updateActiveProject(
        (p) => {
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
        },
        doc.compraId ? ['compras', 'documentosCompra'] : ['documentosCompra']
      );
      return created;
    },
    [updateActiveProject]
  );

  const deleteDocumentoCompra = useCallback(
    (id: string) => {
      updateActiveProject(
        (p) => ({
          ...p,
          documentosCompra: (p.documentosCompra || []).filter((d) => d.id !== id),
        }),
        ['documentosCompra']
      );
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
      updateActiveProject((p) => ({ ...p, diarios: [created, ...p.diarios] }), ['diarios']);
      return created;
    },
    [updateActiveProject, currentRole]
  );

  const updateDiario = useCallback(
    (id: string, patch: Partial<DiarioEntry>): boolean => {
      if (currentRole !== 'gestor') {
        return false;
      }
      updateActiveProject(
        (p) => ({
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
        }),
        ['diarios']
      );
      return true;
    },
    [updateActiveProject, currentRole]
  );

  const deleteDiario = useCallback(
    (id: string) => {
      if (currentRole !== 'gestor') {
        return;
      }
      updateActiveProject(
        (p) => ({
          ...p,
          diarios: p.diarios.filter((d) => d.id !== id),
        }),
        ['diarios']
      );
    },
    [updateActiveProject, currentRole]
  );

  // Fotos
  const addFoto = useCallback(
    (foto: Omit<FotoRelatorio, 'id'>) => {
      const safeImageUrl = rejectEmbeddedPhotoDataUri(foto.imageUrl);
      if (!safeImageUrl) {
        throw new Error('Fotos devem ser enviadas ao Google Drive da obra (nunca salvas no banco de dados).');
      }
      const created: FotoRelatorio = {
        ...foto,
        imageUrl: safeImageUrl,
        id: `fot_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      };
      updateActiveProject((p) => ({ ...p, fotos: [created, ...p.fotos] }), ['fotos']);
      return created;
    },
    [updateActiveProject]
  );

  const deleteFoto = useCallback(
    (id: string) => {
      updateActiveProject(
        (p) => ({
          ...p,
          fotos: p.fotos.filter((f) => f.id !== id),
        }),
        ['fotos']
      );
    },
    [updateActiveProject]
  );

  // Galeria de Fotos da Obra (separada dos Relatórios Fotográficos)
  const addGaleriaFoto = useCallback(
    (foto: Omit<GaleriaFotoItem, 'id'>) => {
      const safeImageUrl = rejectEmbeddedPhotoDataUri(foto.imageUrl);
      if (!safeImageUrl) {
        throw new Error('Fotos devem ser enviadas ao Google Drive da obra (nunca salvas no banco de dados).');
      }
      const created: GaleriaFotoItem = {
        ...foto,
        imageUrl: safeImageUrl,
        id: `gal_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      };
      updateActiveProject(
        (p) => ({
          ...p,
          galeriaFotos: [created, ...(p.galeriaFotos || [])],
        }),
        ['galeriaFotos']
      );
      return created;
    },
    [updateActiveProject]
  );

  const deleteGaleriaFoto = useCallback(
    (id: string) => {
      updateActiveProject(
        (p) => ({
          ...p,
          galeriaFotos: (p.galeriaFotos || []).filter((g) => g.id !== id),
        }),
        ['galeriaFotos']
      );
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
      updateActiveProject((p) => ({ ...p, estoque: [created, ...p.estoque] }), ['estoque']);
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
    (
      itemId: string,
      tipo: 'entrada' | 'saida',
      quantidade: number,
      etapaId: string,
      observacao: string,
      dataISO?: string
    ) => {
      const qtyClean = Math.max(0, Math.round(quantidade * 100) / 100);
      if (qtyClean <= 0) return;
      const movData = (dataISO && dataISO.slice(0, 10)) || todayISO();
      updateActiveProject(
        (p) => ({
          ...p,
          estoque: p.estoque.map((item) => {
            if (item.id !== itemId) return item;
            const rawNext =
              tipo === 'entrada'
                ? item.quantidadeAtual + qtyClean
                : Math.max(0, item.quantidadeAtual - qtyClean);
            const nextQty = Math.round(rawNext * 100) / 100;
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
                  data: movData,
                  tipo,
                  quantidade: qtyClean,
                  etapaId,
                  observacao,
                },
                ...item.movimentos,
              ],
            };
          }),
        }),
        ['estoque']
      );
    },
    [updateActiveProject, triggerBrowserPush]
  );

  const deleteEstoqueMovimento = useCallback(
    (itemId: string, movimentoId: string) => {
      updateActiveProject(
        (p) => ({
          ...p,
          estoque: p.estoque.map((item) => {
            if (item.id !== itemId) return item;
            const target = item.movimentos.find((m) => m.id === movimentoId);
            if (!target) return item;
            const delta = target.tipo === 'saida' ? target.quantidade : -target.quantidade;
            const nextQty = Math.max(0, Math.round((item.quantidadeAtual + delta) * 100) / 100);
            return {
              ...item,
              quantidadeAtual: nextQty,
              movimentos: item.movimentos.filter((m) => m.id !== movimentoId),
            };
          }),
        }),
        ['estoque']
      );
    },
    [updateActiveProject]
  );

  const deleteEstoqueItem = useCallback(
    (id: string) => {
      updateActiveProject(
        (p) => ({
          ...p,
          estoque: p.estoque.filter((e) => e.id !== id),
        }),
        ['estoque']
      );
    },
    [updateActiveProject]
  );

  // Requisições de Materiais (vinculadas ao Estoque após aprovação)
  const addRequisicao = useCallback(
    (input: {
      material: string;
      descricao: string;
      tipoSugerido?: string;
      quantidade: number;
      unidade: UnitMeasure;
      etapaId: string;
      destino: string;
      fornecedorSugerido?: string;
      precoUnitarioSugerido?: number;
      precoUnitarioPago?: number;
      estoqueItemId?: string;
      assinaturaRequisitor?: RequisicaoAssinatura;
    }) => {
      const now = new Date().toISOString();
      const qty = Math.max(0.01, Math.round((Number(input.quantidade) || 0) * 100) / 100);
      const unitSug =
        typeof input.precoUnitarioSugerido === 'number' && input.precoUnitarioSugerido >= 0
          ? Math.round(input.precoUnitarioSugerido * 100) / 100
          : undefined;
      const unitPago =
        currentRole === 'gestor' &&
        typeof input.precoUnitarioPago === 'number' &&
        input.precoUnitarioPago >= 0
          ? Math.round(input.precoUnitarioPago * 100) / 100
          : undefined;

      const existingCount = (activeProject.requisicoes || []).length;
      const nextNum = existingCount + 1;
      const numero = `REQ-${String(nextNum).padStart(3, '0')}`;

      const created: RequisicaoItem = {
        id: `req_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        numero,
        criadoEm: now,
        atualizadoEm: now,
        criadoPorNome: activeUserProfile.nome || (currentRole === 'gestor' ? 'Gestor' : 'Construtor'),
        criadoPorRole: currentRole,
        material: input.material.trim(),
        descricao: input.descricao.trim(),
        tipoSugerido: input.tipoSugerido?.trim() || undefined,
        quantidade: qty,
        unidade: input.unidade,
        etapaId: input.etapaId,
        destino: input.destino.trim(),
        fornecedorSugerido: input.fornecedorSugerido?.trim() || undefined,
        precoUnitarioSugerido: unitSug,
        precoTotalSugerido: typeof unitSug === 'number' ? Math.round(qty * unitSug * 100) / 100 : undefined,
        precoUnitarioPago: unitPago,
        precoTotalPago: typeof unitPago === 'number' ? Math.round(qty * unitPago * 100) / 100 : undefined,
        estoqueItemId: input.estoqueItemId || undefined,
        assinaturaRequisitor: input.assinaturaRequisitor,
        status: input.assinaturaRequisitor ? 'pendente_aprovacao' : 'rascunho',
      };

      updateActiveProject(
        (p) => ({
          ...p,
          requisicoes: [created, ...(p.requisicoes || [])],
        }),
        ['requisicoes']
      );
      return created;
    },
    [activeProject.requisicoes, activeUserProfile.nome, currentRole, updateActiveProject]
  );

  const updateRequisicao = useCallback(
    (
      id: string,
      patch: Partial<
        Pick<
          RequisicaoItem,
          | 'material'
          | 'descricao'
          | 'tipoSugerido'
          | 'quantidade'
          | 'unidade'
          | 'etapaId'
          | 'destino'
          | 'fornecedorSugerido'
          | 'precoUnitarioSugerido'
          | 'precoUnitarioPago'
          | 'fornecedorAprovado'
          | 'observacaoGestor'
          | 'estoqueItemId'
        >
      > & { exigirNovaAssinatura?: boolean }
    ) => {
      const now = new Date().toISOString();
      updateActiveProject(
        (p) => ({
          ...p,
          requisicoes: (p.requisicoes || []).map((req) => {
            if (req.id !== id) return req;
            if (req.status === 'recebida') return req;
            const nextQty =
              typeof patch.quantidade === 'number'
                ? Math.max(0.01, Math.round(patch.quantidade * 100) / 100)
                : req.quantidade;
            const nextUnitSug =
              'precoUnitarioSugerido' in patch
                ? typeof patch.precoUnitarioSugerido === 'number' && patch.precoUnitarioSugerido >= 0
                  ? Math.round(patch.precoUnitarioSugerido * 100) / 100
                  : undefined
                : req.precoUnitarioSugerido;
            const canEditPaidPrice = currentRole === 'gestor';
            const nextUnitPago =
              canEditPaidPrice && 'precoUnitarioPago' in patch
                ? typeof patch.precoUnitarioPago === 'number' && patch.precoUnitarioPago >= 0
                  ? Math.round(patch.precoUnitarioPago * 100) / 100
                  : undefined
                : req.precoUnitarioPago;

            const shouldResetSign =
              Boolean(patch.exigirNovaAssinatura) && req.status !== 'aprovada';

            return {
              ...req,
              material: patch.material !== undefined ? patch.material.trim() : req.material,
              descricao: patch.descricao !== undefined ? patch.descricao.trim() : req.descricao,
              tipoSugerido:
                patch.tipoSugerido !== undefined
                  ? patch.tipoSugerido.trim() || undefined
                  : req.tipoSugerido,
              quantidade: nextQty,
              unidade: patch.unidade ?? req.unidade,
              etapaId: patch.etapaId ?? req.etapaId,
              destino: patch.destino !== undefined ? patch.destino.trim() : req.destino,
              fornecedorSugerido:
                patch.fornecedorSugerido !== undefined
                  ? patch.fornecedorSugerido.trim() || undefined
                  : req.fornecedorSugerido,
              fornecedorAprovado:
                canEditPaidPrice && patch.fornecedorAprovado !== undefined
                  ? patch.fornecedorAprovado.trim() || undefined
                  : req.fornecedorAprovado,
              observacaoGestor:
                canEditPaidPrice && patch.observacaoGestor !== undefined
                  ? patch.observacaoGestor.trim() || undefined
                  : req.observacaoGestor,
              estoqueItemId:
                patch.estoqueItemId !== undefined
                  ? patch.estoqueItemId || undefined
                  : req.estoqueItemId,
              precoUnitarioSugerido: nextUnitSug,
              precoTotalSugerido:
                typeof nextUnitSug === 'number'
                  ? Math.round(nextQty * nextUnitSug * 100) / 100
                  : undefined,
              precoUnitarioPago: nextUnitPago,
              precoTotalPago:
                typeof nextUnitPago === 'number'
                  ? Math.round(nextQty * nextUnitPago * 100) / 100
                  : undefined,
              assinaturaRequisitor: shouldResetSign ? undefined : req.assinaturaRequisitor,
              status: shouldResetSign ? 'rascunho' : req.status,
              motivoRecusa: req.status === 'recusada' && shouldResetSign ? undefined : req.motivoRecusa,
              atualizadoEm: now,
            };
          }),
        }),
        ['requisicoes']
      );
    },
    [currentRole, updateActiveProject]
  );

  const signRequisicao = useCallback(
    (id: string, assinatura: RequisicaoAssinatura) => {
      const now = new Date().toISOString();
      updateActiveProject(
        (p) => ({
          ...p,
          requisicoes: (p.requisicoes || []).map((req) => {
            if (req.id !== id) return req;
            const nextStatus =
              req.status === 'rascunho' || req.status === 'recusada'
                ? 'pendente_aprovacao'
                : req.status;
            return {
              ...req,
              assinaturaRequisitor: assinatura,
              status: nextStatus,
              motivoRecusa: nextStatus === 'pendente_aprovacao' ? undefined : req.motivoRecusa,
              atualizadoEm: now,
            };
          }),
        }),
        ['requisicoes']
      );
    },
    [updateActiveProject]
  );

  const approveRequisicao = useCallback(
    (
      id: string,
      payload: {
        precoUnitarioPago?: number;
        fornecedorAprovado?: string;
        observacaoGestor?: string;
      }
    ) => {
      if (currentRole !== 'gestor') return;
      const now = new Date().toISOString();
      const approver = activeUserProfile.nome || 'Gestor';
      updateActiveProject(
        (p) => ({
          ...p,
          requisicoes: (p.requisicoes || []).map((req) => {
            if (req.id !== id) return req;
            const resolvedUnitPaid =
              typeof payload.precoUnitarioPago === 'number' && payload.precoUnitarioPago >= 0
                ? Math.round(payload.precoUnitarioPago * 100) / 100
                : req.precoUnitarioPago ?? req.precoUnitarioSugerido;
            return {
              ...req,
              status: 'aprovada',
              precoUnitarioPago: resolvedUnitPaid,
              precoTotalPago:
                typeof resolvedUnitPaid === 'number'
                  ? Math.round(req.quantidade * resolvedUnitPaid * 100) / 100
                  : undefined,
              fornecedorAprovado:
                payload.fornecedorAprovado?.trim() ||
                req.fornecedorAprovado ||
                req.fornecedorSugerido ||
                undefined,
              observacaoGestor: payload.observacaoGestor?.trim() || req.observacaoGestor || undefined,
              aprovadoPorNome: approver,
              aprovadoEm: now,
              motivoRecusa: undefined,
              atualizadoEm: now,
            };
          }),
        }),
        ['requisicoes']
      );
      triggerBrowserPush(
        'Requisição aprovada',
        'O pedido foi liberado e já está pendente de recebimento no Estoque.'
      );
    },
    [activeUserProfile.nome, currentRole, triggerBrowserPush, updateActiveProject]
  );

  const rejectRequisicao = useCallback(
    (id: string, motivo: string) => {
      if (currentRole !== 'gestor') return;
      const now = new Date().toISOString();
      const approver = activeUserProfile.nome || 'Gestor';
      updateActiveProject(
        (p) => ({
          ...p,
          requisicoes: (p.requisicoes || []).map((req) => {
            if (req.id !== id) return req;
            return {
              ...req,
              status: 'recusada',
              aprovadoPorNome: approver,
              aprovadoEm: now,
              motivoRecusa: motivo.trim() || 'Recusada pelo gestor.',
              atualizadoEm: now,
            };
          }),
        }),
        ['requisicoes']
      );
    },
    [activeUserProfile.nome, currentRole, updateActiveProject]
  );

  const receiveRequisicaoToEstoque = useCallback(
    (
      id: string,
      payload: {
        estoqueItemId?: string;
        materialNome?: string;
        unidade?: UnitMeasure;
        quantidadeRecebida: number;
        custoUnitarioPago?: number;
        etapaId?: string;
        observacao?: string;
        dataRecebimento?: string;
        anexos?: RequisicaoAnexo[];
      }
    ) => {
      if (currentRole !== 'gestor' && currentRole !== 'construtor') return;
      const qtyReceived = Math.max(0.01, Math.round((Number(payload.quantidadeRecebida) || 0) * 100) / 100);
      const now = new Date().toISOString();
      const movDate = (payload.dataRecebimento && payload.dataRecebimento.slice(0, 10)) || todayISO();
      const receiverName =
        activeUserProfile.nome || (currentRole === 'gestor' ? 'Gestor' : 'Construtor');

      updateActiveProject(
        (p) => {
          const req = (p.requisicoes || []).find((r) => r.id === id);
          if (!req || req.status !== 'aprovada') return p;

          const targetMaterialName = (payload.materialNome || req.material).trim();
          const targetUnit = payload.unidade || req.unidade;
          const unitPaid =
            typeof payload.custoUnitarioPago === 'number' && payload.custoUnitarioPago >= 0
              ? Math.round(payload.custoUnitarioPago * 100) / 100
              : req.precoUnitarioPago ?? req.precoUnitarioSugerido ?? 0;

          const anexos = payload.anexos || [];
          const primaryAnexo = anexos[0];
          const obsParts = [`Recebimento ${req.numero}`];
          if (req.destino) obsParts.push(`Destino: ${req.destino}`);
          if (primaryAnexo?.nome) obsParts.push(`Anexo: ${primaryAnexo.nome}`);
          if (payload.observacao?.trim()) obsParts.push(payload.observacao.trim());

          const movement = {
            id: `mov_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
            data: movDate,
            tipo: 'entrada' as const,
            quantidade: qtyReceived,
            etapaId: payload.etapaId ?? req.etapaId,
            observacao: obsParts.join(' · '),
            requisicaoId: req.id,
            requisicaoNumero: req.numero,
            anexoUrl: primaryAnexo?.url,
            anexoNome: primaryAnexo?.nome,
            custoUnitario: unitPaid > 0 ? unitPaid : undefined,
            responsavel: receiverName,
          };

          const normName = targetMaterialName.toLowerCase();
          const existingIdx = p.estoque.findIndex(
            (i) =>
              (payload.estoqueItemId && i.id === payload.estoqueItemId) ||
              (req.estoqueItemId && i.id === req.estoqueItemId) ||
              i.material.trim().toLowerCase() === normName
          );

          let linkedEstoqueId = '';
          let nextEstoque: EstoqueItem[];
          if (existingIdx >= 0) {
            const target = p.estoque[existingIdx];
            linkedEstoqueId = target.id;
            const totalQty = Math.round((target.quantidadeAtual + qtyReceived) * 100) / 100;
            const weightedCost =
              totalQty > 0 && unitPaid > 0
                ? Math.round(
                    ((target.quantidadeAtual * target.custoUnitario + qtyReceived * unitPaid) /
                      totalQty) *
                      100
                  ) / 100
                : target.custoUnitario;
            nextEstoque = p.estoque.map((item, idx) =>
              idx === existingIdx
                ? {
                    ...item,
                    quantidadeAtual: totalQty,
                    custoUnitario: unitPaid > 0 ? weightedCost : item.custoUnitario,
                    movimentos: [movement, ...item.movimentos],
                  }
                : item
            );
          } else {
            linkedEstoqueId = `est_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
            const newItem: EstoqueItem = {
              id: linkedEstoqueId,
              material: targetMaterialName,
              unidade: targetUnit,
              quantidadeAtual: qtyReceived,
              estoqueMinimo: 0,
              custoUnitario: unitPaid,
              movimentos: [movement],
            };
            nextEstoque = [newItem, ...p.estoque];
          }

          return {
            ...p,
            estoque: nextEstoque,
            requisicoes: (p.requisicoes || []).map((r) =>
              r.id === id
                ? {
                    ...r,
                    status: 'recebida',
                    estoqueItemId: linkedEstoqueId,
                    precoUnitarioPago: unitPaid > 0 ? unitPaid : r.precoUnitarioPago,
                    precoTotalPago:
                      unitPaid > 0
                        ? Math.round(qtyReceived * unitPaid * 100) / 100
                        : r.precoTotalPago,
                    recebidoPorNome: receiverName,
                    recebidoPorRole: currentRole,
                    recebidoEm: now,
                    quantidadeRecebida: qtyReceived,
                    observacaoRecebimento: payload.observacao?.trim() || undefined,
                    anexosRecebimento: anexos,
                    atualizadoEm: now,
                  }
                : r
            ),
          };
        },
        ['requisicoes', 'estoque']
      );

      triggerBrowserPush(
        'Material recebido no estoque',
        `A requisição foi recebida por ${receiverName} e o saldo foi atualizado automaticamente.`
      );
    },
    [activeUserProfile.nome, currentRole, triggerBrowserPush, updateActiveProject]
  );

  const deleteRequisicao = useCallback(
    (id: string) => {
      updateActiveProject(
        (p) => ({
          ...p,
          requisicoes: (p.requisicoes || []).filter((r) => r.id !== id),
        }),
        ['requisicoes']
      );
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
      updateActiveProject((p) => ({ ...p, perdas: [created, ...p.perdas] }), ['perdas']);
      triggerBrowserPush(
        `Nova ocorrência de ${created.tipo === 'retrabalho' ? 'Retrabalho' : 'Perda'}`,
        `${created.descricao} — impacto estimado de R$ ${created.custoEstimado.toFixed(2)}`
      );
      return created;
    },
    [updateActiveProject, triggerBrowserPush]
  );

  const updatePerdaStatus = useCallback(
    (id: string, status: PerdaStatus) => {
      updateActiveProject(
        (p) => ({
          ...p,
          perdas: p.perdas.map((pr) => (pr.id === id ? { ...pr, status } : pr)),
        }),
        ['perdas']
      );
    },
    [updateActiveProject]
  );

  const togglePerdaStatus = useCallback(
    (id: string) => {
      updateActiveProject(
        (p) => ({
          ...p,
          perdas: p.perdas.map((pr) =>
            pr.id === id ? { ...pr, status: pr.status === 'resolvida' ? 'aberta' : 'resolvida' } : pr
          ),
        }),
        ['perdas']
      );
    },
    [updateActiveProject]
  );

  const deletePerda = useCallback(
    (id: string) => {
      updateActiveProject(
        (p) => ({
          ...p,
          perdas: p.perdas.filter((pr) => pr.id !== id),
        }),
        ['perdas']
      );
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
      updateActiveProject((p) => ({ ...p, assinaturas: [created, ...p.assinaturas] }), ['assinaturas']);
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
      updateActiveProject(
        (p) => ({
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
        }),
        ['assinaturas']
      );
    },
    [updateActiveProject]
  );

  const deleteAssinaturaDoc = useCallback(
    (id: string) => {
      updateActiveProject(
        (p) => ({
          ...p,
          assinaturas: p.assinaturas.filter((d) => d.id !== id),
        }),
        ['assinaturas']
      );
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
        fotoUrl: item.fotoUrl ? rejectEmbeddedPhotoDataUri(item.fotoUrl) || undefined : undefined,
        id: `col_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        faltas: Array.isArray(item.faltas) ? item.faltas : [],
        criadoEm: new Date().toISOString(),
      };
      updateActiveProject(
        (p) => ({
          ...p,
          colaboradores: [created, ...(p.colaboradores || [])],
        }),
        ['colaboradores']
      );
      return created;
    },
    [updateActiveProject]
  );

  const updateColaborador = useCallback(
    (id: string, patch: Partial<ColaboradorItem>) => {
      const safePatch: Partial<ColaboradorItem> =
        'fotoUrl' in patch
          ? {
              ...patch,
              fotoUrl: patch.fotoUrl ? rejectEmbeddedPhotoDataUri(patch.fotoUrl) || undefined : undefined,
            }
          : patch;
      updateActiveProject(
        (p) => ({
          ...p,
          colaboradores: (p.colaboradores || []).map((c) =>
            c.id === id ? { ...c, ...safePatch, id: c.id } : c
          ),
        }),
        ['colaboradores']
      );
    },
    [updateActiveProject]
  );

  const deleteColaborador = useCallback(
    (id: string) => {
      updateActiveProject(
        (p) => ({
          ...p,
          colaboradores: (p.colaboradores || []).filter((c) => c.id !== id),
        }),
        ['colaboradores']
      );
    },
    [updateActiveProject]
  );

  const addColaboradorFalta = useCallback(
    (colaboradorId: string, falta: Omit<ColaboradorFalta, 'id'>) => {
      const createdFalta: ColaboradorFalta = {
        ...falta,
        id: `flt_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      };
      updateActiveProject(
        (p) => ({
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
        }),
        ['colaboradores']
      );
      return createdFalta;
    },
    [updateActiveProject]
  );

  const deleteColaboradorFalta = useCallback(
    (colaboradorId: string, faltaId: string) => {
      updateActiveProject(
        (p) => ({
          ...p,
          colaboradores: (p.colaboradores || []).map((c) =>
            c.id === colaboradorId
              ? {
                  ...c,
                  faltas: (c.faltas || []).filter((f) => f.id !== faltaId),
                }
              : c
          ),
        }),
        ['colaboradores']
      );
    },
    [updateActiveProject]
  );

  const addColaboradorPagamento = useCallback(
    (colaboradorId: string, pagamento: Omit<ColaboradorPagamento, 'id' | 'criadoEm'>) => {
      const createdPagamento: ColaboradorPagamento = {
        ...pagamento,
        valor: roundTwo(Math.max(0, Number(pagamento.valor) || 0)),
        id: `pag_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        criadoEm: new Date().toISOString(),
      };
      updateActiveProject(
        (p) => ({
          ...p,
          colaboradores: (p.colaboradores || []).map((c) =>
            c.id === colaboradorId
              ? {
                  ...c,
                  pagamentos: [createdPagamento, ...(c.pagamentos || [])].sort((a, b) =>
                    b.data.localeCompare(a.data)
                  ),
                }
              : c
          ),
        }),
        ['colaboradores']
      );
      return createdPagamento;
    },
    [updateActiveProject]
  );

  const deleteColaboradorPagamento = useCallback(
    (colaboradorId: string, pagamentoId: string) => {
      updateActiveProject(
        (p) => ({
          ...p,
          colaboradores: (p.colaboradores || []).map((c) =>
            c.id === colaboradorId
              ? {
                  ...c,
                  pagamentos: (c.pagamentos || []).filter((pg) => pg.id !== pagamentoId),
                }
              : c
          ),
        }),
        ['colaboradores']
      );
    },
    [updateActiveProject]
  );

  const addDiarioFaltaManual = useCallback(
    (item: Omit<DiarioFaltaManual, 'id' | 'criadoEm' | 'criadoPor'>) => {
      const created: DiarioFaltaManual = {
        ...item,
        id: `dfm_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        criadoPor: currentRole,
        criadoEm: new Date().toISOString(),
      };
      updateActiveProject(
        (p) => ({
          ...p,
          faltasManuaisDiario: [created, ...(p.faltasManuaisDiario || [])].sort((a, b) =>
            b.data.localeCompare(a.data)
          ),
        }),
        ['faltasManuaisDiario']
      );
      return created;
    },
    [updateActiveProject, currentRole]
  );

  const deleteDiarioFaltaManual = useCallback(
    (id: string) => {
      updateActiveProject(
        (p) => ({
          ...p,
          faltasManuaisDiario: (p.faltasManuaisDiario || []).filter((f) => f.id !== id),
        }),
        ['faltasManuaisDiario']
      );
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
      updateActiveProject(
        (p) => ({
          ...p,
          diasParados: [created, ...(p.diasParados || [])].sort((a, b) =>
            b.data.localeCompare(a.data)
          ),
        }),
        ['diasParados']
      );
      return created;
    },
    [updateActiveProject]
  );

  const deleteDiaParado = useCallback(
    (id: string) => {
      updateActiveProject(
        (p) => ({
          ...p,
          diasParados: (p.diasParados || []).filter((d) => d.id !== id),
        }),
        ['diasParados']
      );
    },
    [updateActiveProject]
  );

  const updateViabilidadeConfig = useCallback(
    (patch: Partial<ViabilidadeConfig>) => {
      const hasStageMoOverrides =
        patch.maoDeObraEtapaOrcada !== undefined &&
        Object.keys(patch.maoDeObraEtapaOrcada).length > 0;
      const hasGlobalMoChange = typeof patch.maoDeObraTotalOrcada === 'number';
      updateActiveProject(
        (p) => {
          const base = {
            ...createDefaultViabilidadeConfig(),
            ...(p.viabilidadeConfig || {}),
          };
          const nextEtapas = hasStageMoOverrides
            ? p.etapas.map((etp) => {
                const overrideVal = patch.maoDeObraEtapaOrcada?.[etp.id];
                if (typeof overrideVal !== 'number') return etp;
                const cleanMo = roundTwo(Math.max(0, overrideVal));
                const hasExplicitMat = typeof etp.valorMaterial === 'number';
                const currMat = hasExplicitMat
                  ? roundTwo(Math.max(0, etp.valorMaterial as number))
                  : Math.max(0, roundTwo((etp.valorOrcado || 0) - cleanMo));
                const currOutros =
                  typeof etp.valorOutrosCustos === 'number'
                    ? roundTwo(Math.max(0, etp.valorOutrosCustos))
                    : 0;
                const componentsSum = roundTwo(cleanMo + currMat + currOutros);
                const nextTotal = hasExplicitMat
                  ? componentsSum
                  : Math.max(componentsSum, etp.valorOrcado || 0);
                const nextMat = hasExplicitMat
                  ? currMat
                  : Math.max(0, roundTwo(nextTotal - cleanMo - currOutros));
                return {
                  ...etp,
                  valorMaoDeObra: cleanMo,
                  valorOrcado: nextTotal,
                  valorMaterial: nextMat,
                };
              })
            : p.etapas;

          const nextCfg: ViabilidadeConfig = {
            ...base,
            ...patch,
            lucroEtapaMetaValor: patch.lucroEtapaMetaValor ?? base.lucroEtapaMetaValor,
            lucroEtapaMetaPct: patch.lucroEtapaMetaPct ?? base.lucroEtapaMetaPct,
            maoDeObraEtapaOrcada: patch.maoDeObraEtapaOrcada ?? base.maoDeObraEtapaOrcada,
            maoDeObraEtapaPrevista: patch.maoDeObraEtapaPrevista ?? base.maoDeObraEtapaPrevista,
            maoDeObraEtapaPaga: patch.maoDeObraEtapaPaga ?? base.maoDeObraEtapaPaga,
            materialEtapaEfetivo: patch.materialEtapaEfetivo ?? base.materialEtapaEfetivo,
            outrosCustosEtapaPrevisto:
              patch.outrosCustosEtapaPrevisto ?? base.outrosCustosEtapaPrevisto,
          };

          if (hasStageMoOverrides) {
            return syncProjectTotalsFromStages(p, nextEtapas, nextCfg);
          }

          if (hasGlobalMoChange) {
            const nextMo = roundTwo(Math.max(0, patch.maoDeObraTotalOrcada as number));
            const area = Math.max(0, p.areaTotalPrevista || 0);
            const total = Math.max(0, p.orcamentoTotalPrevisto || 0);
            return {
              ...p,
              etapas: nextEtapas,
              custoEstimadoMaoDeObra: nextMo,
              percentualMaoDeObra:
                total > 0 ? roundTwo((nextMo / total) * 100) : p.percentualMaoDeObra,
              valorM2MaoDeObraContrato:
                area > 0 ? roundTwo(nextMo / area) : p.valorM2MaoDeObraContrato,
              viabilidadeConfig: nextCfg,
            };
          }

          return {
            ...p,
            etapas: nextEtapas,
            viabilidadeConfig: nextCfg,
          };
        },
        hasStageMoOverrides
          ? [
              'viabilidadeConfig',
              'etapas',
              'orcamentoTotalPrevisto',
              'valorPorM2Previsto',
              'valorM2MaoDeObraContrato',
              'custoEstimadoMaoDeObra',
              'percentualMaoDeObra',
              'custoEstimadoMateriais',
              'percentualMateriais',
              'outrosCustosPrevistos',
            ]
          : hasGlobalMoChange
            ? [
                'viabilidadeConfig',
                'custoEstimadoMaoDeObra',
                'percentualMaoDeObra',
                'valorM2MaoDeObraContrato',
              ]
            : ['viabilidadeConfig']
      );
    },
    [updateActiveProject]
  );

  const updateAutoReportConfig = useCallback(
    (patch: Partial<AutoReportConfig>) => {
      updateActiveProject(
        (p) => ({
          ...p,
          autoReportConfig: { ...p.autoReportConfig, ...patch },
        }),
        ['autoReportConfig']
      );
    },
    [updateActiveProject]
  );

  const updatePushPreferences = useCallback(
    (patch: Partial<PushPreferences>) => {
      updateActiveProject(
        (p) => ({
          ...p,
          pushPreferences: { ...p.pushPreferences, ...patch },
        }),
        ['pushPreferences']
      );
    },
    [updateActiveProject]
  );

  const markAlertRead = useCallback(
    (id: string) => {
      commitLocalState(
        (prev) => ({
          ...prev,
          readAlertIds: prev.readAlertIds.includes(id)
            ? prev.readAlertIds
            : [...prev.readAlertIds, id],
        }),
        { workspace: true }
      );
    },
    [commitLocalState]
  );

  const markAllAlertsRead = useCallback(
    (ids: string[]) => {
      commitLocalState(
        (prev) => ({
          ...prev,
          readAlertIds: Array.from(new Set([...prev.readAlertIds, ...ids])),
        }),
        { workspace: true }
      );
    },
    [commitLocalState]
  );

  // Computed Critical Alerts for the active project
  const criticalAlerts: CriticalAlert[] = useMemo(() => {
    const alerts: CriticalAlert[] = [];
    const today = todayISO();
    const prefs = activeProject.pushPreferences;

    if (
      isSupabaseConfigured &&
      currentRole === 'gestor' &&
      supabaseHealth &&
      (!supabaseHealth.tablesReady || !supabaseHealth.multiUserReady)
    ) {
      const id = !supabaseHealth.tablesReady
        ? 'alert_supabase_tables_pending'
        : 'alert_supabase_multiuser_pending';
      alerts.push({
        id,
        titulo: !supabaseHealth.tablesReady
          ? 'Banco de dados na nuvem aguardando ativação'
          : 'Atualize o SQL do Supabase para Multi-Usuário',
        mensagem:
          'Os lançamentos atuais estão salvos apenas neste navegador. Vá em Configurações > Banco de Dados na Nuvem, copie o Script SQL completo, execute no SQL Editor do Supabase e clique em Testar Conexão.',
        severidade: 'critico',
        modulo: 'configuracoes',
        timestamp: today,
        lida: state.readAlertIds.includes(id),
      });
    }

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
      const finSummary = computeProjectFinancialSummary(activeProject);
      const orcamentoBase = finSummary.custoTotalDaObra;
      if (orcamentoBase > 0 && finSummary.totalPago > orcamentoBase) {
        const id = `alert_budget_paid_${activeProject.id}_${Math.round(finSummary.totalPago)}`;
        alerts.push({
          id,
          titulo: 'Custo total da obra ultrapassado (Pagos)',
          mensagem: `Os valores pagos (${finSummary.totalPago.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}) superaram o custo total previsto (${orcamentoBase.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}).`,
          severidade: 'critico',
          modulo: 'financeiro',
          timestamp: today,
          lida: state.readAlertIds.includes(id),
        });
      } else if (orcamentoBase > 0 && finSummary.totalLancado > orcamentoBase) {
        const id = `alert_budget_${activeProject.id}_${Math.round(finSummary.totalLancado)}`;
        alerts.push({
          id,
          titulo: 'Comprometimento financeiro acima do previsto',
          mensagem: `O total lançado (${finSummary.totalLancado.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}, sendo ${finSummary.totalPago.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })} pagos) superou o custo total previsto (${orcamentoBase.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}).`,
          severidade: 'atencao',
          modulo: 'financeiro',
          timestamp: today,
          lida: state.readAlertIds.includes(id),
        });
      }
    }

    if (prefs.alertaPerdaRetrabalho) {
      activeProject.perdas
        .filter((p) => p.status !== 'resolvida')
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

    if (currentRole === 'gestor' || currentRole === 'construtor') {
      (activeProject.requisicoes || []).forEach((req) => {
        if (req.status === 'rascunho') {
          const id = `alert_req_sign_${req.id}`;
          alerts.push({
            id,
            titulo: `Requisição aguardando assinatura: ${req.numero}`,
            mensagem: `${req.material} (${req.quantidade} ${req.unidade}) · Destino: ${req.destino || 'Geral da Obra'}.`,
            severidade: 'atencao',
            modulo: 'requisicoes',
            timestamp: req.atualizadoEm || req.criadoEm,
            lida: state.readAlertIds.includes(id),
          });
        } else if (req.status === 'pendente_aprovacao') {
          const id = `alert_req_aprov_${req.id}`;
          alerts.push({
            id,
            titulo:
              currentRole === 'gestor'
                ? `Requisição para aprovar: ${req.numero}`
                : `Requisição aguardando aprovação: ${req.numero}`,
            mensagem: `${req.material} (${req.quantidade} ${req.unidade}) solicitada por ${req.criadoPorNome}.`,
            severidade: currentRole === 'gestor' ? 'critico' : 'info',
            modulo: 'requisicoes',
            timestamp: req.atualizadoEm || req.criadoEm,
            lida: state.readAlertIds.includes(id),
          });
        } else if (req.status === 'aprovada') {
          const id = `alert_req_stock_${req.id}`;
          alerts.push({
            id,
            titulo: `Requisição pendente no Estoque: ${req.numero}`,
            mensagem: `${req.material} (${req.quantidade} ${req.unidade}) aprovada. Ao receber, dê entrada com NF ou romaneio.`,
            severidade: 'atencao',
            modulo: 'estoque',
            timestamp: req.aprovadoEm || req.atualizadoEm || req.criadoEm,
            lida: state.readAlertIds.includes(id),
          });
        } else if (req.status === 'recusada') {
          const id = `alert_req_rej_${req.id}`;
          alerts.push({
            id,
            titulo: `Requisição recusada: ${req.numero}`,
            mensagem: req.motivoRecusa
              ? `${req.material} · Motivo: ${req.motivoRecusa}`
              : `${req.material} recusada pelo gestor.`,
            severidade: 'critico',
            modulo: 'requisicoes',
            timestamp: req.aprovadoEm || req.atualizadoEm || req.criadoEm,
            lida: state.readAlertIds.includes(id),
          });
        }
      });
    }

    return alerts;
  }, [activeProject, state.readAlertIds, currentRole, supabaseHealth]);

  const supabaseStatus: SupabaseCloudStatus = useMemo(
    () => ({
      configured: isSupabaseConfigured,
      url: configuredSupabaseUrl,
      userEmail: supabaseUserEmail,
      isAuthenticated: Boolean(supabaseUserId),
      portalCloudConnected: Boolean(supabaseUserId || portalCloudActive),
      tablesReady: supabaseHealth ? supabaseHealth.tablesReady : null,
      multiUserReady: supabaseHealth ? supabaseHealth.multiUserReady : null,
      realtimeConnected,
      missingTables: supabaseHealth?.missingTables ?? [],
      syncState: supabaseSyncState,
      lastSyncAt: supabaseLastSyncAt,
      lastError: supabaseLastError,
    }),
    [
      supabaseUserEmail,
      supabaseUserId,
      portalCloudActive,
      realtimeConnected,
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
    fornecedorAnunciantes: state.fornecedorAnunciantes || [],
    canPublishFornecedorAnunciante,
    fornecedorDriveConfig,
    fornecedorPremium,
    isFornecedorPremiumActive,
    updateFornecedorDriveConfig,
    activateFornecedorPremium,
    cancelFornecedorPremium,
    supabaseUserId,
    classificados: state.classificados || [],
    classificadosDriveConfig,
    activeAdvertiserKey,
    anuncianteSession: state.anuncianteSession || null,
    activeAnuncianteAccount,
    isAnunciantePortal,
    registerAnunciante,
    loginAnunciante,
    logoutAnunciante,
    visitantePremium,
    isVisitantePremiumActive,
    canPublishClassificados,
    updateClassificadosDriveConfig,
    activateVisitantePremium,
    cancelVisitantePremium,
    bugReports: state.bugReports || [],
    offlineChatMessages: state.offlineChatMessages || [],
    criticalAlerts,
    supabaseStatus,
    subscription,
    subscriptionActive,
    teamMembers,
    usageCounts,
    upgradePrompt,
    hasFeature,
    openUpgradeModal,
    openFeatureUpgradeModal,
    closeUpgradeModal,
    addTeamMemberInvite,
    toggleTeamMemberActive,
    removeTeamMemberInvite,
    activatePlanTier,
    enableDeveloperFullAccess,
    disableDeveloperFullAccess,
    updateSubscriptionStatus,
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
    updateProjectGoogleDrive,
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
    addClassificado,
    updateClassificado,
    deleteClassificado,
    saveClassificadoAvaliacao,
    deleteClassificadoAvaliacao,
    addBugReport,
    deleteBugReport,
    addSuporteMensagem,
    deleteSuporteMensagem,
    addOfflineChatMensagem,
    deleteOfflineChatMensagem,
    clearOfflineChatMensagens,
    updateGestorProfilePhone,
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
    addFornecedorAnunciante,
    updateFornecedorAnunciante,
    deleteFornecedorAnunciante,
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
    deleteEstoqueMovimento,
    deleteEstoqueItem,
    addRequisicao,
    updateRequisicao,
    signRequisicao,
    approveRequisicao,
    rejectRequisicao,
    receiveRequisicaoToEstoque,
    deleteRequisicao,
    addPerda,
    updatePerdaStatus,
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
    addColaboradorPagamento,
    deleteColaboradorPagamento,
    addDiarioFaltaManual,
    deleteDiarioFaltaManual,
    addDiaParado,
    deleteDiaParado,
    updateViabilidadeConfig,
    updateAutoReportConfig,
    updatePushPreferences,
    markAlertRead,
    markAllAlertsRead,
    triggerBrowserPush,
  };
}
