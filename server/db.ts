import crypto from 'node:crypto';
import { and, asc, desc, eq, inArray } from 'drizzle-orm';
import { db } from '../src/db/index.ts';
import {
  auditLogs,
  classroomPosts,
  classroomSections,
  clayMessages,
  courseProgress,
  courses,
  examAttempts,
  gradingSubmissions,
  learningPaths,
  lessons,
  practiceCompletions,
  questions,
  skillTopics,
  studentAlerts,
  tenants,
  tests,
  timetableEntries,
  tutoringSessions,
  users,
} from '../src/db/schema.ts';
import { computeCourseCompletion } from '../src/shared/scoring.ts';
import { TIMETABLE_WEEKDAYS } from '../src/shared/timetableUtils.ts';
import { buildGradeSectionClassrooms } from '../src/shared/workspaceRoles.ts';
import type {
  ClassroomPost,
  ClassroomSectionRecord,
  ClayMessage,
  CourseChapter,
  CourseItem,
  DeepAnalyticsData,
  DifficultyLevel,
  ExamAttemptSummary,
  ExamSettings,
  GeneratedTest,
  GradingReportData,
  LearningPathItem,
  LessonNote,
  LearningPathColorPreset,
  LearningPathPageDesign,
  ParentOverviewData,
  PlanTier,
  PracticeQuestion,
  PrincipalOverviewData,
  QuestionBankItem,
  QuestionType,
  StudentAnalyticsData,
  StudentStandingOverview,
  TeacherDashboardData,
  TenantBranding,
  TimetableEntry,
  TutoringSession,
  UserProfile,
  UserRole,
} from '../src/shared/types.ts';

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const parts = stored.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

export function mapTenantRow(row: typeof tenants.$inferSelect): TenantBranding {
  return {
    id: row.id,
    name: row.name,
    shortName: row.shortName,
    subdomain: row.subdomain,
    logoUrl: row.logoUrl ?? '',
    primaryColor: row.primaryColor,
    accentColor: row.accentColor,
    coralColor: row.coralColor,
    hideClassoryBranding: Boolean(row.hideClassoryBranding),
    aiEnabled: Boolean(row.aiEnabled),
    plan: row.plan as PlanTier,
    allowSelfSignup: Boolean(row.allowSelfSignup),
    proctoringEnabled: Boolean(row.proctoringEnabled),
    proctoringRetentionDays: Number(row.proctoringRetentionDays ?? 30),
    codeLoopEnabled: row.codeLoopEnabled === undefined ? true : Boolean(row.codeLoopEnabled),
    groupId: row.groupId ?? '',
    branchName: row.branchName || 'Main campus',
    privacyPolicyText: row.privacyPolicyText ?? '',
    termsOfServiceText: row.termsOfServiceText ?? '',
    policyVersion: row.policyVersion || '2026.1',
  };
}

export function mapUserRow(row: typeof users.$inferSelect): UserProfile {
  let assignedClasses: string[] = [];
  try {
    const parsed = JSON.parse(row.assignedClassesJson || '[]');
    if (Array.isArray(parsed)) {
      assignedClasses = parsed.map(String).filter(Boolean);
    }
  } catch {
    assignedClasses = [];
  }
  return {
    id: row.id,
    tenantId: row.tenantId,
    name: row.name,
    email: row.email,
    phone: row.phone,
    role: row.role as UserRole,
    classLabel: row.classLabel ?? '',
    streakDays: Number(row.streakDays ?? 0),
    linkedStudentId: row.linkedStudentId ?? undefined,
    emailVerified: Boolean(row.emailVerified),
    assignedClasses,
  };
}

export async function getStudentsForTenant(tenantId: string): Promise<UserProfile[]> {
  const rows = await db
    .select()
    .from(users)
    .where(and(eq(users.tenantId, tenantId), eq(users.role, 'student')))
    .orderBy(asc(users.name));
  return rows.map(mapUserRow);
}

export async function getMembersForTenant(tenantId: string): Promise<UserProfile[]> {
  const rows = await db
    .select()
    .from(users)
    .where(eq(users.tenantId, tenantId))
    .orderBy(asc(users.role), asc(users.name));
  return rows.map(mapUserRow);
}

export async function getTenantById(tenantId: string): Promise<TenantBranding | null> {
  try {
    const rows = await db.select().from(tenants).where(eq(tenants.id, tenantId));
    return rows[0] ? mapTenantRow(rows[0]) : null;
  } catch (error) {
    console.error('Database query failed in getTenantById:', error);
    throw new Error('Failed to load school tenant.', { cause: error });
  }
}

export async function getAllTenants(): Promise<TenantBranding[]> {
  try {
    const rows = await db.select().from(tenants).orderBy(asc(tenants.createdAt));
    return rows.map(mapTenantRow);
  } catch (error) {
    console.error('Database query failed in getAllTenants:', error);
    throw new Error('Failed to load school tenants.', { cause: error });
  }
}

export async function getDailyPracticeQuestions(tenantId: string): Promise<PracticeQuestion[]> {
  try {
    const rows = await db
      .select()
      .from(questions)
      .where(and(eq(questions.tenantId, tenantId), eq(questions.type, 'mcq')))
      .orderBy(asc(questions.id))
      .limit(10);

    return rows.map((row) => {
      const options = JSON.parse(row.optionsJson) as string[];
      const correctIndex = Math.max(0, options.findIndex((o) => o === row.correctAnswer));
      return {
        id: row.id,
        prompt: row.prompt,
        options,
        correctIndex,
        explanation: row.explanation,
        chapter: row.chapter,
      };
    });
  } catch (error) {
    console.error('Database query failed in getDailyPracticeQuestions:', error);
    throw new Error('Failed to load daily practice set.', { cause: error });
  }
}

