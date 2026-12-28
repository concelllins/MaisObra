import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowUpRight,
  Calendar,
  Camera,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  DollarSign,
  Edit3,
  FileSignature,
  Images,
  Lock,
  Maximize2,
  MessageCircle,
  Minimize2,
  Package,
  PieChart,
  Plus,
  Ruler,
  TrendingUp,
} from 'lucide-react';
import {
  AdSlotConfig,
  CriticalAlert,
  DiaParadoItem,
  Etapa,
  Fornecedor,
  GoogleDriveProjectConfig,
  LancamentoFinanceiro,
  ObraProject,
  TabId,
  UserRole,
  ViabilidadeConfig,
} from '../types';
import { formatCurrency, formatDateBR, formatNumber } from '../utils/format';
import {
  buildMonthRange,
  buildProjectPatchFromPropertyField,
  computeLivePropertyMetricsPreview,
  computePhysicalProgress,
  computeProjectFinancialSummary,
  computeProjectViability,
  computePropertyMetricsSummary,
  parseFlexibleDecimal,
  PropertyEditableField,
  roundTwo,
} from '../utils/viability';
import { NavSignal } from '../utils/navTopics';
import { FinanceiroView } from './FinanceiroView';
import { ViabilidadeView } from './ViabilidadeView';
import { ResumoView } from './ResumoView';
import { PropagandaSlot } from './PropagandaSlot';
import { GoogleDriveLinkCard } from './GoogleDriveLinkCard';
import { DriveImage } from './DriveImage';
import { DriveAuthPromptModal } from './DrivePhotoDialogs';
import { useDrivePhotoUpload } from '../hooks/useDrivePhotoUpload';
import {
  GeneratedPdfAttachment,
  generateProjectSummaryPdf,
} from '../utils/summaryPdf';

type DashboardHubMode = 'geral' | 'financeiro' | 'viabilidade' | 'resumo';

interface DashboardViewProps {
  project: ObraProject;
  activeRole: UserRole;
  gestorUsername?: string;
  alerts: CriticalAlert[];
  canSeeFinance: boolean;
  canEditStages: boolean;
  fornecedores?: Fornecedor[];
  canLaunchFinance?: boolean;
  canEditViabilidade?: boolean;
  canEditResumo?: boolean;
  navSignal?: NavSignal | null;
  onTopicSync?: (topicId: string) => void;
  onNavigate: (tab: TabId) => void;
  onEditProject: () => void;
  onUpdateCover: (capaUrl: string) => void;
  onUpdateProjectDetails: (patch: Partial<ObraProject>) => void;
  onUpdateGoogleDrive?: (config: GoogleDriveProjectConfig | undefined) => void;
  onOpenGallery: () => void;
  onOpenWhatsApp: (
    message: string,
    pdfAttachment?: GeneratedPdfAttachment,
    pdfAutoDownloaded?: boolean
  ) => void;
  onAddLancamento?: (item: Omit<LancamentoFinanceiro, 'id'>) => void;
  onUpdateLancamento?: (id: string, patch: Partial<LancamentoFinanceiro>) => void;
  onDeleteLancamento?: (id: string) => void;
  onUpdateViabilidade?: (patch: Partial<ViabilidadeConfig>) => void;
  onUpdateEtapa?: (etapaId: string, patch: Partial<Etapa>) => void;
  onAddDiaParado?: (item: Omit<DiaParadoItem, 'id' | 'criadoEm'>) => void;
  onDeleteDiaParado?: (id: string) => void;
  horizontalAd?: AdSlotConfig;
  onSaveHorizontalAd?: (next: AdSlotConfig) => void;
  horizontalAd2?: AdSlotConfig;
  onSaveHorizontalAd2?: (next: AdSlotConfig) => void;
  signatureLocked?: boolean;
  onRequestSignatureUpgrade?: () => void;
}

function niceCurrencyMax(rawMax: number): number {
  const safe = Math.max(1000, rawMax);
  const rawStep = safe / 4;
  const magnitude = Math.pow(10, Math.floor(Math.log10(rawStep)));
  const norm = rawStep / magnitude;
  const niceFactor = norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 2.5 ? 2.5 : norm <= 5 ? 5 : 10;
  return niceFactor * magnitude * 4;
}

