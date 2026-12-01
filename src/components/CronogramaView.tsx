import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Calendar,
  Edit2,
  Layers,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { Etapa, ObraProject, StageStatus, UnitMeasure } from '../types';
import { formatDateBR, formatNumber, todayISO } from '../utils/format';

interface CronogramaViewProps {
  project: ObraProject;
  canEdit: boolean;
  canSeeFinance: boolean;
  onAddEtapa: (etapa: Omit<Etapa, 'id'>) => void;
  onUpdateEtapa: (id: string, patch: Partial<Etapa>) => void;
  onDeleteEtapa: (id: string) => void;
  onMoveEtapa: (id: string, direction: 'up' | 'down') => void;
  onLoadStandardEtapas: () => void;
}

const UNITS: UnitMeasure[] = ['m²', 'm³', 'm', 'un', 'vb', 'kg', 'sc', 'L'];

const STATUS_LABELS: Record<StageStatus, string> = {
  nao_iniciada: 'Não iniciada',
  em_andamento: 'Em andamento',
  concluida: 'Concluída',
  atrasada: 'Atrasada',
};

export const CronogramaView: React.FC<CronogramaViewProps> = ({
  project,
  canEdit,
  canSeeFinance,
  onAddEtapa,
  onUpdateEtapa,
  onDeleteEtapa,
  onMoveEtapa,
  onLoadStandardEtapas,
}) => {
  const [viewMode, setViewMode] = useState<'ambos' | 'gantt' | 'tabela'>('ambos');
  const [statusFilter, setStatusFilter] = useState<'todas' | StageStatus>('todas');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingEtapa, setEditingEtapa] = useState<Etapa | null>(null);

  // Form fields
  const [nome, setNome] = useState('');
  const [unidade, setUnidade] = useState<UnitMeasure>('m²');
  const [metragemPrevista, setMetragemPrevista] = useState('');
  const [metragemExecutada, setMetragemExecutada] = useState('');
  const [valorOrcado, setValorOrcado] = useState('');
  const [dataInicio, setDataInicio] = useState(project.dataInicio || todayISO());
  const [dataFim, setDataFim] = useState(project.dataPrevisaoFim || todayISO());
  const [responsavel, setResponsavel] = useState('');
  const [status, setStatus] = useState<StageStatus>('nao_iniciada');

  const openCreateModal = () => {
    setEditingEtapa(null);
    setNome('');
    setUnidade('m²');
    setMetragemPrevista('');
    setMetragemExecutada('0');
    setValorOrcado('');
    setDataInicio(project.dataInicio || todayISO());
    setDataFim(project.dataPrevisaoFim || todayISO());
    setResponsavel('');
    setStatus('nao_iniciada');
    setModalOpen(true);
  };

  const openEditModal = (etp: Etapa) => {
    setEditingEtapa(etp);
    setNome(etp.nome);
    setUnidade(etp.unidade);
    setMetragemPrevista(String(etp.metragemPrevista));
    setMetragemExecutada(String(etp.metragemExecutada));
    setValorOrcado(String(etp.valorOrcado));
    setDataInicio(etp.dataInicio);
    setDataFim(etp.dataFim);
    setResponsavel(etp.responsavel);
    setStatus(etp.status);
    setModalOpen(true);
  };

  const handleSaveEtapa = (e: React.FormEvent) => {
    e.preventDefault();
    const prev = Math.max(0, Number(metragemPrevista) || 0);
    const exec = Math.max(0, Number(metragemExecutada) || 0);
    let computedStatus = status;
    if (prev > 0 && exec >= prev && status !== 'concluida') {
      computedStatus = 'concluida';
    }
    const payload: Omit<Etapa, 'id'> = {
      nome: nome.trim(),
      unidade,
      metragemPrevista: prev,
      metragemExecutada: exec,
      valorOrcado: Math.max(0, Number(valorOrcado) || 0),
      dataInicio,
      dataFim,
      responsavel: responsavel.trim(),
      status: computedStatus,
    };
    if (editingEtapa) {
      onUpdateEtapa(editingEtapa.id, payload);
    } else {
      onAddEtapa(payload);
    }
    setModalOpen(false);
  };

  const filteredEtapas = useMemo(() => {
    if (statusFilter === 'todas') return project.etapas;
    return project.etapas.filter((e) => e.status === statusFilter);
  }, [project.etapas, statusFilter]);

  const ganttBounds = useMemo(() => {
    const dates: number[] = [];
    if (project.dataInicio) dates.push(new Date(project.dataInicio).getTime());
    if (project.dataPrevisaoFim) dates.push(new Date(project.dataPrevisaoFim).getTime());
    project.etapas.forEach((e) => {
      if (e.dataInicio) dates.push(new Date(e.dataInicio).getTime());
      if (e.dataFim) dates.push(new Date(e.dataFim).getTime());
    });
    const valid = dates.filter((d) => !Number.isNaN(d));
    if (valid.length === 0) {
      const now = Date.now();
      return { min: now, max: now + 86400000 * 30 };
    }
    const min = Math.min(...valid);
    const max = Math.max(...valid, min + 86400000);
    return { min, max };
  }, [project]);

  const handleQuickMetragemChange = (etp: Etapa, newExecStr: string) => {
    const val = Math.max(0, Number(newExecStr) || 0);
    let nextStatus = etp.status;
    if (etp.metragemPrevista > 0 && val >= etp.metragemPrevista) {
      nextStatus = 'concluida';
    } else if (val > 0 && etp.status === 'nao_iniciada') {
      nextStatus = 'em_andamento';
    }
    onUpdateEtapa(etp.id, { metragemExecutada: val, status: nextStatus });
  };

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Cronograma & Etapas Editáveis</h1>
          <p className="text-xs text-slate-500">
            Aponte metragens, valores orçados e prazos por etapa para acompanhamento em tempo real
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center rounded-lg border border-slate-200 bg-slate-100 p-1">
            {(['ambos', 'gantt', 'tabela'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setViewMode(mode)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  viewMode === mode
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {mode === 'ambos' ? 'Gantt + Tabela' : mode === 'gantt' ? 'Linha do Tempo' : 'Tabela'}
              </button>
            ))}
          </div>

          {canEdit && (
            <>
              <button
                type="button"
                onClick={onLoadStandardEtapas}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                title="Adicionar etapas padrão de engenharia alto padrão faltantes"
              >
                <Layers className="h-3.5 w-3.5 text-blue-700" />
                Padrão Alto Padrão (16 etapas)
              </button>
              <button
                type="button"
                onClick={openCreateModal}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 whitespace-nowrap shrink-0"
              >
                <Plus className="h-3.5 w-3.5" />
                Nova Etapa
              </button>
            </>
          )}
        </div>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-4">
        {(
          [
            { key: 'todas', label: 'Todas' },
            { key: 'nao_iniciada', label: 'Não iniciadas' },
            { key: 'em_andamento', label: 'Em andamento' },
            { key: 'concluida', label: 'Concluídas' },
            { key: 'atrasada', label: 'Atrasadas' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setStatusFilter(tab.key)}
            className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              statusFilter === tab.key
                ? 'bg-slate-900 text-white'
                : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {project.etapas.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-white py-16 px-6 text-center">
          <Calendar className="h-10 w-10 text-slate-300 mb-3" />
          <h2 className="text-base font-semibold text-slate-900">Nenhuma etapa no cronograma</h2>
          <p className="mt-1 max-w-md text-xs text-slate-500">
            Cadastre as etapas da sua obra (Fundação, Estrutura, Alvenaria, Instalações, Acabamento) informando a metragem prevista, unidade e orçamento.
          </p>
          {canEdit && (
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={onLoadStandardEtapas}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800"
              >
                <Layers className="h-3.5 w-3.5" />
                Carregar Padrão Alto Padrão (16 Etapas)
              </button>
              <button
                type="button"
                onClick={openCreateModal}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Plus className="h-3.5 w-3.5" />
                Criar Etapa Manual
              </button>
            </div>
          )}
        </div>
      ) : (
        <>
          {/* Gantt Chart */}
          {(viewMode === 'ambos' || viewMode === 'gantt') && (
            <section className="rounded-xl border border-slate-200 bg-white p-6">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h2 className="text-sm font-semibold text-slate-900">
                  Cronograma Físico (Linha do Tempo)
                </h2>
                <span className="font-mono text-xs text-slate-500 tabular-nums">
                  {formatDateBR(new Date(ganttBounds.min).toISOString())} –{' '}
                  {formatDateBR(new Date(ganttBounds.max).toISOString())}
                </span>
              </div>

              <div className="mt-4 space-y-3 overflow-x-auto">
                {filteredEtapas.map((etp) => {
                  const sMs = new Date(etp.dataInicio).getTime();
                  const eMs = new Date(etp.dataFim).getTime();
                  const span = ganttBounds.max - ganttBounds.min;
                  const leftPct = Number.isNaN(sMs)
                    ? 0
                    : Math.max(0, Math.min(95, ((sMs - ganttBounds.min) / span) * 100));
                  const widthPct =
                    Number.isNaN(sMs) || Number.isNaN(eMs)
                      ? 20
                      : Math.max(5, Math.min(100 - leftPct, ((eMs - sMs) / span) * 100));
                  const pctExec =
                    etp.metragemPrevista > 0
                      ? Math.min(100, (etp.metragemExecutada / etp.metragemPrevista) * 100)
                      : etp.status === 'concluida'
                        ? 100
                        : 0;
                  const isOverdue =
                    etp.status === 'atrasada' ||
                    (etp.dataFim && etp.dataFim < todayISO() && etp.status !== 'concluida');

                  return (
                    <div
                      key={etp.id}
                      className="grid grid-cols-12 items-center gap-3 min-w-[640px]"
                    >
                      <div className="col-span-4 flex items-center justify-between gap-2 pr-2">
                        <span className="text-xs font-medium text-slate-800 truncate">
                          {etp.nome}
                        </span>
                        <span className="font-mono text-[11px] text-slate-500 tabular-nums shrink-0">
                          {formatNumber(pctExec, 0)}%
                        </span>
                      </div>
                      <div className="col-span-8 relative h-7 rounded bg-slate-100">
                        <div
                          className={`absolute top-1 bottom-1 rounded overflow-hidden border ${
                            isOverdue
                              ? 'border-red-300 bg-red-100'
                              : etp.status === 'concluida'
                                ? 'border-emerald-300 bg-emerald-100'
                                : 'border-blue-300 bg-blue-100'
                          }`}
                          style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                          title={`${etp.nome}: ${formatDateBR(etp.dataInicio)} até ${formatDateBR(etp.dataFim)}`}
                        >
                          <div
                            className={`h-full transition-all duration-300 ${
                              isOverdue
                                ? 'bg-red-600'
                                : etp.status === 'concluida'
                                  ? 'bg-emerald-600'
                                  : 'bg-blue-700'
                            }`}
                            style={{ width: `${pctExec}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Editable Table */}
          {(viewMode === 'ambos' || viewMode === 'tabela') && (
            <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                      <th className="px-4 py-3 font-semibold">Etapa</th>
                      <th className="px-4 py-3 font-semibold">Prazo</th>
                      <th className="px-4 py-3 font-semibold text-right">Previsto</th>
                      <th className="px-4 py-3 font-semibold text-right">Apontado</th>
                      <th className="px-4 py-3 font-semibold text-right">Avanço</th>
                      {canSeeFinance && (
                        <th className="px-4 py-3 font-semibold text-right">Orçado</th>
                      )}
                      <th className="px-4 py-3 font-semibold">Situação</th>
                      {canEdit && <th className="px-4 py-3 font-semibold text-right">Ações</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredEtapas.map((etp) => {
                      const pct =
                        etp.metragemPrevista > 0
                          ? Math.min(100, (etp.metragemExecutada / etp.metragemPrevista) * 100)
                          : etp.status === 'concluida'
                            ? 100
                            : 0;
                      const isOverdue =
                        etp.status === 'atrasada' ||
                        (etp.dataFim && etp.dataFim < todayISO() && etp.status !== 'concluida');

                      return (
                        <tr key={etp.id} className="hover:bg-slate-50/80 transition-colors">
                          <td className="px-4 py-3">
                            <p className="font-semibold text-slate-900">{etp.nome}</p>
                            <p className="text-[11px] text-slate-500">
                              {etp.responsavel || 'Sem responsável definido'}
                            </p>
                          </td>
                          <td className="px-4 py-3 font-mono text-slate-600 tabular-nums whitespace-nowrap">
                            {formatDateBR(etp.dataInicio)} – {formatDateBR(etp.dataFim)}
                          </td>
                          <td className="px-4 py-3 text-right font-mono text-slate-700 tabular-nums whitespace-nowrap">
                            {canEdit ? (
                              <div className="inline-flex items-center gap-1 justify-end">
                                <input
                                  type="number"
                                  step="0.01"
                                  min="0"
                                  value={etp.metragemPrevista}
                                  onChange={(e) =>
                                    onUpdateEtapa(etp.id, {
                                      metragemPrevista: Math.max(0, Number(e.target.value) || 0),
                                    })
                                  }
                                  className="w-20 rounded border border-slate-200 bg-white px-2 py-1 text-right text-xs font-mono text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none"
                                  aria-label={`Metragem prevista de ${etp.nome}`}
                                />
                                <span className="text-slate-500">{etp.unidade}</span>
                              </div>
                            ) : (
                              <span>
                                {formatNumber(etp.metragemPrevista)} {etp.unidade}
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums whitespace-nowrap">
                            {canEdit ? (
                              <div className="inline-flex items-center gap-1 justify-end">
                                <input
                                  type="number"
                                  step="0.01"
                                  min="0"
                                  value={etp.metragemExecutada}
                                  onChange={(e) => handleQuickMetragemChange(etp, e.target.value)}
                                  className="w-20 rounded border border-slate-200 bg-white px-2 py-1 text-right text-xs font-mono text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none"
                                  aria-label={`Metragem executada de ${etp.nome}`}
                                />
                                <span className="text-slate-500">{etp.unidade}</span>
                              </div>
                            ) : (
                              <span>
                                {formatNumber(etp.metragemExecutada)} {etp.unidade}
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-right font-mono font-semibold text-slate-900 tabular-nums">
                            {formatNumber(pct, 1)}%
                          </td>
                          {canSeeFinance && (
                            <td className="px-4 py-3 text-right font-mono text-slate-700 tabular-nums whitespace-nowrap">
                              {canEdit ? (
                                <input
                                  type="number"
                                  step="0.01"
                                  min="0"
                                  value={etp.valorOrcado}
                                  onChange={(e) =>
                                    onUpdateEtapa(etp.id, {
                                      valorOrcado: Math.max(0, Number(e.target.value) || 0),
                                    })
                                  }
                                  className="w-24 rounded border border-slate-200 bg-white px-2 py-1 text-right text-xs font-mono text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none"
                                  aria-label={`Valor orçado de ${etp.nome}`}
                                />
                              ) : (
                                <span>R$ {formatNumber(etp.valorOrcado)}</span>
                              )}
                            </td>
                          )}
                          <td className="px-4 py-3 whitespace-nowrap">
                            {canEdit ? (
                              <select
                                value={etp.status}
                                onChange={(e) =>
                                  onUpdateEtapa(etp.id, {
                                    status: e.target.value as StageStatus,
                                  })
                                }
                                className={`rounded border border-slate-200 bg-white px-2 py-1 text-xs font-medium ${
                                  isOverdue
                                    ? 'text-red-600'
                                    : etp.status === 'concluida'
                                      ? 'text-emerald-700'
                                      : etp.status === 'em_andamento'
                                        ? 'text-amber-700'
                                        : 'text-slate-600'
                                }`}
                              >
                                {Object.entries(STATUS_LABELS).map(([k, lbl]) => (
                                  <option key={k} value={k}>
                                    {lbl}
                                  </option>
                                ))}
                              </select>
                            ) : (
                              <span
                                className={`font-medium ${
                                  isOverdue
                                    ? 'text-red-600'
                                    : etp.status === 'concluida'
                                      ? 'text-emerald-700'
                                      : etp.status === 'em_andamento'
                                        ? 'text-amber-700'
                                        : 'text-slate-600'
                                }`}
                              >
                                {isOverdue && etp.status !== 'concluida'
                                  ? 'Atrasada'
                                  : STATUS_LABELS[etp.status]}
                              </span>
                            )}
                          </td>
                          {canEdit && (
                            <td className="px-4 py-3 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-0.5">
                                <button
                                  type="button"
                                  onClick={() => onMoveEtapa(etp.id, 'up')}
                                  className="rounded p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-900"
                                  title="Mover para cima"
                                >
                                  <ArrowUp className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onMoveEtapa(etp.id, 'down')}
                                  className="rounded p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-900"
                                  title="Mover para baixo"
                                >
                                  <ArrowDown className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openEditModal(etp)}
                                  className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                                  title="Editar detalhes da etapa"
                                >
                                  <Edit2 className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onDeleteEtapa(etp.id)}
                                  className="rounded p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600"
                                  title="Remover etapa"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </>
      )}

      {/* Stage Edit/Create Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <h3 className="text-base font-semibold text-slate-900">
                {editingEtapa ? 'Editar Etapa da Obra' : 'Nova Etapa Editável'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEtapa} className="space-y-4 p-6">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Nome da Etapa *</label>
                <input
                  type="text"
                  required
                  value={nome}
                  onChange={(e) => setNome(e.target.value)}
                  placeholder="Ex: Fundação, Alvenaria Estrutural, Reboco, Pintura..."
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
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
                    Metragem Prevista
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={metragemPrevista}
                    onChange={(e) => setMetragemPrevista(e.target.value)}
                    placeholder="0,00"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Executada
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={metragemExecutada}
                    onChange={(e) => setMetragemExecutada(e.target.value)}
                    placeholder="0,00"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums focus:border-blue-600 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Valor Orçado (R$)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={valorOrcado}
                    onChange={(e) => setValorOrcado(e.target.value)}
                    placeholder="0,00"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Situação</label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as StageStatus)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  >
                    {Object.entries(STATUS_LABELS).map(([k, lbl]) => (
                      <option key={k} value={k}>
                        {lbl}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Data Início</label>
                  <input
                    type="date"
                    value={dataInicio}
                    onChange={(e) => setDataInicio(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Data Término</label>
                  <input
                    type="date"
                    value={dataFim}
                    onChange={(e) => setDataFim(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums focus:border-blue-600 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Responsável / Equipe
                </label>
                <input
                  type="text"
                  value={responsavel}
                  onChange={(e) => setResponsavel(e.target.value)}
                  placeholder="Ex: Equipe Mestre João / Empreiteira Silva"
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
                  {editingEtapa ? 'Salvar Etapa' : 'Adicionar Etapa'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
