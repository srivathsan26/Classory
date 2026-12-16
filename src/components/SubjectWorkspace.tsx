import React, { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  Atom,
  Award,
  BookOpen,
  Bot,
  CheckCircle2,
  ClipboardCheck,
  Compass,
  Dna,
  FileText,
  FlaskConical,
  HelpCircle,
  PenTool,
  RotateCcw,
  XCircle,
} from 'lucide-react';
import {
  buildSubjectQuizTimeline,
  categorizeMaterialShelf,
  filterSubjectExamAttempts,
  MATERIAL_SHELVES,
  matchSubjectKey,
  splitPyqQuestions,
} from '../shared/classroomWorkspace';
import type { MaterialShelf, PyqQuestionLike, SubjectDescriptor, SubjectKey } from '../shared/classroomWorkspace';
import type { ExamAttemptSummary, LessonNote, PracticeQuestion, PracticeSubmissionResult } from '../shared/types';

interface SubjectWorkspaceProps {
  subject: SubjectDescriptor;
  lessons: LessonNote[];
  pyqQuestions: PyqQuestionLike[];
  quizHistory: Array<{ practiceDate: string; chapter: string; score: number; total: number }>;
  examAttempts: ExamAttemptSummary[];
  dailyQuestions: PracticeQuestion[];
  dailyChapterTitle: string;
  onSubmitDailyQuiz: (selectedIndices: number[]) => Promise<PracticeSubmissionResult>;
  isStaff: boolean;
  onOpenLessonModal: (subjectTitle: string) => void;
}

function getSubjectIcon(key: SubjectKey) {
  if (key === 'physics') return Atom;
  if (key === 'chemistry') return FlaskConical;
  if (key === 'maths') return Compass;
  return Dna;
}

const FALLBACK_WRITING_PROMPTS: Record<string, Array<{ id: string; chapter: string; yearTag: string; prompt: string; answer: string }>> = {
  physics: [
    {
      id: 'wr_phy_1',
      chapter: 'Motion under Gravity',
      yearTag: '2024 Board PYQ',
      prompt: 'Derive the maximum height H = u² / (2g) and total time of flight T = 2u / g for a particle projected vertically upward.',
      answer: 'Using v² - u² = 2(-g)H with v = 0 at peak gives H = u²/(2g). Using v = u - gt gives t_up = u/g, so total symmetric flight time T = 2u/g.',
    },
    {
      id: 'wr_phy_2',
      chapter: 'Laws of Motion',
      yearTag: '2023 CBSE PYQ',
      prompt: 'State Newton’s second law in terms of linear momentum and show how F = ma follows for constant mass.',
      answer: 'Force equals rate of change of momentum: F = dp/dt = d(mv)/dt. When mass m is constant, F = m(dv/dt) = ma.',
    },
  ],
  chemistry: [
    {
      id: 'wr_che_1',
      chapter: 'Chemical reactions',
      yearTag: '2024 Board PYQ',
      prompt: 'Write balanced chemical equations for (a) thermal decomposition of CaCO₃ and (b) electrolysis of water, naming products at each electrode.',
      answer: '(a) CaCO₃(s) —(heat)→ CaO(s) + CO₂(g). (b) 2H₂O(l) → 2H₂(g) [cathode] + O₂(g) [anode].',
    },
    {
      id: 'wr_che_2',
      chapter: 'Structure of the atom',
      yearTag: '2023 Exemplar',
      prompt: 'Explain why Bohr stationary orbits do not collapse even though accelerating charges emit radiation classically.',
      answer: 'Bohr postulated quantised angular momentum L = nh/(2π) where electrons occupy stationary energy states without radiating unless transitioning between shells.',
    },
  ],
  maths: [
    {
      id: 'wr_math_1',
      chapter: 'Quadratic Equations',
      yearTag: '2024 Board PYQ',
      prompt: 'Show the discriminant condition Δ = b² - 4ac for equal, distinct real, and non-real complex roots of ax² + bx + c = 0.',
      answer: 'From x = (-b ± √Δ)/(2a): Δ > 0 gives two distinct real roots, Δ = 0 gives equal real roots (-b/2a), and Δ < 0 gives complex conjugate roots.',
    },
  ],
  biology: [
    {
      id: 'wr_bio_1',
      chapter: 'Cell Cycle & Division',
      yearTag: '2024 Board PYQ',
      prompt: 'Distinguish between mitosis and meiosis with respect to chromosome number, synapsis, and crossing over.',
      answer: 'Mitosis preserves diploid chromosome number (2n → 2n) with no synapsis/crossing over; Meiosis halves chromosome number (2n → n) via crossing over in Pachytene of Prophase I.',
    },
  ],
};

