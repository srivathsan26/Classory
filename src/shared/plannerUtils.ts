import type { CourseAnalyticsData, PlannerItem } from './types.ts';

export interface CalendarDayCell {
  dateIso: string;
  dayNumber: number;
  inCurrentMonth: boolean;
}

export function formatIsoDateLocal(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function buildMonthGrid(year: number, monthZeroIndexed: number): CalendarDayCell[] {
  const firstDay = new Date(year, monthZeroIndexed, 1);
  const startWeekday = firstDay.getDay(); // 0 = Sun
  const daysInMonth = new Date(year, monthZeroIndexed + 1, 0).getDate();
  const cells: CalendarDayCell[] = [];

  for (let i = startWeekday - 1; i >= 0; i--) {
    const d = new Date(year, monthZeroIndexed, -i);
    cells.push({
      dateIso: formatIsoDateLocal(d),
      dayNumber: d.getDate(),
      inCurrentMonth: false,
    });
  }

  for (let day = 1; day <= daysInMonth; day++) {
    const d = new Date(year, monthZeroIndexed, day);
    cells.push({
      dateIso: formatIsoDateLocal(d),
      dayNumber: day,
      inCurrentMonth: true,
    });
  }

  const remainder = cells.length % 7;
  if (remainder > 0) {
    const trailing = 7 - remainder;
    for (let i = 1; i <= trailing; i++) {
      const d = new Date(year, monthZeroIndexed + 1, i);
      cells.push({
        dateIso: formatIsoDateLocal(d),
        dayNumber: d.getDate(),
        inCurrentMonth: false,
      });
    }
  }

  return cells;
}

export function summarizeTodayPlanner(items: PlannerItem[] | null | undefined, todayIso: string): {
  eventsCount: number;
  tasksDueCount: number;
  deadlinesCount: number;
  nextUp: PlannerItem | null;
} {
  const safeItems = Array.isArray(items) ? items : [];
  const todays = safeItems.filter((item) => item && item.scheduledDate === todayIso);
  const eventsCount = todays.filter((item) => item.kind === 'event').length;
  const tasksDueCount = todays.filter((item) => item.kind === 'task' && !item.completed).length;
  const deadlinesCount = todays.filter((item) => item.kind === 'assignment' || item.kind === 'exam').length;

  const upcoming = [...safeItems]
    .filter((item) => item && item.scheduledDate >= todayIso && !item.completed)
    .sort((a, b) => {
      if (a.scheduledDate !== b.scheduledDate) return a.scheduledDate.localeCompare(b.scheduledDate);
      return (a.startTime || '').localeCompare(b.startTime || '');
    });

  return {
    eventsCount,
    tasksDueCount,
    deadlinesCount,
    nextUp: upcoming[0] ?? null,
  };
}

export function computePlannerCategoryCounts(
  items: PlannerItem[] | null | undefined,
  currentUserId: string
): {
  myEvents: number;
  myTasks: number;
  assignments: number;
  exams: number;
  sharedBySchool: number;
} {
  const safeItems = Array.isArray(items) ? items : [];
  return {
    myEvents: safeItems.filter((i) => i && i.kind === 'event' && i.userId === currentUserId).length,
    myTasks: safeItems.filter((i) => i && i.kind === 'task' && i.userId === currentUserId).length,
    assignments: safeItems.filter((i) => i && i.kind === 'assignment').length,
    exams: safeItems.filter((i) => i && i.kind === 'exam').length,
    sharedBySchool: safeItems.filter((i) => i && i.sharedWithSchool && (i.kind === 'event' || i.kind === 'task')).length,
  };
}

export function computeSecuritySentinelScore(input: {
  emailVerified: boolean;
  phoneAdded: boolean;
  strongPassword: boolean;
}): {
  score: number;
  maxScore: 3;
  checks: { emailVerified: boolean; phoneAdded: boolean; strongPassword: boolean };
} {
  const checks = {
    emailVerified: Boolean(input.emailVerified),
    phoneAdded: Boolean(input.phoneAdded),
    strongPassword: Boolean(input.strongPassword),
  };
  const score = Number(checks.emailVerified) + Number(checks.phoneAdded) + Number(checks.strongPassword);
  return { score, maxScore: 3, checks };
}

export function computeCourseAnalytics(
  courseRows: Array<{
    category: string;
    visibility?: string;
    published?: boolean;
    createdAt: string;
  }>,
  progressRows: Array<{
    userId: string;
    certificateIssuedAt: string | null;
  }>,
  referenceDate = new Date()
): CourseAnalyticsData {
  const publishedCourses = courseRows.filter((c) => c.published !== false).length;
  const draftCourses = courseRows.length - publishedCourses;
  const skillProgrammes = courseRows.filter((c) => c.category === 'skill_programme').length;
  const curriculumCourses = courseRows.length - skillProgrammes;

  const uniqueLearners = new Set(progressRows.map((p) => p.userId)).size;
  const certificatesIssued = progressRows.filter((p) => Boolean(p.certificateIssuedAt)).length;

  const visCounts = { school: 0, public: 0, draft: 0 };
  for (const c of courseRows) {
    const v = c.visibility === 'public' ? 'public' : c.visibility === 'draft' || c.published === false ? 'draft' : 'school';
    visCounts[v] += 1;
  }

  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const monthlyTrend: Array<{ month: string; count: number }> = [];
  for (let offset = 11; offset >= 0; offset--) {
    const d = new Date(referenceDate.getFullYear(), referenceDate.getMonth() - offset, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const label = `${monthNames[d.getMonth()]} ${String(d.getFullYear()).slice(-2)}`;
    const count = courseRows.filter((c) => (c.createdAt || '').startsWith(key)).length;
    monthlyTrend.push({ month: label, count });
  }

  return {
    totals: {
      totalCourses: courseRows.length,
      publishedCourses,
      totalEnrollments: uniqueLearners,
      certificatesIssued,
      skillProgrammes,
    },
    statusBreakdown: [
      { label: 'Published', count: publishedCourses },
      { label: 'Drafts', count: draftCourses },
    ],
    categoryBreakdown: [
      { label: 'School Curriculum', count: curriculumCourses },
      { label: 'Skill Programmes', count: skillProgrammes },
    ],
    visibilityBreakdown: [
      { label: 'School Only', count: visCounts.school },
      { label: 'Open Preview', count: visCounts.public },
      { label: 'Draft', count: visCounts.draft },
    ],
    monthlyTrend,
  };
}
