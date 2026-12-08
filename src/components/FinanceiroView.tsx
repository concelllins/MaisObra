import React, { useMemo, useState } from 'react';
import {
  ChevronRight,
  Download,
  Filter,
  Layers,
  Plus,
  Receipt,
  ShoppingCart,
  Trash2,
  TrendingDown,
  TrendingUp,
  Wallet,
  X,
} from 'lucide-react';
import {
  FinanceCategory,
  FinanceType,
  LancamentoFinanceiro,
  ObraProject,
} from '../types';
import { downloadCSV, formatCurrency, formatDateBR, formatNumber, todayISO } from '../utils/format';
import {
  computeProjectFinancialSummary,
  FINANCE_CATEGORIES_ORDER,
} from '../utils/viability';

interface FinanceiroViewProps {
  project: ObraProject;
  canLaunch: boolean;
  onAddLancamento: (item: Omit<LancamentoFinanceiro, 'id'>) => void;
  onUpdateLancamento: (id: string, patch: Partial<LancamentoFinanceiro>) => void;
  onDeleteLancamento: (id: string) => void;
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

export const FinanceiroView: React.FC<FinanceiroViewProps> = ({
  project,
  canLaunch,
  onAddLancamento,
  onUpdateLancamento,
  onDeleteLancamento,
}) => {
  const [modalOpen, setModalOpen] = useState(false);
  const [filterCat, setFilterCat] = useState<'todas' | FinanceCategory>('todas');
  const [filterStatus, setFilterStatus] = useState<'todos' | LancamentoFinanceiro['status']>('todos');
  const [selectedCategory, setSelectedCategory] = useState<FinanceCategory | null>(null);
  const [hoveredMonthYm, setHoveredMonthYm] = useState<string | null>(null);

  // Form
  const [data, setData] = useState(todayISO());
  const [tipo, setTipo] = useState<FinanceType>('despesa');
  const [categoria, setCategoria] = useState<FinanceCategory>('Materiais');
  const [etapaId, setEtapaId] = useState('');
  const [descricao, setDescricao] = useState('');
  const [valor, setValor] = useState('');
  const [status, setStatus] = useState<LancamentoFinanceiro['status']>('pago');

  const finSummary = useMemo(() => computeProjectFinancialSummary(project), [project]);

  const selectedCategoryDetail = useMemo(
    () =>
      selectedCategory
        ? finSummary.categoryBreakdown.find((c) => c.categoria === selectedCategory) ?? null
        : null,
    [finSummary.categoryBreakdown, selectedCategory]
  );

  const filteredRows = useMemo(() => {
    return project.financeiro.filter((f) => {
      if (filterCat !== 'todas' && f.categoria !== filterCat) return false;
      if (filterStatus !== 'todos' && f.status !== filterStatus) return false;
      return true;
    });
  }, [project.financeiro, filterCat, filterStatus]);

  const filteredTotals = useMemo(() => {
    let pago = 0;
    let emAberto = 0;
    let aportes = 0;
    filteredRows.forEach((r) => {
      if (r.tipo === 'aporte') {
        aportes += r.valor;
      } else if (r.status === 'pago') {
        pago += r.valor;
      } else {
        emAberto += r.valor;
      }
    });
    return {
      pago: Math.round(pago * 100) / 100,
      emAberto: Math.round(emAberto * 100) / 100,
      totalDespesas: Math.round((pago + emAberto) * 100) / 100,
      aportes: Math.round(aportes * 100) / 100,
    };
  }, [filteredRows]);

  const handleOpenNewForCategory = (cat: FinanceCategory) => {
    setSelectedCategory(null);
    setTipo('despesa');
    setCategoria(cat);
    setStatus('pago');
    setModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onAddLancamento({
      data,
      tipo,
      categoria,
      etapaId,
      descricao: descricao.trim(),
      valor: Math.max(0, Number(valor) || 0),
      status,
    });
    setDescricao('');
    setValor('');
    setModalOpen(false);
  };

  const handleExportCSV = () => {
    downloadCSV(
      `financeiro-${project.nome.toLowerCase().replace(/\s+/g, '-')}.csv`,
      ['Data', 'Tipo', 'Categoria', 'Etapa', 'Descrição', 'Valor (R$)', 'Status'],
      filteredRows.map((r) => [
        formatDateBR(r.data),
        r.tipo,
        r.categoria,
        project.etapas.find((e) => e.id === r.etapaId)?.nome || 'Geral',
        r.descricao,
        r.valor.toFixed(2).replace('.', ','),
        r.status,
      ])
    );
  };

  const monthlySeries = finSummary.monthlySeries;
  const activeMonthPoint =
    monthlySeries.find((m) => m.ym === hoveredMonthYm) ??
    monthlySeries[monthlySeries.length - 1] ??
    null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            Controle Financeiro & Desempenho
          </h1>
          <p className="text-xs text-slate-500">
            Fluxo de caixa, desembolso por categoria, medições, saldo restante e gráficos sincronizados com os apontamentos
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportCSV}
            disabled={filteredRows.length === 0}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            Exportar CSV
          </button>
          {canLaunch && (
            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              Novo Lançamento
            </button>
          )}
        </div>
      </div>