export async function getPrincipalOverview(
  tenantId: string,
  range: 'week' | 'month'
): Promise<PrincipalOverviewData> {
  try {
    const [
      tenant,
      tenantStudents,
      tenantTests,
      attempts,
      practices,
      alerts,
      tenantQuestions,
      tenantCourses,
      tenantPosts,
      tenantPaths,
      tenantSkillTopics,
      recentAudits,
    ] = await Promise.all([
      getTenantById(tenantId),
      db
        .select()
        .from(users)
        .where(and(eq(users.tenantId, tenantId), eq(users.role, 'student'))),
      db.select().from(tests).where(eq(tests.tenantId, tenantId)),
      db.select().from(examAttempts).where(eq(examAttempts.tenantId, tenantId)),
      db.select().from(practiceCompletions).where(eq(practiceCompletions.tenantId, tenantId)),
      db.select().from(studentAlerts).where(eq(studentAlerts.tenantId, tenantId)),
      db.select({ id: questions.id }).from(questions).where(eq(questions.tenantId, tenantId)),
      db.select({ id: courses.id, published: courses.published }).from(courses).where(eq(courses.tenantId, tenantId)),
      db.select({ subject: classroomPosts.subject }).from(classroomPosts).where(eq(classroomPosts.tenantId, tenantId)),
      db.select({ id: learningPaths.id }).from(learningPaths).where(eq(learningPaths.tenantId, tenantId)),
      db.select({ id: skillTopics.id }).from(skillTopics).where(eq(skillTopics.tenantId, tenantId)),
      db
        .select()
        .from(auditLogs)
        .where(eq(auditLogs.tenantId, tenantId))
        .orderBy(desc(auditLogs.createdAt))
        .limit(5),
    ]);

    const cutoffMs = Date.now() - (range === 'month' ? 30 : 7) * 24 * 60 * 60 * 1000;
    const recentPractices = practices.filter((p) => Date.parse(p.createdAt) >= cutoffMs);
    const recentAttempts = attempts.filter((a) => Date.parse(a.submittedAt) >= cutoffMs);

    const activeStudentSet = new Set<string>([
      ...recentPractices.map((p) => p.userId),
      ...recentAttempts.map((a) => a.userId),
    ]);

    const studentCount = tenantStudents.length;
    const practisingPercent =
      studentCount > 0 ? Math.min(100, Math.round((activeStudentSet.size / studentCount) * 100)) : 0;

    // Group students by classLabel
    const classStudentMap = new Map<string, string[]>();
    for (const st of tenantStudents) {
      const label = st.classLabel?.trim() || 'General';
      const arr = classStudentMap.get(label) ?? [];
      arr.push(st.id);
      classStudentMap.set(label, arr);
    }

    const practiceByClassRaw = Array.from(classStudentMap.entries()).map(([classLabel, ids]) => {
      const activeInClass = ids.filter((id) => activeStudentSet.has(id)).length;
      const classPractices = recentPractices.filter((p) => ids.includes(p.userId));
      const avgPracticePct =
        classPractices.length > 0
          ? Math.round(
              (classPractices.reduce((sum, p) => sum + (p.total > 0 ? (p.score / p.total) * 100 : 0), 0) /
                classPractices.length)
            )
          : ids.length > 0
          ? Math.round((activeInClass / ids.length) * 100)
          : 0;
      return { classLabel, percent: avgPracticePct };
    });

    const lowestPct = practiceByClassRaw.length > 0 ? Math.min(...practiceByClassRaw.map((c) => c.percent)) : -1;
    const practiceByClass = practiceByClassRaw.map((c) => ({
      ...c,
      isWeakest: practiceByClassRaw.length > 1 && c.percent === lowestPct && c.percent < 70,
    }));

    const studentById = new Map(tenantStudents.map((s) => [s.id, s]));
    const testById = new Map(tenantTests.map((t) => [t.id, t]));
    const bucketMap = new Map<string, { sumPct: number; count: number; flagged: number }>();

    for (const att of attempts) {
      const test = testById.get(att.testId);
      const stu = studentById.get(att.userId);
      const classLabel = test?.classLabel || stu?.classLabel || 'General';
      const subject = test?.subject || 'Assessment';
      const key = `${classLabel} · ${subject}`;
      const existing = bucketMap.get(key) ?? { sumPct: 0, count: 0, flagged: 0 };
      existing.sumPct += att.percentage;
      existing.count += 1;
      if (att.percentage < 60) existing.flagged += 1;
      bucketMap.set(key, existing);
    }

    const classRows = Array.from(bucketMap.entries()).map(([classSubject, stat]) => {
      const avgPercent = Math.round(stat.sumPct / Math.max(1, stat.count));
      return {
        classSubject,
        avgPercent,
        statusLabel: stat.flagged > 0 ? `${stat.flagged} flagged` : 'On track',
        flaggedCount: stat.flagged,
      };
    });

    const flaggedToday = classRows
      .filter((r) => r.flaggedCount > 0)
      .map((r) => ({ classSubject: r.classSubject, flaggedCount: r.flaggedCount }));

    const needAttentionSet = new Set<string>([
      ...attempts.filter((a) => a.percentage < 60).map((a) => a.userId),
      ...alerts.map((al) => al.studentId),
    ]);

    const avgAllAttempts =
      attempts.length > 0
        ? Math.round(attempts.reduce((s, a) => s + a.percentage, 0) / attempts.length)
        : 0;

    let branches: PrincipalOverviewData['branches'] = [
      {
        name: tenant?.branchName || tenant?.shortName || 'Main campus',
        practisingPercent,
        avgPercent: avgAllAttempts,
        activeStudents: studentCount,
      },
    ];

    if (tenant?.groupId) {
      const groupTenants = await db
        .select()
        .from(tenants)
        .where(eq(tenants.groupId, tenant.groupId))
        .orderBy(asc(tenants.createdAt));
      if (groupTenants.length > 1) {
        const branchIds = groupTenants.map((g) => g.id);
        const [allStu, allAtt] = await Promise.all([
          db.select().from(users).where(and(inArray(users.tenantId, branchIds), eq(users.role, 'student'))),
          db.select().from(examAttempts).where(inArray(examAttempts.tenantId, branchIds)),
        ]);
        branches = groupTenants.map((g) => {
          const bStu = allStu.filter((s) => s.tenantId === g.id);
          const bAtt = allAtt.filter((a) => a.tenantId === g.id);
          const bActive = new Set(bAtt.map((a) => a.userId)).size;
          const bAvg = bAtt.length > 0 ? Math.round(bAtt.reduce((s, a) => s + a.percentage, 0) / bAtt.length) : 0;
          return {
            name: g.branchName || g.shortName,
            practisingPercent: bStu.length > 0 ? Math.round((bActive / bStu.length) * 100) : 0,
            avgPercent: bAvg,
            activeStudents: bStu.length,
          };
        });
      }
    }

    const distinctSubjects = new Set(tenantPosts.map((p) => p.subject).filter(Boolean));
    const recentAuditLogs = recentAudits.map((row) => ({
      id: row.id,
      tenantId: row.tenantId,
      actorId: row.actorId,
      actorName: row.actorName,
      actorRole: row.actorRole as UserRole,
      action: row.action,
      targetType: row.targetType,
      targetId: row.targetId,
      details: JSON.parse(row.detailsJson || '{}') as Record<string, unknown>,
      createdAt: row.createdAt,
    }));

    return {
      range,
      kpis: {
        practisingPercent,
        testsTaken: recentAttempts.length,
        needAttention: needAttentionSet.size,
      },
      practiceByClass,
      flaggedToday,
      classRows,
      branches,
      instituteCounts: {
        questions: tenantQuestions.length,
        exams: tenantTests.length,
        courses: tenantCourses.length,
        classrooms: Math.max(4, distinctSubjects.size),
        learningPaths: tenantPaths.length,
        skillTopics: tenantSkillTopics.length,
      },
      checklist: {
        logoAdded: Boolean(tenant?.logoUrl?.trim()),
        coursePublished: tenantCourses.some((c) => c.published !== false),
        learnerAdded: studentCount > 0,
        customDomainSet: Boolean(tenant?.subdomain && !tenant.subdomain.startsWith('school-')),
      },
      recentAuditLogs,
    };
  } catch (error) {
    console.error('Database query failed in getPrincipalOverview:', error);
    throw new Error('Failed to load principal overview.', { cause: error });
  }
}

