import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Calendar as CalendarIcon,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  buildMonthGrid,
  computePlannerCategoryCounts,
  formatIsoDateLocal,
  summarizeTodayPlanner,
} from '../shared/plannerUtils';
import type { PlannerItem } from '../shared/types';

type ViewMode = 'month' | 'week' | 'day' | 'agenda';

interface CategoryFilters {
  myEvents: boolean;
  myTasks: boolean;
  assignments: boolean;
  exams: boolean;
  sharedBySchool: boolean;
}

export const PlannersPage: React.FC = () => {
  const { user, apiFetch } = useAuth();
  const isStaff = user?.role === 'principal' || user?.role === 'correspondent' || user?.role === 'teacher';
  const todayIso = useMemo(() => formatIsoDateLocal(new Date()), []);

  const [items, setItems] = useState<PlannerItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedDate, setSelectedDate] = useState(todayIso);
  const [cursorMonth, setCursorMonth] = useState(() => {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() };
  });
  const [viewMode, setViewMode] = useState<ViewMode>('month');
  const [searchQuery, setSearchQuery] = useState('');
  const [filters, setFilters] = useState<CategoryFilters>({
    myEvents: true,
    myTasks: true,
    assignments: true,
    exams: true,
    sharedBySchool: true,
  });

  const [createOpen, setCreateOpen] = useState(false);
  const [formKind, setFormKind] = useState<'event' | 'task'>('event');
  const [formTitle, setFormTitle] = useState('');
  const [formDescription, setFormDescription] = useState('');
  const [formDate, setFormDate] = useState(todayIso);
  const [formStartTime, setFormStartTime] = useState('09:00');
  const [formEndTime, setFormEndTime] = useState('10:00');
  const [formShared, setFormShared] = useState(false);
  const [saving, setSaving] = useState(false);

  const loadPlanner = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiFetch<{ items: PlannerItem[] }>('/api/planners');
      setItems(Array.isArray(res?.items) ? res.items : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load planner.');
    } finally {
      setLoading(false);
    }
  }, [apiFetch]);

  useEffect(() => {
    void loadPlanner();
  }, [loadPlanner]);

  const safeItems = useMemo(() => (Array.isArray(items) ? items : []), [items]);

  const monthCells = useMemo(
    () => buildMonthGrid(cursorMonth.year, cursorMonth.month),
    [cursorMonth.year, cursorMonth.month]
  );

  const monthLabel = useMemo(() => {
    const d = new Date(cursorMonth.year, cursorMonth.month, 1);
    return d.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
  }, [cursorMonth.year, cursorMonth.month]);

  const todaySummary = useMemo(() => summarizeTodayPlanner(safeItems, todayIso), [safeItems, todayIso]);
  const counts = useMemo(
    () => computePlannerCategoryCounts(safeItems, user?.id ?? ''),
    [safeItems, user?.id]
  );

  const visibleItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return safeItems.filter((item) => {
      if (item.kind === 'assignment' && !filters.assignments) return false;
      if (item.kind === 'exam' && !filters.exams) return false;
      if (item.kind === 'event') {
        const isMine = item.userId === user?.id;
        if (isMine && !filters.myEvents && !(item.sharedWithSchool && filters.sharedBySchool)) return false;
        if (!isMine && !filters.sharedBySchool) return false;
      }
      if (item.kind === 'task') {
        const isMine = item.userId === user?.id;
        if (isMine && !filters.myTasks && !(item.sharedWithSchool && filters.sharedBySchool)) return false;
        if (!isMine && !filters.sharedBySchool) return false;
      }
      if (q) {
        const hay = `${item.title} ${item.description}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [safeItems, filters, searchQuery, user?.id]);

  const weekDates = useMemo(() => {
    const anchor = new Date(`${selectedDate}T00:00:00`);
    const day = anchor.getDay();
    const arr: string[] = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date(anchor);
      d.setDate(anchor.getDate() - day + i);
      arr.push(formatIsoDateLocal(d));
    }
    return arr;
  }, [selectedDate]);

  const shiftPeriod = (dir: -1 | 1) => {
    if (viewMode === 'month') {
      const d = new Date(cursorMonth.year, cursorMonth.month + dir, 1);
      setCursorMonth({ year: d.getFullYear(), month: d.getMonth() });
      return;
    }
    const anchor = new Date(`${selectedDate}T00:00:00`);
    anchor.setDate(anchor.getDate() + (viewMode === 'week' ? 7 * dir : dir));
    const nextIso = formatIsoDateLocal(anchor);
    setSelectedDate(nextIso);
    setCursorMonth({ year: anchor.getFullYear(), month: anchor.getMonth() });
  };

  const jumpToToday = () => {
    const now = new Date();
    setSelectedDate(todayIso);
    setCursorMonth({ year: now.getFullYear(), month: now.getMonth() });
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formTitle.trim()) return;
    setSaving(true);
    setError('');
    try {
      await apiFetch('/api/planners', {
        method: 'POST',
        body: JSON.stringify({
          kind: formKind,
          title: formTitle.trim(),
          description: formDescription.trim(),
          scheduledDate: formDate,
          startTime: formStartTime,
          endTime: formEndTime,
          sharedWithSchool: isStaff ? formShared : false,
        }),
      });
      setFormTitle('');
      setFormDescription('');
      setCreateOpen(false);
      await loadPlanner();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save planner item.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleComplete = async (item: PlannerItem) => {
    if (item.kind === 'exam' || item.kind === 'assignment') return;
    try {
      await apiFetch(`/api/planners/${item.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ completed: !item.completed }),
      });
      setItems((prev) =>
        prev.map((row) => (row.id === item.id ? { ...row, completed: !row.completed } : row))
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update task.');
    }
  };

  const handleDelete = async (item: PlannerItem) => {
    if (item.kind === 'exam' || item.kind === 'assignment') return;
    try {
      await apiFetch(`/api/planners/${item.id}`, { method: 'DELETE' });
      setItems((prev) => prev.filter((row) => row.id !== item.id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete item.');
    }
  };

  const kindColorClass = (kind: PlannerItem['kind']) => {
    switch (kind) {
      case 'exam':
        return 'border-[var(--red)]/30 bg-[var(--red-50)] text-[var(--red)]';
      case 'assignment':
        return 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300';
      case 'task':
        return 'border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300';
      default:
        return 'border-[var(--teal-500)]/30 bg-[var(--teal-surface)] text-[var(--teal-ink)]';
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Planners</h1>
          <p className="text-sm text-[var(--grey-text)]">
            Coordinate personal study tasks, scheduled exams, classroom assignments, and school events.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setFormDate(selectedDate);
            setCreateOpen(true);
          }}
          data-testid="planner-new-btn"
          className="classory-btn inline-flex items-center gap-2 rounded-xl bg-[var(--teal-900)] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[var(--teal-500)] whitespace-nowrap cursor-pointer self-start"
        >
          <Plus className="h-4 w-4" />
          <span>New Event / Task</span>
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-[var(--red)]/30 bg-[var(--red-50)] px-4 py-3 text-xs font-medium text-[var(--red)]">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-[280px_1fr] gap-5 items-start">
        {/* Left Sidebar Rail */}
        <aside className="space-y-4">
          {/* Mini Month Calendar */}
          <div className="classory-card p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold">{monthLabel}</span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    const d = new Date(cursorMonth.year, cursorMonth.month - 1, 1);
                    setCursorMonth({ year: d.getFullYear(), month: d.getMonth() });
                  }}
                  aria-label="Previous month"
                  className="rounded-lg p-1 text-[var(--grey-text)] hover:bg-[var(--grey-50)] hover:text-[var(--ink)] cursor-pointer"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const d = new Date(cursorMonth.year, cursorMonth.month + 1, 1);
                    setCursorMonth({ year: d.getFullYear(), month: d.getMonth() });
                  }}
                  aria-label="Next month"
                  className="rounded-lg p-1 text-[var(--grey-text)] hover:bg-[var(--grey-50)] hover:text-[var(--ink)] cursor-pointer"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-7 text-center text-[10px] font-semibold text-[var(--grey-text)]">
              {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((d) => (
                <div key={d} className="py-1">
                  {d}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-0.5 text-center">
              {monthCells.map((cell) => {
                const isSelected = cell.dateIso === selectedDate;
                const isToday = cell.dateIso === todayIso;
                const hasItems = safeItems.some((i) => i.scheduledDate === cell.dateIso);
                return (
                  <button
                    key={cell.dateIso}
                    type="button"
                    onClick={() => setSelectedDate(cell.dateIso)}
                    className={`relative flex h-8 flex-col items-center justify-center rounded-lg text-[11px] font-mono-tabular transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[var(--teal-900)] text-white font-bold'
                        : isToday
                        ? 'bg-[var(--teal-surface)] text-[var(--teal-ink)] font-bold'
                        : cell.inCurrentMonth
                        ? 'text-[var(--ink)] hover:bg-[var(--grey-50)]'
                        : 'text-[var(--grey-text)]/50 hover:bg-[var(--grey-50)]'
                    }`}
                  >
                    <span>{cell.dayNumber}</span>
                    {hasItems && !isSelected && (
                      <span className="h-1 w-1 rounded-full bg-[var(--teal-500)] mt-0.5" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Today Counters + NEXT UP */}
          <div className="classory-card p-4 space-y-3">
            <div className="text-xs font-bold uppercase tracking-wider text-[var(--grey-text)]">Today</div>
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl bg-[var(--grey-50)] p-2">
                <div className="text-base font-bold font-mono-tabular">{todaySummary.eventsCount}</div>
                <div className="text-[10px] text-[var(--grey-text)]">Events</div>
              </div>
              <div className="rounded-xl bg-[var(--grey-50)] p-2">
                <div className="text-base font-bold font-mono-tabular">{todaySummary.tasksDueCount}</div>
                <div className="text-[10px] text-[var(--grey-text)]">Tasks due</div>
              </div>
              <div className="rounded-xl bg-[var(--grey-50)] p-2">
                <div className="text-base font-bold font-mono-tabular">{todaySummary.deadlinesCount}</div>
                <div className="text-[10px] text-[var(--grey-text)]">Deadlines</div>
              </div>
            </div>

            <div className="border-t border-[var(--grey-border)] pt-3">
              <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--teal-ink)]">Next Up</div>
              {todaySummary.nextUp ? (
                <div className="mt-1 space-y-0.5">
                  <div className="text-xs font-semibold truncate">{todaySummary.nextUp.title}</div>
                  <div className="text-[11px] text-[var(--grey-text)] font-mono-tabular">
                    {todaySummary.nextUp.scheduledDate} · {todaySummary.nextUp.startTime}
                  </div>
                </div>
              ) : (
                <div className="mt-1 text-xs text-[var(--grey-text)]">No upcoming tasks or deadlines.</div>
              )}
            </div>
          </div>

          {/* Calendars Filter List */}
          <div className="classory-card p-4 space-y-2.5">
            <div className="text-xs font-bold uppercase tracking-wider text-[var(--grey-text)]">Calendars</div>
            {(
              [
                { key: 'myEvents', label: 'My events', count: counts.myEvents },
                { key: 'myTasks', label: 'My tasks', count: counts.myTasks },
                { key: 'assignments', label: 'Assignments', count: counts.assignments },
                { key: 'exams', label: 'Exams', count: counts.exams },
                { key: 'sharedBySchool', label: 'Shared by school', count: counts.sharedBySchool },
              ] as const
            ).map((cat) => (
              <label
                key={cat.key}
                className="flex items-center justify-between gap-2 text-xs cursor-pointer py-1 hover:text-[var(--ink)]"
              >
                <span className="inline-flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={filters[cat.key]}
                    onChange={() => setFilters((prev) => ({ ...prev, [cat.key]: !prev[cat.key] }))}
                    className="h-3.5 w-3.5 accent-[var(--teal-900)] rounded"
                  />
                  <span>{cat.label}</span>
                </span>
                <span className="font-mono-tabular text-[11px] text-[var(--grey-text)]">{cat.count}</span>
              </label>
            ))}
          </div>
        </aside>

        {/* Right Calendar Workspace */}
        <section className="classory-card p-4 sm:p-5 space-y-4">
          <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between border-b border-[var(--grey-border)] pb-4">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => shiftPeriod(-1)}
                aria-label="Previous"
                className="classory-btn rounded-xl border border-[var(--grey-border)] bg-[var(--surface-elevated)] p-2 text-[var(--grey-text)] hover:text-[var(--ink)] cursor-pointer"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={jumpToToday}
                className="classory-btn rounded-xl border border-[var(--grey-border)] bg-[var(--surface-elevated)] px-3 py-1.5 text-xs font-semibold hover:border-[var(--teal-500)] cursor-pointer whitespace-nowrap"
              >
                Today
              </button>
              <button
                type="button"
                onClick={() => shiftPeriod(1)}
                aria-label="Next"
                className="classory-btn rounded-xl border border-[var(--grey-border)] bg-[var(--surface-elevated)] p-2 text-[var(--grey-text)] hover:text-[var(--ink)] cursor-pointer"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
              <span className="ml-1 text-sm font-bold">{monthLabel}</span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--grey-text)]" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search your planner"
                  className="rounded-xl border border-[var(--grey-border)] bg-[var(--surface-elevated)] pl-8 pr-3 py-1.5 text-xs w-48 focus:outline-none focus:border-[var(--teal-500)]"
                />
              </div>

              <div className="inline-flex rounded-xl border border-[var(--grey-border)] bg-[var(--grey-50)] p-0.5">
                {(['month', 'week', 'day', 'agenda'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setViewMode(m)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-medium capitalize transition-colors cursor-pointer whitespace-nowrap ${
                      viewMode === m
                        ? 'bg-[var(--surface-elevated)] text-[var(--ink)] font-semibold shadow-xs'
                        : 'text-[var(--grey-text)] hover:text-[var(--ink)]'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {loading ? (
            <div className="py-12 text-center text-xs text-[var(--grey-text)]">Loading schedule…</div>
          ) : viewMode === 'month' ? (
            <div className="space-y-1">
              <div className="grid grid-cols-7 text-center text-[11px] font-semibold text-[var(--grey-text)] pb-1">
                {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
                  <div key={d}>{d}</div>
                ))}
              </div>
              <div className="grid grid-cols-7 gap-1">
                {monthCells.map((cell) => {
                  const dayItems = visibleItems.filter((i) => i.scheduledDate === cell.dateIso);
                  const isSelected = cell.dateIso === selectedDate;
                  return (
                    <div
                      key={cell.dateIso}
                      onClick={() => setSelectedDate(cell.dateIso)}
                      className={`min-h-[96px] rounded-xl border p-1.5 transition-colors cursor-pointer ${
                        isSelected
                          ? 'border-[var(--teal-500)] bg-[var(--teal-surface)]/40'
                          : 'border-[var(--grey-border)]/70 bg-[var(--surface-elevated)] hover:border-[var(--grey-border)]'
                      } ${!cell.inCurrentMonth ? 'opacity-50' : ''}`}
                    >
                      <div className="flex items-center justify-between px-1 mb-1">
                        <span
                          className={`text-[11px] font-mono-tabular ${
                            cell.dateIso === todayIso ? 'font-bold text-[var(--teal-ink)]' : 'font-medium'
                          }`}
                        >
                          {cell.dayNumber}
                        </span>
                      </div>
                      <div className="space-y-1">
                        {dayItems.slice(0, 3).map((item) => (
                          <div
                            key={item.id}
                            className={`rounded-md border px-1.5 py-0.5 text-[10px] font-medium truncate ${kindColorClass(
                              item.kind
                            )} ${item.completed ? 'line-through opacity-60' : ''}`}
                            title={`${item.startTime} ${item.title}`}
                          >
                            {item.title}
                          </div>
                        ))}
                        {dayItems.length > 3 && (
                          <div className="px-1 text-[10px] text-[var(--grey-text)]">
                            +{dayItems.length - 3} more
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : viewMode === 'week' ? (
            <div className="grid grid-cols-1 sm:grid-cols-7 gap-2">
              {weekDates.map((dIso) => {
                const dayItems = visibleItems.filter((i) => i.scheduledDate === dIso);
                return (
                  <div
                    key={dIso}
                    className={`rounded-xl border p-2.5 space-y-2 min-h-[200px] ${
                      dIso === selectedDate
                        ? 'border-[var(--teal-500)] bg-[var(--teal-surface)]/30'
                        : 'border-[var(--grey-border)] bg-[var(--surface-elevated)]'
                    }`}
                  >
                    <div className="text-xs font-bold font-mono-tabular">{dIso}</div>
                    {dayItems.length === 0 ? (
                      <div className="text-[11px] text-[var(--grey-text)]">No items</div>
                    ) : (
                      dayItems.map((item) => (
                        <div
                          key={item.id}
                          className={`rounded-lg border p-1.5 text-[11px] space-y-0.5 ${kindColorClass(item.kind)}`}
                        >
                          <div className="font-semibold truncate">{item.title}</div>
                          <div className="text-[10px] opacity-80 font-mono-tabular">{item.startTime}</div>
                        </div>
                      ))
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="space-y-2.5">
              {(() => {
                const list =
                  viewMode === 'day'
                    ? visibleItems.filter((i) => i.scheduledDate === selectedDate)
                    : visibleItems;
                if (list.length === 0) {
                  return (
                    <div className="rounded-xl border border-dashed border-[var(--grey-border)] p-8 text-center text-xs text-[var(--grey-text)]">
                      No planner entries match your selected date and filters.
                    </div>
                  );
                }
                return list.map((item) => {
                  const isCustom = item.kind === 'event' || item.kind === 'task';
                  const canEdit = isCustom && (item.userId === user?.id || (isStaff && item.sharedWithSchool));
                  return (
                    <div
                      key={item.id}
                      className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between rounded-xl border border-[var(--grey-border)] bg-[var(--surface-elevated)] p-3.5"
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        {item.kind === 'task' && canEdit ? (
                          <button
                            type="button"
                            onClick={() => handleToggleComplete(item)}
                            aria-label="Toggle task completion"
                            className={`mt-0.5 cursor-pointer ${
                              item.completed ? 'text-emerald-600' : 'text-[var(--grey-text)]'
                            }`}
                          >
                            <CheckCircle2 className="h-4.5 w-4.5" />
                          </button>
                        ) : (
                          <CalendarIcon className="mt-0.5 h-4.5 w-4.5 shrink-0 text-[var(--teal-ink)]" />
                        )}
                        <div className="min-w-0">
                          <div className={`text-sm font-semibold ${item.completed ? 'line-through opacity-60' : ''}`}>
                            {item.title}
                          </div>
                          {item.description && (
                            <p className="text-xs text-[var(--grey-text)] mt-0.5">{item.description}</p>
                          )}
                          <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-[var(--grey-text)] font-mono-tabular">
                            <span className={`rounded-md border px-1.5 py-0.5 uppercase text-[10px] font-semibold ${kindColorClass(item.kind)}`}>
                              {item.kind}
                            </span>
                            <span>{item.scheduledDate}</span>
                            <span className="inline-flex items-center gap-1">
                              <Clock className="h-3 w-3" />
                              {item.startTime}–{item.endTime}
                            </span>
                          </div>
                        </div>
                      </div>
                      {canEdit && (
                        <button
                          type="button"
                          onClick={() => handleDelete(item)}
                          aria-label={`Delete ${item.title}`}
                          className="self-end sm:self-center rounded-lg p-2 text-[var(--grey-text)] hover:bg-[var(--red-50)] hover:text-[var(--red)] cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  );
                });
              })()}
            </div>
          )}

          {/* Selected Day Drawer under Month View */}
          {viewMode === 'month' && (
            <div className="border-t border-[var(--grey-border)] pt-4 space-y-2">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--grey-text)]">
                  Schedule for {selectedDate}
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    setFormDate(selectedDate);
                    setCreateOpen(true);
                  }}
                  className="text-xs font-semibold text-[var(--teal-ink)] hover:underline cursor-pointer"
                >
                  + Add on this date
                </button>
              </div>
              {(() => {
                const dayList = visibleItems.filter((i) => i.scheduledDate === selectedDate);
                if (dayList.length === 0) {
                  return <div className="text-xs text-[var(--grey-text)]">Nothing scheduled for this day.</div>;
                }
                return (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {dayList.map((item) => {
                      const isCustom = item.kind === 'event' || item.kind === 'task';
                      const canEdit = isCustom && (item.userId === user?.id || (isStaff && item.sharedWithSchool));
                      return (
                        <div
                          key={item.id}
                          className="flex items-center justify-between gap-2 rounded-xl border border-[var(--grey-border)] bg-[var(--grey-50)] px-3 py-2.5"
                        >
                          <div className="min-w-0 flex items-center gap-2.5">
                            {item.kind === 'task' && canEdit && (
                              <button
                                type="button"
                                onClick={() => handleToggleComplete(item)}
                                className="cursor-pointer text-[var(--teal-ink)]"
                                aria-label="Complete task"
                              >
                                <CheckCircle2 className={`h-4 w-4 ${item.completed ? 'opacity-100' : 'opacity-40'}`} />
                              </button>
                            )}
                            <div className="min-w-0">
                              <div className={`text-xs font-semibold truncate ${item.completed ? 'line-through opacity-60' : ''}`}>
                                {item.title}
                              </div>
                              <div className="text-[11px] text-[var(--grey-text)] font-mono-tabular">
                                {item.kind} · {item.startTime}–{item.endTime}
                              </div>
                            </div>
                          </div>
                          {canEdit && (
                            <button
                              type="button"
                              onClick={() => handleDelete(item)}
                              aria-label="Remove item"
                              className="rounded-lg p-1.5 text-[var(--grey-text)] hover:text-[var(--red)] cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                );
              })()}
            </div>
          )}
        </section>
      </div>

      {/* Create Event / Task Modal */}
      <AnimatePresence>
        {createOpen && (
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
                <h2 className="text-base font-bold">Add to Planner</h2>
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="rounded-lg p-1 text-[var(--grey-text)] hover:text-[var(--ink)] cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                {(['event', 'task'] as const).map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setFormKind(k)}
                    className={`rounded-xl border px-3 py-2 text-xs font-semibold capitalize cursor-pointer ${
                      formKind === k
                        ? 'border-[var(--teal-500)] bg-[var(--teal-surface)] text-[var(--teal-ink)]'
                        : 'border-[var(--grey-border)] bg-[var(--surface-elevated)] text-[var(--grey-text)]'
                    }`}
                  >
                    {k}
                  </button>
                ))}
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold">Title</label>
                <input
                  type="text"
                  required
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  placeholder="e.g. Science Lab Prep or Revision Task"
                  className="w-full rounded-xl border border-[var(--grey-border)] bg-[var(--surface-elevated)] px-3 py-2 text-sm"
                />
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div className="space-y-1">
                  <label className="text-xs font-semibold">Date</label>
                  <input
                    type="date"
                    required
                    value={formDate}
                    onChange={(e) => setFormDate(e.target.value)}
                    className="w-full rounded-xl border border-[var(--grey-border)] bg-[var(--surface-elevated)] px-2.5 py-2 text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold">Start</label>
                  <input
                    type="time"
                    value={formStartTime}
                    onChange={(e) => setFormStartTime(e.target.value)}
                    className="w-full rounded-xl border border-[var(--grey-border)] bg-[var(--surface-elevated)] px-2.5 py-2 text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold">End</label>
                  <input
                    type="time"
                    value={formEndTime}
                    onChange={(e) => setFormEndTime(e.target.value)}
                    className="w-full rounded-xl border border-[var(--grey-border)] bg-[var(--surface-elevated)] px-2.5 py-2 text-xs"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold">Notes</label>
                <textarea
                  rows={2}
                  value={formDescription}
                  onChange={(e) => setFormDescription(e.target.value)}
                  placeholder="Optional details or room/link"
                  className="w-full rounded-xl border border-[var(--grey-border)] bg-[var(--surface-elevated)] px-3 py-2 text-xs"
                />
              </div>

              {isStaff && (
                <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formShared}
                    onChange={(e) => setFormShared(e.target.checked)}
                    className="h-4 w-4 accent-[var(--teal-900)] rounded"
                  />
                  <span>Share with entire school calendar</span>
                </label>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="rounded-xl border border-[var(--grey-border)] px-4 py-2 text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="classory-btn rounded-xl bg-[var(--teal-900)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--teal-500)] disabled:opacity-60 cursor-pointer"
                >
                  {saving ? 'Saving…' : 'Save Item'}
                </button>
              </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
