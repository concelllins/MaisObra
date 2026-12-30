import React, { useMemo, useRef, useState } from 'react';
import {
  Calendar,
  CalendarX2,
  Camera,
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
  TrendingDown,
  TrendingUp,
  User,
  UserCheck,
  UserX,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import {
  ColaboradorFalta,
  ColaboradorItem,
  ColaboradorLancamentoTipo,
  ColaboradorModalidade,
  ColaboradorPagamento,
  ColaboradorPeriodicidade,
  ColaboradorStatus,
  ObraProject,
} from '../types';
import { downloadCSV, formatCurrency, formatDateBR, todayISO } from '../utils/format';
import { NavSignal } from '../utils/navTopics';
import { useDrivePhotoUpload } from '../hooks/useDrivePhotoUpload';
import { DriveImage } from './DriveImage';
import { DriveAuthPromptModal } from './DrivePhotoDialogs';

interface ColaboradoresViewProps {
  project: ObraProject;
  canManage: boolean;
  isGestor: boolean;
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
  onAddPagamento: (
    colaboradorId: string,
    pagamento: Omit<ColaboradorPagamento, 'id' | 'criadoEm'>
  ) => ColaboradorPagamento;
  onDeletePagamento: (colaboradorId: string, pagamentoId: string) => void;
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

const PERIODICIDADE_LABELS: Record<ColaboradorPeriodicidade, string> = {
  mensal: 'Mensal',
  quinzenal: 'Quinzenal',
  semanal: 'Semanal',
  por_etapa: 'Por Etapa',
};

const PERIODICIDADE_TIME_ORDER: Array<Exclude<ColaboradorPeriodicidade, 'por_etapa'>> = [
  'mensal',
  'quinzenal',
  'semanal',
];

const PERIODICIDADE_ORDER: ColaboradorPeriodicidade[] = [
  'mensal',
  'quinzenal',
  'semanal',
  'por_etapa',
];

function toISODate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getPeriodRange(
  period: ColaboradorPeriodicidade,
  refDateISO: string = todayISO()
): { startISO: string; endISO: string; label: string } {
  const base = new Date(`${refDateISO.slice(0, 10)}T00:00:00`);
  const validBase = Number.isNaN(base.getTime()) ? new Date() : base;
  const year = validBase.getFullYear();
  const month = validBase.getMonth();
  const lastDayOfMonth = new Date(year, month + 1, 0).getDate();

  if (period === 'mensal') {
    const startISO = `${year}-${String(month + 1).padStart(2, '0')}-01`;
    const endISO = `${year}-${String(month + 1).padStart(2, '0')}-${String(lastDayOfMonth).padStart(2, '0')}`;
    return {
      startISO,
      endISO,
      label: `${formatDateBR(startISO)} a ${formatDateBR(endISO)}`,
    };
  }

  if (period === 'quinzenal') {
    const day = validBase.getDate();
    const startDay = day <= 15 ? 1 : 16;
    const endDay = day <= 15 ? 15 : lastDayOfMonth;
    const startISO = `${year}-${String(month + 1).padStart(2, '0')}-${String(startDay).padStart(2, '0')}`;
    const endISO = `${year}-${String(month + 1).padStart(2, '0')}-${String(endDay).padStart(2, '0')}`;
    return {
      startISO,
      endISO,
      label: `${day <= 15 ? '1ª quinzena' : '2ª quinzena'} · ${formatDateBR(startISO)} a ${formatDateBR(endISO)}`,
    };
  }

  // semanal: segunda a domingo
  const dow = validBase.getDay(); // 0=dom, 1=seg...
  const diffToMonday = dow === 0 ? -6 : 1 - dow;
  const monday = new Date(validBase);
  monday.setDate(validBase.getDate() + diffToMonday);
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);
  const startISO = toISODate(monday);
  const endISO = toISODate(sunday);
  return {
    startISO,
    endISO,
    label: `Semana atual · ${formatDateBR(startISO)} a ${formatDateBR(endISO)}`,
  };
}

function isDateInPeriod(dateISO: string, startISO: string, endISO: string): boolean {
  const clean = (dateISO || '').slice(0, 10);
  if (!clean) return false;
  return clean >= startISO && clean <= endISO;
}

function convertRefToPeriod(col: ColaboradorItem, target: ColaboradorPeriodicidade): number {
  if (col.status !== 'ativo') return 0;
  const val = Number(col.valorReferencia) || 0;
  if (val <= 0) return 0;

  let monthlyBase = 0;
  if (col.periodicidadePagamento === 'mensal') {
    monthlyBase = val;
  } else if (col.periodicidadePagamento === 'quinzenal') {
    monthlyBase = val * 2;
  } else if (col.periodicidadePagamento === 'semanal') {
    monthlyBase = val * 4;
  } else if (col.periodicidadePagamento === 'por_etapa') {
    // Pagamento por etapa não entra na estimativa periódica fixa
    return 0;
  } else if (col.modalidade === 'contratado') {
    monthlyBase = val;
  } else if (col.modalidade === 'diarista') {
    const daysPerWeek = Math.max(1, col.diasTrabalho?.length || 5);
    monthlyBase = val * daysPerWeek * 4;
  } else {
    // Empreita sem periodicidade definida não entra na estimativa periódica fixa
    return 0;
  }

  if (target === 'mensal') return monthlyBase;
  if (target === 'quinzenal') return monthlyBase / 2;
  return monthlyBase / 4;
}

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
  isGestor,
  navSignal,
  onTopicSync,
  onAddColaborador,
  onUpdateColaborador,
  onDeleteColaborador,
  onAddFalta,
  onDeleteFalta,
  onAddPagamento,
  onDeletePagamento,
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
  const [periodicidadePagamento, setPeriodicidadePagamento] =
    useState<ColaboradorPeriodicidade>('mensal');
  const [status, setStatus] = useState<ColaboradorStatus>('ativo');
  const [observacoes, setObservacoes] = useState('');
  const [fotoUrl, setFotoUrl] = useState('');
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const driveUpload = useDrivePhotoUpload(project);

  // Inline falta form state
  const [faltaData, setFaltaData] = useState(todayISO());
  const [faltaPeriodo, setFaltaPeriodo] = useState<'dia_inteiro' | 'meio_periodo'>('dia_inteiro');
  const [faltaMotivo, setFaltaMotivo] = useState('');

  // Payment view & form state (Gestor only)
  const [teamCostPeriod, setTeamCostPeriod] = useState<
    Exclude<ColaboradorPeriodicidade, 'por_etapa'>
  >('mensal');
  const [empCostPeriod, setEmpCostPeriod] = useState<
    Exclude<ColaboradorPeriodicidade, 'por_etapa'>
  >('mensal');
  const [pagTipo, setPagTipo] = useState<ColaboradorLancamentoTipo>('pagamento');
  const [pagData, setPagData] = useState(todayISO());
  const [pagValor, setPagValor] = useState('');
  const [pagPeriodicidade, setPagPeriodicidade] = useState<ColaboradorPeriodicidade>('mensal');
  const [pagReferencia, setPagReferencia] = useState('');
  const [pagObservacao, setPagObservacao] = useState('');
  const [pagHistoryFilter, setPagHistoryFilter] = useState<'todos' | ColaboradorLancamentoTipo>(
    'todos'
  );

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

  // Sync employee payment period view & form defaults when selecting another collaborator
  React.useEffect(() => {
    if (!maximizedColaborador) return;
    const defPeriod = maximizedColaborador.periodicidadePagamento || 'mensal';
    setEmpCostPeriod(defPeriod === 'por_etapa' ? 'mensal' : defPeriod);
    setPagPeriodicidade(defPeriod);
    setPagTipo('pagamento');
    setPagHistoryFilter('todos');
    setPagValor('');
    setPagReferencia('');
    setPagObservacao('');
    setPagData(todayISO());
  }, [maximizedColaborador?.id]);

  // Team-wide financial metrics ("Toda a Equipe")
  const teamFinancialSummary = useMemo(() => {
    const range = getPeriodRange(teamCostPeriod);
    let baseInPeriod = 0;
    let bonusInPeriod = 0;
    let descontoInPeriod = 0;
    let paidInPeriod = 0;
    let paidAllTime = 0;
    let estimatedInPeriod = 0;
    let employeesWithPaymentInPeriod = 0;
    let paymentEntriesInPeriod = 0;

    colaboradores.forEach((col) => {
      let hasInPeriod = false;
      (col.pagamentos || []).forEach((pg) => {
        const val = Number(pg.valor) || 0;
        const tipo: ColaboradorLancamentoTipo = pg.tipo || 'pagamento';
        const signed = tipo === 'desconto' ? -val : val;
        paidAllTime += signed;
        if (isDateInPeriod(pg.data, range.startISO, range.endISO)) {
          paidInPeriod += signed;
          if (tipo === 'bonus') bonusInPeriod += val;
          else if (tipo === 'desconto') descontoInPeriod += val;
          else baseInPeriod += val;
          paymentEntriesInPeriod += 1;
          hasInPeriod = true;
        }
      });
      if (hasInPeriod) employeesWithPaymentInPeriod += 1;
      estimatedInPeriod += convertRefToPeriod(col, teamCostPeriod);
    });

    const financeiro = project.financeiro || [];
    let clientReceivedInPeriod = 0;
    let clientReceivedLancadoTotal = 0;
    let clientEntriesInPeriod = 0;

    financeiro.forEach((f) => {
      if (f.tipo === 'aporte' && f.status === 'pago') {
        const val = Number(f.valor) || 0;
        clientReceivedLancadoTotal += val;
        if (isDateInPeriod(f.data, range.startISO, range.endISO)) {
          clientReceivedInPeriod += val;
          clientEntriesInPeriod += 1;
        }
      }
    });

    const hasManualAportes =
      typeof project.aportesRecebidosManual === 'number' &&
      Number.isFinite(project.aportesRecebidosManual);
    const clientReceivedAllTime = hasManualAportes
      ? Math.max(0, project.aportesRecebidosManual as number)
      : clientReceivedLancadoTotal;

    const diffInPeriod = clientReceivedInPeriod - paidInPeriod;
    const pctInPeriod =
      clientReceivedInPeriod > 0 ? (paidInPeriod / clientReceivedInPeriod) * 100 : null;
    const diffAllTime = clientReceivedAllTime - paidAllTime;
    const pctAllTime =
      clientReceivedAllTime > 0 ? (paidAllTime / clientReceivedAllTime) * 100 : null;

    return {
      range,
      baseInPeriod,
      bonusInPeriod,
      descontoInPeriod,
      paidInPeriod,
      paidAllTime,
      estimatedInPeriod,
      employeesWithPaymentInPeriod,
      paymentEntriesInPeriod,
      clientReceivedInPeriod,
      clientReceivedAllTime,
      clientEntriesInPeriod,
      diffInPeriod,
      pctInPeriod,
      diffAllTime,
      pctAllTime,
    };
  }, [colaboradores, project.financeiro, project.aportesRecebidosManual, teamCostPeriod]);

  // Selected collaborator cumulative payroll metrics (Folha de Pagamento)
  const selectedColabFinancial = useMemo(() => {
    if (!maximizedColaborador) return null;
    const range = getPeriodRange(empCostPeriod);
    const pagamentos = maximizedColaborador.pagamentos || [];
    let baseInPeriod = 0;
    let bonusInPeriod = 0;
    let descontoInPeriod = 0;
    let entriesInPeriod = 0;
    let baseAllTime = 0;
    let bonusAllTime = 0;
    let descontoAllTime = 0;
    let countPagamentos = 0;
    let countBonus = 0;
    let countDescontos = 0;

    pagamentos.forEach((pg) => {
      const val = Number(pg.valor) || 0;
      const tipo: ColaboradorLancamentoTipo = pg.tipo || 'pagamento';
      if (tipo === 'bonus') {
        bonusAllTime += val;
        countBonus += 1;
      } else if (tipo === 'desconto') {
        descontoAllTime += val;
        countDescontos += 1;
      } else {
        baseAllTime += val;
        countPagamentos += 1;
      }

      if (isDateInPeriod(pg.data, range.startISO, range.endISO)) {
        if (tipo === 'bonus') bonusInPeriod += val;
        else if (tipo === 'desconto') descontoInPeriod += val;
        else baseInPeriod += val;
        entriesInPeriod += 1;
      }
    });

    const netInPeriod = baseInPeriod + bonusInPeriod - descontoInPeriod;
    const netAllTime = baseAllTime + bonusAllTime - descontoAllTime;

    return {
      range,
      pagamentos,
      baseInPeriod,
      bonusInPeriod,
      descontoInPeriod,
      netInPeriod,
      entriesInPeriod,
      baseAllTime,
      bonusAllTime,
      descontoAllTime,
      netAllTime,
      countPagamentos,
      countBonus,
      countDescontos,
      entriesAllTime: pagamentos.length,
    };
  }, [maximizedColaborador, empCostPeriod]);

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
    setPeriodicidadePagamento('mensal');
    setStatus('ativo');
    setObservacoes('');
    setFotoUrl('');
    driveUpload.clearUploadError();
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
    setPeriodicidadePagamento(col.periodicidadePagamento || 'mensal');
    setStatus(col.status || 'ativo');
    setObservacoes(col.observacoes || '');
    setFotoUrl(col.fotoUrl || '');
    driveUpload.clearUploadError();
    setFormOpen(true);
  };

  const handlePhotoPick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    driveUpload.clearUploadError();
    void driveUpload.uploadFiles([file], (results) => {
      const first = results[0];
      if (first) {
        setFotoUrl(first.refUrl);
      }
    });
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
      periodicidadePagamento,
      observacoes: observacoes.trim() || undefined,
      fotoUrl: fotoUrl || undefined,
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

  const handleRegisterPagamento = (e: React.FormEvent, colaboradorId: string) => {
    e.preventDefault();
    if (!isGestor || !pagData) return;
    const parsedValor = Number(pagValor.replace(',', '.'));
    if (!Number.isFinite(parsedValor) || parsedValor <= 0) return;
    if ((pagTipo === 'bonus' || pagTipo === 'desconto') && !pagObservacao.trim()) return;

    onAddPagamento(colaboradorId, {
      data: pagData,
      tipo: pagTipo,
      valor: parsedValor,
      periodicidade: pagPeriodicidade,
      referencia: pagReferencia.trim() || undefined,
      observacao: pagObservacao.trim() || undefined,
    });
    setPagValor('');
    setPagReferencia('');
    setPagObservacao('');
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
        'Periodicidade',
        'Valor Ref. (R$)',
        'Base Paga (R$)',
        'Bônus / Adicionais (R$)',
        'Descontos (R$)',
        'Líquido Pago Acum. (R$)',
        'Total Faltas',
      ],
      filtered.map((c) => {
        let base = 0;
        let bonus = 0;
        let desconto = 0;
        (c.pagamentos || []).forEach((p) => {
          const val = Number(p.valor) || 0;
          const tipo = p.tipo || 'pagamento';
          if (tipo === 'bonus') bonus += val;
          else if (tipo === 'desconto') desconto += val;
          else base += val;
        });
        const liquido = base + bonus - desconto;
        return [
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
          c.periodicidadePagamento ? PERIODICIDADE_LABELS[c.periodicidadePagamento] : '',
          c.valorReferencia ? c.valorReferencia.toFixed(2).replace('.', ',') : '',
          base > 0 ? base.toFixed(2).replace('.', ',') : '',
          bonus > 0 ? bonus.toFixed(2).replace('.', ',') : '',
          desconto > 0 ? desconto.toFixed(2).replace('.', ',') : '',
          liquido !== 0 ? liquido.toFixed(2).replace('.', ',') : '',
          c.faltas?.length || 0,
        ];
      })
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

      {/* Team-wide Cost & Client Receipt Comparison ("Toda a Equipe" — Gestor only) */}
      {isGestor && (
        <section className="space-y-3" aria-label="Panorama financeiro de toda a equipe">
          {/* Header & Period Switcher */}
          <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-slate-900 px-5 py-3.5 text-white sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2.5 min-w-0">
              <Wallet className="h-4 w-4 text-emerald-400 shrink-0" />
              <div className="min-w-0">
                <h2 className="text-xs font-bold uppercase tracking-wide text-white">
                  Toda a Equipe · Custo & Comparativo com Cliente
                </h2>
                <p className="text-[11px] text-slate-300 truncate">
                  {teamFinancialSummary.range.label}
                </p>
              </div>
            </div>

            <div className="inline-flex rounded-lg bg-slate-800 p-1 text-xs font-semibold shrink-0 self-start sm:self-auto">
              {PERIODICIDADE_TIME_ORDER.map((per) => (
                <button
                  key={per}
                  type="button"
                  onClick={() => setTeamCostPeriod(per)}
                  className={`rounded-md px-3 py-1.5 transition-colors ${
                    teamCostPeriod === per
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {PERIODICIDADE_LABELS[per]}
                </button>
              ))}
            </div>
          </div>

          {/* Parameter 1: Total Cost of All Employees (Monthly / Biweekly / Weekly) */}
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div>
                <span className="text-xs font-medium text-slate-500">
                  Custo Total de Toda a Equipe ({PERIODICIDADE_LABELS[teamCostPeriod]})
                </span>
                <p className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                  {formatCurrency(teamFinancialSummary.paidInPeriod)}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {teamFinancialSummary.paymentEntriesInPeriod}{' '}
                  {teamFinancialSummary.paymentEntriesInPeriod === 1 ? 'lançamento' : 'lançamentos'} ·{' '}
                  {teamFinancialSummary.employeesWithPaymentInPeriod} de {metrics.total}{' '}
                  colaborador(es) no período
                </p>
                {(teamFinancialSummary.bonusInPeriod > 0 ||
                  teamFinancialSummary.descontoInPeriod > 0) && (
                  <p className="mt-1 flex flex-wrap items-center gap-x-2 text-[11px] font-mono tabular-nums">
                    <span className="text-slate-600">
                      Base: {formatCurrency(teamFinancialSummary.baseInPeriod)}
                    </span>
                    {teamFinancialSummary.bonusInPeriod > 0 && (
                      <span className="font-semibold text-emerald-700">
                        + {formatCurrency(teamFinancialSummary.bonusInPeriod)} bônus
                      </span>
                    )}
                    {teamFinancialSummary.descontoInPeriod > 0 && (
                      <span className="font-semibold text-rose-700">
                        − {formatCurrency(teamFinancialSummary.descontoInPeriod)} desc.
                      </span>
                    )}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:w-[440px]">
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <span className="block text-[11px] text-slate-500">
                    Previsto ({PERIODICIDADE_LABELS[teamCostPeriod]}) · Valores Base
                  </span>
                  <span className="mt-1 block font-mono text-sm font-bold text-blue-700 tabular-nums">
                    {formatCurrency(teamFinancialSummary.estimatedInPeriod)}
                  </span>
                  <span className="mt-0.5 block text-[10px] text-slate-500">
                    Soma proporcional dos ativos
                  </span>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <span className="block text-[11px] text-slate-500">
                    Total Pago Acumulado (Geral)
                  </span>
                  <span className="mt-1 block font-mono text-sm font-bold text-slate-900 tabular-nums">
                    {formatCurrency(teamFinancialSummary.paidAllTime)}
                  </span>
                  <span className="mt-0.5 block text-[10px] text-slate-500">
                    Histórico completo da obra
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Parameter 2 (Below Parameter 1): Comparison — Client Received vs Staff Cost */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
            <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2">
                {teamFinancialSummary.diffInPeriod >= 0 ? (
                  <TrendingUp className="h-4 w-4 text-emerald-600 shrink-0" />
                ) : (
                  <TrendingDown className="h-4 w-4 text-rose-600 shrink-0" />
                )}
                <h3 className="text-sm font-bold text-slate-900">
                  Comparativo: Recebido do Cliente × Custo de Funcionários (
                  {PERIODICIDADE_LABELS[teamCostPeriod]})
                </h3>
              </div>
              <span className="text-[11px] text-slate-500">
                Base: aportes pagos na aba Financeiro
              </span>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-lg border border-emerald-200 bg-emerald-50/60 p-3.5">
                <span className="block text-[11px] font-medium text-emerald-800">
                  Recebido do Cliente ({PERIODICIDADE_LABELS[teamCostPeriod]})
                </span>
                <p className="mt-1 font-mono text-lg font-bold text-emerald-900 tabular-nums">
                  {formatCurrency(teamFinancialSummary.clientReceivedInPeriod)}
                </p>
                <span className="mt-0.5 block text-[11px] text-emerald-700">
                  {teamFinancialSummary.clientEntriesInPeriod}{' '}
                  {teamFinancialSummary.clientEntriesInPeriod === 1 ? 'aporte pago' : 'aportes pagos'} no período
                </span>
              </div>

              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
                <span className="block text-[11px] font-medium text-slate-600">
                  Custo de Funcionários ({PERIODICIDADE_LABELS[teamCostPeriod]})
                </span>
                <p className="mt-1 font-mono text-lg font-bold text-slate-900 tabular-nums">
                  {formatCurrency(teamFinancialSummary.paidInPeriod)}
                </p>
                <span className="mt-0.5 block text-[11px] text-slate-500">
                  {teamFinancialSummary.pctInPeriod !== null
                    ? `${teamFinancialSummary.pctInPeriod.toFixed(1).replace('.', ',')}% do recebido no período`
                    : 'Sem recebimento no período'}
                </span>
              </div>

              <div
                className={`rounded-lg border p-3.5 ${
                  teamFinancialSummary.diffInPeriod >= 0
                    ? 'border-blue-200 bg-blue-50/60'
                    : 'border-rose-200 bg-rose-50/60'
                }`}
              >
                <span
                  className={`block text-[11px] font-medium ${
                    teamFinancialSummary.diffInPeriod >= 0 ? 'text-blue-800' : 'text-rose-800'
                  }`}
                >
                  Saldo Após Equipe ({PERIODICIDADE_LABELS[teamCostPeriod]})
                </span>
                <p
                  className={`mt-1 font-mono text-lg font-bold tabular-nums ${
                    teamFinancialSummary.diffInPeriod >= 0 ? 'text-blue-900' : 'text-rose-700'
                  }`}
                >
                  {formatCurrency(teamFinancialSummary.diffInPeriod)}
                </p>
                <span
                  className={`mt-0.5 block text-[11px] ${
                    teamFinancialSummary.diffInPeriod >= 0 ? 'text-blue-700' : 'text-rose-700'
                  }`}
                >
                  {teamFinancialSummary.diffInPeriod >= 0
                    ? 'Superávit sobre folha no período'
                    : 'Custo acima do recebido no período'}
                </span>
              </div>
            </div>

            {teamFinancialSummary.pctInPeriod !== null && (
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px] text-slate-600">
                  <span>Comprometimento do valor recebido com funcionários</span>
                  <span className="font-mono font-bold text-slate-900 tabular-nums">
                    {teamFinancialSummary.pctInPeriod.toFixed(1).replace('.', ',')}%
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className={`h-full rounded-full transition-all ${
                      teamFinancialSummary.pctInPeriod > 100
                        ? 'bg-rose-600'
                        : teamFinancialSummary.pctInPeriod > 70
                          ? 'bg-amber-500'
                          : 'bg-emerald-600'
                    }`}
                    style={{
                      width: `${Math.min(100, Math.max(0, teamFinancialSummary.pctInPeriod))}%`,
                    }}
                  />
                </div>
              </div>
            )}

            {/* Cumulative Overall Comparison Strip */}
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 rounded-lg border border-dashed border-slate-200 bg-slate-50/80 px-3.5 py-2.5 text-[11px] text-slate-600">
              <span className="font-semibold text-slate-800">Acumulado Geral da Obra:</span>
              <span className="font-mono tabular-nums">
                Recebido:{' '}
                <strong className="text-emerald-700">
                  {formatCurrency(teamFinancialSummary.clientReceivedAllTime)}
                </strong>
              </span>
              <span className="font-mono tabular-nums">
                Equipe paga:{' '}
                <strong className="text-slate-900">
                  {formatCurrency(teamFinancialSummary.paidAllTime)}
                </strong>
              </span>
              <span className="font-mono tabular-nums">
                Saldo:{' '}
                <strong
                  className={
                    teamFinancialSummary.diffAllTime >= 0 ? 'text-blue-700' : 'text-rose-700'
                  }
                >
                  {formatCurrency(teamFinancialSummary.diffAllTime)}
                </strong>
                {teamFinancialSummary.pctAllTime !== null &&
                  ` (${teamFinancialSummary.pctAllTime.toFixed(1).replace('.', ',')}% comprometido)`}
              </span>
            </div>
          </div>
        </section>
      )}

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
            <div className="flex items-center gap-3.5 min-w-0">
              {maximizedColaborador.fotoUrl ? (
                <DriveImage
                  src={maximizedColaborador.fotoUrl}
                  alt={`Foto de ${maximizedColaborador.nome}`}
                  className="h-14 w-14 shrink-0 rounded-xl border border-slate-200 bg-slate-100 object-cover"
                />
              ) : (
                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-200/70 text-slate-500">
                  <User className="h-6 w-6" />
                </div>
              )}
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

            {/* Right: Payments & Cost Overview (Gestor only) + Absence Days Tracking */}
            <div className="space-y-4 lg:col-span-7">
              {isGestor && selectedColabFinancial && (() => {
                const filteredHistory =
                  pagHistoryFilter === 'todos'
                    ? selectedColabFinancial.pagamentos
                    : selectedColabFinancial.pagamentos.filter(
                        (pg) => (pg.tipo || 'pagamento') === pagHistoryFilter
                      );
                return (
                  <div className="rounded-xl border border-emerald-200 bg-white p-4 space-y-4">
                    <div className="flex flex-col gap-2.5 border-b border-slate-100 pb-3 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <h3 className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                          <Wallet className="h-4 w-4 text-emerald-700" />
                          Folha de Pagamento · Bônus & Descontos
                        </h3>
                        <p className="text-xs text-slate-500">
                          Histórico completo de pagamentos, adicionais/bônus e descontos com motivo
                        </p>
                      </div>

                      <div className="inline-flex flex-wrap rounded-lg bg-slate-100 p-1 text-[11px] font-semibold shrink-0 self-start sm:self-auto">
                        {PERIODICIDADE_ORDER.map((per) => {
                          const activePer =
                            (maximizedColaborador.periodicidadePagamento || 'mensal') === per;
                          return (
                            <button
                              key={per}
                              type="button"
                              onClick={() => {
                                onUpdateColaborador(maximizedColaborador.id, {
                                  periodicidadePagamento: per,
                                });
                                if (per !== 'por_etapa') {
                                  setEmpCostPeriod(per);
                                }
                                setPagPeriodicidade(per);
                              }}
                              className={`rounded-md px-2.5 py-1 transition-colors whitespace-nowrap ${
                                activePer
                                  ? 'bg-slate-900 text-white'
                                  : 'text-slate-600 hover:text-slate-900'
                              }`}
                            >
                              {PERIODICIDADE_LABELS[per]}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Cumulative Payroll KPI Mini-Cards */}
                    <div className="space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                        <span>Resumo da folha ({selectedColabFinancial.range.label})</span>
                        <div className="inline-flex items-center gap-1">
                          {PERIODICIDADE_TIME_ORDER.map((per) => (
                            <button
                              key={per}
                              type="button"
                              onClick={() => setEmpCostPeriod(per)}
                              className={`rounded px-2 py-0.5 text-[10.5px] font-semibold transition-colors ${
                                empCostPeriod === per
                                  ? 'bg-emerald-700 text-white'
                                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                              }`}
                            >
                              {PERIODICIDADE_LABELS[per]}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                        <div className="rounded-lg border border-blue-200 bg-blue-50/50 p-2.5">
                          <span className="block text-[10.5px] text-blue-800">Base Paga</span>
                          <span className="mt-0.5 block font-mono text-sm font-bold text-blue-900 tabular-nums">
                            {formatCurrency(selectedColabFinancial.baseInPeriod)}
                          </span>
                        </div>
                        <div className="rounded-lg border border-emerald-200 bg-emerald-50/60 p-2.5">
                          <span className="block text-[10.5px] text-emerald-800">
                            + Bônus / Adic.
                          </span>
                          <span className="mt-0.5 block font-mono text-sm font-bold text-emerald-700 tabular-nums">
                            {formatCurrency(selectedColabFinancial.bonusInPeriod)}
                          </span>
                        </div>
                        <div className="rounded-lg border border-rose-200 bg-rose-50/60 p-2.5">
                          <span className="block text-[10.5px] text-rose-800">− Descontos</span>
                          <span className="mt-0.5 block font-mono text-sm font-bold text-rose-700 tabular-nums">
                            {formatCurrency(selectedColabFinancial.descontoInPeriod)}
                          </span>
                        </div>
                        <div className="rounded-lg border border-slate-900 bg-slate-900 p-2.5 text-white">
                          <span className="block text-[10.5px] text-slate-300">
                            Líquido ({PERIODICIDADE_LABELS[empCostPeriod]})
                          </span>
                          <span className="mt-0.5 block font-mono text-sm font-bold text-emerald-400 tabular-nums">
                            {formatCurrency(selectedColabFinancial.netInPeriod)}
                          </span>
                        </div>
                      </div>

                      {/* All-time Cumulative Strip */}
                      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-lg border border-dashed border-slate-200 bg-slate-50/80 px-3 py-2 text-[11px] text-slate-600">
                        <span className="font-semibold text-slate-800">Acumulado Geral:</span>
                        <span className="font-mono tabular-nums">
                          Base: <strong>{formatCurrency(selectedColabFinancial.baseAllTime)}</strong>
                        </span>
                        <span className="font-mono tabular-nums text-emerald-700">
                          + Bônus: <strong>{formatCurrency(selectedColabFinancial.bonusAllTime)}</strong>
                        </span>
                        <span className="font-mono tabular-nums text-rose-700">
                          − Desc.: <strong>{formatCurrency(selectedColabFinancial.descontoAllTime)}</strong>
                        </span>
                        <span className="font-mono tabular-nums text-slate-900">
                          Líquido:{' '}
                          <strong>{formatCurrency(selectedColabFinancial.netAllTime)}</strong>
                        </span>
                        {maximizedColaborador.valorReferencia && (
                          <span className="font-mono tabular-nums text-blue-700">
                            (Ref.: {formatCurrency(maximizedColaborador.valorReferencia)}/
                            {PERIODICIDADE_LABELS[
                              maximizedColaborador.periodicidadePagamento || 'mensal'
                            ].toLowerCase()}
                            )
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Unified Payroll Entry Form */}
                    <form
                      onSubmit={(e) => handleRegisterPagamento(e, maximizedColaborador.id)}
                      className={`space-y-2.5 rounded-lg border p-3 ${
                        pagTipo === 'bonus'
                          ? 'border-emerald-200 bg-emerald-50/40'
                          : pagTipo === 'desconto'
                            ? 'border-rose-200 bg-rose-50/40'
                            : 'border-slate-200 bg-slate-50/70'
                      }`}
                    >
                      <div className="grid grid-cols-3 gap-1.5 rounded-lg bg-slate-900 p-1 text-[11px] font-semibold">
                        <button
                          type="button"
                          onClick={() => setPagTipo('pagamento')}
                          className={`rounded-md px-2 py-1.5 transition-colors ${
                            pagTipo === 'pagamento'
                              ? 'bg-blue-600 text-white'
                              : 'text-slate-300 hover:text-white'
                          }`}
                        >
                          Pagamento
                        </button>
                        <button
                          type="button"
                          onClick={() => setPagTipo('bonus')}
                          className={`rounded-md px-2 py-1.5 transition-colors ${
                            pagTipo === 'bonus'
                              ? 'bg-emerald-600 text-white'
                              : 'text-slate-300 hover:text-white'
                          }`}
                        >
                          + Bônus / Adic.
                        </button>
                        <button
                          type="button"
                          onClick={() => setPagTipo('desconto')}
                          className={`rounded-md px-2 py-1.5 transition-colors ${
                            pagTipo === 'desconto'
                              ? 'bg-rose-600 text-white'
                              : 'text-slate-300 hover:text-white'
                          }`}
                        >
                          − Desconto
                        </button>
                      </div>

                      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12 sm:items-end">
                        <div className="sm:col-span-3">
                          <label className="mb-1 block text-[11px] font-medium text-slate-700">
                            Data *
                          </label>
                          <input
                            type="date"
                            required
                            value={pagData}
                            onChange={(e) => setPagData(e.target.value)}
                            className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs tabular-nums focus:border-blue-600 focus:outline-none"
                          />
                        </div>
                        <div className="sm:col-span-3">
                          <label className="mb-1 block text-[11px] font-medium text-slate-700">
                            Periodicidade
                          </label>
                          <select
                            value={pagPeriodicidade}
                            onChange={(e) =>
                              setPagPeriodicidade(e.target.value as ColaboradorPeriodicidade)
                            }
                            className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs focus:border-blue-600 focus:outline-none"
                          >
                            <option value="mensal">Mensal</option>
                            <option value="quinzenal">Quinzenal</option>
                            <option value="semanal">Semanal</option>
                            <option value="por_etapa">Por Etapa</option>
                          </select>
                        </div>
                        <div className="sm:col-span-3">
                          <div className="mb-1 flex items-center justify-between gap-1">
                            <label className="block text-[11px] font-medium text-slate-700">
                              Valor (R$) *
                            </label>
                            {pagTipo === 'pagamento' &&
                              maximizedColaborador.valorReferencia &&
                              maximizedColaborador.valorReferencia > 0 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPagValor(String(maximizedColaborador.valorReferencia))
                                  }
                                  className="text-[10px] font-semibold text-blue-700 hover:underline"
                                >
                                  Usar base
                                </button>
                              )}
                          </div>
                          <input
                            type="number"
                            step="0.01"
                            min="0.01"
                            required
                            value={pagValor}
                            onChange={(e) => setPagValor(e.target.value)}
                            placeholder="0,00"
                            className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs tabular-nums focus:border-blue-600 focus:outline-none"
                          />
                        </div>
                        <div className="sm:col-span-3">
                          <button
                            type="submit"
                            className={`w-full rounded-lg px-3 py-1.5 text-xs font-semibold text-white whitespace-nowrap transition-colors ${
                              pagTipo === 'bonus'
                                ? 'bg-emerald-700 hover:bg-emerald-800'
                                : pagTipo === 'desconto'
                                  ? 'bg-rose-600 hover:bg-rose-700'
                                  : 'bg-blue-700 hover:bg-blue-800'
                            }`}
                          >
                            {pagTipo === 'bonus'
                              ? 'Adicionar Bônus'
                              : pagTipo === 'desconto'
                                ? 'Lançar Desconto'
                                : 'Registrar Pago'}
                          </button>
                        </div>
                        <div className="sm:col-span-5">
                          <label className="mb-1 block text-[11px] font-medium text-slate-700">
                            {pagTipo === 'bonus'
                              ? 'Categoria do Bônus'
                              : pagTipo === 'desconto'
                                ? 'Categoria do Desconto'
                                : 'Referência'}
                          </label>
                          <input
                            type="text"
                            value={pagReferencia}
                            onChange={(e) => setPagReferencia(e.target.value)}
                            placeholder={
                              pagTipo === 'bonus'
                                ? 'Ex: Hora extra, Prêmio, Meta'
                                : pagTipo === 'desconto'
                                  ? 'Ex: Falta, Vale, Atraso, Avaria'
                                  : 'Ex: 1ª quinzena, Dez/2026'
                            }
                            className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs focus:border-blue-600 focus:outline-none"
                          />
                        </div>
                        <div className="sm:col-span-7">
                          <label className="mb-1 block text-[11px] font-medium text-slate-700">
                            {pagTipo === 'pagamento'
                              ? 'Observação / Descrição (opcional)'
                              : 'Motivo / Descrição *'}
                          </label>
                          <input
                            type="text"
                            required={pagTipo === 'bonus' || pagTipo === 'desconto'}
                            value={pagObservacao}
                            onChange={(e) => setPagObservacao(e.target.value)}
                            placeholder={
                              pagTipo === 'bonus'
                                ? 'Descreva o motivo do bônus ou adicional'
                                : pagTipo === 'desconto'
                                  ? 'Descreva o motivo do desconto'
                                  : 'Ex: Pix, recibo assinado, complemento...'
                            }
                            className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs focus:border-blue-600 focus:outline-none"
                          />
                        </div>
                      </div>
                    </form>

                    {/* History Filter Tabs */}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        Histórico da Folha
                      </span>
                      <div className="flex flex-wrap items-center gap-1 text-[11px] font-semibold">
                        {(
                          [
                            {
                              key: 'todos',
                              label: `Todos (${selectedColabFinancial.entriesAllTime})`,
                            },
                            {
                              key: 'pagamento',
                              label: `Pagamentos (${selectedColabFinancial.countPagamentos})`,
                            },
                            {
                              key: 'bonus',
                              label: `Bônus (${selectedColabFinancial.countBonus})`,
                            },
                            {
                              key: 'desconto',
                              label: `Descontos (${selectedColabFinancial.countDescontos})`,
                            },
                          ] as const
                        ).map((tab) => (
                          <button
                            key={tab.key}
                            type="button"
                            onClick={() => setPagHistoryFilter(tab.key)}
                            className={`rounded-md px-2 py-1 transition-colors ${
                              pagHistoryFilter === tab.key
                                ? 'bg-slate-900 text-white'
                                : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                            }`}
                          >
                            {tab.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Payroll History List */}
                    {filteredHistory.length === 0 ? (
                      <p className="rounded-lg border border-dashed border-slate-200 bg-slate-50/70 px-3 py-4 text-center text-xs text-slate-600">
                        {selectedColabFinancial.pagamentos.length === 0
                          ? 'Nenhum lançamento registrado na folha deste funcionário ainda.'
                          : 'Nenhum lançamento encontrado para este filtro.'}
                      </p>
                    ) : (
                      <div className="max-h-64 overflow-y-auto rounded-lg border border-slate-200 divide-y divide-slate-100">
                        {filteredHistory.map((pg) => {
                          const tipo: ColaboradorLancamentoTipo = pg.tipo || 'pagamento';
                          const isBonus = tipo === 'bonus';
                          const isDesconto = tipo === 'desconto';
                          return (
                            <div
                              key={pg.id}
                              className={`flex items-start justify-between gap-3 px-3.5 py-2.5 text-xs hover:bg-slate-50 ${
                                isBonus
                                  ? 'bg-emerald-50/25'
                                  : isDesconto
                                    ? 'bg-rose-50/25'
                                    : ''
                              }`}
                            >
                              <div className="min-w-0 space-y-0.5">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span
                                    className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                                      isBonus
                                        ? 'bg-emerald-100 text-emerald-800'
                                        : isDesconto
                                          ? 'bg-rose-100 text-rose-800'
                                          : 'bg-blue-100 text-blue-800'
                                    }`}
                                  >
                                    {isBonus
                                      ? '+ Bônus'
                                      : isDesconto
                                        ? '− Desconto'
                                        : 'Pagamento'}
                                  </span>
                                  <span className="font-mono font-semibold text-slate-900 tabular-nums">
                                    {formatDateBR(pg.data)}
                                  </span>
                                  <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700">
                                    {PERIODICIDADE_LABELS[pg.periodicidade]}
                                  </span>
                                  {pg.referencia && (
                                    <span className="text-[11px] font-medium text-slate-700">
                                      · {pg.referencia}
                                    </span>
                                  )}
                                </div>
                                {pg.observacao && (
                                  <p className="text-[11px] text-slate-600">
                                    <span className="font-semibold text-slate-700">
                                      {isBonus || isDesconto ? 'Motivo: ' : 'Obs.: '}
                                    </span>
                                    {pg.observacao}
                                  </p>
                                )}
                              </div>

                              <div className="flex items-center gap-2 shrink-0">
                                <span
                                  className={`font-mono font-bold tabular-nums ${
                                    isBonus
                                      ? 'text-emerald-700'
                                      : isDesconto
                                        ? 'text-rose-700'
                                        : 'text-slate-900'
                                  }`}
                                >
                                  {isBonus ? '+ ' : isDesconto ? '− ' : ''}
                                  {formatCurrency(pg.valor)}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => onDeletePagamento(maximizedColaborador.id, pg.id)}
                                  className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                                  title="Remover lançamento da folha"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })()}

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
                    <div className="flex items-center gap-2.5 min-w-0">
                      {col.fotoUrl ? (
                        <DriveImage
                          src={col.fotoUrl}
                          alt={`Foto de ${col.nome}`}
                          className="h-10 w-10 shrink-0 rounded-lg border border-slate-200 bg-slate-100 object-cover"
                        />
                      ) : (
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-100 text-slate-400">
                          <User className="h-4 w-4" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <h3 className="truncate text-sm font-bold text-slate-900">
                          {col.nome}
                        </h3>
                        <p className="truncate text-xs text-slate-600">{col.funcao}</p>
                      </div>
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
                    {isGestor && col.periodicidadePagamento && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-semibold text-emerald-700">
                          {PERIODICIDADE_LABELS[col.periodicidadePagamento]}
                        </span>
                      </>
                    )}
                    {isGestor &&
                      (() => {
                        const totalLiquidoCol = (col.pagamentos || []).reduce((acc, p) => {
                          const val = Number(p.valor) || 0;
                          return acc + ((p.tipo || 'pagamento') === 'desconto' ? -val : val);
                        }, 0);
                        return totalLiquidoCol !== 0 ? (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono font-semibold text-emerald-800 tabular-nums">
                              Folha: {formatCurrency(totalLiquidoCol)}
                            </span>
                          </>
                        ) : null;
                      })()}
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
              {/* Foto do Funcionário / Prestador */}
              <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 sm:flex-row sm:items-center">
                <input
                  ref={photoInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handlePhotoPick}
                  className="hidden"
                />
                {fotoUrl ? (
                  <DriveImage
                    src={fotoUrl}
                    alt="Prévia da foto do funcionário"
                    className="h-16 w-16 shrink-0 rounded-xl border border-slate-200 bg-white object-cover"
                  />
                ) : (
                  <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white text-slate-400">
                    <User className="h-7 w-7" />
                  </div>
                )}
                <div className="min-w-0 flex-1 space-y-1.5">
                  <p className="text-xs font-semibold text-slate-800">
                    Foto do Funcionário / Prestador (opcional)
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Salva automaticamente no Google Drive vinculado à obra.
                  </p>
                  <div className="flex flex-wrap items-center gap-2 pt-0.5">
                    <button
                      type="button"
                      disabled={driveUpload.uploading}
                      onClick={() => photoInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-60"
                    >
                      <Camera className="h-3.5 w-3.5 text-blue-700" />
                      {driveUpload.uploading
                        ? 'Enviando...'
                        : fotoUrl
                          ? 'Trocar foto'
                          : 'Adicionar foto'}
                    </button>
                    {fotoUrl && (
                      <button
                        type="button"
                        onClick={() => setFotoUrl('')}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Remover
                      </button>
                    )}
                  </div>
                  {driveUpload.uploadError && (
                    <p className="text-[11px] font-medium text-red-600">
                      {driveUpload.uploadError}
                    </p>
                  )}
                </div>
              </div>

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

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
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
                    Periodicidade de Pagto
                  </label>
                  <select
                    value={periodicidadePagamento}
                    onChange={(e) =>
                      setPeriodicidadePagamento(e.target.value as ColaboradorPeriodicidade)
                    }
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  >
                    <option value="mensal">Mensal</option>
                    <option value="quinzenal">Quinzenal</option>
                    <option value="semanal">Semanal</option>
                    <option value="por_etapa">Por Etapa</option>
                  </select>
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

      <DriveAuthPromptModal
        isOpen={driveUpload.authPromptOpen}
        projectName={project.nome}
        expectedAccountEmail={driveUpload.expectedAccountEmail}
        pendingFileCount={driveUpload.pendingFileCount}
        errorMsg={driveUpload.uploadError}
        onSignInAndUpload={driveUpload.handleSignInAndUpload}
        onCancel={driveUpload.cancelAuthPrompt}
      />
    </div>
  );
};
