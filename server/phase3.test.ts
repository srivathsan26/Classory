import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import test from 'node:test';
import { and, count, eq, inArray, like } from 'drizzle-orm';
import { db, pool } from '../src/db/index.ts';
import {
  classroomPosts,
  clayMessages,
  codingProblems,
  codingSubmissions,
  courseProgress,
  courses,
  driveFiles,
  driveFolders,
  examAttempts,
  groupLibraryAssets,
  lessons,
  practiceCompletions,
  questions,
  schoolGroups,
  studentTransfers,
  tenants,
  tests,
  users,
} from '../src/db/schema.ts';
import {
  DEFAULT_PRIVACY_POLICY,
  DEFAULT_TERMS_TEXT,
  ensureSeeded,
  seedStarterWorkspaceForSchool,
} from './migrate_seed.ts';
import { getTenantById, hashPassword } from './db.ts';
import {
  distributeGroupAssetToBranches,
  getGroupOverview,
  runCodeLoopSubmission,
  signDriveUrl,
  transferStudentWithHistory,
  verifySignedDriveUrl,
} from './db_phase3.ts';
import { canAccessFeature, validateDriveUpload } from '../src/shared/scoring.ts';

const suffix = crypto.randomUUID().slice(0, 6);
const grpId = `grp_p3_${suffix}`;
const mainTenantId = `tenant_p3_main_${suffix}`;
const branchTenantId = `tenant_p3_branch_${suffix}`;
const outsideTenantId = `tenant_p3_out_${suffix}`;
const syntheticStudentId = `u_p3_stu_${suffix}`;
const allTenantIds = [mainTenantId, branchTenantId, outsideTenantId];
let createdTransferId: string | null = null;

async function cleanPhase3Rows() {
  await Promise.all([
    db.delete(clayMessages).where(inArray(clayMessages.tenantId, allTenantIds)),
    db.delete(courseProgress).where(inArray(courseProgress.tenantId, allTenantIds)),
    db.delete(codingSubmissions).where(inArray(codingSubmissions.tenantId, allTenantIds)),
    db.delete(examAttempts).where(inArray(examAttempts.tenantId, allTenantIds)),
    db.delete(practiceCompletions).where(inArray(practiceCompletions.tenantId, allTenantIds)),
    db.delete(driveFiles).where(inArray(driveFiles.tenantId, allTenantIds)),
    db.delete(driveFolders).where(inArray(driveFolders.tenantId, allTenantIds)),
    db.delete(codingProblems).where(inArray(codingProblems.tenantId, allTenantIds)),
    db.delete(classroomPosts).where(inArray(classroomPosts.tenantId, allTenantIds)),
    db.delete(courses).where(inArray(courses.tenantId, allTenantIds)),
    db.delete(tests).where(inArray(tests.tenantId, allTenantIds)),
    db.delete(questions).where(inArray(questions.tenantId, allTenantIds)),
    db.delete(lessons).where(inArray(lessons.tenantId, allTenantIds)),
    db.delete(groupLibraryAssets).where(eq(groupLibraryAssets.groupId, grpId)),
    db.delete(studentTransfers).where(eq(studentTransfers.groupId, grpId)),
    db.delete(tests).where(like(tests.id, `grp_test_grp_p3_${suffix}%`)),
    db.delete(questions).where(like(questions.id, `grp_tq_grp_p3_${suffix}%`)),
    db.delete(courses).where(like(courses.id, `grp_course_grp_p3_${suffix}%`)),
  ]);
  if (createdTransferId) {
    await db.delete(studentTransfers).where(eq(studentTransfers.id, createdTransferId));
    createdTransferId = null;
  }
  await db.delete(users).where(inArray(users.tenantId, allTenantIds));
  await db.delete(tenants).where(inArray(tenants.id, allTenantIds));
  await db.delete(schoolGroups).where(eq(schoolGroups.id, grpId));
}

