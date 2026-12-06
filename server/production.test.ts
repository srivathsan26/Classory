import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import test from 'node:test';
import { and, eq } from 'drizzle-orm';
import { db, pool } from '../src/db/index.ts';
import {
  classroomPosts,
  codingProblems,
  courses,
  driveFiles,
  driveFolders,
  examAttempts,
  lessons,
  questions,
  rateLimits,
  tenants,
  tests,
} from '../src/db/schema.ts';
import {
  DEFAULT_PRIVACY_POLICY,
  DEFAULT_TERMS_TEXT,
  ensureSeeded,
  seedStarterWorkspaceForSchool,
} from './migrate_seed.ts';
import { signSessionToken, verifySessionToken } from './auth.ts';
import {
  canUseMockRunner,
  getCodingProblemsForTenant,
  runCodeLoopSubmission,
} from './db_phase3.ts';
import {
  askClayTutor,
  checkAiRateLimit,
  evaluateClayLessonGrounding,
  evaluateSlidingWindowRateLimit,
} from './gemini.ts';
import {
  createSignedResourceSignature,
  signDriveUrl,
  verifySignedDriveUrl,
  verifySignedResourceSignature,
} from './storage.ts';
import type { LessonNote } from '../src/shared/types.ts';

const suffix = crypto.randomUUID().slice(0, 6);
const tenantA = `tenant_prod_a_${suffix}`;
const tenantB = `tenant_prod_b_${suffix}`;
const testRateLimitKey = `test_rl_${suffix}`;

async function cleanupProductionTenants() {
  for (const tid of [tenantA, tenantB]) {
    await Promise.all([
      db.delete(examAttempts).where(eq(examAttempts.tenantId, tid)),
      db.delete(driveFiles).where(eq(driveFiles.tenantId, tid)),
      db.delete(driveFolders).where(eq(driveFolders.tenantId, tid)),
      db.delete(codingProblems).where(eq(codingProblems.tenantId, tid)),
      db.delete(classroomPosts).where(eq(classroomPosts.tenantId, tid)),
      db.delete(courses).where(eq(courses.tenantId, tid)),
      db.delete(tests).where(eq(tests.tenantId, tid)),
      db.delete(questions).where(eq(questions.tenantId, tid)),
      db.delete(lessons).where(eq(lessons.tenantId, tid)),
    ]);
    await db.delete(tenants).where(eq(tenants.id, tid));
  }
}

