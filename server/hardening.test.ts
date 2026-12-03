import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import type { Server } from 'node:http';
import test from 'node:test';
import { eq, inArray, like } from 'drizzle-orm';

process.env.DISABLE_AUTO_LISTEN = '1';
process.env.SUPPRESS_REQUEST_LOGS = '1';
process.env.EXPOSE_AUTH_TOKENS_FOR_TEST = '1';

import { app } from '../server.ts';
import { db, pool } from '../src/db/index.ts';
import {
  auditLogs,
  authTokens,
  consentRecords,
  examAttempts,
  examDrafts,
  gamificationStats,
  proctoringAttempts,
  storageBlobs,
  tenants,
  users,
} from '../src/db/schema.ts';
import { signSessionToken } from './auth.ts';
import { scanDistBundle } from './bundle_scan.ts';
import { hashPassword } from './db.ts';
import { ensureSeeded, resetSeedCheckForTest, seedDemoTenant } from './migrate_seed.ts';

let server: Server;
let baseUrl = '';

const suffix = crypto.randomUUID().slice(0, 6);
const freshTenantId = `tenant_hardening_${suffix}`;

const roleTokens: Record<'student' | 'parent' | 'teacher' | 'principal' | 'correspondent', string> = {
  student: '',
  parent: '',
  teacher: '',
  principal: '',
  correspondent: '',
};

const roleUserIds: string[] = [];

async function requestJson(
  path: string,
  options: { method?: string; token?: string; body?: unknown; headers?: Record<string, string> } = {}
) {
  const headers: Record<string, string> = {
    ...(options.headers ?? {}),
  };
  if (options.token) {
    headers.Authorization = `Bearer ${options.token}`;
  }
  if (options.body !== undefined && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }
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
  return { status: res.status, headers: res.headers, json };
}

test.before(async () => {
  await ensureSeeded();
  await new Promise<void>((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      if (addr && typeof addr !== 'string') {
        baseUrl = `http://127.0.0.1:${addr.port}`;
      }
      resolve();
    });
  });

  // Create synthetic users for all 5 roles in tenant_st_marys (since default demo accounts are removed)
  const now = new Date().toISOString();
  const stuId = `u_ht_stu_${suffix}`;
  const parId = `u_ht_par_${suffix}`;
  const tchId = `u_ht_tch_${suffix}`;
  const priId = `u_ht_pri_${suffix}`;
  const corId = `u_ht_cor_${suffix}`;
  roleUserIds.push(stuId, parId, tchId, priId, corId);

  const defs = [
    { id: stuId, role: 'student' as const, name: 'Hardening Student', email: `stu.${suffix}@stmarys.in`, linkedStudentId: null, classLabel: 'Class 11' },
    { id: parId, role: 'parent' as const, name: 'Hardening Parent', email: `par.${suffix}@stmarys.in`, linkedStudentId: stuId, classLabel: 'Parent · Class 11' },
    { id: tchId, role: 'teacher' as const, name: 'Hardening Teacher', email: `tch.${suffix}@stmarys.in`, linkedStudentId: null, classLabel: 'Science' },
    { id: priId, role: 'principal' as const, name: 'Hardening Principal', email: `pri.${suffix}@stmarys.in`, linkedStudentId: null, classLabel: 'All Classes' },
    { id: corId, role: 'correspondent' as const, name: 'Hardening Correspondent', email: `cor.${suffix}@stmarys.in`, linkedStudentId: null, classLabel: 'Trust Office' },
  ];

  for (const d of defs) {
    await db.insert(users).values({
      id: d.id,
      tenantId: 'tenant_st_marys',
      name: d.name,
      email: d.email,
      phone: '',
      passwordHash: hashPassword('HardeningPass#2026'),
      role: d.role,
      classLabel: d.classLabel,
      streakDays: d.role === 'student' ? 3 : 0,
      linkedStudentId: d.linkedStudentId,
      emailVerified: true,
      sessionVersion: 1,
      createdAt: now,
    });
    if (d.role === 'student') {
      await db.insert(gamificationStats).values({
        id: `gam_ht_${suffix}`,
        tenantId: 'tenant_st_marys',
        userId: d.id,
        xp: 100,
        gamesWon: 0,
        trophiesJson: '[]',
        updatedAt: now,
      });
    }
    roleTokens[d.role] = signSessionToken(
      {
        id: d.id,
        tenantId: 'tenant_st_marys',
        name: d.name,
        email: d.email,
        phone: '',
        role: d.role,
        classLabel: d.classLabel,
        streakDays: d.role === 'student' ? 3 : 0,
        linkedStudentId: d.linkedStudentId ?? undefined,
        emailVerified: true,
      },
      1
    );
  }
});

