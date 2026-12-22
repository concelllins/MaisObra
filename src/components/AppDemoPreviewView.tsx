import React, { useState } from 'react';
import {
  ArrowRight,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  ClipboardList,
  CreditCard,
  DollarSign,
  Eye,
  LayoutDashboard,
  Package,
  ShieldCheck,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import { PLAN_CONFIGS, PLAN_ORDER } from '../config/plans';
import { formatCurrency } from '../utils/format';

type DemoTabId = 'painel' | 'cronograma' | 'diario' | 'estoque' | 'financeiro' | 'planos';

interface AppDemoPreviewViewProps {
  onCreateGestorAccount: () => void;
}

const DEMO_ETAPAS = [
  { nome: 'Fundação & Baldrame', status: 'Concluída', pct: 100, previsto: 85000, realizado: 82400 },
  { nome: 'Estrutura & Alvenaria', status: 'Concluída', pct: 100, previsto: 148000, realizado: 151200 },
  { nome: 'Cobertura & Telhado', status: 'Em andamento', pct: 72, previsto: 62000, realizado: 43800 },
  { nome: 'Instalações Elétricas e Hidráulicas', status: 'Em andamento', pct: 48, previsto: 74000, realizado: 35500 },
  { nome: 'Revestimentos & Acabamento Fino', status: 'A iniciar', pct: 0, previsto: 131000, realizado: 0 },
];

const DEMO_DIARIO = [
  {
    data: 'Hoje · 08:30',
    clima: 'Ensolarado',
    equipe: '6 colaboradores',
    resumo: 'Concretagem da viga de respaldo do pavimento superior finalizada com teste de slump aprovado.',
  },
  {
    data: 'Ontem · 17:15',
    clima: 'Nublado',
    equipe: '5 colaboradores',
    resumo: 'Passagem de eletrodutos na suíte master e conferência de pontos hidráulicos da cozinha gourmet.',
  },
  {
    data: '2 dias atrás · 16:40',
    clima: 'Chuva leve (tarde)',
    equipe: '4 colaboradores',
    resumo: 'Recebimento de 120 sacos de cimento CP-II com romaneio conferido e entrada registrada no estoque.',
  },
];

const DEMO_REQUISICOES = [
  { codigo: 'REQ-104', item: 'Cimento CP-II (50 kg)', qtd: '80 sc', destino: 'Reboco externo', status: 'Pendente no Estoque' },
  { codigo: 'REQ-105', item: 'Fio flexível 2,5 mm', qtd: '12 rolos', destino: 'Circuitos de tomadas', status: 'Aguardando Aprovação' },
  { codigo: 'REQ-106', item: 'Porcelanato acetinado 80×80', qtd: '95 m²', destino: 'Living e cozinha', status: 'Recebido com NF' },
];

const DEMO_ESTOQUE = [
  { item: 'Cimento CP-II (50 kg)', saldo: '42 sc', minimo: '20 sc', situacao: 'Normal' },
  { item: 'Areia média lavada', saldo: '6 m³', minimo: '5 m³', situacao: 'Atenção' },
  { item: 'Aço CA-50 10 mm', saldo: '38 barras', minimo: '15 barras', situacao: 'Normal' },
  { item: 'Bloco estrutural 14×19×39', saldo: '180 un', minimo: '300 un', situacao: 'Repor' },
];

const DEMO_FINANCEIRO = [
  { categoria: 'Materiais de Construção', orcamento: 265000, gasto: 184600 },
  { categoria: 'Mão de Obra & Empreitas', orcamento: 165000, gasto: 98200 },
  { categoria: 'Projetos & Licenças', orcamento: 32000, gasto: 24500 },
  { categoria: 'Equipamentos & Fretes', orcamento: 38000, gasto: 19600 },
];

const DEMO_TABS: {
  id: DemoTabId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'painel', label: 'Painel Geral', icon: LayoutDashboard },
  { id: 'cronograma', label: 'Cronograma', icon: Calendar },
  { id: 'diario', label: 'Diário de Obra', icon: ClipboardList },
  { id: 'estoque', label: 'Requisições & Estoque', icon: Package },
  { id: 'financeiro', label: 'Financeiro', icon: DollarSign },
  { id: 'planos', label: 'Planos MaisObra', icon: CreditCard },
];