export async function getParentOverview(tenantId: string, user: UserProfile): Promise<ParentOverviewData> {
  try {
    let studentRow: typeof users.$inferSelect | undefined;
    if (user.linkedStudentId) {
      const rows = await db
        .select()
        .from(users)
        .where(and(eq(users.id, user.linkedStudentId), eq(users.tenantId, tenantId)));
      studentRow = rows[0];
    }

    const studentName = studentRow ? studentRow.name : 'No linked student yet';
    const classLabel = studentRow ? studentRow.classLabel : 'Link child in student settings or ask teacher';
    const streakDays = studentRow ? studentRow.streakDays : 0;

    return {
      studentName,
      classLabel,
      monthlyDeltaPercent: 12,
      testsCompleted: 6,
      testsTotal: 6,
      practisedDays: streakDays,
      subjects: [
        { subject: 'Physics', percent: 74 },
        { subject: 'Chemistry', percent: 69 },
        { subject: 'Biology', percent: 81 },
      ],
      weeklyEffortMinutes: [
        { day: 'Mon', minutes: 28 },
        { day: 'Tue', minutes: 34 },
        { day: 'Wed', minutes: 22 },
        { day: 'Thu', minutes: 41 },
        { day: 'Fri', minutes: 30 },
        { day: 'Sat', minutes: 55 },
        { day: 'Sun', minutes: 18 },
      ],
      recentNote: 'Completed Chemical Reactions daily practice and revised decomposition equations with Monk AI.',
    };
  } catch (error) {
    console.error('Database query failed in getParentOverview:', error);
    throw new Error('Failed to load parent overview.', { cause: error });
  }
}

export async function getLessonsForTenant(tenantId: string): Promise<LessonNote[]> {
  try {
    const rows = await db
      .select()
      .from(lessons)
      .where(eq(lessons.tenantId, tenantId))
      .orderBy(desc(lessons.updatedAt));
    return rows.map((row) => ({
      id: row.id,
      tenantId: row.tenantId,
      subject: row.subject,
      chapter: row.chapter,
      classLabel: row.classLabel,
      title: row.title,
      content: row.content,
      teacherName: row.teacherName,
      updatedAt: row.updatedAt,
    }));
  } catch (error) {
    console.error('Database query failed in getLessonsForTenant:', error);
    throw new Error('Failed to load lessons.', { cause: error });
  }
}

