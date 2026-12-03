import React, { useEffect, useState } from 'react';
import {
  Award,
  BookOpen,
  CheckCircle2,
  FileText,
  GitBranch,
  Lock,
  Play,
  Plus,
  Printer,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import type { CourseChapter, CourseItem, LearningPathItem } from '../shared/types';

export const CoursesPage: React.FC = () => {
  const { user, tenant, apiFetch } = useAuth();
  const [courses, setCourses] = useState<CourseItem[]>([]);
  const [learningPaths, setLearningPaths] = useState<LearningPathItem[]>([]);
  const [categoryFilter, setCategoryFilter] = useState<'all' | 'curriculum' | 'skill_programme'>('all');
  const [selectedCourseId, setSelectedCourseId] = useState<string>('');
  const [selectedChapterId, setSelectedChapterId] = useState<string>('');
  const [quizAnswer, setQuizAnswer] = useState<number | null>(null);
  const [quizStatus, setQuizStatus] = useState<{ passed: boolean; message: string } | null>(null);
  const [submittingQuiz, setSubmittingQuiz] = useState(false);

  // Printable certificate modal/sheet
  const [certCourse, setCertCourse] = useState<CourseItem | null>(null);

  // Staff course creator
  const isStaff = user?.role === 'teacher' || user?.role === 'principal' || user?.role === 'correspondent';
  const [showCreate, setShowCreate] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newSubject, setNewSubject] = useState('Science');
  const [newClass, setNewClass] = useState('Class 11');
  const [newChapterTitle, setNewChapterTitle] = useState('');
  const [newChapterKind, setNewChapterKind] = useState<'video' | 'pdf' | 'notes'>('video');
  const [newContent, setNewContent] = useState('');

  const loadData = async () => {
    const res = await apiFetch<{ courses: CourseItem[]; learningPaths: LearningPathItem[] }>('/api/courses');
    const loadedCourses = res.courses ?? [];
    setCourses(loadedCourses);
    setLearningPaths(res.learningPaths ?? []);
    if (loadedCourses.length > 0 && !selectedCourseId) {
      setSelectedCourseId(loadedCourses[0].id);
      setSelectedChapterId(loadedCourses[0].chapters[0]?.id ?? '');
    }
  };

  useEffect(() => {
    loadData().catch(() => {});
  }, []);

  const filteredCourses = courses.filter((c) =>
    categoryFilter === 'all' ? true : (c.category ?? 'curriculum') === categoryFilter
  );

  const activeCourse = filteredCourses.find((c) => c.id === selectedCourseId) ?? filteredCourses[0] ?? null;
  const activeChapter: CourseChapter | null =
    activeCourse?.chapters.find((ch) => ch.id === selectedChapterId) ?? activeCourse?.chapters[0] ?? null;

  const handleSelectCourse = (course: CourseItem) => {
    setSelectedCourseId(course.id);
    const nextUnfinished = course.chapters.find((ch) => !course.completedChapterIds.includes(ch.id));
    setSelectedChapterId((nextUnfinished ?? course.chapters[0])?.id ?? '');
    setQuizAnswer(null);
    setQuizStatus(null);
  };

  const handleCompleteChapter = async () => {
    if (!activeCourse || !activeChapter || quizAnswer === null) return;
    setSubmittingQuiz(true);
    setQuizStatus(null);
    try {
      const res = await apiFetch<{
        passed: boolean;
        message: string;
        courses: CourseItem[];
        learningPaths: LearningPathItem[];
      }>(`/api/courses/${activeCourse.id}/complete-chapter`, {
        method: 'POST',
        body: JSON.stringify({ chapterId: activeChapter.id, selectedIndex: quizAnswer }),
      });
      setCourses(res.courses ?? []);
      setLearningPaths(res.learningPaths ?? []);
      setQuizStatus({ passed: res.passed, message: res.message });
    } finally {
      setSubmittingQuiz(false);
    }
  };

  const handleCreateCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await apiFetch<{ courses: CourseItem[]; learningPaths: LearningPathItem[] }>('/api/courses', {
      method: 'POST',
      body: JSON.stringify({
        title: newTitle,
        subject: newSubject,
        classLabel: newClass,
        chapterTitle: newChapterTitle,
        chapterKind: newChapterKind,
        chapterContent: newContent,
      }),
    });
    setCourses(res.courses ?? []);
    setLearningPaths(res.learningPaths ?? []);
    setShowCreate(false);
    setNewTitle('');
    setNewChapterTitle('');
    setNewContent('');
  };

  const handlePrintCertificate = (course: CourseItem) => {
    setCertCourse(course);
    setTimeout(() => window.print(), 150);
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="no-print flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="eyebrow text-[var(--teal-900)]">Protected Courses &amp; Learning Paths</p>
          <h1 className="mt-1 text-2xl font-bold sm:text-3xl">Chapters, protected video &amp; credentials</h1>
        </div>
        {isStaff && (
          <button
            type="button"
            onClick={() => setShowCreate((v) => !v)}
            className="inline-flex items-center gap-2 rounded-xl bg-[var(--teal-900)] px-4 py-2.5 text-xs font-semibold text-white hover:opacity-95 cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            Create course
          </button>
        )}
      </div>

      {/* Staff Course Creator */}
      {showCreate && isStaff && (
        <form onSubmit={handleCreateCourse} className="no-print classory-card p-6 space-y-4">
          <h2 className="text-base font-bold">Publish a new school course</h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <input
              type="text"
              required
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="Course title"
              className="rounded-xl border border-[var(--grey-border)] px-3.5 py-2 text-sm"
            />
            <input
              type="text"
              value={newSubject}
              onChange={(e) => setNewSubject(e.target.value)}
              placeholder="Subject"
              className="rounded-xl border border-[var(--grey-border)] px-3.5 py-2 text-sm"
            />
            <input
              type="text"
              value={newClass}
              onChange={(e) => setNewClass(e.target.value)}
              placeholder="Class"
              className="rounded-xl border border-[var(--grey-border)] px-3.5 py-2 text-sm"
            />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <input
              type="text"
              required
              value={newChapterTitle}
              onChange={(e) => setNewChapterTitle(e.target.value)}
              placeholder="Chapter 1 title"
              className="sm:col-span-2 rounded-xl border border-[var(--grey-border)] px-3.5 py-2 text-sm"
            />
            <select
              aria-label="Chapter format"
              value={newChapterKind}
              onChange={(e) => setNewChapterKind(e.target.value as 'video' | 'pdf' | 'notes')}
              className="rounded-xl border border-[var(--grey-border)] bg-white px-3.5 py-2 text-sm"
            >
              <option value="video">Protected video</option>
              <option value="pdf">Study PDF</option>
              <option value="notes">Teacher notes</option>
            </select>
          </div>
          <textarea
            rows={3}
            required
            value={newContent}
            onChange={(e) => setNewContent(e.target.value)}
            placeholder="Chapter explanation & summary…"
            className="w-full rounded-xl border border-[var(--grey-border)] px-3.5 py-2 text-sm"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="rounded-xl border border-[var(--grey-border)] px-4 py-2 text-xs font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-xl bg-[var(--teal-900)] px-5 py-2 text-xs font-semibold text-white cursor-pointer"
            >
              Publish course
            </button>
          </div>
        </form>
      )}

      {/* Course Category Filter Tabs */}
      <div className="no-print flex flex-wrap items-center gap-2">
        {[
          { id: 'all', label: `All Courses (${courses.length})` },
          {
            id: 'curriculum',
            label: `Curriculum (${courses.filter((c) => (c.category ?? 'curriculum') === 'curriculum').length})`,
          },
          {
            id: 'skill_programme',
            label: `Free Skill Programmes (${courses.filter((c) => c.category === 'skill_programme').length})`,
          },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => {
              const nextFilter = tab.id as 'all' | 'curriculum' | 'skill_programme';
              setCategoryFilter(nextFilter);
              const firstMatch = courses.find((c) =>
                nextFilter === 'all' ? true : (c.category ?? 'curriculum') === nextFilter
              );
              if (firstMatch) {
                handleSelectCourse(firstMatch);
              }
            }}
            className={`rounded-xl px-4 py-2 text-xs font-semibold transition-colors cursor-pointer ${
              categoryFilter === tab.id
                ? 'bg-[var(--teal-900)] text-white'
                : 'border border-[var(--grey-border)] bg-white text-[var(--grey-text)] hover:text-[var(--ink)]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Course Selector + Interactive Watermarked Reader */}
      <div className="no-print grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Course Catalog & Chapters Sidebar */}
        <div className="lg:col-span-4 space-y-4">
          {filteredCourses.map((course) => {
            const isSelected = activeCourse?.id === course.id;
            const isSkill = course.category === 'skill_programme';
            return (
              <div
                key={course.id}
                className={`classory-card p-5 transition-colors ${
                  isSelected ? 'border-[var(--teal-900)] bg-[var(--teal-50)]/30' : ''
                }`}
              >
                <button
                  type="button"
                  onClick={() => handleSelectCourse(course)}
                  className="w-full text-left cursor-pointer"
                >
                  <div className="flex items-center justify-between text-xs text-[var(--grey-text)]">
                    <span className="font-semibold text-[var(--teal-900)]">
                      {course.subject} · {course.classLabel}
                    </span>
                    <span className="tabular-nums font-bold">{course.progressPercent}%</span>
                  </div>
                  {isSkill && (
                    <span className="mt-1.5 inline-block rounded-full bg-[var(--peach-50)] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[var(--red)]">
                      Free Skill Programme
                    </span>
                  )}
                  <h2 className="mt-1 text-base font-bold">{course.title}</h2>
                  <div className="mt-2.5 h-2 rounded-full bg-[var(--grey-50)] overflow-hidden">
                    <div
                      className="h-2 rounded-full bg-[var(--teal-500)] transition-all"
                      style={{ width: `${course.progressPercent}%` }}
                    />
                  </div>
                </button>

                {isSelected && (
                  <div className="mt-4 space-y-1.5 border-t border-[var(--grey-border)] pt-3">
                    {course.chapters.map((ch) => {
                      const done = course.completedChapterIds.includes(ch.id);
                      const isActiveCh = activeChapter?.id === ch.id;
                      return (
                        <button
                          key={ch.id}
                          type="button"
                          onClick={() => {
                            setSelectedChapterId(ch.id);
                            setQuizAnswer(null);
                            setQuizStatus(null);
                          }}
                          className={`w-full flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs transition-colors cursor-pointer ${
                            isActiveCh
                              ? 'bg-[var(--teal-900)] text-white font-semibold'
                              : 'bg-white border border-[var(--grey-border)] text-[var(--ink)] hover:bg-[var(--grey-50)]'
                          }`}
                        >
                          <span className="truncate">{ch.title}</span>
                          {done && <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[var(--coral)]" />}
                        </button>
                      );
                    })}
                  </div>
                )}

                {course.certificateIssuedAt && (
                  <button
                    type="button"
                    onClick={() => handlePrintCertificate(course)}
                    className="mt-3 w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--peach-50)] border border-[var(--coral)]/40 py-2 text-xs font-bold text-[var(--ink)] hover:opacity-90 cursor-pointer"
                  >
                    <Award className="h-4 w-4 text-[var(--teal-900)]" />
                    Print Earned Certificate
                  </button>
                )}
              </div>
            );
          })}
        </div>

        {/* Active Protected Chapter Viewer + Checkpoint Quiz */}
        <div className="lg:col-span-8">
          {activeCourse && activeChapter ? (
            <div className="classory-card p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--grey-border)] pb-4">
                <div>
                  <div className="flex items-center gap-2 text-xs font-semibold text-[var(--teal-900)]">
                    {activeChapter.kind === 'video' ? (
                      <Play className="h-3.5 w-3.5" />
                    ) : activeChapter.kind === 'pdf' ? (
                      <FileText className="h-3.5 w-3.5" />
                    ) : (
                      <BookOpen className="h-3.5 w-3.5" />
                    )}
                    <span>{activeChapter.durationLabel}</span>
                  </div>
                  <h2 className="mt-1 text-xl font-bold">{activeChapter.title}</h2>
                </div>

                <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--teal-900)]">
                  <Lock className="h-3.5 w-3.5" />
                  <span>Protected stream · No download</span>
                </div>
              </div>

              {/* Watermarked Protected Content Stage */}
              <div
                onContextMenu={(e) => e.preventDefault()}
                className="relative overflow-hidden rounded-2xl bg-[var(--bg-dark)] p-6 text-white select-none"
              >
                {/* Dynamic per-user anti-piracy watermark */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 flex flex-wrap items-center justify-around gap-8 opacity-15 -rotate-12 text-xs font-mono tracking-widest"
                >
                  <span>{user?.name} · {tenant?.subdomain}</span>
                  <span>{user?.email} · PROTECTED</span>
                  <span>{user?.name} · {tenant?.subdomain}</span>
                </div>

                <div className="relative z-10 space-y-3">
                  <div className="text-xs font-semibold uppercase tracking-wider text-[var(--coral)]">
                    {activeChapter.kind === 'video'
                      ? 'Lesson Video Transcript & Key Visuals'
                      : activeChapter.kind === 'pdf'
                        ? 'Protected Study Sheet'
                        : 'Teacher Lesson Notes'}
                  </div>
                  <p className="text-sm font-medium text-white/90">{activeChapter.summary}</p>
                  <div className="rounded-xl bg-white/10 p-4 text-sm leading-relaxed text-white/90">
                    {activeChapter.content}
                  </div>
                </div>
              </div>

              {/* Chapter Micro-Quiz to Mark Complete */}
              <div className="rounded-2xl border border-[var(--grey-border)] bg-[var(--grey-50)]/60 p-5 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-bold">Chapter checkpoint quiz</h3>
                  {activeCourse.completedChapterIds.includes(activeChapter.id) && (
                    <span className="inline-flex items-center gap-1 text-xs font-bold text-[var(--teal-900)]">
                      <CheckCircle2 className="h-4 w-4" />
                      Completed
                    </span>
                  )}
                </div>

                <p className="text-sm font-medium text-[var(--ink)]">{activeChapter.quizQuestion.prompt}</p>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {activeChapter.quizQuestion.options.map((opt, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setQuizAnswer(idx)}
                      className={`min-h-[44px] rounded-xl border px-3.5 py-2 text-left text-sm cursor-pointer transition-colors ${
                        quizAnswer === idx
                          ? 'border-[var(--teal-900)] bg-[var(--teal-50)] font-semibold text-[var(--teal-900)]'
                          : 'border-[var(--grey-border)] bg-white text-[var(--ink)] hover:bg-[var(--grey-50)]'
                      }`}
                    >
                      {opt}
                    </button>
                  ))}
                </div>

                {quizStatus && (
                  <div
                    role="status"
                    className={`rounded-xl p-3 text-xs font-semibold ${
                      quizStatus.passed
                        ? 'bg-[var(--teal-50)] text-[var(--teal-900)]'
                        : 'bg-[var(--red-50)] text-[var(--red)]'
                    }`}
                  >
                    {quizStatus.message}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="button"
                    disabled={quizAnswer === null || submittingQuiz}
                    onClick={handleCompleteChapter}
                    className="rounded-xl bg-[var(--teal-900)] px-5 py-2.5 text-xs font-semibold text-white hover:opacity-95 disabled:opacity-50 cursor-pointer"
                  >
                    {submittingQuiz ? 'Checking…' : 'Verify & complete chapter'}
                  </button>

                  {activeCourse.certificateIssuedAt && (
                    <button
                      type="button"
                      onClick={() => handlePrintCertificate(activeCourse)}
                      className="inline-flex items-center gap-2 rounded-xl border border-[var(--grey-border)] bg-white px-4 py-2 text-xs font-semibold text-[var(--ink)] hover:bg-[var(--grey-50)] cursor-pointer"
                    >
                      <Printer className="h-3.5 w-3.5 text-[var(--teal-900)]" />
                      Download / Print Certificate
                    </button>
                  )}
                </div>
              </div>
            </div>
          ) : null}
        </div>
      </div>

      {/* Learning Paths with Credentials */}
      <section className="no-print space-y-4">
        <div>
          <p className="eyebrow text-[var(--teal-900)]">Structured Learning Paths</p>
          <h2 className="mt-1 text-xl font-bold">Credentials &amp; multi-course tracks</h2>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {learningPaths.map((lp) => (
            <div key={lp.id} className="classory-card p-6 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--teal-50)] text-[var(--teal-900)]">
                    <GitBranch className="h-5 w-5" />
                  </span>
                  <div>
                    <h3 className="text-base font-bold">{lp.title}</h3>
                    <p className="mt-0.5 text-xs text-[var(--grey-text)]">{lp.description}</p>
                  </div>
                </div>
                <span className="text-sm font-bold text-[var(--teal-900)] tabular-nums">{lp.progressPercent}%</span>
              </div>

              <div className="space-y-2">
                {lp.courses.map((c) => (
                  <div
                    key={c.id}
                    className="flex items-center justify-between rounded-xl bg-[var(--grey-50)] px-3.5 py-2 text-xs"
                  >
                    <span className="font-medium">{c.title}</span>
                    <span className={c.completed ? 'font-bold text-[var(--teal-900)]' : 'text-[var(--grey-text)]'}>
                      {c.completed ? 'Completed' : 'In progress'}
                    </span>
                  </div>
                ))}
              </div>

              <div className="flex items-center justify-between border-t border-[var(--grey-border)] pt-3 text-xs">
                <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--ink)]">
                  <ShieldCheck className="h-4 w-4 text-[var(--teal-500)]" />
                  {lp.credentialTitle}
                </span>
                <span className={`font-bold ${lp.earned ? 'text-[var(--teal-900)]' : 'text-[var(--grey-text)]'}`}>
                  {lp.earned ? 'Credential Earned' : 'Complete courses to unlock'}
                </span>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Printable Certificate Sheet */}
      {certCourse && (
        <div className="print-only-sheet hidden print:block p-12 border-4 border-[var(--teal-900)] bg-white text-black">
          <div className="text-center space-y-4">
            <div className="text-xs font-bold uppercase tracking-[0.2em] text-gray-600">{tenant?.name}</div>
            <h1 className="text-3xl font-bold">Certificate of Course Completion</h1>
            <p className="text-sm text-gray-600">This certifies that</p>
            <div className="text-2xl font-bold text-[#1A6560]">{user?.name}</div>
            <p className="text-sm text-gray-700">
              has completed all chapters and checkpoint assessments for
            </p>
            <div className="text-lg font-bold">{certCourse.title}</div>
            <div className="pt-6 text-xs text-gray-500">
              Issued on {new Date(certCourse.certificateIssuedAt || Date.now()).toLocaleDateString()} · Verified via {tenant?.subdomain}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
