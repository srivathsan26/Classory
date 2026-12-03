import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Award,
  BookOpen,
  CheckCircle2,
  Clock,
  Edit3,
  Lock,
  Plus,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import type {
  CompetitiveAssessment,
  CompetitiveNote,
  CompetitiveOverviewData,
  CompetitiveQuestion,
  CompetitiveTrackId,
} from '../shared/types';

export const NeetJeePage: React.FC = () => {
  const { user, tenant, apiFetch } = useAuth();
  const [data, setData] = useState<CompetitiveOverviewData | null>(null);
  const [upgradeRequired, setUpgradeRequired] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [statusMsg, setStatusMsg] = useState('');

  // Filters & interactive views
  const [activeTrack, setActiveTrack] = useState<CompetitiveTrackId>('NEET');
  const [activeSubject, setActiveSubject] = useState<string>('All');
  const [tab, setTab] = useState<'notes' | 'questions' | 'tests' | 'report'>('notes');
  const [selectedTracksToAdopt, setSelectedTracksToAdopt] = useState<CompetitiveTrackId[]>(['NEET']);
  const [adopting, setAdopting] = useState(false);

  // Interactive MCQ practice state
  const [pickedAnswers, setPickedAnswers] = useState<Record<string, string>>({});

  // Teacher note edit modal/inline state
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [editNoteTitle, setEditNoteTitle] = useState('');
  const [editNoteSummary, setEditNoteSummary] = useState('');
  const [editNoteContent, setEditNoteContent] = useState('');

  // Teacher add custom MCQ state
  const [showAddQ, setShowAddQ] = useState(false);
  const [newQSubject, setNewQSubject] = useState('Physics');
  const [newQChapter, setNewQChapter] = useState('Rotation');
  const [newQYear, setNewQYear] = useState('School PYQ 2026');
  const [newQPrompt, setNewQPrompt] = useState('');
  const [newQOpts, setNewQOpts] = useState(['', '', '', '']);
  const [newQCorrectIdx, setNewQCorrectIdx] = useState(0);
  const [newQSolution, setNewQSolution] = useState('');

  // Interactive mock/daily runner state
  const [runningAssessment, setRunningAssessment] = useState<CompetitiveAssessment | null>(null);
  const [mockAnswers, setMockAnswers] = useState<Record<string, string>>({});
  const [mockSubmitted, setMockSubmitted] = useState(false);

  const isStaff = user?.role === 'teacher' || user?.role === 'principal' || user?.role === 'correspondent';

  const loadData = async () => {
    setLoading(true);
    setError('');
    setUpgradeRequired(false);
    try {
      const res = await apiFetch<CompetitiveOverviewData>('/api/competitive');
      setData(res);
      if (res.adoptedTracks.length > 0) {
        setSelectedTracksToAdopt(res.adoptedTracks);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to load NEET & JEE library.';
      if (msg.toLowerCase().includes('premium')) {
        setUpgradeRequired(true);
      } else {
        setError(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (tenant && tenant.plan !== 'enterprise_premium') {
      setUpgradeRequired(true);
      setLoading(false);
      return;
    }
    loadData();
  }, [tenant?.plan]);

  const subjectsForTrack = useMemo(() => {
    if (!data) return [];
    const set = new Set(data.notes.filter((n) => n.track === activeTrack).map((n) => n.subject));
    return ['All', ...Array.from(set)];
  }, [data, activeTrack]);

  const filteredNotes = useMemo(() => {
    if (!data) return [];
    return data.notes.filter(
      (n) => n.track === activeTrack && (activeSubject === 'All' || n.subject === activeSubject)
    );
  }, [data, activeTrack, activeSubject]);

  const filteredQuestions = useMemo(() => {
    if (!data) return [];
    return data.questions.filter(
      (q) => q.track === activeTrack && (activeSubject === 'All' || q.subject === activeSubject)
    );
  }, [data, activeTrack, activeSubject]);

  const filteredAssessments = useMemo(() => {
    if (!data) return [];
    return data.assessments.filter((a) => a.track === activeTrack);
  }, [data, activeTrack]);

  const activeReport = useMemo(() => {
    if (!data) return null;
    return data.batchReports.find((r) => r.track === activeTrack) ?? data.batchReports[0] ?? null;
  }, [data, activeTrack]);

  const handleAdoptTracks = async () => {
    if (selectedTracksToAdopt.length === 0) return;
    setAdopting(true);
    setError('');
    setStatusMsg('');
    try {
      const res = await apiFetch<{
        coursesAdded: number;
        questionsAdded: number;
        adoptedTracks: CompetitiveTrackId[];
        overview: CompetitiveOverviewData;
      }>('/api/competitive/adopt', {
        method: 'POST',
        body: JSON.stringify({ tracks: selectedTracksToAdopt }),
      });
      setData(res.overview);
      setStatusMsg(
        `Loaded ${selectedTracksToAdopt.join(' & ')} into school workspace (${res.coursesAdded} new course pack, ${res.questionsAdded} NCERT MCQs imported into Question Bank).`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load tracks.');
    } finally {
      setAdopting(false);
    }
  };

  const startEditNote = (note: CompetitiveNote) => {
    setEditingNoteId(note.id);
    setEditNoteTitle(note.title);
    setEditNoteSummary(note.summary);
    setEditNoteContent(note.content);
  };

  const saveEditNote = async (noteId: string) => {
    setError('');
    try {
      const updated = await apiFetch<CompetitiveOverviewData>(`/api/competitive/notes/${noteId}`, {
        method: 'PUT',
        body: JSON.stringify({
          title: editNoteTitle,
          summary: editNoteSummary,
          content: editNoteContent,
        }),
      });
      setData(updated);
      setEditingNoteId(null);
      setStatusMsg('Topic note updated for all teachers and students in your school.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save note.');
    }
  };

  const handleAddQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    const validOpts = newQOpts.map((o) => o.trim()).filter(Boolean);
    if (!newQPrompt.trim() || validOpts.length < 2) {
      setError('Enter a question stem and at least 2 options.');
      return;
    }
    setError('');
    try {
      const updated = await apiFetch<CompetitiveOverviewData>('/api/competitive/questions', {
        method: 'POST',
        body: JSON.stringify({
          track: activeTrack,
          subject: newQSubject,
          chapter: newQChapter,
          difficulty: 'medium',
          yearTag: newQYear,
          prompt: newQPrompt.trim(),
          options: validOpts,
          correctAnswer: validOpts[Math.min(newQCorrectIdx, validOpts.length - 1)],
          solution: newQSolution.trim() || 'Reviewed and verified by school faculty.',
        }),
      });
      setData(updated);
      setShowAddQ(false);
      setNewQPrompt('');
      setNewQOpts(['', '', '', '']);
      setNewQSolution('');
      setStatusMsg(`Added custom ${activeTrack} question to your school library.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add question.');
    }
  };

  if (loading) {
    return <div className="classory-card p-8 text-sm text-[var(--grey-text)]">Loading NEET &amp; JEE library…</div>;
  }

  // Basic Plan Upgrade Prompt
  if (upgradeRequired || (tenant && tenant.plan !== 'enterprise_premium')) {
    return (
      <div className="space-y-6">
        <div>
          <p className="eyebrow text-[var(--teal-900)]">In-House Competitive Coaching</p>
          <h1 className="mt-1 text-2xl font-bold sm:text-3xl">NEET &amp; JEE Content Library</h1>
        </div>

        <div className="classory-card p-8 border-[var(--coral)] bg-white space-y-5">
          <div className="flex items-start gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[var(--peach-50)] text-[var(--red)]">
              <Lock className="h-6 w-6" />
            </div>
            <div>
              <span className="inline-flex rounded-full bg-[var(--peach-50)] px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[var(--red)]">
                Enterprise Premium Add-on
              </span>
              <h2 className="mt-2 text-xl font-bold text-[var(--ink)]">
                Upgrade {tenant?.shortName ?? 'your school'} to unlock NEET &amp; JEE in-house prep
              </h2>
              <p className="mt-1.5 text-sm text-[var(--grey-text)] max-w-2xl">
                Your school is currently on the <strong>Enterprise Basic</strong> plan. Upgrade to Enterprise Premium to give Class 11–12 learners NCERT-mapped topic notes, 120+ tagged previous-year MCQs, weekday daily practice sets, weekend NTA-pattern mocks, and chapter-by-chapter weak area reports.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 text-xs">
            <div className="rounded-xl bg-[var(--grey-50)] p-4">
              <div className="font-bold text-[var(--ink)]">NEET &amp; JEE Tracks</div>
              <div className="mt-1 text-[var(--grey-text)]">Physics, Chemistry, Biology &amp; Maths mapped directly to NCERT Class 11 chapters.</div>
            </div>
            <div className="rounded-xl bg-[var(--grey-50)] p-4">
              <div className="font-bold text-[var(--ink)]">Weekday Sets + Weekend Mocks</div>
              <div className="mt-1 text-[var(--grey-text)]">Timed NTA-pattern papers (+4 / -1) run inside your own school subdomain.</div>
            </div>
            <div className="rounded-xl bg-[var(--grey-50)] p-4">
              <div className="font-bold text-[var(--ink)]">Batch Weakest-Chapter Report</div>
              <div className="mt-1 text-[var(--grey-text)]">Spot weak chapters per batch (e.g. Rotation, Thermodynamics, Plant kingdom) instantly.</div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            {(user?.role === 'principal' || user?.role === 'correspondent') ? (
              <Link
                to="/app/branding"
                className="inline-flex items-center gap-2 rounded-xl bg-[var(--teal-900)] px-5 py-2.5 text-sm font-semibold text-white hover:opacity-95"
              >
                <Sparkles className="h-4 w-4" />
                Switch plan in School Governance
              </Link>
            ) : (
              <span className="text-xs font-medium text-[var(--grey-text)]">
                Ask your school Principal or Trust Office to enable Enterprise Premium in School Governance.
              </span>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="eyebrow text-[var(--teal-900)]">Enterprise Premium · Class 11 NCERT-Mapped</p>
          <h1 className="mt-1 text-2xl font-bold sm:text-3xl">NEET &amp; JEE Content Library</h1>
          <p className="mt-1 text-sm text-[var(--grey-text)]">
            Preloaded <strong>Sample Content</strong> (2 chapters per subject, 10+ PYQ-tagged MCQs per chapter, daily sets, and 1 full mock per track). Every note and question is editable by your faculty.
          </p>
        </div>
        <span className="rounded-full bg-[var(--peach-50)] px-3.5 py-1.5 text-xs font-bold text-[var(--red)]">
          Sample Content · Ready to Customise
        </span>
      </div>

      {error && (
        <div role="alert" className="rounded-2xl bg-[var(--red-50)] p-4 text-sm text-[var(--red)]">
          {error}
        </div>
      )}
      {statusMsg && (
        <div role="status" className="rounded-2xl bg-[var(--teal-50)] p-4 text-sm font-semibold text-[var(--teal-900)] flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{statusMsg}</span>
        </div>
      )}

      {/* Pick Your Tracks Onboarding Card (Staff) */}
      {isStaff && (
        <div className="classory-card p-5 flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="text-sm font-bold text-[var(--ink)]">Pick your school&apos;s competitive tracks</div>
            <p className="text-xs text-[var(--grey-text)] mt-0.5">
              Load selected tracks directly into School Courses &amp; Question Bank. Active:{' '}
              <strong>{data?.adoptedTracks.join(', ') || 'None selected'}</strong>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {(['NEET', 'JEE'] as CompetitiveTrackId[]).map((tr) => {
              const checked = selectedTracksToAdopt.includes(tr);
              return (
                <label
                  key={tr}
                  className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold cursor-pointer ${
                    checked
                      ? 'border-[var(--teal-900)] bg-[var(--teal-50)] text-[var(--teal-900)]'
                      : 'border-[var(--grey-border)] bg-white text-[var(--grey-text)]'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={(e) => {
                      setSelectedTracksToAdopt((prev) =>
                        e.target.checked ? Array.from(new Set([...prev, tr])) : prev.filter((x) => x !== tr)
                      );
                    }}
                    className="accent-[var(--teal-900)]"
                  />
                  <span>{tr === 'NEET' ? 'NEET (Phy · Chem · Bio)' : 'JEE (Phy · Chem · Maths)'}</span>
                </label>
              );
            })}
            <button
              type="button"
              disabled={adopting || selectedTracksToAdopt.length === 0}
              onClick={handleAdoptTracks}
              className="rounded-xl bg-[var(--teal-900)] px-4 py-2 text-xs font-semibold text-white hover:opacity-95 disabled:opacity-50 cursor-pointer"
            >
              {adopting ? 'Loading tracks…' : 'Load into Courses & Bank'}
            </button>
          </div>
        </div>
      )}

      {/* Track Switcher + Subject Filter + Section Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          {(['NEET', 'JEE'] as CompetitiveTrackId[]).map((tr) => (
            <button
              key={tr}
              type="button"
              onClick={() => {
                setActiveTrack(tr);
                setActiveSubject('All');
                setRunningAssessment(null);
              }}
              className={`min-h-[44px] rounded-xl px-5 py-2 text-sm font-bold cursor-pointer ${
                activeTrack === tr
                  ? 'bg-[var(--ink)] text-white'
                  : 'bg-white border border-[var(--grey-border)] text-[var(--grey-text)]'
              }`}
            >
              {tr} Track
            </button>
          ))}
        </div>

        <div className="flex flex-wrap gap-1.5">
          {subjectsForTrack.map((sub) => (
            <button
              key={sub}
              type="button"
              onClick={() => setActiveSubject(sub)}
              className={`rounded-xl px-3.5 py-2 text-xs font-semibold cursor-pointer ${
                activeSubject === sub
                  ? 'bg-[var(--teal-50)] text-[var(--teal-900)] border border-[var(--teal-500)]'
                  : 'bg-white border border-[var(--grey-border)] text-[var(--grey-text)]'
              }`}
            >
              {sub}
            </button>
          ))}
        </div>
      </div>

      {/* Navigation Sub-tabs */}
      <div className="flex flex-wrap gap-2 border-b border-[var(--grey-border)] pb-3">
        {[
          { id: 'notes', label: `Topic notes (${filteredNotes.length})` },
          { id: 'questions', label: `Chapter MCQs & PYQs (${filteredQuestions.length})` },
          { id: 'tests', label: `Daily sets & Full mocks (${filteredAssessments.length})` },
          { id: 'report', label: 'Batch weak-area report' },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id as typeof tab)}
            className={`rounded-xl px-4 py-2 text-xs font-semibold cursor-pointer ${
              tab === item.id
                ? 'bg-[var(--teal-900)] text-white'
                : 'bg-white border border-[var(--grey-border)] text-[var(--grey-text)] hover:text-[var(--ink)]'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* TAB 1: NCERT-Mapped Topic Notes */}
      {tab === 'notes' && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {filteredNotes.map((note) => (
            <div key={note.id} className="classory-card p-6 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-xs font-semibold text-[var(--teal-900)]">
                    {note.subject} · {note.chapter}
                  </div>
                  <h2 className="mt-1 text-base font-bold text-[var(--ink)]">{note.title}</h2>
                  <div className="mt-1 text-[11px] font-medium text-[var(--grey-text)]">{note.ncertMapping}</div>
                </div>
                {note.isSample && (
                  <span className="shrink-0 rounded-lg bg-[var(--grey-50)] px-2.5 py-1 text-[11px] font-semibold text-[var(--grey-text)]">
                    Sample
                  </span>
                )}
              </div>

              {editingNoteId === note.id ? (
                <div className="space-y-3 pt-2">
                  <input
                    type="text"
                    value={editNoteTitle}
                    onChange={(e) => setEditNoteTitle(e.target.value)}
                    className="w-full rounded-xl border border-[var(--grey-border)] px-3 py-2 text-xs font-semibold"
                  />
                  <input
                    type="text"
                    value={editNoteSummary}
                    onChange={(e) => setEditNoteSummary(e.target.value)}
                    className="w-full rounded-xl border border-[var(--grey-border)] px-3 py-2 text-xs"
                  />
                  <textarea
                    rows={4}
                    value={editNoteContent}
                    onChange={(e) => setEditNoteContent(e.target.value)}
                    className="w-full rounded-xl border border-[var(--grey-border)] px-3 py-2 text-xs"
                  />
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => saveEditNote(note.id)}
                      className="rounded-xl bg-[var(--teal-900)] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
                    >
                      Save note
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingNoteId(null)}
                      className="rounded-xl border border-[var(--grey-border)] px-4 py-2 text-xs font-semibold text-[var(--grey-text)] cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <p className="text-xs font-medium text-[var(--ink)]">{note.summary}</p>
                  <div className="rounded-xl bg-[var(--grey-50)] p-3.5 text-xs leading-relaxed text-[var(--grey-text)]">
                    {note.content}
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-[var(--grey-text)] pt-1">
                    <span>Updated by {note.updatedBy}</span>
                    {isStaff && (
                      <button
                        type="button"
                        onClick={() => startEditNote(note)}
                        className="inline-flex items-center gap-1 font-semibold text-[var(--teal-900)] hover:underline cursor-pointer"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        Edit note
                      </button>
                    )}
                  </div>
                </>
              )}
            </div>
          ))}
        </div>
      )}

      {/* TAB 2: Chapter MCQs & PYQs */}
      {tab === 'questions' && (
        <div className="space-y-4">
          {isStaff && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setShowAddQ((prev) => !prev)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--teal-900)] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                {showAddQ ? 'Close question form' : `Add ${activeTrack} MCQ`}
              </button>
            </div>
          )}

          {showAddQ && isStaff && (
            <form onSubmit={handleAddQuestion} className="classory-card p-6 space-y-3">
              <h3 className="text-sm font-bold">Add custom NCERT / PYQ MCQ ({activeTrack})</h3>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <input
                  type="text"
                  value={newQSubject}
                  onChange={(e) => setNewQSubject(e.target.value)}
                  placeholder="Subject"
                  className="rounded-xl border border-[var(--grey-border)] px-3 py-2 text-xs"
                />
                <input
                  type="text"
                  value={newQChapter}
                  onChange={(e) => setNewQChapter(e.target.value)}
                  placeholder="Chapter"
                  className="rounded-xl border border-[var(--grey-border)] px-3 py-2 text-xs"
                />
                <input
                  type="text"
                  value={newQYear}
                  onChange={(e) => setNewQYear(e.target.value)}
                  placeholder="Year tag (e.g. NEET 2024)"
                  className="rounded-xl border border-[var(--grey-border)] px-3 py-2 text-xs"
                />
              </div>
              <textarea
                rows={2}
                value={newQPrompt}
                onChange={(e) => setNewQPrompt(e.target.value)}
                placeholder="Enter question stem…"
                className="w-full rounded-xl border border-[var(--grey-border)] px-3 py-2 text-xs"
              />
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {newQOpts.map((opt, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <input
                      type="radio"
                      name="newQCorrect"
                      checked={newQCorrectIdx === idx}
                      onChange={() => setNewQCorrectIdx(idx)}
                      aria-label={`Mark option ${idx + 1} correct`}
                    />
                    <input
                      type="text"
                      value={opt}
                      onChange={(e) => {
                        const copy = [...newQOpts];
                        copy[idx] = e.target.value;
                        setNewQOpts(copy);
                      }}
                      placeholder={`Option ${idx + 1}`}
                      className="flex-1 rounded-xl border border-[var(--grey-border)] px-3 py-1.5 text-xs"
                    />
                  </div>
                ))}
              </div>
              <input
                type="text"
                value={newQSolution}
                onChange={(e) => setNewQSolution(e.target.value)}
                placeholder="Worked solution…"
                className="w-full rounded-xl border border-[var(--grey-border)] px-3 py-2 text-xs"
              />
              <button
                type="submit"
                className="rounded-xl bg-[var(--teal-900)] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
              >
                Save MCQ to library
              </button>
            </form>
          )}

          <div className="space-y-3">
            {filteredQuestions.map((q: CompetitiveQuestion, idx: number) => {
              const picked = pickedAnswers[q.id];
              const isCorrect = picked && picked === q.correctAnswer;
              return (
                <div key={q.id} className="classory-card p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-[var(--teal-900)]">
                      Q{idx + 1} · {q.subject} · {q.chapter}
                    </span>
                    <div className="flex items-center gap-2 text-[11px] text-[var(--grey-text)]">
                      <span className="rounded-lg bg-[var(--teal-50)] px-2 py-0.5 font-semibold text-[var(--teal-900)]">
                        {q.yearTag}
                      </span>
                      <span className="capitalize">{q.difficulty}</span>
                    </div>
                  </div>

                  <p className="text-sm font-semibold text-[var(--ink)]">{q.prompt}</p>

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {q.options.map((opt) => {
                      const active = picked === opt;
                      const showRight = picked && opt === q.correctAnswer;
                      return (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => setPickedAnswers((prev) => ({ ...prev, [q.id]: opt }))}
                          className={`min-h-[44px] rounded-xl border px-3.5 py-2 text-left text-xs cursor-pointer transition-colors ${
                            showRight
                              ? 'border-[var(--teal-500)] bg-[var(--teal-50)] font-semibold text-[var(--teal-900)]'
                              : active
                              ? 'border-[var(--red)] bg-[var(--red-50)] text-[var(--red)] font-semibold'
                              : 'border-[var(--grey-border)] bg-white hover:bg-[var(--grey-50)]'
                          }`}
                        >
                          {opt}
                        </button>
                      );
                    })}
                  </div>

                  {picked && (
                    <div
                      className={`rounded-xl p-3 text-xs flex items-start gap-2 ${
                        isCorrect ? 'bg-[var(--teal-50)] text-[var(--teal-900)]' : 'bg-[var(--red-50)] text-[var(--red)]'
                      }`}
                    >
                      {isCorrect ? (
                        <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
                      ) : (
                        <XCircle className="h-4 w-4 shrink-0 mt-0.5" />
                      )}
                      <div>
                        <strong>{isCorrect ? 'Correct!' : `Answer: ${q.correctAnswer}`}</strong> · {q.solution}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 3: Daily Sets & Weekend Full Mocks */}
      {tab === 'tests' && (
        <div className="space-y-5">
          {runningAssessment ? (
            <div className="classory-card p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--grey-border)] pb-4">
                <div>
                  <span className="text-xs font-bold uppercase text-[var(--teal-900)]">
                    {runningAssessment.scheduleTag} · {runningAssessment.patternLabel}
                  </span>
                  <h2 className="mt-1 text-xl font-bold">{runningAssessment.title}</h2>
                </div>
                <div className="flex items-center gap-3">
                  <span className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--ink)] px-3.5 py-2 text-xs font-bold text-white">
                    <Clock className="h-3.5 w-3.5 text-[var(--coral)]" />
                    {runningAssessment.durationMinutes} min
                  </span>
                  <button
                    type="button"
                    onClick={() => setRunningAssessment(null)}
                    className="rounded-xl border border-[var(--grey-border)] px-3 py-2 text-xs font-semibold text-[var(--grey-text)] cursor-pointer"
                  >
                    Back to tests
                  </button>
                </div>
              </div>

              <div className="space-y-4">
                {runningAssessment.questions.map((q, idx) => (
                  <div key={q.id} className="rounded-2xl border border-[var(--grey-border)] p-4 space-y-2.5">
                    <div className="flex items-center justify-between text-xs text-[var(--grey-text)]">
                      <span className="font-semibold text-[var(--teal-900)]">
                        Q{idx + 1} · {q.subject} · {q.chapter}
                      </span>
                      <span>{q.yearTag}</span>
                    </div>
                    <p className="text-sm font-semibold">{q.prompt}</p>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {q.options.map((opt) => (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => !mockSubmitted && setMockAnswers((prev) => ({ ...prev, [q.id]: opt }))}
                          className={`min-h-[44px] rounded-xl border px-3 py-2 text-left text-xs cursor-pointer ${
                            mockAnswers[q.id] === opt
                              ? 'border-[var(--teal-900)] bg-[var(--teal-50)] font-semibold text-[var(--teal-900)]'
                              : 'border-[var(--grey-border)] bg-white'
                          }`}
                        >
                          {opt}
                        </button>
                      ))}
                    </div>
                    {mockSubmitted && (
                      <div className="text-xs text-[var(--grey-text)]">
                        Correct answer: <strong className="text-[var(--teal-900)]">{q.correctAnswer}</strong> — {q.solution}
                      </div>
                    )}
                  </div>
                ))}
              </div>

              {!mockSubmitted ? (
                <button
                  type="button"
                  onClick={() => setMockSubmitted(true)}
                  className="rounded-xl bg-[var(--teal-900)] px-6 py-3 text-sm font-semibold text-white cursor-pointer"
                >
                  Score sample preview (+4 / -1)
                </button>
              ) : (
                <div className="rounded-2xl bg-[var(--teal-50)] p-4 text-sm font-semibold text-[var(--teal-900)]">
                  Preview scored:{' '}
                  {runningAssessment.questions.reduce((acc, q) => {
                    const ans = mockAnswers[q.id];
                    if (!ans) return acc;
                    return ans === q.correctAnswer ? acc + 4 : acc - 1;
                  }, 0)}{' '}
                  marks across {runningAssessment.questions.length} sampled questions.
                </div>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              {filteredAssessments.map((assess) => (
                <div key={assess.id} className="classory-card p-6 flex flex-col justify-between gap-4">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold uppercase text-[var(--teal-900)]">{assess.scheduleTag}</span>
                      <span className="text-[11px] font-semibold text-[var(--grey-text)]">Sample</span>
                    </div>
                    <h3 className="mt-1.5 text-base font-bold">{assess.title}</h3>
                    <p className="mt-1 text-xs text-[var(--grey-text)]">{assess.patternLabel}</p>
                    <div className="mt-4 grid grid-cols-2 gap-2 text-xs text-[var(--grey-text)]">
                      <div className="rounded-xl bg-[var(--grey-50)] p-2.5">
                        Timing: <strong className="text-[var(--ink)]">{assess.durationMinutes} min</strong>
                      </div>
                      <div className="rounded-xl bg-[var(--grey-50)] p-2.5">
                        Scale: <strong className="text-[var(--ink)]">{assess.maxMarks} marks</strong>
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setRunningAssessment(assess);
                      setMockAnswers({});
                      setMockSubmitted(false);
                    }}
                    className="w-full rounded-xl bg-[var(--teal-900)] py-2.5 text-xs font-semibold text-white hover:opacity-95 cursor-pointer"
                  >
                    Launch sample paper ({assess.questionCount} Qs preview)
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: Batch Weakest-Chapter Report */}
      {tab === 'report' && activeReport && (
        <div className="space-y-5">
          <div className="classory-card p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="eyebrow text-[var(--teal-900)]">Chapter-by-chapter diagnostics</p>
                <h2 className="mt-1 text-xl font-bold">{activeReport.batchTitle}</h2>
                <p className="mt-1 text-xs text-[var(--grey-text)]">
                  Focus areas below 60% mastery:{' '}
                  <strong className="text-[var(--red)]">
                    {activeReport.weakestChapters
                      .filter((c) => c.avgPercent < 60)
                      .map((c) => c.chapter)
                      .join(', ') || 'None'}
                  </strong>
                </p>
              </div>
              <div className="rounded-2xl bg-[var(--teal-50)] px-4 py-3 text-right">
                <div className="text-2xl font-bold text-[var(--teal-900)] tabular-nums">
                  {activeReport.avgScorePercent}%
                </div>
                <div className="text-[11px] text-[var(--grey-text)]">Batch mock avg</div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {activeReport.weakestChapters.map((ch) => (
                <div
                  key={ch.chapter}
                  className={`rounded-2xl border p-4 ${
                    ch.avgPercent < 60
                      ? 'border-[var(--red)]/25 bg-[var(--red-50)]'
                      : 'border-[var(--grey-border)] bg-[var(--grey-50)]'
                  }`}
                >
                  <div className="text-xs font-semibold text-[var(--grey-text)]">{ch.subject}</div>
                  <div className="mt-0.5 text-sm font-bold text-[var(--ink)]">{ch.chapter}</div>
                  <div className="mt-2 flex items-baseline justify-between">
                    <span
                      className={`text-lg font-bold tabular-nums ${
                        ch.avgPercent < 60 ? 'text-[var(--red)]' : 'text-[var(--teal-900)]'
                      }`}
                    >
                      {ch.avgPercent}%
                    </span>
                    <span className="text-[11px] text-[var(--grey-text)]">{ch.studentsBelow} flagged</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="classory-card overflow-hidden">
            <div className="border-b border-[var(--grey-border)] px-6 py-4 flex items-center justify-between">
              <h3 className="text-sm font-bold flex items-center gap-2">
                <Award className="h-4 w-4 text-[var(--teal-900)]" />
                <span>Per-student weakest chapters</span>
              </h3>
              <span className="text-xs text-[var(--grey-text)]">Sorted by priority attention</span>
            </div>
            <div className="divide-y divide-[var(--grey-border)]">
              {activeReport.studentWeaknesses.map((st) => (
                <div key={st.studentName} className="px-6 py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div>
                    <div className="font-bold text-sm text-[var(--ink)]">{st.studentName}</div>
                    <div className="text-[var(--grey-text)]">
                      Weak chapters:{' '}
                      <strong className="text-[var(--red)]">
                        {st.weakChapters.length > 0 ? st.weakChapters.join(', ') : 'All chapters >= 60%'}
                      </strong>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 font-bold tabular-nums">
                    {st.avgPercent < 60 && <AlertTriangle className="h-4 w-4 text-[var(--red)]" />}
                    <span className={st.avgPercent < 60 ? 'text-[var(--red)]' : 'text-[var(--teal-900)]'}>
                      {st.avgPercent}% avg
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
