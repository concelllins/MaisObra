import {
  ColaboradorItem,
  CompraItem,
  Etapa,
  FinanceCategory,
  LancamentoFinanceiro,
  ObraProject,
  ViabilidadeConfig,
} from '../types';

export interface ProjectLaborSummary {
  orcamentoBase: number;
  custoTotalPrevisto: number;
  custosAdicionais: number;
  prejuizoPerdasEtapas: number;
  prejuizoPerdasGeral: number;
  prejuizoPerdasTotal: number;
  totalPrejuizo: number;
  excedenteValorPrevisto: number;
  custoTotalDaObra: number;
  custoTotalEfetivo: number;
  sumEtapasOrcado: number;
  todasEtapasOrcadas: boolean;
  etapasOrcadasCount: number;
  totalEtapasCount: number;
  custoTotalEtapasComPrejuizo: number;
  baseRestanteObra: number;
  diferencaEtapasVsPrevisto: number;
  orcamentosAprovadosPropostas: number;
  comprasAprovadasFuturas: number;
  orcamentosAprovadosTotal: number;
  mesesObra: number;
  maoDeObraOrcadaBase: number;
  maoDeObraOrcadaTotal: number;
  custoTotalMaoDeObra: number;
  materialOrcadoBase: number;
  materialOrcadoTotal: number;
  custoTotalMateriais: number;
  outrosCustosObra: number;
  totalClienteMoMaterial: number;
  maoDeObraPrevistaTotal: number;
  custoEfetivoMaoDeObra: number;
  custoMaoDeObraConsiderado: number;
  materialEfetivoTotal: number;
  custoEfetivoMaterial: number;
  custoEfetivoTotal: number;
  maoDeObraPagaFin: number;
  maoDeObraPagaTotal: number;
  maoDeObraRealizadaFin: number;
  materialRealizadoFin: number;
  materialPagoFin: number;
  comprasMaterialTotal: number;
  maoDeObraEquipeRef: number;
  percentualSobreOrcamento: number;
  percentualSobreCustoTotalObra: number;
  materialPctSobreCustoTotalObra: number;
  outrosPctSobreCustoTotalObra: number;
  moCustoPctSobreMoOrcada: number;
  moCustoPctSobreCustoTotalObra: number;
  matCustoPctSobreMatOrcado: number;
  custoEfetivoPctSobreCliente: number;
  desvioMaoDeObra: number;
  saldoAPagarPrevisto: number;
  lucroRealizadoAtual: number;
  totalGastoFinanceiro: number;
  usingEquipeFallback: boolean;
  pagoExcedeuPrevisto: boolean;
  hasExplicitPaga: boolean;
  hasExplicitPrevista: boolean;
  hasExplicitMatEfetivo: boolean;
}

export interface ViabilityStageRow {
  id: string;
  nome: string;
  shortLabel: string;
  dataInicio: string;
  dataFim: string;
  custoTotalEtapaObra: number;
  orcEtapa: number;
  pctOrcTotal: number;
  maoDeObraOrcada: number;
  hasExplicitMoOrcada: boolean;
  materialOrcado: number;
  hasExplicitMatOrcado: boolean;
  outrosCustosEtapa: number;
  prejuizoEtapa: number;
  clienteStageTotal: number;
  maoDeObraPrevista: number;
  hasExplicitMoPrevista: boolean;
  materialEfetivo: number;
  hasExplicitMatEfetivo: boolean;
  custoEfetivoStageTotal: number;
  maoDeObraPaga: number;
  hasExplicitMoPaga: boolean;
  finMoPago: number;
  finMoLancado: number;
  finMatPago: number;
  finMatLancado: number;
  maoDeObra: number; // Custo Efetivo de Mão de Obra apontado (Viabilidade)
  pagoExcedeuPrevisto: boolean;
  colabRef: number;
  moPctSobreCustoObraEtapa: number;
  moCustoPctSobreMoOrcada: number;
  matCustoPctSobreMatOrcado: number;
  custoEfetivoPctSobreCliente: number;
  lucroMoPrevisto: number;
  margemMoPct: number;
  lucroMaterialPrevisto: number;
  margemMaterialPct: number;
  lucroPrevisto: number; // Lucro Previsto = MO Orçada (cliente) - Custo Efetivo MO (gestor)
  margemPct: number;
  saldoRealizadoPaga: number;
  metaLucroValor: number;
  metaLucroPct: number;
  tetoMoEtapa: number;
  folgaMoEtapa: number;
  diffLucroEtapa: number;
  status: 'viavel' | 'atencao' | 'inviavel';
}

export interface ViabilityMonthlyPoint {
  ym: string;
  label: string;
  clienteMensal: number;
  efetivoMensal: number;
  moOrcadaMensal: number;
  matOrcadoMensal: number;
  moPrevistaMensal: number;
  matEfetivoMensal: number;
  moPagaMensal: number;
  moCustoMensal: number;
  lucroMensal: number;
  metaMensal: number;
  clienteAcum: number;
  efetivoAcum: number;
  moOrcadaAcum: number;
  matOrcadoAcum: number;
  moPrevistaAcum: number;
  matEfetivoAcum: number;
  moPagaAcum: number;
  moCustoAcum: number;
  lucroAcum: number;
  metaAcum: number;
  realizadoPagoMes: number;
}

export interface ProjectViabilityAnalysis extends ProjectLaborSummary {
  moOrcadaPctSobreCustoObra: number;
  matOrcadoPctSobreCustoObra: number;
  moCustoPctSobreMoOrcada: number;
  moPagaPctSobreMoOrcada: number;
  lucroMoTotal: number;
  margemMoPct: number;
  lucroMaterialTotal: number;
  margemMaterialPct: number;
  lucroPrevistoTotal: number;
  margemLucroTotalPct: number;
  lucroMensalPrevisto: number;
  targetTotalValor: number;
  targetTotalPct: number;
  targetMensalValor: number;
  maoDeObraOrcadaIdeal: number;
  valorClienteIdeal: number;
  diferencaPrecificacao: number;
  reajusteNecessarioPct: number;
  tetoMaoDeObra: number;
  tetoCustoEfetivo: number;
  tetoMaoDeObraPct: number;
  tetoCustoEfetivoPct: number;
  folgaMaoDeObra: number;
  folgaCustoEfetivo: number;
  pricingStatus: 'correta' | 'ajustar' | 'deficit';
  laborStatus: 'viavel' | 'limite' | 'inviavel';
  minViablePct: number;
  stageRows: ViabilityStageRow[];
  monthlySeries: ViabilityMonthlyPoint[];
}

