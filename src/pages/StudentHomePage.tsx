import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bot,
  CheckCircle2,
  Flame,
  GitBranch,
  Grid,
  Play,
  RotateCcw,
  Trophy,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import type { PracticeSubmissionResult } from '../shared/types';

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
}

export const StudentHomePage: React.FC<{ startPracticeOpen?: boolean }> = ({ startPracticeOpen = false }) => {
  const { apiFetch, refreshUser } = useAuth();
  const [home, setHome] = useState<StudentHomePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Practice runner state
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
      setError(err instanceof Error ? err.message : 'Failed to load student home.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadHome();
  }, []);

  useEffect(() => {
    if (startPracticeOpen) setPracticing(true);
  }, [startPracticeOpen]);

  const answeredCount = Object.keys(selectedAnswers).length;
  const totalQuestions = home?.questions.length ?? 10;
  const progressPercent = totalQuestions > 0 ? Math.round((answeredCount / totalQuestions) * 100) : 0;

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
        <div className="h-14 rounded-2xl bg-white border border-[var(--grey-border)] animate-pulse" />
        <div className="h-44 rounded-3xl bg-white border border-[var(--grey-border)] animate-pulse" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Greeting & Streak */}
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold sm:text-3xl">Hi, {home?.studentName ?? 'Priya'}</h1>
          <p className="text-sm text-[var(--grey-text)]">
            {home?.classLabel} · {home?.subject}
          </p>
        </div>

        <div className="inline-flex items-center gap-1.5 rounded-full bg-[var(--red-50)] px-3.5 py-2 text-sm font-bold text-[var(--red)] tabular-nums shrink-0">
          <Flame className="h-4 w-4" />
          <span>{home?.streakDays ?? 18} days</span>
        </div>
      </div>

      {error && (
        <div role="alert" className="rounded-2xl bg-[var(--red-50)] p-4 text-sm text-[var(--red)]">
          {error}
        </div>
      )}

      {/* Today's Practice Hero Card */}
      <div className="rounded-3xl bg-[var(--teal-900)] p-6 text-white shadow-lg">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-white/75">Today&apos;s practice</p>
            <h2 className="mt-1 text-2xl font-bold">{home?.chapterTitle ?? 'Chemical reactions'}</h2>
            <p className="mt-1 text-sm text-white/80">
              {totalQuestions} short questions on today&apos;s chapter · instant score &amp; feedback
            </p>
          </div>
          {!practicing && !result && (
            <button
              type="button"
              onClick={() => setPracticing(true)}
              className="inline-flex items-center gap-2 rounded-xl bg-[var(--coral)] px-5 py-2.5 text-sm font-bold text-[var(--ink)] hover:opacity-95 transition-opacity cursor-pointer"
            >
              <Play className="h-4 w-4" />
              {home?.completedToday ? 'Practise again' : 'Start 10-question set'}
            </button>
          )}
        </div>

        <div className="mt-5">
          <div className="flex items-center justify-between text-xs text-white/80 mb-1.5">
            <span>
              {result
                ? `Completed · ${result.score} of ${result.total} correct (${result.percentage}%)`
                : home?.lastScore
                ? `Last score today: ${home.lastScore.score}/${home.lastScore.total}`
                : `${answeredCount} of ${totalQuestions} answered`}
            </span>
            <span className="tabular-nums font-semibold">
              {result ? '100%' : home?.completedToday && !practicing ? '100%' : `${progressPercent}%`}
            </span>
          </div>
          <div className="h-2.5 w-full rounded-full bg-white/20 overflow-hidden">
            <div
              className="h-full rounded-full bg-[var(--coral)] transition-all duration-300"
              style={{
                width: `${
                  result || (home?.completedToday && !practicing) ? 100 : Math.max(12, progressPercent)
                }%`,
              }}
            />
          </div>
        </div>
      </div>

      {/* Practice Runner or Results */}
      {result ? (
        <div className="classory-card p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-xl font-bold">
                Score: {result.score} / {result.total} ({result.percentage}%)
              </h3>
              <p className="text-sm text-[var(--grey-text)]">
                Streak saved at {result.newStreakDays} days. Review every answer below.
              </p>
            </div>
            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={handleRetake}
                className="inline-flex items-center gap-2 rounded-xl border border-[var(--grey-border)] px-4 py-2 text-xs font-semibold hover:bg-[var(--grey-50)] cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Practise again
              </button>
              <Link
                to="/app/clay"
                className="inline-flex items-center gap-2 rounded-xl bg-[var(--teal-900)] px-4 py-2 text-xs font-semibold text-white"
              >
                <Bot className="h-3.5 w-3.5" />
                Ask Clay about wrong answers
              </Link>
            </div>
          </div>

          <div className="space-y-3">
            {result.feedback.map((item, idx) => (
              <div
                key={item.questionId}
                className={`rounded-2xl border p-4 ${
                  item.isCorrect
                    ? 'border-[var(--teal-500)]/30 bg-[var(--teal-50)]/50'
                    : 'border-[var(--red)]/25 bg-[var(--red-50)]/60'
                }`}
              >
                <div className="flex items-start gap-2.5">
                  {item.isCorrect ? (
                    <CheckCircle2 className="h-4.5 w-4.5 text-[var(--teal-900)] mt-0.5 shrink-0" />
                  ) : (
                    <XCircle className="h-4.5 w-4.5 text-[var(--red)] mt-0.5 shrink-0" />
                  )}
                  <div className="flex-1 text-sm">
                    <div className="font-semibold">
                      Q{idx + 1}. {item.prompt}
                    </div>
                    <p className="mt-1 text-xs text-[var(--grey-text)]">{item.explanation}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : practicing && home ? (
        <div className="classory-card p-6 space-y-6">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-bold">Daily practice · {home.chapterTitle}</h3>
            <span className="text-xs font-semibold text-[var(--grey-text)] tabular-nums">
              {answeredCount} / {home.questions.length} answered
            </span>
          </div>

          <div className="space-y-6">
            {home.questions.map((q, qIdx) => (
              <fieldset key={q.id} className="rounded-2xl border border-[var(--grey-border)] p-4 sm:p-5">
                <legend className="px-1 text-sm font-semibold text-[var(--ink)]">
                  {qIdx + 1}. {q.prompt}
                </legend>
                <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {q.options.map((opt, optIdx) => {
                    const selected = selectedAnswers[qIdx] === optIdx;
                    return (
                      <button
                        key={optIdx}
                        type="button"
                        onClick={() => setSelectedAnswers((prev) => ({ ...prev, [qIdx]: optIdx }))}
                        className={`min-h-[44px] rounded-xl border px-3.5 py-2.5 text-left text-sm transition-colors cursor-pointer ${
                          selected
                            ? 'border-[var(--teal-900)] bg-[var(--teal-50)] font-semibold text-[var(--teal-900)]'
                            : 'border-[var(--grey-border)] bg-white text-[var(--ink)] hover:bg-[var(--grey-50)]'
                        }`}
                      >
                        {opt}
                      </button>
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
              className="rounded-xl border border-[var(--grey-border)] px-4 py-2.5 text-sm font-medium text-[var(--grey-text)] hover:bg-[var(--grey-50)] cursor-pointer"
            >
              Collapse
            </button>
            <button
              type="button"
              disabled={submitting || answeredCount === 0}
              onClick={handleSubmitPractice}
              className="rounded-xl bg-[var(--teal-900)] px-6 py-3 text-sm font-semibold text-white hover:opacity-95 disabled:opacity-50 cursor-pointer"
            >
              {submitting ? 'Checking answers…' : 'Submit practice set'}
            </button>
          </div>
        </div>
      ) : null}

      {/* Quick Clay AI Banner + Habit Cards */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-6 classory-card p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--teal-50)] text-[var(--teal-900)]">
                <Bot className="h-5 w-5" />
              </span>
              <div>
                <h3 className="text-base font-bold">Stuck on homework? Ask Clay</h3>
                <p className="text-xs text-[var(--grey-text)]">Answers strictly from your teachers&apos; lessons</p>
              </div>
            </div>
            <div className="mt-4 space-y-2.5 text-xs">
              <div className="ml-auto max-w-[85%] rounded-2xl bg-[var(--teal-900)] px-4 py-2.5 text-white">
                Why is this a decomposition?
              </div>
              <div className="mr-auto max-w-[90%] rounded-2xl bg-[var(--teal-50)] px-4 py-2.5 text-[var(--ink)]">
                One compound breaks into two. Let&apos;s see it step by step…
              </div>
            </div>
          </div>

          <Link
            to="/app/clay"
            className="mt-5 inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--teal-900)] py-2.5 text-sm font-semibold text-white hover:opacity-95"
          >
            Open Clay AI tutor
          </Link>
        </div>

        <div className="lg:col-span-6 rounded-3xl bg-[var(--peach-50)] border border-[var(--grey-border)] p-6">
          <h3 className="text-base font-bold">Discipline, made a daily habit</h3>
          <p className="text-xs text-[var(--grey-text)]">A few minutes a day that keeps your streak unbroken</p>

          <div className="mt-4 grid grid-cols-2 gap-3">
            <Link
              to="/app/practice"
              className="rounded-2xl bg-white border border-[var(--grey-border)] p-4 hover:border-[var(--teal-500)] transition-colors"
            >
              <Flame className="h-4.5 w-4.5 text-[var(--red)]" />
              <div className="mt-2 text-sm font-semibold">Daily streaks</div>
              <div className="text-xs text-[var(--grey-text)] tabular-nums">{home?.streakDays ?? 18} days active</div>
            </Link>
            <Link
              to="/app/games"
              className="rounded-2xl bg-white border border-[var(--grey-border)] p-4 hover:border-[var(--teal-500)] transition-colors"
            >
              <Grid className="h-4.5 w-4.5 text-[var(--teal-900)]" />
              <div className="mt-2 text-sm font-semibold">Brain games</div>
              <div className="text-xs text-[var(--teal-900)] font-medium">Play Sudoku &amp; memory</div>
            </Link>
            <Link
              to="/app/games"
              className="rounded-2xl bg-white border border-[var(--grey-border)] p-4 hover:border-[var(--teal-500)] transition-colors"
            >
              <Trophy className="h-4.5 w-4.5 text-[var(--coral)]" />
              <div className="mt-2 text-sm font-semibold">Trophies &amp; ranks</div>
              <div className="text-xs text-[var(--grey-text)]">School XP leaderboard</div>
            </Link>
            <Link
              to="/app/courses"
              className="rounded-2xl bg-white border border-[var(--grey-border)] p-4 hover:border-[var(--teal-500)] transition-colors"
            >
              <GitBranch className="h-4.5 w-4.5 text-[var(--teal-500)]" />
              <div className="mt-2 text-sm font-semibold">Learning paths</div>
              <div className="text-xs text-[var(--teal-900)] font-medium">Courses &amp; certificates</div>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
};
