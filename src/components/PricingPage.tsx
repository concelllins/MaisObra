import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  Building2,
  Calendar,
  Check,
  CreditCard,
  Crown,
  ExternalLink,
  Lock,
  ShieldCheck,
  Users,
  Webhook,
} from 'lucide-react';
import {
  FEATURE_META,
  getPlanDisplayName,
  isSubscriptionActive,
  PaidPlanTier,
  PLAN_CONFIGS,
  PLAN_ORDER,
  SUBSCRIPTION_STATUS_LABELS,
  UsageCounts,
} from '../config/plans';
import { PlanTier, SubscriptionState, SubscriptionStatus } from '../types';

interface PricingPageProps {
  subscription: SubscriptionState;
  usage: UsageCounts;
  highlightedTier?: PaidPlanTier | null;
  customerEmail?: string;
  onBack?: () => void;
  onActivatePlan: (
    tier: PaidPlanTier,
    options?: { provider?: SubscriptionState['billingProvider']; periodDays?: number }
  ) => void;
  onSimulateStatus?: (status: SubscriptionStatus, options?: { periodEndIso?: string; tier?: PlanTier }) => void;
}

interface HealthGateways {
  stripe: boolean;
  asaas: boolean;
  mercadopago: boolean;
}

export const PricingPage: React.FC<PricingPageProps> = ({
  subscription,
  usage,
  highlightedTier,
  customerEmail = '',
  onBack,
  onActivatePlan,
  onSimulateStatus,
}) => {
  const [selectedGateway, setSelectedGateway] = useState<'asaas' | 'stripe' | 'mercadopago'>('asaas');
  const [busyTier, setBusyTier] = useState<PaidPlanTier | null>(null);
  const [checkoutBanner, setCheckoutBanner] = useState<{
    type: 'info' | 'success' | 'error';
    message: string;
    checkoutUrl?: string | null;
    pendingTier?: PaidPlanTier;
  } | null>(null);
  const [gateways, setGateways] = useState<HealthGateways>({
    stripe: false,
    asaas: false,
    mercadopago: false,
  });

  useEffect(() => {
    let active = true;
    fetch('/api/health')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data?.gateways) return;
        setGateways(data.gateways);
      })
      .catch(() => {
        // Offline or standalone Vite preview without backend keys
      });
    return () => {
      active = false;
    };
  }, []);

  const subActive = isSubscriptionActive(subscription);
  const periodEndFormatted = subscription.currentPeriodEnd
    ? new Date(subscription.currentPeriodEnd).toLocaleDateString('pt-BR')
    : '—';

  const handleCheckout = async (tier: PaidPlanTier) => {
    setBusyTier(tier);
    setCheckoutBanner(null);
    try {
      const res = await fetch('/api/billing/create-checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          planTier: tier,
          workspaceId: 'default',
          customerEmail,
          preferredProvider: selectedGateway,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        checkoutUrl?: string | null;
        mode?: string;
        provider?: 'asaas' | 'stripe' | 'mercadopago';
        message?: string;
        error?: string;
      };

      if (res.ok && data.checkoutUrl) {
        setCheckoutBanner({
          type: 'success',
          message: `Sessão de pagamento criada no gateway ${data.provider?.toUpperCase()}. Clique abaixo para finalizar com segurança.`,
          checkoutUrl: data.checkoutUrl,
        });
        return;
      }

      if (res.ok && data.mode === 'pending_gateway_keys') {
        onActivatePlan(tier, { provider: selectedGateway, periodDays: 30 });
        setCheckoutBanner({
          type: 'info',
          message: `${PLAN_CONFIGS[tier].name} ativado em modo sandbox local (+30 dias). Para cobranças reais em produção, configure as chaves do gateway no arquivo .env.`,
        });
        return;
      }

      setCheckoutBanner({
        type: 'error',
        message: data.error || 'Não foi possível iniciar o checkout.',
        pendingTier: tier,
      });
    } catch {
      onActivatePlan(tier, { provider: selectedGateway, periodDays: 30 });
      setCheckoutBanner({
        type: 'info',
        message: `${PLAN_CONFIGS[tier].name} ativado em modo sandbox (+30 dias). Servidor de webhooks pronto em /api/webhooks/payment.`,
      });
    } finally {
      setBusyTier(null);
    }
  };

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      {/* Top Subscription Summary */}
      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div>
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-blue-700">
                <Crown className="h-4 w-4" />
                <span>Assinatura e Planos MaisObra · Área do Programador</span>
              </div>
              {onBack && (
                <button
                  type="button"
                  onClick={onBack}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 whitespace-nowrap"
                >
                  Voltar para Configurações
                </button>
              )}
            </div>
            <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
              Escolha o plano ideal para o porte da sua construtora
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Seus projetos, fotos no Google Drive, diários e relatórios ficam preservados
              indefinidamente, mesmo em casos de downgrade ou pausa.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-xs">
            <div>
              <div className="text-[11px] text-slate-500">Plano Atual</div>
              <div className="font-bold text-slate-900">
                {getPlanDisplayName(subscription.planTier)}
              </div>
            </div>
            <div className="h-7 w-px bg-slate-200" />
            <div>
              <div className="text-[11px] text-slate-500">Status</div>
              <div
                className={`font-semibold ${
                  subActive ? 'text-emerald-700' : 'text-red-600'
                }`}
              >
                {SUBSCRIPTION_STATUS_LABELS[subscription.subscriptionStatus]}
              </div>
            </div>
            <div className="h-7 w-px bg-slate-200" />
            <div>
              <div className="flex items-center gap-1 text-[11px] text-slate-500">
                <Calendar className="h-3 w-3" />
                <span>Validade</span>
              </div>
              <div className="font-mono font-semibold tabular-nums text-slate-800">
                {periodEndFormatted}
              </div>
            </div>
          </div>
        </div>

        {/* Gateway selector + active counts */}
        <div className="mt-5 flex flex-col justify-between gap-3 border-t border-slate-200 pt-4 md:flex-row md:items-center">
          <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600">
            <span className="inline-flex items-center gap-1.5 font-mono tabular-nums">
              <Building2 className="h-3.5 w-3.5 text-slate-400" />
              Ativas: <strong className="text-slate-900">{usage.activeProjects}</strong>/
              {subscription.maxActiveProjects}
            </span>
            <span className="inline-flex items-center gap-1.5 font-mono tabular-nums">
              <Archive className="h-3.5 w-3.5 text-slate-400" />
              Arquivadas: <strong className="text-slate-900">{usage.archivedProjects}</strong>/
              {subscription.maxArchivedProjects}
            </span>
            <span className="inline-flex items-center gap-1.5 font-mono tabular-nums">
              <Users className="h-3.5 w-3.5 text-slate-400" />
              Equipe/Clientes: <strong className="text-slate-900">{usage.managers}</strong>G ·{' '}
              <strong className="text-slate-900">{usage.builders}</strong>C ·{' '}
              <strong className="text-slate-900">{usage.clients}</strong>Cli ·{' '}
              <strong className="text-slate-900">{usage.visitors}</strong>Vis
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="font-medium text-slate-500">Gateway Checkout:</span>
            {(['asaas', 'mercadopago', 'stripe'] as const).map((gw) => {
              const selected = selectedGateway === gw;
              const configured = gateways[gw];
              const label =
                gw === 'asaas' ? 'Asaas' : gw === 'mercadopago' ? 'Mercado Pago' : 'Stripe';
              return (
                <button
                  key={gw}
                  type="button"
                  onClick={() => setSelectedGateway(gw)}
                  className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border px-2.5 py-1 text-xs font-medium transition ${
                    selected
                      ? 'border-slate-900 bg-slate-900 text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <span>{label}</span>
                  {configured && (
                    <span
                      className="h-1.5 w-1.5 rounded-full bg-emerald-400"
                      title="Chave configurada no servidor"
                    />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {checkoutBanner && (
        <div
          className={`flex flex-col justify-between gap-3 rounded-xl border p-4 text-sm sm:flex-row sm:items-center ${
            checkoutBanner.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : checkoutBanner.type === 'error'
                ? 'border-red-200 bg-red-50 text-red-900'
                : 'border-blue-200 bg-blue-50 text-blue-900'
          }`}
        >
          <div className="flex items-start gap-2.5">
            <CreditCard className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{checkoutBanner.message}</span>
          </div>
          {checkoutBanner.checkoutUrl && (
            <a
              href={checkoutBanner.checkoutUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
            >
              <span>Abrir Checkout Seguro</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          )}
        </div>
      )}

      {/* Plan Comparison Cards */}
      <section className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-4">
        {PLAN_ORDER.map((tierId) => {
          const plan = PLAN_CONFIGS[tierId];
          const isCurrent = subscription.planTier === tierId && subActive;
          const isHighlighted = highlightedTier === tierId;

          const willExceedOnDowngrade =
            usage.activeProjects > plan.maxActiveProjects ||
            usage.archivedProjects > plan.maxArchivedProjects;

          return (
            <article
              key={tierId}
              className={`flex flex-col justify-between rounded-xl border bg-white p-6 transition ${
                isCurrent
                  ? 'border-blue-600 ring-1 ring-blue-600'
                  : isHighlighted
                    ? 'border-amber-500 ring-1 ring-amber-500'
                    : 'border-slate-200 hover:border-slate-300'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-lg font-bold text-slate-900">{plan.name}</h2>
                  {isCurrent ? (
                    <span className="rounded bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-700">
                      Plano Atual
                    </span>
                  ) : plan.badge ? (
                    <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                      {plan.badge}
                    </span>
                  ) : null}
                </div>

                <p className="mt-1.5 min-h-[36px] text-xs leading-relaxed text-slate-500">
                  {plan.tagline}
                </p>

                <div className="mt-4 flex items-baseline gap-1 border-b border-slate-100 pb-4">
                  <span className="font-mono text-2xl font-extrabold tracking-tight tabular-nums text-slate-900">
                    {plan.priceFormatted}
                  </span>
                  <span className="text-xs font-medium text-slate-500">/mês</span>
                </div>

                {/* Quotas */}
                <div className="mt-4 space-y-2 text-xs">
                  <div className="flex items-center justify-between rounded-md bg-slate-50 px-3 py-2">
                    <span className="text-slate-600">Obras Ativas</span>
                    <span className="font-mono font-bold tabular-nums text-slate-900">
                      {String(plan.maxActiveProjects).padStart(2, '0')}
                    </span>
                  </div>
                  <div className="flex items-center justify-between rounded-md bg-slate-50 px-3 py-2">
                    <span className="text-slate-600">Obras Arquivadas</span>
                    <span className="font-mono font-bold tabular-nums text-slate-900">
                      {String(plan.maxArchivedProjects).padStart(2, '0')}
                    </span>
                  </div>
                  <div className="flex items-center justify-between rounded-md bg-slate-50 px-3 py-2">
                    <span className="text-slate-600">Total no Sistema</span>
                    <span className="font-mono font-bold tabular-nums text-slate-900">
                      {plan.maxTotalProjects} obras
                    </span>
                  </div>
                </div>

                {/* Users breakdown */}
                <div className="mt-4 border-t border-slate-100 pt-3">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Limites de Usuários
                  </div>
                  <div className="mt-2 space-y-1 text-xs text-slate-700">
                    <div className="flex items-center justify-between">
                      <span>Gestores</span>
                      <span className="font-mono font-semibold tabular-nums">
                        {plan.maxManagers}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span>Construtores</span>
                      <span className="font-mono font-semibold tabular-nums">
                        {plan.maxBuilders}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span>Clientes</span>
                      <span className="font-mono font-semibold tabular-nums">
                        {plan.maxClients}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span>Visitantes</span>
                      <span className="font-mono font-semibold tabular-nums">
                        {plan.maxVisitors}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Features matrix */}
                <div className="mt-4 border-t border-slate-100 pt-3">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Módulos Especiais
                  </div>
                  <ul className="mt-2 space-y-1.5 text-xs">
                    <li className="flex items-center gap-2 text-slate-700">
                      <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                      <span>Cronograma, Financeiro, RDO e Estoque</span>
                    </li>
                    {(['visitante_portal', 'assinatura_digital', 'classificados'] as const).map(
                      (featKey) => {
                        const locked = plan.lockedFeatures.includes(featKey);
                        return (
                          <li
                            key={featKey}
                            className={`flex items-center gap-2 ${
                              locked ? 'text-slate-400' : 'text-slate-700'
                            }`}
                          >
                            {locked ? (
                              <Lock className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                            ) : (
                              <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                            )}
                            <span className={locked ? 'line-through' : 'font-medium'}>
                              {FEATURE_META[featKey].label}
                            </span>
                          </li>
                        );
                      }
                    )}
                  </ul>
                </div>

                {willExceedOnDowngrade && !isCurrent && (
                  <div className="mt-3 flex items-start gap-2 rounded-md border border-amber-200 bg-amber-50 p-2.5 text-[11px] text-amber-800">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>
                      Suas obras existentes continuarão visíveis, mas novas criações exigirão
                      adequar o limite ou fazer upgrade.
                    </span>
                  </div>
                )}
              </div>

              <div className="mt-6 pt-2">
                <button
                  type="button"
                  disabled={busyTier === tierId || isCurrent}
                  onClick={() => void handleCheckout(tierId)}
                  className={`w-full whitespace-nowrap rounded-lg px-4 py-2.5 text-xs font-semibold transition ${
                    isCurrent
                      ? 'cursor-default border border-blue-200 bg-blue-50 text-blue-700'
                      : 'bg-slate-900 text-white hover:bg-slate-800 disabled:opacity-60'
                  }`}
                >
                  {isCurrent
                    ? 'Plano Ativo'
                    : busyTier === tierId
                      ? 'Preparando...'
                      : subscription.planTier === 'none' || !subActive
                        ? `Ativar ${plan.name}`
                        : `Selecionar ${plan.name}`}
                </button>
              </div>
            </article>
          );
        })}
      </section>

      {/* Soft Lock & Webhook Readiness Panel */}
      {onSimulateStatus && (
        <section className="rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <Webhook className="h-4 w-4 text-slate-700" />
                <span>Simulador de Ciclo Webhook & Soft Lock (Homologação)</span>
              </div>
              <p className="text-xs text-slate-600">
                Teste em tempo real o bloqueio automático por inadimplência/vencimento sem exclusão
                de dados e a liberação imediata via <code className="font-mono">/api/webhooks/payment</code>.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onSimulateStatus('past_due')}
                className="whitespace-nowrap rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100"
              >
                Simular Atraso (past_due)
              </button>
              <button
                type="button"
                onClick={() => onSimulateStatus('unpaid')}
                className="whitespace-nowrap rounded-lg border border-red-300 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100"
              >
                Simular Inadimplente (unpaid)
              </button>
              <button
                type="button"
                onClick={() => onSimulateStatus('canceled')}
                className="whitespace-nowrap rounded-lg border border-slate-300 bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-200"
              >
                Simular Cancelada (canceled)
              </button>
              <button
                type="button"
                onClick={() =>
                  onSimulateStatus('active', {
                    periodEndIso: new Date(Date.now() + 30 * 86400000).toISOString(),
                  })
                }
                className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>Restaurar Ativa</span>
              </button>
            </div>
          </div>
        </section>
      )}
    </div>
  );
};
