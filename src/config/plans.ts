import {
  ObraProject,
  PlanTier,
  SubscriptionFeatureKey,
  SubscriptionState,
  SubscriptionStatus,
  TeamInviteRole,
  TeamMemberInvite,
} from '../types';

/**
 * Chave global reversível para cobrança e bloqueios de plano.
 * Defina como `true` quando quiser reativar a exigência de pagamento,
 * paywall, travas por plano e limites de obras/equipe/anunciantes.
 */
export const PAYMENT_ENFORCEMENT_ENABLED = false;

export type PaidPlanTier = Exclude<PlanTier, 'none'>;

export interface PlanDefinition {
  id: PaidPlanTier;
  name: string;
  tagline: string;
  priceMonthly: number;
  priceCents: number;
  priceFormatted: string;
  badge?: string;
  accentTone: 'slate' | 'blue' | 'amber' | 'emerald';
  maxActiveProjects: number;
  maxArchivedProjects: number;
  maxTotalProjects: number;
  maxManagers: number;
  maxBuilders: number;
  maxClients: number;
  maxVisitors: number;
  lockedFeatures: SubscriptionFeatureKey[];
  unlockedFeatures: SubscriptionFeatureKey[];
  highlights: string[];
}

export const PLAN_ORDER: PaidPlanTier[] = ['bronze', 'prata', 'ouro', 'platinum'];

export const PLAN_CONFIGS: Record<PaidPlanTier, PlanDefinition> = {
  bronze: {
    id: 'bronze',
    name: 'Plano Bronze',
    tagline: 'Essencial para o gestor autônomo gerenciar sua obra principal.',
    priceMonthly: 89.9,
    priceCents: 8990,
    priceFormatted: 'R$ 89,90',
    accentTone: 'slate',
    maxActiveProjects: 1,
    maxArchivedProjects: 1,
    maxTotalProjects: 2,
    maxManagers: 1,
    maxBuilders: 1,
    maxClients: 1,
    maxVisitors: 1,
    lockedFeatures: ['visitante_portal', 'assinatura_digital', 'classificados'],
    unlockedFeatures: [],
    highlights: [
      '01 obra ativa + 01 obra arquivada (máx. 2 obras)',
      '1 Gestor, 1 Construtor, 1 Cliente e 1 Visitante',
      'Cronograma, diário RDO, financeiro, compras e estoque',
    ],
  },
  prata: {
    id: 'prata',
    name: 'Plano Prata',
    tagline: 'Ideal para construtoras em crescimento com equipe e clientes.',
    priceMonthly: 149.9,
    priceCents: 14990,
    priceFormatted: 'R$ 149,90',
    badge: 'Mais Popular',
    accentTone: 'blue',
    maxActiveProjects: 3,
    maxArchivedProjects: 3,
    maxTotalProjects: 6,
    maxManagers: 1,
    maxBuilders: 2,
    maxClients: 3,
    maxVisitors: 1,
    lockedFeatures: [],
    unlockedFeatures: ['visitante_portal', 'assinatura_digital', 'classificados'],
    highlights: [
      '03 obras ativas + 03 obras arquivadas (máx. 6 obras)',
      '1 Gestor, 2 Construtores, 3 Clientes e 1 Visitante',
      'Portal do Visitante, Assinatura Digital e acesso à vitrine Classificados',
    ],
  },
  ouro: {
    id: 'ouro',
    name: 'Plano Ouro',
    tagline: 'Operação completa com múltiplos canteiros e 100% dos recursos.',
    priceMonthly: 299.99,
    priceCents: 29999,
    priceFormatted: 'R$ 299,99',
    badge: 'Recomendado',
    accentTone: 'amber',
    maxActiveProjects: 10,
    maxArchivedProjects: 10,
    maxTotalProjects: 20,
    maxManagers: 2,
    maxBuilders: 5,
    maxClients: 10,
    maxVisitors: 1,
    lockedFeatures: [],
    unlockedFeatures: ['visitante_portal', 'assinatura_digital', 'classificados'],
    highlights: [
      '10 obras ativas + 10 obras arquivadas (máx. 20 obras)',
      '2 Gestores, 5 Construtores, 10 Clientes e 1 Visitante',
      '100% do sistema liberado, incluindo Classificados',
    ],
  },
  platinum: {
    id: 'platinum',
    name: 'Plano Platinum',
    tagline: 'Escala corporativa para incorporadoras e grandes carteiras.',
    priceMonthly: 999.99,
    priceCents: 99999,
    priceFormatted: 'R$ 999,99',
    badge: 'Corporativo',
    accentTone: 'emerald',
    maxActiveProjects: 50,
    maxArchivedProjects: 50,
    maxTotalProjects: 100,
    maxManagers: 2,
    maxBuilders: 10,
    maxClients: 50,
    maxVisitors: 1,
    lockedFeatures: [],
    unlockedFeatures: ['visitante_portal', 'assinatura_digital', 'classificados'],
    highlights: [
      '50 obras ativas + 50 obras arquivadas (máx. 100 obras)',
      '2 Gestores, 10 Construtores, 50 Clientes e 1 Visitante',
      '100% do sistema liberado com alta capacidade de clientes',
    ],
  },
};

