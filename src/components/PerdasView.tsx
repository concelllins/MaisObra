import React, { useMemo, useState } from 'react';
import {
  AlertOctagon,
  CheckCircle2,
  Clock,
  Download,
  Plus,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import {
  CausaRaiz,
  ObraProject,
  PerdaRetrabalho,
  PerdaStatus,
  PerdaTipo,
  UnitMeasure,
} from '../types';
import { downloadCSV, formatCurrency, formatDateBR, formatNumber, todayISO } from '../utils/format';
import { NavSignal } from '../utils/navTopics';

interface PerdasViewProps {
  project: ObraProject;
  canRegister: boolean;
  navSignal?: NavSignal | null;
  onTopicSync?: (topicId: string) => void;
  onAddPerda: (perda: Omit<PerdaRetrabalho, 'id'>) => void;
  onUpdateStatus: (id: string, status: PerdaStatus) => void;
  onToggleStatus: (id: string) => void;
  onDeletePerda: (id: string) => void;
}

const STATUS_META: Record<
  PerdaStatus,
  { label: string; className: string; badgeClassName: string }
> = {
  aberta: {
    label: 'Em aberto',
    className:
      'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100 focus:border-amber-500',
    badgeClassName: 'border-amber-200 bg-amber-50 text-amber-700',
  },
  em_andamento: {
    label: 'Em andamento',
    className:
      'border-blue-300 bg-blue-50 text-blue-800 hover:bg-blue-100 focus:border-blue-500',
    badgeClassName: 'border-blue-200 bg-blue-50 text-blue-700',
  },
  resolvida: {
    label: 'Resolvida',
    className:
      'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 focus:border-emerald-500',
    badgeClassName: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  },
};

const CAUSAS: CausaRaiz[] = [
  'Erro de execução',
  'Material defeituoso',
  'Falha de projeto',
  'Armazenamento inadequado',
  'Intempérie climática',
  'Outro',
];

const UNITS: UnitMeasure[] = ['m²', 'm³', 'm', 'un', 'sc', 'kg', 'L', 'vb'];

export const PerdasView: React.FC<PerdasViewProps> = ({
  project,
  canRegister,
  navSignal,
  onTopicSync,
  onAddPerda,
  onUpdateStatus,
  onDeletePerda,
}) => {
  const [modalOpen, setModalOpen] = useState(false);
  const [tipoFilter, setTipoFilter] = useState<'todos' | PerdaTipo>('todos');
  const [statusFilter, setStatusFilter] = useState<'todos' | PerdaStatus>('todos');

  React.useEffect(() => {
    if (!navSignal || navSignal.type !== 'tipo') return;
    setTipoFilter((navSignal.value as 'todos' | PerdaTipo) || 'todos');
  }, [navSignal?.seq]);

  React.useEffect(() => {
    onTopicSync?.(`tipo:${tipoFilter}`);
  }, [tipoFilter, onTopicSync]);

  // Form
  const [data, setData] = useState(todayISO());
  const [tipo, setTipo] = useState<PerdaTipo>('perda_material');
  const [etapaId, setEtapaId] = useState('');
  const [descricao, setDescricao] = useState('');
  const [quantidade, setQuantidade] = useState('');
  const [unidade, setUnidade] = useState<UnitMeasure>('m²');
  const [custoEstimado, setCustoEstimado] = useState('');
  const [causaRaiz, setCausaRaiz] = useState<CausaRaiz>('Erro de execução');
  const [acaoCorretiva, setAcaoCorretiva] = useState('');
  const [status, setStatus] = useState<PerdaStatus>('aberta');

  const metrics = useMemo(() => {
    const totalCusto = project.perdas.reduce((acc, p) => acc + p.custoEstimado, 0);
    const totalPerdaMat = project.perdas
      .filter((p) => p.tipo === 'perda_material')
      .reduce((acc, p) => acc + p.custoEstimado, 0);
    const totalRetrabalho = project.perdas
      .filter((p) => p.tipo === 'retrabalho')
      .reduce((acc, p) => acc + p.custoEstimado, 0);
    const abertas = project.perdas.filter((p) => p.status !== 'resolvida').length;
    const emAndamento = project.perdas.filter((p) => p.status === 'em_andamento').length;

    const byCause = CAUSAS.map((c) => {
      const val = project.perdas
        .filter((p) => p.causaRaiz === c)
        .reduce((acc, p) => acc + p.custoEstimado, 0);
      return { causa: c, val };
    }).filter((x) => x.val > 0);

    return { totalCusto, totalPerdaMat, totalRetrabalho, abertas, emAndamento, byCause };
  }, [project.perdas]);

  const filtered = useMemo(() => {
    return project.perdas.filter((p) => {
      const matchTipo = tipoFilter === 'todos' || p.tipo === tipoFilter;
      const matchStatus = statusFilter === 'todos' || p.status === statusFilter;
      return matchTipo && matchStatus;
    });
  }, [project.perdas, tipoFilter, statusFilter]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onAddPerda({
      data,
      tipo,
      etapaId,
      descricao: descricao.trim(),
      quantidade: Math.max(0, Number(quantidade) || 0),
      unidade,
      custoEstimado: Math.max(0, Number(custoEstimado) || 0),
      causaRaiz,
      acaoCorretiva: acaoCorretiva.trim(),
      status,
    });
    setDescricao('');
    setQuantidade('');
    setCustoEstimado('');
    setAcaoCorretiva('');
    setStatus('aberta');
    setModalOpen(false);
  };

  const handleExportCSV = () => {
    downloadCSV(
      `perdas-retrabalhos-${project.nome.toLowerCase().replace(/\s+/g, '-')}.csv`,
      ['Data', 'Tipo', 'Etapa', 'Descrição', 'Qtd', 'Unidade', 'Custo (R$)', 'Causa Raiz', 'Status'],
      filtered.map((p) => [
        formatDateBR(p.data),
        p.tipo === 'retrabalho' ? 'Retrabalho' : 'Perda de Material',
        project.etapas.find((e) => e.id === p.etapaId)?.nome || 'Geral',
        p.descricao,
        p.quantidade,
        p.unidade,
        p.custoEstimado.toFixed(2).replace('.', ','),
        p.causaRaiz,
        STATUS_META[p.status]?.label || p.status,
      ])
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            Relatórios de Perdas e Retrabalhos
          </h1>
          <p className="text-xs text-slate-500">
            Rastreie desperdícios de material, retrabalhos por etapa, causa raiz e impacto financeiro
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportCSV}
            disabled={filtered.length === 0}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            Exportar CSV
          </button>
          {canRegister && (
            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              Registrar Ocorrência
            </button>
          )}
        </div>
      </div>

      {/* KPI Strip */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <span className="text-xs text-slate-500">Impacto Financeiro Total</span>
          <p className="mt-2 font-mono text-2xl font-semibold text-red-600 tabular-nums">
            {formatCurrency(metrics.totalCusto)}
          </p>
          <p className="mt-2 text-xs text-slate-500">{project.perdas.length} registros</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <span className="text-xs text-slate-500">Perdas de Material</span>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {formatCurrency(metrics.totalPerdaMat)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <span className="text-xs text-slate-500">Custos de Retrabalho</span>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {formatCurrency(metrics.totalRetrabalho)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <span className="text-xs text-slate-500">Ocorrências em Aberto</span>
          <p className="mt-2 font-mono text-2xl font-semibold text-amber-700 tabular-nums">
            {metrics.abertas}
          </p>
          {metrics.emAndamento > 0 && (
            <p className="mt-2 text-xs text-blue-700">{metrics.emAndamento} em andamento</p>
          )}
        </div>
      </section>

      {/* Root Cause Breakdown */}
      {metrics.byCause.length > 0 && (
        <section className="rounded-xl border border-slate-200 bg-white p-6">
          <h2 className="text-sm font-semibold text-slate-900">
            Impacto por Causa Raiz
          </h2>
          <div className="mt-4 space-y-2.5">
            {metrics.byCause.map((item) => (
              <div key={item.causa} className="flex items-center gap-3 text-xs">
                <span className="w-48 truncate text-slate-700">{item.causa}</span>
                <div className="flex-1 h-2 rounded bg-slate-100 overflow-hidden">
                  <div
                    className="h-full bg-red-600"
                    style={{
                      width: `${metrics.totalCusto > 0 ? (item.val / metrics.totalCusto) * 100 : 0}%`,
                    }}
                  />
                </div>
                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                  {formatCurrency(item.val)}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Filter */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { key: 'todos', label: 'Todos registros' },
              { key: 'perda_material', label: 'Perdas de Material' },
              { key: 'retrabalho', label: 'Retrabalhos' },
            ] as const
          ).map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setTipoFilter(t.key)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${
                tipoFilter === t.key
                  ? 'bg-slate-900 text-white'
                  : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <label htmlFor="perda-status-filter" className="text-xs font-medium text-slate-500">
            Status:
          </label>
          <select
            id="perda-status-filter"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'todos' | PerdaStatus)}
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none"
          >
            <option value="todos">Todos os status</option>
            <option value="aberta">Em aberto</option>
            <option value="em_andamento">Em andamento</option>
            <option value="resolvida">Resolvida</option>
          </select>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-white py-16 px-6 text-center">
          <Wrench className="h-10 w-10 text-slate-300 mb-3" />
          <h2 className="text-base font-semibold text-slate-900">
            Nenhuma perda ou retrabalho registrado
          </h2>
          <p className="mt-1 max-w-md text-xs text-slate-500">
            Aponte quebras de material, refações de serviço e custos extras para identificar gargalos e reduzir desperdícios.
          </p>
          {canRegister && (
            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="mt-5 inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800"
            >
              <Plus className="h-3.5 w-3.5" />
              Registrar Primeira Ocorrência
            </button>
          )}
        </div>
      ) : (
        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <th className="px-4 py-3 font-semibold">Data</th>
                  <th className="px-4 py-3 font-semibold">Tipo / Descrição</th>
                  <th className="px-4 py-3 font-semibold">Etapa / Causa Raiz</th>
                  <th className="px-4 py-3 font-semibold text-right">Metragem / Qtd</th>
                  <th className="px-4 py-3 font-semibold text-right">Custo Est.</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  {canRegister && <th className="px-4 py-3 font-semibold text-right">Ações</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-mono text-slate-600 tabular-nums whitespace-nowrap">
                      {formatDateBR(p.data)}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900">{p.descricao}</p>
                      <p className="text-[11px] text-slate-500">
                        {p.tipo === 'retrabalho' ? 'Retrabalho de Serviço' : 'Perda de Material'}
                        {p.acaoCorretiva ? ` · Ação: ${p.acaoCorretiva}` : ''}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      <p>{project.etapas.find((e) => e.id === p.etapaId)?.nome || 'Geral'}</p>
                      <p className="text-[11px] text-slate-500">{p.causaRaiz}</p>
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums whitespace-nowrap">
                      {formatNumber(p.quantidade)} {p.unidade}
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-semibold text-red-600 tabular-nums whitespace-nowrap">
                      {formatCurrency(p.custoEstimado)}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {(() => {
                        const meta = STATUS_META[p.status] || STATUS_META.aberta;
                        const Icon =
                          p.status === 'resolvida'
                            ? CheckCircle2
                            : p.status === 'em_andamento'
                              ? Clock
                              : AlertOctagon;
                        return canRegister ? (
                          <div className="inline-flex items-center gap-1.5">
                            <select
                              aria-label={`Alterar status de ${p.descricao}`}
                              value={p.status}
                              onChange={(e) => onUpdateStatus(p.id, e.target.value as PerdaStatus)}
                              className={`cursor-pointer rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors focus:outline-none ${meta.className}`}
                            >
                              <option value="aberta">Em aberto</option>
                              <option value="em_andamento">Em andamento</option>
                              <option value="resolvida">Resolvida</option>
                            </select>
                          </div>
                        ) : (
                          <span
                            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold ${meta.badgeClassName}`}
                          >
                            <Icon className="h-3.5 w-3.5 shrink-0" />
                            {meta.label}
                          </span>
                        );
                      })()}
                    </td>
                    {canRegister && (
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => onDeletePerda(p.id)}
                          className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                          title="Excluir registro"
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
        </section>
      )}

      {/* Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <h3 className="text-base font-semibold text-slate-900">
                Registrar Perda ou Retrabalho
              </h3>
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
                    onChange={(e) => setTipo(e.target.value as PerdaTipo)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  >
                    <option value="perda_material">Perda de Material</option>
                    <option value="retrabalho">Retrabalho de Serviço</option>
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

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Descrição da Ocorrência *
                </label>
                <input
                  type="text"
                  required
                  value={descricao}
                  onChange={(e) => setDescricao(e.target.value)}
                  placeholder="Ex: Quebra de porcelanato no transporte / Refação de reboco fora de prumo"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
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
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Causa Raiz</label>
                  <select
                    value={causaRaiz}
                    onChange={(e) => setCausaRaiz(e.target.value as CausaRaiz)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  >
                    {CAUSAS.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Qtd / Metragem
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={quantidade}
                    onChange={(e) => setQuantidade(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Unidade</label>
                  <select
                    value={unidade}
                    onChange={(e) => setUnidade(e.target.value as UnitMeasure)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  >
                    {UNITS.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Custo Est. (R$) *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={custoEstimado}
                    onChange={(e) => setCustoEstimado(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums focus:border-blue-600 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Ação Corretiva / Preventiva
                  </label>
                  <input
                    type="text"
                    value={acaoCorretiva}
                    onChange={(e) => setAcaoCorretiva(e.target.value)}
                    placeholder="Ex: Reorientação da equipe e conferência de gabarito"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Status</label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as PerdaStatus)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  >
                    <option value="aberta">Em aberto</option>
                    <option value="em_andamento">Em andamento</option>
                    <option value="resolvida">Resolvida</option>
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
                  Registrar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
