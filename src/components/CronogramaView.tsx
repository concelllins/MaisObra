import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Edit2,
  Flag,
  Layers,
  Maximize2,
  Minimize2,
  Play,
  Plus,
  RotateCcw,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import { Etapa, ObraProject, StageStatus, UnitMeasure } from '../types';
import { formatCurrency, formatDateBR, formatNumber, todayISO } from '../utils/format';
import { computeProjectViability } from '../utils/viability';
import { NavSignal } from '../utils/navTopics';

interface CronogramaViewProps {
  project: ObraProject;
  canEdit: boolean;
  canSeeFinance: boolean;
  navSignal?: NavSignal | null;
  onTopicSync?: (topicId: string) => void;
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

function parseISOUTC(iso?: string): number | null {
  if (!iso) return null;
  const clean = iso.slice(0, 10);
  const parts = clean.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) return null;
  return Date.UTC(parts[0], parts[1] - 1, parts[2]);
}

function diffDaysISO(startISO?: string, endISO?: string): number | null {
  const s = parseISOUTC(startISO);
  const e = parseISOUTC(endISO);
  if (s === null || e === null) return null;
  return Math.max(0, Math.round((e - s) / 86400000));
}

function computeStageDayCount(
  params: {
    status: StageStatus;
    dataInicio?: string;
    dataRealInicio?: string;
    dataRealFim?: string;
  },
  todayStr: string
): number | null {
  const startRef =
    params.dataRealInicio ||
    (params.dataRealFim || params.status !== 'nao_iniciada' ? params.dataInicio || '' : '');
  if (!startRef) return null;
  if (params.dataRealFim || params.status === 'concluida') {
    return diffDaysISO(startRef, params.dataRealFim || todayStr);
  }
  return diffDaysISO(startRef, todayStr);
}

function formatDaysLabel(days: number): string {
  return `${days} ${days === 1 ? 'dia' : 'dias'}`;
}

function roundTwo(value: number): number {
  return Math.round(value * 100) / 100;
}

interface VarianceIndicator {
  previsto: number;
  efetivo: number;
  diff: number;
  state: 'positive' | 'negative' | 'neutral';
  statusLabel: string;
}

function computeVarianceIndicator(previsto: number, efetivo: number): VarianceIndicator {
  const prev = roundTwo(Math.max(0, previsto));
  const efet = roundTwo(Math.max(0, efetivo));
  const diff = roundTwo(prev - efet);
  if (prev === 0 && efet === 0) {
    return {
      previsto: prev,
      efetivo: efet,
      diff: 0,
      state: 'neutral',
      statusLabel: 'Sem lançamento',
    };
  }
  if (diff >= 0) {
    return {
      previsto: prev,
      efetivo: efet,
      diff,
      state: 'positive',
      statusLabel: diff === 0 ? 'Positivo (No previsto)' : 'Positivo (Economia)',
    };
  }
  return {
    previsto: prev,
    efetivo: efet,
    diff,
    state: 'negative',
    statusLabel: 'Déficit Negativo',
  };
}

function formatSignedCurrency(diff: number): string {
  const abs = formatCurrency(Math.abs(diff));
  if (diff > 0) return `+${abs}`;
  if (diff < 0) return `-${abs}`;
  return abs;
}

function formatSignedDays(diff: number): string {
  const rounded = Math.round(diff);
  if (rounded > 0) return `+${rounded}d`;
  if (rounded < 0) return `-${Math.abs(rounded)}d`;
  return '0d';
}

const CHART_COLORS = [
  '#1d4ed8',
  '#047857',
  '#b45309',
  '#6d28d9',
  '#0e7490',
  '#be123c',
  '#2563eb',
  '#15803d',
  '#d97706',
  '#7c3aed',
  '#0284c7',
  '#e11d48',
  '#4338ca',
  '#0d9488',
  '#c2410c',
  '#4f46e5',
];

function describePieSlice(
  cx: number,
  cy: number,
  r: number,
  startAngleDeg: number,
  endAngleDeg: number
): string {
  const startRad = ((startAngleDeg - 90) * Math.PI) / 180;
  const endRad = ((endAngleDeg - 90) * Math.PI) / 180;
  const x1 = cx + r * Math.cos(startRad);
  const y1 = cy + r * Math.sin(startRad);
  const x2 = cx + r * Math.cos(endRad);
  const y2 = cy + r * Math.sin(endRad);
  const largeArcFlag = endAngleDeg - startAngleDeg > 180 ? 1 : 0;
  return `M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 ${largeArcFlag} 1 ${x2} ${y2} Z`;
}

