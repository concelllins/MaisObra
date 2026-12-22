import React from 'react';
import { AlertTriangle, ArrowRight } from 'lucide-react';
import {
  getPlanDisplayName,
  isSubscriptionActive,
  PaidPlanTier,
  PAYMENT_ENFORCEMENT_ENABLED,
  UsageCounts,
} from '../config/plans';
import { ObraProject, SubscriptionState, UserRole } from '../types';
import { PaywallLockScreen } from './PaywallLockScreen';

interface SubscriptionGuardProps {
  subscription: SubscriptionState;
  projects: ObraProject[];
  usage: UsageCounts;
  currentRole: UserRole;
  customerEmail?: string;
  onReactivatePlan: (
    tier: PaidPlanTier,
    options?: { provider?: SubscriptionState['billingProvider']; periodDays?: number }
  ) => void;
  onOpenPricing: () => void;
  onLogout: () => void;
  children: React.ReactNode;
}

export const SubscriptionGuard: React.FC<SubscriptionGuardProps> = ({
  subscription,
  projects,
  usage,
  currentRole,
  customerEmail,
  onReactivatePlan,
  onOpenPricing,
  onLogout,
  children,
}) => {
  if (!PAYMENT_ENFORCEMENT_ENABLED) {
    return <>{children}</>;
  }

  const active = isSubscriptionActive(subscription);

  if (!active) {
    return (
      <PaywallLockScreen
        subscription={subscription}
        projects={projects}
        currentRole={currentRole}
        customerEmail={customerEmail}
        onReactivatePlan={onReactivatePlan}
        onLogout={onLogout}
      />
    );
  }

  const exceedsActiveQuota = usage.activeProjects > subscription.maxActiveProjects;
  const exceedsArchivedQuota = usage.archivedProjects > subscription.maxArchivedProjects;

  return (
    <>
      {(exceedsActiveQuota || exceedsArchivedQuota) && currentRole === 'gestor' && (
        <div className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-900">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
              <span>
                Seu <strong>{getPlanDisplayName(subscription.planTier)}</strong> possui mais obras
                cadastradas do que o limite atual (
                <span className="font-mono tabular-nums">
                  {usage.activeProjects}/{subscription.maxActiveProjects} ativas ·{' '}
                  {usage.archivedProjects}/{subscription.maxArchivedProjects} arquivadas
                </span>
                ). Todas permanecem acessíveis para consulta, mas novas criações estão bloqueadas
                até adequar ou fazer upgrade.
              </span>
            </div>
            <button
              type="button"
              onClick={onOpenPricing}
              className="inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-amber-300 bg-white px-2.5 py-1 font-semibold text-amber-900 hover:bg-amber-100"
            >
              <span>Ajustar Plano</span>
              <ArrowRight className="h-3 w-3" />
            </button>
          </div>
        </div>
      )}
      {children}
    </>
  );
};