test.after(async () => {
  try {
    await Promise.all([
      db.delete(examAttempts).where(inArray(examAttempts.userId, roleUserIds)),
      db.delete(examDrafts).where(inArray(examDrafts.userId, roleUserIds)),
      db.delete(proctoringAttempts).where(like(proctoringAttempts.id, `proc_ht_${suffix}%`)),
      db.delete(storageBlobs).where(like(storageBlobs.objectKey, `tenants/tenant_st_marys/proctoring/proc_ht_${suffix}%`)),
      db.delete(consentRecords).where(eq(consentRecords.tenantId, 'tenant_st_marys')),
      db.delete(auditLogs).where(eq(auditLogs.tenantId, 'tenant_st_marys')),
      db.delete(authTokens).where(eq(authTokens.tenantId, 'tenant_st_marys')),
      db.delete(gamificationStats).where(inArray(gamificationStats.userId, roleUserIds)),
      db.delete(users).where(inArray(users.id, roleUserIds)),
      db.delete(users).where(like(users.email, `%${suffix}%`)),
      db.delete(auditLogs).where(eq(auditLogs.tenantId, freshTenantId)),
      db.delete(authTokens).where(eq(authTokens.tenantId, freshTenantId)),
      db.delete(users).where(eq(users.tenantId, freshTenantId)),
      db.delete(tenants).where(eq(tenants.id, freshTenantId)),
      db.delete(users).where(eq(users.tenantId, 'tenant_demo')),
      db.delete(tenants).where(eq(tenants.id, 'tenant_demo')),
      db
        .update(tenants)
        .set({
          shortName: "St. Mary's",
          policyVersion: '2026.1',
          privacyPolicyText:
            'This school workspace processes student academic records, practice completions, exam responses, and optional proctoring focus metadata solely for educational instruction under school administration control. Student data is isolated per school tenant, never sold or shared with third-party advertisers, and parents/administrators may export or erase student records upon request.',
          termsOfServiceText:
            'Access is limited to authorised students, parents, teachers, and school administrators of this institution. Uploaded materials must respect copyright, academic integrity rules apply during scheduled exams, and optional webcam proctoring runs only with explicit consent and without biometric face recognition.',
        })
        .where(eq(tenants.id, 'tenant_st_marys')),
    ]);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await pool.end();
  }
});

test('DEMO_MODE gating: disabled by default (404), enabled only on isolated demo tenant', async () => {
  const prevDemo = process.env.DEMO_MODE;
  delete process.env.DEMO_MODE;

  const offTenants = await requestJson('/api/public/tenants');
  assert.equal(offTenants.status, 200);
  assert.equal(offTenants.json.demoMode, false);
  const listedIds = ((offTenants.json.tenants as Array<{ id: string }>) ?? []).map((t) => t.id);
  assert.equal(listedIds.includes('tenant_demo'), false);

  const offDemoUsers = await requestJson('/api/public/demo-users?tenantId=tenant_st_marys');
  assert.equal(offDemoUsers.status, 404);

  const offSwitch = await requestJson('/api/auth/demo-switch', {
    method: 'POST',
    body: { userId: roleUserIds[0], tenantId: 'tenant_st_marys' },
  });
  assert.equal(offSwitch.status, 404);

  // Real tenants should not contain default demo accounts when DEMO_MODE is off
  const demoSeededUsers = await db
    .select({ id: users.id })
    .from(users)
    .where(inArray(users.email, ['priya@stmarys.in', 'principal@stmarys.in', 'principal@lotuspublic.in']));
  assert.equal(demoSeededUsers.length, 0);

  // When DEMO_MODE=true, demo switch works ONLY on tenant_demo, never on real school tenants
  process.env.DEMO_MODE = 'true';
  try {
    await seedDemoTenant();
    resetSeedCheckForTest();

    const onRealTenant = await requestJson('/api/auth/demo-switch', {
      method: 'POST',
      body: { userId: roleUserIds[0], tenantId: 'tenant_st_marys' },
    });
    assert.equal(onRealTenant.status, 403);

    const onDemoUsers = await requestJson('/api/public/demo-users?tenantId=tenant_demo');
    assert.equal(onDemoUsers.status, 200);
    const demoList = (onDemoUsers.json.users as Array<{ id: string }>) ?? [];
    assert.ok(demoList.length >= 2);

    const onDemoSwitch = await requestJson('/api/auth/demo-switch', {
      method: 'POST',
      body: { userId: demoList[0].id, tenantId: 'tenant_demo' },
    });
    assert.equal(onDemoSwitch.status, 200);
    assert.ok(onDemoSwitch.json.token);
  } finally {
    if (prevDemo === undefined) delete process.env.DEMO_MODE;
    else process.env.DEMO_MODE = prevDemo;
  }
});

