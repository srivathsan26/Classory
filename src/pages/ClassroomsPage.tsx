import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { motion } from 'motion/react';
import {
  ArrowRight,
  Atom,
  BookOpen,
  Compass,
  Dna,
  FilePlus2,
  FlaskConical,
  Link2,
  MessageSquare,
  Plus,
  Upload,
  Users,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { SubjectWorkspace } from '../components/SubjectWorkspace';
import { getSubjectDescriptor, SUBJECT_CATALOG } from '../shared/classroomWorkspace';
import type { PyqQuestionLike, SubjectKey } from '../shared/classroomWorkspace';
import type {
  ClassroomPost,
  CsvImportSummary,
  ExamAttemptSummary,
  LessonNote,
  PracticeQuestion,
  PracticeSubmissionResult,
  UserProfile,
} from '../shared/types';

interface ClassroomsApiPayload {
  posts: ClassroomPost[];
  lessons: LessonNote[];
  pyqQuestions?: PyqQuestionLike[];
  quizHistory?: Array<{ practiceDate: string; chapter: string; score: number; total: number }>;
  examAttempts?: ExamAttemptSummary[];
}

interface HomePracticeSeed {
  chapterTitle: string;
  questions: PracticeQuestion[];
}

function getSubjectIcon(key: SubjectKey) {
  if (key === 'physics') return Atom;
  if (key === 'chemistry') return FlaskConical;
  if (key === 'maths') return Compass;
  return Dna;
}

export const ClassroomsPage: React.FC = () => {
  const { user, apiFetch, refreshUser } = useAuth();
  const { subjectKey } = useParams<{ subjectKey?: string }>();
  const activeSubject = getSubjectDescriptor(subjectKey);

  const [posts, setPosts] = useState<ClassroomPost[]>([]);
  const [lessons, setLessons] = useState<LessonNote[]>([]);
  const [pyqQuestions, setPyqQuestions] = useState<PyqQuestionLike[]>([]);
  const [quizHistory, setQuizHistory] = useState<NonNullable<ClassroomsApiPayload['quizHistory']>>([]);
  const [examAttempts, setExamAttempts] = useState<ExamAttemptSummary[]>([]);
  const [dailyPractice, setDailyPractice] = useState<HomePracticeSeed>({
    chapterTitle: 'Chemical reactions',
    questions: [],
  });

  const [students, setStudents] = useState<UserProfile[]>([]);
  const [filterKind, setFilterKind] = useState<'all' | 'announcement' | 'assignment' | 'doubt'>('all');

  // New post form
  const [showPostForm, setShowPostForm] = useState(false);
  const [postKind, setPostKind] = useState<'announcement' | 'assignment' | 'doubt'>('announcement');
  const [postTitle, setPostTitle] = useState('');
  const [postBody, setPostBody] = useState('');

  // Import lesson note form (for teachers/principals)
  const [showLessonForm, setShowLessonForm] = useState(false);
  const [lessonSubject, setLessonSubject] = useState('Physics');
  const [lessonChapter, setLessonChapter] = useState('Motion under Gravity');
  const [lessonTitle, setLessonTitle] = useState('');
  const [lessonContent, setLessonContent] = useState('');
  const [lessonStatus, setLessonStatus] = useState('');

  // Roster CSV import & Parent link state (staff only)
  const [showRosterPanel, setShowRosterPanel] = useState(false);
  const [csvText, setCsvText] = useState('name,email,phone,classLabel,parentEmail\n');
  const [importSummary, setImportSummary] = useState<CsvImportSummary | null>(null);
  const [linkStudentId, setLinkStudentId] = useState('');
  const [linkParentName, setLinkParentName] = useState('');
  const [linkParentEmail, setLinkParentEmail] = useState('');
  const [linkParentPhone, setLinkParentPhone] = useState('');
  const [rosterStatus, setRosterStatus] = useState('');
  const [rosterError, setRosterError] = useState('');

  const isStaff = user?.role === 'teacher' || user?.role === 'principal' || user?.role === 'correspondent';

  const loadData = async () => {
    const [res, homeRes] = await Promise.all([
      apiFetch<ClassroomsApiPayload>('/api/classrooms'),
      apiFetch<HomePracticeSeed>('/api/student/home').catch(() => ({
        chapterTitle: 'Chemical reactions',
        questions: [],
      })),
    ]);
    setPosts(res.posts ?? []);
    setLessons(res.lessons ?? []);
    setPyqQuestions(res.pyqQuestions ?? []);
    setQuizHistory(res.quizHistory ?? []);
    setExamAttempts(res.examAttempts ?? []);
    setDailyPractice({
      chapterTitle: homeRes.chapterTitle || 'Chemical reactions',
      questions: homeRes.questions ?? [],
    });

    if (isStaff) {
      const stuRes = await apiFetch<{ students: UserProfile[] }>('/api/teacher/students');
      const list = stuRes.students ?? [];
      setStudents(list);
      if (list.length > 0 && !linkStudentId) {
        setLinkStudentId(list[0].id);
      }
    }
  };

  useEffect(() => {
    loadData().catch(() => {});
  }, []);

  const handleCreatePost = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await apiFetch<{ posts: ClassroomPost[] }>('/api/classrooms/posts', {
      method: 'POST',
      body: JSON.stringify({
        classLabel: user?.classLabel || 'Class 11',
        subject: activeSubject?.title || 'Science',
        kind: postKind,
        title: postTitle,
        body: postBody,
      }),
    });
    setPosts(res.posts ?? []);
    setPostTitle('');
    setPostBody('');
    setShowPostForm(false);
  };

  const handleImportLesson = async (e: React.FormEvent) => {
    e.preventDefault();
    setLessonStatus('');
    const res = await apiFetch<{ lessons: LessonNote[] }>('/api/teacher/lessons', {
      method: 'POST',
      body: JSON.stringify({
        subject: lessonSubject,
        chapter: lessonChapter,
        classLabel: 'Class 11',
        title: lessonTitle,
        content: lessonContent,
      }),
    });
    setLessons(res.lessons ?? []);
    setLessonTitle('');
    setLessonContent('');
    setShowLessonForm(false);
    setLessonStatus('Lesson note imported! Available inside Materials & Clay AI.');
  };

  const handleCsvFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setCsvText(reader.result);
      }
    };
    reader.readAsText(file);
  };

  const handleImportCsv = async (e: React.FormEvent) => {
    e.preventDefault();
    setRosterError('');
    setRosterStatus('');
    try {
      const summary = await apiFetch<CsvImportSummary>('/api/teacher/students/import', {
        method: 'POST',
        body: JSON.stringify({ csv: csvText }),
      });
      setImportSummary(summary);
      setRosterStatus(
        `Imported ${summary.importedCount} student(s), linked ${summary.parentsLinkedCount} parent(s), skipped ${summary.skippedCount} existing.`
      );
      await loadData();
    } catch (err) {
      setRosterError(err instanceof Error ? err.message : 'CSV import failed.');
    }
  };

  const handleLinkParent = async (e: React.FormEvent) => {
    e.preventDefault();
    setRosterError('');
    setRosterStatus('');
    try {
      await apiFetch('/api/teacher/parents/link', {
        method: 'POST',
        body: JSON.stringify({
          studentId: linkStudentId,
          parentName: linkParentName,
          parentEmail: linkParentEmail,
          parentPhone: linkParentPhone,
        }),
      });
      setLinkParentName('');
      setLinkParentEmail('');
      setLinkParentPhone('');
      setRosterStatus('Parent account linked to student successfully.');
    } catch (err) {
      setRosterError(err instanceof Error ? err.message : 'Could not link parent.');
    }
  };

  const handleSubmitDailyQuiz = async (selectedIndices: number[]) => {
    const res = await apiFetch<PracticeSubmissionResult>('/api/student/practice/submit', {
      method: 'POST',
      body: JSON.stringify({ selectedIndices }),
    });
    await loadData();
    await refreshUser();
    return res;
  };

  // Pages 3–7 Subject Workspace View
  if (activeSubject) {
    return (
      <div className="space-y-6">
        {lessonStatus && (
          <div role="status" className="rounded-2xl bg-[var(--teal-50)] p-4 text-xs font-semibold text-[var(--teal-900)]">
            {lessonStatus}
          </div>
        )}

        {showLessonForm && isStaff && (
          <form onSubmit={handleImportLesson} className="classory-card p-6 space-y-4">
            <h2 className="text-base font-bold">Add study note to {activeSubject.title}</h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <input
                type="text"
                value={lessonSubject}
                onChange={(e) => setLessonSubject(e.target.value)}
                placeholder="Subject"
                className="rounded-xl border border-[var(--grey-border)] px-3 py-2 text-sm"
              />
              <input
                type="text"
                value={lessonChapter}
                onChange={(e) => setLessonChapter(e.target.value)}
                placeholder="Chapter"
                className="rounded-xl border border-[var(--grey-border)] px-3 py-2 text-sm"
              />
              <input
                type="text"
                required
                value={lessonTitle}
                onChange={(e) => setLessonTitle(e.target.value)}
                placeholder="Lesson title (e.g. NCERT Ch. 3)"
                className="rounded-xl border border-[var(--grey-border)] px-3 py-2 text-sm"
              />
            </div>
            <textarea
              rows={4}
              required
              value={lessonContent}
              onChange={(e) => setLessonContent(e.target.value)}
              placeholder="Paste existing notes, definitions, and solved examples…"
              className="w-full rounded-xl border border-[var(--grey-border)] px-3.5 py-2.5 text-sm"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowLessonForm(false)}
                className="classory-btn rounded-xl border border-[var(--grey-border)] px-4 py-2 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="classory-btn rounded-xl bg-[var(--teal-900)] px-5 py-2 text-xs font-semibold text-white cursor-pointer"
              >
                Save note
              </button>
            </div>
          </form>
        )}

        <SubjectWorkspace
          subject={activeSubject}
          lessons={lessons}
          pyqQuestions={pyqQuestions}
          quizHistory={quizHistory}
          examAttempts={examAttempts}
          dailyQuestions={dailyPractice.questions}
          dailyChapterTitle={dailyPractice.chapterTitle}
          onSubmitDailyQuiz={handleSubmitDailyQuiz}
          isStaff={isStaff}
          onOpenLessonModal={(subjTitle) => {
            setLessonSubject(subjTitle);
            setShowLessonForm((v) => !v);
          }}
        />
      </div>
    );
  }

  const visiblePosts = posts.filter((p) => filterKind === 'all' || p.kind === filterKind);

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold sm:text-3xl">Classrooms</h1>
          <p className="mt-0.5 text-sm text-[var(--grey-text)]">
            Choose a subject for Materials, PYQs, Daily Quiz, and Grades.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {isStaff && (
            <>
              <Link
                to="/app/directory"
                className="classory-btn inline-flex items-center gap-2 rounded-xl border border-[var(--grey-border)] bg-white px-4 py-2 text-xs font-semibold text-[var(--ink)] hover:bg-[var(--grey-50)] whitespace-nowrap"
              >
                <Users className="h-4 w-4 text-[var(--teal-900)]" />
                Staff &amp; Students
              </Link>
              <button
                type="button"
                onClick={() => setShowRosterPanel((v) => !v)}
                className="classory-btn inline-flex items-center gap-2 rounded-xl border border-[var(--grey-border)] bg-white px-4 py-2 text-xs font-semibold text-[var(--ink)] hover:bg-[var(--grey-50)] cursor-pointer whitespace-nowrap"
              >
                <Upload className="h-4 w-4 text-[var(--teal-900)]" />
                Roster CSV ({students.length})
              </button>
              <button
                type="button"
                onClick={() => setShowLessonForm((v) => !v)}
                className="classory-btn inline-flex items-center gap-2 rounded-xl border border-[var(--grey-border)] bg-white px-4 py-2 text-xs font-semibold text-[var(--ink)] hover:bg-[var(--grey-50)] cursor-pointer whitespace-nowrap"
              >
                <FilePlus2 className="h-4 w-4 text-[var(--teal-900)]" />
                Import notes
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => setShowPostForm((v) => !v)}
            className="classory-btn inline-flex items-center gap-2 rounded-xl bg-[var(--teal-900)] px-4 py-2 text-xs font-semibold text-white hover:opacity-95 cursor-pointer whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            New post / doubt
          </button>
        </div>
      </div>

      {/* Balanced 4-Column Subject Grid */}
      <section aria-label="Curriculum subjects" className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {SUBJECT_CATALOG.map((subj, idx) => {
          const SubjectIcon = getSubjectIcon(subj.key);
          const noteCount = lessons.filter((l) => l.subject.toLowerCase().includes(subj.key === 'maths' ? 'math' : subj.key)).length;
          return (
            <motion.div
              key={subj.key}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2, delay: idx * 0.04, ease: [0.16, 1, 0.3, 1] }}
            >
              <Link
                to={`/app/classrooms/${subj.key}`}
                className="classory-card classory-card-interactive group h-full p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--teal-50)] text-[var(--teal-900)] transition-transform duration-150 group-hover:scale-105">
                      <SubjectIcon className="h-5 w-5" />
                    </span>
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--teal-900)]">
                      {subj.shortLabel}
                    </span>
                  </div>
                  <div>
                    <h2 className="text-lg font-bold text-[var(--ink)]">{subj.title}</h2>
                    <p className="mt-1 text-xs text-[var(--grey-text)] leading-relaxed">{subj.description}</p>
                  </div>
                </div>
                <div className="flex items-center justify-between border-t border-[var(--grey-border)] pt-3 text-xs font-semibold text-[var(--teal-900)]">
                  <span className="tabular-nums">{noteCount} lesson{noteCount === 1 ? '' : 's'}</span>
                  <ArrowRight className="h-4 w-4 text-[var(--grey-text)] group-hover:text-[var(--teal-900)] group-hover:translate-x-1 transition-transform" />
                </div>
              </Link>
            </motion.div>
          );
        })}
      </section>

      {lessonStatus && (
        <div role="status" className="rounded-2xl bg-[var(--teal-50)] p-4 text-xs font-semibold text-[var(--teal-900)]">
          {lessonStatus}
        </div>
      )}

      {showRosterPanel && isStaff && (
        <div className="classory-card p-6 space-y-5 animate-classory-enter">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold">Bulk Student CSV Import &amp; Parent Linking</h2>
              <p className="text-xs text-[var(--grey-text)]">
                Columns: <code>name,email,phone,classLabel,parentEmail</code>
              </p>
            </div>
            <input type="file" accept=".csv,text/csv" onChange={handleCsvFile} className="text-xs" />
          </div>

          {rosterError && (
            <div role="alert" className="rounded-xl bg-[var(--red-50)] p-3 text-xs text-[var(--red)]">
              {rosterError}
            </div>
          )}
          {rosterStatus && (
            <div role="status" className="rounded-xl bg-[var(--teal-50)] p-3 text-xs font-semibold text-[var(--teal-900)]">
              {rosterStatus}
            </div>
          )}

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <form onSubmit={handleImportCsv} className="space-y-3">
              <label htmlFor="csv-import-textarea" className="block text-xs font-semibold">
                Paste CSV rows
              </label>
              <textarea
                id="csv-import-textarea"
                rows={4}
                value={csvText}
                onChange={(e) => setCsvText(e.target.value)}
                className="w-full rounded-xl border border-[var(--grey-border)] p-3 font-mono-tabular text-xs"
              />
              <button
                type="submit"
                className="classory-btn inline-flex items-center gap-2 rounded-xl bg-[var(--teal-900)] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
              >
                <Upload className="h-3.5 w-3.5" />
                Import students from CSV
              </button>
              {importSummary && importSummary.errors.length > 0 && (
                <div className="text-[11px] text-[var(--red)]">
                  Row errors: {importSummary.errors.map((e) => `Row ${e.row}: ${e.message}`).join(' · ')}
                </div>
              )}
            </form>

            <form onSubmit={handleLinkParent} className="space-y-3">
              <div className="text-xs font-semibold">Link parent / guardian to enrolled student</div>
              <select
                aria-label="Select student for parent link"
                value={linkStudentId}
                onChange={(e) => setLinkStudentId(e.target.value)}
                className="w-full rounded-xl border border-[var(--grey-border)] bg-white px-3 py-2 text-xs"
              >
                {students.length === 0 && <option value="">No students yet</option>}
                {students.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.classLabel} · {s.email})
                  </option>
                ))}
              </select>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <input
                  type="text"
                  value={linkParentName}
                  onChange={(e) => setLinkParentName(e.target.value)}
                  placeholder="Parent name"
                  className="rounded-xl border border-[var(--grey-border)] px-3 py-2 text-xs"
                />
                <input
                  type="email"
                  required
                  value={linkParentEmail}
                  onChange={(e) => setLinkParentEmail(e.target.value)}
                  placeholder="parent@example.com"
                  className="rounded-xl border border-[var(--grey-border)] px-3 py-2 text-xs"
                />
              </div>
              <input
                type="tel"
                value={linkParentPhone}
                onChange={(e) => setLinkParentPhone(e.target.value)}
                placeholder="Parent phone (optional)"
                className="w-full rounded-xl border border-[var(--grey-border)] px-3 py-2 text-xs"
              />
              <button
                type="submit"
                disabled={!linkStudentId}
                className="classory-btn inline-flex items-center gap-2 rounded-xl bg-[var(--ink)] px-4 py-2 text-xs font-semibold text-white disabled:opacity-40 cursor-pointer"
              >
                <Link2 className="h-3.5 w-3.5" />
                Link parent account
              </button>
            </form>
          </div>
        </div>
      )}

      {showLessonForm && isStaff && (
        <form onSubmit={handleImportLesson} className="classory-card p-6 space-y-4 animate-classory-enter">
          <h2 className="text-base font-bold">Import teacher notes (Materials &amp; Clay AI)</h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <input
              type="text"
              value={lessonSubject}
              onChange={(e) => setLessonSubject(e.target.value)}
              placeholder="Subject"
              className="rounded-xl border border-[var(--grey-border)] px-3 py-2 text-sm"
            />
            <input
              type="text"
              value={lessonChapter}
              onChange={(e) => setLessonChapter(e.target.value)}
              placeholder="Chapter"
              className="rounded-xl border border-[var(--grey-border)] px-3 py-2 text-sm"
            />
            <input
              type="text"
              required
              value={lessonTitle}
              onChange={(e) => setLessonTitle(e.target.value)}
              placeholder="Lesson title"
              className="rounded-xl border border-[var(--grey-border)] px-3 py-2 text-sm"
            />
          </div>
          <textarea
            rows={4}
            required
            value={lessonContent}
            onChange={(e) => setLessonContent(e.target.value)}
            placeholder="Paste existing notes, definitions, and solved examples…"
            className="w-full rounded-xl border border-[var(--grey-border)] px-3.5 py-2.5 text-sm"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowLessonForm(false)}
              className="classory-btn rounded-xl border border-[var(--grey-border)] px-4 py-2 text-xs font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="classory-btn rounded-xl bg-[var(--teal-900)] px-5 py-2 text-xs font-semibold text-white cursor-pointer"
            >
              Save lesson to campus
            </button>
          </div>
        </form>
      )}

      {showPostForm && (
        <form onSubmit={handleCreatePost} className="classory-card p-6 space-y-4 animate-classory-enter">
          <h2 className="text-base font-bold">Post to classroom</h2>
          <div className="flex gap-2">
            {(['announcement', 'assignment', 'doubt'] as const).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setPostKind(k)}
                className={`classory-btn rounded-lg px-3 py-1.5 text-xs font-semibold capitalize cursor-pointer ${
                  postKind === k ? 'bg-[var(--teal-900)] text-white' : 'bg-[var(--grey-50)] text-[var(--grey-text)]'
                }`}
              >
                {k}
              </button>
            ))}
          </div>
          <input
            type="text"
            required
            value={postTitle}
            onChange={(e) => setPostTitle(e.target.value)}
            placeholder="Headline"
            className="w-full rounded-xl border border-[var(--grey-border)] px-3.5 py-2 text-sm"
          />
          <textarea
            rows={3}
            required
            value={postBody}
            onChange={(e) => setPostBody(e.target.value)}
            placeholder="Write announcement, assignment instructions, or your doubt…"
            className="w-full rounded-xl border border-[var(--grey-border)] px-3.5 py-2 text-sm"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowPostForm(false)}
              className="classory-btn rounded-xl border border-[var(--grey-border)] px-4 py-2 text-xs font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="classory-btn rounded-xl bg-[var(--teal-900)] px-5 py-2 text-xs font-semibold text-white cursor-pointer"
            >
              Publish
            </button>
          </div>
        </form>
      )}

      {/* Classroom Feed & Imported Notes below Subject Grid */}
      <div className="border-t border-[var(--grey-border)] pt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-bold">Updates &amp; Doubts</h2>
            <div className="flex flex-wrap gap-1.5">
              {(['all', 'announcement', 'assignment', 'doubt'] as const).map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setFilterKind(k)}
                  className={`classory-btn rounded-xl px-3 py-1.5 text-xs font-semibold capitalize cursor-pointer ${
                    filterKind === k
                      ? 'bg-[var(--teal-900)] text-white'
                      : 'bg-white border border-[var(--grey-border)] text-[var(--grey-text)]'
                  }`}
                >
                  {k === 'all' ? 'All' : `${k}s`}
                </button>
              ))}
            </div>
          </div>

          {visiblePosts.map((post) => (
            <div key={post.id} className="classory-card p-5 space-y-1.5">
              <div className="flex items-center justify-between text-xs text-[var(--grey-text)]">
                <span className="font-semibold text-[var(--teal-900)] capitalize">
                  {post.kind} · {post.classLabel} · {post.subject}
                </span>
                <span>{post.authorName}</span>
              </div>
              <h3 className="text-base font-bold">{post.title}</h3>
              <p className="text-sm text-[var(--grey-text)] leading-relaxed">{post.body}</p>
            </div>
          ))}
        </div>

        <div className="lg:col-span-5 space-y-3">
          <div className="flex items-center gap-2 text-sm font-bold">
            <BookOpen className="h-4 w-4 text-[var(--teal-900)]" />
            <span>Imported Lesson Notes ({lessons.length})</span>
          </div>
          {lessons.map((l) => (
            <div key={l.id} className="classory-card p-4 space-y-1.5">
              <div className="text-xs font-semibold text-[var(--teal-900)]">
                {l.subject} · {l.chapter}
              </div>
              <div className="text-sm font-bold">{l.title}</div>
              <p className="text-xs text-[var(--grey-text)] line-clamp-2">{l.content}</p>
              <div className="flex items-center gap-1.5 text-[11px] text-[var(--grey-text)] pt-0.5">
                <MessageSquare className="h-3 w-3" />
                <span>Clay AI source · {l.teacherName}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
