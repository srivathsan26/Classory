import crypto from 'node:crypto';
import { and, asc, desc, eq, inArray } from 'drizzle-orm';
import { db } from '../src/db/index.ts';
import {
  classroomPosts,
  clayMessages,
  courseProgress,
  courses,
  examAttempts,
  gamificationStats,
  gradingSubmissions,
  learningPaths,
  lessons,
  questions,
  studentAlerts,
  tenants,
  tests,
  users,
} from '../src/db/schema.ts';
import { computeCourseCompletion } from '../src/shared/scoring.ts';
import type {
  ClassroomPost,
  ClayMessage,
  CourseChapter,
  CourseItem,
  DeepAnalyticsData,
  DifficultyLevel,
  ExamAttemptSummary,
  ExamSettings,
  GamificationOverview,
  GeneratedTest,
  GradingReportData,
  LearningPathItem,
  LessonNote,
  ParentOverviewData,
  PlanTier,
  PracticeQuestion,
  PrincipalOverviewData,
  QuestionBankItem,
  QuestionType,
  TenantBranding,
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
    isDemo: Boolean(row.isDemo),
    privacyPolicyText: row.privacyPolicyText ?? '',
    termsOfServiceText: row.termsOfServiceText ?? '',
    policyVersion: row.policyVersion || '2026.1',
  };
}

export function mapUserRow(row: typeof users.$inferSelect): UserProfile {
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

export async function getDemoUsersForTenant(tenantId: string): Promise<UserProfile[]> {
  try {
    const rows = await db
      .select()
      .from(users)
      .where(eq(users.tenantId, tenantId))
      .orderBy(asc(users.createdAt));
    return rows.map(mapUserRow);
  } catch (error) {
    console.error('Database query failed in getDemoUsersForTenant:', error);
    throw new Error('Failed to load demo users.', { cause: error });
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
  const isLotus = tenantId === 'tenant_lotus';
  const multiplier = range === 'month' ? 4 : 1;

  if (isLotus) {
    return {
      range,
      kpis: {
        practisingPercent: range === 'month' ? 82 : 79,
        testsTaken: 64 * multiplier,
        needAttention: 19,
      },
      practiceByClass: [
        { classLabel: '8A', percent: 81, isWeakest: false },
        { classLabel: '9A', percent: 74, isWeakest: false },
        { classLabel: '9B', percent: 54, isWeakest: true },
        { classLabel: '10A', percent: 88, isWeakest: false },
        { classLabel: '10B', percent: 79, isWeakest: false },
      ],
      flaggedToday: [
        { classSubject: '9B · Algebra', flaggedCount: 5 },
        { classSubject: '10B · Science', flaggedCount: 4 },
      ],
      classRows: [
        { classSubject: '10A · Maths', avgPercent: 78, statusLabel: 'On track', flaggedCount: 0 },
        { classSubject: '9B · Algebra', avgPercent: 54, statusLabel: '5 flagged', flaggedCount: 5 },
        { classSubject: '10B · Science', avgPercent: 64, statusLabel: '4 flagged', flaggedCount: 4 },
      ],
      branches: [{ name: 'Lotus Main Campus', practisingPercent: 79, avgPercent: 72, activeStudents: 640 }],
    };
  }

  return {
    range,
    kpis: {
      practisingPercent: range === 'month' ? 89 : 86,
      testsTaken: 128 * multiplier,
      needAttention: range === 'month' ? 29 : 37,
    },
    practiceByClass: [
      { classLabel: '9A', percent: 78, isWeakest: false },
      { classLabel: '9B', percent: 84, isWeakest: false },
      { classLabel: '10A', percent: 71, isWeakest: false },
      { classLabel: '10B', percent: 58, isWeakest: true },
      { classLabel: '11 · NEET', percent: 88, isWeakest: false },
      { classLabel: '11 · JEE', percent: 82, isWeakest: false },
      { classLabel: '12A', percent: 76, isWeakest: false },
    ],
    flaggedToday: [
      { classSubject: '10B · Maths', flaggedCount: 6 },
      { classSubject: '11 · NEET', flaggedCount: 9 },
      { classSubject: '9A · Science', flaggedCount: 4 },
    ],
    classRows: [
      { classSubject: '10A · Maths', avgPercent: 71, statusLabel: 'On track', flaggedCount: 0 },
      { classSubject: '10B · Maths', avgPercent: 58, statusLabel: '6 flagged', flaggedCount: 6 },
      { classSubject: '11 · NEET Physics', avgPercent: 68, statusLabel: '9 flagged', flaggedCount: 9 },
      { classSubject: '9A · Science', avgPercent: 64, statusLabel: '4 flagged', flaggedCount: 4 },
    ],
    branches: [
      { name: 'Main campus', practisingPercent: 86, avgPercent: 74, activeStudents: 1120 },
      { name: 'Branch 2 · North', practisingPercent: 81, avgPercent: 70, activeStudents: 680 },
      { name: 'Branch 3 · Town', practisingPercent: 77, avgPercent: 66, activeStudents: 540 },
      { name: 'Branch 4 · Girls', practisingPercent: 91, avgPercent: 79, activeStudents: 790 },
    ],
  };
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
      recentNote: 'Completed Chemical Reactions daily practice and revised decomposition equations with Clay AI.',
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
      role: row.role as 'student' | 'clay',
      text: row.text,
      sourceLesson: row.sourceLesson ?? undefined,
      createdAt: row.createdAt,
    }));
  } catch (error) {
    console.error('Database query failed in getClayMessages:', error);
    throw new Error('Failed to load Clay AI messages.', { cause: error });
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

    return rows.map((row) => ({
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
      sectionScores: JSON.parse(row.sectionScoresJson || '[]') as Array<{
        sectionTitle: string;
        earned: number;
        total: number;
      }>,
      submittedAt: row.submittedAt,
    }));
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
      };
    });
  } catch (error) {
    console.error('Database query failed in getLearningPathsForTenantUser:', error);
    throw new Error('Failed to load learning paths.', { cause: error });
  }
}

