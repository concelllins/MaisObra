import React, { useMemo, useState } from 'react';
import {
  Calendar,
  CalendarX2,
  CheckCircle2,
  Clock,
  Download,
  Edit3,
  Maximize2,
  MessageCircle,
  Minimize2,
  Phone,
  Plus,
  Search,
  Trash2,
  UserCheck,
  UserX,
  Users,
  X,
} from 'lucide-react';
import {
  ColaboradorFalta,
  ColaboradorItem,
  ColaboradorModalidade,
  ColaboradorStatus,
  ObraProject,
} from '../types';
import { downloadCSV, formatCurrency, formatDateBR, todayISO } from '../utils/format';
import { NavSignal } from '../utils/navTopics';

interface ColaboradoresViewProps {
  project: ObraProject;
  canManage: boolean;
  navSignal?: NavSignal | null;
  onTopicSync?: (topicId: string) => void;
  onAddColaborador: (
    item: Omit<ColaboradorItem, 'id' | 'criadoEm' | 'faltas'> & {
      faltas?: ColaboradorFalta[];
    }
  ) => ColaboradorItem;
  onUpdateColaborador: (id: string, patch: Partial<ColaboradorItem>) => void;
  onDeleteColaborador: (id: string) => void;
  onAddFalta: (colaboradorId: string, falta: Omit<ColaboradorFalta, 'id'>) => void;
  onDeleteFalta: (colaboradorId: string, faltaId: string) => void;
  onOpenWhatsApp: (message?: string, phone?: string, label?: string) => void;
}

const MODALIDADE_LABELS: Record<ColaboradorModalidade, string> = {
  contratado: 'Contratado',
  diarista: 'Diarista',
  empreita: 'Por Empreita',
};

const MODALIDADE_VALOR_LABEL: Record<ColaboradorModalidade, string> = {
  contratado: 'Salário Base Mensal (R$)',
  diarista: 'Valor da Diária (R$)',
  empreita: 'Valor da Empreita (R$)',
};

const MODALIDADE_TEXT_CLASS: Record<ColaboradorModalidade, string> = {
  contratado: 'text-blue-700',
  diarista: 'text-amber-700',
  empreita: 'text-emerald-700',
};

const DIAS_SEMANA = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'] as const;

const FUNCAO_SUGESTOES = [
  'Mestre de Obras',
  'Pedreiro',
  'Servente / Ajudante',
  'Carpinteiro',
  'Armador',
  'Eletricista',
  'Encanador / Hidráulica',
  'Gesseiro',
  'Azulejista',
  'Pintor',
  'Serralheiro',
  'Empreiteiro Geral',
];

function computeTempoCasa(dataInicio: string): string {
  if (!dataInicio) return '—';
  const start = new Date(`${dataInicio}T00:00:00`);
  if (Number.isNaN(start.getTime())) return '—';
  const now = new Date();
  const diffDays = Math.floor((now.getTime() - start.getTime()) / 86400000);
  if (diffDays < 0) return `Inicia em ${Math.abs(diffDays)} dia(s)`;
  if (diffDays === 0) return 'Iniciou hoje';
  if (diffDays < 30) return `${diffDays} dia(s) na obra`;
  const months = Math.floor(diffDays / 30);
  const remDays = diffDays % 30;
  return remDays > 0 ? `${months} mês(es) e ${remDays}d` : `${months} mês(es)`;
}

function computeJornada(entrada: string, saida: string): string {
  if (!entrada || !saida || !entrada.includes(':') || !saida.includes(':')) return '—';
  const [eh, em] = entrada.split(':').map(Number);
  const [sh, sm] = saida.split(':').map(Number);
  if ([eh, em, sh, sm].some((n) => Number.isNaN(n))) return '—';
  const totalMin = sh * 60 + sm - (eh * 60 + em);
  if (totalMin <= 0) return '—';
  const hrs = Math.floor(totalMin / 60);
  const mins = totalMin % 60;
  return mins > 0 ? `${hrs}h${String(mins).padStart(2, '0')} brutas` : `${hrs}h brutas`;
}

