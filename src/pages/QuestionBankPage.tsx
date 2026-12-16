import React, { useEffect, useState } from 'react';
import { CheckCircle2, Eye, Pencil, Plus, Search, Trash2, X, XCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import type { DifficultyLevel, QuestionBankItem, QuestionType } from '../shared/types';

export const QuestionBankPage: React.FC = () => {
  const { user, apiFetch } = useAuth();
  const isStaff = user?.role === 'teacher' || user?.role === 'principal' || user?.role === 'correspondent';

  const [questions, setQuestions] = useState<QuestionBankItem[]>([]);
  const [search, setSearch] = useState('');
  const [subjectFilter, setSubjectFilter] = useState('All');
  const [difficultyFilter, setDifficultyFilter] = useState<'All' | DifficultyLevel>('All');
  const [typeFilter, setTypeFilter] = useState<'All' | QuestionType>('All');
  const [chapterFilter, setChapterFilter] = useState('All');

  // Student self-practice state
  const [practicePicks, setPracticePicks] = useState<Record<string, string>>({});
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});

  const [showAdd, setShowAdd] = useState(false);
  const [subject, setSubject] = useState('Chemistry');
  const [chapter, setChapter] = useState('Chemical reactions');
  const [difficulty, setDifficulty] = useState<DifficultyLevel>('medium');
  const [type, setType] = useState<QuestionType>('mcq');
  const [prompt, setPrompt] = useState('');
  const [optionsText, setOptionsText] = useState('Option A\nOption B\nOption C\nOption D');
  const [correctAnswer, setCorrectAnswer] = useState('Option A');
  const [explanation, setExplanation] = useState('');

  // Inline Edit State
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<{
    subject: string;
    chapter: string;
    difficulty: DifficultyLevel;
    type: QuestionType;
    yearTag: string;
    prompt: string;
    optionsText: string;
    correctAnswer: string;
    explanation: string;
  } | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);

  const loadQuestions = async () => {
    const endpoint = isStaff ? '/api/teacher/questions' : '/api/student/questions';
    const res = await apiFetch<{ questions: QuestionBankItem[] }>(endpoint);
    setQuestions(res.questions ?? []);
  };

  useEffect(() => {
    loadQuestions().catch(() => {});
  }, [isStaff]);

  const subjects = ['All', ...Array.from(new Set(questions.map((q) => q.subject)))];
  const chapters = ['All', ...Array.from(new Set(questions.map((q) => q.chapter)))];

  const filtered = questions.filter((q) => {
    const matchesSubject = subjectFilter === 'All' || q.subject === subjectFilter;
    const matchesDifficulty = difficultyFilter === 'All' || q.difficulty === difficultyFilter;
    const matchesType = typeFilter === 'All' || q.type === typeFilter;
    const matchesChapter = chapterFilter === 'All' || q.chapter === chapterFilter;
    const matchesSearch =
      !search.trim() ||
      q.prompt.toLowerCase().includes(search.toLowerCase()) ||
      q.chapter.toLowerCase().includes(search.toLowerCase()) ||
      q.subject.toLowerCase().includes(search.toLowerCase());
    return matchesSubject && matchesDifficulty && matchesType && matchesChapter && matchesSearch;
  });

  const handleAddQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    const options =
      type === 'mcq' || type === 'multi_select'
        ? optionsText
            .split('\n')
            .map((s) => s.trim())
            .filter(Boolean)
        : [];
    const res = await apiFetch<{ questions: QuestionBankItem[] }>('/api/teacher/questions', {
      method: 'POST',
      body: JSON.stringify({
        subject,
        chapter,
        difficulty,
        yearTag: '2026 School Bank',
        type,
        prompt,
        options,
        correctAnswer,
        explanation,
      }),
    });
    setQuestions(res.questions ?? []);
    setPrompt('');
    setExplanation('');
    setShowAdd(false);
  };

  const startEdit = (q: QuestionBankItem) => {
    setEditingId(q.id);
    setEditDraft({
      subject: q.subject,
      chapter: q.chapter,
      difficulty: q.difficulty,
      type: q.type,
      yearTag: q.yearTag,
      prompt: q.prompt,
      optionsText: q.options.join('\n'),
      correctAnswer: q.correctAnswer,
      explanation: q.explanation,
    });
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingId || !editDraft) return;
    setSavingEdit(true);
    try {
      const options =
        editDraft.type === 'mcq' || editDraft.type === 'multi_select'
          ? editDraft.optionsText
              .split('\n')
              .map((s) => s.trim())
              .filter(Boolean)
          : [];
      const res = await apiFetch<{ questions: QuestionBankItem[] }>(`/api/teacher/questions/${editingId}`, {
        method: 'PUT',
        body: JSON.stringify({
          subject: editDraft.subject,
          chapter: editDraft.chapter,
          difficulty: editDraft.difficulty,
          type: editDraft.type,
          yearTag: editDraft.yearTag,
          prompt: editDraft.prompt,
          options,
          correctAnswer: editDraft.correctAnswer,
          explanation: editDraft.explanation,
        }),
      });
      setQuestions(res.questions ?? []);
      setEditingId(null);
      setEditDraft(null);
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDelete = async (id: string) => {
    await apiFetch(`/api/teacher/questions/${id}`, { method: 'DELETE' });
    setQuestions((prev) => prev.filter((q) => q.id !== id));
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="eyebrow text-[var(--teal-ink)]">
            {isStaff ? 'School Question Bank' : 'Practice Question Bank'}
          </p>
          <h1 className="mt-1 text-2xl font-bold sm:text-3xl">
            {isStaff ? 'Reusable questions' : 'Practice questions'} ({filtered.length} of {questions.length})
          </h1>
        </div>

        {isStaff && (
          <button
            type="button"
            onClick={() => setShowAdd((v) => !v)}
            className="classory-btn inline-flex items-center gap-2 rounded-xl bg-[var(--teal-900)] px-4 py-2.5 text-xs font-semibold text-white hover:opacity-95 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            Add question
          </button>
        )}
      </div>

      {isStaff && showAdd && (
        <form onSubmit={handleAddQuestion} className="classory-card p-6 space-y-4">
          <h2 className="text-base font-bold">New question bank entry</h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
            <input
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Subject"
              className="rounded-xl border border-[var(--grey-border)] px-3 py-2 text-sm"
            />
            <input
              type="text"
              value={chapter}
              onChange={(e) => setChapter(e.target.value)}
              placeholder="Chapter"
              className="rounded-xl border border-[var(--grey-border)] px-3 py-2 text-sm"
            />
            <select
              aria-label="New question difficulty"
              value={difficulty}
              onChange={(e) => setDifficulty(e.target.value as DifficultyLevel)}
              className="rounded-xl border border-[var(--grey-border)] bg-[var(--surface-elevated)] px-3 py-2 text-sm"
            >
              <option value="easy">Easy</option>
              <option value="medium">Medium</option>
              <option value="hard">Hard</option>
            </select>
            <select
              aria-label="New question type"
              value={type}
              onChange={(e) => setType(e.target.value as QuestionType)}
              className="rounded-xl border border-[var(--grey-border)] bg-[var(--surface-elevated)] px-3 py-2 text-sm"
            >
              <option value="mcq">MCQ</option>
              <option value="multi_select">Multi-select</option>
              <option value="fill_blank">Fill in the blank</option>
              <option value="descriptive">Descriptive</option>
            </select>
          </div>

          <textarea
            rows={2}
            required
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Question prompt…"
            className="w-full rounded-xl border border-[var(--grey-border)] px-3.5 py-2 text-sm"
          />

          {(type === 'mcq' || type === 'multi_select') && (
            <textarea
              rows={3}
              value={optionsText}
              onChange={(e) => setOptionsText(e.target.value)}
              placeholder="One option per line"
              className="w-full rounded-xl border border-[var(--grey-border)] px-3.5 py-2 text-sm"
            />
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <input
              type="text"
              required
              value={correctAnswer}
              onChange={(e) => setCorrectAnswer(e.target.value)}
              placeholder="Correct answer or rubric"
              className="rounded-xl border border-[var(--grey-border)] px-3.5 py-2 text-sm"
            />
            <input
              type="text"
              value={explanation}
              onChange={(e) => setExplanation(e.target.value)}
              placeholder="Step-by-step explanation"
              className="rounded-xl border border-[var(--grey-border)] px-3.5 py-2 text-sm"
            />
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAdd(false)}
              className="classory-btn rounded-xl border border-[var(--grey-border)] px-4 py-2 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="classory-btn rounded-xl bg-[var(--teal-900)] px-5 py-2 text-xs font-semibold text-white whitespace-nowrap shrink-0 cursor-pointer"
            >
              Save to Question Bank
            </button>
          </div>
        </form>
      )}

      {/* Search + Multi-Facet Filters */}
      <div className="classory-card p-4 space-y-3">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
          <div className="relative md:col-span-5">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--grey-text)]" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by topic, chapter, or question…"
              className="w-full rounded-xl border border-[var(--grey-border)] bg-[var(--surface-elevated)] pl-10 pr-4 py-2 text-sm"
            />
          </div>

          <select
            aria-label="Filter by chapter"
            value={chapterFilter}
            onChange={(e) => setChapterFilter(e.target.value)}
            className="md:col-span-3 rounded-xl border border-[var(--grey-border)] bg-[var(--surface-elevated)] px-3 py-2 text-sm"
          >
            {chapters.map((ch) => (
              <option key={ch} value={ch}>
                {ch === 'All' ? 'All chapters' : ch}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by difficulty"
            value={difficultyFilter}
            onChange={(e) => setDifficultyFilter(e.target.value as 'All' | DifficultyLevel)}
            className="md:col-span-2 rounded-xl border border-[var(--grey-border)] bg-[var(--surface-elevated)] px-3 py-2 text-sm"
          >
            <option value="All">All difficulty</option>
            <option value="easy">Easy</option>
            <option value="medium">Medium</option>
            <option value="hard">Hard</option>
          </select>

          <select
            aria-label="Filter by question type"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as 'All' | QuestionType)}
            className="md:col-span-2 rounded-xl border border-[var(--grey-border)] bg-[var(--surface-elevated)] px-3 py-2 text-sm"
          >
            <option value="All">All types</option>
            <option value="mcq">MCQ</option>
            <option value="multi_select">Multi-select</option>
            <option value="fill_blank">Fill blank</option>
            <option value="descriptive">Descriptive</option>
          </select>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {subjects.map((sub) => (
            <button
              key={sub}
              type="button"
              onClick={() => setSubjectFilter(sub)}
              className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold cursor-pointer ${
                subjectFilter === sub
                  ? 'bg-[var(--teal-900)] text-white'
                  : 'bg-[var(--grey-50)] border border-[var(--grey-border)] text-[var(--grey-text)]'
              }`}
            >
              {sub}
            </button>
          ))}
        </div>
      </div>

      {/* Question List with Inline Edit */}
      <div className="space-y-3">
        {filtered.map((q) => {
          const isEditing = isStaff && editingId === q.id && editDraft;
          if (isEditing && editDraft) {
            return (
              <form key={q.id} onSubmit={handleSaveEdit} className="classory-card p-5 space-y-3 border-[var(--teal-900)]">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-[var(--teal-ink)]">
                    Editing question
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingId(null);
                      setEditDraft(null);
                    }}
                    aria-label="Cancel editing"
                    className="rounded-lg p-1 text-[var(--grey-text)] hover:bg-[var(--grey-50)] cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-4">
                  <input
                    type="text"
                    value={editDraft.subject}
                    onChange={(e) => setEditDraft({ ...editDraft, subject: e.target.value })}
                    placeholder="Subject"
                    className="rounded-xl border border-[var(--grey-border)] px-3 py-2 text-xs font-medium"
                  />
                  <input
                    type="text"
                    value={editDraft.chapter}
                    onChange={(e) => setEditDraft({ ...editDraft, chapter: e.target.value })}
                    placeholder="Chapter"
                    className="rounded-xl border border-[var(--grey-border)] px-3 py-2 text-xs font-medium"
                  />
                  <select
                    aria-label="Edit difficulty"
                    value={editDraft.difficulty}
                    onChange={(e) => setEditDraft({ ...editDraft, difficulty: e.target.value as DifficultyLevel })}
                    className="rounded-xl border border-[var(--grey-border)] bg-[var(--surface-elevated)] px-3 py-2 text-xs font-medium"
                  >
                    <option value="easy">Easy</option>
                    <option value="medium">Medium</option>
                    <option value="hard">Hard</option>
                  </select>
                  <input
                    type="text"
                    value={editDraft.yearTag}
                    onChange={(e) => setEditDraft({ ...editDraft, yearTag: e.target.value })}
                    placeholder="Year tag"
                    className="rounded-xl border border-[var(--grey-border)] px-3 py-2 text-xs font-medium"
                  />
                </div>

                <textarea
                  rows={2}
                  required
                  value={editDraft.prompt}
                  onChange={(e) => setEditDraft({ ...editDraft, prompt: e.target.value })}
                  className="w-full rounded-xl border border-[var(--grey-border)] px-3 py-2 text-sm"
                />

                {(editDraft.type === 'mcq' || editDraft.type === 'multi_select') && (
                  <textarea
                    rows={3}
                    value={editDraft.optionsText}
                    onChange={(e) => setEditDraft({ ...editDraft, optionsText: e.target.value })}
                    placeholder="One option per line"
                    className="w-full rounded-xl border border-[var(--grey-border)] px-3 py-2 text-xs"
                  />
                )}

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <input
                    type="text"
                    required
                    value={editDraft.correctAnswer}
                    onChange={(e) => setEditDraft({ ...editDraft, correctAnswer: e.target.value })}
                    placeholder="Correct answer"
                    className="rounded-xl border border-[var(--grey-border)] px-3 py-2 text-xs"
                  />
                  <input
                    type="text"
                    value={editDraft.explanation}
                    onChange={(e) => setEditDraft({ ...editDraft, explanation: e.target.value })}
                    placeholder="Explanation"
                    className="rounded-xl border border-[var(--grey-border)] px-3 py-2 text-xs"
                  />
                </div>

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingId(null);
                      setEditDraft(null);
                    }}
                    className="rounded-xl border border-[var(--grey-border)] px-3.5 py-2 text-xs font-semibold cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingEdit}
                    className="rounded-xl bg-[var(--teal-900)] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
                  >
                    {savingEdit ? 'Saving…' : 'Save changes'}
                  </button>
                </div>
              </form>
            );
          }

          const pickedOpt = practicePicks[q.id];
          const revealed = Boolean(revealedIds[q.id]);

          return (
            <div key={q.id} className="classory-card p-5 space-y-3">
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-1.5 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--grey-text)]">
                    <span className="font-semibold text-[var(--teal-ink)]">{q.subject}</span>
                    <span>·</span>
                    <span>{q.chapter}</span>
                    <span>·</span>
                    <span className="uppercase">{q.type.replace('_', ' ')}</span>
                    <span>·</span>
                    <span className="capitalize">{q.difficulty}</span>
                    <span>·</span>
                    <span>{q.yearTag}</span>
                  </div>
                  <div className="text-sm font-semibold text-[var(--ink)]">{q.prompt}</div>
                  {isStaff && (
                    <div className="text-xs text-[var(--grey-text)]">
                      Answer: <strong className="text-[var(--teal-ink)]">{q.correctAnswer}</strong>
                    </div>
                  )}
                </div>

                {isStaff && (
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => startEdit(q)}
                      aria-label={`Edit question ${q.prompt.slice(0, 24)}`}
                      className="rounded-lg p-2 text-[var(--grey-text)] hover:bg-[var(--teal-surface)] hover:text-[var(--teal-ink)] cursor-pointer"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(q.id)}
                      aria-label={`Delete question ${q.prompt.slice(0, 24)}`}
                      className="rounded-lg p-2 text-[var(--grey-text)] hover:bg-[var(--red-50)] hover:text-[var(--red)] cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                )}
              </div>

              {!isStaff && (
                <div className="space-y-2.5 pt-1">
                  {q.options.length > 0 && (
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {q.options.map((opt, oi) => {
                        const selected = pickedOpt === opt;
                        const isRight = opt.trim().toLowerCase() === q.correctAnswer.trim().toLowerCase();
                        return (
                          <button
                            key={oi}
                            type="button"
                            onClick={() => setPracticePicks((prev) => ({ ...prev, [q.id]: opt }))}
                            className={`min-h-[40px] rounded-xl border px-3 py-2 text-left text-xs font-medium cursor-pointer flex items-center justify-between gap-2 ${
                              revealed
                                ? isRight
                                  ? 'border-[var(--teal-500)] bg-[var(--teal-surface)] text-[var(--teal-ink)] font-semibold'
                                  : selected
                                  ? 'border-[var(--red)] bg-[var(--red-50)] text-[var(--red)]'
                                  : 'border-[var(--grey-border)] text-[var(--grey-text)]'
                                : selected
                                ? 'border-[var(--teal-ink)] bg-[var(--teal-surface)] text-[var(--teal-ink)] font-semibold'
                                : 'border-[var(--grey-border)] hover:bg-[var(--grey-50)]'
                            }`}
                          >
                            <span>{opt}</span>
                            {revealed && isRight && <CheckCircle2 className="h-4 w-4 text-[var(--teal-ink)] shrink-0" />}
                            {revealed && !isRight && selected && <XCircle className="h-4 w-4 text-[var(--red)] shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setRevealedIds((prev) => ({ ...prev, [q.id]: !prev[q.id] }))}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--grey-border)] px-3 py-1.5 text-xs font-semibold text-[var(--teal-ink)] hover:bg-[var(--teal-surface)] cursor-pointer"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      {revealed ? 'Hide answer & explanation' : 'Check answer & explanation'}
                    </button>
                  </div>

                  {revealed && (
                    <div className="rounded-xl bg-[var(--teal-surface)]/60 p-3 text-xs space-y-1">
                      <div>
                        <strong>Correct answer:</strong>{' '}
                        <span className="text-[var(--teal-ink)] font-semibold">{q.correctAnswer}</span>
                      </div>
                      {q.explanation && (
                        <div className="text-[var(--grey-text)]">{q.explanation}</div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}

        {filtered.length === 0 && (
          <div className="classory-card p-8 text-center text-sm text-[var(--grey-text)]">
            No questions match those filters. Clear a filter or add a new question above.
          </div>
        )}
      </div>
    </div>
  );
};