export const AppDemoPreviewView: React.FC<AppDemoPreviewViewProps> = ({
  onCreateGestorAccount,
}) => {
  const [tab, setTab] = useState<DemoTabId>('painel');

  return (
    <div className="space-y-6">
      {/* Banner clearly marking read-only fictional preview */}
      <div className="rounded-2xl border border-blue-200 bg-gradient-to-r from-blue-950 via-slate-900 to-blue-900 p-5 sm:p-6 text-white">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-1.5 max-w-2xl">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-blue-100">
              <Eye className="h-3.5 w-3.5" />
              Prévia Interativa · Dados Fictícios
            </span>
            <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight">
              Conheça o MaisObra Gestão de Obras por dentro
            </h1>
            <p className="text-xs sm:text-sm text-slate-200/90 leading-relaxed">
              Esta é uma demonstração interativa somente leitura com uma obra fictícia (
              <strong>Residencial Aurora — Exemplo Demo</strong>). Nenhuma obra real de clientes está visível no portal de anunciantes.
            </p>
          </div>
          <button
            type="button"
            onClick={onCreateGestorAccount}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-white px-4 py-2.5 text-xs font-bold text-slate-900 hover:bg-blue-50 whitespace-nowrap shrink-0 self-start lg:self-auto transition-colors"
          >
            <Sparkles className="h-4 w-4 text-blue-700" />
            Quero Gerenciar Minhas Obras
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Preview Navigation Tabs */}
      <div className="rounded-xl border border-slate-200 bg-white p-2 flex flex-wrap gap-1.5">
        {DEMO_TABS.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                active
                  ? 'bg-blue-700 text-white shadow-xs'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Tab Content */}
      {tab === 'painel' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Avanço Físico (Demo)
              </span>
              <p className="mt-1 font-mono text-2xl font-bold text-blue-700 tabular-nums">64%</p>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                <div className="h-full w-[64%] rounded-full bg-blue-700" />
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Orçamento Total
              </span>
              <p className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                {formatCurrency(500000)}
              </p>
              <span className="text-[11px] text-slate-500">Obra de exemplo 220 m²</span>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700">
                Total Executado
              </span>
              <p className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                {formatCurrency(326900)}
              </p>
              <span className="text-[11px] text-emerald-700 inline-flex items-center gap-1">
                <TrendingUp className="h-3 w-3" /> Dentro do previsto
              </span>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-amber-700">
                Requisições Pendentes
              </span>
              <p className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">2</p>
              <span className="text-[11px] text-slate-500">Integrado ao estoque</span>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
              <h3 className="text-sm font-bold text-slate-900">
                O que o Gestor controla no MaisObra
              </h3>
              <ul className="space-y-2 text-xs text-slate-700">
                {[
                  'Cronograma completo por etapa com avanço físico e custo previsto x realizado.',
                  'Diário de obra com clima, equipe presente, ocorrências e fotos no Google Drive da obra.',
                  'Requisições de materiais com assinatura, aprovação do gestor e baixa/entrada no estoque.',
                  'Portais isolados para Construtor, Cliente e Visitante (fornecedores enviando propostas grátis).',
                  'Assinatura digital de propostas e orçamentos com código de verificação.',
                ].map((text) => (
                  <li key={text} className="flex items-start gap-2">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                    <span>{text}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900">Resumo de Etapas (Exemplo)</h3>
                <button
                  type="button"
                  onClick={() => setTab('cronograma')}
                  className="text-xs font-semibold text-blue-700 hover:underline"
                >
                  Ver todas
                </button>
              </div>
              <div className="space-y-3">
                {DEMO_ETAPAS.slice(0, 4).map((e) => (
                  <div key={e.nome} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-800">{e.nome}</span>
                      <span className="font-mono font-bold text-slate-900 tabular-nums">
                        {e.pct}%
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={`h-full rounded-full ${
                          e.pct === 100 ? 'bg-emerald-600' : 'bg-blue-700'
                        }`}
                        style={{ width: `${e.pct}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === 'cronograma' && (
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100">
            <h3 className="text-sm font-bold text-slate-900">
              Cronograma Físico-Financeiro (Exemplo Demo)
            </h3>
            <p className="text-xs text-slate-500">
              Acompanhamento de percentual concluído e desvio orçamentário por etapa.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase tracking-wider text-[10px]">
                <tr>
                  <th className="px-5 py-3">Etapa</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Progresso</th>
                  <th className="px-4 py-3 text-right">Previsto</th>
                  <th className="px-5 py-3 text-right">Realizado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {DEMO_ETAPAS.map((e) => (
                  <tr key={e.nome}>
                    <td className="px-5 py-3 font-semibold text-slate-900">{e.nome}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold ${
                          e.status === 'Concluída'
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                            : e.status === 'Em andamento'
                              ? 'border-blue-200 bg-blue-50 text-blue-700'
                              : 'border-slate-200 bg-slate-50 text-slate-600'
                        }`}
                      >
                        {e.status}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2 min-w-[120px]">
                        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100">
                          <div
                            className={`h-full rounded-full ${
                              e.pct === 100 ? 'bg-emerald-600' : 'bg-blue-700'
                            }`}
                            style={{ width: `${e.pct}%` }}
                          />
                        </div>
                        <span className="font-mono font-bold tabular-nums w-9 text-right">
                          {e.pct}%
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-600">
                      {formatCurrency(e.previsto)}
                    </td>
                    <td className="px-5 py-3 text-right font-mono font-semibold tabular-nums text-slate-900">
                      {formatCurrency(e.realizado)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'diario' && (
        <div className="space-y-3">
          {DEMO_DIARIO.map((entry) => (
            <div key={entry.data} className="rounded-xl border border-slate-200 bg-white p-4 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-bold text-slate-900">{entry.data}</span>
                <div className="flex items-center gap-2 text-[11px] text-slate-500">
                  <span className="rounded-md bg-slate-100 px-2 py-0.5 font-medium text-slate-700">
                    {entry.clima}
                  </span>
                  <span className="rounded-md bg-blue-50 px-2 py-0.5 font-medium text-blue-700">
                    {entry.equipe}
                  </span>
                </div>
              </div>
              <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">{entry.resumo}</p>
            </div>
          ))}
        </div>
      )}

      {tab === 'estoque' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
            <div className="flex items-center gap-2">
              <ClipboardCheck className="h-4 w-4 text-blue-700" />
              <h3 className="text-sm font-bold text-slate-900">Requisições de Material (Demo)</h3>
            </div>
            <div className="space-y-2.5">
              {DEMO_REQUISICOES.map((req) => (
                <div
                  key={req.codigo}
                  className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900 truncate">
                      {req.codigo} · {req.item}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Qtd: {req.qtd} · Destino: {req.destino}
                    </p>
                  </div>
                  <span className="rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-700 whitespace-nowrap">
                    {req.status}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
            <div className="flex items-center gap-2">
              <Package className="h-4 w-4 text-emerald-700" />
              <h3 className="text-sm font-bold text-slate-900">Saldo de Estoque (Demo)</h3>
            </div>
            <div className="space-y-2.5">
              {DEMO_ESTOQUE.map((st) => (
                <div
                  key={st.item}
                  className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900 truncate">{st.item}</p>
                    <p className="text-[11px] text-slate-500">Mínimo: {st.minimo}</p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="font-mono text-xs font-bold text-slate-900">{st.saldo}</p>
                    <span
                      className={`text-[10px] font-semibold ${
                        st.situacao === 'Repor'
                          ? 'text-red-700'
                          : st.situacao === 'Atenção'
                            ? 'text-amber-700'
                            : 'text-emerald-700'
                      }`}
                    >
                      {st.situacao}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'financeiro' && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Previsto x Realizado por Categoria (Exemplo Demo)
            </h3>
            <p className="text-xs text-slate-500">
              Controle completo de contas, notas fiscais, recibos e centro de custo.
            </p>
          </div>
          <div className="space-y-4">
            {DEMO_FINANCEIRO.map((row) => {
              const pct = Math.min(100, Math.round((row.gasto / row.orcamento) * 100));
              return (
                <div key={row.categoria} className="space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-slate-900">{row.categoria}</span>
                    <span className="font-mono tabular-nums text-slate-600">
                      <strong className="text-slate-900">{formatCurrency(row.gasto)}</strong> /{' '}
                      {formatCurrency(row.orcamento)} ({pct}%)
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-blue-700"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {tab === 'planos' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
            {PLAN_ORDER.map((planId) => {
              const plan = PLAN_CONFIGS[planId];
              return (
              <div
                key={plan.id}
                className="rounded-xl border border-slate-200 bg-white p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-2">
                  <h3 className="text-sm font-bold text-slate-900">{plan.name}</h3>
                  <p className="font-mono text-2xl font-bold text-slate-900 tabular-nums">
                    {formatCurrency(plan.priceMonthly)}
                    <span className="text-xs font-medium text-slate-500">/mês</span>
                  </p>
                  <p className="text-xs text-slate-600">
                    Até {plan.maxActiveProjects} obras ativas · {plan.maxArchivedProjects} arquivadas
                  </p>
                  <ul className="space-y-1.5 pt-2 text-[11px] text-slate-600">
                    {plan.highlights.slice(0, 4).map((h) => (
                      <li key={h} className="flex items-start gap-1.5">
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0 mt-0.5" />
                        <span>{h}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <button
                  type="button"
                  onClick={onCreateGestorAccount}
                  className="w-full rounded-lg bg-blue-700 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-800 transition-colors"
                >
                  Começar como Gestor
                </button>
              </div>
              );
            })}
          </div>
        </div>
      )}

      <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 flex items-center gap-2.5 text-xs text-slate-600">
        <ShieldCheck className="h-4 w-4 text-blue-700 shrink-0" />
        <span>
          Por segurança e privacidade, anunciantes têm acesso exclusivo aos <strong>Classificados</strong> e a esta <strong>Prévia de Demonstração</strong> com dados fictícios.
        </span>
      </div>
    </div>
  );
};