const TROPHY_CATALOG = [
  { id: 'first_win', title: 'Logic Starter', description: 'Won your first brain game challenge' },
  { id: 'streak_14', title: '14-Day Habit', description: 'Maintained a 14+ day daily practice streak' },
  { id: 'sudoku_pro', title: 'Sudoku Solver', description: 'Completed a 4x4 Science Sudoku cleanly' },
  { id: 'memory_ace', title: 'Element Memory Ace', description: 'Matched all chemistry pairs in Memory Match' },
  { id: 'xp_500', title: '500 XP Scholar', description: 'Reached 500+ total XP on your school leaderboard' },
];

export async function getGamificationOverview(
  tenantId: string,
  user: UserProfile
): Promise<GamificationOverview> {
  try {
    let rows = await db
      .select()
      .from(gamificationStats)
      .where(and(eq(gamificationStats.tenantId, tenantId), eq(gamificationStats.userId, user.id)));

    if (!rows[0]) {
      const now = new Date().toISOString();
      const initialTrophies = user.streakDays >= 14 ? ['streak_14'] : [];
      const initialXp = Math.max(80, user.streakDays * 15);
      await db.insert(gamificationStats).values({
        id: `gam_${crypto.randomUUID().slice(0, 8)}`,
        tenantId,
        userId: user.id,
        xp: initialXp,
        gamesWon: 0,
        trophiesJson: JSON.stringify(initialTrophies),
        updatedAt: now,
      });
      rows = await db
        .select()
        .from(gamificationStats)
        .where(and(eq(gamificationStats.tenantId, tenantId), eq(gamificationStats.userId, user.id)));
    }

    const row = rows[0];
    const xp = row.xp;
    const gamesWon = row.gamesWon;
    const earnedIds = new Set(JSON.parse(row.trophiesJson || '[]') as string[]);
    if (user.streakDays >= 14) earnedIds.add('streak_14');
    if (xp >= 500) earnedIds.add('xp_500');

    const [peerUsers, peerStats] = await Promise.all([
      db.select().from(users).where(and(eq(users.tenantId, tenantId), eq(users.role, 'student'))),
      db.select().from(gamificationStats).where(eq(gamificationStats.tenantId, tenantId)),
    ]);

    const xpByUserId = new Map(peerStats.map((s) => [s.userId, s.xp]));

    const syntheticPeers =
      tenantId === 'tenant_lotus'
        ? [
            { userId: 'peer_ananya', name: 'Ananya P', classLabel: 'Class 10', xp: 310, streakDays: 12 },
            { userId: 'peer_rohan', name: 'Rohan S', classLabel: 'Class 10', xp: 185, streakDays: 7 },
          ]
        : [
            { userId: 'peer_divya', name: 'Divya R', classLabel: 'Class 11', xp: 485, streakDays: 21 },
            { userId: 'peer_karthik', name: 'Karthik M', classLabel: 'Class 11', xp: 390, streakDays: 14 },
            { userId: 'peer_sanjay', name: 'Sanjay K', classLabel: 'Class 9A', xp: 245, streakDays: 5 },
          ];

    const leaderboardMap = new Map<
      string,
      { userId: string; name: string; classLabel: string; xp: number; streakDays: number }
    >();
    for (const pu of peerUsers) {
      leaderboardMap.set(pu.id, {
        userId: pu.id,
        name: pu.name,
        classLabel: pu.classLabel,
        xp: xpByUserId.get(pu.id) ?? pu.streakDays * 15 + 60,
        streakDays: pu.streakDays,
      });
    }
    for (const sp of syntheticPeers) {
      if (!leaderboardMap.has(sp.userId)) leaderboardMap.set(sp.userId, sp);
    }

    const leaderboard = Array.from(leaderboardMap.values()).sort((a, b) => b.xp - a.xp);
    const rankIdx = leaderboard.findIndex((item) => item.userId === user.id);

    return {
      xp,
      streakDays: user.streakDays,
      gamesWon,
      rank: rankIdx >= 0 ? rankIdx + 1 : 1,
      trophies: TROPHY_CATALOG.map((t) => ({
        ...t,
        earned: earnedIds.has(t.id),
      })),
      leaderboard,
    };
  } catch (error) {
    console.error('Database query failed in getGamificationOverview:', error);
    throw new Error('Failed to load gamification overview.', { cause: error });
  }
}

