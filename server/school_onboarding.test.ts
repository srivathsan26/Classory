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
  auditLogs,
  authTokens,
  classroomPosts,
  codingProblems,
  courses,
  driveFolders,
  lessons,
  questions,
  tenants,
  tests,
  users,
} from '../src/db/schema.ts';
import { ensureSeeded } from './migrate_seed.ts';

let server: Server;
let baseUrl = '';
const suffix = crypto.randomUUID().slice(0, 6);
const createdTenantIds: string[] = [];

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
});

test.after(async () => {
  try {
    for (const tid of createdTenantIds) {
      await Promise.all([
        db.delete(auditLogs).where(eq(auditLogs.tenantId, tid)),
        db.delete(authTokens).where(eq(authTokens.tenantId, tid)),
        db.delete(classroomPosts).where(eq(classroomPosts.tenantId, tid)),
        db.delete(codingProblems).where(eq(codingProblems.tenantId, tid)),
        db.delete(driveFolders).where(eq(driveFolders.tenantId, tid)),
        db.delete(tests).where(eq(tests.tenantId, tid)),
        db.delete(lessons).where(eq(lessons.tenantId, tid)),
        db.delete(questions).where(eq(questions.tenantId, tid)),
        db.delete(courses).where(eq(courses.tenantId, tid)),
      ]);
      await db.delete(users).where(eq(users.tenantId, tid));
      await db.delete(tenants).where(eq(tenants.id, tid));
    }
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await pool.end();
  }
});

