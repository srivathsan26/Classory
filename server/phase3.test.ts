import assert from 'node:assert/strict';
import test from 'node:test';
import { and, count, eq, like } from 'drizzle-orm';
import { db, pool } from '../src/db/index.ts';
import {
  clayMessages,
  competitiveAdoptedTracks,
  courseProgress,
  courses,
  examAttempts,
  gamificationStats,
  practiceCompletions,
  questions,
  studentTransfers,
  tests,
  users,
} from '../src/db/schema.ts';
import { ensureSeeded } from './migrate_seed.ts';
import { getTenantById, hashPassword } from './db.ts';
import {
  adoptCompetitiveTracksIntoSchool,
  distributeGroupAssetToBranches,
  getCompetitiveOverview,
  getGroupOverview,
  runCodeLoopSubmission,
  signDriveUrl,
  transferStudentWithHistory,
  verifySignedDriveUrl,
} from './db_phase3.ts';
import { canAccessFeature, validateDriveUpload } from '../src/shared/scoring.ts';

const syntheticStudentId = 'u_phase3_transfer_stu';
let createdTransferId: string | null = null;

async function cleanPhase3SyntheticRows() {
  await Promise.all([
    db.delete(clayMessages).where(eq(clayMessages.userId, syntheticStudentId)),
    db.delete(courseProgress).where(eq(courseProgress.userId, syntheticStudentId)),
    db.delete(gamificationStats).where(eq(gamificationStats.userId, syntheticStudentId)),
    db.delete(examAttempts).where(eq(examAttempts.userId, syntheticStudentId)),
    db.delete(practiceCompletions).where(eq(practiceCompletions.userId, syntheticStudentId)),
    db.delete(users).where(eq(users.id, syntheticStudentId)),
    db.delete(courses).where(eq(courses.id, 'course_track_jee_tenant_st_marys')),
    db.delete(questions).where(and(eq(questions.tenantId, 'tenant_st_marys'), like(questions.id, 'qb_imp_%jee%'))),
    db
      .delete(competitiveAdoptedTracks)
      .where(and(eq(competitiveAdoptedTracks.tenantId, 'tenant_st_marys'), eq(competitiveAdoptedTracks.track, 'JEE'))),
    db.delete(tests).where(like(tests.id, 'grp_test_grp_test_asset_1_%')),
    db.delete(questions).where(like(questions.id, 'grp_tq_grp_test_asset_1_%')),
    db.delete(courses).where(like(courses.id, 'grp_course_grp_test_asset_1_%')),
  ]);
  if (createdTransferId) {
    await db.delete(studentTransfers).where(eq(studentTransfers.id, createdTransferId));
    createdTransferId = null;
  }
}

test.before(async () => {
  await ensureSeeded();
  await cleanPhase3SyntheticRows();
  const now = new Date().toISOString();
  await db.insert(users).values({
    id: syntheticStudentId,
    tenantId: 'tenant_st_marys',
    name: 'Test Transfer Student',
    email: 'transfer.test@stmarys.in',
    phone: '',
    passwordHash: hashPassword('Phase3Test#2026'),
    role: 'student',
    classLabel: 'Class 10A',
    streakDays: 12,
    linkedStudentId: null,
    emailVerified: true,
    sessionVersion: 1,
    createdAt: now,
  });
  await db.insert(gamificationStats).values({
    id: 'gam_phase3_stu',
    tenantId: 'tenant_st_marys',
    userId: syntheticStudentId,
    xp: 250,
    gamesWon: 2,
    trophiesJson: '[]',
    updatedAt: now,
  });
  await db.insert(courseProgress).values({
    id: 'cp_phase3_stu',
    tenantId: 'tenant_st_marys',
    userId: syntheticStudentId,
    courseId: 'course_seed_sci',
    completedChaptersJson: '["ch_sci_1"]',
    certificateIssuedAt: null,
    updatedAt: now,
  });
  await db.insert(clayMessages).values([
    {
      id: 'clay_p3_1',
      tenantId: 'tenant_st_marys',
      userId: syntheticStudentId,
      role: 'student',
      text: 'Explain thermal decomposition.',
      sourceLesson: '',
      createdAt: now,
    },
    {
      id: 'clay_p3_2',
      tenantId: 'tenant_st_marys',
      userId: syntheticStudentId,
      role: 'clay',
      text: 'Calcium carbonate decomposes on heating into CaO and CO2.',
      sourceLesson: 'Chemical reactions & equations',
      createdAt: now,
    },
  ]);
});

test.after(async () => {
  try {
    await cleanPhase3SyntheticRows();
  } finally {
    await pool.end();
  }
});

test('3A & 3E: Premium feature gating isolates Basic schools and keeps proctoring OFF by default', async () => {
  const lotus = await getTenantById('tenant_lotus');
  const stMarys = await getTenantById('tenant_st_marys');
  assert.ok(lotus && stMarys);

  assert.equal(canAccessFeature(lotus, 'neet_jee'), false);
  assert.equal(canAccessFeature(stMarys, 'neet_jee'), true);

  // Proctoring must stay OFF by default for minor safety
  assert.equal(stMarys.proctoringEnabled, false);
  assert.equal(lotus.proctoringEnabled, false);
  assert.equal(canAccessFeature(stMarys, 'proctoring'), false);

  const lotusComp = await getCompetitiveOverview(lotus);
  assert.equal(lotusComp.premiumActive, false);
  assert.equal(lotusComp.notes.length, 0);
  assert.equal(lotusComp.questions.length, 0);

  const stMarysComp = await getCompetitiveOverview(stMarys);
  assert.equal(stMarysComp.premiumActive, true);
  assert.ok(stMarysComp.notes.length >= 10);
  assert.ok(stMarysComp.questions.length >= 120);

  const adopted = await adoptCompetitiveTracksIntoSchool('tenant_st_marys', ['JEE'], 'Dr. Meenakshi');
  assert.ok(adopted.adoptedTracks.includes('JEE'));
  assert.ok(adopted.coursesAdded >= 1);
  assert.ok(adopted.questionsAdded >= 10);
});

