import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import {
  AlertCircle,
  ArrowRight,
  BarChart3,
  BookOpen,
  Building,
  CheckCircle2,
  ClipboardCheck,
  ClipboardList,
  GitBranch,
  GraduationCap,
  Layers,
  ListChecks,
  Palette,
  Sparkles,
  Target,
  Users,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import type { PrincipalOverviewData } from '../shared/types';

export const PrincipalDashboard: React.FC = () => {
  const { user, tenant, apiFetch } = useAuth();
  const [range, setRange] = useState<'week' | 'month'>('week');
  const [data, setData] = useState<PrincipalOverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    apiFetch<PrincipalOverviewData>(`/api/principal/overview?range=${range}`)
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Failed to load overview.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [range, apiFetch]);

  const greetingTitle =
    user?.role === 'correspondent'
      ? 'Good morning, Management'
      : user?.role === 'teacher'
      ? `Good morning, ${user.name}`
      : 'Good morning, Principal';

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="eyebrow text-[var(--teal-ink)]">{tenant?.name} · Overview</p>
          <h1 className="mt-1 text-2xl font-bold sm:text-3xl">{greetingTitle}</h1>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1 rounded-xl border border-[var(--grey-border)] bg-[var(--surface-card)] p-1">
            <button
              type="button"
              onClick={() => setRange('week')}
              className={`classory-btn rounded-lg px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                range === 'week' ? 'bg-[var(--teal-900)] text-white' : 'text-[var(--grey-text)] hover:text-[var(--ink)]'
              }`}
            >
              This week
            </button>
            <button
              type="button"
              onClick={() => setRange('month')}
              className={`classory-btn rounded-lg px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                range === 'month' ? 'bg-[var(--teal-900)] text-white' : 'text-[var(--grey-text)] hover:text-[var(--ink)]'
              }`}
            >
              This month
            </button>
          </div>
        </div>
      </div>

      {error && (
        <div role="alert" className="rounded-2xl bg-[var(--red-50)] border border-[var(--red)]/20 p-4 text-sm text-[var(--red)] flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading && !data ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          {[1, 2, 3].map((n) => (
            <div key={n} className="classory-card h-28 animate-pulse" />
          ))}
        </div>
      ) : data ? (
        <>
          {/* 3 KPI Cards */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="classory-card-interactive rounded-2xl bg-[var(--teal-surface)] border border-[var(--grey-border)] p-5 flex items-start justify-between gap-3">
              <div>
                <div className="text-3xl font-bold text-[var(--teal-ink)] tabular-nums">
                  {data.kpis.practisingPercent}%
                </div>
                <div className="mt-1 text-sm font-medium text-[var(--ink)]">students practising</div>
                <div className="mt-2 text-xs text-[var(--grey-text)]">Daily 10-question streak active</div>
              </div>
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--surface-card)]/90 text-[var(--teal-ink)]">
                <GraduationCap className="h-5 w-5" />
              </span>
            </div>

            <div className="classory-card classory-card-interactive p-5 flex items-start justify-between gap-3">
              <div>
                <div className="text-3xl font-bold text-[var(--ink)] tabular-nums">{data.kpis.testsTaken}</div>
                <div className="mt-1 text-sm font-medium text-[var(--ink)]">tests taken</div>
                <div className="mt-2 text-xs text-[var(--grey-text)]">
                  {range === 'week' ? 'Across all classes this week' : 'Across all classes this month'}
                </div>
              </div>
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--teal-surface)] text-[var(--teal-ink)]">
                <ClipboardCheck className="h-5 w-5" />
              </span>
            </div>

            <div className="classory-card-interactive rounded-2xl bg-[var(--red-50)] border border-[var(--red)]/15 p-5 flex items-start justify-between gap-3">
              <div>
                <div className="text-3xl font-bold text-[var(--red)] tabular-nums">{data.kpis.needAttention}</div>
                <div className="mt-1 text-sm font-medium text-[var(--red)]">need attention</div>
                <div className="mt-2 text-xs text-[var(--grey-text)]">Flagged below 60% chapter mastery</div>
              </div>
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--surface-card)]/90 text-[var(--red)]">
                <AlertCircle className="h-5 w-5" />
              </span>
            </div>
          </div>

          {/* Launch Checklist + Your Institute */}
          {(data.checklist || data.instituteCounts) && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              {data.checklist && (
                <div className="lg:col-span-5 classory-card p-6 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <ListChecks className="h-4.5 w-4.5 text-[var(--teal-ink)]" />
                      <h2 className="text-base font-bold">Launch Checklist</h2>
                    </div>
                    <span className="rounded-lg bg-[var(--teal-surface)] px-2.5 py-1 text-xs font-bold text-[var(--teal-ink)] tabular-nums">
                      {[
                        data.checklist.logoAdded,
                        data.checklist.coursePublished,
                        data.checklist.learnerAdded,
                        data.checklist.customDomainSet,
                      ].filter(Boolean).length}
                      /4 complete
                    </span>
                  </div>
                  <div className="space-y-2">
                    {[
                      {
                        label: 'Add school logo',
                        done: data.checklist.logoAdded,
                        to: '/app/branding#brand-kit',
                      },
                      {
                        label: 'Publish first course',
                        done: data.checklist.coursePublished,
                        to: '/app/courses',
                      },
                      {
                        label: 'Add learners or staff',
                        done: data.checklist.learnerAdded,
                        to: '/app/directory',
                      },
                      {
                        label: 'Set custom web address',
                        done: data.checklist.customDomainSet,
                        to: '/app/branding#domain',
                      },
                    ].map((item) => (
                      <Link
                        key={item.label}
                        to={item.to}
                        className="flex items-center justify-between gap-3 rounded-xl border border-[var(--grey-border)] bg-[var(--surface-elevated)] px-3.5 py-2.5 text-xs font-semibold hover:border-[var(--teal-500)]/40 transition-colors"
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          <span
                            className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${
                              item.done
                                ? 'bg-[var(--teal-900)] text-white'
                                : 'border border-[var(--grey-border)] bg-[var(--grey-50)] text-[var(--grey-text)]'
                            }`}
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                          </span>
                          <span className={`truncate ${item.done ? 'text-[var(--grey-text)] line-through' : 'text-[var(--ink)]'}`}>
                            {item.label}
                          </span>
                        </span>
                        <span className="text-[11px] font-semibold text-[var(--teal-ink)] whitespace-nowrap shrink-0">
                          {item.done ? 'Done' : 'Open →'}
                        </span>
                      </Link>
                    ))}
                  </div>
                </div>
              )}

              {data.instituteCounts && (
                <div className={`${data.checklist ? 'lg:col-span-7' : 'lg:col-span-12'} classory-card p-6 space-y-4`}>
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-base font-bold">Your Institute</h2>
                    <span className="text-xs text-[var(--grey-text)]">Quick modules &amp; live inventory</span>
                  </div>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                    {[
                      {
                        title: 'Question Bank',
                        count: data.instituteCounts.questions,
                        to: '/app/question-bank',
                        icon: Layers,
                        tint: 'bg-[var(--teal-surface)] text-[var(--teal-ink)]',
                      },
                      {
                        title: 'Exam Manager',
                        count: data.instituteCounts.exams,
                        to: '/app/exams',
                        icon: ClipboardCheck,
                        tint: 'bg-[var(--peach-50)] text-[var(--red)]',
                      },
                      {
                        title: 'Courses',
                        count: data.instituteCounts.courses,
                        to: '/app/courses',
                        icon: BookOpen,
                        tint: 'bg-[var(--teal-surface)] text-[var(--teal-ink)]',
                      },
                      {
                        title: 'Classrooms',
                        count: data.instituteCounts.classrooms,
                        to: '/app/classrooms',
                        icon: GraduationCap,
                        tint: 'bg-[var(--grey-50)] text-[var(--ink)]',
                      },
                      {
                        title: 'Learning Path',
                        count: data.instituteCounts.learningPaths,
                        to: '/app/learning-paths',
                        icon: GitBranch,
                        tint: 'bg-[var(--teal-surface)] text-[var(--teal-ink)]',
                      },
                      {
                        title: 'Skill Test',
                        count: data.instituteCounts.skillTopics,
                        to: '/app/skill-test',
                        icon: Target,
                        tint: 'bg-[var(--peach-50)] text-[var(--red)]',
                      },
                    ].map((card) => {
                      const CardIcon = card.icon;
                      return (
                        <Link
                          key={card.title}
                          to={card.to}
                          className="classory-card-interactive rounded-2xl border border-[var(--grey-border)] bg-[var(--surface-elevated)] p-3.5 flex flex-col justify-between gap-3"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${card.tint}`}>
                              <CardIcon className="h-4.5 w-4.5" />
                            </span>
                            <span className="text-lg font-bold font-mono-tabular text-[var(--ink)]">
                              {card.count}
                            </span>
                          </div>
                          <div className="text-xs font-semibold text-[var(--ink)]">{card.title}</div>
                        </Link>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Practice by Class Bar Chart + Flagged Today */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="lg:col-span-7 classory-card p-6">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold">Practice by class</h2>
                <span className="text-xs text-[var(--grey-text)]">Weakest class highlighted in red</span>
              </div>

              {data.practiceByClass.length === 0 ? (
                <div className="mt-6 flex h-48 flex-col items-center justify-center rounded-xl border border-dashed border-[var(--grey-border)] bg-[var(--grey-50)] px-6 text-center">
                  <BarChart3 className="h-6 w-6 text-[var(--teal-ink)]" />
                  <p className="mt-2 text-sm font-semibold text-[var(--ink)]">
                    No class practice sessions yet
                  </p>
                  <p className="mt-1 max-w-sm text-xs text-[var(--grey-text)]">
                    Add students in Staff &amp; Students and assign daily practice to see section-wise participation bars here.
                  </p>
                </div>
              ) : (
                <div className="mt-6 flex items-end gap-3 h-48 pt-4">
                  {data.practiceByClass.map((bar, idx) => (
                    <div key={bar.classLabel} className="flex-1 flex flex-col items-center h-full justify-end gap-2">
                      <span className="text-xs font-semibold tabular-nums text-[var(--ink)]">{bar.percent}%</span>
                      <div className="w-full max-w-[44px] flex-1 flex items-end rounded-t-xl bg-[var(--grey-50)]">
                        <motion.div
                          initial={{ scaleY: 0 }}
                          animate={{ scaleY: 1 }}
                          transition={{ duration: 0.35, delay: idx * 0.04, ease: [0.16, 1, 0.3, 1] }}
                          className="w-full rounded-t-xl"
                          style={{
                            transformOrigin: 'bottom',
                            height: `${bar.percent}%`,
                            minHeight: bar.percent > 0 ? undefined : '4px',
                            backgroundColor: bar.isWeakest ? 'var(--red)' : 'var(--teal-500)',
                          }}
                        />
                      </div>
                      <span className="text-[11px] font-medium text-[var(--grey-text)] text-center truncate max-w-full">
                        {bar.classLabel}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="lg:col-span-5 classory-card p-6 flex flex-col justify-between">
              <div>
                <h2 className="text-base font-bold">Flagged today</h2>
                <p className="mt-1 text-xs text-[var(--grey-text)]">
                  Early warnings before the unit test results are final.
                </p>

                {data.flaggedToday.length === 0 ? (
                  <div className="mt-4 rounded-xl border border-[var(--grey-border)] bg-[var(--grey-50)] p-3.5 text-xs text-[var(--grey-text)] flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-[var(--teal-ink)] shrink-0" />
                    <span>No classes flagged today — all enrolled sections are on track.</span>
                  </div>
                ) : (
                  <div className="mt-4 divide-y divide-[var(--grey-border)]">
                    {data.flaggedToday.map((item) => (
                      <div key={item.classSubject} className="flex items-center justify-between py-3">
                        <span className="text-sm font-medium">{item.classSubject}</span>
                        <span className="rounded-lg bg-[var(--red-50)] px-2.5 py-1 text-xs font-bold text-[var(--red)] tabular-nums">
                          {item.flaggedCount} flagged
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="mt-5 flex flex-wrap gap-2.5">
                <Link
                  to="/app/exams"
                  className="classory-btn inline-flex items-center gap-1.5 rounded-xl bg-[var(--teal-900)] px-4 py-2 text-xs font-semibold text-white hover:opacity-95 whitespace-nowrap shrink-0"
                >
                  Open test reports
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
                {(user?.role === 'principal' || user?.role === 'correspondent') && (
                  <>
                    <Link
                      to="/app/directory"
                      className="classory-btn inline-flex items-center gap-1.5 rounded-xl border border-[var(--grey-border)] px-4 py-2 text-xs font-semibold text-[var(--ink)] hover:bg-[var(--grey-50)] whitespace-nowrap shrink-0"
                    >
                      <Users className="h-3.5 w-3.5 text-[var(--teal-ink)]" />
                      Add staff &amp; students
                    </Link>
                    <Link
                      to="/app/branding"
                      className="classory-btn inline-flex items-center gap-1.5 rounded-xl border border-[var(--grey-border)] px-4 py-2 text-xs font-semibold text-[var(--ink)] hover:bg-[var(--grey-50)] whitespace-nowrap shrink-0"
                    >
                      <Palette className="h-3.5 w-3.5 text-[var(--teal-ink)]" />
                      School branding &amp; AI
                    </Link>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Class · Subject Table */}
          <div className="classory-card overflow-hidden">
            <div className="border-b border-[var(--grey-border)] px-6 py-4 flex items-center justify-between">
              <h2 className="text-base font-bold">Class · subject status</h2>
              <span className="text-xs text-[var(--grey-text)]">Updated live from daily practice &amp; unit tests</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-[var(--grey-border)] bg-[var(--grey-50)] text-xs text-[var(--grey-text)]">
                    <th className="px-6 py-3 font-semibold">Class · subject</th>
                    <th className="px-6 py-3 font-semibold text-right">Avg</th>
                    <th className="px-6 py-3 font-semibold text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--grey-border)]">
                  {data.classRows.length === 0 ? (
                    <tr>
                      <td colSpan={3} className="px-6 py-6 text-center text-xs text-[var(--grey-text)]">
                        No daily practice or test scores recorded yet. Enroll students or run a daily quiz to see class status.
                      </td>
                    </tr>
                  ) : (
                    data.classRows.map((row) => (
                      <tr key={row.classSubject} className="hover:bg-[var(--grey-50)]/60">
                        <td className="px-6 py-3.5 font-medium">{row.classSubject}</td>
                        <td className="px-6 py-3.5 text-right font-semibold tabular-nums">{row.avgPercent}%</td>
                        <td className="px-6 py-3.5 text-right">
                          {row.flaggedCount === 0 ? (
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--teal-ink)]">
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              {row.statusLabel}
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--red)]">
                              <AlertCircle className="h-3.5 w-3.5" />
                              {row.statusLabel}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Recent Institute Activity / Audit Log */}
          {data.recentAuditLogs && (
            <div className="classory-card p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ClipboardList className="h-4.5 w-4.5 text-[var(--teal-ink)]" />
                  <h2 className="text-base font-bold">Recent Institute Activity</h2>
                </div>
                <Link
                  to="/app/branding#audit-log"
                  className="text-xs font-semibold text-[var(--teal-ink)] hover:underline whitespace-nowrap shrink-0"
                >
                  Open full audit log →
                </Link>
              </div>
              {data.recentAuditLogs.length === 0 ? (
                <p className="text-xs text-[var(--grey-text)]">No administrative activity recorded yet.</p>
              ) : (
                <div className="divide-y divide-[var(--grey-border)]">
                  {data.recentAuditLogs.slice(0, 5).map((entry) => (
                    <div key={entry.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs">
                      <div className="min-w-0">
                        <span className="font-semibold text-[var(--ink)]">{entry.actorName}</span>{' '}
                        <span className="text-[var(--grey-text)] capitalize">({entry.actorRole})</span>{' '}
                        <span className="font-mono-tabular text-[var(--teal-ink)]">{entry.action}</span>{' '}
                        <span className="text-[var(--grey-text)]">· {entry.targetType}</span>
                      </div>
                      <span className="font-mono-tabular text-[11px] text-[var(--grey-text)] whitespace-nowrap shrink-0">
                        {new Date(entry.createdAt).toLocaleString()}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Group of Schools / Branch Comparison */}
          <div className="classory-card p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="eyebrow text-[var(--teal-ink)]">Group &amp; Trust Office</p>
                <h2 className="mt-1 text-lg font-bold">Many branches. One standard.</h2>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <span className="text-xs text-[var(--grey-text)] flex items-center gap-1.5">
                  <Sparkles className="h-3.5 w-3.5 text-[var(--teal-ink)]" />
                  Shared library · Student history travels across branches
                </span>
                {tenant?.groupId && (
                  <Link
                    to="/app/group"
                    className="classory-btn inline-flex items-center gap-1.5 rounded-xl border border-[var(--grey-border)] bg-[var(--surface-elevated)] px-3.5 py-2 text-xs font-semibold text-[var(--teal-ink)] hover:bg-[var(--teal-surface)] whitespace-nowrap shrink-0"
                  >
                    Open Group Library
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                )}
              </div>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {data.branches.map((branch) => (
                <div key={branch.name} className="classory-card-interactive rounded-2xl border border-[var(--grey-border)] bg-[var(--grey-50)] p-4">
                  <div className="flex items-center gap-2 text-sm font-semibold">
                    <Building className="h-4 w-4 text-[var(--teal-ink)] shrink-0" />
                    <span className="truncate">{branch.name}</span>
                  </div>
                  <div className="mt-3 flex items-baseline justify-between text-xs">
                    <span className="text-[var(--grey-text)]">Practising</span>
                    <span className="font-bold text-[var(--teal-ink)] tabular-nums">{branch.practisingPercent}%</span>
                  </div>
                  <div className="mt-1 flex items-baseline justify-between text-xs">
                    <span className="text-[var(--grey-text)]">Avg score</span>
                    <span className="font-bold tabular-nums">{branch.avgPercent}%</span>
                  </div>
                  <div className="mt-1 flex items-baseline justify-between text-xs">
                    <span className="text-[var(--grey-text)]">Learners</span>
                    <span className="font-medium tabular-nums">{branch.activeStudents}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Coming Next Teaser */}
          <Link
            to="/app/coming-next"
            className="classory-card-interactive group rounded-2xl border border-dashed border-[var(--teal-500)] bg-[var(--surface-card)] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-[var(--teal-surface)]/40"
          >
            <div className="space-y-1">
              <span className="eyebrow text-[var(--teal-ink)]">
                Coming Next · Campus Roadmap
              </span>
              <p className="text-sm text-[var(--grey-text)]">
                Campus modules for attendance, fees, timetable and staff records are in development. Founding schools shape the rollout.
              </p>
            </div>
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--teal-ink)] whitespace-nowrap shrink-0">
              Preview roadmap
              <ArrowRight className="h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-0.5" />
            </span>
          </Link>
        </>
      ) : null}
    </div>
  );
};