export async function getDeepAnalytics(tenantId: string): Promise<DeepAnalyticsData> {
  try {
    const [recentExamAttempts, alerts] = await Promise.all([
      getExamAttemptsForTenant(tenantId),
      db.select({ studentId: studentAlerts.studentId }).from(studentAlerts).where(eq(studentAlerts.tenantId, tenantId)),
    ]);

    const alertedSet = new Set(alerts.map((a) => a.studentId));
    const isLotus = tenantId === 'tenant_lotus';
    const chapterHeatmap = isLotus
      ? [
          { subject: 'Maths', chapter: 'Trigonometric Identities', classLabel: 'Class 10A', masteryPercent: 84, attempts: 42, flagged: false },
          { subject: 'Maths', chapter: 'Quadratic Equations', classLabel: 'Class 9B', masteryPercent: 52, attempts: 38, flagged: true },
          { subject: 'Science', chapter: 'Electricity & Circuits', classLabel: 'Class 10B', masteryPercent: 64, attempts: 36, flagged: false },
        ]
      : [
          { subject: 'Chemistry', chapter: 'Chemical reactions', classLabel: 'Class 11', masteryPercent: 81, attempts: 64, flagged: false },
          { subject: 'Physics', chapter: 'Motion under Gravity', classLabel: 'Class 11', masteryPercent: 68, attempts: 58, flagged: false },
          { subject: 'Science', chapter: 'Structure of the atom', classLabel: 'Class 9A', masteryPercent: 49, attempts: 52, flagged: true },
          { subject: 'Maths', chapter: 'Quadratic & Coordinate Geometry', classLabel: 'Class 10B', masteryPercent: 56, attempts: 49, flagged: true },
          { subject: 'Science', chapter: 'Light · Reflection & Refraction', classLabel: 'Class 9A', masteryPercent: 78, attempts: 52, flagged: false },
        ];

    const earlyWarningList = isLotus
      ? [
          {
            studentId: 'u_lotus_warn_1',
            studentName: 'Meera N',
            classLabel: 'Class 9B',
            avgPercent: 46,
            weakestChapter: 'Quadratic Equations',
            missedPracticeDays: 5,
            alertSent: alertedSet.has('u_lotus_warn_1'),
          },
          {
            studentId: 'u_lotus_warn_2',
            studentName: 'Vikram D',
            classLabel: 'Class 10B',
            avgPercent: 54,
            weakestChapter: 'Electricity & Circuits',
            missedPracticeDays: 3,
            alertSent: alertedSet.has('u_lotus_warn_2'),
          },
        ]
      : [
          {
            studentId: 'u_student_sanjay',
            studentName: 'Sanjay K',
            classLabel: 'Class 9A',
            avgPercent: 44,
            weakestChapter: 'Structure of the atom',
            missedPracticeDays: 6,
            alertSent: alertedSet.has('u_student_sanjay'),
          },
          {
            studentId: 'u_warn_aravind',
            studentName: 'Aravind T',
            classLabel: 'Class 10B',
            avgPercent: 51,
            weakestChapter: 'Quadratic & Coordinate Geometry',
            missedPracticeDays: 4,
            alertSent: alertedSet.has('u_warn_aravind'),
          },
          {
            studentId: 'u_warn_harini',
            studentName: 'Harini P',
            classLabel: 'Class 11 · NEET',
            avgPercent: 57,
            weakestChapter: 'Motion under Gravity',
            missedPracticeDays: 3,
            alertSent: alertedSet.has('u_warn_harini'),
          },
        ];

    const avgMastery = Math.round(
      chapterHeatmap.reduce((acc, c) => acc + c.masteryPercent, 0) / Math.max(1, chapterHeatmap.length)
    );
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
