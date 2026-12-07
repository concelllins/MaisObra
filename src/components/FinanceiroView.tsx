import React, { useMemo, useState } from 'react';
import { Download, Plus, Trash2, TrendingDown, TrendingUp, Wallet, X } from 'lucide-react';
import {
  FinanceCategory,
  FinanceType,
  LancamentoFinanceiro,
  ObraProject,
} from '../types';
import { downloadCSV, formatCurrency, formatDateBR, formatNumber, todayISO } from '../utils/format';
import { computeProjectLaborSummary } from '../utils/viability';

interface FinanceiroViewProps {
  project: ObraProject;
  canLaunch: boolean;
  onAddLancamento: (item: Omit<LancamentoFinanceiro, 'id'>) => void;
  onUpdateLancamento: (id: string, patch: Partial<LancamentoFinanceiro>) => void;
  onDeleteLancamento: (id: string) => void;
}

const CATEGORIES: FinanceCategory[] = [
  'Materiais',
  'Mão de Obra',
  'Equipamentos',
  'Serviços Terceiros',
  'Projetos e Taxas',
  'Outros',
];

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

  // Form
  const [data, setData] = useState(todayISO());
  const [tipo, setTipo] = useState<FinanceType>('despesa');
  const [categoria, setCategoria] = useState<FinanceCategory>('Materiais');
  const [etapaId, setEtapaId] = useState('');
  const [descricao, setDescricao] = useState('');
  const [valor, setValor] = useState('');
  const [status, setStatus] = useState<LancamentoFinanceiro['status']>('pago');

  const summary = useMemo(() => {
    const orcamentoEtapas = project.etapas.reduce((acc, e) => acc + e.valorOrcado, 0);
    const orcamentoPrevisto =
      project.orcamentoTotalPrevisto > 0 ? project.orcamentoTotalPrevisto : orcamentoEtapas;

    const totalDespesas = project.financeiro
      .filter((f) => f.tipo !== 'aporte')
      .reduce((acc, f) => acc + f.valor, 0);

    const totalPago = project.financeiro
      .filter((f) => f.tipo !== 'aporte' && f.status === 'pago')
      .reduce((acc, f) => acc + f.valor, 0);

    const totalAportes = project.financeiro
      .filter((f) => f.tipo === 'aporte')
      .reduce((acc, f) => acc + f.valor, 0);

    const saldoOrcamento = orcamentoPrevisto - totalDespesas;
    const desvioPct = orcamentoPrevisto > 0 ? ((totalDespesas - orcamentoPrevisto) / orcamentoPrevisto) * 100 : 0;

    return {
      orcamentoPrevisto,
      totalDespesas,
      totalPago,
      totalAportes,
      saldoOrcamento,
      desvioPct,
    };
  }, [project]);

  const laborSummary = useMemo(() => computeProjectLaborSummary(project), [project]);

  const categoryBreakdown = useMemo(() => {
    const map: Record<string, number> = {};
    CATEGORIES.forEach((c) => {
      map[c] = 0;
    });
    project.financeiro
      .filter((f) => f.tipo !== 'aporte')
      .forEach((f) => {
        map[f.categoria] = (map[f.categoria] || 0) + f.valor;
      });
    const maxVal = Math.max(1, ...Object.values(map));
    return CATEGORIES.map((c) => ({
      categoria: c,
      total: map[c],
      pctOfMax: (map[c] / maxVal) * 100,
      pctOfTotal: summary.totalDespesas > 0 ? (map[c] / summary.totalDespesas) * 100 : 0,
    }));
  }, [project.financeiro, summary.totalDespesas]);

  // Monthly cumulative SVG chart points
  const monthlySeries = useMemo(() => {
    const map = new Map<string, number>();
    project.financeiro
      .filter((f) => f.tipo !== 'aporte' && f.data)
      .forEach((f) => {
        const ym = f.data.slice(0, 7); // YYYY-MM
        map.set(ym, (map.get(ym) || 0) + f.valor);
      });
    const sortedKeys = Array.from(map.keys()).sort();
    let cumulative = 0;
    return sortedKeys.map((ym) => {
      const mensal = map.get(ym) || 0;
      cumulative += mensal;
      const [y, m] = ym.split('-');
      return {
        label: `${m}/${y.slice(2)}`,
        mensal,
        acumulado: cumulative,
      };
    });
  }, [project.financeiro]);

  const filteredRows = useMemo(() => {
    return project.financeiro.filter((f) => {
      if (filterCat !== 'todas' && f.categoria !== filterCat) return false;
      if (filterStatus !== 'todos' && f.status !== filterStatus) return false;
      return true;
    });
  }, [project.financeiro, filterCat, filterStatus]);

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

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            Controle Financeiro & Desempenho
          </h1>
          <p className="text-xs text-slate-500">
            Fluxo de caixa, despesas por categoria, medições, desvios orçamentários e gráficos de desempenho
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

      {/* 4 Financial KPIs */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <span className="text-xs text-slate-500">Custo Total da Obra</span>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {formatCurrency(summary.orcamentoPrevisto)}
          </p>
          <p className="mt-2 text-xs text-slate-500 tabular-nums">
            Mão de Obra Total:{' '}
            <strong className="text-slate-700">
              {formatCurrency(laborSummary.custoTotalMaoDeObra)}
            </strong>{' '}
            ({formatNumber(laborSummary.percentualSobreOrcamento, 1)}%)
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <span className="text-xs text-slate-500">Total Realizado / Comprometido</span>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {formatCurrency(summary.totalDespesas)}
          </p>
          <p className="mt-2 text-xs text-slate-500 tabular-nums">
            Pago: <strong>{formatCurrency(summary.totalPago)}</strong> · MO lançada:{' '}
            <strong>{formatCurrency(laborSummary.maoDeObraRealizadaFin)}</strong>
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Saldo / Desvio Orçamentário</span>
            {summary.saldoOrcamento >= 0 ? (
              <TrendingUp className="h-4 w-4 text-emerald-600" />
            ) : (
              <TrendingDown className="h-4 w-4 text-red-600" />
            )}
          </div>
          <p
            className={`mt-2 font-mono text-2xl font-semibold tabular-nums ${
              summary.saldoOrcamento >= 0 ? 'text-emerald-700' : 'text-red-600'
            }`}
          >
            {formatCurrency(summary.saldoOrcamento)}
          </p>
          <p className="mt-2 text-xs text-slate-500 tabular-nums">
            Desvio: {summary.desvioPct > 0 ? `+${formatNumber(summary.desvioPct, 1)}%` : `${formatNumber(summary.desvioPct, 1)}%`}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Aportes Recebidos</span>
            <Wallet className="h-4 w-4 text-blue-700" />
          </div>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {formatCurrency(summary.totalAportes)}
          </p>
          <p className="mt-2 text-xs text-slate-500 tabular-nums">
            Caixa líquido: {formatCurrency(summary.totalAportes - summary.totalPago)}
          </p>
        </div>
      </section>

      {/* Performance Charts */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Desembolso por Categoria */}
        <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-6">
          <h2 className="text-sm font-semibold text-slate-900">
            Desembolso por Categoria
          </h2>
          <p className="text-xs text-slate-500">Distribuição real dos custos lançados</p>

          <div className="mt-5 space-y-3.5">
            {categoryBreakdown.map((item) => (
              <div key={item.categoria} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-700">
                    {item.categoria}
                    {item.categoria === 'Mão de Obra' && laborSummary.custoTotalMaoDeObra > 0 && (
                      <span className="ml-1.5 font-mono text-[11px] font-normal text-amber-700 tabular-nums">
                        (Total obra: {formatCurrency(laborSummary.custoTotalMaoDeObra)})
                      </span>
                    )}
                  </span>
                  <span className="font-mono text-slate-900 tabular-nums">
                    {formatCurrency(item.total)}{' '}
                    <span className="text-slate-400">({formatNumber(item.pctOfTotal, 1)}%)</span>
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded bg-slate-100">
                  <div
                    className="h-full bg-blue-700 transition-all duration-300"
                    style={{ width: `${item.pctOfMax}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Curva de Desembolso Mensal (SVG) */}
        <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-6">
          <h2 className="text-sm font-semibold text-slate-900">
            Curva de Evolução Financeira Mensal
          </h2>
          <p className="text-xs text-slate-500">
            Desembolso mensal (barras) e acumulado (linha) vs. teto orçado
          </p>

          {monthlySeries.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <p className="text-xs text-slate-500">
                Lance despesas ou medições para visualizar a curva mensal de desempenho financeiro.
              </p>
            </div>
          ) : (
            <div className="mt-4">
              {(() => {
                const maxVal = Math.max(
                  summary.orcamentoPrevisto,
                  ...monthlySeries.map((m) => m.acumulado),
                  1
                );
                const svgW = 480;
                const svgH = 190;
                const padX = 24;
                const padY = 20;
                const plotW = svgW - padX * 2;
                const plotH = svgH - padY * 2;
                const barW = Math.min(36, plotW / Math.max(1, monthlySeries.length * 1.6));

                const points = monthlySeries
                  .map((m, idx) => {
                    const x =
                      monthlySeries.length === 1
                        ? padX + plotW / 2
                        : padX + (idx / (monthlySeries.length - 1)) * plotW;
                    const y = padY + plotH - (m.acumulado / maxVal) * plotH;
                    return `${x},${y}`;
                  })
                  .join(' ');

                const budgetY =
                  summary.orcamentoPrevisto > 0
                    ? padY + plotH - (summary.orcamentoPrevisto / maxVal) * plotH
                    : null;

                return (
                  <svg viewBox={`0 0 ${svgW} ${svgH}`} className="w-full h-48 overflow-visible">
                    {/* Grid lines */}
                    {[0, 0.5, 1].map((t) => {
                      const y = padY + plotH * t;
                      return (
                        <line
                          key={t}
                          x1={padX}
                          y1={y}
                          x2={svgW - padX}
                          y2={y}
                          stroke="#e2e8f0"
                          strokeWidth="1"
                        />
                      );
                    })}

                    {/* Budget ceiling line */}
                    {budgetY !== null && (
                      <line
                        x1={padX}
                        y1={budgetY}
                        x2={svgW - padX}
                        y2={budgetY}
                        stroke="#dc2626"
                        strokeDasharray="4 4"
                        strokeWidth="1.2"
                      />
                    )}

                    {/* Monthly bars */}
                    {monthlySeries.map((m, idx) => {
                      const x =
                        monthlySeries.length === 1
                          ? padX + plotW / 2
                          : padX + (idx / (monthlySeries.length - 1)) * plotW;
                      const h = (m.mensal / maxVal) * plotH;
                      return (
                        <g key={m.label}>
                          <rect
                            x={x - barW / 2}
                            y={padY + plotH - h}
                            width={barW}
                            height={Math.max(2, h)}
                            rx="3"
                            fill="#cbd5e1"
                          />
                          <text
                            x={x}
                            y={svgH - 2}
                            textAnchor="middle"
                            fontSize="10"
                            fill="#64748b"
                          >
                            {m.label}
                          </text>
                        </g>
                      );
                    })}

                    {/* Cumulative line */}
                    {monthlySeries.length > 1 && (
                      <polyline
                        fill="none"
                        stroke="#1d4ed8"
                        strokeWidth="2.5"
                        points={points}
                      />
                    )}
                    {monthlySeries.map((m, idx) => {
                      const x =
                        monthlySeries.length === 1
                          ? padX + plotW / 2
                          : padX + (idx / (monthlySeries.length - 1)) * plotW;
                      const y = padY + plotH - (m.acumulado / maxVal) * plotH;
                      return (
                        <circle key={m.label} cx={x} cy={y} r="4" fill="#1d4ed8" stroke="#fff" strokeWidth="1.5">
                          <title>{`${m.label}: Mensal ${formatCurrency(m.mensal)} | Acumulado ${formatCurrency(m.acumulado)}`}</title>
                        </circle>
                      );
                    })}
                  </svg>
                );
              })()}
              <div className="mt-2 flex flex-wrap items-center gap-4 text-[11px] text-slate-500">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-sm bg-slate-300" /> Gasto Mensal
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-0.5 w-3 bg-blue-700" /> Acumulado
                </span>
                {summary.orcamentoPrevisto > 0 && (
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-0.5 w-3 border-t border-dashed border-red-600" /> Teto Orçado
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
          <h2 className="text-sm font-semibold text-slate-900">Lançamentos Financeiros</h2>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={filterCat}
              onChange={(e) => setFilterCat(e.target.value as 'todas' | FinanceCategory)}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-700 focus:border-blue-600 focus:outline-none"
            >
              <option value="todas">Todas categorias</option>
              {CATEGORIES.map((c) => (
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
                    {CATEGORIES.map((c) => (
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