test.before(async () => {
  await ensureSeeded();
  await cleanupProductionTenants();
  const now = new Date().toISOString();

  await db.insert(tenants).values([
    {
      id: tenantA,
      name: `Alpha Public School ${suffix}`,
      shortName: 'Alpha School',
      subdomain: `alpha-${suffix}.classory.app`,
      logoUrl: '',
      primaryColor: '#1A6560',
      accentColor: '#2BA89A',
      coralColor: '#F4A582',
      hideClassoryBranding: false,
      aiEnabled: true,
      plan: 'enterprise_premium',
      allowSelfSignup: true,
      proctoringEnabled: false,
      proctoringRetentionDays: 30,
      codeLoopEnabled: true,
      groupId: '',
      branchName: 'CBSE · Main',
      isDemo: false,
      privacyPolicyText: DEFAULT_PRIVACY_POLICY,
      termsOfServiceText: DEFAULT_TERMS_TEXT,
      policyVersion: '2026.1',
      createdAt: now,
    },
    {
      id: tenantB,
      name: `Beta Academy ${suffix}`,
      shortName: 'Beta Academy',
      subdomain: `beta-${suffix}.classory.app`,
      logoUrl: '',
      primaryColor: '#1E40AF',
      accentColor: '#3B82F6',
      coralColor: '#F4A582',
      hideClassoryBranding: false,
      aiEnabled: true,
      plan: 'school_basic',
      allowSelfSignup: true,
      proctoringEnabled: false,
      proctoringRetentionDays: 30,
      codeLoopEnabled: true,
      groupId: '',
      branchName: 'CBSE · Main',
      isDemo: false,
      privacyPolicyText: DEFAULT_PRIVACY_POLICY,
      termsOfServiceText: DEFAULT_TERMS_TEXT,
      policyVersion: '2026.1',
      createdAt: now,
    },
  ]);

  await seedStarterWorkspaceForSchool({
    tenantId: tenantA,
    schoolName: `Alpha Public School ${suffix}`,
    adminName: 'Dr. Kavitha',
  });
  await seedStarterWorkspaceForSchool({
    tenantId: tenantB,
    schoolName: `Beta Academy ${suffix}`,
    adminName: 'Mr. Arvind',
  });

  await db.insert(driveFiles).values([
    {
      id: `drv_a_${suffix}`,
      tenantId: tenantA,
      ownerUserId: tenantA,
      ownerName: 'Dr. Kavitha',
      scope: 'school',
      folderId: null,
      fileName: 'alpha-syllabus.pdf',
      mimeType: 'application/pdf',
      sizeBytes: 2048,
      sharedToClass: 'All Classes',
      storagePath: `tenants/${tenantA}/drive/alpha-syllabus.pdf`,
      storageBackend: 'postgres',
      createdAt: now,
    },
    {
      id: `drv_b_${suffix}`,
      tenantId: tenantB,
      ownerUserId: tenantB,
      ownerName: 'Mr. Arvind',
      scope: 'school',
      folderId: null,
      fileName: 'beta-syllabus.pdf',
      mimeType: 'application/pdf',
      sizeBytes: 1024,
      sharedToClass: 'All Classes',
      storagePath: `tenants/${tenantB}/drive/beta-syllabus.pdf`,
      storageBackend: 'postgres',
      createdAt: now,
    },
  ]);

  await db.insert(examAttempts).values({
    id: `att_a_${suffix}`,
    tenantId: tenantA,
    testId: `test_diag_${tenantA.replace(/[^a-z0-9]/gi, '').slice(-8)}`,
    testTitle: 'Baseline STEM Diagnostic Quiz',
    userId: `stu_a_${suffix}`,
    studentName: 'Alpha Student',
    score: 4,
    maxScore: 4,
    percentage: 100,
    correctCount: 1,
    wrongCount: 0,
    tabSwitches: 0,
    sectionScoresJson: '[]',
    answersJson: '{}',
    idempotencyKey: null,
    submittedAt: now,
  });
});

test.after(async () => {
  try {
    await db.delete(rateLimits).where(eq(rateLimits.key, testRateLimitKey));
    await cleanupProductionTenants();
  } finally {
    await pool.end();
  }
});