      {/* 4 Financial KPIs — Synchronized with Painel Geral & Resumo */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <span className="text-xs text-slate-500">Custo Total da Obra</span>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {formatCurrency(finSummary.custoTotalDaObra)}
          </p>
          <p className="mt-2 text-xs text-slate-500 tabular-nums">
            Mão de Obra:{' '}
            <strong className="text-blue-700">
              {formatCurrency(finSummary.custoTotalMaoDeObra)}
            </strong>{' '}
            ({formatNumber(finSummary.percentualMaoDeObra, 1)}%)
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            Materiais:{' '}
            <strong className="text-slate-700">
              {formatCurrency(finSummary.custoTotalMateriais)}
            </strong>{' '}
            ({formatNumber(finSummary.percentualMateriais, 1)}%)
          </p>
          {finSummary.outrosCustosObra > 0 && (
            <p className="mt-1 text-xs text-slate-500 tabular-nums">
              Outros Custos:{' '}
              <strong className="text-slate-700">
                {formatCurrency(finSummary.outrosCustosObra)}
              </strong>{' '}
              ({formatNumber(finSummary.percentualOutros, 1)}%)
            </p>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Valor Pago / Medições</span>
            <span className="font-mono font-semibold text-blue-700 tabular-nums">
              {formatNumber(finSummary.pctPago, 1)}% pago
            </span>
          </div>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {formatCurrency(finSummary.totalPago)}
          </p>
          <p className="mt-2 text-xs text-slate-500 tabular-nums">
            Em aberto (previsto/atrasado):{' '}
            <strong className="text-amber-700">{formatCurrency(finSummary.totalEmAberto)}</strong>
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            Total lançado:{' '}
            <strong className="text-slate-800">{formatCurrency(finSummary.totalLancado)}</strong>{' '}
            ({formatNumber(finSummary.pctLancado, 1)}%)
          </p>
          <p className="mt-1 text-[11px] text-slate-500 tabular-nums">
            MO paga: {formatCurrency(finSummary.maoDeObraPagaFin)} · Mat. pago:{' '}
            {formatCurrency(finSummary.materialPagoFin)}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Valor Restante para Término</span>
            {finSummary.valorRestanteObra >= 0 ? (
              <TrendingUp className="h-4 w-4 text-emerald-600" />
            ) : (
              <TrendingDown className="h-4 w-4 text-red-600" />
            )}
          </div>
          <p
            className={`mt-2 font-mono text-2xl font-semibold tabular-nums ${
              finSummary.valorRestanteObra >= 0 ? 'text-emerald-700' : 'text-red-600'
            }`}
          >
            {formatCurrency(finSummary.valorRestanteObra)}
          </p>
          <p className="mt-2 text-xs text-slate-500 tabular-nums">
            Custo total da obra menos valores pagos
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            Saldo após lançados:{' '}
            <strong
              className={
                finSummary.saldoOrcamentoLancado >= 0 ? 'text-slate-700' : 'text-red-600'
              }
            >
              {formatCurrency(finSummary.saldoOrcamentoLancado)}
            </strong>
          </p>
          <p className="mt-1 text-[11px] text-slate-500 tabular-nums">
            Desvio (lançado):{' '}
            {finSummary.desvioLancadoPct > 0
              ? `+${formatNumber(finSummary.desvioLancadoPct, 1)}%`
              : `${formatNumber(finSummary.desvioLancadoPct, 1)}%`}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Aportes Recebidos</span>
            <Wallet className="h-4 w-4 text-blue-700" />
          </div>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {formatCurrency(finSummary.aportesRecebidos)}
          </p>
          {finSummary.aportesEmAberto > 0 && (
            <p className="mt-2 text-xs text-slate-500 tabular-nums">
              Previstos/em aberto:{' '}
              <strong className="text-amber-700">
                {formatCurrency(finSummary.aportesEmAberto)}
              </strong>
            </p>
          )}
          <p className={`${finSummary.aportesEmAberto > 0 ? 'mt-1' : 'mt-2'} text-xs text-slate-500 tabular-nums`}>
            Caixa líquido (Aportes − Pagos):{' '}
            <strong
              className={finSummary.caixaLiquido >= 0 ? 'text-emerald-700' : 'text-red-600'}
            >
              {formatCurrency(finSummary.caixaLiquido)}
            </strong>
          </p>
        </div>
      </section>

      {/* Performance Charts */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Desembolso por Categoria — Clickable Drill-Down */}
        <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-6 flex flex-col justify-between">
          <div>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  Desembolso por Categoria
                </h2>
                <p className="text-xs text-slate-500">
                  Clique em qualquer item para ver etapas, apontamentos e tudo que está sendo mensurado
                </p>
              </div>
              <div className="flex items-center gap-3 text-[11px] text-slate-500 shrink-0">
                <span className="inline-flex items-center gap-1">
                  <span className="h-2.5 w-2.5 rounded-sm bg-blue-700" /> Pago
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="h-2.5 w-2.5 rounded-sm bg-amber-400" /> Em aberto
                </span>
              </div>
            </div>

            <div className="mt-4 space-y-2">
              {finSummary.categoryBreakdown.map((item) => {
                const maxBarRef = Math.max(
                  1,
                  ...finSummary.categoryBreakdown.map((c) => c.totalLancado)
                );
                const paidWidthPct =
                  item.totalLancado > 0 ? (item.pago / maxBarRef) * 100 : 0;
                const openWidthPct =
                  item.totalLancado > 0 ? (item.emAberto / maxBarRef) * 100 : 0;

                return (
                  <button
                    key={item.categoria}
                    type="button"
                    onClick={() => setSelectedCategory(item.categoria)}
                    className="group w-full rounded-lg border border-transparent p-2.5 -mx-2.5 text-left transition-colors hover:border-blue-200 hover:bg-blue-50/40 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="inline-flex items-center gap-1.5 font-semibold text-slate-800 group-hover:text-blue-800">
                        <span>{item.categoria}</span>
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-medium text-slate-600 tabular-nums">
                          {item.count} {item.count === 1 ? 'item' : 'itens'}
                        </span>
                        {item.orcado > 0 && (
                          <span className="font-mono text-[11px] font-normal text-blue-700 tabular-nums">
                            (Orçado: {formatCurrency(item.orcado)})
                          </span>
                        )}
                        <ChevronRight className="h-3.5 w-3.5 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-blue-700" />
                      </span>

                      <div className="text-right font-mono tabular-nums">
                        <span className="font-semibold text-slate-900">
                          {formatCurrency(item.pago)}
                        </span>{' '}
                        <span className="text-[11px] text-slate-500">
                          pago ({formatNumber(item.pctDoTotalPago, 1)}%)
                        </span>
                        {item.emAberto > 0 && (
                          <span className="block text-[10px] text-amber-700">
                            + {formatCurrency(item.emAberto)} em aberto · Lançado:{' '}
                            {formatCurrency(item.totalLancado)}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="mt-1.5 flex h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                      {paidWidthPct > 0 && (
                        <div
                          className="h-full bg-blue-700 transition-all duration-300"
                          style={{ width: `${paidWidthPct}%` }}
                        />
                      )}
                      {openWidthPct > 0 && (
                        <div
                          className="h-full bg-amber-400 transition-all duration-300"
                          style={{ width: `${openWidthPct}%` }}
                        />
                      )}
                    </div>

                    {item.orcado > 0 && (
                      <div className="mt-1 flex items-center justify-between text-[10px] font-mono text-slate-500 tabular-nums">
                        <span>
                          Executado do orçado: {formatNumber(item.pctDoOrcadoPago, 1)}% pago
                          {item.emAberto > 0
                            ? ` (${formatNumber(item.pctDoOrcadoLancado, 1)}% lançado)`
                            : ''}
                        </span>
                        <span>
                          Saldo: {formatCurrency(item.saldoOrcadoPago)}
                        </span>
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-[11px] font-mono text-slate-600 tabular-nums">
            <span>
              Total Pago: <strong className="text-slate-900">{formatCurrency(finSummary.totalPago)}</strong>
            </span>
            <span>
              Em Aberto: <strong className="text-amber-700">{formatCurrency(finSummary.totalEmAberto)}</strong>
            </span>
            <span>
              Total Lançado:{' '}
              <strong className="text-blue-700">{formatCurrency(finSummary.totalLancado)}</strong>
            </span>
          </div>
        </div>

        {/* Curva de Evolução Financeira Mensal (SVG Dual Axis) */}
        <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-6 flex flex-col justify-between">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Curva de Evolução Financeira Mensal
            </h2>
            <p className="text-xs text-slate-500">
              Desembolso mensal (Eixo esq.) e acumulado pago/lançado vs. custo total (Eixo dir.)
            </p>
          </div>

          {monthlySeries.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <p className="text-xs text-slate-500">
                Lance despesas ou medições para visualizar a curva mensal de desempenho financeiro.
              </p>
            </div>
          ) : (
            <div className="mt-4 space-y-3">
              {activeMonthPoint && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs">
                  <span className="font-semibold text-slate-900">
                    Mês {activeMonthPoint.label} ({activeMonthPoint.count}{' '}
                    {activeMonthPoint.count === 1 ? 'lançamento' : 'lançamentos'})
                  </span>
                  <div className="flex flex-wrap items-center gap-3 font-mono tabular-nums text-slate-700">
                    <span className="text-blue-700">
                      Pago mês: <strong>{formatCurrency(activeMonthPoint.pagoMes)}</strong>
                    </span>
                    {activeMonthPoint.emAbertoMes > 0 && (
                      <span className="text-amber-700">
                        Em aberto: <strong>{formatCurrency(activeMonthPoint.emAbertoMes)}</strong>
                      </span>
                    )}
                    <span className="text-emerald-700">
                      Acum. Pago: <strong>{formatCurrency(activeMonthPoint.acumuladoPago)}</strong> (
                      {formatNumber(activeMonthPoint.pctAcumuladoPago, 1)}%)
                    </span>
                    {finSummary.totalEmAberto > 0 && (
                      <span className="text-slate-600">
                        Acum. Lançado: <strong>{formatCurrency(activeMonthPoint.acumuladoLancado)}</strong>
                      </span>
                    )}
                  </div>
                </div>
              )}

              {(() => {
                const rawMaxMonthly = Math.max(
                  ...monthlySeries.map((m) => m.lancadoMes),
                  0
                );
                const maxMonthly = niceCurrencyMax(rawMaxMonthly > 0 ? rawMaxMonthly : 1000);
                const rawMaxCum = Math.max(
                  finSummary.custoTotalDaObra,
                  finSummary.totalLancado,
                  ...monthlySeries.map((m) => m.acumuladoLancado),
                  0
                );
                const maxCum = niceCurrencyMax(rawMaxCum > 0 ? rawMaxCum : maxMonthly);

                const svgW = 540;
                const svgH = 228;
                const padLeft = 56;
                const padRight = 58;
                const padTop = 18;
                const padBottom = 30;
                const plotW = svgW - padLeft - padRight;
                const plotH = svgH - padTop - padBottom;
                const stepW = plotW / Math.max(1, monthlySeries.length);
                const barW = Math.min(28, Math.max(8, stepW * 0.48));

                const getX = (idx: number) =>
                  monthlySeries.length === 1
                    ? padLeft + plotW / 2
                    : padLeft + stepW * (idx + 0.5);
                const getYMonth = (v: number) =>
                  padTop + plotH - (Math.min(maxMonthly, Math.max(0, v)) / maxMonthly) * plotH;
                const getYCum = (v: number) =>
                  padTop + plotH - (Math.min(maxCum, Math.max(0, v)) / maxCum) * plotH;

                const paidCumPts = monthlySeries
                  .map((m, idx) => `${getX(idx)},${getYCum(m.acumuladoPago)}`)
                  .join(' ');
                const lancadoCumPts = monthlySeries
                  .map((m, idx) => `${getX(idx)},${getYCum(m.acumuladoLancado)}`)
                  .join(' ');
                const budgetY =
                  finSummary.custoTotalDaObra > 0
                    ? getYCum(finSummary.custoTotalDaObra)
                    : null;

                const labelStep =
                  monthlySeries.length > 14 ? Math.ceil(monthlySeries.length / 10) : 1;

                return (
                  <svg
                    viewBox={`0 0 ${svgW} ${svgH}`}
                    className="w-full h-56 overflow-visible select-none"
                    role="img"
                    aria-label="Curva de evolução financeira mensal"
                  >
                    {/* Grid lines & dual Y ticks */}
                    {[0, 0.25, 0.5, 0.75, 1].map((t) => {
                      const y = padTop + plotH * t;
                      const leftVal = Math.round(maxMonthly * (1 - t));
                      const rightVal = Math.round(maxCum * (1 - t));
                      return (
                        <g key={t}>
                          <line
                            x1={padLeft}
                            y1={y}
                            x2={svgW - padRight}
                            y2={y}
                            stroke="#e2e8f0"
                            strokeWidth="1"
                            strokeDasharray={t === 1 ? undefined : '3 3'}
                          />
                          <text
                            x={padLeft - 6}
                            y={y + 3.5}
                            textAnchor="end"
                            className="fill-current text-blue-700 font-mono text-[9.5px]"
                          >
                            {formatCompactBRL(leftVal)}
                          </text>
                          <text
                            x={svgW - padRight + 6}
                            y={y + 3.5}
                            textAnchor="start"
                            className="fill-current text-emerald-700 font-mono text-[9.5px]"
                          >
                            {formatCompactBRL(rightVal)}
                          </text>
                        </g>
                      );
                    })}

                    {/* Axes */}
                    <line
                      x1={padLeft}
                      y1={padTop}
                      x2={padLeft}
                      y2={padTop + plotH}
                      stroke="#cbd5e1"
                      strokeWidth="1.2"
                    />
                    <line
                      x1={svgW - padRight}
                      y1={padTop}
                      x2={svgW - padRight}
                      y2={padTop + plotH}
                      stroke="#cbd5e1"
                      strokeWidth="1.2"
                    />

                    {/* Budget ceiling line */}
                    {budgetY !== null && (
                      <g>
                        <line
                          x1={padLeft}
                          y1={budgetY}
                          x2={svgW - padRight}
                          y2={budgetY}
                          stroke="#dc2626"
                          strokeDasharray="4 4"
                          strokeWidth="1.3"
                        />
                        <text
                          x={padLeft + 4}
                          y={Math.max(padTop + 9, budgetY - 4)}
                          className="fill-current text-red-600 font-mono text-[9px] font-semibold"
                        >
                          Custo Total: {formatCompactBRL(finSummary.custoTotalDaObra)}
                        </text>
                      </g>
                    )}

                    {/* Monthly Stacked Bars (Pago + Em Aberto) */}
                    {monthlySeries.map((m, idx) => {
                      const cx = getX(idx);
                      const isHovered = activeMonthPoint?.ym === m.ym;
                      const yPago = getYMonth(m.pagoMes);
                      const hPago = Math.max(0, padTop + plotH - yPago);
                      const yTotal = getYMonth(m.lancadoMes);
                      const hOpen = Math.max(0, yPago - yTotal);
                      const showLabel = idx % labelStep === 0 || idx === monthlySeries.length - 1;

                      return (
                        <g
                          key={m.ym}
                          onMouseEnter={() => setHoveredMonthYm(m.ym)}
                          className="cursor-pointer"
                        >
                          {hPago > 0 && (
                            <rect
                              x={cx - barW / 2}
                              y={yPago}
                              width={barW}
                              height={Math.max(2, hPago)}
                              rx="2"
                              fill="#1d4ed8"
                              fillOpacity={isHovered ? 0.9 : 0.72}
                            />
                          )}
                          {hOpen > 0 && (
                            <rect
                              x={cx - barW / 2}
                              y={yTotal}
                              width={barW}
                              height={Math.max(2, hOpen)}
                              rx="2"
                              fill="#f59e0b"
                              fillOpacity={isHovered ? 0.92 : 0.72}
                            />
                          )}
                          {showLabel && (
                            <text
                              x={cx}
                              y={svgH - 6}
                              textAnchor="middle"
                              className={`font-mono text-[9.5px] ${
                                isHovered
                                  ? 'fill-current text-blue-700 font-bold'
                                  : 'fill-current text-slate-500'
                              }`}
                            >
                              {m.label}
                            </text>
                          )}
                          <rect
                            x={cx - stepW / 2}
                            y={padTop}
                            width={stepW}
                            height={plotH + 22}
                            fill="transparent"
                          >
                            <title>
                              {`${m.label}: Pago ${formatCurrency(m.pagoMes)} | Em aberto ${formatCurrency(m.emAbertoMes)} | Acum. Pago ${formatCurrency(m.acumuladoPago)} | Acum. Lançado ${formatCurrency(m.acumuladoLancado)}`}
                            </title>
                          </rect>
                        </g>
                      );
                    })}

                    {/* Cumulative Lancado line (if any open entries) */}
                    {finSummary.totalEmAberto > 0 && monthlySeries.length > 1 && (
                      <polyline
                        fill="none"
                        stroke="#d97706"
                        strokeWidth="1.8"
                        strokeDasharray="4 3"
                        points={lancadoCumPts}
                      />
                    )}

                    {/* Cumulative Paid line */}
                    {monthlySeries.length > 1 && (
                      <polyline
                        fill="none"
                        stroke="#059669"
                        strokeWidth="2.4"
                        points={paidCumPts}
                      />
                    )}

                    {monthlySeries.map((m, idx) => {
                      const cx = getX(idx);
                      const cyPago = getYCum(m.acumuladoPago);
                      const cyLancado = getYCum(m.acumuladoLancado);
                      const isHovered = activeMonthPoint?.ym === m.ym;
                      return (
                        <g key={`pts-${m.ym}`} className="pointer-events-none">
                          {finSummary.totalEmAberto > 0 && (
                            <circle
                              cx={cx}
                              cy={cyLancado}
                              r={isHovered ? 4 : 2.8}
                              fill="#d97706"
                              stroke="#fff"
                              strokeWidth="1.2"
                            />
                          )}
                          <circle
                            cx={cx}
                            cy={cyPago}
                            r={isHovered ? 5 : 3.5}
                            fill="#059669"
                            stroke="#fff"
                            strokeWidth="1.5"
                          />
                        </g>
                      );
                    })}
                  </svg>
                );
              })()}

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-slate-500">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-sm bg-blue-700" /> Pago no Mês
                </span>
                {finSummary.totalEmAberto > 0 && (
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-sm bg-amber-500" /> Em Aberto no Mês
                  </span>
                )}
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-0.5 w-3 bg-emerald-600" /> Acumulado Pago
                </span>
                {finSummary.totalEmAberto > 0 && (
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-0.5 w-3 border-t-2 border-dashed border-amber-600" /> Acumulado Lançado
                  </span>
                )}
                {finSummary.custoTotalDaObra > 0 && (
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-0.5 w-3 border-t border-dashed border-red-600" /> Custo Total da Obra
                  </span>
                )}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Ledger Filter + Table */}
      <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Lançamentos Financeiros</h2>
            <p className="mt-0.5 text-[11px] font-mono text-slate-500 tabular-nums">
              {filteredRows.length} {filteredRows.length === 1 ? 'registro' : 'registros'} · Pago:{' '}
              <strong className="text-slate-900">{formatCurrency(filteredTotals.pago)}</strong> · Em aberto:{' '}
              <strong className="text-amber-700">{formatCurrency(filteredTotals.emAberto)}</strong> · Total despesas:{' '}
              <strong className="text-blue-700">{formatCurrency(filteredTotals.totalDespesas)}</strong>
              {filteredTotals.aportes > 0 && (
                <>
                  {' · Aportes: '}
                  <strong className="text-emerald-700">
                    {formatCurrency(filteredTotals.aportes)}
                  </strong>
                </>
              )}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={filterCat}
              onChange={(e) => setFilterCat(e.target.value as 'todas' | FinanceCategory)}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-700 focus:border-blue-600 focus:outline-none"
            >
              <option value="todas">Todas categorias</option>
              {FINANCE_CATEGORIES_ORDER.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <select
              value={filterStatus}
              onChange={(e) =>
                setFilterStatus(e.target.value as 'todos' | LancamentoFinanceiro['status'])
              }
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-700 focus:border-blue-600 focus:outline-none"
            >
              <option value="todos">Todos status</option>
              <option value="pago">Pago</option>
              <option value="previsto">Previsto</option>
              <option value="atrasado">Atrasado</option>
            </select>
          </div>
        </div>

        {filteredRows.length === 0 ? (
          <div className="py-12 px-6 text-center">
            <p className="text-sm font-medium text-slate-800">Nenhum lançamento encontrado</p>
            <p className="mt-1 text-xs text-slate-500">
              Registre despesas, medições ou aportes para acompanhar o desempenho financeiro.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <th className="px-4 py-3 font-semibold">Data</th>
                  <th className="px-4 py-3 font-semibold">Descrição</th>
                  <th className="px-4 py-3 font-semibold">Categoria / Etapa</th>
                  <th className="px-4 py-3 font-semibold">Tipo</th>
                  <th className="px-4 py-3 font-semibold text-right">Valor</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  {canLaunch && <th className="px-4 py-3 font-semibold text-right">Ações</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredRows.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-mono text-slate-600 tabular-nums whitespace-nowrap">
                      {formatDateBR(row.data)}
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-900">{row.descricao}</td>
                    <td className="px-4 py-3 text-slate-600">
                      {row.categoria} ·{' '}
                      <span className="text-slate-400">
                        {project.etapas.find((e) => e.id === row.etapaId)?.nome || 'Geral'}
                      </span>
                    </td>
                    <td className="px-4 py-3 capitalize text-slate-600">{row.tipo}</td>
                    <td
                      className={`px-4 py-3 text-right font-mono font-semibold tabular-nums whitespace-nowrap ${
                        row.tipo === 'aporte' ? 'text-emerald-700' : 'text-slate-900'
                      }`}
                    >
                      {row.tipo === 'aporte' ? '+' : ''}
                      {formatCurrency(row.valor)}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {canLaunch ? (
                        <select
                          value={row.status}
                          onChange={(e) =>
                            onUpdateLancamento(row.id, {
                              status: e.target.value as LancamentoFinanceiro['status'],
                            })
                          }
                          className={`rounded border border-slate-200 bg-white px-2 py-1 text-xs font-medium ${
                            row.status === 'pago'
                              ? 'text-emerald-700'
                              : row.status === 'atrasado'
                                ? 'text-red-600'
                                : 'text-amber-700'
                          }`}
                        >
                          <option value="pago">Pago</option>
                          <option value="previsto">Previsto</option>
                          <option value="atrasado">Atrasado</option>
                        </select>
                      ) : (
                        <span
                          className={`font-medium capitalize ${
                            row.status === 'pago'
                              ? 'text-emerald-700'
                              : row.status === 'atrasado'
                                ? 'text-red-600'
                                : 'text-amber-700'
                          }`}
                        >
                          {row.status}
                        </span>
                      )}
                    </td>
                    {canLaunch && (
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => onDeleteLancamento(row.id)}
                          className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                          title="Excluir lançamento"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Category Drill-Down Modal (Tudo o que está sendo mensurado na categoria) */}
      {selectedCategoryDetail && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-3 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="cat-detail-title"
        >
          <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <h3 id="cat-detail-title" className="text-base font-bold text-slate-900">
                  Detalhamento — {selectedCategoryDetail.categoria}
                </h3>
                <p className="text-xs text-slate-500">
                  Tudo o que está sendo mensurado nesta categoria: valores pagos, em aberto, composição por etapa e lançamentos individuais
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCategory(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                aria-label="Fechar detalhamento"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              {/* 4 Summary Tiles */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-4">
                  <span className="text-[11px] font-semibold text-blue-800">
                    Pago (Efetivado)
                  </span>
                  <p className="mt-1.5 font-mono text-lg font-bold text-slate-900 tabular-nums">
                    {formatCurrency(selectedCategoryDetail.pago)}
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-600 tabular-nums">
                    {formatNumber(selectedCategoryDetail.pctDoTotalPago, 1)}% do total pago da obra
                  </p>
                </div>

                <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4">
                  <span className="text-[11px] font-semibold text-amber-800">
                    Em Aberto (A Pagar)
                  </span>
                  <p className="mt-1.5 font-mono text-lg font-bold text-amber-800 tabular-nums">
                    {formatCurrency(selectedCategoryDetail.emAberto)}
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-600 tabular-nums">
                    Previsto: {formatCurrency(selectedCategoryDetail.previsto)} · Atrasado:{' '}
                    {formatCurrency(selectedCategoryDetail.atrasado)}
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <span className="text-[11px] font-semibold text-slate-700">
                    Total Lançado na Categoria
                  </span>
                  <p className="mt-1.5 font-mono text-lg font-bold text-slate-900 tabular-nums">
                    {formatCurrency(selectedCategoryDetail.totalLancado)}
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-600 tabular-nums">
                    {selectedCategoryDetail.count}{' '}
                    {selectedCategoryDetail.count === 1 ? 'lançamento' : 'lançamentos'} ·{' '}
                    {formatNumber(selectedCategoryDetail.pctDoTotalLancado, 1)}% do lançado total
                  </p>
                </div>

                {selectedCategoryDetail.orcado > 0 ? (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4">
                    <span className="text-[11px] font-semibold text-emerald-800">
                      Orçado vs. Saldo ({selectedCategoryDetail.categoria})
                    </span>
                    <p className="mt-1.5 font-mono text-lg font-bold text-slate-900 tabular-nums">
                      {formatCurrency(selectedCategoryDetail.orcado)}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-700 tabular-nums">
                      Saldo (orçado − pago):{' '}
                      <strong
                        className={
                          selectedCategoryDetail.saldoOrcadoPago >= 0
                            ? 'text-emerald-700'
                            : 'text-red-600'
                        }
                      >
                        {formatCurrency(selectedCategoryDetail.saldoOrcadoPago)}
                      </strong>{' '}
                      ({formatNumber(selectedCategoryDetail.pctDoOrcadoPago, 1)}% pago)
                    </p>
                  </div>
                ) : (
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                    <span className="text-[11px] font-semibold text-slate-700">
                      Referência Outros Custos da Obra
                    </span>
                    <p className="mt-1.5 font-mono text-lg font-bold text-slate-900 tabular-nums">
                      {formatCurrency(selectedCategoryDetail.poolOrcadoOutros)}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-600 tabular-nums">
                      Pago nas 4 categorias de outros:{' '}
                      <strong>{formatCurrency(finSummary.totalOutrosCategoriasPago)}</strong>
                    </p>
                  </div>
                )}
              </div>

              {/* Composição por Etapa */}
              <div className="space-y-2.5">
                <div className="flex items-center gap-2">
                  <Layers className="h-4 w-4 text-blue-700" />
                  <h4 className="text-xs font-bold uppercase tracking-wide text-slate-700">
                    Composição Mensurada por Etapa da Obra
                  </h4>
                </div>

                {selectedCategoryDetail.byStage.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-slate-200 p-4 text-center text-xs text-slate-500">
                    Nenhuma etapa com valores orçados ou lançamentos vinculados nesta categoria até o momento.
                  </p>
                ) : (
                  <div className="overflow-x-auto rounded-xl border border-slate-200">
                    <table className="w-full border-collapse text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                          <th className="px-3.5 py-2.5 font-semibold">Etapa / Origem</th>
                          {selectedCategoryDetail.orcado > 0 && (
                            <th className="px-3.5 py-2.5 font-semibold text-right">Orçado Etapa</th>
                          )}
                          <th className="px-3.5 py-2.5 font-semibold text-right">Pago</th>
                          <th className="px-3.5 py-2.5 font-semibold text-right">Em Aberto</th>
                          <th className="px-3.5 py-2.5 font-semibold text-right">Total Lançado</th>
                          <th className="px-3.5 py-2.5 font-semibold text-right">Qtd.</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {selectedCategoryDetail.byStage.map((st) => (
                          <tr key={st.etapaId} className="hover:bg-slate-50">
                            <td className="px-3.5 py-2 font-medium text-slate-900">
                              {st.etapaNome}
                            </td>
                            {selectedCategoryDetail.orcado > 0 && (
                              <td className="px-3.5 py-2 text-right font-mono text-slate-700 tabular-nums">
                                {formatCurrency(st.orcadoEtapa)}
                              </td>
                            )}
                            <td className="px-3.5 py-2 text-right font-mono font-semibold text-blue-700 tabular-nums">
                              {formatCurrency(st.pago)}
                            </td>
                            <td className="px-3.5 py-2 text-right font-mono text-amber-700 tabular-nums">
                              {formatCurrency(st.emAberto)}
                            </td>
                            <td className="px-3.5 py-2 text-right font-mono font-semibold text-slate-900 tabular-nums">
                              {formatCurrency(st.totalLancado)}
                            </td>
                            <td className="px-3.5 py-2 text-right font-mono text-slate-500 tabular-nums">
                              {st.count}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot>
                        <tr className="border-t-2 border-slate-200 bg-slate-50 font-mono font-semibold text-slate-900 tabular-nums">
                          <td className="px-3.5 py-2.5 font-sans">Total da Categoria</td>
                          {selectedCategoryDetail.orcado > 0 && (
                            <td className="px-3.5 py-2.5 text-right">
                              {formatCurrency(selectedCategoryDetail.orcado)}
                            </td>
                          )}
                          <td className="px-3.5 py-2.5 text-right text-blue-700">
                            {formatCurrency(selectedCategoryDetail.pago)}
                          </td>
                          <td className="px-3.5 py-2.5 text-right text-amber-700">
                            {formatCurrency(selectedCategoryDetail.emAberto)}
                          </td>
                          <td className="px-3.5 py-2.5 text-right">
                            {formatCurrency(selectedCategoryDetail.totalLancado)}
                          </td>
                          <td className="px-3.5 py-2.5 text-right">
                            {selectedCategoryDetail.count}
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                )}
              </div>

              {/* Lista dos Lançamentos da Categoria */}
              <div className="space-y-2.5">
                <div className="flex items-center gap-2">
                  <Receipt className="h-4 w-4 text-blue-700" />
                  <h4 className="text-xs font-bold uppercase tracking-wide text-slate-700">
                    Lançamentos Financeiros Computados ({selectedCategoryDetail.entries.length})
                  </h4>
                </div>

                {selectedCategoryDetail.entries.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-slate-200 p-4 text-center text-xs text-slate-500">
                    Nenhum lançamento registrado nesta categoria ainda.
                  </p>
                ) : (
                  <div className="overflow-x-auto rounded-xl border border-slate-200">
                    <table className="w-full border-collapse text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                          <th className="px-3.5 py-2.5 font-semibold">Data</th>
                          <th className="px-3.5 py-2.5 font-semibold">Descrição</th>
                          <th className="px-3.5 py-2.5 font-semibold">Etapa</th>
                          <th className="px-3.5 py-2.5 font-semibold">Tipo</th>
                          <th className="px-3.5 py-2.5 font-semibold">Status</th>
                          <th className="px-3.5 py-2.5 font-semibold text-right">Valor</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {selectedCategoryDetail.entries.map((entry) => (
                          <tr key={entry.id} className="hover:bg-slate-50">
                            <td className="px-3.5 py-2 font-mono text-slate-600 tabular-nums whitespace-nowrap">
                              {formatDateBR(entry.data)}
                            </td>
                            <td className="px-3.5 py-2 font-medium text-slate-900">
                              {entry.descricao}
                            </td>
                            <td className="px-3.5 py-2 text-slate-600">
                              {project.etapas.find((e) => e.id === entry.etapaId)?.nome || 'Geral'}
                            </td>
                            <td className="px-3.5 py-2 capitalize text-slate-600">{entry.tipo}</td>
                            <td className="px-3.5 py-2">
                              <span
                                className={`font-semibold capitalize ${
                                  entry.status === 'pago'
                                    ? 'text-emerald-700'
                                    : entry.status === 'atrasado'
                                      ? 'text-red-600'
                                      : 'text-amber-700'
                                }`}
                              >
                                {entry.status}
                              </span>
                            </td>
                            <td className="px-3.5 py-2 text-right font-mono font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                              {formatCurrency(entry.valor)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Referência Informativa de Compras (somente em Materiais) */}
              {selectedCategoryDetail.categoria === 'Materiais' &&
                finSummary.comprasAtivas.length > 0 && (
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <ShoppingCart className="h-4 w-4 text-slate-700" />
                        <h4 className="text-xs font-bold text-slate-900">
                          Referência Cruzada: Compras de Materiais ({finSummary.comprasAtivas.length})
                        </h4>
                      </div>
                      <span className="font-mono text-xs font-bold text-slate-900 tabular-nums">
                        Total em Compras: {formatCurrency(finSummary.comprasMaterialTotal)}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-600">
                      Os cálculos do painel financeiro consideram os <strong>Lançamentos Financeiros</strong> acima ({formatCurrency(selectedCategoryDetail.totalLancado)}). Abaixo estão os pedidos aprovados/entregues/pagos da aba Compras para conferência:
                    </p>
                    <div className="max-h-40 overflow-y-auto rounded-lg border border-slate-200 bg-white">
                      <table className="w-full border-collapse text-left text-[11px]">
                        <thead>
                          <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                            <th className="px-3 py-2 font-semibold">Data</th>
                            <th className="px-3 py-2 font-semibold">Material</th>
                            <th className="px-3 py-2 font-semibold">Status</th>
                            <th className="px-3 py-2 font-semibold text-right">Valor Total</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {finSummary.comprasAtivas.map((c) => (
                            <tr key={c.id}>
                              <td className="px-3 py-1.5 font-mono text-slate-600 tabular-nums">
                                {formatDateBR(c.data)}
                              </td>
                              <td className="px-3 py-1.5 font-medium text-slate-900">
                                {c.material} ({formatNumber(c.quantidade)} {c.unidade})
                              </td>
                              <td className="px-3 py-1.5 capitalize text-slate-600">{c.status}</td>
                              <td className="px-3 py-1.5 text-right font-mono font-semibold text-slate-900 tabular-nums">
                                {formatCurrency(c.valorTotal)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-6 py-3.5">
              <button
                type="button"
                onClick={() => {
                  setFilterCat(selectedCategoryDetail.categoria);
                  setFilterStatus('todos');
                  setSelectedCategory(null);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100"
              >
                <Filter className="h-3.5 w-3.5 text-blue-700" />
                Filtrar tabela abaixo por {selectedCategoryDetail.categoria}
              </button>

              <div className="flex items-center gap-2">
                {canLaunch && (
                  <button
                    type="button"
                    onClick={() => handleOpenNewForCategory(selectedCategoryDetail.categoria)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-800"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Novo lançamento em {selectedCategoryDetail.categoria}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setSelectedCategory(null)}
                  className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100"
                >
                  Fechar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* New Financial Entry Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <h3 className="text-base font-semibold text-slate-900">Novo Lançamento Financeiro</h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4 p-6">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Tipo</label>
                  <select
                    value={tipo}
                    onChange={(e) => setTipo(e.target.value as FinanceType)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  >
                    <option value="despesa">Despesa</option>
                    <option value="medicao">Pagamento de Medição</option>
                    <option value="aporte">Aporte / Entrada</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Data</label>
                  <input
                    type="date"
                    required
                    value={data}
                    onChange={(e) => setData(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums focus:border-blue-600 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Categoria</label>
                  <select
                    value={categoria}
                    onChange={(e) => setCategoria(e.target.value as FinanceCategory)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  >
                    {FINANCE_CATEGORIES_ORDER.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Etapa</label>
                  <select
                    value={etapaId}
                    onChange={(e) => setEtapaId(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  >
                    <option value="">Geral da Obra</option>
                    {project.etapas.map((etp) => (
                      <option key={etp.id} value={etp.id}>
                        {etp.nome}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Descrição *</label>
                <input
                  type="text"
                  required
                  value={descricao}
                  onChange={(e) => setDescricao(e.target.value)}
                  placeholder="Ex: Concreto usinado FCK 30 / Pagamento empreiteiro"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Valor (R$) *</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={valor}
                    onChange={(e) => setValor(e.target.value)}
                    placeholder="0,00"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Status</label>
                  <select
                    value={status}
                    onChange={(e) =>
                      setStatus(e.target.value as LancamentoFinanceiro['status'])
                    }
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  >
                    <option value="pago">Pago</option>
                    <option value="previsto">Previsto</option>
                    <option value="atrasado">Atrasado</option>
                  </select>
                </div>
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
                  Salvar Lançamento
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