export const FEATURE_META: Record<
  SubscriptionFeatureKey,
  {
    label: string;
    shortLabel: string;
    description: string;
    minPlan: PaidPlanTier;
  }
> = {
  visitante_portal: {
    label: 'Portal do Visitante',
    shortLabel: 'Portal Visitante',
    description:
      'Libera credenciais exclusivas para fornecedores e visitantes enviarem propostas comerciais, orçamentos e portfólios com CNPJ.',
    minPlan: 'prata',
  },
  assinatura_digital: {
    label: 'Assinatura Digital',
    shortLabel: 'Assinatura Digital',
    description:
      'Assinatura eletrônica com hash SHA-256 em propostas, orçamentos, boletins de medição e termos de entrega.',
    minPlan: 'prata',
  },
  classificados: {
    label: 'Classificados',
    shortLabel: 'Classificados',
    description:
      'Vitrine compartilhada entre todos os Gestores, Portais de Clientes e o Portal do Anunciante (independente do Portal do Visitante da obra). Regras de cobrança salvas (ainda inativas): Anunciante Comum R$ 29,90/mês (2 anúncios sem Destaque) ou Pacote Destaque R$ 69,90/mês (3 anúncios + 1 anúncio Destaque).',
    minPlan: 'prata',
  },
};

export interface ClassificadosPlanDefinition {
  id: 'basico' | 'destaque';
  checkoutId: 'classificados_basico' | 'classificados_destaque';
  name: string;
  shortName: string;
  priceMonthly: number;
  priceCents: number;
  priceFormatted: string;
  maxAnuncios: number;
  maxDestaques: number;
  description: string;
  highlights: string[];
}

export const CLASSIFICADOS_PLAN_CONFIGS: Record<'basico' | 'destaque', ClassificadosPlanDefinition> = {
  basico: {
    id: 'basico',
    checkoutId: 'classificados_basico',
    name: 'Plano Anunciante (Comum)',
    shortName: 'Comum',
    priceMonthly: 29.9,
    priceCents: 2990,
    priceFormatted: 'R$ 29,90',
    maxAnuncios: 2,
    maxDestaques: 0,
    description:
      'Direito a até 2 anúncios ativos nos Classificados (sem inclusão na vitrine Destaques), com fotos no próprio Google Drive.',
    highlights: [
      'Até 2 anúncios ativos nos Classificados',
      'Sem espaço na vitrine Destaques',
      'Google Drive próprio independente de qualquer obra',
      'Elegível ao Top 5 Em Alta via avaliações positivas',
    ],
  },
  destaque: {
    id: 'destaque',
    checkoutId: 'classificados_destaque',
    name: 'Pacote Destaque (Classificados)',
    shortName: 'Destaque',
    priceMonthly: 69.9,
    priceCents: 6990,
    priceFormatted: 'R$ 69,90',
    maxAnuncios: 3,
    maxDestaques: 1,
    description:
      'Direito a até 3 anúncios comuns nos Classificados + 1 anúncio na vitrine Destaques, com fotos no próprio Google Drive.',
    highlights: [
      'Até 3 anúncios comuns nos Classificados',
      '+ 1 anúncio garantido na vitrine Destaques',
      'Selo Destaque nos cards e detalhes do anúncio',
      'Elegível ao Top 5 Em Alta via avaliações positivas',
    ],
  },
};

