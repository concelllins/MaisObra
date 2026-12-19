import React from 'react';
import {
  ArrowRight,
  Building2,
  Check,
  Crown,
  Lock,
  ShieldAlert,
  Users,
  X,
} from 'lucide-react';
import {
  FEATURE_META,
  getPlanDisplayName,
  PaidPlanTier,
  PLAN_CONFIGS,
  UpgradeModalPayload,
} from '../config/plans';
import { PlanTier } from '../types';

interface UpgradeModalProps {
  prompt: UpgradeModalPayload | null;
  currentTier: PlanTier;
  onClose: () => void;
  onGoToPricing: (recommendedPlan: PaidPlanTier) => void;
  onActivateSandboxPlan?: (tier: PaidPlanTier) => void;
}

export const UpgradeModal: React.FC<UpgradeModalProps> = ({
  prompt,
  currentTier,
  onClose,
  onGoToPricing,
  onActivateSandboxPlan,
}) => {
  if (!prompt) return null;

  const targetPlan = PLAN_CONFIGS[prompt.recommendedPlan] ?? PLAN_CONFIGS.prata;
  const isInactive = prompt.reason === 'inactive_subscription';

  return (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="upgrade-modal-title"
    >
      <div className="w-full max-w-lg overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl">
        {/* Top bar */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 bg-slate-50/80 px-6 py-5">
          <div className="flex items-start gap-3.5">
            <div
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border ${
                isInactive
                  ? 'border-red-200 bg-red-50 text-red-600'
                  : 'border-amber-200 bg-amber-50 text-amber-600'
              }`}
            >
              {isInactive ? (
                <ShieldAlert className="h-5 w-5" />
              ) : (
                <Lock className="h-5 w-5" />
              )}
            </div>
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                {isInactive
                  ? 'Assinatura Pendente'
                  : `Plano Atual: ${getPlanDisplayName(currentTier)}`}
              </div>
              <h2
                id="upgrade-modal-title"
                className="mt-0.5 text-lg font-bold tracking-tight text-slate-900"
              >
                {prompt.title}
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-200/70 hover:text-slate-700"
            aria-label="Fechar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="space-y-5 px-6 py-5">
          <p className="text-sm leading-relaxed text-slate-600">{prompt.description}</p>

          {typeof prompt.currentCount === 'number' && typeof prompt.limitCount === 'number' && (
            <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-xs">
              <span className="font-medium text-slate-600">Consumo atual do seu plano</span>
              <span className="font-mono font-bold tabular-nums text-slate-900">
                {prompt.currentCount} / {prompt.limitCount}
              </span>
            </div>
          )}

          {/* Recommended Plan Card */}
          <div className="rounded-lg border border-blue-200 bg-blue-50/40 p-4">
            <div className="flex items-center justify-between gap-3 border-b border-blue-100 pb-3">
              <div className="flex items-center gap-2">
                <Crown className="h-4 w-4 text-blue-600" />
                <span className="text-sm font-bold text-slate-900">{targetPlan.name}</span>
              </div>
              <div className="text-right">
                <span className="font-mono text-base font-bold tabular-nums text-blue-700">
                  {targetPlan.priceFormatted}
                </span>
                <span className="text-xs text-slate-500">/mês</span>
              </div>
            </div>

            <div className="mt-3 grid grid-cols-1 gap-2 text-xs text-slate-700 sm:grid-cols-2">
              <div className="flex items-center gap-2">
                <Building2 className="h-3.5 w-3.5 text-blue-600" />
                <span className="tabular-nums">
                  Até <strong>{targetPlan.maxActiveProjects}</strong> ativas e{' '}
                  <strong>{targetPlan.maxArchivedProjects}</strong> arquivadas
                </span>
              </div>
              <div className="flex items-center gap-2">
                <Users className="h-3.5 w-3.5 text-blue-600" />
                <span className="tabular-nums">
                  {targetPlan.maxManagers}G · {targetPlan.maxBuilders}C · {targetPlan.maxClients}Cli ·{' '}
                  {targetPlan.maxVisitors}Vis
                </span>
              </div>
            </div>

            <ul className="mt-3 space-y-1.5 border-t border-blue-100 pt-3">
              {(['visitante_portal', 'assinatura_digital', 'classificados'] as const).map(
                (featKey) => {
                  const unlocked = !targetPlan.lockedFeatures.includes(featKey);
                  return (
                    <li
                      key={featKey}
                      className={`flex items-center gap-2 text-xs ${
                        unlocked ? 'text-slate-700' : 'text-slate-400'
                      }`}
                    >
                      {unlocked ? (
                        <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                      ) : (
                        <Lock className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                      )}
                      <span>{FEATURE_META[featKey].label}</span>
                    </li>
                  );
                }
              )}
            </ul>
          </div>
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-slate-200 bg-slate-50 px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            className="whitespace-nowrap rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
          >
            Fechar
          </button>
          {onActivateSandboxPlan && (
            <button
              type="button"
              onClick={() => onActivateSandboxPlan(targetPlan.id)}
              className="whitespace-nowrap rounded-lg border border-blue-200 bg-blue-50 px-4 py-2 text-xs font-semibold text-blue-700 transition hover:bg-blue-100"
            >
              Testar {targetPlan.name} Agora
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              onClose();
              onGoToPricing(targetPlan.id);
            }}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition hover:bg-slate-800"
          >
            <span>Ver Planos e Upgrade</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