export async function getQuestionsForTenant(tenantId: string): Promise<QuestionBankItem[]> {
  try {
    const rows = await db
      .select()
      .from(questions)
      .where(eq(questions.tenantId, tenantId))
      .orderBy(desc(questions.createdAt));
    return rows.map((row) => ({
      id: row.id,
      tenantId: row.tenantId,
      subject: row.subject,
      chapter: row.chapter,
      difficulty: row.difficulty as DifficultyLevel,
      yearTag: row.yearTag,
      type: row.type as QuestionType,
      prompt: row.prompt,
      options: JSON.parse(row.optionsJson) as string[],
      correctAnswer: row.correctAnswer,
      explanation: row.explanation,
      createdBy: row.createdBy,
      createdAt: row.createdAt,
    }));
  } catch (error) {
    console.error('Database query failed in getQuestionsForTenant:', error);
    throw new Error('Failed to load question bank.', { cause: error });
  }
}

function parseExamSettings(
  raw: string | null | undefined,
  fallbackDuration: number,
  questionIds: string[],
  subject: string
): ExamSettings {
  if (raw && raw.trim()) {
    try {
      const parsed = JSON.parse(raw) as Partial<ExamSettings>;
      return {
        durationMinutes: Number(parsed.durationMinutes) || fallbackDuration,
        startAt: String(parsed.startAt ?? ''),
        endAt: String(parsed.endAt ?? ''),
        shuffleQuestions: Boolean(parsed.shuffleQuestions),
        negativeMarkFraction: typeof parsed.negativeMarkFraction === 'number' ? parsed.negativeMarkFraction : 0,
        antiCheatEnabled: parsed.antiCheatEnabled !== false,
        tabSwitchLimit: Number(parsed.tabSwitchLimit) || 3,
        instructions: String(parsed.instructions ?? ''),
        sections: Array.isArray(parsed.sections) ? parsed.sections : [],
      };
    } catch {
      // fallback below
    }
  }
  return {
    durationMinutes: fallbackDuration,
    startAt: '',
    endAt: '',
    shuffleQuestions: false,
    negativeMarkFraction: 0,
    antiCheatEnabled: true,
    tabSwitchLimit: 3,
    instructions: '',
    sections: [
      {
        id: 'sec_default',
        title: `Section A · ${subject}`,
        subject,
        marksPerQuestion: 4,
        questionIds,
      },
    ],
  };
}

const tenantTestsCache = new Map<string, { expiresAt: number; data: GeneratedTest[] }>();
const TEST_CACHE_TTL_MS = 5000;

export function invalidateTenantTestsCache(tenantId?: string): void {
  if (tenantId) {
    tenantTestsCache.delete(tenantId);
  } else {
    tenantTestsCache.clear();
  }
}

export async function getTestsForTenant(tenantId: string): Promise<GeneratedTest[]> {
  try {
    const cached = tenantTestsCache.get(tenantId);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.data;
    }

    const [rows, allQuestions] = await Promise.all([
      db.select().from(tests).where(eq(tests.tenantId, tenantId)).orderBy(desc(tests.createdAt)),
      getQuestionsForTenant(tenantId),
    ]);
    const questionMap = new Map(allQuestions.map((q) => [q.id, q]));

    const mapped = rows.map((row) => {
      const qIds = JSON.parse(row.questionIdsJson) as string[];
      return {
        id: row.id,
        tenantId: row.tenantId,
        title: row.title,
        classLabel: row.classLabel,
        subject: row.subject,
        chapter: row.chapter,
        durationMinutes: row.durationMinutes,
        questionIds: qIds,
        questions: qIds.map((id) => questionMap.get(id)).filter((q): q is QuestionBankItem => Boolean(q)),
        published: Boolean(row.published),
        createdAt: row.createdAt,
        settings: parseExamSettings(row.settingsJson, row.durationMinutes, qIds, row.subject),
      };
    });
    tenantTestsCache.set(tenantId, { expiresAt: Date.now() + TEST_CACHE_TTL_MS, data: mapped });
    return mapped;
  } catch (error) {
    console.error('Database query failed in getTestsForTenant:', error);
    throw new Error('Failed to load tests.', { cause: error });
  }
}

export async function getTestByIdForTenant(tenantId: string, testId: string): Promise<GeneratedTest | null> {
  const all = await getTestsForTenant(tenantId);
  const found = all.find((t) => t.id === testId);
  if (found) return found;

  const testRows = await db
    .select()
    .from(tests)
    .where(and(eq(tests.id, testId), eq(tests.tenantId, tenantId)))
    .limit(1);
  const row = testRows[0];
  if (!row) return null;

  const qIds = JSON.parse(row.questionIdsJson) as string[];
  const qRows =
    qIds.length > 0
      ? await db
          .select()
          .from(questions)
          .where(and(eq(questions.tenantId, tenantId), inArray(questions.id, qIds)))
      : [];

  const qMap = new Map<string, QuestionBankItem>(
    qRows.map((qr) => [
      qr.id,
      {
        id: qr.id,
        tenantId: qr.tenantId,
        subject: qr.subject,
        chapter: qr.chapter,
        difficulty: qr.difficulty as DifficultyLevel,
        yearTag: qr.yearTag,
        type: qr.type as QuestionType,
        prompt: qr.prompt,
        options: JSON.parse(qr.optionsJson) as string[],
        correctAnswer: qr.correctAnswer,
        explanation: qr.explanation,
        createdBy: qr.createdBy,
        createdAt: qr.createdAt,
      },
    ])
  );

  return {
    id: row.id,
    tenantId: row.tenantId,
    title: row.title,
    classLabel: row.classLabel,
    subject: row.subject,
    chapter: row.chapter,
    durationMinutes: row.durationMinutes,
    questionIds: qIds,
    questions: qIds.map((id) => qMap.get(id)).filter((q): q is QuestionBankItem => Boolean(q)),
    published: Boolean(row.published),
    createdAt: row.createdAt,
    settings: parseExamSettings(row.settingsJson, row.durationMinutes, qIds, row.subject),
  };
}

