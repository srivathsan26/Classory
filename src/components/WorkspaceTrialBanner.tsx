import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Hourglass } from 'lucide-react';
import type { TenantBranding } from '../shared/types';

interface WorkspaceTrialBannerProps {
  tenant?: TenantBranding | null;
  className?: string;
}

/**
 * Top Trial / Plan banner spanning the workspace content area
 * Exactly matches the reference screenshot (step_781_media_0.jpg to media_3.jpg):
 * Left: Teal sandglass icon, "Hobby trial · 11 days left", "Selling unlocks when you choose a plan..."
 * Right: "Day 4 of 14" ... "Ends 21 Dec", progress bar, "0 of 10 test learners · 0 of 500 AI credits", [Choose a plan ->]
 */
export const WorkspaceTrialBanner: React.FC<WorkspaceTrialBannerProps> = ({ tenant, className = '' }) => {
  const planName = tenant?.plan ? tenant.plan.replace('_', ' ') : 'Hobby trial';
  const isEnterprise = tenant?.plan?.startsWith('enterprise');

  return (
    <div
      className={`rounded-2xl sm:rounded-3xl border border-slate-200/90 dark:border-emerald-950/50 bg-white dark:bg-[#12211C] p-4 sm:p-5 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4 select-none ${className}`}
    >
      {/* Left side: Icon + Title + Description */}
      <div className="flex items-start sm:items-center gap-3.5 min-w-0">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#4AA494] text-white shadow-xs">
          <Hourglass className="h-5 w-5" />
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100 tracking-tight capitalize">
              {isEnterprise ? `${planName} · Active` : 'Hobby trial · 11 days left'}
            </h2>
          </div>
          <p className="mt-0.5 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            {isEnterprise
              ? 'Complete institutional workspace with unlimited classrooms, Clay AI, and student reports.'
              : 'Selling unlocks when you choose a plan. Until then your website is a preview.'}
          </p>
        </div>
      </div>

      {/* Right side: Progress Bar + Stats + CTA Button */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-4 shrink-0 lg:pl-4">
        <div className="w-full sm:w-56 space-y-1">
          <div className="flex items-center justify-between text-[11px] font-medium text-slate-500 dark:text-slate-400">
            <span>Day 4 of 14</span>
            <span>Ends 21 Dec</span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
            <div className="h-full w-[28%] rounded-full bg-[#398C80]" />
          </div>
          <div className="text-[11px] text-slate-400 dark:text-slate-500 truncate">
            0 of 10 test learners · 0 of 500 AI credits
          </div>
        </div>

        <Link
          to="/app/branding#features"
          className="classory-btn inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#398C80] hover:bg-[#2E7A6F] px-4 py-2.5 text-xs font-semibold text-white shadow-xs transition-colors shrink-0"
        >
          <span>Choose a plan</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>
    </div>
  );
};