test('Auth lifecycle: bootstrap-admin lock, signup verification, password reset, logout-all, expired session, CSV import & parent link', async () => {
  const now = new Date().toISOString();
  await db.insert(tenants).values({
    id: freshTenantId,
    name: 'Fresh Test Academy',
    shortName: 'Fresh Academy',
    subdomain: `fresh-${suffix}.classory.app`,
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
    branchName: 'Main',
    isDemo: false,
    privacyPolicyText: 'Initial policy.',
    termsOfServiceText: 'Initial terms.',
    policyVersion: '2026.1',
    createdAt: now,
  });

  // 1. First bootstrap succeeds (201)
  const boot1 = await requestJson('/api/auth/bootstrap-admin', {
    method: 'POST',
    body: {
      tenantId: freshTenantId,
      name: 'First Principal',
      email: `adm1.${suffix}@fresh.in`,
      password: 'AdminPassword#2026',
      role: 'principal',
    },
  });
  assert.equal(boot1.status, 201);

  // 2. Second bootstrap fails (403) because an admin now exists
  const boot2 = await requestJson('/api/auth/bootstrap-admin', {
    method: 'POST',
    body: {
      tenantId: freshTenantId,
      name: 'Second Principal',
      email: `adm2.${suffix}@fresh.in`,
      password: 'AdminPassword#2026',
      role: 'principal',
    },
  });
  assert.equal(boot2.status, 403);

  // 3. Signup + email verification
  const stuEmail = `signup.stu.${suffix}@fresh.in`;
  const signedUp = await requestJson('/api/auth/signup', {
    method: 'POST',
    body: {
      tenantId: freshTenantId,
      name: 'Signup Student',
      email: stuEmail,
      phone: '',
      password: 'StudentPass#2026',
      role: 'student',
      classLabel: 'Class 11',
    },
  });
  assert.equal(signedUp.status, 201);
  const stuToken = String(signedUp.json.token);
  const verifyToken = String(signedUp.json.verifyTokenPreview);
  assert.ok(verifyToken.length > 10);

  const verified = await requestJson('/api/auth/verify-email', {
    method: 'POST',
    body: { token: verifyToken },
  });
  assert.equal(verified.status, 200);
  assert.equal(verified.json.emailVerified, true);

  // 4. Logout-all bumps sessionVersion and invalidates old Bearer token
  const beforeLogoutAll = await requestJson('/api/auth/me', { token: stuToken });
  assert.equal(beforeLogoutAll.json.authenticated, true);

  const logoutAllRes = await requestJson('/api/auth/logout-all', { method: 'POST', token: stuToken });
  assert.equal(logoutAllRes.status, 200);

  const afterLogoutAll = await requestJson('/api/auth/me', { token: stuToken });
  assert.equal(afterLogoutAll.json.authenticated, false);

  // 5. Forgot password + reset password
  const forgotRes = await requestJson('/api/auth/forgot-password', {
    method: 'POST',
    body: { tenantId: freshTenantId, email: stuEmail },
  });
  assert.equal(forgotRes.status, 200);
  const resetTok = String(forgotRes.json.resetTokenPreview);
  assert.ok(resetTok.length > 10);

  const resetRes = await requestJson('/api/auth/reset-password', {
    method: 'POST',
    body: { token: resetTok, newPassword: 'UpdatedPass#2026' },
  });
  assert.equal(resetRes.status, 200);

  const loginNewRes = await requestJson('/api/auth/login', {
    method: 'POST',
    body: { tenantId: freshTenantId, identifier: stuEmail, password: 'UpdatedPass#2026' },
  });
  assert.equal(loginNewRes.status, 200);

  // 6. Expired session token is rejected (401)
  const expiredPayload = Buffer.from(
    JSON.stringify({
      uid: 'expired_user',
      tid: freshTenantId,
      role: 'student',
      sv: 1,
      exp: Math.floor(Date.now() / 1000) - 60,
    }),
    'utf8'
  ).toString('base64url');
  const expiredToken = `${expiredPayload}.invalid_or_expired_sig`;
  const expiredCheck = await requestJson('/api/exams', { token: expiredToken });
  assert.equal(expiredCheck.status, 401);

  // 7. Teacher bulk CSV import + parent linking
  const csvImport = await requestJson('/api/teacher/students/import', {
    method: 'POST',
    token: roleTokens.teacher,
    body: {
      csv: `name,email,phone,classLabel,parentEmail\nMeera Nair,meera.${suffix}@stmarys.in,+919842100099,Class 10A,parent.meera.${suffix}@stmarys.in`,
    },
  });
  assert.equal(csvImport.status, 201);
  assert.equal(csvImport.json.importedCount, 1);
  assert.equal(csvImport.json.parentsLinkedCount, 1);

  const createdList = csvImport.json.createdStudents as Array<{ id: string }>;
  const linkRes = await requestJson('/api/teacher/parents/link', {
    method: 'POST',
    token: roleTokens.teacher,
    body: {
      studentId: createdList[0].id,
      parentName: 'Suresh Nair',
      parentEmail: `suresh.nair.${suffix}@stmarys.in`,
      parentPhone: '+91 98421 00098',
    },
  });
  assert.equal(linkRes.status, 200);
});

