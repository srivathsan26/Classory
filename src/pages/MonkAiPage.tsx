import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  ArrowUp,
  BookOpen,
  Check,
  CheckCircle2,
  FileText,
  HardDrive,
  Plus,
  Save,
  Send,
  Sparkles,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { classifyDriveFileForAi } from '../shared/workspaceRoles';
import type {
  DriveFileItem,
  MonkAiMode,
  MonkMessage,
  MonkQuestionPaperDraft,
} from '../shared/types';

interface LessonMeta {
  id: string;
  title: string;
  subject: string;
  chapter: string;
  classLabel?: string;
}

interface DailyQuizQuestion {
  id?: string;
  prompt: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

interface MonkAskResponse {
  userMessage: MonkMessage;
  monkMessage: MonkMessage;
  quizQuestions?: DailyQuizQuestion[];
  paperDraft?: MonkQuestionPaperDraft;
}

const TEACHER_MODES: Array<{ id: MonkAiMode; label: string; hint: string }> = [
  { id: 'question_paper', label: 'Question Paper', hint: 'Build the question paper — structured printable draft' },
  { id: 'quiz', label: 'Quiz & Test', hint: 'Short formative quiz draft' },
  { id: 'teaching_material', label: 'Teaching Material', hint: 'Lesson outline & explanations' },
  { id: 'chat', label: 'AI Chat', hint: 'Direct Monk AI assistant' },
];

const STUDENT_MODES: Array<{ id: MonkAiMode; label: string; hint: string }> = [
  { id: 'assignment_work', label: '1. Assignment Work', hint: 'Guided help without giving away final copy-paste shortcuts' },
  { id: 'daily_quiz', label: '2. Daily Quiz', hint: 'Interactive MCQ practice generated from your lessons & Drive notes' },
  { id: 'chat', label: '3. AI chat interface', hint: 'Ask, the unclear — step-by-step guidance' },
];

export const MonkAiPage: React.FC = () => {
  const { user, tenant, apiFetch } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const isStaff = user?.role === 'teacher' || user?.role === 'principal' || user?.role === 'correspondent';
  const modes = isStaff ? TEACHER_MODES : STUDENT_MODES;

  const [activeMode, setActiveMode] = useState<MonkAiMode>(isStaff ? 'question_paper' : 'chat');
  const [messages, setMessages] = useState<MonkMessage[]>([]);
  const [lessons, setLessons] = useState<LessonMeta[]>([]);
  const [driveFiles, setDriveFiles] = useState<DriveFileItem[]>([]);

  const [input, setInput] = useState('');
  const [subject, setSubject] = useState('Science');
  const [chapter, setChapter] = useState('Core Concepts');
  const [classLabel, setClassLabel] = useState(user?.classLabel || 'Grade 10');
  const [questionCount, setQuestionCount] = useState(5);
  const [durationMinutes, setDurationMinutes] = useState(45);

  const [selectedLesson, setSelectedLesson] = useState<LessonMeta | null>(null);
  const [selectedDriveIds, setSelectedDriveIds] = useState<string[]>([]);
  const [contextMenuOpen, setContextMenuOpen] = useState(false);

  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Teacher structured Paper Draft state
  const [paperDraft, setPaperDraft] = useState<MonkQuestionPaperDraft | null>(null);
  const [savingBank, setSavingBank] = useState(false);
  const [publishingExam, setPublishingExam] = useState(false);

  // Student interactive Daily Quiz state
  const [quizQuestions, setQuizQuestions] = useState<DailyQuizQuestion[]>([]);
  const [quizAnswers, setQuizAnswers] = useState<Record<number, number>>({});
  const [quizChecked, setQuizChecked] = useState(false);

  const bottomRef = useRef<HTMLDivElement | null>(null);

  const loadHistory = async () => {
    setLoading(true);
    try {
      const data = await apiFetch<{
        messages: MonkMessage[];
        lessons: LessonMeta[];
        driveFiles: DriveFileItem[];
      }>('/api/monk/history');
      setMessages(data.messages ?? []);
      setLessons(data.lessons ?? []);
      setDriveFiles(data.driveFiles ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load Monk AI.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadHistory();
  }, []);

  useEffect(() => {
    const modeParam = searchParams.get('mode') as MonkAiMode | null;
    const driveParam = searchParams.get('driveFileId');
    const topicParam = searchParams.get('topic');

    if (!modeParam && !driveParam && !topicParam) return;

    if (modeParam && modes.some((m) => m.id === modeParam)) {
      setActiveMode(modeParam);
    }
    if (driveParam && driveFiles.some((f) => f.id === driveParam)) {
      setSelectedDriveIds((prev) => (prev.includes(driveParam) ? prev : [...prev, driveParam]));
    }
    if (topicParam) {
      setInput((prev) => (prev.trim() ? prev : `Explain ${topicParam} step by step`));
      const match = lessons.find(
        (l) =>
          topicParam.toLowerCase().includes(l.subject.toLowerCase()) ||
          topicParam.toLowerCase().includes(l.chapter.toLowerCase())
      );
      if (match) setSelectedLesson(match);
    }

    const next = new URLSearchParams(searchParams);
    next.delete('mode');
    next.delete('driveFileId');
    next.delete('topic');
    setSearchParams(next, { replace: true });
  }, [searchParams, lessons, driveFiles, modes, setSearchParams]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const selectedDriveObjects = useMemo(
    () => driveFiles.filter((f) => selectedDriveIds.includes(f.id)),
    [driveFiles, selectedDriveIds]
  );

  const toggleDriveFile = (file: DriveFileItem) => {
    const kind = classifyDriveFileForAi(file.mimeType, file.fileName);
    if (kind === 'unsupported') return;
    setSelectedDriveIds((prev) =>
      prev.includes(file.id) ? prev.filter((id) => id !== file.id) : [...prev, file.id]
    );
  };

  const sendPrompt = async (promptText: string) => {
    const trimmed = promptText.trim();
    if (!trimmed || sending) return;
    setError('');
    setNotice('');
    setSending(true);
    setContextMenuOpen(false);

    const effectivePrompt = selectedLesson
      ? `[${selectedLesson.subject} · ${selectedLesson.chapter}] ${trimmed}`.slice(0, 1950)
      : trimmed.slice(0, 1950);

    try {
      const res = await apiFetch<MonkAskResponse>('/api/monk/ask', {
        method: 'POST',
        body: JSON.stringify({
          mode: activeMode,
          prompt: effectivePrompt,
          subject: selectedLesson?.subject || subject,
          chapter: selectedLesson?.chapter || chapter,
          classLabel: selectedLesson?.classLabel || classLabel,
          questionCount,
          durationMinutes,
          driveFileIds: selectedDriveIds,
        }),
      });
      setMessages((prev) => [...prev, res.userMessage, res.monkMessage]);
      if (res.paperDraft) {
        setPaperDraft(res.paperDraft);
      }
      if (Array.isArray(res.quizQuestions) && res.quizQuestions.length > 0) {
        setQuizQuestions(res.quizQuestions);
        setQuizAnswers({});
        setQuizChecked(false);
      }
      setInput('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Monk AI could not respond.');
    } finally {
      setSending(false);
    }
  };

  const handleClear = async () => {
    await apiFetch('/api/monk/history', { method: 'DELETE' });
    setMessages([]);
  };

  const handleSavePaperToBank = async () => {
    if (!paperDraft || savingBank) return;
    setSavingBank(true);
    setError('');
    setNotice('');
    try {
      const flat = paperDraft.sections.flatMap((s) => s.questions);
      for (const q of flat) {
        await apiFetch('/api/teacher/questions', {
          method: 'POST',
          body: JSON.stringify({
            subject: paperDraft.subject || subject,
            chapter: paperDraft.title || chapter,
            difficulty: q.difficulty || 'medium',
            yearTag: '2026 Monk AI',
            type: q.type || 'mcq',
            prompt: q.prompt,
            options: q.options || [],
            correctAnswer: q.correctAnswer || 'Answer key pending',
            explanation: q.explanation || '',
          }),
        });
      }
      setNotice(`Saved ${flat.length} questions from "${paperDraft.title}" to the School Question Bank.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save questions to bank.');
    } finally {
      setSavingBank(false);
    }
  };

  const handlePublishPaperToExams = async () => {
    if (!paperDraft || publishingExam) return;
    setPublishingExam(true);
    setError('');
    setNotice('');
    try {
      const drafts = paperDraft.sections.flatMap((sec) =>
        sec.questions.map((q) => ({
          type: q.type,
          prompt: q.prompt,
          options: q.options,
          correctAnswer: q.correctAnswer,
          explanation: q.explanation,
          difficulty: q.difficulty,
        }))
      );
      await apiFetch('/api/teacher/tests', {
        method: 'POST',
        body: JSON.stringify({
          title: paperDraft.title || 'Monk AI Assessment',
          classLabel: paperDraft.classLabel || classLabel,
          subject: paperDraft.subject || subject,
          chapter: chapter || 'Assessment',
          durationMinutes: paperDraft.durationMinutes || durationMinutes,
          drafts,
          settings: {
            durationMinutes: paperDraft.durationMinutes || durationMinutes,
            startAt: '',
            endAt: '',
            shuffleQuestions: true,
            negativeMarkFraction: 0,
            antiCheatEnabled: true,
            tabSwitchLimit: 3,
            instructions: paperDraft.instructions || '',
          },
        }),
      });
      setNotice(`Published "${paperDraft.title}" to Exams and synced questions to Question Bank.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to publish paper to Exams.');
    } finally {
      setPublishingExam(false);
    }
  };

  const starterPrompts = isStaff
    ? [
        'Draft a 5-question balanced unit paper with 3 MCQs and 2 descriptive questions',
        'Create a quick 5-minute formative exit quiz from the attached Drive file',
        'Summarize key misconceptions and board exam pitfalls for this chapter',
      ]
    : [
        'Guide me through today’s assignment without giving away the answer immediately',
        'Generate a 5-question Daily Quiz on my attached Drive notes',
        'Why does a ball slow down when thrown upward?',
      ];

  const quizScore = quizQuestions.reduce(
    (acc, q, idx) => (quizAnswers[idx] === q.correctIndex ? acc + 1 : acc),
    0
  );

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow text-[var(--teal-ink)]">
            {isStaff ? 'Faculty AI Workbench' : 'AI Study Companion'}
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">Monk AI</h1>
          <p className="mt-1 text-sm text-[var(--grey-text)]">
            {isStaff
              ? 'Generate question papers, quizzes, and teaching material grounded in your Drive files and lesson notes.'
              : 'Assignment work, interactive Daily Quizzes, and step-by-step explanations grounded in your lessons and Drive notes.'}
          </p>
        </div>

        {messages.length > 0 && (
          <button
            type="button"
            onClick={handleClear}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--grey-border)] bg-[var(--surface-card)] px-3.5 py-2 text-xs font-semibold text-[var(--grey-text)] hover:text-[var(--red)] cursor-pointer whitespace-nowrap shrink-0"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Clear chat
          </button>
        )}
      </div>

      {/* Role-Specific Mode Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-[var(--grey-border)] bg-[var(--surface-card)] p-1.5">
        {modes.map((m) => (
          <button
            key={m.id}
            type="button"
            onClick={() => setActiveMode(m.id)}
            className={`min-h-[40px] rounded-xl px-4 py-2 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              activeMode === m.id
                ? 'bg-[var(--teal-900)] text-white'
                : 'text-[var(--grey-text)] hover:text-[var(--ink)] hover:bg-[var(--grey-50)]'
            }`}
          >
            {m.label}
          </button>
        ))}
      </div>

      {!tenant?.aiEnabled && (
        <div role="alert" className="rounded-2xl bg-[var(--red-50)] border border-[var(--red)]/20 p-4 text-sm text-[var(--red)] flex items-center gap-2.5">
          <AlertTriangle className="h-4.5 w-4.5 shrink-0" />
          <span>
            AI features are currently turned OFF by your school administrator. A Principal can enable Monk AI under <strong>Branding &amp; AI</strong>.
          </span>
        </div>
      )}

      {notice && (
        <div role="status" className="rounded-2xl bg-[var(--teal-surface)] border border-[var(--teal-500)]/30 p-4 text-xs font-semibold text-[var(--teal-ink)] flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {/* Generation parameters bar for Teacher paper/quiz or Student Daily Quiz */}
      {(activeMode === 'question_paper' || activeMode === 'quiz' || activeMode === 'daily_quiz') && (
        <div className="classory-card p-4 grid grid-cols-2 gap-3 sm:grid-cols-5">
          <div>
            <label htmlFor="monk-subject" className="block text-[11px] font-semibold text-[var(--grey-text)] mb-1">
              Subject
            </label>
            <input
              id="monk-subject"
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="w-full rounded-xl border border-[var(--grey-border)] px-3 py-1.5 text-xs font-medium"
            />
          </div>
          <div>
            <label htmlFor="monk-chapter" className="block text-[11px] font-semibold text-[var(--grey-text)] mb-1">
              Chapter / Topic
            </label>
            <input
              id="monk-chapter"
              type="text"
              value={chapter}
              onChange={(e) => setChapter(e.target.value)}
              className="w-full rounded-xl border border-[var(--grey-border)] px-3 py-1.5 text-xs font-medium"
            />
          </div>
          <div>
            <label htmlFor="monk-class" className="block text-[11px] font-semibold text-[var(--grey-text)] mb-1">
              Grade / Class
            </label>
            <input
              id="monk-class"
              type="text"
              value={classLabel}
              onChange={(e) => setClassLabel(e.target.value)}
              className="w-full rounded-xl border border-[var(--grey-border)] px-3 py-1.5 text-xs font-medium"
            />
          </div>
          <div>
            <label htmlFor="monk-qcount" className="block text-[11px] font-semibold text-[var(--grey-text)] mb-1">
              Questions
            </label>
            <input
              id="monk-qcount"
              type="number"
              min={2}
              max={15}
              value={questionCount}
              onChange={(e) => setQuestionCount(Number(e.target.value))}
              className="w-full rounded-xl border border-[var(--grey-border)] px-3 py-1.5 text-xs font-medium tabular-nums"
            />
          </div>
          {isStaff && (
            <div>
              <label htmlFor="monk-duration" className="block text-[11px] font-semibold text-[var(--grey-text)] mb-1">
                Duration (min)
              </label>
              <input
                id="monk-duration"
                type="number"
                min={5}
                max={180}
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(Number(e.target.value))}
                className="w-full rounded-xl border border-[var(--grey-border)] px-3 py-1.5 text-xs font-medium tabular-nums"
              />
            </div>
          )}
        </div>
      )}

      {/* Teacher Structured Paper Draft Editor */}
      {isStaff && paperDraft && (
        <div className="classory-card p-6 space-y-4 border-[var(--teal-500)]/40">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--grey-border)] pb-4">
            <div>
              <p className="eyebrow text-[var(--teal-ink)]">Structured Question Paper Draft</p>
              <h2 className="mt-0.5 text-lg font-bold">{paperDraft.title}</h2>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={savingBank}
                onClick={handleSavePaperToBank}
                className="classory-btn inline-flex items-center gap-1.5 rounded-xl border border-[var(--grey-border)] bg-[var(--surface-elevated)] px-3.5 py-2 text-xs font-semibold text-[var(--ink)] hover:bg-[var(--grey-50)] cursor-pointer whitespace-nowrap"
              >
                <Save className="h-3.5 w-3.5 text-[var(--teal-ink)]" />
                {savingBank ? 'Saving…' : 'Save to Question Bank'}
              </button>
              <button
                type="button"
                disabled={publishingExam}
                onClick={handlePublishPaperToExams}
                className="classory-btn inline-flex items-center gap-1.5 rounded-xl bg-[var(--teal-900)] px-4 py-2 text-xs font-semibold text-white hover:opacity-95 cursor-pointer whitespace-nowrap"
              >
                <Send className="h-3.5 w-3.5" />
                {publishingExam ? 'Publishing…' : 'Publish to Exams'}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <input
              type="text"
              value={paperDraft.title}
              onChange={(e) => setPaperDraft({ ...paperDraft, title: e.target.value })}
              aria-label="Paper title"
              className="sm:col-span-2 rounded-xl border border-[var(--grey-border)] px-3 py-2 text-sm font-semibold"
            />
            <input
              type="number"
              min={5}
              max={180}
              value={paperDraft.durationMinutes}
              onChange={(e) => setPaperDraft({ ...paperDraft, durationMinutes: Number(e.target.value) })}
              aria-label="Paper duration"
              className="rounded-xl border border-[var(--grey-border)] px-3 py-2 text-sm tabular-nums"
            />
          </div>

          <textarea
            rows={2}
            value={paperDraft.instructions}
            onChange={(e) => setPaperDraft({ ...paperDraft, instructions: e.target.value })}
            aria-label="Paper instructions"
            placeholder="General exam instructions…"
            className="w-full rounded-xl border border-[var(--grey-border)] px-3 py-2 text-xs"
          />

          <div className="space-y-4">
            {paperDraft.sections.map((sec, sIdx) => (
              <div key={sIdx} className="rounded-2xl border border-[var(--grey-border)] bg-[var(--grey-50)]/50 p-4 space-y-3">
                <div className="flex items-center justify-between text-xs font-bold text-[var(--teal-ink)]">
                  <span>{sec.title}</span>
                  <span className="tabular-nums">{sec.marksPerQuestion} marks / question</span>
                </div>
                {sec.questions.map((q, qIdx) => (
                  <div key={qIdx} className="rounded-xl border border-[var(--grey-border)] bg-[var(--surface-card)] p-3.5 space-y-2">
                    <div className="text-[11px] font-semibold uppercase text-[var(--grey-text)]">
                      Q{qIdx + 1} · {q.type.replace('_', ' ')} · {q.difficulty}
                    </div>
                    <textarea
                      rows={2}
                      value={q.prompt}
                      onChange={(e) => {
                        const next = structuredClone(paperDraft);
                        next.sections[sIdx].questions[qIdx].prompt = e.target.value;
                        setPaperDraft(next);
                      }}
                      className="w-full rounded-lg border border-[var(--grey-border)] px-2.5 py-1.5 text-xs font-medium"
                    />
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 text-xs">
                      <input
                        type="text"
                        value={q.correctAnswer}
                        onChange={(e) => {
                          const next = structuredClone(paperDraft);
                          next.sections[sIdx].questions[qIdx].correctAnswer = e.target.value;
                          setPaperDraft(next);
                        }}
                        placeholder="Answer / rubric"
                        className="rounded-lg border border-[var(--grey-border)] px-2.5 py-1.5"
                      />
                      <input
                        type="text"
                        value={q.explanation}
                        onChange={(e) => {
                          const next = structuredClone(paperDraft);
                          next.sections[sIdx].questions[qIdx].explanation = e.target.value;
                          setPaperDraft(next);
                        }}
                        placeholder="Explanation"
                        className="rounded-lg border border-[var(--grey-border)] px-2.5 py-1.5"
                      />
                    </div>
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Student Interactive Daily Quiz Runner inside Monk AI */}
      {!isStaff && quizQuestions.length > 0 && (
        <div className="classory-card p-6 space-y-4 border-[var(--teal-500)]/40">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="eyebrow text-[var(--teal-ink)]">Monk AI Interactive Practice</p>
              <h2 className="text-lg font-bold">Daily Quiz ({quizQuestions.length} Questions)</h2>
            </div>
            {quizChecked && (
              <span className="text-sm font-bold text-[var(--teal-ink)] tabular-nums">
                Score: {quizScore} / {quizQuestions.length}
              </span>
            )}
          </div>

          <div className="space-y-4">
            {quizQuestions.map((q, idx) => (
              <fieldset key={q.id || idx} className="rounded-2xl border border-[var(--grey-border)] p-4 space-y-2.5">
                <legend className="text-sm font-semibold text-[var(--ink)]">
                  {idx + 1}. {q.prompt}
                </legend>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {q.options.map((opt, oIdx) => {
                    const picked = quizAnswers[idx] === oIdx;
                    const isRight = oIdx === q.correctIndex;
                    return (
                      <button
                        key={oIdx}
                        type="button"
                        disabled={quizChecked}
                        onClick={() => setQuizAnswers((prev) => ({ ...prev, [idx]: oIdx }))}
                        className={`min-h-[44px] rounded-xl border px-3.5 py-2 text-left text-xs font-medium transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                          quizChecked
                            ? isRight
                              ? 'border-[var(--teal-500)] bg-[var(--teal-surface)] text-[var(--teal-ink)] font-semibold'
                              : picked
                              ? 'border-[var(--red)] bg-[var(--red-50)] text-[var(--red)]'
                              : 'border-[var(--grey-border)] text-[var(--grey-text)]'
                            : picked
                            ? 'border-[var(--teal-ink)] bg-[var(--teal-surface)] text-[var(--teal-ink)] font-semibold'
                            : 'border-[var(--grey-border)] hover:bg-[var(--grey-50)]'
                        }`}
                      >
                        <span>{opt}</span>
                        {quizChecked && isRight && <CheckCircle2 className="h-4 w-4 text-[var(--teal-ink)] shrink-0" />}
                        {quizChecked && !isRight && picked && <XCircle className="h-4 w-4 text-[var(--red)] shrink-0" />}
                      </button>
                    );
                  })}
                </div>
                {quizChecked && q.explanation && (
                  <p className="text-xs text-[var(--grey-text)] pt-1">{q.explanation}</p>
                )}
              </fieldset>
            ))}
          </div>

          <div className="flex justify-end gap-2">
            {quizChecked ? (
              <button
                type="button"
                onClick={() => {
                  setQuizChecked(false);
                  setQuizAnswers({});
                }}
                className="rounded-xl border border-[var(--grey-border)] px-4 py-2 text-xs font-semibold cursor-pointer"
              >
                Retry quiz
              </button>
            ) : (
              <button
                type="button"
                disabled={Object.keys(quizAnswers).length === 0}
                onClick={() => setQuizChecked(true)}
                className="rounded-xl bg-[var(--teal-900)] px-5 py-2.5 text-xs font-semibold text-white disabled:opacity-50 cursor-pointer"
              >
                Check answers
              </button>
            )}
          </div>
        </div>
      )}

      {/* Main Conversation Canvas */}
      <div className="classory-card relative flex flex-col min-h-[500px] max-h-[620px] overflow-hidden">
        <div className="flex-1 overflow-y-auto px-6 py-6 space-y-4">
          {loading ? (
            <div className="flex h-full items-center justify-center text-sm text-[var(--grey-text)]">
              Loading Monk AI workspace…
            </div>
          ) : messages.length === 0 ? (
            <div className="flex h-full min-h-[340px] flex-col items-center justify-center text-center max-w-lg mx-auto py-8">
              <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--teal-surface)] text-[var(--teal-ink)]">
                <Sparkles className="h-5 w-5" />
              </span>
              <h2 className="mt-5 text-2xl font-bold tracking-tight text-[var(--ink)] sm:text-3xl">
                {isStaff && activeMode === 'question_paper' ? 'Build the question paper' : 'Ask, the unclear'}
              </h2>
              <p className="mt-2 text-sm text-[var(--grey-text)]">
                {modes.find((m) => m.id === activeMode)?.hint}
              </p>

              <div className="mt-7 flex flex-wrap items-center justify-center gap-2">
                {starterPrompts.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    disabled={sending || !tenant?.aiEnabled}
                    onClick={() => void sendPrompt(prompt)}
                    className="classory-btn rounded-xl border border-[var(--grey-border)] bg-[var(--grey-50)] px-3.5 py-2 text-xs font-medium text-[var(--ink)] hover:border-[var(--teal-ink)] hover:bg-[var(--teal-surface)] cursor-pointer disabled:opacity-50 text-left"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((m) => {
              const isUserMsg = m.role === 'student' || m.role === 'user';
              return (
                <motion.div
                  key={m.id}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                  className={`flex flex-col ${isUserMsg ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[85%] sm:max-w-[75%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                      isUserMsg
                        ? 'bg-[var(--teal-900)] text-white rounded-br-sm'
                        : 'bg-[var(--teal-surface)] text-[var(--ink)] rounded-bl-sm'
                    }`}
                  >
                    {m.text}
                  </div>
                  {m.sourceLesson && (
                    <span className="mt-1 text-[11px] text-[var(--grey-text)]">
                      Source: {m.sourceLesson}
                    </span>
                  )}
                </motion.div>
              );
            })
          )}
          <div ref={bottomRef} />
        </div>

        {error && (
          <div role="alert" className="border-t border-[var(--red)]/20 bg-[var(--red-50)] px-5 py-2.5 text-xs font-medium text-[var(--red)]">
            {error}
          </div>
        )}

        {/* Selected Lesson & Drive Files Bar */}
        {(selectedLesson || selectedDriveObjects.length > 0) && (
          <div className="border-t border-[var(--grey-border)] bg-[var(--teal-surface)] px-5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-3 text-[var(--teal-ink)] font-medium">
              {selectedLesson && (
                <span className="inline-flex items-center gap-1.5">
                  <BookOpen className="h-3.5 w-3.5 shrink-0" />
                  <span>
                    {selectedLesson.subject} · {selectedLesson.chapter}
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedLesson(null)}
                    aria-label="Remove lesson context"
                    className="hover:text-[var(--ink)] cursor-pointer"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              )}
              {selectedDriveObjects.map((f) => (
                <span key={f.id} className="inline-flex items-center gap-1.5">
                  <FileText className="h-3.5 w-3.5 shrink-0" />
                  <span>{f.fileName}</span>
                  <button
                    type="button"
                    onClick={() => setSelectedDriveIds((prev) => prev.filter((id) => id !== f.id))}
                    aria-label={`Remove ${f.fileName}`}
                    className="hover:text-[var(--ink)] cursor-pointer"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
            </div>
          </div>
        )}

        {/* "+" Lesson & Drive Context Popover */}
        <AnimatePresence>
          {contextMenuOpen && (
            <motion.div
              initial={{ opacity: 0, y: 8, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 6, scale: 0.98 }}
              transition={{ duration: 0.15, ease: [0.16, 1, 0.3, 1] }}
              role="dialog"
              aria-label="Attach Drive files or teacher lessons"
              className="absolute bottom-[74px] left-4 right-4 sm:right-auto sm:w-[440px] rounded-2xl border border-[var(--grey-border)] bg-[var(--surface-card)] p-4 shadow-lg z-20 space-y-3 max-h-80 overflow-y-auto"
            >
              <div className="flex items-center justify-between text-xs font-bold text-[var(--ink)]">
                <span>Attach Drive files &amp; teacher lessons</span>
                <button
                  type="button"
                  onClick={() => setContextMenuOpen(false)}
                  aria-label="Close context picker"
                  className="p-0.5 text-[var(--grey-text)] hover:text-[var(--ink)] cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="space-y-1.5">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--teal-ink)] flex items-center gap-1.5">
                  <HardDrive className="h-3.5 w-3.5" />
                  <span>Permitted Drive Files ({driveFiles.length})</span>
                </div>
                {driveFiles.length === 0 ? (
                  <p className="text-xs text-[var(--grey-text)]">No Drive files uploaded yet.</p>
                ) : (
                  driveFiles.map((file) => {
                    const aiKind = classifyDriveFileForAi(file.mimeType, file.fileName);
                    const unsupported = aiKind === 'unsupported';
                    const checked = selectedDriveIds.includes(file.id);
                    return (
                      <button
                        key={file.id}
                        type="button"
                        disabled={unsupported}
                        onClick={() => toggleDriveFile(file)}
                        className={`w-full flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs transition-colors ${
                          unsupported
                            ? 'opacity-50 cursor-not-allowed text-[var(--grey-text)]'
                            : checked
                            ? 'bg-[var(--teal-surface)] text-[var(--teal-ink)] font-semibold cursor-pointer'
                            : 'hover:bg-[var(--grey-50)] text-[var(--ink)] cursor-pointer'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="truncate font-semibold">{file.fileName}</div>
                          <div className="text-[11px] text-[var(--grey-text)] truncate">
                            {file.scope === 'school' ? 'School Shared' : 'Personal'} · {aiKind.toUpperCase()}
                            {unsupported ? ' (not supported by Monk AI)' : ''}
                          </div>
                        </div>
                        {checked && <Check className="h-4 w-4 shrink-0 text-[var(--teal-ink)]" />}
                      </button>
                    );
                  })
                )}
              </div>

              <div className="border-t border-[var(--grey-border)] pt-2.5 space-y-1.5">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--teal-ink)] flex items-center gap-1.5">
                  <BookOpen className="h-3.5 w-3.5" />
                  <span>Teacher Lessons ({lessons.length})</span>
                </div>
                {lessons.length === 0 ? (
                  <p className="text-xs text-[var(--grey-text)]">No uploaded teacher lessons found.</p>
                ) : (
                  lessons.map((lesson) => {
                    const isSelected = selectedLesson?.id === lesson.id;
                    return (
                      <button
                        key={lesson.id}
                        type="button"
                        onClick={() => setSelectedLesson(isSelected ? null : lesson)}
                        className={`w-full flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-[var(--teal-surface)] text-[var(--teal-ink)] font-semibold'
                            : 'hover:bg-[var(--grey-50)] text-[var(--ink)]'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="font-semibold truncate">{lesson.title}</div>
                          <div className="text-[11px] text-[var(--grey-text)] truncate">
                            {lesson.subject} · {lesson.chapter}
                          </div>
                        </div>
                        {isSelected && <Check className="h-4 w-4 shrink-0 text-[var(--teal-ink)]" />}
                      </button>
                    );
                  })
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Bottom Composer */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendPrompt(input);
          }}
          className="border-t border-[var(--grey-border)] bg-[var(--surface-card)] px-4 py-3"
        >
          <div className="flex items-center gap-2 rounded-full border border-[var(--grey-border)] bg-[var(--surface-subtle)] px-2 py-1.5 focus-within:border-[var(--teal-ink)] focus-within:bg-[var(--surface-card)] transition-colors">
            <button
              type="button"
              disabled={!tenant?.aiEnabled}
              onClick={() => setContextMenuOpen((o) => !o)}
              aria-label="Attach Drive files or lesson context"
              title="Attach Drive files or lesson context"
              className={`classory-btn flex h-9 w-9 shrink-0 items-center justify-center rounded-full cursor-pointer disabled:opacity-50 ${
                selectedLesson || selectedDriveIds.length > 0 || contextMenuOpen
                  ? 'bg-[var(--teal-900)] text-white'
                  : 'bg-[var(--surface-elevated)] border border-[var(--grey-border)] text-[var(--ink)] hover:bg-[var(--teal-surface)]'
              }`}
            >
              <Plus className="h-4 w-4" />
            </button>

            <label htmlFor="monk-input" className="sr-only">
              Ask Monk AI
            </label>
            <input
              id="monk-input"
              type="text"
              value={input}
              disabled={sending || !tenant?.aiEnabled}
              onChange={(e) => setInput(e.target.value)}
              placeholder={
                isStaff
                  ? `Prompt Monk AI (${modes.find((m) => m.id === activeMode)?.label})…`
                  : 'Ask, the unclear…'
              }
              className="flex-1 bg-transparent px-2 py-1.5 text-sm text-[var(--ink)] placeholder:text-[var(--grey-text)] focus:outline-none disabled:opacity-60"
            />

            <button
              type="submit"
              disabled={sending || !input.trim() || !tenant?.aiEnabled}
              aria-label="Send message to Monk AI"
              className="classory-btn flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--teal-900)] text-white hover:opacity-95 disabled:opacity-40 cursor-pointer"
            >
              <ArrowUp className="h-4 w-4" />
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