export const VISITANTE_PREMIUM_PLAN = {
  id: 'visitante_premium' as const,
  name: CLASSIFICADOS_PLAN_CONFIGS.basico.name,
  priceMonthly: CLASSIFICADOS_PLAN_CONFIGS.basico.priceMonthly,
  priceCents: CLASSIFICADOS_PLAN_CONFIGS.basico.priceCents,
  priceFormatted: CLASSIFICADOS_PLAN_CONFIGS.basico.priceFormatted,
  maxAnuncios: CLASSIFICADOS_PLAN_CONFIGS.basico.maxAnuncios,
  maxDestaques: CLASSIFICADOS_PLAN_CONFIGS.basico.maxDestaques,
  description: CLASSIFICADOS_PLAN_CONFIGS.basico.description,
  highlights: CLASSIFICADOS_PLAN_CONFIGS.basico.highlights,
};

export const CLASSIFICADOS_DESTAQUE_PLAN = CLASSIFICADOS_PLAN_CONFIGS.destaque;

export const ANUNCIANTE_CLASSIFICADOS_PLAN = VISITANTE_PREMIUM_PLAN;

export const SUBSCRIPTION_STATUS_LABELS: Record<SubscriptionStatus, string> = {
  active: 'Ativa',
  past_due: 'Pagamento em Atraso',
  canceled: 'Cancelada',
  unpaid: 'Inadimplente / Pendente',
};

export function addDaysISO(days: number, from = new Date()): string {
  const next = new Date(from.getTime() + days * 24 * 60 * 60 * 1000);
  return next.toISOString();
}

export function buildSubscriptionFromTier(
  tier: PlanTier,
  status: SubscriptionStatus = 'active',
  overrides?: Partial<SubscriptionState>
): SubscriptionState {
  const nowIso = new Date().toISOString();
  if (tier === 'none') {
    return {
      planTier: 'none',
      subscriptionStatus: status,
      maxActiveProjects: 0,
      maxArchivedProjects: 0,
      maxManagers: 1,
      maxBuilders: 0,
      maxClients: 0,
      maxVisitors: 0,
      currentPeriodEnd: nowIso,
      billingProvider: 'manual',
      updatedAt: nowIso,
      ...overrides,
    };
  }

  const cfg = PLAN_CONFIGS[tier];
  return {
    planTier: tier,
    subscriptionStatus: status,
    maxActiveProjects: cfg.maxActiveProjects,
    maxArchivedProjects: cfg.maxArchivedProjects,
    maxManagers: cfg.maxManagers,
    maxBuilders: cfg.maxBuilders,
    maxClients: cfg.maxClients,
    maxVisitors: cfg.maxVisitors,
    currentPeriodEnd: overrides?.currentPeriodEnd ?? addDaysISO(30),
    billingProvider: overrides?.billingProvider ?? 'manual',
    lastPaymentAt: overrides?.lastPaymentAt ?? (status === 'active' ? nowIso : undefined),
    updatedAt: nowIso,
    ...overrides,
  };
}

export function createDefaultSubscription(): SubscriptionState {
  return buildSubscriptionFromTier('bronze', 'active', {
    currentPeriodEnd: addDaysISO(30),
    billingProvider: 'manual',
  });
}

export function buildDeveloperFullAccessSubscription(): SubscriptionState {
  const nowIso = new Date().toISOString();
  return {
    planTier: 'platinum',
    subscriptionStatus: 'active',
    maxActiveProjects: 999,
    maxArchivedProjects: 999,
    maxManagers: 999,
    maxBuilders: 999,
    maxClients: 999,
    maxVisitors: 999,
    currentPeriodEnd: addDaysISO(3650),
    billingProvider: 'manual',
    lastPaymentAt: nowIso,
    developerFullAccess: true,
    updatedAt: nowIso,
  };
}

