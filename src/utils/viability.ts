import { ObraProject, ViabilidadeConfig } from '../types';

export interface ProjectLaborSummary {
  orcamentoBase: number;
  custoTotalDaObra: number;
  sumEtapasOrcado: number;
  mesesObra: number;
  maoDeObraOrcadaBase: number;
  maoDeObraOrcadaTotal: number;
  maoDeObraPrevistaTotal: number;
  maoDeObraPagaFin: number;
  maoDeObraPagaTotal: number;
  maoDeObraRealizadaFin: number;
  maoDeObraEquipeRef: number;
  custoMaoDeObraConsiderado: number;
  custoTotalMaoDeObra: number;
  percentualSobreOrcamento: number;
  percentualSobreCustoTotalObra: number;
  desvioMaoDeObra: number;
  saldoAPagarPrevisto: number;
  lucroRealizadoAtual: number;
  totalGastoFinanceiro: number;
  usingEquipeFallback: boolean;
  pagoExcedeuPrevisto: boolean;
  hasExplicitPaga: boolean;
  hasExplicitPrevista: boolean;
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
  maoDeObraPrevista: number;
  hasExplicitMoPrevista: boolean;
  maoDeObraPaga: number;
  hasExplicitMoPaga: boolean;
  finMoPago: number;
  finMoLancado: number;
  maoDeObra: number; // Custo da Mão de Obra apontado (global/etapa ou referência da equipe)
  pagoExcedeuPrevisto: boolean;
  colabRef: number;
  moPctSobreCustoObraEtapa: number;
  moCustoPctSobreMoOrcada: number;
  lucroPrevisto: number; // Lucro = Mão de Obra Orçada - Custo da Mão de Obra
  margemPct: number;
  saldoRealizadoPaga: number; // maoDeObraOrcada - maoDeObraPaga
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
  moOrcadaMensal: number;
  moPrevistaMensal: number;
  moPagaMensal: number;
  moCustoMensal: number;
  lucroMensal: number;
  metaMensal: number;
  moOrcadaAcum: number;
  moPrevistaAcum: number;
  moPagaAcum: number;
  moCustoAcum: number;
  lucroAcum: number;
  metaAcum: number;
  realizadoPagoMes: number;
}

export interface ProjectViabilityAnalysis extends ProjectLaborSummary {
  moOrcadaPctSobreCustoObra: number;
  moCustoPctSobreMoOrcada: number;
  moPagaPctSobreMoOrcada: number;
  lucroPrevistoTotal: number;
  margemLucroTotalPct: number;
  lucroMensalPrevisto: number;
  targetTotalValor: number;
  targetTotalPct: number;
  targetMensalValor: number;
  maoDeObraOrcadaIdeal: number;
  diferencaPrecificacao: number;
  reajusteNecessarioPct: number;
  tetoMaoDeObra: number;
  tetoMaoDeObraPct: number;
  folgaMaoDeObra: number;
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
  outrosCustosEtapaPrevisto: {},
  margemMinimaViavelPct: 15,
};