const PUBLISHER_GUIDES: Record<MaterialShelf, string> = {
  NCERT: 'Core textbook theory, derivations, definitions, and in-text examples aligned with school syllabus.',
  OSWAAL: 'Chapter-wise question bank, mind maps, and board marking-scheme walkthroughs.',
  'SL Arora': 'Step-by-step conceptual explanations and graded numerical problem sets.',
  'All in ONE': 'Quick chapter summaries, formula sheets, and rapid revision notes before tests.',
};

export const SubjectWorkspace: React.FC<SubjectWorkspaceProps> = ({
  subject,
  lessons,
  pyqQuestions,
  quizHistory,
  examAttempts,
  dailyQuestions,
  dailyChapterTitle,
  onSubmitDailyQuiz,
  isStaff,
  onOpenLessonModal,
}) => {
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = searchParams.get('tab') as 'materials' | 'pyq' | 'quiz' | 'grades' | null;
  const activeQuizId = searchParams.get('quiz');

  const [selectedShelf, setSelectedShelf] = useState<MaterialShelf>('NCERT');
  const [selectedMaterialId, setSelectedMaterialId] = useState<string | null>(null);
  const [pyqMode, setPyqMode] = useState<'mcqs' | 'writings' | null>(null);
  const [pyqAnswers, setPyqAnswers] = useState<Record<string, string>>({});
  const [pyqChecked, setPyqChecked] = useState<Record<string, boolean>>({});
  const [writingDrafts, setWritingDrafts] = useState<Record<string, string>>({});
  const [revealedWritings, setRevealedWritings] = useState<Record<string, boolean>>({});

  // Single-question Quiz Runner state
  const [quizStep, setQuizStep] = useState(0);
  const [quizSelected, setQuizSelected] = useState<Record<number, number>>({});
  const [quizSubmitting, setQuizSubmitting] = useState(false);
  const [quizResult, setQuizResult] = useState<PracticeSubmissionResult | null>(null);

  const safeLessons = Array.isArray(lessons) ? lessons : [];
  const safePyqQuestions = Array.isArray(pyqQuestions) ? pyqQuestions : [];
  const safeQuizHistory = Array.isArray(quizHistory) ? quizHistory : [];
  const safeExamAttempts = Array.isArray(examAttempts) ? examAttempts : [];
  const safeDailyQuestions = Array.isArray(dailyQuestions) ? dailyQuestions : [];

  const SubjectIcon = getSubjectIcon(subject.key);

  const openTab = (tab: 'materials' | 'pyq' | 'quiz' | 'grades' | null) => {
    if (!tab) {
      setSearchParams({});
      return;
    }
    setSearchParams({ tab });
  };

  const openQuizSession = (quizId: string) => {
    setQuizStep(0);
    setQuizSelected({});
    setQuizResult(null);
    setSearchParams({ tab: 'quiz', quiz: quizId });
  };

  // Filter materials belonging to this subject
  const subjectMaterials = useMemo(() => {
    return safeLessons
      .filter((l) => Boolean(l) && matchSubjectKey(l.subject ?? '') === subject.key)
      .map((l) => ({
        id: l.id,
        shelf: categorizeMaterialShelf({ id: l.id, title: l.title, chapter: l.chapter }),
        title: l.title,
        chapter: l.chapter,
        source: `Teacher Note · ${l.teacherName}`,
        content: l.content,
      }));
  }, [safeLessons, subject.key]);

  const shelfMaterials = useMemo(() => {
    const exact = subjectMaterials.filter((m) => m.shelf === selectedShelf);
    if (exact.length > 0) return exact;
    return [
      {
        id: `guide_${subject.key}_${selectedShelf}`,
        shelf: selectedShelf,
        title: `${subject.title} · ${selectedShelf} Study Reference`,
        chapter: subject.description.split(',')[0] ?? subject.title,
        source: `${selectedShelf} Reference Guide`,
        content: `${PUBLISHER_GUIDES[selectedShelf]}\n\nKey focus areas for ${subject.title}: ${subject.description}. Teachers can attach custom chapter notes directly to this shelf using "Add note".`,
      },
    ];
  }, [subjectMaterials, selectedShelf, subject]);

  const activeMaterial =
    shelfMaterials.find((m) => m.id === selectedMaterialId) ?? shelfMaterials[0] ?? null;

  // Filter PYQ questions by subject
  const subjectPyqs = useMemo(() => {
    const filtered = safePyqQuestions.filter((q) => Boolean(q) && matchSubjectKey(q.subject ?? '') === subject.key);
    return splitPyqQuestions(filtered);
  }, [safePyqQuestions, subject.key]);

  const writingPrompts = useMemo(() => {
    if (subjectPyqs.writings.length > 0) {
      return subjectPyqs.writings.map((w) => ({
        id: w.id,
        chapter: w.chapter,
        yearTag: w.yearTag,
        prompt: w.prompt,
        answer: `${w.correctAnswer}${w.explanation ? ` — ${w.explanation}` : ''}`,
      }));
    }
    return FALLBACK_WRITING_PROMPTS[subject.key] ?? [];
  }, [subjectPyqs.writings, subject.key]);

  const quizTimeline = useMemo(
    () =>
      buildSubjectQuizTimeline({
        todayIso: new Date().toISOString().slice(0, 10),
        completions: safeQuizHistory,
      }),
    [safeQuizHistory]
  );

  // Subject Grades
  const subjectAttempts = useMemo(
    () => filterSubjectExamAttempts(safeExamAttempts, subject.key),
    [safeExamAttempts, subject.key]
  );

  const handleQuizSubmit = async () => {
    if (safeDailyQuestions.length === 0) return;
    setQuizSubmitting(true);
    try {
      const indices = safeDailyQuestions.map((_, idx) =>
        typeof quizSelected[idx] === 'number' ? quizSelected[idx] : -1
      );
      const res = await onSubmitDailyQuiz(indices);
      setQuizResult(res);
    } finally {
      setQuizSubmitting(false);
    }
  };

  // Subject Hub Landing (Materials, PYQ, Quiz, Grades)
  if (!activeTab) {
    const modules = [
      {
        id: 'materials' as const,
        title: 'Materials',
        detail: 'NCERT, OSWAAL, SL Arora & All in ONE',
        countLabel: `${subjectMaterials.length} ${subjectMaterials.length === 1 ? 'note' : 'notes'}`,
        icon: BookOpen,
      },
      {
        id: 'pyq' as const,
        title: 'PYQ',
        detail: 'Previous year MCQs & written answers',
        countLabel: `${subjectPyqs.mcqs.length + writingPrompts.length} ${subjectPyqs.mcqs.length + writingPrompts.length === 1 ? 'question' : 'questions'}`,
        icon: FileText,
      },
      {
        id: 'quiz' as const,
        title: 'Quiz',
        detail: 'Today’s chapter practice & recent dates',
        countLabel: `${quizTimeline.length} ${quizTimeline.length === 1 ? 'session' : 'sessions'}`,
        icon: HelpCircle,
      },
      {
        id: 'grades' as const,
        title: 'Grades',
        detail: 'Subject exam scores & accuracy history',
        countLabel: `${subjectAttempts.length} graded`,
        icon: Award,
      },
    ];

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="mt-5 flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[var(--teal-surface)] text-[var(--teal-ink)]">
              <SubjectIcon className="h-6 w-6" />
            </div>
            <div>
              <Link
                to="/app/classrooms"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--grey-text)] hover:text-[var(--ink)] mb-1.5"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Classrooms
              </Link>
              <h1 className="text-2xl font-bold uppercase tracking-tight sm:text-3xl">
                {subject.title}
              </h1>
              <p className="mt-1 text-sm text-[var(--grey-text)]">{subject.description}</p>
            </div>
          </div>
          {isStaff && (
            <button
              type="button"
              onClick={() => onOpenLessonModal(subject.title)}
              className="classory-btn rounded-xl bg-[var(--teal-900)] px-4 py-2 text-xs font-semibold text-white hover:opacity-95 cursor-pointer whitespace-nowrap shrink-0"
            >
              Add {subject.shortLabel} note
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {modules.map((mod, idx) => {
            const Icon = mod.icon;
            return (
              <motion.button
                key={mod.id}
                type="button"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.18, delay: idx * 0.04, ease: [0.16, 1, 0.3, 1] }}
                onClick={() => openTab(mod.id)}
                className="classory-card classory-card-interactive group p-6 text-left cursor-pointer flex items-start justify-between gap-4"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--teal-surface)] text-[var(--teal-ink)] transition-transform duration-150 group-hover:scale-105">
                      <Icon className="h-5 w-5" />
                    </span>
                    <span className="text-lg font-bold text-[var(--ink)]">{mod.title}</span>
                  </div>
                  <p className="text-sm text-[var(--grey-text)]">{mod.detail}</p>
                  <div className="pt-1 text-xs font-medium text-[var(--teal-ink)] tabular-nums">
                    {mod.countLabel}
                  </div>
                </div>
                <ArrowRight className="h-4 w-4 text-[var(--grey-text)] group-hover:text-[var(--teal-ink)] group-hover:translate-x-1 transition-transform mt-1 shrink-0" />
              </motion.button>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Sub-navigation bar inside Subject */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--grey-border)] pb-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => {
              setPyqMode(null);
              openTab(null);
            }}
            className="classory-btn inline-flex items-center gap-1.5 rounded-xl border border-[var(--grey-border)] bg-[var(--surface-card)] px-3 py-1.5 text-xs font-semibold text-[var(--grey-text)] hover:text-[var(--ink)] cursor-pointer whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <SubjectIcon className="h-3.5 w-3.5 text-[var(--teal-ink)]" />
            {subject.title}
          </button>
          <span className="text-xs text-[var(--grey-text)]">/</span>
          <h1 className="text-xl font-bold capitalize sm:text-2xl">
            {activeTab === 'pyq' ? 'PYQs' : activeTab}
          </h1>
        </div>

        <div className="flex items-center gap-1 rounded-xl border border-[var(--grey-border)] bg-[var(--surface-card)] p-1">
          {(['materials', 'pyq', 'quiz', 'grades'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => {
                setPyqMode(null);
                openTab(tab);
              }}
              className={`classory-btn rounded-lg px-3 py-1.5 text-xs font-semibold capitalize cursor-pointer whitespace-nowrap shrink-0 ${
                activeTab === tab
                  ? 'bg-[var(--teal-900)] text-white'
                  : 'text-[var(--grey-text)] hover:text-[var(--ink)]'
              }`}
            >
              {tab === 'pyq' ? 'PYQ' : tab}
            </button>
          ))}
        </div>
      </div>

      {/* Materials (NCERT, OSWAAL, SL Arora, All in ONE) */}
      {activeTab === 'materials' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="lg:col-span-4 space-y-2.5">
            {MATERIAL_SHELVES.map((shelf) => {
              const count = subjectMaterials.filter((m) => m.shelf === shelf).length;
              const isSelected = selectedShelf === shelf;
              return (
                <button
                  key={shelf}
                  type="button"
                  onClick={() => {
                    setSelectedShelf(shelf);
                    setSelectedMaterialId(null);
                  }}
                  className={`classory-btn group w-full rounded-2xl border p-4 text-left cursor-pointer flex items-center justify-between ${
                    isSelected
                      ? 'border-[var(--teal-500)] bg-[var(--teal-surface)]'
                      : 'border-[var(--grey-border)] bg-[var(--surface-card)] hover:bg-[var(--grey-50)]'
                  }`}
                >
                  <div>
                    <div className="text-base font-bold text-[var(--ink)]">{shelf}</div>
                    <div className="text-xs text-[var(--grey-text)] mt-0.5 tabular-nums">
                      {count > 0 ? `${count} chapter note${count > 1 ? 's' : ''}` : 'Reference guide'}
                    </div>
                  </div>
                  <ArrowRight className={`h-4 w-4 transition-transform group-hover:translate-x-0.5 ${isSelected ? 'text-[var(--teal-ink)]' : 'text-[var(--grey-text)]'}`} />
                </button>
              );
            })}
          </div>

          <AnimatePresence mode="wait">
            <motion.div
              key={`${selectedShelf}_${activeMaterial?.id ?? 'none'}`}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
              className="lg:col-span-8 classory-card p-6 space-y-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--grey-border)] pb-4">
                <div>
                  <div className="text-xs font-semibold text-[var(--teal-ink)]">
                    {subject.title} · {selectedShelf}
                  </div>
                  <h2 className="mt-1 text-lg font-bold">{activeMaterial?.title}</h2>
                  <div className="mt-1 text-xs text-[var(--grey-text)]">
                    {activeMaterial?.chapter} · {activeMaterial?.source}
                  </div>
                </div>
                <Link
                  to={`/app/monk-ai?topic=${encodeURIComponent(activeMaterial?.chapter || subject.title)}`}
                  className="classory-btn inline-flex items-center gap-1.5 rounded-xl bg-[var(--teal-900)] px-3.5 py-2 text-xs font-semibold text-white whitespace-nowrap shrink-0"
                >
                  <Bot className="h-3.5 w-3.5" />
                  Ask Monk AI
                </Link>
              </div>

              {shelfMaterials.length > 1 && (
                <div className="flex flex-wrap gap-2">
                  {shelfMaterials.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setSelectedMaterialId(m.id)}
                      className={`classory-btn rounded-lg border px-3 py-1.5 text-xs font-medium cursor-pointer ${
                        activeMaterial?.id === m.id
                          ? 'border-[var(--teal-500)] bg-[var(--teal-surface)] text-[var(--teal-ink)]'
                          : 'border-[var(--grey-border)] bg-[var(--surface-elevated)] text-[var(--grey-text)]'
                      }`}
                    >
                      {m.title}
                    </button>
                  ))}
                </div>
              )}

              <div className="whitespace-pre-line text-sm leading-relaxed text-[var(--ink)]">
                {activeMaterial?.content}
              </div>
            </motion.div>
          </AnimatePresence>
        </div>
      )}

      {/* PYQs (MCQs vs Writings) */}
      {activeTab === 'pyq' && !pyqMode && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => setPyqMode('mcqs')}
            className="classory-card classory-card-interactive group p-7 text-left cursor-pointer flex items-center justify-between gap-4"
          >
            <div>
              <div className="flex items-center gap-2.5">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--teal-surface)] text-[var(--teal-ink)] transition-transform duration-150 group-hover:scale-105">
                  <ClipboardCheck className="h-5 w-5" />
                </span>
                <span className="text-xl font-bold">MCQs</span>
              </div>
              <p className="mt-2 text-sm text-[var(--grey-text)]">
                Previous year objective questions with instant check and step-by-step solutions.
              </p>
              <div className="mt-3 text-xs font-semibold text-[var(--teal-ink)] tabular-nums">
                {subjectPyqs.mcqs.length} questions available
              </div>
            </div>
            <ArrowRight className="h-5 w-5 text-[var(--grey-text)] group-hover:text-[var(--teal-ink)] group-hover:translate-x-1 transition-transform" />
          </button>

          <button
            type="button"
            onClick={() => setPyqMode('writings')}
            className="classory-card classory-card-interactive group p-7 text-left cursor-pointer flex items-center justify-between gap-4"
          >
            <div>
              <div className="flex items-center gap-2.5">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--peach-50)] text-[var(--ink)] transition-transform duration-150 group-hover:scale-105">
                  <PenTool className="h-5 w-5" />
                </span>
                <span className="text-xl font-bold">Writings</span>
              </div>
              <p className="mt-2 text-sm text-[var(--grey-text)]">
                Descriptive board derivations and structured long-answer questions with marking keys.
              </p>
              <div className="mt-3 text-xs font-semibold text-[var(--teal-ink)] tabular-nums">
                {writingPrompts.length} prompts available
              </div>
            </div>
            <ArrowRight className="h-5 w-5 text-[var(--grey-text)] group-hover:text-[var(--teal-ink)] group-hover:translate-x-1 transition-transform" />
          </button>
        </div>
      )}

      {activeTab === 'pyq' && pyqMode === 'mcqs' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => setPyqMode(null)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--teal-ink)] hover:underline cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to PYQs (MCQs / Writings)
            </button>
            <span className="text-xs text-[var(--grey-text)] tabular-nums">
              {subjectPyqs.mcqs.length} {subject.title} MCQs
            </span>
          </div>

          {subjectPyqs.mcqs.length === 0 ? (
            <div className="classory-card p-6 text-sm text-[var(--grey-text)]">
              No PYQ MCQs tagged under {subject.title} yet. Try Daily Quiz under the Quiz tab.
            </div>
          ) : (
            subjectPyqs.mcqs.map((q, idx) => {
              const chosen = pyqAnswers[q.id];
              const checked = pyqChecked[q.id];
              const isCorrect = checked && chosen === q.correctAnswer;
              return (
                <fieldset key={q.id} className="classory-card p-5 space-y-3">
                  <div className="text-xs text-[var(--grey-text)]">
                    {q.chapter} · {q.yearTag} · <span className="capitalize">{q.difficulty}</span>
                  </div>
                  <legend className="text-sm font-semibold text-[var(--ink)]">
                    {idx + 1}. {q.prompt}
                  </legend>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {(Array.isArray(q.options) ? q.options : []).map((opt) => {
                      const active = chosen === opt;
                      return (
                        <motion.button
                          key={opt}
                          type="button"
                          whileTap={{ scale: 0.985 }}
                          onClick={() => setPyqAnswers((prev) => ({ ...prev, [q.id]: opt }))}
                          className={`rounded-xl border px-3.5 py-2.5 text-left text-sm transition-colors cursor-pointer flex items-center gap-2.5 ${
                            active
                              ? 'border-[var(--teal-500)] bg-[var(--teal-surface)] font-semibold text-[var(--teal-ink)]'
                              : 'border-[var(--grey-border)] bg-[var(--surface-elevated)] hover:bg-[var(--grey-50)]'
                          }`}
                        >
                          <span
                            className={`h-3.5 w-3.5 rounded-full border shrink-0 flex items-center justify-center ${
                              active ? 'border-[var(--teal-ink)]' : 'border-[var(--grey-text)]/40'
                            }`}
                          >
                            {active && <span className="h-2 w-2 rounded-full bg-[var(--teal-ink)]" />}
                          </span>
                          <span>{opt}</span>
                        </motion.button>
                      );
                    })}
                  </div>
                  <div className="flex items-center justify-between pt-1">
                    <button
                      type="button"
                      disabled={!chosen}
                      onClick={() => setPyqChecked((prev) => ({ ...prev, [q.id]: true }))}
                      className="classory-btn rounded-xl bg-[var(--teal-900)] px-4 py-1.5 text-xs font-semibold text-white disabled:opacity-40 cursor-pointer"
                    >
                      Check answer
                    </button>
                    {checked && (
                      <span
                        className={`inline-flex items-center gap-1.5 text-xs font-semibold animate-classory-enter ${
                          isCorrect ? 'text-[var(--teal-ink)]' : 'text-[var(--red)]'
                        }`}
                      >
                        {isCorrect ? <CheckCircle2 className="h-4 w-4" /> : <XCircle className="h-4 w-4" />}
                        {isCorrect ? 'Correct' : `Answer: ${q.correctAnswer}`}
                      </span>
                    )}
                  </div>
                  {checked && q.explanation && (
                    <div className="rounded-xl bg-[var(--grey-50)] p-3 text-xs text-[var(--grey-text)] animate-classory-enter">
                      {q.explanation}
                    </div>
                  )}
                </fieldset>
              );
            })
          )}
        </div>
      )}

      {activeTab === 'pyq' && pyqMode === 'writings' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => setPyqMode(null)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--teal-ink)] hover:underline cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to PYQs (MCQs / Writings)
            </button>
            <span className="text-xs text-[var(--grey-text)] tabular-nums">
              {writingPrompts.length} written prompts
            </span>
          </div>

          {writingPrompts.map((w, idx) => (
            <div key={w.id} className="classory-card p-5 space-y-3">
              <div className="text-xs text-[var(--grey-text)]">
                {w.chapter} · {w.yearTag}
              </div>
              <h3 className="text-sm font-semibold text-[var(--ink)]">
                {idx + 1}. {w.prompt}
              </h3>
              <textarea
                rows={3}
                value={writingDrafts[w.id] ?? ''}
                onChange={(e) => setWritingDrafts((prev) => ({ ...prev, [w.id]: e.target.value }))}
                placeholder="Write your derivation or structured points here before checking…"
                className="w-full rounded-xl border border-[var(--grey-border)] p-3 text-sm focus:border-[var(--teal-900)] focus:outline-none"
              />
              <div className="flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => setRevealedWritings((prev) => ({ ...prev, [w.id]: !prev[w.id] }))}
                  className="classory-btn rounded-xl border border-[var(--grey-border)] bg-[var(--surface-elevated)] px-4 py-1.5 text-xs font-semibold hover:bg-[var(--grey-50)] cursor-pointer"
                >
                  {revealedWritings[w.id] ? 'Hide marking guide' : 'Reveal marking guide'}
                </button>
                <Link
                  to={`/app/monk-ai?topic=${encodeURIComponent(w.chapter)}`}
                  className="text-xs font-semibold text-[var(--teal-ink)] hover:underline"
                >
                  Ask Monk for hints
                </Link>
              </div>
              {revealedWritings[w.id] && (
                <div className="rounded-xl bg-[var(--teal-surface)] p-3.5 text-xs leading-relaxed text-[var(--ink)] animate-classory-enter">
                  <strong className="text-[var(--teal-ink)]">Model points:</strong> {w.answer}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Quiz List -> Today's Single-Question Runner */}
      {activeTab === 'quiz' && !activeQuizId && (
        <div className="space-y-3 max-w-2xl">
          <div className="text-xs text-[var(--grey-text)]">
            Daily chapter quiz · {dailyChapterTitle}
          </div>
          {quizTimeline.map((session) => (
            <button
              key={session.id}
              type="button"
              onClick={() => openQuizSession(session.id)}
              className={`classory-card-interactive group w-full rounded-2xl border p-5 text-left cursor-pointer flex items-center justify-between gap-4 ${
                session.isToday
                  ? 'border-[var(--teal-500)] bg-[var(--surface-card)] hover:bg-[var(--teal-surface)]/40'
                  : 'border-[var(--grey-border)] bg-[var(--surface-card)] hover:bg-[var(--grey-50)]'
              }`}
            >
              <div>
                <div className="text-base font-bold text-[var(--ink)]">{session.label}</div>
                <div className="text-xs text-[var(--grey-text)] mt-0.5">
                  {session.isToday ? `${safeDailyQuestions.length} short questions · ${dailyChapterTitle}` : `Archived practice · ${session.dateIso}`}
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {session.completed ? (
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--teal-ink)] tabular-nums">
                    <CheckCircle2 className="h-4 w-4" />
                    {session.scoreLabel}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--grey-text)] group-hover:text-[var(--teal-ink)]">
                    Start <ArrowRight className="h-3.5 w-3.5 group-hover:translate-x-0.5 transition-transform" />
                  </span>
                )}
              </div>
            </button>
          ))}
        </div>
      )}

      {activeTab === 'quiz' && activeQuizId && (
        <div className="classory-card p-6 max-w-3xl space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--grey-border)] pb-4">
            <div>
              <button
                type="button"
                onClick={() => setSearchParams({ tab: 'quiz' })}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--grey-text)] hover:text-[var(--ink)] mb-1 cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Quiz dates
              </button>
              <h2 className="text-xl font-bold">
                Quiz · {activeQuizId === 'today' ? 'Today' : activeQuizId}
              </h2>
              <p className="text-xs text-[var(--grey-text)] mt-0.5">
                Daily practice · {dailyChapterTitle}
              </p>
            </div>
            {!quizResult && safeDailyQuestions.length > 0 && (
              <div className="text-xs font-semibold text-[var(--grey-text)] tabular-nums">
                Question {quizStep + 1} of {safeDailyQuestions.length}
              </div>
            )}
          </div>

          {!quizResult && safeDailyQuestions.length > 0 && (
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--grey-50)]">
              <motion.div
                className="h-full w-full origin-left bg-[var(--teal-900)]"
                initial={false}
                animate={{ scaleX: (quizStep + 1) / safeDailyQuestions.length }}
                transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
              />
            </div>
          )}

          {quizResult ? (
            <div className="space-y-5 animate-classory-enter">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-2xl font-bold tabular-nums">
                    {quizResult.score} / {quizResult.total} ({quizResult.percentage}%)
                  </div>
                  <p className="text-xs text-[var(--grey-text)]">
                    Streak updated to {quizResult.newStreakDays} days.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => openQuizSession(activeQuizId)}
                  className="classory-btn inline-flex items-center gap-1.5 rounded-xl border border-[var(--grey-border)] px-3.5 py-2 text-xs font-semibold hover:bg-[var(--grey-50)] cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Retry quiz
                </button>
              </div>
              <div className="space-y-3">
                {(Array.isArray(quizResult.feedback) ? quizResult.feedback : []).map((item, idx) => (
                  <div
                    key={item.questionId}
                    className={`rounded-2xl border p-4 text-sm ${
                      item.isCorrect
                        ? 'border-[var(--teal-500)]/30 bg-[var(--teal-surface)]'
                        : 'border-[var(--red)]/25 bg-[var(--red-50)]/60'
                    }`}
                  >
                    <div className="font-semibold">
                      {idx + 1}. {item.prompt}
                    </div>
                    <div className="mt-1 text-xs text-[var(--grey-text)]">{item.explanation}</div>
                  </div>
                ))}
              </div>
            </div>
          ) : safeDailyQuestions[quizStep] ? (
            <div className="space-y-6">
              <AnimatePresence mode="wait">
                <motion.fieldset
                  key={safeDailyQuestions[quizStep].id}
                  initial={{ opacity: 0, x: 10 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -10 }}
                  transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                  className="space-y-4"
                >
                  <legend className="text-base font-semibold leading-relaxed text-[var(--ink)]">
                    {quizStep + 1}. {safeDailyQuestions[quizStep].prompt}
                  </legend>
                  <div className="h-px bg-[var(--grey-border)]" />
                  <div className="space-y-2.5">
                    {(Array.isArray(safeDailyQuestions[quizStep].options) ? safeDailyQuestions[quizStep].options : []).map((opt, optIdx) => {
                      const selected = quizSelected[quizStep] === optIdx;
                      return (
                        <motion.button
                          key={optIdx}
                          type="button"
                          whileTap={{ scale: 0.99 }}
                          onClick={() => setQuizSelected((prev) => ({ ...prev, [quizStep]: optIdx }))}
                          className={`w-full rounded-xl border px-4 py-3 text-left text-sm transition-colors cursor-pointer flex items-center gap-3 ${
                            selected
                              ? 'border-[var(--teal-500)] bg-[var(--teal-surface)] font-semibold text-[var(--teal-ink)]'
                              : 'border-[var(--grey-border)] bg-[var(--surface-elevated)] hover:bg-[var(--grey-50)]'
                          }`}
                        >
                          <span
                            className={`h-4 w-4 rounded-full border shrink-0 flex items-center justify-center ${
                              selected ? 'border-[var(--teal-ink)]' : 'border-[var(--grey-text)]/40'
                            }`}
                          >
                            {selected && <span className="h-2.5 w-2.5 rounded-full bg-[var(--teal-ink)]" />}
                          </span>
                          <span>{opt}</span>
                        </motion.button>
                      );
                    })}
                  </div>
                </motion.fieldset>
              </AnimatePresence>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[var(--grey-border)]">
                <button
                  type="button"
                  disabled={quizStep === 0}
                  onClick={() => setQuizStep((s) => Math.max(0, s - 1))}
                  className="classory-btn rounded-xl border border-[var(--grey-border)] px-4 py-2 text-xs font-semibold text-[var(--grey-text)] disabled:opacity-40 cursor-pointer"
                >
                  Previous
                </button>

                <div className="flex items-center gap-1.5">
                  {safeDailyQuestions.map((q, idx) => (
                    <button
                      key={q.id}
                      type="button"
                      aria-label={`Jump to question ${idx + 1}`}
                      onClick={() => setQuizStep(idx)}
                      className={`classory-btn h-6 w-6 rounded-full text-[11px] font-semibold tabular-nums cursor-pointer ${
                        idx === quizStep
                          ? 'bg-[var(--teal-900)] text-white'
                          : typeof quizSelected[idx] === 'number'
                          ? 'bg-[var(--teal-surface)] text-[var(--teal-ink)]'
                          : 'bg-[var(--grey-50)] text-[var(--grey-text)]'
                      }`}
                    >
                      {idx + 1}
                    </button>
                  ))}
                </div>

                {quizStep < safeDailyQuestions.length - 1 ? (
                  <button
                    type="button"
                    onClick={() => setQuizStep((s) => Math.min(safeDailyQuestions.length - 1, s + 1))}
                    className="classory-btn rounded-xl bg-[var(--teal-900)] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
                  >
                    Next question
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={quizSubmitting || Object.keys(quizSelected).length === 0}
                    onClick={handleQuizSubmit}
                    className="classory-btn rounded-xl bg-[var(--teal-900)] px-5 py-2 text-xs font-semibold text-white disabled:opacity-40 cursor-pointer"
                  >
                    {quizSubmitting ? 'Grading…' : 'Submit quiz'}
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="text-sm text-[var(--grey-text)]">No daily questions available yet.</div>
          )}
        </div>
      )}

      {/* Grades view inside Subject */}
      {activeTab === 'grades' && (
        <div className="space-y-4">
          {subjectAttempts.length === 0 && safeQuizHistory.length === 0 ? (
            <div className="classory-card p-6 space-y-3">
              <div className="text-base font-bold">No {subject.title} grades recorded yet</div>
              <p className="text-sm text-[var(--grey-text)]">
                Complete Today&apos;s Quiz or an assigned exam in Exams to track your scores here.
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => openQuizSession('today')}
                  className="classory-btn rounded-xl bg-[var(--teal-900)] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
                >
                  Open Today&apos;s Quiz
                </button>
                <Link
                  to="/app/exams"
                  className="classory-btn rounded-xl border border-[var(--grey-border)] px-4 py-2 text-xs font-semibold"
                >
                  Go to Exams
                </Link>
              </div>
            </div>
          ) : (
            <div className="classory-card overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[var(--grey-border)] text-xs text-[var(--grey-text)]">
                  <tr>
                    <th className="px-5 py-3 font-semibold">Assessment</th>
                    <th className="px-5 py-3 font-semibold text-right">Score</th>
                    <th className="px-5 py-3 font-semibold text-right">Accuracy</th>
                    <th className="px-5 py-3 font-semibold text-right">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--grey-border)] tabular-nums">
                  {subjectAttempts.map((a) => (
                    <tr key={a.id} className="hover:bg-[var(--grey-50)]/60">
                      <td className="px-5 py-3 font-medium text-[var(--ink)]">{a.testTitle}</td>
                      <td className="px-5 py-3 text-right">
                        {a.score} / {a.maxScore}
                      </td>
                      <td className="px-5 py-3 text-right font-semibold text-[var(--teal-ink)]">
                        {a.percentage}%
                      </td>
                      <td className="px-5 py-3 text-right text-xs text-[var(--grey-text)]">
                        {(a.submittedAt || '').slice(0, 10)}
                      </td>
                    </tr>
                  ))}
                  {safeQuizHistory.map((q, idx) => (
                    <tr key={`${q.practiceDate}_${idx}`} className="hover:bg-[var(--grey-50)]/60">
                      <td className="px-5 py-3 font-medium text-[var(--ink)]">Daily Quiz · {q.chapter}</td>
                      <td className="px-5 py-3 text-right">
                        {q.score} / {q.total}
                      </td>
                      <td className="px-5 py-3 text-right font-semibold text-[var(--teal-ink)]">
                        {q.total > 0 ? Math.round((q.score / q.total) * 100) : 0}%
                      </td>
                      <td className="px-5 py-3 text-right text-xs text-[var(--grey-text)]">
                        {q.practiceDate}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
