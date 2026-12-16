import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Clock,
  CloudCheck,
  Eye,
  Maximize2,
  Play,
  Printer,
  ShieldAlert,
  Shuffle,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { shuffleQuestionsDeterministic } from '../shared/scoring';
import type { ExamAttemptSummary, ExamDraftState, GeneratedTest, ProctorEvent } from '../shared/types';

interface ExamSubmitResponse {
  idempotentReplay?: boolean;
  attempt: ExamAttemptSummary;
  review: Array<{
    questionId: string;
    prompt: string;
    givenAnswer: string;
    correctAnswer: string;
    isCorrect: boolean;
    explanation: string;
  }>;
  attempts: ExamAttemptSummary[];
}

export const ExamRunnerPage: React.FC = () => {
  const { user, tenant, apiFetch } = useAuth();
  const [exams, setExams] = useState<GeneratedTest[]>([]);
  const [attempts, setAttempts] = useState<ExamAttemptSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Active exam runner state
  const [activeExam, setActiveExam] = useState<GeneratedTest | null>(null);
  const [activeSectionId, setActiveSectionId] = useState<string>('all');
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [tabSwitches, setTabSwitches] = useState(0);
  const [antiCheatWarning, setAntiCheatWarning] = useState('');
  const [autosaveStatus, setAutosaveStatus] = useState('');
  const [resumedMsg, setResumedMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<ExamSubmitResponse | null>(null);

  // Phase 3E Proctoring consent & capture state
  const [pendingProctorExam, setPendingProctorExam] = useState<GeneratedTest | null>(null);
  const [proctorConsentChecked, setProctorConsentChecked] = useState(false);
  const [proctoringActive, setProctoringActive] = useState(false);
  const [cameraStatusNote, setCameraStatusNote] = useState('');
  const [consentOnFile, setConsentOnFile] = useState<{
    schoolConsented: boolean;
    parentConsented: boolean;
  } | null>(null);
  const [printExam, setPrintExam] = useState<GeneratedTest | null>(null);

  const isStaff = user?.role === 'teacher' || user?.role === 'principal' || user?.role === 'correspondent';

  const tabSwitchRef = useRef(0);
  const answersRef = useRef<Record<string, string>>({});
  const idempotencyKeyRef = useRef<string>('');
  const proctorEventsRef = useRef<ProctorEvent[]>([]);
  const proctorSnapshotsRef = useRef<Array<{ capturedAt: string; dataUrl: string; flagged: boolean; note: string }>>([]);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);

  useEffect(() => {
    answersRef.current = answers;
  }, [answers]);

  const loadExams = async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ exams: GeneratedTest[]; attempts: ExamAttemptSummary[] }>('/api/exams');
      setExams(res.exams ?? []);
      setAttempts(res.attempts ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load exams.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadExams();
  }, []);

  // Countdown timer while activeExam is open
  useEffect(() => {
    if (!activeExam) return;
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [activeExam]);

  // Reliability: 30-second autosave interval while activeExam is open
  const persistDraftNow = async (examId: string) => {
    try {
      const res = await apiFetch<{ ok: boolean; updatedAt: string }>(`/api/exams/${examId}/draft`, {
        method: 'PUT',
        body: JSON.stringify({
          answers: answersRef.current,
          tabSwitches: tabSwitchRef.current,
        }),
      });
      const timeText = new Date(res.updatedAt).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
      setAutosaveStatus(`Autosaved ${timeText}`);
    } catch {
      setAutosaveStatus('Autosave queued (offline)');
    }
  };

  useEffect(() => {
    if (!activeExam) return;
    const interval = window.setInterval(() => {
      void persistDraftNow(activeExam.id);
    }, 30_000);
    return () => window.clearInterval(interval);
  }, [activeExam]);

  // Anti-cheating visibilitychange / blur monitor while activeExam is running
  useEffect(() => {
    if (!activeExam || !activeExam.settings?.antiCheatEnabled) return;
    const limit = activeExam.settings.tabSwitchLimit || 3;

    const recordSwitch = (kind: 'tab_switch' | 'window_blur') => {
      tabSwitchRef.current += 1;
      const count = tabSwitchRef.current;
      setTabSwitches(count);
      setAntiCheatWarning(
        `Tab switch detected (${count} of ${limit} allowed). This exam session logs window switches for your teacher.`
      );
      if (proctoringActive) {
        proctorEventsRef.current.push({
          timestamp: new Date().toISOString(),
          type: kind,
          detail:
            kind === 'tab_switch'
              ? 'Browser tab lost visibility during active exam'
              : 'Window focus shifted away from exam runner',
          flagged: true,
        });
        captureWebcamFrame(true, `Snapshot captured near ${kind.replace('_', ' ')}`);
      }
    };

    const handleVisibility = () => {
      if (document.hidden) recordSwitch('tab_switch');
    };
    const handleBlur = () => {
      recordSwitch('window_blur');
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('blur', handleBlur);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('blur', handleBlur);
    };
  }, [activeExam, proctoringActive]);

  const stopWebcamStream = () => {
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
  };

  const captureWebcamFrame = (flagged: boolean, note: string) => {
    if (proctorSnapshotsRef.current.length >= 6) return;
    const vid = videoRef.current;
    let dataUrl = '';
    if (vid && vid.videoWidth > 0 && vid.videoHeight > 0) {
      const canvas = document.createElement('canvas');
      canvas.width = 240;
      canvas.height = 180;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(vid, 0, 0, canvas.width, canvas.height);
        dataUrl = canvas.toDataURL('image/jpeg', 0.55);
      }
    }
    proctorSnapshotsRef.current.push({
      capturedAt: new Date().toISOString(),
      dataUrl,
      flagged,
      note,
    });
  };

  // Periodic webcam snapshot interval when proctoringActive
  useEffect(() => {
    if (!activeExam || !proctoringActive) {
      return () => {};
    }
    const timer = window.setInterval(() => {
      captureWebcamFrame(false, 'Periodic proctoring frame (consent recorded)');
      proctorEventsRef.current.push({
        timestamp: new Date().toISOString(),
        type: 'webcam_snapshot',
        detail: 'Periodic workspace snapshot recorded under student consent',
        flagged: false,
      });
    }, 20000);
    return () => {
      window.clearInterval(timer);
    };
  }, [activeExam, proctoringActive]);

  useEffect(() => {
    return () => stopWebcamStream();
  }, []);

  const orderedQuestions = useMemo(() => {
    if (!activeExam) return [];
    const settings = activeExam.settings;
    let pool = activeExam.questions;

    if (activeSectionId !== 'all' && settings?.sections.length) {
      const sec = settings.sections.find((s) => s.id === activeSectionId);
      if (sec) {
        const secSet = new Set(sec.questionIds);
        pool = pool.filter((q) => secSet.has(q.id));
      }
    }

    if (settings?.shuffleQuestions && user) {
      return shuffleQuestionsDeterministic(pool, `${user.id}:${activeExam.id}`);
    }
    return pool;
  }, [activeExam, activeSectionId, user]);

  const launchExamSession = async (exam: GeneratedTest, withProctoring: boolean) => {
    setError('');
    setResult(null);
    setAnswers({});
    answersRef.current = {};
    setTabSwitches(0);
    tabSwitchRef.current = 0;
    setAntiCheatWarning('');
    setAutosaveStatus('Autosave ready (every 30s)');
    setResumedMsg('');
    setActiveSectionId('all');
    setSecondsLeft((exam.settings?.durationMinutes ?? exam.durationMinutes) * 60);
    proctorEventsRef.current = [];
    proctorSnapshotsRef.current = [];
    setCameraStatusNote('');
    idempotencyKeyRef.current =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? `idem_${crypto.randomUUID()}`
        : `idem_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

    // Restore saved draft if student disconnected earlier
    try {
      const draftRes = await apiFetch<{ draft: ExamDraftState | null }>(`/api/exams/${exam.id}/draft`);
      if (draftRes.draft && !draftRes.draft.submittedAttemptId) {
        setAnswers(draftRes.draft.answers ?? {});
        answersRef.current = draftRes.draft.answers ?? {};
        const restoredSwitches = draftRes.draft.tabSwitches ?? 0;
        setTabSwitches(restoredSwitches);
        tabSwitchRef.current = restoredSwitches;
        setResumedMsg(`Resumed saved draft from ${new Date(draftRes.draft.updatedAt).toLocaleTimeString()}`);
      }
    } catch {
      // Ignore draft lookup error and start fresh
    }

    if (withProctoring) {
      setProctoringActive(true);
      proctorEventsRef.current.push({
        timestamp: new Date().toISOString(),
        type: 'consent_granted',
        detail: 'Student gave explicit consent for webcam & focus proctoring (no face recognition).',
        flagged: false,
      });
      if (navigator.mediaDevices && typeof navigator.mediaDevices.getUserMedia === 'function') {
        try {
          const stream = await navigator.mediaDevices.getUserMedia({ video: { width: 320, height: 240 } });
          mediaStreamRef.current = stream;
          window.setTimeout(() => {
            if (videoRef.current) {
              videoRef.current.srcObject = stream;
              captureWebcamFrame(false, 'Session start check-in frame');
            }
          }, 300);
        } catch {
          setCameraStatusNote('Camera device unavailable/denied; focus & consent events continue logging cleanly.');
        }
      } else {
        setCameraStatusNote('Camera API not present in browser; focus & consent events continue logging cleanly.');
      }
    } else {
      setProctoringActive(false);
    }

    setPendingProctorExam(null);
    setActiveExam(exam);

    if (exam.settings?.antiCheatEnabled && typeof document.documentElement.requestFullscreen === 'function') {
      document.documentElement.requestFullscreen().catch(() => {});
    }
  };

  const startExam = (exam: GeneratedTest) => {
    if (tenant?.proctoringEnabled) {
      setProctorConsentChecked(false);
      setPendingProctorExam(exam);
      apiFetch<{ schoolConsented: boolean; parentConsented: boolean }>('/api/privacy/consents')
        .then((res) => {
          setConsentOnFile({
            schoolConsented: Boolean(res.schoolConsented),
            parentConsented: Boolean(res.parentConsented),
          });
        })
        .catch(() => setConsentOnFile(null));
      return;
    }
    void launchExamSession(exam, false);
  };

  const handleSubmitExam = async () => {
    if (!activeExam || submitting) return;
    setSubmitting(true);
    setError('');
    try {
      const res = await apiFetch<ExamSubmitResponse>(`/api/exams/${activeExam.id}/submit`, {
        method: 'POST',
        body: JSON.stringify({
          answers,
          tabSwitches: tabSwitchRef.current,
          idempotencyKey: idempotencyKeyRef.current,
        }),
      });
      if (proctoringActive) {
        await apiFetch('/api/proctoring/attempt', {
          method: 'POST',
          body: JSON.stringify({
            examId: activeExam.id,
            examTitle: activeExam.title,
            consentGiven: true,
            events: proctorEventsRef.current,
            snapshots: proctorSnapshotsRef.current,
          }),
        }).catch(() => {});
      }
      stopWebcamStream();
      setProctoringActive(false);
      setResult(res);
      setAttempts(res.attempts ?? []);
      setActiveExam(null);
      if (document.fullscreenElement && typeof document.exitFullscreen === 'function') {
        document.exitFullscreen().catch(() => {});
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not submit exam.');
    } finally {
      setSubmitting(false);
    }
  };

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  // Focus Exam Runner View
  if (activeExam) {
    const settings = activeExam.settings;
    const sections = settings?.sections ?? [];
    return (
      <div className="space-y-6">
        <div className="rounded-2xl bg-[var(--bg-dark)] border border-[var(--grey-border)] p-5 text-white flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-[var(--coral)]">
              Live Exam Session · {activeExam.classLabel}
            </div>
            <h1 className="mt-1 text-xl font-bold">{activeExam.title}</h1>
            <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-white/75">
              {settings?.negativeMarkFraction ? (
                <span>Negative marking: -{Math.round(settings.negativeMarkFraction * 100)}% per wrong answer</span>
              ) : (
                <span>No negative marking</span>
              )}
              {settings?.shuffleQuestions && (
                <span className="inline-flex items-center gap-1">
                  <Shuffle className="h-3 w-3" /> Shuffled order
                </span>
              )}
              {settings?.antiCheatEnabled && (
                <span className="inline-flex items-center gap-1">
                  <Maximize2 className="h-3 w-3" /> Fullscreen &amp; tab lock active
                </span>
              )}
              {autosaveStatus && (
                <span className="inline-flex items-center gap-1 text-[var(--teal-500)] font-semibold">
                  <CloudCheck className="h-3.5 w-3.5" /> {autosaveStatus}
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-3">
            {proctoringActive && (
              <div className="flex items-center gap-2 rounded-xl bg-[var(--red)]/20 border border-[var(--coral)]/40 px-3 py-2">
                <span className="h-2.5 w-2.5 rounded-full bg-[var(--coral)]" aria-hidden="true" />
                <div className="text-left">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--coral)] flex items-center gap-1">
                    <Camera className="h-3 w-3" /> Proctoring active
                  </div>
                  <div className="text-[10px] text-white/80">Consent recorded</div>
                </div>
                <video
                  ref={videoRef}
                  autoPlay
                  muted
                  playsInline
                  className="h-9 w-12 rounded-lg object-cover bg-black/40"
                />
              </div>
            )}
            <div className="rounded-xl bg-white/10 px-4 py-2 text-center">
              <div className="text-[10px] uppercase tracking-wider text-white/70">Time left</div>
              <div className="flex items-center gap-1.5 text-lg font-bold tabular-nums text-[var(--coral)]">
                <Clock className="h-4 w-4" />
                {formatTimer(secondsLeft)}
              </div>
            </div>
            <div className="rounded-xl bg-white/10 px-3.5 py-2 text-center">
              <div className="text-[10px] uppercase tracking-wider text-white/70">Tab switches</div>
              <div className={`text-lg font-bold tabular-nums ${tabSwitches > 0 ? 'text-[var(--coral)]' : 'text-white'}`}>
                {tabSwitches} / {settings?.tabSwitchLimit ?? 3}
              </div>
            </div>
          </div>
        </div>

        {resumedMsg && (
          <div role="status" className="rounded-2xl bg-[var(--teal-surface)] border border-[var(--teal-500)]/30 p-3.5 text-xs font-semibold text-[var(--teal-ink)]">
            {resumedMsg}
          </div>
        )}

        {proctoringActive && cameraStatusNote && (
          <div className="rounded-2xl bg-[var(--surface-card)] border border-[var(--grey-border)] p-3 text-xs text-[var(--grey-text)] flex items-center gap-2">
            <Eye className="h-4 w-4 text-[var(--teal-ink)] shrink-0" />
            <span>{cameraStatusNote}</span>
          </div>
        )}

        {antiCheatWarning && (
          <div role="alert" className="rounded-2xl bg-[var(--red-50)] border border-[var(--red)]/30 p-4 text-sm font-semibold text-[var(--red)] flex items-center gap-2.5">
            <ShieldAlert className="h-5 w-5 shrink-0" />
            <span>{antiCheatWarning}</span>
          </div>
        )}

        {error && (
          <div role="alert" className="rounded-2xl bg-[var(--red-50)] p-4 text-sm text-[var(--red)]">
            {error}
          </div>
        )}

        {/* Section Tabs */}
        {sections.length > 0 && (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setActiveSectionId('all')}
              className={`rounded-xl px-4 py-2 text-xs font-semibold cursor-pointer ${
                activeSectionId === 'all'
                  ? 'bg-[var(--teal-900)] text-white'
                  : 'bg-[var(--surface-card)] border border-[var(--grey-border)] text-[var(--grey-text)]'
              }`}
            >
              All sections ({activeExam.questions.length})
            </button>
            {sections.map((sec) => (
              <button
                key={sec.id}
                type="button"
                onClick={() => setActiveSectionId(sec.id)}
                className={`rounded-xl px-4 py-2 text-xs font-semibold cursor-pointer ${
                  activeSectionId === sec.id
                    ? 'bg-[var(--teal-900)] text-white'
                    : 'bg-[var(--surface-card)] border border-[var(--grey-border)] text-[var(--grey-text)]'
                }`}
              >
                {sec.title} · +{sec.marksPerQuestion}m
              </button>
            ))}
          </div>
        )}

        {/* Questions */}
        <div className="space-y-4">
          {orderedQuestions.map((q, idx) => (
            <fieldset key={q.id} className="classory-card p-5 space-y-3">
              <div className="flex items-center justify-between text-xs text-[var(--grey-text)]">
                <span className="font-semibold text-[var(--teal-ink)]">
                  Question {idx + 1} · {q.subject} · {q.chapter}
                </span>
                <span className="uppercase">{q.type.replace('_', ' ')}</span>
              </div>
              <legend className="text-base font-semibold text-[var(--ink)]">{q.prompt}</legend>

              {q.options.length > 0 ? (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {q.options.map((opt, oi) => {
                    const selected = answers[q.id] === opt;
                    return (
                      <button
                        key={oi}
                        type="button"
                        onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: opt }))}
                        className={`min-h-[44px] rounded-xl border px-4 py-2.5 text-left text-sm cursor-pointer transition-colors ${
                          selected
                            ? 'border-[var(--teal-ink)] bg-[var(--teal-surface)] font-semibold text-[var(--teal-ink)]'
                            : 'border-[var(--grey-border)] bg-[var(--surface-elevated)] text-[var(--ink)] hover:bg-[var(--grey-50)]'
                        }`}
                      >
                        {opt}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <textarea
                  rows={3}
                  value={answers[q.id] ?? ''}
                  onChange={(e) => setAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))}
                  placeholder="Type your answer…"
                  className="w-full rounded-xl border border-[var(--grey-border)] px-3.5 py-2 text-sm"
                />
              )}
            </fieldset>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                void persistDraftNow(activeExam.id);
              }}
              className="rounded-xl border border-[var(--grey-border)] bg-[var(--surface-card)] px-4 py-2.5 text-xs font-semibold text-[var(--teal-ink)] cursor-pointer"
            >
              Save draft now
            </button>
            <button
              type="button"
              onClick={async () => {
                await persistDraftNow(activeExam.id);
                stopWebcamStream();
                setProctoringActive(false);
                setActiveExam(null);
                if (document.fullscreenElement && typeof document.exitFullscreen === 'function') {
                  document.exitFullscreen().catch(() => {});
                }
              }}
              className="rounded-xl border border-[var(--grey-border)] bg-[var(--surface-card)] px-4 py-2.5 text-xs font-semibold text-[var(--grey-text)] cursor-pointer"
            >
              Save &amp; exit exam
            </button>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={handleSubmitExam}
            className="rounded-xl bg-[var(--teal-900)] px-6 py-3 text-sm font-semibold text-white hover:opacity-95 disabled:opacity-50 cursor-pointer"
          >
            {submitting ? 'Scoring exam…' : 'Submit exam'}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow text-[var(--teal-ink)]">Assessments &amp; Practice</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">Exams</h1>
          <p className="mt-1 text-sm text-[var(--grey-text)]">
            Generate self-study Tests or Daily Quizzes with Monk AI, or attempt scheduled exams assigned by your teachers.
          </p>
        </div>
        <Link
          to="/app/classrooms"
          className="text-xs font-semibold text-[var(--teal-ink)] hover:underline whitespace-nowrap shrink-0"
        >
          Daily quizzes in Classrooms →
        </Link>
      </div>

      {/* Student Quick Actions matching Exams wireframe: 1. AI Test Generator & 2. Build Exam -> Test / Daily Quiz */}
      {!isStaff && (
        <section aria-labelledby="student-exam-tools-heading" className="no-print grid grid-cols-1 gap-4 sm:grid-cols-2">
          <h2 id="student-exam-tools-heading" className="sr-only">
            Exam and Quiz Generators
          </h2>
          <div className="classory-card classory-card-interactive p-5 space-y-3">
            <div>
              <div className="text-xs font-bold text-[var(--teal-ink)]">1. AI Test Generator</div>
              <div className="mt-1 text-base font-bold text-[var(--ink)]">Generate from notes &amp; Drive</div>
              <p className="mt-1 text-xs text-[var(--grey-text)]">
                Choose full practice Test or a quick Daily Quiz powered by Monk AI.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link
                to="/app/monk-ai?mode=assignment_work&topic=Practice%20Test"
                className="classory-btn rounded-xl bg-[var(--teal-900)] px-3.5 py-2 text-xs font-semibold text-white"
              >
                Test
              </Link>
              <Link
                to="/app/monk-ai?mode=daily_quiz"
                className="classory-btn rounded-xl border border-[var(--teal-500)] bg-[var(--teal-surface)] px-3.5 py-2 text-xs font-semibold text-[var(--teal-ink)]"
              >
                Daily Quiz
              </Link>
            </div>
          </div>

          <div className="classory-card classory-card-interactive p-5 space-y-3">
            <div>
              <div className="text-xs font-bold text-[var(--teal-ink)]">2. Build Exam</div>
              <div className="mt-1 text-base font-bold text-[var(--ink)]">Self-study paper or Daily Quiz</div>
              <p className="mt-1 text-xs text-[var(--grey-text)]">
                Practise curated Question Bank sets or run today’s streak quiz.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link
                to="/app/space/question-bank"
                className="classory-btn rounded-xl bg-[var(--teal-900)] px-3.5 py-2 text-xs font-semibold text-white"
              >
                Test
              </Link>
              <Link
                to="/app?practice=1"
                className="classory-btn rounded-xl border border-[var(--teal-500)] bg-[var(--teal-surface)] px-3.5 py-2 text-xs font-semibold text-[var(--teal-ink)]"
              >
                Daily Quiz
              </Link>
            </div>
          </div>
        </section>
      )}

      {/* Phase 3E Explicit Student Proctoring Consent Gate */}
      {pendingProctorExam && (
        <div className="classory-card p-6 border-[var(--teal-ink)] space-y-4">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--teal-surface)] text-[var(--teal-ink)]">
              <Camera className="h-5 w-5" />
            </div>
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--teal-ink)]">
                Proctored Exam Consent Required
              </span>
              <h2 className="mt-0.5 text-lg font-bold">{pendingProctorExam.title}</h2>
              <p className="mt-1 text-xs leading-relaxed text-[var(--grey-text)]">
                Your school has turned on the optional proctoring add-on for this exam. With your consent:
              </p>
              <ul className="mt-2 list-disc pl-5 text-xs text-[var(--grey-text)] space-y-1">
                <li>A visible recording indicator remains on screen throughout the test.</li>
                <li>Periodic snapshots and tab/focus switches are logged for your teacher only.</li>
                <li>
                  No biometric face recognition is ever run; snapshots auto-expire after{' '}
                  <strong>{tenant?.proctoringRetentionDays ?? 30} days</strong>.
                </li>
              </ul>
              {consentOnFile && (
                <div className="mt-2 text-[11px] font-medium text-[var(--teal-ink)]">
                  Consent registry: School policy {consentOnFile.schoolConsented ? 'recorded' : 'pending'} · Guardian consent{' '}
                  {consentOnFile.parentConsented ? 'on file' : 'not yet recorded'}
                </div>
              )}
            </div>
          </div>

          <label className="flex items-start gap-2.5 rounded-xl bg-[var(--grey-50)] p-3.5 text-xs font-semibold cursor-pointer">
            <input
              type="checkbox"
              checked={proctorConsentChecked}
              onChange={(e) => setProctorConsentChecked(e.target.checked)}
              className="mt-0.5 h-4 w-4 accent-[var(--teal-900)]"
            />
            <span>I give explicit consent to periodic snapshots and focus monitoring for this exam attempt.</span>
          </label>

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              disabled={!proctorConsentChecked}
              onClick={() => void launchExamSession(pendingProctorExam, true)}
              className="rounded-xl bg-[var(--teal-900)] px-5 py-2.5 text-xs font-semibold text-white disabled:opacity-40 cursor-pointer"
            >
              Accept &amp; begin proctored exam
            </button>
            <button
              type="button"
              onClick={() => setPendingProctorExam(null)}
              className="rounded-xl border border-[var(--grey-border)] bg-[var(--surface-card)] px-4 py-2.5 text-xs font-semibold text-[var(--grey-text)] cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {error && (
        <div role="alert" className="rounded-2xl bg-[var(--red-50)] p-4 text-sm text-[var(--red)]">
          {error}
        </div>
      )}

      {/* Just-submitted exam result card */}
      {result && (
        <div className="classory-card p-6 space-y-5 border-[var(--teal-500)]">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="text-xs font-semibold text-[var(--teal-ink)]">
                Exam scored {result.idempotentReplay ? '(Recovered submission)' : ''}
              </div>
              <h2 className="mt-1 text-xl font-bold">
                {result.attempt.testTitle} · {result.attempt.score} / {result.attempt.maxScore} ({result.attempt.percentage}%)
              </h2>
              <p className="mt-1 text-xs text-[var(--grey-text)]">
                {result.attempt.correctCount} correct · {result.attempt.wrongCount} wrong · Tab switches logged:{' '}
                {result.attempt.tabSwitches}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {(Array.isArray(result.attempt?.sectionScores) ? result.attempt.sectionScores : []).map((sec) => (
              <div key={sec.sectionTitle} className="rounded-xl bg-[var(--grey-50)] p-3.5 text-xs">
                <div className="font-semibold">{sec.sectionTitle}</div>
                <div className="mt-1 text-base font-bold text-[var(--teal-ink)] tabular-nums">
                  {sec.earned} / {sec.total} marks
                </div>
              </div>
            ))}
          </div>

          <div className="space-y-2.5">
            {(Array.isArray(result.review) ? result.review : []).map((item, idx) => (
              <div
                key={item.questionId}
                className={`rounded-xl border p-3.5 text-xs ${
                  item.isCorrect
                    ? 'border-[var(--teal-500)]/30 bg-[var(--teal-surface)]'
                    : 'border-[var(--red)]/25 bg-[var(--red-50)]/60'
                }`}
              >
                <div className="flex items-start gap-2">
                  {item.isCorrect ? (
                    <CheckCircle2 className="h-4 w-4 text-[var(--teal-ink)] shrink-0 mt-0.5" />
                  ) : (
                    <XCircle className="h-4 w-4 text-[var(--red)] shrink-0 mt-0.5" />
                  )}
                  <div>
                    <div className="font-semibold text-[var(--ink)]">
                      {idx + 1}. {item.prompt}
                    </div>
                    <div className="mt-1 text-[var(--grey-text)]">
                      Your answer: <strong>{item.givenAnswer || 'Skipped'}</strong> · Correct:{' '}
                      <strong className="text-[var(--teal-ink)]">{item.correctAnswer}</strong>
                    </div>
                    {item.explanation && <div className="mt-1 text-[var(--grey-text)]">{item.explanation}</div>}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Available Exams Grid */}
      <div className="no-print grid grid-cols-1 gap-4 md:grid-cols-2">
        {exams.map((exam) => {
          const settings = exam.settings;
          const totalMarks =
            settings?.sections.reduce((acc, s) => acc + s.questionIds.length * s.marksPerQuestion, 0) ||
            exam.questions.length * 4;
          return (
            <div key={exam.id} className="classory-card p-6 flex flex-col justify-between gap-4">
              <div>
                <div className="text-xs font-semibold text-[var(--teal-ink)]">
                  {exam.classLabel} · {exam.subject}
                </div>
                <h2 className="mt-1 text-lg font-bold">{exam.title}</h2>
                <p className="mt-1 text-xs text-[var(--grey-text)]">{exam.chapter}</p>

                <div className="mt-4 border-t border-[var(--grey-border)] pt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-[var(--grey-text)] tabular-nums">
                  <span>
                    Duration <strong className="text-[var(--ink)]">{exam.durationMinutes} min</strong>
                  </span>
                  <span>·</span>
                  <span>
                    Max marks <strong className="text-[var(--ink)]">{totalMarks}</strong>
                  </span>
                  <span>·</span>
                  <span>
                    Negative{' '}
                    <strong className="text-[var(--ink)]">
                      {settings?.negativeMarkFraction ? `-${Math.round(settings.negativeMarkFraction * 100)}%` : 'None'}
                    </strong>
                  </span>
                  <span>·</span>
                  <span>
                    Integrity{' '}
                    <strong className="text-[var(--ink)]">
                      {settings?.antiCheatEnabled ? 'Tab lock ON' : 'Standard'}
                    </strong>
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => startExam(exam)}
                  className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--teal-900)] py-2.5 text-sm font-semibold text-white hover:opacity-95 cursor-pointer whitespace-nowrap"
                >
                  <Play className="h-4 w-4" />
                  Start Exam
                </button>
                {isStaff && (
                  <button
                    type="button"
                    onClick={() => {
                      setPrintExam(exam);
                      setTimeout(() => window.print(), 150);
                    }}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--grey-border)] bg-[var(--surface-elevated)] px-3.5 py-2.5 text-xs font-semibold text-[var(--ink)] hover:bg-[var(--grey-50)] cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Printer className="h-4 w-4 text-[var(--teal-ink)]" />
                    Export PDF
                  </button>
                )}
              </div>
            </div>
          );
        })}

        {!loading && exams.length === 0 && (
          <div className="classory-card p-8 text-sm text-[var(--grey-text)]">No exams published yet for your school.</div>
        )}
      </div>

      {/* Past Exam Attempts */}
      <div className="no-print classory-card p-6 space-y-4">
        <h2 className="text-base font-bold">Your past exam submissions ({attempts.length})</h2>
        {attempts.length === 0 ? (
          <p className="text-xs text-[var(--grey-text)]">Complete an exam above to see your section breakdown here.</p>
        ) : (
          <div className="space-y-2.5">
            {attempts.map((att) => (
              <div
                key={att.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[var(--grey-50)] px-4 py-3 text-xs"
              >
                <div>
                  <div className="font-bold text-[var(--ink)]">{att.testTitle}</div>
                  <div className="text-[var(--grey-text)]">
                    {att.correctCount} correct · {att.wrongCount} wrong · Submitted{' '}
                    {new Date(att.submittedAt).toLocaleString()}
                  </div>
                </div>
                <div className="flex items-center gap-4 tabular-nums">
                  {att.tabSwitches > 0 && (
                    <span className="inline-flex items-center gap-1 font-semibold text-[var(--red)]">
                      <AlertTriangle className="h-3.5 w-3.5" />
                      {att.tabSwitches} tab switches
                    </span>
                  )}
                  <span className="text-sm font-bold text-[var(--teal-ink)]">
                    {att.score}/{att.maxScore} ({att.percentage}%)
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Printable PDF Exam Paper */}
      {printExam && (
        <div className="print-only-sheet hidden print:block p-8 bg-white text-black">
          <div className="border-b-2 border-black pb-4 flex items-center justify-between">
            <div>
              <h1 className="text-xl font-bold">{tenant?.name}</h1>
              <p className="text-sm font-medium">
                {printExam.title} · {printExam.classLabel}
              </p>
            </div>
            <div className="text-right text-xs">
              <div>Subject: {printExam.subject}</div>
              <div>Duration: {printExam.durationMinutes} mins</div>
            </div>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-4 border border-gray-400 p-3 text-xs">
            <div>Student Name: ________________________________</div>
            <div>Roll No / Section: ____________________________</div>
          </div>
          <ol className="mt-5 space-y-5 text-sm">
            {printExam.questions.map((q, idx) => (
              <li key={q.id}>
                <div className="font-semibold">
                  {idx + 1}. {q.prompt}
                </div>
                {q.options.length > 0 ? (
                  <div className="mt-2 grid grid-cols-2 gap-2 pl-4 text-xs">
                    {q.options.map((o, oi) => (
                      <div key={oi}>
                        ({String.fromCharCode(65 + oi)}) {o}
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="mt-3 space-y-3 pl-4">
                    <div className="border-b border-gray-300 h-4" />
                    <div className="border-b border-gray-300 h-4" />
                  </div>
                )}
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
};