export function isSubscriptionPeriodExpired(sub: SubscriptionState, now = new Date()): boolean {
  if (!PAYMENT_ENFORCEMENT_ENABLED) return false;
  if (sub.developerFullAccess) return false;
  if (!sub.currentPeriodEnd) return true;
  const endTs = Date.parse(sub.currentPeriodEnd);
  if (!Number.isFinite(endTs)) return true;
  return endTs < now.getTime();
}

export function isSubscriptionActive(sub: SubscriptionState, now = new Date()): boolean {
  if (!PAYMENT_ENFORCEMENT_ENABLED) return true;
  if (sub.developerFullAccess) return true;
  if (sub.planTier === 'none') return false;
  if (sub.subscriptionStatus !== 'active') return false;
  return !isSubscriptionPeriodExpired(sub, now);
}

export function getPlanDisplayName(tier: PlanTier): string {
  if (tier === 'none') return 'Sem Plano Ativo';
  return PLAN_CONFIGS[tier]?.name ?? 'Plano Bronze';
}

export function hasPlanFeature(
  sub: SubscriptionState,
  feature: SubscriptionFeatureKey
): boolean {
  if (!PAYMENT_ENFORCEMENT_ENABLED) return true;
  if (sub.developerFullAccess) return true;
  if (sub.planTier === 'none') return false;
  const cfg = PLAN_CONFIGS[sub.planTier];
  if (!cfg) return false;
  return !cfg.lockedFeatures.includes(feature);
}

export function getMinimumPlanForFeature(feature: SubscriptionFeatureKey): PaidPlanTier {
  return FEATURE_META[feature].minPlan;
}

export function getNextHigherPlan(tier: PlanTier): PaidPlanTier | null {
  if (tier === 'none') return 'bronze';
  const idx = PLAN_ORDER.indexOf(tier);
  if (idx < 0 || idx >= PLAN_ORDER.length - 1) return null;
  return PLAN_ORDER[idx + 1];
}

export interface UsageCounts {
  activeProjects: number;
  archivedProjects: number;
  totalProjects: number;
  managers: number;
  builders: number;
  clients: number;
  visitors: number;
  totalUsers: number;
}

function normalizeQuotaKey(cpfCnpj?: string, username?: string, fallback?: string): string {
  const digits = (cpfCnpj || '').replace(/\D/g, '');
  if (digits.length === 11 || digits.length === 14) return `doc:${digits}`;
  const cleanUser = (username || '').trim().toLowerCase();
  if (cleanUser) return `user:${cleanUser}`;
  return (fallback || '').trim().toLowerCase();
}

export function computeUsageCounts(
  projects: ObraProject[],
  teamMembers: TeamMemberInvite[] = []
): UsageCounts {
  const activeProjects = projects.filter((p) => !p.arquivada).length;
  const archivedProjects = projects.filter((p) => Boolean(p.arquivada)).length;
  const totalProjects = projects.length;

  const extraManagers = teamMembers.filter((m) => m.ativo && m.role === 'gestor').length;
  const managers = 1 + extraManagers;

  const builderSet = new Set<string>();
  const clientSet = new Set<string>();
  const visitorSet = new Set<string>();

  for (const m of teamMembers) {
    if (!m.ativo) continue;
    const key = normalizeQuotaKey(m.cpf, m.username || m.emailOrUsername, m.id);
    if (m.role === 'construtor') builderSet.add(key);
    if (m.role === 'cliente') clientSet.add(key);
    if (m.role === 'visitante') visitorSet.add(key);
  }

  for (const p of projects) {
    const cAcc = p.projectAccounts?.construtor;
    if (cAcc?.ativo) {
      builderSet.add(normalizeQuotaKey(cAcc.cpfCnpj, cAcc.username, `${p.id}:construtor`));
    }
    const clAcc = p.projectAccounts?.cliente;
    if (clAcc?.ativo) {
      clientSet.add(normalizeQuotaKey(clAcc.cpfCnpj, clAcc.username, `${p.id}:cliente`));
    }
    const vAcc = p.projectAccounts?.visitante;
    if (vAcc?.ativo) {
      visitorSet.add(normalizeQuotaKey(vAcc.cpfCnpj, vAcc.username, `${p.id}:visitante`));
    }
  }

  const builders = builderSet.size;
  const clients = clientSet.size;
  const visitors = visitorSet.size;

  return {
    activeProjects,
    archivedProjects,
    totalProjects,
    managers,
    builders,
    clients,
    visitors,
    totalUsers: managers + builders + clients + visitors,
  };
}

