import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Boxes,
  Calendar as CalendarIcon,
  Check,
  ChevronLeft,
  ChevronRight,
  CloudRain,
  CloudSun,
  FileSignature,
  List,
  Lock,
  MessageCircle,
  Package,
  PackageMinus,
  Pencil,
  Plus,
  Search,
  ShieldCheck,
  Sun,
  Trash2,
  Unlock,
  UserCheck,
  UserPlus,
  Users,
  UserX,
  X,
} from 'lucide-react';
import {
  ColaboradorFalta,
  ColaboradorItem,
  DiarioEntry,
  DiarioFaltaManual,
  DocumentoAssinatura,
  ObraProject,
  UnitMeasure,
  UserRole,
} from '../types';
import { formatCurrency, formatDateBR, formatNumber, todayISO } from '../utils/format';
import { NavSignal } from '../utils/navTopics';

interface DiarioViewProps {
  project: ObraProject;
  activeRole: UserRole;
  canRegister: boolean;
  canManageEquipe?: boolean;
  canConsumeEstoque?: boolean;
  navSignal?: NavSignal | null;
  onTopicSync?: (topicId: string) => void;
  onAddDiario: (entry: Omit<DiarioEntry, 'id'>) => void;
  onUpdateDiario: (id: string, patch: Partial<DiarioEntry>) => void;
  onDeleteDiario: (id: string) => void;
  onAddColaborador?: (
    item: Omit<ColaboradorItem, 'id' | 'criadoEm' | 'faltas'> & {
      faltas?: ColaboradorFalta[];
    }
  ) => ColaboradorItem;
  onAddColaboradorFalta: (colaboradorId: string, falta: Omit<ColaboradorFalta, 'id'>) => void;
  onDeleteColaboradorFalta: (colaboradorId: string, faltaId: string) => void;
  onAddDiarioFaltaManual: (
    item: Omit<DiarioFaltaManual, 'id' | 'criadoEm' | 'criadoPor'>
  ) => void;
  onDeleteDiarioFaltaManual: (id: string) => void;
  onConsumeEstoque?: (
    itemId: string,
    tipo: 'entrada' | 'saida',
    quantidade: number,
    etapaId: string,
    observacao: string,
    dataISO?: string
  ) => void;
  onDeleteEstoqueMovimento?: (itemId: string, movimentoId: string) => void;
  onNavigateToEstoque?: () => void;
  onToggleGestorOnlyEdit: (enabled: boolean) => void;
  onOpenWhatsApp: (message: string) => void;
  onRequestSignature: (doc: Omit<DocumentoAssinatura, 'id'>) => void;
  signatureLocked?: boolean;
  onRequestSignatureUpgrade?: () => void;
}

interface DayStockConsumption {
  movimentoId: string;
  itemId: string;
  material: string;
  unidade: UnitMeasure;
  quantidade: number;
  etapaId: string;
  observacao: string;
  custoUnitario: number;
}

interface StagedStockConsumption {
  tempId: string;
  itemId: string;
  material: string;
  unidade: UnitMeasure;
  quantidade: number;
  etapaId: string;
  observacao: string;
}

type DayAbsenceItem =
  | {
      key: string;
      source: 'cadastrado';
      colaboradorId: string;
      faltaId: string;
      nome: string;
      funcao: string;
      modalidade: ColaboradorItem['modalidade'];
      periodo: 'dia_inteiro' | 'meio_periodo';
      motivo: string;
    }
  | {
      key: string;
      source: 'manual';
      manualId: string;
      nome: string;
      funcao: string;
      periodo: 'dia_inteiro' | 'meio_periodo';
      motivo: string;
    };

const UNITS: UnitMeasure[] = ['m²', 'm³', 'm', 'un', 'vb', 'kg', 'sc', 'L'];
const WEEKDAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const MONTH_NAMES = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
];