test('Independent school registration, single-school context resolution, and directory staff/student/parent RBAC', async () => {
  const schoolSlug = `vidya-onboard-${suffix}`;
  const adminEmail = `principal.${suffix}@vidya.edu`;

  // 1. Unknown host does NOT expose a list of other schools
  const unknownCtx = await requestJson('/api/public/school-context?host=preview.example.com');
  assert.equal(unknownCtx.status, 200);
  assert.equal(unknownCtx.json.resolved, false);
  assert.equal(unknownCtx.json.school, null);

  // 2. Register an independent school + principal account
  const regRes = await requestJson('/api/schools/register', {
    method: 'POST',
    body: {
      schoolName: `Vidya Mandir Academy ${suffix}`,
      shortName: 'Vidya Mandir',
      subdomain: schoolSlug,
      board: 'CBSE',
      cityAddress: 'Coimbatore, Tamil Nadu',
      officialEmail: `office.${suffix}@vidya.edu`,
      officialPhone: '+91 422 254 0011',
      plan: 'enterprise_premium',
      primaryColor: '#1A6560',
      aiEnabled: true,
      allowSelfSignup: true,
      codeLoopEnabled: true,
      adminName: 'Dr. Kavitha Raman',
      adminRole: 'principal',
      adminEmail,
      adminPhone: '+91 98421 11223',
      adminPassword: 'SchoolAdmin#2026',
    },
  });
  assert.equal(regRes.status, 201);
  const createdTenant = regRes.json.tenant as { id: string; subdomain: string; branchName: string };
  assert.ok(createdTenant?.id);
  createdTenantIds.push(createdTenant.id);
  assert.equal(createdTenant.subdomain, `${schoolSlug}.classory.app`);
  assert.match(createdTenant.branchName, /CBSE/);

  const principalToken = String(regRes.json.token);
  assert.ok(principalToken.length > 20);

  // 3. Single-school context resolves strictly for that school's subdomain
  const singleCtx = await requestJson(
    `/api/public/school-context?school=${encodeURIComponent(createdTenant.subdomain)}`
  );
  assert.equal(singleCtx.status, 200);
  assert.equal(singleCtx.json.resolved, true);
  assert.equal((singleCtx.json.school as { id: string }).id, createdTenant.id);

  // 4. Duplicate school subdomain is rejected cleanly with 409
  const dupReg = await requestJson('/api/schools/register', {
    method: 'POST',
    body: {
      schoolName: 'Duplicate School',
      subdomain: createdTenant.subdomain,
      board: 'CBSE',
      cityAddress: 'Chennai',
      adminName: 'Another Principal',
      adminRole: 'principal',
      adminEmail: `other.${suffix}@vidya.edu`,
      adminPassword: 'SchoolAdmin#2026',
    },
  });
  assert.equal(dupReg.status, 409);

  // 5. Principal adds a teacher, a student (with linked parent), and imports staff + student CSV
  const addTeacher = await requestJson('/api/admin/members', {
    method: 'POST',
    token: principalToken,
    body: {
      name: 'Meera Sundaram',
      email: `meera.${suffix}@vidya.edu`,
      phone: '+91 98421 22334',
      role: 'teacher',
      classLabel: 'Physics · Class 11',
      password: 'TeacherPass#2026',
    },
  });
  assert.equal(addTeacher.status, 201);
  const teacherMember = addTeacher.json.member as { id: string; role: string };
  assert.equal(teacherMember.role, 'teacher');

  const addStudent = await requestJson('/api/admin/members', {
    method: 'POST',
    token: principalToken,
    body: {
      name: 'Rohan V',
      email: `rohan.${suffix}@vidya.edu`,
      phone: '+91 98421 33445',
      role: 'student',
      classLabel: 'Class 11A',
      password: 'StudentPass#2026',
      parentName: 'Venu V',
      parentEmail: `venu.${suffix}@vidya.edu`,
    },
  });
  assert.equal(addStudent.status, 201);
  const studentMember = addStudent.json.member as { id: string; role: string };
  assert.equal(studentMember.role, 'student');

  // 6. Bulk CSV import (both staff & students)
  const csvRes = await requestJson('/api/admin/members/import', {
    method: 'POST',
    token: principalToken,
    body: {
      defaultRole: 'student',
      csv: [
        'name,email,phone,classLabel,roleOrParentEmail',
        `Aarav K,aarav.${suffix}@vidya.edu,+91 98421 44556,Class 11A,parent.aarav.${suffix}@vidya.edu`,
        `Karthik N,karthik.${suffix}@vidya.edu,+91 98421 55667,Chemistry,teacher`,
      ].join('\n'),
    },
  });
  assert.equal(csvRes.status, 201);
  assert.equal(csvRes.json.importedCount, 2);
  assert.equal(csvRes.json.parentsLinkedCount, 1);

  // 7. Teacher signs in via email without needing a school dropdown tenantId
  const teacherLogin = await requestJson('/api/auth/login', {
    method: 'POST',
    body: {
      identifier: `meera.${suffix}@vidya.edu`,
      password: 'TeacherPass#2026',
      schoolSubdomain: createdTenant.subdomain,
    },
  });
  assert.equal(teacherLogin.status, 200);
  const teacherToken = String(teacherLogin.json.token);

  // 8. RBAC: Teacher CANNOT add staff (403) or delete members (403), but CAN add a student (201)
  const teacherAddStaff = await requestJson('/api/admin/members', {
    method: 'POST',
    token: teacherToken,
    body: {
      name: 'Unauthorised Staff',
      email: `unauth.${suffix}@vidya.edu`,
      role: 'teacher',
      classLabel: 'Maths',
    },
  });
  assert.equal(teacherAddStaff.status, 403);

  const teacherAddStudent = await requestJson('/api/admin/members', {
    method: 'POST',
    token: teacherToken,
    body: {
      name: 'Divya S',
      email: `divya.${suffix}@vidya.edu`,
      role: 'student',
      classLabel: 'Class 11B',
    },
  });
  assert.equal(teacherAddStudent.status, 201);

  const teacherDelete = await requestJson(`/api/admin/members/${studentMember.id}`, {
    method: 'DELETE',
    token: teacherToken,
  });
  assert.equal(teacherDelete.status, 403);

  // 9. Principal CAN inspect directory & remove a member, and CANNOT remove themselves
  const selfDelete = await requestJson(`/api/admin/members/${(regRes.json.user as { id: string }).id}`, {
    method: 'DELETE',
    token: principalToken,
  });
  assert.equal(selfDelete.status, 400);

  const listDir = await requestJson('/api/admin/members', { token: principalToken });
  assert.equal(listDir.status, 200);
  const counts = listDir.json.counts as { staffCount: number; studentCount: number; parentCount: number };
  assert.ok(counts.staffCount >= 3); // principal + 2 teachers
  assert.ok(counts.studentCount >= 3); // rohan + aarav + divya
  assert.ok(counts.parentCount >= 2); // venu + parent.aarav

  const delMember = await requestJson(`/api/admin/members/${(teacherAddStudent.json.member as { id: string }).id}`, {
    method: 'DELETE',
    token: principalToken,
  });
  assert.equal(delMember.status, 200);
});
