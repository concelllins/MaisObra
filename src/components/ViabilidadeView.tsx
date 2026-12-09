import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Calculator,
  CheckCircle2,
  DollarSign,
  HardHat,
  Layers,
  Pencil,
  Percent,
  RotateCcw,
  Save,
  SlidersHorizontal,
  TrendingDown,
  TrendingUp,
  X,
} from 'lucide-react';
import { Etapa, ObraProject, TabId, ViabilidadeConfig } from '../types';
import { formatCurrency, formatNumber } from '../utils/format';
import {
  clampPct,
  computeProjectViability,
  DEFAULT_VIABILIDADE_CONFIG,
  normalizeViabilidadeConfig,
  roundTwo,
} from '../utils/viability';
import { NavSignal } from '../utils/navTopics';

interface ViabilidadeViewProps {
  project: ObraProject;
  canEdit: boolean;
  navSignal?: NavSignal | null;
  onUpdateViabilidade: (patch: Partial<ViabilidadeConfig>) => void;
  onUpdateProjectDetails: (patch: Partial<ObraProject>) => void;
  onUpdateEtapa?: (etapaId: string, patch: Partial<Etapa>) => void;
  onEditProject: () => void;
  onNavigate: (tab: TabId) => void;
}

type ChartMode = 'etapas_xy' | 'mensal_xy' | 'dispersao_xy';

