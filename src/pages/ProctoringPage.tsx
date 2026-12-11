import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, Camera, CheckCircle2, Clock, Eye, Shield, XCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import type { ProctoringAttemptRecord } from '../shared/types';

interface ProctoringResponse {
  proctoringEnabled: boolean;
  retentionDays: number;
  attempts: ProctoringAttemptRecord[];
}

export const ProctoringPage: React.FC = () => {
  const { user, apiFetch } = useAuth();
  const [data, setData] = useState<ProctoringResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedId, setSelectedId] = useState<string>('');

  const isAdmin = user?.role === 'principal' || user?.role === 'correspondent';

  const loadAttempts = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiFetch<ProctoringResponse>('/api/proctoring/attempts');
      setData(res);
      if (res.attempts.length > 0 && !selectedId) {
        setSelectedId(res.attempts[0].id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load proctoring review queue.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAttempts();
  }, []);

  const handleReviewStatus = async (attemptId: string, status: 'cleared' | 'flagged') => {
    setError('');
    try {
      const res = await apiFetch<{ attempts: ProctoringAttemptRecord[] }>(`/api/proctoring/attempts/${attemptId}/review`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      setData((prev) => (prev ? { ...prev, attempts: res.attempts } : prev));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update review status.');
    }
  };

  const selectedAttempt = data?.attempts.find((a) => a.id === selectedId) ?? null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="eyebrow text-[var(--teal-ink)]">Optional Exam Integrity Add-on · Privacy-First</p>
          <h1 className="mt-1 text-2xl font-bold sm:text-3xl">Proctored exams &amp; integrity timeline</h1>
          <p className="mt-1 text-sm text-[var(--grey-text)]">
            Strictly OFF by default. Captures periodic webcam frames and focus shifts only after explicit student consent—never biometric face recognition.
          </p>
        </div>

        {isAdmin && (
          <Link
            to="/app/branding"
            className="classory-btn rounded-xl border border-[var(--grey-border)] bg-[var(--surface-card)] px-4 py-2 text-xs font-semibold text-[var(--ink)] hover:bg-[var(--grey-50)] whitespace-nowrap shrink-0"
          >
            Configure proctoring flag
          </Link>
        )}
      </div>

      {/* Add-on Status & Minor Privacy Policy Banner */}
      {data && (
        <div
          className={`rounded-2xl border p-4 flex flex-wrap items-center justify-between gap-3 text-xs ${
            data.proctoringEnabled
              ? 'border-[var(--teal-500)]/30 bg-[var(--teal-surface)] text-[var(--teal-ink)]'
              : 'border-[var(--grey-border)] bg-[var(--surface-card)] text-[var(--ink)]'
          }`}
        >
          <div className="flex items-start gap-2.5">
            <Shield className="h-4.5 w-4.5 shrink-0 text-[var(--teal-ink)] mt-0.5" />
            <div>
              <div className="font-bold">
                Proctoring add-on is currently {data.proctoringEnabled ? 'ENABLED' : 'OFF (Default)'}
              </div>
              <div className="text-[var(--grey-text)] mt-0.5">
                Retention policy: <strong>{data.retentionDays} days</strong> · Explicit student consent required · Visible recording indicator · Zero facial recognition.
              </div>
            </div>
          </div>
        </div>
      )}

      {error && (
        <div role="alert" className="rounded-2xl bg-[var(--red-50)] p-4 text-sm text-[var(--red)]">
          {error}
        </div>
      )}

      {loading ? (
        <div className="classory-card p-8 text-sm text-[var(--grey-text)]">Loading proctoring attempts…</div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left Queue */}
          <div className="lg:col-span-5 classory-card p-5 space-y-3">
            <h2 className="text-sm font-bold flex items-center gap-2">
              <Eye className="h-4 w-4 text-[var(--teal-ink)]" />
              <span>Submitted attempts ({data?.attempts.length ?? 0})</span>
            </h2>

            {!data?.attempts.length ? (
              <p className="text-xs text-[var(--grey-text)]">No proctored exam sessions recorded yet.</p>
            ) : (
              <div className="space-y-2">
                {data.attempts.map((att) => (
                  <button
                    key={att.id}
                    type="button"
                    onClick={() => setSelectedId(att.id)}
                    className={`w-full text-left rounded-2xl border p-3.5 text-xs cursor-pointer transition-colors ${
                      att.id === selectedId
                        ? 'border-[var(--teal-ink)] bg-[var(--teal-surface)]'
                        : 'border-[var(--grey-border)] bg-[var(--surface-elevated)] hover:bg-[var(--grey-50)]'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-[var(--ink)]">{att.studentName}</span>
                      <span
                        className={`rounded-lg px-2 py-0.5 text-[10px] font-bold uppercase ${
                          att.reviewedStatus === 'cleared'
                            ? 'bg-[var(--teal-surface)] text-[var(--teal-ink)]'
                            : att.reviewedStatus === 'flagged'
                            ? 'bg-[var(--red-50)] text-[var(--red)]'
                            : 'bg-[var(--peach-50)] text-[var(--red)]'
                        }`}
                      >
                        {att.reviewedStatus}
                      </span>
                    </div>
                    <div className="mt-1 text-[var(--grey-text)]">{att.examTitle}</div>
                    <div className="mt-1.5 flex items-center justify-between text-[11px]">
                      <span className={att.flaggedMomentsCount > 0 ? 'font-bold text-[var(--red)]' : 'text-[var(--teal-ink)]'}>
                        {att.flaggedMomentsCount} flagged moment(s)
                      </span>
                      <span className="text-[var(--grey-text)]">{new Date(att.submittedAt).toLocaleDateString()}</span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Right Detailed Timeline & Snapshots */}
          <div className="lg:col-span-7 classory-card p-6 space-y-5">
            {!selectedAttempt ? (
              <div className="text-xs text-[var(--grey-text)]">Select an attempt to inspect its integrity timeline.</div>
            ) : (
              <>
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--grey-border)] pb-4">
                  <div>
                    <div className="text-xs font-semibold text-[var(--teal-ink)]">
                      {selectedAttempt.examTitle} · Consent recorded: {selectedAttempt.consentGiven ? 'Yes' : 'No'}
                    </div>
                    <h2 className="mt-1 text-xl font-bold">{selectedAttempt.studentName}</h2>
                    <div className="mt-1 text-xs text-[var(--grey-text)]">
                      Retention: {selectedAttempt.retentionDays} days · Flagged moments: {selectedAttempt.flaggedMomentsCount}
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleReviewStatus(selectedAttempt.id, 'cleared')}
                      className="classory-btn inline-flex items-center gap-1 rounded-xl bg-[var(--teal-900)] px-3.5 py-2 text-xs font-semibold text-white whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Mark cleared
                    </button>
                    <button
                      type="button"
                      onClick={() => handleReviewStatus(selectedAttempt.id, 'flagged')}
                      className="classory-btn inline-flex items-center gap-1 rounded-xl border border-[var(--red)]/30 bg-[var(--red-50)] px-3.5 py-2 text-xs font-semibold text-[var(--red)] whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      Flag for inquiry
                    </button>
                  </div>
                </div>

                {/* Integrity Timeline */}
                <div className="space-y-2.5">
                  <h3 className="text-sm font-bold flex items-center gap-1.5">
                    <Clock className="h-4 w-4 text-[var(--teal-ink)]" />
                    <span>Integrity timeline</span>
                  </h3>
                  <div className="space-y-2">
                    {selectedAttempt.events.map((ev, i) => (
                      <div
                        key={i}
                        className={`rounded-xl border p-3 text-xs flex items-start justify-between gap-3 ${
                          ev.flagged
                            ? 'border-[var(--red)]/25 bg-[var(--red-50)]'
                            : 'border-[var(--grey-border)] bg-[var(--grey-50)]'
                        }`}
                      >
                        <div className="flex items-start gap-2">
                          {ev.flagged ? (
                            <AlertTriangle className="h-4 w-4 text-[var(--red)] shrink-0 mt-0.5" />
                          ) : (
                            <CheckCircle2 className="h-4 w-4 text-[var(--teal-ink)] shrink-0 mt-0.5" />
                          )}
                          <div>
                            <div className="font-bold uppercase text-[11px]">{ev.type.replace('_', ' ')}</div>
                            <div className="text-[var(--grey-text)] mt-0.5">{ev.detail}</div>
                          </div>
                        </div>
                        <span className="shrink-0 font-mono text-[11px] text-[var(--grey-text)]">
                          {new Date(ev.timestamp).toLocaleTimeString()}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Snapshot Log */}
                <div className="space-y-2.5">
                  <h3 className="text-sm font-bold flex items-center gap-1.5">
                    <Camera className="h-4 w-4 text-[var(--teal-ink)]" />
                    <span>Captured periodic snapshots ({selectedAttempt.snapshots.length})</span>
                  </h3>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {selectedAttempt.snapshots.map((sn) => (
                      <div key={sn.id} className="rounded-xl border border-[var(--grey-border)] bg-[var(--grey-50)] p-3 text-xs space-y-2">
                        {sn.signedUrl ? (
                          <img
                            src={sn.signedUrl}
                            alt={sn.note}
                            className="h-32 w-full rounded-lg object-cover border border-[var(--grey-border)]"
                          />
                        ) : (
                          <div className="h-20 rounded-lg bg-[var(--surface-card)] border border-dashed border-[var(--grey-border)] flex items-center justify-center text-[11px] text-[var(--grey-text)]">
                            Sample frame metadata (consent verified)
                          </div>
                        )}
                        <div className="font-semibold text-[var(--ink)]">{sn.note}</div>
                        <div className="text-[11px] text-[var(--grey-text)]">
                          {new Date(sn.capturedAt).toLocaleString()} {sn.flagged ? '· Flagged moment' : ''}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