export function roundTwo(v: number): number {
  return Math.round(v * 100) / 100;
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
  const sumEtapasOrcado = etapas.reduce((acc, e) => acc + Math.max(0, e.valorOrcado || 0), 0);
  const custoTotalDaObra =
    project.orcamentoTotalPrevisto > 0 ? project.orcamentoTotalPrevisto : sumEtapasOrcado;

  const months = buildMonthRange(project.dataInicio, project.dataPrevisaoFim);
  const mesesObra = Math.max(1, months.length);

  // Financial entries grouped strictly for Mão de Obra (paid vs committed)
  const finMoLancadoByStage = new Map<string, number>();
  const finMoPagoByStage = new Map<string, number>();
  let unallocatedFinMoLancado = 0;
  let unallocatedFinMoPago = 0;
  let totalGastoFinanceiro = 0;

  const stageIds = new Set(etapas.map((e) => e.id));

  (project.financeiro || []).forEach((f) => {
    if (f.tipo === 'aporte') return;
    const val = Math.max(0, f.valor || 0);
    totalGastoFinanceiro += val;
    if (f.categoria !== 'Mão de Obra') return;

    const hasStage = Boolean(f.etapaId && stageIds.has(f.etapaId));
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
  });

  const maoDeObraRealizadaFin = roundTwo(
    Array.from(finMoLancadoByStage.values()).reduce((a, b) => a + b, 0) + unallocatedFinMoLancado
  );
  const maoDeObraPagaFin = roundTwo(
    Array.from(finMoPagoByStage.values()).reduce((a, b) => a + b, 0) + unallocatedFinMoPago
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

  // 1. Mão de Obra Orçada Base
  const maoDeObraOrcadaBase =
    typeof cfg.maoDeObraTotalOrcada === 'number'
      ? roundTwo(Math.max(0, cfg.maoDeObraTotalOrcada))
      : typeof project.custoEstimadoMaoDeObra === 'number' && project.custoEstimadoMaoDeObra > 0
        ? roundTwo(project.custoEstimadoMaoDeObra)
        : typeof project.percentualMaoDeObra === 'number' &&
            project.percentualMaoDeObra > 0 &&
            custoTotalDaObra > 0
          ? roundTwo((custoTotalDaObra * project.percentualMaoDeObra) / 100)
          : 0;

  const explicitStageOrcadaMap = cfg.maoDeObraEtapaOrcada || {};
  const explicitStagePagaMap = cfg.maoDeObraEtapaPaga || {};

  const hasAnyExplicitStageOrcada = etapas.some(
    (e) => typeof explicitStageOrcadaMap[e.id] === 'number'
  );
  const hasAnyExplicitStagePrevista = etapas.some(
    (e) => typeof cfg.maoDeObraEtapaPrevista[e.id] === 'number'
  );
  const hasAnyExplicitStagePaga = etapas.some(
    (e) => typeof explicitStagePagaMap[e.id] === 'number'
  );

  const hasGlobalPrevista = typeof cfg.maoDeObraTotalPrevista === 'number';
  const hasGlobalPaga = typeof cfg.maoDeObraTotalPaga === 'number';

  const usingEquipeFallback =
    !hasGlobalPrevista && !hasAnyExplicitStagePrevista && maoDeObraEquipeRef > 0;

  const unallocatedEquipeRef = Math.max(
    0,
    maoDeObraEquipeRef - Array.from(colabByStage.values()).reduce((a, b) => a + b, 0)
  );

  const minViablePct = Math.max(0, cfg.margemMinimaViavelPct ?? 15);

  // Precompute share weights for proportional distribution
  const stageWeights = etapas.map((etp) => {
    const orcEtapa = Math.max(0, etp.valorOrcado || 0);
    if (sumEtapasOrcado > 0) return orcEtapa / sumEtapasOrcado;
    return etapas.length > 0 ? 1 / etapas.length : 0;
  });

  const sumFinMoPagoAllocated = Array.from(finMoPagoByStage.values()).reduce((a, b) => a + b, 0);

  const stageRows: ViabilityStageRow[] = etapas.map((etp, idx) => {
    const orcEtapa = Math.max(0, etp.valorOrcado || 0);
    const shareOfBudget = stageWeights[idx] ?? 0;

    const finMoPago = roundTwo(finMoPagoByStage.get(etp.id) ?? 0);
    const finMoLancado = roundTwo(finMoLancadoByStage.get(etp.id) ?? 0);
    const colabRef = roundTwo(colabByStage.get(etp.id) ?? 0);

    // 1) Mão de Obra Orçada da Etapa
    const hasExplicitMoOrcada = typeof explicitStageOrcadaMap[etp.id] === 'number';
    const maoDeObraOrcada = hasExplicitMoOrcada
      ? roundTwo(Math.max(0, explicitStageOrcadaMap[etp.id]))
      : maoDeObraOrcadaBase > 0
        ? roundTwo(maoDeObraOrcadaBase * shareOfBudget)
        : 0;

    // 2) Custo da Mão de Obra da Etapa
    const hasExplicitMoPrevista = typeof cfg.maoDeObraEtapaPrevista[etp.id] === 'number';
    const maoDeObraPrevista = hasExplicitMoPrevista
      ? roundTwo(Math.max(0, cfg.maoDeObraEtapaPrevista[etp.id]))
      : hasGlobalPrevista
        ? roundTwo(Math.max(0, cfg.maoDeObraTotalPrevista || 0) * shareOfBudget)
        : maoDeObraEquipeRef > 0
          ? roundTwo(colabRef + unallocatedEquipeRef * shareOfBudget)
          : 0;

    // 3) Mão de Obra Paga da Etapa
    const hasExplicitMoPaga = typeof explicitStagePagaMap[etp.id] === 'number';
    const paidShare =
      sumFinMoPagoAllocated > 0 && finMoPago > 0
        ? finMoPago / sumFinMoPagoAllocated
        : shareOfBudget;
    const maoDeObraPaga = hasExplicitMoPaga
      ? roundTwo(Math.max(0, explicitStagePagaMap[etp.id]))
      : hasGlobalPaga
        ? roundTwo(Math.max(0, cfg.maoDeObraTotalPaga || 0) * paidShare)
        : finMoPago;

    // Custo da Mão de Obra considerado na etapa e cálculo direto: Lucro = MO Orçada - Custo da MO
    const maoDeObra = roundTwo(maoDeObraPrevista);
    const pagoExcedeuPrevisto = maoDeObraPaga > maoDeObra + 0.01 && maoDeObra > 0;

    // Lucro = Mão de Obra Orçada - Custo da Mão de Obra
    const lucroPrevisto = roundTwo(maoDeObraOrcada - maoDeObra);
    const margemPct = maoDeObraOrcada > 0 ? roundTwo((lucroPrevisto / maoDeObraOrcada) * 100) : 0;
    const saldoRealizadoPaga = roundTwo(maoDeObraOrcada - maoDeObraPaga);
    const moPctSobreCustoObraEtapa =
      orcEtapa > 0 ? roundTwo((maoDeObra / orcEtapa) * 100) : 0;
    const moCustoPctSobreMoOrcada =
      maoDeObraOrcada > 0 ? roundTwo((maoDeObra / maoDeObraOrcada) * 100) : 0;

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
    const folgaMoEtapa = roundTwo(tetoMoEtapa - maoDeObra);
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
      pctOrcTotal: custoTotalDaObra > 0 ? roundTwo((orcEtapa / custoTotalDaObra) * 100) : 0,
      maoDeObraOrcada,
      hasExplicitMoOrcada,
      maoDeObraPrevista,
      hasExplicitMoPrevista,
      maoDeObraPaga,
      hasExplicitMoPaga,
      finMoPago,
      finMoLancado,
      maoDeObra,
      pagoExcedeuPrevisto,
      colabRef,
      moPctSobreCustoObraEtapa,
      moCustoPctSobreMoOrcada,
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

  // Aggregate Labor Totals
  const sumStageMoOrcada = roundTwo(stageRows.reduce((a, r) => a + r.maoDeObraOrcada, 0));
  const sumStageMoPrevista = roundTwo(stageRows.reduce((a, r) => a + r.maoDeObraPrevista, 0));
  const sumStageMoPaga = roundTwo(stageRows.reduce((a, r) => a + r.maoDeObraPaga, 0));
  const sumStageMoConsiderado = roundTwo(stageRows.reduce((a, r) => a + r.maoDeObra, 0));

  const maoDeObraOrcadaTotal =
    stageRows.length > 0
      ? hasAnyExplicitStageOrcada
        ? sumStageMoOrcada
        : maoDeObraOrcadaBase
      : maoDeObraOrcadaBase;

  const maoDeObraPrevistaTotal =
    stageRows.length > 0
      ? hasAnyExplicitStagePrevista
        ? sumStageMoPrevista
        : hasGlobalPrevista
          ? roundTwo(Math.max(0, cfg.maoDeObraTotalPrevista || 0))
          : maoDeObraEquipeRef
      : hasGlobalPrevista
        ? roundTwo(Math.max(0, cfg.maoDeObraTotalPrevista || 0))
        : maoDeObraEquipeRef;

  const hasExplicitPaga = hasAnyExplicitStagePaga || hasGlobalPaga;
  const hasExplicitPrevista = hasAnyExplicitStagePrevista || hasGlobalPrevista;

  const maoDeObraPagaTotal =
    stageRows.length > 0
      ? hasAnyExplicitStagePaga
        ? roundTwo(sumStageMoPaga + unallocatedFinMoPago)
        : hasGlobalPaga
          ? roundTwo(Math.max(0, cfg.maoDeObraTotalPaga || 0))
          : maoDeObraPagaFin
      : hasGlobalPaga
        ? roundTwo(Math.max(0, cfg.maoDeObraTotalPaga || 0))
        : maoDeObraPagaFin;

  const custoMaoDeObraConsiderado = roundTwo(maoDeObraPrevistaTotal);

  // Canonical summary figure displayed alongside "Custo Total da Obra" across the app
  const custoTotalMaoDeObra =
    custoMaoDeObraConsiderado > 0 ? custoMaoDeObraConsiderado : maoDeObraOrcadaTotal;

  const pagoExcedeuPrevisto =
    maoDeObraPagaTotal > custoMaoDeObraConsiderado + 0.01 && custoMaoDeObraConsiderado > 0;
  const desvioMaoDeObra = roundTwo(maoDeObraPagaTotal - custoMaoDeObraConsiderado);
  const saldoAPagarPrevisto = roundTwo(custoMaoDeObraConsiderado - maoDeObraPagaTotal);
  const lucroRealizadoAtual = roundTwo(maoDeObraOrcadaTotal - maoDeObraPagaTotal);

  // Lucro = Mão de Obra Orçada - Custo da Mão de Obra
  const lucroPrevistoTotal = roundTwo(maoDeObraOrcadaTotal - custoMaoDeObraConsiderado);
  const margemLucroTotalPct =
    maoDeObraOrcadaTotal > 0
      ? roundTwo((lucroPrevistoTotal / maoDeObraOrcadaTotal) * 100)
      : 0;
  const lucroMensalPrevisto = roundTwo(lucroPrevistoTotal / mesesObra);

  const percentualSobreCustoTotalObra =
    custoTotalDaObra > 0 ? roundTwo((custoTotalMaoDeObra / custoTotalDaObra) * 100) : 0;
  const moOrcadaPctSobreCustoObra =
    custoTotalDaObra > 0 ? roundTwo((maoDeObraOrcadaTotal / custoTotalDaObra) * 100) : 0;
  const moCustoPctSobreMoOrcada =
    maoDeObraOrcadaTotal > 0
      ? roundTwo((custoMaoDeObraConsiderado / maoDeObraOrcadaTotal) * 100)
      : 0;
  const moPagaPctSobreMoOrcada =
    maoDeObraOrcadaTotal > 0
      ? roundTwo((maoDeObraPagaTotal / maoDeObraOrcadaTotal) * 100)
      : 0;

  // Target Profit Resolution across escopoAtivo ('total' | 'mensal' | 'etapa')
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
    const monthlyLaborBudget = maoDeObraOrcadaTotal / mesesObra;
    if (cfg.metaModo === 'valor') {
      targetMensalValor = Math.max(0, cfg.lucroMensalMetaValor || 0);
      targetTotalValor = roundTwo(targetMensalValor * mesesObra);
      targetTotalPct =
        monthlyLaborBudget > 0 ? roundTwo((targetMensalValor / monthlyLaborBudget) * 100) : 0;
    } else {
      targetTotalPct = Math.max(0, cfg.lucroMensalMetaPct || 0);
      targetMensalValor = roundTwo((monthlyLaborBudget * targetTotalPct) / 100);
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

  // Pricing & Labor Viability Diagnostics (purely around Mão de Obra)
  const safePct = clampPct(targetTotalPct);
  const maoDeObraOrcadaIdeal =
    cfg.metaModo === 'percentual' && safePct > 0 && safePct < 99.9
      ? roundTwo(custoMaoDeObraConsiderado / (1 - safePct / 100))
      : roundTwo(custoMaoDeObraConsiderado + targetTotalValor);

  const diferencaPrecificacao = roundTwo(maoDeObraOrcadaTotal - maoDeObraOrcadaIdeal);
  const reajusteNecessarioPct =
    maoDeObraOrcadaTotal > 0 && diferencaPrecificacao < 0
      ? roundTwo((Math.abs(diferencaPrecificacao) / maoDeObraOrcadaTotal) * 100)
      : 0;

  const tetoMaoDeObraRaw = roundTwo(maoDeObraOrcadaTotal - targetTotalValor);
  const tetoMaoDeObra = Math.max(0, tetoMaoDeObraRaw);
  const tetoMaoDeObraPct =
    maoDeObraOrcadaTotal > 0 ? roundTwo((tetoMaoDeObra / maoDeObraOrcadaTotal) * 100) : 0;
  const folgaMaoDeObra = roundTwo(tetoMaoDeObraRaw - custoMaoDeObraConsiderado);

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
      : folgaMaoDeObra >= 0
        ? folgaMaoDeObra <= maoDeObraOrcadaTotal * 0.03
          ? 'limite'
          : 'viavel'
        : 'inviavel';

  // Monthly XY Series purely for Mão de Obra (Orçada, Prevista, Paga, Lucro, Meta)
  const monthBuckets = months.map((ym) => ({
    ym,
    label: formatMonthShort(ym),
    moOrcadaMensal: 0,
    moPrevistaMensal: 0,
    moPagaMensal: 0,
    moCustoMensal: 0,
    lucroMensal: 0,
    metaMensal: roundTwo(targetTotalValor / mesesObra),
    moOrcadaAcum: 0,
    moPrevistaAcum: 0,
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
        monthBuckets[idx].moOrcadaMensal += st.maoDeObraOrcada * weight;
        monthBuckets[idx].moPrevistaMensal += st.maoDeObraPrevista * weight;
        monthBuckets[idx].moPagaMensal += st.maoDeObraPaga * weight;
        monthBuckets[idx].moCustoMensal += st.maoDeObra * weight;
      });
    });

    const extraOrcada = Math.max(0, maoDeObraOrcadaTotal - sumStageMoOrcada);
    const extraPrevista = Math.max(0, maoDeObraPrevistaTotal - sumStageMoPrevista);
    const extraPaga = Math.max(0, maoDeObraPagaTotal - sumStageMoPaga);
    const extraCusto = Math.max(0, custoMaoDeObraConsiderado - sumStageMoConsiderado);

    if (extraOrcada > 0 || extraPrevista > 0 || extraPaga > 0 || extraCusto > 0) {
      const w = 1 / mesesObra;
      monthBuckets.forEach((b) => {
        b.moOrcadaMensal += extraOrcada * w;
        b.moPrevistaMensal += extraPrevista * w;
        b.moPagaMensal += extraPaga * w;
        b.moCustoMensal += extraCusto * w;
      });
    }
  } else {
    const w = 1 / mesesObra;
    monthBuckets.forEach((b) => {
      b.moOrcadaMensal = maoDeObraOrcadaTotal * w;
      b.moPrevistaMensal = maoDeObraPrevistaTotal * w;
      b.moPagaMensal = maoDeObraPagaTotal * w;
      b.moCustoMensal = custoMaoDeObraConsiderado * w;
    });
  }

  let accOrcada = 0;
  let accPrevista = 0;
  let accPaga = 0;
  let accCusto = 0;
  let accMeta = 0;
  monthBuckets.forEach((b) => {
    b.moOrcadaMensal = roundTwo(b.moOrcadaMensal);
    b.moPrevistaMensal = roundTwo(b.moPrevistaMensal);
    b.moPagaMensal = roundTwo(b.moPagaMensal);
    b.moCustoMensal = roundTwo(b.moCustoMensal);
    b.lucroMensal = roundTwo(b.moOrcadaMensal - b.moCustoMensal);

    accOrcada += b.moOrcadaMensal;
    accPrevista += b.moPrevistaMensal;
    accPaga += b.moPagaMensal;
    accCusto += b.moCustoMensal;
    accMeta += b.metaMensal;

    b.moOrcadaAcum = roundTwo(accOrcada);
    b.moPrevistaAcum = roundTwo(accPrevista);
    b.moPagaAcum = roundTwo(accPaga);
    b.moCustoAcum = roundTwo(accCusto);
    b.lucroAcum = roundTwo(accOrcada - accCusto);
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
    custoTotalDaObra,
    sumEtapasOrcado,
    mesesObra,
    maoDeObraOrcadaBase,
    maoDeObraOrcadaTotal,
    maoDeObraPrevistaTotal,
    maoDeObraPagaFin,
    maoDeObraPagaTotal,
    maoDeObraRealizadaFin,
    maoDeObraEquipeRef,
    custoMaoDeObraConsiderado,
    custoTotalMaoDeObra,
    percentualSobreOrcamento: percentualSobreCustoTotalObra,
    percentualSobreCustoTotalObra,
    desvioMaoDeObra,
    saldoAPagarPrevisto,
    lucroRealizadoAtual,
    totalGastoFinanceiro: roundTwo(totalGastoFinanceiro),
    usingEquipeFallback,
    pagoExcedeuPrevisto,
    hasExplicitPaga,
    hasExplicitPrevista,
    moOrcadaPctSobreCustoObra,
    moCustoPctSobreMoOrcada,
    moPagaPctSobreMoOrcada,
    lucroPrevistoTotal,
    margemLucroTotalPct,
    lucroMensalPrevisto,
    targetTotalValor,
    targetTotalPct,
    targetMensalValor,
    maoDeObraOrcadaIdeal,
    diferencaPrecificacao,
    reajusteNecessarioPct,
    tetoMaoDeObra,
    tetoMaoDeObraPct,
    folgaMaoDeObra,
    pricingStatus,
    laborStatus,
    minViablePct,
    stageRows,
    monthlySeries,
  };
}

export function computeProjectLaborSummary(project: ObraProject): ProjectLaborSummary {
  const analysis = computeProjectViability(project);
  return {
    orcamentoBase: analysis.orcamentoBase,
    custoTotalDaObra: analysis.custoTotalDaObra,
    sumEtapasOrcado: analysis.sumEtapasOrcado,
    mesesObra: analysis.mesesObra,
    maoDeObraOrcadaBase: analysis.maoDeObraOrcadaBase,
    maoDeObraOrcadaTotal: analysis.maoDeObraOrcadaTotal,
    maoDeObraPrevistaTotal: analysis.maoDeObraPrevistaTotal,
    maoDeObraPagaFin: analysis.maoDeObraPagaFin,
    maoDeObraPagaTotal: analysis.maoDeObraPagaTotal,
    maoDeObraRealizadaFin: analysis.maoDeObraRealizadaFin,
    maoDeObraEquipeRef: analysis.maoDeObraEquipeRef,
    custoMaoDeObraConsiderado: analysis.custoMaoDeObraConsiderado,
    custoTotalMaoDeObra: analysis.custoTotalMaoDeObra,
    percentualSobreOrcamento: analysis.percentualSobreOrcamento,
    percentualSobreCustoTotalObra: analysis.percentualSobreCustoTotalObra,
    desvioMaoDeObra: analysis.desvioMaoDeObra,
    saldoAPagarPrevisto: analysis.saldoAPagarPrevisto,
    lucroRealizadoAtual: analysis.lucroRealizadoAtual,
    totalGastoFinanceiro: analysis.totalGastoFinanceiro,
    usingEquipeFallback: analysis.usingEquipeFallback,
    pagoExcedeuPrevisto: analysis.pagoExcedeuPrevisto,
    hasExplicitPaga: analysis.hasExplicitPaga,
    hasExplicitPrevista: analysis.hasExplicitPrevista,
  };
}
