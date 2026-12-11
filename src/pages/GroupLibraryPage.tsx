import React, { useEffect, useState } from 'react';
import { ArrowRightLeft, Building, CheckCircle2, Layers, Plus, Share2, Shield } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import type { GroupOverviewData, StudentTransferRecord } from '../shared/types';

export const GroupLibraryPage: React.FC = () => {
  const { tenant, apiFetch } = useAuth();
  const [data, setData] = useState<GroupOverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [isolatedSchool, setIsolatedSchool] = useState(false);
  const [error, setError] = useState('');
  const [statusMsg, setStatusMsg] = useState('');

  // Create group library asset form
  const [kind, setKind] = useState<'course' | 'test' | 'question'>('course');
  const [title, setTitle] = useState('');
  const [subject, setSubject] = useState('Science');
  const [classLabel, setClassLabel] = useState('Class 11');
  const [summary, setSummary] = useState('');
  const [targetBranches, setTargetBranches] = useState<string[]>([]);
  const [creating, setCreating] = useState(false);

  // Student transfer form
  const [selectedStudentId, setSelectedStudentId] = useState('');
  const [toTenantId, setToTenantId] = useState('');
  const [transferring, setTransferring] = useState(false);

  const loadGroup = async () => {
    setLoading(true);
    setError('');
    setIsolatedSchool(false);
    try {
      const res = await apiFetch<GroupOverviewData>('/api/group/overview');
      setData(res);
      setTargetBranches(res.branches.map((b) => b.tenantId));
      if (res.students.length > 0 && !selectedStudentId) {
        setSelectedStudentId(res.students[0].id);
        const altBranch = res.branches.find((b) => b.tenantId !== res.students[0].tenantId);
        if (altBranch) setToTenantId(altBranch.tenantId);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to load school group.';
      if (msg.toLowerCase().includes('single campus') || msg.toLowerCase().includes('group')) {
        setIsolatedSchool(true);
      } else {
        setError(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (tenant && !tenant.groupId) {
      setIsolatedSchool(true);
      setLoading(false);
      return;
    }
    loadGroup();
  }, [tenant?.id, tenant?.groupId]);

  const handleCreateAsset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !summary.trim()) {
      setError('Enter both a title and summary for the shared resource.');
      return;
    }
    setCreating(true);
    setError('');
    setStatusMsg('');
    try {
      const updated = await apiFetch<GroupOverviewData>('/api/group/library', {
        method: 'POST',
        body: JSON.stringify({
          kind,
          title: title.trim(),
          subject: subject.trim(),
          classLabel: classLabel.trim(),
          summary: summary.trim(),
          sharedToBranches: targetBranches,
        }),
      });
      setData(updated);
      setTitle('');
      setSummary('');
      setStatusMsg(`Shared "${title.trim()}" to ${targetBranches.length} branch(es) cleanly.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to share group resource.');
    } finally {
      setCreating(false);
    }
  };

  const handleShareAll = async (assetId: string) => {
    if (!data) return;
    setError('');
    setStatusMsg('');
    try {
      const allIds = data.branches.map((b) => b.tenantId);
      const updated = await apiFetch<GroupOverviewData>(`/api/group/library/${assetId}/share`, {
        method: 'PUT',
        body: JSON.stringify({ sharedToBranches: allIds }),
      });
      setData(updated);
      setStatusMsg('Resource pushed to all 4 campuses in the group.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update sharing.');
    }
  };

  const handleTransferStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStudentId || !toTenantId) return;
    setTransferring(true);
    setError('');
    setStatusMsg('');
    try {
      const res = await apiFetch<{ transfer: StudentTransferRecord; overview: GroupOverviewData }>('/api/group/transfer', {
        method: 'POST',
        body: JSON.stringify({ studentId: selectedStudentId, toTenantId }),
      });
      setData(res.overview);
      setStatusMsg(
        `${res.transfer.studentName} transferred from ${res.transfer.fromBranchName} to ${res.transfer.toBranchName} with ${res.transfer.preservedRecordsCount} historical records preserved.`
      );
      const nextAlt = res.overview.branches.find((b) => b.tenantId !== toTenantId);
      if (nextAlt) setToTenantId(nextAlt.tenantId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Transfer failed.');
    } finally {
      setTransferring(false);
    }
  };

  if (loading) {
    return <div className="classory-card p-8 text-sm text-[var(--grey-text)]">Loading trust office &amp; campuses…</div>;
  }

  if (isolatedSchool) {
    return (
      <div className="space-y-6">
        <div>
          <p className="eyebrow text-[var(--teal-ink)]">Trust Office &amp; Multi-Campus</p>
          <h1 className="mt-1 text-2xl font-bold sm:text-3xl">Group Library &amp; Campuses</h1>
        </div>
        <div className="classory-card p-8 space-y-3">
          <div className="flex items-center gap-2 font-bold text-base">
            <Shield className="h-5 w-5 text-[var(--teal-ink)]" />
            <span>Single-campus isolation active</span>
          </div>
          <p className="text-sm text-[var(--grey-text)] max-w-xl">
            <strong>{tenant?.name}</strong> is operating as an isolated standalone school without a parent multi-campus trust group. No data from any other school is visible here.
          </p>
        </div>
      </div>
    );
  }

  if (!data) return null;

  const selectedStudent = data.students.find((s) => s.id === selectedStudentId);

  return (
    <div className="space-y-6">
      <div>
        <p className="eyebrow text-[var(--teal-ink)]">Trust Office · {data.groupName}</p>
        <h1 className="mt-1 text-2xl font-bold sm:text-3xl">Multi-campus group library &amp; branch oversight</h1>
        <p className="mt-1 text-sm text-[var(--grey-text)]">
          Build once at the trust level, share across selected branches, compare performance side by side, and transfer students with complete academic history intact.
        </p>
      </div>

      {error && (
        <div role="alert" className="rounded-2xl bg-[var(--red-50)] p-4 text-sm text-[var(--red)]">
          {error}
        </div>
      )}
      {statusMsg && (
        <div role="status" className="rounded-2xl bg-[var(--teal-surface)] p-4 text-sm font-semibold text-[var(--teal-ink)] flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{statusMsg}</span>
        </div>
      )}

      {/* Side-by-side Branch Comparison */}
      <div className="classory-card overflow-hidden">
        <div className="border-b border-[var(--grey-border)] px-6 py-4 flex items-center justify-between">
          <h2 className="text-base font-bold flex items-center gap-2">
            <Building className="h-4 w-4 text-[var(--teal-ink)]" />
            <span>Branch comparison ({data.branches.length} campuses)</span>
          </h2>
          <span className="text-xs text-[var(--grey-text)]">Isolated per-campus databases · Trust-office rollup</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-[var(--grey-border)] bg-[var(--grey-50)] text-xs text-[var(--grey-text)]">
                <th className="px-6 py-3 font-semibold">Branch</th>
                <th className="px-4 py-3 font-semibold text-right">Practice %</th>
                <th className="px-4 py-3 font-semibold text-right">Avg score</th>
                <th className="px-4 py-3 font-semibold text-right">Flagged</th>
                <th className="px-4 py-3 font-semibold text-right">Tests taken</th>
                <th className="px-6 py-3 font-semibold text-right">Learners</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--grey-border)]">
              {data.branches.map((b) => (
                <tr key={b.tenantId} className="hover:bg-[var(--grey-50)]/60">
                  <td className="px-6 py-3.5">
                    <div className="font-bold text-[var(--ink)]">{b.branchName}</div>
                    <div className="text-xs text-[var(--grey-text)]">{b.subdomain}</div>
                  </td>
                  <td className="px-4 py-3.5 text-right font-bold text-[var(--teal-ink)] tabular-nums">
                    {b.practisingPercent}%
                  </td>
                  <td className="px-4 py-3.5 text-right font-semibold tabular-nums">{b.avgScorePercent}%</td>
                  <td className="px-4 py-3.5 text-right">
                    <span
                      className={`rounded-lg px-2.5 py-1 text-xs font-bold tabular-nums ${
                        b.flaggedStudents > 12
                          ? 'bg-[var(--red-50)] text-[var(--red)]'
                          : 'bg-[var(--grey-50)] text-[var(--grey-text)]'
                      }`}
                    >
                      {b.flaggedStudents}
                    </span>
                  </td>
                  <td className="px-4 py-3.5 text-right tabular-nums">{b.testsTaken}</td>
                  <td className="px-6 py-3.5 text-right tabular-nums">{b.activeStudents}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Shared Group Library + Builder */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-5 classory-card p-6 space-y-4">
          <div className="flex items-center gap-2 font-bold text-base">
            <Plus className="h-4.5 w-4.5 text-[var(--teal-ink)]" />
            <span>Build &amp; share to branches</span>
          </div>

          <form onSubmit={handleCreateAsset} className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="grp-kind" className="block text-xs font-semibold mb-1">Resource type</label>
                <select
                  id="grp-kind"
                  value={kind}
                  onChange={(e) => setKind(e.target.value as 'course' | 'test' | 'question')}
                  className="w-full rounded-xl border border-[var(--grey-border)] bg-[var(--surface-elevated)] px-3 py-2 text-xs"
                >
                  <option value="course">Course pack</option>
                  <option value="test">Common test</option>
                  <option value="question">Question bank pack</option>
                </select>
              </div>
              <div>
                <label htmlFor="grp-class" className="block text-xs font-semibold mb-1">Class</label>
                <input
                  id="grp-class"
                  type="text"
                  value={classLabel}
                  onChange={(e) => setClassLabel(e.target.value)}
                  className="w-full rounded-xl border border-[var(--grey-border)] px-3 py-2 text-xs"
                />
              </div>
            </div>

            <div>
              <label htmlFor="grp-title" className="block text-xs font-semibold mb-1">Title</label>
              <input
                id="grp-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Class 11 Term 2 Common Mock"
                className="w-full rounded-xl border border-[var(--grey-border)] px-3 py-2 text-xs"
              />
            </div>

            <div>
              <label htmlFor="grp-subject" className="block text-xs font-semibold mb-1">Subject</label>
              <input
                id="grp-subject"
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="w-full rounded-xl border border-[var(--grey-border)] px-3 py-2 text-xs"
              />
            </div>

            <div>
              <label htmlFor="grp-summary" className="block text-xs font-semibold mb-1">Description / syllabus scope</label>
              <textarea
                id="grp-summary"
                rows={2}
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                placeholder="Summarise the shared module or paper…"
                className="w-full rounded-xl border border-[var(--grey-border)] px-3 py-2 text-xs"
              />
            </div>

            <div>
              <div className="flex items-center justify-between text-xs font-semibold mb-1.5">
                <span>Target campuses</span>
                <button
                  type="button"
                  onClick={() => setTargetBranches(data.branches.map((b) => b.tenantId))}
                  className="text-[var(--teal-ink)] hover:underline cursor-pointer"
                >
                  Select all
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {data.branches.map((b) => {
                  const checked = targetBranches.includes(b.tenantId);
                  return (
                    <label key={b.tenantId} className="flex items-center gap-2 text-xs cursor-pointer">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) => {
                          setTargetBranches((prev) =>
                            e.target.checked ? [...prev, b.tenantId] : prev.filter((id) => id !== b.tenantId)
                          );
                        }}
                        className="accent-[var(--teal-900)]"
                      />
                      <span className="truncate">{b.branchName}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            <button
              type="submit"
              disabled={creating}
              className="w-full rounded-xl bg-[var(--teal-900)] py-2.5 text-xs font-semibold text-white hover:opacity-95 disabled:opacity-50 cursor-pointer"
            >
              {creating ? 'Distributing…' : 'Create & push to selected branches'}
            </button>
          </form>
        </div>

        <div className="lg:col-span-7 classory-card p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold flex items-center gap-2">
              <Layers className="h-4.5 w-4.5 text-[var(--teal-ink)]" />
              <span>Shared group library ({data.libraryAssets.length})</span>
            </h2>
          </div>

          <div className="space-y-3">
            {data.libraryAssets.map((asset) => {
              const allShared = asset.sharedToBranches.length === data.branches.length;
              return (
                <div key={asset.id} className="rounded-2xl border border-[var(--grey-border)] bg-[var(--grey-50)] p-4 space-y-2">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <span className="text-[11px] font-bold uppercase text-[var(--teal-ink)]">
                        {asset.kind} · {asset.subject} · {asset.classLabel}
                      </span>
                      <h3 className="text-sm font-bold text-[var(--ink)]">{asset.title}</h3>
                    </div>
                    {!allShared && (
                      <button
                        type="button"
                        onClick={() => handleShareAll(asset.id)}
                        className="inline-flex items-center gap-1 rounded-xl border border-[var(--teal-ink)] bg-[var(--surface-card)] px-3 py-1.5 text-[11px] font-semibold text-[var(--teal-ink)] cursor-pointer"
                      >
                        <Share2 className="h-3 w-3" />
                        Share to all 4 branches
                      </button>
                    )}
                  </div>
                  <p className="text-xs text-[var(--grey-text)]">{asset.summary}</p>
                  <div className="text-[11px] text-[var(--grey-text)]">
                    Shared to <strong>{asset.sharedToBranches.length}</strong> of {data.branches.length} branches · Created by{' '}
                    {asset.createdBy}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Student Transfer Flow (Preserves Full History) */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-5 classory-card p-6 space-y-4">
          <div className="flex items-center gap-2 font-bold text-base">
            <ArrowRightLeft className="h-4.5 w-4.5 text-[var(--teal-ink)]" />
            <span>Transfer student across branches</span>
          </div>
          <p className="text-xs text-[var(--grey-text)]">
            Exam attempts, course completions, XP, streaks, and Clay AI doubts move seamlessly with the student.
          </p>

          <form onSubmit={handleTransferStudent} className="space-y-3">
            <div>
              <label htmlFor="tr-student" className="block text-xs font-semibold mb-1">Student</label>
              <select
                id="tr-student"
                value={selectedStudentId}
                onChange={(e) => {
                  const sid = e.target.value;
                  setSelectedStudentId(sid);
                  const st = data.students.find((x) => x.id === sid);
                  const alt = data.branches.find((b) => b.tenantId !== st?.tenantId);
                  if (alt) setToTenantId(alt.tenantId);
                }}
                className="w-full rounded-xl border border-[var(--grey-border)] bg-[var(--surface-elevated)] px-3 py-2 text-xs"
              >
                {data.students.map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.name} — currently {st.branchName} ({st.classLabel}, {st.streakDays}d streak)
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="tr-dest" className="block text-xs font-semibold mb-1">Destination branch</label>
              <select
                id="tr-dest"
                value={toTenantId}
                onChange={(e) => setToTenantId(e.target.value)}
                className="w-full rounded-xl border border-[var(--grey-border)] bg-[var(--surface-elevated)] px-3 py-2 text-xs"
              >
                {data.branches
                  .filter((b) => b.tenantId !== selectedStudent?.tenantId)
                  .map((b) => (
                    <option key={b.tenantId} value={b.tenantId}>
                      {b.branchName} ({b.subdomain})
                    </option>
                  ))}
              </select>
            </div>

            <button
              type="submit"
              disabled={transferring || !selectedStudentId || !toTenantId}
              className="w-full rounded-xl bg-[var(--ink)] py-2.5 text-xs font-semibold text-[var(--surface-canvas)] hover:opacity-95 disabled:opacity-50 cursor-pointer"
            >
              {transferring ? 'Transferring history…' : 'Transfer student & preserve history'}
            </button>
          </form>
        </div>

        <div className="lg:col-span-7 classory-card p-6 space-y-4">
          <h2 className="text-base font-bold">Recent student transfer audit log ({data.transfers.length})</h2>
          {data.transfers.length === 0 ? (
            <p className="text-xs text-[var(--grey-text)]">
              No campus transfers recorded yet. Move a student on the left to verify full academic history preservation.
            </p>
          ) : (
            <div className="space-y-2.5">
              {data.transfers.map((tr) => (
                <div key={tr.id} className="rounded-xl bg-[var(--grey-50)] p-3.5 text-xs flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-bold text-[var(--ink)]">
                      {tr.studentName}: {tr.fromBranchName} → {tr.toBranchName}
                    </div>
                    <div className="text-[var(--grey-text)]">
                      Approved by {tr.transferredBy} · {new Date(tr.transferredAt).toLocaleString()}
                    </div>
                  </div>
                  <span className="rounded-lg bg-[var(--teal-surface)] px-3 py-1 font-bold text-[var(--teal-ink)]">
                    {tr.preservedRecordsCount} records preserved
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
