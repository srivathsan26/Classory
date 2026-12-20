import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import type { Server } from 'node:http';
import test from 'node:test';
import { eq } from 'drizzle-orm';

process.env.DISABLE_AUTO_LISTEN = '1';
process.env.SUPPRESS_REQUEST_LOGS = '1';
process.env.EXPOSE_AUTH_TOKENS_FOR_TEST = '1';

import { app } from '../server.ts';
import { db, pool } from '../src/db/index.ts';
import {
  examAttempts,
  examDrafts,
  questions,
  tenants,
  tests,
  users,
} from '../src/db/schema.ts';
import { signSessionToken } from './auth.ts';
import { hashPassword, invalidateTenantTestsCache, mapUserRow } from './db.ts';
import { DEFAULT_PRIVACY_POLICY, DEFAULT_TERMS_TEXT } from './migrate_seed.ts';

let server: Server;
let baseUrl = '';
const suffix = crypto.randomUUID().slice(0, 6);
const tenantId = `tenant_examauth_${suffix}`;

async function requestJson(
  path: string,
  options: { method?: string; token?: string; body?: unknown } = {}
) {
  const headers: Record<string, string> = {};
  if (options.token) headers.Authorization = `Bearer ${options.token}`;
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetch(`${baseUrl}${path}`, {
    method: options.method ?? 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  const text = await res.text();
  let json: Record<string, unknown> = {};
  try {
    json = text ? (JSON.parse(text) as Record<string, unknown>) : {};
  } catch {
    json = { raw: text };
  }
  return { status: res.status, json };
}

test.before(async () => {
  await new Promise<void>((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      if (addr && typeof addr === 'object') {
        baseUrl = `http://127.0.0.1:${addr.port}`;
      }
      resolve();
    });
  });
});