export const ViabilidadeView: React.FC<ViabilidadeViewProps> = ({
  project,
  canEdit,
  navSignal,
  onUpdateViabilidade,
  onUpdateProjectDetails,
  onUpdateEtapa,
  onEditProject,
  onNavigate,
}) => {
  const cfg: ViabilidadeConfig = useMemo(
    () => normalizeViabilidadeConfig(project.viabilidadeConfig),
    [project.viabilidadeConfig]
  );

  const [chartMode, setChartMode] = useState<ChartMode>('etapas_xy');
  const [hoveredStageIdx, setHoveredStageIdx] = useState<number | null>(null);
  const [hoveredMonthIdx, setHoveredMonthIdx] = useState<number | null>(null);
  const [selectedStageId, setSelectedStageId] = useState<string>('');
  const [editingRowId, setEditingRowId] = useState<string | null>(null);

  React.useEffect(() => {
    if (!navSignal) return;
    if (navSignal.type === 'chart') {
      if (
        navSignal.value === 'etapas_xy' ||
        navSignal.value === 'mensal_xy' ||
        navSignal.value === 'dispersao_xy'
      ) {
        setChartMode(navSignal.value);
      }
    } else if (navSignal.type === 'stage') {
      setSelectedStageId(navSignal.value);
    }
  }, [navSignal?.seq]);
  const [rowMoOrcadaInput, setRowMoOrcadaInput] = useState('');
  const [rowMatOrcadoInput, setRowMatOrcadoInput] = useState('');
  const [rowMoPrevistaInput, setRowMoPrevistaInput] = useState('');
  const [rowMatEfetivoInput, setRowMatEfetivoInput] = useState('');
  const [rowMetaInput, setRowMetaInput] = useState('');

  const analysis = useMemo(() => computeProjectViability(project), [project]);

  const activeStageForProjection =
    analysis.stageRows.find((s) => s.id === selectedStageId) ?? analysis.stageRows[0] ?? null;

  // Helpers to distribute global Client MO / Material proportionally when stages already have explicit breakdown
  const applyGlobalClientMo = (val: number) => {
    const cleanVal = roundTwo(Math.max(0, val));
    const hasStageMo = project.etapas.some((e) => (e.valorMaoDeObra || 0) > 0);
    const refPrevisto =
      analysis.custoTotalPrevisto > 0 ? analysis.custoTotalPrevisto : cleanVal;
    const pct = refPrevisto > 0 ? roundTwo((cleanVal / refPrevisto) * 100) : 0;

    if (hasStageMo && project.etapas.length > 0) {
      const currentSum = analysis.stageRows.reduce((s, r) => s + r.maoDeObraOrcada, 0);
      const updatedEtapas = project.etapas.map((etp, idx) => {
        const row = analysis.stageRows[idx];
        const weight =
          currentSum > 0 && row
            ? row.maoDeObraOrcada / currentSum
            : 1 / project.etapas.length;
        const stageMo = roundTwo(cleanVal * weight);
        const stageMat = Math.max(0, etp.valorMaterial ?? 0);
        const stageOutros = Math.max(0, etp.valorOutrosCustos ?? 0);
        return {
          ...etp,
          valorMaoDeObra: stageMo,
          valorOrcado: roundTwo(stageMo + stageMat + stageOutros),
        };
      });
      onUpdateProjectDetails({
        custoEstimadoMaoDeObra: cleanVal,
        percentualMaoDeObra: pct,
        ...(project.areaTotalPrevista > 0
          ? { valorM2MaoDeObraContrato: roundTwo(cleanVal / project.areaTotalPrevista) }
          : {}),
        ...(analysis.custoTotalPrevisto <= 0 && refPrevisto > 0
          ? { orcamentoTotalPrevisto: refPrevisto }
          : {}),
        etapas: updatedEtapas,
      });
    } else {
      onUpdateProjectDetails({
        custoEstimadoMaoDeObra: cleanVal,
        percentualMaoDeObra: pct,
        ...(project.areaTotalPrevista > 0
          ? { valorM2MaoDeObraContrato: roundTwo(cleanVal / project.areaTotalPrevista) }
          : {}),
        ...(analysis.custoTotalPrevisto <= 0 && refPrevisto > 0
          ? { orcamentoTotalPrevisto: refPrevisto }
          : {}),
      });
    }

    onUpdateViabilidade({
      maoDeObraTotalOrcada: cleanVal,
      maoDeObraEtapaOrcada: {},
    });
  };

  const applyGlobalClientMaterial = (val: number) => {
    const cleanVal = roundTwo(Math.max(0, val));
    const hasStageMat = project.etapas.some((e) => (e.valorMaterial || 0) > 0);
    const refPrevisto =
      analysis.custoTotalPrevisto > 0 ? analysis.custoTotalPrevisto : cleanVal;
    const pct = refPrevisto > 0 ? roundTwo((cleanVal / refPrevisto) * 100) : 0;

    if (hasStageMat && project.etapas.length > 0) {
      const currentSum = analysis.stageRows.reduce((s, r) => s + r.materialOrcado, 0);
      const updatedEtapas = project.etapas.map((etp, idx) => {
        const row = analysis.stageRows[idx];
        const weight =
          currentSum > 0 && row
            ? row.materialOrcado / currentSum
            : 1 / project.etapas.length;
        const stageMat = roundTwo(cleanVal * weight);
        const stageMo = Math.max(0, etp.valorMaoDeObra ?? 0);
        const stageOutros = Math.max(0, etp.valorOutrosCustos ?? 0);
        return {
          ...etp,
          valorMaterial: stageMat,
          valorOrcado: roundTwo(stageMo + stageMat + stageOutros),
        };
      });
      onUpdateProjectDetails({
        custoEstimadoMateriais: cleanVal,
        percentualMateriais: pct,
        ...(analysis.custoTotalPrevisto <= 0 && refPrevisto > 0
          ? { orcamentoTotalPrevisto: refPrevisto }
          : {}),
        etapas: updatedEtapas,
      });
    } else {
      onUpdateProjectDetails({
        custoEstimadoMateriais: cleanVal,
        percentualMateriais: pct,
        ...(analysis.custoTotalPrevisto <= 0 && refPrevisto > 0
          ? { orcamentoTotalPrevisto: refPrevisto }
          : {}),
      });
    }
  };

  const handleGlobalMoOrcadaChange = (raw: string) => {
    applyGlobalClientMo(Number(raw.replace(',', '.')) || 0);
  };

  const handleGlobalMoOrcadaPctChange = (raw: string) => {
    const pct = roundTwo(Math.max(0, Math.min(100, Number(raw.replace(',', '.')) || 0)));
    const val =
      analysis.custoTotalDaObra > 0 ? roundTwo((analysis.custoTotalDaObra * pct) / 100) : 0;
    applyGlobalClientMo(val);
  };

  const handleGlobalMatOrcadoChange = (raw: string) => {
    applyGlobalClientMaterial(Number(raw.replace(',', '.')) || 0);
  };

  const handleGlobalMatOrcadoPctChange = (raw: string) => {
    const pct = roundTwo(Math.max(0, Math.min(100, Number(raw.replace(',', '.')) || 0)));
    const val =
      analysis.custoTotalDaObra > 0 ? roundTwo((analysis.custoTotalDaObra * pct) / 100) : 0;
    applyGlobalClientMaterial(val);
  };

  // Exclusive Viabilidade Effective Manager Cost Handlers (Custo Efetivo de MO & Custo Efetivo de Material)
  const handleGlobalMoEfetivoChange = (raw: string) => {
    const val = roundTwo(Math.max(0, Number(raw.replace(',', '.')) || 0));
    onUpdateViabilidade({
      maoDeObraTotalPrevista: val,
      maoDeObraEtapaPrevista: {},
    });
  };

  const handleApplyTeamToEfetivoMo = () => {
    onUpdateViabilidade({
      maoDeObraTotalPrevista: roundTwo(analysis.maoDeObraEquipeRef),
      maoDeObraEtapaPrevista: {},
    });
  };

  const handleApplyFinToEfetivoMo = () => {
    onUpdateViabilidade({
      maoDeObraTotalPrevista: roundTwo(analysis.maoDeObraRealizadaFin),
      maoDeObraEtapaPrevista: {},
    });
  };

  const handleGlobalMatEfetivoChange = (raw: string) => {
    const val = roundTwo(Math.max(0, Number(raw.replace(',', '.')) || 0));
    onUpdateViabilidade({
      materialTotalEfetivo: val,
      materialEtapaEfetivo: {},
    });
  };

  const handleApplyFinToEfetivoMat = () => {
    onUpdateViabilidade({
      materialTotalEfetivo: roundTwo(analysis.materialRealizadoFin),
      materialEtapaEfetivo: {},
    });
  };

  const handleApplyComprasToEfetivoMat = () => {
    onUpdateViabilidade({
      materialTotalEfetivo: roundTwo(analysis.comprasMaterialTotal),
      materialEtapaEfetivo: {},
    });
  };

  // Projection Target Handlers (relative to Pago pelo Cliente: MO Orçada + Material Orçado)
  const clientBase = analysis.totalClienteMoMaterial;

  const handleTotalTargetValorChange = (raw: string) => {
    const val = Math.max(0, Number(raw.replace(',', '.')) || 0);
    const pct =
      clientBase > 0 ? roundTwo((val / clientBase) * 100) : cfg.lucroTotalMetaPct;
    const mensalVal = roundTwo(val / analysis.mesesObra);
    onUpdateViabilidade({
      lucroTotalMetaValor: roundTwo(val),
      lucroTotalMetaPct: pct,
      lucroMensalMetaValor: mensalVal,
      lucroMensalMetaPct: pct,
    });
  };

  const handleTotalTargetPctChange = (raw: string) => {
    const pct = clampPct(Number(raw.replace(',', '.')) || 0);
    const val = clientBase > 0 ? roundTwo((clientBase * pct) / 100) : cfg.lucroTotalMetaValor;
    const mensalVal = roundTwo(val / analysis.mesesObra);
    onUpdateViabilidade({
      lucroTotalMetaPct: roundTwo(pct),
      lucroTotalMetaValor: val,
      lucroMensalMetaPct: roundTwo(pct),
      lucroMensalMetaValor: mensalVal,
    });
  };

  const handleMensalTargetValorChange = (raw: string) => {
    const mensalVal = Math.max(0, Number(raw.replace(',', '.')) || 0);
    const totalVal = roundTwo(mensalVal * analysis.mesesObra);
    const pct =
      clientBase > 0 ? roundTwo((totalVal / clientBase) * 100) : cfg.lucroMensalMetaPct;
    onUpdateViabilidade({
      lucroMensalMetaValor: roundTwo(mensalVal),
      lucroMensalMetaPct: pct,
      lucroTotalMetaValor: totalVal,
      lucroTotalMetaPct: pct,
    });
  };

  const handleMensalTargetPctChange = (raw: string) => {
    const pct = clampPct(Number(raw.replace(',', '.')) || 0);
    const monthlyClientBase = clientBase / analysis.mesesObra;
    const mensalVal = clientBase > 0 ? roundTwo((monthlyClientBase * pct) / 100) : 0;
    const totalVal = roundTwo(mensalVal * analysis.mesesObra);
    onUpdateViabilidade({
      lucroMensalMetaPct: roundTwo(pct),
      lucroMensalMetaValor: mensalVal,
      lucroTotalMetaPct: roundTwo(pct),
      lucroTotalMetaValor: totalVal,
    });
  };

  const handleStageTargetChange = (
    stageId: string,
    clienteStageTotal: number,
    raw: string,
    mode: 'valor' | 'percentual'
  ) => {
    const num = Math.max(0, Number(raw.replace(',', '.')) || 0);
    const nextVals = { ...cfg.lucroEtapaMetaValor };
    const nextPcts = { ...cfg.lucroEtapaMetaPct };

    if (mode === 'valor') {
      nextVals[stageId] = roundTwo(num);
      nextPcts[stageId] = clienteStageTotal > 0 ? roundTwo((num / clienteStageTotal) * 100) : 0;
    } else {
      const pct = clampPct(num);
      nextPcts[stageId] = roundTwo(pct);
      nextVals[stageId] = clienteStageTotal > 0 ? roundTwo((clienteStageTotal * pct) / 100) : 0;
    }

    onUpdateViabilidade({
      lucroEtapaMetaValor: nextVals,
      lucroEtapaMetaPct: nextPcts,
    });
  };

  const handleApplyGlobalPctToAllStages = () => {
    const pct = clampPct(cfg.lucroTotalMetaPct || 20);
    const nextVals: Record<string, number> = {};
    const nextPcts: Record<string, number> = {};
    analysis.stageRows.forEach((st) => {
      nextPcts[st.id] = roundTwo(pct);
      nextVals[st.id] = roundTwo((st.clienteStageTotal * pct) / 100);
    });
    onUpdateViabilidade({
      lucroEtapaMetaPct: nextPcts,
      lucroEtapaMetaValor: nextVals,
    });
  };

  // Per-Stage Inline Edit Handlers (MO Orçada, Material Orçado, Custo Efetivo MO, Custo Efetivo Mat., Meta)
  const handleStartEditRow = (row: (typeof analysis.stageRows)[number]) => {
    setEditingRowId(row.id);
    setRowMoOrcadaInput(String(roundTwo(row.maoDeObraOrcada)));
    setRowMatOrcadoInput(String(roundTwo(row.materialOrcado)));
    setRowMoPrevistaInput(String(roundTwo(row.maoDeObraPrevista)));
    setRowMatEfetivoInput(String(roundTwo(row.materialEfetivo)));
    setRowMetaInput(
      cfg.metaModo === 'valor'
        ? String(roundTwo(row.metaLucroValor))
        : String(roundTwo(row.metaLucroPct))
    );
  };

  const handleSaveRow = (row: (typeof analysis.stageRows)[number]) => {
    const moOrcada = roundTwo(Math.max(0, Number(rowMoOrcadaInput.replace(',', '.')) || 0));
    const matOrcado = roundTwo(Math.max(0, Number(rowMatOrcadoInput.replace(',', '.')) || 0));
    const moPrevista = roundTwo(Math.max(0, Number(rowMoPrevistaInput.replace(',', '.')) || 0));
    const matEfetivo = roundTwo(Math.max(0, Number(rowMatEfetivoInput.replace(',', '.')) || 0));
    const metaNum = Math.max(0, Number(rowMetaInput.replace(',', '.')) || 0);
    const clienteStage = roundTwo(moOrcada + matOrcado);

    const nextMoOrcada = { ...(cfg.maoDeObraEtapaOrcada || {}), [row.id]: moOrcada };
    const nextMoPrevista = { ...cfg.maoDeObraEtapaPrevista, [row.id]: moPrevista };
    const nextMatEfetivo = { ...(cfg.materialEtapaEfetivo || {}), [row.id]: matEfetivo };
    const nextMetaVals = { ...cfg.lucroEtapaMetaValor };
    const nextMetaPcts = { ...cfg.lucroEtapaMetaPct };

    if (cfg.metaModo === 'valor') {
      nextMetaVals[row.id] = roundTwo(metaNum);
      nextMetaPcts[row.id] = clienteStage > 0 ? roundTwo((metaNum / clienteStage) * 100) : 0;
    } else {
      const pct = clampPct(metaNum);
      nextMetaPcts[row.id] = roundTwo(pct);
      nextMetaVals[row.id] = clienteStage > 0 ? roundTwo((clienteStage * pct) / 100) : 0;
    }

    onUpdateViabilidade({
      maoDeObraEtapaOrcada: nextMoOrcada,
      maoDeObraEtapaPrevista: nextMoPrevista,
      materialEtapaEfetivo: nextMatEfetivo,
      lucroEtapaMetaValor: nextMetaVals,
      lucroEtapaMetaPct: nextMetaPcts,
    });

    if (onUpdateEtapa) {
      const targetEtapa = project.etapas.find((e) => e.id === row.id);
      const outrosStage = Math.max(0, targetEtapa?.valorOutrosCustos ?? row.outrosCustosEtapa ?? 0);
      const nextStageTotal = roundTwo(moOrcada + matOrcado + outrosStage);
      onUpdateEtapa(row.id, {
        valorMaoDeObra: moOrcada,
        valorMaterial: matOrcado,
        ...(nextStageTotal > 0 ? { valorOrcado: nextStageTotal } : {}),
      });
    }

    setEditingRowId(null);
  };

  const handleResetOverrides = () => {
    onUpdateViabilidade({
      ...DEFAULT_VIABILIDADE_CONFIG,
      maoDeObraTotalOrcada: analysis.custoTotalMaoDeObra,
      materialTotalEfetivo: 0,
      materialEtapaEfetivo: {},
      lucroTotalMetaValor: roundTwo((clientBase * 20) / 100),
      lucroMensalMetaValor: roundTwo((clientBase * 20) / 100 / analysis.mesesObra),
    });
  };

  const displayedTotalValor =
    cfg.metaModo === 'valor'
      ? cfg.lucroTotalMetaValor
      : roundTwo((clientBase * (cfg.lucroTotalMetaPct || 0)) / 100);
  const displayedTotalPct =
    cfg.metaModo === 'percentual'
      ? cfg.lucroTotalMetaPct
      : clientBase > 0
        ? roundTwo(((cfg.lucroTotalMetaValor || 0) / clientBase) * 100)
        : 0;

  const monthlyClientBase = clientBase / analysis.mesesObra;
  const displayedMensalValor =
    cfg.metaModo === 'valor'
      ? cfg.lucroMensalMetaValor
      : roundTwo((monthlyClientBase * (cfg.lucroMensalMetaPct || 0)) / 100);
  const displayedMensalPct =
    cfg.metaModo === 'percentual'
      ? cfg.lucroMensalMetaPct
      : monthlyClientBase > 0
        ? roundTwo(((cfg.lucroMensalMetaValor || 0) / monthlyClientBase) * 100)
        : 0;

  const activeHoveredStage =
    hoveredStageIdx !== null
      ? analysis.stageRows[hoveredStageIdx] ?? null
      : analysis.stageRows[0] ?? null;

  const activeHoveredMonth =
    hoveredMonthIdx !== null
      ? analysis.monthlySeries[hoveredMonthIdx] ?? null
      : analysis.monthlySeries[analysis.monthlySeries.length - 1] ?? null;

  const hasStageOverrides =
    Object.keys(cfg.maoDeObraEtapaOrcada || {}).length > 0 ||
    Object.keys(cfg.maoDeObraEtapaPrevista || {}).length > 0 ||
    Object.keys(cfg.materialEtapaEfetivo || {}).length > 0;

  return (
    <div className="space-y-6">
      {/* Header & Top Actions */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            Viabilidade Econômica — Custo Efetivo × Pago pelo Cliente
          </h1>
          <p className="text-xs text-slate-500 tabular-nums">
            {project.nome} · Custo Total da Obra {formatCurrency(analysis.custoTotalDaObra)} ·
            Prazo de {analysis.mesesObra} {analysis.mesesObra === 1 ? 'mês' : 'meses'} ·{' '}
            {analysis.stageRows.length} etapa(s)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canEdit && (
            <button
              type="button"
              onClick={onEditProject}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-800 whitespace-nowrap shrink-0"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              Custo Total da Obra & Etapas (%)
            </button>
          )}
        </div>
      </div>

      {/* 4 Core KPI Summary Cards */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span className="font-medium">Custo Total da Obra</span>
            <DollarSign className="h-4 w-4 text-blue-700" />
          </div>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {formatCurrency(analysis.custoTotalDaObra)}
          </p>
          <p className="mt-2 text-xs text-slate-500 tabular-nums">
            Previsto {formatCurrency(analysis.custoTotalPrevisto)}
            {analysis.outrosCustosObra > 0
              ? ` (Outros incl. ${formatCurrency(analysis.outrosCustosObra)})`
              : ''}
            {analysis.totalPrejuizo > 0
              ? ` + Prejuízo ${formatCurrency(analysis.totalPrejuizo)}`
              : ''}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span className="font-medium">Pago pelo Cliente (MO + Mat.)</span>
            <HardHat className="h-4 w-4 text-blue-700" />
          </div>
          <p className="mt-2 font-mono text-2xl font-semibold text-blue-700 tabular-nums">
            {formatCurrency(analysis.totalClienteMoMaterial)}
          </p>
          <p className="mt-2 text-xs text-slate-500 tabular-nums">
            MO: <strong className="text-slate-700">{formatCurrency(analysis.maoDeObraOrcadaTotal)}</strong>{' '}
            · Mat.: <strong className="text-slate-700">{formatCurrency(analysis.materialOrcadoTotal)}</strong>
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span className="font-medium">Custo Efetivo Total (Gestor)</span>
            <Calculator className="h-4 w-4 text-amber-600" />
          </div>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {formatCurrency(analysis.custoEfetivoTotal)}
          </p>
          <p className="mt-2 text-xs text-slate-500 tabular-nums">
            Efetivo MO:{' '}
            <strong className="text-slate-700">
              {formatCurrency(analysis.custoEfetivoMaoDeObra)}
            </strong>{' '}
            · Efetivo Mat.:{' '}
            <strong className="text-slate-700">
              {formatCurrency(analysis.custoEfetivoMaterial)}
            </strong>
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span className="font-medium">Lucro Previsto Total</span>
            {analysis.lucroPrevistoTotal >= 0 ? (
              <TrendingUp className="h-4 w-4 text-emerald-600" />
            ) : (
              <TrendingDown className="h-4 w-4 text-red-600" />
            )}
          </div>
          <p
            className={`mt-2 font-mono text-2xl font-semibold tabular-nums ${
              analysis.lucroPrevistoTotal < 0
                ? 'text-red-600'
                : analysis.margemLucroTotalPct >= analysis.minViablePct
                  ? 'text-emerald-700'
                  : 'text-amber-700'
            }`}
          >
            {formatCurrency(analysis.lucroPrevistoTotal)}
          </p>
          <p className="mt-2 text-xs text-slate-500 tabular-nums">
            Margem:{' '}
            <strong className="text-slate-800">
              {formatNumber(analysis.margemLucroTotalPct, 1)}%
            </strong>{' '}
            · MO: {formatCurrency(analysis.lucroMoTotal)} · Mat.:{' '}
            {formatCurrency(analysis.lucroMaterialTotal)}
          </p>
        </div>
      </section>

      {/* Dedicated Pointing Section: Client Billing (MO + Mat) vs Effective Manager Costs (MO + Mat) */}
      <section id="sec-viab-custos" className="rounded-xl border border-slate-200 bg-white p-5 space-y-4 scroll-mt-20">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <Layers className="h-4 w-4 text-blue-700 shrink-0" />
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Apontamento Exclusivo de Viabilidade — Pago pelo Cliente × Custo Efetivo do Gestor
              </h2>
              <p className="text-xs text-slate-500">
                Lucro = (Mão de Obra Orçada + Material Orçado) − (Custo Efetivo de Mão de Obra + Custo Efetivo de Material).
              </p>
            </div>
          </div>
          {hasStageOverrides && (
            <span className="text-[11px] font-medium text-blue-700 tabular-nums">
              Valores por etapa personalizados (editar na tabela abaixo)
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {/* Column 1: O que o Cliente Pagou (Orçado) */}
          <div className="space-y-4">
            <div className="rounded-lg border border-blue-200 bg-blue-50/40 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-900">
                  1. Mão de Obra Orçada (Pago pelo Cliente)
                </span>
                <span className="font-mono text-[11px] font-semibold text-blue-700 tabular-nums">
                  {formatNumber(analysis.moOrcadaPctSobreCustoObra, 1)}% da obra
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-slate-600">
                    Valor Orçado MO (R$)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    disabled={!canEdit}
                    value={analysis.maoDeObraOrcadaTotal || ''}
                    placeholder="0,00"
                    onChange={(e) => handleGlobalMoOrcadaChange(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-sm font-semibold text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none disabled:bg-slate-100"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-slate-600">
                    % do Custo da Obra
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    max="100"
                    disabled={!canEdit}
                    value={analysis.moOrcadaPctSobreCustoObra || ''}
                    placeholder="0"
                    onChange={(e) => handleGlobalMoOrcadaPctChange(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-sm font-semibold text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none disabled:bg-slate-100"
                  />
                </div>
              </div>
            </div>

            <div className="rounded-lg border border-blue-200 bg-blue-50/40 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-900">
                  2. Material Orçado (Pago pelo Cliente)
                </span>
                <span className="font-mono text-[11px] font-semibold text-blue-700 tabular-nums">
                  {formatNumber(analysis.matOrcadoPctSobreCustoObra, 1)}% da obra
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-slate-600">
                    Valor Orçado Material (R$)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    disabled={!canEdit}
                    value={analysis.materialOrcadoTotal || ''}
                    placeholder="0,00"
                    onChange={(e) => handleGlobalMatOrcadoChange(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-sm font-semibold text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none disabled:bg-slate-100"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-slate-600">
                    % do Custo da Obra
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    max="100"
                    disabled={!canEdit}
                    value={analysis.matOrcadoPctSobreCustoObra || ''}
                    placeholder="0"
                    onChange={(e) => handleGlobalMatOrcadoPctChange(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-sm font-semibold text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none disabled:bg-slate-100"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Column 2: O que o Gestor Pagou (Custo Efetivo — Exclusivo Viabilidade) */}
          <div className="space-y-4">
            <div className="rounded-lg border border-amber-200 bg-amber-50/40 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-900">
                  3. Custo Efetivo de Mão de Obra (Gestor)
                </span>
                <span className="font-mono text-[11px] font-semibold text-amber-700 tabular-nums">
                  {analysis.maoDeObraOrcadaTotal > 0
                    ? `${formatNumber(analysis.moCustoPctSobreMoOrcada, 1)}% da MO Orçada`
                    : 'Custo real da equipe'}
                </span>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium text-slate-600">
                  Custo Efetivo MO Pago pelo Gestor (R$)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  disabled={!canEdit}
                  value={analysis.custoEfetivoMaoDeObra || ''}
                  placeholder="0,00"
                  onChange={(e) => handleGlobalMoEfetivoChange(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-sm font-semibold text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none disabled:bg-slate-100"
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 tabular-nums">
                <span>
                  Equipe: {formatCurrency(analysis.maoDeObraEquipeRef)} · Fin.:{' '}
                  {formatCurrency(analysis.maoDeObraRealizadaFin)}
                </span>
                {canEdit && (
                  <div className="flex items-center gap-3">
                    {analysis.maoDeObraEquipeRef > 0 &&
                      Math.abs(analysis.maoDeObraEquipeRef - analysis.custoEfetivoMaoDeObra) > 1 && (
                        <button
                          type="button"
                          onClick={handleApplyTeamToEfetivoMo}
                          className="font-semibold text-blue-700 hover:underline whitespace-nowrap shrink-0"
                        >
                          Puxar da Equipe
                        </button>
                      )}
                    {analysis.maoDeObraRealizadaFin > 0 &&
                      Math.abs(analysis.maoDeObraRealizadaFin - analysis.custoEfetivoMaoDeObra) > 1 && (
                        <button
                          type="button"
                          onClick={handleApplyFinToEfetivoMo}
                          className="font-semibold text-blue-700 hover:underline whitespace-nowrap shrink-0"
                        >
                          Puxar do Financeiro
                        </button>
                      )}
                  </div>
                )}
              </div>
            </div>

            <div className="rounded-lg border border-amber-200 bg-amber-50/40 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-900">
                  4. Custo Efetivo de Material (Gestor)
                </span>
                <span className="font-mono text-[11px] font-semibold text-amber-700 tabular-nums">
                  {analysis.materialOrcadoTotal > 0
                    ? `${formatNumber(analysis.matCustoPctSobreMatOrcado, 1)}% do Mat. Orçado`
                    : 'Custo real de compra'}
                </span>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium text-slate-600">
                  Custo Efetivo Material Pago pelo Gestor (R$)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  disabled={!canEdit}
                  value={analysis.custoEfetivoMaterial || ''}
                  placeholder="0,00"
                  onChange={(e) => handleGlobalMatEfetivoChange(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-sm font-semibold text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none disabled:bg-slate-100"
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 tabular-nums">
                <span>
                  Fin.: {formatCurrency(analysis.materialRealizadoFin)} · Compras:{' '}
                  {formatCurrency(analysis.comprasMaterialTotal)}
                </span>
                {canEdit && (
                  <div className="flex items-center gap-3">
                    {analysis.materialRealizadoFin > 0 &&
                      Math.abs(analysis.materialRealizadoFin - analysis.custoEfetivoMaterial) > 1 && (
                        <button
                          type="button"
                          onClick={handleApplyFinToEfetivoMat}
                          className="font-semibold text-blue-700 hover:underline whitespace-nowrap shrink-0"
                        >
                          Puxar do Financeiro
                        </button>
                      )}
                    {analysis.comprasMaterialTotal > 0 &&
                      Math.abs(analysis.comprasMaterialTotal - analysis.custoEfetivoMaterial) > 1 && (
                        <button
                          type="button"
                          onClick={handleApplyComprasToEfetivoMat}
                          className="font-semibold text-blue-700 hover:underline whitespace-nowrap shrink-0"
                        >
                          Puxar de Compras
                        </button>
                      )}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Equation Readout Strip */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3 text-xs text-slate-600 tabular-nums">
          <span>
            Lucro = Pago Cliente ({' '}
            <strong className="font-mono text-blue-700">
              {formatCurrency(analysis.totalClienteMoMaterial)}
            </strong>{' '}
            ) − Custo Efetivo Gestor ({' '}
            <strong className="font-mono text-slate-900">
              {formatCurrency(analysis.custoEfetivoTotal)}
            </strong>{' '}
            ) ={' '}
            <strong
              className={`font-mono ${
                analysis.lucroPrevistoTotal >= 0 ? 'text-emerald-700' : 'text-red-600'
              }`}
            >
              {formatCurrency(analysis.lucroPrevistoTotal)}
            </strong>
          </span>
          <div className="flex flex-wrap items-center gap-3 font-mono text-[11px]">
            <span>
              Lucro MO:{' '}
              <strong className={analysis.lucroMoTotal >= 0 ? 'text-emerald-700' : 'text-red-600'}>
                {formatCurrency(analysis.lucroMoTotal)} ({formatNumber(analysis.margemMoPct, 1)}%)
              </strong>
            </span>
            <span aria-hidden="true" className="text-slate-300">·</span>
            <span>
              Lucro Mat.:{' '}
              <strong
                className={analysis.lucroMaterialTotal >= 0 ? 'text-emerald-700' : 'text-red-600'}
              >
                {formatCurrency(analysis.lucroMaterialTotal)} (
                {formatNumber(analysis.margemMaterialPct, 1)}%)
              </strong>
            </span>
            <span aria-hidden="true" className="text-slate-300">·</span>
            <span>
              Teto Custo Efetivo:{' '}
              <strong className="text-slate-900">{formatCurrency(analysis.tetoCustoEfetivo)}</strong>
            </span>
          </div>
        </div>
      </section>

      {/* Interactive Profit Target & Dual Viability Diagnostic */}
      <section id="sec-viab-metas" className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 space-y-5 scroll-mt-20">
        <div className="flex flex-col gap-4 border-b border-slate-100 pb-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-blue-700 shrink-0" />
              <h2 className="text-base font-semibold text-slate-900">
                Projeção de Lucro Pretendido & Viabilidade (Mão de Obra + Material)
              </h2>
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              Escolha o escopo (Total, Por Mês ou Por Etapa) e defina em Valor (R$) ou Percentual (%) quanto pretende lucrar sobre o total pago pelo cliente.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Scope Switcher */}
            <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-100 p-1">
              {(
                [
                  { id: 'total', label: 'Total da Obra' },
                  { id: 'mensal', label: 'Por Mês' },
                  { id: 'etapa', label: 'Por Etapa' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onUpdateViabilidade({ escopoAtivo: opt.id })}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    cfg.escopoAtivo === opt.id
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {/* Unit Mode Switcher */}
            <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => onUpdateViabilidade({ metaModo: 'valor' })}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  cfg.metaModo === 'valor'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <DollarSign className="h-3 w-3" />
                Em Valor (R$)
              </button>
              <button
                type="button"
                onClick={() => onUpdateViabilidade({ metaModo: 'percentual' })}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  cfg.metaModo === 'percentual'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Percent className="h-3 w-3" />
                Em Percentual (%)
              </button>
            </div>

            {canEdit && (
              <button
                type="button"
                onClick={handleResetOverrides}
                title="Restaurar projeção padrão (20% lucro / limpar custos efetivos por etapa)"
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Redefinir
              </button>
            )}
          </div>
        </div>

        {/* Projection Inputs + Live Readout */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Left 5 cols: Target Inputs */}
          <div className="lg:col-span-5 space-y-4">
            {cfg.escopoAtivo === 'total' && (
              <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-800">
                    Meta de Lucro — Total (MO + Material)
                  </span>
                  <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                    Equivale a {formatCurrency(displayedTotalValor / analysis.mesesObra)}/mês
                  </span>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600">
                      Lucro Pretendido (R$)
                    </label>
                    <input
                      type="number"
                      step="100"
                      min="0"
                      disabled={!canEdit}
                      value={displayedTotalValor || ''}
                      placeholder="0,00"
                      onChange={(e) => {
                        if (cfg.metaModo !== 'valor') {
                          onUpdateViabilidade({ metaModo: 'valor' });
                        }
                        handleTotalTargetValorChange(e.target.value);
                      }}
                      className={`w-full rounded-lg border px-3 py-2 font-mono text-sm font-semibold tabular-nums focus:border-blue-600 focus:outline-none ${
                        cfg.metaModo === 'valor'
                          ? 'border-blue-700 bg-white text-slate-900'
                          : 'border-slate-200 bg-white text-slate-700'
                      }`}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600">
                      Margem s/ Cliente (%)
                    </label>
                    <input
                      type="number"
                      step="0.5"
                      min="0"
                      max="99"
                      disabled={!canEdit}
                      value={displayedTotalPct || ''}
                      placeholder="20"
                      onChange={(e) => {
                        if (cfg.metaModo !== 'percentual') {
                          onUpdateViabilidade({ metaModo: 'percentual' });
                        }
                        handleTotalTargetPctChange(e.target.value);
                      }}
                      className={`w-full rounded-lg border px-3 py-2 font-mono text-sm font-semibold tabular-nums focus:border-blue-600 focus:outline-none ${
                        cfg.metaModo === 'percentual'
                          ? 'border-blue-700 bg-white text-slate-900'
                          : 'border-slate-200 bg-white text-slate-700'
                      }`}
                    />
                  </div>
                </div>
              </div>
            )}

            {cfg.escopoAtivo === 'mensal' && (
              <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-800">
                    Meta de Lucro — Por Mês ({analysis.mesesObra} meses)
                  </span>
                  <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                    Total: {formatCurrency(displayedMensalValor * analysis.mesesObra)}
                  </span>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600">
                      Lucro Mensal (R$/mês)
                    </label>
                    <input
                      type="number"
                      step="100"
                      min="0"
                      disabled={!canEdit}
                      value={displayedMensalValor || ''}
                      placeholder="0,00"
                      onChange={(e) => {
                        if (cfg.metaModo !== 'valor') {
                          onUpdateViabilidade({ metaModo: 'valor' });
                        }
                        handleMensalTargetValorChange(e.target.value);
                      }}
                      className={`w-full rounded-lg border px-3 py-2 font-mono text-sm font-semibold tabular-nums focus:border-blue-600 focus:outline-none ${
                        cfg.metaModo === 'valor'
                          ? 'border-blue-700 bg-white text-slate-900'
                          : 'border-slate-200 bg-white text-slate-700'
                      }`}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600">
                      Margem Mensal (%)
                    </label>
                    <input
                      type="number"
                      step="0.5"
                      min="0"
                      max="99"
                      disabled={!canEdit}
                      value={displayedMensalPct || ''}
                      placeholder="20"
                      onChange={(e) => {
                        if (cfg.metaModo !== 'percentual') {
                          onUpdateViabilidade({ metaModo: 'percentual' });
                        }
                        handleMensalTargetPctChange(e.target.value);
                      }}
                      className={`w-full rounded-lg border px-3 py-2 font-mono text-sm font-semibold tabular-nums focus:border-blue-600 focus:outline-none ${
                        cfg.metaModo === 'percentual'
                          ? 'border-blue-700 bg-white text-slate-900'
                          : 'border-slate-200 bg-white text-slate-700'
                      }`}
                    />
                  </div>
                </div>
              </div>
            )}

            {cfg.escopoAtivo === 'etapa' && (
              <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-800">
                    Meta de Lucro — Por Etapa (MO + Material)
                  </span>
                  {canEdit && analysis.stageRows.length > 0 && (
                    <button
                      type="button"
                      onClick={handleApplyGlobalPctToAllStages}
                      className="text-[11px] font-semibold text-blue-700 hover:underline whitespace-nowrap"
                    >
                      Aplicar {formatNumber(cfg.lucroTotalMetaPct || 20, 1)}% em todas
                    </button>
                  )}
                </div>

                {activeStageForProjection ? (
                  <div className="space-y-3">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-600">
                        Etapa Selecionada
                      </label>
                      <select
                        value={activeStageForProjection.id}
                        onChange={(e) => setSelectedStageId(e.target.value)}
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800 focus:border-blue-600 focus:outline-none"
                      >
                        {analysis.stageRows.map((st) => (
                          <option key={st.id} value={st.id}>
                            {st.nome} (Cliente: {formatCurrency(st.clienteStageTotal)})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-xs font-medium text-slate-600">
                          Lucro Etapa (R$)
                        </label>
                        <input
                          type="number"
                          step="100"
                          min="0"
                          disabled={!canEdit}
                          value={activeStageForProjection.metaLucroValor || ''}
                          onChange={(e) => {
                            if (cfg.metaModo !== 'valor') {
                              onUpdateViabilidade({ metaModo: 'valor' });
                            }
                            handleStageTargetChange(
                              activeStageForProjection.id,
                              activeStageForProjection.clienteStageTotal,
                              e.target.value,
                              'valor'
                            );
                          }}
                          className={`w-full rounded-lg border px-3 py-2 font-mono text-sm font-semibold tabular-nums focus:border-blue-600 focus:outline-none ${
                            cfg.metaModo === 'valor'
                              ? 'border-blue-700 bg-white text-slate-900'
                              : 'border-slate-200 bg-white text-slate-700'
                          }`}
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-medium text-slate-600">
                          Margem Etapa (%)
                        </label>
                        <input
                          type="number"
                          step="0.5"
                          min="0"
                          max="99"
                          disabled={!canEdit}
                          value={activeStageForProjection.metaLucroPct || ''}
                          onChange={(e) => {
                            if (cfg.metaModo !== 'percentual') {
                              onUpdateViabilidade({ metaModo: 'percentual' });
                            }
                            handleStageTargetChange(
                              activeStageForProjection.id,
                              activeStageForProjection.clienteStageTotal,
                              e.target.value,
                              'percentual'
                            );
                          }}
                          className={`w-full rounded-lg border px-3 py-2 font-mono text-sm font-semibold tabular-nums focus:border-blue-600 focus:outline-none ${
                            cfg.metaModo === 'percentual'
                              ? 'border-blue-700 bg-white text-slate-900'
                              : 'border-slate-200 bg-white text-slate-700'
                          }`}
                        />
                      </div>
                    </div>

                    <p className="text-[11px] text-slate-500 font-mono tabular-nums">
                      Soma das metas das etapas:{' '}
                      <strong>{formatCurrency(analysis.targetTotalValor)}</strong> (
                      {formatNumber(analysis.targetTotalPct, 1)}% do pago pelo cliente)
                    </p>
                  </div>
                ) : (
                  <p className="text-xs text-slate-500">
                    Cadastre etapas no Cronograma ou em Editar Obra para definir metas individuais.
                  </p>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 px-3.5 py-2.5 text-xs">
              <span className="font-medium text-slate-700">
                Margem mínima aceitável de lucro (%):
              </span>
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  step="1"
                  min="0"
                  max="80"
                  disabled={!canEdit}
                  value={cfg.margemMinimaViavelPct}
                  onChange={(e) =>
                    onUpdateViabilidade({
                      margemMinimaViavelPct: Math.max(0, Math.min(80, Number(e.target.value) || 0)),
                    })
                  }
                  className="w-16 rounded border border-slate-200 bg-white px-2 py-1 text-right font-mono text-xs font-semibold tabular-nums focus:border-blue-600 focus:outline-none"
                />
                <span className="font-mono text-slate-500">%</span>
              </div>
            </div>
          </div>

          {/* Right 7 cols: Dual Viability Verdict */}
          <div className="lg:col-span-7 grid grid-cols-1 gap-4 sm:grid-cols-2">
            {/* Diagnostic 1: Precificação ao Cliente */}
            <div
              className={`rounded-lg border p-4 flex flex-col justify-between ${
                analysis.pricingStatus === 'correta'
                  ? 'border-emerald-200 bg-emerald-50'
                  : analysis.pricingStatus === 'ajustar'
                    ? 'border-amber-200 bg-amber-50'
                    : 'border-red-200 bg-red-50'
              }`}
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wide text-slate-700">
                    1. Precificação ao Cliente (MO + Mat.)
                  </span>
                  {analysis.pricingStatus === 'correta' ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-700 shrink-0" />
                  ) : (
                    <AlertTriangle
                      className={`h-4 w-4 shrink-0 ${
                        analysis.pricingStatus === 'deficit' ? 'text-red-600' : 'text-amber-700'
                      }`}
                    />
                  )}
                </div>

                <p
                  className={`text-sm font-bold ${
                    analysis.pricingStatus === 'correta'
                      ? 'text-emerald-800'
                      : analysis.pricingStatus === 'deficit'
                        ? 'text-red-700'
                        : 'text-amber-900'
                  }`}
                >
                  {clientBase <= 0
                    ? 'Aponte MO e Material Orçados para validar'
                    : analysis.pricingStatus === 'correta'
                      ? 'Precificação ao Cliente Correta'
                      : analysis.pricingStatus === 'deficit'
                        ? 'Orçamento ao Cliente Deficitário'
                        : 'Orçamento Abaixo da Meta de Lucro'}
                </p>

                <p className="text-xs text-slate-700 leading-relaxed tabular-nums">
                  {clientBase <= 0 ? (
                    'Informe a Mão de Obra Orçada e/ou Material Orçado acima para comparar com os custos efetivos do gestor.'
                  ) : analysis.diferencaPrecificacao >= 0 ? (
                    <>
                      O valor cobrado do cliente absorve o Custo Efetivo Total de{' '}
                      <strong>{formatCurrency(analysis.custoEfetivoTotal)}</strong> e entrega a
                      meta de <strong>{formatCurrency(analysis.targetTotalValor)}</strong> (
                      {formatNumber(analysis.targetTotalPct, 1)}%), com folga de{' '}
                      <strong>{formatCurrency(analysis.diferencaPrecificacao)}</strong>.
                    </>
                  ) : (
                    <>
                      Para lucrar <strong>{formatCurrency(analysis.targetTotalValor)}</strong> (
                      {formatNumber(analysis.targetTotalPct, 1)}%), o valor ideal (MO + Mat.)
                      seria <strong>{formatCurrency(analysis.valorClienteIdeal)}</strong> — diferença
                      de{' '}
                      <strong>
                        {formatCurrency(Math.abs(analysis.diferencaPrecificacao))} (+
                        {formatNumber(analysis.reajusteNecessarioPct, 1)}%)
                      </strong>
                      .
                    </>
                  )}
                </p>
              </div>

              <div className="mt-4 pt-3 border-t border-slate-200/70 grid grid-cols-2 gap-2 text-[11px] font-mono tabular-nums">
                <div>
                  <span className="text-slate-500 block">Cliente (MO + Mat.)</span>
                  <strong className="text-slate-900">{formatCurrency(clientBase)}</strong>
                </div>
                <div className="text-right">
                  <span className="text-slate-500 block">Valor Ideal Meta</span>
                  <strong className="text-slate-900">
                    {formatCurrency(analysis.valorClienteIdeal)}
                  </strong>
                </div>
              </div>
            </div>

            {/* Diagnostic 2: Viabilidade do Custo Efetivo Total */}
            <div
              className={`rounded-lg border p-4 flex flex-col justify-between ${
                analysis.laborStatus === 'viavel'
                  ? 'border-emerald-200 bg-emerald-50'
                  : analysis.laborStatus === 'limite'
                    ? 'border-amber-200 bg-amber-50'
                    : 'border-red-200 bg-red-50'
              }`}
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wide text-slate-700">
                    2. Viabilidade do Custo Efetivo (Gestor)
                  </span>
                  {analysis.laborStatus === 'viavel' ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-700 shrink-0" />
                  ) : (
                    <AlertTriangle
                      className={`h-4 w-4 shrink-0 ${
                        analysis.laborStatus === 'inviavel' ? 'text-red-600' : 'text-amber-700'
                      }`}
                    />
                  )}
                </div>

                <p
                  className={`text-sm font-bold ${
                    analysis.laborStatus === 'viavel'
                      ? 'text-emerald-800'
                      : analysis.laborStatus === 'inviavel'
                        ? 'text-red-700'
                        : 'text-amber-900'
                  }`}
                >
                  {clientBase <= 0
                    ? 'Aguardando Orçamento ao Cliente'
                    : analysis.laborStatus === 'viavel'
                      ? 'Custo Efetivo Viável'
                      : analysis.laborStatus === 'limite'
                        ? 'Custo Próximo do Teto Viável'
                        : 'Custo Efetivo Acima do Teto'}
                </p>

                <p className="text-xs text-slate-700 leading-relaxed tabular-nums">
                  {clientBase <= 0 ? (
                    'Defina os valores orçados ao cliente para calcular o teto máximo do custo efetivo do gestor.'
                  ) : analysis.folgaCustoEfetivo >= 0 ? (
                    <>
                      Com Custo Efetivo Total em{' '}
                      <strong>
                        {formatCurrency(analysis.custoEfetivoTotal)} (
                        {formatNumber(analysis.custoEfetivoPctSobreCliente, 1)}% do cliente)
                      </strong>
                      , está abaixo do teto de{' '}
                      <strong>
                        {formatCurrency(analysis.tetoCustoEfetivo)} (
                        {formatNumber(analysis.tetoCustoEfetivoPct, 1)}%)
                      </strong>{' '}
                      com folga de <strong>{formatCurrency(analysis.folgaCustoEfetivo)}</strong>.
                    </>
                  ) : (
                    <>
                      O Custo Efetivo Total (
                      <strong>
                        {formatCurrency(analysis.custoEfetivoTotal)} ·{' '}
                        {formatNumber(analysis.custoEfetivoPctSobreCliente, 1)}%
                      </strong>
                      ) excede em{' '}
                      <strong>{formatCurrency(Math.abs(analysis.folgaCustoEfetivo))}</strong> o teto
                      máximo de{' '}
                      <strong>
                        {formatCurrency(analysis.tetoCustoEfetivo)} (
                        {formatNumber(analysis.tetoCustoEfetivoPct, 1)}%)
                      </strong>{' '}
                      para preservar o lucro pretendido.
                    </>
                  )}
                </p>
              </div>

              <div className="mt-4 pt-3 border-t border-slate-200/70 grid grid-cols-2 gap-2 text-[11px] font-mono tabular-nums">
                <div>
                  <span className="text-slate-500 block">Custo Efetivo Gestor</span>
                  <strong className="text-slate-900">
                    {formatCurrency(analysis.custoEfetivoTotal)} (
                    {formatNumber(analysis.custoEfetivoPctSobreCliente, 1)}%)
                  </strong>
                </div>
                <div className="text-right">
                  <span className="text-slate-500 block">Teto Viável Gestor</span>
                  <strong className="text-slate-900">
                    {formatCurrency(analysis.tetoCustoEfetivo)} (
                    {formatNumber(analysis.tetoCustoEfetivoPct, 1)}%)
                  </strong>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Interactive XY Chart Section */}
      <section id="sec-viab-grafico" className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 space-y-4 scroll-mt-20">
        <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Gráfico XY — Pago pelo Cliente × Custo Efetivo (Gestor) × Lucro
            </h2>
            <p className="text-xs text-slate-500">
              {chartMode === 'etapas_xy'
                ? 'Eixo X: Etapas da Obra · Eixo Y: Cliente (MO+Mat.), Custo Efetivo, Lucro e Meta (R$)'
                : chartMode === 'mensal_xy'
                  ? 'Eixo X: Meses do Cronograma · Eixo Y: Evolução Acumulada de Cliente, Custo Efetivo e Lucro vs. Meta (R$)'
                  : 'Eixo X: % Custo Efetivo sobre Pago pelo Cliente · Eixo Y: % de Lucro de cada Etapa vs. Meta'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1 rounded-lg border border-slate-200 bg-slate-100 p-1">
            {(
              [
                { id: 'etapas_xy', label: 'XY por Etapa' },
                { id: 'mensal_xy', label: 'XY Evolução Mensal' },
                { id: 'dispersao_xy', label: 'Dispersão XY (% Custo × % Lucro)' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setChartMode(opt.id)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  chartMode === opt.id
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Chart Empty Guard */}
        {clientBase <= 0 && analysis.custoEfetivoTotal <= 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-center">
            <Calculator className="h-9 w-9 text-slate-300 mb-2" />
            <p className="text-sm font-medium text-slate-800">
              Sem apontamentos de viabilidade ainda
            </p>
            <p className="mt-1 max-w-md text-xs text-slate-500">
              Aponte a Mão de Obra/Material Orçados e os Custos Efetivos acima para visualizar a relação custo × lucro no gráfico XY.
            </p>
          </div>
        ) : chartMode === 'etapas_xy' ? (
          analysis.stageRows.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-500">
              Nenhuma etapa cadastrada nesta obra. Adicione etapas no Cronograma ou em Custo Total da Obra para visualizar por etapa.
            </div>
          ) : (
            <div className="space-y-4">
              {activeHoveredStage && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs">
                  <span className="font-semibold text-slate-900 truncate max-w-full sm:max-w-[30%]">
                    {activeHoveredStage.nome}
                  </span>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[11px] tabular-nums">
                    <span className="text-blue-700">
                      Cliente (MO+Mat):{' '}
                      <strong>{formatCurrency(activeHoveredStage.clienteStageTotal)}</strong>
                    </span>
                    <span className="text-amber-700">
                      Custo Efetivo:{' '}
                      <strong>{formatCurrency(activeHoveredStage.custoEfetivoStageTotal)}</strong>
                    </span>
                    <span
                      className={
                        activeHoveredStage.lucroPrevisto >= 0 ? 'text-emerald-700' : 'text-red-600'
                      }
                    >
                      Lucro: <strong>{formatCurrency(activeHoveredStage.lucroPrevisto)}</strong> (
                      {formatNumber(activeHoveredStage.margemPct, 1)}%)
                    </span>
                  </div>
                </div>
              )}

              {(() => {
                const items = analysis.stageRows;
                const allVals = items.flatMap((r) => [
                  r.clienteStageTotal,
                  r.custoEfetivoStageTotal,
                  r.lucroPrevisto,
                  r.metaLucroValor,
                ]);
                const maxY = Math.max(1, ...allVals);
                const minY = Math.min(0, ...allVals);
                const spanY = Math.max(1, maxY - minY);

                const svgW = Math.max(660, items.length * 64 + 100);
                const svgH = 290;
                const padL = 74;
                const padR = 24;
                const padT = 22;
                const padB = 46;
                const plotW = svgW - padL - padR;
                const plotH = svgH - padT - padB;

                const yFor = (val: number) => padT + ((maxY - val) / spanY) * plotH;
                const zeroY = yFor(0);
                const stepW = plotW / items.length;
                const barW = Math.min(22, Math.max(8, stepW * 0.28));

                const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => maxY - spanY * t);

                const profitPoints = items
                  .map((r, i) => `${padL + stepW * (i + 0.5)},${yFor(r.lucroPrevisto)}`)
                  .join(' ');
                const metaPoints = items
                  .map((r, i) => `${padL + stepW * (i + 0.5)},${yFor(r.metaLucroValor)}`)
                  .join(' ');

                return (
                  <div className="w-full overflow-x-auto">
                    <svg
                      viewBox={`0 0 ${svgW} ${svgH}`}
                      className="w-full min-w-[640px] h-72 select-none overflow-visible"
                      role="img"
                      aria-label="Gráfico XY de Valor ao Cliente, Custo Efetivo e Lucro por Etapa"
                    >
                      {yTicks.map((val, i) => {
                        const y = yFor(val);
                        return (
                          <g key={i}>
                            <line
                              x1={padL}
                              y1={y}
                              x2={svgW - padR}
                              y2={y}
                              className="text-slate-200"
                              stroke="currentColor"
                              strokeWidth="1"
                              strokeDasharray={Math.abs(val) < 1 ? undefined : '3 3'}
                            />
                            <text
                              x={padL - 8}
                              y={y + 3.5}
                              textAnchor="end"
                              className="fill-current text-slate-400 font-mono text-[10px]"
                            >
                              {val >= 1000000 || val <= -1000000
                                ? `${(val / 1000000).toFixed(1)}M`
                                : val >= 1000 || val <= -1000
                                  ? `${Math.round(val / 1000)}k`
                                  : Math.round(val)}
                            </text>
                          </g>
                        );
                      })}

                      <line
                        x1={padL}
                        y1={padT}
                        x2={padL}
                        y2={padT + plotH}
                        className="text-slate-300"
                        stroke="currentColor"
                        strokeWidth="1.2"
                      />
                      <line
                        x1={padL}
                        y1={zeroY}
                        x2={svgW - padR}
                        y2={zeroY}
                        className="text-slate-400"
                        stroke="currentColor"
                        strokeWidth="1.2"
                      />

                      {items.map((r, i) => {
                        const cx = padL + stepW * (i + 0.5);
                        const isActive = activeHoveredStage?.id === r.id;

                        const orcadaY = yFor(r.clienteStageTotal);
                        const prevY = yFor(r.custoEfetivoStageTotal);

                        return (
                          <g
                            key={r.id}
                            onMouseEnter={() => setHoveredStageIdx(i)}
                            className="cursor-pointer"
                          >
                            {isActive && (
                              <rect
                                x={cx - stepW * 0.46}
                                y={padT}
                                width={stepW * 0.92}
                                height={plotH}
                                className="fill-slate-100"
                                fillOpacity={0.55}
                                rx={4}
                              />
                            )}
                            <rect
                              x={cx - barW - 2}
                              y={orcadaY}
                              width={barW}
                              height={Math.max(r.clienteStageTotal > 0 ? 2 : 0, zeroY - orcadaY)}
                              fill="#1d4ed8"
                              fillOpacity={isActive ? 0.95 : 0.72}
                              rx={2}
                            />
                            <rect
                              x={cx + 2}
                              y={prevY}
                              width={barW}
                              height={Math.max(r.custoEfetivoStageTotal > 0 ? 2 : 0, zeroY - prevY)}
                              fill="#d97706"
                              fillOpacity={isActive ? 1 : 0.85}
                              rx={2}
                            />
                            <text
                              x={cx}
                              y={svgH - 18}
                              textAnchor="middle"
                              className={`fill-current font-mono text-[10px] ${
                                isActive ? 'text-slate-900 font-bold' : 'text-slate-500'
                              }`}
                            >
                              {r.shortLabel}
                            </text>
                          </g>
                        );
                      })}

                      {items.length > 1 && (
                        <polyline
                          fill="none"
                          stroke="#2563eb"
                          strokeWidth="1.8"
                          strokeDasharray="5 4"
                          points={metaPoints}
                        />
                      )}

                      {items.length > 1 && (
                        <polyline
                          fill="none"
                          stroke="#059669"
                          strokeWidth="2.4"
                          points={profitPoints}
                        />
                      )}

                      {items.map((r, i) => {
                        const cx = padL + stepW * (i + 0.5);
                        const py = yFor(r.lucroPrevisto);
                        const my = yFor(r.metaLucroValor);
                        const isNegative = r.lucroPrevisto < 0;
                        return (
                          <g key={`pts-${r.id}`} onMouseEnter={() => setHoveredStageIdx(i)}>
                            <circle
                              cx={cx}
                              cy={my}
                              r="3.2"
                              fill="#ffffff"
                              stroke="#2563eb"
                              strokeWidth="1.8"
                            />
                            <circle
                              cx={cx}
                              cy={py}
                              r="4.2"
                              fill={isNegative ? '#dc2626' : '#059669'}
                              stroke="#ffffff"
                              strokeWidth="1.5"
                            />
                          </g>
                        );
                      })}
                    </svg>
                  </div>
                );
              })()}
            </div>
          )
        ) : chartMode === 'mensal_xy' ? (
          <div className="space-y-4">
            {activeHoveredMonth && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs">
                <span className="font-semibold text-slate-900">
                  Mês {activeHoveredMonth.label} (Acumulado até o mês)
                </span>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[11px] tabular-nums">
                  <span className="text-blue-700">
                    Cliente Acum.: <strong>{formatCurrency(activeHoveredMonth.clienteAcum)}</strong>
                  </span>
                  <span className="text-amber-700">
                    Efetivo Acum.: <strong>{formatCurrency(activeHoveredMonth.efetivoAcum)}</strong>
                  </span>
                  <span
                    className={
                      activeHoveredMonth.lucroAcum >= 0 ? 'text-emerald-700' : 'text-red-600'
                    }
                  >
                    Lucro Acum.: <strong>{formatCurrency(activeHoveredMonth.lucroAcum)}</strong>
                  </span>
                </div>
              </div>
            )}

            {(() => {
              const items = analysis.monthlySeries;
              const allVals = items.flatMap((m) => [
                m.clienteAcum,
                m.efetivoAcum,
                m.lucroAcum,
                m.metaAcum,
              ]);
              const maxY = Math.max(1, ...allVals);
              const minY = Math.min(0, ...allVals);
              const spanY = Math.max(1, maxY - minY);

              const svgW = Math.max(620, items.length * 68 + 100);
              const svgH = 280;
              const padL = 74;
              const padR = 26;
              const padT = 22;
              const padB = 40;
              const plotW = svgW - padL - padR;
              const plotH = svgH - padT - padB;

              const yFor = (val: number) => padT + ((maxY - val) / spanY) * plotH;
              const xFor = (idx: number) =>
                items.length === 1 ? padL + plotW / 2 : padL + (idx / (items.length - 1)) * plotW;
              const zeroY = yFor(0);

              const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => maxY - spanY * t);
              const lineOrcada = items.map((m, i) => `${xFor(i)},${yFor(m.clienteAcum)}`).join(' ');
              const linePrevista = items.map((m, i) => `${xFor(i)},${yFor(m.efetivoAcum)}`).join(' ');
              const lineLucro = items.map((m, i) => `${xFor(i)},${yFor(m.lucroAcum)}`).join(' ');
              const lineMeta = items.map((m, i) => `${xFor(i)},${yFor(m.metaAcum)}`).join(' ');

              return (
                <div className="w-full overflow-x-auto">
                  <svg
                    viewBox={`0 0 ${svgW} ${svgH}`}
                    className="w-full min-w-[600px] h-72 select-none overflow-visible"
                    role="img"
                    aria-label="Gráfico XY de Evolução Mensal Acumulada da Viabilidade"
                  >
                    {yTicks.map((val, i) => {
                      const y = yFor(val);
                      return (
                        <g key={i}>
                          <line
                            x1={padL}
                            y1={y}
                            x2={svgW - padR}
                            y2={y}
                            className="text-slate-200"
                            stroke="currentColor"
                            strokeWidth="1"
                            strokeDasharray={Math.abs(val) < 1 ? undefined : '3 3'}
                          />
                          <text
                            x={padL - 8}
                            y={y + 3.5}
                            textAnchor="end"
                            className="fill-current text-slate-400 font-mono text-[10px]"
                          >
                            {val >= 1000000 || val <= -1000000
                              ? `${(val / 1000000).toFixed(1)}M`
                              : val >= 1000 || val <= -1000
                                ? `${Math.round(val / 1000)}k`
                                : Math.round(val)}
                          </text>
                        </g>
                      );
                    })}

                    <line
                      x1={padL}
                      y1={padT}
                      x2={padL}
                      y2={padT + plotH}
                      className="text-slate-300"
                      stroke="currentColor"
                      strokeWidth="1.2"
                    />
                    <line
                      x1={padL}
                      y1={zeroY}
                      x2={svgW - padR}
                      y2={zeroY}
                      className="text-slate-400"
                      stroke="currentColor"
                      strokeWidth="1.2"
                    />

                    {items.length > 1 && (
                      <>
                        <polyline fill="none" stroke="#1d4ed8" strokeWidth="2.2" points={lineOrcada} />
                        <polyline fill="none" stroke="#d97706" strokeWidth="2.2" points={linePrevista} />
                        <polyline
                          fill="none"
                          stroke="#64748b"
                          strokeWidth="1.6"
                          strokeDasharray="5 4"
                          points={lineMeta}
                        />
                        <polyline fill="none" stroke="#059669" strokeWidth="2.6" points={lineLucro} />
                      </>
                    )}

                    {items.map((m, i) => {
                      const cx = xFor(i);
                      const isActive = activeHoveredMonth?.ym === m.ym;
                      return (
                        <g
                          key={m.ym}
                          onMouseEnter={() => setHoveredMonthIdx(i)}
                          className="cursor-pointer"
                        >
                          {isActive && (
                            <line
                              x1={cx}
                              y1={padT}
                              x2={cx}
                              y2={padT + plotH}
                              className="text-slate-300"
                              stroke="currentColor"
                              strokeWidth="1"
                              strokeDasharray="2 2"
                            />
                          )}
                          <circle cx={cx} cy={yFor(m.clienteAcum)} r={isActive ? 4.5 : 3.2} fill="#1d4ed8" />
                          <circle cx={cx} cy={yFor(m.efetivoAcum)} r={isActive ? 4.5 : 3.2} fill="#d97706" />
                          <circle
                            cx={cx}
                            cy={yFor(m.lucroAcum)}
                            r={isActive ? 5 : 3.8}
                            fill={m.lucroAcum >= 0 ? '#059669' : '#dc2626'}
                            stroke="#fff"
                            strokeWidth="1.4"
                          />
                          <text
                            x={cx}
                            y={svgH - 12}
                            textAnchor="middle"
                            className={`fill-current font-mono text-[10px] ${
                              isActive ? 'text-slate-900 font-bold' : 'text-slate-500'
                            }`}
                          >
                            {m.label}
                          </text>
                        </g>
                      );
                    })}
                  </svg>
                </div>
              );
            })()}
          </div>
        ) : (
          <div className="space-y-4">
            {activeHoveredStage && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs">
                <span className="font-semibold text-slate-900 truncate max-w-full sm:max-w-[40%]">
                  Ponto XY: {activeHoveredStage.nome}
                </span>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[11px] tabular-nums">
                  <span className="text-amber-700">
                    X (% Custo Efetivo / Cliente):{' '}
                    <strong>{formatNumber(activeHoveredStage.custoEfetivoPctSobreCliente, 1)}%</strong>
                  </span>
                  <span
                    className={
                      activeHoveredStage.margemPct >= 0 ? 'text-emerald-700' : 'text-red-600'
                    }
                  >
                    Y (% Lucro): <strong>{formatNumber(activeHoveredStage.margemPct, 1)}%</strong>
                  </span>
                  <span className="text-slate-600">
                    ({formatCurrency(activeHoveredStage.lucroPrevisto)})
                  </span>
                </div>
              </div>
            )}

            {(() => {
              const rowsWithClient = analysis.stageRows.filter((r) => r.clienteStageTotal > 0);
              const maxX = Math.max(
                100,
                analysis.custoEfetivoPctSobreCliente + 10,
                ...rowsWithClient.map((r) => r.custoEfetivoPctSobreCliente + 10)
              );
              const cappedMaxX = Math.min(140, Math.ceil(maxX / 10) * 10);

              const allMargins = [
                analysis.margemLucroTotalPct,
                analysis.targetTotalPct,
                analysis.minViablePct,
                ...rowsWithClient.map((r) => r.margemPct),
              ];
              const minY = Math.min(0, Math.floor(Math.min(...allMargins) / 10) * 10);
              const maxY = Math.max(40, Math.ceil(Math.max(...allMargins) / 10) * 10);
              const spanY = Math.max(10, maxY - minY);

              const svgW = 680;
              const svgH = 290;
              const padL = 62;
              const padR = 28;
              const padT = 22;
              const padB = 44;
              const plotW = svgW - padL - padR;
              const plotH = svgH - padT - padB;

              const xFor = (pct: number) =>
                padL + (Math.max(0, Math.min(cappedMaxX, pct)) / cappedMaxX) * plotW;
              const yFor = (pctLucro: number) =>
                padT + ((maxY - Math.max(minY, Math.min(maxY, pctLucro))) / spanY) * plotH;

              const zeroY = yFor(0);
              const metaLineY = yFor(analysis.targetTotalPct);
              const ceilingX = xFor(analysis.tetoCustoEfetivoPct);

              const xTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => Math.round(cappedMaxX * t));
              const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => Math.round(maxY - spanY * t));

              return (
                <div className="w-full overflow-x-auto">
                  <svg
                    viewBox={`0 0 ${svgW} ${svgH}`}
                    className="w-full min-w-[600px] h-72 select-none overflow-visible"
                    role="img"
                    aria-label="Gráfico de Dispersão XY: Percentual de Custo Efetivo por Percentual de Lucro"
                  >
                    {yTicks.map((val, i) => {
                      const y = yFor(val);
                      return (
                        <g key={`y-${i}`}>
                          <line
                            x1={padL}
                            y1={y}
                            x2={svgW - padR}
                            y2={y}
                            className="text-slate-200"
                            stroke="currentColor"
                            strokeWidth="1"
                            strokeDasharray="3 3"
                          />
                          <text
                            x={padL - 8}
                            y={y + 3.5}
                            textAnchor="end"
                            className="fill-current text-slate-400 font-mono text-[10px]"
                          >
                            {val}%
                          </text>
                        </g>
                      );
                    })}

                    {xTicks.map((val, i) => {
                      const x = xFor(val);
                      return (
                        <g key={`x-${i}`}>
                          <line
                            x1={x}
                            y1={padT}
                            x2={x}
                            y2={padT + plotH}
                            className="text-slate-200"
                            stroke="currentColor"
                            strokeWidth="1"
                            strokeDasharray="3 3"
                          />
                          <text
                            x={x}
                            y={svgH - 20}
                            textAnchor="middle"
                            className="fill-current text-slate-400 font-mono text-[10px]"
                          >
                            {val}%
                          </text>
                        </g>
                      );
                    })}

                    <text
                      x={padL + plotW / 2}
                      y={svgH - 4}
                      textAnchor="middle"
                      className="fill-current text-slate-500 text-[10px] font-medium"
                    >
                      Eixo X: % Custo Efetivo Gestor sobre Valor Pago pelo Cliente
                    </text>

                    <line
                      x1={padL}
                      y1={metaLineY}
                      x2={svgW - padR}
                      y2={metaLineY}
                      stroke="#2563eb"
                      strokeWidth="1.6"
                      strokeDasharray="5 4"
                    />
                    <text
                      x={svgW - padR - 4}
                      y={metaLineY - 5}
                      textAnchor="end"
                      className="fill-current text-blue-700 font-mono text-[9px] font-semibold"
                    >
                      Meta Lucro ({formatNumber(analysis.targetTotalPct, 1)}%)
                    </text>

                    {analysis.tetoCustoEfetivoPct > 0 && analysis.tetoCustoEfetivoPct <= cappedMaxX && (
                      <>
                        <line
                          x1={ceilingX}
                          y1={padT}
                          x2={ceilingX}
                          y2={padT + plotH}
                          stroke="#d97706"
                          strokeWidth="1.4"
                          strokeDasharray="4 4"
                        />
                        <text
                          x={ceilingX + 4}
                          y={padT + 12}
                          className="fill-current text-amber-700 font-mono text-[9px] font-semibold"
                        >
                          Teto Efetivo ({formatNumber(analysis.tetoCustoEfetivoPct, 1)}%)
                        </text>
                      </>
                    )}

                    <line
                      x1={padL}
                      y1={padT}
                      x2={padL}
                      y2={padT + plotH}
                      className="text-slate-300"
                      stroke="currentColor"
                      strokeWidth="1.2"
                    />
                    <line
                      x1={padL}
                      y1={zeroY}
                      x2={svgW - padR}
                      y2={zeroY}
                      className="text-slate-400"
                      stroke="currentColor"
                      strokeWidth="1.2"
                    />

                    {rowsWithClient.map((r) => {
                      const originalIdx = analysis.stageRows.findIndex((sr) => sr.id === r.id);
                      const cx = xFor(r.custoEfetivoPctSobreCliente);
                      const cy = yFor(r.margemPct);
                      const isActive = activeHoveredStage?.id === r.id;
                      const dotColor =
                        r.status === 'viavel'
                          ? '#059669'
                          : r.status === 'inviavel'
                            ? '#dc2626'
                            : '#d97706';

                      return (
                        <g
                          key={r.id}
                          onMouseEnter={() => setHoveredStageIdx(originalIdx)}
                          className="cursor-pointer"
                        >
                          <circle
                            cx={cx}
                            cy={cy}
                            r={isActive ? 7 : 5}
                            fill={dotColor}
                            fillOpacity={0.85}
                            stroke="#ffffff"
                            strokeWidth="1.6"
                          />
                          <text
                            x={cx}
                            y={cy - 9}
                            textAnchor="middle"
                            className="fill-current text-slate-700 font-mono text-[9px] font-semibold"
                          >
                            {r.shortLabel}
                          </text>
                        </g>
                      );
                    })}

                    {clientBase > 0 &&
                      (() => {
                        const gx = xFor(analysis.custoEfetivoPctSobreCliente);
                        const gy = yFor(analysis.margemLucroTotalPct);
                        return (
                          <g>
                            <polygon
                              points={`${gx},${gy - 7} ${gx + 7},${gy} ${gx},${gy + 7} ${gx - 7},${gy}`}
                              fill="#1d4ed8"
                              stroke="#ffffff"
                              strokeWidth="1.8"
                            />
                            <text
                              x={gx + 10}
                              y={gy + 3}
                              className="fill-current text-blue-700 font-mono text-[10px] font-bold"
                            >
                              Posição Geral
                            </text>
                          </g>
                        );
                      })()}
                  </svg>
                </div>
              );
            })()}
          </div>
        )}

        {/* Chart Legend */}
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-slate-100 pt-3 text-[11px] text-slate-600">
          {chartMode === 'etapas_xy' && (
            <>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-blue-700" /> Pago Cliente (MO + Mat.)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-amber-600" /> Custo Efetivo (Gestor)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-0.5 w-4 bg-emerald-600" /> Curva XY Lucro
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-0.5 w-4 border-t-2 border-dashed border-blue-600" /> Meta de Lucro
              </span>
            </>
          )}
          {chartMode === 'mensal_xy' && (
            <>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-0.5 w-4 bg-blue-700" /> Cliente Acumulado
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-0.5 w-4 bg-amber-600" /> Custo Efetivo Acumulado
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-0.5 w-4 bg-emerald-600" /> Lucro Acumulado
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-0.5 w-4 border-t-2 border-dashed border-slate-500" /> Meta Acumulada
              </span>
            </>
          )}
          {chartMode === 'dispersao_xy' && (
            <>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-600" /> Etapa Viável
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-amber-600" /> Atenção / Abaixo da Meta
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-red-600" /> Inviável / Déficit
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rotate-45 bg-blue-700" /> Posição Geral da Obra
              </span>
            </>
          )}
        </div>
      </section>

      {/* Stage-by-Stage Viability Table (Client MO+Mat vs Gestor Efetivo MO+Mat) */}
      <section id="sec-viab-tabela" className="rounded-xl border border-slate-200 bg-white overflow-hidden scroll-mt-20">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Apontamento por Etapa — Orçado ao Cliente × Custo Efetivo do Gestor × Lucro
            </h2>
            <p className="text-xs text-slate-500">
              {canEdit
                ? 'Clique em Editar em qualquer etapa para apontar Mão de Obra/Material Orçados e Custos Efetivos do Gestor.'
                : 'Comparativo por etapa entre valores orçados ao cliente, custos efetivos do gestor e lucro.'}
            </p>
          </div>
          <div className="flex items-center gap-3 text-xs">
            <button
              type="button"
              onClick={() => onNavigate('cronograma')}
              className="inline-flex items-center gap-1 font-medium text-blue-700 hover:underline whitespace-nowrap"
            >
              Ver Etapas <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('financeiro')}
              className="inline-flex items-center gap-1 font-medium text-blue-700 hover:underline whitespace-nowrap"
            >
              Ver Financeiro <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('colaboradores')}
              className="inline-flex items-center gap-1 font-medium text-blue-700 hover:underline whitespace-nowrap"
            >
              Ver Equipe <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {analysis.stageRows.length === 0 ? (
          <div className="py-12 px-6 text-center">
            <p className="text-sm font-medium text-slate-800">Nenhuma etapa cadastrada</p>
            <p className="mt-1 text-xs text-slate-500">
              Cadastre etapas no Cronograma ou em Custo Total da Obra para apontar e acompanhar por etapa.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <th className="px-4 py-3 font-semibold">Etapa</th>
                  <th className="px-3 py-3 font-semibold text-right">Custo Total Etapa</th>
                  <th className="px-3 py-3 font-semibold text-right">Cliente (MO + Mat.)</th>
                  <th className="px-3 py-3 font-semibold text-right">Efetivo Gestor (MO + Mat.)</th>
                  <th className="px-3 py-3 font-semibold text-right">Lucro Previsto</th>
                  <th className="px-3 py-3 font-semibold text-right">
                    Meta ({cfg.metaModo === 'valor' ? 'R$' : '%'})
                  </th>
                  <th className="px-3 py-3 font-semibold">Viabilidade</th>
                  {canEdit && <th className="px-4 py-3 font-semibold text-right">Ações</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {analysis.stageRows.map((row) => {
                  const isEditing = editingRowId === row.id;
                  const isHighlighted = selectedStageId === row.id;
                  return (
                    <tr
                      key={row.id}
                      className={
                        isEditing || isHighlighted ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                      }
                    >
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-900">{row.nome}</p>
                        <p className="font-mono text-[11px] text-slate-500 tabular-nums">
                          {formatNumber(row.pctOrcTotal, 1)}% do custo da obra
                        </p>
                      </td>
                      <td className="px-3 py-3 text-right font-mono font-medium text-slate-700 tabular-nums whitespace-nowrap">
                        {formatCurrency(row.custoTotalEtapaObra)}
                      </td>
                      <td className="px-3 py-3 text-right font-mono tabular-nums whitespace-nowrap">
                        {isEditing ? (
                          <div className="flex flex-col items-end gap-1.5">
                            <div className="flex items-center gap-1">
                              <span className="text-[10px] text-slate-500">MO:</span>
                              <input
                                type="number"
                                step="0.01"
                                min="0"
                                aria-label={`MO Orçada ${row.nome}`}
                                value={rowMoOrcadaInput}
                                onChange={(e) => setRowMoOrcadaInput(e.target.value)}
                                className="w-24 rounded border border-blue-200 bg-white px-2 py-1 text-right font-mono text-xs font-semibold tabular-nums focus:border-blue-600 focus:outline-none"
                              />
                            </div>
                            <div className="flex items-center gap-1">
                              <span className="text-[10px] text-slate-500">Mat:</span>
                              <input
                                type="number"
                                step="0.01"
                                min="0"
                                aria-label={`Material Orçado ${row.nome}`}
                                value={rowMatOrcadoInput}
                                onChange={(e) => setRowMatOrcadoInput(e.target.value)}
                                className="w-24 rounded border border-blue-200 bg-white px-2 py-1 text-right font-mono text-xs font-semibold tabular-nums focus:border-blue-600 focus:outline-none"
                              />
                            </div>
                          </div>
                        ) : (
                          <div>
                            <span className="font-semibold text-blue-700">
                              {formatCurrency(row.clienteStageTotal)}
                            </span>
                            <span className="block text-[10px] text-slate-500">
                              MO {formatCurrency(row.maoDeObraOrcada)} · Mat.{' '}
                              {formatCurrency(row.materialOrcado)}
                            </span>
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-3 text-right font-mono tabular-nums whitespace-nowrap">
                        {isEditing ? (
                          <div className="flex flex-col items-end gap-1.5">
                            <div className="flex items-center gap-1">
                              <span className="text-[10px] text-slate-500">Ef. MO:</span>
                              <input
                                type="number"
                                step="0.01"
                                min="0"
                                aria-label={`Custo Efetivo MO ${row.nome}`}
                                value={rowMoPrevistaInput}
                                onChange={(e) => setRowMoPrevistaInput(e.target.value)}
                                className="w-24 rounded border border-amber-300 bg-white px-2 py-1 text-right font-mono text-xs font-semibold tabular-nums focus:border-blue-600 focus:outline-none"
                              />
                            </div>
                            <div className="flex items-center gap-1">
                              <span className="text-[10px] text-slate-500">Ef. Mat:</span>
                              <input
                                type="number"
                                step="0.01"
                                min="0"
                                aria-label={`Custo Efetivo Material ${row.nome}`}
                                value={rowMatEfetivoInput}
                                onChange={(e) => setRowMatEfetivoInput(e.target.value)}
                                className="w-24 rounded border border-amber-300 bg-white px-2 py-1 text-right font-mono text-xs font-semibold tabular-nums focus:border-blue-600 focus:outline-none"
                              />
                            </div>
                          </div>
                        ) : (
                          <div>
                            <span className="font-semibold text-slate-900">
                              {formatCurrency(row.custoEfetivoStageTotal)}
                            </span>
                            <span className="block text-[10px] text-amber-700">
                              MO {formatCurrency(row.maoDeObraPrevista)} · Mat.{' '}
                              {formatCurrency(row.materialEfetivo)}
                            </span>
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-3 text-right font-mono tabular-nums whitespace-nowrap">
                        <span
                          className={`font-semibold ${
                            row.lucroPrevisto < 0
                              ? 'text-red-600'
                              : row.margemPct >= analysis.minViablePct
                                ? 'text-emerald-700'
                                : 'text-amber-700'
                          }`}
                        >
                          {formatCurrency(row.lucroPrevisto)} ({formatNumber(row.margemPct, 1)}%)
                        </span>
                        <span className="block text-[10px] text-slate-500">
                          MO {formatCurrency(row.lucroMoPrevisto)} · Mat.{' '}
                          {formatCurrency(row.lucroMaterialPrevisto)}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-right font-mono tabular-nums whitespace-nowrap">
                        {isEditing ? (
                          <input
                            type="number"
                            step={cfg.metaModo === 'valor' ? '100' : '0.5'}
                            min="0"
                            aria-label={`Meta de lucro ${row.nome}`}
                            value={rowMetaInput}
                            onChange={(e) => setRowMetaInput(e.target.value)}
                            className="w-24 rounded border border-blue-200 bg-white px-2 py-1 text-right font-mono text-xs font-semibold tabular-nums focus:border-blue-600 focus:outline-none"
                          />
                        ) : (
                          <div>
                            <span className="font-semibold text-blue-700">
                              {formatCurrency(row.metaLucroValor)}
                            </span>
                            <span className="block text-[11px] text-slate-500">
                              {formatNumber(row.metaLucroPct, 1)}%
                            </span>
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        {row.clienteStageTotal <= 0 ? (
                          <span className="font-medium text-slate-500">Sem orçamento</span>
                        ) : row.status === 'viavel' ? (
                          <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                            Viável
                          </span>
                        ) : row.status === 'inviavel' ? (
                          <span className="inline-flex items-center gap-1 font-semibold text-red-600">
                            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                            Inviável
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 font-semibold text-amber-700">
                            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                            Ajustar
                          </span>
                        )}
                      </td>
                      {canEdit && (
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          {isEditing ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => handleSaveRow(row)}
                                className="inline-flex items-center gap-1 rounded bg-blue-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-blue-800"
                              >
                                <Save className="h-3 w-3" />
                                Salvar
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingRowId(null)}
                                className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                                title="Cancelar"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleStartEditRow(row)}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                            >
                              <Pencil className="h-3 w-3 text-blue-700" />
                              Editar
                            </button>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-slate-200 bg-slate-50 font-semibold text-slate-900 font-mono tabular-nums">
                  <td className="px-4 py-3 font-sans">Total Consolidado da Obra</td>
                  <td className="px-3 py-3 text-right whitespace-nowrap">
                    {formatCurrency(analysis.custoTotalDaObra)}
                  </td>
                  <td className="px-3 py-3 text-right whitespace-nowrap text-blue-700">
                    {formatCurrency(analysis.totalClienteMoMaterial)}
                  </td>
                  <td className="px-3 py-3 text-right whitespace-nowrap text-amber-700">
                    {formatCurrency(analysis.custoEfetivoTotal)}
                  </td>
                  <td
                    className={`px-3 py-3 text-right whitespace-nowrap ${
                      analysis.lucroPrevistoTotal >= 0 ? 'text-emerald-700' : 'text-red-600'
                    }`}
                  >
                    {formatCurrency(analysis.lucroPrevistoTotal)} (
                    {formatNumber(analysis.margemLucroTotalPct, 1)}%)
                  </td>
                  <td className="px-3 py-3 text-right whitespace-nowrap text-blue-700">
                    {formatCurrency(analysis.targetTotalValor)} (
                    {formatNumber(analysis.targetTotalPct, 1)}%)
                  </td>
                  <td
                    className={`px-3 py-3 font-sans whitespace-nowrap ${
                      analysis.laborStatus === 'viavel' && analysis.pricingStatus === 'correta'
                        ? 'text-emerald-700'
                        : analysis.laborStatus === 'inviavel' ||
                            analysis.pricingStatus === 'deficit'
                          ? 'text-red-600'
                          : 'text-amber-700'
                    }`}
                  >
                    {analysis.laborStatus === 'viavel' && analysis.pricingStatus === 'correta'
                      ? 'Viável'
                      : analysis.laborStatus === 'inviavel' ||
                          analysis.pricingStatus === 'deficit'
                        ? 'Inviável'
                        : 'Ajustar'}
                  </td>
                  {canEdit && <td className="px-4 py-3" />}
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