function toISO(year: number, monthIndex: number, day: number): string {
  return `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export const DiarioView: React.FC<DiarioViewProps> = ({
  project,
  activeRole,
  canRegister,
  canManageEquipe = false,
  canConsumeEstoque = false,
  navSignal,
  onTopicSync,
  onAddDiario,
  onUpdateDiario,
  onDeleteDiario,
  onAddColaborador,
  onAddColaboradorFalta,
  onDeleteColaboradorFalta,
  onAddDiarioFaltaManual,
  onDeleteDiarioFaltaManual,
  onConsumeEstoque,
  onDeleteEstoqueMovimento,
  onNavigateToEstoque,
  onToggleGestorOnlyEdit,
  onOpenWhatsApp,
  onRequestSignature,
  signatureLocked = false,
  onRequestSignatureUpgrade,
}) => {
  const today = todayISO();
  const initialDate = new Date();
  const [viewMode, setViewMode] = useState<'calendario' | 'lista'>('calendario');
  const [currentYear, setCurrentYear] = useState(initialDate.getFullYear());
  const [currentMonth, setCurrentMonth] = useState(initialDate.getMonth());
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingEntryId, setEditingEntryId] = useState<string | null>(null);

  const colaboradores = project.colaboradores ?? [];
  const faltasManuaisDiario = project.faltasManuaisDiario ?? [];
  const estoqueItens = project.estoque ?? [];

  // Daily stock consumption modal state
  const [stockModalDate, setStockModalDate] = useState<string | null>(null);
  const [stockFormItemId, setStockFormItemId] = useState('');
  const [stockFormQty, setStockFormQty] = useState('');
  const [stockFormEtapaId, setStockFormEtapaId] = useState('');
  const [stockFormObs, setStockFormObs] = useState('');
  const [stockFormError, setStockFormError] = useState<string | null>(null);

  // RDO Modal staged stock consumptions
  const [modalStockExpanded, setModalStockExpanded] = useState(false);
  const [modalStockItemId, setModalStockItemId] = useState('');
  const [modalStockQty, setModalStockQty] = useState('');
  const [modalStockObs, setModalStockObs] = useState('');
  const [modalStockDrafts, setModalStockDrafts] = useState<StagedStockConsumption[]>([]);

  // Daily absence pointing state (Selected Day Panel)
  const [faltaInputMode, setFaltaInputMode] = useState<'cadastrados' | 'manual'>(() =>
    (project.colaboradores ?? []).length > 0 ? 'cadastrados' : 'manual'
  );
  const [colabSearch, setColabSearch] = useState('');
  const [showInactiveColabs, setShowInactiveColabs] = useState(false);
  const [selectedColabIds, setSelectedColabIds] = useState<string[]>([]);
  const [faltaPeriodo, setFaltaPeriodo] = useState<'dia_inteiro' | 'meio_periodo'>('dia_inteiro');
  const [faltaMotivo, setFaltaMotivo] = useState('');
  const [manualNome, setManualNome] = useState('');
  const [manualFuncao, setManualFuncao] = useState('');
  const [manualSalvarNaEquipe, setManualSalvarNaEquipe] = useState(false);

  // RDO Modal staged absences
  const [modalFaltaMode, setModalFaltaMode] = useState<'cadastrados' | 'manual'>(() =>
    (project.colaboradores ?? []).length > 0 ? 'cadastrados' : 'manual'
  );
  const [modalSelectedColabIds, setModalSelectedColabIds] = useState<string[]>([]);
  const [modalFaltaPeriodo, setModalFaltaPeriodo] = useState<'dia_inteiro' | 'meio_periodo'>(
    'dia_inteiro'
  );
  const [modalFaltaMotivo, setModalFaltaMotivo] = useState('');
  const [modalManualNome, setModalManualNome] = useState('');
  const [modalManualFuncao, setModalManualFuncao] = useState('');
  const [modalManualDrafts, setModalManualDrafts] = useState<
    { tempId: string; nome: string; funcao: string; periodo: 'dia_inteiro' | 'meio_periodo'; motivo: string }[]
  >([]);

  React.useEffect(() => {
    if (!navSignal) return;
    if (navSignal.type === 'view') {
      if (navSignal.value === 'calendario' || navSignal.value === 'lista') {
        setViewMode(navSignal.value);
      }
    } else if (navSignal.type === 'section' && navSignal.sectionId) {
      setViewMode('calendario');
      setSelectedDate((prev) => prev || today);
      window.setTimeout(() => {
        document.getElementById(navSignal.sectionId!)?.scrollIntoView({
          behavior: 'smooth',
          block: 'start',
        });
      }, 60);
    }
  }, [navSignal?.seq]);

  React.useEffect(() => {
    if (!selectedDate || modalOpen || stockModalDate) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedDate(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedDate, modalOpen, stockModalDate]);

  React.useEffect(() => {
    onTopicSync?.(`view:${viewMode}`);
  }, [viewMode, onTopicSync]);

  const isGestor = activeRole === 'gestor';
  const canEditEntry = isGestor;
  const canDeleteEntries = isGestor;

  // Form state
  const [data, setData] = useState(today);
  const [selectedEtapaIds, setSelectedEtapaIds] = useState<string[]>([]);
  const primaryEtapaId = selectedEtapaIds[0] || '';
  const toggleEtapaSelection = (id: string) => {
    setSelectedEtapaIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };
  const [climaManha, setClimaManha] = useState<'Ensolarado' | 'Nublado' | 'Chuvoso'>('Ensolarado');
  const [climaTarde, setClimaTarde] = useState<'Ensolarado' | 'Nublado' | 'Chuvoso'>('Ensolarado');
  const [efetivoProprio, setEfetivoProprio] = useState('0');
  const [efetivoTerceiro, setEfetivoTerceiro] = useState('0');
  const [metragemDia, setMetragemDia] = useState('');
  const [unidadeDia, setUnidadeDia] = useState<UnitMeasure>('m²');
  const [atividades, setAtividades] = useState('');
  const [ocorrencias, setOcorrencias] = useState('');
  const [responsavel, setResponsavel] = useState(project.responsavelTecnico || '');

  const entriesByDate = useMemo(() => {
    const map = new Map<string, DiarioEntry[]>();
    project.diarios.forEach((entry) => {
      const key = entry.data.slice(0, 10);
      const list = map.get(key) || [];
      list.push(entry);
      map.set(key, list);
    });
    return map;
  }, [project.diarios]);

  const absencesByDate = useMemo(() => {
    const map = new Map<string, DayAbsenceItem[]>();
    colaboradores.forEach((col) => {
      (col.faltas || []).forEach((f) => {
        const key = f.data.slice(0, 10);
        const list = map.get(key) || [];
        list.push({
          key: `reg_${col.id}_${f.id}`,
          source: 'cadastrado',
          colaboradorId: col.id,
          faltaId: f.id,
          nome: col.nome,
          funcao: col.funcao,
          modalidade: col.modalidade,
          periodo: f.periodo,
          motivo: f.motivo,
        });
        map.set(key, list);
      });
    });
    faltasManuaisDiario.forEach((m) => {
      const key = m.data.slice(0, 10);
      const list = map.get(key) || [];
      list.push({
        key: `man_${m.id}`,
        source: 'manual',
        manualId: m.id,
        nome: m.nome,
        funcao: m.funcao || '',
        periodo: m.periodo,
        motivo: m.motivo,
      });
      map.set(key, list);
    });
    return map;
  }, [colaboradores, faltasManuaisDiario]);

  const stockOutputsByDate = useMemo(() => {
    const map = new Map<string, DayStockConsumption[]>();
    estoqueItens.forEach((item) => {
      (item.movimentos || []).forEach((mov) => {
        if (mov.tipo !== 'saida') return;
        const key = mov.data.slice(0, 10);
        const list = map.get(key) || [];
        list.push({
          movimentoId: mov.id,
          itemId: item.id,
          material: item.material,
          unidade: item.unidade,
          quantidade: mov.quantidade,
          etapaId: mov.etapaId,
          observacao: mov.observacao,
          custoUnitario: item.custoUnitario,
        });
        map.set(key, list);
      });
    });
    return map;
  }, [estoqueItens]);

  const calendarCells = useMemo(() => {
    const firstDayWeekday = new Date(currentYear, currentMonth, 1).getDay();
    const daysInMonth = new Date(currentYear, currentMonth + 1, 0).getDate();
    const cells: { day: number | null; iso: string | null }[] = [];

    for (let i = 0; i < firstDayWeekday; i++) {
      cells.push({ day: null, iso: null });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push({ day: d, iso: toISO(currentYear, currentMonth, d) });
    }
    while (cells.length % 7 !== 0) {
      cells.push({ day: null, iso: null });
    }
    return cells;
  }, [currentYear, currentMonth]);

  const selectedDayEntries = useMemo(
    () => (selectedDate ? entriesByDate.get(selectedDate) || [] : []),
    [entriesByDate, selectedDate]
  );

  const selectedDayAbsences = useMemo(
    () => (selectedDate ? absencesByDate.get(selectedDate) || [] : []),
    [absencesByDate, selectedDate]
  );

  const selectedDayStockOutputs = useMemo(
    () => (selectedDate ? stockOutputsByDate.get(selectedDate) || [] : []),
    [stockOutputsByDate, selectedDate]
  );

  const selectedDayStockValue = useMemo(
    () =>
      selectedDayStockOutputs.reduce(
        (acc, row) => acc + row.quantidade * row.custoUnitario,
        0
      ),
    [selectedDayStockOutputs]
  );

  const modalDateAbsences = useMemo(
    () => absencesByDate.get(data.slice(0, 10)) || [],
    [absencesByDate, data]
  );

  const modalDateStockOutputs = useMemo(
    () => stockOutputsByDate.get(data.slice(0, 10)) || [],
    [stockOutputsByDate, data]
  );

  const stockModalDayOutputs = useMemo(
    () => (stockModalDate ? stockOutputsByDate.get(stockModalDate) || [] : []),
    [stockOutputsByDate, stockModalDate]
  );

  const alreadyAbsentColabIdsForSelected = useMemo(() => {
    const set = new Set<string>();
    selectedDayAbsences.forEach((a) => {
      if (a.source === 'cadastrado') set.add(a.colaboradorId);
    });
    return set;
  }, [selectedDayAbsences]);

  const alreadyAbsentColabIdsForModal = useMemo(() => {
    const set = new Set<string>();
    modalDateAbsences.forEach((a) => {
      if (a.source === 'cadastrado') set.add(a.colaboradorId);
    });
    return set;
  }, [modalDateAbsences]);

  const filteredColabsForSelected = useMemo(() => {
    const term = colabSearch.trim().toLowerCase();
    return colaboradores.filter((c) => {
      if (!showInactiveColabs && c.status !== 'ativo') return false;
      if (!term) return true;
      return (
        c.nome.toLowerCase().includes(term) ||
        c.funcao.toLowerCase().includes(term)
      );
    });
  }, [colaboradores, colabSearch, showInactiveColabs]);

  const goPrevMonth = () => {
    if (currentMonth === 0) {
      setCurrentMonth(11);
      setCurrentYear((y) => y - 1);
    } else {
      setCurrentMonth((m) => m - 1);
    }
  };

  const goNextMonth = () => {
    if (currentMonth === 11) {
      setCurrentMonth(0);
      setCurrentYear((y) => y + 1);
    } else {
      setCurrentMonth((m) => m + 1);
    }
  };

  const goToday = () => {
    const now = new Date();
    setCurrentYear(now.getFullYear());
    setCurrentMonth(now.getMonth());
    setSelectedDate(todayISO());
  };

  const resetModalAbsenceDrafts = () => {
    setModalFaltaMode(colaboradores.length > 0 ? 'cadastrados' : 'manual');
    setModalSelectedColabIds([]);
    setModalFaltaPeriodo('dia_inteiro');
    setModalFaltaMotivo('');
    setModalManualNome('');
    setModalManualFuncao('');
    setModalManualDrafts([]);
    setModalStockExpanded(false);
    const defaultItem = estoqueItens.find((i) => i.quantidadeAtual > 0) || estoqueItens[0];
    setModalStockItemId(defaultItem?.id || '');
    setModalStockQty('');
    setModalStockObs('');
    setModalStockDrafts([]);
  };

  const openStockModalForDate = (targetDate: string, defaultEtapaId = '') => {
    const cleanDate = targetDate.slice(0, 10);
    setSelectedDate(cleanDate);
    setStockModalDate(cleanDate);
    const defaultItem = estoqueItens.find((i) => i.quantidadeAtual > 0) || estoqueItens[0];
    setStockFormItemId(defaultItem?.id || '');
    setStockFormQty('');
    setStockFormEtapaId(defaultEtapaId);
    setStockFormObs('');
    setStockFormError(null);
  };

  const getAvailableSaldoForItem = (itemId: string) => {
    const item = estoqueItens.find((i) => i.id === itemId);
    if (!item) return 0;
    const stagedForItem = modalStockDrafts
      .filter((d) => d.itemId === itemId)
      .reduce((acc, d) => acc + d.quantidade, 0);
    return Math.max(0, Math.round((item.quantidadeAtual - stagedForItem) * 100) / 100);
  };

  const handleAddModalStockDraft = () => {
    const targetItem = estoqueItens.find((i) => i.id === modalStockItemId);
    const qty = Math.round((Number(modalStockQty) || 0) * 100) / 100;
    if (!targetItem || qty <= 0) return;
    const avail = getAvailableSaldoForItem(targetItem.id);
    if (qty > avail) return;
    setModalStockDrafts((prev) => [
      ...prev,
      {
        tempId: `stk_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        itemId: targetItem.id,
        material: targetItem.material,
        unidade: targetItem.unidade,
        quantidade: qty,
        etapaId: primaryEtapaId,
        observacao: modalStockObs.trim() || 'Consumo apontado no Diário de Obra',
      },
    ]);
    setModalStockQty('');
    setModalStockObs('');
  };

  const handleSubmitStockModal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canConsumeEstoque || !onConsumeEstoque || !stockModalDate) return;
    const targetItem = estoqueItens.find((i) => i.id === stockFormItemId);
    if (!targetItem) {
      setStockFormError('Selecione um material cadastrado no estoque.');
      return;
    }
    const qty = Math.round((Number(stockFormQty) || 0) * 100) / 100;
    if (qty <= 0) {
      setStockFormError('Informe uma quantidade consumida maior que zero.');
      return;
    }
    if (qty > targetItem.quantidadeAtual) {
      setStockFormError(
        `Quantidade excede o saldo atual (${formatNumber(targetItem.quantidadeAtual)} ${targetItem.unidade}).`
      );
      return;
    }
    onConsumeEstoque(
      targetItem.id,
      'saida',
      qty,
      stockFormEtapaId,
      stockFormObs.trim() || `Consumo no Diário (${formatDateBR(stockModalDate)})`,
      stockModalDate
    );
    setStockFormQty('');
    setStockFormObs('');
    setStockFormError(null);
  };

  const openModalForDate = (targetDate: string) => {
    setEditingEntryId(null);
    setSelectedDate(targetDate);
    setData(targetDate);
    setSelectedEtapaIds([]);
    setClimaManha('Ensolarado');
    setClimaTarde('Ensolarado');
    setEfetivoProprio('0');
    setEfetivoTerceiro('0');
    setMetragemDia('');
    setUnidadeDia('m²');
    setAtividades('');
    setOcorrencias('');
    setResponsavel(project.responsavelTecnico || '');
    resetModalAbsenceDrafts();
    setModalOpen(true);
  };

  const getEntryStageIds = (entry: DiarioEntry): string[] => {
    if (Array.isArray(entry.etapaIds) && entry.etapaIds.length > 0) {
      return Array.from(new Set(entry.etapaIds.filter(Boolean)));
    }
    return entry.etapaId ? [entry.etapaId] : [];
  };

  const openEditModal = (entry: DiarioEntry) => {
    if (!canEditEntry) return;
    setEditingEntryId(entry.id);
    setData(entry.data);
    setSelectedEtapaIds(getEntryStageIds(entry));
    setClimaManha(entry.climaManha);
    setClimaTarde(entry.climaTarde);
    setEfetivoProprio(String(entry.efetivoProprio));
    setEfetivoTerceiro(String(entry.efetivoTerceiro));
    setMetragemDia(entry.metragemDia ? String(entry.metragemDia) : '');
    setUnidadeDia(entry.unidadeDia);
    setAtividades(entry.atividades);
    setOcorrencias(entry.ocorrencias);
    setResponsavel(entry.responsavel);
    resetModalAbsenceDrafts();
    setModalOpen(true);
  };

  const handleDayClick = (iso: string) => {
    setSelectedDate(iso);
    setSelectedColabIds([]);
    const existing = entriesByDate.get(iso) || [];
    const existingAbs = absencesByDate.get(iso) || [];
    const existingStock = stockOutputsByDate.get(iso) || [];
    if (
      existing.length === 0 &&
      existingAbs.length === 0 &&
      existingStock.length === 0 &&
      canRegister
    ) {
      openModalForDate(iso);
    }
  };

  const toggleSelectedColab = (id: string) => {
    if (alreadyAbsentColabIdsForSelected.has(id)) return;
    setSelectedColabIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleModalColab = (id: string) => {
    if (alreadyAbsentColabIdsForModal.has(id)) return;
    setModalSelectedColabIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleAddRegisteredFaltasForSelectedDay = () => {
    if (!canRegister || !selectedDate || selectedColabIds.length === 0) return;
    const motivoText = faltaMotivo.trim() || 'Falta apontada no Diário de Obra';
    selectedColabIds.forEach((colabId) => {
      if (!alreadyAbsentColabIdsForSelected.has(colabId)) {
        onAddColaboradorFalta(colabId, {
          data: selectedDate,
          periodo: faltaPeriodo,
          motivo: motivoText,
        });
      }
    });
    setSelectedColabIds([]);
    setFaltaMotivo('');
  };

  const handleAddManualFaltaForSelectedDay = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canRegister || !selectedDate) return;
    const trimmedName = manualNome.trim();
    if (!trimmedName) return;
    const motivoText = faltaMotivo.trim() || 'Falta apontada no Diário de Obra';

    if (manualSalvarNaEquipe && canManageEquipe && onAddColaborador) {
      onAddColaborador({
        nome: trimmedName,
        funcao: manualFuncao.trim() || 'Colaborador de Campo',
        modalidade: 'diarista',
        dataInicio: selectedDate,
        horarioEntrada: '07:00',
        horarioSaida: '17:00',
        horarioIntervalo: '12:00 - 13:00',
        diasTrabalho: ['Seg', 'Ter', 'Qua', 'Qui', 'Sex'],
        status: 'ativo',
        faltas: [
          {
            id: `flt_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
            data: selectedDate,
            periodo: faltaPeriodo,
            motivo: motivoText,
          },
        ],
      });
    } else {
      onAddDiarioFaltaManual({
        data: selectedDate,
        nome: trimmedName,
        funcao: manualFuncao.trim() || undefined,
        periodo: faltaPeriodo,
        motivo: motivoText,
      });
    }

    setManualNome('');
    setManualFuncao('');
    setFaltaMotivo('');
    setManualSalvarNaEquipe(false);
  };

  const handleAddModalManualDraft = () => {
    const trimmed = modalManualNome.trim();
    if (!trimmed) return;
    setModalManualDrafts((prev) => [
      ...prev,
      {
        tempId: `tmp_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        nome: trimmed,
        funcao: modalManualFuncao.trim(),
        periodo: modalFaltaPeriodo,
        motivo: modalFaltaMotivo.trim() || 'Falta apontada no Diário de Obra',
      },
    ]);
    setModalManualNome('');
    setModalManualFuncao('');
  };

  const handlePromoteManualToEquipe = (item: Extract<DayAbsenceItem, { source: 'manual' }>, dateISO: string) => {
    if (!canManageEquipe || !onAddColaborador) return;
    onAddColaborador({
      nome: item.nome,
      funcao: item.funcao || 'Colaborador de Campo',
      modalidade: 'diarista',
      dataInicio: dateISO,
      horarioEntrada: '07:00',
      horarioSaida: '17:00',
      horarioIntervalo: '12:00 - 13:00',
      diasTrabalho: ['Seg', 'Ter', 'Qua', 'Qui', 'Sex'],
      status: 'ativo',
      faltas: [
        {
          id: `flt_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
          data: dateISO,
          periodo: item.periodo,
          motivo: item.motivo,
        },
      ],
    });
    onDeleteDiarioFaltaManual(item.manualId);
  };

  const handleRemoveDayAbsence = (item: DayAbsenceItem) => {
    if (!canDeleteEntries) return;
    if (item.source === 'cadastrado') {
      onDeleteColaboradorFalta(item.colaboradorId, item.faltaId);
    } else {
      onDeleteDiarioFaltaManual(item.manualId);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const targetDateISO = data.slice(0, 10);
    const payload = {
      data,
      etapaId: primaryEtapaId,
      etapaIds: selectedEtapaIds,
      climaManha,
      climaTarde,
      efetivoProprio: Math.max(0, Number(efetivoProprio) || 0),
      efetivoTerceiro: Math.max(0, Number(efetivoTerceiro) || 0),
      metragemDia: Math.max(0, Number(metragemDia) || 0),
      unidadeDia,
      atividades: atividades.trim(),
      ocorrencias: ocorrencias.trim(),
      responsavel: responsavel.trim() || 'Equipe de Campo',
    };

    if (editingEntryId) {
      if (!canEditEntry) {
        setEditingEntryId(null);
        setModalOpen(false);
        return;
      }
      onUpdateDiario(editingEntryId, payload);
    } else {
      onAddDiario({
        ...payload,
        fotoIds: [],
      });
    }

    // Commit staged registered absences for this RDO date
    if (canRegister) {
      const regMotivo = modalFaltaMotivo.trim() || 'Falta apontada no Diário de Obra';
      modalSelectedColabIds.forEach((colabId) => {
        if (!alreadyAbsentColabIdsForModal.has(colabId)) {
          onAddColaboradorFalta(colabId, {
            data: targetDateISO,
            periodo: modalFaltaPeriodo,
            motivo: regMotivo,
          });
        }
      });

      // Commit staged manual absences (+ current typed manual name if user forgot to press +)
      const draftsToSave = [...modalManualDrafts];
      if (modalManualNome.trim()) {
        draftsToSave.push({
          tempId: 'inline',
          nome: modalManualNome.trim(),
          funcao: modalManualFuncao.trim(),
          periodo: modalFaltaPeriodo,
          motivo: regMotivo,
        });
      }
      draftsToSave.forEach((d) => {
        onAddDiarioFaltaManual({
          data: targetDateISO,
          nome: d.nome,
          funcao: d.funcao || undefined,
          periodo: d.periodo,
          motivo: d.motivo,
        });
      });
    }

    // Commit staged stock consumptions for this RDO date
    if (canConsumeEstoque && onConsumeEstoque) {
      const stockToSave = [...modalStockDrafts];
      const typedQty = Math.round((Number(modalStockQty) || 0) * 100) / 100;
      const typedItem = estoqueItens.find((i) => i.id === modalStockItemId);
      if (typedItem && typedQty > 0 && typedQty <= getAvailableSaldoForItem(typedItem.id)) {
        stockToSave.push({
          tempId: 'inline_stock',
          itemId: typedItem.id,
          material: typedItem.material,
          unidade: typedItem.unidade,
          quantidade: typedQty,
          etapaId: primaryEtapaId,
          observacao: modalStockObs.trim() || `Consumo no Diário (${formatDateBR(targetDateISO)})`,
        });
      }
      stockToSave.forEach((s) => {
        onConsumeEstoque(
          s.itemId,
          'saida',
          s.quantidade,
          s.etapaId || primaryEtapaId,
          s.observacao,
          targetDateISO
        );
      });
    }

    setSelectedDate(data);
    setEditingEntryId(null);
    setAtividades('');
    setOcorrencias('');
    setMetragemDia('');
    resetModalAbsenceDrafts();
    setModalOpen(false);
  };

  const getStageName = (id: string) =>
    project.etapas.find((e) => e.id === id)?.nome || 'Geral da Obra';

  const WeatherIcon = ({ clima }: { clima: string }) => {
    if (clima === 'Chuvoso') return <CloudRain className="h-3.5 w-3.5 text-blue-600 shrink-0" />;
    if (clima === 'Nublado') return <CloudSun className="h-3.5 w-3.5 text-slate-500 shrink-0" />;
    return <Sun className="h-3.5 w-3.5 text-amber-500 shrink-0" />;
  };

  const getEntryStageNames = (entry: DiarioEntry): string[] => {
    const ids = getEntryStageIds(entry);
    if (ids.length === 0) return ['Geral da Obra'];
    return ids.map((id) => getStageName(id));
  };

  const renderEntryCard = (entry: DiarioEntry) => {
    const stageNames = getEntryStageNames(entry);
    const stageName = stageNames.join(', ');
    const totalEfetivo = entry.efetivoProprio + entry.efetivoTerceiro;
    const entryDateISO = entry.data.slice(0, 10);
    const entryAbsences = absencesByDate.get(entryDateISO) || [];
    const entryStockConsumptions = stockOutputsByDate.get(entryDateISO) || [];
    const faltasSummaryText =
      entryAbsences.length > 0
        ? `\nFaltas apontadas (${entryAbsences.length}): ${entryAbsences
            .map(
              (a) =>
                `${a.nome}${a.funcao ? ` (${a.funcao})` : ''} [${
                  a.periodo === 'meio_periodo' ? 'Meio período' : 'Dia inteiro'
                }${a.source === 'manual' ? ' · Manual' : ''}]`
            )
            .join(', ')}`
        : '';
    const estoqueSummaryText =
      entryStockConsumptions.length > 0
        ? `\nConsumo de Estoque (${entryStockConsumptions.length}): ${entryStockConsumptions
            .map((s) => `${s.material} (-${formatNumber(s.quantidade)} ${s.unidade})`)
            .join(', ')}`
        : '';

    const waText = `*Diário de Obra — ${project.nome}*
Data: ${formatDateBR(entry.data)}
${stageNames.length > 1 ? 'Etapas' : 'Etapa'}: ${stageName}
Clima: Manhã ${entry.climaManha} / Tarde ${entry.climaTarde}
Efetivo: ${totalEfetivo} colaboradores (${entry.efetivoProprio} próprios, ${entry.efetivoTerceiro} terceiros)
Metragem apontada: ${formatNumber(entry.metragemDia)} ${entry.unidadeDia}
Atividades: ${entry.atividades}${
      entry.ocorrencias ? `\nOcorrências: ${entry.ocorrencias}` : ''
    }${faltasSummaryText}${estoqueSummaryText}`;

    return (
      <article
        key={entry.id}
        className="rounded-xl border border-slate-200 bg-white p-5 space-y-3.5"
      >
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-3">
          <div className="space-y-0.5">
            <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
              <span className="font-mono font-semibold text-slate-900 tabular-nums">
                {formatDateBR(entry.data)}
              </span>
              <span aria-hidden="true">·</span>
              {stageNames.map((name, idx) => (
                <React.Fragment key={`${entry.id}-etp-${idx}`}>
                  {idx > 0 && <span className="text-slate-300" aria-hidden="true">·</span>}
                  <span className="font-medium text-blue-700">{name}</span>
                </React.Fragment>
              ))}
            </div>
            <p className="text-[11px] text-slate-500">
              Responsável: {entry.responsavel}
              {entry.editadoEm && (
                <span className="ml-2 text-slate-400">
                  · Alterado em {formatDateBR(entry.editadoEm.slice(0, 10))}
                </span>
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {canConsumeEstoque && (
              <button
                type="button"
                onClick={() => openStockModalForDate(entryDateISO, entry.etapaId)}
                className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-900 hover:bg-emerald-100 whitespace-nowrap shrink-0"
                title="Registrar consumo de material do estoque neste dia"
              >
                <PackageMinus className="h-3.5 w-3.5 text-emerald-700" />
                Consumo de Estoque
              </button>
            )}
            <button
              type="button"
              onClick={() => onOpenWhatsApp(waText)}
              className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-[11px] font-medium text-emerald-800 hover:bg-emerald-100 whitespace-nowrap shrink-0"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              WhatsApp
            </button>
            <button
              type="button"
              onClick={() => {
                if (signatureLocked) {
                  onRequestSignatureUpgrade?.();
                  return;
                }
                onRequestSignature({
                  titulo: `RDO ${formatDateBR(entry.data)} — ${stageName}`,
                  tipo: 'Diário de Obra',
                  criadoEm: todayISO(),
                  etapaId: entry.etapaId,
                  resumo: entry.atividades,
                  valorReferencia: 0,
                  metragemReferencia: entry.metragemDia,
                  unidadeReferencia: entry.unidadeDia,
                  provedor: 'Assinatura Nativa MaisObra',
                  status: 'pendente',
                });
              }}
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium whitespace-nowrap shrink-0 ${
                signatureLocked
                  ? 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
              title={
                signatureLocked
                  ? 'Assinatura Digital disponível a partir do Plano Prata'
                  : 'Enviar para assinatura digital'
              }
            >
              {signatureLocked ? <Lock className="h-3.5 w-3.5" /> : <FileSignature className="h-3.5 w-3.5" />}
              Assinar
            </button>
            {isGestor ? (
              <>
                <button
                  type="button"
                  onClick={() => openEditModal(entry)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                  title="Alterar informações do apontamento"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  Alterar
                </button>
                {canDeleteEntries && (
                  <button
                    type="button"
                    onClick={() => onDeleteDiario(entry.id)}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                    title="Excluir RDO"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </>
            ) : (
              canRegister && (
                <span
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-medium text-slate-500 whitespace-nowrap shrink-0"
                  title="Somente o Gestor pode alterar ou excluir apontamentos já lançados"
                >
                  <Lock className="h-3 w-3" />
                  Somente Gestor altera
                </span>
              )
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-slate-700">
          <span className="inline-flex items-center gap-1.5">
            <WeatherIcon clima={entry.climaManha} />
            Manhã {entry.climaManha} / Tarde {entry.climaTarde}
          </span>
          <span className="inline-flex items-center gap-1.5 tabular-nums">
            <Users className="h-3.5 w-3.5 text-slate-500" />
            {totalEfetivo} colaboradores
          </span>
          <span className="font-mono font-semibold text-slate-900 tabular-nums">
            {formatNumber(entry.metragemDia)} {entry.unidadeDia}
          </span>
        </div>

        <div className="space-y-2 border-t border-slate-100 pt-3">
          <p className="text-sm text-slate-800 whitespace-pre-line leading-relaxed">
            {entry.atividades}
          </p>
          {entry.ocorrencias && (
            <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-2.5">
              <p className="text-[11px] font-semibold text-amber-900">Ocorrências</p>
              <p className="mt-0.5 text-xs text-amber-800">{entry.ocorrencias}</p>
            </div>
          )}
          {entryAbsences.length > 0 && (
            <div className="rounded-lg border border-rose-200 bg-rose-50/70 p-2.5">
              <p className="text-[11px] font-semibold text-rose-900">
                Faltas apontadas neste dia ({entryAbsences.length})
              </p>
              <div className="mt-1.5 flex max-h-44 flex-col gap-1.5 overflow-y-auto pr-1">
                {entryAbsences.map((ab) => (
                  <div
                    key={ab.key}
                    className="flex items-center justify-between gap-2 rounded-md border border-rose-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-rose-900"
                  >
                    <div className="flex min-w-0 items-center gap-1.5">
                      <UserX className="h-3 w-3 text-rose-600 shrink-0" />
                      <span className="truncate font-semibold">{ab.nome}</span>
                      {ab.funcao && (
                        <span className="truncate text-slate-500">({ab.funcao})</span>
                      )}
                      {ab.source === 'manual' && (
                        <span className="shrink-0 rounded bg-amber-100 px-1 text-[10px] font-semibold text-amber-800">
                          Manual
                        </span>
                      )}
                    </div>
                    <span className="shrink-0 font-semibold text-rose-700">
                      {ab.periodo === 'meio_periodo' ? 'Meio período' : 'Dia inteiro'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
          {entryStockConsumptions.length > 0 && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-2.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-semibold text-emerald-900">
                  Consumo de estoque neste dia ({entryStockConsumptions.length})
                </p>
                {canConsumeEstoque && (
                  <button
                    type="button"
                    onClick={() => openStockModalForDate(entryDateISO, entry.etapaId)}
                    className="text-[10.5px] font-semibold text-emerald-800 underline hover:text-emerald-950"
                  >
                    + Consumir item
                  </button>
                )}
              </div>
              <div className="mt-1.5 flex max-h-44 flex-col gap-1.5 overflow-y-auto pr-1">
                {entryStockConsumptions.map((stk) => (
                  <div
                    key={`${stk.itemId}_${stk.movimentoId}`}
                    className="flex items-center justify-between gap-2 rounded-md border border-emerald-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-emerald-950"
                  >
                    <div className="flex min-w-0 items-center gap-1.5">
                      <PackageMinus className="h-3 w-3 text-emerald-700 shrink-0" />
                      <span className="truncate font-semibold">{stk.material}</span>
                      {stk.etapaId && (
                        <span className="truncate text-slate-500">· {getStageName(stk.etapaId)}</span>
                      )}
                    </div>
                    <span className="shrink-0 font-mono font-bold text-emerald-800 tabular-nums">
                      -{formatNumber(stk.quantidade)} {stk.unidade}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </article>
    );
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Diário de Obra (RDO)</h1>
          <p className="text-xs text-slate-500">
            Clique em qualquer dia no calendário para registrar ou consultar clima, efetivo, metragens e atividades
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center rounded-lg border border-slate-200 bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setViewMode('calendario')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                viewMode === 'calendario'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <CalendarIcon className="h-3.5 w-3.5" />
              Calendário
            </button>
            <button
              type="button"
              onClick={() => setViewMode('lista')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                viewMode === 'lista'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <List className="h-3.5 w-3.5" />
              Lista ({project.diarios.length})
            </button>
          </div>

          {canRegister && (
            <button
              type="button"
              onClick={() => openModalForDate(selectedDate || today)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              {selectedDate ? `Registrar em ${formatDateBR(selectedDate)}` : 'Novo Apontamento'}
            </button>
          )}
        </div>
      </div>

      {/* Fixed Audit Rule Banner: Only Gestor can edit entries */}
      {isGestor ? (
        <div className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs text-slate-700">
          <ShieldCheck className="h-4 w-4 text-blue-700 shrink-0" />
          <span>
            <strong>Regra de alteração:</strong> apenas o Gestor pode alterar ou excluir as informações de um apontamento do Diário de Obra, quando quiser. O Construtor pode fazer novos apontamentos, mas não pode alterar.
          </span>
        </div>
      ) : (
        canRegister && (
          <div className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-700">
            <Lock className="h-4 w-4 text-blue-700 shrink-0" />
            <span>
              Você pode lançar novos apontamentos no Diário de Obra, mas não pode alterar informações já registradas. Apenas o Gestor pode alterar.
            </span>
          </div>
        )
      )}

      {viewMode === 'calendario' ? (
        <>
          {/* Interactive Monthly Calendar (full width) */}
          <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-4">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
                <h2 className="text-base font-semibold text-slate-900">
                  {MONTH_NAMES[currentMonth]} {currentYear}
                </h2>
                <span className="text-xs text-slate-500">
                  Clique em um dia para abrir as informações
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={goToday}
                  className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Hoje
                </button>
                <button
                  type="button"
                  onClick={goPrevMonth}
                  className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50"
                  aria-label="Mês anterior"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={goNextMonth}
                  className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50"
                  aria-label="Próximo mês"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Weekday headers */}
            <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-50 text-center text-[11px] font-semibold text-slate-500">
              {WEEKDAYS.map((wd) => (
                <div key={wd} className="py-2.5">
                  {wd}
                </div>
              ))}
            </div>

            {/* Day grid */}
            <div className="grid grid-cols-7 divide-x divide-y divide-slate-100">
              {calendarCells.map((cell, idx) => {
                if (!cell.day || !cell.iso) {
                  return <div key={`empty_${idx}`} className="min-h-[82px] bg-slate-50/40 sm:min-h-[96px]" />;
                }

                const dayEntries = entriesByDate.get(cell.iso) || [];
                const dayAbsences = absencesByDate.get(cell.iso) || [];
                const dayStockOutputs = stockOutputsByDate.get(cell.iso) || [];
                const isSelected = cell.iso === selectedDate;
                const isToday = cell.iso === today;
                const totalDayTeam = dayEntries.reduce(
                  (acc, e) => acc + e.efetivoProprio + e.efetivoTerceiro,
                  0
                );

                return (
                  <button
                    key={cell.iso}
                    type="button"
                    onClick={() => handleDayClick(cell.iso!)}
                    className={`group relative flex min-h-[82px] sm:min-h-[96px] flex-col justify-between p-2 text-left transition-colors ${
                      isSelected
                        ? 'bg-blue-50/70 ring-2 ring-inset ring-blue-700'
                        : 'bg-white hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex w-full items-center justify-between">
                      <span
                        className={`inline-flex h-6 w-6 items-center justify-center rounded-md font-mono text-xs font-semibold tabular-nums ${
                          isToday
                            ? 'bg-blue-700 text-white'
                            : isSelected
                              ? 'text-blue-800'
                              : 'text-slate-800'
                        }`}
                      >
                        {cell.day}
                      </span>

                      {dayEntries.length > 0 ? (
                        <WeatherIcon clima={dayEntries[0].climaManha} />
                      ) : (
                        canRegister && (
                          <Plus className="h-3.5 w-3.5 text-slate-300 opacity-0 transition-opacity group-hover:opacity-100" />
                        )
                      )}
                    </div>

                    <div className="mt-1 space-y-0.5 w-full">
                      {dayEntries.length > 0 ? (
                        <>
                          <p className="truncate text-[10px] font-semibold text-blue-800">
                            {dayEntries.length} {dayEntries.length === 1 ? 'registro' : 'registros'}
                          </p>
                          <p className="hidden sm:block truncate font-mono text-[10px] text-slate-500 tabular-nums">
                            {totalDayTeam} equipe
                          </p>
                        </>
                      ) : (
                        dayAbsences.length === 0 &&
                        dayStockOutputs.length === 0 && (
                          <span className="hidden sm:block text-[10px] text-slate-300 group-hover:text-slate-500">
                            + Inserir
                          </span>
                        )
                      )}
                      {dayAbsences.length > 0 && (
                        <span className="inline-flex max-w-full items-center gap-0.5 truncate rounded bg-rose-100 px-1 py-0.5 font-mono text-[9.5px] font-bold text-rose-800">
                          <UserX className="h-2.5 w-2.5 shrink-0" />
                          {dayAbsences.length} {dayAbsences.length === 1 ? 'falta' : 'faltas'}
                        </span>
                      )}
                      {dayStockOutputs.length > 0 && (
                        <span className="inline-flex max-w-full items-center gap-0.5 truncate rounded bg-emerald-100 px-1 py-0.5 font-mono text-[9.5px] font-bold text-emerald-900">
                          <PackageMinus className="h-2.5 w-2.5 shrink-0" />
                          {dayStockOutputs.length} {dayStockOutputs.length === 1 ? 'est.' : 'est.'}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Centered Modal with Selected Day Information floating above Calendar */}
          {selectedDate && !modalOpen && (
            <div
              className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/55 p-3 sm:p-5 backdrop-blur-[2px]"
              role="dialog"
              aria-modal="true"
              aria-label={`Informações do dia ${formatDateBR(selectedDate)}`}
              onClick={(e) => {
                if (e.target === e.currentTarget) setSelectedDate(null);
              }}
            >
              <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-slate-50 shadow-2xl">
                {/* Modal Header */}
                <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-5 py-4 shrink-0">
                  <div className="min-w-0">
                    <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500">
                      Diário de Obra · Dia selecionado
                    </p>
                    <h2 className="font-mono text-lg font-bold text-slate-900 tabular-nums">
                      {formatDateBR(selectedDate)}
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedDate(null)}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 shrink-0"
                    aria-label="Fechar janela do dia"
                    title="Fechar"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>

                {/* Modal Scrollable Body */}
                <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
                  {/* Action Strip */}
                  {(canConsumeEstoque || canRegister) && (
                    <div className="flex flex-wrap items-center justify-end gap-2">
                      {canConsumeEstoque && (
                        <button
                          type="button"
                          onClick={() => openStockModalForDate(selectedDate)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-900 hover:bg-emerald-100 whitespace-nowrap shrink-0"
                        >
                          <PackageMinus className="h-3.5 w-3.5 text-emerald-700" />
                          Consumo de Estoque
                        </button>
                      )}
                      {canRegister && (
                        <button
                          type="button"
                          onClick={() => openModalForDate(selectedDate)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-800 whitespace-nowrap shrink-0"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          Adicionar neste dia
                        </button>
                      )}
                    </div>
                  )}

            {/* Daily Stock Consumption Card for Selected Day */}
            <div
              id="sec-diario-estoque"
              className="rounded-xl border border-slate-200 bg-white overflow-hidden scroll-mt-20"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-900 px-4 py-3 text-white">
                <div className="flex items-center gap-2 min-w-0">
                  <Boxes className="h-4 w-4 text-emerald-400 shrink-0" />
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wide text-white">
                      Consumo de Estoque · {formatDateBR(selectedDate)}
                    </h3>
                    <p className="text-[11px] text-slate-300">
                      Aponte os materiais retirados do estoque neste dia, se utilizados
                    </p>
                  </div>
                </div>
                <span className="rounded-lg bg-slate-800 px-2.5 py-1 font-mono text-xs font-bold text-emerald-300 tabular-nums shrink-0">
                  {selectedDayStockOutputs.length}{' '}
                  {selectedDayStockOutputs.length === 1 ? 'baixa' : 'baixas'}
                </span>
              </div>

              <div className="p-4 space-y-3">
                {selectedDayStockOutputs.length > 0 ? (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      <span>Materiais consumidos neste dia</span>
                      {selectedDayStockValue > 0 && (
                        <span className="font-mono text-emerald-800 tabular-nums">
                          Custo est.: {formatCurrency(selectedDayStockValue)}
                        </span>
                      )}
                    </div>
                    <div className="max-h-56 space-y-2 overflow-y-auto pr-1">
                      {selectedDayStockOutputs.map((stk) => (
                        <div
                          key={`${stk.itemId}_${stk.movimentoId}`}
                          className="flex items-start justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50/50 px-3 py-2"
                        >
                          <div className="min-w-0 space-y-0.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-xs font-bold text-slate-900">
                                {stk.material}
                              </span>
                              <span className="rounded bg-emerald-700 px-1.5 py-0.5 font-mono text-[10.5px] font-bold text-white tabular-nums">
                                -{formatNumber(stk.quantidade)} {stk.unidade}
                              </span>
                              {stk.etapaId && (
                                <span className="rounded bg-blue-100 px-1.5 py-0.5 text-[10px] font-semibold text-blue-800">
                                  {getStageName(stk.etapaId)}
                                </span>
                              )}
                            </div>
                            <div className="flex flex-wrap items-center gap-x-2 text-[11px] text-slate-600">
                              {stk.observacao && <span>{stk.observacao}</span>}
                              {stk.custoUnitario > 0 && (
                                <span className="font-mono text-slate-500 tabular-nums">
                                  ({formatCurrency(stk.quantidade * stk.custoUnitario)})
                                </span>
                              )}
                            </div>
                          </div>

                          {canDeleteEntries && onDeleteEstoqueMovimento && (
                            <button
                              type="button"
                              onClick={() =>
                                onDeleteEstoqueMovimento(stk.itemId, stk.movimentoId)
                              }
                              className="rounded-md p-1 text-slate-400 hover:bg-rose-100 hover:text-rose-700 shrink-0"
                              title="Estornar consumo e devolver ao estoque"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <p className="rounded-lg border border-dashed border-slate-200 bg-slate-50/70 px-3 py-2.5 text-xs text-slate-600">
                    Nenhum consumo de estoque apontado em {formatDateBR(selectedDate)}.
                  </p>
                )}

                {canConsumeEstoque && (
                  <button
                    type="button"
                    onClick={() => openStockModalForDate(selectedDate)}
                    className="inline-flex w-full min-h-[40px] items-center justify-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-800 transition-colors"
                  >
                    <PackageMinus className="h-4 w-4" />
                    Registrar Consumo do Estoque neste Dia
                  </button>
                )}
              </div>
            </div>

            {/* Daily Absence (Faltas) Field & Registry for Selected Day */}
            <div
              id="sec-diario-faltas"
              className="rounded-xl border border-slate-200 bg-white overflow-hidden scroll-mt-20"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-900 px-4 py-3 text-white">
                <div className="flex items-center gap-2 min-w-0">
                  <UserX className="h-4 w-4 text-rose-400 shrink-0" />
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wide text-white">
                      Apontamento de Faltas · {formatDateBR(selectedDate)}
                    </h3>
                    <p className="text-[11px] text-slate-300">
                      Selecione funcionários cadastrados ou aponte manualmente quem faltou
                    </p>
                  </div>
                </div>
                <span className="rounded-lg bg-slate-800 px-2.5 py-1 font-mono text-xs font-bold text-rose-300 tabular-nums shrink-0">
                  {selectedDayAbsences.length} {selectedDayAbsences.length === 1 ? 'falta' : 'faltas'}
                </span>
              </div>

              <div className="p-4 space-y-4">
                {/* List of Absences on Selected Date */}
                {selectedDayAbsences.length > 0 ? (
                  <div className="space-y-2">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      Faltas registradas neste dia
                    </p>
                    <div className="max-h-56 space-y-2 overflow-y-auto pr-1">
                      {selectedDayAbsences.map((ab) => (
                        <div
                          key={ab.key}
                          className="flex items-start justify-between gap-2 rounded-lg border border-rose-200 bg-rose-50/50 px-3 py-2"
                        >
                          <div className="min-w-0 space-y-0.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-xs font-bold text-slate-900">{ab.nome}</span>
                              {ab.funcao && (
                                <span className="text-[11px] text-slate-600">· {ab.funcao}</span>
                              )}
                              <span
                                className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                                  ab.source === 'cadastrado'
                                    ? 'bg-blue-100 text-blue-800'
                                    : 'bg-amber-100 text-amber-800'
                                }`}
                              >
                                {ab.source === 'cadastrado' ? 'Cadastrado' : 'Manual'}
                              </span>
                              <span className="rounded bg-slate-900 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-white">
                                {ab.periodo === 'meio_periodo' ? 'Meio período' : 'Dia inteiro'}
                              </span>
                            </div>
                            {ab.motivo && (
                              <p className="text-[11px] text-slate-600">{ab.motivo}</p>
                            )}
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            {ab.source === 'manual' && canManageEquipe && onAddColaborador && (
                              <button
                                type="button"
                                onClick={() => handlePromoteManualToEquipe(ab, selectedDate)}
                                className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2 py-1 text-[10px] font-semibold text-blue-800 hover:bg-blue-100"
                                title="Salvar este colaborador na aba Equipe"
                              >
                                <UserPlus className="h-3 w-3" />
                                + Equipe
                              </button>
                            )}
                            {canDeleteEntries && (
                              <button
                                type="button"
                                onClick={() => handleRemoveDayAbsence(ab)}
                                className="rounded-md p-1 text-slate-400 hover:bg-rose-100 hover:text-rose-700"
                                title="Remover falta do dia"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <p className="rounded-lg border border-dashed border-slate-200 bg-slate-50/70 px-3 py-2.5 text-xs text-slate-600">
                    Nenhuma falta apontada em {formatDateBR(selectedDate)}.
                  </p>
                )}

                {/* Add New Absence Controls */}
                {canRegister && (
                  <div className="space-y-3 border-t border-slate-100 pt-3">
                    <div
                      className="grid grid-cols-2 rounded-xl bg-slate-900 p-1 text-xs font-semibold"
                      role="group"
                      aria-label="Modo de apontamento de falta"
                    >
                      <button
                        type="button"
                        onClick={() => setFaltaInputMode('cadastrados')}
                        className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-2 transition-colors ${
                          faltaInputMode === 'cadastrados'
                            ? 'bg-blue-600 text-white shadow-xs'
                            : 'text-slate-300 hover:text-white'
                        }`}
                      >
                        <UserCheck className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">Cadastrados ({colaboradores.length})</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setFaltaInputMode('manual')}
                        className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-2 transition-colors ${
                          faltaInputMode === 'manual'
                            ? 'bg-blue-600 text-white shadow-xs'
                            : 'text-slate-300 hover:text-white'
                        }`}
                      >
                        <UserPlus className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">Apontar Manual</span>
                      </button>
                    </div>

                    {faltaInputMode === 'cadastrados' ? (
                      colaboradores.length === 0 ? (
                        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-center space-y-2">
                          <p className="text-xs font-medium text-slate-700">
                            Nenhum funcionário ou colaborador cadastrado ainda nesta obra.
                          </p>
                          <button
                            type="button"
                            onClick={() => setFaltaInputMode('manual')}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                          >
                            <UserPlus className="h-3.5 w-3.5" />
                            Apontar Falta Manualmente
                          </button>
                        </div>
                      ) : (
                        <div className="space-y-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            {colaboradores.length > 4 && (
                              <div className="relative flex-1 min-w-[160px]">
                                <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                                <input
                                  type="text"
                                  value={colabSearch}
                                  onChange={(e) => setColabSearch(e.target.value)}
                                  placeholder="Buscar por nome ou função..."
                                  className="w-full rounded-lg border border-slate-200 pl-8 pr-2.5 py-1.5 text-xs focus:border-blue-600 focus:outline-none"
                                />
                              </div>
                            )}
                            {colaboradores.some((c) => c.status !== 'ativo') && (
                              <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-medium text-slate-600">
                                <input
                                  type="checkbox"
                                  checked={showInactiveColabs}
                                  onChange={(e) => setShowInactiveColabs(e.target.checked)}
                                  className="h-3.5 w-3.5 rounded border-slate-300 text-blue-700"
                                />
                                Mostrar inativos
                              </label>
                            )}
                          </div>

                          <div className="max-h-44 overflow-y-auto divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
                            {filteredColabsForSelected.length === 0 ? (
                              <p className="p-3 text-center text-xs text-slate-500">
                                Nenhum colaborador encontrado para o filtro.
                              </p>
                            ) : (
                              filteredColabsForSelected.map((col) => {
                                const alreadyAbsent = alreadyAbsentColabIdsForSelected.has(col.id);
                                const checked = alreadyAbsent || selectedColabIds.includes(col.id);
                                return (
                                  <label
                                    key={col.id}
                                    className={`flex items-center justify-between gap-2 px-3 py-2 text-xs transition-colors ${
                                      alreadyAbsent
                                        ? 'bg-rose-50/50 cursor-not-allowed'
                                        : checked
                                          ? 'bg-blue-50/70 cursor-pointer'
                                          : 'hover:bg-slate-50 cursor-pointer'
                                    }`}
                                  >
                                    <div className="flex items-center gap-2.5 min-w-0">
                                      <input
                                        type="checkbox"
                                        checked={checked}
                                        disabled={alreadyAbsent}
                                        onChange={() => toggleSelectedColab(col.id)}
                                        className="h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                                      />
                                      <div className="min-w-0">
                                        <p className="font-semibold text-slate-900 truncate">
                                          {col.nome}
                                        </p>
                                        <p className="text-[11px] text-slate-500 truncate">
                                          {col.funcao} ·{' '}
                                          {col.modalidade === 'contratado'
                                            ? 'Contratado'
                                            : col.modalidade === 'diarista'
                                              ? 'Diarista'
                                              : 'Empreita'}
                                        </p>
                                      </div>
                                    </div>
                                    {alreadyAbsent && (
                                      <span className="rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-bold text-rose-800 shrink-0">
                                        Já apontado
                                      </span>
                                    )}
                                  </label>
                                );
                              })
                            )}
                          </div>

                          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                            <div>
                              <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                                Período da Falta
                              </label>
                              <select
                                value={faltaPeriodo}
                                onChange={(e) =>
                                  setFaltaPeriodo(e.target.value as 'dia_inteiro' | 'meio_periodo')
                                }
                                className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs focus:border-blue-600 focus:outline-none"
                              >
                                <option value="dia_inteiro">Dia inteiro</option>
                                <option value="meio_periodo">Meio período</option>
                              </select>
                            </div>
                            <div>
                              <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                                Motivo (opcional)
                              </label>
                              <input
                                type="text"
                                value={faltaMotivo}
                                onChange={(e) => setFaltaMotivo(e.target.value)}
                                placeholder="Ex: Atestado, particular..."
                                className="w-full rounded-lg border border-slate-200 px-2.5 py-2 text-xs focus:border-blue-600 focus:outline-none"
                              />
                            </div>
                          </div>

                          <button
                            type="button"
                            disabled={selectedColabIds.length === 0}
                            onClick={handleAddRegisteredFaltasForSelectedDay}
                            className="inline-flex w-full min-h-[40px] items-center justify-center gap-1.5 rounded-xl bg-rose-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
                          >
                            <Check className="h-3.5 w-3.5" />
                            {selectedColabIds.length > 0
                              ? `Registrar ${selectedColabIds.length} falta(s) em ${formatDateBR(selectedDate)}`
                              : 'Selecione acima quem faltou'}
                          </button>
                        </div>
                      )
                    ) : (
                      <form onSubmit={handleAddManualFaltaForSelectedDay} className="space-y-2.5">
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                          <div>
                            <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                              Nome do Funcionário / Colaborador *
                            </label>
                            <input
                              type="text"
                              required
                              value={manualNome}
                              onChange={(e) => setManualNome(e.target.value)}
                              placeholder="Ex: Marcos Oliveira"
                              className="w-full rounded-lg border border-slate-200 px-2.5 py-2 text-xs focus:border-blue-600 focus:outline-none"
                            />
                          </div>
                          <div>
                            <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                              Função / Cargo (opcional)
                            </label>
                            <input
                              type="text"
                              value={manualFuncao}
                              onChange={(e) => setManualFuncao(e.target.value)}
                              placeholder="Ex: Pedreiro, Servente..."
                              className="w-full rounded-lg border border-slate-200 px-2.5 py-2 text-xs focus:border-blue-600 focus:outline-none"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                          <div>
                            <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                              Período da Falta
                            </label>
                            <select
                              value={faltaPeriodo}
                              onChange={(e) =>
                                setFaltaPeriodo(e.target.value as 'dia_inteiro' | 'meio_periodo')
                              }
                              className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs focus:border-blue-600 focus:outline-none"
                            >
                              <option value="dia_inteiro">Dia inteiro</option>
                              <option value="meio_periodo">Meio período</option>
                            </select>
                          </div>
                          <div>
                            <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                              Motivo (opcional)
                            </label>
                            <input
                              type="text"
                              value={faltaMotivo}
                              onChange={(e) => setFaltaMotivo(e.target.value)}
                              placeholder="Ex: Falta sem justificativa"
                              className="w-full rounded-lg border border-slate-200 px-2.5 py-2 text-xs focus:border-blue-600 focus:outline-none"
                            />
                          </div>
                        </div>

                        {canManageEquipe && onAddColaborador && (
                          <label className="inline-flex cursor-pointer items-center gap-2 text-[11px] font-medium text-slate-700">
                            <input
                              type="checkbox"
                              checked={manualSalvarNaEquipe}
                              onChange={(e) => setManualSalvarNaEquipe(e.target.checked)}
                              className="h-3.5 w-3.5 rounded border-slate-300 text-blue-700"
                            />
                            Também cadastrar este colaborador na aba Funcionários & Prestadores
                          </label>
                        )}

                        <button
                          type="submit"
                          className="inline-flex w-full min-h-[40px] items-center justify-center gap-1.5 rounded-xl bg-rose-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-rose-700 transition-colors"
                        >
                          <UserPlus className="h-3.5 w-3.5" />
                          Apontar Falta Manual em {formatDateBR(selectedDate)}
                        </button>
                      </form>
                    )}
                  </div>
                )}
              </div>
            </div>

            {selectedDayEntries.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-white py-12 px-6 text-center">
                <CalendarIcon className="h-9 w-9 text-slate-300 mb-3" />
                <p className="text-sm font-semibold text-slate-900">
                  Nenhuma informação lançada em {formatDateBR(selectedDate)}
                </p>
                <p className="mt-1 max-w-xs text-xs text-slate-500">
                  Clique abaixo para apontar clima, equipe em campo, metragem executada e ocorrências deste dia.
                </p>
                {canRegister && (
                  <button
                    type="button"
                    onClick={() => openModalForDate(selectedDate)}
                    className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Inserir Informações do Dia
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-4">
                {selectedDayEntries.map(renderEntryCard)}
              </div>
            )}
                </div>
              </div>
            </div>
          )}
        </>
      ) : project.diarios.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-white py-16 px-6 text-center">
          <CalendarIcon className="h-10 w-10 text-slate-300 mb-3" />
          <h2 className="text-base font-semibold text-slate-900">Nenhum diário de obra registrado</h2>
          <p className="mt-1 max-w-md text-xs text-slate-500">
            Selecione um dia no calendário ou clique no botão abaixo para criar o primeiro registro diário.
          </p>
          {canRegister && (
            <button
              type="button"
              onClick={() => openModalForDate(today)}
              className="mt-5 inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800"
            >
              <Plus className="h-3.5 w-3.5" />
              Registrar Primeiro RDO
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {project.diarios.map(renderEntryCard)}
        </div>
      )}

      {/* Modal New RDO for Clicked Day */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  {editingEntryId
                    ? `Alterar Apontamento — ${formatDateBR(data)}`
                    : `Diário de Obra — ${formatDateBR(data)}`}
                </h3>
                <p className="text-xs text-slate-500">
                  {editingEntryId
                    ? 'Atualize as informações registradas neste apontamento'
                    : 'Preencha as informações executadas nesta data'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setEditingEntryId(null);
                  setModalOpen(false);
                }}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4 p-6">
              <div className="space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Data</label>
                  <input
                    type="date"
                    required
                    value={data}
                    onChange={(e) => setData(e.target.value)}
                    className="w-full sm:max-w-[220px] rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="block text-xs font-medium text-slate-700">
                      Etapa(s) Vinculada(s)
                      <span className="ml-1.5 font-normal text-slate-500">
                        {selectedEtapaIds.length === 0
                          ? '(Geral da Obra — toque para selecionar uma ou mais)'
                          : `(${selectedEtapaIds.length} ${
                              selectedEtapaIds.length === 1 ? 'selecionada' : 'selecionadas'
                            })`}
                      </span>
                    </label>
                    {selectedEtapaIds.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setSelectedEtapaIds([])}
                        className="text-[11px] font-medium text-blue-700 hover:underline"
                      >
                        Limpar seleção
                      </button>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1.5 rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 max-h-40 overflow-y-auto">
                    <button
                      type="button"
                      onClick={() => setSelectedEtapaIds([])}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                        selectedEtapaIds.length === 0
                          ? 'border-blue-700 bg-blue-700 text-white'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {selectedEtapaIds.length === 0 && <Check className="h-3.5 w-3.5 shrink-0" />}
                      Geral da Obra
                    </button>
                    {project.etapas.map((etp) => {
                      const active = selectedEtapaIds.includes(etp.id);
                      return (
                        <button
                          key={etp.id}
                          type="button"
                          onClick={() => toggleEtapaSelection(etp.id)}
                          aria-pressed={active}
                          className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors text-left ${
                            active
                              ? 'border-blue-700 bg-blue-50 text-blue-900 ring-1 ring-blue-700'
                              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          {active && <Check className="h-3.5 w-3.5 shrink-0 text-blue-700" />}
                          <span>{etp.nome}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Clima Manhã</label>
                  <select
                    value={climaManha}
                    onChange={(e) =>
                      setClimaManha(e.target.value as 'Ensolarado' | 'Nublado' | 'Chuvoso')
                    }
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  >
                    <option value="Ensolarado">Ensolarado</option>
                    <option value="Nublado">Nublado</option>
                    <option value="Chuvoso">Chuvoso</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Clima Tarde</label>
                  <select
                    value={climaTarde}
                    onChange={(e) =>
                      setClimaTarde(e.target.value as 'Ensolarado' | 'Nublado' | 'Chuvoso')
                    }
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  >
                    <option value="Ensolarado">Ensolarado</option>
                    <option value="Nublado">Nublado</option>
                    <option value="Chuvoso">Chuvoso</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 min-[340px]:grid-cols-2 gap-3 sm:grid-cols-4">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Equipe Própria
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={efetivoProprio}
                    onChange={(e) => setEfetivoProprio(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Terceiros</label>
                  <input
                    type="number"
                    min="0"
                    value={efetivoTerceiro}
                    onChange={(e) => setEfetivoTerceiro(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Metragem do Dia
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={metragemDia}
                    onChange={(e) => setMetragemDia(e.target.value)}
                    placeholder="0,00"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Unidade</label>
                  <select
                    value={unidadeDia}
                    onChange={(e) => setUnidadeDia(e.target.value as UnitMeasure)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  >
                    {UNITS.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <p className="text-[11px] text-slate-500">
                Apontamento individual desta etapa no dia (não soma automaticamente com outras etapas).
              </p>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Atividades Executadas *
                </label>
                <textarea
                  rows={3}
                  required
                  value={atividades}
                  onChange={(e) => setAtividades(e.target.value)}
                  placeholder="Descreva os frentes de serviço executados neste dia..."
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Ocorrências / Impedimentos
                </label>
                <textarea
                  rows={2}
                  value={ocorrencias}
                  onChange={(e) => setOcorrencias(e.target.value)}
                  placeholder="Atraso de material, chuva, inspeção técnica..."
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Responsável pelo Registro
                </label>
                <input
                  type="text"
                  value={responsavel}
                  onChange={(e) => setResponsavel(e.target.value)}
                  placeholder="Nome do engenheiro ou mestre"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>

              {/* Absences (Faltas) Field Inside RDO Modal */}
              {canRegister && (
                <div className="rounded-xl border border-rose-200 bg-rose-50/40 p-3.5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <UserX className="h-4 w-4 text-rose-600 shrink-0" />
                      <div>
                        <p className="text-xs font-bold text-slate-900">
                          Apontamento de Faltas neste Dia ({formatDateBR(data)})
                        </p>
                        <p className="text-[11px] text-slate-600">
                          Opcional: marque quem faltou entre cadastrados ou informe manualmente
                        </p>
                      </div>
                    </div>
                    <span className="rounded-md bg-white border border-rose-200 px-2 py-0.5 font-mono text-[11px] font-bold text-rose-800">
                      {modalDateAbsences.length + modalSelectedColabIds.length + modalManualDrafts.length} falta(s)
                    </span>
                  </div>

                  {modalDateAbsences.length > 0 && (
                    <div className="flex max-h-40 flex-col gap-1.5 overflow-y-auto pr-1">
                      {modalDateAbsences.map((ab) => (
                        <div
                          key={ab.key}
                          className="flex items-center justify-between gap-2 rounded-md border border-rose-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-rose-900"
                        >
                          <div className="flex min-w-0 items-center gap-1.5">
                            <UserX className="h-3 w-3 text-rose-600 shrink-0" />
                            <span className="truncate font-semibold">{ab.nome}</span>
                            {ab.source === 'manual' && (
                              <span className="shrink-0 rounded bg-amber-100 px-1 text-[10px] font-semibold text-amber-800">
                                Manual
                              </span>
                            )}
                          </div>
                          <span className="shrink-0 text-rose-700">
                            {ab.periodo === 'meio_periodo' ? 'Meio período' : 'Dia inteiro'}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="grid grid-cols-2 rounded-lg bg-slate-900 p-1 text-[11px] font-semibold">
                    <button
                      type="button"
                      onClick={() => setModalFaltaMode('cadastrados')}
                      className={`rounded-md px-2 py-1.5 transition-colors ${
                        modalFaltaMode === 'cadastrados'
                          ? 'bg-blue-600 text-white'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      Cadastrados ({colaboradores.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setModalFaltaMode('manual')}
                      className={`rounded-md px-2 py-1.5 transition-colors ${
                        modalFaltaMode === 'manual'
                          ? 'bg-blue-600 text-white'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      Apontar Manualmente
                    </button>
                  </div>

                  {modalFaltaMode === 'cadastrados' ? (
                    colaboradores.length === 0 ? (
                      <p className="text-xs text-slate-600">
                        Sem funcionários cadastrados. Use a aba &ldquo;Apontar Manualmente&rdquo;.
                      </p>
                    ) : (
                      <div className="max-h-36 overflow-y-auto divide-y divide-slate-100 rounded-lg border border-slate-200 bg-white">
                        {colaboradores
                          .filter((c) => c.status === 'ativo')
                          .map((col) => {
                            const already = alreadyAbsentColabIdsForModal.has(col.id);
                            const checked = already || modalSelectedColabIds.includes(col.id);
                            return (
                              <label
                                key={col.id}
                                className={`flex items-center justify-between gap-2 px-3 py-1.5 text-xs ${
                                  already ? 'bg-rose-50/50 cursor-not-allowed' : 'cursor-pointer hover:bg-slate-50'
                                }`}
                              >
                                <span className="flex items-center gap-2 min-w-0">
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    disabled={already}
                                    onChange={() => toggleModalColab(col.id)}
                                    className="h-3.5 w-3.5 rounded border-slate-300 text-blue-700"
                                  />
                                  <span className="font-medium text-slate-900 truncate">{col.nome}</span>
                                  <span className="text-[11px] text-slate-500 truncate">
                                    ({col.funcao})
                                  </span>
                                </span>
                                {already && (
                                  <span className="text-[10px] font-bold text-rose-700">Já apontado</span>
                                )}
                              </label>
                            );
                          })}
                      </div>
                    )
                  ) : (
                    <div className="space-y-2">
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                        <input
                          type="text"
                          value={modalManualNome}
                          onChange={(e) => setModalManualNome(e.target.value)}
                          placeholder="Nome de quem faltou *"
                          className="sm:col-span-5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs focus:border-blue-600 focus:outline-none"
                        />
                        <input
                          type="text"
                          value={modalManualFuncao}
                          onChange={(e) => setModalManualFuncao(e.target.value)}
                          placeholder="Função (opcional)"
                          className="sm:col-span-4 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs focus:border-blue-600 focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={handleAddModalManualDraft}
                          disabled={!modalManualNome.trim()}
                          className="sm:col-span-3 inline-flex items-center justify-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-45"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          Incluir
                        </button>
                      </div>
                      {modalManualDrafts.length > 0 && (
                        <div className="flex max-h-40 flex-col gap-1.5 overflow-y-auto pr-1">
                          {modalManualDrafts.map((d) => (
                            <div
                              key={d.tempId}
                              className="flex items-center justify-between gap-2 rounded-md border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-[11px] font-medium text-amber-900"
                            >
                              <span className="truncate font-semibold">
                                {d.nome}
                                {d.funcao ? ` (${d.funcao})` : ''}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  setModalManualDrafts((prev) =>
                                    prev.filter((x) => x.tempId !== d.tempId)
                                  )
                                }
                                className="shrink-0 text-amber-700 hover:text-rose-700"
                                title="Remover falta"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <select
                      value={modalFaltaPeriodo}
                      onChange={(e) =>
                        setModalFaltaPeriodo(e.target.value as 'dia_inteiro' | 'meio_periodo')
                      }
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs focus:border-blue-600 focus:outline-none"
                    >
                      <option value="dia_inteiro">Período: Dia inteiro</option>
                      <option value="meio_periodo">Período: Meio período</option>
                    </select>
                    <input
                      type="text"
                      value={modalFaltaMotivo}
                      onChange={(e) => setModalFaltaMotivo(e.target.value)}
                      placeholder="Motivo da falta (opcional)"
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs focus:border-blue-600 focus:outline-none"
                    />
                  </div>
                </div>
              )}

              {/* Optional Stock Consumption Inside RDO Modal */}
              {canConsumeEstoque && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-3.5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <PackageMinus className="h-4 w-4 text-emerald-700 shrink-0" />
                      <div>
                        <p className="text-xs font-bold text-slate-900">
                          Consumo de Estoque neste Dia ({formatDateBR(data)})
                        </p>
                        <p className="text-[11px] text-slate-600">
                          Opcional: aponte materiais retirados do estoque se utilizados neste dia
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setModalStockExpanded((v) => !v)}
                      className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-bold transition-colors ${
                        modalStockExpanded
                          ? 'bg-slate-900 text-white'
                          : 'border border-emerald-300 bg-white text-emerald-900 hover:bg-emerald-100'
                      }`}
                    >
                      <PackageMinus className="h-3.5 w-3.5" />
                      {modalStockExpanded
                        ? 'Ocultar formulário'
                        : 'Consumir do Estoque (se utilizado)'}
                    </button>
                  </div>

                  {modalDateStockOutputs.length > 0 && (
                    <div className="flex max-h-40 flex-col gap-1.5 overflow-y-auto pr-1">
                      {modalDateStockOutputs.map((stk) => (
                        <div
                          key={`${stk.itemId}_${stk.movimentoId}`}
                          className="flex items-center justify-between gap-2 rounded-md border border-emerald-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-emerald-950"
                        >
                          <span className="truncate font-semibold">{stk.material}</span>
                          <span className="shrink-0 font-mono font-bold text-emerald-800 tabular-nums">
                            -{formatNumber(stk.quantidade)} {stk.unidade}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  {modalStockExpanded && (
                    estoqueItens.length === 0 ? (
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-dashed border-emerald-300 bg-white px-3 py-2.5 text-xs text-slate-600">
                        <span>Nenhum material cadastrado no estoque ainda.</span>
                        {onNavigateToEstoque && (
                          <button
                            type="button"
                            onClick={() => {
                              setModalOpen(false);
                              onNavigateToEstoque();
                            }}
                            className="inline-flex items-center gap-1 font-semibold text-blue-700 hover:underline"
                          >
                            Ir para Estoque
                            <ArrowRight className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    ) : (
                      <div className="space-y-2.5">
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                          <select
                            value={modalStockItemId}
                            onChange={(e) => setModalStockItemId(e.target.value)}
                            className="sm:col-span-6 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs focus:border-blue-600 focus:outline-none"
                          >
                            {estoqueItens.map((item) => (
                              <option key={item.id} value={item.id}>
                                {item.material} (Saldo: {formatNumber(getAvailableSaldoForItem(item.id))}{' '}
                                {item.unidade})
                              </option>
                            ))}
                          </select>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            max={getAvailableSaldoForItem(modalStockItemId) || undefined}
                            value={modalStockQty}
                            onChange={(e) => setModalStockQty(e.target.value)}
                            placeholder="Qtd usada"
                            className="sm:col-span-3 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs tabular-nums focus:border-blue-600 focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={handleAddModalStockDraft}
                            disabled={
                              !modalStockItemId ||
                              (Number(modalStockQty) || 0) <= 0 ||
                              (Number(modalStockQty) || 0) >
                                getAvailableSaldoForItem(modalStockItemId)
                            }
                            className="sm:col-span-3 inline-flex items-center justify-center gap-1 rounded-lg bg-emerald-700 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-45"
                          >
                            <Plus className="h-3.5 w-3.5" />
                            Incluir
                          </button>
                        </div>

                        <input
                          type="text"
                          value={modalStockObs}
                          onChange={(e) => setModalStockObs(e.target.value)}
                          placeholder="Observação do uso (ex: Concretagem da laje, reboco...)"
                          className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs focus:border-blue-600 focus:outline-none"
                        />

                        {modalStockDrafts.length > 0 && (
                          <div className="flex max-h-40 flex-col gap-1.5 overflow-y-auto pr-1">
                            {modalStockDrafts.map((d) => (
                              <div
                                key={d.tempId}
                                className="flex items-center justify-between gap-2 rounded-md border border-emerald-300 bg-white px-2.5 py-1.5 text-[11px] font-medium text-emerald-950"
                              >
                                <span className="truncate font-semibold">{d.material}</span>
                                <div className="flex shrink-0 items-center gap-2">
                                  <span className="font-mono font-bold text-emerald-800 tabular-nums">
                                    -{formatNumber(d.quantidade)} {d.unidade}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setModalStockDrafts((prev) =>
                                        prev.filter((x) => x.tempId !== d.tempId)
                                      )
                                    }
                                    className="text-emerald-700 hover:text-rose-700"
                                    title="Remover item"
                                  >
                                    <X className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )
                  )}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={() => {
                    setEditingEntryId(null);
                    setModalOpen(false);
                  }}
                  className="rounded-lg px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800"
                >
                  {editingEntryId ? 'Salvar Alterações' : 'Salvar Informações do Dia'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Daily Stock Consumption (Triggered from any Day / Card) */}
      {stockModalDate && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 bg-slate-900 px-6 py-4 text-white">
              <div className="flex items-center gap-2.5">
                <PackageMinus className="h-5 w-5 text-emerald-400 shrink-0" />
                <div>
                  <h3 className="text-base font-bold text-white">
                    Consumo de Estoque — {formatDateBR(stockModalDate)}
                  </h3>
                  <p className="text-xs text-slate-300">
                    Baixa automática no saldo do estoque da obra neste dia
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setStockModalDate(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-6 space-y-5">
              {stockModalDayOutputs.length > 0 && (
                <div className="space-y-2">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Consumos já registrados em {formatDateBR(stockModalDate)}
                  </p>
                  <div className="max-h-52 space-y-2 overflow-y-auto pr-1">
                    {stockModalDayOutputs.map((stk) => (
                      <div
                        key={`${stk.itemId}_${stk.movimentoId}`}
                        className="flex items-start justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50/50 px-3 py-2"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-xs font-bold text-slate-900">
                              {stk.material}
                            </span>
                            <span className="rounded bg-emerald-700 px-1.5 py-0.5 font-mono text-[10.5px] font-bold text-white tabular-nums">
                              -{formatNumber(stk.quantidade)} {stk.unidade}
                            </span>
                            {stk.etapaId && (
                              <span className="rounded bg-blue-100 px-1.5 py-0.5 text-[10px] font-semibold text-blue-800">
                                {getStageName(stk.etapaId)}
                              </span>
                            )}
                          </div>
                          {stk.observacao && (
                            <p className="text-[11px] text-slate-600">{stk.observacao}</p>
                          )}
                        </div>

                        {canDeleteEntries && onDeleteEstoqueMovimento && (
                          <button
                            type="button"
                            onClick={() =>
                              onDeleteEstoqueMovimento(stk.itemId, stk.movimentoId)
                            }
                            className="rounded-md p-1 text-slate-400 hover:bg-rose-100 hover:text-rose-700 shrink-0"
                            title="Estornar consumo e devolver ao estoque"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {estoqueItens.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50 px-5 py-8 text-center">
                  <Package className="h-9 w-9 text-slate-400 mb-2.5" />
                  <p className="text-sm font-semibold text-slate-900">
                    Nenhum item cadastrado no estoque
                  </p>
                  <p className="mt-1 text-xs text-slate-600 max-w-xs">
                    Cadastre os insumos na aba Controle de Estoque para registrar o consumo diário pelo Diário de Obra.
                  </p>
                  {onNavigateToEstoque && (
                    <button
                      type="button"
                      onClick={() => {
                        setStockModalDate(null);
                        onNavigateToEstoque();
                      }}
                      className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                    >
                      Ir para Controle de Estoque
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              ) : (
                <form onSubmit={handleSubmitStockModal} className="space-y-3.5">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Material do Estoque *
                    </label>
                    <select
                      required
                      value={stockFormItemId}
                      onChange={(e) => {
                        setStockFormItemId(e.target.value);
                        setStockFormError(null);
                      }}
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                    >
                      <option value="">Selecione um material...</option>
                      {estoqueItens.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.material} — Saldo: {formatNumber(item.quantidadeAtual)}{' '}
                          {item.unidade}
                        </option>
                      ))}
                    </select>
                  </div>

                  {(() => {
                    const selectedStockItem = estoqueItens.find(
                      (i) => i.id === stockFormItemId
                    );
                    const qtyPreview = Math.max(0, Number(stockFormQty) || 0);
                    const remainingPreview = selectedStockItem
                      ? Math.max(
                          0,
                          Math.round((selectedStockItem.quantidadeAtual - qtyPreview) * 100) /
                            100
                        )
                      : 0;

                    return (
                      <>
                        {selectedStockItem && (
                          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs">
                            <span className="text-slate-600">
                              Disponível:{' '}
                              <strong className="font-mono text-slate-900 tabular-nums">
                                {formatNumber(selectedStockItem.quantidadeAtual)}{' '}
                                {selectedStockItem.unidade}
                              </strong>
                            </span>
                            {qtyPreview > 0 && (
                              <span
                                className={`font-mono font-semibold tabular-nums ${
                                  remainingPreview <= selectedStockItem.estoqueMinimo
                                    ? 'text-amber-700'
                                    : 'text-emerald-800'
                                }`}
                              >
                                Restará: {formatNumber(remainingPreview)}{' '}
                                {selectedStockItem.unidade}
                              </span>
                            )}
                          </div>
                        )}

                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                          <div>
                            <label className="mb-1 block text-xs font-semibold text-slate-700">
                              Quantidade Utilizada{' '}
                              {selectedStockItem ? `(${selectedStockItem.unidade})` : ''} *
                            </label>
                            <input
                              type="number"
                              required
                              step="0.01"
                              min="0.01"
                              value={stockFormQty}
                              onChange={(e) => {
                                setStockFormQty(e.target.value);
                                setStockFormError(null);
                              }}
                              placeholder="0,00"
                              className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-sm tabular-nums focus:border-blue-600 focus:outline-none"
                            />
                          </div>
                          <div>
                            <label className="mb-1 block text-xs font-semibold text-slate-700">
                              Etapa Vinculada
                            </label>
                            <select
                              value={stockFormEtapaId}
                              onChange={(e) => setStockFormEtapaId(e.target.value)}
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
                      </>
                    );
                  })()}

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Observação / Frente de Serviço
                    </label>
                    <input
                      type="text"
                      value={stockFormObs}
                      onChange={(e) => setStockFormObs(e.target.value)}
                      placeholder="Ex: Concretagem pilares, assentamento piso térreo..."
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                    />
                  </div>

                  {stockFormError && (
                    <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800">
                      {stockFormError}
                    </p>
                  )}

                  <div className="flex items-center justify-end gap-2 border-t border-slate-200 pt-4">
                    <button
                      type="button"
                      onClick={() => setStockModalDate(null)}
                      className="rounded-lg px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100"
                    >
                      Fechar
                    </button>
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-800"
                    >
                      <PackageMinus className="h-3.5 w-3.5" />
                      Registrar Baixa no Estoque
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