export interface UpgradeModalPayload {
  reason:
    | 'feature_locked'
    | 'active_projects_limit'
    | 'archived_projects_limit'
    | 'user_limit'
    | 'inactive_subscription';
  feature?: SubscriptionFeatureKey;
  roleLimit?: TeamInviteRole;
  title: string;
  description: string;
  recommendedPlan: PaidPlanTier;
  currentCount?: number;
  limitCount?: number;
}

export function checkCanCreateOrActivateProject(
  sub: SubscriptionState,
  projects: ObraProject[],
  action: 'create' | 'unarchive'
): { allowed: true } | { allowed: false; upgrade: UpgradeModalPayload } {
  if (!PAYMENT_ENFORCEMENT_ENABLED) {
    return { allowed: true };
  }
  if (sub.developerFullAccess) {
    return { allowed: true };
  }
  if (!isSubscriptionActive(sub)) {
    return {
      allowed: false,
      upgrade: {
        reason: 'inactive_subscription',
        title: 'Assinatura Inativa ou Pendente',
        description:
          'Sua assinatura precisa estar ativa para cadastrar ou reativar obras. Seus dados existentes permanecem protegidos.',
        recommendedPlan: sub.planTier === 'none' ? 'bronze' : sub.planTier,
      },
    };
  }

  const activeCount = projects.filter((p) => !p.arquivada).length;
  const totalCount = projects.length;
  const maxActive = sub.maxActiveProjects;
  const maxTotal = sub.maxActiveProjects + sub.maxArchivedProjects;

  if (activeCount >= maxActive || (action === 'create' && totalCount >= maxTotal)) {
    const nextPlan = getNextHigherPlan(sub.planTier) ?? 'platinum';
    return {
      allowed: false,
      upgrade: {
        reason: 'active_projects_limit',
        title:
          action === 'create'
            ? `Limite de ${maxActive} obra${maxActive > 1 ? 's' : ''} ativa${maxActive > 1 ? 's' : ''} atingido`
            : `Limite de ${maxActive} obra${maxActive > 1 ? 's' : ''} ativa${maxActive > 1 ? 's' : ''} ao desarquivar`,
        description:
          sub.planTier === 'bronze'
            ? 'O Plano Bronze permite no máximo 01 obra ativa por vez (e 01 arquivada). Faça upgrade para o Plano Prata para gerenciar até 3 obras ativas simultâneas.'
            : `Seu ${getPlanDisplayName(sub.planTier)} atingiu o limite de ${activeCount}/${maxActive} obras ativas. Faça upgrade para o ${PLAN_CONFIGS[nextPlan].name} para expandir sua capacidade.`,
        recommendedPlan: nextPlan,
        currentCount: activeCount,
        limitCount: maxActive,
      },
    };
  }

  return { allowed: true };
}