test('Minor privacy: consent records, editable legal terms, student export/deletion, audit log, and scheduled cleanup', async () => {
  // 1. Editable legal policy
  const policyRes = await requestJson('/api/tenant/branding', {
    method: 'PUT',
    token: roleTokens.principal,
    body: {
      privacyPolicyText: `Updated minor privacy policy ${suffix}`,
      termsOfServiceText: `Updated terms ${suffix}`,
      policyVersion: '2026.2',
    },
  });
  assert.equal(policyRes.status, 200);

  const legalPublic = await requestJson('/api/public/legal?tenantId=tenant_st_marys');
  assert.equal(legalPublic.status, 200);
  assert.equal(legalPublic.json.policyVersion, '2026.2');
  assert.match(String(legalPublic.json.privacyPolicyText), new RegExp(suffix));

  // 2. School & parent consent records
  const schoolCon = await requestJson('/api/privacy/consent', {
    method: 'POST',
    token: roleTokens.principal,
    body: { scope: 'school_proctoring', consented: true, policyVersion: '2026.2' },
  });
  assert.equal(schoolCon.status, 201);

  const parentCon = await requestJson('/api/privacy/consent', {
    method: 'POST',
    token: roleTokens.parent,
    body: { scope: 'parent_proctoring', consented: true, policyVersion: '2026.2' },
  });
  assert.equal(parentCon.status, 201);

  // 3. Seed expired proctoring snapshot (DB + Postgres storage_blobs fallback) and test Cloud Scheduler cleanup
  const oldDate = new Date(Date.now() - 45 * 24 * 60 * 60 * 1000).toISOString();
  const procId = `proc_ht_${suffix}_expired`;
  const blobKey = `tenants/tenant_st_marys/proctoring/${procId}/snap1.jpg`;
  await db.insert(storageBlobs).values({
    objectKey: blobKey,
    tenantId: 'tenant_st_marys',
    mimeType: 'image/jpeg',
    dataBase64: Buffer.from('test-jpeg-data').toString('base64'),
    retentionExpiresAt: oldDate,
    createdAt: oldDate,
  });
  await db.insert(proctoringAttempts).values({
    id: procId,
    tenantId: 'tenant_st_marys',
    examId: 'test_seed_1',
    examTitle: 'Seed Exam',
    userId: roleUserIds[0],
    studentName: 'Hardening Student',
    consentGiven: true,
    retentionDays: 30,
    flaggedMomentsCount: 0,
    eventsJson: '[]',
    snapshotsJson: JSON.stringify([{ id: 'snap1', capturedAt: oldDate, objectKey: blobKey, flagged: false, note: 'old' }]),
    reviewedStatus: 'pending',
    submittedAt: oldDate,
  });

  process.env.SCHEDULER_SECRET = `sched_secret_${suffix}`;
  const unauthCleanup = await requestJson('/api/internal/cleanup/proctoring', { method: 'POST' });
  assert.equal(unauthCleanup.status, 401);

  const authCleanup = await requestJson('/api/internal/cleanup/proctoring', {
    method: 'POST',
    headers: { 'X-Scheduler-Secret': process.env.SCHEDULER_SECRET },
  });
  assert.equal(authCleanup.status, 200);
  assert.ok(Number(authCleanup.json.attemptsPurged) >= 1);
  assert.ok(Number(authCleanup.json.blobsDeleted) >= 1);

  const remainingBlob = await db.select().from(storageBlobs).where(eq(storageBlobs.objectKey, blobKey));
  assert.equal(remainingBlob.length, 0);

  // 4. Student data export + deletion + audit log verification
  const exportRes = await requestJson(`/api/privacy/students/${roleUserIds[0]}/export`, {
    token: roleTokens.parent,
  });
  assert.equal(exportRes.status, 200);
  assert.ok(exportRes.json.profile);

  const deleteRes = await requestJson(`/api/privacy/students/${roleUserIds[0]}`, {
    method: 'DELETE',
    token: roleTokens.principal,
  });
  assert.equal(deleteRes.status, 200);
  assert.equal(deleteRes.json.ok, true);

  const deletedUserRows = await db.select().from(users).where(eq(users.id, roleUserIds[0]));
  assert.equal(deletedUserRows.length, 0);

  const auditRes = await requestJson('/api/admin/audit-logs', { token: roleTokens.principal });
  assert.equal(auditRes.status, 200);
  const actions = ((auditRes.json.logs as Array<{ action: string }>) ?? []).map((l) => l.action);
  assert.ok(actions.includes('branding_and_policy_updated'));
  assert.ok(actions.includes('student_data_deleted'));
});

