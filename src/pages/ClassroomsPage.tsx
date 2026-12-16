import React, { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { motion } from 'motion/react';
import {
  ArrowLeft,
  Bell,
  BookOpen,
  FilePlus2,
  MessageSquarePlus,
  Pencil,
  Plus,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { SubjectWorkspace } from '../components/SubjectWorkspace';
import { getSubjectDescriptor, SUBJECT_CATALOG } from '../shared/classroomWorkspace';
import { parseGradeAndSection } from '../shared/workspaceRoles';
import type { PyqQuestionLike } from '../shared/classroomWorkspace';
import type { ClassroomSectionCard } from '../shared/workspaceRoles';
import type {
  ClassroomPost,
  ExamAttemptSummary,
  LessonNote,
  PracticeQuestion,
  PracticeSubmissionResult,
  UserProfile,
} from '../shared/types';

interface ClassroomsApiPayload {
  sections?: ClassroomSectionCard[];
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

export const ClassroomsPage: React.FC = () => {
  const { user, apiFetch } = useAuth();
  const { subjectKey } = useParams<{ subjectKey?: string }>();
  const activeSubject = getSubjectDescriptor(subjectKey);

  const isStaff = user?.role === 'teacher' || user?.role === 'principal' || user?.role === 'correspondent';

  const [activeTab, setActiveTab] = useState<'all' | 'mine'>('all');
  const [sections, setSections] = useState<ClassroomSectionCard[]>([]);
  const [selectedSectionId, setSelectedSectionId] = useState<string>('');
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

  // Modal: Add Grade & Section
  const [showAddSection, setShowAddSection] = useState(false);
  const [newGradeLabel, setNewGradeLabel] = useState('Grade 10');
  const [newSectionLabel, setNewSectionLabel] = useState('Section B');
  const [newSubjectFocus, setNewSubjectFocus] = useState('Science & Maths');
  const [savingSection, setSavingSection] = useState(false);
  const [sectionError, setSectionError] = useState('');

  // Section Post Composer
  const [showPostForm, setShowPostForm] = useState(false);
  const [postKind, setPostKind] = useState<'announcement' | 'assignment' | 'doubt'>(
    isStaff ? 'announcement' : 'doubt'
  );
  const [postSubject, setPostSubject] = useState('Science');
  const [postTitle, setPostTitle] = useState('');
  const [postBody, setPostBody] = useState('');
  const [savingPost, setSavingPost] = useState(false);

  // Modal: New Lesson Note
  const [showLessonForm, setShowLessonForm] = useState(false);
  const [lessonSubject, setLessonSubject] = useState('Physics');
  const [lessonChapter, setLessonChapter] = useState('Motion under Gravity');
  const [lessonTitle, setLessonTitle] = useState('');
  const [lessonContent, setLessonContent] = useState('');

  const loadData = async () => {
    const [res, homeRes] = await Promise.all([
      apiFetch<ClassroomsApiPayload>('/api/classrooms'),
      apiFetch<HomePracticeSeed>('/api/student/home').catch(() => ({
        chapterTitle: 'Chemical reactions',
        questions: [],
      })),
    ]);
    const nextSections = res.sections ?? [];
    setSections(nextSections);
    if (!selectedSectionId && nextSections.length > 0) {
      setSelectedSectionId(nextSections[0].id);
    }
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
      const stuRes = await apiFetch<{ students: UserProfile[] }>('/api/teacher/students').catch(() => ({
        students: [],
      }));
      setStudents(stuRes.students ?? []);
    }
  };

  useEffect(() => {
    loadData().catch(() => {});
  }, []);

  const handleImportLesson = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lessonTitle.trim() || !lessonContent.trim()) return;
    try {
      await apiFetch('/api/classrooms/lessons', {
        method: 'POST',
        body: JSON.stringify({
          subject: lessonSubject,
          chapter: lessonChapter,
          title: lessonTitle.trim(),
          content: lessonContent.trim(),
        }),
      });
      setShowLessonForm(false);
      setLessonTitle('');
      setLessonContent('');
      await loadData();
    } catch (err) {
      console.error('Failed to import study note:', err);
    }
  };

  const handleAddSectionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newGradeLabel.trim() || !newSectionLabel.trim()) return;
    setSavingSection(true);
    setSectionError('');
    try {
      const res = await apiFetch<{ id: string; sections: ClassroomSectionCard[] }>('/api/classrooms/sections', {
        method: 'POST',
        body: JSON.stringify({
          gradeLabel: newGradeLabel.trim(),
          sectionLabel: newSectionLabel.trim(),
          subjectFocus: newSubjectFocus.trim() || 'All Core Subjects',
        }),
      });
      setSections(res.sections ?? []);
      setSelectedSectionId(res.id);
      setShowAddSection(false);
      setActiveTab('all');
    } catch (err) {
      setSectionError(err instanceof Error ? err.message : 'Failed to create grade & section.');
    } finally {
      setSavingSection(false);
    }
  };

  const visibleSections = useMemo(() => {
    if (!isStaff || activeTab === 'all') return sections;
    return sections.filter((s) => s.isCustomSection || s.teacherName === user?.name);
  }, [sections, isStaff, activeTab, user?.name]);

  const activeSection = useMemo(
    () => visibleSections.find((s) => s.id === selectedSectionId) ?? visibleSections[0] ?? null,
    [visibleSections, selectedSectionId]
  );

  const sectionPosts = useMemo(() => {
    if (!activeSection) return posts;
    return posts.filter((p) => {
      if (!p.classLabel || p.classLabel === 'All Classes') return true;
      const parsed = parseGradeAndSection(p.classLabel);
      return (
        parsed.displayName.toLowerCase() === activeSection.displayName.toLowerCase() ||
        p.classLabel.toLowerCase() === activeSection.gradeLabel.toLowerCase()
      );
    });
  }, [posts, activeSection]);

  const sectionStudents = useMemo(() => {
    if (!isStaff || !activeSection) return [];
    return students.filter((stu) => {
      const parsed = parseGradeAndSection(stu.classLabel || 'Grade 10 — Section A');
      return parsed.displayName.toLowerCase() === activeSection.displayName.toLowerCase();
    });
  }, [students, isStaff, activeSection]);

  const handleCreatePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!postTitle.trim() || !postBody.trim()) return;
    setSavingPost(true);
    try {
      const res = await apiFetch<{ posts: ClassroomPost[] }>('/api/classrooms/posts', {
        method: 'POST',
        body: JSON.stringify({
          classLabel: activeSection?.displayName || user?.classLabel || 'Grade 10 — Section A',
          subject: postSubject.trim() || 'Science',
          kind: postKind,
          title: postTitle.trim(),
          body: postBody.trim(),
        }),
      });
      setPosts(res.posts ?? []);
      setPostTitle('');
      setPostBody('');
      setShowPostForm(false);
    } finally {
      setSavingPost(false);
    }
  };

  // Subject Workspace Drill-Down
  if (activeSubject) {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <Link
            to="/app/classrooms"
            className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--teal-ink)] hover:underline"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to all classrooms</span>
          </Link>
          {isStaff && (
            <button
              type="button"
              onClick={() => setShowLessonForm((v) => !v)}
              className="classory-btn inline-flex items-center gap-2 rounded-xl bg-[var(--teal-900)] px-4 py-2 text-xs font-semibold text-white cursor-pointer whitespace-nowrap shrink-0"
            >
              <FilePlus2 className="h-4 w-4" />
              <span>Add lesson note</span>
            </button>
          )}
        </div>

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
                placeholder="Lesson title"
                className="rounded-xl border border-[var(--grey-border)] px-3 py-2 text-sm"
              />
            </div>
            <textarea
              rows={4}
              required
              value={lessonContent}
              onChange={(e) => setLessonContent(e.target.value)}
              placeholder="Paste lesson note content…"
              className="w-full rounded-xl border border-[var(--grey-border)] px-3.5 py-2.5 text-sm"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowLessonForm(false)}
                className="rounded-xl border border-[var(--grey-border)] px-4 py-2 text-xs font-semibold cursor-pointer"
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
          onSubmitDailyQuiz={async (selectedIndices: number[]) => {
            const res = await apiFetch<PracticeSubmissionResult>('/api/student/practice/submit', {
              method: 'POST',
              body: JSON.stringify({
                selectedIndices,
              }),
            });
            await loadData();
            return res;
          }}
          isStaff={isStaff}
          onOpenLessonModal={(subjTitle) => {
            setLessonSubject(subjTitle);
            setShowLessonForm((v) => !v);
          }}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header with Pencil icon */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--teal-surface)] text-[var(--teal-ink)]">
            <Pencil className="h-5 w-5" />
          </div>
          <div>
            <p className="eyebrow text-[var(--teal-ink)]">
              {isStaff ? 'Grades & Sections' : 'Your Classroom'}
            </p>
            <h1 className="text-2xl font-bold sm:text-3xl">
              {isStaff ? 'Classroom Hubs' : activeSection?.displayName || user?.classLabel || 'Classroom'}
            </h1>
          </div>
        </div>

        {isStaff && (
          <div className="flex flex-wrap items-center gap-3">
            <div className="inline-flex items-center gap-1 rounded-xl border border-[var(--grey-border)] bg-[var(--surface-card)] p-1">
              <button
                type="button"
                onClick={() => setActiveTab('all')}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  activeTab === 'all'
                    ? 'bg-[var(--teal-900)] text-white'
                    : 'text-[var(--grey-text)] hover:text-[var(--ink)]'
                }`}
              >
                All Sections
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('mine')}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  activeTab === 'mine'
                    ? 'bg-[var(--teal-900)] text-white'
                    : 'text-[var(--grey-text)] hover:text-[var(--ink)]'
                }`}
              >
                Mine
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowAddSection(true)}
              className="classory-btn inline-flex items-center gap-2 rounded-xl bg-[var(--teal-900)] px-4 py-2.5 text-xs font-semibold text-white hover:opacity-95 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span>Add Grade &amp; Section</span>
            </button>
          </div>
        )}
      </div>

      {/* Grade & Section Cards */}
      <section aria-labelledby="sections-grid-heading" className="space-y-3">
        <h2 id="sections-grid-heading" className="sr-only">
          Grade and Section Cards
        </h2>

        {visibleSections.length === 0 ? (
          <div className="classory-card p-8 text-center space-y-3">
            <p className="text-sm text-[var(--grey-text)]">
              No custom sections created under your filter yet.
            </p>
            {isStaff && (
              <button
                type="button"
                onClick={() => setShowAddSection(true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--teal-900)] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Grade &amp; Section
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {visibleSections.map((sec, idx) => {
              const selected = activeSection?.id === sec.id;
              return (
                <motion.button
                  key={sec.id}
                  type="button"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.18, delay: idx * 0.04 }}
                  onClick={() => setSelectedSectionId(sec.id)}
                  className={`text-left classory-card p-5 transition-all cursor-pointer flex flex-col justify-between gap-3 ${
                    selected
                      ? 'border-[var(--teal-900)] ring-2 ring-[var(--teal-500)]/25'
                      : 'hover:border-[var(--teal-500)]/60'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[var(--teal-ink)]">
                        {sec.gradeLabel} · {sec.sectionLabel}
                      </div>
                      <div className="mt-0.5 text-base font-bold text-[var(--ink)] truncate">
                        {sec.displayName}
                      </div>
                      <div className="mt-1 text-xs text-[var(--grey-text)] truncate">
                        {sec.subjectFocus}
                      </div>
                    </div>
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--teal-surface)] text-[var(--teal-ink)]">
                      <Pencil className="h-4 w-4" />
                    </span>
                  </div>

                  <div className="border-t border-[var(--grey-border)] pt-2.5 flex items-center justify-between text-xs text-[var(--grey-text)] tabular-nums">
                    <span>{sec.studentCount} students</span>
                    <span>·</span>
                    <span>{sec.postCount} posts</span>
                    <span>·</span>
                    <span>{sec.examCount} exams</span>
                  </div>
                </motion.button>
              );
            })}
          </div>
        )}
      </section>

      {/* Active Section Stream + Roster */}
      {activeSection && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className={`${isStaff ? 'lg:col-span-8' : 'lg:col-span-12'} classory-card p-6 space-y-4`}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold flex items-center gap-2">
                  <Bell className="h-4.5 w-4.5 text-[var(--teal-ink)]" />
                  <span>{activeSection.displayName} · Announcements &amp; Feed</span>
                </h2>
                <p className="text-xs text-[var(--grey-text)]">
                  Teacher updates, assignments, and student doubts for {activeSection.displayName}.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowPostForm((v) => !v)}
                className="classory-btn inline-flex items-center gap-1.5 rounded-xl border border-[var(--grey-border)] bg-[var(--surface-elevated)] px-3.5 py-2 text-xs font-semibold text-[var(--ink)] hover:bg-[var(--grey-50)] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <MessageSquarePlus className="h-3.5 w-3.5 text-[var(--teal-ink)]" />
                {isStaff ? 'Post announcement' : 'Ask a doubt'}
              </button>
            </div>

            {showPostForm && (
              <form onSubmit={handleCreatePost} className="rounded-2xl border border-[var(--grey-border)] bg-[var(--grey-50)]/60 p-4 space-y-3">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <select
                    aria-label="Post type"
                    value={postKind}
                    onChange={(e) => setPostKind(e.target.value as 'announcement' | 'assignment' | 'doubt')}
                    className="rounded-xl border border-[var(--grey-border)] bg-[var(--surface-elevated)] px-3 py-2 text-xs font-semibold"
                  >
                    {isStaff && <option value="announcement">Announcement</option>}
                    {isStaff && <option value="assignment">Assignment</option>}
                    <option value="doubt">Doubt</option>
                  </select>
                  <input
                    type="text"
                    value={postSubject}
                    onChange={(e) => setPostSubject(e.target.value)}
                    placeholder="Subject"
                    className="rounded-xl border border-[var(--grey-border)] bg-[var(--surface-elevated)] px-3 py-2 text-xs"
                  />
                  <input
                    type="text"
                    required
                    value={postTitle}
                    onChange={(e) => setPostTitle(e.target.value)}
                    placeholder="Title"
                    className="rounded-xl border border-[var(--grey-border)] bg-[var(--surface-elevated)] px-3 py-2 text-xs"
                  />
                </div>
                <textarea
                  rows={2}
                  required
                  value={postBody}
                  onChange={(e) => setPostBody(e.target.value)}
                  placeholder="Write your announcement, assignment, or question…"
                  className="w-full rounded-xl border border-[var(--grey-border)] bg-[var(--surface-elevated)] px-3 py-2 text-xs"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowPostForm(false)}
                    className="rounded-xl border border-[var(--grey-border)] px-3.5 py-1.5 text-xs font-semibold cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingPost}
                    className="rounded-xl bg-[var(--teal-900)] px-4 py-1.5 text-xs font-semibold text-white cursor-pointer"
                  >
                    {savingPost ? 'Posting…' : 'Post'}
                  </button>
                </div>
              </form>
            )}

            {sectionPosts.length === 0 ? (
              <p className="text-xs text-[var(--grey-text)]">
                No announcements or posts for {activeSection.displayName} yet.
              </p>
            ) : (
              <div className="divide-y divide-[var(--grey-border)]">
                {sectionPosts.slice(0, 6).map((p) => (
                  <div key={p.id} className="py-3 first:pt-0 last:pb-0">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-[var(--ink)]">{p.title}</span>
                      <span className="text-[11px] font-semibold uppercase text-[var(--teal-ink)]">
                        {p.kind} · {p.subject}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-[var(--grey-text)]">{p.body}</p>
                    <div className="mt-1 text-[11px] text-[var(--grey-text)]">
                      {p.authorName} · {new Date(p.createdAt).toLocaleDateString()}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {isStaff && (
            <div className="lg:col-span-4 classory-card p-6 space-y-3">
              <h2 className="text-base font-bold flex items-center gap-2">
                <Users className="h-4.5 w-4.5 text-[var(--teal-ink)]" />
                <span>Section Roster ({sectionStudents.length})</span>
              </h2>
              {sectionStudents.length === 0 ? (
                <p className="text-xs text-[var(--grey-text)]">
                  No students assigned directly to {activeSection.displayName} yet.
                </p>
              ) : (
                <div className="divide-y divide-[var(--grey-border)] max-h-60 overflow-y-auto">
                  {sectionStudents.map((stu) => (
                    <div key={stu.id} className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <div className="font-semibold text-[var(--ink)] truncate">{stu.name}</div>
                        <div className="text-[11px] text-[var(--grey-text)] truncate">{stu.email}</div>
                      </div>
                      <span className="font-semibold text-[var(--teal-ink)] tabular-nums shrink-0">
                        {stu.streakDays}d streak
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Subject Workspaces Grid (Student view — Teacher Classrooms focuses on Grade & Section hubs) */}
      {!isStaff && (
        <section aria-labelledby="subject-workspaces-heading" className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <h2 id="subject-workspaces-heading" className="text-lg font-bold flex items-center gap-2">
              <BookOpen className="h-4.5 w-4.5 text-[var(--teal-ink)]" />
              <span>Subject Workspaces (Notes, PYQs, Quiz &amp; Progress)</span>
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {SUBJECT_CATALOG.map((subj) => {
              const subjectLessons = lessons.filter((l) =>
                l.subject.toLowerCase().includes(subj.key === 'maths' ? 'math' : subj.key)
              );
              return (
                <Link
                  key={subj.key}
                  to={`/app/classrooms/${subj.key}`}
                  className="classory-card classory-card-interactive p-5 flex flex-col justify-between gap-3"
                >
                  <div>
                    <div className="text-xs font-semibold text-[var(--teal-ink)]">{subj.shortLabel}</div>
                    <div className="mt-1 text-base font-bold text-[var(--ink)]">{subj.title}</div>
                    <p className="mt-1 text-xs text-[var(--grey-text)] line-clamp-2">{subj.description}</p>
                  </div>
                  <div className="border-t border-[var(--grey-border)] pt-2.5 text-xs font-semibold text-[var(--teal-ink)] tabular-nums">
                    {subjectLessons.length} {subjectLessons.length === 1 ? 'lesson' : 'lessons'} →
                  </div>
                </Link>
              );
            })}
          </div>
        </section>
      )}

      {/* Add Grade & Section Modal */}
      {showAddSection && isStaff && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs">
          <motion.div
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            className="w-full max-w-md classory-card p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between pb-3 border-b border-[var(--grey-border)]">
              <h2 className="text-base font-bold">Add Grade &amp; Section</h2>
              <button
                type="button"
                onClick={() => setShowAddSection(false)}
                aria-label="Close modal"
                className="p-1 text-[var(--grey-text)] hover:text-[var(--ink)] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleAddSectionSubmit} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="sec-grade" className="block text-xs font-semibold mb-1">
                    Grade
                  </label>
                  <input
                    id="sec-grade"
                    type="text"
                    required
                    value={newGradeLabel}
                    onChange={(e) => setNewGradeLabel(e.target.value)}
                    placeholder="Grade 10"
                    className="w-full rounded-xl border border-[var(--grey-border)] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="sec-section" className="block text-xs font-semibold mb-1">
                    Section
                  </label>
                  <input
                    id="sec-section"
                    type="text"
                    required
                    value={newSectionLabel}
                    onChange={(e) => setNewSectionLabel(e.target.value)}
                    placeholder="Section B"
                    className="w-full rounded-xl border border-[var(--grey-border)] px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="sec-focus" className="block text-xs font-semibold mb-1">
                  Subject focus
                </label>
                <input
                  id="sec-focus"
                  type="text"
                  value={newSubjectFocus}
                  onChange={(e) => setNewSubjectFocus(e.target.value)}
                  placeholder="Science & Mathematics"
                  className="w-full rounded-xl border border-[var(--grey-border)] px-3 py-2 text-sm"
                />
              </div>

              {sectionError && (
                <div role="alert" className="rounded-xl bg-[var(--red-50)] p-3 text-xs text-[var(--red)]">
                  {sectionError}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowAddSection(false)}
                  className="rounded-xl border border-[var(--grey-border)] px-4 py-2 text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingSection}
                  className="classory-btn rounded-xl bg-[var(--teal-900)] px-5 py-2 text-xs font-semibold text-white cursor-pointer"
                >
                  {savingSection ? 'Saving…' : 'Save Section'}
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}
    </div>
  );
};
