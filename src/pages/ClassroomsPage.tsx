import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { motion } from 'motion/react';
import {
  ArrowLeft,
  Atom,
  BookOpen,
  Compass,
  Dna,
  FilePlus2,
  FlaskConical,
  GraduationCap,
  Info,
  Layers,
  Plus,
  Sparkles,
  Upload,
  Users,
  X,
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

export const ClassroomsPage: React.FC = () => {
  const { user, tenant, apiFetch } = useAuth();
  const { subjectKey } = useParams<{ subjectKey?: string }>();
  const navigate = useNavigate();
  const activeSubject = getSubjectDescriptor(subjectKey);

  const [activeTab, setActiveTab] = useState<'all' | 'mine'>('all');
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

  // Modal: New Classroom
  const [showCreateClassroom, setShowCreateClassroom] = useState(false);
  const [newClassroomName, setNewClassroomName] = useState('');
  const [newClassroomSubject, setNewClassroomSubject] = useState<SubjectKey>('physics');
  const [newClassroomGrade, setNewClassroomGrade] = useState('Class 11');

  // Modal: New Post / Note
  const [showLessonForm, setShowLessonForm] = useState(false);
  const [lessonSubject, setLessonSubject] = useState('Physics');
  const [lessonChapter, setLessonChapter] = useState('Motion under Gravity');
  const [lessonTitle, setLessonTitle] = useState('');
  const [lessonContent, setLessonContent] = useState('');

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

  const handleCreateClassroomSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setShowCreateClassroom(false);
    navigate(`/app/classrooms/${newClassroomSubject}`);
  };

  // If viewing a specific subject classroom, render the SubjectWorkspace
  if (activeSubject) {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <Link
            to="/app/classrooms"
            className="inline-flex items-center gap-2 text-xs font-semibold text-[#1A6560] dark:text-emerald-400 hover:underline"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to all classrooms</span>
          </Link>
          {isStaff && (
            <button
              type="button"
              onClick={() => setShowLessonForm((v) => !v)}
              className="classory-btn inline-flex items-center gap-2 rounded-xl bg-[#398C80] px-4 py-2 text-xs font-semibold text-white cursor-pointer shadow-xs"
            >
              <FilePlus2 className="h-4 w-4" />
              <span>Add lesson note</span>
            </button>
          )}
        </div>

        {showLessonForm && isStaff && (
          <form
            onSubmit={handleImportLesson}
            className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-emerald-950 dark:bg-[#12211C] space-y-4"
          >
            <h2 className="text-base font-bold">Add study note to {activeSubject.title}</h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <input
                type="text"
                value={lessonSubject}
                onChange={(e) => setLessonSubject(e.target.value)}
                placeholder="Subject"
                className="rounded-xl border border-slate-200 dark:border-emerald-950 px-3 py-2 text-sm bg-transparent"
              />
              <input
                type="text"
                value={lessonChapter}
                onChange={(e) => setLessonChapter(e.target.value)}
                placeholder="Chapter"
                className="rounded-xl border border-slate-200 dark:border-emerald-950 px-3 py-2 text-sm bg-transparent"
              />
              <input
                type="text"
                required
                value={lessonTitle}
                onChange={(e) => setLessonTitle(e.target.value)}
                placeholder="Lesson title"
                className="rounded-xl border border-slate-200 dark:border-emerald-950 px-3 py-2 text-sm bg-transparent"
              />
            </div>
            <textarea
              rows={4}
              required
              value={lessonContent}
              onChange={(e) => setLessonContent(e.target.value)}
              placeholder="Paste lesson note content…"
              className="w-full rounded-xl border border-slate-200 dark:border-emerald-950 px-3.5 py-2.5 text-sm bg-transparent"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowLessonForm(false)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="classory-btn rounded-xl bg-[#398C80] px-5 py-2 text-xs font-semibold text-white cursor-pointer"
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
                answers: selectedIndices,
                subject: activeSubject.title,
                chapter: dailyPractice.chapterTitle,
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

  // Exact reference layout for /app/classrooms (step_781_media_0.jpg to media_3.jpg):
  return (
    <div className="space-y-6">
      {/* 1. Notice Info Callout Box (matching step_781_media_0.jpg) */}
      <div className="rounded-2xl border border-[#DEE3F3] dark:border-[#263750] bg-[#F0F2FA] dark:bg-[#152238] px-4 py-3 text-xs sm:text-sm text-slate-700 dark:text-slate-300 flex items-center justify-between gap-3 shadow-xs">
        <div className="flex items-center gap-2.5 min-w-0">
          <Info className="h-4.5 w-4.5 text-[#4E66DF] shrink-0" />
          <span className="truncate sm:whitespace-normal">
            You&apos;re viewing all classrooms in your organization. Switch to <strong className="font-semibold text-slate-900 dark:text-white">Mine</strong> to see classrooms you created.
          </span>
        </div>
      </div>

      {/* 2. Controls Row: Pill Switchers (All Classrooms | Mine) and + Classroom Button */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        {/* Left Pill Switcher */}
        <div className="inline-flex items-center gap-1 rounded-full bg-slate-100 dark:bg-slate-800/60 p-1">
          <button
            type="button"
            onClick={() => setActiveTab('all')}
            className={`classory-btn rounded-full px-5 py-2 text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
              activeTab === 'all'
                ? 'bg-[#398C80] text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            All Classrooms
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('mine')}
            className={`classory-btn rounded-full px-5 py-2 text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
              activeTab === 'mine'
                ? 'bg-[#398C80] text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Mine
          </button>
        </div>

        {/* Right Action Button */}
        <button
          type="button"
          onClick={() => setShowCreateClassroom(true)}
          className="classory-btn inline-flex items-center gap-2 rounded-full sm:rounded-xl bg-[#398C80] hover:bg-[#2F776C] px-5 py-2.5 text-xs sm:text-sm font-semibold text-white shadow-xs transition-colors cursor-pointer shrink-0"
        >
          <Plus className="h-4.5 w-4.5" />
          <span>Classroom</span>
        </button>
      </div>

      {/* 3. Main Content: Empty State vs Classroom Cards Grid */}
      {activeTab === 'mine' ? (
        /* Empty State (matching step_781_media_3.jpg exactly) */
        <div className="rounded-3xl border border-slate-200/80 dark:border-emerald-950/40 bg-white/60 dark:bg-[#12211C]/60 py-20 px-6 text-center shadow-xs">
          <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-[#EDE9FE] dark:bg-purple-950/40 text-[#7C3AED] mb-5 shadow-xs">
            <Users className="h-9 w-9" />
          </div>
          <h2 className="text-xl sm:text-2xl font-bold text-slate-800 dark:text-slate-100 tracking-tight">
            No classrooms in this organization yet
          </h2>
          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            Once teachers create classrooms, they appear here.
          </p>
          <button
            type="button"
            onClick={() => setShowCreateClassroom(true)}
            className="classory-btn mt-6 inline-flex items-center gap-2 rounded-xl bg-[#398C80] px-5 py-2.5 text-xs font-semibold text-white cursor-pointer shadow-xs"
          >
            <Plus className="h-4 w-4" />
            <span>Create your first classroom</span>
          </button>
        </div>
      ) : (
        /* 3-Column Classroom Cards Grid (matching step_781_media_0.jpg & media_2.jpg) */
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {SUBJECT_CATALOG.map((subj, idx) => {
            const subjectLessons = lessons.filter((l) =>
              l.subject.toLowerCase().includes(subj.key === 'maths' ? 'math' : subj.key)
            );
            const teacherInitials = user?.name
              ? user.name.slice(0, 2).toUpperCase()
              : 'RS';

            return (
              <motion.div
                key={subj.key}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2, delay: idx * 0.05 }}
              >
                <Link
                  to={`/app/classrooms/${subj.key}`}
                  className="group block rounded-3xl border border-slate-200/90 dark:border-emerald-950/60 bg-white dark:bg-[#12211C] overflow-hidden shadow-xs hover:shadow-md transition-all h-full flex flex-col justify-between"
                >
                  {/* Upper preview area: clean styled banner placeholder */}
                  <div className="relative h-44 bg-gradient-to-br from-slate-100 to-slate-200 dark:from-slate-800 dark:to-slate-900 p-5 flex flex-col justify-between">
                    <div className="flex items-center justify-between">
                      <span className="rounded-full bg-white/90 dark:bg-black/60 backdrop-blur-xs px-3 py-1 text-[11px] font-bold text-slate-700 dark:text-slate-200 uppercase tracking-wider">
                        {subj.shortLabel} · Class 11
                      </span>
                      <span className="rounded-full bg-[#E0F2EE] text-[#1B6D63] dark:bg-[#15342F] dark:text-[#5EEAD4] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider">
                        Active
                      </span>
                    </div>

                    <div className="space-y-1">
                      <div className="text-xl font-extrabold text-slate-800 dark:text-white group-hover:text-[#1A6560] dark:group-hover:text-emerald-400 transition-colors">
                        {subj.title}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 line-clamp-1">
                        {subj.description}
                      </div>
                    </div>
                  </div>

                  {/* Lower metadata area */}
                  <div className="p-5 space-y-4">
                    <div className="space-y-1.5">
                      <div className="h-2 w-3/4 bg-slate-100 dark:bg-slate-800 rounded-full" />
                      <div className="h-2 w-1/2 bg-slate-100 dark:bg-slate-800 rounded-full" />
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-emerald-950/40">
                      <div className="flex items-center gap-2.5">
                        <div className="h-7 w-7 rounded-full bg-[#1B6D63] text-white text-[10px] font-bold flex items-center justify-center">
                          {teacherInitials}
                        </div>
                        <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                          Faculty instructor
                        </span>
                      </div>
                      <span className="text-xs font-semibold text-[#1B6D63] dark:text-emerald-400">
                        {subjectLessons.length} {subjectLessons.length === 1 ? 'lesson' : 'lessons'} →
                      </span>
                    </div>
                  </div>
                </Link>
              </motion.div>
            );
          })}
        </div>
      )}

      {/* Create Classroom Modal */}
      {showCreateClassroom && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs">
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="w-full max-w-lg rounded-3xl bg-white dark:bg-[#12211C] p-6 shadow-2xl border border-slate-200 dark:border-emerald-950 space-y-4"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-emerald-950">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Create new classroom
              </h2>
              <button
                type="button"
                onClick={() => setShowCreateClassroom(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleCreateClassroomSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Classroom Name
                </label>
                <input
                  type="text"
                  required
                  value={newClassroomName}
                  onChange={(e) => setNewClassroomName(e.target.value)}
                  placeholder="e.g. Physics Grade 11 — Mechanics & Waves"
                  className="w-full rounded-xl border border-slate-200 dark:border-emerald-950 px-3.5 py-2 text-sm bg-transparent"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Subject Catalog
                  </label>
                  <select
                    value={newClassroomSubject}
                    onChange={(e) => setNewClassroomSubject(e.target.value as SubjectKey)}
                    className="w-full rounded-xl border border-slate-200 dark:border-emerald-950 px-3.5 py-2 text-sm bg-transparent"
                  >
                    <option value="physics">Physics</option>
                    <option value="chemistry">Chemistry</option>
                    <option value="maths">Mathematics</option>
                    <option value="biology">Biology</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Grade / Section
                  </label>
                  <input
                    type="text"
                    value={newClassroomGrade}
                    onChange={(e) => setNewClassroomGrade(e.target.value)}
                    placeholder="Class 11"
                    className="w-full rounded-xl border border-slate-200 dark:border-emerald-950 px-3.5 py-2 text-sm bg-transparent"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreateClassroom(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="classory-btn rounded-xl bg-[#398C80] px-5 py-2 text-xs font-semibold text-white"
                >
                  Create classroom
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}
    </div>
  );
};