test('Security matrix: helmet, CORS allowlist, Zod validation, RBAC across all roles, and dist secret scan', async () => {
  // 1. Helmet headers + CORS allowlist vs rejection
  const allowedCors = await fetch(`${baseUrl}/api/public/tenants`, {
    headers: { Origin: 'https://classory.app' },
  });
  assert.equal(allowedCors.status, 200);
  assert.equal(allowedCors.headers.get('access-control-allow-origin'), 'https://classory.app');
  assert.equal(allowedCors.headers.get('x-content-type-options'), 'nosniff');
  assert.ok(allowedCors.headers.get('content-security-policy'));

  const blockedCors = await fetch(`${baseUrl}/api/public/tenants`, {
    headers: { Origin: 'https://evil.example.com' },
  });
  assert.equal(blockedCors.status, 403);
  assert.equal(blockedCors.headers.get('access-control-allow-origin'), null);

  // 2. Zod validation rejects malformed input with 400
  const invalidLogin = await requestJson('/api/auth/login', {
    method: 'POST',
    body: { identifier: '', password: '' },
  });
  assert.equal(invalidLogin.status, 400);

  // 3. Full RBAC matrix across anon, student, parent, teacher, principal, correspondent on sensitive routes
  const matrix: Array<{
    path: string;
    method: string;
    body?: unknown;
    expected: Record<'anon' | 'student' | 'parent' | 'teacher' | 'principal' | 'correspondent', number[]>;
  }> = [
    {
      path: '/api/tenant/branding',
      method: 'PUT',
      body: { shortName: 'Test' },
      expected: { anon: [401], student: [403], parent: [403], teacher: [403], principal: [200], correspondent: [200] },
    },
    {
      path: '/api/admin/audit-logs',
      method: 'GET',
      expected: { anon: [401], student: [403], parent: [403], teacher: [403], principal: [200], correspondent: [200] },
    },
    {
      path: '/api/teacher/students/import',
      method: 'POST',
      body: { csv: 'bad@email' },
      expected: { anon: [401], student: [403], parent: [403], teacher: [201], principal: [201], correspondent: [201] },
    },
    {
      path: '/api/group/overview',
      method: 'GET',
      expected: { anon: [401], student: [403], parent: [403], teacher: [403], principal: [200], correspondent: [200] },
    },
    {
      path: '/api/proctoring/attempts',
      method: 'GET',
      expected: { anon: [401], student: [403], parent: [403], teacher: [200], principal: [200], correspondent: [200] },
    },
    {
      path: '/api/privacy/students/nonexistent_student_id',
      method: 'DELETE',
      expected: { anon: [401], student: [403], parent: [403], teacher: [403], principal: [404], correspondent: [404] },
    },
  ];

  // Ensure a live student token (since roleUserIds[0] was deleted in privacy test above)
  const freshStudentToken = signSessionToken(
    {
      id: `u_rbac_stu_${suffix}`,
      tenantId: 'tenant_st_marys',
      name: 'RBAC Student',
      email: `rbac.stu.${suffix}@stmarys.in`,
      phone: '',
      role: 'student',
      classLabel: 'Class 11',
      streakDays: 1,
    },
    1
  );
  // Insert synthetic RBAC student row so DB session check succeeds
  await db.insert(users).values({
    id: `u_rbac_stu_${suffix}`,
    tenantId: 'tenant_st_marys',
    name: 'RBAC Student',
    email: `rbac.stu.${suffix}@stmarys.in`,
    phone: '',
    passwordHash: hashPassword('RbacPass#2026'),
    role: 'student',
    classLabel: 'Class 11',
    streakDays: 1,
    linkedStudentId: null,
    emailVerified: true,
    sessionVersion: 1,
    createdAt: new Date().toISOString(),
  });
  roleUserIds.push(`u_rbac_stu_${suffix}`);

  const actorTokens: Record<'anon' | 'student' | 'parent' | 'teacher' | 'principal' | 'correspondent', string | undefined> = {
    anon: undefined,
    student: freshStudentToken,
    parent: roleTokens.parent,
    teacher: roleTokens.teacher,
    principal: roleTokens.principal,
    correspondent: roleTokens.correspondent,
  };

  for (const check of matrix) {
    for (const actor of ['anon', 'student', 'parent', 'teacher', 'principal', 'correspondent'] as const) {
      const resp = await requestJson(check.path, {
        method: check.method,
        token: actorTokens[actor],
        body: check.body,
      });
      assert.ok(
        check.expected[actor].includes(resp.status),
        `${check.method} ${check.path} for ${actor} returned ${resp.status}, expected ${check.expected[actor].join('/')}`
      );
    }
  }

  // 4. Secret scan on production bundle (passes cleanly when dist exists)
  const scan = await scanDistBundle();
  assert.equal(scan.findings.length, 0, `Bundle scan flagged findings: ${JSON.stringify(scan.findings)}`);
});

