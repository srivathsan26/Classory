import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, BadgeCheck } from 'lucide-react';
import type { PlanTier, TenantBranding } from '../shared/types';

interface WorkspaceTrialBannerProps {
  tenant?: TenantBranding | null;
  className?: string;
}

const PLAN_COPY: Record<PlanTier, { label: string; description: string }> = {
  enterprise_basic: {
    label: 'Enterprise Basic',
    description: 'Classrooms, exams and student reports for your school.',
  },
  enterprise_premium: {
    label: 'Enterprise Premium',
    description: 'Complete institutional workspace with classrooms, Clay AI, and student reports.',
  },
};

/**
 * Plain plan-status strip shown at the top of the workspace. It reads the school's real plan and
 * shows no trial countdown or usage numbers: schools are not on a trial, and the platform does not
 * meter learners or AI credits, so nothing here is invented.
 */
export const WorkspaceTrialBanner: React.FC<WorkspaceTrialBannerProps> = ({ tenant, className = '' }) => {
  const copy = tenant?.plan ? PLAN_COPY[tenant.plan] : undefined;
  if (!copy) return null;

  return (
    <div
      className={`rounded-2xl sm:rounded-3xl border border-slate-200/90 dark:border-emerald-950/50 bg-white dark:bg-[#12211C] p-4 sm:p-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4 select-none ${className}`}
    >
      <div className="flex items-start sm:items-center gap-3.5 min-w-0">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#4AA494] text-white shadow-xs">
          <BadgeCheck className="h-5 w-5" />
        </div>
        <div className="min-w-0">
          <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100 tracking-tight">
            {copy.label} · Active
          </h2>
          <p className="mt-0.5 text-xs sm:text-sm text-slate-500 dark:text-slate-400">{copy.description}</p>
        </div>
      </div>

      <Link
        to="/app/branding#features"
        className="classory-btn inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#398C80] hover:bg-[#2E7A6F] px-4 py-2.5 text-xs font-semibold text-white shadow-xs transition-colors shrink-0"
      >
        <span>View plan</span>
        <ArrowRight className="h-3.5 w-3.5" />
      </Link>
    </div>
  );
};