export function checkCanArchiveProject(
  sub: SubscriptionState,
  projects: ObraProject[]
): { allowed: true } | { allowed: false; upgrade: UpgradeModalPayload } {
  if (!PAYMENT_ENFORCEMENT_ENABLED) {
    return { allowed: true };
  }
  if (sub.developerFullAccess) {
    return { allowed: true };
  }
  if (!isSubscriptionActive(sub)) {
    return {
      allowed: false,
      upgrade: {
        reason: 'inactive_subscription',
        title: 'Assinatura Inativa ou Pendente',
        description:
          'Regularize sua assinatura para arquivar ou alterar o status das obras.',
        recommendedPlan: sub.planTier === 'none' ? 'bronze' : sub.planTier,
      },
    };
  }

  const archivedCount = projects.filter((p) => Boolean(p.arquivada)).length;
  const maxArchived = sub.maxArchivedProjects;

  if (archivedCount >= maxArchived) {
    const nextPlan = getNextHigherPlan(sub.planTier) ?? 'platinum';
    return {
      allowed: false,
      upgrade: {
        reason: 'archived_projects_limit',
        title: `Limite de ${maxArchived} obra${maxArchived > 1 ? 's' : ''} arquivada${maxArchived > 1 ? 's' : ''} atingido`,
        description: `Você já possui ${archivedCount}/${maxArchived} obras arquivadas no ${getPlanDisplayName(sub.planTier)}. Faça upgrade para o ${PLAN_CONFIGS[nextPlan].name} ou exclua uma obra arquivada antiga para liberar espaço.`,
        recommendedPlan: nextPlan,
        currentCount: archivedCount,
        limitCount: maxArchived,
      },
    };
  }

  return { allowed: true };
}