export const CronogramaView: React.FC<CronogramaViewProps> = ({
  project,
  canEdit,
  canSeeFinance,
  navSignal,
  onTopicSync,
  onAddEtapa,
  onUpdateEtapa,
  onDeleteEtapa,
  onMoveEtapa,
  onLoadStandardEtapas,
}) => {
  const [viewMode, setViewMode] = useState<'ambos' | 'gantt' | 'tabela'>('ambos');
  const [statusFilter, setStatusFilter] = useState<'todas' | StageStatus>('todas');
  const [pieMetric, setPieMetric] = useState<'previsto' | 'real'>('previsto');
  const [hoveredChartStageId, setHoveredChartStageId] = useState<string | null>(null);
  const [maximizedEtapaId, setMaximizedEtapaId] = useState<string | null>(null);
  const [isTagEditing, setIsTagEditing] = useState(false);
  const [tagSavedFeedback, setTagSavedFeedback] = useState<string | null>(null);
  const [tagDraft, setTagDraft] = useState({
    nome: '',
    unidade: 'm²' as UnitMeasure,
    metragemPrevista: '',
    metragemExecutada: '',
    valorMaoDeObra: '',
    valorMaoDeObraEfetivo: '',
    valorMaterial: '',
    valorMaterialEfetivo: '',
    valorOutrosCustos: '',
    valorOrcado: '',
    tempoPrevistoDias: '',
    tempoEfetivoDias: '',
    dataInicio: '',
    dataFim: '',
    dataRealInicio: '',
    dataRealFim: '',
    responsavel: '',
    status: 'nao_iniciada' as StageStatus,
  });
  const [modalOpen, setModalOpen] = useState(false);
  const [editingEtapa, setEditingEtapa] = useState<Etapa | null>(null);
  const [confirmDeleteEtapa, setConfirmDeleteEtapa] = useState<Etapa | null>(null);

  // Modal Form fields
  const [nome, setNome] = useState('');
  const [unidade, setUnidade] = useState<UnitMeasure>('m²');
  const [metragemPrevista, setMetragemPrevista] = useState('');
  const [metragemExecutada, setMetragemExecutada] = useState('');
  const [valorMaoDeObra, setValorMaoDeObra] = useState('');
  const [valorMaoDeObraEfetivo, setValorMaoDeObraEfetivo] = useState('');
  const [valorMaterial, setValorMaterial] = useState('');
  const [valorMaterialEfetivo, setValorMaterialEfetivo] = useState('');
  const [valorOutrosCustos, setValorOutrosCustos] = useState('');
  const [valorOrcado, setValorOrcado] = useState('');
  const [tempoPrevistoDias, setTempoPrevistoDias] = useState('');
  const [tempoEfetivoDias, setTempoEfetivoDias] = useState('');
  const [dataInicio, setDataInicio] = useState(project.dataInicio || todayISO());
  const [dataFim, setDataFim] = useState(project.dataPrevisaoFim || todayISO());
  const [dataRealInicio, setDataRealInicio] = useState('');
  const [dataRealFim, setDataRealFim] = useState('');
  const [responsavel, setResponsavel] = useState('');
  const [status, setStatus] = useState<StageStatus>('nao_iniciada');

  const today = todayISO();

  const filteredEtapas = useMemo(() => {
    if (statusFilter === 'todas') return project.etapas;
    return project.etapas.filter((e) => e.status === statusFilter);
  }, [project.etapas, statusFilter]);

  useEffect(() => {
    if (maximizedEtapaId && !project.etapas.some((e) => e.id === maximizedEtapaId)) {
      setMaximizedEtapaId(null);
    }
  }, [project.etapas, maximizedEtapaId]);

  useEffect(() => {
    if (!maximizedEtapaId || modalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMaximizedEtapaId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [maximizedEtapaId, modalOpen]);

  const maximizedEtapa = useMemo(
    () => project.etapas.find((e) => e.id === maximizedEtapaId) ?? null,
    [project.etapas, maximizedEtapaId]
  );

  const maximizedNavList = useMemo(() => {
    if (!maximizedEtapa) return [];
    if (filteredEtapas.some((e) => e.id === maximizedEtapa.id)) return filteredEtapas;
    return project.etapas;
  }, [maximizedEtapa, filteredEtapas, project.etapas]);

  const maximizedIndex = useMemo(() => {
    if (!maximizedEtapa) return -1;
    return maximizedNavList.findIndex((e) => e.id === maximizedEtapa.id);
  }, [maximizedEtapa, maximizedNavList]);

  useEffect(() => {
    setIsTagEditing(false);
    setTagSavedFeedback(null);
  }, [maximizedEtapa?.id]);

  useEffect(() => {
    if (!navSignal) return;
    if (navSignal.type === 'stage') {
      if (project.etapas.some((e) => e.id === navSignal.value)) {
        setMaximizedEtapaId(navSignal.value);
        setIsTagEditing(false);
      }
    } else if (navSignal.type === 'view') {
      setMaximizedEtapaId(null);
      if (navSignal.value === 'ambos' || navSignal.value === 'gantt' || navSignal.value === 'tabela') {
        setViewMode(navSignal.value);
      }
      if (navSignal.value === 'ambos') {
        setStatusFilter('todas');
      }
    }
  }, [navSignal?.seq, project.etapas]);

  useEffect(() => {
    if (!onTopicSync) return;
    if (maximizedEtapaId) {
      onTopicSync(`stage:${maximizedEtapaId}`);
    } else {
      onTopicSync(`view:${viewMode}`);
    }
  }, [maximizedEtapaId, viewMode, onTopicSync]);

  const viabilityAnalysis = useMemo(() => computeProjectViability(project), [project]);
  const projectCostSummary = viabilityAnalysis;

  const viabilityStageMap = useMemo(
    () => new Map(viabilityAnalysis.stageRows.map((r) => [r.id, r])),
    [viabilityAnalysis.stageRows]
  );

  const getStageLaborValue = (etp: Etapa): number => {
    return viabilityStageMap.get(etp.id)?.maoDeObraOrcada ?? 0;
  };

  const getStageMaterialValue = (etp: Etapa): number => {
    return viabilityStageMap.get(etp.id)?.materialOrcado ?? 0;
  };

  const getStageOutrosValue = (etp: Etapa): number => {
    return viabilityStageMap.get(etp.id)?.outrosCustosEtapa ?? 0;
  };

  const getStageTotalValue = (etp: Etapa): number => {
    const mo = getStageLaborValue(etp);
    const mat = getStageMaterialValue(etp);
    if (mo > 0 || mat > 0) {
      return roundTwo(mo + mat);
    }
    return (
      viabilityStageMap.get(etp.id)?.custoTotalEtapaObra ??
      roundTwo(Math.max(0, etp.valorOrcado || 0))
    );
  };

  const getStageActualLaborValue = (etp: Etapa): number => {
    return roundTwo(Math.max(0, etp.valorMaoDeObraEfetivo ?? 0));
  };

  const getStageActualMaterialValue = (etp: Etapa): number => {
    return roundTwo(Math.max(0, etp.valorMaterialEfetivo ?? 0));
  };

  const getStageActualTotalValue = (etp: Etapa): number => {
    return roundTwo(getStageActualLaborValue(etp) + getStageActualMaterialValue(etp));
  };

  const getStagePlannedDaysValue = (etp: Etapa): number => {
    if (typeof etp.tempoPrevistoDias === 'number' && !Number.isNaN(etp.tempoPrevistoDias)) {
      return Math.max(0, Math.round(etp.tempoPrevistoDias));
    }
    return diffDaysISO(etp.dataInicio, etp.dataFim) ?? 0;
  };

  const getStageActualDaysValue = (etp: Etapa): number => {
    const counted = computeStageDayCount(etp, today);
    if (
      counted !== null &&
      (Boolean(etp.dataRealInicio) ||
        Boolean(etp.dataRealFim) ||
        etp.status !== 'nao_iniciada' ||
        typeof etp.tempoEfetivoDias !== 'number' ||
        etp.tempoEfetivoDias === 0)
    ) {
      return counted;
    }
    if (typeof etp.tempoEfetivoDias === 'number' && !Number.isNaN(etp.tempoEfetivoDias)) {
      return Math.max(0, Math.round(etp.tempoEfetivoDias));
    }
    return 0;
  };

  const prejuizoByStageMap = useMemo(() => {
    const map = new Map<string, number>();
    (project.perdas || []).forEach((p) => {
      if (!p.etapaId) return;
      const val = Math.max(0, Number(p.custoEstimado) || 0);
      if (val > 0) {
        map.set(p.etapaId, roundTwo((map.get(p.etapaId) ?? 0) + val));
      }
    });
    return map;
  }, [project.perdas]);

  const filteredFinanceTotals = useMemo(() => {
    return filteredEtapas.reduce(
      (acc, etp) => {
        const mo = getStageLaborValue(etp);
        const moEfetivo = getStageActualLaborValue(etp);
        const material = getStageMaterialValue(etp);
        const materialEfetivo = getStageActualMaterialValue(etp);
        const outros = getStageOutrosValue(etp);
        const prejuizo = prejuizoByStageMap.get(etp.id) ?? 0;
        const total = getStageTotalValue(etp);
        const plannedDays = getStagePlannedDaysValue(etp);
        const actualDays = getStageActualDaysValue(etp);
        return {
          mo: roundTwo(acc.mo + mo),
          moEfetivo: roundTwo(acc.moEfetivo + moEfetivo),
          material: roundTwo(acc.material + material),
          materialEfetivo: roundTwo(acc.materialEfetivo + materialEfetivo),
          outros: roundTwo(acc.outros + outros),
          prejuizo: roundTwo(acc.prejuizo + prejuizo),
          efetivo: roundTwo(acc.efetivo + mo + material + prejuizo),
          efetivoRealMoMat: roundTwo(acc.efetivoRealMoMat + moEfetivo + materialEfetivo),
          total: roundTwo(acc.total + total),
          plannedDays: acc.plannedDays + plannedDays,
          actualDays: acc.actualDays + actualDays,
        };
      },
      {
        mo: 0,
        moEfetivo: 0,
        material: 0,
        materialEfetivo: 0,
        outros: 0,
        prejuizo: 0,
        efetivo: 0,
        efetivoRealMoMat: 0,
        total: 0,
        plannedDays: 0,
        actualDays: 0,
      }
    );
  }, [filteredEtapas, viabilityStageMap, prejuizoByStageMap, today]);

  const handleStageFinancialUpdate = (
    etp: Etapa,
    field: 'maoDeObra' | 'material' | 'total',
    rawValue: string
  ) => {
    const parsed = roundTwo(Math.max(0, Number(rawValue.replace(',', '.')) || 0));
    const currentMo = getStageLaborValue(etp);
    const currentMat = getStageMaterialValue(etp);

    if (field === 'maoDeObra') {
      const hadAnyExplicitMo = viabilityAnalysis.stageRows.some((r) => r.hasExplicitMoOrcada);
      if (!hadAnyExplicitMo && viabilityAnalysis.maoDeObraOrcadaBase > 0) {
        project.etapas.forEach((sib) => {
          if (sib.id === etp.id) return;
          const sibRow = viabilityStageMap.get(sib.id);
          if (sibRow && sibRow.maoDeObraOrcada > 0) {
            onUpdateEtapa(sib.id, { valorMaoDeObra: sibRow.maoDeObraOrcada });
          }
        });
      }
      const nextTotal = roundTwo(parsed + currentMat);
      onUpdateEtapa(etp.id, {
        valorMaoDeObra: parsed,
        valorMaterial: typeof etp.valorMaterial === 'number' ? etp.valorMaterial : currentMat,
        valorOutrosCustos: 0,
        valorOrcado: nextTotal,
      });
    } else if (field === 'material') {
      const hadAnyExplicitMat = viabilityAnalysis.stageRows.some((r) => r.hasExplicitMatOrcado);
      if (!hadAnyExplicitMat && viabilityAnalysis.materialOrcadoBase > 0) {
        project.etapas.forEach((sib) => {
          if (sib.id === etp.id) return;
          const sibRow = viabilityStageMap.get(sib.id);
          if (sibRow && sibRow.materialOrcado > 0) {
            onUpdateEtapa(sib.id, { valorMaterial: sibRow.materialOrcado });
          }
        });
      }
      const nextTotal = roundTwo(currentMo + parsed);
      onUpdateEtapa(etp.id, {
        valorMaoDeObra: typeof etp.valorMaoDeObra === 'number' ? etp.valorMaoDeObra : currentMo,
        valorMaterial: parsed,
        valorOutrosCustos: 0,
        valorOrcado: nextTotal,
      });
    } else {
      const nextTotal = parsed;
      const sumParts = roundTwo(currentMo + currentMat);
      if (sumParts > 0 && nextTotal >= sumParts) {
        onUpdateEtapa(etp.id, {
          valorOrcado: nextTotal,
          valorMaoDeObra: currentMo,
          valorMaterial: currentMat,
          valorOutrosCustos: roundTwo(nextTotal - sumParts),
        });
      } else if (sumParts > 0 && nextTotal < sumParts) {
        const clampedMo = Math.min(currentMo, nextTotal);
        const clampedMat = roundTwo(Math.max(0, nextTotal - clampedMo));
        onUpdateEtapa(etp.id, {
          valorOrcado: nextTotal,
          valorMaoDeObra: clampedMo,
          valorMaterial: clampedMat,
          valorOutrosCustos: 0,
        });
      } else {
        onUpdateEtapa(etp.id, {
          valorOrcado: nextTotal,
        });
      }
    }
  };

  useEffect(() => {
    if (!maximizedEtapa) return;
    const moVal = getStageLaborValue(maximizedEtapa);
    const moEfetivoVal = getStageActualLaborValue(maximizedEtapa);
    const matVal = getStageMaterialValue(maximizedEtapa);
    const matEfetivoVal = getStageActualMaterialValue(maximizedEtapa);
    const outrosVal = getStageOutrosValue(maximizedEtapa);
    const totalVal = getStageTotalValue(maximizedEtapa);
    const plannedDaysVal = getStagePlannedDaysValue(maximizedEtapa);
    const actualDaysVal = getStageActualDaysValue(maximizedEtapa);
    setTagDraft({
      nome: maximizedEtapa.nome,
      unidade: maximizedEtapa.unidade,
      metragemPrevista: String(maximizedEtapa.metragemPrevista),
      metragemExecutada: String(maximizedEtapa.metragemExecutada),
      valorMaoDeObra: String(moVal),
      valorMaoDeObraEfetivo: String(moEfetivoVal),
      valorMaterial: String(matVal),
      valorMaterialEfetivo: String(matEfetivoVal),
      valorOutrosCustos: String(outrosVal),
      valorOrcado: String(totalVal),
      tempoPrevistoDias: String(plannedDaysVal),
      tempoEfetivoDias: String(actualDaysVal),
      dataInicio: maximizedEtapa.dataInicio,
      dataFim: maximizedEtapa.dataFim,
      dataRealInicio: maximizedEtapa.dataRealInicio || '',
      dataRealFim: maximizedEtapa.dataRealFim || '',
      responsavel: maximizedEtapa.responsavel,
      status: maximizedEtapa.status,
    });
  }, [maximizedEtapa]);

  const handleSaveMaximizedTag = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!maximizedEtapa || !canEdit) return;
    const prev = Math.max(0, Number(tagDraft.metragemPrevista) || 0);
    const exec = Math.max(0, Number(tagDraft.metragemExecutada) || 0);
    const moVal = roundTwo(Math.max(0, Number(tagDraft.valorMaoDeObra) || 0));
    const moEfetivoVal = roundTwo(Math.max(0, Number(tagDraft.valorMaoDeObraEfetivo) || 0));
    const matVal = roundTwo(Math.max(0, Number(tagDraft.valorMaterial) || 0));
    const matEfetivoVal = roundTwo(Math.max(0, Number(tagDraft.valorMaterialEfetivo) || 0));
    const totalVal = roundTwo(moVal + matVal);
    const plannedDaysVal = Math.max(0, Math.round(Number(tagDraft.tempoPrevistoDias) || 0));
    const actualDaysVal = Math.max(0, Math.round(Number(tagDraft.tempoEfetivoDias) || 0));

    let computedStatus = tagDraft.status;
    if (prev > 0 && exec >= prev && computedStatus !== 'concluida') {
      computedStatus = 'concluida';
    }
    const resolvedRealInicio =
      tagDraft.dataRealInicio ||
      (computedStatus !== 'nao_iniciada' ? tagDraft.dataInicio || today : '');
    const resolvedRealFim =
      tagDraft.dataRealFim || (computedStatus === 'concluida' ? today : '');
    const countedDays = computeStageDayCount(
      {
        status: computedStatus,
        dataInicio: tagDraft.dataInicio,
        dataRealInicio: resolvedRealInicio || undefined,
        dataRealFim: resolvedRealFim || undefined,
      },
      today
    );

    onUpdateEtapa(maximizedEtapa.id, {
      nome: tagDraft.nome.trim() || maximizedEtapa.nome,
      unidade: tagDraft.unidade,
      metragemPrevista: prev,
      metragemExecutada: exec,
      valorMaoDeObra: moVal,
      valorMaoDeObraEfetivo: moEfetivoVal,
      valorMaterial: matVal,
      valorMaterialEfetivo: matEfetivoVal,
      valorOutrosCustos: 0,
      valorOrcado: totalVal,
      tempoPrevistoDias: plannedDaysVal,
      tempoEfetivoDias:
        countedDays !== null && (resolvedRealInicio || resolvedRealFim || computedStatus !== 'nao_iniciada')
          ? countedDays
          : actualDaysVal,
      dataInicio: tagDraft.dataInicio,
      dataFim: tagDraft.dataFim,
      dataRealInicio: resolvedRealInicio || undefined,
      dataRealFim: resolvedRealFim || undefined,
      responsavel: tagDraft.responsavel.trim(),
      status: computedStatus,
    });
    setIsTagEditing(false);
    setTagSavedFeedback(maximizedEtapa.id);
    window.setTimeout(() => {
      setTagSavedFeedback((curr) => (curr === maximizedEtapa.id ? null : curr));
    }, 2500);
  };

  const openCreateModal = () => {
    const startDef = project.dataInicio || todayISO();
    const endDef = project.dataPrevisaoFim || todayISO();
    const defaultPlannedDays = diffDaysISO(startDef, endDef) ?? 0;
    setEditingEtapa(null);
    setNome('');
    setUnidade('m²');
    setMetragemPrevista('');
    setMetragemExecutada('0');
    setValorMaoDeObra('');
    setValorMaoDeObraEfetivo('0');
    setValorMaterial('');
    setValorMaterialEfetivo('0');
    setValorOutrosCustos('0');
    setValorOrcado('0');
    setTempoPrevistoDias(String(defaultPlannedDays));
    setTempoEfetivoDias('');
    setDataInicio(startDef);
    setDataFim(endDef);
    setDataRealInicio('');
    setDataRealFim('');
    setResponsavel('');
    setStatus('nao_iniciada');
    setModalOpen(true);
  };

  const openEditModal = (etp: Etapa) => {
    const moVal = getStageLaborValue(etp);
    const matVal = getStageMaterialValue(etp);
    setEditingEtapa(etp);
    setNome(etp.nome);
    setUnidade(etp.unidade);
    setMetragemPrevista(String(etp.metragemPrevista));
    setMetragemExecutada(String(etp.metragemExecutada));
    setValorMaoDeObra(String(moVal));
    setValorMaoDeObraEfetivo(String(getStageActualLaborValue(etp)));
    setValorMaterial(String(matVal));
    setValorMaterialEfetivo(String(getStageActualMaterialValue(etp)));
    setValorOutrosCustos('0');
    setValorOrcado(String(roundTwo(moVal + matVal)));
    setTempoPrevistoDias(String(getStagePlannedDaysValue(etp)));
    setTempoEfetivoDias(String(getStageActualDaysValue(etp)));
    setDataInicio(etp.dataInicio);
    setDataFim(etp.dataFim);
    setDataRealInicio(etp.dataRealInicio || '');
    setDataRealFim(etp.dataRealFim || '');
    setResponsavel(etp.responsavel);
    setStatus(etp.status);
    setModalOpen(true);
  };

  const handleSaveEtapa = (e: React.FormEvent) => {
    e.preventDefault();
    const prev = Math.max(0, Number(metragemPrevista) || 0);
    const exec = Math.max(0, Number(metragemExecutada) || 0);
    const moVal = roundTwo(Math.max(0, Number(valorMaoDeObra) || 0));
    const moEfetivoVal = roundTwo(Math.max(0, Number(valorMaoDeObraEfetivo) || 0));
    const matVal = roundTwo(Math.max(0, Number(valorMaterial) || 0));
    const matEfetivoVal = roundTwo(Math.max(0, Number(valorMaterialEfetivo) || 0));
    const totalVal = roundTwo(moVal + matVal);
    const plannedDaysVal = Math.max(0, Math.round(Number(tempoPrevistoDias) || 0));
    const manualActualDays = Math.max(0, Math.round(Number(tempoEfetivoDias) || 0));

    let computedStatus = status;
    if (prev > 0 && exec >= prev && status !== 'concluida') {
      computedStatus = 'concluida';
    }
    const resolvedRealInicio =
      dataRealInicio || (computedStatus !== 'nao_iniciada' ? dataInicio || today : '');
    const resolvedRealFim =
      dataRealFim || (computedStatus === 'concluida' ? today : '');
    const countedDays = computeStageDayCount(
      {
        status: computedStatus,
        dataInicio,
        dataRealInicio: resolvedRealInicio || undefined,
        dataRealFim: resolvedRealFim || undefined,
      },
      today
    );

    const payload: Omit<Etapa, 'id'> = {
      nome: nome.trim(),
      unidade,
      metragemPrevista: prev,
      metragemExecutada: exec,
      valorOrcado: totalVal,
      valorMaoDeObra: moVal,
      valorMaoDeObraEfetivo: moEfetivoVal,
      valorMaterial: matVal,
      valorMaterialEfetivo: matEfetivoVal,
      valorOutrosCustos: 0,
      tempoPrevistoDias: plannedDaysVal,
      tempoEfetivoDias:
        countedDays !== null && (resolvedRealInicio || resolvedRealFim || computedStatus !== 'nao_iniciada')
          ? countedDays
          : tempoEfetivoDias !== ''
            ? manualActualDays
            : undefined,
      percentualOrcamento: editingEtapa?.percentualOrcamento,
      dataInicio,
      dataFim,
      dataRealInicio: resolvedRealInicio || undefined,
      dataRealFim: resolvedRealFim || undefined,
      andamentoSemanal: editingEtapa?.andamentoSemanal,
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

  const stageTimeCharts = useMemo(() => {
    const items = filteredEtapas.map((etp, idx) => {
      const plannedDays = getStagePlannedDaysValue(etp);
      const actualDays = getStageActualDaysValue(etp);
      const pctExec =
        etp.metragemPrevista > 0
          ? Math.min(100, (etp.metragemExecutada / etp.metragemPrevista) * 100)
          : etp.status === 'concluida'
            ? 100
            : 0;
      const numMatch = etp.nome.match(/^(\d+)/);
      const shortCode = numMatch ? numMatch[1].padStart(2, '0') : String(idx + 1).padStart(2, '0');
      return {
        etp,
        idx,
        shortCode,
        plannedDays,
        actualDays,
        pctExec,
        color: CHART_COLORS[idx % CHART_COLORS.length],
      };
    });

    const rawMax = Math.max(10, ...items.map((i) => Math.max(i.plannedDays, i.actualDays)));
    const maxYDays = Math.ceil(rawMax / 10) * 10;

    const pieSource = items.map((item) => ({
      ...item,
      pieValue: pieMetric === 'previsto' ? item.plannedDays : item.actualDays,
    }));
    const pieTotal = pieSource.reduce((acc, item) => acc + item.pieValue, 0);

    let cursorAngle = 0;
    const pieSlices = pieSource
      .filter((item) => item.pieValue > 0)
      .map((item) => {
        const angleSpan = pieTotal > 0 ? (item.pieValue / pieTotal) * 360 : 0;
        const startAngle = cursorAngle;
        const endAngle = cursorAngle + angleSpan;
        cursorAngle = endAngle;
        return {
          ...item,
          startAngle,
          endAngle,
          pctOfTime: pieTotal > 0 ? (item.pieValue / pieTotal) * 100 : 0,
        };
      });

    return { items, maxYDays, pieTotal, pieSlices };
  }, [filteredEtapas, pieMetric, today]);

  const handleStatusChange = (etp: Etapa, nextStatus: StageStatus) => {
    const patch: Partial<Etapa> = { status: nextStatus };
    let nextRealInicio = etp.dataRealInicio;
    let nextRealFim = etp.dataRealFim;

    if (nextStatus === 'em_andamento' && !nextRealInicio) {
      nextRealInicio = today;
      patch.dataRealInicio = today;
    }
    if (nextStatus === 'concluida') {
      if (!nextRealInicio) {
        nextRealInicio = etp.dataInicio || today;
        patch.dataRealInicio = nextRealInicio;
      }
      if (!nextRealFim) {
        nextRealFim = today;
        patch.dataRealFim = nextRealFim;
      }
    }
    if (nextStatus !== 'concluida' && nextRealFim) {
      nextRealFim = undefined;
      patch.dataRealFim = undefined;
    }

    const countedDays = computeStageDayCount(
      {
        status: nextStatus,
        dataInicio: etp.dataInicio,
        dataRealInicio: nextRealInicio,
        dataRealFim: nextRealFim,
      },
      today
    );
    patch.tempoEfetivoDias = countedDays ?? 0;
    onUpdateEtapa(etp.id, patch);
  };

  const handleQuickMetragemChange = (etp: Etapa, newExecStr: string) => {
    const val = Math.max(0, Number(newExecStr) || 0);
    let nextStatus = etp.status;
    let nextRealInicio = etp.dataRealInicio;
    let nextRealFim = etp.dataRealFim;
    const patch: Partial<Etapa> = { metragemExecutada: val };
    if (etp.metragemPrevista > 0 && val >= etp.metragemPrevista) {
      nextStatus = 'concluida';
      if (!nextRealInicio) {
        nextRealInicio = etp.dataInicio || today;
        patch.dataRealInicio = nextRealInicio;
      }
      if (!nextRealFim) {
        nextRealFim = today;
        patch.dataRealFim = nextRealFim;
      }
    } else if (val > 0 && etp.status === 'nao_iniciada') {
      nextStatus = 'em_andamento';
      if (!nextRealInicio) {
        nextRealInicio = today;
        patch.dataRealInicio = nextRealInicio;
      }
    }
    patch.status = nextStatus;
    const countedDays = computeStageDayCount(
      {
        status: nextStatus,
        dataInicio: etp.dataInicio,
        dataRealInicio: nextRealInicio,
        dataRealFim: nextRealFim,
      },
      today
    );
    if (countedDays !== null) {
      patch.tempoEfetivoDias = countedDays;
    }
    onUpdateEtapa(etp.id, patch);
  };

  const handleStartStageNow = (etp: Etapa) => {
    const nextRealInicio = etp.dataRealInicio || today;
    const nextStatus = etp.status === 'nao_iniciada' ? 'em_andamento' : etp.status;
    const countedDays = computeStageDayCount(
      {
        status: nextStatus,
        dataInicio: etp.dataInicio,
        dataRealInicio: nextRealInicio,
        dataRealFim: undefined,
      },
      today
    );
    onUpdateEtapa(etp.id, {
      dataRealInicio: nextRealInicio,
      dataRealFim: undefined,
      status: nextStatus,
      tempoEfetivoDias: countedDays ?? 0,
    });
  };

  const handleFinishStageNow = (etp: Etapa) => {
    const nextRealInicio = etp.dataRealInicio || etp.dataInicio || today;
    const nextRealFim = today;
    const countedDays = computeStageDayCount(
      {
        status: 'concluida',
        dataInicio: etp.dataInicio,
        dataRealInicio: nextRealInicio,
        dataRealFim: nextRealFim,
      },
      today
    );
    const patch: Partial<Etapa> = {
      dataRealInicio: nextRealInicio,
      dataRealFim: nextRealFim,
      status: 'concluida',
      tempoEfetivoDias: countedDays ?? 0,
    };
    if (etp.metragemPrevista > 0 && etp.metragemExecutada < etp.metragemPrevista) {
      patch.metragemExecutada = etp.metragemPrevista;
    }
    onUpdateEtapa(etp.id, patch);
  };

  const handleReopenStage = (etp: Etapa) => {
    const countedDays = computeStageDayCount(
      {
        status: 'em_andamento',
        dataInicio: etp.dataInicio,
        dataRealInicio: etp.dataRealInicio,
        dataRealFim: undefined,
      },
      today
    );
    onUpdateEtapa(etp.id, {
      dataRealFim: undefined,
      status: 'em_andamento',
      tempoEfetivoDias: countedDays ?? 0,
    });
  };

  const getStageDayInfo = (etp: Etapa) => {
    const startRef =
      etp.dataRealInicio ||
      (etp.dataRealFim || etp.status !== 'nao_iniciada' ? etp.dataInicio : '');
    const plannedDays = diffDaysISO(etp.dataInicio, etp.dataFim);

    if (!startRef) {
      return {
        state: 'not_started' as const,
        activeDays: null,
        plannedDays,
        startRef: '',
        endRef: '',
      };
    }

    if (etp.dataRealFim || etp.status === 'concluida') {
      const endRef = etp.dataRealFim || today;
      return {
        state: 'finished' as const,
        activeDays: diffDaysISO(startRef, endRef),
        plannedDays,
        startRef,
        endRef,
      };
    }

    return {
      state: 'running' as const,
      activeDays: diffDaysISO(startRef, today),
      plannedDays,
      startRef,
      endRef: '',
    };
  };

  const goToAdjacentStage = (delta: -1 | 1) => {
    if (maximizedNavList.length <= 1 || maximizedIndex < 0) return;
    const nextIdx = (maximizedIndex + delta + maximizedNavList.length) % maximizedNavList.length;
    setMaximizedEtapaId(maximizedNavList[nextIdx].id);
  };

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Cronograma & Etapas Editáveis</h1>
          <p className="text-xs text-slate-500">
            {maximizedEtapa
              ? 'Modo ampliado da etapa — edite os parâmetros e acompanhe a contagem em dias'
              : 'Clique em qualquer tag de etapa para maximizar nesta aba, editar parâmetros e acompanhar os dias'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!maximizedEtapa && (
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
                  {mode === 'ambos'
                    ? 'Gráficos + Tabela'
                    : mode === 'gantt'
                      ? 'Gráficos de Tempo'
                      : 'Tabela'}
                </button>
              ))}
            </div>
          )}

          {canEdit && !maximizedEtapa && (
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

      {/* Filter Bar (shown when viewing tag grid) */}
      {!maximizedEtapa && (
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
      )}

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
      ) : maximizedEtapa ? (
        /* Maximized Stage Tag Workspace inside this tab */
        (() => {
          const dayInfo = getStageDayInfo(maximizedEtapa);
          const pct =
            maximizedEtapa.metragemPrevista > 0
              ? Math.min(
                  100,
                  (maximizedEtapa.metragemExecutada / maximizedEtapa.metragemPrevista) * 100
                )
              : maximizedEtapa.status === 'concluida'
                ? 100
                : 0;
          const remaining = Math.max(
            0,
            Math.round((maximizedEtapa.metragemPrevista - maximizedEtapa.metragemExecutada) * 100) /
              100
          );
          const isOverdue =
            maximizedEtapa.status === 'atrasada' ||
            (maximizedEtapa.dataFim &&
              maximizedEtapa.dataFim < today &&
              maximizedEtapa.status !== 'concluida');

          return (
            <section className="rounded-xl border border-blue-200 bg-white p-6 sm:p-8 space-y-8">
              {/* Maximized Top Navigation Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
                <button
                  type="button"
                  onClick={() => setMaximizedEtapaId(null)}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-100 whitespace-nowrap shrink-0"
                >
                  <ArrowLeft className="h-4 w-4 text-blue-700" />
                  Voltar para todas as tags
                </button>

                <div className="flex flex-wrap items-center gap-2">
                  {maximizedNavList.length > 1 && (
                    <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 p-1">
                      <button
                        type="button"
                        onClick={() => goToAdjacentStage(-1)}
                        className="inline-flex items-center gap-1 rounded-md px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-white whitespace-nowrap shrink-0"
                        title="Etapa anterior"
                      >
                        <ChevronLeft className="h-4 w-4" />
                        Anterior
                      </button>
                      <span className="px-3 font-mono text-xs font-semibold text-slate-600 tabular-nums whitespace-nowrap">
                        {maximizedIndex + 1} / {maximizedNavList.length}
                      </span>
                      <button
                        type="button"
                        onClick={() => goToAdjacentStage(1)}
                        className="inline-flex items-center gap-1 rounded-md px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-white whitespace-nowrap shrink-0"
                        title="Próxima etapa"
                      >
                        Próxima
                        <ChevronRight className="h-4 w-4" />
                      </button>
                    </div>
                  )}

                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => setIsTagEditing((curr) => !curr)}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                        isTagEditing
                          ? 'border-blue-700 bg-blue-50 text-blue-700'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <Edit2 className="h-4 w-4" />
                      {isTagEditing ? 'Fechar Alteração' : 'Alterar Etapa'}
                    </button>
                  )}

                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteEtapa(maximizedEtapa)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-xs font-semibold text-red-700 hover:bg-red-100 whitespace-nowrap shrink-0"
                    >
                      <Trash2 className="h-4 w-4" />
                      Excluir Etapa
                    </button>
                  )}

                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => handleSaveMaximizedTag()}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 whitespace-nowrap shrink-0"
                    >
                      <Save className="h-4 w-4" />
                      {tagSavedFeedback === maximizedEtapa.id ? 'Salvo!' : 'Salvar'}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setMaximizedEtapaId(null)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
                  >
                    <Minimize2 className="h-4 w-4" />
                    Minimizar
                  </button>
                </div>
              </div>

              {/* Inline Stage Editor inside Maximized Tag */}
              {canEdit && isTagEditing && (
                <form
                  onSubmit={handleSaveMaximizedTag}
                  className="rounded-xl border border-blue-200 bg-blue-50/40 p-5 space-y-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">
                        Editar Parâmetros da Etapa
                      </h3>
                      <p className="text-xs text-slate-600">
                        Altere os dados desta etapa diretamente na tag e clique em Salvar
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setIsTagEditing(false)}
                        className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                      >
                        Cancelar
                      </button>
                      <button
                        type="submit"
                        className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 whitespace-nowrap"
                      >
                        <Save className="h-3.5 w-3.5" />
                        Salvar
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    <div className="sm:col-span-2">
                      <label className="mb-1 block text-xs font-semibold text-slate-700">
                        Nome da Etapa *
                      </label>
                      <input
                        type="text"
                        required
                        value={tagDraft.nome}
                        onChange={(e) => setTagDraft((d) => ({ ...d, nome: e.target.value }))}
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">
                        Responsável / Equipe
                      </label>
                      <input
                        type="text"
                        value={tagDraft.responsavel}
                        onChange={(e) =>
                          setTagDraft((d) => ({ ...d, responsavel: e.target.value }))
                        }
                        placeholder="Ex: Equipe Mestre João"
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">
                        Situação
                      </label>
                      <select
                        value={tagDraft.status}
                        onChange={(e) =>
                          setTagDraft((d) => ({ ...d, status: e.target.value as StageStatus }))
                        }
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                      >
                        {Object.entries(STATUS_LABELS).map(([k, lbl]) => (
                          <option key={k} value={k}>
                            {lbl}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">
                        Unidade
                      </label>
                      <select
                        value={tagDraft.unidade}
                        onChange={(e) =>
                          setTagDraft((d) => ({ ...d, unidade: e.target.value as UnitMeasure }))
                        }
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
                      <label className="mb-1 block text-xs font-semibold text-slate-700">
                        Metragem Prevista
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        required
                        value={tagDraft.metragemPrevista}
                        onChange={(e) =>
                          setTagDraft((d) => ({ ...d, metragemPrevista: e.target.value }))
                        }
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-mono tabular-nums focus:border-blue-600 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">
                        Executada
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={tagDraft.metragemExecutada}
                        onChange={(e) =>
                          setTagDraft((d) => ({ ...d, metragemExecutada: e.target.value }))
                        }
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-mono tabular-nums focus:border-blue-600 focus:outline-none"
                      />
                    </div>

                    {canSeeFinance && (
                      <>
                        <div>
                          <label className="mb-1 block text-xs font-semibold text-slate-700">
                            Mão de Obra Prevista (R$)
                          </label>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            value={tagDraft.valorMaoDeObra}
                            onChange={(e) => {
                              const raw = e.target.value;
                              const nextMo = roundTwo(Math.max(0, Number(raw) || 0));
                              setTagDraft((d) => {
                                const matVal = roundTwo(Math.max(0, Number(d.valorMaterial) || 0));
                                const sumTotal = roundTwo(nextMo + matVal);
                                return {
                                  ...d,
                                  valorMaoDeObra: raw,
                                  valorOrcado: String(sumTotal),
                                };
                              });
                            }}
                            placeholder="0,00"
                            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-mono tabular-nums focus:border-blue-600 focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-xs font-semibold text-slate-700">
                            Mão de Obra Efetiva (R$)
                          </label>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            value={tagDraft.valorMaoDeObraEfetivo}
                            onChange={(e) =>
                              setTagDraft((d) => ({ ...d, valorMaoDeObraEfetivo: e.target.value }))
                            }
                            placeholder="0,00"
                            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-mono tabular-nums focus:border-blue-600 focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-xs font-semibold text-slate-700">
                            Material Previsto (R$)
                          </label>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            value={tagDraft.valorMaterial}
                            onChange={(e) => {
                              const raw = e.target.value;
                              const nextMat = roundTwo(Math.max(0, Number(raw) || 0));
                              setTagDraft((d) => {
                                const moVal = roundTwo(Math.max(0, Number(d.valorMaoDeObra) || 0));
                                const sumTotal = roundTwo(moVal + nextMat);
                                return {
                                  ...d,
                                  valorMaterial: raw,
                                  valorOrcado: String(sumTotal),
                                };
                              });
                            }}
                            placeholder="0,00"
                            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-mono tabular-nums focus:border-blue-600 focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-xs font-semibold text-slate-700">
                            Material Efetivo (R$)
                          </label>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            value={tagDraft.valorMaterialEfetivo}
                            onChange={(e) =>
                              setTagDraft((d) => ({ ...d, valorMaterialEfetivo: e.target.value }))
                            }
                            placeholder="0,00"
                            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-mono tabular-nums focus:border-blue-600 focus:outline-none"
                          />
                        </div>
                        <div className="rounded-lg border border-slate-200 bg-white px-3 py-2">
                          <span className="block text-[11px] font-medium text-slate-500">
                            Custo Previsto (MO + Mat.)
                          </span>
                          <span className="mt-0.5 block font-mono text-sm font-bold text-slate-900 tabular-nums">
                            {formatCurrency(
                              roundTwo(
                                (Number(tagDraft.valorMaoDeObra) || 0) +
                                  (Number(tagDraft.valorMaterial) || 0)
                              )
                            )}
                          </span>
                        </div>
                        <div className="rounded-lg border border-slate-200 bg-white px-3 py-2">
                          <span className="block text-[11px] font-medium text-slate-500">
                            Custo Efetivo (MO + Mat.)
                          </span>
                          <span className="mt-0.5 block font-mono text-sm font-bold text-slate-900 tabular-nums">
                            {formatCurrency(
                              roundTwo(
                                (Number(tagDraft.valorMaoDeObraEfetivo) || 0) +
                                  (Number(tagDraft.valorMaterialEfetivo) || 0)
                              )
                            )}
                          </span>
                        </div>
                      </>
                    )}

                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">
                        Tempo Previsto (dias)
                      </label>
                      <input
                        type="number"
                        step="1"
                        min="0"
                        value={tagDraft.tempoPrevistoDias}
                        onChange={(e) =>
                          setTagDraft((d) => ({ ...d, tempoPrevistoDias: e.target.value }))
                        }
                        placeholder="0"
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-mono tabular-nums focus:border-blue-600 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">
                        Tempo Efetivo (dias)
                      </label>
                      <input
                        type="number"
                        step="1"
                        min="0"
                        value={tagDraft.tempoEfetivoDias}
                        onChange={(e) =>
                          setTagDraft((d) => ({ ...d, tempoEfetivoDias: e.target.value }))
                        }
                        placeholder="0"
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-mono tabular-nums focus:border-blue-600 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">
                        Previsão Início
                      </label>
                      <input
                        type="date"
                        value={tagDraft.dataInicio}
                        onChange={(e) => {
                          const nextInicio = e.target.value;
                          setTagDraft((d) => {
                            const autoDays = diffDaysISO(nextInicio, d.dataFim);
                            const autoEfetivo = computeStageDayCount(
                              {
                                status: d.status,
                                dataInicio: nextInicio,
                                dataRealInicio: d.dataRealInicio || undefined,
                                dataRealFim: d.dataRealFim || undefined,
                              },
                              today
                            );
                            return {
                              ...d,
                              dataInicio: nextInicio,
                              tempoPrevistoDias:
                                autoDays !== null ? String(autoDays) : d.tempoPrevistoDias,
                              tempoEfetivoDias:
                                autoEfetivo !== null ? String(autoEfetivo) : d.tempoEfetivoDias,
                            };
                          });
                        }}
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm tabular-nums focus:border-blue-600 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">
                        Previsão Término
                      </label>
                      <input
                        type="date"
                        value={tagDraft.dataFim}
                        onChange={(e) => {
                          const nextFim = e.target.value;
                          setTagDraft((d) => {
                            const autoDays = diffDaysISO(d.dataInicio, nextFim);
                            return {
                              ...d,
                              dataFim: nextFim,
                              tempoPrevistoDias:
                                autoDays !== null ? String(autoDays) : d.tempoPrevistoDias,
                            };
                          });
                        }}
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm tabular-nums focus:border-blue-600 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">
                        Data Iniciada (Real)
                      </label>
                      <input
                        type="date"
                        value={tagDraft.dataRealInicio}
                        onChange={(e) => {
                          const nextRealStart = e.target.value;
                          setTagDraft((d) => {
                            const nextStatus =
                              nextRealStart && d.status === 'nao_iniciada'
                                ? 'em_andamento'
                                : d.status;
                            const autoEfetivo = computeStageDayCount(
                              {
                                status: nextStatus,
                                dataInicio: d.dataInicio,
                                dataRealInicio: nextRealStart || undefined,
                                dataRealFim: d.dataRealFim || undefined,
                              },
                              today
                            );
                            return {
                              ...d,
                              dataRealInicio: nextRealStart,
                              status: nextStatus,
                              tempoEfetivoDias: String(autoEfetivo ?? 0),
                            };
                          });
                        }}
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm tabular-nums focus:border-blue-600 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">
                        Data Acabada (Real)
                      </label>
                      <input
                        type="date"
                        value={tagDraft.dataRealFim}
                        onChange={(e) => {
                          const nextRealEnd = e.target.value;
                          setTagDraft((d) => {
                            const nextStatus = nextRealEnd
                              ? 'concluida'
                              : d.status === 'concluida'
                                ? 'em_andamento'
                                : d.status;
                            const autoEfetivo = computeStageDayCount(
                              {
                                status: nextStatus,
                                dataInicio: d.dataInicio,
                                dataRealInicio: d.dataRealInicio || undefined,
                                dataRealFim: nextRealEnd || undefined,
                              },
                              today
                            );
                            return {
                              ...d,
                              dataRealFim: nextRealEnd,
                              status: nextStatus,
                              tempoEfetivoDias: String(autoEfetivo ?? 0),
                            };
                          });
                        }}
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm tabular-nums focus:border-blue-600 focus:outline-none"
                      />
                    </div>
                  </div>
                </form>
              )}

              {/* Maximized Stage Hero Header */}
              <div className="space-y-4">
                <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-slate-500">
                      <span className="text-blue-700 font-semibold">
                        Etapa {maximizedIndex >= 0 ? maximizedIndex + 1 : 1} de {maximizedNavList.length || project.etapas.length}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{maximizedEtapa.responsavel || 'Sem responsável definido'}</span>
                      <span aria-hidden="true">·</span>
                      <span
                        className={`font-semibold ${
                          isOverdue
                            ? 'text-red-600'
                            : maximizedEtapa.status === 'concluida'
                              ? 'text-emerald-700'
                              : maximizedEtapa.status === 'em_andamento'
                                ? 'text-blue-700'
                                : 'text-slate-600'
                        }`}
                      >
                        {isOverdue && maximizedEtapa.status !== 'concluida'
                          ? 'Atrasada'
                          : STATUS_LABELS[maximizedEtapa.status]}
                      </span>
                    </div>

                    <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
                      {maximizedEtapa.nome}
                    </h2>
                  </div>

                  <div className="flex flex-wrap items-center gap-4">
                    {canEdit && (
                      <div>
                        <label className="sr-only" htmlFor="max-stage-status">
                          Situação da etapa
                        </label>
                        <select
                          id="max-stage-status"
                          value={maximizedEtapa.status}
                          onChange={(e) =>
                            handleStatusChange(maximizedEtapa, e.target.value as StageStatus)
                          }
                          className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-semibold text-slate-800 focus:border-blue-600 focus:outline-none"
                        >
                          {Object.entries(STATUS_LABELS).map(([k, lbl]) => (
                            <option key={k} value={k}>
                              {lbl}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    <div className="text-right">
                      <span className="block text-xs font-medium text-slate-500">
                        Avanço Físico
                      </span>
                      <span className="font-mono text-3xl sm:text-4xl font-bold text-blue-700 tabular-nums">
                        {formatNumber(pct, 1)}%
                      </span>
                    </div>
                  </div>
                </div>

                {/* High-Visibility Progress Bar */}
                <div className="h-3.5 w-full overflow-hidden rounded-full bg-slate-200">
                  <div
                    className={`h-full transition-all duration-300 ${
                      isOverdue
                        ? 'bg-red-600'
                        : maximizedEtapa.status === 'concluida'
                          ? 'bg-emerald-600'
                          : 'bg-blue-700'
                    }`}
                    style={{ width: `${pct}%` }}
                  />
                </div>

                {/* Clean Summary Strip (hairline divided, no card-in-card clutter) */}
                <div
                  className={`grid grid-cols-2 gap-4 border-y border-slate-200 py-4 ${
                    canSeeFinance ? 'sm:grid-cols-3 lg:grid-cols-6' : 'sm:grid-cols-4'
                  }`}
                >
                  <div>
                    <span className="block text-xs font-medium text-slate-500">Executado</span>
                    <span className="mt-0.5 block font-mono text-lg font-bold text-slate-900 tabular-nums">
                      {formatNumber(maximizedEtapa.metragemExecutada)} {maximizedEtapa.unidade}
                    </span>
                  </div>
                  <div>
                    <span className="block text-xs font-medium text-slate-500">Previsto</span>
                    <span className="mt-0.5 block font-mono text-lg font-bold text-slate-900 tabular-nums">
                      {formatNumber(maximizedEtapa.metragemPrevista)} {maximizedEtapa.unidade}
                    </span>
                  </div>
                  <div>
                    <span className="block text-xs font-medium text-slate-500">Saldo Restante</span>
                    <span className="mt-0.5 block font-mono text-lg font-bold text-slate-900 tabular-nums">
                      {formatNumber(remaining)} {maximizedEtapa.unidade}
                    </span>
                  </div>
                  {canSeeFinance ? (
                    <>
                      <div>
                        <span className="block text-xs font-medium text-slate-500">
                          Custo Previsto (MO + Mat.)
                        </span>
                        <span className="mt-0.5 block font-mono text-base font-bold text-blue-700 tabular-nums">
                          {formatCurrency(
                            roundTwo(
                              getStageLaborValue(maximizedEtapa) +
                                getStageMaterialValue(maximizedEtapa)
                            )
                          )}
                        </span>
                        <span className="block font-mono text-[11px] text-slate-500 tabular-nums">
                          MO: {formatCurrency(getStageLaborValue(maximizedEtapa))} · Mat:{' '}
                          {formatCurrency(getStageMaterialValue(maximizedEtapa))}
                        </span>
                      </div>
                      <div>
                        <span className="block text-xs font-medium text-slate-500">
                          Custo Efetivo (MO + Mat.)
                        </span>
                        <span className="mt-0.5 block font-mono text-base font-bold text-emerald-700 tabular-nums">
                          {formatCurrency(getStageActualTotalValue(maximizedEtapa))}
                        </span>
                        <span className="block font-mono text-[11px] text-slate-500 tabular-nums">
                          MO: {formatCurrency(getStageActualLaborValue(maximizedEtapa))} · Mat:{' '}
                          {formatCurrency(getStageActualMaterialValue(maximizedEtapa))}
                        </span>
                      </div>
                      <div>
                        <span className="block text-xs font-medium text-slate-500">
                          Tempo Efetivo / Prazo
                        </span>
                        <span className="mt-0.5 block font-mono text-base font-bold text-slate-900 tabular-nums">
                          {formatDaysLabel(getStageActualDaysValue(maximizedEtapa))}
                        </span>
                        <span className="block font-mono text-xs text-slate-500 tabular-nums">
                          {formatDateBR(maximizedEtapa.dataInicio)} –{' '}
                          {formatDateBR(maximizedEtapa.dataFim)}
                        </span>
                      </div>
                    </>
                  ) : (
                    <div>
                      <span className="block text-xs font-medium text-slate-500">
                        Prazo Previsto
                      </span>
                      <span className="mt-0.5 block font-mono text-base font-bold text-slate-900 tabular-nums">
                        {formatDateBR(maximizedEtapa.dataInicio)} –{' '}
                        {formatDateBR(maximizedEtapa.dataFim)}
                      </span>
                    </div>
                  )}
                </div>

                {/* Previsto x Efetivo e Indicador de Déficit da Etapa */}
                {(() => {
                  const moPrev = getStageLaborValue(maximizedEtapa);
                  const moEfet = getStageActualLaborValue(maximizedEtapa);
                  const matPrev = getStageMaterialValue(maximizedEtapa);
                  const matEfet = getStageActualMaterialValue(maximizedEtapa);
                  const totalPrev = roundTwo(moPrev + matPrev);
                  const totalEfet = roundTwo(moEfet + matEfet);
                  const tempoPrev = getStagePlannedDaysValue(maximizedEtapa);
                  const tempoEfet = getStageActualDaysValue(maximizedEtapa);

                  const moVar = computeVarianceIndicator(moPrev, moEfet);
                  const matVar = computeVarianceIndicator(matPrev, matEfet);
                  const totalVar = computeVarianceIndicator(totalPrev, totalEfet);
                  const timeVar = computeVarianceIndicator(tempoPrev, tempoEfet);

                  const toneClasses = (state: VarianceIndicator['state']) =>
                    state === 'positive'
                      ? 'text-emerald-700 bg-emerald-50 border-emerald-200'
                      : state === 'negative'
                        ? 'text-red-700 bg-red-50 border-red-200'
                        : 'text-slate-600 bg-slate-50 border-slate-200';

                  return (
                    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:p-5 space-y-4">
                      <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between border-b border-slate-200 pb-3">
                        <div>
                          <h3 className="text-sm font-bold text-slate-900">
                            Previsto × Efetivo e Indicador de Déficit
                          </h3>
                          <p className="text-xs text-slate-500">
                            Custo Previsto = MO Prevista + Material Previsto · Custo Efetivo = MO Efetiva + Material Efetivo · Tempo Efetivo = Contagem em dias da etapa.
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-3 text-xs tabular-nums">
                          {canSeeFinance && (
                            <span
                              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 font-mono font-bold ${toneClasses(totalVar.state)}`}
                            >
                              <span>Financeiro:</span>
                              <span>{formatSignedCurrency(totalVar.diff)}</span>
                              <span className="font-sans font-semibold">({totalVar.statusLabel})</span>
                            </span>
                          )}
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 font-mono font-bold ${toneClasses(timeVar.state)}`}
                          >
                            <span>Tempo:</span>
                            <span>{formatSignedDays(timeVar.diff)}</span>
                            <span className="font-sans font-semibold">({timeVar.statusLabel})</span>
                          </span>
                        </div>
                      </div>

                      {canSeeFinance && (
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 rounded-lg border border-slate-200 bg-white p-3.5 text-xs tabular-nums">
                          <div>
                            <span className="block text-[11px] font-medium text-slate-500">
                              Custo Previsto da Etapa (MO Prev. + Mat. Prev.)
                            </span>
                            <span className="mt-0.5 block font-mono text-base font-bold text-slate-900">
                              {formatCurrency(totalPrev)}
                            </span>
                          </div>
                          <div>
                            <span className="block text-[11px] font-medium text-slate-500">
                              Custo Efetivo da Etapa (MO Efet. + Mat. Efet.)
                            </span>
                            <span className="mt-0.5 block font-mono text-base font-bold text-slate-900">
                              {formatCurrency(totalEfet)}
                            </span>
                          </div>
                          <div>
                            <span className="block text-[11px] font-medium text-slate-500">
                              Déficit da Etapa (Previsto − Efetivo)
                            </span>
                            <span
                              className={`mt-0.5 block font-mono text-base font-bold ${
                                totalVar.state === 'positive'
                                  ? 'text-emerald-700'
                                  : totalVar.state === 'negative'
                                    ? 'text-red-700'
                                    : 'text-slate-500'
                              }`}
                            >
                              {totalVar.state === 'neutral'
                                ? '—'
                                : `${formatSignedCurrency(totalVar.diff)} (${totalVar.statusLabel})`}
                            </span>
                          </div>
                        </div>
                      )}

                      <div className={`grid grid-cols-1 gap-4 ${canSeeFinance ? 'md:grid-cols-3' : 'md:grid-cols-1'}`}>
                        {canSeeFinance && (
                          <>
                            {/* Mão de Obra Previsto vs Efetivo */}
                            <div className="rounded-lg border border-slate-200 bg-white p-3.5 space-y-2.5">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-bold text-slate-800">Mão de Obra (R$)</span>
                                <span
                                  className={`font-mono text-xs font-bold tabular-nums ${
                                    moVar.state === 'positive'
                                      ? 'text-emerald-700'
                                      : moVar.state === 'negative'
                                        ? 'text-red-700'
                                        : 'text-slate-500'
                                  }`}
                                >
                                  {moVar.state === 'neutral'
                                    ? '—'
                                    : `${formatSignedCurrency(moVar.diff)} · ${moVar.statusLabel}`}
                                </span>
                              </div>
                              <div className="grid grid-cols-2 gap-2">
                                <div>
                                  <label className="mb-1 block text-[11px] font-medium text-slate-500">
                                    Previsto
                                  </label>
                                  {canEdit ? (
                                    <input
                                      type="number"
                                      step="0.01"
                                      min="0"
                                      value={moPrev}
                                      onChange={(e) =>
                                        handleStageFinancialUpdate(
                                          maximizedEtapa,
                                          'maoDeObra',
                                          e.target.value
                                        )
                                      }
                                      className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-mono font-semibold text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none"
                                    />
                                  ) : (
                                    <p className="font-mono text-sm font-bold text-slate-900 tabular-nums">
                                      {formatCurrency(moPrev)}
                                    </p>
                                  )}
                                </div>
                                <div>
                                  <label className="mb-1 block text-[11px] font-medium text-slate-500">
                                    Efetivo
                                  </label>
                                  {canEdit ? (
                                    <input
                                      type="number"
                                      step="0.01"
                                      min="0"
                                      value={moEfet}
                                      onChange={(e) =>
                                        onUpdateEtapa(maximizedEtapa.id, {
                                          valorMaoDeObraEfetivo: roundTwo(
                                            Math.max(0, Number(e.target.value.replace(',', '.')) || 0)
                                          ),
                                        })
                                      }
                                      className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-mono font-semibold text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none"
                                    />
                                  ) : (
                                    <p className="font-mono text-sm font-bold text-slate-900 tabular-nums">
                                      {formatCurrency(moEfet)}
                                    </p>
                                  )}
                                </div>
                              </div>
                            </div>

                            {/* Material Previsto vs Efetivo */}
                            <div className="rounded-lg border border-slate-200 bg-white p-3.5 space-y-2.5">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-bold text-slate-800">Material (R$)</span>
                                <span
                                  className={`font-mono text-xs font-bold tabular-nums ${
                                    matVar.state === 'positive'
                                      ? 'text-emerald-700'
                                      : matVar.state === 'negative'
                                        ? 'text-red-700'
                                        : 'text-slate-500'
                                  }`}
                                >
                                  {matVar.state === 'neutral'
                                    ? '—'
                                    : `${formatSignedCurrency(matVar.diff)} · ${matVar.statusLabel}`}
                                </span>
                              </div>
                              <div className="grid grid-cols-2 gap-2">
                                <div>
                                  <label className="mb-1 block text-[11px] font-medium text-slate-500">
                                    Previsto
                                  </label>
                                  {canEdit ? (
                                    <input
                                      type="number"
                                      step="0.01"
                                      min="0"
                                      value={matPrev}
                                      onChange={(e) =>
                                        handleStageFinancialUpdate(
                                          maximizedEtapa,
                                          'material',
                                          e.target.value
                                        )
                                      }
                                      className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-mono font-semibold text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none"
                                    />
                                  ) : (
                                    <p className="font-mono text-sm font-bold text-slate-900 tabular-nums">
                                      {formatCurrency(matPrev)}
                                    </p>
                                  )}
                                </div>
                                <div>
                                  <label className="mb-1 block text-[11px] font-medium text-slate-500">
                                    Efetivo
                                  </label>
                                  {canEdit ? (
                                    <input
                                      type="number"
                                      step="0.01"
                                      min="0"
                                      value={matEfet}
                                      onChange={(e) =>
                                        onUpdateEtapa(maximizedEtapa.id, {
                                          valorMaterialEfetivo: roundTwo(
                                            Math.max(0, Number(e.target.value.replace(',', '.')) || 0)
                                          ),
                                        })
                                      }
                                      className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-mono font-semibold text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none"
                                    />
                                  ) : (
                                    <p className="font-mono text-sm font-bold text-slate-900 tabular-nums">
                                      {formatCurrency(matEfet)}
                                    </p>
                                  )}
                                </div>
                              </div>
                            </div>
                          </>
                        )}

                        {/* Tempo Previsto vs Efetivo */}
                        <div className="rounded-lg border border-slate-200 bg-white p-3.5 space-y-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-slate-800">Tempo (dias)</span>
                            <span
                              className={`font-mono text-xs font-bold tabular-nums ${
                                timeVar.state === 'positive'
                                  ? 'text-emerald-700'
                                  : timeVar.state === 'negative'
                                    ? 'text-red-700'
                                    : 'text-slate-500'
                              }`}
                            >
                              {timeVar.state === 'neutral'
                                ? '—'
                                : `${formatSignedDays(timeVar.diff)} · ${timeVar.statusLabel}`}
                            </span>
                          </div>
                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <label className="mb-1 block text-[11px] font-medium text-slate-500">
                                Tempo Previsto (d)
                              </label>
                              {canEdit ? (
                                <input
                                  type="number"
                                  step="1"
                                  min="0"
                                  value={tempoPrev}
                                  onChange={(e) =>
                                    onUpdateEtapa(maximizedEtapa.id, {
                                      tempoPrevistoDias: Math.max(
                                        0,
                                        Math.round(Number(e.target.value) || 0)
                                      ),
                                    })
                                  }
                                  className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-mono font-semibold text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none"
                                />
                              ) : (
                                <p className="font-mono text-sm font-bold text-slate-900 tabular-nums">
                                  {formatDaysLabel(tempoPrev)}
                                </p>
                              )}
                            </div>
                            <div>
                              <label className="mb-1 block text-[11px] font-medium text-slate-500">
                                Tempo Efetivo (d)
                              </label>
                              {canEdit ? (
                                <input
                                  type="number"
                                  step="1"
                                  min="0"
                                  value={tempoEfet}
                                  onChange={(e) =>
                                    onUpdateEtapa(maximizedEtapa.id, {
                                      tempoEfetivoDias: Math.max(
                                        0,
                                        Math.round(Number(e.target.value) || 0)
                                      ),
                                    })
                                  }
                                  className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-mono font-semibold text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none"
                                />
                              ) : (
                                <p className="font-mono text-sm font-bold text-slate-900 tabular-nums">
                                  {formatDaysLabel(tempoEfet)}
                                </p>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })()}
              </div>

              {/* Day Counter Parameters Section */}
              <div className="space-y-5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Clock className="h-5 w-5 text-blue-700 shrink-0" />
                    <h3 className="text-base font-bold text-slate-900">
                      Contagem em Dias da Etapa
                    </h3>
                  </div>
                  <span
                    className={`text-sm font-semibold ${
                      dayInfo.state === 'finished'
                        ? 'text-emerald-700'
                        : dayInfo.state === 'running'
                          ? 'text-blue-700'
                          : 'text-slate-500'
                    }`}
                  >
                    {dayInfo.state === 'finished'
                      ? 'Finalizada'
                      : dayInfo.state === 'running'
                        ? 'Contagem Ativa'
                        : 'Não iniciada'}
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-center">
                  <div className="rounded-xl bg-slate-50 p-5 space-y-1.5 border border-slate-200 lg:col-span-5">
                    <p className="font-mono text-4xl font-bold text-slate-900 tabular-nums">
                      {dayInfo.activeDays !== null ? formatDaysLabel(dayInfo.activeDays) : '0 dias'}
                    </p>
                    <p className="text-sm text-slate-600 tabular-nums">
                      {dayInfo.state === 'finished'
                        ? `Da data iniciada (${formatDateBR(dayInfo.startRef)}) até a data acabada (${formatDateBR(dayInfo.endRef)})`
                        : dayInfo.state === 'running'
                          ? `Contando desde ${formatDateBR(dayInfo.startRef)} até hoje (${formatDateBR(today)})`
                          : `Inicie a etapa para ativar a contagem diária (prazo previsto: ${
                              dayInfo.plannedDays !== null
                                ? formatDaysLabel(dayInfo.plannedDays)
                                : '—'
                            })`}
                    </p>
                  </div>

                  <div className="space-y-4 lg:col-span-7">
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div>
                        <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                          Data Iniciada
                        </label>
                        <input
                          type="date"
                          disabled={!canEdit}
                          value={maximizedEtapa.dataRealInicio || ''}
                          onChange={(e) => {
                            const nextStart = e.target.value;
                            const nextStatus =
                              nextStart && maximizedEtapa.status === 'nao_iniciada'
                                ? 'em_andamento'
                                : maximizedEtapa.status;
                            const countedDays = computeStageDayCount(
                              {
                                status: nextStatus,
                                dataInicio: maximizedEtapa.dataInicio,
                                dataRealInicio: nextStart || undefined,
                                dataRealFim: maximizedEtapa.dataRealFim,
                              },
                              today
                            );
                            onUpdateEtapa(maximizedEtapa.id, {
                              dataRealInicio: nextStart || undefined,
                              status: nextStatus,
                              tempoEfetivoDias: countedDays ?? 0,
                            });
                          }}
                          className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm tabular-nums focus:border-blue-600 focus:outline-none disabled:opacity-60"
                        />
                      </div>
                      <div>
                        <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                          Data Acabada
                        </label>
                        <input
                          type="date"
                          disabled={!canEdit}
                          value={maximizedEtapa.dataRealFim || ''}
                          onChange={(e) => {
                            const nextEnd = e.target.value;
                            const nextStatus = nextEnd
                              ? 'concluida'
                              : maximizedEtapa.status === 'concluida'
                                ? 'em_andamento'
                                : maximizedEtapa.status;
                            const countedDays = computeStageDayCount(
                              {
                                status: nextStatus,
                                dataInicio: maximizedEtapa.dataInicio,
                                dataRealInicio: maximizedEtapa.dataRealInicio,
                                dataRealFim: nextEnd || undefined,
                              },
                              today
                            );
                            onUpdateEtapa(maximizedEtapa.id, {
                              dataRealFim: nextEnd || undefined,
                              status: nextStatus,
                              tempoEfetivoDias: countedDays ?? 0,
                            });
                          }}
                          className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm tabular-nums focus:border-blue-600 focus:outline-none disabled:opacity-60"
                        />
                      </div>
                    </div>

                    {canEdit && (
                      <div className="flex flex-wrap items-center gap-2.5">
                        {!maximizedEtapa.dataRealInicio && (
                          <button
                            type="button"
                            onClick={() => handleStartStageNow(maximizedEtapa)}
                            className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 whitespace-nowrap"
                          >
                            <Play className="h-4 w-4" />
                            Ativar Contagem Hoje
                          </button>
                        )}
                        {maximizedEtapa.dataRealInicio && !maximizedEtapa.dataRealFim && (
                          <button
                            type="button"
                            onClick={() => handleFinishStageNow(maximizedEtapa)}
                            className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800 whitespace-nowrap"
                          >
                            <Flag className="h-4 w-4" />
                            Finalizar Etapa Hoje
                          </button>
                        )}
                        {maximizedEtapa.dataRealFim && (
                          <button
                            type="button"
                            onClick={() => handleReopenStage(maximizedEtapa)}
                            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                          >
                            <RotateCcw className="h-4 w-4" />
                            Reabrir Contagem
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleSaveMaximizedTag()}
                          className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 whitespace-nowrap"
                        >
                          <Save className="h-4 w-4" />
                          {tagSavedFeedback === maximizedEtapa.id ? 'Salvo!' : 'Salvar'}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </section>
          );
        })()
      ) : (
        <>
          {/* Clickable Stage Tags Section */}
          <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
            <div className="flex flex-col gap-3 border-b border-slate-100 pb-4">
              <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">
                    Tags das Etapas — Metragem, Mão de Obra, Total e Contagem em Dias
                  </h2>
                  <p className="text-xs text-slate-500">
                    Clique em qualquer tag abaixo para maximizá-la nesta aba, editar metragem, mão de obra, total (MO + material) e acompanhar os dias
                  </p>
                </div>
                <span className="font-mono text-xs font-semibold text-slate-600 tabular-nums shrink-0">
                  {filteredEtapas.length} {filteredEtapas.length === 1 ? 'etapa' : 'etapas'}
                </span>
              </div>

              {canSeeFinance && (
                <div className="grid grid-cols-1 gap-3 border-t border-slate-100 pt-3 sm:grid-cols-2 lg:grid-cols-4">
                  <div>
                    <span className="block text-[11px] font-medium text-slate-500">
                      Mão de Obra (Prev. / Efet.)
                    </span>
                    <span className="font-mono text-sm font-bold text-blue-700 tabular-nums">
                      {formatCurrency(filteredFinanceTotals.mo)}
                    </span>
                    <span className="block font-mono text-[10px] text-slate-500 tabular-nums">
                      Efetiva: {formatCurrency(filteredFinanceTotals.moEfetivo)}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[11px] font-medium text-slate-500">
                      Material (Prev. / Efet.)
                    </span>
                    <span className="font-mono text-sm font-bold text-emerald-700 tabular-nums">
                      {formatCurrency(filteredFinanceTotals.material)}
                    </span>
                    <span className="block font-mono text-[10px] text-slate-500 tabular-nums">
                      Efetivo: {formatCurrency(filteredFinanceTotals.materialEfetivo)}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[11px] font-medium text-slate-500">
                      Custo Previsto (MO + Material)
                    </span>
                    <span className="font-mono text-sm font-bold text-slate-900 tabular-nums">
                      {formatCurrency(
                        roundTwo(filteredFinanceTotals.mo + filteredFinanceTotals.material)
                      )}
                    </span>
                    <span className="block font-mono text-[10px] text-slate-500 tabular-nums">
                      MO Prevista + Material Previsto
                    </span>
                  </div>
                  <div>
                    <span className="block text-[11px] font-medium text-slate-500">
                      Custo Efetivo (MO + Material)
                    </span>
                    {(() => {
                      const prevTotal = roundTwo(
                        filteredFinanceTotals.mo + filteredFinanceTotals.material
                      );
                      const efetTotal = filteredFinanceTotals.efetivoRealMoMat;
                      const totalVar = computeVarianceIndicator(prevTotal, efetTotal);
                      return (
                        <>
                          <span
                            className={`font-mono text-sm font-bold tabular-nums ${
                              totalVar.state === 'negative' ? 'text-red-700' : 'text-slate-900'
                            }`}
                          >
                            {formatCurrency(efetTotal)}
                          </span>
                          <span
                            className={`block font-mono text-[10px] font-bold tabular-nums ${
                              totalVar.state === 'positive'
                                ? 'text-emerald-700'
                                : totalVar.state === 'negative'
                                  ? 'text-red-700'
                                  : 'text-slate-500'
                            }`}
                          >
                            {totalVar.state === 'neutral'
                              ? 'MO Efetiva + Material Efetivo'
                              : `Déficit: ${formatSignedCurrency(totalVar.diff)} (${totalVar.statusLabel})`}
                          </span>
                        </>
                      );
                    })()}
                  </div>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {filteredEtapas.map((etp) => {
                const pct =
                  etp.metragemPrevista > 0
                    ? Math.min(100, (etp.metragemExecutada / etp.metragemPrevista) * 100)
                    : etp.status === 'concluida'
                      ? 100
                      : 0;
                const dayInfo = getStageDayInfo(etp);
                const moVal = getStageLaborValue(etp);
                const moEfetivoVal = getStageActualLaborValue(etp);
                const matVal = getStageMaterialValue(etp);
                const matEfetivoVal = getStageActualMaterialValue(etp);
                const outrosVal = getStageOutrosValue(etp);
                const prejuizoVal = prejuizoByStageMap.get(etp.id) ?? 0;
                const totalVal = getStageTotalValue(etp);
                const plannedDaysVal = getStagePlannedDaysValue(etp);
                const actualDaysVal = getStageActualDaysValue(etp);

                const financeVar = computeVarianceIndicator(
                  roundTwo(moVal + matVal),
                  roundTwo(moEfetivoVal + matEfetivoVal)
                );
                const timeVar = computeVarianceIndicator(plannedDaysVal, actualDaysVal);

                return (
                  <div
                    key={etp.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => setMaximizedEtapaId(etp.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setMaximizedEtapaId(etp.id);
                      }
                    }}
                    className="group flex cursor-pointer flex-col justify-between gap-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-left transition-all hover:border-blue-700 hover:bg-blue-50/50 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                    title="Clique para maximizar esta etapa"
                  >
                    <div className="flex items-start justify-between gap-2 w-full">
                      <span className="text-xs font-semibold text-slate-900 line-clamp-2 leading-snug">
                        {etp.nome}
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="font-mono text-xs font-bold text-blue-700 tabular-nums">
                          {formatNumber(pct, 0)}%
                        </span>
                        <Maximize2 className="h-3.5 w-3.5 text-slate-400 group-hover:text-blue-700 transition-colors" />
                      </div>
                    </div>

                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                      <div
                        className={`h-full transition-all duration-300 ${
                          etp.status === 'concluida'
                            ? 'bg-emerald-600'
                            : etp.status === 'atrasada'
                              ? 'bg-red-600'
                              : 'bg-blue-700'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>

                    <div className="w-full space-y-1 border-t border-slate-200/80 pt-2 text-[11px] tabular-nums">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-500">Metragem</span>
                        <span className="font-mono font-semibold text-slate-800">
                          {formatNumber(etp.metragemExecutada)} / {formatNumber(etp.metragemPrevista)}{' '}
                          {etp.unidade}
                        </span>
                      </div>
                      {canSeeFinance && (
                        <>
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-slate-500">M.O. (Prev. / Efet.)</span>
                            <span className="font-mono font-semibold text-blue-700">
                              {formatCurrency(moVal)} / {formatCurrency(moEfetivoVal)}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-slate-500">Mat. (Prev. / Efet.)</span>
                            <span className="font-mono font-semibold text-emerald-700">
                              {formatCurrency(matVal)} / {formatCurrency(matEfetivoVal)}
                            </span>
                          </div>
                          {outrosVal > 0 && (
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-slate-500">Outros Custos (incluso)</span>
                              <span className="font-mono font-medium text-slate-600">
                                {formatCurrency(outrosVal)}
                              </span>
                            </div>
                          )}
                          {prejuizoVal > 0 && (() => {
                            const stageExcedente =
                              totalVal > 0
                                ? roundTwo(Math.max(0, moVal + matVal + prejuizoVal - totalVal))
                                : 0;
                            return (
                              <>
                                <div className="flex items-center justify-between gap-2">
                                  <span className={stageExcedente > 0 ? 'text-red-700' : 'text-slate-500'}>
                                    Prejuízo (no previsto)
                                  </span>
                                  <span
                                    className={`font-mono font-semibold ${
                                      stageExcedente > 0 ? 'text-red-700' : 'text-slate-700'
                                    }`}
                                  >
                                    {formatCurrency(prejuizoVal)}
                                  </span>
                                </div>
                                {stageExcedente > 0 && (
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="font-semibold text-red-700">Excedente</span>
                                    <span className="font-mono font-bold text-red-700">
                                      +{formatCurrency(stageExcedente)}
                                    </span>
                                  </div>
                                )}
                              </>
                            );
                          })()}
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-slate-500">Custo Previsto</span>
                            <span className="font-mono font-bold text-slate-900">
                              {formatCurrency(roundTwo(moVal + matVal))}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-slate-500">Custo Efetivo</span>
                            <span className="font-mono font-bold text-slate-800">
                              {formatCurrency(roundTwo(moEfetivoVal + matEfetivoVal))}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-2 border-t border-slate-200/60 pt-1">
                            <span className="text-slate-600 font-medium">Déficit Fin.</span>
                            <span
                              className={`font-mono font-bold ${
                                financeVar.state === 'positive'
                                  ? 'text-emerald-700'
                                  : financeVar.state === 'negative'
                                    ? 'text-red-700'
                                    : 'text-slate-500'
                              }`}
                            >
                              {financeVar.state === 'neutral'
                                ? '—'
                                : `${formatSignedCurrency(financeVar.diff)} (${
                                    financeVar.state === 'positive' ? 'Positivo' : 'Negativo'
                                  })`}
                            </span>
                          </div>
                        </>
                      )}
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-500">Tempo (Prev. / Efet.)</span>
                        <span className="font-mono font-semibold text-slate-800">
                          {plannedDaysVal}d / {actualDaysVal}d{' '}
                          {timeVar.state !== 'neutral' && (
                            <span
                              className={
                                timeVar.state === 'positive' ? 'text-emerald-700' : 'text-red-700'
                              }
                            >
                              ({formatSignedDays(timeVar.diff)})
                            </span>
                          )}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 w-full border-t border-slate-200/60 pt-1.5 text-[11px] tabular-nums">
                      <span
                        className={`inline-flex items-center gap-1 font-semibold ${
                          dayInfo.state === 'finished'
                            ? 'text-emerald-700'
                            : dayInfo.state === 'running'
                              ? 'text-blue-700'
                              : 'text-slate-500'
                        }`}
                      >
                        <Clock className="h-3 w-3 shrink-0" />
                        {dayInfo.state === 'finished' && dayInfo.activeDays !== null
                          ? `${formatDaysLabel(dayInfo.activeDays)} (concluída)`
                          : dayInfo.state === 'running' && dayInfo.activeDays !== null
                            ? `${formatDaysLabel(dayInfo.activeDays)} em curso`
                            : plannedDaysVal > 0
                              ? `Previsto: ${formatDaysLabel(plannedDaysVal)}`
                              : 'Aguardando início'}
                      </span>

                      <span className="font-mono text-slate-500 shrink-0">
                        {STATUS_LABELS[etp.status]}
                      </span>
                    </div>

                    {canEdit && (
                      <div className="flex items-center justify-end gap-1.5 w-full border-t border-slate-200/60 pt-2">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openEditModal(etp);
                          }}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 whitespace-nowrap shrink-0"
                          title="Alterar etapa"
                        >
                          <Edit2 className="h-3 w-3" />
                          Alterar
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setConfirmDeleteEtapa(etp);
                          }}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:border-red-300 hover:bg-red-50 hover:text-red-700 whitespace-nowrap shrink-0"
                          title="Excluir etapa"
                        >
                          <Trash2 className="h-3 w-3" />
                          Excluir
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          {/* Time Charts: X,Y Coordinate Chart & Round Pie Chart */}
          {(viewMode === 'ambos' || viewMode === 'gantt') && (
            <section className="grid grid-cols-1 gap-6 xl:grid-cols-12">
              {/* X,Y Chart (Eixo X: Etapas | Eixo Y: Dias) */}
              <div className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 xl:col-span-7 flex flex-col justify-between gap-4">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between border-b border-slate-100 pb-3">
                  <div>
                    <h2 className="text-sm font-semibold text-slate-900">
                      Cronograma do Tempo das Etapas — Gráfico X, Y
                    </h2>
                    <p className="text-xs text-slate-500">
                      Eixo X: Etapas da obra · Eixo Y: Duração em dias (Previsto vs. Real / Em curso)
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 text-[11px] font-medium text-slate-600 shrink-0">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="inline-block h-2.5 w-2.5 rounded-sm bg-slate-300 border border-slate-400" />
                      Previsto (dias)
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="inline-block h-2.5 w-2.5 rounded-full bg-blue-700" />
                      Real / Em curso (dias)
                    </span>
                  </div>
                </div>

                {stageTimeCharts.items.length === 0 ? (
                  <p className="py-12 text-center text-xs text-slate-500">
                    Nenhuma etapa corresponde ao filtro selecionado.
                  </p>
                ) : (
                  (() => {
                    const items = stageTimeCharts.items;
                    const maxY = stageTimeCharts.maxYDays;
                    const svgW = 640;
                    const svgH = 265;
                    const padLeft = 48;
                    const padRight = 18;
                    const padTop = 18;
                    const padBottom = 38;
                    const plotW = svgW - padLeft - padRight;
                    const plotH = svgH - padTop - padBottom;
                    const stepW = plotW / Math.max(1, items.length);
                    const barW = Math.min(18, Math.max(6, stepW * 0.34));

                    const getX = (idx: number) => padLeft + stepW * (idx + 0.5);
                    const getY = (days: number) => padTop + plotH - (days / maxY) * plotH;

                    const plannedLinePts = items
                      .map((it, idx) => `${getX(idx)},${getY(it.plannedDays)}`)
                      .join(' ');
                    const actualLinePts = items
                      .map((it, idx) => `${getX(idx)},${getY(it.actualDays)}`)
                      .join(' ');

                    const activeItem =
                      items.find((i) => i.etp.id === hoveredChartStageId) ?? items[0];

                    return (
                      <div className="space-y-3">
                        {/* Active Stage Readout */}
                        {activeItem && (
                          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs">
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                className="inline-block h-3 w-3 rounded-sm shrink-0"
                                style={{ backgroundColor: activeItem.color }}
                              />
                              <span className="font-semibold text-slate-900 truncate">
                                {activeItem.etp.nome}
                              </span>
                            </div>
                            <div className="flex flex-wrap items-center gap-3 font-mono tabular-nums text-slate-700 shrink-0">
                              <span>
                                Previsto: <strong>{formatDaysLabel(activeItem.plannedDays)}</strong>
                              </span>
                              <span className="text-blue-700">
                                Real: <strong>{formatDaysLabel(activeItem.actualDays)}</strong>
                              </span>
                              <span>
                                Avanço: <strong>{formatNumber(activeItem.pctExec, 0)}%</strong>
                              </span>
                            </div>
                          </div>
                        )}

                        <div className="w-full overflow-x-auto">
                          <svg
                            viewBox={`0 0 ${svgW} ${svgH}`}
                            className="w-full min-w-[460px] h-64 overflow-visible select-none"
                            role="img"
                            aria-label="Gráfico X,Y do tempo previsto e real das etapas em dias"
                          >
                            {/* Horizontal Y Gridlines & Ticks */}
                            {[0, 0.25, 0.5, 0.75, 1].map((t) => {
                              const val = Math.round(maxY * (1 - t));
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
                                    {val}d
                                  </text>
                                </g>
                              );
                            })}

                            {/* Y & X Axis Lines */}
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

                            {/* Bars per Stage (Planned & Actual) */}
                            {items.map((it, idx) => {
                              const cx = getX(idx);
                              const yPlanned = getY(it.plannedDays);
                              const hPlanned = Math.max(0, padTop + plotH - yPlanned);
                              const yActual = getY(it.actualDays);
                              const hActual = Math.max(0, padTop + plotH - yActual);
                              const isHovered = activeItem?.etp.id === it.etp.id;

                              return (
                                <g key={it.etp.id}>
                                  {isHovered && (
                                    <rect
                                      x={cx - stepW / 2}
                                      y={padTop}
                                      width={stepW}
                                      height={plotH}
                                      fill="#1d4ed8"
                                      fillOpacity={0.06}
                                    />
                                  )}
                                  {/* Planned Bar */}
                                  <rect
                                    x={cx - barW - 1}
                                    y={yPlanned}
                                    width={barW}
                                    height={hPlanned}
                                    rx={2}
                                    fill="#cbd5e1"
                                  />
                                  {/* Actual Bar */}
                                  <rect
                                    x={cx + 1}
                                    y={yActual}
                                    width={barW}
                                    height={hActual}
                                    rx={2}
                                    fill={it.color}
                                  />
                                  {/* X-Axis Stage Code */}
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

                            {/* Planned X,Y Dashed Polyline */}
                            {items.length > 1 && (
                              <polyline
                                fill="none"
                                stroke="#64748b"
                                strokeWidth="1.5"
                                strokeDasharray="4 3"
                                points={plannedLinePts}
                              />
                            )}

                            {/* Actual X,Y Solid Polyline */}
                            {items.length > 1 && (
                              <polyline
                                fill="none"
                                stroke="#1d4ed8"
                                strokeWidth="2.2"
                                points={actualLinePts}
                              />
                            )}

                            {/* Data Points & Hit Targets */}
                            {items.map((it, idx) => {
                              const cx = getX(idx);
                              const cyActual = getY(it.actualDays);
                              const cyPlanned = getY(it.plannedDays);
                              const isHovered = activeItem?.etp.id === it.etp.id;

                              return (
                                <g
                                  key={`pt-${it.etp.id}`}
                                  className="cursor-pointer"
                                  onMouseEnter={() => setHoveredChartStageId(it.etp.id)}
                                  onClick={() => setMaximizedEtapaId(it.etp.id)}
                                >
                                  <circle
                                    cx={cx}
                                    cy={cyPlanned}
                                    r={isHovered ? 4 : 2.5}
                                    fill="#64748b"
                                  />
                                  <circle
                                    cx={cx}
                                    cy={cyActual}
                                    r={isHovered ? 5.5 : 3.5}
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
                                      {`${it.etp.nome} — Previsto: ${formatDaysLabel(it.plannedDays)} | Real: ${formatDaysLabel(it.actualDays)} (clique para abrir)`}
                                    </title>
                                  </rect>
                                </g>
                              );
                            })}

                            {/* Axis Captions */}
                            <text
                              x={padLeft + plotW / 2}
                              y={svgH - 4}
                              textAnchor="middle"
                              className="fill-current text-slate-500 text-[10px] font-semibold"
                            >
                              Eixo X — Etapas da Obra (clique no ponto para abrir)
                            </text>
                          </svg>
                        </div>
                      </div>
                    );
                  })()
                )}
              </div>

              {/* Round Pie / Slice Chart (Gráfico Redondo de Fatias) */}
              <div className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 xl:col-span-5 flex flex-col justify-between gap-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                  <div>
                    <h2 className="text-sm font-semibold text-slate-900">
                      Tempo por Etapa — Gráfico de Fatias
                    </h2>
                    <p className="text-xs text-slate-500">
                      Proporção de dias de cada etapa no tempo total
                    </p>
                  </div>

                  <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-100 p-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setPieMetric('previsto')}
                      className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                        pieMetric === 'previsto'
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Previsto
                    </button>
                    <button
                      type="button"
                      onClick={() => setPieMetric('real')}
                      className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                        pieMetric === 'real'
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Real
                    </button>
                  </div>
                </div>

                {stageTimeCharts.pieSlices.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-12 text-center gap-3">
                    <p className="text-xs text-slate-500 max-w-xs">
                      {pieMetric === 'real'
                        ? 'Nenhuma etapa possui contagem de dias reais iniciada ainda.'
                        : 'Defina as datas de início e término das etapas para visualizar as fatias.'}
                    </p>
                    {pieMetric === 'real' && (
                      <button
                        type="button"
                        onClick={() => setPieMetric('previsto')}
                        className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                      >
                        Ver Tempo Previsto
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-12 items-center">
                    {/* Round Pie SVG */}
                    <div className="sm:col-span-6 flex flex-col items-center justify-center">
                      <svg
                        viewBox="0 0 220 220"
                        className="w-52 h-52 overflow-visible select-none"
                        role="img"
                        aria-label="Gráfico redondo de fatias do tempo das etapas"
                      >
                        {stageTimeCharts.pieSlices.length === 1 ? (
                          <circle
                            cx={110}
                            cy={110}
                            r={96}
                            fill={stageTimeCharts.pieSlices[0].color}
                            stroke="#ffffff"
                            strokeWidth="2"
                            className="cursor-pointer"
                            onClick={() =>
                              setMaximizedEtapaId(stageTimeCharts.pieSlices[0].etp.id)
                            }
                          />
                        ) : (
                          stageTimeCharts.pieSlices.map((slice) => {
                            const isHovered = hoveredChartStageId === slice.etp.id;
                            const midAngle = (slice.startAngle + slice.endAngle) / 2;
                            const midRad = ((midAngle - 90) * Math.PI) / 180;
                            const offset = isHovered ? 6 : 0;
                            const tx = Math.cos(midRad) * offset;
                            const ty = Math.sin(midRad) * offset;

                            return (
                              <path
                                key={slice.etp.id}
                                d={describePieSlice(
                                  110,
                                  110,
                                  96,
                                  slice.startAngle,
                                  slice.endAngle
                                )}
                                fill={slice.color}
                                stroke="#ffffff"
                                strokeWidth="1.5"
                                opacity={
                                  hoveredChartStageId && !isHovered ? 0.65 : 1
                                }
                                transform={`translate(${tx}, ${ty})`}
                                className="cursor-pointer transition-all duration-150"
                                onMouseEnter={() => setHoveredChartStageId(slice.etp.id)}
                                onClick={() => setMaximizedEtapaId(slice.etp.id)}
                              >
                                <title>
                                  {`${slice.etp.nome}: ${formatDaysLabel(slice.pieValue)} (${formatNumber(slice.pctOfTime, 1)}%)`}
                                </title>
                              </path>
                            );
                          })
                        )}
                      </svg>
                      <p className="mt-1 font-mono text-xs font-semibold text-slate-700 tabular-nums">
                        Total ({pieMetric === 'previsto' ? 'Previsto' : 'Real'}):{' '}
                        {formatDaysLabel(stageTimeCharts.pieTotal)}
                      </p>
                    </div>

                    {/* Slice Legend List */}
                    <div className="sm:col-span-6 max-h-60 overflow-y-auto divide-y divide-slate-100 pr-1">
                      {stageTimeCharts.pieSlices.map((slice) => {
                        const isHovered = hoveredChartStageId === slice.etp.id;
                        return (
                          <button
                            key={slice.etp.id}
                            type="button"
                            onMouseEnter={() => setHoveredChartStageId(slice.etp.id)}
                            onClick={() => setMaximizedEtapaId(slice.etp.id)}
                            className={`flex w-full items-center justify-between gap-2 py-2 px-1.5 text-left text-xs rounded transition-colors ${
                              isHovered ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                            }`}
                          >
                            <span className="flex items-center gap-2 min-w-0">
                              <span
                                className="h-2.5 w-2.5 rounded-sm shrink-0"
                                style={{ backgroundColor: slice.color }}
                              />
                              <span className="truncate font-medium text-slate-800">
                                {slice.etp.nome}
                              </span>
                            </span>
                            <span className="font-mono text-[11px] font-semibold text-slate-700 tabular-nums whitespace-nowrap shrink-0">
                              {slice.pieValue}d ({formatNumber(slice.pctOfTime, 0)}%)
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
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
                      <th className="px-4 py-3 font-semibold">Prazo & Tempo (d)</th>
                      <th className="px-4 py-3 font-semibold text-right">Previsto</th>
                      <th className="px-4 py-3 font-semibold text-right">Apontado</th>
                      <th className="px-4 py-3 font-semibold text-right">Avanço</th>
                      {canSeeFinance && (
                        <>
                          <th className="px-4 py-3 font-semibold text-right">
                            Mão de Obra (Prev. / Efet.)
                          </th>
                          <th className="px-4 py-3 font-semibold text-right">
                            Material (Prev. / Efet.)
                          </th>
                          <th className="px-4 py-3 font-semibold text-right">
                            Custo (Prev. / Efet.)
                          </th>
                        </>
                      )}
                      <th className="px-4 py-3 font-semibold text-right">Déficit (Prev. × Efet.)</th>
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
                      const plannedDaysVal = getStagePlannedDaysValue(etp);
                      const actualDaysVal = getStageActualDaysValue(etp);
                      const moVal = getStageLaborValue(etp);
                      const moEfetivoVal = getStageActualLaborValue(etp);
                      const matVal = getStageMaterialValue(etp);
                      const matEfetivoVal = getStageActualMaterialValue(etp);
                      const financeVar = computeVarianceIndicator(
                        roundTwo(moVal + matVal),
                        roundTwo(moEfetivoVal + matEfetivoVal)
                      );
                      const timeVar = computeVarianceIndicator(plannedDaysVal, actualDaysVal);

                      return (
                        <tr key={etp.id} className="hover:bg-slate-50/80 transition-colors">
                          <td className="px-4 py-3">
                            <button
                              type="button"
                              onClick={() => setMaximizedEtapaId(etp.id)}
                              className="text-left font-semibold text-slate-900 hover:text-blue-700 hover:underline"
                              title="Maximizar esta etapa"
                            >
                              {etp.nome}
                            </button>
                            <p className="text-[11px] text-slate-500">
                              {etp.responsavel || 'Sem responsável definido'}
                            </p>
                          </td>
                          <td className="px-4 py-3 font-mono text-slate-600 tabular-nums whitespace-nowrap">
                            <div>
                              {formatDateBR(etp.dataInicio)} – {formatDateBR(etp.dataFim)}
                            </div>
                            {canEdit ? (
                              <div className="mt-1 flex items-center gap-2 text-[11px]">
                                <label className="inline-flex items-center gap-1">
                                  <span className="text-slate-500">Prev:</span>
                                  <input
                                    type="number"
                                    step="1"
                                    min="0"
                                    value={plannedDaysVal}
                                    onChange={(e) =>
                                      onUpdateEtapa(etp.id, {
                                        tempoPrevistoDias: Math.max(
                                          0,
                                          Math.round(Number(e.target.value) || 0)
                                        ),
                                      })
                                    }
                                    className="w-14 rounded border border-slate-200 bg-white px-1.5 py-0.5 text-right text-[11px] font-mono text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none"
                                    aria-label={`Tempo previsto em dias de ${etp.nome}`}
                                  />
                                  <span className="text-slate-500">d</span>
                                </label>
                                <label className="inline-flex items-center gap-1">
                                  <span className="text-slate-500">Efet:</span>
                                  <input
                                    type="number"
                                    step="1"
                                    min="0"
                                    value={actualDaysVal}
                                    onChange={(e) =>
                                      onUpdateEtapa(etp.id, {
                                        tempoEfetivoDias: Math.max(
                                          0,
                                          Math.round(Number(e.target.value) || 0)
                                        ),
                                      })
                                    }
                                    className="w-14 rounded border border-slate-200 bg-white px-1.5 py-0.5 text-right text-[11px] font-mono text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none"
                                    aria-label={`Tempo efetivo em dias de ${etp.nome}`}
                                  />
                                  <span className="text-slate-500">d</span>
                                </label>
                              </div>
                            ) : (
                              <div className="mt-0.5 text-[11px] font-semibold">
                                Prev: {plannedDaysVal}d · Efet: {actualDaysVal}d
                              </div>
                            )}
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
                            <>
                              <td className="px-4 py-3 text-right font-mono text-blue-700 tabular-nums whitespace-nowrap">
                                {canEdit ? (
                                  <div className="inline-flex flex-col items-end gap-1">
                                    <label className="inline-flex items-center gap-1 text-[10px] text-slate-500">
                                      <span>Prev:</span>
                                      <input
                                        type="number"
                                        step="0.01"
                                        min="0"
                                        value={moVal}
                                        onChange={(e) =>
                                          handleStageFinancialUpdate(etp, 'maoDeObra', e.target.value)
                                        }
                                        className="w-24 rounded border border-slate-200 bg-white px-2 py-0.5 text-right text-xs font-mono text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none"
                                        aria-label={`Mão de obra prevista de ${etp.nome}`}
                                      />
                                    </label>
                                    <label className="inline-flex items-center gap-1 text-[10px] text-slate-500">
                                      <span>Efet:</span>
                                      <input
                                        type="number"
                                        step="0.01"
                                        min="0"
                                        value={moEfetivoVal}
                                        onChange={(e) =>
                                          onUpdateEtapa(etp.id, {
                                            valorMaoDeObraEfetivo: roundTwo(
                                              Math.max(
                                                0,
                                                Number(e.target.value.replace(',', '.')) || 0
                                              )
                                            ),
                                          })
                                        }
                                        className="w-24 rounded border border-slate-200 bg-white px-2 py-0.5 text-right text-xs font-mono text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none"
                                        aria-label={`Mão de obra efetiva de ${etp.nome}`}
                                      />
                                    </label>
                                  </div>
                                ) : (
                                  <div className="inline-flex flex-col items-end">
                                    <span>Prev: {formatCurrency(moVal)}</span>
                                    <span className="text-[10px] text-slate-600">
                                      Efet: {formatCurrency(moEfetivoVal)}
                                    </span>
                                  </div>
                                )}
                              </td>
                              <td className="px-4 py-3 text-right font-mono text-emerald-700 tabular-nums whitespace-nowrap">
                                {canEdit ? (
                                  <div className="inline-flex flex-col items-end gap-1">
                                    <label className="inline-flex items-center gap-1 text-[10px] text-slate-500">
                                      <span>Prev:</span>
                                      <input
                                        type="number"
                                        step="0.01"
                                        min="0"
                                        value={matVal}
                                        onChange={(e) =>
                                          handleStageFinancialUpdate(etp, 'material', e.target.value)
                                        }
                                        className="w-24 rounded border border-slate-200 bg-white px-2 py-0.5 text-right text-xs font-mono text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none"
                                        aria-label={`Material previsto de ${etp.nome}`}
                                      />
                                    </label>
                                    <label className="inline-flex items-center gap-1 text-[10px] text-slate-500">
                                      <span>Efet:</span>
                                      <input
                                        type="number"
                                        step="0.01"
                                        min="0"
                                        value={matEfetivoVal}
                                        onChange={(e) =>
                                          onUpdateEtapa(etp.id, {
                                            valorMaterialEfetivo: roundTwo(
                                              Math.max(
                                                0,
                                                Number(e.target.value.replace(',', '.')) || 0
                                              )
                                            ),
                                          })
                                        }
                                        className="w-24 rounded border border-slate-200 bg-white px-2 py-0.5 text-right text-xs font-mono text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none"
                                        aria-label={`Material efetivo de ${etp.nome}`}
                                      />
                                    </label>
                                  </div>
                                ) : (
                                  <div className="inline-flex flex-col items-end">
                                    <span>Prev: {formatCurrency(matVal)}</span>
                                    <span className="text-[10px] text-slate-600">
                                      Efet: {formatCurrency(matEfetivoVal)}
                                    </span>
                                  </div>
                                )}
                              </td>
                              <td className="px-4 py-3 text-right font-mono text-slate-700 tabular-nums whitespace-nowrap">
                                <div className="inline-flex flex-col items-end gap-0.5">
                                  <span className="font-semibold text-slate-900">
                                    Prev: {formatCurrency(roundTwo(moVal + matVal))}
                                  </span>
                                  <span className="text-[10px] font-semibold text-slate-600">
                                    Efet: {formatCurrency(roundTwo(moEfetivoVal + matEfetivoVal))}
                                  </span>
                                </div>
                              </td>
                            </>
                          )}
                          <td className="px-4 py-3 text-right font-mono tabular-nums whitespace-nowrap">
                            {canSeeFinance && (
                              <div
                                className={`font-bold ${
                                  financeVar.state === 'positive'
                                    ? 'text-emerald-700'
                                    : financeVar.state === 'negative'
                                      ? 'text-red-700'
                                      : 'text-slate-400'
                                }`}
                              >
                                {financeVar.state === 'neutral'
                                  ? '—'
                                  : `${formatSignedCurrency(financeVar.diff)} (${
                                      financeVar.state === 'positive' ? 'Positivo' : 'Negativo'
                                    })`}
                              </div>
                            )}
                            <div
                              className={`text-[11px] font-semibold ${
                                timeVar.state === 'positive'
                                  ? 'text-emerald-700'
                                  : timeVar.state === 'negative'
                                    ? 'text-red-700'
                                    : 'text-slate-400'
                              }`}
                            >
                              {timeVar.state === 'neutral'
                                ? 'Tempo: —'
                                : `Tempo: ${formatSignedDays(timeVar.diff)} (${
                                    timeVar.state === 'positive' ? 'Positivo' : 'Negativo'
                                  })`}
                            </div>
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            {canEdit ? (
                              <select
                                value={etp.status}
                                onChange={(e) =>
                                  handleStatusChange(etp, e.target.value as StageStatus)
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
                              <div className="inline-flex items-center gap-1">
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
                                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 whitespace-nowrap shrink-0"
                                  title="Alterar etapa"
                                >
                                  <Edit2 className="h-3 w-3" />
                                  Alterar
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteEtapa(etp)}
                                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-600 hover:border-red-300 hover:bg-red-50 hover:text-red-700 whitespace-nowrap shrink-0"
                                  title="Excluir etapa"
                                >
                                  <Trash2 className="h-3 w-3" />
                                  Excluir
                                </button>
                              </div>
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                  {filteredEtapas.length > 0 && (() => {
                    const totalFinanceVar = computeVarianceIndicator(
                      roundTwo(filteredFinanceTotals.mo + filteredFinanceTotals.material),
                      filteredFinanceTotals.efetivoRealMoMat
                    );
                    const totalTimeVar = computeVarianceIndicator(
                      filteredFinanceTotals.plannedDays,
                      filteredFinanceTotals.actualDays
                    );
                    return (
                      <tfoot>
                        <tr className="border-t border-slate-200 bg-slate-50 text-xs font-bold text-slate-900">
                          <td className="px-4 py-3">
                            Totais ({filteredEtapas.length}{' '}
                            {filteredEtapas.length === 1 ? 'etapa' : 'etapas'})
                          </td>
                          <td className="px-4 py-3 font-mono text-slate-700 tabular-nums whitespace-nowrap">
                            Prev: {filteredFinanceTotals.plannedDays}d · Efet:{' '}
                            {filteredFinanceTotals.actualDays}d
                          </td>
                          <td colSpan={3} />
                          {canSeeFinance && (
                            <>
                              <td className="px-4 py-3 text-right font-mono text-blue-700 tabular-nums whitespace-nowrap">
                                <div>Prev: {formatCurrency(filteredFinanceTotals.mo)}</div>
                                <div className="text-[10px] font-semibold text-slate-600">
                                  Efet: {formatCurrency(filteredFinanceTotals.moEfetivo)}
                                </div>
                              </td>
                              <td className="px-4 py-3 text-right font-mono text-emerald-700 tabular-nums whitespace-nowrap">
                                <div>Prev: {formatCurrency(filteredFinanceTotals.material)}</div>
                                <div className="text-[10px] font-semibold text-slate-600">
                                  Efet: {formatCurrency(filteredFinanceTotals.materialEfetivo)}
                                </div>
                              </td>
                              <td className="px-4 py-3 text-right font-mono tabular-nums whitespace-nowrap">
                                <div>
                                  Prev:{' '}
                                  {formatCurrency(
                                    roundTwo(filteredFinanceTotals.mo + filteredFinanceTotals.material)
                                  )}
                                </div>
                                <div className="text-[10px] font-semibold text-slate-600">
                                  Efet: {formatCurrency(filteredFinanceTotals.efetivoRealMoMat)}
                                </div>
                              </td>
                            </>
                          )}
                          <td className="px-4 py-3 text-right font-mono tabular-nums whitespace-nowrap">
                            {canSeeFinance && (
                              <div
                                className={
                                  totalFinanceVar.state === 'positive'
                                    ? 'text-emerald-700'
                                    : totalFinanceVar.state === 'negative'
                                      ? 'text-red-700'
                                      : 'text-slate-500'
                                }
                              >
                                {totalFinanceVar.state === 'neutral'
                                  ? '—'
                                  : `${formatSignedCurrency(totalFinanceVar.diff)} (${
                                      totalFinanceVar.state === 'positive'
                                        ? 'Positivo'
                                        : 'Negativo'
                                    })`}
                              </div>
                            )}
                            <div
                              className={`text-[10px] ${
                                totalTimeVar.state === 'positive'
                                  ? 'text-emerald-700'
                                  : totalTimeVar.state === 'negative'
                                    ? 'text-red-700'
                                    : 'text-slate-500'
                              }`}
                            >
                              {totalTimeVar.state === 'neutral'
                                ? 'Tempo: —'
                                : `Tempo: ${formatSignedDays(totalTimeVar.diff)} (${
                                    totalTimeVar.state === 'positive' ? 'Positivo' : 'Negativo'
                                  })`}
                            </div>
                          </td>
                          <td colSpan={canEdit ? 2 : 1} />
                        </tr>
                      </tfoot>
                    );
                  })()}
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
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <h3 className="text-base font-semibold text-slate-900">
                {editingEtapa ? 'Alterar Etapa da Obra' : 'Nova Etapa Editável'}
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

              {canSeeFinance && (
                <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/60 p-3.5">
                  <p className="text-xs font-bold text-slate-800">
                    Valores Financeiros (Previsto × Efetivo)
                  </p>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-700">
                        Mão de Obra Prevista (R$)
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={valorMaoDeObra}
                        onChange={(e) => {
                          const raw = e.target.value;
                          const nextMo = roundTwo(Math.max(0, Number(raw) || 0));
                          const matVal = roundTwo(Math.max(0, Number(valorMaterial) || 0));
                          setValorMaoDeObra(raw);
                          setValorOrcado(String(roundTwo(nextMo + matVal)));
                        }}
                        placeholder="0,00"
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-mono tabular-nums focus:border-blue-600 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-700">
                        Mão de Obra Efetiva (R$)
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={valorMaoDeObraEfetivo}
                        onChange={(e) => setValorMaoDeObraEfetivo(e.target.value)}
                        placeholder="0,00"
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-mono tabular-nums focus:border-blue-600 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-700">
                        Material Previsto (R$)
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={valorMaterial}
                        onChange={(e) => {
                          const raw = e.target.value;
                          const nextMat = roundTwo(Math.max(0, Number(raw) || 0));
                          const moVal = roundTwo(Math.max(0, Number(valorMaoDeObra) || 0));
                          setValorMaterial(raw);
                          setValorOrcado(String(roundTwo(moVal + nextMat)));
                        }}
                        placeholder="0,00"
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-mono tabular-nums focus:border-blue-600 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-700">
                        Material Efetivo (R$)
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={valorMaterialEfetivo}
                        onChange={(e) => setValorMaterialEfetivo(e.target.value)}
                        placeholder="0,00"
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-mono tabular-nums focus:border-blue-600 focus:outline-none"
                      />
                    </div>
                    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2">
                      <span className="block text-[11px] font-medium text-slate-500">
                        Custo Previsto da Etapa (MO + Mat.)
                      </span>
                      <span className="mt-0.5 block font-mono text-sm font-bold text-slate-900 tabular-nums">
                        {formatCurrency(
                          roundTwo((Number(valorMaoDeObra) || 0) + (Number(valorMaterial) || 0))
                        )}
                      </span>
                    </div>
                    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2">
                      <span className="block text-[11px] font-medium text-slate-500">
                        Custo Efetivo da Etapa (MO + Mat.)
                      </span>
                      <span className="mt-0.5 block font-mono text-sm font-bold text-slate-900 tabular-nums">
                        {formatCurrency(
                          roundTwo(
                            (Number(valorMaoDeObraEfetivo) || 0) +
                              (Number(valorMaterialEfetivo) || 0)
                          )
                        )}
                      </span>
                    </div>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Tempo Previsto (dias)
                  </label>
                  <input
                    type="number"
                    step="1"
                    min="0"
                    value={tempoPrevistoDias}
                    onChange={(e) => setTempoPrevistoDias(e.target.value)}
                    placeholder="0"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono tabular-nums focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Tempo Efetivo (dias)
                  </label>
                  <input
                    type="number"
                    step="1"
                    min="0"
                    value={tempoEfetivoDias}
                    onChange={(e) => setTempoEfetivoDias(e.target.value)}
                    placeholder="Calculado pelas datas"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono tabular-nums focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Situação</label>
                  <select
                    value={status}
                    onChange={(e) => {
                      const nextStatus = e.target.value as StageStatus;
                      setStatus(nextStatus);
                      const autoDays = computeStageDayCount(
                        {
                          status: nextStatus,
                          dataInicio,
                          dataRealInicio: dataRealInicio || undefined,
                          dataRealFim: dataRealFim || undefined,
                        },
                        today
                      );
                      if (autoDays !== null) setTempoEfetivoDias(String(autoDays));
                    }}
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

              {/* Live Deficit Indicator inside Modal */}
              {(() => {
                const finVar = computeVarianceIndicator(
                  roundTwo((Number(valorMaoDeObra) || 0) + (Number(valorMaterial) || 0)),
                  roundTwo((Number(valorMaoDeObraEfetivo) || 0) + (Number(valorMaterialEfetivo) || 0))
                );
                const tVar = computeVarianceIndicator(
                  Math.max(0, Math.round(Number(tempoPrevistoDias) || 0)),
                  Math.max(0, Math.round(Number(tempoEfetivoDias) || 0))
                );
                return (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs tabular-nums">
                    <span className="font-semibold text-slate-700">
                      Indicador de Déficit (Previsto × Efetivo):
                    </span>
                    <div className="flex flex-wrap items-center gap-3 font-mono font-bold">
                      {canSeeFinance && (
                        <span
                          className={
                            finVar.state === 'positive'
                              ? 'text-emerald-700'
                              : finVar.state === 'negative'
                                ? 'text-red-700'
                                : 'text-slate-500'
                          }
                        >
                          Fin.:{' '}
                          {finVar.state === 'neutral'
                            ? '—'
                            : `${formatSignedCurrency(finVar.diff)} (${finVar.statusLabel})`}
                        </span>
                      )}
                      <span
                        className={
                          tVar.state === 'positive'
                            ? 'text-emerald-700'
                            : tVar.state === 'negative'
                              ? 'text-red-700'
                              : 'text-slate-500'
                        }
                      >
                        Tempo:{' '}
                        {tVar.state === 'neutral'
                          ? '—'
                          : `${formatSignedDays(tVar.diff)} (${tVar.statusLabel})`}
                      </span>
                    </div>
                  </div>
                );
              })()}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Previsão Início
                  </label>
                  <input
                    type="date"
                    value={dataInicio}
                    onChange={(e) => {
                      const next = e.target.value;
                      setDataInicio(next);
                      const d = diffDaysISO(next, dataFim);
                      if (d !== null) setTempoPrevistoDias(String(d));
                      const autoEf = computeStageDayCount(
                        {
                          status,
                          dataInicio: next,
                          dataRealInicio: dataRealInicio || undefined,
                          dataRealFim: dataRealFim || undefined,
                        },
                        today
                      );
                      if (autoEf !== null) setTempoEfetivoDias(String(autoEf));
                    }}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Previsão Término
                  </label>
                  <input
                    type="date"
                    value={dataFim}
                    onChange={(e) => {
                      const next = e.target.value;
                      setDataFim(next);
                      const d = diffDaysISO(dataInicio, next);
                      if (d !== null) setTempoPrevistoDias(String(d));
                    }}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums focus:border-blue-600 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Data Real Iniciada
                  </label>
                  <input
                    type="date"
                    value={dataRealInicio}
                    onChange={(e) => {
                      const next = e.target.value;
                      setDataRealInicio(next);
                      const nextStatus =
                        next && status === 'nao_iniciada' ? 'em_andamento' : status;
                      if (nextStatus !== status) setStatus(nextStatus);
                      const d = computeStageDayCount(
                        {
                          status: nextStatus,
                          dataInicio,
                          dataRealInicio: next || undefined,
                          dataRealFim: dataRealFim || undefined,
                        },
                        today
                      );
                      setTempoEfetivoDias(d !== null ? String(d) : '');
                    }}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Data Real Acabada
                  </label>
                  <input
                    type="date"
                    value={dataRealFim}
                    onChange={(e) => {
                      const next = e.target.value;
                      setDataRealFim(next);
                      const nextStatus = next
                        ? 'concluida'
                        : status === 'concluida'
                          ? 'em_andamento'
                          : status;
                      if (nextStatus !== status) setStatus(nextStatus);
                      const d = computeStageDayCount(
                        {
                          status: nextStatus,
                          dataInicio,
                          dataRealInicio: dataRealInicio || undefined,
                          dataRealFim: next || undefined,
                        },
                        today
                      );
                      setTempoEfetivoDias(d !== null ? String(d) : '');
                    }}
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

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-4">
                <div>
                  {editingEtapa && canEdit && (
                    <button
                      type="button"
                      onClick={() => {
                        setModalOpen(false);
                        setConfirmDeleteEtapa(editingEtapa);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-semibold text-red-700 hover:bg-red-100 whitespace-nowrap"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Excluir Etapa
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setModalOpen(false)}
                    className="rounded-lg px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 whitespace-nowrap"
                  >
                    {editingEtapa ? 'Salvar Alterações' : 'Adicionar Etapa'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Stage Delete Confirmation Modal */}
      {confirmDeleteEtapa && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl space-y-4">
            <div className="flex items-start gap-3">
              <div className="rounded-lg bg-red-50 p-2 text-red-600 shrink-0">
                <Trash2 className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <h3 className="text-sm font-semibold text-slate-900">
                  Excluir Etapa do Cronograma
                </h3>
                <p className="mt-1 text-xs font-semibold text-slate-800 break-words">
                  {confirmDeleteEtapa.nome}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Esta etapa será removida do cronograma e do cálculo de orçamento da obra. Essa ação não pode ser desfeita.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={() => setConfirmDeleteEtapa(null)}
                className="rounded-lg px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  const idToRemove = confirmDeleteEtapa.id;
                  onDeleteEtapa(idToRemove);
                  setConfirmDeleteEtapa(null);
                  if (maximizedEtapaId === idToRemove) {
                    setMaximizedEtapaId(null);
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700 whitespace-nowrap"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Excluir Etapa
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
