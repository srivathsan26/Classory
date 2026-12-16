import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  FileText,
  Pencil,
  Sparkles,
  Users,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { parseGradeAndSection } from '../shared/workspaceRoles';
import type { TeacherDashboardData } from '../shared/types';

export const TeacherDashboardPage: React.FC = () => {
  const { user, apiFetch } = useAuth();
  const [data, setData] = useState<TeacherDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    apiFetch<TeacherDashboardData>('/api/teacher/dashboard')
      .then((res) => {
        if (active) {
          setData(res);
          setError('');
        }
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : 'Failed to load teacher dashboard.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const assignedClasses = data?.assignedClasses?.length
    ? data.assignedClasses
    : user?.assignedClasses?.length
    ? user.assignedClasses
    : ['Grade 10 — Section A'];

  const quickActions = [
    {
      num: '1.',
      title: 'AI Test Generator',
      detail: 'Draft an assessment from syllabus topics or Drive PDFs/notes.',
      to: '/app/exams?tab=generator',
      cta: 'Open generator',
    },
    {
      num: '2.',
      title: 'Build Exam',
      detail: 'Assemble multi-section exams with timing and anti-cheat rules.',
      to: '/app/exams?tab=configure',
      cta: 'Build exam',
    },
    {
      num: '3.',
      title: 'Monk AI Question Paper',
      detail: 'Draft structured printable papers and publish straight to Exams.',
      to: '/app/monk-ai?mode=question_paper',
      cta: 'Open Monk AI',
    },
    {
      num: '4.',
      title: 'AI Grading',
      detail: 'Review subjective answers, concept gaps, and class reteach metrics.',
      to: '/app/exams?tab=grading',
      cta: 'Open grading',
    },
  ];

  if (loading && !data) {
    return (
      <div className="space-y-4">
        <div className="h-16 rounded-2xl bg-[var(--surface-card)] border border-[var(--grey-border)] animate-pulse" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 rounded-2xl bg-[var(--surface-card)] border border-[var(--grey-border)] animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header with Pencil icon (not GraduationCap) */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--teal-surface)] text-[var(--teal-ink)]">
            <Pencil className="h-5 w-5" />
          </div>
          <div>
            <p className="eyebrow text-[var(--teal-ink)]">Teacher Workspace</p>
            <h1 className="text-2xl font-bold sm:text-3xl">
              Welcome, {data?.teacherName ?? user?.name}
            </h1>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            to="/app/classrooms"
            className="classory-btn inline-flex items-center gap-2 rounded-xl border border-[var(--grey-border)] bg-[var(--surface-card)] px-4 py-2.5 text-xs font-semibold text-[var(--ink)] hover:bg-[var(--grey-50)] whitespace-nowrap shrink-0"
          >
            <Pencil className="h-3.5 w-3.5 text-[var(--teal-ink)]" />
            Manage Classrooms
          </Link>
          <Link
            to="/app/space/tutoring"
            className="classory-btn inline-flex items-center gap-2 rounded-xl bg-[var(--teal-900)] px-4 py-2.5 text-xs font-semibold text-white hover:opacity-95 whitespace-nowrap shrink-0"
          >
            <CalendarClock className="h-3.5 w-3.5" />
            Schedule Tutoring
          </Link>
        </div>
      </div>

      {error && (
        <div role="alert" className="rounded-2xl bg-[var(--red-50)] p-4 text-sm text-[var(--red)]">
          {error}
        </div>
      )}

      {/* 4 KPI Summary Cards */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="classory-card p-5">
          <div className="text-xs font-medium text-[var(--grey-text)]">Assigned Sections</div>
          <div className="mt-1 text-3xl font-bold text-[var(--teal-ink)] tabular-nums">
            {data?.stats.sectionsCount ?? assignedClasses.length}
          </div>
        </div>
        <div className="classory-card p-5">
          <div className="text-xs font-medium text-[var(--grey-text)]">Published Exams</div>
          <div className="mt-1 text-3xl font-bold text-[var(--ink)] tabular-nums">
            {data?.stats.publishedExamsCount ?? 0}
          </div>
        </div>
        <div className="rounded-2xl border border-[var(--red)]/15 bg-[var(--red-50)] p-5">
          <div className="text-xs font-medium text-[var(--red)]">Early-Warning Flags</div>
          <div className="mt-1 text-3xl font-bold text-[var(--red)] tabular-nums">
            {data?.stats.earlyWarningCount ?? 0}
          </div>
        </div>
        <div className="classory-card p-5">
          <div className="text-xs font-medium text-[var(--grey-text)]">Pending Tutoring</div>
          <div className="mt-1 text-3xl font-bold text-[var(--teal-ink)] tabular-nums">
            {data?.stats.pendingTutoringCount ?? 0}
          </div>
        </div>
      </div>

      {/* Assigned Grades & Sections */}
      <section aria-labelledby="assigned-sections-heading" className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h2 id="assigned-sections-heading" className="text-lg font-bold flex items-center gap-2">
            <Pencil className="h-4.5 w-4.5 text-[var(--teal-ink)]" />
            <span>Your Assigned Grades &amp; Sections</span>
          </h2>
          <Link
            to="/app/classrooms"
            className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--teal-ink)] hover:underline whitespace-nowrap"
          >
            Open Classroom Hub <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {assignedClasses.map((cls) => {
            const parsed = parseGradeAndSection(cls);
            return (
              <Link
                key={cls}
                to="/app/classrooms"
                className="classory-card classory-card-interactive p-5 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-[var(--teal-ink)]">{parsed.gradeLabel}</div>
                  <div className="mt-0.5 text-base font-bold text-[var(--ink)] truncate">{parsed.displayName}</div>
                  <div className="mt-1 text-xs text-[var(--grey-text)]">Posts, notes, daily practice &amp; roster</div>
                </div>
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--teal-surface)] text-[var(--teal-ink)]">
                  <Users className="h-4.5 w-4.5" />
                </span>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Quick Actions */}
      <section aria-labelledby="teacher-quick-actions" className="space-y-3">
        <h2 id="teacher-quick-actions" className="text-lg font-bold flex items-center gap-2">
          <Sparkles className="h-4.5 w-4.5 text-[var(--teal-ink)]" />
          <span>Quick Actions</span>
        </h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {quickActions.map((action) => (
            <Link
              key={action.title}
              to={action.to}
              className="classory-card classory-card-interactive p-5 flex flex-col justify-between gap-3"
            >
              <div>
                <div className="text-xs font-bold text-[var(--teal-ink)]">{action.num}</div>
                <div className="mt-1 text-sm font-bold text-[var(--ink)]">{action.title}</div>
                <p className="mt-1 text-xs text-[var(--grey-text)] leading-relaxed">{action.detail}</p>
              </div>
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--teal-ink)]">
                {action.cta} <ArrowRight className="h-3.5 w-3.5" />
              </span>
            </Link>
          ))}
        </div>
      </section>

      {/* Main Two-Column Grid: Upcoming Exams + Early-Warning & Tutoring */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="lg:col-span-6 classory-card p-6 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-base font-bold flex items-center gap-2">
              <ClipboardList className="h-4.5 w-4.5 text-[var(--teal-ink)]" />
              <span>Published &amp; Upcoming Tests</span>
            </h2>
            <Link to="/app/exams" className="text-xs font-semibold text-[var(--teal-ink)] hover:underline whitespace-nowrap">
              View all exams
            </Link>
          </div>

          {(data?.upcomingTests ?? []).length === 0 ? (
            <p className="text-xs text-[var(--grey-text)]">
              No published exams yet. Use AI Test Generator or Build Exam to publish one.
            </p>
          ) : (
            <div className="divide-y divide-[var(--grey-border)]">
              {(data?.upcomingTests ?? []).map((t) => (
                <div key={t.id} className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-[var(--ink)] truncate">{t.title}</div>
                    <div className="text-xs text-[var(--grey-text)] tabular-nums">
                      {t.classLabel} · {t.subject} · {t.durationMinutes} min · {t.questions.length} Qs
                    </div>
                  </div>
                  <Link
                    to="/app/exams?tab=published"
                    className="rounded-xl border border-[var(--grey-border)] px-3 py-1.5 text-xs font-semibold text-[var(--ink)] hover:bg-[var(--grey-50)] whitespace-nowrap shrink-0"
                  >
                    Manage
                  </Link>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="lg:col-span-6 classory-card p-6 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-base font-bold flex items-center gap-2">
              <AlertTriangle className="h-4.5 w-4.5 text-[var(--red)]" />
              <span>Early-Warning &amp; Tutoring Queue</span>
            </h2>
            <Link to="/app/space/tutoring" className="text-xs font-semibold text-[var(--teal-ink)] hover:underline whitespace-nowrap">
              Open Tutoring
            </Link>
          </div>

          {(data?.earlyWarningStudents ?? []).length === 0 ? (
            <div className="flex items-center gap-2 rounded-xl bg-[var(--teal-surface)] p-4 text-xs font-semibold text-[var(--teal-ink)]">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>All students are currently above the early-warning threshold.</span>
            </div>
          ) : (
            <div className="space-y-2.5">
              {(data?.earlyWarningStudents ?? []).slice(0, 4).map((stu) => (
                <div
                  key={stu.studentId}
                  className="rounded-xl border border-[var(--grey-border)] bg-[var(--grey-50)]/60 p-3.5 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-[var(--ink)] truncate">
                      {stu.studentName} · {stu.classLabel}
                    </div>
                    <div className="text-xs text-[var(--grey-text)] tabular-nums">
                      Avg {stu.avgPercent}% · Weakest: {stu.weakestChapter}
                    </div>
                  </div>
                  <Link
                    to={`/app/space/tutoring?studentId=${encodeURIComponent(stu.studentId)}&topic=${encodeURIComponent(stu.weakestChapter)}`}
                    className="rounded-xl bg-[var(--teal-900)] px-3 py-1.5 text-xs font-semibold text-white whitespace-nowrap shrink-0"
                  >
                    Schedule
                  </Link>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Recent Classroom Activity */}
      <section className="classory-card p-6 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-base font-bold flex items-center gap-2">
            <Bell className="h-4.5 w-4.5 text-[var(--teal-ink)]" />
            <span>Recent Classroom Activity</span>
          </h2>
          <div className="flex items-center gap-4 text-xs font-semibold">
            <Link to="/app/space/drive" className="inline-flex items-center gap-1 text-[var(--teal-ink)] hover:underline">
              <FileText className="h-3.5 w-3.5" /> Drive
            </Link>
            <Link to="/app/space/question-bank" className="inline-flex items-center gap-1 text-[var(--teal-ink)] hover:underline">
              <BookOpen className="h-3.5 w-3.5" /> Question Bank
            </Link>
          </div>
        </div>

        {(data?.recentPosts ?? []).length === 0 ? (
          <p className="text-xs text-[var(--grey-text)]">No classroom posts yet. Open Classroom to share an announcement or note.</p>
        ) : (
          <div className="divide-y divide-[var(--grey-border)]">
            {(data?.recentPosts ?? []).slice(0, 5).map((post) => (
              <div key={post.id} className="py-3 first:pt-0 last:pb-0 flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-[var(--ink)]">{post.title}</div>
                  <div className="text-xs text-[var(--grey-text)] truncate">
                    {post.classLabel} · {post.subject} · {post.kind} · by {post.authorName}
                  </div>
                </div>
                <span className="text-[11px] text-[var(--grey-text)] tabular-nums shrink-0">
                  {new Date(post.createdAt).toLocaleDateString()}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
