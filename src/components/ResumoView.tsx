import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Calendar,
  CalendarOff,
  CheckCircle2,
  ClipboardList,
  PauseCircle,
  Plus,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  DiaParadoCategoria,
  DiaParadoItem,
  ObraProject,
  TabId,
} from '../types';
import { formatCurrency, formatDateBR, formatNumber, todayISO } from '../utils/format';
import {
  computePhysicalProgress,
  computeProjectFinancialSummary,
} from '../utils/viability';

interface ResumoViewProps {
  project: ObraProject;
  canSeeFinance: boolean;
  canEdit: boolean;
  onNavigate: (tab: TabId) => void;
  onAddDiaParado: (item: Omit<DiaParadoItem, 'id' | 'criadoEm'>) => void;
  onDeleteDiaParado: (id: string) => void;
}

type PeriodoFilter = 'todos' | '30d' | 'mes_atual';

const DIA_PARADO_CATEGORIAS: DiaParadoCategoria[] = [
  'Chuva / Clima',
  'Falta de Material',
  'Aguardando Projeto / Liberação',
  'Feriado / Folga',
  'Manutenção / Equipamento',
  'Outro',
];

function isDateInPeriod(isoDate: string, period: PeriodoFilter, today: string): boolean {
  if (!isoDate) return false;
  const d = isoDate.slice(0, 10);
  if (period === 'todos') return true;
  if (period === 'mes_atual') {
    return d.slice(0, 7) === today.slice(0, 7);
  }
  const target = new Date(`${d}T00:00:00`).getTime();
  const ref = new Date(`${today}T00:00:00`).getTime();
  if (Number.isNaN(target) || Number.isNaN(ref)) return true;
  const diffDays = (ref - target) / 86400000;
  return diffDays >= -1 && diffDays <= 30;
}

function formatMonthLabel(ym: string): string {
  const [y, m] = ym.split('-');
  if (!y || !m) return ym;
  return `${m}/${y.slice(2)}`;
}