test('3B: Group library sharing distributes to selected branches without leaking outside the group', async () => {
  const beforeLotusRows = await db
    .select({ c: count() })
    .from(tests)
    .where(eq(tests.tenantId, 'tenant_lotus'));
  const beforeLotusTests = Number(beforeLotusRows[0]?.c ?? 0);

  const distributed = await distributeGroupAssetToBranches({
    assetId: 'grp_test_asset_1',
    groupId: 'grp_st_marys',
    kind: 'test',
    title: 'Trust Common Unit Test · Optics',
    subject: 'Physics',
    classLabel: 'Class 11',
    summary: 'Ray & wave optics group diagnostic.',
    branchIds: ['tenant_stmarys_north', 'tenant_stmarys_town', 'tenant_lotus'],
    actorName: 'S. Natarajan (Trust)',
  });

  assert.equal(distributed, 2);

  const northTestRows = await db
    .select({ title: tests.title })
    .from(tests)
    .where(and(eq(tests.tenantId, 'tenant_stmarys_north'), eq(tests.title, 'Trust Common Unit Test · Optics')));
  assert.ok(northTestRows[0]);

  const afterLotusRows = await db
    .select({ c: count() })
    .from(tests)
    .where(eq(tests.tenantId, 'tenant_lotus'));
  const afterLotusTests = Number(afterLotusRows[0]?.c ?? 0);
  assert.equal(afterLotusTests, beforeLotusTests);
});

test('3B: Student branch transfer preserves full academic history and logs audit record', async () => {
  const [beforeProgRows, beforeClayRows] = await Promise.all([
    db.select({ c: count() }).from(courseProgress).where(eq(courseProgress.userId, syntheticStudentId)),
    db.select({ c: count() }).from(clayMessages).where(eq(clayMessages.userId, syntheticStudentId)),
  ]);
  const beforeProgressCount = Number(beforeProgRows[0]?.c ?? 0);
  const beforeClayCount = Number(beforeClayRows[0]?.c ?? 0);
  assert.ok(beforeProgressCount >= 1);
  assert.ok(beforeClayCount >= 2);

  const tr = await transferStudentWithHistory(
    'grp_st_marys',
    syntheticStudentId,
    'tenant_stmarys_north',
    'S. Natarajan (Trust)'
  );
  createdTransferId = tr.id;
  assert.equal(tr.fromTenantId, 'tenant_st_marys');
  assert.equal(tr.toTenantId, 'tenant_stmarys_north');
  assert.ok(tr.preservedRecordsCount > 0);

  const movedUsers = await db.select({ tenantId: users.tenantId }).from(users).where(eq(users.id, syntheticStudentId));
  assert.equal(movedUsers[0]?.tenantId, 'tenant_stmarys_north');

  const migratedProgRows = await db
    .select({ c: count() })
    .from(courseProgress)
    .where(and(eq(courseProgress.userId, syntheticStudentId), eq(courseProgress.tenantId, 'tenant_stmarys_north')));
  assert.equal(Number(migratedProgRows[0]?.c ?? 0), beforeProgressCount);

  const groupOverview = await getGroupOverview('grp_st_marys');
  assert.ok(groupOverview);
  assert.ok(groupOverview.transfers.some((t) => t.id === tr.id && t.toTenantId === 'tenant_stmarys_north'));
});

test('3C & 3D: Drive signed URLs and CodeLoop honest unconfigured runner state', async () => {
  const signed = signDriveUrl('drv_1', 'tenant_st_marys', 120);
  const parsed = new URL(`http://localhost${signed}`);
  const exp = Number(parsed.searchParams.get('exp'));
  const sig = parsed.searchParams.get('sig') || '';
  assert.equal(verifySignedDriveUrl('drv_1', 'tenant_st_marys', exp, sig), true);
  assert.equal(verifySignedDriveUrl('drv_1', 'tenant_lotus', exp, sig), false);

  assert.equal(validateDriveUpload('syllabus.pdf', 'application/pdf', 1024).valid, true);
  assert.equal(validateDriveUpload('payload.exe', 'application/octet-stream', 1024).valid, false);

  delete process.env.CODELOOP_RUNNER_URL;
  delete process.env.JUDGE0_API_URL;

  const unconfigured = await runCodeLoopSubmission({
    tenantId: 'tenant_st_marys',
    userId: syntheticStudentId,
    problemId: 'code_py_sum',
    language: 'python',
    code: 'print(12)',
    useMockRunner: false,
  });
  assert.equal(unconfigured.mode, 'unconfigured');
  assert.equal(unconfigured.runnerConfigured, false);

  const mocked = await runCodeLoopSubmission({
    tenantId: 'tenant_st_marys',
    userId: syntheticStudentId,
    problemId: 'code_py_sum',
    language: 'python',
    code: 'nums = list(map(int, input().split()))\nprint(sum(x for x in nums if x % 2 == 0))\n',
    useMockRunner: true,
  });
  assert.equal(mocked.mode, 'mock_runner');
  assert.equal(mocked.passedCount, mocked.totalCount);
});
