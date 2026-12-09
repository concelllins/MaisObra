import React, { useMemo, useState } from 'react';
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  CloudRain,
  CloudSun,
  FileSignature,
  List,
  Lock,
  MessageCircle,
  Pencil,
  Plus,
  ShieldCheck,
  Sun,
  Trash2,
  Unlock,
  Users,
  X,
} from 'lucide-react';
import {
  DiarioEntry,
  DocumentoAssinatura,
  ObraProject,
  UnitMeasure,
  UserRole,
} from '../types';
import { formatDateBR, formatNumber, todayISO } from '../utils/format';
import { NavSignal } from '../utils/navTopics';

interface DiarioViewProps {
  project: ObraProject;
  activeRole: UserRole;
  canRegister: boolean;
  navSignal?: NavSignal | null;
  onTopicSync?: (topicId: string) => void;
  onAddDiario: (entry: Omit<DiarioEntry, 'id'>) => void;
  onUpdateDiario: (id: string, patch: Partial<DiarioEntry>) => void;
  onDeleteDiario: (id: string) => void;
  onToggleGestorOnlyEdit: (enabled: boolean) => void;
  onOpenWhatsApp: (message: string) => void;
  onRequestSignature: (doc: Omit<DocumentoAssinatura, 'id'>) => void;
}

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
  navSignal,
  onTopicSync,
  onAddDiario,
  onUpdateDiario,
  onDeleteDiario,
  onToggleGestorOnlyEdit,
  onOpenWhatsApp,
  onRequestSignature,
}) => {
  const today = todayISO();
  const initialDate = new Date();
  const [viewMode, setViewMode] = useState<'calendario' | 'lista'>('calendario');
  const [currentYear, setCurrentYear] = useState(initialDate.getFullYear());
  const [currentMonth, setCurrentMonth] = useState(initialDate.getMonth());
  const [selectedDate, setSelectedDate] = useState(today);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingEntryId, setEditingEntryId] = useState<string | null>(null);

  React.useEffect(() => {
    if (!navSignal || navSignal.type !== 'view') return;
    if (navSignal.value === 'calendario' || navSignal.value === 'lista') {
      setViewMode(navSignal.value);
    }
  }, [navSignal?.seq]);

  React.useEffect(() => {
    onTopicSync?.(`view:${viewMode}`);
  }, [viewMode, onTopicSync]);

  const gestorOnlyEdit = project.apenasGestorEditaDiario !== false;
  const isGestor = activeRole === 'gestor';
  const canEditOrDeleteEntries = isGestor || (!gestorOnlyEdit && canRegister);

  // Form state
  const [data, setData] = useState(today);
  const [etapaId, setEtapaId] = useState('');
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
    () => entriesByDate.get(selectedDate) || [],
    [entriesByDate, selectedDate]
  );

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

  const openModalForDate = (targetDate: string) => {
    setEditingEntryId(null);
    setSelectedDate(targetDate);
    setData(targetDate);
    setEtapaId('');
    setClimaManha('Ensolarado');
    setClimaTarde('Ensolarado');
    setEfetivoProprio('0');
    setEfetivoTerceiro('0');
    setMetragemDia('');
    setUnidadeDia('m²');
    setAtividades('');
    setOcorrencias('');
    setResponsavel(project.responsavelTecnico || '');
    setModalOpen(true);
  };

  const openEditModal = (entry: DiarioEntry) => {
    if (!canEditOrDeleteEntries) return;
    setEditingEntryId(entry.id);
    setData(entry.data);
    setEtapaId(entry.etapaId);
    setClimaManha(entry.climaManha);
    setClimaTarde(entry.climaTarde);
    setEfetivoProprio(String(entry.efetivoProprio));
    setEfetivoTerceiro(String(entry.efetivoTerceiro));
    setMetragemDia(entry.metragemDia ? String(entry.metragemDia) : '');
    setUnidadeDia(entry.unidadeDia);
    setAtividades(entry.atividades);
    setOcorrencias(entry.ocorrencias);
    setResponsavel(entry.responsavel);
    setModalOpen(true);
  };

  const handleDayClick = (iso: string) => {
    setSelectedDate(iso);
    const existing = entriesByDate.get(iso) || [];
    if (existing.length === 0 && canRegister) {
      openModalForDate(iso);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      data,
      etapaId,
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
      onUpdateDiario(editingEntryId, payload);
    } else {
      onAddDiario({
        ...payload,
        fotoIds: [],
      });
    }

    setSelectedDate(data);
    setEditingEntryId(null);
    setAtividades('');
    setOcorrencias('');
    setMetragemDia('');
    setModalOpen(false);
  };

  const getStageName = (id: string) =>
    project.etapas.find((e) => e.id === id)?.nome || 'Geral da Obra';

  const WeatherIcon = ({ clima }: { clima: string }) => {
    if (clima === 'Chuvoso') return <CloudRain className="h-3.5 w-3.5 text-blue-600 shrink-0" />;
    if (clima === 'Nublado') return <CloudSun className="h-3.5 w-3.5 text-slate-500 shrink-0" />;
    return <Sun className="h-3.5 w-3.5 text-amber-500 shrink-0" />;
  };

  const renderEntryCard = (entry: DiarioEntry) => {
    const stageName = getStageName(entry.etapaId);
    const totalEfetivo = entry.efetivoProprio + entry.efetivoTerceiro;
    const waText = `*Diário de Obra — ${project.nome}*
Data: ${formatDateBR(entry.data)}
Etapa: ${stageName}
Clima: Manhã ${entry.climaManha} / Tarde ${entry.climaTarde}
Efetivo: ${totalEfetivo} colaboradores (${entry.efetivoProprio} próprios, ${entry.efetivoTerceiro} terceiros)
Metragem apontada: ${formatNumber(entry.metragemDia)} ${entry.unidadeDia}
Atividades: ${entry.atividades}
${entry.ocorrencias ? `Ocorrências: ${entry.ocorrencias}` : ''}`;

    return (
      <article
        key={entry.id}
        className="rounded-xl border border-slate-200 bg-white p-5 space-y-3.5"
      >
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-3">
          <div className="space-y-0.5">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span className="font-mono font-semibold text-slate-900 tabular-nums">
                {formatDateBR(entry.data)}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-medium text-blue-700">{stageName}</span>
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
              onClick={() =>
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
                })
              }
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
              title="Enviar para assinatura digital"
            >
              <FileSignature className="h-3.5 w-3.5" />
              Assinar
            </button>
            {canEditOrDeleteEntries ? (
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
                <button
                  type="button"
                  onClick={() => onDeleteDiario(entry.id)}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                  title="Excluir RDO"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </>
            ) : (
              canRegister &&
              gestorOnlyEdit && (
                <span
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-medium text-slate-500 whitespace-nowrap shrink-0"
                  title="Somente o Gestor pode alterar ou excluir apontamentos lançados"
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
              onClick={() => openModalForDate(selectedDate)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              Registrar em {formatDateBR(selectedDate)}
            </button>
          )}
        </div>
      </div>

      {/* Gestor Control Option: Restrict RDO Alteration Exclusively to Gestor */}
      {isGestor ? (
        <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2.5">
            {gestorOnlyEdit ? (
              <Lock className="mt-0.5 h-4 w-4 text-blue-700 shrink-0" />
            ) : (
              <Unlock className="mt-0.5 h-4 w-4 text-slate-500 shrink-0" />
            )}
            <div>
              <p className="text-xs font-semibold text-slate-900">
                Bloqueio de alteração nos apontamentos do Diário de Obra
              </p>
              <p className="text-[11px] text-slate-500">
                {gestorOnlyEdit
                  ? 'Ativado: apenas o Gestor consegue alterar ou excluir informações dos apontamentos já lançados.'
                  : 'Desativado: outros perfis com permissão de Diário também podem alterar apontamentos.'}
              </p>
            </div>
          </div>

          <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 shrink-0 self-start sm:self-auto">
            <input
              type="checkbox"
              checked={gestorOnlyEdit}
              onChange={(e) => onToggleGestorOnlyEdit(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
            />
            <ShieldCheck className="h-3.5 w-3.5 text-blue-700 shrink-0" />
            <span className="whitespace-nowrap">Apenas Gestor altera apontamentos</span>
          </label>
        </div>
      ) : (
        canRegister &&
        gestorOnlyEdit && (
          <div className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-700">
            <Lock className="h-4 w-4 text-blue-700 shrink-0" />
            <span>
              Você pode lançar novos apontamentos, mas a alteração ou exclusão das informações já registradas é exclusiva do Gestor.
            </span>
          </div>
        )
      )}

      {viewMode === 'calendario' ? (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          {/* Interactive Monthly Calendar */}
          <section className="rounded-xl border border-slate-200 bg-white overflow-hidden xl:col-span-7">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <div className="flex items-center gap-2">
                <h2 className="text-base font-semibold text-slate-900">
                  {MONTH_NAMES[currentMonth]} {currentYear}
                </h2>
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

                    {dayEntries.length > 0 ? (
                      <div className="mt-1 space-y-0.5 w-full">
                        <p className="truncate text-[10px] font-semibold text-blue-800">
                          {dayEntries.length} {dayEntries.length === 1 ? 'registro' : 'registros'}
                        </p>
                        <p className="hidden sm:block truncate font-mono text-[10px] text-slate-500 tabular-nums">
                          {totalDayTeam} equipe
                        </p>
                      </div>
                    ) : (
                      <span className="hidden sm:block text-[10px] text-slate-300 group-hover:text-slate-500">
                        + Inserir
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </section>

          {/* Selected Day Details Panel */}
          <section className="space-y-4 xl:col-span-5">
            <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-5 py-4">
              <div>
                <p className="text-xs text-slate-500">Dia selecionado</p>
                <h2 className="font-mono text-base font-bold text-slate-900 tabular-nums">
                  {formatDateBR(selectedDate)}
                </h2>
              </div>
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
          </section>
        </div>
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
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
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

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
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
    </div>
  );
};