export const ResumoView: React.FC<ResumoViewProps> = ({
  project,
  canSeeFinance,
  canEdit,
  onNavigate,
  onAddDiaParado,
  onDeleteDiaParado,
}) => {
  const today = todayISO();
  const [period, setPeriod] = useState<PeriodoFilter>('todos');
  const [stageFilter, setStageFilter] = useState<'todas' | 'em_andamento' | 'atrasada' | 'concluida'>('todas');
  const [faltasMode, setFaltasMode] = useState<'colaborador' | 'mes'>('colaborador');
  const [hoveredStageId, setHoveredStageId] = useState<string | null>(null);
  const [hoveredWorkMonth, setHoveredWorkMonth] = useState<string | null>(null);
  const [hoveredFaltaMonth, setHoveredFaltaMonth] = useState<string | null>(null);

  // Modal Dia Parado
  const [modalOpen, setModalOpen] = useState(false);
  const [paradoData, setParadoData] = useState(today);
  const [paradoCategoria, setParadoCategoria] = useState<DiaParadoCategoria>('Chuva / Clima');
  const [paradoEtapaId, setParadoEtapaId] = useState('');
  const [paradoMotivo, setParadoMotivo] = useState('');

  const colaboradores = project.colaboradores ?? [];
  const diasParadosExplicitos = project.diasParados ?? [];

  // 1. Etapas summary & breakdown
  const stagesData = useMemo(() => {
    const rows = project.etapas.map((etp) => {
      const pctFisico =
        etp.metragemPrevista > 0
          ? Math.min(100, (etp.metragemExecutada / etp.metragemPrevista) * 100)
          : etp.status === 'concluida'
            ? 100
            : 0;
      const isLate =
        etp.status === 'atrasada' ||
        (Boolean(etp.dataFim) && etp.dataFim < today && etp.status !== 'concluida');
      const effectiveStatus: 'concluida' | 'atrasada' | 'em_andamento' | 'nao_iniciada' =
        etp.status === 'concluida'
          ? 'concluida'
          : isLate
            ? 'atrasada'
            : etp.status === 'em_andamento' || pctFisico > 0
              ? 'em_andamento'
              : 'nao_iniciada';

      return {
        ...etp,
        pctFisico,
        effectiveStatus,
      };
    });

    const total = rows.length;
    const concluidas = rows.filter((r) => r.effectiveStatus === 'concluida').length;
    const emAndamento = rows.filter((r) => r.effectiveStatus === 'em_andamento').length;
    const atrasadas = rows.filter((r) => r.effectiveStatus === 'atrasada').length;
    const naoIniciadas = rows.filter((r) => r.effectiveStatus === 'nao_iniciada').length;

    const avancoGeral = computePhysicalProgress(project.etapas);

    return {
      rows,
      total,
      concluidas,
      emAndamento,
      atrasadas,
      naoIniciadas,
      avancoGeral,
    };
  }, [project.etapas, today]);

  const filteredStages = useMemo(() => {
    if (stageFilter === 'todas') return stagesData.rows;
    return stagesData.rows.filter((s) => s.effectiveStatus === stageFilter);
  }, [stagesData.rows, stageFilter]);

  // 2. Worked days vs Stopped days
  const workAndStopData = useMemo(() => {
    const explicitInPeriod = diasParadosExplicitos.filter((d) =>
      isDateInPeriod(d.data, period, today)
    );
    const explicitDates = new Set(explicitInPeriod.map((d) => d.data.slice(0, 10)));

    const diariosInPeriod = project.diarios.filter((d) =>
      isDateInPeriod(d.data, period, today)
    );

    const rdoByDate = new Map<
      string,
      { hasActivity: boolean; totalEfetivo: number; hasRain: boolean }
    >();

    diariosInPeriod.forEach((entry) => {
      const dateKey = entry.data.slice(0, 10);
      const team = entry.efetivoProprio + entry.efetivoTerceiro;
      const hasAct = team > 0 || entry.metragemDia > 0;
      const prev = rdoByDate.get(dateKey);
      rdoByDate.set(dateKey, {
        hasActivity: (prev?.hasActivity ?? false) || hasAct,
        totalEfetivo: Math.max(prev?.totalEfetivo ?? 0, team),
        hasRain:
          (prev?.hasRain ?? false) ||
          entry.climaManha === 'Chuvoso' ||
          entry.climaTarde === 'Chuvoso',
      });
    });

    const workedDates = new Set<string>();
    const autoStoppedDates = new Set<string>();
    let sumEfetivoWorked = 0;

    rdoByDate.forEach((info, dateKey) => {
      if (explicitDates.has(dateKey)) return;
      if (info.hasActivity) {
        workedDates.add(dateKey);
        sumEfetivoWorked += info.totalEfetivo;
      } else {
        autoStoppedDates.add(dateKey);
      }
    });

    const allStoppedDates = new Set<string>([...explicitDates, ...autoStoppedDates]);
    const workedCount = workedDates.size;
    const stoppedCount = allStoppedDates.size;
    const totalLoggedDays = workedCount + stoppedCount;
    const productivityPct = totalLoggedDays > 0 ? (workedCount / totalLoggedDays) * 100 : 0;
    const avgEfetivo = workedCount > 0 ? sumEfetivoWorked / workedCount : 0;

    // Monthly series (YYYY-MM)
    const monthMap = new Map<string, { worked: number; stopped: number }>();
    workedDates.forEach((d) => {
      const ym = d.slice(0, 7);
      const cur = monthMap.get(ym) ?? { worked: 0, stopped: 0 };
      monthMap.set(ym, { ...cur, worked: cur.worked + 1 });
    });
    allStoppedDates.forEach((d) => {
      const ym = d.slice(0, 7);
      const cur = monthMap.get(ym) ?? { worked: 0, stopped: 0 };
      monthMap.set(ym, { ...cur, stopped: cur.stopped + 1 });
    });

    const monthlySeries = Array.from(monthMap.keys())
      .sort()
      .map((ym) => ({
        ym,
        label: formatMonthLabel(ym),
        worked: monthMap.get(ym)?.worked ?? 0,
        stopped: monthMap.get(ym)?.stopped ?? 0,
      }));

    // Category breakdown for stopped days
    const catCount = new Map<string, number>();
    explicitInPeriod.forEach((d) => {
      catCount.set(d.categoria, (catCount.get(d.categoria) ?? 0) + 1);
    });
    if (autoStoppedDates.size > 0) {
      catCount.set(
        'Sem efetivo no Diário (RDO)',
        (catCount.get('Sem efetivo no Diário (RDO)') ?? 0) + autoStoppedDates.size
      );
    }

    const stoppedCategories = Array.from(catCount.entries())
      .map(([categoria, count]) => ({ categoria, count }))
      .sort((a, b) => b.count - a.count);

    const topStoppedReason = stoppedCategories[0]?.categoria ?? null;

    return {
      workedCount,
      stoppedCount,
      explicitStoppedCount: explicitInPeriod.length,
      autoStoppedCount: autoStoppedDates.size,
      totalLoggedDays,
      productivityPct,
      avgEfetivo,
      monthlySeries,
      stoppedCategories,
      topStoppedReason,
      explicitInPeriod,
      autoStoppedList: Array.from(autoStoppedDates).sort((a, b) => b.localeCompare(a)),
    };
  }, [diasParadosExplicitos, project.diarios, period, today]);

  // 3. Absences (Faltas) summary & charts
  const faltasData = useMemo(() => {
    let totalOccurrences = 0;
    let totalDiaInteiro = 0;
    let totalMeioPeriodo = 0;
    let colaboradoresComFalta = 0;

    const byMonth = new Map<string, { total: number; inteiras: number; meios: number }>();

    const byColaborador = colaboradores
      .map((col) => {
        const faltasPeriodo = (col.faltas ?? []).filter((f) =>
          isDateInPeriod(f.data, period, today)
        );
        const inteiras = faltasPeriodo.filter((f) => f.periodo !== 'meio_periodo').length;
        const meios = faltasPeriodo.filter((f) => f.periodo === 'meio_periodo').length;
        const count = faltasPeriodo.length;
        const equivDias = inteiras + meios * 0.5;

        if (count > 0) colaboradoresComFalta += 1;
        totalOccurrences += count;
        totalDiaInteiro += inteiras;
        totalMeioPeriodo += meios;

        faltasPeriodo.forEach((f) => {
          const ym = f.data.slice(0, 7);
          const cur = byMonth.get(ym) ?? { total: 0, inteiras: 0, meios: 0 };
          byMonth.set(ym, {
            total: cur.total + 1,
            inteiras: cur.inteiras + (f.periodo !== 'meio_periodo' ? 1 : 0),
            meios: cur.meios + (f.periodo === 'meio_periodo' ? 1 : 0),
          });
        });

        return {
          id: col.id,
          nome: col.nome,
          funcao: col.funcao,
          modalidade: col.modalidade,
          count,
          inteiras,
          meios,
          equivDias,
        };
      })
      .sort((a, b) => b.count - a.count || a.nome.localeCompare(b.nome));

    const faltasManuais = (project.faltasManuaisDiario ?? []).filter((f) =>
      isDateInPeriod(f.data, period, today)
    );
    const manualByName = new Map<
      string,
      { nome: string; funcao: string; inteiras: number; meios: number; count: number }
    >();
    faltasManuais.forEach((f) => {
      const isMeio = f.periodo === 'meio_periodo';
      totalOccurrences += 1;
      if (isMeio) totalMeioPeriodo += 1;
      else totalDiaInteiro += 1;

      const ym = f.data.slice(0, 7);
      const cur = byMonth.get(ym) ?? { total: 0, inteiras: 0, meios: 0 };
      byMonth.set(ym, {
        total: cur.total + 1,
        inteiras: cur.inteiras + (isMeio ? 0 : 1),
        meios: cur.meios + (isMeio ? 1 : 0),
      });

      const key = f.nome.trim().toLowerCase();
      const prevM = manualByName.get(key) ?? {
        nome: f.nome.trim(),
        funcao: f.funcao?.trim() || 'Apontamento manual (Diário)',
        inteiras: 0,
        meios: 0,
        count: 0,
      };
      manualByName.set(key, {
        ...prevM,
        inteiras: prevM.inteiras + (isMeio ? 0 : 1),
        meios: prevM.meios + (isMeio ? 1 : 0),
        count: prevM.count + 1,
      });
    });

    const manualRows = Array.from(manualByName.entries()).map(([k, m]) => ({
      id: `manual_${k}`,
      nome: m.nome,
      funcao: m.funcao,
      modalidade: 'diarista' as const,
      count: m.count,
      inteiras: m.inteiras,
      meios: m.meios,
      equivDias: m.inteiras + m.meios * 0.5,
    }));
    colaboradoresComFalta += manualRows.length;

    const mergedByColaborador = [...byColaborador, ...manualRows].sort(
      (a, b) => b.count - a.count || a.nome.localeCompare(b.nome)
    );

    const monthlySeries = Array.from(byMonth.keys())
      .sort()
      .map((ym) => ({
        ym,
        label: formatMonthLabel(ym),
        total: byMonth.get(ym)?.total ?? 0,
        inteiras: byMonth.get(ym)?.inteiras ?? 0,
        meios: byMonth.get(ym)?.meios ?? 0,
      }));

    const equivalentDays = totalDiaInteiro + totalMeioPeriodo * 0.5;
    const activeTeamCount = colaboradores.filter((c) => c.status === 'ativo').length;

    return {
      totalOccurrences,
      totalDiaInteiro,
      totalMeioPeriodo,
      equivalentDays,
      colaboradoresComFalta,
      activeTeamCount,
      byColaborador: mergedByColaborador,
      monthlySeries,
    };
  }, [colaboradores, project.faltasManuaisDiario, period, today]);

  const costSummary = useMemo(() => computeProjectFinancialSummary(project), [project]);

  // 4. Simplified Operational & Financial Snapshot
  const projectSnapshot = useMemo(() => {
    const orcamentoBase = costSummary.custoTotalDaObra;
    const totalPago = costSummary.totalPago;
    const totalEmAberto = costSummary.totalEmAberto;
    const totalLancado = costSummary.totalLancado;
    const valorRestanteObra = costSummary.valorRestanteObra;
    const pctFinanceiro = costSummary.pctPago;

    // Área prevista vem do cadastro do imóvel; medições das etapas não são acumulativas.
    const areaImovelPrev = Math.max(0, project.areaTotalPrevista || 0);
    const etapasConcluidas = project.etapas.filter((e) => e.status === 'concluida').length;

    const perdasAbertas = project.perdas.filter((p) => p.status !== 'resolvida').length;
    const totalPerdas = project.perdas.reduce((acc, p) => acc + p.custoEstimado, 0);
    const assinaturasPendentes = project.assinaturas.filter((a) => a.status === 'pendente').length;

    const endMs = project.dataPrevisaoFim
      ? new Date(`${project.dataPrevisaoFim}T00:00:00`).getTime()
      : NaN;
    const todayMs = new Date(`${today}T00:00:00`).getTime();
    const diasRestantes =
      !Number.isNaN(endMs) && !Number.isNaN(todayMs)
        ? Math.ceil((endMs - todayMs) / 86400000)
        : null;

    return {
      orcamentoBase,
      totalPago,
      totalEmAberto,
      totalLancado,
      valorRestanteObra,
      pctFinanceiro,
      areaImovelPrev,
      etapasConcluidas,
      perdasAbertas,
      totalPerdas,
      assinaturasPendentes,
      diasRestantes,
    };
  }, [project, today, costSummary]);

  const handleAddParadoSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!paradoData) return;
    onAddDiaParado({
      data: paradoData,
      categoria: paradoCategoria,
      motivo: paradoMotivo.trim() || paradoCategoria,
      etapaId: paradoEtapaId || undefined,
    });
    setParadoMotivo('');
    setParadoEtapaId('');
    setModalOpen(false);
  };

  const activeHoveredStage =
    filteredStages.find((s) => s.id === hoveredStageId) ?? filteredStages[0] ?? null;

  const activeWorkMonth =
    workAndStopData.monthlySeries.find((m) => m.ym === hoveredWorkMonth) ??
    workAndStopData.monthlySeries[workAndStopData.monthlySeries.length - 1] ??
    null;

  const activeFaltaMonth =
    faltasData.monthlySeries.find((m) => m.ym === hoveredFaltaMonth) ??
    faltasData.monthlySeries[faltasData.monthlySeries.length - 1] ??
    null;

  return (
    <div className="space-y-6">
      {/* Header + Period Filter + Primary Action */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Resumo Executivo da Obra</h1>
          <p className="text-xs text-slate-500">
            Visão simplificada de etapas, dias trabalhados, dias parados e faltas da equipe em {project.nome}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-100 p-1">
            {(
              [
                { key: 'todos', label: 'Todo período' },
                { key: 'mes_atual', label: 'Mês atual' },
                { key: '30d', label: 'Últimos 30 dias' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => setPeriod(opt.key)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  period === opt.key
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {canEdit && (
            <button
              type="button"
              onClick={() => {
                setParadoData(today);
                setModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              Registrar Dia Parado
            </button>
          )}
        </div>
      </div>

      {/* 4 Simplified Executive KPI Cards */}
      <section id="sec-resumo-kpis" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4 scroll-mt-20">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span className="font-medium">Etapas da Obra</span>
            <CheckCircle2 className="h-4 w-4 text-blue-700" />
          </div>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {formatNumber(stagesData.avancoGeral, 1)}%
          </p>
          <p className="mt-2 text-xs text-slate-500 tabular-nums">
            {stagesData.concluidas} concluída(s) · {stagesData.emAndamento} ativa(s) ·{' '}
            <span className={stagesData.atrasadas > 0 ? 'font-semibold text-red-600' : ''}>
              {stagesData.atrasadas} atrasada(s)
            </span>
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span className="font-medium">Dias Trabalhados</span>
            <ClipboardList className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-2 font-mono text-2xl font-semibold text-emerald-700 tabular-nums">
            {workAndStopData.workedCount} dia(s)
          </p>
          <p className="mt-2 text-xs text-slate-500 tabular-nums">
            {workAndStopData.avgEfetivo > 0
              ? `Média de ${formatNumber(workAndStopData.avgEfetivo, 1)} prof./dia no Diário`
              : 'Apontados com equipe ou produção'}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span className="font-medium">Dias Parados</span>
            <PauseCircle className="h-4 w-4 text-amber-600" />
          </div>
          <p className="mt-2 font-mono text-2xl font-semibold text-amber-700 tabular-nums">
            {workAndStopData.stoppedCount} dia(s)
          </p>
          <p className="mt-2 text-xs text-slate-500 truncate">
            {workAndStopData.topStoppedReason
              ? `Principal: ${workAndStopData.topStoppedReason}`
              : 'Sem paralisações registradas'}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span className="font-medium">Faltas da Equipe</span>
            <CalendarOff className="h-4 w-4 text-red-600" />
          </div>
          <p className="mt-2 font-mono text-2xl font-semibold text-red-600 tabular-nums">
            {faltasData.totalOccurrences} falta(s)
          </p>
          <p className="mt-2 text-xs text-slate-500 tabular-nums">
            {formatNumber(faltasData.equivalentDays, 1)} dia(s) equiv. · {faltasData.colaboradoresComFalta} colaborador(es)
          </p>
        </div>
      </section>

      {/* Main 2x2 Charts Grid */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* CHART 1: Etapas da Obra */}
        <div id="sec-resumo-etapas" className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-6 flex flex-col justify-between space-y-4 scroll-mt-20">
          <div className="space-y-3 border-b border-slate-100 pb-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Gráfico de Etapas e Avanço Físico
                </h2>
                <p className="text-xs text-slate-500">
                  Situação das {stagesData.total} etapas e percentual executado
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('cronograma')}
                className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-800 whitespace-nowrap shrink-0"
              >
                Abrir cronograma <ArrowUpRight className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Stacked Stage Status Proportion Bar */}
            {stagesData.total > 0 && (
              <div className="space-y-2">
                <div className="flex h-2.5 w-full overflow-hidden rounded bg-slate-100">
                  {stagesData.concluidas > 0 && (
                    <div
                      className="bg-emerald-600 transition-all"
                      style={{ width: `${(stagesData.concluidas / stagesData.total) * 100}%` }}
                      title={`Concluídas: ${stagesData.concluidas}`}
                    />
                  )}
                  {stagesData.emAndamento > 0 && (
                    <div
                      className="bg-blue-700 transition-all"
                      style={{ width: `${(stagesData.emAndamento / stagesData.total) * 100}%` }}
                      title={`Em andamento: ${stagesData.emAndamento}`}
                    />
                  )}
                  {stagesData.atrasadas > 0 && (
                    <div
                      className="bg-red-600 transition-all"
                      style={{ width: `${(stagesData.atrasadas / stagesData.total) * 100}%` }}
                      title={`Atrasadas: ${stagesData.atrasadas}`}
                    />
                  )}
                  {stagesData.naoIniciadas > 0 && (
                    <div
                      className="bg-slate-300 transition-all"
                      style={{ width: `${(stagesData.naoIniciadas / stagesData.total) * 100}%` }}
                      title={`Não iniciadas: ${stagesData.naoIniciadas}`}
                    />
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-600 font-mono tabular-nums">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-sm bg-emerald-600" />
                    Concluídas ({stagesData.concluidas})
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-sm bg-blue-700" />
                    Em andamento ({stagesData.emAndamento})
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-sm bg-red-600" />
                    Atrasadas ({stagesData.atrasadas})
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-sm bg-slate-300" />
                    Previstas ({stagesData.naoIniciadas})
                  </span>
                </div>
              </div>
            )}

            {/* Stage status filter buttons */}
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              {(
                [
                  { key: 'todas', label: `Todas (${stagesData.total})` },
                  { key: 'em_andamento', label: `Ativas (${stagesData.emAndamento})` },
                  { key: 'atrasada', label: `Atrasadas (${stagesData.atrasadas})` },
                  { key: 'concluida', label: `Concluídas (${stagesData.concluidas})` },
                ] as const
              ).map((f) => (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => setStageFilter(f.key)}
                  className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                    stageFilter === f.key
                      ? 'bg-slate-900 text-white'
                      : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {filteredStages.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-10 text-center">
              <Calendar className="h-8 w-8 text-slate-300 mb-2" />
              <p className="text-xs font-medium text-slate-700">
                Nenhuma etapa neste filtro
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {activeHoveredStage && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs">
                  <span className="font-semibold text-slate-900 truncate max-w-[65%]">
                    {activeHoveredStage.nome}
                  </span>
                  <span className="font-mono text-slate-700 tabular-nums">
                    <strong>{formatNumber(activeHoveredStage.pctFisico, 0)}%</strong> ·{' '}
                    {formatNumber(activeHoveredStage.metragemExecutada)}/
                    {formatNumber(activeHoveredStage.metragemPrevista)} {activeHoveredStage.unidade}
                  </span>
                </div>
              )}

              <div className="max-h-[260px] space-y-2.5 overflow-y-auto pr-1">
                {filteredStages.map((etp) => {
                  const barColor =
                    etp.effectiveStatus === 'concluida'
                      ? 'bg-emerald-600'
                      : etp.effectiveStatus === 'atrasada'
                        ? 'bg-red-600'
                        : etp.effectiveStatus === 'em_andamento'
                          ? 'bg-blue-700'
                          : 'bg-slate-400';

                  const statusLabel =
                    etp.effectiveStatus === 'concluida'
                      ? 'Concluída'
                      : etp.effectiveStatus === 'atrasada'
                        ? 'Atrasada'
                        : etp.effectiveStatus === 'em_andamento'
                          ? 'Em andamento'
                          : 'Prevista';

                  return (
                    <div
                      key={etp.id}
                      onMouseEnter={() => setHoveredStageId(etp.id)}
                      className="space-y-1 cursor-default"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="truncate font-medium text-slate-800">{etp.nome}</span>
                        <span className="shrink-0 font-mono text-[11px] text-slate-600 tabular-nums">
                          {statusLabel} · <strong>{formatNumber(etp.pctFisico, 0)}%</strong>
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded bg-slate-100">
                        <div
                          className={`h-full transition-all duration-300 ${barColor}`}
                          style={{ width: `${Math.max(etp.pctFisico > 0 ? 2 : 0, etp.pctFisico)}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* CHART 2: Dias Trabalhados vs Dias Parados */}
        <div id="sec-resumo-dias" className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-6 flex flex-col justify-between space-y-4 scroll-mt-20">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Dias Trabalhados × Dias Parados
              </h2>
              <p className="text-xs text-slate-500">
                Comparativo mensal e proporção de aproveitamento do canteiro
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('diario')}
              className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-800 whitespace-nowrap shrink-0"
            >
              Abrir Diário (RDO) <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {workAndStopData.totalLoggedDays === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <ClipboardList className="h-9 w-9 text-slate-300 mb-2" />
              <p className="text-sm font-medium text-slate-800">
                Nenhum dia trabalhado ou parado registrado ainda
              </p>
              <p className="mt-1 max-w-sm text-xs text-slate-500">
                Lance apontamentos no Diário de Obra ou registre dias parados (chuva, falta de material, feriado) para visualizar o gráfico comparativo.
              </p>
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => onNavigate('diario')}
                  className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Lançar no Diário
                </button>
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => setModalOpen(true)}
                    className="rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-800"
                  >
                    + Registrar Dia Parado
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Donut Proportion + Readout */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-12 items-center">
                <div className="sm:col-span-5 flex items-center gap-4">
                  {(() => {
                    const r = 34;
                    const c = 2 * Math.PI * r;
                    const workedFrac =
                      workAndStopData.totalLoggedDays > 0
                        ? workAndStopData.workedCount / workAndStopData.totalLoggedDays
                        : 0;
                    const workedDash = workedFrac * c;
                    const stoppedDash = c - workedDash;
                    return (
                      <svg
                        viewBox="0 0 92 92"
                        className="h-24 w-24 shrink-0"
                        role="img"
                        aria-label="Proporção de dias trabalhados e dias parados"
                      >
                        <circle
                          cx="46"
                          cy="46"
                          r={r}
                          fill="none"
                          stroke="#e2e8f0"
                          strokeWidth="11"
                        />
                        {workAndStopData.stoppedCount > 0 && (
                          <circle
                            cx="46"
                            cy="46"
                            r={r}
                            fill="none"
                            stroke="#d97706"
                            strokeWidth="11"
                            strokeDasharray={`${stoppedDash} ${c}`}
                            strokeDashoffset={-workedDash}
                            transform="rotate(-90 46 46)"
                          />
                        )}
                        {workAndStopData.workedCount > 0 && (
                          <circle
                            cx="46"
                            cy="46"
                            r={r}
                            fill="none"
                            stroke="#059669"
                            strokeWidth="11"
                            strokeDasharray={`${workedDash} ${c}`}
                            transform="rotate(-90 46 46)"
                          />
                        )}
                        <text
                          x="46"
                          y="45"
                          textAnchor="middle"
                          className="fill-current text-slate-900 font-mono text-sm font-bold"
                        >
                          {formatNumber(workAndStopData.productivityPct, 0)}%
                        </text>
                        <text
                          x="46"
                          y="57"
                          textAnchor="middle"
                          className="fill-current text-slate-500 text-[8px]"
                        >
                          produtivo
                        </text>
                      </svg>
                    );
                  })()}

                  <div className="space-y-1.5 text-xs">
                    <div className="flex items-center gap-2">
                      <span className="h-2.5 w-2.5 rounded-sm bg-emerald-600 shrink-0" />
                      <span className="text-slate-700">
                        Trabalhados:{' '}
                        <strong className="font-mono tabular-nums text-slate-900">
                          {workAndStopData.workedCount}
                        </strong>
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="h-2.5 w-2.5 rounded-sm bg-amber-600 shrink-0" />
                      <span className="text-slate-700">
                        Parados:{' '}
                        <strong className="font-mono tabular-nums text-slate-900">
                          {workAndStopData.stoppedCount}
                        </strong>
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 font-mono tabular-nums">
                      Total: {workAndStopData.totalLoggedDays} dia(s)
                    </p>
                  </div>
                </div>

                <div className="sm:col-span-7">
                  {activeWorkMonth && (
                    <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-slate-900">
                          Mês {activeWorkMonth.label}
                        </span>
                        <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                          {activeWorkMonth.worked + activeWorkMonth.stopped} dia(s) apontados
                        </span>
                      </div>
                      <p className="mt-1 font-mono text-xs text-slate-700 tabular-nums">
                        <span className="text-emerald-700 font-semibold">
                          {activeWorkMonth.worked} trabalhado(s)
                        </span>
                        {' · '}
                        <span className="text-amber-700 font-semibold">
                          {activeWorkMonth.stopped} parado(s)
                        </span>
                      </p>
                    </div>
                  )}
                </div>
              </div>

              {/* Monthly Grouped Vertical Bar SVG */}
              {(() => {
                const items = workAndStopData.monthlySeries;
                const maxVal = Math.max(
                  1,
                  ...items.map((m) => Math.max(m.worked, m.stopped))
                );
                const svgW = 500;
                const svgH = 185;
                const padLeft = 32;
                const padRight = 14;
                const padTop = 18;
                const padBottom = 30;
                const plotW = svgW - padLeft - padRight;
                const plotH = svgH - padTop - padBottom;
                const stepW = plotW / Math.max(1, items.length);
                const singleBarW = Math.min(22, Math.max(8, stepW * 0.28));

                return (
                  <div className="w-full overflow-x-auto">
                    <svg
                      viewBox={`0 0 ${svgW} ${svgH}`}
                      className="w-full min-w-[360px] h-44 overflow-visible select-none"
                      role="img"
                      aria-label="Gráfico mensal de dias trabalhados e dias parados"
                    >
                      {[0, 0.5, 1].map((t) => {
                        const val = Math.round(maxVal * (1 - t));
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
                              x={padLeft - 6}
                              y={y + 3.5}
                              textAnchor="end"
                              className="fill-current text-slate-400 font-mono text-[10px]"
                            >
                              {val}
                            </text>
                          </g>
                        );
                      })}

                      {items.map((m, idx) => {
                        const cx = padLeft + stepW * (idx + 0.5);
                        const hWorked = (m.worked / maxVal) * plotH;
                        const hStopped = (m.stopped / maxVal) * plotH;
                        const isActive = activeWorkMonth?.ym === m.ym;

                        return (
                          <g
                            key={m.ym}
                            onMouseEnter={() => setHoveredWorkMonth(m.ym)}
                            className="cursor-pointer"
                          >
                            {/* Worked Bar */}
                            <rect
                              x={cx - singleBarW - 2}
                              y={padTop + plotH - hWorked}
                              width={singleBarW}
                              height={Math.max(m.worked > 0 ? 3 : 0, hWorked)}
                              rx={2}
                              fill="#059669"
                              fillOpacity={isActive ? 1 : 0.82}
                            />
                            {m.worked > 0 && (
                              <text
                                x={cx - singleBarW / 2 - 2}
                                y={padTop + plotH - hWorked - 4}
                                textAnchor="middle"
                                className="fill-current text-emerald-700 font-mono text-[9px] font-semibold"
                              >
                                {m.worked}
                              </text>
                            )}

                            {/* Stopped Bar */}
                            <rect
                              x={cx + 2}
                              y={padTop + plotH - hStopped}
                              width={singleBarW}
                              height={Math.max(m.stopped > 0 ? 3 : 0, hStopped)}
                              rx={2}
                              fill="#d97706"
                              fillOpacity={isActive ? 1 : 0.82}
                            />
                            {m.stopped > 0 && (
                              <text
                                x={cx + singleBarW / 2 + 2}
                                y={padTop + plotH - hStopped - 4}
                                textAnchor="middle"
                                className="fill-current text-amber-700 font-mono text-[9px] font-semibold"
                              >
                                {m.stopped}
                              </text>
                            )}

                            <text
                              x={cx}
                              y={svgH - 8}
                              textAnchor="middle"
                              className={`fill-current font-mono text-[10px] ${
                                isActive ? 'text-slate-900 font-semibold' : 'text-slate-500'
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
          )}
        </div>

        {/* CHART 3: Faltas da Equipe */}
        <div id="sec-resumo-faltas" className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-6 flex flex-col justify-between space-y-4 scroll-mt-20">
          <div className="space-y-3 border-b border-slate-100 pb-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Gráfico de Faltas da Equipe
                </h2>
                <p className="text-xs text-slate-500">
                  Distribuição de ausências por colaborador e evolução mensal
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('colaboradores')}
                className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-800 whitespace-nowrap shrink-0"
              >
                Gerenciar equipe <ArrowUpRight className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => setFaltasMode('colaborador')}
                  className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                    faltasMode === 'colaborador'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Por Colaborador
                </button>
                <button
                  type="button"
                  onClick={() => setFaltasMode('mes')}
                  className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                    faltasMode === 'mes'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Por Mês
                </button>
              </div>

              <span className="text-[11px] font-mono text-slate-500 tabular-nums">
                {faltasData.totalDiaInteiro} dia(s) inteiro(s) · {faltasData.totalMeioPeriodo} meio período
              </span>
            </div>
          </div>

          {faltasData.byColaborador.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-10 text-center">
              <Users className="h-8 w-8 text-slate-300 mb-2" />
              <p className="text-sm font-medium text-slate-800">
                Nenhum colaborador cadastrado
              </p>
              <p className="mt-1 max-w-xs text-xs text-slate-500">
                Cadastre funcionários ou prestadores na aba Equipe para acompanhar o gráfico de faltas.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('colaboradores')}
                className="mt-4 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-800"
              >
                Cadastrar Colaboradores
              </button>
            </div>
          ) : faltasMode === 'colaborador' ? (
            (() => {
              const maxFaltas = Math.max(1, ...faltasData.byColaborador.map((c) => c.count));
              return (
                <div className="max-h-[260px] space-y-3 overflow-y-auto pr-1">
                  {faltasData.byColaborador.map((col) => {
                    const widthPct = col.count > 0 ? (col.count / maxFaltas) * 100 : 0;
                    const modLabel =
                      col.modalidade === 'contratado'
                        ? 'Contratado'
                        : col.modalidade === 'diarista'
                          ? 'Diarista'
                          : 'Empreita';
                    return (
                      <div key={col.id} className="space-y-1">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="truncate font-medium text-slate-800">
                            {col.nome}{' '}
                            <span className="text-[11px] font-normal text-slate-500">
                              · {col.funcao} ({modLabel})
                            </span>
                          </span>
                          <span
                            className={`shrink-0 font-mono text-xs font-semibold tabular-nums ${
                              col.count > 0 ? 'text-red-600' : 'text-emerald-700'
                            }`}
                          >
                            {col.count} {col.count === 1 ? 'falta' : 'faltas'}
                          </span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded bg-slate-100">
                          <div
                            className={`h-full transition-all duration-300 ${
                              col.count > 0 ? 'bg-red-600' : 'bg-emerald-600'
                            }`}
                            style={{ width: `${col.count > 0 ? Math.max(4, widthPct) : 0}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              );
            })()
          ) : faltasData.monthlySeries.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-10 text-center">
              <CheckCircle2 className="h-8 w-8 text-emerald-600 mb-2" />
              <p className="text-sm font-medium text-slate-800">
                Nenhuma falta registrada neste período
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Todos os {faltasData.activeTeamCount} colaborador(es) ativos sem registros de ausência.
              </p>
            </div>
          ) : (
            (() => {
              const items = faltasData.monthlySeries;
              const maxVal = Math.max(1, ...items.map((m) => m.total));
              const svgW = 480;
              const svgH = 185;
              const padLeft = 32;
              const padRight = 14;
              const padTop = 18;
              const padBottom = 30;
              const plotW = svgW - padLeft - padRight;
              const plotH = svgH - padTop - padBottom;
              const stepW = plotW / Math.max(1, items.length);
              const barW = Math.min(34, Math.max(12, stepW * 0.45));

              return (
                <div className="space-y-3">
                  {activeFaltaMonth && (
                    <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs">
                      <span className="font-semibold text-slate-900">
                        Mês {activeFaltaMonth.label}
                      </span>
                      <span className="font-mono text-slate-700 tabular-nums">
                        <strong className="text-red-600">{activeFaltaMonth.total} falta(s)</strong>{' '}
                        ({activeFaltaMonth.inteiras} dia inteiro · {activeFaltaMonth.meios} meio período)
                      </span>
                    </div>
                  )}

                  <div className="w-full overflow-x-auto">
                    <svg
                      viewBox={`0 0 ${svgW} ${svgH}`}
                      className="w-full min-w-[340px] h-44 overflow-visible select-none"
                      role="img"
                      aria-label="Gráfico mensal de faltas da equipe"
                    >
                      {[0, 0.5, 1].map((t) => {
                        const val = Math.round(maxVal * (1 - t));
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
                              x={padLeft - 6}
                              y={y + 3.5}
                              textAnchor="end"
                              className="fill-current text-slate-400 font-mono text-[10px]"
                            >
                              {val}
                            </text>
                          </g>
                        );
                      })}

                      {items.map((m, idx) => {
                        const cx = padLeft + stepW * (idx + 0.5);
                        const h = (m.total / maxVal) * plotH;
                        const isActive = activeFaltaMonth?.ym === m.ym;

                        return (
                          <g
                            key={m.ym}
                            onMouseEnter={() => setHoveredFaltaMonth(m.ym)}
                            className="cursor-pointer"
                          >
                            <rect
                              x={cx - barW / 2}
                              y={padTop + plotH - h}
                              width={barW}
                              height={Math.max(3, h)}
                              rx={3}
                              fill="#dc2626"
                              fillOpacity={isActive ? 1 : 0.78}
                            />
                            <text
                              x={cx}
                              y={padTop + plotH - h - 5}
                              textAnchor="middle"
                              className="fill-current text-red-600 font-mono text-[10px] font-semibold"
                            >
                              {m.total}
                            </text>
                            <text
                              x={cx}
                              y={svgH - 8}
                              textAnchor="middle"
                              className={`fill-current font-mono text-[10px] ${
                                isActive ? 'text-slate-900 font-semibold' : 'text-slate-500'
                              }`}
                            >
                              {m.label}
                            </text>
                          </g>
                        );
                      })}
                    </svg>
                  </div>
                </div>
              );
            })()
          )}
        </div>

        {/* CHART 4: Resumo Simplificado + Motivos de Dias Parados */}
        <div id="sec-resumo-sintese" className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-6 space-y-5 scroll-mt-20">
          <div className="border-b border-slate-100 pb-4">
            <h2 className="text-base font-semibold text-slate-900">
              Síntese da Obra & Motivos de Parada
            </h2>
            <p className="text-xs text-slate-500">
              Indicadores essenciais consolidados e causas de dias parados
            </p>
          </div>

          {/* Simplified Key Facts Table */}
          <dl className="divide-y divide-slate-100 rounded-lg border border-slate-200 bg-slate-50/70 text-xs">
            <div className="flex items-center justify-between px-4 py-2.5">
              <dt className="text-slate-600">Prazo previsto da obra</dt>
              <dd className="font-mono font-semibold text-slate-900 tabular-nums">
                {formatDateBR(project.dataInicio)} → {formatDateBR(project.dataPrevisaoFim)}
                {projectSnapshot.diasRestantes !== null && (
                  <span
                    className={`ml-2 ${
                      projectSnapshot.diasRestantes < 0 ? 'text-red-600' : 'text-slate-500'
                    }`}
                  >
                    ({projectSnapshot.diasRestantes < 0
                      ? `${Math.abs(projectSnapshot.diasRestantes)}d atraso`
                      : `${projectSnapshot.diasRestantes}d restantes`})
                  </span>
                )}
              </dd>
            </div>

            <div className="flex items-center justify-between px-4 py-2.5">
              <dt className="text-slate-600">Área prevista do imóvel (etapas individuais)</dt>
              <dd className="font-mono font-semibold text-slate-900 tabular-nums">
                {projectSnapshot.areaImovelPrev > 0
                  ? `${formatNumber(projectSnapshot.areaImovelPrev)} m²`
                  : 'Não informada'}
                {' · '}
                {projectSnapshot.etapasConcluidas}/{project.etapas.length} etapas concluídas
              </dd>
            </div>

            <div className="flex items-center justify-between px-4 py-2.5">
              <dt className="text-slate-600">Equipe cadastrada</dt>
              <dd className="font-mono font-semibold text-slate-900 tabular-nums">
                {faltasData.activeTeamCount} ativo(s) de {colaboradores.length} cadastrado(s)
              </dd>
            </div>

            {canSeeFinance && (
              <>
                <div className="flex items-center justify-between px-4 py-2.5">
                  <dt className="text-slate-600">Valores pagos vs. custo total da obra</dt>
                  <dd className="font-mono font-semibold text-slate-900 tabular-nums">
                    {formatCurrency(projectSnapshot.totalPago)} /{' '}
                    {formatCurrency(projectSnapshot.orcamentoBase)}{' '}
                    <span
                      className={
                        projectSnapshot.pctFinanceiro > 100 ? 'text-red-600' : 'text-emerald-700'
                      }
                    >
                      ({formatNumber(projectSnapshot.pctFinanceiro, 1)}%)
                    </span>
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2 px-4 py-2.5">
                  <dt className="text-slate-600">
                    <span>Valor restante para o término da obra</span>
                    <span className="block text-[11px] text-slate-400">
                      Previsto − (M.O. + Materiais + Perdas
                      {costSummary.orcamentosAprovadosTotal > 0 ? ' + Orçamentos aprovados' : ''})
                    </span>
                  </dt>
                  <dd
                    className={`font-mono font-semibold tabular-nums ${
                      projectSnapshot.valorRestanteObra < 0 ? 'text-red-600' : 'text-emerald-700'
                    }`}
                  >
                    {formatCurrency(projectSnapshot.valorRestanteObra)}
                  </dd>
                </div>
                {projectSnapshot.totalEmAberto > 0 && (
                  <div className="flex items-center justify-between px-4 py-2.5">
                    <dt className="text-slate-600">Total lançado (incl. em aberto)</dt>
                    <dd className="font-mono font-semibold text-slate-900 tabular-nums">
                      {formatCurrency(projectSnapshot.totalLancado)}{' '}
                      <span className="text-amber-700">
                        (em aberto: {formatCurrency(projectSnapshot.totalEmAberto)})
                      </span>
                    </dd>
                  </div>
                )}
                <div className="flex items-center justify-between px-4 py-2.5">
                  <dt className="text-slate-600">Custo total efetivo (MO + Mat. + Prejuízo)</dt>
                  <dd className="font-mono font-semibold text-slate-900 tabular-nums">
                    {formatCurrency(costSummary.custoTotalEfetivo)}
                  </dd>
                </div>
                <div className="flex items-center justify-between px-4 py-2.5">
                  <dt className="text-slate-600">Custo total de mão de obra</dt>
                  <dd className="font-mono font-semibold text-slate-900 tabular-nums">
                    {formatCurrency(costSummary.custoTotalMaoDeObra)}{' '}
                    <span className="text-blue-700">
                      ({formatNumber(costSummary.percentualMaoDeObra, 1)}%)
                    </span>
                  </dd>
                </div>
                <div className="flex items-center justify-between px-4 py-2.5">
                  <dt className="text-slate-600">Custo total de materiais</dt>
                  <dd className="font-mono font-semibold text-slate-900 tabular-nums">
                    {formatCurrency(costSummary.custoTotalMateriais)}{' '}
                    <span className="text-slate-600">
                      ({formatNumber(costSummary.percentualMateriais, 1)}%)
                    </span>
                  </dd>
                </div>
                {costSummary.totalPrejuizo > 0 && (
                  <div className="flex items-center justify-between px-4 py-2.5">
                    <dt className="text-slate-600">Prejuízo (calculado no Previsto)</dt>
                    <dd
                      className={`font-mono font-semibold tabular-nums ${
                        costSummary.excedenteValorPrevisto > 0 ? 'text-red-700' : 'text-slate-900'
                      }`}
                    >
                      {formatCurrency(costSummary.totalPrejuizo)}
                    </dd>
                  </div>
                )}
                {costSummary.excedenteValorPrevisto > 0 && (
                  <div className="flex items-center justify-between bg-red-50 px-4 py-2.5">
                    <dt className="font-semibold text-red-800">Excedente acima do Valor Previsto</dt>
                    <dd className="font-mono font-bold text-red-700 tabular-nums">
                      +{formatCurrency(costSummary.excedenteValorPrevisto)}
                    </dd>
                  </div>
                )}
                {costSummary.outrosCustosObra > 0 && (
                  <div className="flex items-center justify-between px-4 py-2.5">
                    <dt className="text-slate-600">Outros custos (inclusos no previsto)</dt>
                    <dd className="font-mono font-semibold text-slate-900 tabular-nums">
                      {formatCurrency(costSummary.outrosCustosObra)}{' '}
                      <span className="text-slate-600">
                        ({formatNumber(costSummary.percentualOutros, 1)}%)
                      </span>
                    </dd>
                  </div>
                )}
              </>
            )}

            <div className="flex items-center justify-between px-4 py-2.5">
              <dt className="text-slate-600">Perdas & assinaturas pendentes</dt>
              <dd className="font-mono font-semibold text-slate-900 tabular-nums">
                {projectSnapshot.perdasAbertas} perda(s) aberta(s) ·{' '}
                {projectSnapshot.assinaturasPendentes} doc(s) pendente(s)
              </dd>
            </div>
          </dl>

          {/* Stopped Days Causes Breakdown */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-slate-800">
                Causas dos Dias Parados
              </h3>
              {canEdit && (
                <button
                  type="button"
                  onClick={() => {
                    setParadoData(today);
                    setModalOpen(true);
                  }}
                  className="text-xs font-medium text-blue-700 hover:text-blue-800"
                >
                  + Apontar parada
                </button>
              )}
            </div>

            {workAndStopData.stoppedCategories.length === 0 ? (
              <p className="rounded-lg border border-dashed border-slate-200 px-3 py-4 text-center text-xs text-slate-500">
                Nenhum dia parado apontado no período selecionado.
              </p>
            ) : (
              <div className="space-y-2">
                {workAndStopData.stoppedCategories.map((item) => {
                  const pct =
                    workAndStopData.stoppedCount > 0
                      ? (item.count / workAndStopData.stoppedCount) * 100
                      : 0;
                  return (
                    <div key={item.categoria} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-slate-700">{item.categoria}</span>
                        <span className="font-mono font-semibold text-amber-700 tabular-nums">
                          {item.count} dia(s) ({formatNumber(pct, 0)}%)
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded bg-slate-100">
                        <div
                          className="h-full bg-amber-600"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Registered Stopped Days History */}
      {(workAndStopData.explicitInPeriod.length > 0 || workAndStopData.autoStoppedList.length > 0) && (
        <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-amber-600" />
              <h2 className="text-sm font-semibold text-slate-900">
                Histórico de Dias Parados ({workAndStopData.stoppedCount})
              </h2>
            </div>
            {canEdit && (
              <button
                type="button"
                onClick={() => {
                  setParadoData(today);
                  setModalOpen(true);
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <Plus className="h-3.5 w-3.5" />
                Novo Dia Parado
              </button>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <th className="px-4 py-2.5 font-semibold">Data</th>
                  <th className="px-4 py-2.5 font-semibold">Categoria</th>
                  <th className="px-4 py-2.5 font-semibold">Motivo / Etapa</th>
                  <th className="px-4 py-2.5 font-semibold">Origem</th>
                  {canEdit && <th className="px-4 py-2.5 font-semibold text-right">Remover</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {workAndStopData.explicitInPeriod.map((item) => {
                  const etapaNome =
                    project.etapas.find((e) => e.id === item.etapaId)?.nome || 'Obra Geral';
                  return (
                    <tr key={item.id} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5 font-mono font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                        {formatDateBR(item.data)}
                      </td>
                      <td className="px-4 py-2.5 font-medium text-amber-700 whitespace-nowrap">
                        {item.categoria}
                      </td>
                      <td className="px-4 py-2.5 text-slate-700">
                        {item.motivo} · <span className="text-slate-500">{etapaNome}</span>
                      </td>
                      <td className="px-4 py-2.5 text-slate-500 whitespace-nowrap">Manual</td>
                      {canEdit && (
                        <td className="px-4 py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => onDeleteDiaParado(item.id)}
                            className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                            title="Remover registro de dia parado"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      )}
                    </tr>
                  );
                })}
                {workAndStopData.autoStoppedList.map((dateIso) => (
                  <tr key={`auto_${dateIso}`} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5 font-mono font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                      {formatDateBR(dateIso)}
                    </td>
                    <td className="px-4 py-2.5 font-medium text-slate-700 whitespace-nowrap">
                      Sem efetivo no Diário (RDO)
                    </td>
                    <td className="px-4 py-2.5 text-slate-600">
                      Apontamento no Diário de Obra com 0 equipe e 0 produção
                    </td>
                    <td className="px-4 py-2.5 text-slate-500 whitespace-nowrap">Automático (RDO)</td>
                    {canEdit && (
                      <td className="px-4 py-2.5 text-right text-[11px] text-slate-400">—</td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Modal: Registrar Dia Parado */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <h3 className="text-base font-semibold text-slate-900">
                Registrar Dia Parado na Obra
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleAddParadoSubmit} className="space-y-4 p-6">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Data *
                  </label>
                  <input
                    type="date"
                    required
                    value={paradoData}
                    onChange={(e) => setParadoData(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Causa / Categoria *
                  </label>
                  <select
                    value={paradoCategoria}
                    onChange={(e) => setParadoCategoria(e.target.value as DiaParadoCategoria)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  >
                    {DIA_PARADO_CATEGORIAS.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Etapa Afetada
                </label>
                <select
                  value={paradoEtapaId}
                  onChange={(e) => setParadoEtapaId(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                >
                  <option value="">Toda a Obra</option>
                  {project.etapas.map((etp) => (
                    <option key={etp.id} value={etp.id}>
                      {etp.nome}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Motivo / Detalhes *
                </label>
                <input
                  type="text"
                  required
                  value={paradoMotivo}
                  onChange={(e) => setParadoMotivo(e.target.value)}
                  placeholder="Ex: Chuva intensa impediu concretagem / Aguardando entrega de aço"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800"
                >
                  Salvar Dia Parado
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
