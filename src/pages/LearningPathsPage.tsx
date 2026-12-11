import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Award,
  BarChart3,
  BookOpen,
  CheckCircle2,
  FileText,
  Layers,
  Layout,
  Palette,
  Plus,
  Rocket,
  Settings,
  Trash2,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { ContextualSubNav } from '../components/ContextualSubNav';
import type {
  CourseItem,
  LearningPathColorPreset,
  LearningPathItem,
  LearningPathPageDesign,
} from '../shared/types';

type BuilderSection = 'basic' | 'overview' | 'structure' | 'publish';

const COLOR_PRESETS: Array<{ id: LearningPathColorPreset; label: string; swatch: string; tint: string }> = [
  { id: 'teal', label: 'Teal', swatch: '#1A6560', tint: 'border-teal-500/30 bg-teal-500/5' },
  { id: 'emerald', label: 'Emerald', swatch: '#059669', tint: 'border-emerald-500/30 bg-emerald-500/5' },
  { id: 'blue', label: 'Blue', swatch: '#2563EB', tint: 'border-blue-500/30 bg-blue-500/5' },
  { id: 'amber', label: 'Amber', swatch: '#D97706', tint: 'border-amber-500/30 bg-amber-500/5' },
  { id: 'rose', label: 'Rose', swatch: '#E11D48', tint: 'border-rose-500/30 bg-rose-500/5' },
  { id: 'slate', label: 'Slate', swatch: '#475569', tint: 'border-slate-500/30 bg-slate-500/5' },
];

const PAGE_DESIGNS: Array<{ id: LearningPathPageDesign; label: string; desc: string }> = [
  { id: 'soft', label: 'Soft cards', desc: 'Tinted backdrop with gentle borders' },
  { id: 'outlined', label: 'Outlined', desc: 'Crisp bordered white/dark surface' },
  { id: 'solid', label: 'Solid', desc: 'High-contrast header banner block' },
  { id: 'minimal', label: 'Minimal', desc: 'Clean editorial layout' },
  { id: 'elevated', label: 'Elevated', desc: 'Layered shadow card treatment' },
];

