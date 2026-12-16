import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import {
  AlertTriangle,
  Bell,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  Flame,
  GraduationCap,
  ShieldCheck,
  TrendingUp,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import type { DeepAnalyticsData, StudentAnalyticsData } from '../shared/types';

export const AnalyticsPage: React.FC = () => {
  const { user, apiFetch } = useAuth();
  const isStudent = user?.role === 'student';

  const [data, setData] = useState<DeepAnalyticsData | null>(null);
  const [studentData, setStudentData] = useState<StudentAnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [sendingId, setSendingId] = useState<string | null>(null);

  const loadAnalytics = async () => {
    setLoading(true);
    try {
      if (isStudent) {
        const res = await apiFetch<StudentAnalyticsData>('/api/student/analytics');
        setStudentData(res);
      } else {
        const res = await apiFetch<DeepAnalyticsData>('/api/analytics/deep');
        setData(res);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAnalytics().catch(() => {});
  }, [isStudent]);

  const handleReteachAlert = async (studentId: string, studentName: string, chapter: string) => {
    setSendingId(studentId);
    try {
      const updated = await apiFetch<DeepAnalyticsData>('/api/analytics/reteach-alert', {
        method: 'POST',
        body: JSON.stringify({
          studentId,
          studentName,
          chapter,
          message: `Remedial 15-min check-in scheduled for ${chapter}`,
        }),
      });
      setData(updated);
    } finally {
      setSendingId(null);
    }
  };

  if (loading && !data && !studentData) {
    return (
      <div className="space-y-4">
        <div className="h-24 rounded-2xl bg-[var(--surface-card)] border border-[var(--grey-border)]" />
        <div className="h-56 rounded-2xl bg-[var(--surface-card)] border border-[var(--grey-border)]" />
      </div>
    );
  }

  if (isStudent && studentData) {
    return (
      <div className="space-y-6">
        <div>
          <p className="eyebrow text-[var(--teal-ink)]">Personal Space · Analytics</p>
          <h1 className="mt-1 text-2xl font-bold sm:text-3xl">Your Progress &amp; Exam Performance</h1>
          <p className="mt-1 text-sm text-[var(--grey-text)]">
            {studentData.studentName} · {studentData.classLabel} — personal exam scores, daily practice history, and course progress.
          </p>
        </div>

        {/* 4 Personal KPI Cards */}
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <div className="classory-card p-5 flex items-start justify-between gap-2">
            <div>
              <div className="text-xs font-medium text-[var(--grey-text)]">Avg Exam Score</div>
              <div className="mt-1 text-3xl font-bold text-[var(--teal-ink)] tabular-nums">
                {studentData.summary.avgExamPercent}%
              </div>
            </div>
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--teal-surface)] text-[var(--teal-ink)]">
              <TrendingUp className="h-4.5 w-4.5" />
            </span>
          </div>

          <div className="classory-card p-5 flex items-start justify-between gap-2">
            <div>
              <div className="text-xs font-medium text-[var(--grey-text)]">Exams Completed</div>
              <div className="mt-1 text-3xl font-bold text-[var(--ink)] tabular-nums">
                {studentData.summary.examsCompleted}
              </div>
            </div>
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--teal-surface)] text-[var(--teal-ink)]">
              <ClipboardCheck className="h-4.5 w-4.5" />
            </span>
          </div>

          <div className="classory-card p-5 flex items-start justify-between gap-2">
            <div>
              <div className="text-xs font-medium text-[var(--grey-text)]">Avg Practice</div>
              <div className="mt-1 text-3xl font-bold text-[var(--teal-ink)] tabular-nums">
                {studentData.summary.avgPracticePercent}%
              </div>
            </div>
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--teal-surface)] text-[var(--teal-ink)]">
              <BookOpen className="h-4.5 w-4.5" />
            </span>
          </div>

          <div className="rounded-2xl border border-[var(--red)]/15 bg-[var(--red-50)] p-5 flex items-start justify-between gap-2">
            <div>
              <div className="text-xs font-medium text-[var(--red)]">Study Streak</div>
              <div className="mt-1 text-3xl font-bold text-[var(--red)] tabular-nums">
                {studentData.streakDays}d
              </div>
            </div>
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--surface-card)] text-[var(--red)]">
              <Flame className="h-4.5 w-4.5" />
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Course Progress */}
          <div className="lg:col-span-6 classory-card p-6 space-y-4">
            <h2 className="text-base font-bold">Your Course Progress</h2>
            {studentData.courseProgress.length === 0 ? (
              <p className="text-xs text-[var(--grey-text)]">No courses started yet.</p>
            ) : (
              <div className="space-y-3.5">
                {studentData.courseProgress.map((cp) => (
                  <div key={cp.courseId}>
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold">
                        {cp.subject} · {cp.title}
                      </span>
                      <span className="font-bold text-[var(--teal-ink)] tabular-nums">
                        {cp.progressPercent}% ({cp.completedChapters}/{cp.totalChapters})
                      </span>
                    </div>
                    <div className="mt-1.5 h-2.5 w-full rounded-full bg-[var(--grey-50)] overflow-hidden">
                      <div
                        className="h-2.5 rounded-full bg-[var(--teal-500)]"
                        style={{ width: `${cp.progressPercent}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Daily Practice History */}
          <div className="lg:col-span-6 classory-card p-6 space-y-4">
            <h2 className="text-base font-bold">Your Daily Practice History</h2>
            {studentData.practiceHistory.length === 0 ? (
              <p className="text-xs text-[var(--grey-text)]">Complete a Daily Quiz to build your practice history.</p>
            ) : (
              <div className="divide-y divide-[var(--grey-border)]">
                {studentData.practiceHistory.map((ph) => (
                  <div key={ph.id} className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between text-xs">
                    <div>
                      <div className="font-semibold text-[var(--ink)]">{ph.chapter}</div>
                      <div className="text-[var(--grey-text)] tabular-nums">{ph.practiceDate}</div>
                    </div>
                    <div className="font-bold text-[var(--teal-ink)] tabular-nums">
                      {ph.score}/{ph.total} ({ph.percentage}%)
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Personal Exam Attempts */}
        <div className="classory-card p-6 space-y-4">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4.5 w-4.5 text-[var(--teal-ink)]" />
            <h2 className="text-base font-bold">Your Exam Submissions</h2>
          </div>
          {studentData.recentExamAttempts.length === 0 ? (
            <p className="text-xs text-[var(--grey-text)]">No exam submissions yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-[var(--grey-border)] text-xs text-[var(--grey-text)]">
                    <th className="py-2.5 pr-4 font-semibold">Exam</th>
                    <th className="py-2.5 pr-4 font-semibold">Score</th>
                    <th className="py-2.5 pr-4 font-semibold">Correct / Wrong</th>
                    <th className="py-2.5 font-semibold">Submitted</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--grey-border)] text-xs">
                  {studentData.recentExamAttempts.map((att) => (
                    <tr key={att.id}>
                      <td className="py-3 pr-4 font-semibold">{att.testTitle}</td>
                      <td className="py-3 pr-4 font-bold text-[var(--teal-ink)] tabular-nums">
                        {att.score}/{att.maxScore} ({att.percentage}%)
                      </td>
                      <td className="py-3 pr-4 tabular-nums text-[var(--grey-text)]">
                        {att.correctCount} / {att.wrongCount}
                      </td>
                      <td className="py-3 text-[var(--grey-text)]">{new Date(att.submittedAt).toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <p className="eyebrow text-[var(--teal-ink)]">Analytics &amp; Early Warning</p>
        <h1 className="mt-1 text-2xl font-bold sm:text-3xl">Chapter mastery, struggling students &amp; exam integrity</h1>
      </div>

      {/* 4 Summary KPI Cards */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="classory-card classory-card-interactive p-5 flex items-start justify-between gap-2">
          <div>
            <div className="text-xs font-medium text-[var(--grey-text)]">Overall mastery</div>
            <div className="mt-1 text-3xl font-bold text-[var(--teal-ink)] tabular-nums">
              {data?.summary.overallMasteryPercent ?? 0}%
            </div>
          </div>
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--teal-surface)] text-[var(--teal-ink)]">
            <TrendingUp className="h-4.5 w-4.5" />
          </span>
        </div>
        <div className="classory-card-interactive rounded-2xl bg-[var(--red-50)] border border-[var(--red)]/15 p-5 flex items-start justify-between gap-2">
          <div>
            <div className="text-xs font-medium text-[var(--red)]">Early-warning students</div>
            <div className="mt-1 text-3xl font-bold text-[var(--red)] tabular-nums">
              {data?.summary.earlyWarningStudents ?? 0}
            </div>
          </div>
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--surface-card)] text-[var(--red)]">
            <AlertTriangle className="h-4.5 w-4.5" />
          </span>
        </div>
        <div className="classory-card classory-card-interactive p-5 flex items-start justify-between gap-2">
          <div>
            <div className="text-xs font-medium text-[var(--grey-text)]">Exams completed</div>
            <div className="mt-1 text-3xl font-bold text-[var(--ink)] tabular-nums">
              {data?.summary.examsCompleted ?? 0}
            </div>
          </div>
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--teal-surface)] text-[var(--teal-ink)]">
            <ClipboardCheck className="h-4.5 w-4.5" />
          </span>
        </div>
        <div className="classory-card classory-card-interactive p-5 flex items-start justify-between gap-2">
          <div>
            <div className="text-xs font-medium text-[var(--grey-text)]">Avg exam integrity</div>
            <div className="mt-1 text-3xl font-bold text-[var(--teal-ink)] tabular-nums">
              {data?.summary.avgIntegrityScore ?? 100}%
            </div>
          </div>
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--teal-surface)] text-[var(--teal-ink)]">
            <GraduationCap className="h-4.5 w-4.5" />
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Chapter Mastery Breakdown */}
        <div className="lg:col-span-6 classory-card p-6 space-y-4">
          <h2 className="text-base font-bold">Subject &times; Chapter mastery</h2>
          <div className="space-y-3.5">
            {(data?.chapterHeatmap ?? []).map((item, idx) => (
              <div key={`${item.classLabel}-${item.chapter}`}>
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold">
                    {item.classLabel} · {item.subject} · {item.chapter}{' '}
                    {item.flagged && <strong className="text-[var(--red)]">· reteach</strong>}
                  </span>
                  <span className={`font-bold tabular-nums ${item.flagged ? 'text-[var(--red)]' : 'text-[var(--teal-ink)]'}`}>
                    {item.masteryPercent}%
                  </span>
                </div>
                <div className="mt-1.5 h-2.5 w-full rounded-full bg-[var(--grey-50)] overflow-hidden">
                  <motion.div
                    initial={{ scaleX: 0 }}
                    animate={{ scaleX: 1 }}
                    transition={{ duration: 0.35, delay: idx * 0.03, ease: [0.16, 1, 0.3, 1] }}
                    className="h-2.5 rounded-full"
                    style={{
                      transformOrigin: 'left',
                      width: `${item.masteryPercent}%`,
                      backgroundColor: item.flagged ? 'var(--red)' : 'var(--teal-500)',
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Early-Warning Students */}
        <div className="lg:col-span-6 classory-card p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold">Early-warning flags</h2>
            <span className="text-xs text-[var(--grey-text)]">Students below 60% or inactive</span>
          </div>

          <div className="space-y-3">
            {(data?.earlyWarningList ?? []).map((stu) => (
              <div
                key={stu.studentId}
                className="rounded-2xl border border-[var(--grey-border)] bg-[var(--grey-50)]/50 p-4 flex flex-wrap items-center justify-between gap-3"
              >
                <div>
                  <div className="flex items-center gap-2 text-sm font-bold">
                    <AlertTriangle className="h-4 w-4 text-[var(--red)]" />
                    <span>
                      {stu.studentName} · {stu.classLabel}
                    </span>
                  </div>
                  <div className="mt-1 text-xs text-[var(--grey-text)]">
                    Avg <strong className="text-[var(--red)]">{stu.avgPercent}%</strong> · Weakest:{' '}
                    {stu.weakestChapter} · {stu.missedPracticeDays} days missed
                  </div>
                </div>

                {stu.alertSent ? (
                  <span className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--teal-surface)] px-3 py-2 text-xs font-bold text-[var(--teal-ink)]">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Alert scheduled
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={sendingId === stu.studentId}
                    onClick={() => handleReteachAlert(stu.studentId, stu.studentName, stu.weakestChapter)}
                    className="classory-btn inline-flex items-center gap-1.5 rounded-xl bg-[var(--red)] px-3.5 py-2 text-xs font-semibold text-white hover:opacity-95 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Bell className="h-3.5 w-3.5" />
                    {sendingId === stu.studentId ? 'Sending…' : 'Send reteach alert'}
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Exam Integrity & Section Score Table */}
      <div className="classory-card p-6 space-y-4">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-4.5 w-4.5 text-[var(--teal-ink)]" />
          <h2 className="text-base font-bold">Exam submissions &amp; integrity log</h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-[var(--grey-border)] text-xs text-[var(--grey-text)]">
                <th className="py-2.5 pr-4 font-semibold">Student</th>
                <th className="py-2.5 pr-4 font-semibold">Exam</th>
                <th className="py-2.5 pr-4 font-semibold">Score</th>
                <th className="py-2.5 pr-4 font-semibold">Tab switches</th>
                <th className="py-2.5 font-semibold">Submitted</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--grey-border)] text-xs">
              {(data?.recentExamAttempts ?? []).map((att) => (
                <tr key={att.id}>
                  <td className="py-3 pr-4 font-semibold">{att.studentName}</td>
                  <td className="py-3 pr-4 text-[var(--grey-text)]">{att.testTitle}</td>
                  <td className="py-3 pr-4 font-bold text-[var(--teal-ink)] tabular-nums">
                    {att.score}/{att.maxScore} ({att.percentage}%)
                  </td>
                  <td className="py-3 pr-4 tabular-nums">
                    <span className={att.tabSwitches > 0 ? 'font-bold text-[var(--red)]' : 'text-[var(--teal-ink)]'}>
                      {att.tabSwitches === 0 ? '0 (Clean)' : `${att.tabSwitches} flagged`}
                    </span>
                  </td>
                  <td className="py-3 text-[var(--grey-text)]">{new Date(att.submittedAt).toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
