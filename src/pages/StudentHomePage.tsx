import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import {
  ArrowRight,
  Bell,
  BookOpen,
  BookOpenCheck,
  Bot,
  CheckCircle2,
  ClipboardCheck,
  FileText,
  Flame,
  RotateCcw,
  Sparkles,
  Users,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { buildTodayTasks } from '../shared/classroomWorkspace';
import { projectClassPerformanceRows, type StudentClassPerformanceRow } from '../shared/workspaceRoles';
import type { ClassroomPost, PracticeSubmissionResult } from '../shared/types';

interface StudentHomePayload {
  studentName: string;
  classLabel: string;
  streakDays: number;
  chapterTitle: string;
  subject: string;
  completedToday: boolean;
  lastScore: { score: number; total: number } | null;
  questions: Array<{
    id: string;
    prompt: string;
    options: string[];
    chapter: string;
  }>;
  announcements?: ClassroomPost[];
  unreadAnnouncementsCount?: number;
  leaderboard?: Array<{ userId: string; name: string; classLabel: string; points: number; streakDays: number }>;
  classPerformance?: StudentClassPerformanceRow[];
  upcomingExamTitle?: string | null;
}

export const StudentHomePage: React.FC<{ startPracticeOpen?: boolean }> = ({ startPracticeOpen = false }) => {
  const { user, apiFetch, refreshUser } = useAuth();
  const [home, setHome] = useState<StudentHomePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Inline Daily Quiz runner state
  const [practicing, setPracticing] = useState(startPracticeOpen);
  const [selectedAnswers, setSelectedAnswers] = useState<Record<number, number>>({});
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<PracticeSubmissionResult | null>(null);

  const loadHome = async () => {
    setLoading(true);
    setError('');
    try {
      const data = await apiFetch<StudentHomePayload>('/api/student/home');
      setHome(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load student dashboard.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadHome();
  }, []);

  useEffect(() => {
    if (startPracticeOpen) setPracticing(true);
  }, [startPracticeOpen]);

  const answeredCount = Object.keys(selectedAnswers).length;
  const totalQuestions = home?.questions.length ?? 10;

  const handleSubmitPractice = async () => {
    if (!home) return;
    setSubmitting(true);
    setError('');
    try {
      const indices = home.questions.map((_, idx) =>
        typeof selectedAnswers[idx] === 'number' ? selectedAnswers[idx] : -1
      );
      const res = await apiFetch<PracticeSubmissionResult>('/api/student/practice/submit', {
        method: 'POST',
        body: JSON.stringify({ selectedIndices: indices }),
      });
      setResult(res);
      await loadHome();
      await refreshUser();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit practice set.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRetake = () => {
    setResult(null);
    setSelectedAnswers({});
    setPracticing(true);
  };

  if (loading && !home) {
    return (
      <div className="space-y-4">
        <div className="h-14 rounded-2xl bg-[var(--surface-card)] border border-[var(--grey-border)] animate-pulse" />
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="lg:col-span-7 h-72 rounded-3xl bg-[var(--surface-card)] border border-[var(--grey-border)] animate-pulse" />
          <div className="lg:col-span-5 h-72 rounded-3xl bg-[var(--surface-card)] border border-[var(--grey-border)] animate-pulse" />
        </div>
      </div>
    );
  }

  const tasks = buildTodayTasks({
    completedToday: Boolean(home?.completedToday),
    chapterTitle: home?.chapterTitle ?? 'Chemical reactions',
    unreadAnnouncements: home?.unreadAnnouncementsCount ?? 0,
    upcomingExamTitle: home?.upcomingExamTitle,
  });

  const announcements = home?.announcements ?? [];
  const classPerformanceRows: StudentClassPerformanceRow[] = home?.classPerformance?.length
    ? home.classPerformance
    : projectClassPerformanceRows(
        (home?.leaderboard ?? []).map((r) => ({
          id: r.userId,
          name: r.name,
          classLabel: r.classLabel,
          streakDays: r.streakDays,
        }))
      );
  const streakDays = home?.streakDays ?? user?.streakDays ?? 0;

  return (
    <div className="space-y-6">
      {/* Page Header: Greeting + Class + Streak Days */}
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="hidden sm:flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--teal-surface)] text-[var(--teal-ink)]">
            <BookOpen className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-2xl font-bold sm:text-3xl">Hi, {home?.studentName ?? user?.name}</h1>
            <p className="mt-0.5 text-sm text-[var(--grey-text)]">
              {home?.classLabel || user?.classLabel || 'Grade 10 — Section A'} · {home?.subject ?? 'Science'}
            </p>
          </div>
        </div>

        <motion.div
          whileHover={{ scale: 1.03 }}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--red-50)] px-3.5 py-2 text-sm font-bold text-[var(--red)] tabular-nums shrink-0"
        >
          <Flame className="h-4 w-4" />
          <span>{streakDays} {streakDays === 1 ? 'day' : 'days'}</span>
        </motion.div>
      </div>

      {error && (
        <div role="alert" className="rounded-2xl bg-[var(--red-50)] p-4 text-sm text-[var(--red)]">
          {error}
        </div>
      )}

      {/* Create Section: 1. Question Paper · 2. Practice · 3. Daily Quiz */}
      <section aria-labelledby="student-create-heading" className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h2 id="student-create-heading" className="text-lg font-bold flex items-center gap-2">
            <Sparkles className="h-4.5 w-4.5 text-[var(--teal-ink)]" />
            <span>Create</span>
          </h2>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Link
            to="/app/monk-ai?mode=assignment_work"
            className="classory-card classory-card-interactive p-5 flex flex-col justify-between gap-3"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-xs font-bold text-[var(--teal-ink)]">1. Question Paper</div>
                <div className="mt-1 text-base font-bold text-[var(--ink)]">Build study question set</div>
                <p className="mt-1 text-xs text-[var(--grey-text)]">
                  Use Monk AI with your Drive notes or chapter concepts for guided revision papers.
                </p>
              </div>
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--teal-surface)] text-[var(--teal-ink)]">
                <FileText className="h-4 w-4" />
              </span>
            </div>
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--teal-ink)]">
              Open in Monk AI <ArrowRight className="h-3.5 w-3.5" />
            </span>
          </Link>

          <Link
            to="/app/classrooms"
            className="classory-card classory-card-interactive p-5 flex flex-col justify-between gap-3"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-xs font-bold text-[var(--teal-ink)]">2. Notice</div>
                <div className="mt-1 text-base font-bold text-[var(--ink)]">Class Notices &amp; Feed</div>
                <p className="mt-1 text-xs text-[var(--grey-text)]">
                  Read section notices, subject updates, and ask questions directly in Classrooms.
                </p>
              </div>
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--teal-surface)] text-[var(--teal-ink)]">
                <Bell className="h-4 w-4" />
              </span>
            </div>
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--teal-ink)]">
              Open notices <ArrowRight className="h-3.5 w-3.5" />
            </span>
          </Link>

          <button
            type="button"
            onClick={() => {
              setResult(null);
              setPracticing(true);
            }}
            className="text-left classory-card classory-card-interactive p-5 flex flex-col justify-between gap-3 cursor-pointer"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-xs font-bold text-[var(--teal-ink)]">3. Daily Quiz</div>
                <div className="mt-1 text-base font-bold text-[var(--ink)]">{home?.chapterTitle ?? 'Daily Quiz'}</div>
                <p className="mt-1 text-xs text-[var(--grey-text)]">
                  {home?.completedToday
                    ? 'Completed today — review or retake to sharpen accuracy.'
                    : 'Keep your study streak alive with today’s short quiz.'}
                </p>
              </div>
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--teal-surface)] text-[var(--teal-ink)]">
                <ClipboardCheck className="h-4 w-4" />
              </span>
            </div>
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--teal-ink)]">
              {home?.completedToday ? 'Review Daily Quiz' : 'Start Daily Quiz'} <ArrowRight className="h-3.5 w-3.5" />
            </span>
          </button>
        </div>
      </section>

      {/* Inline Daily Practice Runner */}
      {result ? (
        <div className="classory-card p-6 space-y-5 animate-classory-enter">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-xl font-bold tabular-nums">
                Score: {result.score} / {result.total} ({result.percentage}%)
              </h2>
              <p className="text-sm text-[var(--grey-text)]">
                Streak saved at {result.newStreakDays} days. Review every answer below.
              </p>
            </div>
            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={handleRetake}
                className="classory-btn inline-flex items-center gap-2 rounded-xl border border-[var(--grey-border)] px-4 py-2 text-xs font-semibold hover:bg-[var(--grey-50)] cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Practise again
              </button>
              <Link
                to="/app/monk-ai"
                className="classory-btn inline-flex items-center gap-2 rounded-xl bg-[var(--teal-900)] px-4 py-2 text-xs font-semibold text-white"
              >
                <Bot className="h-3.5 w-3.5" />
                Ask Monk AI about wrong answers
              </Link>
            </div>
          </div>

          <div className="space-y-3">
            {result.feedback.map((item, idx) => (
              <div
                key={item.questionId}
                className={`rounded-2xl border p-4 ${
                  item.isCorrect
                    ? 'border-[var(--teal-500)]/30 bg-[var(--teal-surface)]'
                    : 'border-[var(--red)]/25 bg-[var(--red-50)]/60'
                }`}
              >
                <div className="flex items-start gap-2.5">
                  {item.isCorrect ? (
                    <CheckCircle2 className="h-4.5 w-4.5 text-[var(--teal-ink)] mt-0.5 shrink-0" />
                  ) : (
                    <XCircle className="h-4.5 w-4.5 text-[var(--red)] mt-0.5 shrink-0" />
                  )}
                  <div className="flex-1 text-sm">
                    <div className="font-semibold">
                      {idx + 1}. {item.prompt}
                    </div>
                    <p className="mt-1 text-xs text-[var(--grey-text)]">{item.explanation}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : practicing && home ? (
        <div className="classory-card p-6 space-y-6 animate-classory-enter">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ClipboardCheck className="h-5 w-5 text-[var(--teal-ink)]" />
              <h2 className="text-lg font-bold">Daily Quiz · {home.chapterTitle}</h2>
            </div>
            <span className="text-xs font-semibold text-[var(--grey-text)] tabular-nums">
              {answeredCount} / {totalQuestions} answered
            </span>
          </div>

          <div className="space-y-5">
            {home.questions.map((q, qIdx) => (
              <fieldset key={q.id} className="rounded-2xl border border-[var(--grey-border)] p-4 sm:p-5">
                <legend className="px-1 text-sm font-semibold text-[var(--ink)]">
                  {qIdx + 1}. {q.prompt}
                </legend>
                <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {q.options.map((opt, optIdx) => {
                    const selected = selectedAnswers[qIdx] === optIdx;
                    return (
                      <motion.button
                        key={optIdx}
                        type="button"
                        whileTap={{ scale: 0.985 }}
                        onClick={() => setSelectedAnswers((prev) => ({ ...prev, [qIdx]: optIdx }))}
                        className={`min-h-[44px] rounded-xl border px-3.5 py-2.5 text-left text-sm transition-colors cursor-pointer flex items-center gap-2.5 ${
                          selected
                            ? 'border-[var(--teal-500)] bg-[var(--teal-surface)] font-semibold text-[var(--teal-ink)]'
                            : 'border-[var(--grey-border)] bg-[var(--surface-elevated)] text-[var(--ink)] hover:bg-[var(--grey-50)]'
                        }`}
                      >
                        <span
                          className={`h-3.5 w-3.5 rounded-full border shrink-0 flex items-center justify-center ${
                            selected ? 'border-[var(--teal-ink)]' : 'border-[var(--grey-text)]/40'
                          }`}
                        >
                          {selected && <span className="h-2 w-2 rounded-full bg-[var(--teal-ink)]" />}
                        </span>
                        <span>{opt}</span>
                      </motion.button>
                    );
                  })}
                </div>
              </fieldset>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <button
              type="button"
              onClick={() => setPracticing(false)}
              className="classory-btn rounded-xl border border-[var(--grey-border)] px-4 py-2 text-xs font-semibold text-[var(--grey-text)] hover:bg-[var(--grey-50)] cursor-pointer"
            >
              Collapse
            </button>
            <button
              type="button"
              disabled={submitting || answeredCount === 0}
              onClick={handleSubmitPractice}
              className="classory-btn rounded-xl bg-[var(--teal-900)] px-5 py-2.5 text-xs font-semibold text-white hover:opacity-95 disabled:opacity-50 cursor-pointer"
            >
              {submitting ? 'Checking answers…' : 'Submit quiz'}
            </button>
          </div>
        </div>
      ) : null}

      {/* Main 2-Column Dashboard */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-stretch">
        {/* Left Column: Today's Task + Announcements */}
        <div className="lg:col-span-7 flex flex-col gap-6">
          <section aria-labelledby="todays-task-heading" className="classory-card p-6 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <ClipboardCheck className="h-4.5 w-4.5 text-[var(--teal-ink)]" />
                <h2 id="todays-task-heading" className="text-xl font-bold">
                  Today&apos;s Task
                </h2>
              </div>
              <span className="text-xs font-semibold text-[var(--grey-text)] tabular-nums">
                {tasks.filter((t) => t.done).length} / {tasks.length} done
              </span>
            </div>

            <div className="divide-y divide-[var(--grey-border)]">
              {tasks.map((task, idx) => (
                <div key={task.id} className="py-3.5 first:pt-1 last:pb-1 flex items-center justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <span
                      aria-hidden="true"
                      className={`mt-1 h-4 w-4 rounded-full border shrink-0 flex items-center justify-center transition-colors ${
                        task.done
                          ? 'border-[var(--teal-900)] bg-[var(--teal-900)]'
                          : 'border-[var(--grey-text)]/50 bg-[var(--surface-card)]'
                      }`}
                    >
                      {task.done && <span className="h-1.5 w-1.5 rounded-full bg-white" />}
                    </span>
                    <div className="min-w-0">
                      <div className={`text-sm font-semibold ${task.done ? 'text-[var(--teal-ink)]' : 'text-[var(--ink)]'}`}>
                        {task.title}
                      </div>
                      <div className="text-xs text-[var(--grey-text)] truncate">{task.detail}</div>
                    </div>
                  </div>

                  {idx === 0 ? (
                    <button
                      type="button"
                      onClick={() => setPracticing(true)}
                      className="classory-btn inline-flex items-center gap-1 rounded-xl bg-[var(--teal-900)] px-3.5 py-1.5 text-xs font-semibold text-white hover:opacity-95 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      {task.done ? 'Review' : 'Start quiz'}
                    </button>
                  ) : (
                    <Link
                      to={task.to}
                      className="classory-btn inline-flex items-center gap-1 rounded-xl border border-[var(--grey-border)] px-3 py-1.5 text-xs font-semibold text-[var(--ink)] hover:bg-[var(--grey-50)] whitespace-nowrap shrink-0"
                    >
                      Open <ArrowRight className="h-3 w-3" />
                    </Link>
                  )}
                </div>
              ))}
            </div>
          </section>

          <section aria-labelledby="announcements-heading" className="classory-card p-6 flex-1 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Bell className="h-4.5 w-4.5 text-[var(--teal-ink)]" />
                <h2 id="announcements-heading" className="text-xl font-bold">
                  Announcements
                </h2>
              </div>
              <span
                aria-label={`${announcements.length} announcements`}
                className="flex h-7 min-w-[28px] items-center justify-center rounded-full border border-[var(--ink)] px-2 text-xs font-bold text-[var(--ink)] tabular-nums"
              >
                {announcements.length}
              </span>
            </div>

            {announcements.length === 0 ? (
              <p className="text-sm text-[var(--grey-text)]">
                No new announcements from teachers yet. Check Classrooms for subject notes.
              </p>
            ) : (
              <div className="divide-y divide-[var(--grey-border)]">
                {announcements.map((a) => (
                  <div key={a.id} className="py-3 first:pt-0 last:pb-0">
                    <div className="text-sm font-semibold text-[var(--ink)]">{a.title}</div>
                    <p className="mt-0.5 text-xs text-[var(--grey-text)] line-clamp-2">{a.body}</p>
                    <div className="mt-1 text-[11px] text-[var(--grey-text)]">
                      {a.classLabel} · {a.subject} · {a.authorName}
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="pt-1">
              <Link
                to="/app/classrooms"
                className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--teal-ink)] hover:underline"
              >
                View all in Classrooms <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </section>
        </div>

        {/* Right Column: Class Performance (ONLY Name and Streak columns — NO Score/Points) */}
        <section
          aria-labelledby="class-performance-heading"
          className="lg:col-span-5 classory-card p-6 flex flex-col justify-between gap-5"
        >
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2 border-b border-[var(--grey-border)] pb-4">
              <div>
                <div className="text-xs font-semibold text-[var(--grey-text)]">Study Consistency</div>
                <h2 id="class-performance-heading" className="mt-0.5 text-xl font-bold text-[var(--ink)] flex items-center gap-2">
                  <Users className="h-4.5 w-4.5 text-[var(--teal-ink)]" />
                  <span>Class Performance</span>
                </h2>
              </div>
              <div className="inline-flex items-center gap-1 text-xs font-bold text-[var(--red)] tabular-nums">
                <Flame className="h-4 w-4" />
                <span>{streakDays}d</span>
              </div>
            </div>

            {classPerformanceRows.length === 0 ? (
              <p className="text-xs text-[var(--grey-text)]">
                Complete today&apos;s quiz to track your study streak alongside classmates.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-[var(--grey-border)] text-xs text-[var(--grey-text)]">
                      <th className="py-2 pr-3 font-semibold">Name</th>
                      <th className="py-2 text-right font-semibold">Streak</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--grey-border)]">
                    {classPerformanceRows.map((row) => {
                      const isSelf = row.id === user?.id;
                      return (
                        <tr
                          key={row.id || row.name}
                          className={isSelf ? 'bg-[var(--teal-surface)]/70' : undefined}
                        >
                          <td className="py-2.5 pr-3">
                            <div className="text-sm font-semibold text-[var(--ink)]">
                              {row.name}
                              {isSelf ? ' (You)' : ''}
                            </div>
                            <div className="text-[11px] text-[var(--grey-text)]">{row.classLabel}</div>
                          </td>
                          <td className="py-2.5 text-right text-xs font-bold text-[var(--teal-ink)] tabular-nums whitespace-nowrap">
                            {row.streakDays} {row.streakDays === 1 ? 'day' : 'days'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="pt-2 flex flex-wrap gap-2">
            <Link
              to="/app/timetable"
              className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl border border-[var(--grey-border)] py-2.5 px-3 text-xs font-semibold text-[var(--ink)] hover:bg-[var(--grey-50)] whitespace-nowrap"
            >
              Timetable
            </Link>
            <button
              type="button"
              onClick={() => setPracticing(true)}
              className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--teal-900)] py-2.5 px-3 text-xs font-semibold text-white hover:opacity-95 cursor-pointer whitespace-nowrap"
            >
              <BookOpenCheck className="h-4 w-4" />
              <span>{home?.completedToday ? 'Review Quiz' : 'Start Daily Quiz'}</span>
            </button>
          </div>
        </section>
      </div>
    </div>
  );
};