export const LearningPathsPage: React.FC = () => {
  const { user, apiFetch } = useAuth();
  const isStaff = user?.role === 'principal' || user?.role === 'correspondent' || user?.role === 'teacher';

  const [tab, setTab] = useState<'paths' | 'analytics'>('paths');
  const [paths, setPaths] = useState<LearningPathItem[]>([]);
  const [courses, setCourses] = useState<CourseItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [builderOpen, setBuilderOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [builderStep, setBuilderStep] = useState<BuilderSection>('basic');

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [credentialTitle, setCredentialTitle] = useState('');
  const [skills, setSkills] = useState<string[]>([]);
  const [skillDraft, setSkillDraft] = useState('');
  const [studyDurationDays, setStudyDurationDays] = useState(30);
  const [pageDesign, setPageDesign] = useState<LearningPathPageDesign>('soft');
  const [colorPreset, setColorPreset] = useState<LearningPathColorPreset>('teal');
  const [selectedCourseIds, setSelectedCourseIds] = useState<string[]>([]);
  const [published, setPublished] = useState(true);
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiFetch<{ courses: CourseItem[]; learningPaths: LearningPathItem[] }>('/api/courses');
      setCourses(res.courses);
      setPaths(res.learningPaths);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load learning paths.');
    } finally {
      setLoading(false);
    }
  }, [apiFetch]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const openNewBuilder = () => {
    setEditingId(null);
    setBuilderStep('basic');
    setTitle('');
    setDescription('');
    setCredentialTitle('');
    setSkills([]);
    setStudyDurationDays(30);
    setPageDesign('soft');
    setColorPreset('teal');
    setSelectedCourseIds([]);
    setPublished(true);
    setBuilderOpen(true);
  };

  const openEditBuilder = (lp: LearningPathItem) => {
    setEditingId(lp.id);
    setBuilderStep('basic');
    setTitle(lp.title);
    setDescription(lp.description);
    setCredentialTitle(lp.credentialTitle);
    setSkills(lp.skills ?? []);
    setStudyDurationDays(lp.studyDurationDays ?? 30);
    setPageDesign(lp.pageDesign ?? 'soft');
    setColorPreset(lp.colorPreset ?? 'teal');
    setSelectedCourseIds(lp.courseIds);
    setPublished(lp.published !== false);
    setBuilderOpen(true);
  };

  const addSkillTag = () => {
    const clean = skillDraft.trim();
    if (!clean) return;
    if (!skills.includes(clean)) {
      setSkills((prev) => [...prev, clean]);
    }
    setSkillDraft('');
  };

  const toggleCourseInPath = (courseId: string) => {
    setSelectedCourseIds((prev) =>
      prev.includes(courseId) ? prev.filter((id) => id !== courseId) : [...prev, courseId]
    );
  };

  const handleSave = async () => {
    if (!title.trim() || !description.trim() || !credentialTitle.trim()) {
      setBuilderStep('basic');
      setError('Provide Path Title, Description, and Credential Title before saving.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const payload = {
        title: title.trim(),
        description: description.trim(),
        credentialTitle: credentialTitle.trim(),
        courseIds: selectedCourseIds,
        skills,
        studyDurationDays: Number(studyDurationDays) || 30,
        pageDesign,
        colorPreset,
        published,
      };
      if (editingId) {
        const res = await apiFetch<{ learningPaths: LearningPathItem[] }>(`/api/learning-paths/${editingId}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        setPaths(res.learningPaths);
      } else {
        const res = await apiFetch<{ learningPaths: LearningPathItem[] }>('/api/learning-paths', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        setPaths(res.learningPaths);
      }
      setBuilderOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save learning path.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      const res = await apiFetch<{ learningPaths: LearningPathItem[] }>(`/api/learning-paths/${id}`, {
        method: 'DELETE',
      });
      setPaths(res.learningPaths);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete learning path.');
    }
  };

  const analyticsStats = useMemo(() => {
    const total = paths.length;
    const publishedCount = paths.filter((p) => p.published !== false).length;
    const earnedCount = paths.filter((p) => p.earned).length;
    const avgProgress =
      total > 0 ? Math.round(paths.reduce((acc, p) => acc + p.progressPercent, 0) / total) : 0;
    return { total, publishedCount, earnedCount, avgProgress };
  }, [paths]);

  const designStyleClass = (design?: LearningPathPageDesign, color?: LearningPathColorPreset) => {
    const c = COLOR_PRESETS.find((x) => x.id === (color || 'teal')) || COLOR_PRESETS[0];
    if (design === 'outlined') return 'border-2 border-[var(--grey-border)] bg-[var(--surface-card)]';
    if (design === 'elevated') return 'border border-[var(--grey-border)] bg-[var(--surface-card)] shadow-md';
    if (design === 'minimal') return 'border border-transparent bg-[var(--surface-elevated)]';
    return `border ${c.tint}`;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Learning Paths</h1>
          <p className="text-sm text-[var(--grey-text)]">
            Sequence school courses into guided term tracks with skills and verifiable completion credentials.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-[var(--grey-border)] bg-[var(--grey-50)] p-0.5">
            <button
              type="button"
              onClick={() => {
                setBuilderOpen(false);
                setTab('paths');
              }}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap ${
                tab === 'paths' && !builderOpen
                  ? 'bg-[var(--surface-elevated)] text-[var(--ink)] shadow-xs'
                  : 'text-[var(--grey-text)]'
              }`}
            >
              My Paths
            </button>
            <button
              type="button"
              onClick={() => {
                setBuilderOpen(false);
                setTab('analytics');
              }}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap ${
                tab === 'analytics' && !builderOpen
                  ? 'bg-[var(--surface-elevated)] text-[var(--ink)] shadow-xs'
                  : 'text-[var(--grey-text)]'
              }`}
            >
              Analytics
            </button>
          </div>

          {isStaff && !builderOpen && (
            <button
              type="button"
              onClick={openNewBuilder}
              data-testid="lp-new-btn"
              className="classory-btn inline-flex items-center gap-2 rounded-xl bg-[var(--teal-900)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--teal-500)] whitespace-nowrap cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span>Create Path</span>
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-[var(--red)]/30 bg-[var(--red-50)] px-4 py-3 text-xs font-medium text-[var(--red)]">
          {error}
        </div>
      )}

      {builderOpen ? (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold">
              {editingId ? 'Edit Learning Path' : 'New Learning Path Builder'}
            </h2>
            <button
              type="button"
              onClick={() => setBuilderOpen(false)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--grey-border)] px-3 py-1.5 text-xs font-semibold cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
              <span>Back to Paths</span>
            </button>
          </div>

          <div className="flex flex-col lg:flex-row gap-5 items-start">
            <ContextualSubNav
              activeId={builderStep}
              onSelect={(id) => setBuilderStep(id as BuilderSection)}
              ariaLabel="Learning path builder sections"
              items={[
                { id: 'basic', label: 'Basic info', group: 'Path', icon: FileText },
                { id: 'overview', label: 'Overview & Theme', group: 'Path', icon: Palette },
                { id: 'structure', label: 'Structure & content', group: 'Path', icon: Layers, badge: selectedCourseIds.length },
                { id: 'publish', label: 'Settings & Publish', group: 'Path', icon: Rocket },
              ]}
            />

            <div className="flex-1 w-full classory-card p-5 space-y-5">
              {builderStep === 'basic' && (
                <div className="space-y-4">
                  <div className="space-y-1">
                    <label className="text-xs font-semibold">Path Title</label>
                    <input
                      type="text"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="e.g. Grade 11 STEM Honours Track"
                      data-testid="lp-title-input"
                      className="w-full rounded-xl border border-[var(--grey-border)] bg-[var(--surface-elevated)] px-3 py-2 text-sm"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-semibold">Description</label>
                    <textarea
                      rows={3}
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder="Describe the outcomes and target learners for this path"
                      data-testid="lp-desc-input"
                      className="w-full rounded-xl border border-[var(--grey-border)] bg-[var(--surface-elevated)] px-3 py-2 text-sm"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1">
                      <label className="text-xs font-semibold">Credential / Certificate Title</label>
                      <input
                        type="text"
                        value={credentialTitle}
                        onChange={(e) => setCredentialTitle(e.target.value)}
                        placeholder="e.g. Honours STEM Scholar"
                        data-testid="lp-cred-input"
                        className="w-full rounded-xl border border-[var(--grey-border)] bg-[var(--surface-elevated)] px-3 py-2 text-sm"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-semibold">Study Duration (days)</label>
                      <input
                        type="number"
                        min={1}
                        max={365}
                        value={studyDurationDays}
                        onChange={(e) => setStudyDurationDays(Number(e.target.value))}
                        className="w-full rounded-xl border border-[var(--grey-border)] bg-[var(--surface-elevated)] px-3 py-2 text-sm"
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <label className="text-xs font-semibold">Add Skills</label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={skillDraft}
                        onChange={(e) => setSkillDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            addSkillTag();
                          }
                        }}
                        placeholder="Type a skill tag (e.g. Kinematics) and press Add"
                        className="flex-1 rounded-xl border border-[var(--grey-border)] bg-[var(--surface-elevated)] px-3 py-2 text-xs"
                      />
                      <button
                        type="button"
                        onClick={addSkillTag}
                        className="rounded-xl border border-[var(--grey-border)] px-3.5 py-2 text-xs font-semibold cursor-pointer"
                      >
                        Add
                      </button>
                    </div>
                    {skills.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {skills.map((s) => (
                          <span
                            key={s}
                            className="inline-flex items-center gap-1 rounded-lg bg-[var(--teal-surface)] px-2.5 py-1 text-xs font-medium text-[var(--teal-ink)]"
                          >
                            <span>{s}</span>
                            <button
                              type="button"
                              onClick={() => setSkills((prev) => prev.filter((x) => x !== s))}
                              className="cursor-pointer opacity-70 hover:opacity-100"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {builderStep === 'overview' && (
                <div className="space-y-5">
                  <div className="space-y-2">
                    <div className="text-xs font-bold uppercase tracking-wider text-[var(--grey-text)]">
                      Page Design Style
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      {PAGE_DESIGNS.map((pd) => (
                        <button
                          key={pd.id}
                          type="button"
                          onClick={() => setPageDesign(pd.id)}
                          className={`rounded-xl border p-3 text-left transition-colors cursor-pointer ${
                            pageDesign === pd.id
                              ? 'border-[var(--teal-500)] bg-[var(--teal-surface)]/40'
                              : 'border-[var(--grey-border)] bg-[var(--surface-elevated)]'
                          }`}
                        >
                          <div className="flex items-center gap-2 text-xs font-bold">
                            <Layout className="h-3.5 w-3.5 text-[var(--teal-ink)]" />
                            <span>{pd.label}</span>
                          </div>
                          <div className="mt-1 text-[11px] text-[var(--grey-text)]">{pd.desc}</div>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div className="text-xs font-bold uppercase tracking-wider text-[var(--grey-text)]">
                      Accent Color Preset
                    </div>
                    <div className="flex flex-wrap gap-2.5">
                      {COLOR_PRESETS.map((cp) => (
                        <button
                          key={cp.id}
                          type="button"
                          onClick={() => setColorPreset(cp.id)}
                          className={`inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold cursor-pointer ${
                            colorPreset === cp.id
                              ? 'border-[var(--ink)] bg-[var(--grey-50)]'
                              : 'border-[var(--grey-border)] bg-[var(--surface-elevated)]'
                          }`}
                        >
                          <span className="h-3.5 w-3.5 rounded-full" style={{ backgroundColor: cp.swatch }} />
                          <span>{cp.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {builderStep === 'structure' && (
                <div className="space-y-3">
                  <div className="text-xs font-bold uppercase tracking-wider text-[var(--grey-text)]">
                    Select School Courses in Path ({selectedCourseIds.length} selected)
                  </div>
                  {courses.length === 0 ? (
                    <div className="text-xs text-[var(--grey-text)]">
                      Create courses first inside Courses before linking them into a learning path.
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {courses.map((course) => {
                        const checked = selectedCourseIds.includes(course.id);
                        return (
                          <label
                            key={course.id}
                            className={`flex items-center justify-between gap-3 rounded-xl border p-3 cursor-pointer ${
                              checked
                                ? 'border-[var(--teal-500)] bg-[var(--teal-surface)]/30'
                                : 'border-[var(--grey-border)] bg-[var(--surface-elevated)]'
                            }`}
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => toggleCourseInPath(course.id)}
                                className="h-4 w-4 accent-[var(--teal-900)]"
                              />
                              <div className="min-w-0">
                                <div className="text-xs font-bold truncate">{course.title}</div>
                                <div className="text-[11px] text-[var(--grey-text)]">
                                  {course.subject} · {course.classLabel} · {course.chapters.length} chapters
                                </div>
                              </div>
                            </div>
                          </label>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {builderStep === 'publish' && (
                <div className="space-y-4">
                  <div className="rounded-xl border border-[var(--grey-border)] bg-[var(--grey-50)] p-4 space-y-2">
                    <div className="flex items-center gap-2 text-sm font-bold">
                      <Settings className="h-4 w-4 text-[var(--teal-ink)]" />
                      <span>Visibility & Publication</span>
                    </div>
                    <label className="flex items-center gap-2.5 text-xs font-medium cursor-pointer pt-1">
                      <input
                        type="checkbox"
                        checked={published}
                        onChange={(e) => setPublished(e.target.checked)}
                        className="h-4 w-4 accent-[var(--teal-900)]"
                      />
                      <span>Publish immediately for learners in your school workspace</span>
                    </label>
                  </div>

                  <div className="rounded-xl border border-[var(--grey-border)] p-4 text-xs space-y-1.5">
                    <div className="font-bold">{title || 'Untitled Learning Path'}</div>
                    <div className="text-[var(--grey-text)]">{description || 'No description provided yet.'}</div>
                    <div className="font-mono-tabular pt-1">
                      {selectedCourseIds.length} courses · {studyDurationDays} days · Design: {pageDesign} ({colorPreset})
                    </div>
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between border-t border-[var(--grey-border)] pt-4">
                <span className="text-xs text-[var(--grey-text)]">Changes save directly to your school library.</span>
                <button
                  type="button"
                  onClick={handleSave}
                  disabled={saving}
                  data-testid="lp-save-btn"
                  className="classory-btn rounded-xl bg-[var(--teal-900)] px-5 py-2 text-xs font-semibold text-white hover:bg-[var(--teal-500)] disabled:opacity-60 cursor-pointer"
                >
                  {saving ? 'Saving…' : editingId ? 'Update Learning Path' : 'Publish Learning Path'}
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : tab === 'analytics' ? (
        <div className="space-y-5">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { label: 'Total Paths', value: analyticsStats.total, icon: Layers },
              { label: 'Published Paths', value: analyticsStats.publishedCount, icon: BookOpen },
              { label: 'Avg Completion', value: `${analyticsStats.avgProgress}%`, icon: BarChart3 },
              { label: 'Earned Credentials', value: analyticsStats.earnedCount, icon: Award },
            ].map((k) => {
              const Icon = k.icon;
              return (
                <div key={k.label} className="classory-card p-5 flex items-center justify-between gap-2">
                  <div>
                    <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--grey-text)]">
                      {k.label}
                    </div>
                    <div className="mt-1 text-2xl font-bold font-mono-tabular">{k.value}</div>
                  </div>
                  <Icon className="h-5 w-5 text-[var(--teal-ink)]" />
                </div>
              );
            })}
          </div>

          <div className="classory-card p-5 space-y-3">
            <h2 className="text-sm font-bold">Completion Breakdown by Path</h2>
            {paths.length === 0 ? (
              <div className="text-xs text-[var(--grey-text)]">No learning paths created yet.</div>
            ) : (
              <div className="space-y-3">
                {paths.map((lp) => (
                  <div key={lp.id} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold">{lp.title}</span>
                      <span className="font-mono-tabular text-[var(--grey-text)]">{lp.progressPercent}%</span>
                    </div>
                    <div className="h-2 rounded-full bg-[var(--grey-50)] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[var(--teal-500)] transition-all"
                        style={{ width: `${lp.progressPercent}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : loading ? (
        <div className="py-12 text-center text-xs text-[var(--grey-text)]">Loading learning paths…</div>
      ) : paths.length === 0 ? (
        <div className="classory-card p-10 text-center space-y-3">
          <div className="text-sm font-bold">No learning paths yet</div>
          <p className="text-xs text-[var(--grey-text)]">
            Group related school courses into structured term pathways with skills and completion credentials.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {paths.map((lp) => (
            <div
              key={lp.id}
              className={`rounded-2xl p-5 flex flex-col justify-between gap-4 ${designStyleClass(
                lp.pageDesign,
                lp.colorPreset
              )}`}
            >
              <div className="space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--teal-ink)]">
                    {lp.credentialTitle}
                  </div>
                  <span className="font-mono-tabular text-xs font-bold">{lp.progressPercent}%</span>
                </div>
                <h2 className="text-base font-bold">{lp.title}</h2>
                <p className="text-xs text-[var(--grey-text)]">{lp.description}</p>

                {lp.skills && lp.skills.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {lp.skills.map((sk) => (
                      <span
                        key={sk}
                        className="rounded-md border border-[var(--grey-border)] bg-[var(--surface-card)] px-2 py-0.5 text-[10px] font-medium"
                      >
                        {sk}
                      </span>
                    ))}
                  </div>
                )}

                <div className="space-y-1.5 pt-2">
                  {lp.courses.map((c) => (
                    <div key={c.id} className="flex items-center gap-2 text-xs">
                      <CheckCircle2
                        className={`h-3.5 w-3.5 shrink-0 ${
                          c.completed ? 'text-emerald-600' : 'text-[var(--grey-text)]/40'
                        }`}
                      />
                      <span className="truncate">{c.title}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 border-t border-[var(--grey-border)]/70 pt-3">
                <Link
                  to="/app/courses"
                  className="text-xs font-semibold text-[var(--teal-ink)] hover:underline whitespace-nowrap"
                >
                  Open courses →
                </Link>
                {isStaff && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openEditBuilder(lp)}
                      className="rounded-lg border border-[var(--grey-border)] bg-[var(--surface-card)] px-2.5 py-1 text-[11px] font-medium cursor-pointer"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(lp.id)}
                      aria-label={`Delete ${lp.title}`}
                      className="rounded-lg p-1.5 text-[var(--grey-text)] hover:text-[var(--red)] cursor-pointer"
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
    </div>
  );
};
