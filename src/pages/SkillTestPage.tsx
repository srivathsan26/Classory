import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowRight,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import type { SkillTopicItem } from '../shared/types';

export const SkillTestPage: React.FC = () => {
  const { user, apiFetch } = useAuth();
  const isStaff = user?.role === 'principal' || user?.role === 'correspondent' || user?.role === 'teacher';

  const [topics, setTopics] = useState<SkillTopicItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');

  const [modalOpen, setModalOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [subject, setSubject] = useState('Physics');
  const [classLabel, setClassLabel] = useState('Class 11');
  const [lessonsCount, setLessonsCount] = useState(5);
  const [dailyChallengeDate, setDailyChallengeDate] = useState('');
  const [saving, setSaving] = useState(false);

  const loadTopics = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiFetch<{ topics: SkillTopicItem[] }>('/api/skill-topics');
      setTopics(res.topics);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load skill test topics.');
    } finally {
      setLoading(false);
    }
  }, [apiFetch]);

  useEffect(() => {
    void loadTopics();
  }, [loadTopics]);

  const metrics = useMemo(() => {
    const totalTopics = topics.length;
    const totalLessons = topics.reduce((sum, t) => sum + Number(t.lessonsCount || 0), 0);
    const activeTopics = topics.filter((t) => t.active).length;
    const scheduledChallenges = topics.filter((t) => Boolean(t.dailyChallengeDate)).length;
    return { totalTopics, totalLessons, activeTopics, scheduledChallenges };
  }, [topics]);

  const featuredChallenge = useMemo(() => {
    return topics.find((t) => Boolean(t.dailyChallengeDate) && t.active) || topics.find((t) => t.active) || null;
  }, [topics]);

  const filteredTopics = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return topics.filter((t) => {
      if (statusFilter === 'active' && !t.active) return false;
      if (statusFilter === 'inactive' && t.active) return false;
      if (q) {
        return `${t.title} ${t.subject} ${t.classLabel}`.toLowerCase().includes(q);
      }
      return true;
    });
  }, [topics, searchQuery, statusFilter]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    setError('');
    try {
      const res = await apiFetch<{ topics: SkillTopicItem[] }>('/api/skill-topics', {
        method: 'POST',
        body: JSON.stringify({
          title: title.trim(),
          subject: subject.trim(),
          classLabel: classLabel.trim(),
          lessonsCount: Number(lessonsCount) || 4,
          active: true,
          dailyChallengeDate: dailyChallengeDate.trim(),
        }),
      });
      setTopics(res.topics);
      setTitle('');
      setDailyChallengeDate('');
      setModalOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create topic.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (topic: SkillTopicItem) => {
    try {
      const res = await apiFetch<{ topics: SkillTopicItem[] }>(`/api/skill-topics/${topic.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ active: !topic.active }),
      });
      setTopics(res.topics);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update topic status.');
    }
  };

  const handleDelete = async (id: string) => {
    try {
      const res = await apiFetch<{ topics: SkillTopicItem[] }>(`/api/skill-topics/${id}`, {
        method: 'DELETE',
      });
      setTopics(res.topics);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete topic.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Skill Test</h1>
          <p className="text-sm text-[var(--grey-text)]">
            Structured topic libraries and daily academic practice challenges across school subjects.
          </p>
        </div>
        {isStaff && (
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            data-testid="skill-add-topic-btn"
            className="classory-btn inline-flex items-center gap-2 rounded-xl bg-[var(--teal-900)] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[var(--teal-500)] whitespace-nowrap cursor-pointer self-start"
          >
            <Plus className="h-4 w-4" />
            <span>Add Topic</span>
          </button>
        )}
      </div>

      {error && (
        <div className="rounded-xl border border-[var(--red)]/30 bg-[var(--red-50)] px-4 py-3 text-xs font-medium text-[var(--red)]">
          {error}
        </div>
      )}

      {/* 2x2 KPIs + Daily Challenge Highlight */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 grid grid-cols-2 gap-4">
          {[
            { label: 'Total Topics', value: metrics.totalTopics, icon: BookOpen },
            { label: 'Total Lessons', value: metrics.totalLessons, icon: ClipboardCheck },
            { label: 'Active Topics', value: metrics.activeTopics, icon: CheckCircle2 },
            { label: 'Scheduled Challenges', value: metrics.scheduledChallenges, icon: CalendarClock },
          ].map((stat) => {
            const Icon = stat.icon;
            return (
              <div key={stat.label} className="classory-card p-5 flex items-center justify-between gap-3">
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--grey-text)]">
                    {stat.label}
                  </div>
                  <div className="mt-1 text-2xl font-bold font-mono-tabular">{stat.value}</div>
                </div>
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--teal-surface)] text-[var(--teal-ink)]">
                  <Icon className="h-5 w-5" />
                </div>
              </div>
            );
          })}
        </div>

        {/* Dark-contrast Daily Challenge card */}
        <div className="lg:col-span-5 rounded-2xl border border-[#223630] bg-[#0B1512] p-6 text-[#EBF2F0] flex flex-col justify-between gap-4 shadow-sm">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#2BA89A]">
              <Sparkles className="h-3.5 w-3.5" />
              <span>Daily Challenge</span>
            </div>
            <h2 className="text-lg font-bold text-white">
              {featuredChallenge ? featuredChallenge.title : 'School Daily Practice Sprint'}
            </h2>
            <p className="text-xs text-[#9BB0A9]">
              {featuredChallenge
                ? `${featuredChallenge.subject} · ${featuredChallenge.classLabel} · ${featuredChallenge.lessonsCount} structured lessons`
                : 'Quick timed practice drills aligned to your active curriculum chapters.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              to="/app/practice"
              className="classory-btn inline-flex items-center gap-2 rounded-xl bg-[#2BA89A] px-4 py-2 text-xs font-bold text-[#0B1512] hover:bg-[#38bfae] whitespace-nowrap"
            >
              <span>Start Daily Practice</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
            {isStaff && (
              <button
                type="button"
                onClick={() => {
                  setDailyChallengeDate(new Date().toISOString().slice(0, 10));
                  setModalOpen(true);
                }}
                className="rounded-xl border border-white/15 px-3.5 py-2 text-xs font-semibold text-white hover:bg-white/10 whitespace-nowrap cursor-pointer"
              >
                + New Challenge
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Topic Libraries */}
      <section className="classory-card p-5 space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-bold">Topic Libraries</h2>
            <p className="text-xs text-[var(--grey-text)]">
              Organize school-wide practice topics by subject and grade.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--grey-text)]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search topics..."
                className="rounded-xl border border-[var(--grey-border)] bg-[var(--surface-elevated)] pl-8 pr-3 py-1.5 text-xs w-52 focus:outline-none focus:border-[var(--teal-500)]"
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | 'active' | 'inactive')}
              aria-label="Filter topic status"
              className="rounded-xl border border-[var(--grey-border)] bg-[var(--surface-elevated)] px-3 py-1.5 text-xs"
            >
              <option value="all">All Statuses</option>
              <option value="active">Active Only</option>
              <option value="inactive">Paused</option>
            </select>
          </div>
        </div>

        {loading ? (
          <div className="py-10 text-center text-xs text-[var(--grey-text)]">Loading topic libraries…</div>
        ) : filteredTopics.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[var(--grey-border)] p-8 text-center space-y-2">
            <div className="text-sm font-semibold">No skill topics found</div>
            <p className="text-xs text-[var(--grey-text)]">
              {isStaff ? 'Add your first skill test topic to build a daily practice library.' : 'Ask your teacher to activate skill topics.'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {filteredTopics.map((topic) => (
              <div
                key={topic.id}
                className="rounded-2xl border border-[var(--grey-border)] bg-[var(--surface-elevated)] p-4 flex flex-col justify-between gap-3"
              >
                <div className="space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-xs font-semibold text-[var(--teal-ink)]">
                      {topic.subject} · {topic.classLabel}
                    </span>
                    <span
                      className={`rounded-md px-2 py-0.5 text-[10px] font-bold uppercase ${
                        topic.active
                          ? 'bg-[var(--teal-surface)] text-[var(--teal-ink)]'
                          : 'bg-[var(--grey-50)] text-[var(--grey-text)]'
                      }`}
                    >
                      {topic.active ? 'Active' : 'Paused'}
                    </span>
                  </div>
                  <h3 className="text-sm font-bold">{topic.title}</h3>
                  <div className="text-xs text-[var(--grey-text)] font-mono-tabular">
                    {topic.lessonsCount} lessons
                    {topic.dailyChallengeDate ? ` · Challenge ${topic.dailyChallengeDate}` : ''}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 border-t border-[var(--grey-border)] pt-3">
                  <Link
                    to="/app/practice"
                    className="text-xs font-semibold text-[var(--teal-ink)] hover:underline whitespace-nowrap"
                  >
                    Practice drill →
                  </Link>

                  {isStaff && (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleToggleActive(topic)}
                        className="rounded-lg border border-[var(--grey-border)] px-2.5 py-1 text-[11px] font-medium hover:bg-[var(--grey-50)] cursor-pointer whitespace-nowrap"
                      >
                        {topic.active ? 'Pause' : 'Activate'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(topic.id)}
                        aria-label={`Delete ${topic.title}`}
                        className="rounded-lg p-1.5 text-[var(--grey-text)] hover:bg-[var(--red-50)] hover:text-[var(--red)] cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <AnimatePresence>
        {modalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          >
            <motion.form
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              onSubmit={handleCreate}
              className="w-full max-w-md rounded-2xl border border-[var(--grey-border)] bg-[var(--surface-card)] p-6 shadow-2xl space-y-4"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold">New Skill Test Topic</h2>
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg p-1 text-[var(--grey-text)] hover:text-[var(--ink)] cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold">Topic Title</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Organic Nomenclature Essentials"
                  className="w-full rounded-xl border border-[var(--grey-border)] bg-[var(--surface-elevated)] px-3 py-2 text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold">Subject</label>
                  <input
                    type="text"
                    required
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    className="w-full rounded-xl border border-[var(--grey-border)] bg-[var(--surface-elevated)] px-3 py-2 text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold">Class</label>
                  <input
                    type="text"
                    required
                    value={classLabel}
                    onChange={(e) => setClassLabel(e.target.value)}
                    className="w-full rounded-xl border border-[var(--grey-border)] bg-[var(--surface-elevated)] px-3 py-2 text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold">Lessons Count</label>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={lessonsCount}
                    onChange={(e) => setLessonsCount(Number(e.target.value))}
                    className="w-full rounded-xl border border-[var(--grey-border)] bg-[var(--surface-elevated)] px-3 py-2 text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold">Daily Challenge Date (optional)</label>
                  <input
                    type="date"
                    value={dailyChallengeDate}
                    onChange={(e) => setDailyChallengeDate(e.target.value)}
                    className="w-full rounded-xl border border-[var(--grey-border)] bg-[var(--surface-elevated)] px-3 py-2 text-xs"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-xl border border-[var(--grey-border)] px-4 py-2 text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="classory-btn rounded-xl bg-[var(--teal-900)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--teal-500)] disabled:opacity-60 cursor-pointer"
                >
                  {saving ? 'Creating…' : 'Create Topic'}
                </button>
              </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
