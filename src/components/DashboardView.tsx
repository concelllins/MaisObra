import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Calendar,
  Camera,
  CheckCircle2,
  ClipboardList,
  Edit3,
  FileSignature,
  Images,
  MessageCircle,
  Package,
  Plus,
  Ruler,
  TrendingUp,
} from 'lucide-react';
import { CriticalAlert, ObraProject, TabId, UserRole } from '../types';
import { formatCurrency, formatDateBR, formatNumber } from '../utils/format';
import {
  buildProjectPatchFromPropertyField,
  computePhysicalProgress,
  computeProjectFinancialSummary,
  computePropertyMetricsSummary,
  parseFlexibleDecimal,
  PropertyEditableField,
  roundTwo,
} from '../utils/viability';

interface DashboardViewProps {
  project: ObraProject;
  activeRole: UserRole;
  alerts: CriticalAlert[];
  canSeeFinance: boolean;
  canEditStages: boolean;
  onNavigate: (tab: TabId) => void;
  onEditProject: () => void;
  onUpdateCover: (capaUrl: string) => void;
  onUpdateProjectDetails: (patch: Partial<ObraProject>) => void;
  onOpenGallery: () => void;
  onOpenWhatsApp: (message: string) => void;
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
  alerts,
  canSeeFinance,
  canEditStages,
  onNavigate,
  onEditProject,
  onUpdateCover,
  onUpdateProjectDetails,
  onOpenGallery,
  onOpenWhatsApp,
}) => {
  const [imgError, setImgError] = useState(false);
  const [hoveredStageId, setHoveredStageId] = useState<string | null>(null);
  const [editingField, setEditingField] = useState<PropertyEditableField | null>(null);
  const [draftValue, setDraftValue] = useState('');
  const cancelEditRef = useRef(false);
  const coverInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setImgError(false);
  }, [project.capaUrl]);

  const handleCoverFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setImgError(false);
        onUpdateCover(reader.result);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const finSummary = useMemo(() => computeProjectFinancialSummary(project), [project]);

  const metrics = useMemo(() => {
    const etapas = project.etapas;
    const totalPrevistoMetragem = etapas.reduce((acc, e) => acc + e.metragemPrevista, 0);
    const totalExecutadoMetragem = etapas.reduce((acc, e) => acc + e.metragemExecutada, 0);

    const avancoFisico = computePhysicalProgress(etapas);

    const totalPerdas = project.perdas.reduce((acc, p) => acc + p.custoEstimado, 0);
    const valorEstoque = project.estoque.reduce(
      (acc, i) => acc + i.quantidadeAtual * i.custoUnitario,
      0
    );

    const metragensM2Prev =
      project.areaTotalPrevista > 0
        ? project.areaTotalPrevista
        : etapas
            .filter((e) => e.unidade === 'm²')
            .reduce((acc, e) => acc + e.metragemPrevista, 0);

    const metragensM2Exec = etapas
      .filter((e) => e.unidade === 'm²')
      .reduce((acc, e) => acc + e.metragemExecutada, 0);

    return {
      avancoFisico,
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
      metragensM2Prev,
      metragensM2Exec,
      totalPrevistoMetragem,
      totalExecutadoMetragem,
    };
  }, [project, finSummary]);

  const stageChartRows = useMemo(() => {
    return finSummary.stageExecutionRows.map((row) => ({
      id: row.id,
      shortCode: row.shortCode,
      nome: row.nome,
      orcado: row.orcado,
      pago: row.pago,
      emAberto: row.emAberto,
      realizado: row.lancado,
      acumulado: row.acumuladoPago,
      acumuladoLancado: row.acumuladoLancado,
      pctFisico: row.pctFisico,
      pctFinanceiro: Math.min(150, row.pctPago),
      pctLancado: Math.min(150, row.pctLancado),
      metragemExec: row.metragemExec,
      metragemPrev: row.metragemPrev,
      unidade: row.unidade,
    }));
  }, [finSummary.stageExecutionRows]);

  const totalPagoEtapas = useMemo(
    () => stageChartRows.reduce((acc, s) => acc + s.pago, 0),
    [stageChartRows]
  );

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

  const previewValues = useMemo(() => {
    const computeRestante = (basePrevisto: number, prejuizoVal: number) =>
      roundTwo(
        (finSummary.todasEtapasOrcadas ? finSummary.sumEtapasOrcado : basePrevisto) +
          prejuizoVal -
          finSummary.totalPago
      );

    if (!editingField) {
      return {
        area: metragemImovel,
        total: valorTotalPrevistoImovel,
        prejuizoManual: custosAdicionais,
        prejuizoTotal: totalPrejuizo,
        custoTotal: custoTotalDaObra,
        custoTotalEfetivo,
        restanteParaTermino: finSummary.valorRestanteObra,
        m2: valorPorM2Acabado,
        moM2: valorM2MoContrato,
        moTotal: maoDeObraContratoTotal,
      };
    }
    const parsed = roundTwo(parseFlexibleDecimal(draftValue));
    if (editingField === 'prejuizo') {
      const nextPrejuizoTotal = roundTwo(prejuizoPerdasTotal + parsed);
      return {
        area: metragemImovel,
        total: valorTotalPrevistoImovel,
        prejuizoManual: parsed,
        prejuizoTotal: nextPrejuizoTotal,
        custoTotal: roundTwo(valorTotalPrevistoImovel + nextPrejuizoTotal),
        custoTotalEfetivo: roundTwo(
          maoDeObraContratoTotal + finSummary.custoTotalMateriais + nextPrejuizoTotal
        ),
        restanteParaTermino: computeRestante(valorTotalPrevistoImovel, nextPrejuizoTotal),
        m2: valorPorM2Acabado,
        moM2: valorM2MoContrato,
        moTotal: maoDeObraContratoTotal,
      };
    }
    if (editingField === 'area') {
      const nextArea = parsed;
      const nextTotal =
        valorTotalPrevistoImovel > 0
          ? valorTotalPrevistoImovel
          : nextArea > 0 && valorPorM2Acabado > 0
            ? roundTwo(nextArea * valorPorM2Acabado)
            : 0;
      const nextM2 = nextArea > 0 ? roundTwo(nextTotal / nextArea) : valorPorM2Acabado;
      const nextMoTotal =
        maoDeObraContratoTotal > 0
          ? maoDeObraContratoTotal
          : nextArea > 0 && valorM2MoContrato > 0
            ? roundTwo(nextArea * valorM2MoContrato)
            : 0;
      const nextMoM2 = nextArea > 0 ? roundTwo(nextMoTotal / nextArea) : valorM2MoContrato;
      return {
        area: nextArea,
        total: nextTotal,
        prejuizoManual: custosAdicionais,
        prejuizoTotal: totalPrejuizo,
        custoTotal: roundTwo(nextTotal + totalPrejuizo),
        custoTotalEfetivo: roundTwo(
          nextMoTotal + finSummary.custoTotalMateriais + totalPrejuizo
        ),
        restanteParaTermino: computeRestante(nextTotal, totalPrejuizo),
        m2: nextM2,
        moM2: nextMoM2,
        moTotal: nextMoTotal,
      };
    }
    if (editingField === 'total') {
      const nextTotal = parsed;
      const nextM2 =
        metragemImovel > 0 ? roundTwo(nextTotal / metragemImovel) : valorPorM2Acabado;
      return {
        area: metragemImovel,
        total: nextTotal,
        prejuizoManual: custosAdicionais,
        prejuizoTotal: totalPrejuizo,
        custoTotal: roundTwo(nextTotal + totalPrejuizo),
        custoTotalEfetivo,
        restanteParaTermino: computeRestante(nextTotal, totalPrejuizo),
        m2: nextM2,
        moM2: valorM2MoContrato,
        moTotal: maoDeObraContratoTotal,
      };
    }
    if (editingField === 'm2') {
      const nextM2 = parsed;
      const nextTotal =
        metragemImovel > 0 ? roundTwo(metragemImovel * nextM2) : valorTotalPrevistoImovel;
      return {
        area: metragemImovel,
        total: nextTotal,
        prejuizoManual: custosAdicionais,
        prejuizoTotal: totalPrejuizo,
        custoTotal: roundTwo(nextTotal + totalPrejuizo),
        custoTotalEfetivo,
        restanteParaTermino: computeRestante(nextTotal, totalPrejuizo),
        m2: nextM2,
        moM2: valorM2MoContrato,
        moTotal: maoDeObraContratoTotal,
      };
    }
    const nextMoM2 = parsed;
    const nextMoTotal =
      metragemImovel > 0 ? roundTwo(metragemImovel * nextMoM2) : maoDeObraContratoTotal;
    return {
      area: metragemImovel,
      total: valorTotalPrevistoImovel,
      prejuizoManual: custosAdicionais,
      prejuizoTotal: totalPrejuizo,
      custoTotal: custoTotalDaObra,
      custoTotalEfetivo: roundTwo(
        nextMoTotal + finSummary.custoTotalMateriais + totalPrejuizo
      ),
      restanteParaTermino: finSummary.valorRestanteObra,
      m2: valorPorM2Acabado,
      moM2: nextMoM2,
      moTotal: nextMoTotal,
    };
  }, [
    editingField,
    draftValue,
    metragemImovel,
    valorTotalPrevistoImovel,
    custosAdicionais,
    prejuizoPerdasTotal,
    totalPrejuizo,
    custoTotalDaObra,
    custoTotalEfetivo,
    finSummary.custoTotalMateriais,
    finSummary.todasEtapasOrcadas,
    finSummary.sumEtapasOrcado,
    finSummary.totalPago,
    finSummary.valorRestanteObra,
    valorPorM2Acabado,
    valorM2MoContrato,
    maoDeObraContratoTotal,
  ]);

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
${canSeeFinance ? `Valor Total Previsto: ${formatCurrency(valorTotalPrevistoImovel)}${totalPrejuizo > 0 ? ` · Prejuízo: ${formatCurrency(totalPrejuizo)}` : ''} · Custo Total da Obra: ${formatCurrency(custoTotalDaObra)} · Custo Total Efetivo: ${formatCurrency(custoTotalEfetivo)} · Valores Pagos: ${formatCurrency(metrics.totalPago)} · Restante para Término: ${formatCurrency(metrics.valorRestanteObra)}\n` : ''}Etapas cadastradas: ${project.etapas.length} · Fotos registradas: ${project.fotos.length}
Atualizado em ${formatDateBR(new Date().toISOString())}`;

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
                <img
                  src={project.capaUrl}
                  alt={`Obra ${project.nome}`}
                  referrerPolicy="no-referrer"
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
                    {formatNumber(metrics.metragensM2Prev)} m²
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
              {formatNumber(metrics.metragensM2Prev)} m²
            </p>
            <p className="mt-2 text-xs text-slate-500 tabular-nums">
              Metragem executada: {formatNumber(metrics.metragensM2Exec)} m²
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
                        {etp.unidade === 'm²'
                          ? `${formatNumber(etp.metragemExecutada)} / ${formatNumber(etp.metragemPrevista)} m²`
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

  return (
    <div className="space-y-6">
      {/* Project Header Banner */}
      <section id="sec-dash-resumo" className="overflow-hidden rounded-2xl border border-slate-200 bg-white scroll-mt-20">
        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
          <div className="relative min-h-[236px] lg:h-auto lg:col-span-4 bg-slate-900">
            <input
              ref={coverInputRef}
              type="file"
              accept="image/*"
              onChange={handleCoverFileChange}
              className="hidden"
              aria-label="Selecionar foto real da obra"
            />
            {!imgError && project.capaUrl ? (
              <img
                src={project.capaUrl}
                alt={`Canteiro da obra ${project.nome}`}
                referrerPolicy="no-referrer"
                onError={() => setImgError(true)}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full w-full flex-col items-center justify-center bg-slate-100 p-6 text-slate-400">
                <Ruler className="h-8 w-8 mb-2" />
                <span className="text-xs font-medium text-slate-500">{project.nome}</span>
              </div>
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/40 to-transparent" />
            <div className="absolute bottom-4 left-4 right-4 text-white space-y-2.5">
              <div>
                <p className="text-[11px] font-medium text-slate-300">
                  {activeRole === 'gestor'
                    ? 'Portal do Gestor'
                    : activeRole === 'construtor'
                      ? 'Portal do Construtor'
                      : 'Portal do Cliente'}
                </p>
                <p className="text-sm font-semibold truncate">{project.nome}</p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {canEditStages && (
                  <button
                    type="button"
                    onClick={() => coverInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-white/95 px-3 py-1.5 text-xs font-semibold text-slate-900 shadow-sm transition-colors hover:bg-white whitespace-nowrap shrink-0"
                  >
                    <Camera className="h-3.5 w-3.5 text-blue-700" />
                    Alterar foto
                  </button>
                )}
                <button
                  type="button"
                  onClick={onOpenGallery}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/30 bg-slate-950/75 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur-sm transition-colors hover:bg-slate-950 whitespace-nowrap shrink-0"
                >
                  <Images className="h-3.5 w-3.5" />
                  Galeria de fotos ({(project.galeriaFotos || []).length})
                </button>
              </div>
            </div>
          </div>

          <div className="flex flex-col justify-between p-6 lg:col-span-8">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div className="space-y-1">
                <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-slate-900 text-balance">
                  {project.nome}
                </h1>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                  <span>{project.endereco || 'Endereço não informado'}</span>
                  <span aria-hidden="true">·</span>
                  <span>Cliente: {project.clienteNome || 'A definir'}</span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">
                    Prazo: {formatDateBR(project.dataInicio)} – {formatDateBR(project.dataPrevisaoFim)}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => onOpenWhatsApp(summaryWhatsAppMessage)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-800 transition-colors hover:bg-emerald-100 whitespace-nowrap shrink-0"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  Enviar resumo WhatsApp
                </button>
                {canEditStages && (
                  <button
                    type="button"
                    onClick={onEditProject}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    Editar Obra
                  </button>
                )}
              </div>
            </div>

            {needsInitialSetup ? (
              <div className="mt-5 flex flex-col gap-3 rounded-lg border border-blue-200 bg-blue-50/70 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-sm font-semibold text-slate-900">
                    Aponte os valores e metragens iniciais da sua obra
                  </p>
                  <p className="text-xs text-slate-600 mt-0.5">
                    Defina área prevista (m²), orçamento (R$) e cadastre suas etapas editáveis para os gráficos e indicadores calcularem em tempo real.
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={onEditProject}
                    className="rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-800 whitespace-nowrap shrink-0"
                  >
                    Informar Metragem e Orçamento
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('cronograma')}
                    className="rounded-lg border border-blue-200 bg-white px-3.5 py-2 text-xs font-semibold text-blue-800 hover:bg-blue-50 whitespace-nowrap shrink-0"
                  >
                    + Criar Etapas
                  </button>
                </div>
              </div>
            ) : (
              <div className="mt-5 grid grid-cols-2 gap-4 border-t border-slate-100 pt-4 sm:grid-cols-4">
                <div>
                  <span className="text-xs text-slate-500">Responsável Técnico</span>
                  <p className="mt-0.5 text-sm font-medium text-slate-900 truncate">
                    {project.responsavelTecnico || 'Não informado'}
                  </p>
                </div>
                <div>
                  <span className="text-xs text-slate-500">Área Prevista</span>
                  <p className="mt-0.5 font-mono text-sm font-semibold text-slate-900 tabular-nums">
                    {formatNumber(metrics.metragensM2Prev)} m²
                  </p>
                </div>
                <div>
                  <span className="text-xs text-slate-500">Etapas Ativas</span>
                  <p className="mt-0.5 font-mono text-sm font-semibold text-slate-900 tabular-nums">
                    {project.etapas.length} etapas
                  </p>
                </div>
                <div>
                  <span className="text-xs text-slate-500">Assinaturas Pendentes</span>
                  <p className="mt-0.5 font-mono text-sm font-semibold text-slate-900 tabular-nums">
                    {project.assinaturas.filter((a) => a.status === 'pendente').length} docs
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* 4-Column KPI Strip */}
      <section id="sec-dash-kpis" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4 scroll-mt-20">
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span className="font-medium">Avanço Físico Total</span>
            <TrendingUp className="h-4 w-4 text-blue-700" />
          </div>
          <p className="mt-2.5 font-mono text-2xl sm:text-[26px] font-semibold tracking-tight text-slate-900 tabular-nums">
            {formatNumber(metrics.avancoFisico, 1)}%
          </p>
          <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full bg-blue-700 transition-all duration-300"
              style={{ width: `${Math.min(100, metrics.avancoFisico)}%` }}
            />
          </div>
          <p className="mt-2.5 text-xs text-slate-500 tabular-nums">
            {project.etapas.filter((e) => e.status === 'concluida').length} de {project.etapas.length} etapas concluídas
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span className="font-medium">Metragem do Imóvel</span>
              <Ruler className="h-4 w-4 text-slate-600" />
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
                  <p className="text-[10px] text-red-700 tabular-nums">
                    + Prejuízo ({formatCurrency(previewValues.prejuizoTotal)}) = {formatCurrency(previewValues.custoTotal)}
                  </p>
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
          <div className="rounded-2xl border border-slate-200 bg-white p-5 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span className="font-medium">Custo Total Efetivo</span>
                <span
                  className={`text-xs font-medium tabular-nums ${
                    metrics.valorRestanteObra < 0 ? 'text-red-600' : 'text-emerald-700'
                  }`}
                >
                  {formatNumber(metrics.pctPago, 1)}% pago
                </span>
              </div>
              <p className="mt-2.5 font-mono text-2xl sm:text-[26px] font-semibold tracking-tight text-slate-900 tabular-nums">
                {formatCurrency(previewValues.custoTotalEfetivo)}
              </p>
              <p className="mt-1 text-xs font-medium text-slate-600">
                Mão de Obra + Materiais + Prejuízo (etapas)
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
                    <span>Perdas / Retrabalhos:</span>
                    <span className="font-medium text-red-700">
                      {formatCurrency(prejuizoPerdasTotal)}
                    </span>
                  </div>
                )}
                <div className="flex items-center justify-between gap-2">
                  <span>Prejuízo extra (+):</span>
                  {canEditStages ? (
                    <div className="flex items-center rounded border border-slate-200 bg-slate-50 px-2 py-0.5 focus-within:border-blue-600 focus-within:bg-white max-w-[140px]">
                      <span className="mr-1 font-mono text-[11px] text-slate-500">R$</span>
                      <input
                        type="text"
                        inputMode="decimal"
                        aria-label="Prejuízo adicional da obra"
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
                        className="w-full min-w-0 bg-transparent text-right font-mono text-xs font-semibold text-red-700 tabular-nums focus:outline-none"
                      />
                    </div>
                  ) : (
                    <span className="font-medium text-red-700">
                      {formatCurrency(custosAdicionais)}
                    </span>
                  )}
                </div>

                <div className="border-t border-slate-100 pt-1.5 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span>Custo Total (Previsto + Prejuízo):</span>
                    <span className="font-semibold text-slate-900">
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
                  {finSummary.todasEtapasOrcadas &&
                    Math.abs(finSummary.diferencaEtapasVsPrevisto) >= 0.01 && (
                      <p className="text-[10px] text-blue-700">
                        Base etapas ({finSummary.totalEtapasCount}/{finSummary.totalEtapasCount}):{' '}
                        {formatCurrency(finSummary.sumEtapasOrcado)} (
                        {finSummary.diferencaEtapasVsPrevisto > 0 ? '+' : ''}
                        {formatCurrency(finSummary.diferencaEtapasVsPrevisto)} vs previsto)
                      </p>
                    )}
                  {finSummary.outrosCustosObra > 0 && (
                    <p className="text-[10px] text-slate-400">
                      Outros custos ({formatCurrency(finSummary.outrosCustosObra)}) inclusos no Previsto
                    </p>
                  )}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('financeiro')}
              className="mt-2.5 inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-800"
            >
              Abrir controle financeiro <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : (
          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span className="font-medium">Registros no Diário (RDO)</span>
              <ClipboardList className="h-4 w-4 text-slate-600" />
            </div>
            <p className="mt-2.5 font-mono text-2xl sm:text-[26px] font-semibold tracking-tight text-slate-900 tabular-nums">
              {project.diarios.length} dias
            </p>
            <p className="mt-3 text-xs text-slate-500">
              Fotos em campo: <span className="font-medium text-slate-700 tabular-nums">{project.fotos.length}</span>
            </p>
            <button
              type="button"
              onClick={() => onNavigate('diario')}
              className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-800"
            >
              Registrar diário de obra <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span className="font-medium">Perdas & Estoque</span>
            <Package className="h-4 w-4 text-amber-600" />
          </div>
          <p className="mt-2.5 font-mono text-2xl sm:text-[26px] font-semibold tracking-tight text-slate-900 tabular-nums">
            {formatCurrency(metrics.totalPerdas)}
          </p>
          <p className="mt-3 text-xs text-slate-500 tabular-nums">
            {project.perdas.length} ocorrências · Estoque:{' '}
            <span className="font-medium text-slate-700">{formatCurrency(metrics.valorEstoque)}</span>
          </p>
          <button
            type="button"
            onClick={() => onNavigate('perdas')}
            className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-800"
          >
            Analisar perdas e retrabalhos <ArrowUpRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </section>

      {/* Main Analytics + Critical Alerts Grid */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Stage Performance X,Y Chart */}
        <div id="sec-dash-chart" className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-7 flex flex-col justify-between scroll-mt-20">
          <div className="border-b border-slate-100 pb-4 space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Desempenho por Etapa (Gráfico X, Y)
                </h2>
                <p className="text-xs text-slate-500">
                  {canSeeFinance
                    ? 'Eixo X: Etapas · Eixo Y (esq.): Evolução (%) · Eixo Y (dir.): Valor Gasto (R$)'
                    : 'Eixo X: Etapas da obra · Eixo Y: Evolução (%)'}
                </p>
              </div>

              {canSeeFinance ? (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-right shrink-0">
                  <span className="block text-[11px] font-semibold text-emerald-800">
                    Valores Pagos Acumulados
                  </span>
                  <span className="block font-mono text-base sm:text-lg font-bold text-emerald-700 tabular-nums">
                    {formatCurrency(metrics.totalPago)}
                  </span>
                  <span className="block font-mono text-[11px] text-slate-600 tabular-nums">
                    {finSummary.geralExecution.pago > 0
                      ? `Etapas: ${formatCurrency(totalPagoEtapas)} · Geral: ${formatCurrency(finSummary.geralExecution.pago)} · `
                      : ''}
                    {formatNumber(metrics.pctPago, 1)}% pago do custo total
                  </span>
                  {metrics.totalEmAberto > 0 && (
                    <span className="block font-mono text-[11px] text-amber-700 tabular-nums">
                      Em aberto: {formatCurrency(metrics.totalEmAberto)} · Lançado:{' '}
                      {formatCurrency(metrics.totalGasto)} ({formatNumber(metrics.avancoFinanceiro, 1)}%)
                    </span>
                  )}
                  <span className="block font-mono text-[11px] text-blue-700 tabular-nums">
                    Custo Total de Mão de Obra: {formatCurrency(finSummary.custoTotalMaoDeObra)} ({formatNumber(finSummary.percentualMaoDeObra, 1)}%)
                  </span>
                  <span className="block font-mono text-[11px] text-slate-700 tabular-nums">
                    Custo Total de Materiais: {formatCurrency(finSummary.custoTotalMateriais)} ({formatNumber(finSummary.percentualMateriais, 1)}%)
                  </span>
                </div>
              ) : (
                <div className="rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-2 text-right shrink-0">
                  <span className="block text-[11px] font-semibold text-blue-800">
                    Avanço Total Acumulado
                  </span>
                  <span className="block font-mono text-base sm:text-lg font-bold text-blue-700 tabular-nums">
                    {formatNumber(metrics.avancoFisico, 1)}%
                  </span>
                  <span className="block font-mono text-[11px] text-slate-600 tabular-nums">
                    {formatNumber(metrics.totalExecutadoMetragem)} /{' '}
                    {formatNumber(metrics.totalPrevistoMetragem)} unid.
                  </span>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3 text-[11px] font-medium text-slate-600">
                <span className="inline-flex items-center gap-1.5">
                  <span className="inline-block h-2.5 w-2.5 rounded-full bg-blue-700" />
                  Físico (%)
                </span>
                {canSeeFinance && (
                  <>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="inline-block h-2.5 w-2.5 rounded-full bg-amber-600" />
                      Financeiro Pago (%)
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="inline-block h-2.5 w-2.5 rounded-sm border border-emerald-600 bg-emerald-500/30" />
                      Pago na Etapa (R$)
                    </span>
                    {metrics.totalEmAberto > 0 && (
                      <span className="inline-flex items-center gap-1.5">
                        <span className="inline-block h-2.5 w-2.5 rounded-sm border border-amber-500 bg-amber-400/40" />
                        Em aberto (R$)
                      </span>
                    )}
                  </>
                )}
              </div>
              <button
                type="button"
                onClick={() => onNavigate('cronograma')}
                className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                Gerenciar etapas
              </button>
            </div>
          </div>

          {stageChartRows.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <Calendar className="h-8 w-8 text-slate-300 mb-3" />
              <p className="text-sm font-medium text-slate-800">Nenhuma etapa cadastrada ainda</p>
              <p className="mt-1 max-w-sm text-xs text-slate-500">
                Crie etapas editáveis com a metragem prevista e o orçamento para acompanhar o gráfico X, Y de desempenho.
              </p>
              {canEditStages && (
                <button
                  type="button"
                  onClick={() => onNavigate('cronograma')}
                  className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Adicionar Primeira Etapa
                </button>
              )}
            </div>
          ) : (
            (() => {
              const items = stageChartRows;
              const maxY = Math.max(
                100,
                canSeeFinance ? Math.ceil(Math.max(...items.map((i) => i.pctFinanceiro)) / 25) * 25 : 100
              );
              const rawMaxSpent = Math.max(...items.map((i) => i.realizado), 0);
              const rawRefSpent =
                rawMaxSpent > 0 ? rawMaxSpent : Math.max(1000, ...items.map((i) => i.orcado));
              const maxSpent = niceCurrencyMax(rawRefSpent);

              const svgW = 640;
              const svgH = 276;
              const padLeft = 44;
              const padRight = canSeeFinance ? 66 : 18;
              const padTop = 22;
              const padBottom = 40;
              const plotW = svgW - padLeft - padRight;
              const plotH = svgH - padTop - padBottom;
              const stepW = plotW / Math.max(1, items.length);
              const barW = Math.min(24, Math.max(10, stepW * 0.52));

              const getX = (idx: number) => padLeft + stepW * (idx + 0.5);
              const getY = (val: number) =>
                padTop + plotH - (Math.min(maxY, Math.max(0, val)) / maxY) * plotH;
              const getYSpent = (spent: number) =>
                padTop + plotH - (Math.min(maxSpent, Math.max(0, spent)) / maxSpent) * plotH;

              const physPts = items.map((it, idx) => `${getX(idx)},${getY(it.pctFisico)}`).join(' ');
              const finPts = items.map((it, idx) => `${getX(idx)},${getY(it.pctFinanceiro)}`).join(' ');
              const physAreaPts =
                items.length > 0
                  ? `${getX(0)},${padTop + plotH} ${physPts} ${getX(items.length - 1)},${padTop + plotH}`
                  : '';

              const activeRow = items.find((i) => i.id === hoveredStageId) ?? items[0];

              return (
                <div className="mt-4 space-y-3">
                  {activeRow && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs">
                      <span className="font-semibold text-slate-900 truncate max-w-full sm:max-w-[44%]">
                        {activeRow.nome}
                      </span>
                      <div className="flex flex-wrap items-center gap-3 font-mono tabular-nums text-slate-700">
                        <span className="text-blue-700">
                          Físico: <strong>{formatNumber(activeRow.pctFisico, 0)}%</strong>{' '}
                          ({formatNumber(activeRow.metragemExec)}/{formatNumber(activeRow.metragemPrev)}{' '}
                          {activeRow.unidade})
                        </span>
                        {canSeeFinance && (
                          <>
                            <span className="text-emerald-700">
                              Pago: <strong>{formatCurrency(activeRow.pago)}</strong>
                            </span>
                            {activeRow.emAberto > 0 && (
                              <span className="text-amber-700">
                                Em aberto: <strong>{formatCurrency(activeRow.emAberto)}</strong>
                              </span>
                            )}
                            <span className="text-slate-600">
                              Acum. Pago: <strong>{formatCurrency(activeRow.acumulado)}</strong>
                            </span>
                            <span className="text-amber-700">
                              Orçado: {formatCurrency(activeRow.orcado)} ({formatNumber(activeRow.pctFinanceiro, 0)}%)
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  )}

                  <div className="w-full overflow-x-auto">
                    <svg
                      viewBox={`0 0 ${svgW} ${svgH}`}
                      className="w-full min-w-[440px] h-68 overflow-visible select-none"
                      role="img"
                      aria-label="Gráfico X,Y de desempenho físico, financeiro e valor gasto por etapa"
                    >
                      {/* Y Gridlines & Ticks (Left: % | Right: Valor Gasto R$) */}
                      {[0, 0.25, 0.5, 0.75, 1].map((t) => {
                        const valPct = Math.round(maxY * (1 - t));
                        const valSpent = Math.round(maxSpent * (1 - t));
                        const y = padTop + plotH * t;
                        return (
                          <g key={t}>
                            <line
                              x1={padLeft}
                              y1={y}
                              x2={svgW - padRight}
                              y2={y}
                              className="text-slate-200"
                              stroke="currentColor"
                              strokeWidth="1"
                              strokeDasharray={t === 1 ? undefined : '3 3'}
                            />
                            <text
                              x={padLeft - 8}
                              y={y + 4}
                              textAnchor="end"
                              className="fill-current text-slate-500 font-mono text-[10px]"
                            >
                              {valPct}%
                            </text>
                            {canSeeFinance && (
                              <text
                                x={svgW - padRight + 8}
                                y={y + 4}
                                textAnchor="start"
                                className="fill-current text-emerald-700 font-mono text-[10px]"
                              >
                                {formatCompactBRL(valSpent)}
                              </text>
                            )}
                          </g>
                        );
                      })}

                      {/* Axes (Left Y, Bottom X, Right Y) */}
                      <line
                        x1={padLeft}
                        y1={padTop}
                        x2={padLeft}
                        y2={padTop + plotH}
                        className="text-slate-300"
                        stroke="currentColor"
                        strokeWidth="1.2"
                      />
                      <line
                        x1={padLeft}
                        y1={padTop + plotH}
                        x2={svgW - padRight}
                        y2={padTop + plotH}
                        className="text-slate-300"
                        stroke="currentColor"
                        strokeWidth="1.2"
                      />
                      {canSeeFinance && (
                        <line
                          x1={svgW - padRight}
                          y1={padTop}
                          x2={svgW - padRight}
                          y2={padTop + plotH}
                          className="text-slate-300"
                          stroke="currentColor"
                          strokeWidth="1.2"
                        />
                      )}

                      {/* Valor Pago + Em Aberto (R$) Stacked Bars per Stage */}
                      {canSeeFinance &&
                        items.map((it, idx) => {
                          const cx = getX(idx);
                          const yPago = getYSpent(it.pago);
                          const barHPago = Math.max(0, padTop + plotH - yPago);
                          const yTotal = getYSpent(it.realizado);
                          const barHOpen = Math.max(0, yPago - yTotal);
                          const isHovered = activeRow?.id === it.id;
                          const showBarLabel =
                            it.realizado > 0 && (isHovered || items.length <= 8);

                          return (
                            <g key={`bar-${it.id}`}>
                              {barHPago > 0 && (
                                <>
                                  <rect
                                    x={cx - barW / 2}
                                    y={yPago}
                                    width={barW}
                                    height={barHPago}
                                    rx={2}
                                    fill="#059669"
                                    fillOpacity={isHovered ? 0.38 : 0.22}
                                  />
                                  <line
                                    x1={cx - barW / 2}
                                    y1={yPago}
                                    x2={cx + barW / 2}
                                    y2={yPago}
                                    stroke="#059669"
                                    strokeWidth={isHovered ? 2.2 : 1.5}
                                  />
                                </>
                              )}
                              {barHOpen > 0 && (
                                <rect
                                  x={cx - barW / 2}
                                  y={yTotal}
                                  width={barW}
                                  height={barHOpen}
                                  rx={2}
                                  fill="#f59e0b"
                                  fillOpacity={isHovered ? 0.45 : 0.28}
                                />
                              )}
                              {showBarLabel && (
                                <text
                                  x={cx}
                                  y={Math.max(padTop + 10, yTotal - 5)}
                                  textAnchor="middle"
                                  className="fill-current font-mono text-[9px] font-semibold text-emerald-700"
                                >
                                  {formatCompactBRL(it.pago > 0 ? it.pago : it.realizado)}
                                </text>
                              )}
                            </g>
                          );
                        })}

                      {/* Soft Area Under Physical Curve */}
                      {items.length > 1 && (
                        <polygon points={physAreaPts} fill="#1d4ed8" fillOpacity={0.07} />
                      )}

                      {/* Hover Column Highlight & X-Axis Labels */}
                      {items.map((it, idx) => {
                        const cx = getX(idx);
                        const isHovered = activeRow?.id === it.id;
                        return (
                          <g key={`x-${it.id}`}>
                            {isHovered && (
                              <line
                                x1={cx}
                                y1={padTop}
                                x2={cx}
                                y2={padTop + plotH}
                                stroke="#1d4ed8"
                                strokeOpacity={0.25}
                                strokeWidth="1.5"
                                strokeDasharray="3 3"
                              />
                            )}
                            <text
                              x={cx}
                              y={padTop + plotH + 16}
                              textAnchor="middle"
                              className={`font-mono text-[10px] ${
                                isHovered
                                  ? 'fill-current text-blue-700 font-bold'
                                  : 'fill-current text-slate-500'
                              }`}
                            >
                              {it.shortCode}
                            </text>
                          </g>
                        );
                      })}

                      {/* Finance (%) X,Y Dashed Line */}
                      {canSeeFinance && items.length > 1 && (
                        <polyline
                          fill="none"
                          stroke="#d97706"
                          strokeWidth="1.9"
                          strokeDasharray="5 3"
                          points={finPts}
                        />
                      )}

                      {/* Physical (%) X,Y Solid Line */}
                      {items.length > 1 && (
                        <polyline
                          fill="none"
                          stroke="#1d4ed8"
                          strokeWidth="2.5"
                          points={physPts}
                        />
                      )}

                      {/* Interactive Points */}
                      {items.map((it, idx) => {
                        const cx = getX(idx);
                        const cyPhys = getY(it.pctFisico);
                        const cyFin = getY(it.pctFinanceiro);
                        const isHovered = activeRow?.id === it.id;
                        return (
                          <g
                            key={`pt-${it.id}`}
                            className="cursor-pointer"
                            onMouseEnter={() => setHoveredStageId(it.id)}
                            onClick={() => onNavigate('cronograma')}
                          >
                            {canSeeFinance && (
                              <circle
                                cx={cx}
                                cy={cyFin}
                                r={isHovered ? 4.5 : 3}
                                fill="#d97706"
                                stroke="#ffffff"
                                strokeWidth="1.2"
                              />
                            )}
                            <circle
                              cx={cx}
                              cy={cyPhys}
                              r={isHovered ? 6 : 4}
                              fill="#1d4ed8"
                              stroke="#ffffff"
                              strokeWidth="1.5"
                            />
                            <rect
                              x={cx - stepW / 2}
                              y={padTop}
                              width={stepW}
                              height={plotH + 22}
                              fill="transparent"
                            >
                              <title>
                                {`${it.nome}: Físico ${formatNumber(it.pctFisico, 0)}%${
                                  canSeeFinance
                                    ? ` | Pago: ${formatCurrency(it.pago)}${
                                        it.emAberto > 0
                                          ? ` | Em aberto: ${formatCurrency(it.emAberto)}`
                                          : ''
                                      } | Orçado: ${formatCurrency(it.orcado)} (${formatNumber(it.pctFinanceiro, 0)}%)`
                                    : ''
                                }`}
                              </title>
                            </rect>
                          </g>
                        );
                      })}

                      <text
                        x={padLeft + plotW / 2}
                        y={svgH - 5}
                        textAnchor="middle"
                        className="fill-current text-slate-500 text-[10px] font-semibold"
                      >
                        Eixo X — Etapas da Obra (passe o mouse para detalhes ou clique para abrir)
                      </text>
                    </svg>
                  </div>
                </div>
              );
            })()
          )}
        </div>

        {/* Critical Push Alerts & Quick Shortcuts */}
        <div className="space-y-6 lg:col-span-5">
          <div id="sec-dash-alerts" className="rounded-xl border border-slate-200 bg-white p-6 scroll-mt-20">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Atualizações Críticas (Push)
                </h2>
                <p className="text-xs text-slate-500">
                  Monitoramento automático de prazos, estoque e orçamento
                </p>
              </div>
              <span className="font-mono text-xs font-semibold text-slate-700 tabular-nums">
                {alerts.length} alertas
              </span>
            </div>

            {alerts.length === 0 ? (
              <div className="flex items-center gap-3 py-8 text-slate-600">
                <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" />
                <div>
                  <p className="text-sm font-medium text-slate-800">Tudo sob controle no momento</p>
                  <p className="text-xs text-slate-500">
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
                    className="flex w-full items-start gap-3 py-3 text-left transition-colors hover:bg-slate-50 rounded-lg px-2 -mx-2"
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
                      <p className="text-xs font-semibold text-slate-900 truncate">{alert.titulo}</p>
                      <p className="mt-0.5 text-xs text-slate-500 line-clamp-2">{alert.mensagem}</p>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div id="sec-dash-actions" className="rounded-xl border border-slate-200 bg-white p-6 scroll-mt-20">
            <h2 className="text-base font-semibold text-slate-900">Ações Rápidas de Campo</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Acesso direto para diário, relatório fotográfico e assinaturas
            </p>
            <div className="mt-4 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => onNavigate('diario')}
                className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2.5 text-xs font-medium text-slate-800 hover:bg-slate-50"
              >
                <ClipboardList className="h-4 w-4 text-blue-700 shrink-0" />
                <span className="truncate">Diário de Obra</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('fotos')}
                className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2.5 text-xs font-medium text-slate-800 hover:bg-slate-50"
              >
                <Camera className="h-4 w-4 text-blue-700 shrink-0" />
                <span className="truncate">Relatório Fotográfico</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('assinaturas')}
                className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2.5 text-xs font-medium text-slate-800 hover:bg-slate-50"
              >
                <FileSignature className="h-4 w-4 text-blue-700 shrink-0" />
                <span className="truncate">Assinatura Digital</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('estoque')}
                className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2.5 text-xs font-medium text-slate-800 hover:bg-slate-50"
              >
                <Package className="h-4 w-4 text-blue-700 shrink-0" />
                <span className="truncate">Movimentar Estoque</span>
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