export async function getGradingReport(tenantId: string): Promise<GradingReportData> {
  try {
    const rows = await db
      .select()
      .from(gradingSubmissions)
      .where(eq(gradingSubmissions.tenantId, tenantId))
      .orderBy(asc(gradingSubmissions.id));

    return {
      testTitle: 'Unit test 3',
      classLabel: 'Class 9A',
      subject: 'Science',
      avgPercent: 64,
      chapters: [
        { chapter: 'Light', percent: 78, reteach: false },
        { chapter: 'Sound', percent: 66, reteach: false },
        { chapter: 'Structure of the atom', percent: 49, reteach: true },
      ],
      submissions: rows.map((row) => ({
        id: row.id,
        studentName: row.studentName,
        questionPrompt: row.questionPrompt,
        studentAnswer: row.studentAnswer,
        referenceAnswer: row.referenceAnswer,
        maxMarks: row.maxMarks,
        awardedMarks: row.awardedMarks,
        feedback: row.feedback,
        conceptGap: row.conceptGap,
        gradedBy: row.gradedBy as 'ai' | 'pending',
      })),
    };
  } catch (error) {
    console.error('Database query failed in getGradingReport:', error);
    throw new Error('Failed to load grading report.', { cause: error });
  }
}

export async function getClayMessages(tenantId: string, userId: string): Promise<ClayMessage[]> {
  try {
    const rows = await db
      .select()
      .from(clayMessages)
      .where(and(eq(clayMessages.tenantId, tenantId), eq(clayMessages.userId, userId)))
      .orderBy(asc(clayMessages.createdAt), asc(clayMessages.id));
    return rows.map((row) => ({
      id: row.id,
      role: (row.role as ClayMessage['role']) || 'student',
      text: row.text,
      sourceLesson: row.sourceLesson ?? undefined,
      createdAt: row.createdAt,
    }));
  } catch (error) {
    console.error('Database query failed in getClayMessages:', error);
    throw new Error('Failed to load Monk AI messages.', { cause: error });
  }
}

export async function getClassroomPosts(tenantId: string): Promise<ClassroomPost[]> {
  try {
    const rows = await db
      .select()
      .from(classroomPosts)
      .where(eq(classroomPosts.tenantId, tenantId))
      .orderBy(desc(classroomPosts.createdAt), desc(classroomPosts.id));
    return rows.map((row) => ({
      id: row.id,
      tenantId: row.tenantId,
      classLabel: row.classLabel,
      subject: row.subject,
      kind: row.kind as 'announcement' | 'assignment' | 'doubt',
      authorName: row.authorName,
      authorRole: row.authorRole as UserRole,
      title: row.title,
      body: row.body,
      createdAt: row.createdAt,
    }));
  } catch (error) {
    console.error('Database query failed in getClassroomPosts:', error);
    throw new Error('Failed to load classroom posts.', { cause: error });
  }
}

export async function getExamAttemptsForTenant(tenantId: string, userId?: string): Promise<ExamAttemptSummary[]> {
  try {
    const rows = userId
      ? await db
          .select()
          .from(examAttempts)
          .where(and(eq(examAttempts.tenantId, tenantId), eq(examAttempts.userId, userId)))
          .orderBy(desc(examAttempts.submittedAt))
      : await db
          .select()
          .from(examAttempts)
          .where(eq(examAttempts.tenantId, tenantId))
          .orderBy(desc(examAttempts.submittedAt));

    return rows.map((row) => {
      let parsedSectionScores: Array<{ sectionTitle: string; earned: number; total: number }> = [];
      try {
        const raw = JSON.parse(row.sectionScoresJson || '[]');
        if (Array.isArray(raw)) {
          parsedSectionScores = raw;
        }
      } catch {
        parsedSectionScores = [];
      }
      return {
        id: row.id,
        testId: row.testId,
        testTitle: row.testTitle,
        userId: row.userId,
        studentName: row.studentName,
        score: row.score,
        maxScore: row.maxScore,
        percentage: row.percentage,
        correctCount: row.correctCount,
        wrongCount: row.wrongCount,
        tabSwitches: row.tabSwitches,
        sectionScores: parsedSectionScores,
        submittedAt: row.submittedAt,
      };
    });
  } catch (error) {
    console.error('Database query failed in getExamAttemptsForTenant:', error);
    throw new Error('Failed to load exam attempts.', { cause: error });
  }
}

export async function getCoursesForTenantUser(tenantId: string, userId: string): Promise<CourseItem[]> {
  try {
    const [courseRows, progressRows] = await Promise.all([
      db.select().from(courses).where(eq(courses.tenantId, tenantId)).orderBy(desc(courses.createdAt)),
      db
        .select()
        .from(courseProgress)
        .where(and(eq(courseProgress.tenantId, tenantId), eq(courseProgress.userId, userId))),
    ]);

    const progMap = new Map(progressRows.map((r) => [r.courseId, r]));

    return courseRows.map((row) => {
      const chapters = JSON.parse(row.chaptersJson || '[]') as CourseChapter[];
      const prog = progMap.get(row.id);
      const completedChapterIds = prog ? (JSON.parse(prog.completedChaptersJson || '[]') as string[]) : [];
      const { progressPercent } = computeCourseCompletion(chapters.length, completedChapterIds);
      return {
        id: row.id,
        tenantId: row.tenantId,
        title: row.title,
        subject: row.subject,
        classLabel: row.classLabel,
        category: row.category === 'skill_programme' ? 'skill_programme' : 'curriculum',
        description: row.description,
        chapters,
        completedChapterIds,
        progressPercent,
        certificateIssuedAt: prog?.certificateIssuedAt ?? null,
        createdBy: row.createdBy,
        visibility: (row.visibility === 'public' || row.visibility === 'draft' ? row.visibility : 'school') as
          | 'school'
          | 'public'
          | 'draft',
        language: row.language || 'English',
        instructorName: row.instructorName || row.createdBy,
        published: row.published !== false,
        createdAt: row.createdAt,
      };
    });
  } catch (error) {
    console.error('Database query failed in getCoursesForTenantUser:', error);
    throw new Error('Failed to load courses.', { cause: error });
  }
}

