import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Plus,
  Sparkles,
  UserCheck,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import type { DeepAnalyticsData, TutoringSession, UserProfile } from '../shared/types';

interface TutoringResponse {
  sessions: TutoringSession[];
  students: UserProfile[];
  earlyWarningStudents: DeepAnalyticsData['earlyWarningList'];
}

export const TutoringPage: React.FC = () => {
  const { tenant, apiFetch } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const [sessions, setSessions] = useState<TutoringSession[]>([]);
  const [students, setStudents] = useState<UserProfile[]>([]);
  const [earlyWarning, setEarlyWarning] = useState<DeepAnalyticsData['earlyWarningList']>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [statusMsg, setStatusMsg] = useState('');

  // Form state
  const [studentId, setStudentId] = useState('');
  const [subject, setSubject] = useState('Science');
  const [topic, setTopic] = useState('');
  const [scheduledFor, setScheduledFor] = useState(() => {
    const dt = new Date(Date.now() + 24 * 60 * 60 * 1000);
    dt.setMinutes(0, 0, 0);
    return dt.toISOString().slice(0, 16);
  });
  const [notes, setNotes] = useState('');
  const [generateAiStudyPlan, setGenerateAiStudyPlan] = useState(true);
  const [creating, setCreating] = useState(false);

  // Expanded AI study plan / editing notes
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [editingNotesId, setEditingNotesId] = useState<string | null>(null);
  const [draftNotes, setDraftNotes] = useState('');
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const loadData = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiFetch<TutoringResponse>('/api/teacher/tutoring');
      setSessions(res.sessions ?? []);
      setStudents(res.students ?? []);
      setEarlyWarning(res.earlyWarningStudents ?? []);
      if (!studentId && res.students?.length) {
        setStudentId(res.students[0].id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load tutoring sessions.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  useEffect(() => {
    const paramStudentId = searchParams.get('studentId');
    const paramTopic = searchParams.get('topic');
    if (!paramStudentId && !paramTopic) return;
    if (paramStudentId) setStudentId(paramStudentId);
    if (paramTopic) setTopic(paramTopic);
    const next = new URLSearchParams(searchParams);
    next.delete('studentId');
    next.delete('topic');
    setSearchParams(next, { replace: true });
  }, [searchParams, setSearchParams]);

  const handleSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!studentId || !subject.trim() || !topic.trim() || !scheduledFor) return;
    setCreating(true);
    setError('');
    setStatusMsg('');
    try {
      const res = await apiFetch<{ id: string; sessions: TutoringSession[] }>('/api/teacher/tutoring', {
        method: 'POST',
        body: JSON.stringify({
          studentId,
          subject: subject.trim(),
          topic: topic.trim(),
          scheduledFor,
          notes: notes.trim(),
          generateAiStudyPlan: Boolean(generateAiStudyPlan && tenant?.aiEnabled),
        }),
      });
      setSessions(res.sessions ?? []);
      setTopic('');
      setNotes('');
      setExpandedId(res.id);
      setStatusMsg('Tutoring session scheduled and saved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to schedule tutoring session.');
    } finally {
      setCreating(false);
    }
  };

  const handleStatusUpdate = async (
    id: string,
    patch: { status?: 'scheduled' | 'completed' | 'cancelled'; notes?: string }
  ) => {
    setUpdatingId(id);
    setError('');
    try {
      const res = await apiFetch<{ sessions: TutoringSession[] }>(`/api/teacher/tutoring/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      setSessions(res.sessions ?? []);
      setEditingNotesId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update tutoring session.');
    } finally {
      setUpdatingId(null);
    }
  };

  const quickFillStudent = (stu: DeepAnalyticsData['earlyWarningList'][number]) => {
    setStudentId(stu.studentId);
    setTopic(stu.weakestChapter || 'Core concept review');
    setNotes(`Remedial intervention for ${stu.studentName} (current avg ${stu.avgPercent}%).`);
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="eyebrow text-[var(--teal-ink)]">Teacher Space · Remedial Intervention</p>
        <h1 className="mt-1 text-2xl font-bold sm:text-3xl">1-on-1 Tutoring &amp; Study Plans</h1>
        <p className="mt-1 text-sm text-[var(--grey-text)]">
          Schedule targeted 1-on-1 remediation for struggling students and optionally generate a Monk AI study plan.
        </p>
      </div>

      {error && (
        <div role="alert" className="rounded-2xl bg-[var(--red-50)] p-4 text-sm text-[var(--red)]">
          {error}
        </div>
      )}
      {statusMsg && (
        <div role="status" className="rounded-2xl bg-[var(--teal-surface)] p-4 text-sm font-semibold text-[var(--teal-ink)] flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{statusMsg}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left Column: Schedule Form + Early Warning Quick-Fill */}
        <div className="lg:col-span-5 space-y-5">
          <form onSubmit={handleSchedule} className="classory-card p-6 space-y-4">
            <div className="flex items-center gap-2">
              <CalendarClock className="h-4.5 w-4.5 text-[var(--teal-ink)]" />
              <h2 className="text-base font-bold">Schedule tutoring session</h2>
            </div>

            <div>
              <label htmlFor="tut-student" className="block text-xs font-semibold mb-1">
                Student
              </label>
              <select
                id="tut-student"
                required
                value={studentId}
                onChange={(e) => setStudentId(e.target.value)}
                className="w-full rounded-xl border border-[var(--grey-border)] bg-[var(--surface-elevated)] px-3 py-2 text-sm"
              >
                {students.length === 0 && <option value="">No students found</option>}
                {students.map((stu) => (
                  <option key={stu.id} value={stu.id}>
                    {stu.name} ({stu.classLabel || 'Student'})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="tut-subject" className="block text-xs font-semibold mb-1">
                  Subject
                </label>
                <input
                  id="tut-subject"
                  type="text"
                  required
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="e.g. Physics"
                  className="w-full rounded-xl border border-[var(--grey-border)] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="tut-date" className="block text-xs font-semibold mb-1">
                  Date &amp; time
                </label>
                <input
                  id="tut-date"
                  type="datetime-local"
                  required
                  value={scheduledFor}
                  onChange={(e) => setScheduledFor(e.target.value)}
                  className="w-full rounded-xl border border-[var(--grey-border)] px-3 py-2 text-sm tabular-nums"
                />
              </div>
            </div>

            <div>
              <label htmlFor="tut-topic" className="block text-xs font-semibold mb-1">
                Focus topic / concept gap
              </label>
              <input
                id="tut-topic"
                type="text"
                required
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="e.g. Balancing redox equations"
                className="w-full rounded-xl border border-[var(--grey-border)] px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label htmlFor="tut-notes" className="block text-xs font-semibold mb-1">
                Teacher notes (optional)
              </label>
              <textarea
                id="tut-notes"
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Diagnostic observations or practice targets…"
                className="w-full rounded-xl border border-[var(--grey-border)] px-3 py-2 text-sm"
              />
            </div>

            <label className="flex items-start gap-2.5 rounded-xl bg-[var(--teal-surface)]/70 p-3 text-xs font-semibold text-[var(--teal-ink)] cursor-pointer">
              <input
                type="checkbox"
                checked={generateAiStudyPlan}
                disabled={!tenant?.aiEnabled}
                onChange={(e) => setGenerateAiStudyPlan(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-[var(--teal-900)]"
              />
              <span className="flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5 shrink-0" />
                <span>
                  Generate Monk AI remedial study plan
                  {!tenant?.aiEnabled ? ' (AI disabled by admin)' : ''}
                </span>
              </span>
            </label>

            <button
              type="submit"
              disabled={creating || !studentId}
              className="classory-btn w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--teal-900)] py-2.5 text-sm font-semibold text-white hover:opacity-95 disabled:opacity-50 cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              {creating ? 'Scheduling…' : 'Schedule Tutoring Session'}
            </button>
          </form>

          {/* Early-Warning Students Quick-Fill */}
          <div className="classory-card p-5 space-y-3">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-[var(--red)]" />
              <h2 className="text-sm font-bold">Early-warning students</h2>
            </div>
            {earlyWarning.length === 0 ? (
              <p className="text-xs text-[var(--grey-text)]">No early-warning students flagged right now.</p>
            ) : (
              <div className="space-y-2">
                {earlyWarning.map((stu) => (
                  <div
                    key={stu.studentId}
                    className="rounded-xl border border-[var(--grey-border)] bg-[var(--grey-50)]/60 p-3 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-[var(--ink)] truncate">
                        {stu.studentName} · {stu.classLabel}
                      </div>
                      <div className="text-[11px] text-[var(--grey-text)] tabular-nums">
                        Avg {stu.avgPercent}% · Weakest: {stu.weakestChapter}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => quickFillStudent(stu)}
                      className="rounded-lg border border-[var(--teal-500)]/40 bg-[var(--teal-surface)] px-2.5 py-1 text-[11px] font-semibold text-[var(--teal-ink)] cursor-pointer whitespace-nowrap shrink-0"
                    >
                      Quick-fill
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Scheduled & Completed Sessions */}
        <div className="lg:col-span-7 classory-card p-6 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-base font-bold flex items-center gap-2">
              <UserCheck className="h-4.5 w-4.5 text-[var(--teal-ink)]" />
              <span>Tutoring Sessions ({sessions.length})</span>
            </h2>
          </div>

          {loading ? (
            <div className="text-xs text-[var(--grey-text)]">Loading sessions…</div>
          ) : sessions.length === 0 ? (
            <div className="rounded-2xl bg-[var(--grey-50)] p-6 text-xs text-[var(--grey-text)]">
              No tutoring sessions scheduled yet. Select a student on the left to schedule a 1-on-1 check-in.
            </div>
          ) : (
            <div className="space-y-3">
              {sessions.map((sess) => {
                const isExpanded = expandedId === sess.id;
                const isEditingNotes = editingNotesId === sess.id;
                return (
                  <div
                    key={sess.id}
                    className="rounded-2xl border border-[var(--grey-border)] bg-[var(--surface-elevated)] p-4 space-y-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-[var(--teal-ink)]">
                          {sess.subject} · {sess.classLabel} · {sess.status.toUpperCase()}
                        </div>
                        <div className="mt-0.5 text-sm font-bold text-[var(--ink)]">
                          {sess.studentName} — {sess.topic}
                        </div>
                        <div className="mt-0.5 text-xs text-[var(--grey-text)] tabular-nums">
                          Scheduled: {new Date(sess.scheduledFor).toLocaleString()} · Faculty: {sess.teacherName}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        {sess.status === 'scheduled' && (
                          <>
                            <button
                              type="button"
                              disabled={updatingId === sess.id}
                              onClick={() => void handleStatusUpdate(sess.id, { status: 'completed' })}
                              className="rounded-lg bg-[var(--teal-900)] px-3 py-1.5 text-xs font-semibold text-white cursor-pointer whitespace-nowrap"
                            >
                              Mark completed
                            </button>
                            <button
                              type="button"
                              disabled={updatingId === sess.id}
                              onClick={() => void handleStatusUpdate(sess.id, { status: 'cancelled' })}
                              className="rounded-lg border border-[var(--grey-border)] px-2.5 py-1.5 text-xs font-semibold text-[var(--grey-text)] hover:text-[var(--red)] cursor-pointer whitespace-nowrap"
                            >
                              Cancel
                            </button>
                          </>
                        )}
                        {sess.status !== 'scheduled' && (
                          <button
                            type="button"
                            disabled={updatingId === sess.id}
                            onClick={() => void handleStatusUpdate(sess.id, { status: 'scheduled' })}
                            className="rounded-lg border border-[var(--grey-border)] px-3 py-1.5 text-xs font-semibold text-[var(--ink)] cursor-pointer whitespace-nowrap"
                          >
                            Reopen
                          </button>
                        )}
                      </div>
                    </div>

                    {isEditingNotes ? (
                      <div className="space-y-2">
                        <textarea
                          rows={2}
                          value={draftNotes}
                          onChange={(e) => setDraftNotes(e.target.value)}
                          className="w-full rounded-xl border border-[var(--grey-border)] px-3 py-2 text-xs"
                        />
                        <div className="flex gap-2">
                          <button
                            type="button"
                            disabled={updatingId === sess.id}
                            onClick={() => void handleStatusUpdate(sess.id, { notes: draftNotes })}
                            className="rounded-lg bg-[var(--teal-900)] px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
                          >
                            Save notes
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingNotesId(null)}
                            className="rounded-lg border border-[var(--grey-border)] px-3 py-1.5 text-xs font-semibold cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--grey-text)]">
                        <span>{sess.notes || 'No session notes yet.'}</span>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingNotesId(sess.id);
                            setDraftNotes(sess.notes || '');
                          }}
                          className="font-semibold text-[var(--teal-ink)] hover:underline cursor-pointer"
                        >
                          Edit notes
                        </button>
                      </div>
                    )}

                    {sess.aiStudyPlan && (
                      <div className="border-t border-[var(--grey-border)] pt-2.5">
                        <button
                          type="button"
                          onClick={() => setExpandedId(isExpanded ? null : sess.id)}
                          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--teal-ink)] cursor-pointer"
                        >
                          <Sparkles className="h-3.5 w-3.5" />
                          <span>Monk AI Remedial Study Plan</span>
                          {isExpanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                        </button>
                        {isExpanded && (
                          <div className="mt-2 rounded-xl bg-[var(--teal-surface)]/50 p-3.5 text-xs text-[var(--ink)] whitespace-pre-wrap leading-relaxed">
                            {sess.aiStudyPlan}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