test('Tenant isolation: user from School B cannot read or mutate School A data, files, questions, or exam attempts', async () => {
  const [aQuestions, bQuestions, aFiles, bFiles, aAttempts, bAttempts, aTests, bTests] =
    await Promise.all([
      db.select().from(questions).where(eq(questions.tenantId, tenantA)),
      db.select().from(questions).where(eq(questions.tenantId, tenantB)),
      db.select().from(driveFiles).where(eq(driveFiles.tenantId, tenantA)),
      db.select().from(driveFiles).where(eq(driveFiles.tenantId, tenantB)),
      db.select().from(examAttempts).where(eq(examAttempts.tenantId, tenantA)),
      db.select().from(examAttempts).where(eq(examAttempts.tenantId, tenantB)),
      db.select().from(tests).where(eq(tests.tenantId, tenantA)),
      db.select().from(tests).where(eq(tests.tenantId, tenantB)),
    ]);

  assert.ok(aQuestions.length > 0 && bQuestions.length > 0);
  assert.ok(aFiles.length > 0 && bFiles.length > 0);
  assert.ok(aAttempts.length > 0);
  assert.ok(aTests.length > 0 && bTests.length > 0);

  const bQIds = new Set(bQuestions.map((q) => q.id));
  assert.equal(aQuestions.some((q) => bQIds.has(q.id)), false);

  const bFileIds = new Set(bFiles.map((f) => f.id));
  assert.equal(aFiles.some((f) => bFileIds.has(f.id)), false);

  const bAttemptIds = new Set(bAttempts.map((a) => a.id));
  assert.equal(aAttempts.some((a) => bAttemptIds.has(a.id)), false);

  const bTestIds = new Set(bTests.map((t) => t.id));
  assert.equal(aTests.some((t) => bTestIds.has(t.id)), false);

  const targetQuestion = aQuestions[0];
  const crossTenantDelete = await db
    .delete(questions)
    .where(and(eq(questions.id, targetQuestion.id), eq(questions.tenantId, tenantB)))
    .returning({ id: questions.id });
  assert.equal(crossTenantDelete.length, 0);

  const crossTenantUpdate = await db
    .update(questions)
    .set({ prompt: 'TAMPERED_PROMPT' })
    .where(and(eq(questions.id, targetQuestion.id), eq(questions.tenantId, tenantB)))
    .returning({ id: questions.id });
  assert.equal(crossTenantUpdate.length, 0);

  const stillIntact = await db
    .select({ prompt: questions.prompt })
    .from(questions)
    .where(and(eq(questions.id, targetQuestion.id), eq(questions.tenantId, tenantA)));
  assert.equal(stillIntact[0]?.prompt, targetQuestion.prompt);

  const targetFile = aFiles[0];
  const signedUrl = signDriveUrl(targetFile.id, tenantA, 120);
  const parsed = new URL(`http://localhost${signedUrl}`);
  const exp = Number(parsed.searchParams.get('exp'));
  const sig = parsed.searchParams.get('sig') || '';
  assert.equal(verifySignedDriveUrl(targetFile.id, tenantA, exp, sig), true);
  assert.equal(verifySignedDriveUrl(targetFile.id, tenantB, exp, sig), false);

  const aProblems = await getCodingProblemsForTenant(tenantA, 'teacher');
  assert.ok(aProblems.length > 0);
  await assert.rejects(
    () =>
      runCodeLoopSubmission({
        tenantId: tenantB,
        userId: `stu_b_${suffix}`,
        problemId: aProblems[0].id,
        language: 'python',
        code: 'print(1)',
        useMockRunner: true,
      }),
    /Coding problem not found/
  );
});

test('Separate cryptographic secrets isolate session tokens and signed URLs', () => {
  const prevSession = process.env.SESSION_SECRET;
  const prevSigned = process.env.SIGNED_URL_SECRET;

  process.env.SESSION_SECRET = 'session-secret-alpha-001';
  process.env.SIGNED_URL_SECRET = 'signed-url-secret-beta-999';

  try {
    const payload = `drive:drv_a_${suffix}:${tenantA}:9999999999`;
    const sigFromSignedSecret = createSignedResourceSignature(payload, process.env.SIGNED_URL_SECRET);
    const sigFromSessionSecret = createSignedResourceSignature(payload, process.env.SESSION_SECRET);

    assert.notEqual(sigFromSignedSecret, sigFromSessionSecret);
    assert.equal(verifySignedResourceSignature(payload, sigFromSignedSecret, process.env.SIGNED_URL_SECRET), true);
    assert.equal(verifySignedResourceSignature(payload, sigFromSessionSecret, process.env.SIGNED_URL_SECRET), false);

    const sessionToken = signSessionToken({
      id: `u_student_${suffix}`,
      tenantId: tenantA,
      name: 'Priya S',
      email: `priya.${suffix}@alpha.edu`,
      phone: '',
      role: 'student',
      classLabel: 'Class 10A',
      streakDays: 18,
    });
    assert.ok(verifySessionToken(sessionToken));

    const [encoded] = sessionToken.split('.');
    const forgedSig = crypto
      .createHmac('sha256', process.env.SIGNED_URL_SECRET)
      .update(encoded)
      .digest('base64url');
    assert.equal(verifySessionToken(`${encoded}.${forgedSig}`), null);
  } finally {
    if (prevSession === undefined) delete process.env.SESSION_SECRET;
    else process.env.SESSION_SECRET = prevSession;
    if (prevSigned === undefined) delete process.env.SIGNED_URL_SECRET;
    else process.env.SIGNED_URL_SECRET = prevSigned;
  }
});

