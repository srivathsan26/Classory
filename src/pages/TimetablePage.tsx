import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  Clock,
  Download,
  Pencil,
  Plus,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  parseTimetableCsv,
  TIMETABLE_CSV_TEMPLATE,
  TIMETABLE_WEEKDAYS,
  type TimetableCsvParseResult,
  type TimetableWeekday,
} from '../shared/timetableUtils';
import type { TimetableEntry } from '../shared/types';

export const TimetablePage: React.FC = () => {
  const { user, apiFetch } = useAuth();
  const [entries, setEntries] = useState<TimetableEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [statusMsg, setStatusMsg] = useState('');

  // Manual Add / Edit slot state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [weekday, setWeekday] = useState<TimetableWeekday>('Monday');
  const [periodNumber, setPeriodNumber] = useState(1);
  const [startTime, setStartTime] = useState('08:30');
  const [endTime, setEndTime] = useState('09:15');
  const [subject, setSubject] = useState('');
  const [teacherName, setTeacherName] = useState('');
  const [room, setRoom] = useState('');
  const [savingSlot, setSavingSlot] = useState(false);

  // CSV Import & Preview Before Save state
  const [csvText, setCsvText] = useState('');
  const [previewResult, setPreviewResult] = useState<TimetableCsvParseResult | null>(null);
  const [replaceExisting, setReplaceExisting] = useState(false);
  const [importingCsv, setImportingCsv] = useState(false);

  const loadTimetable = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiFetch<{ entries: TimetableEntry[] }>('/api/timetable');
      setEntries(res.entries ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load timetable.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadTimetable();
  }, []);

  const resetForm = () => {
    setEditingId(null);
    setWeekday('Monday');
    setPeriodNumber(1);
    setStartTime('08:30');
    setEndTime('09:15');
    setSubject('');
    setTeacherName('');
    setRoom('');
  };

  const handleSaveSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject.trim()) return;
    setSavingSlot(true);
    setError('');
    setStatusMsg('');
    try {
      const payload = {
        weekday,
        periodNumber: Number(periodNumber),
        startTime,
        endTime,
        subject: subject.trim(),
        teacherName: teacherName.trim(),
        room: room.trim(),
        classLabel: user?.classLabel || '',
      };

      const res = editingId
        ? await apiFetch<{ entries: TimetableEntry[] }>(`/api/timetable/${editingId}`, {
            method: 'PUT',
            body: JSON.stringify(payload),
          })
        : await apiFetch<{ entries: TimetableEntry[] }>('/api/timetable', {
            method: 'POST',
            body: JSON.stringify(payload),
          });
      setEntries(res.entries ?? []);
      setStatusMsg(editingId ? 'Timetable slot updated.' : 'Timetable slot added.');
      resetForm();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save timetable slot.');
    } finally {
      setSavingSlot(false);
    }
  };

  const startEdit = (slot: TimetableEntry) => {
    setEditingId(slot.id);
    setWeekday((slot.weekday as TimetableWeekday) || 'Monday');
    setPeriodNumber(slot.periodNumber);
    setStartTime(slot.startTime);
    setEndTime(slot.endTime);
    setSubject(slot.subject);
    setTeacherName(slot.teacherName || '');
    setRoom(slot.room || '');
  };

  const handleDeleteSlot = async (id: string) => {
    setError('');
    setStatusMsg('');
    try {
      const res = await apiFetch<{ entries: TimetableEntry[] }>(`/api/timetable/${id}`, {
        method: 'DELETE',
      });
      setEntries(res.entries ?? []);
      if (editingId === id) resetForm();
      setStatusMsg('Timetable slot deleted.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete timetable slot.');
    }
  };

  const handleDownloadTemplate = () => {
    const blob = new Blob([TIMETABLE_CSV_TEMPLATE], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'classory_timetable_template.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleCsvFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setCsvText(text);
    setPreviewResult(parseTimetableCsv(text));
  };

  const handlePreviewCsv = () => {
    setPreviewResult(parseTimetableCsv(csvText));
  };

  const handleConfirmCsvImport = async () => {
    if (!previewResult || previewResult.entries.length === 0 || previewResult.errors.length > 0) return;
    setImportingCsv(true);
    setError('');
    setStatusMsg('');
    try {
      const res = await apiFetch<{ importedCount: number; entries: TimetableEntry[] }>('/api/timetable/import', {
        method: 'POST',
        body: JSON.stringify({
          csv: csvText,
          replaceExisting,
        }),
      });
      setEntries(res.entries ?? []);
      setCsvText('');
      setPreviewResult(null);
      setStatusMsg(`Imported ${res.importedCount} timetable slot(s). You can edit or delete any slot below.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'CSV import failed.');
    } finally {
      setImportingCsv(false);
    }
  };

  const entriesByWeekday = useMemo(() => {
    const grouped = new Map<TimetableWeekday, TimetableEntry[]>();
    for (const day of TIMETABLE_WEEKDAYS) {
      grouped.set(day, []);
    }
    for (const entry of entries) {
      const day = (TIMETABLE_WEEKDAYS.find((d) => d === entry.weekday) ?? 'Monday') as TimetableWeekday;
      grouped.get(day)?.push(entry);
    }
    for (const list of grouped.values()) {
      list.sort((a, b) => a.periodNumber - b.periodNumber || a.startTime.localeCompare(b.startTime));
    }
    return grouped;
  }, [entries]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="eyebrow text-[var(--teal-ink)]">Weekly Schedule</p>
          <h1 className="mt-1 text-2xl font-bold sm:text-3xl">Timetable</h1>
          <p className="mt-1 text-sm text-[var(--grey-text)]">
            Manage your Monday–Saturday schedule manually or upload a CSV timetable with preview before saving.
          </p>
        </div>

        <button
          type="button"
          onClick={handleDownloadTemplate}
          className="classory-btn inline-flex items-center gap-2 rounded-xl border border-[var(--grey-border)] bg-[var(--surface-card)] px-4 py-2.5 text-xs font-semibold text-[var(--teal-ink)] hover:bg-[var(--teal-surface)] cursor-pointer whitespace-nowrap shrink-0"
        >
          <Download className="h-4 w-4" />
          Download CSV Template
        </button>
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

      {/* Top Grid: Manual Slot Form + CSV Import & Preview */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Manual Add / Edit Form */}
        <form onSubmit={handleSaveSlot} className="lg:col-span-5 classory-card p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold flex items-center gap-2">
              <Clock className="h-4.5 w-4.5 text-[var(--teal-ink)]" />
              <span>{editingId ? 'Edit timetable slot' : 'Add timetable slot'}</span>
            </h2>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                aria-label="Cancel editing slot"
                className="text-xs font-semibold text-[var(--grey-text)] hover:text-[var(--ink)] inline-flex items-center gap-1 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" /> Cancel
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="tt-weekday" className="block text-xs font-semibold mb-1">Weekday</label>
              <select
                id="tt-weekday"
                value={weekday}
                onChange={(e) => setWeekday(e.target.value as TimetableWeekday)}
                className="w-full rounded-xl border border-[var(--grey-border)] bg-[var(--surface-elevated)] px-3 py-2 text-sm"
              >
                {TIMETABLE_WEEKDAYS.map((day) => (
                  <option key={day} value={day}>
                    {day}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="tt-period" className="block text-xs font-semibold mb-1">Period (1–10)</label>
              <input
                id="tt-period"
                type="number"
                min={1}
                max={10}
                required
                value={periodNumber}
                onChange={(e) => setPeriodNumber(Number(e.target.value))}
                className="w-full rounded-xl border border-[var(--grey-border)] px-3 py-2 text-sm tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="tt-start" className="block text-xs font-semibold mb-1">Start time (HH:MM)</label>
              <input
                id="tt-start"
                type="time"
                required
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="w-full rounded-xl border border-[var(--grey-border)] px-3 py-2 text-sm tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="tt-end" className="block text-xs font-semibold mb-1">End time (HH:MM)</label>
              <input
                id="tt-end"
                type="time"
                required
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className="w-full rounded-xl border border-[var(--grey-border)] px-3 py-2 text-sm tabular-nums"
              />
            </div>
          </div>

          <div>
            <label htmlFor="tt-subject" className="block text-xs font-semibold mb-1">Subject</label>
            <input
              id="tt-subject"
              type="text"
              required
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="e.g. Physics"
              className="w-full rounded-xl border border-[var(--grey-border)] px-3 py-2 text-sm"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="tt-teacher" className="block text-xs font-semibold mb-1">Teacher (optional)</label>
              <input
                id="tt-teacher"
                type="text"
                value={teacherName}
                onChange={(e) => setTeacherName(e.target.value)}
                placeholder="Dr. Kavita Rao"
                className="w-full rounded-xl border border-[var(--grey-border)] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="tt-room" className="block text-xs font-semibold mb-1">Room (optional)</label>
              <input
                id="tt-room"
                type="text"
                value={room}
                onChange={(e) => setRoom(e.target.value)}
                placeholder="Lab 201"
                className="w-full rounded-xl border border-[var(--grey-border)] px-3 py-2 text-sm"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={savingSlot}
            className="classory-btn w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--teal-900)] py-2.5 text-sm font-semibold text-white hover:opacity-95 disabled:opacity-50 cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            {savingSlot ? 'Saving…' : editingId ? 'Update Slot' : 'Add Slot'}
          </button>
        </form>

        {/* CSV Import & Preview Before Save */}
        <div className="lg:col-span-7 classory-card p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-bold flex items-center gap-2">
              <Upload className="h-4.5 w-4.5 text-[var(--teal-ink)]" />
              <span>CSV Upload &amp; Preview Before Save</span>
            </h2>
            <span className="text-[11px] text-[var(--grey-text)]">
              Headers: weekday,period,start_time,end_time,subject,teacher,room
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-2 rounded-xl border border-dashed border-[var(--teal-500)] bg-[var(--teal-surface)] px-4 py-2 text-xs font-semibold text-[var(--teal-ink)] cursor-pointer">
              <Upload className="h-3.5 w-3.5" />
              <span>Choose CSV file</span>
              <input type="file" accept=".csv,text/csv" onChange={handleCsvFileSelect} className="sr-only" />
            </label>

            <button
              type="button"
              onClick={() => {
                setCsvText(TIMETABLE_CSV_TEMPLATE);
                setPreviewResult(parseTimetableCsv(TIMETABLE_CSV_TEMPLATE));
              }}
              className="rounded-xl border border-[var(--grey-border)] px-3 py-2 text-xs font-semibold text-[var(--ink)] hover:bg-[var(--grey-50)] cursor-pointer"
            >
              Load sample CSV
            </button>
          </div>

          <textarea
            rows={4}
            aria-label="Paste timetable CSV"
            value={csvText}
            onChange={(e) => {
              setCsvText(e.target.value);
              setPreviewResult(null);
            }}
            placeholder={TIMETABLE_CSV_TEMPLATE}
            className="w-full rounded-xl border border-[var(--grey-border)] px-3.5 py-2.5 text-xs font-mono"
          />

          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--ink)] cursor-pointer">
              <input
                type="checkbox"
                checked={replaceExisting}
                onChange={(e) => setReplaceExisting(e.target.checked)}
                className="h-4 w-4 accent-[var(--teal-900)]"
              />
              <span>Replace my existing personal timetable</span>
            </label>

            <button
              type="button"
              disabled={!csvText.trim()}
              onClick={handlePreviewCsv}
              className="rounded-xl border border-[var(--teal-500)] bg-[var(--teal-surface)] px-4 py-2 text-xs font-semibold text-[var(--teal-ink)] disabled:opacity-50 cursor-pointer"
            >
              Preview CSV Rows
            </button>
          </div>

          {previewResult && (
            <div className="rounded-2xl border border-[var(--grey-border)] bg-[var(--grey-50)]/60 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold">
                <span>
                  Preview: {previewResult.entries.length} valid row(s) · {previewResult.errors.length} error(s)
                </span>
                {previewResult.entries.length > 0 && previewResult.errors.length === 0 && (
                  <button
                    type="button"
                    disabled={importingCsv}
                    onClick={handleConfirmCsvImport}
                    className="rounded-xl bg-[var(--teal-900)] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
                  >
                    {importingCsv ? 'Saving…' : `Save ${previewResult.entries.length} Imported Slots`}
                  </button>
                )}
              </div>

              {previewResult.errors.length > 0 && (
                <div role="alert" className="rounded-xl bg-[var(--red-50)] p-3 text-xs text-[var(--red)] space-y-1">
                  {previewResult.errors.map((errItem, idx) => (
                    <div key={idx} className="flex items-start gap-1.5">
                      <AlertTriangle className="h-3.5 w-3.5 mt-0.5 shrink-0" />
                      <span>
                        Row {errItem.row}: {errItem.message}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {previewResult.entries.length > 0 && (
                <div className="overflow-x-auto max-h-44">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-[var(--grey-border)] text-[var(--grey-text)]">
                        <th className="py-1.5 pr-3">Day</th>
                        <th className="py-1.5 pr-3">Period</th>
                        <th className="py-1.5 pr-3">Time</th>
                        <th className="py-1.5 pr-3">Subject</th>
                        <th className="py-1.5 pr-3">Teacher</th>
                        <th className="py-1.5">Room</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--grey-border)]">
                      {previewResult.entries.map((row, idx) => (
                        <tr key={idx}>
                          <td className="py-1.5 pr-3 font-semibold">{row.weekday}</td>
                          <td className="py-1.5 pr-3 tabular-nums">P{row.periodNumber}</td>
                          <td className="py-1.5 pr-3 tabular-nums">
                            {row.startTime}–{row.endTime}
                          </td>
                          <td className="py-1.5 pr-3 font-semibold">{row.subject}</td>
                          <td className="py-1.5 pr-3 text-[var(--grey-text)]">{row.teacherName || '—'}</td>
                          <td className="py-1.5 text-[var(--grey-text)]">{row.room || '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Weekly Monday–Saturday Schedule Grid */}
      <section aria-labelledby="weekly-schedule-heading" className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 id="weekly-schedule-heading" className="text-lg font-bold flex items-center gap-2">
            <CalendarDays className="h-4.5 w-4.5 text-[var(--teal-ink)]" />
            <span>Monday–Saturday Schedule ({entries.length} slots)</span>
          </h2>
        </div>

        {loading ? (
          <div className="classory-card p-6 text-xs text-[var(--grey-text)]">Loading weekly timetable…</div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {TIMETABLE_WEEKDAYS.map((day) => {
              const daySlots = entriesByWeekday.get(day) ?? [];
              return (
                <div key={day} className="classory-card p-5 space-y-3">
                  <div className="flex items-center justify-between border-b border-[var(--grey-border)] pb-2.5">
                    <h3 className="text-sm font-bold text-[var(--ink)]">{day}</h3>
                    <span className="text-xs font-semibold text-[var(--grey-text)] tabular-nums">
                      {daySlots.length} {daySlots.length === 1 ? 'period' : 'periods'}
                    </span>
                  </div>

                  {daySlots.length === 0 ? (
                    <p className="text-xs text-[var(--grey-text)] py-2">No classes scheduled.</p>
                  ) : (
                    <div className="space-y-2.5">
                      {daySlots.map((slot) => {
                        const isStaff = Boolean(
                          user && ['teacher', 'principal', 'correspondent'].includes(user.role)
                        );
                        const canManageSlot =
                          slot.userId === user?.id || (slot.userId === 'school' && isStaff);
                        return (
                          <div
                            key={slot.id}
                            className="rounded-xl border border-[var(--grey-border)] bg-[var(--grey-50)]/60 p-3 flex items-start justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <div className="text-[11px] font-bold text-[var(--teal-ink)] tabular-nums">
                                Period {slot.periodNumber} · {slot.startTime} – {slot.endTime}
                              </div>
                              <div className="mt-0.5 text-sm font-bold text-[var(--ink)] truncate">
                                {slot.subject}
                              </div>
                              <div className="mt-0.5 text-[11px] text-[var(--grey-text)] truncate">
                                {[slot.teacherName, slot.room].filter(Boolean).join(' · ') || 'Personal slot'}
                              </div>
                            </div>

                            {canManageSlot ? (
                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => startEdit(slot)}
                                  aria-label={`Edit ${slot.weekday} period ${slot.periodNumber}`}
                                  className="rounded-lg p-1.5 text-[var(--grey-text)] hover:bg-[var(--teal-surface)] hover:text-[var(--teal-ink)] cursor-pointer"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleDeleteSlot(slot.id)}
                                  aria-label={`Delete ${slot.weekday} period ${slot.periodNumber}`}
                                  className="rounded-lg p-1.5 text-[var(--grey-text)] hover:bg-[var(--red-50)] hover:text-[var(--red)] cursor-pointer"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            ) : (
                              <span className="shrink-0 text-[10px] font-semibold uppercase tracking-wider text-[var(--grey-text)]">
                                School
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