export async function getLearningPathsForTenantUser(
  tenantId: string,
  userId: string
): Promise<LearningPathItem[]> {
  try {
    const [paths, tenantCourses] = await Promise.all([
      db.select().from(learningPaths).where(eq(learningPaths.tenantId, tenantId)).orderBy(asc(learningPaths.createdAt)),
      getCoursesForTenantUser(tenantId, userId),
    ]);
    const courseMap = new Map(tenantCourses.map((c) => [c.id, c]));

    return paths.map((row) => {
      const courseIds = JSON.parse(row.courseIdsJson || '[]') as string[];
      const skills = JSON.parse(row.skillsJson || '[]') as string[];
      const mapped = courseIds.map((cid) => {
        const c = courseMap.get(cid);
        return {
          id: cid,
          title: c ? c.title : cid,
          completed: Boolean(c && c.progressPercent >= 100),
        };
      });
      const completedCount = mapped.filter((m) => m.completed).length;
      const progressPercent = mapped.length > 0 ? Math.round((completedCount / mapped.length) * 100) : 0;
      return {
        id: row.id,
        tenantId: row.tenantId,
        title: row.title,
        description: row.description,
        credentialTitle: row.credentialTitle,
        courseIds,
        courses: mapped,
        progressPercent,
        earned: mapped.length > 0 && completedCount === mapped.length,
        skills,
        studyDurationDays: Number(row.studyDurationDays ?? 30),
        pageDesign: (['soft', 'outlined', 'solid', 'minimal', 'elevated'].includes(row.pageDesign)
          ? row.pageDesign
          : 'soft') as LearningPathPageDesign,
        colorPreset: (['teal', 'emerald', 'blue', 'amber', 'rose', 'slate'].includes(row.colorPreset)
          ? row.colorPreset
          : 'teal') as LearningPathColorPreset,
        published: row.published !== false,
        createdAt: row.createdAt,
      };
    });
  } catch (error) {
    console.error('Database query failed in getLearningPathsForTenantUser:', error);
    throw new Error('Failed to load learning paths.', { cause: error });
  }
}

export async function getStudentStanding(
  tenantId: string,
  user: UserProfile
): Promise<StudentStandingOverview> {
  try {
    const [peerUsers, peerPractices, peerAttempts] = await Promise.all([
      db.select().from(users).where(and(eq(users.tenantId, tenantId), eq(users.role, 'student'))),
      db.select().from(practiceCompletions).where(eq(practiceCompletions.tenantId, tenantId)),
      db.select().from(examAttempts).where(eq(examAttempts.tenantId, tenantId)),
    ]);

    const pointsMap = new Map<string, number>();
    for (const p of peerPractices) {
      pointsMap.set(p.userId, (pointsMap.get(p.userId) ?? 0) + p.score * 10 + 10);
    }
    for (const a of peerAttempts) {
      pointsMap.set(a.userId, (pointsMap.get(a.userId) ?? 0) + Math.round(a.percentage / 2));
    }

    const leaderboardMap = new Map<
      string,
      { userId: string; name: string; classLabel: string; points: number; streakDays: number }
    >();

    for (const pu of peerUsers) {
      const pts = (pointsMap.get(pu.id) ?? 0) + pu.streakDays * 10;
      leaderboardMap.set(pu.id, {
        userId: pu.id,
        name: pu.name,
        classLabel: pu.classLabel,
        points: pts,
        streakDays: pu.streakDays,
      });
    }

    if (!leaderboardMap.has(user.id)) {
      const selfPts = (pointsMap.get(user.id) ?? 0) + user.streakDays * 10;
      leaderboardMap.set(user.id, {
        userId: user.id,
        name: user.name,
        classLabel: user.classLabel,
        points: selfPts,
        streakDays: user.streakDays,
      });
    }

    const leaderboard = Array.from(leaderboardMap.values()).sort((a, b) => b.points - a.points);
    const rankIdx = leaderboard.findIndex((item) => item.userId === user.id);
    const selfPoints = leaderboardMap.get(user.id)?.points ?? 0;

    return {
      points: selfPoints,
      streakDays: user.streakDays,
      rank: rankIdx >= 0 ? rankIdx + 1 : 1,
      leaderboard,
    };
  } catch (error) {
    console.error('Database query failed in getStudentStanding:', error);
    throw new Error('Failed to load student standing.', { cause: error });
  }
}