function formatCompactBRL(value: number): string {
  if (value <= 0) return 'R$ 0';
  if (value >= 1_000_000) {
    const m = value / 1_000_000;
    return `R$ ${formatNumber(m, Number.isInteger(m) ? 0 : 1)}M`;
  }
  if (value >= 1_000) {
    const k = value / 1_000;
    return `R$ ${formatNumber(k, Number.isInteger(k) ? 0 : 1)}k`;
  }
  return `R$ ${formatNumber(value, 0)}`;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  project,
  activeRole,
  gestorUsername,
  alerts,
  canSeeFinance,
  canEditStages,
  fornecedores = [],
  canLaunchFinance = false,
  canEditViabilidade = false,
  canEditResumo = false,
  navSignal,
  onTopicSync,
  onNavigate,
  onEditProject,
  onUpdateCover,
  onUpdateProjectDetails,
  onUpdateGoogleDrive,
  onOpenGallery,
  onOpenWhatsApp,
  onAddLancamento,
  onUpdateLancamento,
  onDeleteLancamento,
  onUpdateViabilidade,
  onUpdateEtapa,
  onAddDiaParado,
  onDeleteDiaParado,
  horizontalAd,
  onSaveHorizontalAd,
  horizontalAd2,
  onSaveHorizontalAd2,
  signatureLocked = false,
  onRequestSignatureUpgrade,
}) => {
  const driveUpload = useDrivePhotoUpload(project);
  const [hubMode, setHubMode] = useState<DashboardHubMode>('geral');
  const [imgError, setImgError] = useState(false);
  const [hoveredMonthYm, setHoveredMonthYm] = useState<string | null>(null);
  const [chartScaleMode, setChartScaleMode] = useState<'mensal' | 'acumulado'>('mensal');
  const [chartZoomMode, setChartZoomMode] = useState<'overview_all' | 'zoom_fewer'>('overview_all');
  const [chartBlockSize, setChartBlockSize] = useState<4 | 6>(4);
  const [chartBlockIdx, setChartBlockIdx] = useState<number>(0);
  const [editingField, setEditingField] = useState<PropertyEditableField | null>(null);
  const [draftValue, setDraftValue] = useState('');
  const cancelEditRef = useRef(false);
  const coverInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setImgError(false);
  }, [project.capaUrl]);

  const canSeeViability = canSeeFinance && activeRole !== 'cliente';

  useEffect(() => {
    if (
      (!canSeeFinance && (hubMode === 'financeiro' || hubMode === 'viabilidade')) ||
      (!canSeeViability && hubMode === 'viabilidade')
    ) {
      setHubMode('geral');
    }
  }, [canSeeFinance, canSeeViability, hubMode]);

  useEffect(() => {
    if (!navSignal) return;
    if (navSignal.type === 'hub') {
      const target = navSignal.value;
      if (target === 'financeiro') {
        if (canSeeFinance) setHubMode(target);
      } else if (target === 'viabilidade') {
        if (canSeeViability) setHubMode(target);
      } else if (target === 'resumo' || target === 'geral') {
        setHubMode(target);
      }
    } else if (navSignal.type === 'section') {
      setHubMode('geral');
      if (navSignal.sectionId) {
        window.setTimeout(() => {
          document.getElementById(navSignal.sectionId!)?.scrollIntoView({
            behavior: 'smooth',
            block: 'start',
          });
        }, 60);
      }
    }
  }, [navSignal?.seq, canSeeFinance, canSeeViability]);

  const switchHubMode = (nextMode: DashboardHubMode) => {
    if (nextMode === 'financeiro' && !canSeeFinance) return;
    if (nextMode === 'viabilidade' && !canSeeViability) return;
    setHubMode(nextMode);
    onTopicSync?.(`hub:${nextMode}`);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleEmbeddedNavigate = (targetTab: TabId) => {
    if (targetTab === 'dashboard') {
      switchHubMode('geral');
      return;
    }
    if (targetTab === 'financeiro' && canSeeFinance) {
      switchHubMode('financeiro');
      return;
    }
    if (targetTab === 'viabilidade' && canSeeViability) {
      switchHubMode('viabilidade');
      return;
    }
    if (targetTab === 'resumo') {
      switchHubMode('resumo');
      return;
    }
    onNavigate(targetTab);
  };

  const handleCoverFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    void driveUpload.uploadFiles([file], (results) => {
      const first = results[0];
      if (first) {
        setImgError(false);
        onUpdateCover(first.refUrl);
      }
    });
  };

  const finSummary = useMemo(() => computeProjectFinancialSummary(project), [project]);

  const metrics = useMemo(() => {
    const etapas = project.etapas;
    const etapasConcluidas = etapas.filter((e) => e.status === 'concluida').length;
    const etapasTotal = etapas.length;
    const avancoFisico = computePhysicalProgress(etapas);

    const totalPerdas = project.perdas.reduce((acc, p) => acc + p.custoEstimado, 0);
    const valorEstoque = project.estoque.reduce(
      (acc, i) => acc + i.quantidadeAtual * i.custoUnitario,
      0
    );

    // Metragem do imóvel é exclusivamente a área prevista da obra (etapas não são acumulativas).
    const metragemObraPrev = Math.max(0, project.areaTotalPrevista || 0);

    return {
      avancoFisico,
      etapasConcluidas,
      etapasTotal,
      orcamentoBase: finSummary.custoTotalDaObra,
      custoTotalEfetivo: finSummary.custoTotalEfetivo,
      totalPrejuizo: finSummary.totalPrejuizo,
      totalGasto: finSummary.totalLancado,
      totalPago: finSummary.totalPago,
      totalEmAberto: finSummary.totalEmAberto,
      valorRestanteObra: finSummary.valorRestanteObra,
      pctPago: finSummary.pctPago,
      avancoFinanceiro: finSummary.pctLancado,
      totalPerdas,
      valorEstoque,
      metragemObraPrev,
    };
  }, [project, finSummary]);

  const viability = useMemo(() => computeProjectViability(project), [project]);

  const xyTimeBarRows = useMemo(() => {
    const finMap = new Map(finSummary.monthlySeries.map((m) => [m.ym, m]));
    const viabMap = new Map(viability.monthlySeries.map((m) => [m.ym, m]));

    const monthKeysSet = new Set<string>();
    viability.monthlySeries.forEach((m) => {
      if (/^\d{4}-\d{2}$/.test(m.ym)) monthKeysSet.add(m.ym);
    });
    finSummary.monthlySeries.forEach((m) => {
      if (m.ym !== 'sem_data' && /^\d{4}-\d{2}$/.test(m.ym)) monthKeysSet.add(m.ym);
    });
    project.etapas.forEach((etp) => {
      const sYm = (etp.dataInicio || '').slice(0, 7);
      const eYm = (etp.dataFim || '').slice(0, 7);
      if (/^\d{4}-\d{2}$/.test(sYm)) monthKeysSet.add(sYm);
      if (/^\d{4}-\d{2}$/.test(eYm)) monthKeysSet.add(eYm);
    });

    const rawSortedBase = Array.from(monthKeysSet).sort();
    if (rawSortedBase.length >= 2) {
      const spanned = buildMonthRange(
        `${rawSortedBase[0]}-01`,
        `${rawSortedBase[rawSortedBase.length - 1]}-01`
      );
      spanned.forEach((ym) => monthKeysSet.add(ym));
    }

    const sortedKeys = Array.from(monthKeysSet).sort();
    if (finMap.has('sem_data')) sortedKeys.push('sem_data');

    // Normalized physical progress (%) across project months (stages are NOT cumulative in m²/m/un)
    const physPrevMap = new Map<string, number>();
    const physExecMap = new Map<string, number>();
    const baseKeys = sortedKeys.filter((k) => k !== 'sem_data');
    if (baseKeys.length > 0 && project.etapas.length > 0) {
      const stageBudgets = project.etapas.map((e) =>
        Math.max(0, e.valorOrcado || 0, (e.valorMaoDeObra || 0) + (e.valorMaterial || 0) + (e.valorOutrosCustos || 0))
      );
      const allHaveBudget = stageBudgets.every((b) => b > 0);
      const allHavePct = project.etapas.every((e) => (e.percentualOrcamento || 0) > 0);
      const stageWeights = project.etapas.map((e, idx) =>
        allHaveBudget
          ? stageBudgets[idx]
          : allHavePct
            ? Math.max(0, e.percentualOrcamento || 0)
            : 1
      );
      const totalStageWeight = stageWeights.reduce((acc, w) => acc + w, 0) || 1;

      project.etapas.forEach((etp, idx) => {
        const prevPct = (stageWeights[idx] / totalStageWeight) * 100;
        const execRatio =
          etp.status === 'concluida'
            ? 1
            : etp.metragemPrevista > 0
              ? Math.min(1, Math.max(0, (etp.metragemExecutada || 0) / etp.metragemPrevista))
              : 0;
        const execPct = prevPct * execRatio;

        const startYm = (etp.dataInicio || project.dataInicio || '').slice(0, 7);
        const endYm = (etp.dataFim || project.dataPrevisaoFim || startYm).slice(0, 7);
        const matchedKeys =
          startYm && endYm
            ? baseKeys.filter((k) => k >= startYm && k <= endYm)
            : [];
        const targetKeys = matchedKeys.length > 0 ? matchedKeys : baseKeys;
        const share = 1 / targetKeys.length;
        targetKeys.forEach((k) => {
          physPrevMap.set(k, (physPrevMap.get(k) ?? 0) + prevPct * share);
          physExecMap.set(k, (physExecMap.get(k) ?? 0) + execPct * share);
        });
      });
    }

    let accPrevisto = 0;
    let accPago = 0;
    let accEmAberto = 0;
    let accLancado = 0;
    let accAportes = 0;
    let accFisPrev = 0;
    let accFisExec = 0;

    return sortedKeys.map((ym) => {
      const f = finMap.get(ym);
      const v = viabMap.get(ym);

      const previstoMes = roundTwo(v?.clienteMensal ?? 0);
      const pagoMes = roundTwo(f?.pagoMes ?? 0);
      const emAbertoMes = roundTwo(f?.emAbertoMes ?? 0);
      const lancadoMes = roundTwo(f?.lancadoMes ?? 0);
      const aportesMes = roundTwo(f?.aportesMes ?? 0);
      const fisPrevMes = roundTwo(physPrevMap.get(ym) ?? 0);
      const fisExecMes = roundTwo(physExecMap.get(ym) ?? 0);

      accPrevisto = roundTwo(accPrevisto + previstoMes);
      accPago = roundTwo(accPago + pagoMes);
      accEmAberto = roundTwo(accEmAberto + emAbertoMes);
      accLancado = roundTwo(accLancado + lancadoMes);
      accAportes = roundTwo(accAportes + aportesMes);
      accFisPrev = roundTwo(accFisPrev + fisPrevMes);
      accFisExec = roundTwo(accFisExec + fisExecMes);

      const label =
        f?.label ??
        v?.label ??
        (ym === 'sem_data'
          ? 'S/D'
          : (() => {
              const [y, m] = ym.split('-');
              const names = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
              return `${names[(Number(m) || 1) - 1] ?? m}/${y.slice(-2)}`;
            })());

      return {
        ym,
        label,
        previstoMes,
        pagoMes,
        emAbertoMes,
        lancadoMes,
        aportesMes,
        accPrevisto,
        accPago,
        accEmAberto,
        accLancado,
        accAportes,
        fisPrevMes,
        fisExecMes,
        accFisPrev,
        accFisExec,
        count: f?.count ?? 0,
      };
    });
  }, [finSummary.monthlySeries, viability.monthlySeries, project.etapas, project.dataInicio, project.dataPrevisaoFim]);

  const propMetrics = useMemo(
    () => computePropertyMetricsSummary(project, finSummary),
    [project, finSummary]
  );
  const {
    metragemImovel,
    valorTotalPrevistoImovel,
    custosAdicionais,
    prejuizoPerdasTotal,
    totalPrejuizo,
    custoTotalDaObra,
    custoTotalEfetivo,
    valorPorM2Acabado,
    maoDeObraContratoTotal,
    valorM2MoContrato,
  } = propMetrics;

  const previewValues = useMemo(
    () =>
      computeLivePropertyMetricsPreview(
        finSummary,
        propMetrics,
        viability.custoEfetivoMaoDeObra,
        editingField,
        draftValue
      ),
    [finSummary, propMetrics, viability.custoEfetivoMaoDeObra, editingField, draftValue]
  );

  const startEditingField = (field: PropertyEditableField) => {
    cancelEditRef.current = false;
    setEditingField(field);
    if (field === 'area') {
      setDraftValue(metragemImovel > 0 ? String(metragemImovel).replace('.', ',') : '');
    } else if (field === 'total') {
      setDraftValue(
        valorTotalPrevistoImovel > 0 ? String(valorTotalPrevistoImovel).replace('.', ',') : ''
      );
    } else if (field === 'm2') {
      setDraftValue(valorPorM2Acabado > 0 ? String(valorPorM2Acabado).replace('.', ',') : '');
    } else if (field === 'prejuizo') {
      setDraftValue(custosAdicionais > 0 ? String(custosAdicionais).replace('.', ',') : '');
    } else {
      setDraftValue(valorM2MoContrato > 0 ? String(valorM2MoContrato).replace('.', ',') : '');
    }
  };

  const commitEditingField = (field: PropertyEditableField) => {
    if (cancelEditRef.current) {
      cancelEditRef.current = false;
      setEditingField(null);
      return;
    }
    const parsed = roundTwo(parseFlexibleDecimal(draftValue));
    setEditingField(null);
    const patch = buildProjectPatchFromPropertyField(project, finSummary, field, parsed);
    onUpdateProjectDetails(patch);
  };

  const summaryWhatsAppMessage = `Resumo da Obra: *${project.nome}*
Avanço Físico: ${formatNumber(metrics.avancoFisico, 1)}%
Metragem do Imóvel: ${formatNumber(metragemImovel)} m²${canSeeFinance && valorPorM2Acabado > 0 ? ` · Valor m² acabado: ${formatCurrency(valorPorM2Acabado)}/m²` : ''}${canSeeFinance && valorM2MoContrato > 0 ? ` · M.O. contrato: ${formatCurrency(valorM2MoContrato)}/m²` : ''}
${canSeeFinance ? `Valor Total Previsto: ${formatCurrency(valorTotalPrevistoImovel)}${totalPrejuizo > 0 ? ` · Prejuízo (no Previsto): ${formatCurrency(totalPrejuizo)}` : ''}${propMetrics.excedenteValorPrevisto > 0 ? ` · Excedente: +${formatCurrency(propMetrics.excedenteValorPrevisto)}` : ''} · Custo Total da Obra: ${formatCurrency(custoTotalDaObra)} · Custo Total Efetivo: ${formatCurrency(custoTotalEfetivo)} · Valores Pagos: ${formatCurrency(metrics.totalPago)} · Restante para Término: ${formatCurrency(metrics.valorRestanteObra)}\n` : ''}Etapas cadastradas: ${project.etapas.length} · Fotos registradas: ${project.fotos.length}
Atualizado em ${formatDateBR(new Date().toISOString())}`;

  const handleSendSummaryWhatsApp = () => {
    try {
      const pdf = generateProjectSummaryPdf({
        project,
        activeRole,
        canSeeFinance,
      });
      const msgWithPdfNote = `${summaryWhatsAppMessage}\n\nSegue em anexo o resumo completo em PDF (${pdf.fileName}).`;
      onOpenWhatsApp(msgWithPdfNote, pdf, false);
    } catch {
      onOpenWhatsApp(summaryWhatsAppMessage);
    }
  };

  const needsInitialSetup =
    project.areaTotalPrevista === 0 &&
    project.orcamentoTotalPrevisto === 0 &&
    project.etapas.length === 0;

  if (activeRole === 'visitante') {
    const etapasConcluidas = project.etapas.filter((e) => e.status === 'concluida').length;
    const etapasEmAndamento = project.etapas.filter((e) => e.status === 'em_andamento').length;

    const statusLabelMap: Record<string, { label: string; color: string }> = {
      concluida: { label: 'Concluída', color: 'text-emerald-700' },
      em_andamento: { label: 'Em andamento', color: 'text-blue-700' },
      atrasada: { label: 'Em atenção', color: 'text-amber-700' },
      nao_iniciada: { label: 'Prevista', color: 'text-slate-500' },
    };

    return (
      <div className="space-y-6">
        {/* Panoramic Banner for Visitor */}
        <section id="sec-dash-resumo" className="overflow-hidden rounded-2xl border border-slate-200 bg-white scroll-mt-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
            <div className="relative min-h-[220px] lg:col-span-4 bg-slate-900">
              {!imgError && project.capaUrl ? (
                <DriveImage
                  src={project.capaUrl}
                  alt={`Obra ${project.nome}`}
                  onError={() => setImgError(true)}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full flex-col items-center justify-center bg-slate-100 p-6 text-slate-400">
                  <Ruler className="h-8 w-8 mb-2" />
                  <span className="text-xs font-medium text-slate-500">{project.nome}</span>
                </div>
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/35 to-transparent" />
              <div className="absolute bottom-4 left-4 right-4 text-white">
                <p className="text-[11px] font-medium text-slate-300">
                  Portal do Visitante · Visão Panorâmica
                </p>
                <p className="text-sm font-semibold truncate">{project.nome}</p>
              </div>
            </div>

            <div className="flex flex-col justify-between p-6 lg:col-span-8 space-y-5">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="space-y-1">
                  <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-slate-900 text-balance">
                    {project.nome}
                  </h1>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                    <span>{project.endereco || 'Endereço não informado'}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">
                      Previsão: {formatDateBR(project.dataInicio)} – {formatDateBR(project.dataPrevisaoFim)}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onNavigate('visitante_portal')}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 whitespace-nowrap shrink-0"
                >
                  Enviar Proposta / Orçamento / Fotos
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-4 border-t border-slate-100 pt-4 sm:grid-cols-3">
                <div>
                  <span className="text-xs text-slate-500">Responsável Técnico</span>
                  <p className="mt-0.5 text-sm font-medium text-slate-900 truncate">
                    {project.responsavelTecnico || 'Não informado'}
                  </p>
                </div>
                <div>
                  <span className="text-xs text-slate-500">Metragem Total da Obra</span>
                  <p className="mt-0.5 font-mono text-sm font-semibold text-slate-900 tabular-nums">
                    {metrics.metragemObraPrev > 0 ? `${formatNumber(metrics.metragemObraPrev)} m²` : 'Não informada'}
                  </p>
                </div>
                <div>
                  <span className="text-xs text-slate-500">Avanço Físico Geral</span>
                  <p className="mt-0.5 font-mono text-sm font-semibold text-blue-700 tabular-nums">
                    {formatNumber(metrics.avancoFisico, 1)}% concluído
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Panoramic 3-Card Summary */}
        <section id="sec-dash-kpis" className="grid grid-cols-1 gap-4 sm:grid-cols-3 scroll-mt-20">
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Área Prevista do Empreendimento</span>
              <Ruler className="h-4 w-4 text-blue-700" />
            </div>
            <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
              {metrics.metragemObraPrev > 0 ? `${formatNumber(metrics.metragemObraPrev)} m²` : 'Não informada'}
            </p>
            <p className="mt-2 text-xs text-slate-500 tabular-nums">
              {metrics.etapasConcluidas} de {metrics.etapasTotal} etapas concluídas (medições individuais por etapa)
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Progresso Físico Global</span>
              <TrendingUp className="h-4 w-4 text-blue-700" />
            </div>
            <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
              {formatNumber(metrics.avancoFisico, 1)}%
            </p>
            <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full bg-blue-700 transition-all duration-300"
                style={{ width: `${Math.min(100, metrics.avancoFisico)}%` }}
              />
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Status das Frentes de Obra</span>
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            </div>
            <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
              {etapasConcluidas} / {project.etapas.length}
            </p>
            <p className="mt-2 text-xs text-slate-500 tabular-nums">
              {etapasConcluidas} concluída(s) · {etapasEmAndamento} em andamento
            </p>
          </div>
        </section>

        {/* Panoramic Stage Progress (No financial figures) */}
        <section className="rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex flex-col gap-2 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Andamento Panorâmico por Etapa
              </h2>
              <p className="text-xs text-slate-500">
                Visão resumida de progresso físico para parceiros, fornecedores e visitantes
              </p>
            </div>
            <span className="text-xs font-medium text-slate-500 tabular-nums">
              {project.etapas.length} macroetapas
            </span>
          </div>

          {project.etapas.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-500">
              Nenhuma etapa publicada no cronograma desta obra até o momento.
            </div>
          ) : (
            <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
              {project.etapas.map((etp) => {
                const pct =
                  etp.metragemPrevista > 0
                    ? Math.min(100, (etp.metragemExecutada / etp.metragemPrevista) * 100)
                    : etp.status === 'concluida'
                      ? 100
                      : 0;
                const statusInfo = statusLabelMap[etp.status] ?? statusLabelMap.nao_iniciada;
                return (
                  <div
                    key={etp.id}
                    className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-slate-900 truncate">{etp.nome}</span>
                      <span className={`font-semibold shrink-0 ${statusInfo.color}`}>
                        {statusInfo.label}
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
                      <div
                        className={`h-full transition-all duration-300 ${
                          pct >= 100 ? 'bg-emerald-600' : 'bg-blue-700'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-slate-500 font-mono tabular-nums">
                      <span>
                        {etp.metragemPrevista > 0
                          ? `${formatNumber(etp.metragemExecutada)} / ${formatNumber(etp.metragemPrevista)} ${etp.unidade}`
                          : `Evolução física`}
                      </span>
                      <span className="font-semibold text-slate-700">{formatNumber(pct, 0)}%</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Visitor Actions Banner */}
        <section className="rounded-xl border border-blue-200 bg-blue-50/70 p-5 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Cadastre sua Empresa (CNPJ) e envie Propostas ou Portfólio
            </h2>
            <p className="mt-1 text-xs text-slate-600">
              Envie orçamentos, propostas comerciais, fotos de produtos e fotos de serviços acabados diretamente para o gestor desta obra.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('configuracoes')}
              className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              Meu Perfil & Preferências
            </button>
            <button
              type="button"
              onClick={() => onNavigate('visitante_portal')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 whitespace-nowrap"
            >
              Abrir Cadastro & Envios
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </section>
      </div>
    );
  }

  const etapasConcluidasCount = project.etapas.filter((e) => e.status === 'concluida').length;
  const etapasEmAndamentoCount = project.etapas.filter((e) => e.status === 'em_andamento').length;
  const etapasAtrasadasCount = project.etapas.filter((e) => e.status === 'atrasada').length;
  const colaboradoresAtivosCount = (project.colaboradores ?? []).filter(
    (c) => c.status === 'ativo'
  ).length;
  const faltasTotaisCount =
    (project.colaboradores ?? []).reduce((acc, c) => acc + (c.faltas?.length ?? 0), 0) +
    (project.faltasManuaisDiario ?? []).length;
  const diasParadosCount = (project.diasParados ?? []).length;
  const saldoCaixaAportes = finSummary.aportesRecebidos - metrics.totalPago;

  const showBannerArea =
    activeRole === 'gestor' ||
    horizontalAd?.ativo !== false ||
    horizontalAd2?.ativo !== false;

  return (
    <div className="space-y-6">
      {/* Two Banners in the Painel Geral Unificado Space */}
      {showBannerArea && (
        <section
          aria-label="Espaço de Banners no Painel Geral"
          className="maisobra-rail border-b-accent overflow-hidden rounded-2xl border border-slate-800 p-3 sm:p-4 shadow-sm"
        >
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            <PropagandaSlot
              variant="horizontal"
              project={project}
              slotLabel="Banner 1"
              ad={horizontalAd}
              canEdit={activeRole === 'gestor'}
              onSave={onSaveHorizontalAd}
            />
            <PropagandaSlot
              variant="horizontal"
              project={project}
              slotLabel="Banner 2"
              ad={horizontalAd2}
              canEdit={activeRole === 'gestor'}
              onSave={onSaveHorizontalAd2}
            />
          </div>
        </section>
      )}

      {hubMode !== 'geral' && (
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => switchHubMode('geral')}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Voltar para Visão Geral
          </button>
        </div>
      )}

      {hubMode === 'financeiro' && canSeeFinance && (
        <FinanceiroView
          project={project}
          fornecedores={fornecedores}
          activeRole={activeRole}
          canLaunch={canLaunchFinance}
          canEditParams={canEditStages}
          onNavigate={handleEmbeddedNavigate}
          onAddLancamento={onAddLancamento ?? (() => {})}
          onUpdateLancamento={onUpdateLancamento ?? (() => {})}
          onDeleteLancamento={onDeleteLancamento ?? (() => {})}
          onUpdateProjectDetails={onUpdateProjectDetails}
        />
      )}

      {hubMode === 'viabilidade' && canSeeViability && (
        <ViabilidadeView
          project={project}
          canEdit={canEditViabilidade}
          onUpdateViabilidade={onUpdateViabilidade ?? (() => {})}
          onUpdateProjectDetails={onUpdateProjectDetails}
          onUpdateEtapa={onUpdateEtapa}
          onEditProject={onEditProject}
          onNavigate={handleEmbeddedNavigate}
        />
      )}

      {hubMode === 'resumo' && (
        <ResumoView
          project={project}
          canSeeFinance={canSeeFinance}
          canEdit={canEditResumo}
          onNavigate={handleEmbeddedNavigate}
          onAddDiaParado={onAddDiaParado ?? (() => {})}
          onDeleteDiaParado={onDeleteDiaParado ?? (() => {})}
        />
      )}

      {hubMode === 'geral' && (
        <>
          {/* Project Header Banner */}
          <section id="sec-dash-resumo" className="overflow-hidden rounded-2xl border border-slate-200 bg-white scroll-mt-20">
        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
          <div className="relative min-h-[256px] lg:h-auto lg:col-span-4 bg-slate-950">
            <input
              ref={coverInputRef}
              type="file"
              accept="image/*"
              onChange={handleCoverFileChange}
              className="hidden"
              aria-label="Selecionar foto real da obra"
            />
            {!imgError && project.capaUrl ? (
              <DriveImage
                src={project.capaUrl}
                alt={`Canteiro da obra ${project.nome}`}
                onError={() => setImgError(true)}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full w-full flex-col items-center justify-center bg-slate-900 p-6 text-slate-300">
                <Ruler className="h-8 w-8 mb-2 text-blue-400" />
                <span className="text-xs font-semibold text-slate-200">{project.nome}</span>
              </div>
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950/95 via-slate-950/45 to-slate-950/15" />
            <div className="absolute bottom-4 left-4 right-4 text-white space-y-2.5">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-blue-300">
                  {activeRole === 'gestor'
                    ? 'Portal do Gestor'
                    : activeRole === 'construtor'
                      ? 'Portal do Construtor'
                      : 'Portal do Cliente'}
                </p>
                <p className="font-display text-base font-bold truncate text-white">{project.nome}</p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {canEditStages && (
                  <button
                    type="button"
                    disabled={driveUpload.uploading}
                    onClick={() => coverInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-xs font-bold text-slate-900 shadow-sm transition-colors hover:bg-slate-100 disabled:opacity-60 whitespace-nowrap shrink-0"
                  >
                    <Camera className="h-3.5 w-3.5 text-blue-700" />
                    {driveUpload.uploading ? 'Enviando...' : 'Alterar foto'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={onOpenGallery}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/35 bg-slate-950/80 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur-sm transition-colors hover:bg-slate-950 whitespace-nowrap shrink-0"
                >
                  <Images className="h-3.5 w-3.5" />
                  Galeria de fotos ({(project.galeriaFotos || []).length})
                </button>
              </div>
              {driveUpload.uploadError && (
                <div className="rounded-lg border border-red-300 bg-red-950/90 px-2.5 py-1.5 text-[11px] font-medium text-red-100">
                  {driveUpload.uploadError}
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-col justify-between p-6 lg:col-span-8">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div className="space-y-1.5">
                <h1 className="font-display text-2xl sm:text-[28px] font-extrabold tracking-tight text-slate-900 text-balance leading-tight">
                  {project.nome}
                </h1>
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-medium text-slate-600">
                  <span>{project.endereco || 'Endereço não informado'}</span>
                  <span aria-hidden="true" className="text-slate-400">·</span>
                  <span>Cliente: <strong className="text-slate-900">{project.clienteNome || 'A definir'}</strong></span>
                  <span aria-hidden="true" className="text-slate-400">·</span>
                  <span className="tabular-nums font-mono text-[11px] font-semibold text-slate-700">
                    Prazo: {formatDateBR(project.dataInicio)} – {formatDateBR(project.dataPrevisaoFim)}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleSendSummaryWhatsApp}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-3.5 py-2 text-xs font-bold text-emerald-800 transition-colors hover:bg-emerald-100 whitespace-nowrap shrink-0"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  Enviar resumo WhatsApp (PDF)
                </button>
                {canEditStages && (
                  <button
                    type="button"
                    onClick={onEditProject}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-800 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    Editar Obra
                  </button>
                )}
              </div>
            </div>

            {needsInitialSetup ? (
              <div className="mt-5 flex flex-col gap-3 rounded-xl border border-blue-200 bg-blue-50 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-sm font-bold text-slate-900">
                    Aponte os valores e metragens iniciais da sua obra
                  </p>
                  <p className="text-xs text-slate-700 mt-0.5">
                    Defina área prevista (m²), orçamento (R$) e cadastre suas etapas editáveis para os gráficos e indicadores calcularem em tempo real.
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={onEditProject}
                    className="rounded-xl bg-blue-700 px-3.5 py-2 text-xs font-bold text-white hover:bg-blue-800 whitespace-nowrap shrink-0"
                  >
                    Informar Metragem e Orçamento
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('cronograma')}
                    className="rounded-xl border border-blue-200 bg-white px-3.5 py-2 text-xs font-bold text-blue-800 hover:bg-blue-50 whitespace-nowrap shrink-0"
                  >
                    + Criar Etapas
                  </button>
                </div>
              </div>
            ) : (
              <div className="mt-5 grid grid-cols-2 gap-3 pt-2 sm:grid-cols-4">
                <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5">
                  <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                    Responsável Técnico
                  </span>
                  <p className="mt-1 text-xs font-bold text-slate-900 truncate">
                    {project.responsavelTecnico || 'Não informado'}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5">
                  <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                    Área Prevista
                  </span>
                  <p className="mt-1 font-mono text-sm font-bold text-slate-900 tabular-nums">
                    {metrics.metragemObraPrev > 0 ? `${formatNumber(metrics.metragemObraPrev)} m²` : 'Não informada'}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5">
                  <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                    Etapas Ativas
                  </span>
                  <p className="mt-1 font-mono text-sm font-bold text-slate-900 tabular-nums">
                    {project.etapas.length} etapas
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5">
                  <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                    Assinaturas Pendentes
                  </span>
                  <p className="mt-1 font-mono text-sm font-bold text-slate-900 tabular-nums">
                    {project.assinaturas.filter((a) => a.status === 'pendente').length} docs
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Google Drive Exclusive Per-User / Per-Obra Linking Card */}
      <GoogleDriveLinkCard
        project={project}
        activeRole={activeRole}
        gestorUsername={gestorUsername}
        sectionId="sec-dash-drive"
        compact
        onUpdateDriveConfig={(cfg) => onUpdateGoogleDrive?.(cfg)}
      />

      {/* 3-Column KPI Strip */}
      <section id="sec-dash-kpis" className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3 scroll-mt-20">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 transition-[transform,box-shadow,border-color] duration-150 hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-md flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between text-xs text-slate-600">
              <span className="font-semibold">Metragem do Imóvel</span>
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
                <Ruler className="h-4 w-4" />
              </span>
            </div>

            {/* Metragem Editável */}
            <div className="mt-2.5">
              {canEditStages ? (
                <label className="block">
                  <span className="sr-only">Metragem do imóvel em m²</span>
                  <div className="flex items-center rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 transition-colors focus-within:border-blue-600 focus-within:bg-white">
                    <input
                      type="text"
                      inputMode="decimal"
                      aria-label="Metragem do imóvel em metros quadrados"
                      value={
                        editingField === 'area'
                          ? draftValue
                          : formatNumber(
                              previewValues.area,
                              Number.isInteger(previewValues.area) ? 0 : 2
                            )
                      }
                      onFocus={(e) => {
                        startEditingField('area');
                        requestAnimationFrame(() => e.target.select());
                      }}
                      onChange={(e) => setDraftValue(e.target.value)}
                      onBlur={() => commitEditingField('area')}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.currentTarget.blur();
                        } else if (e.key === 'Escape') {
                          cancelEditRef.current = true;
                          e.currentTarget.blur();
                        }
                      }}
                      className="w-full min-w-0 bg-transparent font-mono text-xl sm:text-2xl font-semibold tracking-tight text-slate-900 tabular-nums focus:outline-none"
                    />
                    <span className="ml-1.5 shrink-0 font-mono text-sm font-semibold text-slate-500">
                      m²
                    </span>
                    <Edit3 className="ml-1.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                  </div>
                </label>
              ) : (
                <p className="font-mono text-2xl sm:text-[26px] font-semibold tracking-tight text-slate-900 tabular-nums">
                  {formatNumber(metragemImovel)} m²
                </p>
              )}
            </div>

            {canSeeFinance ? (
              <div className="mt-3 space-y-2">
                {/* Valor Total Previsto Editável */}
                <div>
                  <span className="block text-[11px] font-medium text-slate-500">
                    Valor Total Previsto
                  </span>
                  {canEditStages ? (
                    <div className="mt-1 flex items-center rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 transition-colors focus-within:border-blue-600 focus-within:bg-white">
                      <span className="mr-1.5 shrink-0 font-mono text-xs font-medium text-slate-500">
                        R$
                      </span>
                      <input
                        type="text"
                        inputMode="decimal"
                        aria-label="Valor total previsto do imóvel"
                        value={
                          editingField === 'total'
                            ? draftValue
                            : formatNumber(previewValues.total, 2)
                        }
                        onFocus={(e) => {
                          startEditingField('total');
                          requestAnimationFrame(() => e.target.select());
                        }}
                        onChange={(e) => setDraftValue(e.target.value)}
                        onBlur={() => commitEditingField('total')}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.currentTarget.blur();
                          } else if (e.key === 'Escape') {
                            cancelEditRef.current = true;
                            e.currentTarget.blur();
                          }
                        }}
                        className="w-full min-w-0 bg-transparent font-mono text-xs font-semibold text-slate-900 tabular-nums focus:outline-none"
                      />
                      <Edit3 className="ml-1.5 h-3 w-3 shrink-0 text-slate-400" />
                    </div>
                  ) : (
                    <p className="mt-0.5 font-mono text-xs font-semibold text-slate-900 tabular-nums">
                      {formatCurrency(valorTotalPrevistoImovel)}
                    </p>
                  )}
                </div>

                {/* Valor por m² Acabado (Valor Total ÷ Metragem) — também editável */}
                <div className="rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-2">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[11px] font-semibold text-blue-800">
                      Valor do m² acabado
                    </span>
                    <span className="text-[10px] text-blue-700">Total ÷ m²</span>
                  </div>
                  {canEditStages ? (
                    <div className="mt-1 flex items-center rounded border border-blue-200 bg-white px-2 py-1 focus-within:border-blue-600">
                      <span className="mr-1 shrink-0 font-mono text-xs font-medium text-slate-500">
                        R$
                      </span>
                      <input
                        type="text"
                        inputMode="decimal"
                        aria-label="Valor por metro quadrado acabado"
                        value={
                          editingField === 'm2' ? draftValue : formatNumber(previewValues.m2, 2)
                        }
                        onFocus={(e) => {
                          startEditingField('m2');
                          requestAnimationFrame(() => e.target.select());
                        }}
                        onChange={(e) => setDraftValue(e.target.value)}
                        onBlur={() => commitEditingField('m2')}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.currentTarget.blur();
                          } else if (e.key === 'Escape') {
                            cancelEditRef.current = true;
                            e.currentTarget.blur();
                          }
                        }}
                        className="w-full min-w-0 bg-transparent font-mono text-sm font-bold text-blue-800 tabular-nums focus:outline-none"
                      />
                      <span className="ml-1 shrink-0 font-mono text-[11px] font-semibold text-blue-700">
                        /m²
                      </span>
                    </div>
                  ) : (
                    <p className="mt-0.5 font-mono text-sm font-bold text-blue-800 tabular-nums">
                      {metragemImovel > 0 ? `${formatCurrency(valorPorM2Acabado)}/m²` : '—'}
                    </p>
                  )}
                </div>

                {/* Valor cobrado de m² da Mão de Obra no contrato — também editável */}
                <div className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[11px] font-semibold text-slate-700">
                      Valor m² M.O. (contrato)
                    </span>
                    <span className="font-mono text-[10px] text-slate-500 tabular-nums">
                      {previewValues.moTotal > 0 ? formatCompactBRL(previewValues.moTotal) : 'M.O. ÷ m²'}
                    </span>
                  </div>
                  {canEditStages ? (
                    <div className="mt-1 flex items-center rounded border border-slate-200 bg-white px-2 py-1 focus-within:border-blue-600">
                      <span className="mr-1 shrink-0 font-mono text-xs font-medium text-slate-500">
                        R$
                      </span>
                      <input
                        type="text"
                        inputMode="decimal"
                        aria-label="Valor cobrado por metro quadrado de mão de obra no contrato"
                        value={
                          editingField === 'moM2'
                            ? draftValue
                            : formatNumber(previewValues.moM2, 2)
                        }
                        onFocus={(e) => {
                          startEditingField('moM2');
                          requestAnimationFrame(() => e.target.select());
                        }}
                        onChange={(e) => setDraftValue(e.target.value)}
                        onBlur={() => commitEditingField('moM2')}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.currentTarget.blur();
                          } else if (e.key === 'Escape') {
                            cancelEditRef.current = true;
                            e.currentTarget.blur();
                          }
                        }}
                        className="w-full min-w-0 bg-transparent font-mono text-xs font-bold text-slate-900 tabular-nums focus:outline-none"
                      />
                      <span className="ml-1 shrink-0 font-mono text-[11px] font-semibold text-slate-500">
                        /m²
                      </span>
                      <Edit3 className="ml-1 h-3 w-3 shrink-0 text-slate-400" />
                    </div>
                  ) : (
                    <p className="mt-0.5 font-mono text-xs font-bold text-slate-900 tabular-nums">
                      {valorM2MoContrato > 0 ? `${formatCurrency(valorM2MoContrato)}/m²` : '—'}
                    </p>
                  )}
                </div>

                {previewValues.prejuizoTotal > 0 && (
                  previewValues.excedenteValorPrevisto > 0 ? (
                    <p className="text-[10px] font-semibold text-red-700 tabular-nums">
                      Prejuízo ({formatCurrency(previewValues.prejuizoTotal)}) ultrapassou o Previsto · Excedente: +{formatCurrency(previewValues.excedenteValorPrevisto)}
                    </p>
                  ) : (
                    <p className="text-[10px] text-slate-600 tabular-nums">
                      Prejuízo ({formatCurrency(previewValues.prejuizoTotal)}) calculado dentro do Previsto
                    </p>
                  )
                )}
              </div>
            ) : (
              <p className="mt-3 text-xs text-slate-500 tabular-nums">
                Metragem prevista do imóvel
              </p>
            )}
          </div>

          {canEditStages ? (
            <button
              type="button"
              onClick={onEditProject}
              className="mt-2.5 inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-800"
            >
              Parâmetros completos da obra <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onNavigate('cronograma')}
              className="mt-2.5 inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-800"
            >
              Ver cronograma <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {canSeeFinance ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-5 transition-[transform,box-shadow,border-color] duration-150 hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-md flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between text-xs text-slate-600">
                <span className="font-semibold">Custo Total Efetivo</span>
                <span
                  className={`rounded-md px-2 py-0.5 text-[11px] font-bold tabular-nums ${
                    previewValues.restanteParaTermino < 0
                      ? 'bg-red-50 text-red-700'
                      : 'bg-emerald-50 text-emerald-700'
                  }`}
                >
                  {formatNumber(metrics.pctPago, 1)}% pago
                </span>
              </div>
              <p className="mt-2 font-mono text-2xl sm:text-[28px] font-bold tracking-tight text-slate-900 tabular-nums">
                {formatCurrency(previewValues.custoTotalEfetivo)}
              </p>
              <p className="mt-1 text-xs font-medium text-slate-600">
                Mão de Obra + Materiais + Perdas + Imposto/INSS
              </p>

              <div className="mt-2.5 space-y-1 text-xs text-slate-500 tabular-nums">
                <div className="flex items-center justify-between gap-2">
                  <span>Mão de Obra (etapas):</span>
                  <span className="font-medium text-blue-700">
                    {formatCurrency(previewValues.moTotal)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span>Materiais (etapas):</span>
                  <span className="font-medium text-slate-800">
                    {formatCurrency(finSummary.custoTotalMateriais)}
                  </span>
                </div>
                {prejuizoPerdasTotal > 0 && (
                  <div className="flex items-center justify-between gap-2">
                    <span>Perdas / Retrabalhos (no Previsto):</span>
                    <span
                      className={`font-medium ${
                        previewValues.excedenteValorPrevisto > 0 ? 'text-red-700' : 'text-slate-700'
                      }`}
                    >
                      {formatCurrency(prejuizoPerdasTotal)}
                    </span>
                  </div>
                )}
                {finSummary.orcamentosAprovadosTotal > 0 && (
                  <div className="flex items-center justify-between gap-2">
                    <span>Orçamentos aprovados (futuros):</span>
                    <span className="font-medium text-amber-700">
                      {formatCurrency(finSummary.orcamentosAprovadosTotal)}
                    </span>
                  </div>
                )}
                <div className="flex items-center justify-between gap-2">
                  <span>Imposto/INSS (no Previsto):</span>
                  {canEditStages ? (
                    <div
                      className={`flex items-center rounded border px-2 py-0.5 focus-within:bg-white max-w-[140px] ${
                        previewValues.excedenteValorPrevisto > 0
                          ? 'border-red-300 bg-red-50 focus-within:border-red-600'
                          : 'border-slate-200 bg-slate-50 focus-within:border-blue-600'
                      }`}
                    >
                      <span className="mr-1 font-mono text-[11px] text-slate-500">R$</span>
                      <input
                        type="text"
                        inputMode="decimal"
                        aria-label="Imposto/INSS da obra"
                        value={
                          editingField === 'prejuizo'
                            ? draftValue
                            : formatNumber(previewValues.prejuizoManual, 2)
                        }
                        onFocus={(e) => {
                          startEditingField('prejuizo');
                          requestAnimationFrame(() => e.target.select());
                        }}
                        onChange={(e) => setDraftValue(e.target.value)}
                        onBlur={() => commitEditingField('prejuizo')}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.currentTarget.blur();
                          } else if (e.key === 'Escape') {
                            cancelEditRef.current = true;
                            e.currentTarget.blur();
                          }
                        }}
                        className={`w-full min-w-0 bg-transparent text-right font-mono text-xs font-semibold tabular-nums focus:outline-none ${
                          previewValues.excedenteValorPrevisto > 0 ? 'text-red-700' : 'text-slate-800'
                        }`}
                      />
                    </div>
                  ) : (
                    <span
                      className={`font-medium ${
                        previewValues.excedenteValorPrevisto > 0 ? 'text-red-700' : 'text-slate-700'
                      }`}
                    >
                      {formatCurrency(custosAdicionais)}
                    </span>
                  )}
                </div>

                {previewValues.excedenteValorPrevisto > 0 && (
                  <div className="flex items-center justify-between gap-2 rounded-md border border-red-200 bg-red-50 px-2 py-1 text-red-700">
                    <span className="font-semibold">Excedente acima do Previsto:</span>
                    <span className="font-mono font-bold tabular-nums">
                      +{formatCurrency(previewValues.excedenteValorPrevisto)}
                    </span>
                  </div>
                )}

                <div className="border-t border-slate-100 pt-1.5 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span>
                      {previewValues.excedenteValorPrevisto > 0
                        ? 'Custo Total (Previsto + Excedente):'
                        : 'Custo Total da Obra (no Previsto):'}
                    </span>
                    <span
                      className={`font-semibold ${
                        previewValues.excedenteValorPrevisto > 0 ? 'text-red-700' : 'text-slate-900'
                      }`}
                    >
                      {formatCurrency(previewValues.custoTotal)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span>Pagos / Medições:</span>
                    <span className="font-medium text-blue-700">
                      {formatCurrency(metrics.totalPago)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span>Restante p/ término:</span>
                    <span
                      className={`font-semibold ${
                        previewValues.restanteParaTermino < 0
                          ? 'text-red-600'
                          : 'text-emerald-700'
                      }`}
                    >
                      {formatCurrency(previewValues.restanteParaTermino)}
                    </span>
                  </div>
                  <p className="text-[10px] text-slate-400">
                    Previsto − (M.O. + Mat. + Prejuízo{finSummary.orcamentosAprovadosTotal > 0 ? ' + Orç. aprov.' : ''})
                  </p>
                  {finSummary.outrosCustosObra > 0 && (
                    <p className="text-[10px] text-slate-400">
                      Outros custos ({formatCurrency(finSummary.outrosCustosObra)}) inclusos no Previsto
                    </p>
                  )}
                  {activeRole !== 'cliente' && (
                    <>
                      <div className="mt-1.5 border-t border-slate-100 pt-1.5 flex items-center justify-between gap-2">
                        <span>Lucro Previsto M.O. (Viab.):</span>
                        <button
                          type="button"
                          onClick={() => handleEmbeddedNavigate('viabilidade')}
                          className={`font-semibold hover:underline ${
                            previewValues.lucroPrevistoMo >= 0 ? 'text-emerald-700' : 'text-red-600'
                          }`}
                        >
                          {formatCurrency(previewValues.lucroPrevistoMo)} ({formatNumber(previewValues.margemLucroMoPct, 1)}%)
                        </button>
                      </div>
                      <p className="text-[10px] text-slate-400">
                        M.O. Orçada {formatCompactBRL(previewValues.moTotal)} − Efetivo Gestor {formatCompactBRL(viability.custoEfetivoMaoDeObra)}
                      </p>
                    </>
                  )}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => handleEmbeddedNavigate('financeiro')}
              className="mt-2.5 inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-800"
            >
              Abrir controle financeiro <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : (
          <div className="rounded-2xl border border-slate-200 bg-white p-5 transition-[transform,box-shadow,border-color] duration-150 hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-md">
            <div className="flex items-center justify-between text-xs text-slate-600">
              <span className="font-semibold">Registros no Diário (RDO)</span>
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
                <ClipboardList className="h-4 w-4" />
              </span>
            </div>
            <p className="mt-2 font-mono text-2xl sm:text-[28px] font-bold tracking-tight text-slate-900 tabular-nums">
              {project.diarios.length} dias
            </p>
            <p className="mt-3 text-xs text-slate-600">
              Fotos em campo: <span className="font-semibold text-slate-900 tabular-nums">{project.fotos.length}</span>
            </p>
            <button
              type="button"
              onClick={() => onNavigate('diario')}
              className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:text-blue-800"
            >
              Registrar diário de obra <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        <div className="rounded-2xl border border-slate-200 bg-white p-5 transition-[transform,box-shadow,border-color] duration-150 hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-md flex flex-col justify-between md:col-span-2 xl:col-span-1">
          <div>
            <div className="flex items-center justify-between text-xs text-slate-600">
              <span className="font-semibold">Perdas, Estoque &amp; Avanço</span>
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
                <Package className="h-4 w-4" />
              </span>
            </div>

            <div className="mt-3 space-y-2.5">
              {/* Bloco Separado 1: Perdas */}
              <div className="rounded-xl border border-amber-200 bg-amber-50/60 px-3 py-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wide text-amber-800">
                    Perdas &amp; Retrabalhos
                  </span>
                  <span className="font-mono text-[11px] font-semibold text-amber-800 tabular-nums">
                    {project.perdas.length}{' '}
                    {project.perdas.length === 1 ? 'ocorrência' : 'ocorrências'}
                  </span>
                </div>
                <p className="mt-1 font-mono text-xl font-bold tracking-tight text-slate-900 tabular-nums">
                  {formatCurrency(metrics.totalPerdas)}
                </p>
              </div>

              {/* Bloco Separado 2: Estoque */}
              <div className="rounded-xl border border-blue-200 bg-blue-50/60 px-3 py-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wide text-blue-800">
                    Estoque em Obra
                  </span>
                  <span className="font-mono text-[11px] font-semibold text-blue-800 tabular-nums">
                    {project.estoque.length}{' '}
                    {project.estoque.length === 1 ? 'item' : 'itens'}
                  </span>
                </div>
                <p className="mt-1 font-mono text-xl font-bold tracking-tight text-slate-900 tabular-nums">
                  {formatCurrency(metrics.valorEstoque)}
                </p>
              </div>

              {/* Bloco Separado 3: Avanço Físico Total */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/80 px-3 py-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-slate-700">
                    <TrendingUp className="h-3.5 w-3.5 text-blue-700" />
                    Avanço Físico Total
                  </span>
                  <span className="font-mono text-sm font-bold text-slate-900 tabular-nums">
                    {formatNumber(metrics.avancoFisico, 1)}%
                  </span>
                </div>
                <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-200/80">
                  <div
                    className="h-full bg-blue-700 transition-all duration-300"
                    style={{ width: `${Math.min(100, metrics.avancoFisico)}%` }}
                  />
                </div>
                <p className="mt-1.5 text-[11px] font-medium text-slate-600 tabular-nums">
                  {project.etapas.filter((e) => e.status === 'concluida').length} de {project.etapas.length} etapas concluídas
                </p>
              </div>
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
            <button
              type="button"
              onClick={() => onNavigate('perdas')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:text-blue-800"
            >
              Analisar perdas <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('estoque')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:text-blue-800"
            >
              Ver estoque <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </section>

      {/* Central Executiva Integrada (Financeiro · Viabilidade · Resumo) */}
      <section
        id="sec-dash-central"
        aria-label="Módulos integrados de Financeiro, Viabilidade e Resumo"
        className={`grid grid-cols-1 gap-4 scroll-mt-20 ${
          canSeeViability
            ? 'lg:grid-cols-3'
            : canSeeFinance
              ? 'lg:grid-cols-2'
              : 'lg:grid-cols-1'
        }`}
      >
        {canSeeFinance && (
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white flex flex-col justify-between">
            <div>
              <div className="maisobra-rail border-b-accent flex items-center justify-between gap-2 px-5 py-3.5">
                <div className="flex items-center gap-2 min-w-0">
                  <DollarSign className="h-4 w-4 text-blue-300 shrink-0" />
                  <h2 className="font-display text-sm font-bold text-white truncate">
                    Financeiro da Obra
                  </h2>
                </div>
                <span className="rounded-md bg-[#131d33] border border-slate-700 px-2 py-0.5 font-mono text-[11px] font-bold text-blue-300 tabular-nums shrink-0">
                  {formatNumber(metrics.pctPago, 1)}% pago
                </span>
              </div>

              <div className="p-5 space-y-2.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-600">Aportes Recebidos:</span>
                  <span className="font-mono font-bold text-slate-900 tabular-nums">
                    {formatCurrency(finSummary.aportesRecebidos)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-600">Valor Pago (Lançamentos):</span>
                  <span className="font-mono font-bold text-emerald-700 tabular-nums">
                    {formatCurrency(metrics.totalPago)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-600">Em Aberto / Pendente:</span>
                  <span className="font-mono font-bold text-amber-700 tabular-nums">
                    {formatCurrency(metrics.totalEmAberto)}
                  </span>
                </div>
                <div className="border-t border-slate-100 pt-2 flex items-center justify-between gap-2">
                  <span className="font-semibold text-slate-700">Saldo em Caixa:</span>
                  <span
                    className={`font-mono text-sm font-bold tabular-nums ${
                      saldoCaixaAportes >= 0 ? 'text-emerald-700' : 'text-red-600'
                    }`}
                  >
                    {formatCurrency(saldoCaixaAportes)}
                  </span>
                </div>
              </div>
            </div>

            <div className="border-t border-slate-100 bg-slate-50/70 px-5 py-3">
              <button
                type="button"
                onClick={() => switchHubMode('financeiro')}
                className="inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl bg-blue-700 px-3.5 py-2 text-xs font-bold text-white hover:bg-blue-800 transition-colors"
              >
                Abrir e Trabalhar no Financeiro
                <ArrowUpRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        {canSeeViability && (
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white flex flex-col justify-between">
            <div>
              <div className="maisobra-rail border-b-accent flex items-center justify-between gap-2 px-5 py-3.5">
                <div className="flex items-center gap-2 min-w-0">
                  <TrendingUp className="h-4 w-4 text-emerald-300 shrink-0" />
                  <h2 className="font-display text-sm font-bold text-white truncate">
                    Viabilidade & Margem
                  </h2>
                </div>
                <span
                  className={`rounded-md bg-[#131d33] border border-slate-700 px-2 py-0.5 font-mono text-[11px] font-bold tabular-nums shrink-0 ${
                    viability.lucroMoTotal >= 0 ? 'text-emerald-300' : 'text-red-300'
                  }`}
                >
                  {formatNumber(viability.margemMoPct, 1)}% M.O.
                </span>
              </div>

              <div className="p-5 space-y-2.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-600">M.O. Orçada (Cliente):</span>
                  <span className="font-mono font-bold text-slate-900 tabular-nums">
                    {formatCurrency(viability.maoDeObraOrcadaTotal)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-600">Custo Efetivo M.O. (Gestor):</span>
                  <span className="font-mono font-bold text-blue-700 tabular-nums">
                    {formatCurrency(viability.custoEfetivoMaoDeObra)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-600">Materiais (Orçado / Efetivo):</span>
                  <span className="font-mono font-semibold text-slate-800 tabular-nums">
                    {formatCompactBRL(viability.materialOrcadoTotal)} / {formatCompactBRL(viability.custoEfetivoMaterial)}
                  </span>
                </div>
                <div className="border-t border-slate-100 pt-2 flex items-center justify-between gap-2">
                  <span className="font-semibold text-slate-700">Lucro Previsto Total M.O.:</span>
                  <span
                    className={`font-mono text-sm font-bold tabular-nums ${
                      viability.lucroMoTotal >= 0 ? 'text-emerald-700' : 'text-red-600'
                    }`}
                  >
                    {formatCurrency(viability.lucroMoTotal)}
                  </span>
                </div>
              </div>
            </div>

            <div className="border-t border-slate-100 bg-slate-50/70 px-5 py-3">
              <button
                type="button"
                onClick={() => switchHubMode('viabilidade')}
                className="inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl bg-blue-700 px-3.5 py-2 text-xs font-bold text-white hover:bg-blue-800 transition-colors"
              >
                Abrir e Trabalhar na Viabilidade
                <ArrowUpRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white flex flex-col justify-between">
          <div>
            <div className="maisobra-rail border-b-accent flex items-center justify-between gap-2 px-5 py-3.5">
              <div className="flex items-center gap-2 min-w-0">
                <PieChart className="h-4 w-4 text-amber-300 shrink-0" />
                <h2 className="font-display text-sm font-bold text-white truncate">
                  Resumo Operacional
                </h2>
              </div>
              <span className="rounded-md bg-[#131d33] border border-slate-700 px-2 py-0.5 font-mono text-[11px] font-bold text-slate-200 tabular-nums shrink-0">
                {etapasConcluidasCount}/{project.etapas.length} etapas
              </span>
            </div>

            <div className="p-5 space-y-2.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-600">Em andamento / Atrasadas:</span>
                <span className="font-mono font-bold text-slate-900 tabular-nums">
                  {etapasEmAndamentoCount} ativas ·{' '}
                  <span className={etapasAtrasadasCount > 0 ? 'text-red-600' : 'text-slate-700'}>
                    {etapasAtrasadasCount} atraso
                  </span>
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-600">Equipe Ativa / Faltas:</span>
                <span className="font-mono font-bold text-slate-900 tabular-nums">
                  {colaboradoresAtivosCount} ativos · {faltasTotaisCount} faltas
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-600">Dias Parados Registrados:</span>
                <span className="font-mono font-bold text-amber-700 tabular-nums">
                  {diasParadosCount} dias
                </span>
              </div>
              <div className="border-t border-slate-100 pt-2 flex items-center justify-between gap-2">
                <span className="font-semibold text-slate-700">Diários (RDO) & Fotos:</span>
                <span className="font-mono text-sm font-bold text-blue-700 tabular-nums">
                  {project.diarios.length} RDOs · {project.fotos.length} fotos
                </span>
              </div>
            </div>
          </div>

          <div className="border-t border-slate-100 bg-slate-50/70 px-5 py-3">
            <button
              type="button"
              onClick={() => switchHubMode('resumo')}
              className="inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl bg-blue-700 px-3.5 py-2 text-xs font-bold text-white hover:bg-blue-800 transition-colors"
            >
              Abrir e Trabalhar no Resumo
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </section>

      {/* Full-Width Conventional XY Chart: Full History + Zoom Scale Toggle */}
      <section aria-label="Gráfico XY Convencional de Valores por Tempo">
        <div
          id="sec-dash-chart"
          className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 lg:p-7 flex flex-col justify-between scroll-mt-20 shadow-xs"
        >
          <div className="border-b border-slate-100 pb-4 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="min-w-0">
                <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-blue-700 mb-1">
                  <TrendingUp className="h-4 w-4" />
                  {chartZoomMode === 'overview_all'
                    ? 'Gráfico XY · Todo o Histórico (Menor Escala · Todos Apontamentos)'
                    : 'Gráfico XY · Visão Ampliada (Maior Escala · Menos Apontamentos)'}
                </div>
                <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-900">
                  {canSeeFinance ? 'Valores × Tempo' : 'Execução × Tempo'}
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
                  {canSeeFinance
                    ? 'Eixo X: Todo o histórico mensal · Eixo Y: Valores em R$ (Curvas Previsto, Pago e Em Aberto)'
                    : 'Eixo X: Todo o histórico mensal · Eixo Y: Metragem Prevista vs Executada'}
                </p>
              </div>

              {canSeeFinance ? (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-right shrink-0 max-w-full">
                  <span className="block text-[11px] font-semibold uppercase tracking-wide text-emerald-800">
                    Valores Pagos Acumulados
                  </span>
                  <span className="block font-mono text-lg sm:text-xl font-bold text-emerald-700 tabular-nums">
                    {formatCurrency(metrics.totalPago)}
                  </span>
                  <span className="block font-mono text-xs text-slate-700 tabular-nums">
                    {formatNumber(metrics.pctPago, 1)}% pago do custo total
                    {metrics.totalEmAberto > 0 ? ` · Em aberto: ${formatCurrency(metrics.totalEmAberto)}` : ''}
                  </span>
                </div>
              ) : (
                <div className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-2.5 text-right shrink-0">
                  <span className="block text-[11px] font-semibold uppercase tracking-wide text-blue-800">
                    Avanço Total Acumulado
                  </span>
                  <span className="block font-mono text-lg sm:text-xl font-bold text-blue-700 tabular-nums">
                    {formatNumber(metrics.avancoFisico, 1)}%
                  </span>
                  <span className="block font-mono text-xs text-slate-700 tabular-nums">
                    {metrics.etapasConcluidas} de {metrics.etapasTotal} etapas concluídas
                  </span>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-4 text-xs font-semibold text-slate-800">
                <span className="inline-flex items-center gap-2">
                  <span className="relative inline-flex items-center justify-center w-5 h-3">
                    <span className="w-full border-t-2 border-dashed border-blue-700" />
                    <span className="absolute h-2.5 w-2.5 rounded-full bg-blue-700 border-2 border-white" />
                  </span>
                  {canSeeFinance ? 'Previsto (R$)' : 'Previsto (%)'}
                </span>
                <span className="inline-flex items-center gap-2">
                  <span className="relative inline-flex items-center justify-center w-5 h-3">
                    <span className="w-full h-0.5 bg-emerald-600" />
                    <span className="absolute h-2.5 w-2.5 rounded-full bg-emerald-600 border-2 border-white" />
                  </span>
                  {canSeeFinance ? 'Valor Pago (R$)' : 'Executado (%)'}
                </span>
                {canSeeFinance && metrics.totalEmAberto > 0 && (
                  <span className="inline-flex items-center gap-2">
                    <span className="relative inline-flex items-center justify-center w-5 h-3">
                      <span className="w-full h-0.5 bg-amber-500" />
                      <span className="absolute h-2.5 w-2.5 rounded-full bg-amber-500 border-2 border-white" />
                    </span>
                    Em Aberto (R$)
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setChartZoomMode((prev) =>
                      prev === 'overview_all' ? 'zoom_fewer' : 'overview_all'
                    );
                    setChartBlockIdx(0);
                    setHoveredMonthYm(null);
                  }}
                  title={
                    chartZoomMode === 'overview_all'
                      ? 'Ampliar escala do gráfico exibindo menos apontamentos por bloco'
                      : 'Reduzir escala para exibir todo o histórico com todos os apontamentos'
                  }
                  className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition-colors shadow-xs ${
                    chartZoomMode === 'overview_all'
                      ? 'bg-slate-900 text-white hover:bg-slate-800'
                      : 'bg-emerald-700 text-white hover:bg-emerald-800'
                  }`}
                >
                  {chartZoomMode === 'overview_all' ? (
                    <>
                      <Maximize2 className="h-3.5 w-3.5" />
                      Maior Escala · Menos Apontamentos
                    </>
                  ) : (
                    <>
                      <Minimize2 className="h-3.5 w-3.5" />
                      Menor Escala · Ver Todos Apontamentos
                    </>
                  )}
                </button>

                <div
                  className="inline-flex rounded-xl bg-slate-900 p-1 text-xs font-semibold"
                  role="group"
                  aria-label="Modo de visualização temporal do gráfico"
                >
                  <button
                    type="button"
                    onClick={() => setChartScaleMode('mensal')}
                    className={`rounded-lg px-3 py-1.5 transition-colors ${
                      chartScaleMode === 'mensal'
                        ? 'bg-blue-600 text-white shadow-sm'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    Mensal
                  </button>
                  <button
                    type="button"
                    onClick={() => setChartScaleMode('acumulado')}
                    className={`rounded-lg px-3 py-1.5 transition-colors ${
                      chartScaleMode === 'acumulado'
                        ? 'bg-blue-600 text-white shadow-sm'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    Acumulado
                  </button>
                </div>

                {canSeeFinance ? (
                  <button
                    type="button"
                    onClick={() => switchHubMode('financeiro')}
                    className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0"
                  >
                    Abrir Financeiro
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => onNavigate('cronograma')}
                    className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0"
                  >
                    Gerenciar etapas
                  </button>
                )}
              </div>
            </div>
          </div>

          {xyTimeBarRows.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-14 text-center">
              <Calendar className="h-9 w-9 text-slate-300 mb-3" />
              <p className="text-sm font-semibold text-slate-800">
                Sem período ou lançamentos registrados ainda
              </p>
              <p className="mt-1 max-w-md text-xs text-slate-600">
                Defina as datas da obra ou adicione lançamentos financeiros para visualizar o gráfico XY Valores × Tempo.
              </p>
              {canEditStages && (
                <button
                  type="button"
                  onClick={() => onNavigate('cronograma')}
                  className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Configurar Cronograma
                </button>
              )}
            </div>
          ) : (
            (() => {
              const allItems = xyTimeBarRows;
              const isAcum = chartScaleMode === 'acumulado';
              const isZoomFewer = chartZoomMode === 'zoom_fewer';
              const showOpenSeries = canSeeFinance && metrics.totalEmAberto > 0;
              const totalApontamentosHistorico = allItems.reduce((acc, r) => acc + (r.count || 0), 0);

              const effectiveBlockSize = isZoomFewer
                ? chartBlockSize
                : Math.max(1, allItems.length);
              const totalBlocks = Math.max(1, Math.ceil(allItems.length / effectiveBlockSize));
              const safeBlockIdx = Math.min(Math.max(0, chartBlockIdx), totalBlocks - 1);

              const blocks = Array.from({ length: totalBlocks }, (_, bIdx) => {
                const slice = allItems.slice(
                  bIdx * effectiveBlockSize,
                  (bIdx + 1) * effectiveBlockSize
                );
                const firstLabel = slice[0]?.label ?? '';
                const lastLabel = slice[slice.length - 1]?.label ?? '';
                const rangeLabel =
                  firstLabel === lastLabel ? firstLabel : `${firstLabel} – ${lastLabel}`;
                return { idx: bIdx, slice, rangeLabel };
              });

              const items = isZoomFewer ? (blocks[safeBlockIdx]?.slice ?? allItems) : allItems;

              const getVals = (row: (typeof allItems)[number]) => {
                if (!canSeeFinance) {
                  return {
                    val1: isAcum ? row.accFisPrev : row.fisPrevMes,
                    val2: isAcum ? row.accFisExec : row.fisExecMes,
                    val3: 0,
                  };
                }
                return {
                  val1: isAcum ? row.accPrevisto : row.previstoMes,
                  val2: isAcum ? row.accPago : row.pagoMes,
                  val3: showOpenSeries ? (isAcum ? row.accEmAberto : row.emAbertoMes) : 0,
                };
              };

              // In overview_all ("menor escala"), Y fits entire history at once; in zoom_fewer ("maior escala"), Y zooms to visible block
              const scaleSource = isZoomFewer ? items : allItems;
              const rawMaxY = Math.max(
                canSeeFinance ? 1000 : 10,
                ...scaleSource.map((r) => {
                  const v = getVals(r);
                  return Math.max(v.val1, v.val2, v.val3);
                })
              );
              const maxY = canSeeFinance
                ? niceCurrencyMax(rawMaxY)
                : isAcum
                  ? 100
                  : Math.min(100, Math.max(10, Math.ceil((rawMaxY * 1.15) / 10) * 10));

              const svgW = isZoomFewer
                ? Math.max(900, items.length * 185 + 110)
                : Math.max(760, items.length * (items.length > 14 ? 72 : 84) + 110);
              const svgH = isZoomFewer ? 445 : 295;
              const padLeft = 82;
              const padRight = 36;
              const padTop = isZoomFewer ? 38 : 30;
              const padBottom = !isZoomFewer && items.length > 14 ? 66 : 56;
              const plotW = svgW - padLeft - padRight;
              const plotH = svgH - padTop - padBottom;
              const yBase = padTop + plotH;

              const xInset =
                items.length === 1
                  ? plotW / 2
                  : isZoomFewer
                    ? Math.min(58, Math.max(38, plotW * 0.07))
                    : Math.min(44, Math.max(24, plotW * 0.04));
              const usableW = Math.max(1, plotW - xInset * 2);
              const getPointX = (idx: number) =>
                items.length === 1
                  ? padLeft + plotW / 2
                  : padLeft + xInset + (idx / (items.length - 1)) * usableW;
              const hitSpanW =
                items.length === 1 ? plotW : usableW / Math.max(1, items.length - 1);

              const getY = (val: number) =>
                padTop + plotH - (Math.min(maxY, Math.max(0, val)) / maxY) * plotH;

              const activeRow =
                items.find((i) => i.ym === hoveredMonthYm) ??
                items[items.length - 1] ??
                items[0];
              const activeIdx = activeRow
                ? items.findIndex((i) => i.ym === activeRow.ym)
                : -1;
              const activeVals = activeRow ? getVals(activeRow) : { val1: 0, val2: 0, val3: 0 };

              const formatYAxisTick = (val: number) =>
                canSeeFinance ? formatCompactBRL(val) : `${formatNumber(val, 0)}%`;

              const formatValueTag = (val: number) => {
                if (val <= 0) return '';
                if (!canSeeFinance) return `${formatNumber(val, 1)}%`;
                if (val >= 1_000_000) return `${formatNumber(val / 1_000_000, 1)}M`;
                if (val >= 1_000) return `${formatNumber(val / 1_000, val >= 10_000 ? 0 : 1)}k`;
                return formatNumber(val, 0);
              };

              const goToBlock = (nextIdx: number) => {
                const clamped = Math.min(Math.max(0, nextIdx), totalBlocks - 1);
                setChartBlockIdx(clamped);
                const nextSlice = blocks[clamped]?.slice ?? [];
                setHoveredMonthYm(nextSlice[0]?.ym ?? null);
              };

              const seriesPoints = items.map((row, idx) => {
                const v = getVals(row);
                const x = getPointX(idx);
                return {
                  row,
                  idx,
                  x,
                  y1: getY(v.val1),
                  y2: getY(v.val2),
                  y3: getY(v.val3),
                  v,
                };
              });

              const polyPrev = seriesPoints.map((p) => `${p.x},${p.y1}`).join(' ');
              const polyPago = seriesPoints.map((p) => `${p.x},${p.y2}`).join(' ');
              const polyOpen = seriesPoints.map((p) => `${p.x},${p.y3}`).join(' ');

              const firstX = seriesPoints[0]?.x ?? padLeft;
              const lastX = seriesPoints[seriesPoints.length - 1]?.x ?? padLeft + plotW;
              const areaPrev = `${firstX},${yBase} ${polyPrev} ${lastX},${yBase}`;
              const areaPago = `${firstX},${yBase} ${polyPago} ${lastX},${yBase}`;

              const historyRangeLabel =
                allItems.length > 1
                  ? `${allItems[0].label} – ${allItems[allItems.length - 1].label}`
                  : (allItems[0]?.label ?? '');

              return (
                <div className="mt-4 space-y-4">
                  {/* Context Bar: Full History Overview OR Larger-Scale Block Navigation */}
                  {isZoomFewer ? (
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900 px-3.5 py-2.5 text-white">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => goToBlock(safeBlockIdx - 1)}
                          disabled={safeBlockIdx === 0}
                          className="inline-flex min-h-[38px] items-center gap-1 rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                        >
                          <ChevronLeft className="h-4 w-4" />
                          Bloco Anterior
                        </button>
                        <button
                          type="button"
                          onClick={() => goToBlock(safeBlockIdx + 1)}
                          disabled={safeBlockIdx >= totalBlocks - 1}
                          className="inline-flex min-h-[38px] items-center gap-1 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                        >
                          Próximo Bloco
                          <ChevronRight className="h-4 w-4" />
                        </button>

                        <div
                          className="inline-flex rounded-lg bg-slate-800 p-0.5 text-[11px] font-semibold"
                          role="group"
                          aria-label="Quantidade de pontos por bloco ampliado"
                        >
                          {([4, 6] as const).map((sz) => (
                            <button
                              key={sz}
                              type="button"
                              onClick={() => {
                                setChartBlockSize(sz);
                                setChartBlockIdx(0);
                                setHoveredMonthYm(null);
                              }}
                              className={`rounded-md px-2.5 py-1 transition-colors ${
                                chartBlockSize === sz
                                  ? 'bg-slate-600 text-white'
                                  : 'text-slate-300 hover:text-white'
                              }`}
                            >
                              {sz} meses
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold text-slate-200">
                          Bloco {safeBlockIdx + 1} de {totalBlocks}
                        </span>
                        <span className="rounded-lg bg-slate-800 px-2.5 py-1 font-mono text-xs font-semibold text-blue-300">
                          {blocks[safeBlockIdx]?.rangeLabel}
                        </span>
                        <span className="rounded-lg bg-emerald-950 border border-emerald-700/60 px-2 py-1 text-[11px] font-semibold text-emerald-300">
                          Escala Y ampliada
                        </span>
                      </div>

                      {totalBlocks > 1 && (
                        <div className="flex flex-wrap items-center gap-1.5">
                          {blocks.map((b) => (
                            <button
                              key={b.idx}
                              type="button"
                              onClick={() => goToBlock(b.idx)}
                              className={`rounded-lg px-2.5 py-1 font-mono text-[11px] font-semibold transition-colors ${
                                b.idx === safeBlockIdx
                                  ? 'bg-blue-600 text-white'
                                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-white'
                              }`}
                            >
                              {b.idx + 1} · {b.rangeLabel}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-900 px-4 py-2.5 text-xs text-white">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-md bg-blue-600 px-2 py-0.5 font-mono text-[11px] font-bold text-white">
                          HISTÓRICO COMPLETO
                        </span>
                        <span className="font-mono font-semibold text-slate-200">
                          {historyRangeLabel} ({allItems.length} {allItems.length === 1 ? 'mês' : 'meses'})
                        </span>
                      </div>
                      <span className="text-slate-300">
                        Exibindo todos os apontamentos{totalApontamentosHistorico > 0 ? ` (${totalApontamentosHistorico} lançamentos)` : ''} em escala panorâmica
                      </span>
                    </div>
                  )}

                  {/* Active Month Coordinate Readout */}
                  {activeRow && (
                    <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs sm:text-sm">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="rounded-lg bg-slate-900 px-2.5 py-1 font-mono text-xs font-bold text-white">
                          X = {activeRow.label}
                        </span>
                        <span className="font-semibold text-slate-800">
                          {isAcum ? 'Acumulado até o mês' : 'Movimento do mês'}
                          {activeRow.count > 0 ? ` (${activeRow.count} apont.)` : ''}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-4 font-mono tabular-nums">
                        {canSeeFinance ? (
                          <>
                            <span className="text-blue-700">
                              Previsto: <strong>{formatCurrency(activeVals.val1)}</strong>
                            </span>
                            <span className="text-emerald-700">
                              Pago: <strong>{formatCurrency(activeVals.val2)}</strong>
                            </span>
                            {showOpenSeries && (
                              <span className="text-amber-700">
                                Em aberto: <strong>{formatCurrency(activeVals.val3)}</strong>
                              </span>
                            )}
                            {(isAcum ? activeRow.accAportes : activeRow.aportesMes) > 0 && (
                              <span className="text-cyan-700">
                                Aportes:{' '}
                                <strong>
                                  {formatCurrency(
                                    isAcum ? activeRow.accAportes : activeRow.aportesMes
                                  )}
                                </strong>
                              </span>
                            )}
                          </>
                        ) : (
                          <>
                            <span className="text-blue-700">
                              Previsto: <strong>{formatNumber(activeVals.val1, 1)}%</strong>
                            </span>
                            <span className="text-emerald-700">
                              Executado: <strong>{formatNumber(activeVals.val2, 1)}%</strong>
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Conventional Cartesian XY Chart */}
                  <div className="w-full overflow-x-auto pb-1 rounded-xl border border-slate-100 bg-slate-50/40 p-2 sm:p-3">
                    <svg
                      viewBox={`0 0 ${svgW} ${svgH}`}
                      style={
                        isZoomFewer || items.length > 12
                          ? { minWidth: `${Math.max(580, items.length * (isZoomFewer ? 130 : 62))}px` }
                          : undefined
                      }
                      className={`w-full overflow-visible select-none ${
                        isZoomFewer
                          ? 'sm:min-w-0 h-[370px] sm:h-[430px] lg:h-[480px]'
                          : 'h-[245px] sm:h-[275px] lg:h-[300px]'
                      }`}
                      role="img"
                      aria-label={
                        isZoomFewer
                          ? 'Gráfico XY em maior escala com menos apontamentos'
                          : 'Gráfico XY de todo o histórico em menor escala com todos os apontamentos'
                      }
                    >
                      {/* Horizontal Y Gridlines & Ticks */}
                      {[0, 0.25, 0.5, 0.75, 1].map((t) => {
                        const val = Math.round(maxY * (1 - t));
                        const y = padTop + plotH * t;
                        return (
                          <g key={`y-${t}`}>
                            <line
                              x1={padLeft}
                              y1={y}
                              x2={svgW - padRight}
                              y2={y}
                              className="text-slate-200"
                              stroke="currentColor"
                              strokeWidth="1.2"
                              strokeDasharray={t === 1 ? undefined : '4 4'}
                            />
                            <line
                              x1={padLeft - 5}
                              y1={y}
                              x2={padLeft}
                              y2={y}
                              className="text-slate-500"
                              stroke="currentColor"
                              strokeWidth="1.4"
                            />
                            <text
                              x={padLeft - 10}
                              y={y + 4}
                              textAnchor="end"
                              className="fill-current text-slate-700 font-mono text-[12px] font-semibold"
                            >
                              {formatYAxisTick(val)}
                            </text>
                          </g>
                        );
                      })}

                      {/* Vertical Cartesian X Gridlines & Ticks */}
                      {seriesPoints.map((pt) => (
                        <g key={`xgrid-${pt.row.ym}`}>
                          <line
                            x1={pt.x}
                            y1={padTop}
                            x2={pt.x}
                            y2={yBase}
                            className="text-slate-200"
                            stroke="currentColor"
                            strokeWidth="1"
                            strokeDasharray="4 4"
                          />
                          <line
                            x1={pt.x}
                            y1={yBase}
                            x2={pt.x}
                            y2={yBase + 6}
                            className="text-slate-500"
                            stroke="currentColor"
                            strokeWidth="1.4"
                          />
                        </g>
                      ))}

                      {/* Y Axis Title */}
                      <text
                        x={16}
                        y={padTop + plotH / 2}
                        textAnchor="middle"
                        transform={`rotate(-90, 16, ${padTop + plotH / 2})`}
                        className="fill-current text-slate-700 text-[12px] font-bold"
                      >
                        {canSeeFinance ? 'Eixo Y — Valores (R$)' : 'Eixo Y — Avanço (%)'}
                      </text>

                      {/* Primary Cartesian XY Axes + Arrowheads */}
                      <line
                        x1={padLeft}
                        y1={padTop - 8}
                        x2={padLeft}
                        y2={yBase}
                        className="text-slate-500"
                        stroke="currentColor"
                        strokeWidth="1.8"
                      />
                      <polygon
                        points={`${padLeft},${padTop - 13} ${padLeft - 4},${padTop - 5} ${padLeft + 4},${padTop - 5}`}
                        className="fill-current text-slate-500"
                      />
                      <line
                        x1={padLeft}
                        y1={yBase}
                        x2={svgW - padRight + 8}
                        y2={yBase}
                        className="text-slate-500"
                        stroke="currentColor"
                        strokeWidth="1.8"
                      />
                      <polygon
                        points={`${svgW - padRight + 13},${yBase} ${svgW - padRight + 5},${yBase - 4} ${svgW - padRight + 5},${yBase + 4}`}
                        className="fill-current text-slate-500"
                      />

                      {/* Soft Area Fills under XY Curves (when 2+ points) */}
                      {seriesPoints.length >= 2 && (
                        <>
                          <polygon points={areaPrev} fill="#1d4ed8" fillOpacity={0.07} />
                          <polygon points={areaPago} fill="#059669" fillOpacity={0.11} />
                        </>
                      )}

                      {/* Active Coordinate Crosshair Guides */}
                      {activeIdx >= 0 && seriesPoints[activeIdx] && (
                        <g>
                          <line
                            x1={seriesPoints[activeIdx].x}
                            y1={padTop}
                            x2={seriesPoints[activeIdx].x}
                            y2={yBase}
                            stroke="#0f172a"
                            strokeWidth="1.4"
                            strokeDasharray="4 3"
                            strokeOpacity={0.45}
                          />
                          <line
                            x1={padLeft}
                            y1={seriesPoints[activeIdx].y2}
                            x2={seriesPoints[activeIdx].x}
                            y2={seriesPoints[activeIdx].y2}
                            stroke="#059669"
                            strokeWidth="1.2"
                            strokeDasharray="3 3"
                            strokeOpacity={0.55}
                          />
                        </g>
                      )}

                      {/* Single-point Horizontal Coordinate References (when view has 1 month) */}
                      {seriesPoints.length === 1 && seriesPoints[0] && (
                        <g>
                          <line
                            x1={padLeft}
                            y1={seriesPoints[0].y1}
                            x2={seriesPoints[0].x}
                            y2={seriesPoints[0].y1}
                            stroke="#1d4ed8"
                            strokeWidth="2"
                            strokeDasharray="5 4"
                          />
                          <line
                            x1={padLeft}
                            y1={seriesPoints[0].y2}
                            x2={seriesPoints[0].x}
                            y2={seriesPoints[0].y2}
                            stroke="#059669"
                            strokeWidth="2"
                            strokeDasharray="5 4"
                          />
                        </g>
                      )}

                      {/* XY Polylines */}
                      {seriesPoints.length >= 2 && (
                        <>
                          <polyline
                            fill="none"
                            stroke="#1d4ed8"
                            strokeWidth={isZoomFewer ? 3 : 2.2}
                            strokeDasharray="6 4"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            points={polyPrev}
                          />
                          {showOpenSeries && (
                            <polyline
                              fill="none"
                              stroke="#d97706"
                              strokeWidth={isZoomFewer ? 2.5 : 2}
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              points={polyOpen}
                            />
                          )}
                          <polyline
                            fill="none"
                            stroke="#059669"
                            strokeWidth={isZoomFewer ? 3.5 : 2.6}
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            points={polyPago}
                          />
                        </>
                      )}

                      {/* Coordinate Vertices, Value Tags, X-Axis Labels & Interactive Hit Targets */}
                      {seriesPoints.map((pt) => {
                        const isActive = activeRow?.ym === pt.row.ym;
                        // In Menor Escala (overview_all): show ALL apontamentos across entire history;
                        // In Maior Escala (zoom_fewer): fewer annotations (active point only)
                        const showTag = isZoomFewer ? isActive : true;
                        const closeDiff = Math.abs(pt.y1 - pt.y2) < 18;
                        const prevAbove = !closeDiff || pt.y1 <= pt.y2;
                        const pagoAbove = !closeDiff || pt.y2 < pt.y1;

                        const prevTagY = prevAbove
                          ? Math.max(padTop + 13, pt.y1 - 10)
                          : Math.min(yBase - 8, pt.y1 + 17);
                        const pagoTagY = pagoAbove
                          ? Math.max(padTop + 13, pt.y2 - 11)
                          : Math.min(yBase - 8, pt.y2 + 17);

                        const hitLeft = Math.max(padLeft, pt.x - hitSpanW / 2);
                        const hitRight = Math.min(padLeft + plotW, pt.x + hitSpanW / 2);
                        const rotateXLabel = !isZoomFewer && items.length > 14;

                        return (
                          <g
                            key={pt.row.ym}
                            className="cursor-pointer"
                            onMouseEnter={() => setHoveredMonthYm(pt.row.ym)}
                            onClick={() => setHoveredMonthYm(pt.row.ym)}
                          >
                            {/* Previsto point */}
                            {isActive && (
                              <circle cx={pt.x} cy={pt.y1} r={10} fill="#1d4ed8" fillOpacity={0.16} />
                            )}
                            <circle
                              cx={pt.x}
                              cy={pt.y1}
                              r={isActive ? (isZoomFewer ? 7 : 6) : isZoomFewer ? 5 : 4}
                              fill="#1d4ed8"
                              stroke="#ffffff"
                              strokeWidth={2}
                            />

                            {/* Em Aberto point */}
                            {showOpenSeries && (
                              <>
                                {isActive && (
                                  <circle cx={pt.x} cy={pt.y3} r={9} fill="#d97706" fillOpacity={0.16} />
                                )}
                                <circle
                                  cx={pt.x}
                                  cy={pt.y3}
                                  r={isActive ? (isZoomFewer ? 6.5 : 5.5) : isZoomFewer ? 4.5 : 3.5}
                                  fill="#d97706"
                                  stroke="#ffffff"
                                  strokeWidth={1.8}
                                />
                              </>
                            )}

                            {/* Pago / Executado point */}
                            {isActive && (
                              <circle cx={pt.x} cy={pt.y2} r={11} fill="#059669" fillOpacity={0.18} />
                            )}
                            <circle
                              cx={pt.x}
                              cy={pt.y2}
                              r={isActive ? (isZoomFewer ? 7.5 : 6.5) : isZoomFewer ? 5.5 : 4.5}
                              fill="#059669"
                              stroke="#ffffff"
                              strokeWidth={2}
                            />

                            {/* Coordinate Value Labels */}
                            {showTag && pt.v.val1 > 0 && (
                              <text
                                x={pt.x}
                                y={prevTagY}
                                textAnchor="middle"
                                style={{ paintOrder: 'stroke', stroke: '#ffffff', strokeWidth: 3.5 }}
                                className={`fill-current font-mono font-bold text-blue-700 ${
                                  isZoomFewer ? 'text-[12px]' : 'text-[10px]'
                                }`}
                              >
                                {formatValueTag(pt.v.val1)}
                              </text>
                            )}
                            {showTag && pt.v.val2 > 0 && (
                              <text
                                x={pt.x}
                                y={pagoTagY}
                                textAnchor="middle"
                                style={{ paintOrder: 'stroke', stroke: '#ffffff', strokeWidth: 3.5 }}
                                className={`fill-current font-mono font-bold text-emerald-700 ${
                                  isZoomFewer ? 'text-[12px]' : 'text-[10px]'
                                }`}
                              >
                                {formatValueTag(pt.v.val2)}
                              </text>
                            )}
                            {!isZoomFewer && showOpenSeries && pt.v.val3 > 0 && isActive && (
                              <text
                                x={pt.x}
                                y={Math.max(padTop + 13, pt.y3 - 10)}
                                textAnchor="middle"
                                style={{ paintOrder: 'stroke', stroke: '#ffffff', strokeWidth: 3.5 }}
                                className="fill-current font-mono text-[10px] font-bold text-amber-700"
                              >
                                {formatValueTag(pt.v.val3)}
                              </text>
                            )}

                            {/* X-axis Month Label */}
                            <text
                              x={pt.x}
                              y={yBase + (rotateXLabel ? 20 : 23)}
                              textAnchor={rotateXLabel ? 'end' : 'middle'}
                              transform={
                                rotateXLabel ? `rotate(-28, ${pt.x}, ${yBase + 20})` : undefined
                              }
                              className={`font-mono ${
                                isZoomFewer ? 'text-[13px]' : 'text-[11px]'
                              } ${
                                isActive
                                  ? 'fill-current text-blue-700 font-bold'
                                  : 'fill-current text-slate-700 font-semibold'
                              }`}
                            >
                              {pt.row.label}
                            </text>

                            {/* Column hover/tap hit target */}
                            <rect
                              x={hitLeft}
                              y={padTop}
                              width={Math.max(20, hitRight - hitLeft)}
                              height={plotH + 34}
                              fill="transparent"
                            >
                              <title>
                                {canSeeFinance
                                  ? `${pt.row.label} (${isAcum ? 'Acumulado' : 'Mensal'}): Previsto ${formatCurrency(pt.v.val1)} | Pago ${formatCurrency(pt.v.val2)}${showOpenSeries ? ` | Em aberto ${formatCurrency(pt.v.val3)}` : ''}${pt.row.count > 0 ? ` | ${pt.row.count} apont.` : ''}`
                                  : `${pt.row.label} (${isAcum ? 'Acumulado' : 'Mensal'}): Previsto ${formatNumber(pt.v.val1, 1)} | Executado ${formatNumber(pt.v.val2, 1)}`}
                              </title>
                            </rect>
                          </g>
                        );
                      })}

                      <text
                        x={padLeft + plotW / 2}
                        y={svgH - 7}
                        textAnchor="middle"
                        className="fill-current text-slate-600 text-[12px] font-semibold"
                      >
                        {isZoomFewer
                          ? 'Eixo X — Tempo (Meses do bloco ampliado) · use o botão acima para voltar a todo o histórico'
                          : 'Eixo X — Tempo (Todo o histórico) · passe o cursor ou toque nos pontos para detalhar'}
                      </text>
                    </svg>
                  </div>
                </div>
              );
            })()
          )}
        </div>
      </section>

      {/* Critical Push Alerts & Quick Shortcuts */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <div id="sec-dash-alerts" className="h-full rounded-2xl border border-slate-200 bg-white p-6 scroll-mt-20">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div>
                <h2 className="font-display text-lg font-bold text-slate-900">
                  Atualizações Críticas (Push)
                </h2>
                <p className="text-xs text-slate-600">
                  Monitoramento automático de prazos, estoque e orçamento
                </p>
              </div>
              <span className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 font-mono text-xs font-bold text-slate-800 tabular-nums">
                {alerts.length} alertas
              </span>
            </div>

            {alerts.length === 0 ? (
              <div className="flex items-center gap-3 py-8 text-slate-600">
                <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" />
                <div>
                  <p className="text-sm font-semibold text-slate-900">Tudo sob controle no momento</p>
                  <p className="text-xs text-slate-600">
                    Alertas automáticos surgirão aqui se houver atrasos, estoque mínimo ou desvios de custo.
                  </p>
                </div>
              </div>
            ) : (
              <div className="mt-4 divide-y divide-slate-100">
                {alerts.slice(0, 4).map((alert) => (
                  <button
                    key={alert.id}
                    type="button"
                    onClick={() => onNavigate(alert.modulo)}
                    className="flex w-full items-start gap-3 py-3 text-left transition-colors hover:bg-slate-50 rounded-xl px-2.5 -mx-2.5"
                  >
                    <AlertTriangle
                      className={`mt-0.5 h-4 w-4 shrink-0 ${
                        alert.severidade === 'critico'
                          ? 'text-red-600'
                          : alert.severidade === 'atencao'
                            ? 'text-amber-600'
                            : 'text-blue-600'
                      }`}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-slate-900 truncate">{alert.titulo}</p>
                      <p className="mt-0.5 text-xs text-slate-600 line-clamp-2">{alert.mensagem}</p>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="lg:col-span-5">
          <div id="sec-dash-actions" className="h-full rounded-2xl border border-slate-200 bg-white p-6 scroll-mt-20">
            <h2 className="font-display text-lg font-bold text-slate-900">Ações Rápidas de Campo</h2>
            <p className="mt-0.5 text-xs text-slate-600">
              Acesso direto para diário, cronograma, assinaturas e estoque
            </p>
            <div className="mt-4 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => onNavigate('diario')}
                className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-3 text-xs font-semibold text-slate-900 hover:bg-white hover:border-blue-600 hover:shadow-xs transition-all"
              >
                <ClipboardList className="h-4 w-4 text-blue-700 shrink-0" />
                <span className="truncate">Diário de Obra</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('cronograma')}
                className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-3 text-xs font-semibold text-slate-900 hover:bg-white hover:border-blue-600 hover:shadow-xs transition-all"
              >
                <Calendar className="h-4 w-4 text-blue-700 shrink-0" />
                <span className="truncate">Cronograma</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  if (signatureLocked) {
                    onRequestSignatureUpgrade?.();
                    return;
                  }
                  onNavigate('assinaturas');
                }}
                className={`flex items-center gap-2.5 rounded-xl border px-3.5 py-3 text-xs font-semibold transition-all ${
                  signatureLocked
                    ? 'border-amber-200 bg-amber-50/70 text-amber-900 hover:bg-amber-100'
                    : 'border-slate-200 bg-slate-50/70 text-slate-900 hover:bg-white hover:border-blue-600 hover:shadow-xs'
                }`}
              >
                {signatureLocked ? (
                  <Lock className="h-4 w-4 text-amber-600 shrink-0" />
                ) : (
                  <FileSignature className="h-4 w-4 text-blue-700 shrink-0" />
                )}
                <span className="truncate">Assinatura Digital</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('estoque')}
                className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-3 text-xs font-semibold text-slate-900 hover:bg-white hover:border-blue-600 hover:shadow-xs transition-all"
              >
                <Package className="h-4 w-4 text-blue-700 shrink-0" />
                <span className="truncate">Movimentar Estoque</span>
              </button>
            </div>
          </div>
        </div>
      </section>
        </>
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