export const DEFAULT_VIABILIDADE_CONFIG: ViabilidadeConfig = {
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

export function roundTwo(v: number): number {
  return Math.round(v * 100) / 100;
}

function resolveEtapaWeightBudget(e: Etapa): number {
  const mo = typeof e.valorMaoDeObra === 'number' ? Math.max(0, e.valorMaoDeObra) : 0;
  const mat = typeof e.valorMaterial === 'number' ? Math.max(0, e.valorMaterial) : 0;
  const outros = typeof e.valorOutrosCustos === 'number' ? Math.max(0, e.valorOutrosCustos) : 0;
  return Math.max(0, e.valorOrcado || 0, mo + mat + outros);
}

export function computePhysicalProgress(etapas: Etapa[]): number {
  if (!etapas || etapas.length === 0) return 0;

  const stageProgress = etapas.map((e) => {
    if (e.status === 'concluida') return 100;
    if ((e.metragemPrevista || 0) > 0) {
      return Math.min(100, Math.max(0, ((e.metragemExecutada || 0) / e.metragemPrevista) * 100));
    }
    return 0;
  });

  const stageBudgets = etapas.map(resolveEtapaWeightBudget);
  const allHaveBudget = stageBudgets.every((b) => b > 0);
  const allHavePct = etapas.every((e) => (e.percentualOrcamento || 0) > 0);
  const allHaveMetragem = etapas.every((e) => (e.metragemPrevista || 0) > 0);

  let result = 0;
  if (allHaveBudget) {
    const totalWeight = stageBudgets.reduce((acc, b) => acc + b, 0);
    result =
      totalWeight > 0
        ? etapas.reduce((acc, _e, idx) => acc + stageProgress[idx] * stageBudgets[idx], 0) /
          totalWeight
        : 0;
  } else if (allHavePct) {
    const totalWeight = etapas.reduce(
      (acc, e) => acc + Math.max(0, e.percentualOrcamento || 0),
      0
    );
    result =
      totalWeight > 0
        ? etapas.reduce(
            (acc, e, idx) => acc + stageProgress[idx] * Math.max(0, e.percentualOrcamento || 0),
            0
          ) / totalWeight
        : 0;
  } else if (allHaveMetragem) {
    const totalPrev = etapas.reduce((acc, e) => acc + Math.max(0, e.metragemPrevista || 0), 0);
    const totalExecCapped = etapas.reduce(
      (acc, e) => acc + Math.min(Math.max(0, e.metragemPrevista || 0), Math.max(0, e.metragemExecutada || 0)),
      0
    );
    result = totalPrev > 0 ? (totalExecCapped / totalPrev) * 100 : 0;
  } else {
    result = stageProgress.reduce((acc, p) => acc + p, 0) / etapas.length;
  }

  const hasUnfinishedStage = etapas.some((e) => e.status !== 'concluida');
  if (hasUnfinishedStage && result >= 99.95) {
    result = 99.9;
  }

  return Math.min(100, Math.max(0, Math.round(result * 10) / 10));
}

export function clampPct(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return Math.max(0, Math.min(99.9, v));
}

export function normalizeViabilidadeConfig(raw?: Partial<ViabilidadeConfig>): ViabilidadeConfig {
  return {
    ...DEFAULT_VIABILIDADE_CONFIG,
    ...(raw || {}),
    lucroEtapaMetaValor: { ...(raw?.lucroEtapaMetaValor || {}) },
    lucroEtapaMetaPct: { ...(raw?.lucroEtapaMetaPct || {}) },
    maoDeObraEtapaOrcada: { ...(raw?.maoDeObraEtapaOrcada || {}) },
    maoDeObraEtapaPrevista: { ...(raw?.maoDeObraEtapaPrevista || {}) },
    maoDeObraEtapaPaga: { ...(raw?.maoDeObraEtapaPaga || {}) },
    materialEtapaEfetivo: { ...(raw?.materialEtapaEfetivo || {}) },
    outrosCustosEtapaPrevisto: { ...(raw?.outrosCustosEtapaPrevisto || {}) },
  };
}

export function buildMonthRange(startISO: string, endISO: string): string[] {
  const start = startISO ? new Date(`${startISO.slice(0, 10)}T00:00:00`) : new Date();
  const end = endISO ? new Date(`${endISO.slice(0, 10)}T00:00:00`) : new Date();

  const validStart = Number.isNaN(start.getTime()) ? new Date() : start;
  const validEnd =
    Number.isNaN(end.getTime()) || end < validStart
      ? new Date(validStart.getFullYear(), validStart.getMonth() + 5, 1)
      : end;

  const months: string[] = [];
  const cursor = new Date(validStart.getFullYear(), validStart.getMonth(), 1);
  const endFloor = new Date(validEnd.getFullYear(), validEnd.getMonth(), 1);

  while (cursor <= endFloor && months.length < 48) {
    const y = cursor.getFullYear();
    const m = String(cursor.getMonth() + 1).padStart(2, '0');
    months.push(`${y}-${m}`);
    cursor.setMonth(cursor.getMonth() + 1);
  }

  return months.length > 0
    ? months
    : [`${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}`];
}

function formatMonthShort(ym: string): string {
  const [y, m] = ym.split('-');
  if (!y || !m) return ym;
  return `${m}/${y.slice(2)}`;
}

function shortStageLabel(nome: string, idx: number): string {
  const match = nome.match(/^(\d{1,2})\./);
  if (match) return `Et.${match[1]}`;
  const clean = nome.trim();
  if (clean.length <= 8) return clean;
  return `E${idx + 1}`;
}

export function computeProjectViability(project: ObraProject): ProjectViabilityAnalysis {
  const cfg = normalizeViabilidadeConfig(project.viabilidadeConfig);
  const etapas = project.etapas || [];

  const stageIds = new Set(etapas.map((e) => e.id));
  const explicitStageOrcadaMap = cfg.maoDeObraEtapaOrcada || {};
  const explicitStageMatEfetivoMap = cfg.materialEtapaEfetivo || {};

  // Stage explicit presence flags (unified precedence: etapa.valorMaoDeObra -> maoDeObraEtapaOrcada)
  const resolveExplicitStageMo = (e: Etapa): number | undefined => {
    if (typeof e.valorMaoDeObra === 'number') return roundTwo(Math.max(0, e.valorMaoDeObra));
    if (typeof explicitStageOrcadaMap[e.id] === 'number') {
      return roundTwo(Math.max(0, explicitStageOrcadaMap[e.id]));
    }
    return undefined;
  };

  const hasAnyExplicitStageOrcada = etapas.some((e) => {
    const mo = resolveExplicitStageMo(e);
    return typeof mo === 'number' && (mo > 0 || typeof explicitStageOrcadaMap[e.id] === 'number');
  });
  const hasAnyExplicitStageMat = etapas.some(
    (e) => typeof e.valorMaterial === 'number' && e.valorMaterial > 0
  );
  const hasAnyExplicitStagePrevista = etapas.some(
    (e) => typeof cfg.maoDeObraEtapaPrevista[e.id] === 'number'
  );
  const hasAnyExplicitStageMatEfetivo = etapas.some(
    (e) => typeof explicitStageMatEfetivoMap[e.id] === 'number'
  );

  // Per-stage effective total (using MO + Material + Outros when >= valorOrcado, with % fallback if unpopulated)
  const effectiveStageTotal = (e: ObraProject['etapas'][number]): number => {
    const mo = resolveExplicitStageMo(e) ?? 0;
    const mat = typeof e.valorMaterial === 'number' ? Math.max(0, e.valorMaterial) : 0;
    const outros = typeof e.valorOutrosCustos === 'number' ? Math.max(0, e.valorOutrosCustos) : 0;
    const explicitComp = roundTwo(mo + mat + outros);
    const pctFallback =
      (e.valorOrcado || 0) <= 0 &&
      explicitComp <= 0 &&
      project.orcamentoTotalPrevisto > 0 &&
      typeof e.percentualOrcamento === 'number' &&
      e.percentualOrcamento > 0
        ? roundTwo((project.orcamentoTotalPrevisto * e.percentualOrcamento) / 100)
        : 0;
    return roundTwo(Math.max(0, e.valorOrcado || 0, explicitComp, pctFallback));
  };

  const explicitStageTotal = (e: ObraProject['etapas'][number]): number => {
    const mo = resolveExplicitStageMo(e) ?? 0;
    const mat = typeof e.valorMaterial === 'number' ? Math.max(0, e.valorMaterial) : 0;
    const outros = typeof e.valorOutrosCustos === 'number' ? Math.max(0, e.valorOutrosCustos) : 0;
    const explicitComp = roundTwo(mo + mat + outros);
    return roundTwo(Math.max(0, e.valorOrcado || 0, explicitComp));
  };

  const etapasOrcadasCount = etapas.filter((e) => explicitStageTotal(e) > 0).length;
  const totalEtapasCount = etapas.length;
  const todasEtapasOrcadas = totalEtapasCount > 0 && etapasOrcadasCount === totalEtapasCount;

  const sumEtapasOrcado = roundTwo(etapas.reduce((acc, e) => acc + effectiveStageTotal(e), 0));
  const rawProjectBudget =
    project.orcamentoTotalPrevisto > 0 ? roundTwo(project.orcamentoTotalPrevisto) : sumEtapasOrcado;

  const months = buildMonthRange(project.dataInicio, project.dataPrevisaoFim);
  const mesesObra = Math.max(1, months.length);

  // Perdas & Retrabalhos (Prejuízo) agrupados por etapa + geral
  const perdasByStage = new Map<string, number>();
  let prejuizoPerdasGeral = 0;
  (project.perdas || []).forEach((p) => {
    const val = Math.max(0, Number(p.custoEstimado) || 0);
    if (val <= 0) return;
    if (p.etapaId && stageIds.has(p.etapaId)) {
      perdasByStage.set(p.etapaId, (perdasByStage.get(p.etapaId) ?? 0) + val);
    } else {
      prejuizoPerdasGeral += val;
    }
  });
  prejuizoPerdasGeral = roundTwo(prejuizoPerdasGeral);

  // Financial entries grouped for Mão de Obra & Materiais (paid vs committed)
  const finMoLancadoByStage = new Map<string, number>();
  const finMoPagoByStage = new Map<string, number>();
  const finMatLancadoByStage = new Map<string, number>();
  const finMatPagoByStage = new Map<string, number>();
  let unallocatedFinMoLancado = 0;
  let unallocatedFinMoPago = 0;
  let unallocatedFinMatLancado = 0;
  let unallocatedFinMatPago = 0;
  let totalGastoFinanceiro = 0;

  (project.financeiro || []).forEach((f) => {
    if (f.tipo === 'aporte') return;
    const val = Math.max(0, f.valor || 0);
    totalGastoFinanceiro += val;
    const hasStage = Boolean(f.etapaId && stageIds.has(f.etapaId));

    if (f.categoria === 'Mão de Obra') {
      if (hasStage) {
        finMoLancadoByStage.set(f.etapaId, (finMoLancadoByStage.get(f.etapaId) ?? 0) + val);
        if (f.status === 'pago') {
          finMoPagoByStage.set(f.etapaId, (finMoPagoByStage.get(f.etapaId) ?? 0) + val);
        }
      } else {
        unallocatedFinMoLancado += val;
        if (f.status === 'pago') {
          unallocatedFinMoPago += val;
        }
      }
    } else if (f.categoria === 'Materiais') {
      if (hasStage) {
        finMatLancadoByStage.set(f.etapaId, (finMatLancadoByStage.get(f.etapaId) ?? 0) + val);
        if (f.status === 'pago') {
          finMatPagoByStage.set(f.etapaId, (finMatPagoByStage.get(f.etapaId) ?? 0) + val);
        }
      } else {
        unallocatedFinMatLancado += val;
        if (f.status === 'pago') {
          unallocatedFinMatPago += val;
        }
      }
    }
  });

  const maoDeObraRealizadaFin = roundTwo(
    Array.from(finMoLancadoByStage.values()).reduce((a, b) => a + b, 0) + unallocatedFinMoLancado
  );
  const maoDeObraPagaFin = roundTwo(
    Array.from(finMoPagoByStage.values()).reduce((a, b) => a + b, 0) + unallocatedFinMoPago
  );
  const materialRealizadoFin = roundTwo(
    Array.from(finMatLancadoByStage.values()).reduce((a, b) => a + b, 0) + unallocatedFinMatLancado
  );
  const materialPagoFin = roundTwo(
    Array.from(finMatPagoByStage.values()).reduce((a, b) => a + b, 0) + unallocatedFinMatPago
  );
  const comprasMaterialTotal = roundTwo(
    (project.compras || [])
      .filter((c) => c.status !== 'cotacao')
      .reduce((acc, c) => acc + Math.max(0, c.valorTotal || 0), 0)
  );

  // Active staff / contractors projection (adjusted for diarista absences)
  const colabByStage = new Map<string, number>();
  let maoDeObraEquipeRef = 0;
  (project.colaboradores || []).forEach((c) => {
    if (c.status !== 'ativo') return;
    const ref = Math.max(0, c.valorReferencia || 0);
    if (ref <= 0) return;

    let estimated = 0;
    if (c.modalidade === 'contratado') {
      estimated = ref * mesesObra;
    } else if (c.modalidade === 'diarista') {
      const weeklyDays =
        Array.isArray(c.diasTrabalho) && c.diasTrabalho.length > 0 ? c.diasTrabalho.length : 5;
      const equivFaltas = (c.faltas || []).reduce(
        (acc, f) => acc + (f.periodo === 'meio_periodo' ? 0.5 : 1),
        0
      );
      const totalDays = Math.max(0, Math.round(weeklyDays * 4.33 * mesesObra) - equivFaltas);
      estimated = ref * totalDays;
    } else {
      estimated = ref;
    }

    estimated = roundTwo(estimated);
    maoDeObraEquipeRef += estimated;
    if (c.etapaId && stageIds.has(c.etapaId)) {
      colabByStage.set(c.etapaId, (colabByStage.get(c.etapaId) ?? 0) + estimated);
    }
  });
  maoDeObraEquipeRef = roundTwo(maoDeObraEquipeRef);

  // 1. Mão de Obra Orçada Base & Material Orçado Base
  const maoDeObraOrcadaBase =
    typeof cfg.maoDeObraTotalOrcada === 'number' &&
    (cfg.maoDeObraTotalOrcada > 0 || typeof project.custoEstimadoMaoDeObra !== 'number')
      ? roundTwo(Math.max(0, cfg.maoDeObraTotalOrcada))
      : typeof project.custoEstimadoMaoDeObra === 'number'
        ? roundTwo(Math.max(0, project.custoEstimadoMaoDeObra))
        : typeof project.percentualMaoDeObra === 'number' &&
            project.percentualMaoDeObra > 0 &&
            rawProjectBudget > 0
          ? roundTwo((rawProjectBudget * project.percentualMaoDeObra) / 100)
          : 0;

  const materialOrcadoBase =
    typeof project.custoEstimadoMateriais === 'number'
      ? roundTwo(Math.max(0, project.custoEstimadoMateriais))
      : typeof project.percentualMateriais === 'number' &&
          project.percentualMateriais > 0 &&
          rawProjectBudget > 0
        ? roundTwo((rawProjectBudget * project.percentualMateriais) / 100)
        : 0;

  const hasGlobalPrevista = typeof cfg.maoDeObraTotalPrevista === 'number';
  const hasGlobalMatEfetivo = typeof cfg.materialTotalEfetivo === 'number';

  const usingEquipeFallback =
    !hasGlobalPrevista && !hasAnyExplicitStagePrevista && maoDeObraEquipeRef > 0;

  const unallocatedEquipeRef = Math.max(
    0,
    maoDeObraEquipeRef - Array.from(colabByStage.values()).reduce((a, b) => a + b, 0)
  );

  const minViablePct = Math.max(0, cfg.margemMinimaViavelPct ?? 15);

  // Precompute share weights for proportional fallback distribution
  const stageWeights = etapas.map((etp) => {
    const orcEtapa = effectiveStageTotal(etp);
    if (sumEtapasOrcado > 0) return orcEtapa / sumEtapasOrcado;
    return etapas.length > 0 ? 1 / etapas.length : 0;
  });

  // Precompute material weights per stage for global effective material distribution
  const rawStageMaterials = etapas.map((etp) =>
    typeof etp.valorMaterial === 'number' ? Math.max(0, etp.valorMaterial) : 0
  );
  const sumRawStageMaterials = rawStageMaterials.reduce((a, b) => a + b, 0);

  // First pass: resolve MO Orçada, Material Orçado, Outros Custos, Efetivos & Profit per stage
  const prelimStageRows = etapas.map((etp, idx) => {
    const orcEtapa = effectiveStageTotal(etp);
    const shareOfBudget = stageWeights[idx] ?? 0;

    const finMoPago = roundTwo(finMoPagoByStage.get(etp.id) ?? 0);
    const finMoLancado = roundTwo(finMoLancadoByStage.get(etp.id) ?? 0);
    const finMatPago = roundTwo(finMatPagoByStage.get(etp.id) ?? 0);
    const finMatLancado = roundTwo(finMatLancadoByStage.get(etp.id) ?? 0);
    const colabRef = roundTwo(colabByStage.get(etp.id) ?? 0);

    // 1) Mão de Obra Orçada da Etapa (cliente) — matches Cronograma & ProjectModal precedence
    const explicitStageMoVal = resolveExplicitStageMo(etp);
    const hasExplicitMoOrcada =
      typeof explicitStageMoVal === 'number' &&
      (explicitStageMoVal > 0 || typeof explicitStageOrcadaMap[etp.id] === 'number');

    const maoDeObraOrcada =
      typeof explicitStageMoVal === 'number'
        ? explicitStageMoVal
        : !hasAnyExplicitStageOrcada && maoDeObraOrcadaBase > 0
          ? roundTwo(maoDeObraOrcadaBase * shareOfBudget)
          : 0;

    // 2) Material Orçado da Etapa (cliente) — apenas quando explicitamente apontado ou proporcional ao base
    const hasExplicitMatOrcado = typeof etp.valorMaterial === 'number';

    const materialOrcado =
      typeof etp.valorMaterial === 'number'
        ? roundTwo(Math.max(0, etp.valorMaterial))
        : !hasAnyExplicitStageMat && materialOrcadoBase > 0
          ? roundTwo(materialOrcadoBase * shareOfBudget)
          : 0;

    const outrosCustosEtapa =
      typeof etp.valorOutrosCustos === 'number'
        ? roundTwo(Math.max(0, etp.valorOutrosCustos))
        : hasExplicitMoOrcada || hasExplicitMatOrcado
          ? roundTwo(Math.max(0, orcEtapa - maoDeObraOrcada - materialOrcado))
          : 0;

    const clienteStageTotal = roundTwo(maoDeObraOrcada + materialOrcado);

    // 3) Custo Efetivo da Mão de Obra da Etapa (gestor - Viabilidade)
    const hasExplicitMoPrevista = typeof cfg.maoDeObraEtapaPrevista[etp.id] === 'number';
    const maoDeObraPrevista = hasExplicitMoPrevista
      ? roundTwo(Math.max(0, cfg.maoDeObraEtapaPrevista[etp.id]))
      : !hasAnyExplicitStagePrevista && hasGlobalPrevista
        ? roundTwo(Math.max(0, cfg.maoDeObraTotalPrevista || 0) * shareOfBudget)
        : !hasAnyExplicitStagePrevista && maoDeObraEquipeRef > 0
          ? roundTwo(colabRef + unallocatedEquipeRef * shareOfBudget)
          : 0;

    // 4) Custo Efetivo de Material da Etapa (gestor - Viabilidade)
    const hasExplicitMatEfetivo = typeof explicitStageMatEfetivoMap[etp.id] === 'number';
    const matShare =
      sumRawStageMaterials > 0
        ? rawStageMaterials[idx] / sumRawStageMaterials
        : shareOfBudget;
    const materialEfetivo = hasExplicitMatEfetivo
      ? roundTwo(Math.max(0, explicitStageMatEfetivoMap[etp.id]))
      : !hasAnyExplicitStageMatEfetivo && hasGlobalMatEfetivo
        ? roundTwo(Math.max(0, cfg.materialTotalEfetivo || 0) * matShare)
        : 0;

    const custoEfetivoStageTotal = roundTwo(maoDeObraPrevista + materialEfetivo);

    // 5) Mão de Obra Paga (estritamente pelos lançamentos financeiros pagos)
    const hasExplicitMoPaga = false;
    const maoDeObraPaga = finMoPago;

    const maoDeObra = roundTwo(maoDeObraPrevista);
    const pagoExcedeuPrevisto = maoDeObraPaga > maoDeObra + 0.01 && maoDeObra > 0;

    // Lucro na etapa: Mão de Obra Orçada (Cliente) - Custo Efetivo de Mão de Obra (Gestor)
    const lucroMoPrevisto = roundTwo(maoDeObraOrcada - maoDeObraPrevista);
    const margemMoPct =
      maoDeObraOrcada > 0 ? roundTwo((lucroMoPrevisto / maoDeObraOrcada) * 100) : 0;
    const lucroMaterialPrevisto = roundTwo(materialOrcado - materialEfetivo);
    const margemMaterialPct =
      materialOrcado > 0 ? roundTwo((lucroMaterialPrevisto / materialOrcado) * 100) : 0;

    const lucroPrevisto = lucroMoPrevisto;
    const margemPct = margemMoPct;
    const saldoRealizadoPaga = roundTwo(maoDeObraOrcada - maoDeObraPaga);

    const moPctSobreCustoObraEtapa =
      orcEtapa > 0 ? roundTwo((maoDeObra / orcEtapa) * 100) : 0;
    const moCustoPctSobreMoOrcada =
      maoDeObraOrcada > 0 ? roundTwo((maoDeObra / maoDeObraOrcada) * 100) : 0;
    const matCustoPctSobreMatOrcado =
      materialOrcado > 0 ? roundTwo((materialEfetivo / materialOrcado) * 100) : 0;
    const custoEfetivoPctSobreCliente = moCustoPctSobreMoOrcada;

    // Stage Profit Target (computed against Mão de Obra Orçada)
    const rawStagePct = cfg.lucroEtapaMetaPct[etp.id];
    const rawStageVal = cfg.lucroEtapaMetaValor[etp.id];
    const fallbackPct =
      cfg.escopoAtivo === 'mensal' ? cfg.lucroMensalMetaPct : cfg.lucroTotalMetaPct;

    let metaLucroValor = 0;
    let metaLucroPct = 0;

    if (cfg.metaModo === 'valor') {
      metaLucroValor =
        typeof rawStageVal === 'number'
          ? Math.max(0, rawStageVal)
          : roundTwo(
              (maoDeObraOrcada * (typeof rawStagePct === 'number' ? rawStagePct : fallbackPct)) /
                100
            );
      metaLucroPct =
        maoDeObraOrcada > 0 ? roundTwo((metaLucroValor / maoDeObraOrcada) * 100) : 0;
    } else {
      metaLucroPct = typeof rawStagePct === 'number' ? rawStagePct : fallbackPct;
      metaLucroValor =
        maoDeObraOrcada > 0
          ? roundTwo((maoDeObraOrcada * metaLucroPct) / 100)
          : typeof rawStageVal === 'number'
            ? rawStageVal
            : 0;
    }

    const tetoMoEtapa = roundTwo(maoDeObraOrcada - metaLucroValor);
    const folgaMoEtapa = roundTwo(tetoMoEtapa - maoDeObraPrevista);
    const diffLucroEtapa = roundTwo(lucroPrevisto - metaLucroValor);

    const status: 'viavel' | 'atencao' | 'inviavel' =
      maoDeObraOrcada <= 0
        ? 'atencao'
        : lucroPrevisto < 0 || folgaMoEtapa < -0.01 * Math.max(1, maoDeObraOrcada)
          ? 'inviavel'
          : diffLucroEtapa >= 0 && margemPct >= minViablePct
            ? 'viavel'
            : 'atencao';

    return {
      id: etp.id,
      nome: etp.nome,
      shortLabel: shortStageLabel(etp.nome, idx),
      dataInicio: etp.dataInicio,
      dataFim: etp.dataFim,
      custoTotalEtapaObra: orcEtapa,
      orcEtapa,
      pctOrcTotal: 0, // populated below once custoTotalDaObra is finalized
      maoDeObraOrcada,
      hasExplicitMoOrcada,
      materialOrcado,
      hasExplicitMatOrcado,
      outrosCustosEtapa,
      prejuizoEtapa: roundTwo(perdasByStage.get(etp.id) ?? 0),
      clienteStageTotal,
      maoDeObraPrevista,
      hasExplicitMoPrevista,
      materialEfetivo,
      hasExplicitMatEfetivo,
      custoEfetivoStageTotal,
      maoDeObraPaga,
      hasExplicitMoPaga,
      finMoPago,
      finMoLancado,
      finMatPago,
      finMatLancado,
      maoDeObra,
      pagoExcedeuPrevisto,
      colabRef,
      moPctSobreCustoObraEtapa,
      moCustoPctSobreMoOrcada,
      matCustoPctSobreMatOrcado,
      custoEfetivoPctSobreCliente,
      lucroMoPrevisto,
      margemMoPct,
      lucroMaterialPrevisto,
      margemMaterialPct,
      lucroPrevisto,
      margemPct,
      saldoRealizadoPaga,
      metaLucroValor,
      metaLucroPct,
      tetoMoEtapa,
      folgaMoEtapa,
      diffLucroEtapa,
      status,
    };
  });

  // Aggregate Client (Orçado) Totals
  const sumStageMoOrcada = roundTwo(prelimStageRows.reduce((a, r) => a + r.maoDeObraOrcada, 0));
  const sumStageMatOrcado = roundTwo(prelimStageRows.reduce((a, r) => a + r.materialOrcado, 0));
  const sumStageOutros = roundTwo(prelimStageRows.reduce((a, r) => a + r.outrosCustosEtapa, 0));
  const sumStageMoPrevista = roundTwo(prelimStageRows.reduce((a, r) => a + r.maoDeObraPrevista, 0));
  const sumStageMatEfetivo = roundTwo(prelimStageRows.reduce((a, r) => a + r.materialEfetivo, 0));
  const sumStageMoPaga = roundTwo(prelimStageRows.reduce((a, r) => a + r.maoDeObraPaga, 0));
  const sumStageMoConsiderado = roundTwo(prelimStageRows.reduce((a, r) => a + r.maoDeObra, 0));

  const maoDeObraOrcadaTotal =
    prelimStageRows.length > 0 && hasAnyExplicitStageOrcada
      ? sumStageMoOrcada
      : maoDeObraOrcadaBase;

  const materialOrcadoTotal =
    prelimStageRows.length > 0 && hasAnyExplicitStageMat
      ? sumStageMatOrcado
      : materialOrcadoBase;

  const custoTotalMaoDeObra = roundTwo(maoDeObraOrcadaTotal);
  const custoTotalMateriais = roundTwo(materialOrcadoTotal);

  const prejuizoPerdasEtapas = roundTwo(
    prelimStageRows.reduce((a, r) => a + r.prejuizoEtapa, 0)
  );
  const prejuizoPerdasTotal = roundTwo(prejuizoPerdasEtapas + prejuizoPerdasGeral);

  const explicitOutros = roundTwo(
    Math.max(sumStageOutros, project.outrosCustosPrevistos || 0)
  );
  const componentsSum = roundTwo(
    custoTotalMaoDeObra + custoTotalMateriais + explicitOutros
  );
  const custoTotalPrevisto =
    project.orcamentoTotalPrevisto > 0
      ? roundTwo(project.orcamentoTotalPrevisto)
      : sumEtapasOrcado > 0
        ? sumEtapasOrcado
        : componentsSum;
  // O cálculo do Prejuízo (Perdas + Imposto/INSS) é feito DENTRO do Valor Total Previsto;
  // caso ultrapasse o Valor Previsto, aponta o excedente
  const custosAdicionais = roundTwo(Math.max(0, project.custosAdicionais || 0));
  const totalPrejuizo = roundTwo(prejuizoPerdasTotal + custosAdicionais);
  const outrosCustosObra = roundTwo(
    Math.max(0, custoTotalPrevisto - custoTotalMaoDeObra - custoTotalMateriais)
  );
  // Custo Total Efetivo = Mão de Obra + Materiais + Prejuízo de todas as etapas
  const custoTotalEfetivo = roundTwo(
    custoTotalMaoDeObra + custoTotalMateriais + totalPrejuizo
  );
  const excedenteValorPrevisto = roundTwo(
    Math.max(0, custoTotalEfetivo - custoTotalPrevisto)
  );
  const custoTotalDaObra = roundTwo(custoTotalPrevisto + excedenteValorPrevisto);
  // Caso todas as etapas estejam orçadas, mantém a somatória das etapas e soma apenas eventual excedente
  const custoTotalEtapasComPrejuizo = roundTwo(
    Math.max(sumEtapasOrcado, custoTotalEfetivo)
  );
  const baseRestanteObra = todasEtapasOrcadas ? custoTotalEtapasComPrejuizo : custoTotalDaObra;
  const diferencaEtapasVsPrevisto = todasEtapasOrcadas
    ? roundTwo(sumEtapasOrcado - custoTotalPrevisto)
    : 0;
  const orcamentosAprovadosPropostas = roundTwo(
    (project.visitanteEnvios || [])
      .filter((item) => (item.status || 'recebida') === 'aprovada')
      .reduce((acc, item) => acc + Math.max(0, Number(item.valorProposto) || 0), 0)
  );
  const comprasAprovadasFuturas = roundTwo(
    (project.compras || [])
      .filter((c) => c.status === 'aprovado')
      .reduce((acc, c) => acc + Math.max(0, Number(c.valorTotal) || 0), 0)
  );
  const orcamentosAprovadosTotal = roundTwo(
    orcamentosAprovadosPropostas + comprasAprovadasFuturas
  );

  // Populate pctOrcTotal on stageRows with final custoTotalPrevisto
  const stageRows: ViabilityStageRow[] = prelimStageRows.map((row) => ({
    ...row,
    pctOrcTotal:
      custoTotalPrevisto > 0 ? roundTwo((row.orcEtapa / custoTotalPrevisto) * 100) : 0,
  }));

  // Aggregate Effective Costs (Exclusively used in Viabilidade)
  const maoDeObraPrevistaTotal =
    stageRows.length > 0 && hasAnyExplicitStagePrevista
      ? sumStageMoPrevista
      : hasGlobalPrevista
        ? roundTwo(Math.max(0, cfg.maoDeObraTotalPrevista || 0))
        : maoDeObraEquipeRef;

  const materialEfetivoTotal =
    stageRows.length > 0 && hasAnyExplicitStageMatEfetivo
      ? sumStageMatEfetivo
      : hasGlobalMatEfetivo
        ? roundTwo(Math.max(0, cfg.materialTotalEfetivo || 0))
        : 0;

  const hasExplicitPaga = false;
  const hasExplicitPrevista = hasAnyExplicitStagePrevista || hasGlobalPrevista;
  const hasExplicitMatEfetivo = hasAnyExplicitStageMatEfetivo || hasGlobalMatEfetivo;

  // Valor pago deriva exclusivamente dos lançamentos financeiros marcados como "pago"
  const maoDeObraPagaTotal = maoDeObraPagaFin;

  const custoEfetivoMaoDeObra = roundTwo(maoDeObraPrevistaTotal);
  const custoMaoDeObraConsiderado = custoEfetivoMaoDeObra;
  const custoEfetivoMaterial = roundTwo(materialEfetivoTotal);
  const custoEfetivoTotal = roundTwo(custoEfetivoMaoDeObra + custoEfetivoMaterial);

  const totalClienteMoMaterial = roundTwo(custoTotalMaoDeObra + custoTotalMateriais);

  const pagoExcedeuPrevisto =
    maoDeObraPagaTotal > custoMaoDeObraConsiderado + 0.01 && custoMaoDeObraConsiderado > 0;
  const desvioMaoDeObra = roundTwo(maoDeObraPagaTotal - custoMaoDeObraConsiderado);
  const saldoAPagarPrevisto = roundTwo(custoMaoDeObraConsiderado - maoDeObraPagaTotal);
  const lucroRealizadoAtual = roundTwo(maoDeObraOrcadaTotal - maoDeObraPagaTotal);

  // Profit Calculation: Mão de Obra Orçada (paga pelo cliente) − Custo Efetivo da Mão de Obra (gestor)
  const lucroMoTotal = roundTwo(maoDeObraOrcadaTotal - custoEfetivoMaoDeObra);
  const margemMoPct =
    maoDeObraOrcadaTotal > 0 ? roundTwo((lucroMoTotal / maoDeObraOrcadaTotal) * 100) : 0;

  const lucroMaterialTotal = roundTwo(materialOrcadoTotal - custoEfetivoMaterial);
  const margemMaterialPct =
    materialOrcadoTotal > 0 ? roundTwo((lucroMaterialTotal / materialOrcadoTotal) * 100) : 0;

  const lucroPrevistoTotal = lucroMoTotal;
  const margemLucroTotalPct = margemMoPct;
  const lucroMensalPrevisto = roundTwo(lucroPrevistoTotal / mesesObra);

  const percentualSobreCustoTotalObra =
    custoTotalDaObra > 0 ? roundTwo((custoTotalMaoDeObra / custoTotalDaObra) * 100) : 0;
  const materialPctSobreCustoTotalObra =
    custoTotalDaObra > 0 ? roundTwo((custoTotalMateriais / custoTotalDaObra) * 100) : 0;
  const outrosPctSobreCustoTotalObra =
    custoTotalDaObra > 0 ? roundTwo((outrosCustosObra / custoTotalDaObra) * 100) : 0;

  const moOrcadaPctSobreCustoObra = percentualSobreCustoTotalObra;
  const matOrcadoPctSobreCustoObra = materialPctSobreCustoTotalObra;

  const moCustoPctSobreMoOrcada =
    maoDeObraOrcadaTotal > 0
      ? roundTwo((custoEfetivoMaoDeObra / maoDeObraOrcadaTotal) * 100)
      : 0;
  const moCustoPctSobreCustoTotalObra =
    custoTotalDaObra > 0
      ? roundTwo((custoEfetivoMaoDeObra / custoTotalDaObra) * 100)
      : 0;
  const matCustoPctSobreMatOrcado =
    materialOrcadoTotal > 0
      ? roundTwo((custoEfetivoMaterial / materialOrcadoTotal) * 100)
      : 0;
  const custoEfetivoPctSobreCliente = moCustoPctSobreMoOrcada;

  const moPagaPctSobreMoOrcada =
    maoDeObraOrcadaTotal > 0
      ? roundTwo((maoDeObraPagaTotal / maoDeObraOrcadaTotal) * 100)
      : 0;

  // Target Profit Resolution across escopoAtivo ('total' | 'mensal' | 'etapa') relative to M.O. Orçada
  let targetTotalValor = 0;
  let targetTotalPct = 0;
  let targetMensalValor = 0;

  if (cfg.escopoAtivo === 'total') {
    if (cfg.metaModo === 'valor') {
      targetTotalValor = Math.max(0, cfg.lucroTotalMetaValor || 0);
      targetTotalPct =
        maoDeObraOrcadaTotal > 0
          ? roundTwo((targetTotalValor / maoDeObraOrcadaTotal) * 100)
          : 0;
    } else {
      targetTotalPct = Math.max(0, cfg.lucroTotalMetaPct || 0);
      targetTotalValor = roundTwo((maoDeObraOrcadaTotal * targetTotalPct) / 100);
    }
    targetMensalValor = roundTwo(targetTotalValor / mesesObra);
  } else if (cfg.escopoAtivo === 'mensal') {
    const monthlyMoOrcada = maoDeObraOrcadaTotal / mesesObra;
    if (cfg.metaModo === 'valor') {
      targetMensalValor = Math.max(0, cfg.lucroMensalMetaValor || 0);
      targetTotalValor = roundTwo(targetMensalValor * mesesObra);
      targetTotalPct =
        monthlyMoOrcada > 0 ? roundTwo((targetMensalValor / monthlyMoOrcada) * 100) : 0;
    } else {
      targetTotalPct = Math.max(0, cfg.lucroMensalMetaPct || 0);
      targetMensalValor = roundTwo((monthlyMoOrcada * targetTotalPct) / 100);
      targetTotalValor = roundTwo(targetMensalValor * mesesObra);
    }
  } else {
    targetTotalValor = roundTwo(stageRows.reduce((a, r) => a + r.metaLucroValor, 0));
    targetTotalPct =
      maoDeObraOrcadaTotal > 0
        ? roundTwo((targetTotalValor / maoDeObraOrcadaTotal) * 100)
        : 0;
    targetMensalValor = roundTwo(targetTotalValor / mesesObra);
  }

  // Pricing & Labor Cost Viability Diagnostics (M.O. Orçada vs Custo Efetivo M.O.)
  const safePct = clampPct(targetTotalPct);
  const valorClienteIdeal =
    cfg.metaModo === 'percentual' && safePct > 0 && safePct < 99.9
      ? roundTwo(custoEfetivoMaoDeObra / (1 - safePct / 100))
      : roundTwo(custoEfetivoMaoDeObra + targetTotalValor);

  const diferencaPrecificacao = roundTwo(maoDeObraOrcadaTotal - valorClienteIdeal);
  const reajusteNecessarioPct =
    maoDeObraOrcadaTotal > 0 && diferencaPrecificacao < 0
      ? roundTwo((Math.abs(diferencaPrecificacao) / maoDeObraOrcadaTotal) * 100)
      : 0;

  const tetoCustoEfetivoRaw = roundTwo(maoDeObraOrcadaTotal - targetTotalValor);
  const tetoCustoEfetivo = Math.max(0, tetoCustoEfetivoRaw);
  const tetoCustoEfetivoPct =
    maoDeObraOrcadaTotal > 0 ? roundTwo((tetoCustoEfetivo / maoDeObraOrcadaTotal) * 100) : 0;
  const folgaCustoEfetivo = roundTwo(tetoCustoEfetivoRaw - custoEfetivoMaoDeObra);

  const pricingStatus: 'correta' | 'ajustar' | 'deficit' =
    maoDeObraOrcadaTotal <= 0
      ? 'ajustar'
      : lucroPrevistoTotal < 0
        ? 'deficit'
        : diferencaPrecificacao >= -1
          ? 'correta'
          : 'ajustar';

  const laborStatus: 'viavel' | 'limite' | 'inviavel' =
    maoDeObraOrcadaTotal <= 0
      ? 'limite'
      : folgaCustoEfetivo >= 0
        ? folgaCustoEfetivo <= maoDeObraOrcadaTotal * 0.03
          ? 'limite'
          : 'viavel'
        : 'inviavel';

  // Monthly XY Series (Orçado Cliente, Custo Efetivo Gestor, Lucro, Meta)
  const monthBuckets = months.map((ym) => ({
    ym,
    label: formatMonthShort(ym),
    clienteMensal: 0,
    efetivoMensal: 0,
    moOrcadaMensal: 0,
    matOrcadoMensal: 0,
    moPrevistaMensal: 0,
    matEfetivoMensal: 0,
    moPagaMensal: 0,
    moCustoMensal: 0,
    lucroMensal: 0,
    metaMensal: roundTwo(targetTotalValor / mesesObra),
    clienteAcum: 0,
    efetivoAcum: 0,
    moOrcadaAcum: 0,
    matOrcadoAcum: 0,
    moPrevistaAcum: 0,
    matEfetivoAcum: 0,
    moPagaAcum: 0,
    moCustoAcum: 0,
    lucroAcum: 0,
    metaAcum: 0,
  }));

  const monthIndex = new Map(months.map((ym, i) => [ym, i]));

  if (stageRows.length > 0) {
    stageRows.forEach((st) => {
      const sYm = st.dataInicio?.slice(0, 7);
      const eYm = st.dataFim?.slice(0, 7);
      let coveredIndices: number[] = [];
      if (sYm && eYm) {
        coveredIndices = months
          .map((ym, idx) => (ym >= sYm && ym <= eYm ? idx : -1))
          .filter((idx) => idx >= 0);
      }
      if (coveredIndices.length === 0) {
        coveredIndices = months.map((_, idx) => idx);
      }
      const weight = 1 / coveredIndices.length;
      coveredIndices.forEach((idx) => {
        monthBuckets[idx].clienteMensal += st.clienteStageTotal * weight;
        monthBuckets[idx].efetivoMensal += st.custoEfetivoStageTotal * weight;
        monthBuckets[idx].moOrcadaMensal += st.maoDeObraOrcada * weight;
        monthBuckets[idx].matOrcadoMensal += st.materialOrcado * weight;
        monthBuckets[idx].moPrevistaMensal += st.maoDeObraPrevista * weight;
        monthBuckets[idx].matEfetivoMensal += st.materialEfetivo * weight;
        monthBuckets[idx].moPagaMensal += st.maoDeObraPaga * weight;
        monthBuckets[idx].moCustoMensal += st.maoDeObra * weight;
      });
    });

    const sumStageCliente = roundTwo(stageRows.reduce((a, r) => a + r.clienteStageTotal, 0));
    const sumStageEfetivo = roundTwo(stageRows.reduce((a, r) => a + r.custoEfetivoStageTotal, 0));
    const extraCliente = Math.max(0, totalClienteMoMaterial - sumStageCliente);
    const extraEfetivo = Math.max(0, custoEfetivoTotal - sumStageEfetivo);
    const extraOrcada = Math.max(0, maoDeObraOrcadaTotal - sumStageMoOrcada);
    const extraMatOrcado = Math.max(0, materialOrcadoTotal - sumStageMatOrcado);
    const extraPrevista = Math.max(0, maoDeObraPrevistaTotal - sumStageMoPrevista);
    const extraMatEfetivo = Math.max(0, materialEfetivoTotal - sumStageMatEfetivo);
    const extraPaga = Math.max(0, maoDeObraPagaTotal - sumStageMoPaga);
    const extraCusto = Math.max(0, custoMaoDeObraConsiderado - sumStageMoConsiderado);

    if (
      extraCliente > 0 ||
      extraEfetivo > 0 ||
      extraOrcada > 0 ||
      extraMatOrcado > 0 ||
      extraPrevista > 0 ||
      extraMatEfetivo > 0 ||
      extraPaga > 0 ||
      extraCusto > 0
    ) {
      const w = 1 / mesesObra;
      monthBuckets.forEach((b) => {
        b.clienteMensal += extraCliente * w;
        b.efetivoMensal += extraEfetivo * w;
        b.moOrcadaMensal += extraOrcada * w;
        b.matOrcadoMensal += extraMatOrcado * w;
        b.moPrevistaMensal += extraPrevista * w;
        b.matEfetivoMensal += extraMatEfetivo * w;
        b.moPagaMensal += extraPaga * w;
        b.moCustoMensal += extraCusto * w;
      });
    }
  } else {
    const w = 1 / mesesObra;
    monthBuckets.forEach((b) => {
      b.clienteMensal = totalClienteMoMaterial * w;
      b.efetivoMensal = custoEfetivoTotal * w;
      b.moOrcadaMensal = maoDeObraOrcadaTotal * w;
      b.matOrcadoMensal = materialOrcadoTotal * w;
      b.moPrevistaMensal = maoDeObraPrevistaTotal * w;
      b.matEfetivoMensal = materialEfetivoTotal * w;
      b.moPagaMensal = maoDeObraPagaTotal * w;
      b.moCustoMensal = custoMaoDeObraConsiderado * w;
    });
  }

  let accCliente = 0;
  let accEfetivo = 0;
  let accOrcada = 0;
  let accMatOrcado = 0;
  let accPrevista = 0;
  let accMatEfetivo = 0;
  let accPaga = 0;
  let accCusto = 0;
  let accMeta = 0;
  monthBuckets.forEach((b) => {
    b.clienteMensal = roundTwo(b.clienteMensal);
    b.efetivoMensal = roundTwo(b.efetivoMensal);
    b.moOrcadaMensal = roundTwo(b.moOrcadaMensal);
    b.matOrcadoMensal = roundTwo(b.matOrcadoMensal);
    b.moPrevistaMensal = roundTwo(b.moPrevistaMensal);
    b.matEfetivoMensal = roundTwo(b.matEfetivoMensal);
    b.moPagaMensal = roundTwo(b.moPagaMensal);
    b.moCustoMensal = roundTwo(b.moCustoMensal);
    b.lucroMensal = roundTwo(b.moOrcadaMensal - b.moPrevistaMensal);

    accCliente += b.clienteMensal;
    accEfetivo += b.efetivoMensal;
    accOrcada += b.moOrcadaMensal;
    accMatOrcado += b.matOrcadoMensal;
    accPrevista += b.moPrevistaMensal;
    accMatEfetivo += b.matEfetivoMensal;
    accPaga += b.moPagaMensal;
    accCusto += b.moCustoMensal;
    accMeta += b.metaMensal;

    b.clienteAcum = roundTwo(accCliente);
    b.efetivoAcum = roundTwo(accEfetivo);
    b.moOrcadaAcum = roundTwo(accOrcada);
    b.matOrcadoAcum = roundTwo(accMatOrcado);
    b.moPrevistaAcum = roundTwo(accPrevista);
    b.matEfetivoAcum = roundTwo(accMatEfetivo);
    b.moPagaAcum = roundTwo(accPaga);
    b.moCustoAcum = roundTwo(accCusto);
    b.lucroAcum = roundTwo(accOrcada - accPrevista);
    b.metaAcum = roundTwo(accMeta);
  });

  const finMoPagoByMonth = new Map<string, number>();
  (project.financeiro || []).forEach((f) => {
    if (f.tipo === 'aporte' || f.categoria !== 'Mão de Obra' || f.status !== 'pago' || !f.data)
      return;
    const ym = f.data.slice(0, 7);
    if (monthIndex.has(ym)) {
      finMoPagoByMonth.set(ym, (finMoPagoByMonth.get(ym) ?? 0) + Math.max(0, f.valor || 0));
    }
  });

  const monthlySeries = monthBuckets.map((b) => ({
    ...b,
    realizadoPagoMes: roundTwo(finMoPagoByMonth.get(b.ym) ?? 0),
  }));

  return {
    orcamentoBase: custoTotalDaObra,
    custoTotalPrevisto,
    custosAdicionais,
    prejuizoPerdasEtapas,
    prejuizoPerdasGeral,
    prejuizoPerdasTotal,
    totalPrejuizo,
    excedenteValorPrevisto,
    custoTotalDaObra,
    custoTotalEfetivo,
    sumEtapasOrcado,
    todasEtapasOrcadas,
    etapasOrcadasCount,
    totalEtapasCount,
    custoTotalEtapasComPrejuizo,
    baseRestanteObra,
    diferencaEtapasVsPrevisto,
    orcamentosAprovadosPropostas,
    comprasAprovadasFuturas,
    orcamentosAprovadosTotal,
    mesesObra,
    maoDeObraOrcadaBase,
    maoDeObraOrcadaTotal,
    custoTotalMaoDeObra,
    materialOrcadoBase,
    materialOrcadoTotal,
    custoTotalMateriais,
    outrosCustosObra,
    totalClienteMoMaterial,
    maoDeObraPrevistaTotal,
    custoEfetivoMaoDeObra,
    custoMaoDeObraConsiderado,
    materialEfetivoTotal,
    custoEfetivoMaterial,
    custoEfetivoTotal,
    maoDeObraPagaFin,
    maoDeObraPagaTotal,
    maoDeObraRealizadaFin,
    materialRealizadoFin,
    materialPagoFin,
    comprasMaterialTotal,
    maoDeObraEquipeRef,
    percentualSobreOrcamento: percentualSobreCustoTotalObra,
    percentualSobreCustoTotalObra,
    materialPctSobreCustoTotalObra,
    outrosPctSobreCustoTotalObra,
    moCustoPctSobreMoOrcada,
    moCustoPctSobreCustoTotalObra,
    matCustoPctSobreMatOrcado,
    custoEfetivoPctSobreCliente,
    desvioMaoDeObra,
    saldoAPagarPrevisto,
    lucroRealizadoAtual,
    totalGastoFinanceiro: roundTwo(totalGastoFinanceiro),
    usingEquipeFallback,
    pagoExcedeuPrevisto,
    hasExplicitPaga,
    hasExplicitPrevista,
    hasExplicitMatEfetivo,
    moOrcadaPctSobreCustoObra,
    matOrcadoPctSobreCustoObra,
    moPagaPctSobreMoOrcada,
    lucroMoTotal,
    margemMoPct,
    lucroMaterialTotal,
    margemMaterialPct,
    lucroPrevistoTotal,
    margemLucroTotalPct,
    lucroMensalPrevisto,
    targetTotalValor,
    targetTotalPct,
    targetMensalValor,
    maoDeObraOrcadaIdeal: valorClienteIdeal,
    valorClienteIdeal,
    diferencaPrecificacao,
    reajusteNecessarioPct,
    tetoMaoDeObra: tetoCustoEfetivo,
    tetoCustoEfetivo,
    tetoMaoDeObraPct: tetoCustoEfetivoPct,
    tetoCustoEfetivoPct,
    folgaMaoDeObra: folgaCustoEfetivo,
    folgaCustoEfetivo,
    pricingStatus,
    laborStatus,
    minViablePct,
    stageRows,
    monthlySeries,
  };
}

export function computeProjectLaborSummary(project: ObraProject): ProjectLaborSummary {
  const a = computeProjectViability(project);
  return {
    orcamentoBase: a.orcamentoBase,
    custoTotalPrevisto: a.custoTotalPrevisto,
    custosAdicionais: a.custosAdicionais,
    prejuizoPerdasEtapas: a.prejuizoPerdasEtapas,
    prejuizoPerdasGeral: a.prejuizoPerdasGeral,
    prejuizoPerdasTotal: a.prejuizoPerdasTotal,
    totalPrejuizo: a.totalPrejuizo,
    excedenteValorPrevisto: a.excedenteValorPrevisto,
    custoTotalDaObra: a.custoTotalDaObra,
    custoTotalEfetivo: a.custoTotalEfetivo,
    sumEtapasOrcado: a.sumEtapasOrcado,
    todasEtapasOrcadas: a.todasEtapasOrcadas,
    etapasOrcadasCount: a.etapasOrcadasCount,
    totalEtapasCount: a.totalEtapasCount,
    custoTotalEtapasComPrejuizo: a.custoTotalEtapasComPrejuizo,
    baseRestanteObra: a.baseRestanteObra,
    diferencaEtapasVsPrevisto: a.diferencaEtapasVsPrevisto,
    orcamentosAprovadosPropostas: a.orcamentosAprovadosPropostas,
    comprasAprovadasFuturas: a.comprasAprovadasFuturas,
    orcamentosAprovadosTotal: a.orcamentosAprovadosTotal,
    mesesObra: a.mesesObra,
    maoDeObraOrcadaBase: a.maoDeObraOrcadaBase,
    maoDeObraOrcadaTotal: a.maoDeObraOrcadaTotal,
    custoTotalMaoDeObra: a.custoTotalMaoDeObra,
    materialOrcadoBase: a.materialOrcadoBase,
    materialOrcadoTotal: a.materialOrcadoTotal,
    custoTotalMateriais: a.custoTotalMateriais,
    outrosCustosObra: a.outrosCustosObra,
    totalClienteMoMaterial: a.totalClienteMoMaterial,
    maoDeObraPrevistaTotal: a.maoDeObraPrevistaTotal,
    custoEfetivoMaoDeObra: a.custoEfetivoMaoDeObra,
    custoMaoDeObraConsiderado: a.custoMaoDeObraConsiderado,
    materialEfetivoTotal: a.materialEfetivoTotal,
    custoEfetivoMaterial: a.custoEfetivoMaterial,
    custoEfetivoTotal: a.custoEfetivoTotal,
    maoDeObraPagaFin: a.maoDeObraPagaFin,
    maoDeObraPagaTotal: a.maoDeObraPagaTotal,
    maoDeObraRealizadaFin: a.maoDeObraRealizadaFin,
    materialRealizadoFin: a.materialRealizadoFin,
    materialPagoFin: a.materialPagoFin,
    comprasMaterialTotal: a.comprasMaterialTotal,
    maoDeObraEquipeRef: a.maoDeObraEquipeRef,
    percentualSobreOrcamento: a.percentualSobreOrcamento,
    percentualSobreCustoTotalObra: a.percentualSobreCustoTotalObra,
    materialPctSobreCustoTotalObra: a.materialPctSobreCustoTotalObra,
    outrosPctSobreCustoTotalObra: a.outrosPctSobreCustoTotalObra,
    moCustoPctSobreMoOrcada: a.moCustoPctSobreMoOrcada,
    moCustoPctSobreCustoTotalObra: a.moCustoPctSobreCustoTotalObra,
    matCustoPctSobreMatOrcado: a.matCustoPctSobreMatOrcado,
    custoEfetivoPctSobreCliente: a.custoEfetivoPctSobreCliente,
    desvioMaoDeObra: a.desvioMaoDeObra,
    saldoAPagarPrevisto: a.saldoAPagarPrevisto,
    lucroRealizadoAtual: a.lucroRealizadoAtual,
    totalGastoFinanceiro: a.totalGastoFinanceiro,
    usingEquipeFallback: a.usingEquipeFallback,
    pagoExcedeuPrevisto: a.pagoExcedeuPrevisto,
    hasExplicitPaga: a.hasExplicitPaga,
    hasExplicitPrevista: a.hasExplicitPrevista,
    hasExplicitMatEfetivo: a.hasExplicitMatEfetivo,
  };
}

export const FINANCE_CATEGORIES_ORDER: FinanceCategory[] = [
  'Materiais',
  'Mão de Obra',
  'Equipamentos',
  'Serviços Terceiros',
  'Projetos e Taxas',
  'Outros',
];

export interface CategoryStageBreakdown {
  etapaId: string;
  etapaNome: string;
  orcadoEtapa: number;
  pago: number;
  previsto: number;
  atrasado: number;
  emAberto: number;
  totalLancado: number;
  saldoEtapa: number;
  count: number;
}

export interface CategoryBreakdownItem {
  categoria: FinanceCategory;
  pago: number;
  previsto: number;
  atrasado: number;
  emAberto: number;
  totalLancado: number;
  count: number;
  pagoCount: number;
  previstoCount: number;
  atrasadoCount: number;
  despesaTotal: number;
  despesaCount: number;
  medicaoTotal: number;
  medicaoCount: number;
  aportesCount: number;
  aportesTotal: number;
  aporteEntries: LancamentoFinanceiro[];
  orcado: number;
  poolOrcadoOutros: number;
  pctDoTotalPago: number;
  pctDoTotalLancado: number;
  pctOfMaxLancado: number;
  pctDoOrcadoPago: number;
  pctDoOrcadoLancado: number;
  saldoOrcadoPago: number;
  saldoOrcadoLancado: number;
  entries: LancamentoFinanceiro[];
  byStage: CategoryStageBreakdown[];
}

export interface StageFinancialExecutionRow {
  id: string;
  shortCode: string;
  nome: string;
  orcado: number;
  maoDeObraOrcada: number;
  materialOrcado: number;
  outrosOrcado: number;
  prejuizoEtapa: number;
  pago: number;
  previsto: number;
  atrasado: number;
  emAberto: number;
  lancado: number;
  acumuladoPago: number;
  acumuladoLancado: number;
  pctPago: number;
  pctLancado: number;
  pctFisico: number;
  metragemExec: number;
  metragemPrev: number;
  unidade: Etapa['unidade'];
}

export interface MonthlyFinancialPoint {
  ym: string;
  label: string;
  pagoMes: number;
  previstoMes: number;
  atrasadoMes: number;
  emAbertoMes: number;
  lancadoMes: number;
  aportesMes: number;
  acumuladoPago: number;
  acumuladoEmAberto: number;
  acumuladoLancado: number;
  pctAcumuladoPago: number;
  pctAcumuladoLancado: number;
  count: number;
}

export interface ProjectFinancialSummary {
  custoTotalPrevisto: number;
  custosAdicionais: number;
  prejuizoPerdasEtapas: number;
  prejuizoPerdasGeral: number;
  prejuizoPerdasTotal: number;
  totalPrejuizo: number;
  excedenteValorPrevisto: number;
  custoTotalDaObra: number;
  custoTotalEfetivo: number;
  sumEtapasOrcado: number;
  todasEtapasOrcadas: boolean;
  etapasOrcadasCount: number;
  totalEtapasCount: number;
  custoTotalEtapasComPrejuizo: number;
  baseRestanteObra: number;
  diferencaEtapasVsPrevisto: number;
  orcamentosAprovadosPropostas: number;
  comprasAprovadasFuturas: number;
  orcamentosAprovadosTotal: number;
  custoTotalMaoDeObra: number;
  custoTotalMateriais: number;
  outrosCustosObra: number;
  percentualMaoDeObra: number;
  percentualMateriais: number;
  percentualOutros: number;
  totalPago: number;
  totalPrevisto: number;
  totalAtrasado: number;
  totalEmAberto: number;
  totalLancado: number;
  valorRestanteObra: number;
  saldoOrcamentoLancado: number;
  pctPago: number;
  pctLancado: number;
  desvioPagoPct: number;
  desvioLancadoPct: number;
  aportesRecebidos: number;
  aportesLancadosRecebidos: number;
  aportesRecebidosIsManual: boolean;
  aportesEmAberto: number;
  totalAportes: number;
  caixaLiquido: number;
  maoDeObraPagaFin: number;
  maoDeObraRealizadaFin: number;
  materialPagoFin: number;
  materialRealizadoFin: number;
  comprasMaterialTotal: number;
  comprasAtivas: CompraItem[];
  comprasCotacoes: CompraItem[];
  comprasCotacoesTotal: number;
  estoqueItensCount: number;
  estoqueValorTotal: number;
  perdasMaterialCount: number;
  perdasMaterialTotal: number;
  retrabalhoCount: number;
  retrabalhoTotal: number;
  colaboradores: ColaboradorItem[];
  colaboradoresAtivosCount: number;
  maoDeObraEquipeRef: number;
  diariosCount: number;
  diariosEfetivoProprioTotal: number;
  diariosEfetivoTerceiroTotal: number;
  etapasComOutrosCustos: { etapaId: string; etapaNome: string; valorOutrosCustos: number }[];
  totalOutrosCategoriasPago: number;
  totalOutrosCategoriasLancado: number;
  poolOutrosSaldoPago: number;
  poolOutrosSaldoLancado: number;
  categoryBreakdown: CategoryBreakdownItem[];
  stageExecutionRows: StageFinancialExecutionRow[];
  geralExecution: {
    pago: number;
    previsto: number;
    atrasado: number;
    emAberto: number;
    lancado: number;
    count: number;
  };
  monthlySeries: MonthlyFinancialPoint[];
}

export function computeProjectFinancialSummary(project: ObraProject): ProjectFinancialSummary {
  const viability = computeProjectViability(project);
  const etapas = project.etapas || [];
  const stageIds = new Set(etapas.map((e) => e.id));
  const viabilityStageMap = new Map(viability.stageRows.map((r) => [r.id, r]));
  const entries = project.financeiro || [];

  let totalPago = 0;
  let totalPrevisto = 0;
  let totalAtrasado = 0;
  let aportesRecebidos = 0;
  let aportesEmAberto = 0;

  const catBuckets = new Map<
    FinanceCategory,
    {
      pago: number;
      previsto: number;
      atrasado: number;
      pagoCount: number;
      previstoCount: number;
      atrasadoCount: number;
      despesaTotal: number;
      despesaCount: number;
      medicaoTotal: number;
      medicaoCount: number;
      aportesTotal: number;
      aporteEntries: LancamentoFinanceiro[];
      entries: LancamentoFinanceiro[];
      byStage: Map<
        string,
        { pago: number; previsto: number; atrasado: number; count: number }
      >;
    }
  >();

  FINANCE_CATEGORIES_ORDER.forEach((cat) => {
    catBuckets.set(cat, {
      pago: 0,
      previsto: 0,
      atrasado: 0,
      pagoCount: 0,
      previstoCount: 0,
      atrasadoCount: 0,
      despesaTotal: 0,
      despesaCount: 0,
      medicaoTotal: 0,
      medicaoCount: 0,
      aportesTotal: 0,
      aporteEntries: [],
      entries: [],
      byStage: new Map(),
    });
  });

  const stageExecMap = new Map<
    string,
    { pago: number; previsto: number; atrasado: number; count: number }
  >();
  etapas.forEach((e) => {
    stageExecMap.set(e.id, { pago: 0, previsto: 0, atrasado: 0, count: 0 });
  });
  const geralExec = { pago: 0, previsto: 0, atrasado: 0, count: 0 };

  const monthMap = new Map<
    string,
    {
      pagoMes: number;
      previstoMes: number;
      atrasadoMes: number;
      aportesMes: number;
      count: number;
    }
  >();

  entries.forEach((f) => {
    const val = Math.max(0, Number(f.valor) || 0);
    const ym =
      f.data && /^\d{4}-\d{2}/.test(f.data) ? f.data.slice(0, 7) : 'sem_data';
    if (!monthMap.has(ym)) {
      monthMap.set(ym, {
        pagoMes: 0,
        previstoMes: 0,
        atrasadoMes: 0,
        aportesMes: 0,
        count: 0,
      });
    }
    const mBucket = monthMap.get(ym)!;
    const cat: FinanceCategory = FINANCE_CATEGORIES_ORDER.includes(f.categoria)
      ? f.categoria
      : 'Outros';
    const cBucket = catBuckets.get(cat)!;

    if (f.tipo === 'aporte') {
      cBucket.aportesTotal += val;
      cBucket.aporteEntries.push(f);
      if (f.status === 'pago') {
        aportesRecebidos += val;
        mBucket.aportesMes += val;
      } else {
        aportesEmAberto += val;
      }
      return;
    }

    if (f.status === 'pago') {
      totalPago += val;
      mBucket.pagoMes += val;
    } else if (f.status === 'atrasado') {
      totalAtrasado += val;
      mBucket.atrasadoMes += val;
    } else {
      totalPrevisto += val;
      mBucket.previstoMes += val;
    }
    mBucket.count += 1;

    cBucket.entries.push(f);
    if (f.status === 'pago') {
      cBucket.pago += val;
      cBucket.pagoCount += 1;
    } else if (f.status === 'atrasado') {
      cBucket.atrasado += val;
      cBucket.atrasadoCount += 1;
    } else {
      cBucket.previsto += val;
      cBucket.previstoCount += 1;
    }
    if (f.tipo === 'medicao') {
      cBucket.medicaoTotal += val;
      cBucket.medicaoCount += 1;
    } else {
      cBucket.despesaTotal += val;
      cBucket.despesaCount += 1;
    }

    const stageKey = f.etapaId && stageIds.has(f.etapaId) ? f.etapaId : '__geral__';
    if (!cBucket.byStage.has(stageKey)) {
      cBucket.byStage.set(stageKey, { pago: 0, previsto: 0, atrasado: 0, count: 0 });
    }
    const cs = cBucket.byStage.get(stageKey)!;
    cs.count += 1;
    if (f.status === 'pago') cs.pago += val;
    else if (f.status === 'atrasado') cs.atrasado += val;
    else cs.previsto += val;

    if (stageKey === '__geral__') {
      geralExec.count += 1;
      if (f.status === 'pago') geralExec.pago += val;
      else if (f.status === 'atrasado') geralExec.atrasado += val;
      else geralExec.previsto += val;
    } else {
      const se = stageExecMap.get(stageKey)!;
      se.count += 1;
      if (f.status === 'pago') se.pago += val;
      else if (f.status === 'atrasado') se.atrasado += val;
      else se.previsto += val;
    }
  });

  totalPago = roundTwo(totalPago);
  totalPrevisto = roundTwo(totalPrevisto);
  totalAtrasado = roundTwo(totalAtrasado);
  const totalEmAberto = roundTwo(totalPrevisto + totalAtrasado);
  const totalLancado = roundTwo(totalPago + totalEmAberto);

  const aportesLancadosRecebidos = roundTwo(aportesRecebidos);
  const aportesRecebidosIsManual =
    typeof project.aportesRecebidosManual === 'number' &&
    Number.isFinite(project.aportesRecebidosManual);
  aportesRecebidos = aportesRecebidosIsManual
    ? roundTwo(Math.max(0, project.aportesRecebidosManual as number))
    : aportesLancadosRecebidos;
  aportesEmAberto = roundTwo(aportesEmAberto);
  const totalAportes = roundTwo(aportesRecebidos + aportesEmAberto);
  const caixaLiquido = roundTwo(aportesRecebidos - totalPago);

  const custoTotalDaObra = viability.custoTotalDaObra;
  const baseRestanteObra = viability.baseRestanteObra;
  const orcamentosAprovadosTotal = viability.orcamentosAprovadosTotal;
  const custosRestanteParaTermino = roundTwo(
    viability.custoTotalMaoDeObra +
      viability.custoTotalMateriais +
      viability.totalPrejuizo +
      orcamentosAprovadosTotal
  );
  const valorRestanteObra = roundTwo(
    viability.custoTotalPrevisto - custosRestanteParaTermino
  );
  const saldoOrcamentoLancado = roundTwo(baseRestanteObra - totalLancado);
  const pctPago =
    custoTotalDaObra > 0 ? roundTwo((totalPago / custoTotalDaObra) * 100) : 0;
  const pctLancado =
    custoTotalDaObra > 0 ? roundTwo((totalLancado / custoTotalDaObra) * 100) : 0;
  const desvioPagoPct =
    custoTotalDaObra > 0
      ? roundTwo(((totalPago - custoTotalDaObra) / custoTotalDaObra) * 100)
      : 0;
  const desvioLancadoPct =
    custoTotalDaObra > 0
      ? roundTwo(((totalLancado - custoTotalDaObra) / custoTotalDaObra) * 100)
      : 0;

  const maxCatLancado = Math.max(
    1,
    ...FINANCE_CATEGORIES_ORDER.map((c) => {
      const b = catBuckets.get(c)!;
      return roundTwo(b.pago + b.previsto + b.atrasado);
    })
  );

  const categoryBreakdown: CategoryBreakdownItem[] = FINANCE_CATEGORIES_ORDER.map((cat) => {
    const b = catBuckets.get(cat)!;
    const pago = roundTwo(b.pago);
    const previsto = roundTwo(b.previsto);
    const atrasado = roundTwo(b.atrasado);
    const emAberto = roundTwo(previsto + atrasado);
    const catTotalLancado = roundTwo(pago + emAberto);

    const orcado =
      cat === 'Mão de Obra'
        ? viability.custoTotalMaoDeObra
        : cat === 'Materiais'
          ? viability.custoTotalMateriais
          : 0;
    const poolOrcadoOutros =
      cat !== 'Mão de Obra' && cat !== 'Materiais' ? viability.outrosCustosObra : 0;

    // Build per-stage breakdown for this category
    const byStageRows: CategoryStageBreakdown[] = [];
    etapas.forEach((etp) => {
      const stData = b.byStage.get(etp.id);
      const vRow = viabilityStageMap.get(etp.id);
      const orcadoEtapa =
        cat === 'Mão de Obra'
          ? vRow?.maoDeObraOrcada ?? 0
          : cat === 'Materiais'
            ? vRow?.materialOrcado ?? 0
            : vRow?.outrosCustosEtapa ?? 0;

      if (stData || (orcadoEtapa > 0 && (cat === 'Mão de Obra' || cat === 'Materiais'))) {
        const sPago = roundTwo(stData?.pago ?? 0);
        const sPrev = roundTwo(stData?.previsto ?? 0);
        const sAtr = roundTwo(stData?.atrasado ?? 0);
        const sAberto = roundTwo(sPrev + sAtr);
        const sTotalLancado = roundTwo(sPago + sAberto);
        byStageRows.push({
          etapaId: etp.id,
          etapaNome: etp.nome,
          orcadoEtapa,
          pago: sPago,
          previsto: sPrev,
          atrasado: sAtr,
          emAberto: sAberto,
          totalLancado: sTotalLancado,
          saldoEtapa: orcadoEtapa > 0 ? roundTwo(orcadoEtapa - sPago) : 0,
          count: stData?.count ?? 0,
        });
      }
    });

    const geralCat = b.byStage.get('__geral__');
    if (geralCat) {
      const gPago = roundTwo(geralCat.pago);
      const gPrev = roundTwo(geralCat.previsto);
      const gAtr = roundTwo(geralCat.atrasado);
      const gAberto = roundTwo(gPrev + gAtr);
      const gTotalLancado = roundTwo(gPago + gAberto);
      byStageRows.push({
        etapaId: '__geral__',
        etapaNome: 'Geral da Obra (sem etapa)',
        orcadoEtapa: 0,
        pago: gPago,
        previsto: gPrev,
        atrasado: gAtr,
        emAberto: gAberto,
        totalLancado: gTotalLancado,
        saldoEtapa: 0,
        count: geralCat.count,
      });
    }

    const sortedEntries = [...b.entries].sort((a, z) => (z.data || '').localeCompare(a.data || ''));
    const sortedAportes = [...b.aporteEntries].sort((a, z) =>
      (z.data || '').localeCompare(a.data || '')
    );

    return {
      categoria: cat,
      pago,
      previsto,
      atrasado,
      emAberto,
      totalLancado: catTotalLancado,
      count: sortedEntries.length,
      pagoCount: b.pagoCount,
      previstoCount: b.previstoCount,
      atrasadoCount: b.atrasadoCount,
      despesaTotal: roundTwo(b.despesaTotal),
      despesaCount: b.despesaCount,
      medicaoTotal: roundTwo(b.medicaoTotal),
      medicaoCount: b.medicaoCount,
      aportesCount: sortedAportes.length,
      aportesTotal: roundTwo(b.aportesTotal),
      aporteEntries: sortedAportes,
      orcado,
      poolOrcadoOutros,
      pctDoTotalPago: totalPago > 0 ? roundTwo((pago / totalPago) * 100) : 0,
      pctDoTotalLancado: totalLancado > 0 ? roundTwo((catTotalLancado / totalLancado) * 100) : 0,
      pctOfMaxLancado: catTotalLancado > 0 ? roundTwo((catTotalLancado / maxCatLancado) * 100) : 0,
      pctDoOrcadoPago: orcado > 0 ? roundTwo((pago / orcado) * 100) : 0,
      pctDoOrcadoLancado: orcado > 0 ? roundTwo((catTotalLancado / orcado) * 100) : 0,
      saldoOrcadoPago: orcado > 0 ? roundTwo(orcado - pago) : 0,
      saldoOrcadoLancado: orcado > 0 ? roundTwo(orcado - catTotalLancado) : 0,
      entries: sortedEntries,
      byStage: byStageRows,
    };
  });

  const totalOutrosCategoriasPago = roundTwo(
    categoryBreakdown
      .filter((c) => c.categoria !== 'Mão de Obra' && c.categoria !== 'Materiais')
      .reduce((acc, c) => acc + c.pago, 0)
  );
  const totalOutrosCategoriasLancado = roundTwo(
    categoryBreakdown
      .filter((c) => c.categoria !== 'Mão de Obra' && c.categoria !== 'Materiais')
      .reduce((acc, c) => acc + c.totalLancado, 0)
  );
  const poolOutrosSaldoPago = roundTwo(viability.outrosCustosObra - totalOutrosCategoriasPago);
  const poolOutrosSaldoLancado = roundTwo(viability.outrosCustosObra - totalOutrosCategoriasLancado);

  let runningPago = 0;
  let runningLancado = 0;
  const stageExecutionRows: StageFinancialExecutionRow[] = etapas.map((etp, idx) => {
    const vRow = viabilityStageMap.get(etp.id);
    const se = stageExecMap.get(etp.id) ?? { pago: 0, previsto: 0, atrasado: 0, count: 0 };
    const orcado = vRow?.custoTotalEtapaObra ?? roundTwo(Math.max(0, etp.valorOrcado || 0));
    const pago = roundTwo(se.pago);
    const previsto = roundTwo(se.previsto);
    const atrasado = roundTwo(se.atrasado);
    const emAberto = roundTwo(previsto + atrasado);
    const lancado = roundTwo(pago + emAberto);
    runningPago = roundTwo(runningPago + pago);
    runningLancado = roundTwo(runningLancado + lancado);

    const numMatch = etp.nome.match(/^(\d+)/);
    const shortCode = numMatch ? numMatch[1].padStart(2, '0') : String(idx + 1).padStart(2, '0');
    const pctFisico =
      etp.metragemPrevista > 0
        ? Math.min(100, roundTwo((etp.metragemExecutada / etp.metragemPrevista) * 100))
        : etp.status === 'concluida'
          ? 100
          : 0;

    return {
      id: etp.id,
      shortCode,
      nome: etp.nome,
      orcado,
      maoDeObraOrcada: vRow?.maoDeObraOrcada ?? 0,
      materialOrcado: vRow?.materialOrcado ?? 0,
      outrosOrcado: vRow?.outrosCustosEtapa ?? 0,
      prejuizoEtapa: vRow?.prejuizoEtapa ?? 0,
      pago,
      previsto,
      atrasado,
      emAberto,
      lancado,
      acumuladoPago: runningPago,
      acumuladoLancado: runningLancado,
      pctPago: orcado > 0 ? roundTwo((pago / orcado) * 100) : 0,
      pctLancado: orcado > 0 ? roundTwo((lancado / orcado) * 100) : 0,
      pctFisico,
      metragemExec: etp.metragemExecutada,
      metragemPrev: etp.metragemPrevista,
      unidade: etp.unidade,
    };
  });

  // Build contiguous monthly series covering all expense entries (and project months if overlapping)
  const expenseMonths = Array.from(monthMap.entries())
    .filter(
      ([ym, b]) =>
        ym !== 'sem_data' &&
        (b.count > 0 || b.aportesMes > 0) &&
        (b.pagoMes > 0 || b.previstoMes > 0 || b.atrasadoMes > 0 || b.count > 0)
    )
    .map(([ym]) => ym)
    .sort();

  const orderedMonthKeys: string[] = [];
  if (expenseMonths.length > 0) {
    const firstYm = expenseMonths[0];
    const lastYm = expenseMonths[expenseMonths.length - 1];
    const spanned = buildMonthRange(`${firstYm}-01`, `${lastYm}-01`);
    if (spanned.length <= 36) {
      orderedMonthKeys.push(...spanned);
    } else {
      orderedMonthKeys.push(...expenseMonths);
    }
  }
  if (monthMap.has('sem_data')) {
    const sd = monthMap.get('sem_data')!;
    if (sd.count > 0) orderedMonthKeys.push('sem_data');
  }

  let accPago = 0;
  let accEmAberto = 0;
  let accLancado = 0;
  const monthlySeries: MonthlyFinancialPoint[] = orderedMonthKeys.map((ym) => {
    const b = monthMap.get(ym) ?? {
      pagoMes: 0,
      previstoMes: 0,
      atrasadoMes: 0,
      aportesMes: 0,
      count: 0,
    };
    const pagoMes = roundTwo(b.pagoMes);
    const previstoMes = roundTwo(b.previstoMes);
    const atrasadoMes = roundTwo(b.atrasadoMes);
    const emAbertoMes = roundTwo(previstoMes + atrasadoMes);
    const lancadoMes = roundTwo(pagoMes + emAbertoMes);
    accPago = roundTwo(accPago + pagoMes);
    accEmAberto = roundTwo(accEmAberto + emAbertoMes);
    accLancado = roundTwo(accLancado + lancadoMes);
    return {
      ym,
      label: ym === 'sem_data' ? 'S/D' : formatMonthShort(ym),
      pagoMes,
      previstoMes,
      atrasadoMes,
      emAbertoMes,
      lancadoMes,
      aportesMes: roundTwo(b.aportesMes),
      acumuladoPago: accPago,
      acumuladoEmAberto: accEmAberto,
      acumuladoLancado: accLancado,
      pctAcumuladoPago:
        custoTotalDaObra > 0 ? roundTwo((accPago / custoTotalDaObra) * 100) : 0,
      pctAcumuladoLancado:
        custoTotalDaObra > 0 ? roundTwo((accLancado / custoTotalDaObra) * 100) : 0,
      count: b.count,
    };
  });

  const allCompras = [...(project.compras || [])].sort((a, z) =>
    (z.data || '').localeCompare(a.data || '')
  );
  const comprasAtivas = allCompras.filter((c) => c.status !== 'cotacao');
  const comprasCotacoes = allCompras.filter((c) => c.status === 'cotacao');
  const comprasCotacoesTotal = roundTwo(
    comprasCotacoes.reduce((acc, c) => acc + Math.max(0, Number(c.valorTotal) || 0), 0)
  );

  const estoqueItems = project.estoque || [];
  const estoqueValorTotal = roundTwo(
    estoqueItems.reduce(
      (acc, item) =>
        acc + Math.max(0, Number(item.quantidadeAtual) || 0) * Math.max(0, Number(item.custoUnitario) || 0),
      0
    )
  );

  const perdasMaterial = (project.perdas || []).filter((p) => p.tipo === 'perda_material');
  const perdasMaterialTotal = roundTwo(
    perdasMaterial.reduce((acc, p) => acc + Math.max(0, Number(p.custoEstimado) || 0), 0)
  );
  const retrabalhos = (project.perdas || []).filter((p) => p.tipo === 'retrabalho');
  const retrabalhoTotal = roundTwo(
    retrabalhos.reduce((acc, p) => acc + Math.max(0, Number(p.custoEstimado) || 0), 0)
  );

  const colaboradores = project.colaboradores || [];
  const colaboradoresAtivosCount = colaboradores.filter((c) => c.status === 'ativo').length;

  const diarios = project.diarios || [];
  const diariosEfetivoProprioTotal = diarios.reduce(
    (acc, d) => acc + Math.max(0, Number(d.efetivoProprio) || 0),
    0
  );
  const diariosEfetivoTerceiroTotal = diarios.reduce(
    (acc, d) => acc + Math.max(0, Number(d.efetivoTerceiro) || 0),
    0
  );

  const etapasComOutrosCustos = etapas
    .map((etp) => {
      const vRow = viabilityStageMap.get(etp.id);
      return {
        etapaId: etp.id,
        etapaNome: etp.nome,
        valorOutrosCustos: vRow?.outrosCustosEtapa ?? 0,
      };
    })
    .filter((row) => row.valorOutrosCustos > 0);

  return {
    custoTotalPrevisto: viability.custoTotalPrevisto,
    custosAdicionais: viability.custosAdicionais,
    prejuizoPerdasEtapas: viability.prejuizoPerdasEtapas,
    prejuizoPerdasGeral: viability.prejuizoPerdasGeral,
    prejuizoPerdasTotal: viability.prejuizoPerdasTotal,
    totalPrejuizo: viability.totalPrejuizo,
    excedenteValorPrevisto: viability.excedenteValorPrevisto,
    custoTotalDaObra,
    custoTotalEfetivo: viability.custoTotalEfetivo,
    sumEtapasOrcado: viability.sumEtapasOrcado,
    todasEtapasOrcadas: viability.todasEtapasOrcadas,
    etapasOrcadasCount: viability.etapasOrcadasCount,
    totalEtapasCount: viability.totalEtapasCount,
    custoTotalEtapasComPrejuizo: viability.custoTotalEtapasComPrejuizo,
    baseRestanteObra: viability.baseRestanteObra,
    diferencaEtapasVsPrevisto: viability.diferencaEtapasVsPrevisto,
    orcamentosAprovadosPropostas: viability.orcamentosAprovadosPropostas,
    comprasAprovadasFuturas: viability.comprasAprovadasFuturas,
    orcamentosAprovadosTotal: viability.orcamentosAprovadosTotal,
    custoTotalMaoDeObra: viability.custoTotalMaoDeObra,
    custoTotalMateriais: viability.custoTotalMateriais,
    outrosCustosObra: viability.outrosCustosObra,
    percentualMaoDeObra: viability.percentualSobreCustoTotalObra,
    percentualMateriais: viability.materialPctSobreCustoTotalObra,
    percentualOutros: viability.outrosPctSobreCustoTotalObra,
    totalPago,
    totalPrevisto,
    totalAtrasado,
    totalEmAberto,
    totalLancado,
    valorRestanteObra,
    saldoOrcamentoLancado,
    pctPago,
    pctLancado,
    desvioPagoPct,
    desvioLancadoPct,
    aportesRecebidos,
    aportesLancadosRecebidos,
    aportesRecebidosIsManual,
    aportesEmAberto,
    totalAportes,
    caixaLiquido,
    maoDeObraPagaFin: viability.maoDeObraPagaFin,
    maoDeObraRealizadaFin: viability.maoDeObraRealizadaFin,
    materialPagoFin: viability.materialPagoFin,
    materialRealizadoFin: viability.materialRealizadoFin,
    comprasMaterialTotal: viability.comprasMaterialTotal,
    comprasAtivas,
    comprasCotacoes,
    comprasCotacoesTotal,
    estoqueItensCount: estoqueItems.length,
    estoqueValorTotal,
    perdasMaterialCount: perdasMaterial.length,
    perdasMaterialTotal,
    retrabalhoCount: retrabalhos.length,
    retrabalhoTotal,
    colaboradores,
    colaboradoresAtivosCount,
    maoDeObraEquipeRef: viability.maoDeObraEquipeRef,
    diariosCount: diarios.length,
    diariosEfetivoProprioTotal,
    diariosEfetivoTerceiroTotal,
    etapasComOutrosCustos,
    totalOutrosCategoriasPago,
    totalOutrosCategoriasLancado,
    poolOutrosSaldoPago,
    poolOutrosSaldoLancado,
    categoryBreakdown,
    stageExecutionRows,
    geralExecution: {
      pago: roundTwo(geralExec.pago),
      previsto: roundTwo(geralExec.previsto),
      atrasado: roundTwo(geralExec.atrasado),
      emAberto: roundTwo(geralExec.previsto + geralExec.atrasado),
      lancado: roundTwo(geralExec.pago + geralExec.previsto + geralExec.atrasado),
      count: geralExec.count,
    },
    monthlySeries,
  };
}

export type PropertyEditableField = 'area' | 'total' | 'm2' | 'moM2' | 'prejuizo';

export interface PropertyMetricsSummary {
  metragemImovel: number;
  valorTotalPrevistoImovel: number;
  custosAdicionais: number;
  prejuizoPerdasTotal: number;
  totalPrejuizo: number;
  excedenteValorPrevisto: number;
  custoTotalDaObra: number;
  custoTotalEfetivo: number;
  valorPorM2Acabado: number;
  maoDeObraContratoTotal: number;
  valorM2MoContrato: number;
  custoTotalPorM2: number;
  custoTotalEfetivoPorM2: number;
  prejuizoPorM2: number;
  valorPagoPorM2: number;
  valorLancadoPorM2: number;
  valorRestantePorM2: number;
  moPagaPorM2: number;
  matPrevistoPorM2: number;
  matPagoPorM2: number;
}

export function parseFlexibleDecimal(raw: string): number {
  const cleaned = raw.replace(/[^\d.,]/g, '').trim();
  if (!cleaned) return 0;
  const hasComma = cleaned.includes(',');
  const hasDot = cleaned.includes('.');
  let normalized = cleaned;
  if (hasComma && hasDot) {
    normalized = cleaned.replace(/\./g, '').replace(',', '.');
  } else if (hasComma) {
    normalized = cleaned.replace(',', '.');
  } else if (hasDot) {
    const parts = cleaned.split('.');
    if (parts.length > 2) {
      normalized = parts.join('');
    }
  }
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? Math.max(0, parsed) : 0;
}

export function computePropertyMetricsSummary(
  project: ObraProject,
  finSummary?: ProjectFinancialSummary
): PropertyMetricsSummary {
  const summary = finSummary ?? computeProjectFinancialSummary(project);
  const metragemImovel =
    project.areaTotalPrevista > 0
      ? roundTwo(project.areaTotalPrevista)
      : roundTwo(
          (project.etapas || [])
            .filter((e) => e.unidade === 'm²')
            .reduce((acc, e) => acc + Math.max(0, e.metragemPrevista || 0), 0)
        );
  const valorTotalPrevistoImovel = summary.custoTotalPrevisto;
  const custosAdicionais = summary.custosAdicionais;
  const prejuizoPerdasTotal = summary.prejuizoPerdasTotal;
  const totalPrejuizo = summary.totalPrejuizo;
  const custoTotalDaObra = summary.custoTotalDaObra;
  const custoTotalEfetivo = summary.custoTotalEfetivo;
  const valorPorM2Acabado =
    metragemImovel > 0
      ? roundTwo(valorTotalPrevistoImovel / metragemImovel)
      : roundTwo(Math.max(0, project.valorPorM2Previsto || 0));
  const maoDeObraContratoTotal = summary.custoTotalMaoDeObra;
  const valorM2MoContrato =
    metragemImovel > 0
      ? roundTwo(maoDeObraContratoTotal / metragemImovel)
      : roundTwo(Math.max(0, project.valorM2MaoDeObraContrato || 0));

  return {
    metragemImovel,
    valorTotalPrevistoImovel,
    custosAdicionais,
    prejuizoPerdasTotal,
    totalPrejuizo,
    excedenteValorPrevisto: summary.excedenteValorPrevisto,
    custoTotalDaObra,
    custoTotalEfetivo,
    valorPorM2Acabado,
    maoDeObraContratoTotal,
    valorM2MoContrato,
    custoTotalPorM2:
      metragemImovel > 0 ? roundTwo(custoTotalDaObra / metragemImovel) : 0,
    custoTotalEfetivoPorM2:
      metragemImovel > 0 ? roundTwo(custoTotalEfetivo / metragemImovel) : 0,
    prejuizoPorM2:
      metragemImovel > 0 ? roundTwo(totalPrejuizo / metragemImovel) : 0,
    valorPagoPorM2: metragemImovel > 0 ? roundTwo(summary.totalPago / metragemImovel) : 0,
    valorLancadoPorM2:
      metragemImovel > 0 ? roundTwo(summary.totalLancado / metragemImovel) : 0,
    valorRestantePorM2:
      metragemImovel > 0 ? roundTwo(summary.valorRestanteObra / metragemImovel) : 0,
    moPagaPorM2:
      metragemImovel > 0 ? roundTwo(summary.maoDeObraPagaFin / metragemImovel) : 0,
    matPrevistoPorM2:
      metragemImovel > 0 ? roundTwo(summary.custoTotalMateriais / metragemImovel) : 0,
    matPagoPorM2:
      metragemImovel > 0 ? roundTwo(summary.materialPagoFin / metragemImovel) : 0,
  };
}

export interface LivePropertyMetricsPreview {
  area: number;
  total: number;
  prejuizoManual: number;
  prejuizoTotal: number;
  excedenteValorPrevisto: number;
  custoTotal: number;
  custoTotalEfetivo: number;
  restanteParaTermino: number;
  m2: number;
  moM2: number;
  moTotal: number;
  custoEfetivoMoGestor: number;
  lucroPrevistoMo: number;
  margemLucroMoPct: number;
  custoTotalPorM2: number;
  custoTotalEfetivoPorM2: number;
  valorPagoPorM2: number;
  valorLancadoPorM2: number;
  valorRestantePorM2: number;
  moPagaPorM2: number;
  matPrevistoPorM2: number;
  matPagoPorM2: number;
}

export function computeLivePropertyMetricsPreview(
  finSummary: ProjectFinancialSummary,
  propMetrics: PropertyMetricsSummary,
  custoEfetivoMoGestor: number,
  editingField: PropertyEditableField | null,
  draftValue: string
): LivePropertyMetricsPreview {
  const {
    metragemImovel,
    valorTotalPrevistoImovel,
    custosAdicionais,
    prejuizoPerdasTotal,
    totalPrejuizo,
    excedenteValorPrevisto,
    custoTotalDaObra,
    custoTotalEfetivo,
    valorPorM2Acabado,
    valorM2MoContrato,
    maoDeObraContratoTotal,
  } = propMetrics;

  const computeRestante = (
    basePrevisto: number,
    moTotalVal: number,
    prejuizoTotalVal: number
  ) =>
    roundTwo(
      basePrevisto -
        (moTotalVal +
          finSummary.custoTotalMateriais +
          prejuizoTotalVal +
          finSummary.orcamentosAprovadosTotal)
    );

  if (!editingField) {
    const lucroPrevistoMo = roundTwo(maoDeObraContratoTotal - custoEfetivoMoGestor);
    return {
      area: metragemImovel,
      total: valorTotalPrevistoImovel,
      prejuizoManual: custosAdicionais,
      prejuizoTotal: totalPrejuizo,
      excedenteValorPrevisto,
      custoTotal: custoTotalDaObra,
      custoTotalEfetivo,
      restanteParaTermino: finSummary.valorRestanteObra,
      m2: valorPorM2Acabado,
      moM2: valorM2MoContrato,
      moTotal: maoDeObraContratoTotal,
      custoEfetivoMoGestor,
      lucroPrevistoMo,
      margemLucroMoPct:
        maoDeObraContratoTotal > 0
          ? roundTwo((lucroPrevistoMo / maoDeObraContratoTotal) * 100)
          : 0,
      custoTotalPorM2: propMetrics.custoTotalPorM2,
      custoTotalEfetivoPorM2: propMetrics.custoTotalEfetivoPorM2,
      valorPagoPorM2: propMetrics.valorPagoPorM2,
      valorLancadoPorM2: propMetrics.valorLancadoPorM2,
      valorRestantePorM2: propMetrics.valorRestantePorM2,
      moPagaPorM2: propMetrics.moPagaPorM2,
      matPrevistoPorM2: propMetrics.matPrevistoPorM2,
      matPagoPorM2: propMetrics.matPagoPorM2,
    };
  }

  const parsed = roundTwo(parseFlexibleDecimal(draftValue));
  let nextArea = metragemImovel;
  let nextTotal = valorTotalPrevistoImovel;
  let nextPrejuizoManual = custosAdicionais;
  let nextM2 = valorPorM2Acabado;
  let nextMoM2 = valorM2MoContrato;
  let nextMoTotal = maoDeObraContratoTotal;

  if (editingField === 'prejuizo') {
    nextPrejuizoManual = parsed;
  } else if (editingField === 'area') {
    nextArea = parsed;
    nextTotal =
      valorTotalPrevistoImovel > 0
        ? valorTotalPrevistoImovel
        : nextArea > 0 && valorPorM2Acabado > 0
          ? roundTwo(nextArea * valorPorM2Acabado)
          : 0;
    nextM2 = nextArea > 0 ? roundTwo(nextTotal / nextArea) : valorPorM2Acabado;
    nextMoTotal =
      maoDeObraContratoTotal > 0
        ? maoDeObraContratoTotal
        : nextArea > 0 && valorM2MoContrato > 0
          ? roundTwo(nextArea * valorM2MoContrato)
          : 0;
    nextMoM2 = nextArea > 0 ? roundTwo(nextMoTotal / nextArea) : valorM2MoContrato;
  } else if (editingField === 'total') {
    nextTotal = parsed;
    nextM2 = nextArea > 0 ? roundTwo(nextTotal / nextArea) : valorPorM2Acabado;
  } else if (editingField === 'm2') {
    nextM2 = parsed;
    nextTotal = nextArea > 0 ? roundTwo(nextArea * nextM2) : valorTotalPrevistoImovel;
  } else {
    nextMoM2 = parsed;
    nextMoTotal = nextArea > 0 ? roundTwo(nextArea * nextMoM2) : maoDeObraContratoTotal;
  }

  const nextPrejuizoTotal = roundTwo(prejuizoPerdasTotal + nextPrejuizoManual);
  const nextCustoTotalEfetivo = roundTwo(
    nextMoTotal + finSummary.custoTotalMateriais + nextPrejuizoTotal
  );
  const nextExcedenteValorPrevisto = roundTwo(Math.max(0, nextCustoTotalEfetivo - nextTotal));
  const nextCustoTotal = roundTwo(nextTotal + nextExcedenteValorPrevisto);
  const nextValorRestanteObra = computeRestante(nextTotal, nextMoTotal, nextPrejuizoTotal);
  const lucroPrevistoMo = roundTwo(nextMoTotal - custoEfetivoMoGestor);

  return {
    area: nextArea,
    total: nextTotal,
    prejuizoManual: nextPrejuizoManual,
    prejuizoTotal: nextPrejuizoTotal,
    excedenteValorPrevisto: nextExcedenteValorPrevisto,
    custoTotal: nextCustoTotal,
    custoTotalEfetivo: nextCustoTotalEfetivo,
    restanteParaTermino: nextValorRestanteObra,
    m2: nextM2,
    moM2: nextMoM2,
    moTotal: nextMoTotal,
    custoEfetivoMoGestor,
    lucroPrevistoMo,
    margemLucroMoPct: nextMoTotal > 0 ? roundTwo((lucroPrevistoMo / nextMoTotal) * 100) : 0,
    custoTotalPorM2: nextArea > 0 ? roundTwo(nextCustoTotal / nextArea) : 0,
    custoTotalEfetivoPorM2: nextArea > 0 ? roundTwo(nextCustoTotalEfetivo / nextArea) : 0,
    valorPagoPorM2: nextArea > 0 ? roundTwo(finSummary.totalPago / nextArea) : 0,
    valorLancadoPorM2: nextArea > 0 ? roundTwo(finSummary.totalLancado / nextArea) : 0,
    valorRestantePorM2: nextArea > 0 ? roundTwo(nextValorRestanteObra / nextArea) : 0,
    moPagaPorM2: nextArea > 0 ? roundTwo(finSummary.maoDeObraPagaFin / nextArea) : 0,
    matPrevistoPorM2: nextArea > 0 ? roundTwo(finSummary.custoTotalMateriais / nextArea) : 0,
    matPagoPorM2: nextArea > 0 ? roundTwo(finSummary.materialPagoFin / nextArea) : 0,
  };
}

export function buildProjectPatchFromPropertyField(
  project: ObraProject,
  finSummary: ProjectFinancialSummary,
  field: PropertyEditableField,
  parsedValue: number
): Partial<ObraProject> {
  const propMetrics = computePropertyMetricsSummary(project, finSummary);
  const {
    metragemImovel,
    valorTotalPrevistoImovel,
    valorPorM2Acabado,
    maoDeObraContratoTotal,
    valorM2MoContrato,
  } = propMetrics;
  const parsed = roundTwo(Math.max(0, parsedValue));

  if (field === 'prejuizo') {
    return {
      custosAdicionais: parsed,
    };
  }

  if (field === 'area') {
    const nextArea = parsed;
    const patch: Partial<ObraProject> = { areaTotalPrevista: nextArea };

    if (valorTotalPrevistoImovel > 0) {
      patch.valorPorM2Previsto =
        nextArea > 0
          ? roundTwo(valorTotalPrevistoImovel / nextArea)
          : roundTwo(Math.max(0, project.valorPorM2Previsto || 0));
    } else if (valorPorM2Acabado > 0 && nextArea > 0) {
      patch.orcamentoTotalPrevisto = roundTwo(nextArea * valorPorM2Acabado);
      patch.valorPorM2Previsto = valorPorM2Acabado;
    }

    if (maoDeObraContratoTotal > 0) {
      patch.valorM2MaoDeObraContrato =
        nextArea > 0
          ? roundTwo(maoDeObraContratoTotal / nextArea)
          : roundTwo(Math.max(0, project.valorM2MaoDeObraContrato || 0));
    } else if (valorM2MoContrato > 0 && nextArea > 0) {
      const nextMoTotal = roundTwo(nextArea * valorM2MoContrato);
      const refTotal = patch.orcamentoTotalPrevisto ?? valorTotalPrevistoImovel;
      patch.custoEstimadoMaoDeObra = nextMoTotal;
      patch.percentualMaoDeObra = refTotal > 0 ? roundTwo((nextMoTotal / refTotal) * 100) : 0;
      patch.valorM2MaoDeObraContrato = valorM2MoContrato;
    }

    return patch;
  }

  if (field === 'total') {
    const nextTotal = parsed;
    const nextM2 =
      metragemImovel > 0
        ? roundTwo(nextTotal / metragemImovel)
        : roundTwo(Math.max(0, project.valorPorM2Previsto || 0));
    return {
      orcamentoTotalPrevisto: nextTotal,
      valorPorM2Previsto: nextM2,
      ...(maoDeObraContratoTotal > 0
        ? {
            percentualMaoDeObra:
              nextTotal > 0 ? roundTwo((maoDeObraContratoTotal / nextTotal) * 100) : 0,
          }
        : {}),
      ...(finSummary.custoTotalMateriais > 0
        ? {
            percentualMateriais:
              nextTotal > 0 ? roundTwo((finSummary.custoTotalMateriais / nextTotal) * 100) : 0,
          }
        : {}),
    };
  }

  if (field === 'm2') {
    const nextM2 = parsed;
    if (metragemImovel > 0) {
      const nextTotal = roundTwo(metragemImovel * nextM2);
      return {
        orcamentoTotalPrevisto: nextTotal,
        valorPorM2Previsto: nextM2,
        ...(maoDeObraContratoTotal > 0
          ? {
              percentualMaoDeObra:
                nextTotal > 0 ? roundTwo((maoDeObraContratoTotal / nextTotal) * 100) : 0,
            }
          : {}),
        ...(finSummary.custoTotalMateriais > 0
          ? {
              percentualMateriais:
                nextTotal > 0 ? roundTwo((finSummary.custoTotalMateriais / nextTotal) * 100) : 0,
            }
          : {}),
      };
    }
    return {
      valorPorM2Previsto: nextM2,
    };
  }

  const nextMoM2 = parsed;
  if (metragemImovel > 0) {
    const nextMoTotal = roundTwo(metragemImovel * nextMoM2);
    const explicitMoMap = project.viabilidadeConfig?.maoDeObraEtapaOrcada || {};
    const hasStageMo = project.etapas.some(
      (e) => (e.valorMaoDeObra || 0) > 0 || (explicitMoMap[e.id] || 0) > 0
    );
    const refPrevisto = valorTotalPrevistoImovel;
    const pct = refPrevisto > 0 ? roundTwo((nextMoTotal / refPrevisto) * 100) : 0;

    if (hasStageMo && project.etapas.length > 0) {
      const currentSum = finSummary.stageExecutionRows.reduce(
        (s, r) => s + r.maoDeObraOrcada,
        0
      );
      const updatedEtapas = project.etapas.map((etp, idx) => {
        const row = finSummary.stageExecutionRows[idx];
        const weight =
          currentSum > 0 && row
            ? row.maoDeObraOrcada / currentSum
            : 1 / project.etapas.length;
        const stageMo = roundTwo(nextMoTotal * weight);
        const stageMat = Math.max(0, etp.valorMaterial ?? 0);
        const stageOutros = Math.max(0, etp.valorOutrosCustos ?? 0);
        return {
          ...etp,
          valorMaoDeObra: stageMo,
          valorOrcado: roundTwo(stageMo + stageMat + stageOutros),
        };
      });
      return {
        custoEstimadoMaoDeObra: nextMoTotal,
        percentualMaoDeObra: pct,
        valorM2MaoDeObraContrato: nextMoM2,
        etapas: updatedEtapas,
      };
    }

    return {
      custoEstimadoMaoDeObra: nextMoTotal,
      percentualMaoDeObra: pct,
      valorM2MaoDeObraContrato: nextMoM2,
    };
  }

  return {
    valorM2MaoDeObraContrato: nextMoM2,
  };
}


