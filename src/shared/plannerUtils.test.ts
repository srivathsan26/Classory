import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildMonthGrid,
  computeCourseAnalytics,
  computePlannerCategoryCounts,
  computeSecuritySentinelScore,
  summarizeTodayPlanner,
} from './plannerUtils.ts';
import type { PlannerItem } from './types.ts';

test('buildMonthGrid builds full 7-column calendar rows starting on Sunday', () => {
  const dec2026 = buildMonthGrid(2026, 11); // December 2026 (starts Tuesday)
  assert.equal(dec2026.length % 7, 0);
  assert.equal(dec2026[0]?.dateIso, '2026-11-29');
  assert.equal(dec2026[0]?.inCurrentMonth, false);
  const inMonthCount = dec2026.filter((c) => c.inCurrentMonth).length;
  assert.equal(inMonthCount, 31);
});

test('summarizeTodayPlanner and computePlannerCategoryCounts aggregate events, tasks, exams and assignments', () => {
  const sample: PlannerItem[] = [
    {
      id: 'p1',
      tenantId: 't1',
      userId: 'u1',
      kind: 'event',
      title: 'Staff Standup',
      description: '',
      scheduledDate: '2026-12-11',
      startTime: '09:00',
      endTime: '09:30',
      sharedWithSchool: true,
      completed: false,
      createdAt: '2026-12-10T00:00:00Z',
    },
    {
      id: 'p2',
      tenantId: 't1',
      userId: 'u1',
      kind: 'task',
      title: 'Review Physics sheets',
      description: '',
      scheduledDate: '2026-12-11',
      startTime: '14:00',
      endTime: '15:00',
      sharedWithSchool: false,
      completed: false,
      createdAt: '2026-12-10T00:00:00Z',
    },
    {
      id: 'p3',
      tenantId: 't1',
      userId: 'u2',
      kind: 'exam',
      title: 'Term 2 Chemistry Exam',
      description: '',
      scheduledDate: '2026-12-12',
      startTime: '10:00',
      endTime: '11:30',
      sharedWithSchool: true,
      completed: false,
      createdAt: '2026-12-10T00:00:00Z',
    },
  ];

  const todaySummary = summarizeTodayPlanner(sample, '2026-12-11');
  assert.equal(todaySummary.eventsCount, 1);
  assert.equal(todaySummary.tasksDueCount, 1);
  assert.equal(todaySummary.deadlinesCount, 0);
  assert.equal(todaySummary.nextUp?.id, 'p1');

  const counts = computePlannerCategoryCounts(sample, 'u1');
  assert.equal(counts.myEvents, 1);
  assert.equal(counts.myTasks, 1);
  assert.equal(counts.exams, 1);
  assert.equal(counts.sharedBySchool, 1);
});

test('computeSecuritySentinelScore reflects verified email, phone, and password status', () => {
  assert.equal(computeSecuritySentinelScore({ emailVerified: false, phoneAdded: false, strongPassword: true }).score, 1);
  assert.equal(computeSecuritySentinelScore({ emailVerified: true, phoneAdded: true, strongPassword: true }).score, 3);
});

test('computeCourseAnalytics aggregates totals, categories, visibility, and 12-month trend', () => {
  const analytics = computeCourseAnalytics(
    [
      { category: 'curriculum', visibility: 'school', published: true, createdAt: '2026-12-01T10:00:00Z' },
      { category: 'skill_programme', visibility: 'public', published: true, createdAt: '2026-12-05T10:00:00Z' },
      { category: 'curriculum', visibility: 'draft', published: false, createdAt: '2026-11-10T10:00:00Z' },
    ],
    [
      { userId: 's1', certificateIssuedAt: '2026-12-06T00:00:00Z' },
      { userId: 's1', certificateIssuedAt: null },
      { userId: 's2', certificateIssuedAt: '2026-12-07T00:00:00Z' },
    ],
    new Date(2026, 11, 11)
  );

  assert.equal(analytics.totals.totalCourses, 3);
  assert.equal(analytics.totals.publishedCourses, 2);
  assert.equal(analytics.totals.totalEnrollments, 2);
  assert.equal(analytics.totals.certificatesIssued, 2);
  assert.equal(analytics.totals.skillProgrammes, 1);
  assert.equal(analytics.monthlyTrend.length, 12);
  assert.equal(analytics.monthlyTrend[11]?.count, 2);
  assert.equal(analytics.monthlyTrend[10]?.count, 1);
});

test('planner summary and category helpers handle undefined or null items safely', () => {
  const emptySummary = summarizeTodayPlanner(undefined, '2026-12-11');
  assert.equal(emptySummary.eventsCount, 0);
  assert.equal(emptySummary.tasksDueCount, 0);
  assert.equal(emptySummary.deadlinesCount, 0);
  assert.equal(emptySummary.nextUp, null);

  const emptyCounts = computePlannerCategoryCounts(null, 'u1');
  assert.deepEqual(emptyCounts, {
    myEvents: 0,
    myTasks: 0,
    assignments: 0,
    exams: 0,
    sharedBySchool: 0,
  });
});