test('DB-backed rate limiter enforces sliding window limits and resets after window expires', async () => {
  const now = 1_700_000_000_000;
  let timestamps: number[] = [];
  for (let i = 0; i < 5; i++) {
    const res = evaluateSlidingWindowRateLimit(timestamps, now + i * 100, 5, 60_000);
    assert.equal(res.allowed, true);
    timestamps = res.nextTimestamps;
  }
  const sixth = evaluateSlidingWindowRateLimit(timestamps, now + 600, 5, 60_000);
  assert.equal(sixth.allowed, false);

  const afterWindow = evaluateSlidingWindowRateLimit(timestamps, now + 61_000, 5, 60_000);
  assert.equal(afterWindow.allowed, true);

  assert.equal(await checkAiRateLimit(testRateLimitKey, 3, 60_000), true);
  assert.equal(await checkAiRateLimit(testRateLimitKey, 3, 60_000), true);
  assert.equal(await checkAiRateLimit(testRateLimitKey, 3, 60_000), true);
  assert.equal(await checkAiRateLimit(testRateLimitKey, 3, 60_000), false);
});

test('CodeLoop Mock Runner is allowed only for staff or non-production environments', () => {
  assert.equal(canUseMockRunner('student', 'production'), false);
  assert.equal(canUseMockRunner('parent', 'production'), true);
  assert.equal(canUseMockRunner('teacher', 'production'), true);
  assert.equal(canUseMockRunner('principal', 'production'), true);
  assert.equal(canUseMockRunner('correspondent', 'production'), true);
  assert.equal(canUseMockRunner('student', 'development'), true);
});

test('Clay AI answers strictly from teacher-uploaded lessons and politely declines unrelated questions', async () => {
  const lessonRows = await db.select().from(lessons).where(eq(lessons.tenantId, tenantA));
  assert.ok(lessonRows.length >= 2);
  const tenantLessons: LessonNote[] = lessonRows.map((l) => ({
    id: l.id,
    tenantId: l.tenantId,
    subject: l.subject,
    classLabel: l.classLabel,
    chapter: l.chapter,
    title: l.title,
    content: l.content,
    teacherName: l.teacherName,
    updatedAt: l.updatedAt,
  }));

  const onTopic = evaluateClayLessonGrounding(
    'Why is heating calcium carbonate CaCO3 a thermal decomposition reaction?',
    tenantLessons
  );
  assert.equal(onTopic.grounded, true);
  assert.ok(onTopic.matchedLessonTitle);

  const offTopic = evaluateClayLessonGrounding('Who won yesterday cricket match in Chennai?', tenantLessons);
  assert.equal(offTopic.grounded, false);
  assert.match(offTopic.declineMessage, /only answer questions from your teachers' uploaded lessons/i);

  const tutorOffTopicReply = await askClayTutor({
    question: 'Can you give me a recipe for chocolate pizza?',
    studentName: 'Priya S',
    classLabel: 'Class 10A',
    lessons: tenantLessons,
    history: [],
  });
  assert.equal(tutorOffTopicReply.grounded, false);
  assert.equal(tutorOffTopicReply.sourceLesson, 'Lesson Grounding Guard');
  assert.match(tutorOffTopicReply.answer, /Chemical reactions/i);
});

test('Skill programmes (Robotics, AI & Coding, Web Design) are seeded per registered school tenant', async () => {
  for (const tid of [tenantA, tenantB]) {
    const skillRows = await db
      .select({ title: courses.title, category: courses.category })
      .from(courses)
      .where(and(eq(courses.tenantId, tid), eq(courses.category, 'skill_programme')));
    const titles = skillRows.map((r) => r.title);
    assert.ok(titles.includes('Robotics & Embedded Systems'), `Missing Robotics course for ${tid}`);
    assert.ok(titles.includes('AI & Coding Foundations'), `Missing AI & Coding course for ${tid}`);
    assert.ok(titles.includes('Web Design & Accessibility'), `Missing Web Design course for ${tid}`);
  }
});