test('Reliability: /healthz DB check, exam draft autosave/resume, and idempotent exam submit', async () => {
  const health = await requestJson('/healthz');
  assert.equal(health.status, 200);
  assert.equal(health.json.status, 'ok');
  assert.equal(health.json.db, 'connected');

  const stuToken = roleTokens.teacher;
  const saveDraft = await requestJson('/api/exams/test_unit_3_9a/draft', {
    method: 'PUT',
    token: stuToken,
    body: {
      answers: { qb_cr_1: 'Thermal decomposition reaction' },
      tabSwitches: 1,
    },
  });
  assert.equal(saveDraft.status, 200);

  const resumeDraft = await requestJson('/api/exams/test_unit_3_9a/draft', { token: stuToken });
  assert.equal(resumeDraft.status, 200);
  const draft = resumeDraft.json.draft as { answers: Record<string, string>; tabSwitches: number } | null;
  assert.ok(draft);
  assert.equal(draft.answers.qb_cr_1, 'Thermal decomposition reaction');
  assert.equal(draft.tabSwitches, 1);

  const idemKey = `idem_ht_${suffix}`;
  const firstSubmit = await requestJson('/api/exams/test_unit_3_9a/submit', {
    method: 'POST',
    token: stuToken,
    body: {
      answers: { qb_cr_1: 'Thermal decomposition reaction' },
      tabSwitches: 1,
      idempotencyKey: idemKey,
    },
  });
  assert.equal(firstSubmit.status, 201);
  assert.equal(firstSubmit.json.idempotentReplay, false);

  const dupSubmit = await requestJson('/api/exams/test_unit_3_9a/submit', {
    method: 'POST',
    token: stuToken,
    body: {
      answers: { qb_cr_1: 'Thermal decomposition reaction' },
      tabSwitches: 1,
      idempotencyKey: idemKey,
    },
  });
  assert.equal(dupSubmit.status, 200);
  assert.equal(dupSubmit.json.idempotentReplay, true);
  assert.equal(
    (dupSubmit.json.attempt as { id: string }).id,
    (firstSubmit.json.attempt as { id: string }).id
  );
});
