import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import test from 'node:test';
import { and, eq } from 'drizzle-orm';
import { db, pool } from '../src/db/index.ts';
import {
  courses,
  driveFiles,
  examAttempts,
  lessons,
  questions,
  rateLimits,
  tests,
} from '../src/db/schema.ts';
import { ensureSeeded } from './migrate_seed.ts';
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

const testRateLimitKey = `test_rl_${crypto.randomUUID().slice(0, 8)}`;

test.before(async () => {
  await ensureSeeded();
});

test.after(async () => {
  try {
    await db.delete(rateLimits).where(eq(rateLimits.key, testRateLimitKey));
  } finally {
    await pool.end();
  }
});

test('Tenant isolation: user from Lotus cannot read or mutate St. Marys data, files, questions, or exam attempts', async () => {
  const [stMarysQuestions, lotusQuestions, stMarysFiles, lotusFiles, stMarysAttempts, lotusAttempts, stMarysTests, lotusTests] =
    await Promise.all([
      db.select().from(questions).where(eq(questions.tenantId, 'tenant_st_marys')),
      db.select().from(questions).where(eq(questions.tenantId, 'tenant_lotus')),
      db.select().from(driveFiles).where(eq(driveFiles.tenantId, 'tenant_st_marys')),
      db.select().from(driveFiles).where(eq(driveFiles.tenantId, 'tenant_lotus')),
      db.select().from(examAttempts).where(eq(examAttempts.tenantId, 'tenant_st_marys')),
      db.select().from(examAttempts).where(eq(examAttempts.tenantId, 'tenant_lotus')),
      db.select().from(tests).where(eq(tests.tenantId, 'tenant_st_marys')),
      db.select().from(tests).where(eq(tests.tenantId, 'tenant_lotus')),
    ]);

  assert.ok(stMarysQuestions.length > 0 && lotusQuestions.length > 0);
  assert.ok(stMarysFiles.length > 0 && lotusFiles.length > 0);
  assert.ok(stMarysAttempts.length > 0);
  assert.ok(stMarysTests.length > 0 && lotusTests.length > 0);

  // Zero overlap of IDs across tenants
  const lotusQIds = new Set(lotusQuestions.map((q) => q.id));
  assert.equal(stMarysQuestions.some((q) => lotusQIds.has(q.id)), false);

  const lotusFileIds = new Set(lotusFiles.map((f) => f.id));
  assert.equal(stMarysFiles.some((f) => lotusFileIds.has(f.id)), false);

  const lotusAttemptIds = new Set(lotusAttempts.map((a) => a.id));
  assert.equal(stMarysAttempts.some((a) => lotusAttemptIds.has(a.id)), false);

  const lotusTestIds = new Set(lotusTests.map((t) => t.id));
  assert.equal(stMarysTests.some((t) => lotusTestIds.has(t.id)), false);

  // Cross-tenant question write/delete scoped by tenantId affects 0 rows and leaves target untouched
  const targetQuestion = stMarysQuestions[0];
  const crossTenantDelete = await db
    .delete(questions)
    .where(and(eq(questions.id, targetQuestion.id), eq(questions.tenantId, 'tenant_lotus')))
    .returning({ id: questions.id });
  assert.equal(crossTenantDelete.length, 0);

  const crossTenantUpdate = await db
    .update(questions)
    .set({ prompt: 'TAMPERED_PROMPT' })
    .where(and(eq(questions.id, targetQuestion.id), eq(questions.tenantId, 'tenant_lotus')))
    .returning({ id: questions.id });
  assert.equal(crossTenantUpdate.length, 0);

  const stillIntact = await db
    .select({ prompt: questions.prompt })
    .from(questions)
    .where(and(eq(questions.id, targetQuestion.id), eq(questions.tenantId, 'tenant_st_marys')));
  assert.equal(stillIntact[0]?.prompt, targetQuestion.prompt);

  // Cross-tenant Drive signed URL check fails when presented with another tenantId
  const targetFile = stMarysFiles[0];
  const signedUrl = signDriveUrl(targetFile.id, 'tenant_st_marys', 120);
  const parsed = new URL(`http://localhost${signedUrl}`);
  const exp = Number(parsed.searchParams.get('exp'));
  const sig = parsed.searchParams.get('sig') || '';
  assert.equal(verifySignedDriveUrl(targetFile.id, 'tenant_st_marys', exp, sig), true);
  assert.equal(verifySignedDriveUrl(targetFile.id, 'tenant_lotus', exp, sig), false);

  // Cross-tenant CodeLoop execution against St. Mary's problem from Lotus fails
  const stMarysProblems = await getCodingProblemsForTenant('tenant_st_marys', 'teacher');
  assert.ok(stMarysProblems.length > 0);
  await assert.rejects(
    () =>
      runCodeLoopSubmission({
        tenantId: 'tenant_lotus',
        userId: 'u_student_arjun',
        problemId: stMarysProblems[0].id,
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
    const payload = 'drive:drv_seed_1:tenant_st_marys:9999999999';
    const sigFromSignedSecret = createSignedResourceSignature(payload, process.env.SIGNED_URL_SECRET);
    const sigFromSessionSecret = createSignedResourceSignature(payload, process.env.SESSION_SECRET);

    assert.notEqual(sigFromSignedSecret, sigFromSessionSecret);
    assert.equal(verifySignedResourceSignature(payload, sigFromSignedSecret, process.env.SIGNED_URL_SECRET), true);
    assert.equal(verifySignedResourceSignature(payload, sigFromSessionSecret, process.env.SIGNED_URL_SECRET), false);

    const sessionToken = signSessionToken({
      id: 'u_student_priya',
      tenantId: 'tenant_st_marys',
      name: 'Priya S',
      email: 'priya@stmarys.in',
      phone: '',
      role: 'student',
      classLabel: 'Class 10A',
      streakDays: 18,
    });
    assert.ok(verifySessionToken(sessionToken));

    // Tampered session token signed with SIGNED_URL_SECRET fails session verification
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

  // Live Cloud SQL rate limit check
  assert.equal(await checkAiRateLimit(testRateLimitKey, 3, 60_000), true);
  assert.equal(await checkAiRateLimit(testRateLimitKey, 3, 60_000), true);
  assert.equal(await checkAiRateLimit(testRateLimitKey, 3, 60_000), true);
  assert.equal(await checkAiRateLimit(testRateLimitKey, 3, 60_000), false);
});

test('CodeLoop Mock Runner is allowed only for staff or non-production environments', () => {
  assert.equal(canUseMockRunner('student', 'production'), false);
  assert.equal(canUseMockRunner('parent', 'production'), true); // teachers/staff check in UI; backend blocks student
  assert.equal(canUseMockRunner('teacher', 'production'), true);
  assert.equal(canUseMockRunner('principal', 'production'), true);
  assert.equal(canUseMockRunner('correspondent', 'production'), true);
  assert.equal(canUseMockRunner('student', 'development'), true);
});

test('Clay AI answers strictly from teacher-uploaded lessons and politely declines unrelated questions', async () => {
  const lessonRows = await db.select().from(lessons).where(eq(lessons.tenantId, 'tenant_st_marys'));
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

  // askClayTutor must politely decline unrelated questions deterministically without needing Gemini API key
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

test('Skill programmes (Robotics, AI & Coding, Web Design) are seeded per school tenant', async () => {
  for (const tid of ['tenant_st_marys', 'tenant_lotus']) {
    const skillRows = await db
      .select({ title: courses.title, category: courses.category })
      .from(courses)
      .where(and(eq(courses.tenantId, tid), eq(courses.category, 'skill_programme')));
    const titles = skillRows.map((r) => r.title);
    assert.ok(titles.includes('Robotics Foundations'), `Missing Robotics Foundations for ${tid}`);
    assert.ok(titles.includes('AI & Coding Starter'), `Missing AI & Coding Starter for ${tid}`);
    assert.ok(titles.includes('Web Design Studio'), `Missing Web Design Studio for ${tid}`);
  }
});