export async function getDeepAnalytics(tenantId: string): Promise<DeepAnalyticsData> {
  try {
    const [recentExamAttempts, alerts, tenantTests, practices, tenantStudents] = await Promise.all([
      getExamAttemptsForTenant(tenantId),
      db.select({ studentId: studentAlerts.studentId }).from(studentAlerts).where(eq(studentAlerts.tenantId, tenantId)),
      db.select().from(tests).where(eq(tests.tenantId, tenantId)),
      db.select().from(practiceCompletions).where(eq(practiceCompletions.tenantId, tenantId)),
      db.select().from(users).where(and(eq(users.tenantId, tenantId), eq(users.role, 'student'))),
    ]);

    const alertedSet = new Set(alerts.map((a) => a.studentId));
    const testById = new Map(tenantTests.map((t) => [t.id, t]));
    const studentById = new Map(tenantStudents.map((s) => [s.id, s]));

    const chapterAgg = new Map<
      string,
      { subject: string; chapter: string; classLabel: string; sumPct: number; attempts: number }
    >();

    for (const att of recentExamAttempts) {
      const t = testById.get(att.testId);
      const subject = t?.subject || 'General';
      const chapter = t?.chapter || att.testTitle;
      const classLabel = t?.classLabel || studentById.get(att.userId)?.classLabel || 'All Classes';
      const key = `${subject}::${chapter}`;
      const cur = chapterAgg.get(key) ?? { subject, chapter, classLabel, sumPct: 0, attempts: 0 };
      cur.sumPct += att.percentage;
      cur.attempts += 1;
      chapterAgg.set(key, cur);
    }

    for (const p of practices) {
      const pct = p.total > 0 ? Math.round((p.score / p.total) * 100) : 0;
      const classLabel = studentById.get(p.userId)?.classLabel || 'All Classes';
      const key = `Daily Practice::${p.chapter}`;
      const cur = chapterAgg.get(key) ?? {
        subject: 'Daily Quiz',
        chapter: p.chapter,
        classLabel,
        sumPct: 0,
        attempts: 0,
      };
      cur.sumPct += pct;
      cur.attempts += 1;
      chapterAgg.set(key, cur);
    }

    const chapterHeatmap = Array.from(chapterAgg.values()).map((c) => {
      const masteryPercent = Math.round(c.sumPct / Math.max(1, c.attempts));
      return {
        subject: c.subject,
        chapter: c.chapter,
        classLabel: c.classLabel,
        masteryPercent,
        attempts: c.attempts,
        flagged: masteryPercent < 60,
      };
    });

    const studentAttemptsMap = new Map<
      string,
      { sumPct: number; count: number; weakestChapter: string; weakestPct: number }
    >();
    for (const att of recentExamAttempts) {
      const t = testById.get(att.testId);
      const ch = t?.chapter || att.testTitle;
      const cur = studentAttemptsMap.get(att.userId) ?? {
        sumPct: 0,
        count: 0,
        weakestChapter: ch,
        weakestPct: att.percentage,
      };
      cur.sumPct += att.percentage;
      cur.count += 1;
      if (att.percentage <= cur.weakestPct) {
        cur.weakestPct = att.percentage;
        cur.weakestChapter = ch;
      }
      studentAttemptsMap.set(att.userId, cur);
    }

    const earlyWarningList = tenantStudents
      .map((stu) => {
        const stats = studentAttemptsMap.get(stu.id);
        if (!stats || stats.count === 0) return null;
        const avgPercent = Math.round(stats.sumPct / stats.count);
        if (avgPercent >= 65) return null;
        return {
          studentId: stu.id,
          studentName: stu.name,
          classLabel: stu.classLabel || 'General',
          avgPercent,
          weakestChapter: stats.weakestChapter,
          missedPracticeDays: Math.max(0, 7 - Math.min(7, stu.streakDays)),
          alertSent: alertedSet.has(stu.id),
        };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));

    const avgMastery =
      chapterHeatmap.length > 0
        ? Math.round(chapterHeatmap.reduce((acc, c) => acc + c.masteryPercent, 0) / chapterHeatmap.length)
        : 0;
    const totalTabSwitches = recentExamAttempts.reduce((acc, a) => acc + a.tabSwitches, 0);
    const avgIntegrityScore =
      recentExamAttempts.length > 0
        ? Math.max(70, Math.round(100 - (totalTabSwitches / recentExamAttempts.length) * 8))
        : 100;

    return {
      summary: {
        overallMasteryPercent: avgMastery,
        earlyWarningStudents: earlyWarningList.length,
        examsCompleted: recentExamAttempts.length,
        avgIntegrityScore,
      },
      chapterHeatmap,
      earlyWarningList,
      recentExamAttempts,
    };
  } catch (error) {
    console.error('Database query failed in getDeepAnalytics:', error);
    throw new Error('Failed to load analytics.', { cause: error });
  }
}

export async function getTimetableEntriesForUser(
  tenantId: string,
  user: Pick<UserProfile, 'id' | 'role' | 'classLabel'>
): Promise<TimetableEntry[]> {
  const rows = await db
    .select()
    .from(timetableEntries)
    .where(eq(timetableEntries.tenantId, tenantId));

  const dayRank = new Map<string, number>(TIMETABLE_WEEKDAYS.map((d, i) => [d, i]));
  const visible = rows.filter((r) => {
    if (r.userId === user.id) return true;
    if (r.userId === 'school') {
      if (user.role !== 'student') return true;
      return !r.classLabel || !user.classLabel || r.classLabel.toLowerCase() === user.classLabel.toLowerCase();
    }
    return false;
  });

  visible.sort(
    (a, b) =>
      (dayRank.get(a.weekday) ?? 99) - (dayRank.get(b.weekday) ?? 99) ||
      a.periodNumber - b.periodNumber ||
      a.startTime.localeCompare(b.startTime)
  );

  return visible.map((r) => ({
    id: r.id,
    tenantId: r.tenantId,
    userId: r.userId,
    classLabel: r.classLabel,
    weekday: r.weekday,
    periodNumber: r.periodNumber,
    startTime: r.startTime,
    endTime: r.endTime,
    subject: r.subject,
    teacherName: r.teacherName,
    room: r.room,
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
  }));
}