test.after(async () => {
  invalidateTenantTestsCache(tenantId);
  await db.delete(examAttempts).where(eq(examAttempts.tenantId, tenantId));
  await db.delete(examDrafts).where(eq(examDrafts.tenantId, tenantId));
  await db.delete(tests).where(eq(tests.tenantId, tenantId));
  await db.delete(questions).where(eq(questions.tenantId, tenantId));
  await db.delete(users).where(eq(users.tenantId, tenantId));
  await db.delete(tenants).where(eq(tenants.id, tenantId));
  if (server) {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
  await pool.end();
});

test('student exam authorization and answer-key protection across all exam endpoints', async () => {
  const now = new Date().toISOString();
  const futureEndAt = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();
  const pastStartAt = new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString();
  const pastEndAt = new Date(Date.now() - 60 * 60 * 1000).toISOString();

  await db.insert(tenants).values({
    id: tenantId,
    name: `ExamAuth School ${suffix}`,
    shortName: 'EA',
    subdomain: `examauth-${suffix}.classory.app`,
    logoUrl: '',
    primaryColor: '#1A6560',
    accentColor: '#2BA89A',
    coralColor: '#F4A582',
    hideClassoryBranding: false,
    aiEnabled: false,
    plan: 'standard',
    allowSelfSignup: false,
    proctoringEnabled: false,
    proctoringRetentionDays: 30,
    codeLoopEnabled: false,
    groupId: '',
    branchName: 'Main',
    isDemo: false,
    privacyPolicyText: DEFAULT_PRIVACY_POLICY,
    termsOfServiceText: DEFAULT_TERMS_TEXT,
    policyVersion: '2026.1',
    createdAt: now,
  });

  const teacherId = `u_teach_ea_${suffix}`;
  const student10AId = `u_stu10a_ea_${suffix}`;
  const pwHash = hashPassword(`Pass#${suffix}`);

  await db.insert(users).values([
    {
      id: teacherId,
      tenantId,
      name: 'Teacher EA',
      email: `teacher.ea.${suffix}@school.edu`,
      passwordHash: pwHash,
      role: 'teacher',
      classLabel: 'Class 10A',
      streakDays: 0,
      createdAt: now,
    },
    {
      id: student10AId,
      tenantId,
      name: 'Student 10A',
      email: `stu10a.ea.${suffix}@school.edu`,
      passwordHash: pwHash,
      role: 'student',
      classLabel: 'Class 10A',
      streakDays: 3,
      createdAt: now,
    },
  ]);

  const insertedUsers = await db.select().from(users).where(eq(users.tenantId, tenantId));
  const teacherRow = insertedUsers.find((u) => u.id === teacherId)!;
  const studentRow = insertedUsers.find((u) => u.id === student10AId)!;

  const teacherToken = signSessionToken(mapUserRow(teacherRow));
  const studentToken = signSessionToken(mapUserRow(studentRow));

  const qId = `q_ea_${suffix}`;
  await db.insert(questions).values({
    id: qId,
    tenantId,
    subject: 'Physics',
    chapter: 'Optics',
    difficulty: 'Medium',
    yearTag: '2026',
    type: 'MCQ',
    prompt: 'What is the SI unit of focal length?',
    optionsJson: JSON.stringify(['metre', 'dioptre', 'watt', 'newton']),
    correctAnswer: 'metre',
    explanation: 'Focal length is a distance, so its SI unit is the metre.',
    createdBy: 'Teacher EA',
    createdAt: now,
  });

  const pub10AOpenId = `test_pub10a_open_${suffix}`;
  const pub10ANoEndId = `test_pub10a_noend_${suffix}`;
  const unpub10AId = `test_unpub10a_${suffix}`;
  const pub10BId = `test_pub10b_${suffix}`;
  const pub11Id = `test_pub11_${suffix}`;

  const makeSettings = (startAt: string, endAt: string) =>
    JSON.stringify({
      durationMinutes: 30,
      startAt,
      endAt,
      shuffleQuestions: false,
      negativeMarkFraction: 0,
      antiCheatEnabled: false,
      tabSwitchLimit: 3,
      instructions: '',
      sections: [
        {
          id: 'sec_1',
          title: 'Section A',
          subject: 'Physics',
          marksPerQuestion: 4,
          questionIds: [qId],
        },
      ],
    });

  await db.insert(tests).values([
    {
      id: pub10AOpenId,
      tenantId,
      title: '10A Published Open',
      classLabel: 'Class 10A',
      subject: 'Physics',
      chapter: 'Optics',
      durationMinutes: 30,
      questionIdsJson: JSON.stringify([qId]),
      published: true,
      settingsJson: makeSettings(pastStartAt, futureEndAt),
      createdAt: now,
    },
    {
      id: pub10ANoEndId,
      tenantId,
      title: '10A Published No End',
      classLabel: 'Class 10A',
      subject: 'Physics',
      chapter: 'Optics',
      durationMinutes: 30,
      questionIdsJson: JSON.stringify([qId]),
      published: true,
      settingsJson: makeSettings('', ''),
      createdAt: now,
    },
    {
      id: unpub10AId,
      tenantId,
      title: '10A Unpublished Secret',
      classLabel: 'Class 10A',
      subject: 'Physics',
      chapter: 'Optics',
      durationMinutes: 30,
      questionIdsJson: JSON.stringify([qId]),
      published: false,
      settingsJson: makeSettings(pastStartAt, futureEndAt),
      createdAt: now,
    },
    {
      id: pub10BId,
      tenantId,
      title: '10B Only Exam',
      classLabel: 'Class 10B',
      subject: 'Physics',
      chapter: 'Optics',
      durationMinutes: 30,
      questionIdsJson: JSON.stringify([qId]),
      published: true,
      settingsJson: makeSettings(pastStartAt, futureEndAt),
      createdAt: now,
    },
    {
      id: pub11Id,
      tenantId,
      title: 'Class 11 Only Exam',
      classLabel: 'Class 11',
      subject: 'Physics',
      chapter: 'Optics',
      durationMinutes: 30,
      questionIdsJson: JSON.stringify([qId]),
      published: true,
      settingsJson: makeSettings(pastStartAt, futureEndAt),
      createdAt: now,
    },
  ]);
  invalidateTenantTestsCache(tenantId);

  // 1. Student GET /api/teacher/tests MUST be forbidden (previously leaked unpublished tests + answer keys)
  const studentTeacherTests = await requestJson('/api/teacher/tests', { token: studentToken });
  assert.equal(studentTeacherTests.status, 403);

  // 2. Teacher GET /api/teacher/tests still sees ALL tests including unpublished and answer keys
  const teacherTestsRes = await requestJson('/api/teacher/tests', { token: teacherToken });
  assert.equal(teacherTestsRes.status, 200);
  const teacherTests = teacherTestsRes.json.tests as Array<{
    id: string;
    questions: Array<{ correctAnswer: string; explanation: string }>;
  }>;
  assert.equal(teacherTests.length, 5);
  assert.equal(teacherTests.find((t) => t.id === unpub10AId)?.questions[0].correctAnswer, 'metre');

  // 3. Student GET /api/exams sees ONLY published exams assigned to Class 10A, with blank answer keys
  const stuExamsRes = await requestJson('/api/exams', { token: studentToken });
  assert.equal(stuExamsRes.status, 200);
  const stuExams = stuExamsRes.json.exams as Array<{
    id: string;
    questions: Array<{ correctAnswer: string; explanation: string }>;
  }>;
  const stuExamIds = stuExams.map((t) => t.id).sort();
  assert.deepEqual(stuExamIds, [pub10ANoEndId, pub10AOpenId].sort());
  for (const ex of stuExams) {
    assert.equal(ex.questions[0].correctAnswer, '');
    assert.equal(ex.questions[0].explanation, '');
  }

  // 4. Direct draft GET/PUT and submit for unpublished & other-class exams return 403 for student
  for (const blockedId of [unpub10AId, pub10BId, pub11Id]) {
    const g = await requestJson(`/api/exams/${blockedId}/draft`, { token: studentToken });
    assert.equal(g.status, 403, `GET draft should reject ${blockedId}`);

    const p = await requestJson(`/api/exams/${blockedId}/draft`, {
      method: 'PUT',
      token: studentToken,
      body: { answers: { [qId]: 'metre' }, tabSwitches: 0 },
    });
    assert.equal(p.status, 403, `PUT draft should reject ${blockedId}`);

    const s = await requestJson(`/api/exams/${blockedId}/submit`, {
      method: 'POST',
      token: studentToken,
      body: { answers: { [qId]: 'metre' }, tabSwitches: 0, idempotencyKey: `blk_${blockedId}` },
    });
    assert.equal(s.status, 403, `POST submit should reject ${blockedId}`);
  }

  // Missing exam ID returns 404
  const missingDraft = await requestJson(`/api/exams/nonexistent_${suffix}/draft`, {
    token: studentToken,
  });
  assert.equal(missingDraft.status, 404);

  // 5. Planners and Notifications do NOT leak unpublished or other-class exam titles to student
  const stuPlanners = await requestJson('/api/planners', { token: studentToken });
  assert.equal(stuPlanners.status, 200);
  const plannerTitles = JSON.stringify(stuPlanners.json);
  assert.ok(!plannerTitles.includes('10A Unpublished Secret'));
  assert.ok(!plannerTitles.includes('10B Only Exam'));
  assert.ok(!plannerTitles.includes('Class 11 Only Exam'));

  const stuNotifs = await requestJson('/api/notifications', { token: studentToken });
  assert.equal(stuNotifs.status, 200);
  const notifText = JSON.stringify(stuNotifs.json);
  assert.ok(!notifText.includes('10A Unpublished Secret'));
  assert.ok(!notifText.includes('10B Only Exam'));
  assert.ok(!notifText.includes('Class 11 Only Exam'));

  // 6. Student CAN save/load draft and submit their own published Class 10A open exam
  const putOk = await requestJson(`/api/exams/${pub10AOpenId}/draft`, {
    method: 'PUT',
    token: studentToken,
    body: { answers: { [qId]: 'metre' }, tabSwitches: 0 },
  });
  assert.equal(putOk.status, 200);

  const getOk = await requestJson(`/api/exams/${pub10AOpenId}/draft`, { token: studentToken });
  assert.equal(getOk.status, 200);
  assert.equal((getOk.json.draft as { testId: string }).testId, pub10AOpenId);

  const idemKey = `idem_${suffix}`;
  const submitOpen = await requestJson(`/api/exams/${pub10AOpenId}/submit`, {
    method: 'POST',
    token: studentToken,
    body: { answers: { [qId]: 'metre' }, tabSwitches: 0, idempotencyKey: idemKey },
  });
  assert.equal(submitOpen.status, 201);
  const openAttempt = submitOpen.json.attempt as {
    score: number;
    maxScore: number;
    percentage: number;
    correctCount: number;
    wrongCount: number;
  };
  assert.equal(openAttempt.score, 4);
  assert.equal(openAttempt.maxScore, 4);
  assert.equal(openAttempt.percentage, 100);
  assert.equal(openAttempt.correctCount, 1);
  assert.equal(openAttempt.wrongCount, 0);

  const openReview = submitOpen.json.review as Array<Record<string, unknown>>;
  assert.deepEqual(Object.keys(openReview[0]).sort(), ['givenAnswer', 'prompt', 'questionId']);
  assert.equal('isCorrect' in openReview[0], false);
  assert.equal('correctAnswer' in openReview[0], false);
  assert.equal('explanation' in openReview[0], false);
  assert.equal(openReview[0].givenAnswer, 'metre');

  // Replay while window is still open MUST still hide correctness and answer keys
  const replayOpen = await requestJson(`/api/exams/${pub10AOpenId}/submit`, {
    method: 'POST',
    token: studentToken,
    body: { answers: { [qId]: 'metre' }, tabSwitches: 0, idempotencyKey: idemKey },
  });
  assert.equal(replayOpen.status, 200);
  assert.equal(replayOpen.json.idempotentReplay, true);
  const replayOpenReview = replayOpen.json.review as Array<Record<string, unknown>>;
  assert.deepEqual(Object.keys(replayOpenReview[0]).sort(), ['givenAnswer', 'prompt', 'questionId']);
  assert.equal('isCorrect' in replayOpenReview[0], false);
  assert.equal('correctAnswer' in replayOpenReview[0], false);
  assert.equal('explanation' in replayOpenReview[0], false);

  // Exam with NO endAt MUST also hide correctness and answer keys (no release policy defined)
  const submitNoEnd = await requestJson(`/api/exams/${pub10ANoEndId}/submit`, {
    method: 'POST',
    token: studentToken,
    body: { answers: { [qId]: 'metre' }, tabSwitches: 0, idempotencyKey: `noend_${suffix}` },
  });
  assert.equal(submitNoEnd.status, 201);
  const noEndReview = submitNoEnd.json.review as Array<Record<string, unknown>>;
  assert.deepEqual(Object.keys(noEndReview[0]).sort(), ['givenAnswer', 'prompt', 'questionId']);
  assert.equal('isCorrect' in noEndReview[0], false);
  assert.equal('correctAnswer' in noEndReview[0], false);
  assert.equal('explanation' in noEndReview[0], false);

  // Once endAt has passed, idempotent replay reveals correctness, answer key & explanation
  await db
    .update(tests)
    .set({ settingsJson: makeSettings(pastStartAt, pastEndAt) })
    .where(eq(tests.id, pub10AOpenId));
  invalidateTenantTestsCache(tenantId);

  const replayReleased = await requestJson(`/api/exams/${pub10AOpenId}/submit`, {
    method: 'POST',
    token: studentToken,
    body: { answers: { [qId]: 'metre' }, tabSwitches: 0, idempotencyKey: idemKey },
  });
  assert.equal(replayReleased.status, 200);
  assert.equal(replayReleased.json.idempotentReplay, true);
  const releasedReview = replayReleased.json.review as Array<{
    isCorrect: boolean;
    correctAnswer: string;
    explanation: string;
  }>;
  assert.equal(releasedReview[0].isCorrect, true);
  assert.equal(releasedReview[0].correctAnswer, 'metre');
  assert.equal(releasedReview[0].explanation, 'Focal length is a distance, so its SI unit is the metre.');

  // 7. Teacher still has full access to unpublished exam draft/submit + correctness & answer keys
  const teacherDraft = await requestJson(`/api/exams/${unpub10AId}/draft`, {
    method: 'PUT',
    token: teacherToken,
    body: { answers: { [qId]: 'metre' }, tabSwitches: 0 },
  });
  assert.equal(teacherDraft.status, 200);

  const teacherSubmit = await requestJson(`/api/exams/${unpub10AId}/submit`, {
    method: 'POST',
    token: teacherToken,
    body: { answers: { [qId]: 'metre' }, tabSwitches: 0, idempotencyKey: `teach_${suffix}` },
  });
  assert.equal(teacherSubmit.status, 201);
  const teacherReview = teacherSubmit.json.review as Array<{
    isCorrect: boolean;
    correctAnswer: string;
    explanation: string;
  }>;
  assert.equal(teacherReview[0].isCorrect, true);
  assert.equal(teacherReview[0].correctAnswer, 'metre');
  assert.equal(teacherReview[0].explanation, 'Focal length is a distance, so its SI unit is the metre.');
});
