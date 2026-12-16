import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  FileText,
  HardDrive,
  Printer,
  Save,
  Search,
  ShieldCheck,
  Sliders,
  Sparkles,
  Upload,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { classifyDriveFileForAi } from '../shared/workspaceRoles';
import type {
  DriveFileItem,
  ExamAttemptSummary,
  GeneratedTest,
  GradingReportData,
  QuestionBankItem,
  QuestionType,
} from '../shared/types';

interface DraftQuestion {
  type: QuestionType;
  prompt: string;
  options: string[];
  correctAnswer: string;
  explanation: string;
  difficulty: 'easy' | 'medium' | 'hard';
}

export const TeacherExamsPage: React.FC = () => {
  const { tenant, apiFetch } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [activeTab, setActiveTab] = useState<'generator' | 'configure' | 'grading' | 'published'>('generator');
  const [examFormat, setExamFormat] = useState<'test' | 'daily_quiz'>('test');

  // Test Generator state
  const [sourceMode, setSourceMode] = useState<'topic' | 'pdf' | 'doc' | 'slides'>('topic');
  const [classLabel, setClassLabel] = useState('Class 10A');
  const [subject, setSubject] = useState('Chemistry');
  const [chapter, setChapter] = useState('Chemical reactions');
  const [sourceMaterial, setSourceMaterial] = useState('');
  const [driveFiles, setDriveFiles] = useState<DriveFileItem[]>([]);
  const [selectedDriveIds, setSelectedDriveIds] = useState<string[]>([]);
  const [selectedTypes, setSelectedTypes] = useState<QuestionType[]>(['mcq', 'fill_blank', 'descriptive']);
  const [questionCount, setQuestionCount] = useState(4);
  const [generating, setGenerating] = useState(false);
  const [genError, setGenError] = useState('');
  const [drafts, setDrafts] = useState<DraftQuestion[]>([]);
  const [paperTitle, setPaperTitle] = useState('Unit Test · Chemical reactions');
  const [savingPaper, setSavingPaper] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState('');

  // Shared Exam Settings state
  const [durationMinutes, setDurationMinutes] = useState(30);
  const [shuffleQuestions, setShuffleQuestions] = useState(true);
  const [negativeMarkFraction, setNegativeMarkFraction] = useState(0.25);
  const [antiCheatEnabled, setAntiCheatEnabled] = useState(true);
  const [tabSwitchLimit, setTabSwitchLimit] = useState(3);
  const [startAt, setStartAt] = useState('');
  const [endAt, setEndAt] = useState('');
  const [examInstructions, setExamInstructions] = useState('');
  const [instructionsMode, setInstructionsMode] = useState<'raw' | 'split' | 'preview'>('raw');

  // Configure Exam from Question Bank state
  const [bankQuestions, setBankQuestions] = useState<QuestionBankItem[]>([]);
  const [cfgTitle, setCfgTitle] = useState('Class 11 · Combined Science Assessment');
  const [cfgClass, setCfgClass] = useState('Class 11');
  const [cfgSubject, setCfgSubject] = useState('Physics & Chemistry');
  const [cfgMarksPerQ, setCfgMarksPerQ] = useState(4);
  const [selectedBankIds, setSelectedBankIds] = useState<string[]>([]);
  const [cfgNotice, setCfgNotice] = useState('');
  const [cfgError, setCfgError] = useState('');
  const [savingCfg, setSavingCfg] = useState(false);

  // Published tests, integrity attempts & printable preview
  const [tests, setTests] = useState<GeneratedTest[]>([]);
  const [attempts, setAttempts] = useState<ExamAttemptSummary[]>([]);
  const [printTest, setPrintTest] = useState<GeneratedTest | null>(null);
  const [includeAnswerKey, setIncludeAnswerKey] = useState(false);
  const [paperSearch, setPaperSearch] = useState('');

  // Grading state
  const [gradingReport, setGradingReport] = useState<GradingReportData | null>(null);
  const [gradingId, setGradingId] = useState<string | null>(null);
  const [gradeError, setGradeError] = useState('');

  const loadTestsAndGrading = async () => {
    try {
      const [eRes, gRes, qRes, dRes] = await Promise.all([
        apiFetch<{ exams: GeneratedTest[]; attempts: ExamAttemptSummary[] }>('/api/exams'),
        apiFetch<GradingReportData>('/api/teacher/grading'),
        apiFetch<{ questions: QuestionBankItem[] }>('/api/teacher/questions'),
        apiFetch<{ files: DriveFileItem[] }>('/api/drive').catch(() => ({ files: [] })),
      ]);
      setTests(eRes.exams ?? []);
      setAttempts(eRes.attempts ?? []);
      setGradingReport(gRes);
      setDriveFiles(dRes.files ?? []);
      const qs = qRes.questions ?? [];
      setBankQuestions(qs);
      if (selectedBankIds.length === 0 && qs.length > 0) {
        setSelectedBankIds(qs.slice(0, 4).map((q) => q.id));
      }
    } catch {
      // Handled per tab
    }
  };

  useEffect(() => {
    loadTestsAndGrading();
  }, []);

  useEffect(() => {
    const tabParam = searchParams.get('tab');
    if (tabParam && ['generator', 'configure', 'grading', 'published'].includes(tabParam)) {
      setActiveTab(tabParam as 'generator' | 'configure' | 'grading' | 'published');
      const next = new URLSearchParams(searchParams);
      next.delete('tab');
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const toggleType = (t: QuestionType) => {
    setSelectedTypes((prev) =>
      prev.includes(t) ? (prev.length > 1 ? prev.filter((item) => item !== t) : prev) : [...prev, t]
    );
  };

  const handleFileImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text().catch(() => '');
    if (text && !text.startsWith('%PDF')) {
      setSourceMaterial(text.slice(0, 5000));
    } else {
      setSourceMaterial(
        `Imported material from "${file.name}" (${Math.round(file.size / 1024)} KB) for ${classLabel} ${subject} — ${chapter}.`
      );
    }
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setGenError('');
    setSaveSuccess('');
    setGenerating(true);
    try {
      const res = await apiFetch<{ drafts: DraftQuestion[] }>('/api/teacher/tests/generate', {
        method: 'POST',
        body: JSON.stringify({
          subject,
          chapter,
          classLabel,
          sourceMaterial,
          driveFileIds: selectedDriveIds,
          questionTypes: selectedTypes,
          count: questionCount,
        }),
      });
      setDrafts(res.drafts ?? []);
      setPaperTitle(`${classLabel} · ${subject} · ${chapter}`);
    } catch (err) {
      setGenError(err instanceof Error ? err.message : 'Failed to generate questions.');
    } finally {
      setGenerating(false);
    }
  };

  const updateDraftField = (idx: number, patch: Partial<DraftQuestion>) => {
    setDrafts((prev) => prev.map((d, i) => (i === idx ? { ...d, ...patch } : d)));
  };

  const handlePublishAndSave = async () => {
    if (drafts.length === 0) return;
    setSavingPaper(true);
    setGenError('');
    try {
      const res = await apiFetch<{ testId: string; tests: GeneratedTest[] }>('/api/teacher/tests', {
        method: 'POST',
        body: JSON.stringify({
          title: paperTitle,
          classLabel,
          subject,
          chapter,
          durationMinutes,
          drafts,
          settings: {
            durationMinutes,
            startAt,
            endAt,
            shuffleQuestions,
            negativeMarkFraction,
            antiCheatEnabled,
            tabSwitchLimit,
          },
        }),
      });
      setTests(res.tests ?? []);
      setSaveSuccess(`Saved ${drafts.length} questions to the school Question Bank and published "${paperTitle}".`);
      setDrafts([]);
    } catch (err) {
      setGenError(err instanceof Error ? err.message : 'Failed to save test.');
    } finally {
      setSavingPaper(false);
    }
  };

  const handleCreateConfiguredExam = async (e: React.FormEvent) => {
    e.preventDefault();
    setCfgNotice('');
    setCfgError('');
    setSavingCfg(true);
    try {
      const picked = bankQuestions.filter((q) => selectedBankIds.includes(q.id));
      const grouped = new Map<string, string[]>();
      for (const q of picked) {
        const list = grouped.get(q.subject) ?? [];
        list.push(q.id);
        grouped.set(q.subject, list);
      }
      const sections = Array.from(grouped.entries()).map(([subj, qIds], idx) => ({
        id: `sec_${idx + 1}`,
        title: `Section ${String.fromCharCode(65 + idx)} · ${subj}`,
        subject: subj,
        marksPerQuestion: cfgMarksPerQ,
        questionIds: qIds,
      }));

      const res = await apiFetch<{ exams: GeneratedTest[] }>('/api/exams', {
        method: 'POST',
        body: JSON.stringify({
          title: cfgTitle,
          classLabel: cfgClass,
          subject: cfgSubject,
          chapter: 'Configured Exam',
          durationMinutes,
          startAt,
          endAt,
          shuffleQuestions,
          negativeMarkFraction,
          antiCheatEnabled,
          tabSwitchLimit,
          instructions: examInstructions,
          sections,
        }),
      });
      setTests(res.exams ?? []);
      setCfgNotice(`Published "${cfgTitle}" with ${sections.length} section(s) and anti-cheat rules.`);
    } catch (err) {
      setCfgError(err instanceof Error ? err.message : 'Failed to publish exam.');
    } finally {
      setSavingCfg(false);
    }
  };

  const handleGradeWithAi = async (submissionId: string) => {
    setGradingId(submissionId);
    setGradeError('');
    try {
      const res = await apiFetch<{ report: GradingReportData }>('/api/teacher/grading/evaluate', {
        method: 'POST',
        body: JSON.stringify({ submissionId }),
      });
      setGradingReport(res.report);
    } catch (err) {
      setGradeError(err instanceof Error ? err.message : 'AI grading failed.');
    } finally {
      setGradingId(null);
    }
  };

  const handlePrintPaper = (test: GeneratedTest) => {
    setPrintTest(test);
    setTimeout(() => {
      window.print();
    }, 150);
  };

  return (
    <div className="space-y-6">
      {/* Header + Segmented Tabs */}
      <div className="no-print flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="eyebrow text-[var(--teal-ink)]">For Teachers · Exams &amp; Correction</p>
          <h1 className="mt-1 text-2xl font-bold sm:text-3xl">Less correction. More teaching.</h1>
        </div>

        <div className="flex flex-wrap items-center gap-1 rounded-xl border border-[var(--grey-border)] bg-[var(--surface-card)] p-1">
          {[
            { id: 'generator', label: '1. AI Test Generator' },
            { id: 'configure', label: '2. Build Exam' },
            { id: 'grading', label: 'AI Grading' },
            { id: 'published', label: `Papers & PDF (${tests.length})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id as 'generator' | 'configure' | 'grading' | 'published')}
              className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                activeTab === tab.id
                  ? 'bg-[var(--teal-900)] text-white'
                  : 'text-[var(--grey-text)] hover:text-[var(--ink)]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* 4 Summary KPI Cards */}
      <div className="no-print grid grid-cols-2 gap-4 sm:grid-cols-4">
        <div className="rounded-2xl border border-[var(--grey-border)] bg-[var(--teal-surface)] p-4">
          <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--teal-ink)]">Live Now</div>
          <div className="mt-1 text-2xl font-bold font-mono-tabular text-[var(--teal-ink)]">
            {tests.filter((t) => t.published).length}
          </div>
        </div>
        <div className="classory-card p-4">
          <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--grey-text)]">With Schedule</div>
          <div className="mt-1 text-2xl font-bold font-mono-tabular text-[var(--ink)]">
            {tests.filter((t) => Boolean(t.settings?.startAt || t.settings?.endAt)).length}
          </div>
        </div>
        <div className="classory-card p-4">
          <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--grey-text)]">Submissions</div>
          <div className="mt-1 text-2xl font-bold font-mono-tabular text-[var(--ink)]">{attempts.length}</div>
        </div>
        <div className="rounded-2xl border border-[var(--red)]/20 bg-[var(--red-50)] p-4">
          <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--red)]">Flagged Scripts</div>
          <div className="mt-1 text-2xl font-bold font-mono-tabular text-[var(--red)]">
            {attempts.filter((a) => a.tabSwitches > 0 || a.percentage < 60).length}
          </div>
        </div>
      </div>

      {!tenant?.aiEnabled && (
        <div role="alert" className="no-print rounded-2xl bg-[var(--red-50)] border border-[var(--red)]/20 p-4 text-sm text-[var(--red)] flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>AI Test Generator &amp; AI Grading are currently disabled by school admin under Branding &amp; AI.</span>
        </div>
      )}

      {/* TAB 1: AI TEST GENERATOR */}
      {activeTab === 'generator' && (
        <div className="no-print grid grid-cols-1 gap-6 lg:grid-cols-12">
          <form onSubmit={handleGenerate} className="lg:col-span-5 classory-card p-6 space-y-4">
            <div className="flex items-center gap-2">
              <span className="text-2xl font-bold text-[var(--red)]">2 min</span>
              <span className="text-sm font-semibold">Create a test paper from what you have</span>
            </div>

            <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-[var(--grey-50)] p-1">
              {[
                { id: 'test', label: 'Test' },
                { id: 'daily_quiz', label: 'Daily Quiz' },
              ].map((fmt) => (
                <button
                  key={fmt.id}
                  type="button"
                  onClick={() => {
                    const nextFmt = fmt.id as 'test' | 'daily_quiz';
                    setExamFormat(nextFmt);
                    if (nextFmt === 'daily_quiz') {
                      setDurationMinutes(10);
                      setQuestionCount(5);
                      setSelectedTypes(['mcq']);
                      setPaperTitle(`Daily Quiz · ${chapter}`);
                    } else {
                      setDurationMinutes(30);
                      setPaperTitle(`Unit Test · ${chapter}`);
                    }
                  }}
                  className={`rounded-lg py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                    examFormat === fmt.id ? 'bg-[var(--teal-900)] text-white shadow-sm' : 'text-[var(--grey-text)]'
                  }`}
                >
                  {fmt.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-4 gap-1.5 rounded-xl bg-[var(--grey-50)] p-1">
              {[
                { id: 'topic', label: 'TOPIC' },
                { id: 'pdf', label: 'PDF' },
                { id: 'doc', label: 'DOC' },
                { id: 'slides', label: 'SLIDES' },
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setSourceMode(m.id as 'topic' | 'pdf' | 'doc' | 'slides')}
                  className={`rounded-lg py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                    sourceMode === m.id ? 'bg-[var(--peach-50)] text-[var(--red)] shadow-sm' : 'text-[var(--grey-text)]'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="tg-class" className="block text-xs font-semibold mb-1">Class</label>
                <input
                  id="tg-class"
                  type="text"
                  value={classLabel}
                  onChange={(e) => setClassLabel(e.target.value)}
                  className="w-full rounded-xl border border-[var(--grey-border)] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="tg-subject" className="block text-xs font-semibold mb-1">Subject</label>
                <input
                  id="tg-subject"
                  type="text"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  className="w-full rounded-xl border border-[var(--grey-border)] px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="col-span-2">
                <label htmlFor="tg-chapter" className="block text-xs font-semibold mb-1">Topic / Chapter name</label>
                <input
                  id="tg-chapter"
                  type="text"
                  required
                  value={chapter}
                  onChange={(e) => setChapter(e.target.value)}
                  className="w-full rounded-xl border border-[var(--grey-border)] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="tg-count" className="block text-xs font-semibold mb-1">Questions</label>
                <input
                  id="tg-count"
                  type="number"
                  min={2}
                  max={10}
                  value={questionCount}
                  onChange={(e) => setQuestionCount(Number(e.target.value))}
                  className="w-full rounded-xl border border-[var(--grey-border)] px-3 py-2 text-sm tabular-nums"
                />
              </div>
            </div>

            {sourceMode !== 'topic' && (
              <div>
                <label className="block text-xs font-semibold mb-1">
                  Upload {sourceMode.toUpperCase()} or paste excerpt
                </label>
                <label className="flex items-center justify-center gap-2 rounded-xl border border-dashed border-[var(--teal-500)] bg-[var(--teal-surface)] py-2.5 text-xs font-semibold text-[var(--teal-ink)] cursor-pointer hover:opacity-90">
                  <Upload className="h-4 w-4" />
                  <span>Choose {sourceMode.toUpperCase()} / text file</span>
                  <input type="file" onChange={handleFileImport} className="sr-only" />
                </label>
              </div>
            )}

            <div>
              <label htmlFor="tg-source" className="block text-xs font-semibold mb-1">
                Lesson notes or textbook excerpt (optional)
              </label>
              <textarea
                id="tg-source"
                rows={3}
                value={sourceMaterial}
                onChange={(e) => setSourceMaterial(e.target.value)}
                placeholder="Paste chapter notes, scanned OCR text, or key formulas…"
                className="w-full rounded-xl border border-[var(--grey-border)] px-3 py-2 text-sm"
              />
            </div>

            {driveFiles.length > 0 && (
              <div>
                <div className="flex items-center gap-1.5 text-xs font-semibold mb-1.5">
                  <HardDrive className="h-3.5 w-3.5 text-[var(--teal-ink)]" />
                  <span>Ground test in Drive files ({selectedDriveIds.length} selected)</span>
                </div>
                <div className="max-h-32 overflow-y-auto space-y-1 rounded-xl border border-[var(--grey-border)] bg-[var(--grey-50)]/60 p-2">
                  {driveFiles.map((file) => {
                    const kind = classifyDriveFileForAi(file.mimeType, file.fileName);
                    const unsupported = kind === 'unsupported';
                    const checked = selectedDriveIds.includes(file.id);
                    return (
                      <label
                        key={file.id}
                        className={`flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-xs ${
                          unsupported ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer hover:bg-[var(--surface-card)]'
                        }`}
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <input
                            type="checkbox"
                            disabled={unsupported}
                            checked={checked}
                            onChange={() =>
                              setSelectedDriveIds((prev) =>
                                prev.includes(file.id) ? prev.filter((id) => id !== file.id) : [...prev, file.id]
                              )
                            }
                            className="h-3.5 w-3.5 accent-[var(--teal-900)]"
                          />
                          <span className="truncate font-medium">{file.fileName}</span>
                        </span>
                        <span className="text-[10px] uppercase text-[var(--grey-text)] shrink-0">
                          {kind}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}

            <div>
              <span className="block text-xs font-semibold mb-1.5">Question types</span>
              <div className="flex flex-wrap gap-2">
                {[
                  { id: 'mcq', label: 'MCQ' },
                  { id: 'multi_select', label: 'Multi-select' },
                  { id: 'fill_blank', label: 'Fill in the blanks' },
                  { id: 'descriptive', label: 'Descriptive' },
                ].map((qt) => {
                  const active = selectedTypes.includes(qt.id as QuestionType);
                  return (
                    <button
                      key={qt.id}
                      type="button"
                      onClick={() => toggleType(qt.id as QuestionType)}
                      className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                        active
                          ? 'border-[var(--teal-ink)] bg-[var(--teal-surface)] text-[var(--teal-ink)]'
                          : 'border-[var(--grey-border)] bg-[var(--surface-elevated)] text-[var(--grey-text)]'
                      }`}
                    >
                      {qt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {genError && (
              <div role="alert" className="rounded-xl bg-[var(--red-50)] p-3 text-xs text-[var(--red)]">
                {genError}
              </div>
            )}

            {saveSuccess && (
              <div role="status" className="rounded-xl bg-[var(--teal-surface)] p-3 text-xs font-medium text-[var(--teal-ink)] flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>{saveSuccess}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={generating || !tenant?.aiEnabled}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--teal-900)] py-3 text-sm font-semibold text-white hover:opacity-95 disabled:opacity-50 cursor-pointer"
            >
              <Sparkles className="h-4 w-4" />
              {generating ? 'Drafting paper with AI…' : 'Generate draft paper'}
            </button>
          </form>

          {/* Draft Review & Edit Panel */}
          <div className="lg:col-span-7 classory-card p-6">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--grey-border)] pb-4">
              <div>
                <h2 className="text-base font-bold">Teacher review &amp; exam rules</h2>
                <p className="text-xs text-[var(--grey-text)]">
                  Monk AI drafts; you edit questions and configure timer, negative marking &amp; anti-cheat rules.
                </p>
              </div>
              {drafts.length > 0 && (
                <button
                  type="button"
                  disabled={savingPaper}
                  onClick={handlePublishAndSave}
                  className="inline-flex items-center gap-2 rounded-xl bg-[var(--teal-900)] px-4 py-2 text-xs font-semibold text-white hover:opacity-95 cursor-pointer"
                >
                  <Save className="h-3.5 w-3.5" />
                  {savingPaper ? 'Publishing…' : 'Save to Bank & Publish'}
                </button>
              )}
            </div>

            {drafts.length === 0 ? (
              <div className="py-16 text-center max-w-sm mx-auto">
                <FileText className="mx-auto h-10 w-10 text-[var(--grey-text)]/50" />
                <h3 className="mt-3 text-sm font-semibold">No draft paper yet</h3>
                <p className="mt-1 text-xs text-[var(--grey-text)]">
                  Pick a chapter or Drive file on the left, or switch to 2. Build Exam to assemble a multi-section exam from your Question Bank.
                </p>
              </div>
            ) : (
              <div className="mt-4 space-y-4">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="sm:col-span-2">
                    <label htmlFor="paper-title" className="block text-xs font-semibold mb-1">Test title</label>
                    <input
                      id="paper-title"
                      type="text"
                      value={paperTitle}
                      onChange={(e) => setPaperTitle(e.target.value)}
                      className="w-full rounded-xl border border-[var(--grey-border)] px-3.5 py-2 text-sm font-semibold"
                    />
                  </div>
                  <div>
                    <label htmlFor="paper-dur" className="block text-xs font-semibold mb-1">Duration (min)</label>
                    <input
                      id="paper-dur"
                      type="number"
                      min={5}
                      max={180}
                      value={durationMinutes}
                      onChange={(e) => setDurationMinutes(Number(e.target.value))}
                      className="w-full rounded-xl border border-[var(--grey-border)] px-3 py-2 text-sm tabular-nums"
                    />
                  </div>
                </div>

                {drafts.map((q, idx) => (
                  <div key={idx} className="rounded-2xl border border-[var(--grey-border)] bg-[var(--surface-subtle)] p-4 space-y-2.5">
                    <div className="flex items-center justify-between text-xs font-semibold text-[var(--teal-ink)]">
                      <span>Q{idx + 1} · {q.type.toUpperCase()} · {q.difficulty}</span>
                      <button
                        type="button"
                        onClick={() => setDrafts((prev) => prev.filter((_, i) => i !== idx))}
                        className="text-[var(--red)] hover:underline cursor-pointer"
                      >
                        Remove
                      </button>
                    </div>
                    <textarea
                      rows={2}
                      value={q.prompt}
                      onChange={(e) => updateDraftField(idx, { prompt: e.target.value })}
                      className="w-full rounded-xl border border-[var(--grey-border)] bg-[var(--surface-elevated)] px-3 py-2 text-sm"
                    />
                    {q.options.length > 0 && (
                      <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 text-xs">
                        {q.options.map((opt, oIdx) => (
                          <input
                            key={oIdx}
                            type="text"
                            value={opt}
                            onChange={(e) => {
                              const nextOpts = [...q.options];
                              nextOpts[oIdx] = e.target.value;
                              updateDraftField(idx, { options: nextOpts });
                            }}
                            className="rounded-lg border border-[var(--grey-border)] bg-[var(--surface-elevated)] px-2.5 py-1.5"
                          />
                        ))}
                      </div>
                    )}
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 text-xs">
                      <div>
                        <span className="font-semibold text-[var(--grey-text)]">Answer / Rubric:</span>
                        <input
                          type="text"
                          value={q.correctAnswer}
                          onChange={(e) => updateDraftField(idx, { correctAnswer: e.target.value })}
                          className="mt-1 w-full rounded-lg border border-[var(--grey-border)] bg-[var(--surface-elevated)] px-2.5 py-1.5"
                        />
                      </div>
                      <div>
                        <span className="font-semibold text-[var(--grey-text)]">Explanation:</span>
                        <input
                          type="text"
                          value={q.explanation}
                          onChange={(e) => updateDraftField(idx, { explanation: e.target.value })}
                          className="mt-1 w-full rounded-lg border border-[var(--grey-border)] bg-[var(--surface-elevated)] px-2.5 py-1.5"
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: EXAM BUILDER WITH FULL PHASE 2 SETTINGS */}
      {activeTab === 'configure' && (
        <form onSubmit={handleCreateConfiguredExam} className="no-print grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="lg:col-span-5 classory-card p-6 space-y-4">
            <div className="flex items-center gap-2">
              <Sliders className="h-4.5 w-4.5 text-[var(--teal-ink)]" />
              <h2 className="text-base font-bold">Exam timing, marking &amp; anti-cheat</h2>
            </div>

            <div>
              <label htmlFor="cfg-title" className="block text-xs font-semibold mb-1">Exam title</label>
              <input
                id="cfg-title"
                type="text"
                required
                value={cfgTitle}
                onChange={(e) => setCfgTitle(e.target.value)}
                className="w-full rounded-xl border border-[var(--grey-border)] px-3.5 py-2 text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="cfg-class" className="block text-xs font-semibold mb-1">Class</label>
                <input
                  id="cfg-class"
                  type="text"
                  value={cfgClass}
                  onChange={(e) => setCfgClass(e.target.value)}
                  className="w-full rounded-xl border border-[var(--grey-border)] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="cfg-subject" className="block text-xs font-semibold mb-1">Subjects label</label>
                <input
                  id="cfg-subject"
                  type="text"
                  value={cfgSubject}
                  onChange={(e) => setCfgSubject(e.target.value)}
                  className="w-full rounded-xl border border-[var(--grey-border)] px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label htmlFor="cfg-dur" className="block text-xs font-semibold mb-1">Time limit (min)</label>
                <input
                  id="cfg-dur"
                  type="number"
                  min={5}
                  max={180}
                  value={durationMinutes}
                  onChange={(e) => setDurationMinutes(Number(e.target.value))}
                  className="w-full rounded-xl border border-[var(--grey-border)] px-3 py-2 text-sm tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="cfg-marks" className="block text-xs font-semibold mb-1">Marks / Q</label>
                <input
                  id="cfg-marks"
                  type="number"
                  min={1}
                  max={10}
                  value={cfgMarksPerQ}
                  onChange={(e) => setCfgMarksPerQ(Number(e.target.value))}
                  className="w-full rounded-xl border border-[var(--grey-border)] px-3 py-2 text-sm tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="cfg-neg" className="block text-xs font-semibold mb-1">Negative mark</label>
                <select
                  id="cfg-neg"
                  value={negativeMarkFraction}
                  onChange={(e) => setNegativeMarkFraction(Number(e.target.value))}
                  className="w-full rounded-xl border border-[var(--grey-border)] bg-[var(--surface-elevated)] px-2.5 py-2 text-sm"
                >
                  <option value={0}>None (0)</option>
                  <option value={0.25}>-25% (-1/4)</option>
                  <option value={0.5}>-50% (-1/2)</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-[var(--grey-50)] p-1">
              {[
                { id: 'test', label: 'Test' },
                { id: 'daily_quiz', label: 'Daily Quiz' },
              ].map((fmt) => (
                <button
                  key={fmt.id}
                  type="button"
                  onClick={() => {
                    const nextFmt = fmt.id as 'test' | 'daily_quiz';
                    setExamFormat(nextFmt);
                    if (nextFmt === 'daily_quiz') {
                      setDurationMinutes(10);
                      setNegativeMarkFraction(0);
                      setCfgTitle(`${cfgClass} · Daily Quiz`);
                    } else {
                      setDurationMinutes(30);
                      setCfgTitle(`${cfgClass} · Combined Science Assessment`);
                    }
                  }}
                  className={`rounded-lg py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                    examFormat === fmt.id ? 'bg-[var(--teal-900)] text-white shadow-sm' : 'text-[var(--grey-text)]'
                  }`}
                >
                  {fmt.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-semibold text-[var(--grey-text)] mr-1">Quick presets:</span>
              {[30, 45, 60, 90, 120, 180].map((mins) => (
                <button
                  key={mins}
                  type="button"
                  onClick={() => setDurationMinutes(mins)}
                  className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold font-mono-tabular cursor-pointer ${
                    durationMinutes === mins
                      ? 'border-[var(--teal-500)] bg-[var(--teal-surface)] text-[var(--teal-ink)]'
                      : 'border-[var(--grey-border)] bg-[var(--surface-elevated)] text-[var(--grey-text)]'
                  }`}
                >
                  {mins}m
                </button>
              ))}
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="cfg-instructions" className="text-xs font-semibold">
                  Exam Instructions
                </label>
                <div className="flex items-center gap-1 rounded-lg border border-[var(--grey-border)] bg-[var(--grey-50)] p-0.5 text-[11px]">
                  {(['raw', 'split', 'preview'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setInstructionsMode(m)}
                      className={`rounded-md px-2 py-0.5 font-semibold capitalize cursor-pointer ${
                        instructionsMode === m
                          ? 'bg-[var(--surface-elevated)] text-[var(--teal-ink)] shadow-sm'
                          : 'text-[var(--grey-text)]'
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>
              <div className={instructionsMode === 'split' ? 'grid grid-cols-1 gap-2 sm:grid-cols-2' : ''}>
                {instructionsMode !== 'preview' && (
                  <textarea
                    id="cfg-instructions"
                    rows={3}
                    value={examInstructions}
                    onChange={(e) => setExamInstructions(e.target.value)}
                    placeholder="Enter candidate guidelines, calculator policy, or section rules…"
                    className="w-full rounded-xl border border-[var(--grey-border)] px-3 py-2 text-xs leading-relaxed"
                  />
                )}
                {instructionsMode !== 'raw' && (
                  <div className="rounded-xl border border-[var(--grey-border)] bg-[var(--grey-50)] p-3 text-xs leading-relaxed text-[var(--ink)] min-h-[74px] whitespace-pre-wrap">
                    {examInstructions.trim() || 'Instructions preview will appear here.'}
                  </div>
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="cfg-start" className="block text-xs font-semibold mb-1">Scheduled start (optional)</label>
                <input
                  id="cfg-start"
                  type="datetime-local"
                  value={startAt}
                  onChange={(e) => setStartAt(e.target.value)}
                  className="w-full rounded-xl border border-[var(--grey-border)] px-2.5 py-2 text-xs"
                />
              </div>
              <div>
                <label htmlFor="cfg-end" className="block text-xs font-semibold mb-1">Scheduled end (optional)</label>
                <input
                  id="cfg-end"
                  type="datetime-local"
                  value={endAt}
                  onChange={(e) => setEndAt(e.target.value)}
                  className="w-full rounded-xl border border-[var(--grey-border)] px-2.5 py-2 text-xs"
                />
              </div>
            </div>

            <div className="space-y-2.5 rounded-2xl bg-[var(--grey-50)] p-4 text-xs">
              <label className="flex items-center justify-between gap-2 cursor-pointer">
                <span className="font-semibold">Shuffle questions per student</span>
                <input
                  type="checkbox"
                  checked={shuffleQuestions}
                  onChange={(e) => setShuffleQuestions(e.target.checked)}
                  className="h-4 w-4 accent-[var(--teal-900)]"
                />
              </label>
              <label className="flex items-center justify-between gap-2 cursor-pointer">
                <span className="font-semibold">Anti-cheat: full-screen lock &amp; tab-switch detection</span>
                <input
                  type="checkbox"
                  checked={antiCheatEnabled}
                  onChange={(e) => setAntiCheatEnabled(e.target.checked)}
                  className="h-4 w-4 accent-[var(--teal-900)]"
                />
              </label>
              {antiCheatEnabled && (
                <div className="flex items-center justify-between gap-2 pt-1">
                  <span className="text-[var(--grey-text)]">Tab switch warning limit</span>
                  <input
                    aria-label="Tab switch warning limit"
                    type="number"
                    min={1}
                    max={10}
                    value={tabSwitchLimit}
                    onChange={(e) => setTabSwitchLimit(Number(e.target.value))}
                    className="w-16 rounded-lg border border-[var(--grey-border)] bg-[var(--surface-elevated)] px-2 py-1 text-center tabular-nums"
                  />
                </div>
              )}
            </div>

            {cfgError && (
              <div role="alert" className="rounded-xl bg-[var(--red-50)] p-3 text-xs text-[var(--red)]">
                {cfgError}
              </div>
            )}
            {cfgNotice && (
              <div role="status" className="rounded-xl bg-[var(--teal-surface)] p-3 text-xs font-semibold text-[var(--teal-ink)]">
                {cfgNotice}
              </div>
            )}

            <button
              type="submit"
              disabled={savingCfg}
              className="w-full rounded-xl bg-[var(--teal-900)] py-3 text-sm font-semibold text-white hover:opacity-95 cursor-pointer"
            >
              {savingCfg ? 'Publishing exam…' : `Publish Exam (${selectedBankIds.length} questions)`}
            </button>
          </div>

          <div className="lg:col-span-7 classory-card p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold">Select Question Bank items (auto-grouped by subject section)</h2>
                <p className="text-xs text-[var(--grey-text)]">
                  Selected questions are grouped into subject sections automatically.
                </p>
              </div>
              <span className="text-xs font-bold text-[var(--teal-ink)] tabular-nums">
                {selectedBankIds.length} selected
              </span>
            </div>

            <div className="max-h-[430px] overflow-y-auto space-y-2 pr-1">
              {bankQuestions.map((q) => {
                const checked = selectedBankIds.includes(q.id);
                return (
                  <label
                    key={q.id}
                    className={`flex items-start gap-3 rounded-xl border p-3.5 text-xs cursor-pointer transition-colors ${
                      checked
                        ? 'border-[var(--teal-ink)] bg-[var(--teal-surface)]'
                        : 'border-[var(--grey-border)] bg-[var(--surface-elevated)]'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setSelectedBankIds((prev) =>
                          prev.includes(q.id) ? prev.filter((id) => id !== q.id) : [...prev, q.id]
                        )
                      }
                      className="mt-0.5 h-4 w-4 accent-[var(--teal-900)]"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold text-[var(--teal-ink)]">
                        {q.subject} · {q.chapter} · {q.difficulty}
                      </div>
                      <div className="mt-0.5 font-medium text-[var(--ink)]">{q.prompt}</div>
                    </div>
                  </label>
                );
              })}
            </div>
          </div>
        </form>
      )}

      {/* TAB 3: AI GRADING & POST-TEST REPORT */}
      {activeTab === 'grading' && gradingReport && (
        <div className="no-print space-y-6">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="lg:col-span-5 classory-card p-6">
              <div className="text-3xl font-bold text-[var(--teal-ink)]">0 weekends</div>
              <div className="mt-1 text-base font-semibold">Post-test report before next class</div>

              <div className="mt-5 rounded-2xl bg-[var(--surface-subtle)] border border-[var(--grey-border)] p-4">
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span>
                    {gradingReport.classLabel} · {gradingReport.subject} · {gradingReport.testTitle}
                  </span>
                  <span className="tabular-nums text-[var(--grey-text)]">avg {gradingReport.avgPercent}%</span>
                </div>

                <div className="mt-4 space-y-3.5 text-xs">
                  {gradingReport.chapters.map((ch) => (
                    <div key={ch.chapter}>
                      <div className="flex justify-between font-medium">
                        <span>
                          {ch.chapter}{' '}
                          {ch.reteach && <strong className="text-[var(--red)]">· reteach</strong>}
                        </span>
                        <span className={`font-semibold tabular-nums ${ch.reteach ? 'text-[var(--red)]' : ''}`}>
                          {ch.percent}%
                        </span>
                      </div>
                      <div className="mt-1.5 h-2 rounded-full bg-[var(--surface-card)]">
                        <div
                          className="h-2 rounded-full"
                          style={{
                            width: `${ch.percent}%`,
                            backgroundColor: ch.reteach ? 'var(--red)' : 'var(--teal-500)',
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="lg:col-span-7 classory-card p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold">Written answer scripts</h2>
                <span className="text-xs text-[var(--grey-text)]">AI grades against teacher rubric</span>
              </div>

              {gradeError && (
                <div role="alert" className="rounded-xl bg-[var(--red-50)] p-3 text-xs text-[var(--red)]">
                  {gradeError}
                </div>
              )}

              <div className="space-y-3">
                {gradingReport.submissions.map((sub) => (
                  <div key={sub.id} className="rounded-2xl border border-[var(--grey-border)] p-4 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-sm font-bold">{sub.studentName}</span>
                      {sub.gradedBy === 'ai' ? (
                        <span className="rounded-lg bg-[var(--teal-surface)] px-2.5 py-1 text-xs font-bold text-[var(--teal-ink)] tabular-nums">
                          {sub.awardedMarks} / {sub.maxMarks} marks
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={gradingId === sub.id || !tenant?.aiEnabled}
                          onClick={() => handleGradeWithAi(sub.id)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--teal-900)] px-3 py-1.5 text-xs font-semibold text-white hover:opacity-95 disabled:opacity-50 cursor-pointer"
                        >
                          <Bot className="h-3.5 w-3.5" />
                          {gradingId === sub.id ? 'Grading…' : 'Grade with AI'}
                        </button>
                      )}
                    </div>
                    <p className="text-xs font-medium text-[var(--grey-text)]">{sub.questionPrompt}</p>
                    <p className="rounded-xl bg-[var(--grey-50)] p-3 text-xs text-[var(--ink)]">
                      “{sub.studentAnswer}”
                    </p>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="text-[var(--grey-text)]">{sub.feedback}</span>
                      <span className="font-semibold text-[var(--red)]">{sub.conceptGap}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: PUBLISHED EXAMS, INTEGRITY SUMMARY & PRINTABLE PDF EXPORT */}
      {activeTab === 'published' && (
        <div className="no-print space-y-6">
          <div className="classory-card p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex-1 min-w-[220px] max-w-sm">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[var(--grey-text)]" />
              <input
                type="search"
                value={paperSearch}
                onChange={(e) => setPaperSearch(e.target.value)}
                placeholder="Search papers by title, subject, or class…"
                aria-label="Search published papers"
                className="w-full rounded-xl border border-[var(--grey-border)] bg-[var(--surface-elevated)] pl-9 pr-3 py-2 text-xs"
              />
            </div>
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--ink)] cursor-pointer">
              <input
                type="checkbox"
                checked={includeAnswerKey}
                onChange={(e) => setIncludeAnswerKey(e.target.checked)}
                className="h-4 w-4 accent-[var(--teal-900)]"
              />
              <span>Include Answer Key (Teacher Copy)</span>
            </label>
          </div>

          <div className="space-y-4">
            {tests
              .filter((t) => {
                const q = paperSearch.trim().toLowerCase();
                if (!q) return true;
                return (
                  t.title.toLowerCase().includes(q) ||
                  t.subject.toLowerCase().includes(q) ||
                  t.classLabel.toLowerCase().includes(q)
                );
              })
              .map((test) => {
                const s = test.settings;
                return (
                  <div key={test.id} className="classory-card p-5 flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <h3 className="text-base font-bold">{test.title}</h3>
                      <p className="text-xs text-[var(--grey-text)] mt-0.5">
                        {test.classLabel} · {test.subject} · {test.questions.length} questions · {test.durationMinutes} min
                        {s?.negativeMarkFraction ? ` · -${Math.round(s.negativeMarkFraction * 100)}% negative` : ''}
                        {s?.shuffleQuestions ? ' · Shuffled' : ''}
                        {s?.antiCheatEnabled ? ' · Tab-switch lock' : ''}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handlePrintPaper(test)}
                      className="inline-flex items-center gap-2 rounded-xl border border-[var(--grey-border)] bg-[var(--surface-elevated)] px-4 py-2 text-xs font-semibold text-[var(--ink)] hover:bg-[var(--grey-50)] whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Printer className="h-4 w-4 text-[var(--teal-ink)]" />
                      Export printable PDF
                    </button>
                  </div>
                );
              })}
          </div>

          <div className="classory-card p-6 space-y-3">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4.5 w-4.5 text-[var(--teal-ink)]" />
              <h2 className="text-base font-bold">Recent student exam submissions &amp; integrity</h2>
            </div>
            <div className="space-y-2">
              {attempts.slice(0, 6).map((att) => (
                <div
                  key={att.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[var(--grey-50)] px-4 py-2.5 text-xs"
                >
                  <div>
                    <strong>{att.studentName}</strong> · {att.testTitle}
                  </div>
                  <div className="flex items-center gap-4 tabular-nums">
                    <span className={att.tabSwitches > 0 ? 'font-bold text-[var(--red)]' : 'text-[var(--grey-text)]'}>
                      {att.tabSwitches} tab switches
                    </span>
                    <span className="font-bold text-[var(--teal-ink)]">
                      {att.score}/{att.maxScore} ({att.percentage}%)
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Printable PDF Sheet */}
      {printTest && (
        <div className="print-only-sheet hidden print:block p-8 bg-white text-black">
          <div className="border-b-2 border-black pb-4 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              {tenant?.logoUrl && (
                <img src={tenant.logoUrl} alt={tenant.name} className="h-10 w-10 object-contain" />
              )}
              <div>
                <h1 className="text-xl font-bold">{tenant?.name}</h1>
                <p className="text-sm font-medium">
                  {printTest.title} · {printTest.classLabel}
                </p>
              </div>
            </div>
            <div className="text-right text-xs space-y-0.5">
              <div>Subject: {printTest.subject}</div>
              <div>Duration: {printTest.durationMinutes} mins</div>
              <div>
                Max Marks:{' '}
                {printTest.settings?.sections.reduce(
                  (acc, s) => acc + s.questionIds.length * s.marksPerQuestion,
                  0
                ) || printTest.questions.length * 4}
              </div>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-4 border border-gray-400 p-3 text-xs">
            <div>Student Name: ________________________________</div>
            <div>Roll No / Section: ____________________________</div>
          </div>

          <div className="mt-3 text-xs text-gray-700 border-b border-gray-300 pb-3 space-y-1">
            <div>
              <strong>Instructions:</strong> Answer all {printTest.questions.length} questions carefully.
              {printTest.settings?.negativeMarkFraction
                ? ` Negative marking applies: -${Math.round(printTest.settings.negativeMarkFraction * 100)}% per wrong answer.`
                : ' No negative marking applies.'}
            </div>
            {printTest.settings?.instructions && (
              <div className="whitespace-pre-wrap text-gray-800">{printTest.settings.instructions}</div>
            )}
          </div>

          <ol className="mt-5 space-y-5 text-sm">
            {printTest.questions.map((q, idx) => (
              <li key={q.id}>
                <div className="flex items-start justify-between gap-4 font-semibold">
                  <span>
                    {idx + 1}. {q.prompt}
                  </span>
                  <span className="text-xs font-normal text-gray-600 whitespace-nowrap">
                    [{q.type.toUpperCase()}]
                  </span>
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

          {includeAnswerKey && (
            <div className="mt-10 border-t-2 border-black pt-6 break-before-page">
              <h2 className="text-base font-bold uppercase tracking-wide">Teacher Copy · Answer Key &amp; Rubric</h2>
              <ol className="mt-4 space-y-2.5 text-xs">
                {printTest.questions.map((q, idx) => (
                  <li key={`key_${q.id}`}>
                    <strong>Q{idx + 1}:</strong> {q.correctAnswer}
                    {q.explanation ? <span className="text-gray-600"> — {q.explanation}</span> : null}
                  </li>
                ))}
              </ol>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