export function checkCanAddUserRole(
  sub: SubscriptionState,
  projects: ObraProject[],
  teamMembers: TeamMemberInvite[],
  role: TeamInviteRole,
  candidateIdentifier?: string
): { allowed: true } | { allowed: false; upgrade: UpgradeModalPayload } {
  if (!PAYMENT_ENFORCEMENT_ENABLED) {
    return { allowed: true };
  }
  if (sub.developerFullAccess) {
    return { allowed: true };
  }
  if (!isSubscriptionActive(sub)) {
    return {
      allowed: false,
      upgrade: {
        reason: 'inactive_subscription',
        title: 'Assinatura Inativa ou Pendente',
        description: 'Regularize sua assinatura para convidar ou habilitar usuários.',
        recommendedPlan: sub.planTier === 'none' ? 'bronze' : sub.planTier,
      },
    };
  }

  const normalizedCandidate = normalizeQuotaKey(candidateIdentifier, candidateIdentifier, candidateIdentifier);
  const usage = computeUsageCounts(projects, teamMembers);

  const roleLabels: Record<TeamInviteRole, string> = {
    gestor: 'Gestores',
    construtor: 'Construtores',
    cliente: 'Clientes',
    visitante: 'Visitantes',
  };

  if (role === 'gestor') {
    if (usage.managers >= sub.maxManagers) {
      const targetPlan: PaidPlanTier =
        sub.planTier === 'bronze' || sub.planTier === 'prata' ? 'ouro' : 'platinum';
      return {
        allowed: false,
        upgrade: {
          reason: 'user_limit',
          roleLimit: 'gestor',
          title: `Limite de ${roleLabels.gestor} atingido (${usage.managers}/${sub.maxManagers})`,
          description: `Seu ${getPlanDisplayName(sub.planTier)} permite até ${sub.maxManagers} Gestor${sub.maxManagers > 1 ? 'es' : ''}. O Plano Ouro libera até 2 Gestores na conta.`,
          recommendedPlan: targetPlan,
          currentCount: usage.managers,
          limitCount: sub.maxManagers,
        },
      };
    }
    return { allowed: true };
  }

  if (role === 'construtor') {
    const existingBuilderKeys = new Set<string>();
    teamMembers
      .filter((m) => m.ativo && m.role === 'construtor')
      .forEach((m) => existingBuilderKeys.add(normalizeQuotaKey(m.cpf, m.username || m.emailOrUsername, m.id)));
    projects.forEach((p) => {
      if (p.projectAccounts?.construtor?.ativo) {
        existingBuilderKeys.add(
          normalizeQuotaKey(
            p.projectAccounts.construtor.cpfCnpj,
            p.projectAccounts.construtor.username,
            `${p.id}:construtor`
          )
        );
      }
    });

    const alreadyCounted = Boolean(normalizedCandidate && existingBuilderKeys.has(normalizedCandidate));
    if (!alreadyCounted && usage.builders >= sub.maxBuilders) {
      const targetPlan: PaidPlanTier =
        sub.planTier === 'bronze'
          ? 'prata'
          : sub.planTier === 'prata'
            ? 'ouro'
            : 'platinum';
      return {
        allowed: false,
        upgrade: {
          reason: 'user_limit',
          roleLimit: 'construtor',
          title: `Limite de ${roleLabels.construtor} atingido (${usage.builders}/${sub.maxBuilders})`,
          description: `Seu ${getPlanDisplayName(sub.planTier)} permite até ${sub.maxBuilders} Construtor${sub.maxBuilders > 1 ? 'es' : ''} ativo${sub.maxBuilders > 1 ? 's' : ''}. Faça upgrade para o ${PLAN_CONFIGS[targetPlan].name} para ampliar sua equipe.`,
          recommendedPlan: targetPlan,
          currentCount: usage.builders,
          limitCount: sub.maxBuilders,
        },
      };
    }
    return { allowed: true };
  }

  if (role === 'visitante') {
    const existingVisitorKeys = new Set<string>();
    teamMembers
      .filter((m) => m.ativo && m.role === 'visitante')
      .forEach((m) => existingVisitorKeys.add(normalizeQuotaKey(m.cpf, m.username || m.emailOrUsername, m.id)));
    projects.forEach((p) => {
      if (p.projectAccounts?.visitante?.ativo) {
        existingVisitorKeys.add(
          normalizeQuotaKey(
            p.projectAccounts.visitante.cpfCnpj,
            p.projectAccounts.visitante.username,
            `${p.id}:visitante`
          )
        );
      }
    });

    const maxVisitors = sub.maxVisitors ?? 1;
    const alreadyCounted = Boolean(normalizedCandidate && existingVisitorKeys.has(normalizedCandidate));
    if (!alreadyCounted && usage.visitors >= maxVisitors) {
      const targetPlan: PaidPlanTier = getNextHigherPlan(sub.planTier) ?? 'platinum';
      return {
        allowed: false,
        upgrade: {
          reason: 'user_limit',
          roleLimit: 'visitante',
          title: `Limite de ${roleLabels.visitante} atingido (${usage.visitors}/${maxVisitors})`,
          description: `Seu ${getPlanDisplayName(sub.planTier)} permite até ${maxVisitors} Visitante ativo.`,
          recommendedPlan: targetPlan,
          currentCount: usage.visitors,
          limitCount: maxVisitors,
        },
      };
    }
    return { allowed: true };
  }

  // cliente
  const existingClientKeys = new Set<string>();
  teamMembers
    .filter((m) => m.ativo && m.role === 'cliente')
    .forEach((m) => existingClientKeys.add(normalizeQuotaKey(m.cpf, m.username || m.emailOrUsername, m.id)));
  projects.forEach((p) => {
    if (p.projectAccounts?.cliente?.ativo) {
      existingClientKeys.add(
        normalizeQuotaKey(
          p.projectAccounts.cliente.cpfCnpj,
          p.projectAccounts.cliente.username,
          `${p.id}:cliente`
        )
      );
    }
  });

  const alreadyCounted = Boolean(normalizedCandidate && existingClientKeys.has(normalizedCandidate));
  if (!alreadyCounted && usage.clients >= sub.maxClients) {
    const targetPlan: PaidPlanTier =
      sub.planTier === 'bronze'
        ? 'prata'
        : sub.planTier === 'prata'
          ? 'ouro'
          : 'platinum';
    return {
      allowed: false,
      upgrade: {
        reason: 'user_limit',
        roleLimit: 'cliente',
        title: `Limite de ${roleLabels.cliente} atingido (${usage.clients}/${sub.maxClients})`,
        description: `Seu ${getPlanDisplayName(sub.planTier)} permite até ${sub.maxClients} Cliente${sub.maxClients > 1 ? 's' : ''} ativo${sub.maxClients > 1 ? 's' : ''}. Faça upgrade para o ${PLAN_CONFIGS[targetPlan].name} para atender mais clientes.`,
        recommendedPlan: targetPlan,
        currentCount: usage.clients,
        limitCount: sub.maxClients,
      },
    };
  }

  return { allowed: true };
}