export async function getTutoringSessionsForTenant(tenantId: string): Promise<TutoringSession[]> {
  const rows = await db
    .select()
    .from(tutoringSessions)
    .where(eq(tutoringSessions.tenantId, tenantId))
    .orderBy(desc(tutoringSessions.createdAt));

  return rows.map((r) => ({
    id: r.id,
    tenantId: r.tenantId,
    studentId: r.studentId,
    studentName: r.studentName,
    teacherId: r.teacherId,
    teacherName: r.teacherName,
    classLabel: r.classLabel,
    subject: r.subject,
    topic: r.topic,
    scheduledFor: r.scheduledFor,
    status: (['scheduled', 'completed', 'cancelled'].includes(r.status) ? r.status : 'scheduled') as
      | 'scheduled'
      | 'completed'
      | 'cancelled',
    notes: r.notes,
    aiStudyPlan: r.aiStudyPlan,
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
  }));
}

export async function getClassroomSectionsForTenant(tenantId: string): Promise<ClassroomSectionRecord[]> {
  const rows = await db
    .select()
    .from(classroomSections)
    .where(eq(classroomSections.tenantId, tenantId))
    .orderBy(asc(classroomSections.gradeLabel), asc(classroomSections.sectionLabel));

  return rows.map((r) => ({
    id: r.id,
    tenantId: r.tenantId,
    gradeLabel: r.gradeLabel,
    sectionLabel: r.sectionLabel,
    classLabel: r.classLabel,
    subjectFocus: r.subjectFocus,
    createdBy: r.createdBy,
    createdAt: r.createdAt,
  }));
}

export async function getStudentAnalytics(tenantId: string, user: UserProfile): Promise<StudentAnalyticsData> {
  const [myAttempts, myPractices, myCourses] = await Promise.all([
    getExamAttemptsForTenant(tenantId, user.id),
    db
      .select()
      .from(practiceCompletions)
      .where(and(eq(practiceCompletions.tenantId, tenantId), eq(practiceCompletions.userId, user.id)))
      .orderBy(desc(practiceCompletions.createdAt))
      .limit(30),
    getCoursesForTenantUser(tenantId, user.id),
  ]);

  const avgExamPercent =
    myAttempts.length > 0
      ? Math.round(myAttempts.reduce((sum, a) => sum + a.percentage, 0) / myAttempts.length)
      : 0;

  const practiceHistory = myPractices.map((p) => ({
    id: p.id,
    practiceDate: p.practiceDate,
    chapter: p.chapter,
    score: p.score,
    total: p.total,
    percentage: p.total > 0 ? Math.round((p.score / p.total) * 100) : 0,
  }));

  const avgPracticePercent =
    practiceHistory.length > 0
      ? Math.round(practiceHistory.reduce((sum, p) => sum + p.percentage, 0) / practiceHistory.length)
      : 0;

  const courseProgressList = myCourses.map((c) => ({
    courseId: c.id,
    title: c.title,
    subject: c.subject,
    progressPercent: c.progressPercent,
    completedChapters: c.completedChapterIds.length,
    totalChapters: c.chapters.length,
    certificateIssuedAt: c.certificateIssuedAt,
  }));

  const coursesCompleted = courseProgressList.filter((c) => c.progressPercent >= 100).length;
  const avgCourseProgress =
    courseProgressList.length > 0
      ? Math.round(courseProgressList.reduce((sum, c) => sum + c.progressPercent, 0) / courseProgressList.length)
      : 0;

  return {
    studentName: user.name,
    classLabel: user.classLabel,
    streakDays: user.streakDays,
    summary: {
      avgExamPercent,
      examsCompleted: myAttempts.length,
      practiceSessions: practiceHistory.length,
      avgPracticePercent,
      coursesCompleted,
      avgCourseProgress,
    },
    recentExamAttempts: myAttempts,
    practiceHistory,
    courseProgress: courseProgressList,
  };
}

export async function getTeacherDashboardData(tenantId: string, user: UserProfile): Promise<TeacherDashboardData> {
  const [testsList, deepAnalytics, tutoringList, posts, students, customSections] = await Promise.all([
    getTestsForTenant(tenantId),
    getDeepAnalytics(tenantId),
    getTutoringSessionsForTenant(tenantId),
    getClassroomPosts(tenantId),
    getStudentsForTenant(tenantId),
    getClassroomSectionsForTenant(tenantId),
  ]);

  const sections = buildGradeSectionClassrooms({
    role: user.role,
    userName: user.name,
    userClassLabel: user.classLabel || '',
    assignedClasses: user.assignedClasses,
    customSections: customSections.map((s) => ({
      id: s.id,
      gradeLabel: s.gradeLabel,
      sectionLabel: s.sectionLabel,
      displayName: s.classLabel,
      subjectFocus: s.subjectFocus,
      teacherName: s.createdBy,
    })),
    tenantStudents: students,
    posts,
    tests: testsList,
  });

  const publishedTests = testsList.filter((t) => t.published);
  const pendingTutoring = tutoringList.filter((s) => s.status === 'scheduled');

  return {
    teacherName: user.name,
    assignedClasses: user.assignedClasses && user.assignedClasses.length > 0
      ? user.assignedClasses
      : sections.map((s) => s.displayName),
    stats: {
      sectionsCount: sections.length,
      publishedExamsCount: publishedTests.length,
      earlyWarningCount: deepAnalytics.earlyWarningList.length,
      pendingTutoringCount: pendingTutoring.length,
    },
    upcomingTests: publishedTests.slice(0, 5),
    earlyWarningStudents: deepAnalytics.earlyWarningList.slice(0, 5),
    tutoringSessions: tutoringList.slice(0, 6),
    recentPosts: posts.slice(0, 5),
  };
}