test.before(async () => {
  await ensureSeeded();
  await cleanPhase3Rows();
  const now = new Date().toISOString();

  await db.insert(schoolGroups).values({
    id: grpId,
    name: `Crestwood Education Trust ${suffix}`,
    createdAt: now,
  });

  await db.insert(tenants).values([
    {
      id: mainTenantId,
      name: `Crestwood Main Campus ${suffix}`,
      shortName: 'Crestwood Main',
      subdomain: `crestwood-main-${suffix}.classory.app`,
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
      groupId: grpId,
      branchName: 'Main Campus',
      isDemo: false,
      privacyPolicyText: DEFAULT_PRIVACY_POLICY,
      termsOfServiceText: DEFAULT_TERMS_TEXT,
      policyVersion: '2026.1',
      createdAt: now,
    },
    {
      id: branchTenantId,
      name: `Crestwood North Campus ${suffix}`,
      shortName: 'Crestwood North',
      subdomain: `crestwood-north-${suffix}.classory.app`,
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
      groupId: grpId,
      branchName: 'North Campus',
      isDemo: false,
      privacyPolicyText: DEFAULT_PRIVACY_POLICY,
      termsOfServiceText: DEFAULT_TERMS_TEXT,
      policyVersion: '2026.1',
      createdAt: now,
    },
    {
      id: outsideTenantId,
      name: `Standalone Basic School ${suffix}`,
      shortName: 'Standalone Basic',
      subdomain: `standalone-basic-${suffix}.classory.app`,
      logoUrl: '',
      primaryColor: '#1E40AF',
      accentColor: '#3B82F6',
      coralColor: '#F4A582',
      hideClassoryBranding: false,
      aiEnabled: false,
      plan: 'school_basic',
      allowSelfSignup: true,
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
    },
  ]);

  await seedStarterWorkspaceForSchool({
    tenantId: mainTenantId,
    schoolName: `Crestwood Main Campus ${suffix}`,
    adminName: 'Dr. Meenakshi',
  });
  await seedStarterWorkspaceForSchool({
    tenantId: outsideTenantId,
    schoolName: `Standalone Basic School ${suffix}`,
    adminName: 'Ms. Rekha',
  });

  const mainCourseSuffix = mainTenantId.replace(/[^a-z0-9]/gi, '').slice(-8);
  await db.insert(users).values({
    id: syntheticStudentId,
    tenantId: mainTenantId,
    name: 'Test Transfer Student',
    email: `transfer.${suffix}@crestwood.edu`,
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
  await db.insert(courseProgress).values({
    id: `cp_p3_${suffix}`,
    tenantId: mainTenantId,
    userId: syntheticStudentId,
    courseId: `crs_rob_${mainCourseSuffix}`,
    completedChaptersJson: JSON.stringify([`ch_rob_1_${mainCourseSuffix}`]),
    certificateIssuedAt: null,
    updatedAt: now,
  });
  await db.insert(clayMessages).values([
    {
      id: `clay_p3_1_${suffix}`,
      tenantId: mainTenantId,
      userId: syntheticStudentId,
      role: 'student',
      text: 'Explain thermal decomposition.',
      sourceLesson: '',
      createdAt: now,
    },
    {
      id: `clay_p3_2_${suffix}`,
      tenantId: mainTenantId,
      userId: syntheticStudentId,
      role: 'clay',
      text: 'Calcium carbonate decomposes on heating into CaO and CO2.',
      sourceLesson: 'NCERT Types of Chemical Reactions',
      createdAt: now,
    },
  ]);
});

test.after(async () => {
  try {
    await cleanPhase3Rows();
  } finally {
    await pool.end();
  }
});

test('3A & 3E: Plan feature gating isolates Basic schools and keeps proctoring OFF by default', async () => {
  const outsideBasic = await getTenantById(outsideTenantId);
  const mainPremium = await getTenantById(mainTenantId);
  assert.ok(outsideBasic && mainPremium);

  assert.equal(canAccessFeature(outsideBasic, 'ai'), false);
  assert.equal(canAccessFeature(outsideBasic, 'codeloop'), false);
  assert.equal(canAccessFeature(mainPremium, 'ai'), true);
  assert.equal(canAccessFeature(mainPremium, 'codeloop'), true);

  // Proctoring must stay OFF by default for minor safety
  assert.equal(mainPremium.proctoringEnabled, false);
  assert.equal(outsideBasic.proctoringEnabled, false);
  assert.equal(canAccessFeature(mainPremium, 'proctoring'), false);
});

test('3B: Group library sharing distributes to selected branches without leaking outside the group', async () => {
  const beforeOutsideRows = await db
    .select({ c: count() })
    .from(tests)
    .where(eq(tests.tenantId, outsideTenantId));
  const beforeOutsideTests = Number(beforeOutsideRows[0]?.c ?? 0);

  const distributed = await distributeGroupAssetToBranches({
    assetId: `grp_p3_${suffix}_asset_1`,
    groupId: grpId,
    kind: 'test',
    title: 'Trust Common Unit Test · Optics',
    subject: 'Physics',
    classLabel: 'Class 11',
    summary: 'Ray & wave optics group diagnostic.',
    branchIds: [branchTenantId, outsideTenantId],
    actorName: 'S. Natarajan (Trust)',
  });

  assert.equal(distributed, 1);

  const branchTestRows = await db
    .select({ title: tests.title })
    .from(tests)
    .where(and(eq(tests.tenantId, branchTenantId), eq(tests.title, 'Trust Common Unit Test · Optics')));
  assert.ok(branchTestRows[0]);

  const afterOutsideRows = await db
    .select({ c: count() })
    .from(tests)
    .where(eq(tests.tenantId, outsideTenantId));
  const afterOutsideTests = Number(afterOutsideRows[0]?.c ?? 0);
  assert.equal(afterOutsideTests, beforeOutsideTests);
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
    grpId,
    syntheticStudentId,
    branchTenantId,
    'S. Natarajan (Trust)'
  );
  createdTransferId = tr.id;
  assert.equal(tr.fromTenantId, mainTenantId);
  assert.equal(tr.toTenantId, branchTenantId);
  assert.ok(tr.preservedRecordsCount > 0);

  const movedUsers = await db.select({ tenantId: users.tenantId }).from(users).where(eq(users.id, syntheticStudentId));
  assert.equal(movedUsers[0]?.tenantId, branchTenantId);

  const migratedProgRows = await db
    .select({ c: count() })
    .from(courseProgress)
    .where(and(eq(courseProgress.userId, syntheticStudentId), eq(courseProgress.tenantId, branchTenantId)));
  assert.equal(Number(migratedProgRows[0]?.c ?? 0), beforeProgressCount);

  const groupOverview = await getGroupOverview(grpId);
  assert.ok(groupOverview);
  assert.ok(groupOverview.transfers.some((t) => t.id === tr.id && t.toTenantId === branchTenantId));
});

test('3C & 3D: Drive signed URLs and CodeLoop honest unconfigured runner state', async () => {
  const signed = signDriveUrl('drv_1', mainTenantId, 120);
  const parsed = new URL(`http://localhost${signed}`);
  const exp = Number(parsed.searchParams.get('exp'));
  const sig = parsed.searchParams.get('sig') || '';
  assert.equal(verifySignedDriveUrl('drv_1', mainTenantId, exp, sig), true);
  assert.equal(verifySignedDriveUrl('drv_1', outsideTenantId, exp, sig), false);

  assert.equal(validateDriveUpload('syllabus.pdf', 'application/pdf', 1024).valid, true);
  assert.equal(validateDriveUpload('payload.exe', 'application/octet-stream', 1024).valid, false);

  delete process.env.CODELOOP_RUNNER_URL;
  delete process.env.JUDGE0_API_URL;

  const mainCodeSuffix = mainTenantId.replace(/[^a-z0-9]/gi, '').slice(-8);
  const problemId = `code_py_sum_${mainCodeSuffix}`;

  const unconfigured = await runCodeLoopSubmission({
    tenantId: mainTenantId,
    userId: syntheticStudentId,
    problemId,
    language: 'python',
    code: 'print(12)',
    useMockRunner: false,
  });
  assert.equal(unconfigured.mode, 'unconfigured');
  assert.equal(unconfigured.runnerConfigured, false);

  const mocked = await runCodeLoopSubmission({
    tenantId: mainTenantId,
    userId: syntheticStudentId,
    problemId,
    language: 'python',
    code: 'nums = list(map(int, input().split()))\nprint(sum(x for x in nums if x % 2 == 0))\n',
    useMockRunner: true,
  });
  assert.equal(mocked.mode, 'mock_runner');
  assert.equal(mocked.passedCount, mocked.totalCount);
});
