import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Calendar,
  Camera,
  CheckCircle2,
  ClipboardList,
  Edit3,
  FileSignature,
  Images,
  MessageCircle,
  Package,
  Plus,
  Ruler,
  TrendingUp,
} from 'lucide-react';
import { CriticalAlert, FinanceCategory, ObraProject, TabId, UserRole } from '../types';
import { formatCurrency, formatDateBR, formatNumber } from '../utils/format';

interface DashboardViewProps {
  project: ObraProject;
  activeRole: UserRole;
  alerts: CriticalAlert[];
  canSeeFinance: boolean;
  canEditStages: boolean;
  onNavigate: (tab: TabId) => void;
  onEditProject: () => void;
  onUpdateCover: (capaUrl: string) => void;
  onOpenGallery: () => void;
  onOpenWhatsApp: (message: string) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  project,
  activeRole,
  alerts,
  canSeeFinance,
  canEditStages,
  onNavigate,
  onEditProject,
  onUpdateCover,
  onOpenGallery,
  onOpenWhatsApp,
}) => {
  const [imgError, setImgError] = useState(false);
  const coverInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setImgError(false);
  }, [project.capaUrl]);

  const handleCoverFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setImgError(false);
        onUpdateCover(reader.result);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const metrics = useMemo(() => {
    const etapas = project.etapas;
    const totalPrevistoMetragem = etapas.reduce((acc, e) => acc + e.metragemPrevista, 0);
    const totalExecutadoMetragem = etapas.reduce((acc, e) => acc + e.metragemExecutada, 0);

    let avancoFisico = 0;
    if (etapas.length > 0) {
      if (totalPrevistoMetragem > 0) {
        avancoFisico = Math.min(100, (totalExecutadoMetragem / totalPrevistoMetragem) * 100);
      } else {
        const done = etapas.filter((e) => e.status === 'concluida').length;
        avancoFisico = (done / etapas.length) * 100;
      }
    }

    const totalOrcadoEtapas = etapas.reduce((acc, e) => acc + e.valorOrcado, 0);
    const orcamentoBase =
      project.orcamentoTotalPrevisto > 0 ? project.orcamentoTotalPrevisto : totalOrcadoEtapas;

    const totalGasto = project.financeiro
      .filter((f) => f.tipo !== 'aporte')
      .reduce((acc, f) => acc + f.valor, 0);

    const avancoFinanceiro = orcamentoBase > 0 ? (totalGasto / orcamentoBase) * 100 : 0;

    const totalPerdas = project.perdas.reduce((acc, p) => acc + p.custoEstimado, 0);
    const valorEstoque = project.estoque.reduce(
      (acc, i) => acc + i.quantidadeAtual * i.custoUnitario,
      0
    );

    const metragensM2Prev =
      project.areaTotalPrevista > 0
        ? project.areaTotalPrevista
        : etapas
            .filter((e) => e.unidade === 'm²')
            .reduce((acc, e) => acc + e.metragemPrevista, 0);

    const metragensM2Exec = etapas
      .filter((e) => e.unidade === 'm²')
      .reduce((acc, e) => acc + e.metragemExecutada, 0);

    const categoryTotals: Record<FinanceCategory, number> = {
      Materiais: 0,
      'Mão de Obra': 0,
      Equipamentos: 0,
      'Serviços Terceiros': 0,
      'Projetos e Taxas': 0,
      Outros: 0,
    };

    project.financeiro
      .filter((f) => f.tipo !== 'aporte')
      .forEach((f) => {
        categoryTotals[f.categoria] = (categoryTotals[f.categoria] || 0) + f.valor;
      });

    return {
      avancoFisico,
      orcamentoBase,
      totalGasto,
      avancoFinanceiro,
      totalPerdas,
      valorEstoque,
      metragensM2Prev,
      metragensM2Exec,
      totalPrevistoMetragem,
      totalExecutadoMetragem,
      categoryTotals,
    };
  }, [project]);

  const stageChartRows = useMemo(() => {
    return project.etapas.slice(0, 6).map((etp) => {
      const gastoEtapa = project.financeiro
        .filter((f) => f.etapaId === etp.id && f.tipo !== 'aporte')
        .reduce((acc, f) => acc + f.valor, 0);
      const pctFisico =
        etp.metragemPrevista > 0
          ? Math.min(100, (etp.metragemExecutada / etp.metragemPrevista) * 100)
          : etp.status === 'concluida'
            ? 100
            : 0;
      return {
        id: etp.id,
        nome: etp.nome,
        orcado: etp.valorOrcado,
        realizado: gastoEtapa,
        pctFisico,
        metragemExec: etp.metragemExecutada,
        metragemPrev: etp.metragemPrevista,
        unidade: etp.unidade,
      };
    });
  }, [project]);

  const maxStageFinance = Math.max(
    1,
    ...stageChartRows.map((s) => Math.max(s.orcado, s.realizado))
  );

  const summaryWhatsAppMessage = `Resumo da Obra: *${project.nome}*
Avanço Físico: ${formatNumber(metrics.avancoFisico, 1)}%
Metragem executada: ${formatNumber(metrics.metragensM2Exec)} m² de ${formatNumber(metrics.metragensM2Prev)} m²
${canSeeFinance ? `Executado Financeiro: ${formatCurrency(metrics.totalGasto)} / ${formatCurrency(metrics.orcamentoBase)}\n` : ''}Etapas cadastradas: ${project.etapas.length} · Fotos registradas: ${project.fotos.length}
Atualizado em ${formatDateBR(new Date().toISOString())}`;

  const needsInitialSetup =
    project.areaTotalPrevista === 0 &&
    project.orcamentoTotalPrevisto === 0 &&
    project.etapas.length === 0;

  if (activeRole === 'visitante') {
    const etapasConcluidas = project.etapas.filter((e) => e.status === 'concluida').length;
    const etapasEmAndamento = project.etapas.filter((e) => e.status === 'em_andamento').length;

    const statusLabelMap: Record<string, { label: string; color: string }> = {
      concluida: { label: 'Concluída', color: 'text-emerald-700' },
      em_andamento: { label: 'Em andamento', color: 'text-blue-700' },
      atrasada: { label: 'Em atenção', color: 'text-amber-700' },
      nao_iniciada: { label: 'Prevista', color: 'text-slate-500' },
    };

    return (
      <div className="space-y-6">
        {/* Panoramic Banner for Visitor */}
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
          <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
            <div className="relative min-h-[220px] lg:col-span-4 bg-slate-900">
              {!imgError && project.capaUrl ? (
                <img
                  src={project.capaUrl}
                  alt={`Obra ${project.nome}`}
                  referrerPolicy="no-referrer"
                  onError={() => setImgError(true)}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full flex-col items-center justify-center bg-slate-100 p-6 text-slate-400">
                  <Ruler className="h-8 w-8 mb-2" />
                  <span className="text-xs font-medium text-slate-500">{project.nome}</span>
                </div>
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/35 to-transparent" />
              <div className="absolute bottom-4 left-4 right-4 text-white">
                <p className="text-[11px] font-medium text-slate-300">
                  Portal do Visitante · Visão Panorâmica
                </p>
                <p className="text-sm font-semibold truncate">{project.nome}</p>
              </div>
            </div>

            <div className="flex flex-col justify-between p-6 lg:col-span-8 space-y-5">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="space-y-1">
                  <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-slate-900 text-balance">
                    {project.nome}
                  </h1>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                    <span>{project.endereco || 'Endereço não informado'}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">
                      Previsão: {formatDateBR(project.dataInicio)} – {formatDateBR(project.dataPrevisaoFim)}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onNavigate('visitante_portal')}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 whitespace-nowrap shrink-0"
                >
                  Enviar Proposta / Orçamento / Fotos
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-4 border-t border-slate-100 pt-4 sm:grid-cols-3">
                <div>
                  <span className="text-xs text-slate-500">Responsável Técnico</span>
                  <p className="mt-0.5 text-sm font-medium text-slate-900 truncate">
                    {project.responsavelTecnico || 'Não informado'}
                  </p>
                </div>
                <div>
                  <span className="text-xs text-slate-500">Metragem Total da Obra</span>
                  <p className="mt-0.5 font-mono text-sm font-semibold text-slate-900 tabular-nums">
                    {formatNumber(metrics.metragensM2Prev)} m²
                  </p>
                </div>
                <div>
                  <span className="text-xs text-slate-500">Avanço Físico Geral</span>
                  <p className="mt-0.5 font-mono text-sm font-semibold text-blue-700 tabular-nums">
                    {formatNumber(metrics.avancoFisico, 1)}% concluído
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Panoramic 3-Card Summary */}
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Área Prevista do Empreendimento</span>
              <Ruler className="h-4 w-4 text-blue-700" />
            </div>
            <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
              {formatNumber(metrics.metragensM2Prev)} m²
            </p>
            <p className="mt-2 text-xs text-slate-500 tabular-nums">
              Metragem executada: {formatNumber(metrics.metragensM2Exec)} m²
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Progresso Físico Global</span>
              <TrendingUp className="h-4 w-4 text-blue-700" />
            </div>
            <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
              {formatNumber(metrics.avancoFisico, 1)}%
            </p>
            <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full bg-blue-700 transition-all duration-300"
                style={{ width: `${Math.min(100, metrics.avancoFisico)}%` }}
              />
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Status das Frentes de Obra</span>
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            </div>
            <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
              {etapasConcluidas} / {project.etapas.length}
            </p>
            <p className="mt-2 text-xs text-slate-500 tabular-nums">
              {etapasConcluidas} concluída(s) · {etapasEmAndamento} em andamento
            </p>
          </div>
        </section>

        {/* Panoramic Stage Progress (No financial figures) */}
        <section className="rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex flex-col gap-2 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Andamento Panorâmico por Etapa
              </h2>
              <p className="text-xs text-slate-500">
                Visão resumida de progresso físico para parceiros, fornecedores e visitantes
              </p>
            </div>
            <span className="text-xs font-medium text-slate-500 tabular-nums">
              {project.etapas.length} macroetapas
            </span>
          </div>

          {project.etapas.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-500">
              Nenhuma etapa publicada no cronograma desta obra até o momento.
            </div>
          ) : (
            <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
              {project.etapas.map((etp) => {
                const pct =
                  etp.metragemPrevista > 0
                    ? Math.min(100, (etp.metragemExecutada / etp.metragemPrevista) * 100)
                    : etp.status === 'concluida'
                      ? 100
                      : 0;
                const statusInfo = statusLabelMap[etp.status] ?? statusLabelMap.nao_iniciada;
                return (
                  <div
                    key={etp.id}
                    className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-slate-900 truncate">{etp.nome}</span>
                      <span className={`font-semibold shrink-0 ${statusInfo.color}`}>
                        {statusInfo.label}
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
                      <div
                        className={`h-full transition-all duration-300 ${
                          pct >= 100 ? 'bg-emerald-600' : 'bg-blue-700'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-slate-500 font-mono tabular-nums">
                      <span>
                        {etp.unidade === 'm²'
                          ? `${formatNumber(etp.metragemExecutada)} / ${formatNumber(etp.metragemPrevista)} m²`
                          : `Evolução física`}
                      </span>
                      <span className="font-semibold text-slate-700">{formatNumber(pct, 0)}%</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Visitor Actions Banner */}
        <section className="rounded-xl border border-blue-200 bg-blue-50/70 p-5 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Cadastre sua Empresa (CNPJ) e envie Propostas ou Portfólio
            </h2>
            <p className="mt-1 text-xs text-slate-600">
              Envie orçamentos, propostas comerciais, fotos de produtos e fotos de serviços acabados diretamente para o gestor desta obra.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('configuracoes')}
              className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              Meu Perfil & Preferências
            </button>
            <button
              type="button"
              onClick={() => onNavigate('visitante_portal')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 whitespace-nowrap"
            >
              Abrir Cadastro & Envios
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Project Header Banner */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
          <div className="relative min-h-[236px] lg:h-auto lg:col-span-4 bg-slate-900">
            <input
              ref={coverInputRef}
              type="file"
              accept="image/*"
              onChange={handleCoverFileChange}
              className="hidden"
              aria-label="Selecionar foto real da obra"
            />
            {!imgError && project.capaUrl ? (
              <img
                src={project.capaUrl}
                alt={`Canteiro da obra ${project.nome}`}
                referrerPolicy="no-referrer"
                onError={() => setImgError(true)}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full w-full flex-col items-center justify-center bg-slate-100 p-6 text-slate-400">
                <Ruler className="h-8 w-8 mb-2" />
                <span className="text-xs font-medium text-slate-500">{project.nome}</span>
              </div>
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/40 to-transparent" />
            <div className="absolute bottom-4 left-4 right-4 text-white space-y-2.5">
              <div>
                <p className="text-[11px] font-medium text-slate-300">
                  {activeRole === 'gestor'
                    ? 'Portal do Gestor'
                    : activeRole === 'construtor'
                      ? 'Portal do Construtor'
                      : 'Portal do Cliente'}
                </p>
                <p className="text-sm font-semibold truncate">{project.nome}</p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {canEditStages && (
                  <button
                    type="button"
                    onClick={() => coverInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-white/95 px-3 py-1.5 text-xs font-semibold text-slate-900 shadow-sm transition-colors hover:bg-white whitespace-nowrap shrink-0"
                  >
                    <Camera className="h-3.5 w-3.5 text-blue-700" />
                    Alterar foto
                  </button>
                )}
                <button
                  type="button"
                  onClick={onOpenGallery}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/30 bg-slate-950/75 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur-sm transition-colors hover:bg-slate-950 whitespace-nowrap shrink-0"
                >
                  <Images className="h-3.5 w-3.5" />
                  Galeria de fotos ({(project.galeriaFotos || []).length})
                </button>
              </div>
            </div>
          </div>

          <div className="flex flex-col justify-between p-6 lg:col-span-8">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div className="space-y-1">
                <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-slate-900 text-balance">
                  {project.nome}
                </h1>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                  <span>{project.endereco || 'Endereço não informado'}</span>
                  <span aria-hidden="true">·</span>
                  <span>Cliente: {project.clienteNome || 'A definir'}</span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">
                    Prazo: {formatDateBR(project.dataInicio)} – {formatDateBR(project.dataPrevisaoFim)}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => onOpenWhatsApp(summaryWhatsAppMessage)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-800 transition-colors hover:bg-emerald-100 whitespace-nowrap shrink-0"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  Enviar resumo WhatsApp
                </button>
                {canEditStages && (
                  <button
                    type="button"
                    onClick={onEditProject}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    Editar Obra
                  </button>
                )}
              </div>
            </div>

            {needsInitialSetup ? (
              <div className="mt-5 flex flex-col gap-3 rounded-lg border border-blue-200 bg-blue-50/70 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-sm font-semibold text-slate-900">
                    Aponte os valores e metragens iniciais da sua obra
                  </p>
                  <p className="text-xs text-slate-600 mt-0.5">
                    Defina área prevista (m²), orçamento (R$) e cadastre suas etapas editáveis para os gráficos e indicadores calcularem em tempo real.
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={onEditProject}
                    className="rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-800 whitespace-nowrap shrink-0"
                  >
                    Informar Metragem e Orçamento
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('cronograma')}
                    className="rounded-lg border border-blue-200 bg-white px-3.5 py-2 text-xs font-semibold text-blue-800 hover:bg-blue-50 whitespace-nowrap shrink-0"
                  >
                    + Criar Etapas
                  </button>
                </div>
              </div>
            ) : (
              <div className="mt-5 grid grid-cols-2 gap-4 border-t border-slate-100 pt-4 sm:grid-cols-4">
                <div>
                  <span className="text-xs text-slate-500">Responsável Técnico</span>
                  <p className="mt-0.5 text-sm font-medium text-slate-900 truncate">
                    {project.responsavelTecnico || 'Não informado'}
                  </p>
                </div>
                <div>
                  <span className="text-xs text-slate-500">Área Prevista</span>
                  <p className="mt-0.5 font-mono text-sm font-semibold text-slate-900 tabular-nums">
                    {formatNumber(metrics.metragensM2Prev)} m²
                  </p>
                </div>
                <div>
                  <span className="text-xs text-slate-500">Etapas Ativas</span>
                  <p className="mt-0.5 font-mono text-sm font-semibold text-slate-900 tabular-nums">
                    {project.etapas.length} etapas
                  </p>
                </div>
                <div>
                  <span className="text-xs text-slate-500">Assinaturas Pendentes</span>
                  <p className="mt-0.5 font-mono text-sm font-semibold text-slate-900 tabular-nums">
                    {project.assinaturas.filter((a) => a.status === 'pendente').length} docs
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* 4-Column KPI Strip */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span className="font-medium">Avanço Físico Total</span>
            <TrendingUp className="h-4 w-4 text-blue-700" />
          </div>
          <p className="mt-2.5 font-mono text-2xl sm:text-[26px] font-semibold tracking-tight text-slate-900 tabular-nums">
            {formatNumber(metrics.avancoFisico, 1)}%
          </p>
          <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full bg-blue-700 transition-all duration-300"
              style={{ width: `${Math.min(100, metrics.avancoFisico)}%` }}
            />
          </div>
          <p className="mt-2.5 text-xs text-slate-500 tabular-nums">
            {project.etapas.filter((e) => e.status === 'concluida').length} de {project.etapas.length} etapas concluídas
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span className="font-medium">Metragem Executada (m²)</span>
            <Ruler className="h-4 w-4 text-slate-600" />
          </div>
          <p className="mt-2.5 font-mono text-2xl sm:text-[26px] font-semibold tracking-tight text-slate-900 tabular-nums">
            {formatNumber(metrics.metragensM2Exec)} m²
          </p>
          <p className="mt-3 text-xs text-slate-500 tabular-nums">
            Previsto: <span className="font-medium text-slate-700">{formatNumber(metrics.metragensM2Prev)} m²</span>
          </p>
          <button
            type="button"
            onClick={() => onNavigate('cronograma')}
            className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-800"
          >
            Apontar medições <ArrowUpRight className="h-3.5 w-3.5" />
          </button>
        </div>

        {canSeeFinance ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span className="font-medium">Executado Financeiro</span>
              <span
                className={`text-xs font-medium tabular-nums ${
                  metrics.avancoFinanceiro > 100 ? 'text-red-600' : 'text-emerald-700'
                }`}
              >
                {formatNumber(metrics.avancoFinanceiro, 1)}% do previsto
              </span>
            </div>
            <p className="mt-2.5 font-mono text-2xl sm:text-[26px] font-semibold tracking-tight text-slate-900 tabular-nums">
              {formatCurrency(metrics.totalGasto)}
            </p>
            <p className="mt-3 text-xs text-slate-500 tabular-nums">
              Orçamento: <span className="font-medium text-slate-700">{formatCurrency(metrics.orcamentoBase)}</span>
            </p>
            <button
              type="button"
              onClick={() => onNavigate('financeiro')}
              className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-800"
            >
              Abrir controle financeiro <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : (
          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span className="font-medium">Registros no Diário (RDO)</span>
              <ClipboardList className="h-4 w-4 text-slate-600" />
            </div>
            <p className="mt-2.5 font-mono text-2xl sm:text-[26px] font-semibold tracking-tight text-slate-900 tabular-nums">
              {project.diarios.length} dias
            </p>
            <p className="mt-3 text-xs text-slate-500">
              Fotos em campo: <span className="font-medium text-slate-700 tabular-nums">{project.fotos.length}</span>
            </p>
            <button
              type="button"
              onClick={() => onNavigate('diario')}
              className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-800"
            >
              Registrar diário de obra <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span className="font-medium">Perdas & Estoque</span>
            <Package className="h-4 w-4 text-amber-600" />
          </div>
          <p className="mt-2.5 font-mono text-2xl sm:text-[26px] font-semibold tracking-tight text-slate-900 tabular-nums">
            {formatCurrency(metrics.totalPerdas)}
          </p>
          <p className="mt-3 text-xs text-slate-500 tabular-nums">
            {project.perdas.length} ocorrências · Estoque:{' '}
            <span className="font-medium text-slate-700">{formatCurrency(metrics.valorEstoque)}</span>
          </p>
          <button
            type="button"
            onClick={() => onNavigate('perdas')}
            className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-800"
          >
            Analisar perdas e retrabalhos <ArrowUpRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </section>

      {/* Main Analytics + Critical Alerts Grid */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Stage Performance Chart */}
        <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-7">
          <div className="flex items-center justify-between gap-4 border-b border-slate-100 pb-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Desempenho por Etapa (Físico & Orçado)
              </h2>
              <p className="text-xs text-slate-500">
                Comparativo em tempo real a partir das metragens e lançamentos apontados
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('cronograma')}
              className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              Gerenciar etapas
            </button>
          </div>

          {stageChartRows.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <Calendar className="h-8 w-8 text-slate-300 mb-3" />
              <p className="text-sm font-medium text-slate-800">Nenhuma etapa cadastrada ainda</p>
              <p className="mt-1 max-w-sm text-xs text-slate-500">
                Crie etapas editáveis com a metragem prevista e o orçamento para acompanhar o gráfico de desempenho.
              </p>
              {canEditStages && (
                <button
                  type="button"
                  onClick={() => onNavigate('cronograma')}
                  className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Adicionar Primeira Etapa
                </button>
              )}
            </div>
          ) : (
            <div className="mt-5 space-y-4">
              {stageChartRows.map((row) => (
                <div key={row.id} className="space-y-1.5">
                  <div className="flex items-center justify-between gap-4 text-xs">
                    <span className="font-medium text-slate-800 truncate">{row.nome}</span>
                    <div className="flex items-center gap-3 font-mono text-slate-600 tabular-nums shrink-0">
                      <span>
                        {formatNumber(row.metragemExec)} / {formatNumber(row.metragemPrev)} {row.unidade}
                      </span>
                      <span className="font-semibold text-slate-900">
                        {formatNumber(row.pctFisico, 0)}%
                      </span>
                    </div>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded bg-slate-100">
                    <div
                      className="h-full bg-blue-700 transition-all duration-300"
                      style={{ width: `${row.pctFisico}%` }}
                    />
                  </div>
                  {canSeeFinance && (
                    <div className="flex items-center gap-4 text-[11px] text-slate-500 font-mono tabular-nums">
                      <span>Orçado: {formatCurrency(row.orcado)}</span>
                      <span>Realizado: {formatCurrency(row.realizado)}</span>
                      <div className="flex-1 h-1.5 rounded bg-slate-100 overflow-hidden">
                        <div
                          className={`h-full ${
                            row.realizado > row.orcado && row.orcado > 0 ? 'bg-red-600' : 'bg-emerald-600'
                          }`}
                          style={{
                            width: `${Math.min(100, (row.realizado / maxStageFinance) * 100)}%`,
                          }}
                        />
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Critical Push Alerts & Quick Shortcuts */}
        <div className="space-y-6 lg:col-span-5">
          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Atualizações Críticas (Push)
                </h2>
                <p className="text-xs text-slate-500">
                  Monitoramento automático de prazos, estoque e orçamento
                </p>
              </div>
              <span className="font-mono text-xs font-semibold text-slate-700 tabular-nums">
                {alerts.length} alertas
              </span>
            </div>

            {alerts.length === 0 ? (
              <div className="flex items-center gap-3 py-8 text-slate-600">
                <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" />
                <div>
                  <p className="text-sm font-medium text-slate-800">Tudo sob controle no momento</p>
                  <p className="text-xs text-slate-500">
                    Alertas automáticos surgirão aqui se houver atrasos, estoque mínimo ou desvios de custo.
                  </p>
                </div>
              </div>
            ) : (
              <div className="mt-4 divide-y divide-slate-100">
                {alerts.slice(0, 4).map((alert) => (
                  <button
                    key={alert.id}
                    type="button"
                    onClick={() => onNavigate(alert.modulo)}
                    className="flex w-full items-start gap-3 py-3 text-left transition-colors hover:bg-slate-50 rounded-lg px-2 -mx-2"
                  >
                    <AlertTriangle
                      className={`mt-0.5 h-4 w-4 shrink-0 ${
                        alert.severidade === 'critico'
                          ? 'text-red-600'
                          : alert.severidade === 'atencao'
                            ? 'text-amber-600'
                            : 'text-blue-600'
                      }`}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-slate-900 truncate">{alert.titulo}</p>
                      <p className="mt-0.5 text-xs text-slate-500 line-clamp-2">{alert.mensagem}</p>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <h2 className="text-base font-semibold text-slate-900">Ações Rápidas de Campo</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Acesso direto para diário, relatório fotográfico e assinaturas
            </p>
            <div className="mt-4 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => onNavigate('diario')}
                className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2.5 text-xs font-medium text-slate-800 hover:bg-slate-50"
              >
                <ClipboardList className="h-4 w-4 text-blue-700 shrink-0" />
                <span className="truncate">Diário de Obra</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('fotos')}
                className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2.5 text-xs font-medium text-slate-800 hover:bg-slate-50"
              >
                <Camera className="h-4 w-4 text-blue-700 shrink-0" />
                <span className="truncate">Relatório Fotográfico</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('assinaturas')}
                className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2.5 text-xs font-medium text-slate-800 hover:bg-slate-50"
              >
                <FileSignature className="h-4 w-4 text-blue-700 shrink-0" />
                <span className="truncate">Assinatura Digital</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('estoque')}
                className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2.5 text-xs font-medium text-slate-800 hover:bg-slate-50"
              >
                <Package className="h-4 w-4 text-blue-700 shrink-0" />
                <span className="truncate">Movimentar Estoque</span>
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