export const ColaboradoresView: React.FC<ColaboradoresViewProps> = ({
  project,
  canManage,
  navSignal,
  onTopicSync,
  onAddColaborador,
  onUpdateColaborador,
  onDeleteColaborador,
  onAddFalta,
  onDeleteFalta,
  onOpenWhatsApp,
}) => {
  const colaboradores = project.colaboradores ?? [];

  const [search, setSearch] = useState('');
  const [modalidadeFilter, setModalidadeFilter] = useState<'todos' | ColaboradorModalidade>('todos');
  const [onlyActive, setOnlyActive] = useState(false);
  const [maximizedId, setMaximizedId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  React.useEffect(() => {
    if (!navSignal || navSignal.type !== 'mod') return;
    setMaximizedId(null);
    setModalidadeFilter((navSignal.value as 'todos' | ColaboradorModalidade) || 'todos');
  }, [navSignal?.seq]);

  React.useEffect(() => {
    onTopicSync?.(`mod:${modalidadeFilter}`);
  }, [modalidadeFilter, onTopicSync]);

  // Modal create/edit state
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [nome, setNome] = useState('');
  const [funcao, setFuncao] = useState('');
  const [modalidade, setModalidade] = useState<ColaboradorModalidade>('contratado');
  const [dataInicio, setDataInicio] = useState(todayISO());
  const [horarioEntrada, setHorarioEntrada] = useState('07:00');
  const [horarioSaida, setHorarioSaida] = useState('17:00');
  const [horarioIntervalo, setHorarioIntervalo] = useState('12:00 às 13:00');
  const [diasTrabalho, setDiasTrabalho] = useState<string[]>(['Seg', 'Ter', 'Qua', 'Qui', 'Sex']);
  const [etapaId, setEtapaId] = useState('');
  const [telefone, setTelefone] = useState('');
  const [documento, setDocumento] = useState('');
  const [valorReferencia, setValorReferencia] = useState('');
  const [status, setStatus] = useState<ColaboradorStatus>('ativo');
  const [observacoes, setObservacoes] = useState('');

  // Inline falta form state
  const [faltaData, setFaltaData] = useState(todayISO());
  const [faltaPeriodo, setFaltaPeriodo] = useState<'dia_inteiro' | 'meio_periodo'>('dia_inteiro');
  const [faltaMotivo, setFaltaMotivo] = useState('');

  const metrics = useMemo(() => {
    const total = colaboradores.length;
    const ativos = colaboradores.filter((c) => c.status === 'ativo').length;
    const contratados = colaboradores.filter((c) => c.modalidade === 'contratado').length;
    const diaristas = colaboradores.filter((c) => c.modalidade === 'diarista').length;
    const empreita = colaboradores.filter((c) => c.modalidade === 'empreita').length;
    const totalFaltas = colaboradores.reduce((acc, c) => acc + (c.faltas?.length || 0), 0);
    return { total, ativos, contratados, diaristas, empreita, totalFaltas };
  }, [colaboradores]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return colaboradores.filter((c) => {
      if (modalidadeFilter !== 'todos' && c.modalidade !== modalidadeFilter) return false;
      if (onlyActive && c.status !== 'ativo') return false;
      if (!q) return true;
      const etapaNome =
        project.etapas.find((e) => e.id === c.etapaId)?.nome.toLowerCase() ?? '';
      return (
        c.nome.toLowerCase().includes(q) ||
        c.funcao.toLowerCase().includes(q) ||
        (c.documento || '').toLowerCase().includes(q) ||
        etapaNome.includes(q)
      );
    });
  }, [colaboradores, modalidadeFilter, onlyActive, search, project.etapas]);

  const maximizedColaborador = useMemo(
    () => colaboradores.find((c) => c.id === maximizedId) ?? null,
    [colaboradores, maximizedId]
  );

  const resetForm = () => {
    setEditingId(null);
    setNome('');
    setFuncao('');
    setModalidade('contratado');
    setDataInicio(todayISO());
    setHorarioEntrada('07:00');
    setHorarioSaida('17:00');
    setHorarioIntervalo('12:00 às 13:00');
    setDiasTrabalho(['Seg', 'Ter', 'Qua', 'Qui', 'Sex']);
    setEtapaId('');
    setTelefone('');
    setDocumento('');
    setValorReferencia('');
    setStatus('ativo');
    setObservacoes('');
  };

  const openCreateModal = () => {
    resetForm();
    setFormOpen(true);
  };

  const openEditModal = (col: ColaboradorItem) => {
    setEditingId(col.id);
    setNome(col.nome);
    setFuncao(col.funcao);
    setModalidade(col.modalidade);
    setDataInicio(col.dataInicio || todayISO());
    setHorarioEntrada(col.horarioEntrada || '07:00');
    setHorarioSaida(col.horarioSaida || '17:00');
    setHorarioIntervalo(col.horarioIntervalo || '12:00 às 13:00');
    setDiasTrabalho(
      Array.isArray(col.diasTrabalho) && col.diasTrabalho.length > 0
        ? col.diasTrabalho
        : ['Seg', 'Ter', 'Qua', 'Qui', 'Sex']
    );
    setEtapaId(col.etapaId || '');
    setTelefone(col.telefone || '');
    setDocumento(col.documento || '');
    setValorReferencia(col.valorReferencia ? String(col.valorReferencia) : '');
    setStatus(col.status || 'ativo');
    setObservacoes(col.observacoes || '');
    setFormOpen(true);
  };

  const toggleDia = (dia: string) => {
    setDiasTrabalho((prev) =>
      prev.includes(dia) ? prev.filter((d) => d !== dia) : [...prev, dia]
    );
  };

  const handleSaveColaborador = (e: React.FormEvent) => {
    e.preventDefault();
    if (!nome.trim() || !funcao.trim()) return;

    const orderedDias = DIAS_SEMANA.filter((d) => diasTrabalho.includes(d));
    const parsedValor = Number(valorReferencia.replace(',', '.'));

    const payload = {
      nome: nome.trim(),
      funcao: funcao.trim(),
      modalidade,
      dataInicio,
      horarioEntrada: horarioEntrada || '07:00',
      horarioSaida: horarioSaida || '17:00',
      horarioIntervalo: horarioIntervalo.trim() || '12:00 às 13:00',
      diasTrabalho: orderedDias,
      etapaId: etapaId || undefined,
      telefone: telefone.trim() || undefined,
      documento: documento.trim() || undefined,
      valorReferencia: Number.isFinite(parsedValor) && parsedValor > 0 ? parsedValor : undefined,
      observacoes: observacoes.trim() || undefined,
      status,
    };

    if (editingId) {
      onUpdateColaborador(editingId, payload);
    } else {
      const created = onAddColaborador(payload);
      setMaximizedId(created.id);
    }

    setFormOpen(false);
    resetForm();
  };

  const handleRegisterFalta = (e: React.FormEvent, colaboradorId: string) => {
    e.preventDefault();
    if (!faltaData) return;
    onAddFalta(colaboradorId, {
      data: faltaData,
      periodo: faltaPeriodo,
      motivo: faltaMotivo.trim() || 'Não informado',
    });
    setFaltaMotivo('');
  };

  const handleExportCSV = () => {
    downloadCSV(
      `colaboradores-${project.nome.toLowerCase().replace(/\s+/g, '-')}.csv`,
      [
        'Nome',
        'Função',
        'Modalidade',
        'Status',
        'Data de Início',
        'Entrada',
        'Saída',
        'Intervalo',
        'Dias de Trabalho',
        'Etapa',
        'Telefone',
        'Documento',
        'Valor Ref. (R$)',
        'Total Faltas',
      ],
      filtered.map((c) => [
        c.nome,
        c.funcao,
        MODALIDADE_LABELS[c.modalidade],
        c.status === 'ativo' ? 'Ativo' : 'Inativo',
        formatDateBR(c.dataInicio),
        c.horarioEntrada,
        c.horarioSaida,
        c.horarioIntervalo,
        (c.diasTrabalho || []).join(', '),
        project.etapas.find((e) => e.id === c.etapaId)?.nome || 'Geral da Obra',
        c.telefone || '',
        c.documento || '',
        c.valorReferencia ? c.valorReferencia.toFixed(2).replace('.', ',') : '',
        c.faltas?.length || 0,
      ])
    );
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            Funcionários & Prestadores de Serviço
          </h1>
          <p className="text-xs text-slate-500">
            Cadastre colaboradores, defina modalidade (contratado, diarista ou empreita), data de início, horários e dias de falta. Clique em qualquer tag para maximizar os detalhes.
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
          {canManage && (
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              Cadastrar Colaborador
            </button>
          )}
        </div>
      </div>

      {/* KPI Strip */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <span className="text-xs text-slate-500">Equipe Cadastrada</span>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {metrics.total}
          </p>
          <p className="mt-2 text-xs text-slate-500">
            {metrics.ativos} ativo(s) · {metrics.total - metrics.ativos} inativo(s)
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <span className="text-xs text-slate-500">Contratados</span>
          <p className="mt-2 font-mono text-2xl font-semibold text-blue-700 tabular-nums">
            {metrics.contratados}
          </p>
          <p className="mt-2 text-xs text-slate-500">Regime CLT / fixo na obra</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <span className="text-xs text-slate-500">Diaristas & Empreita</span>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {metrics.diaristas + metrics.empreita}
          </p>
          <p className="mt-2 text-xs text-slate-500">
            {metrics.diaristas} diarista(s) · {metrics.empreita} por empreita
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <span className="text-xs text-slate-500">Faltas Registradas</span>
          <p className="mt-2 font-mono text-2xl font-semibold text-red-600 tabular-nums">
            {metrics.totalFaltas}
          </p>
          <p className="mt-2 text-xs text-slate-500">Histórico acumulado da equipe</p>
        </div>
      </section>

      {/* Filters & Search */}
      <section className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { key: 'todos', label: `Todos (${metrics.total})` },
              { key: 'contratado', label: `Contratado (${metrics.contratados})` },
              { key: 'diarista', label: `Diarista (${metrics.diaristas})` },
              { key: 'empreita', label: `Por Empreita (${metrics.empreita})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setModalidadeFilter(tab.key)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                modalidadeFilter === tab.key
                  ? 'bg-slate-900 text-white'
                  : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 whitespace-nowrap">
            <input
              type="checkbox"
              checked={onlyActive}
              onChange={(e) => setOnlyActive(e.target.checked)}
              className="h-3.5 w-3.5 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
            />
            <span>Somente ativos</span>
          </label>

          <div className="relative w-full min-w-0 sm:w-auto sm:min-w-[230px]">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar nome, função ou etapa..."
              className="w-full rounded-lg border border-slate-200 bg-white py-1.5 pl-8 pr-3 text-xs focus:border-blue-600 focus:outline-none"
            />
          </div>
        </div>
      </section>

      {/* Maximized Collaborator Detail Panel (Shown when a Tag is clicked) */}
      {maximizedColaborador && (
        <section
          aria-label="Detalhes maximizados do colaborador"
          className="rounded-xl border border-blue-700 bg-white shadow-sm overflow-hidden"
        >
          {/* Maximized Header */}
          <div className="flex flex-col gap-4 border-b border-slate-200 bg-slate-50 px-6 py-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                <h2 className="text-lg font-bold text-slate-900">
                  {maximizedColaborador.nome}
                </h2>
                <span className="text-slate-400" aria-hidden="true">
                  ·
                </span>
                <span className="text-sm font-medium text-slate-700">
                  {maximizedColaborador.funcao}
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-500">
                <span className={`font-semibold ${MODALIDADE_TEXT_CLASS[maximizedColaborador.modalidade]}`}>
                  {MODALIDADE_LABELS[maximizedColaborador.modalidade]}
                </span>
                {' · '}
                <span
                  className={
                    maximizedColaborador.status === 'ativo'
                      ? 'font-semibold text-emerald-700'
                      : 'font-semibold text-slate-500'
                  }
                >
                  {maximizedColaborador.status === 'ativo' ? 'Ativo na obra' : 'Inativo'}
                </span>
                {' · '}
                <span>Início em {formatDateBR(maximizedColaborador.dataInicio)}</span>
                {' · '}
                <span>{computeTempoCasa(maximizedColaborador.dataInicio)}</span>
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {maximizedColaborador.telefone && (
                <button
                  type="button"
                  onClick={() =>
                    onOpenWhatsApp(
                      `Olá ${maximizedColaborador.nome}, tudo bem? Sobre a obra *${project.nome}*:`,
                      maximizedColaborador.telefone,
                      maximizedColaborador.nome
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  WhatsApp
                </button>
              )}

              {canManage && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateColaborador(maximizedColaborador.id, {
                        status: maximizedColaborador.status === 'ativo' ? 'inativo' : 'ativo',
                      })
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                  >
                    {maximizedColaborador.status === 'ativo' ? (
                      <>
                        <UserX className="h-3.5 w-3.5 text-amber-700" />
                        Marcar Inativo
                      </>
                    ) : (
                      <>
                        <UserCheck className="h-3.5 w-3.5 text-emerald-700" />
                        Reativar
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => openEditModal(maximizedColaborador)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    Editar Cadastro
                  </button>

                  {confirmDeleteId === maximizedColaborador.id ? (
                    <div className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1">
                      <span className="text-[11px] font-semibold text-red-700">Confirmar exclusão?</span>
                      <button
                        type="button"
                        onClick={() => {
                          onDeleteColaborador(maximizedColaborador.id);
                          setConfirmDeleteId(null);
                          setMaximizedId(null);
                        }}
                        className="rounded bg-red-600 px-2 py-0.5 text-[11px] font-semibold text-white hover:bg-red-700"
                      >
                        Sim
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="rounded px-1.5 py-0.5 text-[11px] font-medium text-slate-600 hover:bg-white"
                      >
                        Não
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(maximizedColaborador.id)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Excluir
                    </button>
                  )}
                </>
              )}

              <button
                type="button"
                onClick={() => {
                  setMaximizedId(null);
                  setConfirmDeleteId(null);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-800"
              >
                <Minimize2 className="h-3.5 w-3.5" />
                Minimizar
              </button>
            </div>
          </div>

          {/* Maximized Details Grid */}
          <div className="grid grid-cols-1 gap-6 p-6 lg:grid-cols-12">
            {/* Left: Profile, Contract & Work Hours */}
            <div className="space-y-5 lg:col-span-5">
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Dados de Contratação & Contato
                </h3>
                <dl className="grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <dt className="text-slate-500">Modalidade</dt>
                    <dd className={`mt-0.5 font-semibold ${MODALIDADE_TEXT_CLASS[maximizedColaborador.modalidade]}`}>
                      {MODALIDADE_LABELS[maximizedColaborador.modalidade]}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Data de Início</dt>
                    <dd className="mt-0.5 font-mono font-semibold text-slate-900 tabular-nums">
                      {formatDateBR(maximizedColaborador.dataInicio)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Etapa Vinculada</dt>
                    <dd className="mt-0.5 font-medium text-slate-900">
                      {project.etapas.find((e) => e.id === maximizedColaborador.etapaId)?.nome ||
                        'Geral da Obra'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">
                      {maximizedColaborador.modalidade === 'contratado'
                        ? 'Salário Base'
                        : maximizedColaborador.modalidade === 'diarista'
                          ? 'Valor da Diária'
                          : 'Valor da Empreita'}
                    </dt>
                    <dd className="mt-0.5 font-mono font-semibold text-slate-900 tabular-nums">
                      {maximizedColaborador.valorReferencia
                        ? formatCurrency(maximizedColaborador.valorReferencia)
                        : 'Não informado'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Telefone / WhatsApp</dt>
                    <dd className="mt-0.5 font-mono text-slate-900 tabular-nums">
                      {maximizedColaborador.telefone || '—'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">CPF / CNPJ</dt>
                    <dd className="mt-0.5 font-mono text-slate-900 tabular-nums">
                      {maximizedColaborador.documento || '—'}
                    </dd>
                  </div>
                </dl>

                {maximizedColaborador.observacoes && (
                  <div className="border-t border-slate-200 pt-3">
                    <p className="text-[11px] font-medium text-slate-500">Observações</p>
                    <p className="mt-1 text-xs text-slate-700 whitespace-pre-line">
                      {maximizedColaborador.observacoes}
                    </p>
                  </div>
                )}
              </div>

              {/* Work Schedule Card */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
                    <Clock className="h-3.5 w-3.5 text-blue-700" />
                    Horários & Dias de Trabalho
                  </h3>
                  <span className="font-mono text-[11px] font-medium text-slate-600 tabular-nums">
                    {computeJornada(
                      maximizedColaborador.horarioEntrada,
                      maximizedColaborador.horarioSaida
                    )}
                  </span>
                </div>

                <div className="grid grid-cols-1 min-[340px]:grid-cols-3 gap-2.5 text-xs">
                  <div className="rounded-lg border border-slate-200 bg-white p-2.5">
                    <span className="block text-[11px] text-slate-500">Entrada</span>
                    <span className="mt-0.5 block font-mono text-sm font-semibold text-slate-900 tabular-nums">
                      {maximizedColaborador.horarioEntrada || '—'}
                    </span>
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-white p-2.5">
                    <span className="block text-[11px] text-slate-500">Saída</span>
                    <span className="mt-0.5 block font-mono text-sm font-semibold text-slate-900 tabular-nums">
                      {maximizedColaborador.horarioSaida || '—'}
                    </span>
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-white p-2.5">
                    <span className="block text-[11px] text-slate-500">Intervalo</span>
                    <span className="mt-0.5 block font-mono text-xs font-semibold text-slate-900 tabular-nums">
                      {maximizedColaborador.horarioIntervalo || '—'}
                    </span>
                  </div>
                </div>

                <div>
                  <span className="block text-[11px] text-slate-500 mb-1.5">
                    Dias previstos na semana
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {DIAS_SEMANA.map((dia) => {
                      const activeDay = (maximizedColaborador.diasTrabalho || []).includes(dia);
                      return (
                        <span
                          key={dia}
                          className={`rounded-md px-2.5 py-1 text-[11px] font-semibold ${
                            activeDay
                              ? 'bg-blue-700 text-white'
                              : 'border border-slate-200 bg-white text-slate-400'
                          }`}
                        >
                          {dia}
                        </span>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>

            {/* Right: Absence Days Tracking */}
            <div className="space-y-4 lg:col-span-7">
              <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-4">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between border-b border-slate-100 pb-3">
                  <div>
                    <h3 className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                      <CalendarX2 className="h-4 w-4 text-red-600" />
                      Controle de Dias de Falta
                    </h3>
                    <p className="text-xs text-slate-500">
                      Total registrado:{' '}
                      <span className="font-mono font-semibold text-slate-900 tabular-nums">
                        {maximizedColaborador.faltas?.length || 0}
                      </span>{' '}
                      ocorrência(s)
                    </p>
                  </div>
                </div>

                {canManage && (
                  <form
                    onSubmit={(e) => handleRegisterFalta(e, maximizedColaborador.id)}
                    className="grid grid-cols-1 gap-2.5 rounded-lg border border-slate-200 bg-slate-50 p-3 sm:grid-cols-12 sm:items-end"
                  >
                    <div className="sm:col-span-3">
                      <label className="mb-1 block text-[11px] font-medium text-slate-700">
                        Data da Falta *
                      </label>
                      <input
                        type="date"
                        required
                        value={faltaData}
                        onChange={(e) => setFaltaData(e.target.value)}
                        className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs tabular-nums focus:border-blue-600 focus:outline-none"
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <label className="mb-1 block text-[11px] font-medium text-slate-700">
                        Período
                      </label>
                      <select
                        value={faltaPeriodo}
                        onChange={(e) =>
                          setFaltaPeriodo(e.target.value as 'dia_inteiro' | 'meio_periodo')
                        }
                        className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs focus:border-blue-600 focus:outline-none"
                      >
                        <option value="dia_inteiro">Dia inteiro</option>
                        <option value="meio_periodo">Meio período</option>
                      </select>
                    </div>
                    <div className="sm:col-span-4">
                      <label className="mb-1 block text-[11px] font-medium text-slate-700">
                        Motivo / Observação
                      </label>
                      <input
                        type="text"
                        value={faltaMotivo}
                        onChange={(e) => setFaltaMotivo(e.target.value)}
                        placeholder="Ex: Atestado, ausência não justificada"
                        className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs focus:border-blue-600 focus:outline-none"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <button
                        type="submit"
                        className="w-full rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap"
                      >
                        Marcar Falta
                      </button>
                    </div>
                  </form>
                )}

                {!maximizedColaborador.faltas || maximizedColaborador.faltas.length === 0 ? (
                  <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-slate-200 py-8 px-4 text-center">
                    <CheckCircle2 className="h-7 w-7 text-emerald-600 mb-2" />
                    <p className="text-xs font-semibold text-slate-900">
                      Nenhuma falta registrada
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      Frequência 100% em dia desde {formatDateBR(maximizedColaborador.dataInicio)}.
                    </p>
                  </div>
                ) : (
                  <div className="overflow-x-auto rounded-lg border border-slate-200">
                    <table className="w-full border-collapse text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                          <th className="px-3.5 py-2.5 font-semibold">Data</th>
                          <th className="px-3.5 py-2.5 font-semibold">Período</th>
                          <th className="px-3.5 py-2.5 font-semibold">Motivo</th>
                          {canManage && (
                            <th className="px-3.5 py-2.5 font-semibold text-right">Remover</th>
                          )}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {maximizedColaborador.faltas.map((falta) => (
                          <tr key={falta.id} className="hover:bg-slate-50">
                            <td className="px-3.5 py-2.5 font-mono font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                              {formatDateBR(falta.data)}
                            </td>
                            <td className="px-3.5 py-2.5 whitespace-nowrap text-slate-700">
                              {falta.periodo === 'meio_periodo' ? 'Meio período' : 'Dia inteiro'}
                            </td>
                            <td className="px-3.5 py-2.5 text-slate-700">{falta.motivo}</td>
                            {canManage && (
                              <td className="px-3.5 py-2.5 text-right">
                                <button
                                  type="button"
                                  onClick={() =>
                                    onDeleteFalta(maximizedColaborador.id, falta.id)
                                  }
                                  className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                                  title="Remover registro de falta"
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
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Collaborator Tags Grid */}
      {filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-white py-16 px-6 text-center">
          <Users className="h-10 w-10 text-slate-300 mb-3" />
          <h2 className="text-base font-semibold text-slate-900">
            {colaboradores.length === 0
              ? 'Nenhum funcionário ou prestador cadastrado'
              : 'Nenhum colaborador encontrado com este filtro'}
          </h2>
          <p className="mt-1 max-w-md text-xs text-slate-500">
            Cadastre pedreiros, mestres de obra, eletricistas, diaristas e empreiteiros para acompanhar datas de início, horários de trabalho e faltas.
          </p>
          {canManage && colaboradores.length === 0 && (
            <button
              type="button"
              onClick={openCreateModal}
              className="mt-5 inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800"
            >
              <Plus className="h-3.5 w-3.5" />
              Cadastrar Primeiro Colaborador
            </button>
          )}
        </div>
      ) : (
        <section className="space-y-2.5">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>
              Tags da Equipe ({filtered.length}) — clique em uma tag para maximizar todos os detalhes
            </span>
            {maximizedColaborador && (
              <button
                type="button"
                onClick={() => setMaximizedId(null)}
                className="font-medium text-blue-700 hover:text-blue-800"
              >
                Minimizar detalhes abertos
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map((col) => {
              const isSelected = maximizedId === col.id;
              const faltasCount = col.faltas?.length || 0;
              return (
                <button
                  key={col.id}
                  type="button"
                  onClick={() => {
                    setConfirmDeleteId(null);
                    setMaximizedId((prev) => (prev === col.id ? null : col.id));
                  }}
                  aria-expanded={isSelected}
                  className={`group flex flex-col justify-between rounded-xl border p-4 text-left transition-all ${
                    isSelected
                      ? 'border-blue-700 bg-blue-50/60 ring-1 ring-blue-700'
                      : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex w-full items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="truncate text-sm font-bold text-slate-900">
                        {col.nome}
                      </h3>
                      <p className="truncate text-xs text-slate-600">{col.funcao}</p>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold shrink-0 ${
                        isSelected
                          ? 'bg-blue-700 text-white'
                          : 'border border-slate-200 bg-slate-50 text-slate-600 group-hover:text-slate-900'
                      }`}
                    >
                      {isSelected ? (
                        <>
                          <Minimize2 className="h-3 w-3" />
                          Minimizar
                        </>
                      ) : (
                        <>
                          <Maximize2 className="h-3 w-3" />
                          Maximizar
                        </>
                      )}
                    </span>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 border-t border-slate-100 pt-3 text-[11px] text-slate-600">
                    <span className={`font-semibold ${MODALIDADE_TEXT_CLASS[col.modalidade]}`}>
                      {MODALIDADE_LABELS[col.modalidade]}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                      <Calendar className="h-3 w-3 text-slate-400" />
                      {formatDateBR(col.dataInicio)}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                      <Clock className="h-3 w-3 text-slate-400" />
                      {col.horarioEntrada}–{col.horarioSaida}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span
                      className={`font-mono font-semibold tabular-nums ${
                        faltasCount > 0 ? 'text-red-600' : 'text-emerald-700'
                      }`}
                    >
                      {faltasCount} {faltasCount === 1 ? 'falta' : 'faltas'}
                    </span>
                    {col.status === 'inativo' && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-semibold text-slate-500">Inativo</span>
                      </>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Modal: Cadastrar / Editar Colaborador */}
      {formOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
        >
          <div className="my-auto w-full max-w-2xl rounded-xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <h3 className="text-base font-semibold text-slate-900">
                {editingId
                  ? 'Editar Funcionário / Prestador'
                  : 'Cadastrar Funcionário / Prestador de Serviço'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setFormOpen(false);
                  resetForm();
                }}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form
              onSubmit={handleSaveColaborador}
              className="max-h-[80vh] overflow-y-auto space-y-4 p-6"
            >
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Nome Completo *
                  </label>
                  <input
                    type="text"
                    required
                    value={nome}
                    onChange={(e) => setNome(e.target.value)}
                    placeholder="Ex: João Carlos da Silva"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Função / Especialidade *
                  </label>
                  <input
                    type="text"
                    required
                    list="funcao-sugestoes"
                    value={funcao}
                    onChange={(e) => setFuncao(e.target.value)}
                    placeholder="Ex: Pedreiro, Eletricista, Empreiteiro"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  />
                  <datalist id="funcao-sugestoes">
                    {FUNCAO_SUGESTOES.map((f) => (
                      <option key={f} value={f} />
                    ))}
                  </datalist>
                </div>
              </div>

              {/* Contract Modality Selector */}
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700">
                  Regime / Modalidade de Trabalho *
                </label>
                <div className="grid grid-cols-1 min-[340px]:grid-cols-3 gap-2">
                  {(['contratado', 'diarista', 'empreita'] as ColaboradorModalidade[]).map(
                    (mod) => (
                      <button
                        key={mod}
                        type="button"
                        onClick={() => setModalidade(mod)}
                        className={`rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                          modalidade === mod
                            ? 'border-blue-700 bg-blue-700 text-white'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        {MODALIDADE_LABELS[mod]}
                      </button>
                    )
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Data de Início *
                  </label>
                  <input
                    type="date"
                    required
                    value={dataInicio}
                    onChange={(e) => setDataInicio(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    {MODALIDADE_VALOR_LABEL[modalidade]}
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={valorReferencia}
                    onChange={(e) => setValorReferencia(e.target.value)}
                    placeholder="0,00"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Situação
                  </label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as ColaboradorStatus)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  >
                    <option value="ativo">Ativo na obra</option>
                    <option value="inativo">Inativo</option>
                  </select>
                </div>
              </div>

              {/* Work Schedule */}
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-3">
                <span className="block text-xs font-semibold text-slate-800">
                  Horários e Dias de Trabalho
                </span>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-slate-700">
                      Horário de Entrada
                    </label>
                    <input
                      type="time"
                      value={horarioEntrada}
                      onChange={(e) => setHorarioEntrada(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm tabular-nums focus:border-blue-600 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-slate-700">
                      Horário de Saída
                    </label>
                    <input
                      type="time"
                      value={horarioSaida}
                      onChange={(e) => setHorarioSaida(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm tabular-nums focus:border-blue-600 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-slate-700">
                      Intervalo / Almoço
                    </label>
                    <input
                      type="text"
                      value={horarioIntervalo}
                      onChange={(e) => setHorarioIntervalo(e.target.value)}
                      placeholder="12:00 às 13:00"
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <span className="mb-1.5 block text-[11px] font-medium text-slate-700">
                    Dias da Semana
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {DIAS_SEMANA.map((dia) => {
                      const activeDay = diasTrabalho.includes(dia);
                      return (
                        <button
                          key={dia}
                          type="button"
                          onClick={() => toggleDia(dia)}
                          className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                            activeDay
                              ? 'bg-blue-700 text-white'
                              : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                          }`}
                        >
                          {dia}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Etapa Vinculada
                  </label>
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
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Telefone / WhatsApp
                  </label>
                  <div className="relative">
                    <Phone className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={telefone}
                      onChange={(e) => setTelefone(e.target.value)}
                      placeholder="(11) 99999-9999"
                      className="w-full rounded-lg border border-slate-200 pl-8 pr-3 py-2 text-sm tabular-nums focus:border-blue-600 focus:outline-none"
                    />
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    CPF / CNPJ
                  </label>
                  <input
                    type="text"
                    value={documento}
                    onChange={(e) => setDocumento(e.target.value)}
                    placeholder="000.000.000-00"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums focus:border-blue-600 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Observações / Acordos
                </label>
                <textarea
                  rows={2}
                  value={observacoes}
                  onChange={(e) => setObservacoes(e.target.value)}
                  placeholder="Detalhes do combinado, EPIs entregues, dados bancários ou observações gerais"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={() => {
                    setFormOpen(false);
                    resetForm();
                  }}
                  className="rounded-lg px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800"
                >
                  {editingId ? 'Salvar Alterações' : 'Cadastrar Colaborador'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
