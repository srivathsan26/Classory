import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { CalendarCheck, Download, Flame, ShieldCheck, TrendingUp } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import type { ParentOverviewData } from '../shared/types';

export const ParentViewPage: React.FC = () => {
  const { user, tenant, apiFetch } = useAuth();
  const [data, setData] = useState<ParentOverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [consentState, setConsentState] = useState<{
    schoolConsented: boolean;
    parentConsented: boolean;
    effectiveConsented: boolean;
  } | null>(null);
  const [consentMsg, setConsentMsg] = useState('');

  const loadConsent = async () => {
    try {
      const res = await apiFetch<{
        schoolConsented: boolean;
        parentConsented: boolean;
        effectiveConsented: boolean;
      }>('/api/privacy/consents');
      setConsentState(res);
    } catch {
      // ignore if unlinked
    }
  };

  useEffect(() => {
    let active = true;
    apiFetch<ParentOverviewData>('/api/parent/overview')
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Failed to load parent report.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    void loadConsent();
    return () => {
      active = false;
    };
  }, [apiFetch]);

  const handleParentConsentToggle = async (grant: boolean) => {
    setConsentMsg('');
    try {
      await apiFetch('/api/privacy/consent', {
        method: 'POST',
        body: JSON.stringify({
          scope: 'parent_proctoring',
          consented: grant,
          policyVersion: tenant?.policyVersion ?? '2026.1',
          detail: grant
            ? 'Parent granted minor proctoring snapshot consent via Parent Portal.'
            : 'Parent withdrew minor proctoring snapshot consent via Parent Portal.',
        }),
      });
      setConsentMsg(grant ? 'Guardian consent recorded.' : 'Guardian consent withdrawn.');
      await loadConsent();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update consent.');
    }
  };

  const handleDownloadChildExport = async () => {
    if (!user?.linkedStudentId) return;
    try {
      const payload = await apiFetch<Record<string, unknown>>(`/api/privacy/students/${user.linkedStudentId}/export`);
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `student-privacy-export-${user.linkedStudentId}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not export child records.');
    }
  };

  if (loading && !data) {
    return <div className="classory-card h-64 animate-pulse" />;
  }

  if (error) {
    return (
      <div role="alert" className="rounded-2xl bg-[var(--red-50)] p-4 text-sm text-[var(--red)]">
        {error}
      </div>
    );
  }

  if (!data) return null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="eyebrow text-[var(--teal-ink)]">{tenant?.name} · Parent View</p>
          <h1 className="mt-1 text-2xl font-bold sm:text-3xl">
            {data.studentName} · {data.classLabel}
          </h1>
          <p className="mt-1 text-sm text-[var(--grey-text)]">
            Effort and progress every week — not just a mark at term end.
          </p>
        </div>

        <div className="inline-flex items-center gap-2 rounded-2xl bg-[var(--teal-surface)] px-4 py-2.5 text-sm font-bold text-[var(--teal-ink)]">
          <TrendingUp className="h-4 w-4" />
          <span>↑ {data.monthlyDeltaPercent}% this month</span>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="classory-card classory-card-interactive p-5 flex items-center gap-4">
          <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--teal-surface)] text-[var(--teal-ink)]">
            <CalendarCheck className="h-5 w-5" />
          </span>
          <div>
            <div className="text-xl font-bold tabular-nums">
              Tests {data.testsCompleted} of {data.testsTotal}
            </div>
            <div className="text-xs text-[var(--grey-text)]">All scheduled tests completed on time</div>
          </div>
        </div>

        <div className="classory-card classory-card-interactive p-5 flex items-center gap-4">
          <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--peach-50)] text-[var(--red)]">
            <Flame className="h-5 w-5" />
          </span>
          <div>
            <div className="text-xl font-bold tabular-nums">Practised {data.practisedDays} days</div>
            <div className="text-xs text-[var(--grey-text)]">Consistent evening habit after school</div>
          </div>
        </div>
      </div>

      {/* Subject Mastery Bars & Weekly Effort */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7 classory-card p-6">
          <h2 className="text-base font-bold">Subject progress</h2>
          <div className="mt-5 space-y-5">
            {data.subjects.map((sub, idx) => (
              <div key={sub.subject}>
                <div className="flex justify-between text-sm font-medium">
                  <span>{sub.subject}</span>
                  <span className="font-bold tabular-nums">{sub.percent}%</span>
                </div>
                <div className="mt-2 h-2.5 w-full rounded-full bg-[var(--grey-50)] overflow-hidden">
                  <motion.div
                    initial={{ scaleX: 0 }}
                    animate={{ scaleX: 1 }}
                    transition={{ duration: 0.35, delay: idx * 0.05, ease: [0.16, 1, 0.3, 1] }}
                    className="h-full rounded-full bg-[var(--teal-500)]"
                    style={{ transformOrigin: 'left', width: `${sub.percent}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-5 classory-card p-6 flex flex-col justify-between">
          <div>
            <h2 className="text-base font-bold">Weekly practice effort</h2>
            <p className="text-xs text-[var(--grey-text)] mt-0.5">Minutes practised per day</p>

            <div className="mt-6 flex items-end gap-2.5 h-36">
              {data.weeklyEffortMinutes.map((d, idx) => (
                <div key={d.day} className="flex-1 flex flex-col items-center h-full justify-end gap-1.5">
                  <span className="text-[10px] font-semibold tabular-nums text-[var(--grey-text)]">{d.minutes}m</span>
                  <div className="w-full flex-1 flex items-end">
                    <motion.div
                      initial={{ scaleY: 0 }}
                      animate={{ scaleY: 1 }}
                      transition={{ duration: 0.35, delay: idx * 0.04, ease: [0.16, 1, 0.3, 1] }}
                      className="w-full rounded-t-lg bg-[var(--teal-500)]"
                      style={{
                        transformOrigin: 'bottom',
                        height: `${Math.min(100, Math.round((d.minutes / 60) * 100))}%`,
                      }}
                    />
                  </div>
                  <span className="text-[11px] font-medium text-[var(--grey-text)]">{d.day}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-5 rounded-xl bg-[var(--teal-surface)] p-3.5 text-xs text-[var(--ink)]">
            <strong>Recent activity:</strong> {data.recentNote}
          </div>
        </div>
      </div>

      {/* Minor Privacy & Guardian Proctoring Consent */}
      {user?.linkedStudentId && (
        <section className="classory-card p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 font-bold text-base">
              <ShieldCheck className="h-4.5 w-4.5 text-[var(--teal-ink)]" />
              <span>Minor Privacy &amp; Guardian Consent Controls</span>
            </div>
            <button
              type="button"
              onClick={handleDownloadChildExport}
              className="classory-btn inline-flex items-center gap-1.5 rounded-xl border border-[var(--grey-border)] bg-[var(--surface-elevated)] px-3.5 py-2 text-xs font-semibold text-[var(--ink)] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5 text-[var(--teal-ink)]" />
              Export child records (JSON)
            </button>
          </div>

          {consentMsg && (
            <div role="status" className="rounded-xl bg-[var(--teal-surface)] p-3 text-xs font-semibold text-[var(--teal-ink)]">
              {consentMsg}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl bg-[var(--grey-50)] p-4 text-xs">
            <div>
              <div className="font-semibold">Optional Exam Proctoring Consent (Policy v{tenant?.policyVersion ?? '2026.1'})</div>
              <div className="text-[var(--grey-text)] mt-0.5">
                School authorization: {consentState?.schoolConsented ? 'Active' : 'Off'} · Guardian status:{' '}
                <strong>{consentState?.parentConsented ? 'Granted' : 'Not granted'}</strong>
              </div>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => handleParentConsentToggle(true)}
                className="classory-btn rounded-xl bg-[var(--teal-900)] px-3.5 py-2 font-semibold text-white whitespace-nowrap shrink-0 cursor-pointer"
              >
                Grant consent
              </button>
              <button
                type="button"
                onClick={() => handleParentConsentToggle(false)}
                className="classory-btn rounded-xl border border-[var(--grey-border)] bg-[var(--surface-elevated)] px-3.5 py-2 font-semibold text-[var(--grey-text)] whitespace-nowrap shrink-0 cursor-pointer"
              >
                Withdraw
              </button>
            </div>
          </div>
        </section>
      )}
    </div>
  );
};
