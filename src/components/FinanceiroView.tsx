import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Calculator,
  CheckCircle2,
  ChevronRight,
  Clock,
  Download,
  Edit3,
  Filter,
  Info,
  Layers,
  Package,
  Plus,
  Receipt,
  Ruler,
  ShoppingCart,
  Trash2,
  TrendingDown,
  TrendingUp,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import {
  FinanceCategory,
  FinanceType,
  Fornecedor,
  LancamentoFinanceiro,
  ObraProject,
  TabId,
  UserRole,
} from '../types';
import { downloadCSV, formatCurrency, formatDateBR, formatNumber, todayISO } from '../utils/format';
import {
  buildProjectPatchFromPropertyField,
  computeLivePropertyMetricsPreview,
  computeProjectFinancialSummary,
  computeProjectViability,
  computePropertyMetricsSummary,
  FINANCE_CATEGORIES_ORDER,
  parseFlexibleDecimal,
  PropertyEditableField,
  roundTwo,
} from '../utils/viability';
import { NavSignal } from '../utils/navTopics';

interface FinanceiroViewProps {
  project: ObraProject;
  fornecedores?: Fornecedor[];
  activeRole?: UserRole;
  canLaunch: boolean;
  canEditParams?: boolean;
  navSignal?: NavSignal | null;
  onTopicSync?: (topicId: string) => void;
  onNavigate?: (tab: TabId) => void;
  onAddLancamento: (item: Omit<LancamentoFinanceiro, 'id'>) => void;
  onUpdateLancamento: (id: string, patch: Partial<LancamentoFinanceiro>) => void;
  onDeleteLancamento: (id: string) => void;
  onUpdateProjectDetails?: (patch: Partial<ObraProject>) => void;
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
  fornecedores = [],
  activeRole,
  canLaunch,
  canEditParams = false,
  navSignal,
  onTopicSync,
  onNavigate,
  onAddLancamento,
  onUpdateLancamento,
  onDeleteLancamento,
  onUpdateProjectDetails,
}) => {
  const [modalOpen, setModalOpen] = useState(false);
  const [filterCat, setFilterCat] = useState<'todas' | FinanceCategory>('todas');
  const [filterStatus, setFilterStatus] = useState<'todos' | LancamentoFinanceiro['status']>('todos');
  const [selectedCategory, setSelectedCategory] = useState<FinanceCategory | null>(null);
  const [modalStageFilter, setModalStageFilter] = useState<string | null>(null);
  const [hoveredMonthYm, setHoveredMonthYm] = useState<string | null>(null);
  const [editingCalcField, setEditingCalcField] = useState<PropertyEditableField | null>(null);
  const [calcDraft, setCalcDraft] = useState('');
  const cancelCalcRef = useRef(false);
  const [editingAportes, setEditingAportes] = useState(false);
  const [aportesDraft, setAportesDraft] = useState('');
  const cancelAportesRef = useRef(false);
  const [editingPrevisto, setEditingPrevisto] = useState(false);
  const [previstoDraft, setPrevistoDraft] = useState('');
  const cancelPrevistoRef = useRef(false);

  const handleSelectCategory = React.useCallback((cat: FinanceCategory | null) => {
    setSelectedCategory(cat);
    setModalStageFilter(null);
  }, []);

  React.useEffect(() => {
    if (!selectedCategory) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleSelectCategory(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedCategory, handleSelectCategory]);

  React.useEffect(() => {
    if (!navSignal) return;
    if (navSignal.type === 'filter') {
      handleSelectCategory(null);
      setFilterCat((navSignal.value as 'todas' | FinanceCategory) || 'todas');
    } else if (navSignal.type === 'overview') {
      handleSelectCategory(null);
      setFilterCat('todas');
    }
  }, [navSignal?.seq, handleSelectCategory]);

  React.useEffect(() => {
    if (!onTopicSync) return;
    if (filterCat !== 'todas') {
      onTopicSync(`filter:${filterCat}`);
    }
  }, [filterCat, onTopicSync]);

  // Form
  const [data, setData] = useState(todayISO());
  const [tipo, setTipo] = useState<FinanceType>('despesa');
  const [categoria, setCategoria] = useState<FinanceCategory>('Materiais');
  const [etapaId, setEtapaId] = useState('');
  const [descricao, setDescricao] = useState('');
  const [valor, setValor] = useState('');
  const [status, setStatus] = useState<LancamentoFinanceiro['status']>('pago');

  const finSummary = useMemo(() => computeProjectFinancialSummary(project), [project]);
  const propMetrics = useMemo(
    () => computePropertyMetricsSummary(project, finSummary),
    [project, finSummary]
  );

  const viability = useMemo(() => computeProjectViability(project), [project]);

  const canEditCalc = canEditParams && Boolean(onUpdateProjectDetails);
  const canEditAportes = activeRole === 'gestor' && Boolean(onUpdateProjectDetails);

  const liveAportesRecebidos = editingAportes
    ? roundTwo(Math.max(0, parseFlexibleDecimal(aportesDraft)))
    : finSummary.aportesRecebidos;
  const liveCaixaLiquido = roundTwo(liveAportesRecebidos - finSummary.totalPago);

  const startEditingAportes = () => {
    if (!canEditAportes) return;
    cancelAportesRef.current = false;
    setEditingAportes(true);
    setAportesDraft(
      finSummary.aportesRecebidos > 0
        ? String(finSummary.aportesRecebidos).replace('.', ',')
        : ''
    );
  };

  const commitEditingAportes = () => {
    if (cancelAportesRef.current) {
      cancelAportesRef.current = false;
      setEditingAportes(false);
      return;
    }
    const parsed = roundTwo(Math.max(0, parseFlexibleDecimal(aportesDraft)));
    setEditingAportes(false);
    if (!onUpdateProjectDetails) return;
    onUpdateProjectDetails({ aportesRecebidosManual: parsed });
  };

  const startEditingPrevisto = () => {
    if (!canEditCalc && activeRole !== 'gestor') return;
    cancelPrevistoRef.current = false;
    setEditingPrevisto(true);
    setPrevistoDraft(
      finSummary.custoTotalPrevisto > 0
        ? String(finSummary.custoTotalPrevisto).replace('.', ',')
        : ''
    );
  };

  const commitEditingPrevisto = () => {
    if (cancelPrevistoRef.current) {
      cancelPrevistoRef.current = false;
      setEditingPrevisto(false);
      return;
    }
    const parsed = roundTwo(Math.max(0, parseFlexibleDecimal(previstoDraft)));
    setEditingPrevisto(false);
    if (!onUpdateProjectDetails) return;
    onUpdateProjectDetails({ orcamentoTotalPrevisto: parsed });
  };

  const recebimentosResumo = useMemo(() => {
    const allAportes = project.financeiro
      .filter((f) => f.tipo === 'aporte')
      .slice()
      .sort((a, b) => b.data.localeCompare(a.data));
    let totalAReceberPrevisto = 0;
    let totalAReceberAtrasado = 0;
    allAportes.forEach((ap) => {
      if (ap.status === 'previsto') totalAReceberPrevisto += Number(ap.valor) || 0;
      else if (ap.status === 'atrasado') totalAReceberAtrasado += Number(ap.valor) || 0;
    });
    const totalPrevistoReceber = roundTwo(
      finSummary.aportesRecebidos + finSummary.aportesEmAberto
    );

    const totalFolhaEquipe = roundTwo(
      (project.colaboradores || []).reduce((acc, col) => {
        const net = (col.pagamentos || []).reduce((sum, pg) => {
          const val = Number(pg.valor) || 0;
          return sum + ((pg.tipo || 'pagamento') === 'desconto' ? -val : val);
        }, 0);
        return acc + net;
      }, 0)
    );

    const diferencaPrevistoEfetivo = roundTwo(
      finSummary.custoTotalPrevisto - finSummary.custoTotalEfetivo
    );
    const pctEfetivoSobrePrevisto =
      finSummary.custoTotalPrevisto > 0
        ? roundTwo((finSummary.custoTotalEfetivo / finSummary.custoTotalPrevisto) * 100)
        : 0;

    return {
      allAportes,
      totalAReceberPrevisto: roundTwo(totalAReceberPrevisto),
      totalAReceberAtrasado: roundTwo(totalAReceberAtrasado),
      totalPrevistoReceber,
      totalFolhaEquipe,
      diferencaPrevistoEfetivo,
      pctEfetivoSobrePrevisto,
    };
  }, [project.financeiro, project.colaboradores, finSummary]);

  const calcPreview = useMemo(
    () =>
      computeLivePropertyMetricsPreview(
        finSummary,
        propMetrics,
        viability.custoEfetivoMaoDeObra,
        editingCalcField,
        calcDraft
      ),
    [finSummary, propMetrics, viability.custoEfetivoMaoDeObra, editingCalcField, calcDraft]
  );

  const startEditingCalcField = (field: PropertyEditableField) => {
    if (!canEditCalc) return;
    cancelCalcRef.current = false;
    setEditingCalcField(field);
    if (field === 'area') {
      setCalcDraft(
        propMetrics.metragemImovel > 0 ? String(propMetrics.metragemImovel).replace('.', ',') : ''
      );
    } else if (field === 'total') {
      setCalcDraft(
        propMetrics.valorTotalPrevistoImovel > 0
          ? String(propMetrics.valorTotalPrevistoImovel).replace('.', ',')
          : ''
      );
    } else if (field === 'prejuizo') {
      setCalcDraft(
        propMetrics.custosAdicionais > 0
          ? String(propMetrics.custosAdicionais).replace('.', ',')
          : ''
      );
    } else if (field === 'm2') {
      setCalcDraft(
        propMetrics.valorPorM2Acabado > 0
          ? String(propMetrics.valorPorM2Acabado).replace('.', ',')
          : ''
      );
    } else {
      setCalcDraft(
        propMetrics.valorM2MoContrato > 0
          ? String(propMetrics.valorM2MoContrato).replace('.', ',')
          : ''
      );
    }
  };

  const commitEditingCalcField = (field: PropertyEditableField) => {
    if (cancelCalcRef.current) {
      cancelCalcRef.current = false;
      setEditingCalcField(null);
      return;
    }
    const parsed = roundTwo(parseFlexibleDecimal(calcDraft));
    setEditingCalcField(null);
    if (!onUpdateProjectDetails) return;
    const patch = buildProjectPatchFromPropertyField(project, finSummary, field, parsed);
    onUpdateProjectDetails(patch);
  };

  const selectedCategoryDetail = useMemo(
    () =>
      selectedCategory
        ? finSummary.categoryBreakdown.find((c) => c.categoria === selectedCategory) ?? null
        : null,
    [finSummary.categoryBreakdown, selectedCategory]
  );

  const modalFilteredEntries = useMemo(() => {
    if (!selectedCategoryDetail) return [];
    if (!modalStageFilter) return selectedCategoryDetail.entries;
    if (modalStageFilter === '__geral__') {
      return selectedCategoryDetail.entries.filter(
        (e) => !e.etapaId || !project.etapas.some((et) => et.id === e.etapaId)
      );
    }
    return selectedCategoryDetail.entries.filter((e) => e.etapaId === modalStageFilter);
  }, [selectedCategoryDetail, modalStageFilter, project.etapas]);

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
    handleSelectCategory(null);
    setTipo('despesa');
    setCategoria(cat);
    setStatus('pago');
    setModalOpen(true);
  };

  const handleOpenNewRecebimento = (nextStatus: 'pago' | 'previsto') => {
    handleSelectCategory(null);
    setTipo('aporte');
    setCategoria('Outros');
    setStatus(nextStatus);
    setData(todayISO());
    setEtapaId('');
    setDescricao('');
    setValor('');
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

      {/* Painel de Recebidos & A Receber + Comparativo Automático Previsto × Efetivo */}
      <section
        id="sec-fin-recebimentos"
        className="grid grid-cols-1 gap-4 xl:grid-cols-12 scroll-mt-20"
      >
        {/* Left: Valores Recebidos & A Receber */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 xl:col-span-6 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-100 pb-3">
            <div>
              <h2 className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-900">
                <Wallet className="h-4 w-4 text-emerald-700" />
                Valores Recebidos & A Receber
              </h2>
              <p className="text-[11px] text-slate-500">
                Aponte entradas do cliente e acompanhe o que ainda está em aberto
              </p>
            </div>
            {canLaunch && (
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleOpenNewRecebimento('pago')}
                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-emerald-800 whitespace-nowrap"
                >
                  <Plus className="h-3 w-3" />
                  Recebido
                </button>
                <button
                  type="button"
                  onClick={() => handleOpenNewRecebimento('previsto')}
                  className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-[11px] font-semibold text-amber-900 hover:bg-amber-100 whitespace-nowrap"
                >
                  <Clock className="h-3 w-3" />
                  A Receber
                </button>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            <div className="rounded-lg border border-emerald-200 bg-emerald-50/60 p-3">
              <span className="block text-[11px] font-medium text-emerald-800">Recebido</span>
              <p className="mt-1 font-mono text-base font-bold text-emerald-900 tabular-nums">
                {formatCurrency(finSummary.aportesRecebidos)}
              </p>
              <span className="block text-[10px] text-emerald-700">
                Caixa real: {formatCurrency(liveCaixaLiquido)}
              </span>
            </div>
            <div className="rounded-lg border border-amber-200 bg-amber-50/60 p-3">
              <span className="block text-[11px] font-medium text-amber-800">A Receber</span>
              <p className="mt-1 font-mono text-base font-bold text-amber-900 tabular-nums">
                {formatCurrency(finSummary.aportesEmAberto)}
              </p>
              <span className="block text-[10px] text-amber-700 tabular-nums">
                {recebimentosResumo.totalAReceberAtrasado > 0
                  ? `${formatCurrency(recebimentosResumo.totalAReceberAtrasado)} atrasado`
                  : 'Previsto em aberto'}
              </span>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
              <span className="block text-[11px] font-medium text-slate-600">
                Total (Rec. + A Rec.)
              </span>
              <p className="mt-1 font-mono text-base font-bold text-slate-900 tabular-nums">
                {formatCurrency(recebimentosResumo.totalPrevistoReceber)}
              </p>
              <span className="block text-[10px] text-slate-500">
                {recebimentosResumo.allAportes.length}{' '}
                {recebimentosResumo.allAportes.length === 1 ? 'registro' : 'registros'}
              </span>
            </div>
          </div>

          {recebimentosResumo.allAportes.length === 0 ? (
            <p className="rounded-lg border border-dashed border-slate-200 bg-slate-50/70 px-3 py-4 text-center text-xs text-slate-600">
              Nenhum recebimento ou valor a receber lançado ainda. Use os botões acima para apontar.
            </p>
          ) : (
            <div className="max-h-48 overflow-y-auto rounded-lg border border-slate-200 divide-y divide-slate-100">
              {recebimentosResumo.allAportes.map((ap) => {
                const isRecebido = ap.status === 'pago';
                const isAtrasado = ap.status === 'atrasado';
                return (
                  <div
                    key={ap.id}
                    className="flex items-center justify-between gap-2 px-3 py-2 text-xs hover:bg-slate-50"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                            isRecebido
                              ? 'bg-emerald-100 text-emerald-800'
                              : isAtrasado
                                ? 'bg-rose-100 text-rose-800'
                                : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {isRecebido ? 'Recebido' : isAtrasado ? 'Atrasado' : 'A Receber'}
                        </span>
                        <span className="font-mono font-semibold text-slate-900 tabular-nums">
                          {formatDateBR(ap.data)}
                        </span>
                        <span className="truncate font-medium text-slate-700">
                          {ap.descricao || 'Aporte do cliente'}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <span
                        className={`font-mono font-bold tabular-nums ${
                          isRecebido ? 'text-emerald-700' : 'text-amber-800'
                        }`}
                      >
                        {formatCurrency(ap.valor)}
                      </span>
                      {canLaunch && !isRecebido && (
                        <button
                          type="button"
                          onClick={() => onUpdateLancamento(ap.id, { status: 'pago' })}
                          className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-1 text-[10px] font-semibold text-emerald-800 hover:bg-emerald-100"
                          title="Marcar como recebido"
                        >
                          <CheckCircle2 className="h-3 w-3" />
                          Receber
                        </button>
                      )}
                      {canLaunch && (
                        <button
                          type="button"
                          onClick={() => onDeleteLancamento(ap.id)}
                          className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                          title="Excluir registro"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Right: Calculadora Automática Interligada — Custo Previsto × Efetivo */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 xl:col-span-6 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-100 pb-3">
            <div>
              <h2 className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-900">
                <Calculator className="h-4 w-4 text-blue-700" />
                Custo Previsto × Custo Efetivo (Automático)
              </h2>
              <p className="text-[11px] text-slate-500">
                Sincronizado com todo o app — alterando o previsto aqui, recalcula em todas as abas
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            <div className="rounded-lg border border-blue-200 bg-blue-50/50 p-3">
              <span className="block text-[11px] font-medium text-blue-800">
                Custo Previsto da Obra
              </span>
              {(canEditCalc || activeRole === 'gestor') && onUpdateProjectDetails ? (
                <div className="mt-1 flex items-center rounded-md border border-blue-200 bg-white px-2 py-1 focus-within:border-blue-600">
                  <span className="mr-1 font-mono text-xs text-slate-500">R$</span>
                  <input
                    type="text"
                    inputMode="decimal"
                    aria-label="Custo previsto da obra (editável)"
                    value={
                      editingPrevisto
                        ? previstoDraft
                        : formatNumber(finSummary.custoTotalPrevisto, 2)
                    }
                    onFocus={(e) => {
                      startEditingPrevisto();
                      requestAnimationFrame(() => e.target.select());
                    }}
                    onChange={(e) => setPrevistoDraft(e.target.value)}
                    onBlur={commitEditingPrevisto}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') e.currentTarget.blur();
                      else if (e.key === 'Escape') {
                        cancelPrevistoRef.current = true;
                        e.currentTarget.blur();
                      }
                    }}
                    className="w-full min-w-0 bg-transparent font-mono text-sm font-bold text-blue-900 tabular-nums focus:outline-none"
                  />
                </div>
              ) : (
                <p className="mt-1 font-mono text-base font-bold text-blue-900 tabular-nums">
                  {formatCurrency(finSummary.custoTotalPrevisto)}
                </p>
              )}
              <span className="mt-0.5 block text-[10px] text-blue-700">Orçamento base global</span>
            </div>

            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
              <span className="block text-[11px] font-medium text-slate-600">
                Custo Efetivo Atual
              </span>
              <p className="mt-1 font-mono text-base font-bold text-slate-900 tabular-nums">
                {formatCurrency(finSummary.custoTotalEfetivo)}
              </p>
              <span className="mt-0.5 block text-[10px] text-slate-500 tabular-nums">
                {formatNumber(recebimentosResumo.pctEfetivoSobrePrevisto, 1)}% do previsto
              </span>
            </div>

            <div
              className={`rounded-lg border p-3 ${
                recebimentosResumo.diferencaPrevistoEfetivo >= 0
                  ? 'border-emerald-200 bg-emerald-50/60'
                  : 'border-rose-200 bg-rose-50/60'
              }`}
            >
              <span
                className={`block text-[11px] font-medium ${
                  recebimentosResumo.diferencaPrevistoEfetivo >= 0
                    ? 'text-emerald-800'
                    : 'text-rose-800'
                }`}
              >
                Diferença (Prev. − Efet.)
              </span>
              <p
                className={`mt-1 font-mono text-base font-bold tabular-nums ${
                  recebimentosResumo.diferencaPrevistoEfetivo >= 0
                    ? 'text-emerald-900'
                    : 'text-rose-700'
                }`}
              >
                {formatCurrency(recebimentosResumo.diferencaPrevistoEfetivo)}
              </p>
              <span
                className={`mt-0.5 block text-[10px] ${
                  recebimentosResumo.diferencaPrevistoEfetivo >= 0
                    ? 'text-emerald-700'
                    : 'text-rose-700'
                }`}
              >
                {recebimentosResumo.diferencaPrevistoEfetivo >= 0
                  ? 'Abaixo do previsto'
                  : 'Acima do previsto'}
              </span>
            </div>
          </div>

          {finSummary.custoTotalPrevisto > 0 && (
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px] text-slate-600">
                <span>Consumo do custo previsto pelo efetivo</span>
                <span className="font-mono font-bold text-slate-900 tabular-nums">
                  {formatNumber(recebimentosResumo.pctEfetivoSobrePrevisto, 1)}%
                </span>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className={`h-full rounded-full transition-all ${
                    recebimentosResumo.pctEfetivoSobrePrevisto > 100
                      ? 'bg-rose-600'
                      : recebimentosResumo.pctEfetivoSobrePrevisto > 80
                        ? 'bg-amber-500'
                        : 'bg-blue-600'
                  }`}
                  style={{
                    width: `${Math.min(100, Math.max(0, recebimentosResumo.pctEfetivoSobrePrevisto))}%`,
                  }}
                />
              </div>
            </div>
          )}

          {/* Origem dos Dados Interligados */}
          <div className="grid grid-cols-2 gap-2 pt-1 text-[11px] sm:grid-cols-3">
            <div className="rounded-lg border border-slate-200 bg-slate-50/70 px-2.5 py-2">
              <span className="block text-slate-500">Mão de Obra</span>
              <span className="font-mono font-bold text-blue-700 tabular-nums">
                {formatCurrency(finSummary.custoTotalMaoDeObra)}
              </span>
            </div>
            <button
              type="button"
              onClick={() => onNavigate?.('colaboradores')}
              className="rounded-lg border border-slate-200 bg-slate-50/70 px-2.5 py-2 text-left hover:border-blue-300 hover:bg-blue-50/40 transition-colors"
            >
              <span className="flex items-center justify-between text-slate-500">
                <span>Folha (Equipe)</span>
                <ChevronRight className="h-3 w-3 text-slate-400" />
              </span>
              <span className="font-mono font-bold text-slate-900 tabular-nums">
                {formatCurrency(recebimentosResumo.totalFolhaEquipe)}
              </span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate?.('compras')}
              className="rounded-lg border border-slate-200 bg-slate-50/70 px-2.5 py-2 text-left hover:border-blue-300 hover:bg-blue-50/40 transition-colors"
            >
              <span className="flex items-center justify-between text-slate-500">
                <span>Materiais</span>
                <ChevronRight className="h-3 w-3 text-slate-400" />
              </span>
              <span className="font-mono font-bold text-slate-900 tabular-nums">
                {formatCurrency(finSummary.custoTotalMateriais)}
              </span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate?.('orcamentos')}
              className="rounded-lg border border-slate-200 bg-slate-50/70 px-2.5 py-2 text-left hover:border-blue-300 hover:bg-blue-50/40 transition-colors"
            >
              <span className="flex items-center justify-between text-slate-500">
                <span>Orç. Aprovados</span>
                <ChevronRight className="h-3 w-3 text-slate-400" />
              </span>
              <span className="font-mono font-bold text-slate-900 tabular-nums">
                {formatCurrency(finSummary.orcamentosAprovadosTotal)}
              </span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate?.('perdas')}
              className="rounded-lg border border-slate-200 bg-slate-50/70 px-2.5 py-2 text-left hover:border-blue-300 hover:bg-blue-50/40 transition-colors"
            >
              <span className="flex items-center justify-between text-slate-500">
                <span>Perdas/Retrab.</span>
                <ChevronRight className="h-3 w-3 text-slate-400" />
              </span>
              <span className="font-mono font-bold text-rose-700 tabular-nums">
                {formatCurrency(finSummary.totalPrejuizo)}
              </span>
            </button>
            <div className="rounded-lg border border-slate-200 bg-slate-50/70 px-2.5 py-2">
              <span className="block text-slate-500">Outros Custos</span>
              <span className="font-mono font-bold text-slate-900 tabular-nums">
                {formatCurrency(finSummary.outrosCustosObra)}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* 4 Financial KPIs — Synchronized with Painel Geral & Resumo */}
      <section id="sec-fin-resumo" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4 scroll-mt-20">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <span className="text-xs text-slate-500">Custo Total da Obra</span>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {formatCurrency(finSummary.custoTotalDaObra)}
          </p>
          <p className="mt-1.5 text-[11px] text-slate-500 tabular-nums">
            Previsto: <strong className="text-slate-700">{formatCurrency(finSummary.custoTotalPrevisto)}</strong>
            {finSummary.excedenteValorPrevisto > 0 ? (
              <span className="font-semibold text-red-700">
                {' '}
                + Excedente: {formatCurrency(finSummary.excedenteValorPrevisto)}
              </span>
            ) : finSummary.totalPrejuizo > 0 ? (
              ` (Prejuízo ${formatCurrency(finSummary.totalPrejuizo)} incluso)`
            ) : (
              ' (Prejuízo R$ 0,00)'
            )}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
            Custo Total Efetivo (MO+Mat+Prej):{' '}
            <strong className="text-slate-800">{formatCurrency(finSummary.custoTotalEfetivo)}</strong>
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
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
            <p className="mt-1 text-[11px] text-slate-500 tabular-nums">
              Outros Custos (inclusos no previsto):{' '}
              <strong className="text-slate-700">
                {formatCurrency(finSummary.outrosCustosObra)}
              </strong>{' '}
              ({formatNumber(finSummary.percentualOutros, 1)}%)
            </p>
          )}
          {propMetrics.metragemImovel > 0 && (
            <p className="mt-1.5 border-t border-slate-100 pt-1.5 text-[11px] text-slate-500 tabular-nums">
              Metragem: <strong className="text-slate-700">{formatNumber(propMetrics.metragemImovel)} m²</strong> ·{' '}
              <strong className="text-blue-700">{formatCurrency(propMetrics.valorPorM2Acabado)}/m²</strong>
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
          {propMetrics.metragemImovel > 0 && (
            <p className="mt-1.5 border-t border-slate-100 pt-1.5 text-[11px] text-slate-500 tabular-nums">
              Executado por m²: <strong className="text-slate-700">{formatCurrency(propMetrics.valorPagoPorM2)}/m²</strong>
            </p>
          )}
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
            Previsto ({formatCurrency(finSummary.custoTotalPrevisto)}) − (M.O. + Mat. + Prejuízo
            {finSummary.orcamentosAprovadosTotal > 0
              ? ` + Orç. aprov. ${formatCompactBRL(finSummary.orcamentosAprovadosTotal)}`
              : ''}
            )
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
          {propMetrics.metragemImovel > 0 && (
            <p className="mt-1.5 border-t border-slate-100 pt-1.5 text-[11px] text-slate-500 tabular-nums">
              Restante por m²:{' '}
              <strong
                className={finSummary.valorRestanteObra >= 0 ? 'text-emerald-700' : 'text-red-600'}
              >
                {formatCurrency(propMetrics.valorRestantePorM2)}/m²
              </strong>
            </p>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Aportes Recebidos</span>
            <Wallet className="h-4 w-4 text-blue-700" />
          </div>
          {canEditAportes ? (
            <div className="mt-2 flex items-center rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 transition-colors focus-within:border-blue-600 focus-within:bg-white">
              <span className="mr-1.5 shrink-0 font-mono text-sm font-medium text-slate-500">
                R$
              </span>
              <input
                type="text"
                inputMode="decimal"
                aria-label="Aportes recebidos na obra (editável pelo gestor)"
                value={
                  editingAportes
                    ? aportesDraft
                    : formatNumber(liveAportesRecebidos, 2)
                }
                onFocus={(e) => {
                  startEditingAportes();
                  requestAnimationFrame(() => e.target.select());
                }}
                onChange={(e) => setAportesDraft(e.target.value)}
                onBlur={commitEditingAportes}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.currentTarget.blur();
                  } else if (e.key === 'Escape') {
                    cancelAportesRef.current = true;
                    e.currentTarget.blur();
                  }
                }}
                className="w-full min-w-0 bg-transparent font-mono text-xl font-semibold text-slate-900 tabular-nums focus:outline-none"
              />
              <Edit3 className="ml-1.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
            </div>
          ) : (
            <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
              {formatCurrency(finSummary.aportesRecebidos)}
            </p>
          )}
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
              className={liveCaixaLiquido >= 0 ? 'text-emerald-700' : 'text-red-600'}
            >
              {formatCurrency(liveCaixaLiquido)}
            </strong>
          </p>
          {canEditAportes &&
            finSummary.aportesRecebidosIsManual &&
            Math.abs(finSummary.aportesRecebidos - finSummary.aportesLancadosRecebidos) >= 0.01 && (
              <div className="mt-1.5 flex items-center justify-between gap-2 border-t border-slate-100 pt-1.5 text-[11px] text-slate-500 tabular-nums">
                <span>
                  Lançamentos: {formatCurrency(finSummary.aportesLancadosRecebidos)}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateProjectDetails?.({ aportesRecebidosManual: null })
                  }
                  className="font-medium text-blue-700 hover:underline"
                >
                  Usar lançamentos
                </button>
              </div>
            )}
        </div>
      </section>

      {/* Calculadora de Metragem, m² & Custo Total Efetivo — Sincronizada com Painel Geral */}
      <section
        id="sec-fin-calculadora"
        className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 scroll-mt-20"
      >
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between border-b border-slate-100 pb-4">
          <div className="flex items-start gap-2.5">
            <div className="mt-0.5 rounded-lg border border-blue-200 bg-blue-50 p-2 text-blue-700">
              <Calculator className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Calculadora Financeira — Metragem do Imóvel &amp; Custo Total Efetivo
              </h2>
              <p className="text-xs text-slate-500">
                O cálculo do Prejuízo (Perdas + Imposto/INSS) é feito dentro do Valor Total Previsto; caso ultrapasse o Valor Previsto, o excedente é apontado em vermelho. Custo Total Efetivo = Mão de Obra + Materiais + Prejuízo de todas as etapas.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 text-[11px] font-medium text-slate-500 shrink-0">
            <Ruler className="h-3.5 w-3.5 text-slate-400" />
            <span className="tabular-nums">
              {canEditCalc ? 'Campos editáveis sincronizados' : 'Modo leitura sincronizado'}
            </span>
          </div>
        </div>

        {/* 5 Editable Property / m² / Prejuízo Inputs */}
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {/* 1. Metragem do Imóvel */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
            <div className="flex items-center justify-between gap-1 text-[11px] font-medium text-slate-500">
              <span>Metragem do Imóvel</span>
              <span className="font-mono text-[10px]">m²</span>
            </div>
            {canEditCalc ? (
              <div className="mt-2 flex items-center rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 focus-within:border-blue-600">
                <input
                  type="text"
                  inputMode="decimal"
                  aria-label="Calculadora: metragem do imóvel em metros quadrados"
                  value={
                    editingCalcField === 'area'
                      ? calcDraft
                      : formatNumber(
                          calcPreview.area,
                          Number.isInteger(calcPreview.area) ? 0 : 2
                        )
                  }
                  onFocus={(e) => {
                    startEditingCalcField('area');
                    requestAnimationFrame(() => e.target.select());
                  }}
                  onChange={(e) => setCalcDraft(e.target.value)}
                  onBlur={() => commitEditingCalcField('area')}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.currentTarget.blur();
                    } else if (e.key === 'Escape') {
                      cancelCalcRef.current = true;
                      e.currentTarget.blur();
                    }
                  }}
                  className="w-full min-w-0 bg-transparent font-mono text-lg font-semibold text-slate-900 tabular-nums focus:outline-none"
                />
                <span className="ml-1 shrink-0 font-mono text-xs font-semibold text-slate-500">
                  m²
                </span>
                <Edit3 className="ml-1.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
              </div>
            ) : (
              <p className="mt-2 font-mono text-lg font-semibold text-slate-900 tabular-nums">
                {formatNumber(propMetrics.metragemImovel)} m²
              </p>
            )}
            <p className="mt-1.5 text-[11px] text-slate-500 tabular-nums">
              Base de área para R$/m²
            </p>
          </div>

          {/* 2. Valor Total Previsto */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
            <div className="flex items-center justify-between gap-1 text-[11px] font-medium text-slate-500">
              <span>Valor Total Previsto</span>
              <span className="font-mono text-[10px]">Incl. Outros</span>
            </div>
            {canEditCalc ? (
              <div className="mt-2 flex items-center rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 focus-within:border-blue-600">
                <span className="mr-1.5 shrink-0 font-mono text-xs font-medium text-slate-500">
                  R$
                </span>
                <input
                  type="text"
                  inputMode="decimal"
                  aria-label="Calculadora: valor total previsto da obra"
                  value={
                    editingCalcField === 'total'
                      ? calcDraft
                      : formatNumber(calcPreview.total, 2)
                  }
                  onFocus={(e) => {
                    startEditingCalcField('total');
                    requestAnimationFrame(() => e.target.select());
                  }}
                  onChange={(e) => setCalcDraft(e.target.value)}
                  onBlur={() => commitEditingCalcField('total')}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.currentTarget.blur();
                    } else if (e.key === 'Escape') {
                      cancelCalcRef.current = true;
                      e.currentTarget.blur();
                    }
                  }}
                  className="w-full min-w-0 bg-transparent font-mono text-lg font-semibold text-slate-900 tabular-nums focus:outline-none"
                />
                <Edit3 className="ml-1.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
              </div>
            ) : (
              <p className="mt-2 font-mono text-lg font-semibold text-slate-900 tabular-nums">
                {formatCurrency(propMetrics.valorTotalPrevistoImovel)}
              </p>
            )}
            <p className="mt-1.5 text-[11px] text-slate-500 tabular-nums">
              {finSummary.outrosCustosObra > 0
                ? `Inclui ${formatCompactBRL(finSummary.outrosCustosObra)} de outros custos`
                : 'Total ÷ Metragem = Valor do m² acabado'}
            </p>
          </div>

          {/* 3. Imposto/INSS + Perdas (calculado dentro do Valor Total Previsto) */}
          <div
            className={`rounded-xl border p-3.5 ${
              calcPreview.excedenteValorPrevisto > 0
                ? 'border-red-300 bg-red-50'
                : 'border-slate-200 bg-slate-50'
            }`}
          >
            <div
              className={`flex items-center justify-between gap-1 text-[11px] font-semibold ${
                calcPreview.excedenteValorPrevisto > 0 ? 'text-red-800' : 'text-slate-700'
              }`}
            >
              <span>Imposto/INSS (Prejuízo)</span>
              <span
                className={`font-mono text-[10px] ${
                  calcPreview.excedenteValorPrevisto > 0 ? 'font-bold text-red-700' : 'text-slate-500'
                }`}
              >
                {calcPreview.excedenteValorPrevisto > 0
                  ? `Excedente: +${formatCompactBRL(calcPreview.excedenteValorPrevisto)}`
                  : 'No Previsto'}
              </span>
            </div>
            {canEditCalc ? (
              <div
                className={`mt-2 flex items-center rounded-lg border bg-white px-2.5 py-1.5 ${
                  calcPreview.excedenteValorPrevisto > 0
                    ? 'border-red-300 focus-within:border-red-600'
                    : 'border-slate-200 focus-within:border-blue-600'
                }`}
              >
                <span className="mr-1.5 shrink-0 font-mono text-xs font-medium text-slate-500">
                  R$
                </span>
                <input
                  type="text"
                  inputMode="decimal"
                  aria-label="Calculadora: Imposto/INSS adicional da obra"
                  value={
                    editingCalcField === 'prejuizo'
                      ? calcDraft
                      : formatNumber(calcPreview.prejuizoManual, 2)
                  }
                  onFocus={(e) => {
                    startEditingCalcField('prejuizo');
                    requestAnimationFrame(() => e.target.select());
                  }}
                  onChange={(e) => setCalcDraft(e.target.value)}
                  onBlur={() => commitEditingCalcField('prejuizo')}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.currentTarget.blur();
                    } else if (e.key === 'Escape') {
                      cancelCalcRef.current = true;
                      e.currentTarget.blur();
                    }
                  }}
                  className={`w-full min-w-0 bg-transparent font-mono text-lg font-semibold tabular-nums focus:outline-none ${
                    calcPreview.excedenteValorPrevisto > 0 ? 'text-red-700' : 'text-slate-900'
                  }`}
                />
                <Edit3
                  className={`ml-1.5 h-3.5 w-3.5 shrink-0 ${
                    calcPreview.excedenteValorPrevisto > 0 ? 'text-red-400' : 'text-slate-400'
                  }`}
                />
              </div>
            ) : (
              <p
                className={`mt-2 font-mono text-lg font-semibold tabular-nums ${
                  calcPreview.excedenteValorPrevisto > 0 ? 'text-red-700' : 'text-slate-900'
                }`}
              >
                {formatCurrency(propMetrics.custosAdicionais)}
              </p>
            )}
            <p
              className={`mt-1.5 text-[11px] tabular-nums ${
                calcPreview.excedenteValorPrevisto > 0 ? 'text-red-800 font-semibold' : 'text-slate-600'
              }`}
            >
              Perdas ({formatCompactBRL(finSummary.prejuizoPerdasTotal)}) + Imp./INSS ={' '}
              <strong>{formatCurrency(calcPreview.prejuizoTotal)}</strong>
              {calcPreview.excedenteValorPrevisto > 0 && (
                <span className="block text-red-700">
                  Excedente acima do Previsto: +{formatCurrency(calcPreview.excedenteValorPrevisto)}
                </span>
              )}
            </p>
          </div>

          {/* 4. Valor do m² acabado */}
          <div className="rounded-xl border border-blue-200 bg-blue-50 p-3.5">
            <div className="flex items-center justify-between gap-1 text-[11px] font-semibold text-blue-800">
              <span>Valor do m² acabado</span>
              <span className="font-mono text-[10px] text-blue-700">Total ÷ m²</span>
            </div>
            {canEditCalc ? (
              <div className="mt-2 flex items-center rounded-lg border border-blue-200 bg-white px-2.5 py-1.5 focus-within:border-blue-600">
                <span className="mr-1.5 shrink-0 font-mono text-xs font-medium text-slate-500">
                  R$
                </span>
                <input
                  type="text"
                  inputMode="decimal"
                  aria-label="Calculadora: valor do metro quadrado acabado"
                  value={
                    editingCalcField === 'm2' ? calcDraft : formatNumber(calcPreview.m2, 2)
                  }
                  onFocus={(e) => {
                    startEditingCalcField('m2');
                    requestAnimationFrame(() => e.target.select());
                  }}
                  onChange={(e) => setCalcDraft(e.target.value)}
                  onBlur={() => commitEditingCalcField('m2')}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.currentTarget.blur();
                    } else if (e.key === 'Escape') {
                      cancelCalcRef.current = true;
                      e.currentTarget.blur();
                    }
                  }}
                  className="w-full min-w-0 bg-transparent font-mono text-lg font-bold text-blue-800 tabular-nums focus:outline-none"
                />
                <span className="ml-1 shrink-0 font-mono text-xs font-semibold text-blue-700">
                  /m²
                </span>
                <Edit3 className="ml-1.5 h-3.5 w-3.5 shrink-0 text-blue-500" />
              </div>
            ) : (
              <p className="mt-2 font-mono text-lg font-bold text-blue-800 tabular-nums">
                {propMetrics.metragemImovel > 0
                  ? `${formatCurrency(propMetrics.valorPorM2Acabado)}/m²`
                  : '—'}
              </p>
            )}
            <p className="mt-1.5 text-[11px] text-blue-800 tabular-nums">
              {calcPreview.area > 0
                ? `${formatCurrency(calcPreview.total)} ÷ ${formatNumber(calcPreview.area)} m²`
                : 'Informe a metragem para calcular'}
            </p>
          </div>

          {/* 5. Valor m² M.O. (contrato) */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
            <div className="flex items-center justify-between gap-1 text-[11px] font-semibold text-slate-700">
              <span>Valor m² M.O. (contrato)</span>
              <span className="font-mono text-[10px] text-slate-500 tabular-nums">
                {calcPreview.moTotal > 0 ? formatCompactBRL(calcPreview.moTotal) : 'M.O. ÷ m²'}
              </span>
            </div>
            {canEditCalc ? (
              <div className="mt-2 flex items-center rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 focus-within:border-blue-600">
                <span className="mr-1.5 shrink-0 font-mono text-xs font-medium text-slate-500">
                  R$
                </span>
                <input
                  type="text"
                  inputMode="decimal"
                  aria-label="Calculadora: valor cobrado por metro quadrado de mão de obra no contrato"
                  value={
                    editingCalcField === 'moM2' ? calcDraft : formatNumber(calcPreview.moM2, 2)
                  }
                  onFocus={(e) => {
                    startEditingCalcField('moM2');
                    requestAnimationFrame(() => e.target.select());
                  }}
                  onChange={(e) => setCalcDraft(e.target.value)}
                  onBlur={() => commitEditingCalcField('moM2')}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.currentTarget.blur();
                    } else if (e.key === 'Escape') {
                      cancelCalcRef.current = true;
                      e.currentTarget.blur();
                    }
                  }}
                  className="w-full min-w-0 bg-transparent font-mono text-lg font-semibold text-slate-900 tabular-nums focus:outline-none"
                />
                <span className="ml-1 shrink-0 font-mono text-xs font-semibold text-slate-500">
                  /m²
                </span>
                <Edit3 className="ml-1.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
              </div>
            ) : (
              <p className="mt-2 font-mono text-lg font-semibold text-slate-900 tabular-nums">
                {propMetrics.valorM2MoContrato > 0
                  ? `${formatCurrency(propMetrics.valorM2MoContrato)}/m²`
                  : '—'}
              </p>
            )}
            <p className="mt-1.5 text-[11px] text-slate-500 tabular-nums">
              Contrato M.O.: <strong className="text-slate-700">{formatCurrency(calcPreview.moTotal)}</strong>
            </p>
          </div>
        </div>

        {/* Live Custo Total Efetivo × Metragem Strip */}
        <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200">
            <span className="text-xs font-semibold text-slate-800">
              Custo Total Efetivo × Metragem do Imóvel
            </span>
            <span className="font-mono text-xs font-semibold text-emerald-700 tabular-nums">
              {formatNumber(finSummary.pctPago, 1)}% pago do Custo Total da Obra
            </span>
          </div>

          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <div
              className={`rounded-lg border bg-white p-3 ${
                calcPreview.excedenteValorPrevisto > 0 ? 'border-red-300' : 'border-blue-200'
              }`}
            >
              <span
                className={`text-[11px] font-medium ${
                  calcPreview.excedenteValorPrevisto > 0 ? 'text-red-800' : 'text-blue-800'
                }`}
              >
                Custo Total Efetivo (MO + Mat. + Prejuízo)
              </span>
              <p
                className={`mt-1 font-mono text-base font-bold tabular-nums ${
                  calcPreview.excedenteValorPrevisto > 0 ? 'text-red-700' : 'text-slate-900'
                }`}
              >
                {formatCurrency(calcPreview.custoTotalEfetivo)}
              </p>
              <p className="mt-0.5 font-mono text-[11px] text-slate-500 tabular-nums">
                MO: {formatCompactBRL(calcPreview.moTotal)} · Mat.:{' '}
                {formatCompactBRL(finSummary.custoTotalMateriais)} · Prej.:{' '}
                {formatCompactBRL(calcPreview.prejuizoTotal)}
                {calcPreview.area > 0
                  ? ` · ${formatCurrency(calcPreview.custoTotalEfetivoPorM2)}/m²`
                  : ''}
              </p>
              {calcPreview.excedenteValorPrevisto > 0 && (
                <p className="mt-0.5 font-mono text-[11px] font-bold text-red-700 tabular-nums">
                  Excedente acima do Previsto: +{formatCurrency(calcPreview.excedenteValorPrevisto)}
                </p>
              )}
            </div>

            <div className="rounded-lg border border-slate-200 bg-white p-3">
              <span className="text-[11px] text-slate-500">
                {calcPreview.excedenteValorPrevisto > 0
                  ? 'Custo Total (Previsto + Excedente)'
                  : 'Custo Total da Obra (Prejuízo no Previsto)'}
              </span>
              <p
                className={`mt-1 font-mono text-base font-bold tabular-nums ${
                  calcPreview.excedenteValorPrevisto > 0 ? 'text-red-700' : 'text-slate-900'
                }`}
              >
                {formatCurrency(calcPreview.custoTotal)}
              </p>
              <p className="mt-0.5 font-mono text-[11px] text-slate-500 tabular-nums">
                {calcPreview.excedenteValorPrevisto > 0 ? (
                  <>
                    {formatCurrency(calcPreview.total)} +{' '}
                    <span className="font-semibold text-red-700">
                      {formatCurrency(calcPreview.excedenteValorPrevisto)}
                    </span>
                  </>
                ) : (
                  `Prejuízo ${formatCompactBRL(calcPreview.prejuizoTotal)} dentro do Previsto`
                )}
                {calcPreview.area > 0 ? ` · ${formatCurrency(calcPreview.custoTotalPorM2)}/m²` : ''}
              </p>
            </div>

            <div className="rounded-lg border border-slate-200 bg-white p-3">
              <span className="text-[11px] text-slate-500">Pago / Medições</span>
              <p className="mt-1 font-mono text-base font-bold text-blue-700 tabular-nums">
                {formatCurrency(finSummary.totalPago)}
              </p>
              <p className="mt-0.5 font-mono text-[11px] text-slate-500 tabular-nums">
                {formatNumber(finSummary.pctPago, 1)}%
                {calcPreview.area > 0 ? ` · ${formatCurrency(calcPreview.valorPagoPorM2)}/m²` : ''}
              </p>
            </div>

            <div className="rounded-lg border border-slate-200 bg-white p-3">
              <span className="text-[11px] text-slate-500">Restante para Término</span>
              <p
                className={`mt-1 font-mono text-base font-bold tabular-nums ${
                  calcPreview.restanteParaTermino >= 0
                    ? 'text-emerald-700'
                    : 'text-red-600'
                }`}
              >
                {formatCurrency(calcPreview.restanteParaTermino)}
              </p>
              <p className="mt-0.5 font-mono text-[11px] text-slate-500 tabular-nums">
                Previsto − (MO + Mat. + Perdas
                {finSummary.orcamentosAprovadosTotal > 0 ? ' + Orç.' : ''})
                {calcPreview.area > 0
                  ? ` · ${formatCurrency(calcPreview.valorRestantePorM2)}/m²`
                  : ''}
              </p>
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-2.5 text-[11px] text-slate-600 tabular-nums">
            <span>
              M.O. Paga vs. Contrato (/m²):{' '}
              <strong className="text-slate-900">
                {calcPreview.area > 0 ? `${formatCurrency(calcPreview.moPagaPorM2)}/m²` : '—'}
              </strong>{' '}
              de{' '}
              <strong className="text-blue-700">
                {calcPreview.area > 0 ? `${formatCurrency(calcPreview.moM2)}/m²` : '—'}
              </strong>
            </span>
            <span>
              Materiais Pagos vs. Previsto (/m²):{' '}
              <strong className="text-slate-900">
                {calcPreview.area > 0 ? `${formatCurrency(calcPreview.matPagoPorM2)}/m²` : '—'}
              </strong>{' '}
              de{' '}
              <strong className="text-slate-800">
                {calcPreview.area > 0 ? `${formatCurrency(calcPreview.matPrevistoPorM2)}/m²` : '—'}
              </strong>
            </span>
            {activeRole !== 'cliente' && (
              <span className="inline-flex flex-wrap items-center gap-1.5">
                <span>Viabilidade M.O. (Efetivo Gestor {formatCurrency(viability.custoEfetivoMaoDeObra)}):</span>
                <strong
                  className={
                    calcPreview.lucroPrevistoMo >= 0 ? 'text-emerald-700' : 'text-red-600'
                  }
                >
                  Lucro {formatCurrency(calcPreview.lucroPrevistoMo)} ({formatNumber(calcPreview.margemLucroMoPct, 1)}%)
                </strong>
                {onNavigate && (
                  <button
                    type="button"
                    onClick={() => onNavigate('viabilidade')}
                    className="ml-1 font-semibold text-blue-700 hover:underline"
                  >
                    Abrir Viabilidade
                  </button>
                )}
              </span>
            )}
          </div>
        </div>
      </section>

      {/* Performance Charts */}
      <section id="sec-fin-categorias" className="grid grid-cols-1 gap-6 lg:grid-cols-12 scroll-mt-20">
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

            <div className="mt-4 space-y-2.5">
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
                    onClick={() => handleSelectCategory(item.categoria)}
                    aria-label={`Ver tudo que está sendo mensurado em ${item.categoria}`}
                    className="group w-full cursor-pointer rounded-xl border border-slate-200 bg-slate-50 p-3 text-left transition-colors hover:border-blue-300 hover:bg-blue-50 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="inline-flex flex-wrap items-center gap-x-1.5 gap-y-0.5 font-semibold text-slate-900 group-hover:text-blue-800">
                        <span>{item.categoria}</span>
                        <span className="font-mono text-[11px] font-normal text-slate-500 tabular-nums">
                          · {item.count} {item.count === 1 ? 'lançamento' : 'lançamentos'}
                        </span>
                        {item.orcado > 0 && (
                          <span className="font-mono text-[11px] font-normal text-blue-700 tabular-nums">
                            · Orçado: {formatCurrency(item.orcado)}
                          </span>
                        )}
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

                    <div className="mt-2 flex h-2.5 w-full overflow-hidden rounded-full bg-slate-200">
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

                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono text-slate-500 tabular-nums">
                      {item.orcado > 0 ? (
                        <span>
                          Executado: {formatNumber(item.pctDoOrcadoPago, 1)}% pago
                          {item.emAberto > 0
                            ? ` (${formatNumber(item.pctDoOrcadoLancado, 1)}% lançado)`
                            : ''}{' '}
                          · Saldo: {formatCurrency(item.saldoOrcadoPago)}
                        </span>
                      ) : (
                        <span>
                          {item.poolOrcadoOutros > 0
                            ? `Pool Outros Custos: ${formatCurrency(item.poolOrcadoOutros)}`
                            : 'Sem orçamento específico'}
                          {item.count > 0
                            ? ` · ${item.despesaCount} desp. / ${item.medicaoCount} med.`
                            : ' · Sem lançamentos ainda'}
                        </span>
                      )}

                      <span className="inline-flex items-center gap-0.5 font-sans text-[11px] font-semibold text-blue-700 group-hover:underline">
                        Detalhar
                        <ChevronRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                      </span>
                    </div>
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
      <section id="sec-fin-lancamentos" className="rounded-xl border border-slate-200 bg-white overflow-hidden scroll-mt-20">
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
          onClick={(e) => {
            if (e.target === e.currentTarget) handleSelectCategory(null);
          }}
        >
          <div className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <h3 id="cat-detail-title" className="text-base font-bold text-slate-900">
                  Detalhamento — {selectedCategoryDetail.categoria}
                </h3>
                <p className="text-xs text-slate-500">
                  Auditoria completa de tudo o que está sendo mensurado nesta categoria: composição de cálculos, etapas, lançamentos e referências operacionais
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleSelectCategory(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                aria-label="Fechar detalhamento"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Quick Category Switcher Bar */}
            <div className="flex items-center gap-1.5 overflow-x-auto border-b border-slate-200 bg-slate-50 px-6 py-2.5">
              {finSummary.categoryBreakdown.map((catItem) => {
                const isActive = catItem.categoria === selectedCategoryDetail.categoria;
                return (
                  <button
                    key={catItem.categoria}
                    type="button"
                    onClick={() => handleSelectCategory(catItem.categoria)}
                    className={`shrink-0 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                      isActive
                        ? 'border-blue-600 bg-blue-700 text-white'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-blue-300 hover:bg-blue-50'
                    }`}
                  >
                    <span>{catItem.categoria}</span>
                    <span
                      className={`ml-1.5 font-mono text-[11px] tabular-nums ${
                        isActive ? 'text-blue-100' : 'text-slate-500'
                      }`}
                    >
                      {formatCompactBRL(catItem.totalLancado)}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              {/* 4 Summary Tiles */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-xl border border-blue-200 bg-blue-50 p-4">
                  <span className="text-[11px] font-semibold text-blue-800">
                    Pago (Efetivado)
                  </span>
                  <p className="mt-1.5 font-mono text-lg font-bold text-slate-900 tabular-nums">
                    {formatCurrency(selectedCategoryDetail.pago)}
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-600 tabular-nums">
                    {selectedCategoryDetail.pagoCount}{' '}
                    {selectedCategoryDetail.pagoCount === 1 ? 'pago' : 'pagos'} ·{' '}
                    {formatNumber(selectedCategoryDetail.pctDoTotalPago, 1)}% do pago total da obra
                  </p>
                </div>

                <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
                  <span className="text-[11px] font-semibold text-amber-800">
                    Em Aberto (A Pagar)
                  </span>
                  <p className="mt-1.5 font-mono text-lg font-bold text-amber-800 tabular-nums">
                    {formatCurrency(selectedCategoryDetail.emAberto)}
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-600 tabular-nums">
                    Previsto: {formatCurrency(selectedCategoryDetail.previsto)} ({selectedCategoryDetail.previstoCount}) · Atrasado:{' '}
                    {formatCurrency(selectedCategoryDetail.atrasado)} ({selectedCategoryDetail.atrasadoCount})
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
                    Despesas: {formatCurrency(selectedCategoryDetail.despesaTotal)} ({selectedCategoryDetail.despesaCount}) · Medições:{' '}
                    {formatCurrency(selectedCategoryDetail.medicaoTotal)} ({selectedCategoryDetail.medicaoCount})
                  </p>
                </div>

                {selectedCategoryDetail.orcado > 0 ? (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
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
                      Pool Outros Custos da Obra
                    </span>
                    <p className="mt-1.5 font-mono text-lg font-bold text-slate-900 tabular-nums">
                      {formatCurrency(selectedCategoryDetail.poolOrcadoOutros)}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-600 tabular-nums">
                      Pago nas 4 categorias de outros:{' '}
                      <strong>{formatCurrency(finSummary.totalOutrosCategoriasPago)}</strong> · Saldo pool:{' '}
                      <strong
                        className={
                          finSummary.poolOutrosSaldoPago >= 0 ? 'text-emerald-700' : 'text-red-600'
                        }
                      >
                        {formatCurrency(finSummary.poolOutrosSaldoPago)}
                      </strong>
                    </p>
                  </div>
                )}
              </div>

              {/* Bloco de Transparência: O que está sendo mensurado */}
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2.5">
                <div className="flex items-center gap-2">
                  <Calculator className="h-4 w-4 text-blue-700" />
                  <h4 className="text-xs font-bold uppercase tracking-wide text-slate-800">
                    Como este item está sendo mensurado
                  </h4>
                </div>
                <div className="grid grid-cols-1 gap-3 text-xs text-slate-600 md:grid-cols-3">
                  <div className="rounded-lg border border-slate-200 bg-white p-3">
                    <p className="font-semibold text-slate-900">1. Origem do Realizado</p>
                    <p className="mt-1 text-[11px] leading-relaxed">
                      Soma de todos os lançamentos financeiros do tipo <strong>Despesa</strong> ({selectedCategoryDetail.despesaCount}) e{' '}
                      <strong>Medição</strong> ({selectedCategoryDetail.medicaoCount}) classificados em{' '}
                      <strong>{selectedCategoryDetail.categoria}</strong>. Status <strong>Pago</strong> compõe o efetivado;{' '}
                      <strong>Previsto + Atrasado</strong> compõem o em aberto.
                    </p>
                  </div>

                  <div className="rounded-lg border border-slate-200 bg-white p-3">
                    <p className="font-semibold text-slate-900">2. Base Orçamentária</p>
                    <p className="mt-1 text-[11px] leading-relaxed">
                      {selectedCategoryDetail.categoria === 'Mão de Obra' ? (
                        <>
                          Comparado contra o <strong>Custo Total de Mão de Obra</strong> ({formatCurrency(selectedCategoryDetail.orcado)}), calculado pela soma do valor de mão de obra apontado nas etapas e base da obra.
                        </>
                      ) : selectedCategoryDetail.categoria === 'Materiais' ? (
                        <>
                          Comparado contra o <strong>Custo Total de Materiais</strong> ({formatCurrency(selectedCategoryDetail.orcado)}), calculado pela soma do valor de material apontado nas etapas e base da obra.
                        </>
                      ) : (
                        <>
                          Compartilha o orçamento de <strong>Outros Custos da Obra</strong> ({formatCurrency(selectedCategoryDetail.poolOrcadoOutros)}) junto com Equipamentos, Serviços Terceiros, Projetos e Taxas e Outros.
                        </>
                      )}
                    </p>
                  </div>

                  <div className="rounded-lg border border-slate-200 bg-white p-3">
                    <p className="font-semibold text-slate-900">3. Exclusões e Consistência</p>
                    <p className="mt-1 text-[11px] leading-relaxed">
                      Lançamentos do tipo <strong>Aporte / Entrada</strong> não somam como desembolso da obra.
                      {selectedCategoryDetail.aportesCount > 0 ? (
                        <span className="mt-1 block font-medium text-blue-700">
                          Nesta categoria há {selectedCategoryDetail.aportesCount}{' '}
                          {selectedCategoryDetail.aportesCount === 1 ? 'aporte' : 'aportes'} ({formatCurrency(selectedCategoryDetail.aportesTotal)}) excluído(s) do gasto.
                        </span>
                      ) : (
                        ' Nenhum aporte vinculado a esta categoria.'
                      )}
                    </p>
                  </div>
                </div>
              </div>

              {/* Composição por Etapa */}
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Layers className="h-4 w-4 text-blue-700" />
                    <h4 className="text-xs font-bold uppercase tracking-wide text-slate-700">
                      Composição Mensurada por Etapa da Obra
                    </h4>
                  </div>
                  {selectedCategoryDetail.byStage.length > 0 && (
                    <span className="text-[11px] text-slate-500">
                      Clique em uma etapa para filtrar os lançamentos abaixo
                    </span>
                  )}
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
                          {selectedCategoryDetail.orcado > 0 && (
                            <th className="px-3.5 py-2.5 font-semibold text-right">Saldo Etapa</th>
                          )}
                          <th className="px-3.5 py-2.5 font-semibold text-right">Qtd.</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {selectedCategoryDetail.byStage.map((st) => {
                          const isStageSelected = modalStageFilter === st.etapaId;
                          return (
                            <tr
                              key={st.etapaId}
                              onClick={() =>
                                setModalStageFilter((prev) =>
                                  prev === st.etapaId ? null : st.etapaId
                                )
                              }
                              className={`cursor-pointer transition-colors ${
                                isStageSelected ? 'bg-blue-50' : 'hover:bg-slate-50'
                              }`}
                            >
                              <td className="px-3.5 py-2 font-medium text-slate-900">
                                <span className="inline-flex items-center gap-1.5">
                                  <span>{st.etapaNome}</span>
                                  {isStageSelected && (
                                    <span className="text-[10px] font-semibold text-blue-700">
                                      (filtrada)
                                    </span>
                                  )}
                                </span>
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
                              {selectedCategoryDetail.orcado > 0 && (
                                <td
                                  className={`px-3.5 py-2 text-right font-mono font-semibold tabular-nums ${
                                    st.saldoEtapa >= 0 ? 'text-emerald-700' : 'text-red-600'
                                  }`}
                                >
                                  {st.orcadoEtapa > 0 ? formatCurrency(st.saldoEtapa) : '—'}
                                </td>
                              )}
                              <td className="px-3.5 py-2 text-right font-mono text-slate-500 tabular-nums">
                                {st.count}
                              </td>
                            </tr>
                          );
                        })}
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
                          {selectedCategoryDetail.orcado > 0 && (
                            <td
                              className={`px-3.5 py-2.5 text-right ${
                                selectedCategoryDetail.saldoOrcadoPago >= 0
                                  ? 'text-emerald-700'
                                  : 'text-red-600'
                              }`}
                            >
                              {formatCurrency(selectedCategoryDetail.saldoOrcadoPago)}
                            </td>
                          )}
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
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Receipt className="h-4 w-4 text-blue-700" />
                    <h4 className="text-xs font-bold uppercase tracking-wide text-slate-700">
                      Lançamentos Financeiros Computados ({modalFilteredEntries.length}
                      {modalStageFilter ? ` de ${selectedCategoryDetail.entries.length}` : ''})
                    </h4>
                  </div>
                  {modalStageFilter && (
                    <button
                      type="button"
                      onClick={() => setModalStageFilter(null)}
                      className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-blue-700 hover:bg-blue-100"
                    >
                      <X className="h-3 w-3" />
                      Limpar filtro de etapa
                    </button>
                  )}
                </div>

                {modalFilteredEntries.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-slate-200 p-4 text-center text-xs text-slate-500">
                    {modalStageFilter
                      ? 'Nenhum lançamento registrado nesta etapa para esta categoria.'
                      : 'Nenhum lançamento registrado nesta categoria ainda.'}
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
                        {modalFilteredEntries.map((entry) => (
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
                              {canLaunch ? (
                                <select
                                  value={entry.status}
                                  onChange={(e) =>
                                    onUpdateLancamento(entry.id, {
                                      status: e.target.value as LancamentoFinanceiro['status'],
                                    })
                                  }
                                  className={`rounded border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-semibold focus:border-blue-600 focus:outline-none ${
                                    entry.status === 'pago'
                                      ? 'text-emerald-700'
                                      : entry.status === 'atrasado'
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
                              )}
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

                {selectedCategoryDetail.aporteEntries.length > 0 && (
                  <div className="rounded-lg border border-blue-200 bg-blue-50 p-3 text-xs text-slate-700">
                    <p className="font-semibold text-blue-900">
                      Aportes vinculados a {selectedCategoryDetail.categoria} (não contabilizados como gasto)
                    </p>
                    <ul className="mt-1.5 space-y-1">
                      {selectedCategoryDetail.aporteEntries.map((ap) => (
                        <li
                          key={ap.id}
                          className="flex items-center justify-between gap-2 font-mono text-[11px] tabular-nums"
                        >
                          <span className="font-sans">
                            {formatDateBR(ap.data)} · {ap.descricao} ({ap.status})
                          </span>
                          <span className="font-semibold text-blue-800">
                            {formatCurrency(ap.valor)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>

              {/* Referências Cruzadas Operacionais: MATERIAIS */}
              {selectedCategoryDetail.categoria === 'Materiais' && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <ShoppingCart className="h-4 w-4 text-blue-700" />
                      <h4 className="text-xs font-bold uppercase tracking-wide text-slate-800">
                        Referência Cruzada Operacional: Compras, Estoque e Perdas
                      </h4>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3 text-xs">
                    <div className="rounded-lg border border-slate-200 bg-white p-3">
                      <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-700">
                        <ShoppingCart className="h-3.5 w-3.5 text-blue-700" />
                        Compras Aprovadas / Pagas
                      </div>
                      <p className="mt-1 font-mono text-sm font-bold text-slate-900 tabular-nums">
                        {formatCurrency(finSummary.comprasMaterialTotal)}
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                        {finSummary.comprasAtivas.length} pedidos ativos
                        {finSummary.comprasCotacoes.length > 0
                          ? ` · +${finSummary.comprasCotacoes.length} cotações (${formatCurrency(finSummary.comprasCotacoesTotal)})`
                          : ''}
                      </p>
                    </div>

                    <div className="rounded-lg border border-slate-200 bg-white p-3">
                      <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-700">
                        <Package className="h-3.5 w-3.5 text-emerald-700" />
                        Saldo Atual em Estoque
                      </div>
                      <p className="mt-1 font-mono text-sm font-bold text-slate-900 tabular-nums">
                        {formatCurrency(finSummary.estoqueValorTotal)}
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                        {finSummary.estoqueItensCount}{' '}
                        {finSummary.estoqueItensCount === 1 ? 'material controlado' : 'materiais controlados'}
                      </p>
                    </div>

                    <div className="rounded-lg border border-slate-200 bg-white p-3">
                      <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-700">
                        <AlertTriangle className="h-3.5 w-3.5 text-amber-700" />
                        Perdas de Material Registradas
                      </div>
                      <p className="mt-1 font-mono text-sm font-bold text-slate-900 tabular-nums">
                        {formatCurrency(finSummary.perdasMaterialTotal)}
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                        {finSummary.perdasMaterialCount}{' '}
                        {finSummary.perdasMaterialCount === 1 ? 'ocorrência' : 'ocorrências'} de desperdício/avaria
                      </p>
                    </div>
                  </div>

                  {finSummary.comprasAtivas.length > 0 && (
                    <>
                      <p className="text-[11px] text-slate-600">
                        Os totais do painel financeiro utilizam os <strong>Lançamentos Financeiros</strong> acima ({formatCurrency(selectedCategoryDetail.totalLancado)}). Abaixo estão os pedidos da aba Compras para conferência:
                      </p>
                      <div className="max-h-48 overflow-y-auto rounded-lg border border-slate-200 bg-white">
                        <table className="w-full border-collapse text-left text-[11px]">
                          <thead>
                            <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                              <th className="px-3 py-2 font-semibold">Data</th>
                              <th className="px-3 py-2 font-semibold">Material</th>
                              <th className="px-3 py-2 font-semibold">Fornecedor / NF</th>
                              <th className="px-3 py-2 font-semibold">Status</th>
                              <th className="px-3 py-2 font-semibold text-right">Valor Total</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {finSummary.comprasAtivas.map((c) => {
                              const fornecedorNome =
                                fornecedores.find((f) => f.id === c.fornecedorId)?.nome ||
                                'Fornecedor não informado';
                              return (
                                <tr key={c.id}>
                                  <td className="px-3 py-1.5 font-mono text-slate-600 tabular-nums whitespace-nowrap">
                                    {formatDateBR(c.data)}
                                  </td>
                                  <td className="px-3 py-1.5 font-medium text-slate-900">
                                    {c.material} ({formatNumber(c.quantidade)} {c.unidade})
                                  </td>
                                  <td className="px-3 py-1.5 text-slate-600">
                                    {fornecedorNome}
                                    {c.notaFiscal ? ` · NF ${c.notaFiscal}` : ''}
                                  </td>
                                  <td className="px-3 py-1.5 capitalize text-slate-600">{c.status}</td>
                                  <td className="px-3 py-1.5 text-right font-mono font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                                    {formatCurrency(c.valorTotal)}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </>
                  )}
                </div>
              )}

              {/* Referências Cruzadas Operacionais: MÃO DE OBRA */}
              {selectedCategoryDetail.categoria === 'Mão de Obra' && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Users className="h-4 w-4 text-blue-700" />
                      <h4 className="text-xs font-bold uppercase tracking-wide text-slate-800">
                        Referência Cruzada Operacional: Equipe & Diário de Obra
                      </h4>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 text-xs">
                    <div className="rounded-lg border border-slate-200 bg-white p-3">
                      <span className="text-[11px] font-semibold text-slate-700">
                        Colaboradores Cadastrados ({finSummary.colaboradoresAtivosCount} ativos de{' '}
                        {finSummary.colaboradores.length})
                      </span>
                      <p className="mt-1 font-mono text-sm font-bold text-slate-900 tabular-nums">
                        {formatCurrency(finSummary.maoDeObraEquipeRef)}
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        Soma dos valores de referência registrados na aba Colaboradores (informativo operacional)
                      </p>
                    </div>

                    <div className="rounded-lg border border-slate-200 bg-white p-3">
                      <span className="text-[11px] font-semibold text-slate-700">
                        Apontamento no Diário de Obra ({finSummary.diariosCount} registros)
                      </span>
                      <p className="mt-1 font-mono text-sm font-bold text-slate-900 tabular-nums">
                        {finSummary.diariosEfetivoProprioTotal} homens-dia próprios
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                        Terceiros registrados nos diários: {finSummary.diariosEfetivoTerceiroTotal} homens-dia
                      </p>
                    </div>
                  </div>

                  {finSummary.colaboradores.length > 0 && (
                    <div className="max-h-48 overflow-y-auto rounded-lg border border-slate-200 bg-white">
                      <table className="w-full border-collapse text-left text-[11px]">
                        <thead>
                          <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                            <th className="px-3 py-2 font-semibold">Colaborador</th>
                            <th className="px-3 py-2 font-semibold">Função / Modalidade</th>
                            <th className="px-3 py-2 font-semibold">Etapa</th>
                            <th className="px-3 py-2 font-semibold text-right">Faltas</th>
                            <th className="px-3 py-2 font-semibold text-right">Valor Ref.</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {finSummary.colaboradores.map((col) => (
                            <tr key={col.id}>
                              <td className="px-3 py-1.5 font-medium text-slate-900">
                                {col.nome}
                                {col.status === 'inativo' && (
                                  <span className="ml-1.5 text-[10px] text-slate-400">(inativo)</span>
                                )}
                              </td>
                              <td className="px-3 py-1.5 capitalize text-slate-600">
                                {col.funcao} · {col.modalidade}
                              </td>
                              <td className="px-3 py-1.5 text-slate-600">
                                {project.etapas.find((e) => e.id === col.etapaId)?.nome || 'Geral'}
                              </td>
                              <td className="px-3 py-1.5 text-right font-mono text-slate-600 tabular-nums">
                                {col.faltas?.length ?? 0}
                              </td>
                              <td className="px-3 py-1.5 text-right font-mono font-semibold text-slate-900 tabular-nums">
                                {col.valorReferencia ? formatCurrency(col.valorReferencia) : '—'}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              {/* Referências Cruzadas Operacionais: OUTROS CUSTOS (Equipamentos, Terceiros, Projetos, Outros) */}
              {selectedCategoryDetail.categoria !== 'Mão de Obra' &&
                selectedCategoryDetail.categoria !== 'Materiais' && (
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Info className="h-4 w-4 text-blue-700" />
                        <h4 className="text-xs font-bold uppercase tracking-wide text-slate-800">
                          Rateio do Pool &quot;Outros Custos da Obra&quot; ({formatCurrency(finSummary.outrosCustosObra)})
                        </h4>
                      </div>
                      <span className="font-mono text-[11px] font-semibold text-slate-700 tabular-nums">
                        Saldo do pool (orçado − pago):{' '}
                        <strong
                          className={
                            finSummary.poolOutrosSaldoPago >= 0 ? 'text-emerald-700' : 'text-red-600'
                          }
                        >
                          {formatCurrency(finSummary.poolOutrosSaldoPago)}
                        </strong>
                      </span>
                    </div>

                    <p className="text-[11px] text-slate-600">
                      Equipamentos, Serviços Terceiros, Projetos e Taxas e Outros compartilham o mesmo orçamento de <strong>Outros Custos da Obra</strong>. Abaixo está quanto cada uma dessas 4 categorias consome desse total:
                    </p>

                    <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
                      <table className="w-full border-collapse text-left text-[11px]">
                        <thead>
                          <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                            <th className="px-3 py-2 font-semibold">Categoria do Pool</th>
                            <th className="px-3 py-2 font-semibold text-right">Pago</th>
                            <th className="px-3 py-2 font-semibold text-right">Em Aberto</th>
                            <th className="px-3 py-2 font-semibold text-right">Total Lançado</th>
                            <th className="px-3 py-2 font-semibold text-right">% do Pool</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {finSummary.categoryBreakdown
                            .filter(
                              (c) =>
                                c.categoria !== 'Mão de Obra' && c.categoria !== 'Materiais'
                            )
                            .map((otherCat) => {
                              const isCurrent =
                                otherCat.categoria === selectedCategoryDetail.categoria;
                              const pctPool =
                                finSummary.outrosCustosObra > 0
                                  ? (otherCat.pago / finSummary.outrosCustosObra) * 100
                                  : 0;
                              return (
                                <tr
                                  key={otherCat.categoria}
                                  onClick={() => handleSelectCategory(otherCat.categoria)}
                                  className={`cursor-pointer ${
                                    isCurrent ? 'bg-blue-50 font-semibold' : 'hover:bg-slate-50'
                                  }`}
                                >
                                  <td className="px-3 py-1.5 text-slate-900">
                                    {otherCat.categoria}
                                    {isCurrent && (
                                      <span className="ml-1.5 text-[10px] text-blue-700">
                                        (atual)
                                      </span>
                                    )}
                                  </td>
                                  <td className="px-3 py-1.5 text-right font-mono text-blue-700 tabular-nums">
                                    {formatCurrency(otherCat.pago)}
                                  </td>
                                  <td className="px-3 py-1.5 text-right font-mono text-amber-700 tabular-nums">
                                    {formatCurrency(otherCat.emAberto)}
                                  </td>
                                  <td className="px-3 py-1.5 text-right font-mono text-slate-900 tabular-nums">
                                    {formatCurrency(otherCat.totalLancado)}
                                  </td>
                                  <td className="px-3 py-1.5 text-right font-mono text-slate-600 tabular-nums">
                                    {formatNumber(pctPool, 1)}%
                                  </td>
                                </tr>
                              );
                            })}
                        </tbody>
                        <tfoot>
                          <tr className="border-t border-slate-200 bg-slate-50 font-mono font-semibold text-slate-900 tabular-nums">
                            <td className="px-3 py-2 font-sans">Total Consumido do Pool</td>
                            <td className="px-3 py-2 text-right text-blue-700">
                              {formatCurrency(finSummary.totalOutrosCategoriasPago)}
                            </td>
                            <td className="px-3 py-2 text-right text-amber-700">
                              {formatCurrency(
                                finSummary.totalOutrosCategoriasLancado -
                                  finSummary.totalOutrosCategoriasPago
                              )}
                            </td>
                            <td className="px-3 py-2 text-right">
                              {formatCurrency(finSummary.totalOutrosCategoriasLancado)}
                            </td>
                            <td className="px-3 py-2 text-right">
                              {finSummary.outrosCustosObra > 0
                                ? `${formatNumber(
                                    (finSummary.totalOutrosCategoriasPago /
                                      finSummary.outrosCustosObra) *
                                      100,
                                    1
                                  )}%`
                                : '—'}
                            </td>
                          </tr>
                        </tfoot>
                      </table>
                    </div>

                    {(finSummary.etapasComOutrosCustos.length > 0 ||
                      finSummary.diariosEfetivoTerceiroTotal > 0 ||
                      finSummary.retrabalhoCount > 0) && (
                      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 text-[11px] text-slate-600">
                        {finSummary.etapasComOutrosCustos.length > 0 && (
                          <div className="rounded-lg border border-slate-200 bg-white p-3">
                            <p className="font-semibold text-slate-800">
                              Etapas com Outros Custos Previstos
                            </p>
                            <ul className="mt-1 space-y-0.5 font-mono tabular-nums">
                              {finSummary.etapasComOutrosCustos.map((ec) => (
                                <li key={ec.etapaId} className="flex justify-between gap-2">
                                  <span className="font-sans text-slate-700">{ec.etapaNome}</span>
                                  <span className="font-semibold text-slate-900">
                                    {formatCurrency(ec.valorOutrosCustos)}
                                  </span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}
                        {(finSummary.diariosEfetivoTerceiroTotal > 0 ||
                          finSummary.retrabalhoCount > 0) && (
                          <div className="rounded-lg border border-slate-200 bg-white p-3 space-y-1">
                            <p className="font-semibold text-slate-800">
                              Indicadores Operacionais Relacionados
                            </p>
                            {finSummary.diariosEfetivoTerceiroTotal > 0 && (
                              <p>
                                Efetivo de terceiros no Diário:{' '}
                                <strong className="font-mono text-slate-900">
                                  {finSummary.diariosEfetivoTerceiroTotal} homens-dia
                                </strong>
                              </p>
                            )}
                            {finSummary.retrabalhoCount > 0 && (
                              <p>
                                Retrabalhos registrados ({finSummary.retrabalhoCount}):{' '}
                                <strong className="font-mono text-slate-900">
                                  {formatCurrency(finSummary.retrabalhoTotal)}
                                </strong>
                              </p>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-6 py-3.5">
              <button
                type="button"
                onClick={() => {
                  setFilterCat(selectedCategoryDetail.categoria);
                  setFilterStatus('todos');
                  handleSelectCategory(null);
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
                  onClick={() => handleSelectCategory(null)}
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
