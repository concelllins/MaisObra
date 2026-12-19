import React from 'react';
import { ArrowUpRight, Crown, ShieldAlert } from 'lucide-react';
import {
  getPlanDisplayName,
  isSubscriptionActive,
  SUBSCRIPTION_STATUS_LABELS,
  UsageCounts,
} from '../config/plans';
import { SubscriptionState } from '../types';

interface PlanUsageWidgetProps {
  subscription: SubscriptionState;
  usage: UsageCounts;
  compact?: boolean;
  canManageBilling?: boolean;
  onUpgradeClick: () => void;
}

function ratioPct(used: number, max: number): number {
  if (max <= 0) return used > 0 ? 100 : 0;
  return Math.min(100, Math.round((used / max) * 100));
}

export const PlanUsageWidget: React.FC<PlanUsageWidgetProps> = ({
  subscription,
  usage,
  compact = false,
  canManageBilling = true,
  onUpgradeClick,
}) => {
  const active = isSubscriptionActive(subscription);
  const planName = getPlanDisplayName(subscription.planTier);
  const activePct = ratioPct(usage.activeProjects, subscription.maxActiveProjects);
  const archivedPct = ratioPct(usage.archivedProjects, subscription.maxArchivedProjects);
  const totalUserCap =
    subscription.maxManagers +
    subscription.maxBuilders +
    subscription.maxClients +
    (subscription.maxVisitors ?? 1);
  const userPct = ratioPct(usage.totalUsers, totalUserCap);

  const activeAtCap =
    subscription.maxActiveProjects > 0 &&
    usage.activeProjects >= subscription.maxActiveProjects;
  const archivedAtCap =
    subscription.maxArchivedProjects > 0 &&
    usage.archivedProjects >= subscription.maxArchivedProjects;

  if (compact) {
    return (
      <button
        type="button"
        onClick={onUpgradeClick}
        className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-left text-xs transition hover:border-slate-300 hover:bg-slate-50"
        title="Ver consumo e planos da assinatura"
      >
        <Crown
          className={`h-3.5 w-3.5 shrink-0 ${
            active ? 'text-blue-600' : 'text-red-500'
          }`}
        />
        <span className="font-semibold text-slate-800">{planName}</span>
        <span className="hidden font-mono text-[11px] tabular-nums text-slate-500 sm:inline">
          {usage.activeProjects}/{subscription.maxActiveProjects} ativas
        </span>
      </button>
    );
  }

  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
            {active ? (
              <Crown className="h-3 w-3 text-blue-600" />
            ) : (
              <ShieldAlert className="h-3 w-3 text-red-600" />
            )}
            <span className="truncate">Plano Atual</span>
          </div>
          <div className="mt-0.5 truncate text-xs font-bold text-slate-900">
            {planName}
          </div>
        </div>
        {canManageBilling && subscription.planTier !== 'platinum' && (
          <button
            type="button"
            onClick={onUpgradeClick}
            className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md bg-slate-900 px-2 py-1 text-[10px] font-semibold text-white transition hover:bg-slate-800"
          >
            <span>Upgrade</span>
            <ArrowUpRight className="h-3 w-3" />
          </button>
        )}
      </div>

      {!active && (
        <div className="mt-2 rounded border border-red-200 bg-red-50 px-2 py-1 text-[10px] font-semibold text-red-700">
          {SUBSCRIPTION_STATUS_LABELS[subscription.subscriptionStatus]}
        </div>
      )}

      <div className="mt-2.5 space-y-2">
        {/* Obras Ativas */}
        <div>
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-slate-600">Obras Ativas</span>
            <span
              className={`font-mono font-semibold tabular-nums ${
                activeAtCap ? 'text-amber-700' : 'text-slate-800'
              }`}
            >
              {usage.activeProjects}/{subscription.maxActiveProjects}
            </span>
          </div>
          <div className="mt-1 h-1.5 w-full overflow-hidden rounded-sm bg-slate-200">
            <div
              className={`h-full transition-all ${
                usage.activeProjects > subscription.maxActiveProjects
                  ? 'bg-red-500'
                  : activeAtCap
                    ? 'bg-amber-500'
                    : 'bg-blue-600'
              }`}
              style={{ width: `${activePct}%` }}
            />
          </div>
        </div>

        {/* Obras Arquivadas */}
        <div>
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-slate-600">Arquivadas</span>
            <span
              className={`font-mono font-semibold tabular-nums ${
                archivedAtCap ? 'text-amber-700' : 'text-slate-800'
              }`}
            >
              {usage.archivedProjects}/{subscription.maxArchivedProjects}
            </span>
          </div>
          <div className="mt-1 h-1.5 w-full overflow-hidden rounded-sm bg-slate-200">
            <div
              className={`h-full transition-all ${
                usage.archivedProjects > subscription.maxArchivedProjects
                  ? 'bg-red-500'
                  : archivedAtCap
                    ? 'bg-amber-500'
                    : 'bg-slate-600'
              }`}
              style={{ width: `${archivedPct}%` }}
            />
          </div>
        </div>

        {/* Usuários Ativos */}
        <div>
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-slate-600">Usuários Ativos</span>
            <span className="font-mono font-semibold tabular-nums text-slate-800">
              {usage.totalUsers}/{totalUserCap}
            </span>
          </div>
          <div className="mt-1 h-1.5 w-full overflow-hidden rounded-sm bg-slate-200">
            <div
              className={`h-full transition-all ${
                usage.totalUsers > totalUserCap ? 'bg-red-500' : 'bg-emerald-600'
              }`}
              style={{ width: `${userPct}%` }}
            />
          </div>
        </div>
      </div>

      {canManageBilling && (
        <button
          type="button"
          onClick={onUpgradeClick}
          className="mt-2.5 w-full whitespace-nowrap rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-700 transition hover:bg-slate-100"
        >
          Gerenciar Plano & Limites
        </button>
      )}
    </div>
  );
};
