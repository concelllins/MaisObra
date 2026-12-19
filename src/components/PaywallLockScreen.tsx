import React, { useState } from 'react';
import {
  Building2,
  Camera,
  Check,
  CreditCard,
  ExternalLink,
  Lock,
  LogOut,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import {
  FEATURE_META,
  getPlanDisplayName,
  isSubscriptionPeriodExpired,
  PaidPlanTier,
  PLAN_CONFIGS,
  PLAN_ORDER,
  SUBSCRIPTION_STATUS_LABELS,
} from '../config/plans';
import { BrandMark } from './BrandMark';
import { ObraProject, SubscriptionState, UserRole } from '../types';

interface PaywallLockScreenProps {
  subscription: SubscriptionState;
  projects: ObraProject[];
  currentRole: UserRole;
  customerEmail?: string;
  onReactivatePlan: (
    tier: PaidPlanTier,
    options?: { provider?: SubscriptionState['billingProvider']; periodDays?: number }
  ) => void;
  onLogout: () => void;
}

export const PaywallLockScreen: React.FC<PaywallLockScreenProps> = ({
  subscription,
  projects,
  currentRole,
  customerEmail = '',
  onReactivatePlan,
  onLogout,
}) => {
  const [busyTier, setBusyTier] = useState<PaidPlanTier | null>(null);
  const [gatewayNotice, setGatewayNotice] = useState<{
    message: string;
    checkoutUrl?: string | null;
  } | null>(null);

  const expired = isSubscriptionPeriodExpired(subscription);
  const totalPhotos = projects.reduce(
    (sum, p) => sum + (p.fotos?.length || 0) + (p.galeriaFotos?.length || 0),
    0
  );

  const handleReactivate = async (tier: PaidPlanTier) => {
    setBusyTier(tier);
    setGatewayNotice(null);
    try {
      const res = await fetch('/api/billing/create-checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          planTier: tier,
          workspaceId: 'default',
          customerEmail,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        checkoutUrl?: string | null;
        mode?: string;
        provider?: string;
      };
      if (res.ok && data.checkoutUrl) {
        setGatewayNotice({
          message: `Link seguro gerado via ${data.provider?.toUpperCase()}. Finalize o pagamento para liberar o acesso automaticamente.`,
          checkoutUrl: data.checkoutUrl,
        });
        return;
      }
      onReactivatePlan(tier, { periodDays: 30 });
    } catch {
      onReactivatePlan(tier, { periodDays: 30 });
    } finally {
      setBusyTier(null);
    }
  };

  return (
    <div className="min-h-dvh bg-slate-50 px-4 py-8 text-slate-900 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-6xl space-y-6">
        {/* Top bar */}
        <header className="flex items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white px-5 py-4">
          <div className="flex items-center gap-3">
            <BrandMark className="h-8 w-8" />
            <div>
              <span className="font-display text-base font-bold tracking-tight text-slate-900">
                MaisObra
              </span>
              <span className="ml-2 text-xs text-slate-500">Central de Regularização</span>
            </div>
          </div>

          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Sair da Conta</span>
          </button>
        </header>

        {/* Required Paywall Notice */}
        <section className="rounded-xl border border-red-200 bg-white p-6 shadow-sm sm:p-8">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
            <div className="max-w-2xl space-y-3">
              <div className="inline-flex items-center gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-1 text-xs font-semibold text-red-700">
                <ShieldAlert className="h-4 w-4" />
                <span>
                  Status: {SUBSCRIPTION_STATUS_LABELS[subscription.subscriptionStatus]}
                  {expired ? ' · Ciclo expirado' : ''}
                </span>
              </div>

              <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                Acesso temporariamente suspenso
              </h1>

              <p className="text-sm leading-relaxed text-slate-700">
                Sua assinatura está pendente ou inativa. Seus dados, obras e fotos continuam salvos
                com segurança. Regularize seu pagamento para retomar o acesso imediato.
              </p>
            </div>

            {/* Data Preservation Assurance Card */}
            <div className="grid shrink-0 grid-cols-3 gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4 text-center">
              <div className="px-2">
                <Building2 className="mx-auto h-4 w-4 text-blue-600" />
                <div className="mt-1 font-mono text-lg font-bold tabular-nums text-slate-900">
                  {projects.length}
                </div>
                <div className="text-[11px] text-slate-500">Obras Salvas</div>
              </div>
              <div className="border-x border-slate-200 px-2">
                <Camera className="mx-auto h-4 w-4 text-blue-600" />
                <div className="mt-1 font-mono text-lg font-bold tabular-nums text-slate-900">
                  {totalPhotos}
                </div>
                <div className="text-[11px] text-slate-500">Fotos Drive</div>
              </div>
              <div className="px-2">
                <ShieldCheck className="mx-auto h-4 w-4 text-emerald-600" />
                <div className="mt-1 font-mono text-lg font-bold tabular-nums text-emerald-700">
                  100%
                </div>
                <div className="text-[11px] text-slate-500">Preservado</div>
              </div>
            </div>
          </div>

          {gatewayNotice && (
            <div className="mt-5 flex flex-col justify-between gap-3 rounded-lg border border-blue-200 bg-blue-50 p-4 text-xs text-blue-900 sm:flex-row sm:items-center">
              <div className="flex items-center gap-2">
                <CreditCard className="h-4 w-4 shrink-0" />
                <span>{gatewayNotice.message}</span>
              </div>
              {gatewayNotice.checkoutUrl && (
                <a
                  href={gatewayNotice.checkoutUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-slate-900 px-3.5 py-2 font-semibold text-white hover:bg-slate-800"
                >
                  <span>Pagar Agora</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}
            </div>
          )}
        </section>

        {/* Role check: Gestor can reactivate immediately; other roles see contact guidance */}
        {currentRole !== 'gestor' ? (
          <section className="rounded-xl border border-slate-200 bg-white p-6 text-center">
            <p className="text-sm font-medium text-slate-700">
              Você acessou com o perfil <strong className="capitalize">{currentRole}</strong>.
              Solicite ao Gestor titular do plano (
              <strong>{getPlanDisplayName(subscription.planTier)}</strong>) que regularize a
              assinatura para liberar o painel da obra imediatamente.
            </p>
          </section>
        ) : (
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">
                Escolha um plano para reativar sua conta na hora
              </h2>
              <span className="text-xs text-slate-500">
                Downgrades preservam todas as obras cadastradas
              </span>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
              {PLAN_ORDER.map((tierId) => {
                const plan = PLAN_CONFIGS[tierId];
                const isPreviousTier = subscription.planTier === tierId;
                return (
                  <article
                    key={tierId}
                    className={`flex flex-col justify-between rounded-xl border bg-white p-5 ${
                      isPreviousTier ? 'border-blue-600 ring-1 ring-blue-600' : 'border-slate-200'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-base font-bold text-slate-900">{plan.name}</h3>
                        {isPreviousTier && (
                          <span className="rounded bg-blue-50 px-2 py-0.5 text-[10px] font-semibold text-blue-700">
                            Seu Plano
                          </span>
                        )}
                      </div>

                      <div className="mt-3 flex items-baseline gap-1 border-b border-slate-100 pb-3">
                        <span className="font-mono text-2xl font-extrabold tabular-nums text-slate-900">
                          {plan.priceFormatted}
                        </span>
                        <span className="text-xs text-slate-500">/mês</span>
                      </div>

                      <ul className="mt-3 space-y-1.5 text-xs text-slate-700">
                        <li className="flex items-center gap-2">
                          <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                          <span>
                            {plan.maxActiveProjects} ativa(s) · {plan.maxArchivedProjects}{' '}
                            arquivada(s)
                          </span>
                        </li>
                        <li className="flex items-center gap-2">
                          <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                          <span>
                            {plan.maxManagers}G · {plan.maxBuilders}C · {plan.maxClients}Cli ·{' '}
                            {plan.maxVisitors}Vis
                          </span>
                        </li>
                        {(['visitante_portal', 'assinatura_digital', 'classificados'] as const).map(
                          (fk) => {
                            const locked = plan.lockedFeatures.includes(fk);
                            return (
                              <li
                                key={fk}
                                className={`flex items-center gap-2 ${
                                  locked ? 'text-slate-400' : 'text-slate-700'
                                }`}
                              >
                                {locked ? (
                                  <Lock className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                                ) : (
                                  <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                                )}
                                <span className={locked ? 'line-through' : ''}>
                                  {FEATURE_META[fk].shortLabel}
                                </span>
                              </li>
                            );
                          }
                        )}
                      </ul>
                    </div>

                    <button
                      type="button"
                      disabled={busyTier === tierId}
                      onClick={() => void handleReactivate(tierId)}
                      className="mt-5 w-full whitespace-nowrap rounded-lg bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60"
                    >
                      {busyTier === tierId ? 'Reativando...' : `Reativar com ${plan.name}`}
                    </button>
                  </article>
                );
              })}
            </div>
          </section>
        )}
      </div>
    </div>
  );
};
