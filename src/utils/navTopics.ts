import { ClassificadoItem, Fornecedor, ObraProject, TabId, UserRole } from '../types';
import { getEmAltaTopAdvertisers } from './classificadosRanking';
import { formatNumber } from './format';
import {
  computePhysicalProgress,
  computeProjectFinancialSummary,
  computeProjectViability,
  FINANCE_CATEGORIES_ORDER,
} from './viability';

export interface NavSignal {
  seq: number;
  type: string;
  value: string;
  sectionId?: string;
}

export interface TopicItem {
  id: string;
  label: string;
  shortLabel?: string;
  meta?: string;
  metaTone?: 'emerald' | 'amber' | 'red' | 'blue' | 'slate';
  actionType: string;
  actionValue: string;
  sectionId?: string;
}

export interface TopicGroup {
  heading: string;
  items: TopicItem[];
}

export function getTabTopics(params: {
  tab: TabId;
  project: ObraProject;
  activeRole: UserRole;
  canSeeFinance: boolean;
  canManageSuppliers: boolean;
  canManagePermissions?: boolean;
  classificados?: ClassificadoItem[];
  fornecedores?: Fornecedor[];
  fornecedorAnunciantes?: Fornecedor[];
}): TopicGroup[] {
  const {
    tab,
    project,
    activeRole,
    canSeeFinance,
    canManageSuppliers,
    canManagePermissions = activeRole === 'gestor',
    classificados = [],
    fornecedores = [],
    fornecedorAnunciantes = [],
  } = params;

  switch (tab) {
    case 'dashboard': {
      if (activeRole === 'visitante') {
        return [
          {
            heading: 'Visão Panorâmica',
            items: [
              {
                id: 'sec:sec-dash-resumo',
                label: 'Resumo da Obra',
                actionType: 'section',
                actionValue: 'resumo',
                sectionId: 'sec-dash-resumo',
              },
              {
                id: 'sec:sec-dash-kpis',
                label: 'Metragens & Frentes',
                actionType: 'section',
                actionValue: 'kpis',
                sectionId: 'sec-dash-kpis',
              },
            ],
          },
        ];
      }

      const avancoFisico = computePhysicalProgress(project.etapas);
      const finSummary = canSeeFinance ? computeProjectFinancialSummary(project) : null;
      const viability = canSeeFinance ? computeProjectViability(project) : null;

      const hubItems: TopicItem[] = [
        {
          id: 'hub:geral',
          label: 'Visão Geral',
          shortLabel: 'Visão Geral',
          meta: `${formatNumber(avancoFisico, 0)}%`,
          metaTone: 'blue',
          actionType: 'hub',
          actionValue: 'geral',
        },
        ...(canSeeFinance && finSummary
          ? [
              {
                id: 'hub:financeiro',
                label: 'Financeiro',
                shortLabel: 'Financeiro',
                meta: `${formatNumber(finSummary.pctPago, 0)}% pago`,
                metaTone: (finSummary.totalEmAberto > 0 ? 'amber' : 'emerald') as
                  | 'amber'
                  | 'emerald',
                actionType: 'hub',
                actionValue: 'financeiro',
              },
            ]
          : []),
        ...(canSeeFinance && activeRole !== 'cliente' && viability
          ? [
              {
                id: 'hub:viabilidade',
                label: 'Viabilidade',
                shortLabel: 'Viabilidade',
                meta: `${formatNumber(viability.margemMoPct, 0)}% M.O.`,
                metaTone: (viability.lucroMoTotal >= 0 ? 'emerald' : 'red') as
                  | 'emerald'
                  | 'red',
                actionType: 'hub',
                actionValue: 'viabilidade',
              },
            ]
          : []),
        {
          id: 'hub:resumo',
          label: 'Resumo da Obra',
          shortLabel: 'Resumo',
          meta: `${project.etapas.length} etp`,
          metaTone: 'slate',
          actionType: 'hub',
          actionValue: 'resumo',
        },
      ];

      return [
        {
          heading: 'Módulos no Painel Geral',
          items: hubItems,
        },
        {
          heading: 'Seções da Visão Geral',
          items: [
            {
              id: 'sec:sec-dash-resumo',
              label: 'Cabeçalho da Obra',
              actionType: 'section',
              actionValue: 'resumo',
              sectionId: 'sec-dash-resumo',
            },
            {
              id: 'sec:sec-dash-drive',
              label: 'Google Drive da Obra',
              shortLabel: 'Google Drive',
              meta: project.googleDriveConfig?.enabled ? 'Vinculado' : 'Pendente',
              metaTone: project.googleDriveConfig?.enabled ? 'emerald' : 'amber',
              actionType: 'section',
              actionValue: 'drive',
              sectionId: 'sec-dash-drive',
            },
            {
              id: 'sec:sec-dash-kpis',
              label: 'Indicadores (KPIs)',
              actionType: 'section',
              actionValue: 'kpis',
              sectionId: 'sec-dash-kpis',
            },
            {
              id: 'sec:sec-dash-central',
              label: 'Central Fin. / Viab. / Resumo',
              shortLabel: 'Central',
              actionType: 'section',
              actionValue: 'central',
              sectionId: 'sec-dash-central',
            },
            {
              id: 'sec:sec-dash-chart',
              label: 'Gráfico XY (Valores × Tempo)',
              actionType: 'section',
              actionValue: 'chart',
              sectionId: 'sec-dash-chart',
            },
            {
              id: 'sec:sec-dash-alerts',
              label: 'Alertas Críticos',
              actionType: 'section',
              actionValue: 'alerts',
              sectionId: 'sec-dash-alerts',
            },
            {
              id: 'sec:sec-dash-actions',
              label: 'Ações Rápidas',
              actionType: 'section',
              actionValue: 'actions',
              sectionId: 'sec-dash-actions',
            },
          ],
        },
      ];
    }

    case 'cronograma': {
      const viewItems: TopicItem[] = [
        {
          id: 'view:ambos',
          label: 'Todas as Etapas',
          shortLabel: 'Todas',
          meta: `${project.etapas.length}`,
          metaTone: 'slate',
          actionType: 'view',
          actionValue: 'ambos',
        },
        {
          id: 'view:gantt',
          label: 'Gráficos de Tempo',
          shortLabel: 'Gráficos',
          actionType: 'view',
          actionValue: 'gantt',
        },
      ];

      const stageItems: TopicItem[] = project.etapas.map((etp) => {
        const pct =
          etp.metragemPrevista > 0
            ? Math.min(100, (etp.metragemExecutada / etp.metragemPrevista) * 100)
            : etp.status === 'concluida'
              ? 100
              : 0;
        const tone: TopicItem['metaTone'] =
          pct >= 100 || etp.status === 'concluida'
            ? 'emerald'
            : etp.status === 'atrasada'
              ? 'red'
              : etp.status === 'em_andamento'
                ? 'blue'
                : 'slate';
        return {
          id: `stage:${etp.id}`,
          label: etp.nome,
          meta: `${formatNumber(pct, 0)}%`,
          metaTone: tone,
          actionType: 'stage',
          actionValue: etp.id,
        };
      });

      const groups: TopicGroup[] = [{ heading: 'Visualização', items: viewItems }];
      if (stageItems.length > 0) {
        groups.push({
          heading: `Etapas (${stageItems.length})`,
          items: stageItems,
        });
      }
      return groups;
    }

    case 'viabilidade': {
      const groups: TopicGroup[] = [
        {
          heading: 'Análise & Custos',
          items: [
            {
              id: 'sec:sec-viab-custos',
              label: 'Custo Efetivo & Lucro',
              shortLabel: 'Custos & Lucro',
              actionType: 'section',
              actionValue: 'custos',
              sectionId: 'sec-viab-custos',
            },
            {
              id: 'sec:sec-viab-metas',
              label: 'Projeção & Metas',
              shortLabel: 'Metas',
              actionType: 'section',
              actionValue: 'metas',
              sectionId: 'sec-viab-metas',
            },
            {
              id: 'chart:etapas_xy',
              label: 'Gráfico XY — Por Etapa',
              shortLabel: 'XY Etapas',
              actionType: 'chart',
              actionValue: 'etapas_xy',
              sectionId: 'sec-viab-grafico',
            },
            {
              id: 'chart:mensal_xy',
              label: 'Gráfico XY — Mensal',
              shortLabel: 'XY Mensal',
              actionType: 'chart',
              actionValue: 'mensal_xy',
              sectionId: 'sec-viab-grafico',
            },
            {
              id: 'chart:dispersao_xy',
              label: 'Gráfico XY — Dispersão',
              shortLabel: 'Dispersão',
              actionType: 'chart',
              actionValue: 'dispersao_xy',
              sectionId: 'sec-viab-grafico',
            },
            {
              id: 'sec:sec-viab-tabela',
              label: 'Tabela por Etapa',
              shortLabel: 'Tabela',
              actionType: 'section',
              actionValue: 'tabela',
              sectionId: 'sec-viab-tabela',
            },
          ],
        },
      ];

      if (project.etapas.length > 0) {
        groups.push({
          heading: `Etapas (${project.etapas.length})`,
          items: project.etapas.map((etp) => ({
            id: `stage:${etp.id}`,
            label: etp.nome,
            actionType: 'stage',
            actionValue: etp.id,
            sectionId: 'sec-viab-tabela',
          })),
        });
      }
      return groups;
    }

    case 'resumo': {
      return [
        {
          heading: 'Resumo da Obra',
          items: [
            {
              id: 'sec:sec-resumo-kpis',
              label: 'Indicadores Gerais',
              shortLabel: 'Indicadores',
              actionType: 'section',
              actionValue: 'kpis',
              sectionId: 'sec-resumo-kpis',
            },
            {
              id: 'sec:sec-resumo-etapas',
              label: 'Etapas & Avanço Físico',
              shortLabel: 'Etapas',
              actionType: 'section',
              actionValue: 'etapas',
              sectionId: 'sec-resumo-etapas',
            },
            {
              id: 'sec:sec-resumo-dias',
              label: 'Dias Trabalhados × Parados',
              shortLabel: 'Dias Obra',
              actionType: 'section',
              actionValue: 'dias',
              sectionId: 'sec-resumo-dias',
            },
            {
              id: 'sec:sec-resumo-faltas',
              label: 'Faltas da Equipe',
              shortLabel: 'Faltas',
              actionType: 'section',
              actionValue: 'faltas',
              sectionId: 'sec-resumo-faltas',
            },
            {
              id: 'sec:sec-resumo-sintese',
              label: 'Síntese & Paradas',
              shortLabel: 'Síntese',
              actionType: 'section',
              actionValue: 'sintese',
              sectionId: 'sec-resumo-sintese',
            },
          ],
        },
      ];
    }

    case 'financeiro': {
      return [
        {
          heading: 'Painel Financeiro',
          items: [
            {
              id: 'sec:sec-fin-recebimentos',
              label: 'Recebidos & A Receber',
              shortLabel: 'Recebimentos',
              actionType: 'section',
              actionValue: 'recebimentos',
              sectionId: 'sec-fin-recebimentos',
            },
            {
              id: 'overview:resumo',
              label: 'Resumo & Curva Mensal',
              shortLabel: 'Resumo',
              actionType: 'overview',
              actionValue: 'todas',
              sectionId: 'sec-fin-resumo',
            },
            {
              id: 'sec:sec-fin-calculadora',
              label: 'Calculadora m² & Efetivo',
              shortLabel: 'Calculadora',
              actionType: 'section',
              actionValue: 'calculadora',
              sectionId: 'sec-fin-calculadora',
            },
            {
              id: 'sec:sec-fin-categorias',
              label: 'Desembolso por Categoria',
              shortLabel: 'Categorias',
              actionType: 'section',
              actionValue: 'categorias',
              sectionId: 'sec-fin-categorias',
            },
            {
              id: 'filter:todas',
              label: 'Todos os Lançamentos',
              shortLabel: 'Lançamentos',
              meta: `${project.financeiro.length}`,
              metaTone: 'slate',
              actionType: 'filter',
              actionValue: 'todas',
              sectionId: 'sec-fin-lancamentos',
            },
          ],
        },
        {
          heading: 'Filtrar por Categoria',
          items: FINANCE_CATEGORIES_ORDER.map((cat) => {
            const count = project.financeiro.filter(
              (f) => f.tipo !== 'aporte' && f.categoria === cat
            ).length;
            return {
              id: `filter:${cat}`,
              label: cat,
              meta: count > 0 ? `${count}` : undefined,
              metaTone: 'slate' as const,
              actionType: 'filter',
              actionValue: cat,
              sectionId: 'sec-fin-lancamentos',
            };
          }),
        },
      ];
    }

    case 'compras': {
      const items: TopicItem[] = [
        {
          id: 'sub:compras',
          label: 'Compras & Notas Fiscais',
          shortLabel: 'Compras',
          meta: `${project.compras.length}`,
          metaTone: 'slate',
          actionType: 'subtab',
          actionValue: 'compras',
        },
      ];
      if (activeRole === 'gestor' || activeRole === 'construtor') {
        items.push({
          id: 'sub:visitantes',
          label: 'Envios de Visitantes',
          shortLabel: 'Visitantes',
          meta: `${(project.visitanteEnvios || []).length}`,
          metaTone: 'blue',
          actionType: 'subtab',
          actionValue: 'visitantes',
        });
      }
      return [{ heading: 'Suprimentos', items }];
    }

    case 'fornecedores': {
      const ativosGlobais = fornecedorAnunciantes.filter(
        (f) => f.statusAnuncio !== 'pausado'
      ).length;
      const items: TopicItem[] = [
        {
          id: 'view:todos',
          label: activeRole === 'gestor' ? 'Todos os Fornecedores' : 'Anunciantes Pagantes',
          shortLabel: activeRole === 'gestor' ? 'Todos' : 'Anunciantes',
          meta: `${activeRole === 'gestor' ? fornecedorAnunciantes.length + fornecedores.length : ativosGlobais}`,
          metaTone: 'slate',
          actionType: 'view',
          actionValue: activeRole === 'gestor' ? 'todos' : 'anunciantes',
        },
        {
          id: 'view:anunciantes',
          label: 'Anunciantes Pagantes (Global)',
          shortLabel: 'Anunciantes',
          meta: `${ativosGlobais}`,
          metaTone: 'blue',
          actionType: 'view',
          actionValue: 'anunciantes',
        },
      ];
      if (activeRole === 'gestor') {
        items.push({
          id: 'view:meus',
          label: 'Meus Cadastros (Privado)',
          shortLabel: 'Meus',
          meta: `${fornecedores.length}`,
          metaTone: 'emerald',
          actionType: 'view',
          actionValue: 'meus',
        });
      }
      return [{ heading: 'Diretório de Fornecedores', items }];
    }

    case 'orcamentos': {
      const pendentesAssinatura = project.assinaturas.filter((a) => a.status === 'pendente').length;
      return [
        {
          heading: 'Tipo de Envio',
          items: [
            {
              id: 'tipo:todos',
              label: 'Todos os Envios',
              shortLabel: 'Todos',
              meta: `${(project.visitanteEnvios || []).length}`,
              metaTone: 'slate',
              actionType: 'tipo',
              actionValue: 'todos',
            },
            {
              id: 'tipo:proposta',
              label: 'Propostas Comerciais',
              shortLabel: 'Propostas',
              actionType: 'tipo',
              actionValue: 'proposta',
            },
            {
              id: 'tipo:orcamento',
              label: 'Orçamentos',
              shortLabel: 'Orçamentos',
              actionType: 'tipo',
              actionValue: 'orcamento',
            },
            {
              id: 'tipo:foto_produto',
              label: 'Fotos de Produtos',
              shortLabel: 'Produtos',
              actionType: 'tipo',
              actionValue: 'foto_produto',
            },
            {
              id: 'tipo:foto_servico_acabado',
              label: 'Serviços Acabados',
              shortLabel: 'Serviços',
              actionType: 'tipo',
              actionValue: 'foto_servico_acabado',
            },
          ],
        },
        {
          heading: 'Por Situação',
          items: [
            {
              id: 'status:em_analise',
              label: 'Em Análise',
              actionType: 'status',
              actionValue: 'em_analise',
            },
            {
              id: 'status:aprovada',
              label: 'Aprovadas',
              actionType: 'status',
              actionValue: 'aprovada',
            },
          ],
        },
        {
          heading: 'Aprovações & Contratos',
          items: [
            {
              id: 'sec:sec-orc-assinaturas',
              label: 'Assinatura Digital',
              shortLabel: 'Assinaturas',
              meta: `${pendentesAssinatura > 0 ? `${pendentesAssinatura} pend.` : project.assinaturas.length}`,
              metaTone: pendentesAssinatura > 0 ? 'amber' : 'emerald',
              actionType: 'section',
              actionValue: 'assinaturas',
              sectionId: 'sec-orc-assinaturas',
            },
          ],
        },
      ];
    }

    case 'diario': {
      const regFaltasCount = (project.colaboradores ?? []).reduce(
        (acc, c) => acc + (c.faltas?.length ?? 0),
        0
      );
      const manFaltasCount = (project.faltasManuaisDiario ?? []).length;
      const totalFaltas = regFaltasCount + manFaltasCount;
      const totalConsumoEstoque = (project.estoque ?? []).reduce(
        (acc, item) => acc + item.movimentos.filter((m) => m.tipo === 'saida').length,
        0
      );
      return [
        {
          heading: 'Diário de Obra (RDO)',
          items: [
            {
              id: 'view:calendario',
              label: 'Modo Calendário',
              shortLabel: 'Calendário',
              meta: `${project.diarios.length}`,
              metaTone: 'slate',
              actionType: 'view',
              actionValue: 'calendario',
            },
            {
              id: 'view:lista',
              label: 'Lista Cronológica',
              shortLabel: 'Lista',
              actionType: 'view',
              actionValue: 'lista',
            },
            {
              id: 'sec:sec-diario-faltas',
              label: 'Apontamento de Faltas',
              shortLabel: 'Faltas',
              meta: `${totalFaltas}`,
              metaTone: totalFaltas > 0 ? 'amber' : 'slate',
              actionType: 'section',
              actionValue: 'faltas',
              sectionId: 'sec-diario-faltas',
            },
            {
              id: 'sec:sec-diario-estoque',
              label: 'Consumo de Estoque',
              shortLabel: 'Estoque',
              meta: `${totalConsumoEstoque}`,
              metaTone: totalConsumoEstoque > 0 ? 'emerald' : 'slate',
              actionType: 'section',
              actionValue: 'estoque',
              sectionId: 'sec-diario-estoque',
            },
          ],
        },
      ];
    }

    case 'colaboradores': {
      const cols = project.colaboradores ?? [];
      return [
        {
          heading: 'Modalidade da Equipe',
          items: [
            {
              id: 'mod:todos',
              label: 'Toda a Equipe',
              shortLabel: 'Todos',
              meta: `${cols.length}`,
              metaTone: 'slate',
              actionType: 'mod',
              actionValue: 'todos',
            },
            {
              id: 'mod:contratado',
              label: 'Contratados',
              meta: `${cols.filter((c) => c.modalidade === 'contratado').length}`,
              metaTone: 'blue',
              actionType: 'mod',
              actionValue: 'contratado',
            },
            {
              id: 'mod:diarista',
              label: 'Diaristas',
              meta: `${cols.filter((c) => c.modalidade === 'diarista').length}`,
              metaTone: 'amber',
              actionType: 'mod',
              actionValue: 'diarista',
            },
            {
              id: 'mod:empreita',
              label: 'Por Empreita',
              meta: `${cols.filter((c) => c.modalidade === 'empreita').length}`,
              metaTone: 'emerald',
              actionType: 'mod',
              actionValue: 'empreita',
            },
          ],
        },
      ];
    }

    case 'fotos': {
      return [
        {
          heading: 'Relatórios Fotográficos',
          items: [
            {
              id: 'sec:sec-fotos-auto',
              label: 'Entrega Automatizada',
              shortLabel: 'Automático',
              actionType: 'section',
              actionValue: 'auto',
              sectionId: 'sec-fotos-auto',
            },
            {
              id: 'sec:sec-fotos-galeria',
              label: 'Galeria de Campo',
              shortLabel: 'Galeria',
              meta: `${project.fotos.length}`,
              metaTone: 'slate',
              actionType: 'section',
              actionValue: 'galeria',
              sectionId: 'sec-fotos-galeria',
            },
          ],
        },
      ];
    }

    case 'assinaturas': {
      const pendentes = project.assinaturas.filter((a) => a.status === 'pendente').length;
      const assinados = project.assinaturas.filter((a) => a.status === 'assinado').length;
      return [
        {
          heading: 'Documentos',
          items: [
            {
              id: 'status:todos',
              label: 'Todos os Documentos',
              shortLabel: 'Todos',
              meta: `${project.assinaturas.length}`,
              metaTone: 'slate',
              actionType: 'status',
              actionValue: 'todos',
            },
            {
              id: 'status:pendente',
              label: 'Pendentes',
              meta: `${pendentes}`,
              metaTone: pendentes > 0 ? 'amber' : 'slate',
              actionType: 'status',
              actionValue: 'pendente',
            },
            {
              id: 'status:assinado',
              label: 'Assinados',
              meta: `${assinados}`,
              metaTone: 'emerald',
              actionType: 'status',
              actionValue: 'assinado',
            },
          ],
        },
      ];
    }

    case 'requisicoes': {
      const reqs = project.requisicoes || [];
      const aguardAprov = reqs.filter((r) => r.status === 'pendente_aprovacao').length;
      const aprovadas = reqs.filter((r) => r.status === 'aprovada').length;
      const recebidas = reqs.filter((r) => r.status === 'recebida').length;
      const recusadas = reqs.filter((r) => r.status === 'recusada').length;
      const rascunhos = reqs.filter((r) => r.status === 'rascunho').length;
      return [
        {
          heading: 'Requisições de Materiais',
          items: [
            {
              id: 'req:todas',
              label: 'Todas as Requisições',
              shortLabel: 'Todas',
              meta: `${reqs.length}`,
              metaTone: 'slate',
              actionType: 'status',
              actionValue: 'todas',
            },
            {
              id: 'req:rascunho',
              label: 'Aguard. Assinatura',
              shortLabel: 'Assinar',
              meta: `${rascunhos}`,
              metaTone: rascunhos > 0 ? 'amber' : 'slate',
              actionType: 'status',
              actionValue: 'rascunho',
            },
            {
              id: 'req:pendente_aprovacao',
              label: 'Aguard. Aprovação',
              shortLabel: 'Aprovar',
              meta: `${aguardAprov}`,
              metaTone: aguardAprov > 0 ? 'blue' : 'slate',
              actionType: 'status',
              actionValue: 'pendente_aprovacao',
            },
            {
              id: 'req:aprovada',
              label: 'Pendentes no Estoque',
              shortLabel: 'No Estoque',
              meta: `${aprovadas}`,
              metaTone: aprovadas > 0 ? 'amber' : 'slate',
              actionType: 'status',
              actionValue: 'aprovada',
            },
            {
              id: 'req:recebida',
              label: 'Recebidas no Estoque',
              shortLabel: 'Recebidas',
              meta: `${recebidas}`,
              metaTone: 'emerald',
              actionType: 'status',
              actionValue: 'recebida',
            },
            {
              id: 'req:recusada',
              label: 'Recusadas',
              shortLabel: 'Recusadas',
              meta: `${recusadas}`,
              metaTone: recusadas > 0 ? 'red' : 'slate',
              actionType: 'status',
              actionValue: 'recusada',
            },
          ],
        },
      ];
    }

    case 'estoque': {
      const criticos = project.estoque.filter((i) => i.quantidadeAtual <= i.estoqueMinimo).length;
      const pendentesReq = (project.requisicoes || []).filter((r) => r.status === 'aprovada').length;
      return [
        {
          heading: 'Estoque de Materiais',
          items: [
            {
              id: 'stock:todos',
              label: 'Todos os Materiais',
              shortLabel: 'Todos',
              meta: `${project.estoque.length}`,
              metaTone: 'slate',
              actionType: 'stock',
              actionValue: 'todos',
            },
            {
              id: 'stock:pendentes',
              label: 'Requisições Pendentes',
              shortLabel: 'Pendentes',
              meta: `${pendentesReq}`,
              metaTone: pendentesReq > 0 ? 'amber' : 'slate',
              actionType: 'stock',
              actionValue: 'pendentes',
            },
            {
              id: 'stock:critico',
              label: 'Abaixo do Mínimo',
              shortLabel: 'Críticos',
              meta: `${criticos}`,
              metaTone: criticos > 0 ? 'red' : 'emerald',
              actionType: 'stock',
              actionValue: 'critico',
            },
          ],
        },
      ];
    }

    case 'perdas': {
      return [
        {
          heading: 'Perdas & Retrabalhos',
          items: [
            {
              id: 'tipo:todos',
              label: 'Todos os Registros',
              shortLabel: 'Todos',
              meta: `${project.perdas.length}`,
              metaTone: 'slate',
              actionType: 'tipo',
              actionValue: 'todos',
            },
            {
              id: 'tipo:perda_material',
              label: 'Perdas de Material',
              shortLabel: 'Material',
              actionType: 'tipo',
              actionValue: 'perda_material',
            },
            {
              id: 'tipo:retrabalho',
              label: 'Retrabalhos',
              actionType: 'tipo',
              actionValue: 'retrabalho',
            },
          ],
        },
      ];
    }

    case 'permissoes': {
      return [
        {
          heading: 'Portais & Permissões',
          items: [
            {
              id: 'sec:sec-perm-portais',
              label: 'Perfis de Acesso',
              shortLabel: 'Perfis',
              actionType: 'section',
              actionValue: 'portais',
              sectionId: 'sec-perm-portais',
            },
            {
              id: 'sec:sec-perm-matriz',
              label: 'Matriz de Permissões',
              shortLabel: 'Matriz',
              actionType: 'section',
              actionValue: 'matriz',
              sectionId: 'sec-perm-matriz',
            },
            {
              id: 'sec:sec-perm-push',
              label: 'Notificações Push',
              shortLabel: 'Push',
              actionType: 'section',
              actionValue: 'push',
              sectionId: 'sec-perm-push',
            },
          ],
        },
      ];
    }

    case 'classificados': {
      const catalogAds = classificados.filter((c) => c.anunciantePerfil === 'anunciante');
      const destaquesCount = catalogAds.filter((c) => Boolean(c.destaque)).length;
      const emAltaCount = getEmAltaTopAdvertisers(classificados, 5).length;
      const terrenosCount = classificados.filter((c) => c.categoria === 'terreno').length;
      const reformaCount = classificados.filter((c) => c.categoria === 'casa_reforma').length;
      const construcaoCount = classificados.filter(
        (c) => c.categoria === 'casa_construcao'
      ).length;
      const servicosCount = classificados.filter((c) => c.categoria === 'servico').length;
      const compraContratoCount = classificados.filter(
        (c) => c.categoria === 'compra_contrato'
      ).length;
      const items: TopicItem[] = [
        {
          id: 'view:todos',
          label: 'Todos os Anúncios',
          shortLabel: 'Todos',
          meta: `${classificados.length}`,
          metaTone: 'slate',
          actionType: 'view',
          actionValue: 'todos',
        },
        {
          id: 'view:destaques',
          label: 'Destaques',
          shortLabel: 'Destaques',
          meta: `${destaquesCount}`,
          metaTone: destaquesCount > 0 ? 'amber' : 'slate',
          actionType: 'view',
          actionValue: 'destaques',
        },
        {
          id: 'view:em_alta',
          label: 'Em Alta',
          shortLabel: 'Em Alta',
          meta: `${emAltaCount}`,
          metaTone: emAltaCount > 0 ? 'emerald' : 'slate',
          actionType: 'view',
          actionValue: 'em_alta',
        },
        {
          id: 'view:terreno',
          label: 'Terrenos',
          shortLabel: 'Terrenos',
          meta: `${terrenosCount}`,
          metaTone: terrenosCount > 0 ? 'emerald' : 'slate',
          actionType: 'view',
          actionValue: 'terreno',
        },
        {
          id: 'view:casa_reforma',
          label: 'Reformas',
          shortLabel: 'Reformas',
          meta: `${reformaCount}`,
          metaTone: reformaCount > 0 ? 'amber' : 'slate',
          actionType: 'view',
          actionValue: 'casa_reforma',
        },
        {
          id: 'view:casa_construcao',
          label: 'Construções',
          shortLabel: 'Construções',
          meta: `${construcaoCount}`,
          metaTone: construcaoCount > 0 ? 'blue' : 'slate',
          actionType: 'view',
          actionValue: 'casa_construcao',
        },
        {
          id: 'view:servico',
          label: 'Serviços & Portfólios',
          shortLabel: 'Serviços',
          meta: `${servicosCount}`,
          metaTone: servicosCount > 0 ? 'emerald' : 'slate',
          actionType: 'view',
          actionValue: 'servico',
        },
        {
          id: 'view:compra_contrato',
          label: 'Compra / Contrato',
          shortLabel: 'Compra / Contrato',
          meta: `${compraContratoCount}`,
          metaTone: compraContratoCount > 0 ? 'amber' : 'slate',
          actionType: 'view',
          actionValue: 'compra_contrato',
        },
      ];
      return [
        {
          heading: 'Classificados',
          items,
        },
      ];
    }

    case 'visitante_portal': {
      return [
        {
          heading: 'Portal do Visitante',
          items: [
            {
              id: 'sec:sec-visit-empresa',
              label: 'Cadastro da Empresa (CNPJ)',
              shortLabel: 'Empresa',
              actionType: 'section',
              actionValue: 'empresa',
              sectionId: 'sec-visit-empresa',
            },
            {
              id: 'sec:sec-visit-envio',
              label: 'Enviar Proposta / Fotos',
              shortLabel: 'Enviar',
              actionType: 'section',
              actionValue: 'envio',
              sectionId: 'sec-visit-envio',
            },
            {
              id: 'sec:sec-visit-historico',
              label: 'Meus Envios',
              shortLabel: 'Envios',
              meta: `${(project.visitanteEnvios || []).length}`,
              metaTone: 'slate',
              actionType: 'section',
              actionValue: 'historico',
              sectionId: 'sec-visit-historico',
            },
          ],
        },
      ];
    }

    case 'configuracoes': {
      if (activeRole === 'construtor') {
        return [
          {
            heading: 'Configurações',
            items: [
              {
                id: 'sec:sec-cfg-aparencia',
                label: 'Idioma & Tema',
                shortLabel: 'Idioma/Tema',
                actionType: 'section',
                actionValue: 'aparencia',
                sectionId: 'sec-cfg-aparencia',
              },
              {
                id: 'sec:sec-cfg-cores',
                label: 'Cores do App',
                shortLabel: 'Cores',
                actionType: 'section',
                actionValue: 'cores',
                sectionId: 'sec-cfg-cores',
              },
              {
                id: 'sec:sec-cfg-fontes',
                label: 'Fontes do App',
                shortLabel: 'Fontes',
                actionType: 'section',
                actionValue: 'fontes',
                sectionId: 'sec-cfg-fontes',
              },
              {
                id: 'sec:sec-cfg-suporte',
                label: 'Chat / Suporte',
                shortLabel: 'Suporte',
                actionType: 'section',
                actionValue: 'suporte',
                sectionId: 'sec-cfg-suporte',
              },
            ],
          },
        ];
      }
      const items: TopicItem[] = [
        {
          id: 'sec:sec-cfg-drive',
          label: 'Google Drive da Obra',
          shortLabel: 'Google Drive',
          meta: project.googleDriveConfig?.enabled ? 'Vinculado' : 'Pendente',
          metaTone: project.googleDriveConfig?.enabled ? 'emerald' : 'amber',
          actionType: 'section',
          actionValue: 'drive',
          sectionId: 'sec-cfg-drive',
        },
        {
          id: 'sec:sec-cfg-usuario',
          label: 'Dados do Usuário & Senha',
          shortLabel: 'Usuário',
          actionType: 'section',
          actionValue: 'usuario',
          sectionId: 'sec-cfg-usuario',
        },
        {
          id: 'sec:sec-cfg-obra',
          label: 'Parâmetros da Obra',
          shortLabel: 'Obra',
          actionType: 'section',
          actionValue: 'obra',
          sectionId: 'sec-cfg-obra',
        },
        {
          id: 'sec:sec-cfg-aparencia',
          label: 'Idioma, Tema & Cores',
          shortLabel: 'Aparência',
          actionType: 'section',
          actionValue: 'aparencia',
          sectionId: 'sec-cfg-aparencia',
        },
      ];
      if (activeRole === 'gestor') {
        items.push(
          {
            id: 'sec:sec-cfg-equipe',
            label: 'Equipe & Usuários do Plano',
            shortLabel: 'Equipe',
            actionType: 'section',
            actionValue: 'equipe',
            sectionId: 'sec-cfg-equipe',
          },
          {
            id: 'sec:sec-cfg-visitante',
            label: 'Acesso da Obra (Perfis)',
            shortLabel: 'Acessos',
            actionType: 'section',
            actionValue: 'visitante',
            sectionId: 'sec-cfg-visitante',
          }
        );
      }
      if (canManagePermissions || activeRole === 'gestor') {
        items.push(
          {
            id: 'sec:sec-cfg-permissoes',
            label: 'Portais & Permissões',
            shortLabel: 'Portais',
            actionType: 'section',
            actionValue: 'permissoes',
            sectionId: 'sec-cfg-permissoes',
          },
          {
            id: 'sec:sec-perm-matriz',
            label: 'Matriz de Permissões',
            shortLabel: 'Permissões',
            actionType: 'section',
            actionValue: 'matriz',
            sectionId: 'sec-perm-matriz',
          },
          {
            id: 'sec:sec-perm-push',
            label: 'Notificações Push',
            shortLabel: 'Push',
            actionType: 'section',
            actionValue: 'push',
            sectionId: 'sec-perm-push',
          }
        );
      }
      if (activeRole === 'gestor') {
        items.push({
          id: 'sec:sec-cfg-ciclo',
          label: 'Arquivar ou Excluir Obra',
          shortLabel: 'Arquivar',
          actionType: 'section',
          actionValue: 'ciclo',
          sectionId: 'sec-cfg-ciclo',
        });
      }
      return [{ heading: 'Configurações', items }];
    }

    default:
      return canSeeFinance ? [] : [];
  }
}
