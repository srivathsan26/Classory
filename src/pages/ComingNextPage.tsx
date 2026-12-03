import React from 'react';
import { Calendar, CreditCard, Users, UserCheck } from 'lucide-react';

const ROADMAP_MODULES = [
  {
    icon: UserCheck,
    title: 'Daily attendance & parent SMS/WhatsApp ping',
    description:
      'One-tap period-wise roll call for homeroom teachers with automated absence summaries sent to verified parents.',
    eta: 'Founding cohort Q3',
  },
  {
    icon: CreditCard,
    title: 'Fees ledger & UPI / receipt reconciliation',
    description:
      'Term fee schedules, GST-ready school receipts, and trust-wide collection tracking across branch campuses.',
    eta: 'Founding cohort Q3',
  },
  {
    icon: Calendar,
    title: 'Smart academic timetable & substitute allocation',
    description:
      'Clash-free period builder with instant morning substitution alerts when faculty apply for leave.',
    eta: 'Founding cohort Q4',
  },
  {
    icon: Users,
    title: 'Staff records, appraisals & workload balance',
    description:
      'Faculty qualification registry, teaching hours per subject, and branch-level staffing insights for Trust offices.',
    eta: 'Founding cohort Q4',
  },
];

export const ComingNextPage: React.FC = () => {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="eyebrow text-[var(--teal-900)]">School Operations Roadmap</p>
          <h1 className="mt-1 text-2xl font-bold sm:text-3xl">Coming next to your campus</h1>
          <p className="mt-1 text-sm text-[var(--grey-text)] max-w-2xl">
            These four operational modules are on our upcoming release roadmap. Partnering schools in Kovilpatti and across Tamil Nadu shape the workflows before launch.
          </p>
        </div>
        <span className="rounded-full bg-[var(--teal-900)] px-4 py-1.5 text-xs font-bold uppercase tracking-wider text-white">
          Roadmap Preview · Non-functional
        </span>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {ROADMAP_MODULES.map((mod) => {
          const Icon = mod.icon;
          return (
            <div
              key={mod.title}
              className="rounded-2xl border border-dashed border-[var(--teal-500)] bg-white p-6 flex flex-col justify-between gap-4"
            >
              <div className="flex items-start gap-4">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--teal-50)] text-[var(--teal-900)]">
                  <Icon className="h-5 w-5" />
                </div>
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--teal-900)]">
                    {mod.eta}
                  </div>
                  <h2 className="mt-1 text-base font-bold text-[var(--ink)]">{mod.title}</h2>
                  <p className="mt-1.5 text-xs leading-relaxed text-[var(--grey-text)]">{mod.description}</p>
                </div>
              </div>

              <div className="rounded-xl bg-[var(--grey-50)] px-3.5 py-2 text-[11px] font-medium text-[var(--grey-text)]">
                Preview only — interactive workflows disabled until module release.
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
