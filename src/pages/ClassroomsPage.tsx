import React, { useEffect, useState } from 'react';
import { BookOpen, FilePlus2, Link2, MessageSquare, Plus, Upload, Users } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import type { ClassroomPost, CsvImportSummary, LessonNote, UserProfile } from '../shared/types';

export const ClassroomsPage: React.FC = () => {
  const { user, apiFetch } = useAuth();
  const [posts, setPosts] = useState<ClassroomPost[]>([]);
  const [lessons, setLessons] = useState<LessonNote[]>([]);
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
  const [lessonChapter, setLessonChapter] = useState('Laws of Motion');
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
    const res = await apiFetch<{ posts: ClassroomPost[]; lessons: LessonNote[] }>('/api/classrooms');
    setPosts(res.posts ?? []);
    setLessons(res.lessons ?? []);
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
        subject: 'Science',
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
    setLessonStatus('Lesson note imported! Clay AI can now tutor students directly from this material.');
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

  const visiblePosts = posts.filter((p) => filterKind === 'all' || p.kind === filterKind);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="eyebrow text-[var(--teal-900)]">The class, in one place</p>
          <h1 className="mt-1 text-2xl font-bold sm:text-3xl">Classrooms &amp; Notes</h1>
        </div>

        <div className="flex flex-wrap gap-2">
          {isStaff && (
            <>
              <button
                type="button"
                onClick={() => setShowRosterPanel((v) => !v)}
                className="inline-flex items-center gap-2 rounded-xl border border-[var(--grey-border)] bg-white px-4 py-2 text-xs font-semibold text-[var(--ink)] hover:bg-[var(--grey-50)] cursor-pointer"
              >
                <Users className="h-4 w-4 text-[var(--teal-900)]" />
                Roster &amp; CSV Import ({students.length})
              </button>
              <button
                type="button"
                onClick={() => setShowLessonForm((v) => !v)}
                className="inline-flex items-center gap-2 rounded-xl border border-[var(--grey-border)] bg-white px-4 py-2 text-xs font-semibold text-[var(--ink)] hover:bg-[var(--grey-50)] cursor-pointer"
              >
                <FilePlus2 className="h-4 w-4 text-[var(--teal-900)]" />
                Import existing notes
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => setShowPostForm((v) => !v)}
            className="inline-flex items-center gap-2 rounded-xl bg-[var(--teal-900)] px-4 py-2 text-xs font-semibold text-white hover:opacity-95 cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            New post / doubt
          </button>
        </div>
      </div>

      {lessonStatus && (
        <div role="status" className="rounded-2xl bg-[var(--teal-50)] p-4 text-xs font-semibold text-[var(--teal-900)]">
          {lessonStatus}
        </div>
      )}

      {showRosterPanel && isStaff && (
        <div className="classory-card p-6 space-y-5">
          <div className="flex items-center justify-between gap-3">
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
                className="inline-flex items-center gap-2 rounded-xl bg-[var(--teal-900)] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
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
                className="inline-flex items-center gap-2 rounded-xl bg-[var(--ink)] px-4 py-2 text-xs font-semibold text-white disabled:opacity-40 cursor-pointer"
              >
                <Link2 className="h-3.5 w-3.5" />
                Link parent account
              </button>
            </form>
          </div>
        </div>
      )}

      {showLessonForm && isStaff && (
        <form onSubmit={handleImportLesson} className="classory-card p-6 space-y-4">
          <h2 className="text-base font-bold">Import teacher notes (grounds Clay AI)</h2>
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
              className="rounded-xl border border-[var(--grey-border)] px-4 py-2 text-xs font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-xl bg-[var(--teal-900)] px-5 py-2 text-xs font-semibold text-white cursor-pointer"
            >
              Save lesson to campus
            </button>
          </div>
        </form>
      )}

      {showPostForm && (
        <form onSubmit={handleCreatePost} className="classory-card p-6 space-y-4">
          <h2 className="text-base font-bold">Post to classroom</h2>
          <div className="flex gap-2">
            {(['announcement', 'assignment', 'doubt'] as const).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setPostKind(k)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold capitalize cursor-pointer ${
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
              className="rounded-xl border border-[var(--grey-border)] px-4 py-2 text-xs font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-xl bg-[var(--teal-900)] px-5 py-2 text-xs font-semibold text-white cursor-pointer"
            >
              Publish
            </button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Feed */}
        <div className="lg:col-span-7 space-y-4">
          <div className="flex flex-wrap gap-1.5">
            {(['all', 'announcement', 'assignment', 'doubt'] as const).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setFilterKind(k)}
                className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold capitalize cursor-pointer ${
                  filterKind === k
                    ? 'bg-[var(--teal-900)] text-white'
                    : 'bg-white border border-[var(--grey-border)] text-[var(--grey-text)]'
                }`}
              >
                {k === 'all' ? 'All updates' : `${k}s`}
              </button>
            ))}
          </div>

          {visiblePosts.map((post) => (
            <div key={post.id} className="classory-card p-5 space-y-2">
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

        {/* Uploaded Lessons Library */}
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
              <p className="text-xs text-[var(--grey-text)] line-clamp-3">{l.content}</p>
              <div className="flex items-center gap-1.5 text-[11px] text-[var(--grey-text)] pt-1">
                <MessageSquare className="h-3 w-3" />
                <span>Used by Clay AI · {l.teacherName}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
